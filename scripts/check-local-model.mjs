const port = Number(process.env.SYNAPSE_API_PORT ?? 4184);
try {
  const response = await fetch(`http://127.0.0.1:${port}/api/local-model/check`, { redirect: "error" });
  const { localModel } = await response.json();
  console.log(JSON.stringify(localModel, null, 2));
  if (!response.ok || !localModel?.responseText?.includes("synapse-local-ok")) process.exitCode = 1;
} catch {
  console.error("Cannot check the local model. Start the Synapse API and verify SYNAPSE_API_PORT.");
  process.exitCode = 1;
}
