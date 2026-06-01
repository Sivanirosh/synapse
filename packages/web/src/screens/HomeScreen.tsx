import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import type { InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { toast } from "sonner";
import { useInterfaceText } from "../app/locale";
import type { Dashboard, StudyContextSummary } from "../data/model";
import { duePressurePct } from "./decksUtils";
import {
  deriveHomeView,
  shouldStartOnEnter,
} from "./homeUtils";
import { pickCurve, rasterizeCurve } from "./heroCurves";

// Home is the Session Launcher (DESIGN.md: One Lamp Rule). It leads with a
// single verdict — how many cards are ready and roughly how long — one ochre
// Study-now lamp, and a rasterized curve glyph. Other due decks sit in a quiet
// review bar; metrics live in Insights, deck management in Decks.
//
// Layout/copy/animation are a 1:1 port of samples/home-mock.html (0.7.0). All
// state derives from the existing Dashboard via the pure homeUtils module.
export function HomeScreen({
  dashboard,
  locale,
  appearanceMode,
  onStartReview,
  onCreateDeck,
  onAddMaterial,
  onOpenInsights,
  onOpenDecks
}: {
  readonly dashboard: Dashboard;
  readonly locale: InterfaceLocale;
  readonly appearanceMode: ResolvedAppearanceMode;
  readonly onStartReview: (contextId: string) => void;
  readonly onCreateDeck: (input: { readonly name: string; readonly studyLanguage?: string }) => Promise<StudyContextSummary>;
  readonly onAddMaterial: (contextId?: string) => void;
  readonly onOpenInsights: () => void;
  readonly onOpenDecks: () => void;
}) {
  const text = useInterfaceText();
  const view = useMemo(() => deriveHomeView(dashboard), [dashboard]);
  const greeting = useMemo(() => greetingForLocale(text), [text]);
  const { state, leadQueue, dueDecks, reviewDecks } = view;
  const addMaterialTarget = leadQueue?.id ?? dueDecks[0]?.id ?? dashboard.contexts[0]?.id;
  const reviewDeckLabel = state === "single" ? text.message("home.studyDesk") : text.message("home.dueElsewhere");

  // Replay the staggered hero entrance on mount and whenever appearance flips
  // (parity with Insights SYN-049): toggle is-ready off, then on after a frame.
  const [ready, setReady] = useState(false);
  const replay = useCallback(() => {
    setReady(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)));
  }, []);
  useEffect(() => {
    replay();
  }, [appearanceMode, state, replay]);

  // Power-user accelerator: bare Enter starts the lead queue. The guard skips it
  // when a field/control owns focus or a modifier is held (homeUtils).
  useEffect(() => {
    if (!leadQueue) return;
    const contextId = leadQueue.id;
    function onKeyDown(event: KeyboardEvent) {
      const active = document.activeElement as HTMLElement | null;
      if (
        !shouldStartOnEnter({
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          activeTag: active?.tagName ?? null,
          isContentEditable: active?.isContentEditable ?? false
        })
      ) {
        return;
      }
      event.preventDefault();
      onStartReview(contextId);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leadQueue, onStartReview]);

  return (
    <div className={`home${ready ? " is-ready" : ""}`}>
      <article className="hero" aria-labelledby="home-verdict">
        <div className="hero__body">
          <div className="hero__grid">
            <div className="hero__copy">
              <TickMark active={leadQueue !== null} />
              <p className="hero__greeting hero-enter" style={enterStyle(1)}>{greeting}</p>
              {state === "single" || state === "multi" ? (
                <>
                  <h1 className="hero__verdict num hero-enter" id="home-verdict" style={enterStyle(2)}>
                    {text.message("home.cardsReady", { count: view.totalDue })}
                    <span className="hero__verdict-sep" aria-hidden="true">·</span>~{view.sessionMinutes} min
                  </h1>
                  <p className="hero__subtitle hero-enter" style={enterStyle(3)}>
                    {state === "multi" && <>{text.message("home.deckCount", { count: dueDecks.length })} · </>}
                    {state === "multi" ? `${text.message("home.startingWithInline")} ` : `${text.message("home.startingWith")} `}
                    <strong>{leadQueue?.name}</strong>
                  </p>
                  <div className="hero__meta-row hero-enter" style={enterStyle(4)}>
                    <SessionStrip pct={leadQueue ? duePressurePct(leadQueue.due, leadQueue.cardCount) : 0} />
                    <p className="hero__meta-whisper num">
                      {state === "multi"
                        ? `${dueDecks.map((d) => d.due).join(" + ")} ${text.message("decks.due").toLowerCase()} · ${text.message("home.primaryDeckFirst")}`
                        : text.message("home.secondsPerCard")}
                    </p>
                  </div>
                </>
              ) : state === "caught" ? (
                <>
                  <h1 className="hero__verdict hero-enter" id="home-verdict" style={enterStyle(2)}>{text.message("home.upToDate")}</h1>
                  <p className="hero__subtitle hero-enter" style={enterStyle(3)}>
                    {text.message("home.upToDateBody")}
                  </p>
                  <p className="hero__meta-whisper hero-enter" style={enterStyle(4)}>
                    {text.message("home.firstDeckBody")}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="hero__verdict hero-enter" id="home-verdict" style={enterStyle(2)}>{text.message("home.startFirstDeck")}</h1>
                  <p className="hero__subtitle hero-enter" style={enterStyle(3)}>
                    {text.message("home.firstDeckBody")}
                  </p>
                </>
              )}
            </div>
            <div className="hero__viz hero-enter" style={enterStyle(2)} aria-hidden="true">
              <HeroMark ready={ready} />
            </div>
          </div>
        </div>
        <hr className="hero__divider" />
        <div className="hero__foot">
          {(state === "single" || state === "multi") && leadQueue && (
            <>
              <button type="button" className="btn-study hero-enter" style={enterStyle(5)} onClick={() => onStartReview(leadQueue.id)}>
                <PlayIcon />
                {text.message("common.studyNow")}
              </button>
              <p className="hero__hint hero-enter" style={enterStyle(6)}>
                {state === "multi"
                  ? text.message("home.pressEnterStartWith", { name: leadQueue.name })
                  : text.message("home.pressEnterStart")}
              </p>
            </>
          )}
          {state === "first-run" ? (
            <FirstRunCreate onCreateDeck={onCreateDeck} />
          ) : (
            <div className="hero__secondary hero-enter" style={enterStyle(state === "caught" ? 5 : 7)}>
              <button type="button" className="btn-secondary" onClick={() => onAddMaterial(addMaterialTarget)}>
                <FileIcon />
                {text.message("common.addMaterial")}
              </button>
              <button type="button" className="btn-secondary btn-secondary--link" onClick={onOpenInsights}>
                {text.message("home.viewInsights")} →
              </button>
            </div>
          )}
        </div>
      </article>

      {reviewDecks.length > 0 && (
        <section className="due-zone" aria-labelledby="due-label">
          <div className="due-zone__head">
            <h2 className="due-zone__label" id="due-label">{reviewDeckLabel}</h2>
            <button type="button" className="due-zone__link" onClick={onOpenDecks}>{text.message("home.allDecks")} →</button>
          </div>
          <ol className="due-list">
            {reviewDecks.map((deck) => (
              <li key={deck.id}>
                <div className="due-row">
                  <div className="due-row__main">
                    <span className="due-mark" aria-hidden="true" />
                    <p className="due-row__name">{deck.name}</p>
                  </div>
                  <span className="due-row__count num">{text.message("home.cardDue", { count: deck.due })}</span>
                  <button type="button" className="btn-row" onClick={() => onStartReview(deck.id)}>{text.message("decks.study")}</button>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function enterStyle(index: number): CSSProperties {
  return { "--enter-i": index } as CSSProperties;
}

function TickMark({ active }: { readonly active: boolean }) {
  // Six-cell tick: lit + two armed when there is a queue to pick up; a single
  // armed cell when caught up. Decorative (mirrors the mock's geo-mark--tick).
  const cells = active ? ["is-on", "is-arm", "is-arm", "", "", "is-arm"] : ["is-arm", "", "", "", "", ""];
  return (
    <div className="geo-mark geo-mark--tick hero-enter" style={enterStyle(0)} aria-hidden="true">
      {cells.map((cls, i) => (
        <span key={i} className={`geo-mark__cell${cls ? ` ${cls}` : ""}`} />
      ))}
    </div>
  );
}

function SessionStrip({ pct, cells = 5 }: { readonly pct: number; readonly cells?: number }) {
  const filled = Math.round((Math.min(100, Math.max(0, pct)) / 100) * cells);
  return (
    <span className="session-strip" aria-hidden="true">
      {Array.from({ length: cells }, (_, i) => (
        <span key={i} className={`session-strip__cell${i < filled ? " is-filled" : ""}`} style={{ "--cell-i": i } as CSSProperties} />
      ))}
    </span>
  );
}

function HeroMark({ ready }: { readonly ready: boolean }) {
  // One random curve per mount, rasterized to the pixel grid. `order` drives the
  // staggered trace-on entrance via --cell-i (heroCurves, SYN-052).
  const { curve, raster } = useMemo(() => {
    const picked = pickCurve();
    return { curve: picked, raster: rasterizeCurve(picked, { size: 21 }) };
  }, []);
  const orderIndex = useMemo(() => {
    const map = new Map<string, number>();
    raster.order.forEach((key, i) => map.set(key, i));
    return map;
  }, [raster]);
  return (
    <div
      className={`hero-mark${ready ? " is-ready" : ""}`}
      role="img"
      aria-label={curve.name}
      style={{ "--mark-cols": raster.size, "--mark-rows": raster.size } as CSSProperties}
    >
      {raster.pixels.map((px) => {
        const key = `${px.c},${px.r}`;
        return (
          <span
            key={key}
            className="hero-mark__pixel"
            style={{ gridColumn: px.c + 1, gridRow: px.r + 1, "--cell-i": orderIndex.get(key) ?? 0 } as CSSProperties}
          />
        );
      })}
    </div>
  );
}

function FirstRunCreate({
  onCreateDeck
}: {
  readonly onCreateDeck: (input: { readonly name: string; readonly studyLanguage?: string }) => Promise<StudyContextSummary>;
}) {
  const text = useInterfaceText();
  const [deckName, setDeckName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createDeck() {
    const name = deckName.trim();
    if (name.length === 0) return;
    setPending(true);
    setError(null);
    try {
      await onCreateDeck({ name, studyLanguage: "en" });
      setDeckName("");
      toast.success(text.message("home.createDeckSuccess", { name }));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : text.message("home.createDeckError");
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="home-create hero-enter"
      style={enterStyle(5)}
      onSubmit={(event) => {
        event.preventDefault();
        void createDeck();
      }}
    >
      <label htmlFor="home-deck-name" className="home-create__label">{text.message("home.deckName")}</label>
      <div className="home-create__row">
        <input
          id="home-deck-name"
          className="home-create__input"
          value={deckName}
          onChange={(event) => setDeckName(event.target.value)}
          placeholder={text.message("home.deckNamePlaceholder")}
          autoFocus
        />
        <button type="submit" className="btn-study home-create__submit" disabled={pending || deckName.trim().length === 0}>
          <FileIcon />
          {text.message("home.createDeck")}
        </button>
      </div>
      {error && <p className="authoring-error" role="alert">{error}</p>}
    </form>
  );
}

function greetingForLocale(text: ReturnType<typeof useInterfaceText>): string {
  const hour = new Date().getHours();
  if (hour < 12) return text.message("home.goodMorning");
  if (hour < 18) return text.message("home.goodAfternoon");
  return text.message("home.goodEvening");
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4 2.5v11l9-5.5z" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M9 2H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6L9 2z" />
      <path d="M9 2v4h4" />
    </svg>
  );
}
