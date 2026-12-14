/**
 * Fades in every [data-reveal] element as it scrolls into view.
 *
 * Elements that are added to the page later (lists that arrive from an API, cards that
 * re-appear after a search) are picked up too; without that they would stay invisible,
 * because [data-reveal] starts at opacity 0 and only this watcher makes it visible.
 *
 * `prepare` runs once per element, just before it is first watched.
 */
export function watchReveals(prepare?: (el: HTMLElement) => void): () => void {
  const seen = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-visible");
        io.unobserve(e.target);
      }
    },
    { threshold: 0.1 },
  );
  const add = (el: Element) => {
    if (seen.has(el)) return;
    seen.add(el);
    prepare?.(el as HTMLElement);
    io.observe(el);
  };
  const scan = (root: ParentNode) => root.querySelectorAll("[data-reveal]").forEach(add);

  scan(document);
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((n) => {
        if (!(n instanceof Element)) return;
        if (n.matches("[data-reveal]")) add(n);
        scan(n);
      });
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });

  return () => {
    io.disconnect();
    mo.disconnect();
  };
}
