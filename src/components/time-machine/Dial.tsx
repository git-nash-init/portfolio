import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createDial, type DialHandle, type DialStop } from "./dial/console";

export type DialApi = {
  setIndex: (index: number, animate?: boolean) => void;
  nudge: (dir: number) => void;
};

type Props = {
  stops: DialStop[];
  /** Spoken description of each stop, for screen readers. */
  descriptions: string[];
  startIndex: number;
  /** The stop currently nearest the lens. */
  index: number;
  onChange: (pos: number) => void;
  onSettle: (index: number) => void;
  onGrab: () => void;
  onRelease: () => void;
};

const HEIGHT = 104;

const Dial = forwardRef<DialApi, Props>(function Dial(props, ref) {
  const { stops, descriptions, startIndex, index } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<DialHandle | null>(null);
  const cbRef = useRef(props);
  cbRef.current = props;
  const [fallback, setFallback] = useState(false);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dial = createDial(canvas, stops, startIndex, {
      onChange: (pos) => cbRef.current.onChange(pos),
      onSettle: (i) => cbRef.current.onSettle(i),
      onGrab: () => cbRef.current.onGrab(),
      onRelease: () => cbRef.current.onRelease(),
    });
    if (!dial) {
      setFallback(true);
      return;
    }
    dialRef.current = dial;
    const fit = () => dial.layout(wrap.clientWidth, HEIGHT, Math.min(window.devicePixelRatio || 1, 2));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      dial.dispose();
      dialRef.current = null;
    };
    // The dial is rebuilt only when the list of stops itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops]);

  useImperativeHandle(ref, () => ({
    setIndex(i, animate = true) {
      const target = Math.max(0, Math.min(stops.length - 1, i));
      if (dialRef.current) dialRef.current.setIndex(target, animate && !reduceMotion.current);
      else {
        cbRef.current.onChange(target);
        cbRef.current.onSettle(target);
      }
    },
    nudge(dir) {
      if (dialRef.current) {
        if (reduceMotion.current) dialRef.current.setIndex(dialRef.current.target() + dir, false);
        else dialRef.current.nudge(dir);
      } else {
        const target = Math.max(0, Math.min(stops.length - 1, cbRef.current.index + dir));
        cbRef.current.onChange(target);
        cbRef.current.onSettle(target);
      }
    },
  }), [stops]);

  if (fallback) return <FallbackList {...props} />;

  return (
    <div ref={wrapRef} className="tm-dial">
      <canvas
        ref={canvasRef}
        className="tm-dial-canvas"
        style={{ height: HEIGHT }}
        role="slider"
        tabIndex={0}
        aria-label="Project timeline. Use the left and right arrow keys to move between projects."
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={stops.length}
        aria-valuenow={index + 1}
        aria-valuetext={descriptions[index]}
      />
    </div>
  );
});

export default Dial;

/** Plain list used when WebGL2 is not available: same stops, same callbacks. */
function FallbackList({ stops, descriptions, index, onChange, onSettle }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
  }, [index]);
  return (
    <div ref={listRef} className="tm-fallback" role="listbox" aria-label="Project timeline" aria-orientation="horizontal">
      {stops.map((s, i) => (
        <button
          key={i}
          type="button"
          role="option"
          aria-selected={i === index}
          aria-label={descriptions[i]}
          className="tm-fallback-stop"
          onClick={() => { onChange(i); onSettle(i); }}
        >
          <span className="tm-fallback-date">{s.big}</span>
          <span className="tm-fallback-name">{s.label}</span>
        </button>
      ))}
    </div>
  );
}
