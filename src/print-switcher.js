import { animate, stagger } from "animejs";

export function installPrintSwitcher(pieces) {
  const figure = document.querySelector(".hero-art");
  const crop = figure.querySelector(".art-crop");
  const image = crop.querySelector("img");
  const title = figure.querySelector("figcaption i");
  const controls = document.createElement("div");
  controls.className = "print-selector";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Выбрать работу на обложке");
  let active = pieces.findIndex(piece => piece.title === title.textContent);
  let generation = 0;
  let animation;
  let overlay;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !document.documentElement.classList.contains("studio-motion-on");

  function clear() {
    animation?.revert();
    animation = undefined;
    overlay?.remove();
    overlay = undefined;
  }

  async function show(index, replay = false) {
    const version = ++generation;
    if (index === active && !replay) return;
    const piece = pieces[index];
    const preload = new Image();
    preload.src = piece.thumb;
    try { await preload.decode(); } catch { return; }
    if (version !== generation) return;
    clear();
    const previous = image.currentSrc || image.src;
    active = index;
    image.removeAttribute("srcset");
    image.src = piece.thumb;
    image.alt = piece.alt;
    title.textContent = piece.title;
    Array.from(controls.children).forEach((btn, i) => btn.setAttribute("aria-pressed", String(i === index)));
    if (reduced()) return;

    const count = matchMedia("(max-width:760px)").matches ? 7 : 12;
    const layer = document.createElement("div");
    layer.className = "print-shutters";
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("--columns", count);
    for (let i = 0; i < count; i++) {
      const strip = document.createElement("div");
      const fragment = document.createElement("img");
      fragment.alt = "";
      fragment.src = previous;
      fragment.style.left = -100 * i + "%";
      if (replay) strip.style.background = ["#4a1025","#681d38","#a56b79","#c6a477"][i % 4];
      else strip.append(fragment);
      layer.append(strip);
    }
    crop.append(layer);
    overlay = layer;
    animation = animate(Array.from(layer.children), {
      translateY: ["0%", "-103%"],
      duration: 840,
      delay: stagger(46, {from: "center"}),
      ease: "inOutCubic",
      onComplete: () => layer.remove()
    });
  }

  for (const [index, piece] of pieces.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = piece.title;
    button.setAttribute("aria-label", piece.title);
    button.setAttribute("aria-pressed", String(index === active));
    const thumbnail = document.createElement("img");
    thumbnail.src = piece.thumb;
    thumbnail.alt = "";
    button.append(thumbnail);
    button.onclick = () => show(index);
    controls.append(button);
  }
  title.setAttribute("aria-live","polite");
  figure.append(controls);
  const entrance = () => { if (!reduced() && active >= 0) show(active,true); };
  window.addEventListener("studio-entrance",entrance);
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = () => { if (reduced()) clear(); };
  preference.addEventListener("change",stop);
  window.addEventListener("studio-motion",stop);
  return () => {
    generation++;
    clear();
    preference.removeEventListener("change",stop);
    window.removeEventListener("studio-motion",stop);
    window.removeEventListener("studio-entrance",entrance);
    controls.remove();
  };
}

