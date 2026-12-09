"use strict";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
try { if(sessionStorage.getItem("studio-motion")==="on") document.documentElement.classList.add("studio-motion-on"); } catch {}
const limitMotion=()=>reducedMotion.matches&&!document.documentElement.classList.contains("studio-motion-on");
const pointerMotion = matchMedia("(hover: hover) and (pointer: fine)");
const header = document.querySelector(".header");
const hero = document.querySelector(".hero-art");
let framePending = false;
function updateScroll() {
  header.classList.toggle("scrolled", scrollY > 12);
  if (!limitMotion() && pointerMotion.matches) {
    const bounds = hero.getBoundingClientRect();
    if (bounds.bottom > 0) hero.style.setProperty("--parallax", Math.min(20, scrollY * .047) + "px");
  } else {
    hero.style.removeProperty("--parallax");
  }
  framePending = false;
}
addEventListener("scroll", () => {
  if (!framePending) {
    framePending = true;
    requestAnimationFrame(updateScroll);
  }
}, { passive: true });
reducedMotion.addEventListener("change", updateScroll);
updateScroll();

if ("IntersectionObserver" in window) {
  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("visible");
      reveal.unobserve(entry.target);
    }
  }, { threshold: .08 });
  document.querySelectorAll(".price-card").forEach((card, index) => {
    card.style.setProperty("--stagger", (index % 3) * 55 + "ms");
  });
  document.querySelectorAll(".reveal").forEach((element) => reveal.observe(element));
  document.documentElement.classList.add("motion-ready");
}

for (const button of document.querySelectorAll(".magnetic")) {
  button.addEventListener("pointermove", (event) => {
    if (!pointerMotion.matches || limitMotion() || event.pointerType !== "mouse") return;
    const box = button.getBoundingClientRect();
    const dx = (event.clientX - box.left - box.width / 2) * .10;
    const dy = (event.clientY - box.top - box.height / 2) * .16;
    button.style.transform = "translate(" + dx + "px," + dy + "px)";
  });
  button.addEventListener("pointerleave", () => button.style.removeProperty("transform"));
}

const menu = document.getElementById("mobile-menu");
const menuButton = document.querySelector(".menu-button");
menuButton.addEventListener("click", () => {
  menu.showModal();
  menuButton.setAttribute("aria-expanded", "true");
});
menu.addEventListener("close", () => menuButton.setAttribute("aria-expanded", "false"));
menu.querySelectorAll("nav a").forEach((link, index) => {
  link.style.setProperty("--item", index);
  link.addEventListener("click", () => menu.close());
});
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector(".close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}
if(matchMedia("(hover:hover) and (pointer:fine)").matches){
  const ring=document.createElement("span");
  ring.className="cursor-halo";ring.setAttribute("aria-hidden","true");document.body.append(ring);
  document.addEventListener("pointermove",e=>{
    if(!limitMotion() && e.target.closest(".exhibit,.hero-art")){
      ring.style.transform="translate3d("+e.clientX+"px,"+e.clientY+"px,0)";
      ring.style.opacity="1";
    } else ring.style.opacity="0";
  },{passive:true});
  document.addEventListener("pointerleave",()=>ring.style.opacity="0");
}
