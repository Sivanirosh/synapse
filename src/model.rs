use super::*;
use axum::{extract::State, routing::get};
use reqwest::{Client, Url};
use std::{
    env,
    net::IpAddr,
    time::{Duration, Instant},
};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/model-connection", get(connection).patch(update))
        .route(
            "/local-model/check",
            get(|state| check(state, None)).post(check),
        )
}

#[derive(Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
enum Runtime {
    #[serde(rename = "ollama")]
    Ollama,
    #[serde(rename = "llama.cpp")]
    Llama,
    #[serde(rename = "openai-compatible")]
    Api,
    #[serde(rename = "deterministic")]
    Deterministic,
}

impl Runtime {
    fn defaults(self) -> (&'static str, &'static str, &'static str) {
        match self {
            Self::Ollama => ("ollama", "http://127.0.0.1:11434", "gemma4:e4b"),
            Self::Llama => ("llama.cpp", "http://127.0.0.1:8081", "local-model"),
            Self::Api => (
                "openai-compatible",
                "https://api.openai.com/v1",
                "local-model",
            ),
            Self::Deterministic => (
                "deterministic",
                "memory://deterministic",
                "deterministic-local",
            ),
        }
    }
}

#[derive(Clone)]
pub struct Model {
    runtime: Runtime,
    provider: String,
    base: Url,
    name: String,
    key: Option<String>,
    temperature: Option<f64>,
    timeout: Option<u64>,
    client: Client,
}

pub(super) fn client() -> Result<Client> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy()
        .build()
        .map_err(|_| Error::internal())
}

fn endpoint(value: &str, runtime: Runtime) -> Result<Url> {
    let invalid = || {
        Error::bad(
            "Use a loopback model URL or an HTTPS API URL without credentials, query or fragment",
        )
    };
    let mut url = Url::parse(value).map_err(|_| invalid())?;
    if runtime == Runtime::Deterministic && value == Runtime::Deterministic.defaults().1 {
        return Ok(url);
    }
    if !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(invalid());
    }
    if url.host_str() == Some("localhost") {
        url.set_host(Some("127.0.0.1")).map_err(|_| invalid())?;
    }
    let local = url
        .host_str()
        .and_then(|h| h.trim_matches(['[', ']']).parse::<IpAddr>().ok())
        .is_some_and(|ip| ip.is_loopback());
    if !local && !(runtime == Runtime::Api && url.scheme() == "https") {
        return Err(invalid());
    }
    Ok(url)
}

impl Model {
    pub fn from_env() -> Result<Self> {
        let mut settings = json!({});
        for (name, field) in [
            ("SOURCE", "source"),
            ("RUNTIME", "runtime"),
            ("PROVIDER_NAME", "providerName"),
            ("BASE_URL", "baseUrl"),
            ("API_KEY", "apiKey"),
        ] {
            if let Ok(value) = env::var(format!("SYNAPSE_MODEL_{name}")) {
                settings[field] = json!(value);
            }
        }
        if settings["runtime"] == "deterministic" {
            return Self::parse(None, &json!({"runtime":"deterministic"}));
        }
        if settings["source"] == "api" {
            settings["runtime"] = json!("openai-compatible");
        }
        if let Ok(value) = env::var("SYNAPSE_MODEL") {
            settings["model"] = json!(value);
        }
        for (name, field) in [("TEMPERATURE", "temperature"), ("TIMEOUT_MS", "timeoutMs")] {
            if let Ok(value) = env::var(format!("SYNAPSE_MODEL_{name}")) {
                settings[field] = serde_json::from_str(&value)?;
            }
        }
        Self::parse(None, &settings)
    }

    fn parse(previous: Option<&Self>, patch: &Value) -> Result<Self> {
        let fields = patch
            .as_object()
            .ok_or_else(|| Error::bad("Expected model connection settings"))?;
        let api = match fields.get("source") {
            Some(v) if v == "local" => false,
            Some(v) if v == "api" => true,
            Some(_) => return Err(Error::bad("Invalid source")),
            None => previous.is_some_and(|p| p.runtime == Runtime::Api),
        };
        let runtime = match fields.get("runtime") {
            Some(v) => serde_json::from_value(v.clone())?,
            None if api => Runtime::Api,
            None => previous
                .map(|p| p.runtime)
                .filter(|r| *r != Runtime::Api)
                .unwrap_or(Runtime::Ollama),
        };
        if api != (runtime == Runtime::Api) {
            return Err(Error::bad("Provider runtime does not match source"));
        }
        let same = previous.filter(|p| p.runtime == runtime);
        let (provider, base, name) = runtime.defaults();
        let text = |key: &str, default: &str| -> Result<String> {
            Ok(if fields.contains_key(key) {
                required(patch, key)?
            } else {
                default
            }
            .to_owned())
        };
        let base = endpoint(
            &text("baseUrl", same.map_or(base, |p| p.base.as_str()))?,
            runtime,
        )?;
        let provider = text("providerName", same.map_or(provider, |p| &p.provider))?;
        let name = text("model", same.map_or(name, |p| &p.name))?;
        let key = match fields.get("apiKey") {
            Some(v) => Some(
                v.as_str()
                    .ok_or_else(|| Error::bad("Invalid key"))?
                    .trim()
                    .to_owned(),
            )
            .filter(|s| !s.is_empty()),
            None => same
                .filter(|p| p.base == base && p.provider == provider)
                .and_then(|p| p.key.clone()),
        };
        let temperature = match fields.get("temperature") {
            Some(v) => Some(
                v.as_f64()
                    .filter(|n| (0.0..=2.0).contains(n))
                    .ok_or_else(|| Error::bad("Invalid temperature"))?,
            ),
            None => previous.and_then(|p| p.temperature),
        };
        let timeout = match fields.get("timeoutMs") {
            Some(v) => Some(
                v.as_u64()
                    .filter(|n| (1..=3_600_000).contains(n))
                    .ok_or_else(|| Error::bad("Invalid timeout"))?,
            ),
            None => previous.and_then(|p| p.timeout),
        };
        Ok(Self {
            runtime,
            provider,
            base,
            name,
            key,
            temperature,
            timeout,
            client: match previous {
                Some(p) => p.client.clone(),
                None => client()?,
            },
        })
    }

    pub fn config(&self) -> Value {
        let mut cfg = json!({
            "source": if self.runtime == Runtime::Api {"api"} else {"local"},
            "runtime": self.runtime,
            "providerName": self.provider,
            "baseUrl": self.base.as_str().trim_end_matches('/'),
            "model": self.name,
            "apiKeyConfigured": self.key.is_some()
        });
        if let Some(v) = self.temperature {
            cfg["temperature"] = json!(v);
        }
        if let Some(v) = self.timeout {
            cfg["timeoutMs"] = json!(v);
        }
        cfg
    }

    pub fn deterministic(&self) -> bool {
        self.runtime == Runtime::Deterministic
    }

    pub(super) fn select(&mut self, id: &str, port: Option<u16>) -> Result<()> {
        let mut patch =
            json!({"source":"local","runtime":"llama.cpp","providerName":"llama.cpp","model":id});
        if let Some(port) = port {
            patch["baseUrl"] = json!(format!("http://127.0.0.1:{port}"));
            patch["apiKey"] = json!("");
        }
        *self = Self::parse(Some(self), &patch)?;
        Ok(())
    }

    pub(super) fn removed(&mut self, id: &str) {
        if self.runtime == Runtime::Llama && self.name == id {
            self.name = Runtime::Llama.defaults().2.into();
        }
    }

    pub async fn complete(&self, system: &str, payload: &Value) -> Result<String> {
        if self.deterministic() {
            return Err(Error::bad("Deterministic mode has no provider"));
        }
        let unavailable = || {
            Error::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "model_unavailable",
                "The model did not return a valid response",
            )
        };
        let base = self.base.as_str().trim_end_matches('/');
        let ollama = self.runtime == Runtime::Ollama;
        let path = if ollama {
            "/api/chat"
        } else if base.ends_with("/v1") {
            "/chat/completions"
        } else {
            "/v1/chat/completions"
        };
        let mut body = json!({"model":self.name,"stream":false,"messages":[{"role":"system","content":system},{"role":"user","content":payload.to_string()}]});
        let temperature = self.temperature.unwrap_or(0.0);
        if ollama {
            body["options"] = json!({"temperature":temperature});
        } else {
            body["temperature"] = json!(temperature);
        }
        let mut request = self
            .client
            .post(format!("{base}{path}"))
            .timeout(Duration::from_millis(self.timeout.unwrap_or(120_000)))
            .json(&body);
        if let Some(key) = &self.key {
            request = request.bearer_auth(key);
        }
        let mut response = request.send().await.map_err(|_| unavailable())?;
        if !response.status().is_success() {
            return Err(unavailable());
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| unavailable())? {
            if bytes.len() + chunk.len() > 8 * 1024 * 1024 {
                return Err(unavailable());
            }
            bytes.extend_from_slice(&chunk);
        }
        let data: Value = serde_json::from_slice(&bytes).map_err(|_| unavailable())?;
        let answer = if ollama { &data } else { &data["choices"][0] };
        answer["message"]["content"]
            .as_str()
            .filter(|s| !s.trim().is_empty())
            .map(str::to_owned)
            .ok_or_else(unavailable)
    }
}

async fn connection(State(app): State<App>) -> Reply {
    ok(json!({"modelConnection":app.model()?.config()}))
}
async fn update(State(app): State<App>, Json(body): Json<Value>) -> Reply {
    let mut model = app.model.lock().map_err(|_| Error::internal())?;
    *model = Model::parse(Some(&model), &body)?;
    ok(json!({"modelConnection":model.config()}))
}
async fn check(State(app): State<App>, body: Option<Json<Value>>) -> Reply {
    let mut model = app.model()?;
    let mut status = json!({"checkedAt":now()});
    if let Some(Json(body)) = body {
        if body["checkedAt"].is_string() {
            status["checkedAt"] = body["checkedAt"].clone();
        }
        if body.get("model").is_some() {
            model.name = required(&body, "model")?.into();
        }
    }
    let start = Instant::now();
    let result = if model.deterministic() {
        Ok("synapse-local-ok".into())
    } else {
        model
            .complete(
                "Reply with exactly synapse-local-ok and no other words.",
                &json!("Local model connection smoke test."),
            )
            .await
    };
    status["latencyMs"] = json!(start.elapsed().as_millis());
    let code = match result {
        Ok(text) => {
            status["status"] = json!("available");
            status["model"] = json!(model.name);
            status["responseText"] = json!(text.trim().chars().take(200).collect::<String>());
            StatusCode::OK
        }
        Err(e) => {
            status["status"] = json!("unavailable");
            status["errorMessage"] = json!(e.2);
            StatusCode::SERVICE_UNAVAILABLE
        }
    };
    Ok((code, Json(json!({"localModel":status}))))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credentials_stay_with_one_provider() {
        let mut model = Model::parse(
            None,
            &json!({"source":"api","baseUrl":"https://example.org/v1", "apiKey":"secret-token"}),
        )
        .unwrap();
        assert!(!model.config().to_string().contains("secret-token"));
        model = Model::parse(Some(&model), &json!({"model":"next"})).unwrap();
        assert_eq!(model.config()["apiKeyConfigured"], true);
        model = Model::parse(
            Some(&model),
            &json!({"baseUrl":"https://example.org/other"}),
        )
        .unwrap();
        assert_eq!(model.config()["apiKeyConfigured"], false);
        for url in [
            "http://localhost.example.org",
            "http://127.0.0.1@elsewhere.org",
            "http://10.0.0.1",
            "file:///tmp/x",
        ] {
            assert!(Model::parse(None, &json!({"runtime":"ollama","baseUrl":url})).is_err());
        }
    }

    #[tokio::test]
    async fn providers_receive_json_content_and_do_not_follow_redirects() {
        use axum::{response::Redirect, routing::post};
        let app = Router::new()
            .route(
                "/v1/chat/completions",
                post(|Json(body): Json<Value>| async move {
                    assert_eq!(body["messages"][1]["content"], r#"{"question":1}"#);
                    Json(json!({"choices":[{"message":{"content":"answer"}}]}))
                }),
            )
            .route(
                "/api/chat",
                post(|| async { Json(json!({"message":{"content":"ollama"}})) }),
            )
            .route(
                "/other/v1/chat/completions",
                post(|| async { Redirect::temporary("/v1/chat/completions") }),
            );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        for (runtime, url, expected) in [
            ("ollama", base.clone(), Some("ollama")),
            ("llama.cpp", base.clone(), Some("answer")),
            ("openai-compatible", format!("{base}/v1"), Some("answer")),
            ("llama.cpp", format!("{base}/other"), None),
        ] {
            let source = if runtime == "openai-compatible" {
                "api"
            } else {
                "local"
            };
            let model = Model::parse(
                None,
                &json!({"source":source,"runtime":runtime,"baseUrl":url}),
            )
            .unwrap();
            assert_eq!(
                model
                    .complete("test", &json!({"question":1}))
                    .await
                    .ok()
                    .as_deref(),
                expected
            );
        }
    }
}
