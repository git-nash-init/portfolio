import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ExternalLink, Github, RotateCw } from "lucide-react";
import "../components/time-machine/time-machine.css";
import Dial, { type DialApi } from "../components/time-machine/Dial";
import { Passing, SiteFrame, StatusCard } from "../components/time-machine/Stage";
import { usePageMeta } from "../lib/seo";
import { STATUS_META, dialDate, dialLabel, fetchSites, hostOf, monthYear, yearOf, type Site } from "../lib/timeMachine";

const SETTLE_DELAY_MS = 140;

function initialIndex(sites: Site[]): number {
  const wanted = new URLSearchParams(window.location.search).get("repo")?.toLowerCase();
  if (wanted) {
    const i = sites.findIndex((s) => s.name.toLowerCase() === wanted);
    if (i >= 0) return i;
  }
  return sites.length - 1; // newest project
}

export default function TimeMachinePage() {
  usePageMeta({
    title: "Time Machine — Every project by Avinash Thakur, live",
    description: "Turn the dial to travel through every project Avinash Thakur has built, and use each live website right on the page.",
    path: "/time-machine",
  });

  const [sites, setSites] = useState<Site[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [start, setStart] = useState(0);
  const [hover, setHover] = useState(0);   // stop nearest the lens while the dial moves
  const [active, setActive] = useState(0); // stop whose site is on the stage
  const [grabbed, setGrabbed] = useState(false);
  const [recent, setRecent] = useState<number[]>([]); // ids of mounted live sites, newest last
  const [reloads, setReloads] = useState<Record<number, number>>({});
  const [hintsDone, setHintsDone] = useState(false);
  const dialRef = useRef<DialApi>(null);
  const hoverRef = useRef(0);
  const settleTimer = useRef(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    fetchSites(ctrl.signal)
      .then((list) => {
        if (!list.length) throw new Error("empty");
        const i = initialIndex(list);
        hoverRef.current = i;
        setStart(i);
        setHover(i);
        setActive(i);
        setSites(list);
      })
      .catch((err) => { if (err?.name !== "AbortError") setFailed(true); });
    return () => ctrl.abort();
  }, [attempt]);

  useEffect(() => {
    const t = window.setTimeout(() => setHintsDone(true), 9000);
    return () => { window.clearTimeout(t); window.clearTimeout(settleTimer.current); };
  }, []);

  const stops = useMemo(() => (sites || []).map((s) => ({ big: dialDate(s.created_at), label: dialLabel(s.name) })), [sites]);
  const descriptions = useMemo(
    () => (sites || []).map((s, i) => `${i + 1} of ${sites!.length}: ${s.name}, ${monthYear(s.created_at)}, ${STATUS_META[s.status].label}`),
    [sites],
  );

  const onChange = useCallback((pos: number) => {
    const n = sites?.length || 1;
    const i = Math.max(0, Math.min(n - 1, Math.round(pos)));
    if (i !== hoverRef.current) {
      hoverRef.current = i;
      setHover(i);
    }
  }, [sites]);

  const onSettle = useCallback((i: number) => {
    hoverRef.current = i;
    setHover(i);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setActive(i), SETTLE_DELAY_MS);
  }, []);

  const onGrab = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    setGrabbed(true);
    setHintsDone(true);
  }, []);
  const onRelease = useCallback(() => setGrabbed(false), []);

  const site = sites ? sites[active] : null;
  const passing = sites ? sites[hover] : null;
  const scrubbing = hover !== active;

  // Keep the last few live sites mounted (fewer on phones) and drop the oldest.
  useEffect(() => {
    if (!site || site.status !== "live") return;
    const keep = window.matchMedia("(max-width: 700px)").matches ? 2 : 3;
    setRecent((prev) => [...prev.filter((id) => id !== site.id), site.id].slice(-keep));
  }, [site]);

  // Reflect the current project in the address bar so the view can be shared.
  useEffect(() => {
    if (!site) return;
    const url = new URL(window.location.href);
    url.searchParams.set("repo", site.name);
    window.history.replaceState(null, "", url);
  }, [site]);

  // Warm up the connection to the neighbouring projects.
  useEffect(() => {
    if (!sites) return;
    const links: HTMLLinkElement[] = [];
    for (const n of [sites[active - 1], sites[active + 1]]) {
      if (!n || n.status !== "live") continue;
      try {
        const link = document.createElement("link");
        link.rel = "preconnect";
        link.href = new URL(n.homepage).origin;
        document.head.appendChild(link);
        links.push(link);
      } catch { /* not a usable URL */ }
    }
    return () => links.forEach((l) => l.remove());
  }, [sites, active]);

  // Arrow keys turn the dial from anywhere on the page (a focused site keeps its own keys).
  useEffect(() => {
    if (!sites) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const dial = dialRef.current;
      if (!dial) return;
      if (e.key === "ArrowLeft") dial.nudge(-1);
      else if (e.key === "ArrowRight") dial.nudge(1);
      else if (e.key === "Home") dial.setIndex(0);
      else if (e.key === "End") dial.setIndex(sites.length - 1);
      else if (e.key === "PageUp") dial.setIndex(hoverRef.current - 5);
      else if (e.key === "PageDown") dial.setIndex(hoverRef.current + 5);
      else return;
      e.preventDefault();
      setHintsDone(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sites]);

  if (!sites) {
    return (
      <div className="tm-root">
        <header className="tm-bar">
          <Link href="/" className="tm-back" aria-label="Back to portfolio"><ArrowLeft size={15} aria-hidden="true" /><span>Portfolio</span></Link>
          <p className="tm-brand">Time Machine</p>
        </header>
        <main className="tm-stage">
          <div className="tm-boot" role="status">
            {failed ? (
              <>
                <p className="tm-boot-title">The timeline did not load.</p>
                <p className="tm-boot-text">GitHub may be busy. Your connection could also have dropped.</p>
                <div className="tm-card-actions">
                  <button type="button" className="tm-btn tm-btn-primary" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
                  <Link href="/projects" className="tm-btn">See the project list</Link>
                </div>
              </>
            ) : (
              <>
                <span className="tm-loading-bar" aria-hidden="true" />
                <p className="tm-boot-text">Warming up the time machine</p>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  const current = site!;
  const shown = scrubbing ? passing! : current;
  const canOpen = !!shown.homepage && shown.status !== "down";

  return (
    <div className={`tm-root${grabbed ? " is-grabbed" : ""}`}>
      <header className="tm-bar">
        <Link href="/" className="tm-back" aria-label="Back to portfolio"><ArrowLeft size={15} aria-hidden="true" /><span>Portfolio</span></Link>
        <p className="tm-brand">Time Machine<span className="tm-count">{hover + 1} / {sites.length}</span></p>

        <div className="tm-address" title={STATUS_META[shown.status].title}>
          <span className={`tm-dot tm-dot-${shown.status}`} aria-hidden="true" />
          <span className="tm-address-name">{shown.name}</span>
          <span className="tm-address-sep" aria-hidden="true">·</span>
          <span className="tm-address-date">{monthYear(shown.created_at)}</span>
          <span className="tm-address-host">{shown.homepage ? hostOf(shown.homepage) : STATUS_META[shown.status].label}</span>
        </div>

        <div className="tm-actions">
          {current.status === "live" && !scrubbing && (
            <button
              type="button"
              className="tm-icon-btn"
              aria-label={`Reload ${current.name}`}
              title="Reload this site"
              onClick={() => setReloads((r) => ({ ...r, [current.id]: (r[current.id] || 0) + 1 }))}
            >
              <RotateCw size={15} aria-hidden="true" />
            </button>
          )}
          <a className="tm-icon-btn" href={shown.html_url} target="_blank" rel="noreferrer" aria-label={`${shown.name} on GitHub`} title="View code on GitHub">
            <Github size={15} aria-hidden="true" />
          </a>
          {canOpen && (
            <a className="tm-open" href={shown.homepage} target="_blank" rel="noreferrer" aria-label={`Open ${shown.name} in a new tab`}>
              <span>Open site</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      <main className="tm-stage">
        <div className="tm-viewport">
          {recent.map((id) => {
            const s = sites.find((x) => x.id === id);
            if (!s) return null;
            return <SiteFrame key={id} site={s} visible={s.id === current.id} reloadKey={reloads[id] || 0} />;
          })}
          {current.status !== "live" && <StatusCard site={current} />}
          {scrubbing && passing && <Passing site={passing} />}
        </div>
        <div className={`tm-hints${hintsDone ? " is-done" : ""}`} aria-hidden="true">
          <span>Drag the dial to travel</span>
          <span>Scroll and click inside the site</span>
        </div>
      </main>

      <footer className="tm-console">
        <Rail sites={sites} index={hover} onPick={(i) => { setHintsDone(true); dialRef.current?.setIndex(i); }} />
        <Dial
          ref={dialRef}
          stops={stops}
          descriptions={descriptions}
          startIndex={start}
          index={hover}
          onChange={onChange}
          onSettle={onSettle}
          onGrab={onGrab}
          onRelease={onRelease}
        />
      </footer>
    </div>
  );
}

/** The whole timeline at a glance: one mark per project, coloured by status, with the years underneath. */
function Rail({ sites, index, onPick }: { sites: Site[]; index: number; onPick: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const pick = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const t = (clientX - r.left) / Math.max(r.width, 1);
    onPick(Math.max(0, Math.min(sites.length - 1, Math.floor(t * sites.length))));
  };

  return (
    <div
      ref={ref}
      className="tm-rail"
      aria-hidden="true"
      onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); pick(e.clientX); }}
      onPointerMove={(e) => { if (dragging.current) pick(e.clientX); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}
    >
      {sites.map((s, i) => {
        const year = yearOf(s.created_at);
        const newYear = i === 0 || year !== yearOf(sites[i - 1].created_at);
        // A year label may only be as wide as the run of projects it heads.
        const run = newYear ? sites.filter((x) => yearOf(x.created_at) === year).length : 0;
        return (
          <span key={s.id} className={`tm-rail-stop${i === index ? " is-active" : ""}${newYear ? " is-year" : ""}`}>
            <span className={`tm-rail-mark tm-dot-${s.status}`} />
            {newYear && (
              <span className="tm-rail-year" data-short={`'${String(year).slice(2)}`} style={{ maxWidth: `calc(${run} * 100% - 2px)` }}>
                {year}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
