import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Volume2, VolumeX } from "lucide-react";
import "./time-machine.css";
import Dial, { type DialApi } from "./Dial";
import Rail from "./Rail";
import LaunchLottie from "./LaunchLottie";
import { useDialSound } from "./dial/sound";
import { STATUS_META, dialDate, dialLabel, fetchSites, hostOf, monthYear, type Site } from "../../lib/timeMachine";

/**
 * The Time Machine as a section of the home page: the real dial, and a panel naming the project
 * under the lens. No website is loaded here; the panel opens the full-screen view for that.
 */
export default function HomeTimeMachine() {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [start, setStart] = useState(0); // where the dial opens when it is (re)built
  const indexRef = useRef(0);
  const sitesRef = useRef<Site[] | null>(null);
  const dialRef = useRef<DialApi>(null);
  const [muted, toggleSound] = useDialSound();

  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    // A newer list replaces the one on screen, keeping the project under the lens.
    const swap = (list: Site[]) => {
      if (ctrl.signal.aborted) return;
      const current = sitesRef.current?.[indexRef.current];
      const kept = current ? list.findIndex((s) => s.id === current.id) : -1;
      const i = kept >= 0 ? kept : list.length - 1;
      indexRef.current = i;
      setStart(i);
      setIndex(i);
      sitesRef.current = list;
      setSites(list);
    };
    fetchSites(ctrl.signal, swap)
      .then((list) => {
        if (!list.length) throw new Error("empty");
        indexRef.current = list.length - 1; // newest project
        setStart(list.length - 1);
        setIndex(list.length - 1);
        sitesRef.current = list;
        setSites(list);
      })
      .catch((err) => { if (err?.name !== "AbortError") setFailed(true); });
    return () => ctrl.abort();
  }, [attempt]);

  const stops = useMemo(() => (sites || []).map((s) => ({ big: dialDate(s.created_at), label: dialLabel(s.name) })), [sites]);
  const descriptions = useMemo(
    () => (sites || []).map((s, i) => `${i + 1} of ${sites!.length}: ${s.name}, ${monthYear(s.created_at)}, ${STATUS_META[s.status].label}`),
    [sites],
  );

  const show = useCallback((pos: number) => {
    const n = sites?.length || 1;
    const i = Math.max(0, Math.min(n - 1, Math.round(pos)));
    if (i !== indexRef.current) {
      indexRef.current = i;
      setIndex(i);
    }
  }, [sites]);

  if (!sites) {
    return (
      <div className="tm-home tm-home-empty" role="status">
        {failed ? (
          <>
            <p className="tm-boot-title">The timeline did not load.</p>
            <p className="tm-home-empty-text">GitHub may be busy. Your connection could also have dropped.</p>
            <div className="tm-card-actions">
              <button type="button" className="tm-btn tm-btn-primary" data-cursor-link onClick={() => setAttempt((a) => a + 1)}>Try again</button>
              <Link href="/projects" className="tm-btn" data-cursor-link>See the project list</Link>
            </div>
          </>
        ) : (
          <>
            <span className="tm-loading-bar" aria-hidden="true" />
            <p className="tm-loading-host">Warming up the time machine</p>
          </>
        )}
      </div>
    );
  }

  const site = sites[index];
  const meta = STATUS_META[site.status];
  const liveCount = sites.filter((s) => s.status === "live").length;
  const enterHref = `/time-machine?repo=${encodeURIComponent(site.name)}`;

  return (
    <div className="tm-home">
      <Link
        href={enterHref}
        className="tm-home-panel"
        data-cursor-link
        aria-label={`Open ${site.name} in the Time Machine`}
      >
        <span className="tm-home-date" aria-hidden="true">{dialDate(site.created_at)}</span>
        <span className="tm-home-body">
          <span className={`tm-chip tm-chip-${site.status}`}>
            <span className="tm-dot" />
            {meta.label}
          </span>
          <span className="tm-home-name">{site.name}</span>
          <span className="tm-home-desc">{site.description || "No description on GitHub yet."}</span>
          <span className="tm-home-host">{site.homepage ? hostOf(site.homepage) : "No live link yet"} · {monthYear(site.created_at)}</span>
        </span>
        <span className="tm-home-go">
          <span className="tm-home-go-label">{site.status === "live" ? "Use the live site" : "Open in the Time Machine"}</span>
          <span className="tm-home-go-arrow" aria-hidden="true"><ArrowRight size={17} strokeWidth={2.4} /></span>
        </span>
      </Link>

      <div className="tm-home-console">
        <div className="tm-home-strip">
          <span className="tm-home-count">{index + 1} / {sites.length}</span>
          <span className="tm-home-hint" aria-hidden="true">Drag the dial to travel</span>
          <button
            type="button"
            className="tm-home-sound"
            data-cursor-link
            aria-pressed={!muted}
            aria-label={muted ? "Turn dial sound on" : "Turn dial sound off"}
            title={muted ? "Sound is off" : "Sound is on"}
            onClick={toggleSound}
          >
            {muted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
          </button>
        </div>
        <Rail sites={sites} index={index} onPick={(i) => dialRef.current?.setIndex(i)} />
        <Dial
          ref={dialRef}
          inline
          stops={stops}
          descriptions={descriptions}
          startIndex={start}
          index={index}
          onChange={show}
          onSettle={show}
        />
      </div>

      {/* The way in: one loud button, with the reason to press it right beside it. */}
      <div className="tm-home-launch">
        <div className="tm-home-launch-copy">
          <p className="tm-home-launch-live">
            <span className="tm-home-launch-dot" aria-hidden="true" />
            {liveCount > 0 ? `${liveCount} sites live right now` : `${sites.length} projects inside`}
          </p>
          <p className="tm-home-launch-title">Don&apos;t read about my work. Use it.</p>
          <p className="tm-home-launch-text">Every stop on the dial opens the real website. Scroll it, click it, try it.</p>
        </div>
        <Link href={enterHref} className="tm-home-enter" data-cursor-link aria-label={`Enter the Time Machine at ${site.name}`}>
          <LaunchLottie />
          <span className="tm-home-enter-label">Enter the Time Machine</span>
          <span className="tm-home-enter-arrow" aria-hidden="true"><ArrowRight size={20} strokeWidth={2.6} /></span>
        </Link>
      </div>
    </div>
  );
}
