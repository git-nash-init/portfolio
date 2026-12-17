/**
 * Keeps every word of the big section headlines whole.
 *
 * The headlines are sized from the screen width, but in About and Skills they sit in a narrow
 * column, so a long word ("THEMSELVES.") can be wider than the space it has. CSS cannot measure
 * text, and the display font differs by device (Impact where it is installed, a wider bold sans
 * elsewhere), so this measures the widest word in the font actually in use and, only when that
 * word does not fit, lowers the font size until it does. A headline that fits is left alone.
 */
const HEADLINES = ".pf-about-grid h2, .pf-section-heading h2, .pf-skill-layout h2, .pf-contact-panel h2";
/** Canvas and layout measure a hair apart; leave a little air so a word never sits on the edge. */
const AIR = 0.97;
const SMALLEST = 16;

let pen: CanvasRenderingContext2D | null = null;

function widestWord(el: HTMLElement, style: CSSStyleDeclaration, size: number): number {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return 0;
  pen.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
  let text = el.textContent ?? "";
  if (style.textTransform === "uppercase") text = text.toUpperCase();
  const spacing = parseFloat(style.letterSpacing) || 0;
  let widest = 0;
  for (const word of text.split(/\s+/)) {
    if (word) widest = Math.max(widest, pen.measureText(word).width + spacing * word.length);
  }
  return widest;
}

function fit(el: HTMLElement): void {
  el.style.fontSize = ""; // back to the size the stylesheet asks for
  const style = getComputedStyle(el);
  const designed = parseFloat(style.fontSize);
  const room = (el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * AIR;
  if (!(designed > 0) || !(room > 0)) return;
  const widest = widestWord(el, style, designed);
  if (widest > room) el.style.fontSize = `${Math.max(SMALLEST, Math.floor((designed * room) / widest))}px`;
}

/** Fits the headlines under `root` now and whenever their space or the fonts change. Returns a stop function. */
export function watchHeadlines(root: ParentNode = document): () => void {
  const headlines = Array.from(root.querySelectorAll<HTMLElement>(HEADLINES));
  if (!headlines.length) return () => {};
  const widths = new WeakMap<HTMLElement, number>();
  const fitAll = () => headlines.forEach((el) => { fit(el); widths.set(el, el.clientWidth); });
  fitAll();

  // A headline's own width changes only with its column; its height changes when we resize the text.
  const columns = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const el = target as HTMLElement;
      if (widths.get(el) === el.clientWidth) continue;
      fit(el);
      widths.set(el, el.clientWidth);
    }
  });
  headlines.forEach((el) => columns.observe(el));

  // The designed size follows the window even where the column does not.
  let frame = 0;
  const onResize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fitAll); };
  window.addEventListener("resize", onResize);
  let live = true;
  document.fonts?.ready.then(() => { if (live) fitAll(); }).catch(() => {});

  return () => {
    live = false;
    columns.disconnect();
    window.removeEventListener("resize", onResize);
    cancelAnimationFrame(frame);
    headlines.forEach((el) => { el.style.fontSize = ""; });
  };
}
