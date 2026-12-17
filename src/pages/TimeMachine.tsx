import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ChevronUp, ExternalLink, Github, Maximize2, Minimize2, RotateCw, Volume2, VolumeX } from "lucide-react";
import "../components/time-machine/time-machine.css";
import Dial, { type DialApi } from "../components/time-machine/Dial";
import Rail from "../components/time-machine/Rail";
import { useDialSound } from "../components/time-machine/dial/sound";
import { Passing, SiteFrame, StatusCard, type ScrollSignal } from "../components/time-machine/Stage";
import { usePageMeta } from "../lib/seo";
import { STATUS_META, dialDate, dialLabel, fetchSites, hostOf, monthYear, type Site } from "../lib/timeMachine";

const SETTLE_DELAY_MS = 140;
// Full screen: how long the timeline stays up before it slides away on its own.
const TUCK_AFTER_ENTER_MS = 3200;
const TUCK_AFTER_USE_MS = 3500;
const TUCK_AFTER_LEAVE_MS = 900;

type FullscreenEl = HTMLElement & { webkitRequestFullscreen?: () => void };
type FullscreenDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const fullscreenElement = () => document.fullscreenElement || (document as FullscreenDoc).webkitFullscreenElement || null;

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
  const [immersive, setImmersive] = useState(false); // the site fills the whole screen
  const [tucked, setTucked] = useState(false);       // full screen only: timeline slid out of view
  const [muted, toggleSound] = useDialSound();
  const dialRef = useRef<DialApi>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const consoleRef = useRef<HTMLElement>(null);
  const hoverRef = useRef(0);
  const settleTimer = useRef(0);
  const tuckTimer = useRef(0);
  const immersiveRef = useRef(false);
  const busyRef = useRef(false);        // the dial is held or still turning
  const overConsole = useRef(false);    // a mouse is resting on the timeline
  const activeId = useRef(0);
  const scrollAware = useRef(new Set<number>()); // sites that report their own scrolling
  const wasFullscreen = useRef(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    // A newer list (a project or live link added minutes ago) replaces the one on screen,
    // keeping the visitor on the project they are looking at.
    const swap = (list: Site[]) => {
      if (ctrl.signal.aborted) return;
      if (busyRef.current) { window.setTimeout(() => swap(list), 1500); return; }
      const kept = list.findIndex((s) => s.id === activeId.current);
      const i = kept >= 0 ? kept : initialIndex(list);
      window.clearTimeout(settleTimer.current);
      hoverRef.current = i;
      setStart(i);
      setHover(i);
      setActive(i);
      setSites(list);
    };
    fetchSites(ctrl.signal, swap)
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
    return () => { window.clearTimeout(t); window.clearTimeout(settleTimer.current); window.clearTimeout(tuckTimer.current); };
  }, []);

  // ── full screen: the timeline gets out of the way while the visitor uses the site ──
  const cancelTuck = useCallback(() => window.clearTimeout(tuckTimer.current), []);
  const armTuck = useCallback((ms: number) => {
    window.clearTimeout(tuckTimer.current);
    if (!immersiveRef.current) return;
    const fire = () => {
      if (!immersiveRef.current || overConsole.current) return;
      // A site that reports its scrolling hides the timeline itself, on the first scroll down.
      if (scrollAware.current.has(activeId.current)) return;
      if (busyRef.current) { tuckTimer.current = window.setTimeout(fire, 1200); return; }
      setTucked(true);
    };
    tuckTimer.current = window.setTimeout(fire, ms);
  }, []);
  const reveal = useCallback(() => {
    setTucked(false);
    armTuck(TUCK_AFTER_USE_MS);
  }, [armTuck]);

  const enterImmersive = useCallback(() => {
    immersiveRef.current = true;
    setImmersive(true);
    setTucked(false);
    setHintsDone(true);
    armTuck(TUCK_AFTER_ENTER_MS);
    // Real full screen where the browser has it (not on iPhone); the layout fills the window either way.
    const el = rootRef.current as FullscreenEl | null;
    try {
      if (el?.requestFullscreen) el.requestFullscreen().catch(() => {});
      else el?.webkitRequestFullscreen?.();
    } catch { /* stays as a full-window view */ }
  }, [armTuck]);

  const leaveImmersive = useCallback(() => {
    immersiveRef.current = false;
    wasFullscreen.current = false;
    window.clearTimeout(tuckTimer.current);
    setImmersive(false);
    setTucked(false);
    if (fullscreenElement()) {
      const doc = document as FullscreenDoc;
      try {
        if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
        else doc.webkitExitFullscreen?.();
      } catch { /* already out */ }
    }
  }, []);

  // Leaving browser full screen another way (Esc, the browser's own button) leaves this mode too.
  useEffect(() => {
    const onChange = () => {
      if (fullscreenElement() === rootRef.current) wasFullscreen.current = true;
      else if (!fullscreenElement() && wasFullscreen.current) leaveImmersive();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, [leaveImmersive]);

  // Clicking or tapping into the site moves focus into it: the visitor is using the site now.
  useEffect(() => {
    if (!immersive) return;
    const onBlur = () => {
      if (document.activeElement?.tagName !== "IFRAME") return;
      if (scrollAware.current.has(activeId.current)) return;
      armTuck(250);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [immersive, armTuck]);

  // What a site tells us about its own scrolling (only sites that can: see Stage.tsx).
  const onSiteScroll = useCallback((id: number, signal: ScrollSignal) => {
    scrollAware.current.add(id);
    if (!immersiveRef.current || id !== activeId.current) return;
    if (signal === "down") {
      window.clearTimeout(tuckTimer.current);
      if (!busyRef.current && !overConsole.current) setTucked(true);
    } else if (signal === "up") {
      window.clearTimeout(tuckTimer.current);
      setTucked(false);
    }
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
    if (!overConsole.current) armTuck(TUCK_AFTER_USE_MS);
  }, [armTuck]);

  const onGrab = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    setGrabbed(true);
    setHintsDone(true);
  }, []);
  const onRelease = useCallback(() => {
    setGrabbed(false);
    if (!overConsole.current) armTuck(TUCK_AFTER_USE_MS);
  }, [armTuck]);

  const site = sites ? sites[active] : null;
  const passing = sites ? sites[hover] : null;
  const scrubbing = hover !== active;
  busyRef.current = grabbed || scrubbing;
  activeId.current = site ? site.id : 0;
  const hidden = immersive && tucked;

  // A hidden timeline cannot be tabbed into.
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.inert = hidden;
  }, [hidden]);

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
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.defaultPrevented) { // the dial handled the key itself
        if (immersiveRef.current) reveal();
        return;
      }
      if (e.key === "Escape" && immersiveRef.current) { leaveImmersive(); return; }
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
      if (immersiveRef.current) reveal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sites, reveal, leaveImmersive]);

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
    <div ref={rootRef} className={`tm-root${grabbed ? " is-grabbed" : ""}${immersive ? " is-immersive" : ""}${hidden ? " is-tucked" : ""}`}>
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
          <button
            type="button"
            className="tm-icon-btn tm-sound"
            aria-pressed={!muted}
            aria-label={muted ? "Turn dial sound on" : "Turn dial sound off"}
            title={muted ? "Dial sound is off" : "Dial sound is on"}
            onClick={toggleSound}
          >
            {muted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
          </button>
          <button type="button" className="tm-icon-btn" aria-label="Full screen" title="Full screen" onClick={enterImmersive}>
            <Maximize2 size={15} aria-hidden="true" />
          </button>
          {current.status === "live" && !scrubbing && (
            <button
              type="button"
              className="tm-icon-btn tm-reload"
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
            return <SiteFrame key={id} site={s} visible={s.id === current.id} reloadKey={reloads[id] || 0} onScroll={onSiteScroll} />;
          })}
          {current.status !== "live" && <StatusCard site={current} />}
          {scrubbing && passing && <Passing site={passing} />}
        </div>
        <div className={`tm-hints${hintsDone ? " is-done" : ""}`} aria-hidden="true">
          <span>Drag the dial to travel</span>
          <span>Scroll and click inside the site</span>
        </div>
      </main>

      {immersive && (
        <div className="tm-float">
          <button type="button" className="tm-icon-btn" aria-label="Exit full screen" title="Exit full screen" onClick={leaveImmersive}>
            <Minimize2 size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {hidden && (
        <>
          {/* Moving to the bottom edge, or tapping the tab, brings the timeline back. */}
          <div className="tm-edge" onPointerEnter={reveal} onPointerDown={reveal} />
          <button type="button" className="tm-handle" onClick={reveal} aria-label="Show the timeline">
            <ChevronUp size={14} aria-hidden="true" />
            <span>Timeline</span>
          </button>
        </>
      )}

      <footer
        ref={consoleRef}
        className="tm-console"
        onPointerEnter={(e) => { if (e.pointerType === "mouse") { overConsole.current = true; cancelTuck(); } }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") { overConsole.current = false; armTuck(TUCK_AFTER_LEAVE_MS); } }}
        onPointerDown={cancelTuck}
      >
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
