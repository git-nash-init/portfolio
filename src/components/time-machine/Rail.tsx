import { useRef } from "react";
import { yearOf, type Site } from "../../lib/timeMachine";

/** The whole timeline at a glance: one mark per project, coloured by status, with the years underneath. */
export default function Rail({ sites, index, onPick }: { sites: Site[]; index: number; onPick: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // A finger that lands on the rail picks nothing until it lifts or clearly slides sideways,
  // so a stray touch just above the dial does not jump across the whole timeline.
  const touch = useRef<null | { x: number; y: number; scrub: boolean }>(null);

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
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (e.pointerType === "mouse") { touch.current = null; pick(e.clientX); }
        else touch.current = { x: e.clientX, y: e.clientY, scrub: false };
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const t = touch.current;
        if (t && !t.scrub) {
          const dx = Math.abs(e.clientX - t.x);
          if (dx < 14 || dx < Math.abs(e.clientY - t.y)) return;
          t.scrub = true;
        }
        pick(e.clientX);
      }}
      onPointerUp={(e) => {
        const t = touch.current;
        // A tap picks the project under the finger; a scrub has already picked.
        if (dragging.current && t && !t.scrub && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 14) pick(e.clientX);
        dragging.current = false;
        touch.current = null;
      }}
      onPointerCancel={() => { dragging.current = false; touch.current = null; }}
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
