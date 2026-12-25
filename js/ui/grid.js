/* Keyed, incremental grid. Tiles are created once and reused, so filtering, changing tab or
   refreshing data never reloads a picture. More tiles are added as you scroll. */
const PAGE = 60;

/** create(item) -> element, update(element, item). key(item) must be unique. */
export function createGrid(root, { key, create, update }) {
  const tiles = new Map(), more = document.createElement("div");
  let items = [], limit = PAGE;
  more.className = "grid-more";
  root.after(more);
  new IntersectionObserver((e) => {
    if (e.at(-1).isIntersecting && limit < items.length) { limit += PAGE; draw(); }
  }, { rootMargin: "1000px" }).observe(more);

  function draw() {
    const wanted = items.slice(0, limit).map((item) => {
      const k = key(item);
      let el = tiles.get(k);
      if (!el) tiles.set(k, (el = create(item)));
      update(el, item);
      return el;
    });
    const keep = new Set(wanted);
    for (const el of [...root.children]) if (!keep.has(el)) el.remove();
    wanted.forEach((el, i) => { if (root.children[i] !== el) root.insertBefore(el, root.children[i] || null); });
    // The sentinel only reports changes: nudge it when it stayed in view.
    more.hidden = true;
    if (limit < items.length) requestAnimationFrame(() => { more.hidden = false; });
  }
  return {
    show(list, { reset = false } = {}) { items = list; if (reset) limit = PAGE; draw(); },
    elements: () => [...root.children],
  };
}
