import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { PreviewBootstrap } from "../cli/preview.js";
import { ARCHETYPE_DESIGNS } from "../design/archetypes.js";
import { Card } from "../design/Card.js";
import { SCREEN_ACCENTS } from "../design/screen.js";
import type { CardOrientation } from "../design/tokens.js";
import { CardExport } from "./CardExport.js";
import "./preview.css";
import "./reveal.css";

const reducedMotion = "(prefers-reduced-motion: reduce)";
const darkMode = "(prefers-color-scheme: dark)";

export function CardScreen({ bootstrap }: { bootstrap: PreviewBootstrap }) {
  const [{ data, loading }, setPreview] = useState(bootstrap);
  const [theme, setTheme] = useState(bootstrap.theme);
  const [reveal, setReveal] = useState(() => !window.matchMedia(reducedMotion).matches);
  const [orientation, setOrientation] = useState<CardOrientation>("vertical");
  const card = useRef<HTMLElement>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number>(0);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  function showToast(message: string, persistent = false) {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    if (!persistent) toastTimer.current = window.setTimeout(() => setToast(""), 4_000);
  }

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    fetch(`${window.location.pathname}/data`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load preview");
        setPreview({ data: await response.json(), loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPreview({
            data: { ...bootstrap.data, summary: "Couldn’t load your card." },
            loading: false,
          });
        }
      });
    return () => controller.abort();
  }, [bootstrap.data, loading]);

  useEffect(() => {
    const motion = window.matchMedia(reducedMotion);
    const onMotionChange = () => {
      if (motion.matches) setReveal(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReveal(false);
    };
    motion.addEventListener("change", onMotionChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      motion.removeEventListener("change", onMotionChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function toggleTheme() {
    const currentTheme = theme ?? (window.matchMedia(darkMode).matches ? "dark" : "light");
    const next = currentTheme === "dark" ? "light" : "dark";
    setTheme(next);
    void fetch(`${window.location.pathname}/theme/${next}`, {
      method: "POST",
      keepalive: true,
      referrerPolicy: "origin",
    })
      .then((response) => {
        if (!response.ok) showToast("Couldn’t save your theme preference.");
      })
      .catch(() => showToast("Couldn’t save your theme preference."));
  }

  const { card: model, summary, coverage } = data;
  const { archetype, year } = model;
  const { name, panel, body } = ARCHETYPE_DESIGNS[archetype];
  const [light, lightText, dark] = SCREEN_ACCENTS[archetype];
  const revealing = reveal && !loading;
  const otherOrientation = orientation === "vertical" ? "horizontal" : "vertical";
  const colors = {
    "--accent-light": light,
    "--accent-light-text": lightText,
    "--accent-dark": dark,
    "--glow-light": panel,
    "--glow-dark": typeof body === "string" ? body : body[0],
  } as CSSProperties;

  return (
    <div
      className="card-screen"
      data-theme={theme}
      data-orientation={orientation}
      data-revealing={revealing || undefined}
      data-loading={loading || undefined}
      style={colors}
      onClickCapture={(event) => {
        if (revealing && !(event.target as Element).closest(".card-screen__replay"))
          setReveal(false);
      }}
      onFocusCapture={(event) => {
        if (
          revealing &&
          event.target.matches(":focus-visible") &&
          event.target.closest(".card-screen__actions")
        ) {
          setReveal(false);
        }
      }}
      onAnimationEnd={(event) => {
        if (event.animationName === "screen-actions") setReveal(false);
      }}
    >
      <header className="card-screen__header">
        <div className="card-screen__brand">
          <span className="card-screen__logo" aria-hidden="true" />
          Agent Wrapped
        </div>
        <div className="card-screen__settings">
          <button className="card-screen__theme" type="button" onClick={toggleTheme}>
            <span className="card-screen__to-dark">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z" />
              </svg>
              <span className="card-screen__theme-label">Dark mode</span>
            </span>
            <span className="card-screen__to-light">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
              </svg>
              <span className="card-screen__theme-label">Light mode</span>
            </span>
          </button>
          <span>{year}</span>
        </div>
      </header>
      <main className="card-screen__main" aria-busy={loading}>
        <div className="card-screen__stage">
          <div className="card-screen__float" aria-hidden={loading || undefined}>
            <Card model={model} orientation={orientation} ref={card} />
          </div>
          {!loading && (
            <div className="card-screen__tools">
              <button
                className="card-screen__layout"
                type="button"
                aria-label={`Switch to ${otherOrientation} card`}
                title={`Switch to ${otherOrientation} card`}
                onClick={() => setOrientation(otherOrientation)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {otherOrientation === "horizontal" ? (
                    <>
                      <rect x="2.5" y="6" width="19" height="12" rx="3" />
                      <circle cx="8" cy="12" r="1.9" />
                      <path d="M13 10.5h5M13 13.5h5" />
                    </>
                  ) : (
                    <>
                      <rect x="6" y="2.5" width="12" height="19" rx="3" />
                      <circle cx="12" cy="8" r="1.9" />
                      <path d="M9.5 13h5M9.5 16h5" />
                    </>
                  )}
                </svg>
              </button>
              <button
                className="card-screen__replay"
                type="button"
                aria-label={revealing ? "Skip reveal" : "Replay reveal"}
                title={revealing ? "Skip reveal" : "Replay reveal"}
                onClick={() => setReveal(!revealing)}
              >
                <span aria-hidden="true" data-hidden={!revealing || undefined}>
                  »
                </span>
                <span aria-hidden="true" data-hidden={revealing || undefined}>
                  ↻
                </span>
              </button>
            </div>
          )}
        </div>
        <div className="card-screen__intro">
          {loading ? (
            <h1 className="card-screen__loading">Preparing your card…</h1>
          ) : (
            <>
              <p className="card-screen__eyebrow">Your {year} archetype</p>
              <h1 className="card-screen__title">
                You’re {/^[aeiou]/i.test(name) ? "an" : "a"} <span>{name}.</span>
              </h1>
              <div className="card-screen__description">
                <p className="card-screen__copy">{summary}</p>
                {coverage && <p className="card-screen__coverage">{coverage}</p>}
              </div>
              <CardExport
                model={model}
                orientation={orientation}
                card={card}
                showToast={showToast}
              />
            </>
          )}
        </div>
      </main>
      <p className="card-screen__toast" role="status">
        {toast}
      </p>
    </div>
  );
}
