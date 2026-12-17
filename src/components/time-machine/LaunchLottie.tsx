import { useEffect, useRef, useState } from "react";
import { History } from "lucide-react";
import type { AnimationItem } from "lottie-web";

/**
 * The clock on the "Enter the Time Machine" button: a Lottie animation of hands whirling backwards.
 * The player and the animation file load only once the button is on the page, the animation pauses
 * while the button is off screen, and it speeds up while the button is hovered or focused. Until it
 * loads (or if it fails to) a plain clock icon shows.
 */
export default function LaunchLottie() {
  const chip = useRef<HTMLSpanElement>(null);
  const stage = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = chip.current;
    const host = stage.current;
    if (!el || !host) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let anim: AnimationItem | null = null;
    let dead = false;
    let visible = true;

    Promise.all([import("lottie-web/build/player/lottie_light"), import("./time-warp.lottie.json")])
      .then(([player, file]) => {
        if (dead) return;
        const lottie = player.default ?? player;
        anim = lottie.loadAnimation({
          container: host,
          renderer: "svg",
          loop: !still,
          autoplay: false,
          animationData: file.default,
          rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
        });
        if (still) anim.goToAndStop(0, true);
        else if (visible) anim.play();
        setReady(true);
      })
      .catch(() => {});

    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!anim || still) return;
      if (visible) anim.play();
      else anim.pause();
    });
    watch.observe(el);

    const button = el.closest("a");
    const fast = () => anim?.setSpeed(2.6);
    const calm = () => anim?.setSpeed(1);
    button?.addEventListener("pointerenter", fast);
    button?.addEventListener("pointerleave", calm);
    button?.addEventListener("focus", fast);
    button?.addEventListener("blur", calm);

    return () => {
      dead = true;
      watch.disconnect();
      button?.removeEventListener("pointerenter", fast);
      button?.removeEventListener("pointerleave", calm);
      button?.removeEventListener("focus", fast);
      button?.removeEventListener("blur", calm);
      anim?.destroy();
    };
  }, []);

  return (
    <span ref={chip} className="tm-home-enter-lottie" data-ready={ready || undefined} aria-hidden="true">
      <History className="tm-home-enter-lottie-fallback" size={20} />
      <span ref={stage} className="tm-home-enter-lottie-stage" />
    </span>
  );
}
