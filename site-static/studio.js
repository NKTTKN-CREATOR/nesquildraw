"use strict";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pointerMotion = matchMedia("(hover: hover) and (pointer: fine)");
const header = document.querySelector(".header");
const hero = document.querySelector(".hero-art");
let framePending = false;
function updateScroll() {
  header.classList.toggle("scrolled", scrollY > 12);
  if (!reducedMotion.matches && pointerMotion.matches) {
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

if ("IntersectionObserver" in window && !reducedMotion.matches) {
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
    if (!pointerMotion.matches || reducedMotion.matches || event.pointerType !== "mouse") return;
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

// Each real exhibit is a button with data-artwork pointing to its full-size image.
const artwork = [...document.querySelectorAll("[data-artwork]")];
const lightbox = document.getElementById("lightbox");
let currentArtwork = 0;
function showArtwork(index) {
  currentArtwork = (index + artwork.length) % artwork.length;
  const piece = artwork[currentArtwork];
  const image = lightbox.querySelector("img");
  image.src = piece.dataset.artwork;
  image.alt = piece.querySelector("img").alt;
  lightbox.querySelector("figcaption").textContent = piece.querySelector(".artwork-title").textContent;
}
artwork.forEach((piece, index) => piece.addEventListener("click", () => {
  showArtwork(index);
  lightbox.showModal();
}));
function shiftArtwork(amount) {
  if (artwork.length > 1) showArtwork(currentArtwork + amount);
}
lightbox.querySelectorAll("[data-shift]").forEach((button) => {
  button.hidden = artwork.length < 2;
  button.addEventListener("click", () => shiftArtwork(Number(button.dataset.shift)));
});
lightbox.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    shiftArtwork(event.key === "ArrowLeft" ? -1 : 1);
  }
});

const form = document.getElementById("booking-form");
const fields = [...form.querySelectorAll("fieldset")];
const service = document.getElementById("service");
const serviceLinks = [...document.querySelectorAll("[data-service]")];
const progress = document.getElementById("steps");
const stepLabel = document.getElementById("step-label");
const summary = document.getElementById("summary");
const orderStatus = document.getElementById("order-status");
const next = document.getElementById("next");
const back = document.getElementById("back");
let step = 0;
let referenceFiles = [];
for (const link of serviceLinks) {
  const name = link.closest(".price-card").querySelector("h3").textContent;
  service.add(new Option(name, link.dataset.service));
  link.setAttribute("aria-label", "Выбрать услугу «" + name + "»");
  link.addEventListener("click", () => {
    service.value = link.dataset.service;
    showStep(0, false);
  });
}

function briefText() {
  const input = (id) => document.getElementById(id).value.trim();
  const handle = input("telegram");
  return [
    "/brief",
    "Услуга: " + input("service"),
    "Стиль: " + input("style"),
    "Бюджет: " + (input("budget") || "—"),
    "Имя: " + input("client").replace(/\s+/gu, " "),
    "Telegram: " + (handle.startsWith("@") ? handle : "@" + handle),
    "Описание: " + input("idea")
  ].join("\n");
}

function showStep(index, focus = true) {
  step = index;
  fields.forEach((field, position) => {
    field.hidden = field.disabled = position !== step;
  });
  progress.value = step + 1;
  stepLabel.textContent = "Шаг " + (step + 1) + " из " + fields.length;
  back.hidden = step === 0;
  next.hidden = step === fields.length - 1;
  orderStatus.textContent = "";
  if (next.hidden) {
    summary.textContent = briefText();
    const referenceSummary = document.getElementById("reference-summary");
    referenceSummary.hidden = referenceFiles.length === 0;
    referenceSummary.textContent = "Прикрепите в Telegram: " + referenceFiles.map((file) => file.name).join(", ");
  }
  if (focus) fields[step].querySelector("legend").focus();
}
for (const id of ["idea", "client"]) {
  const input = document.getElementById(id);
  input.addEventListener("input", () => input.setCustomValidity(""));
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (step === fields.length - 1) return;
  for (const input of fields[step].querySelectorAll("[required]")) {
    input.setCustomValidity(input.value.trim() ? "" : "Заполните это поле.");
  }
  if (form.reportValidity()) showStep(step + 1);
});
back.addEventListener("click", () => showStep(step - 1));

const drop = document.getElementById("drop");
const references = document.getElementById("references");
const fileList = document.getElementById("file-list");
const fileStatus = document.getElementById("file-status");
function listFiles() {
  fileList.replaceChildren();
  referenceFiles.forEach((file, index) => {
    const row = document.createElement("li");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button outline";
    remove.textContent = "Убрать";
    remove.setAttribute("aria-label", "Убрать " + file.name);
    remove.addEventListener("click", () => {
      referenceFiles.splice(index, 1);
      fileStatus.textContent = "";
      listFiles();
      references.focus();
    });
    row.append(file.name + " ", remove);
    fileList.append(row);
  });
}
function addFiles(files) {
  let skipped = false;
  for (const file of files) {
    if (!file.type.startsWith("image/") || !file.size || referenceFiles.length >= 5) {
      skipped = true;
      continue;
    }
    if (!referenceFiles.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) referenceFiles.push(file);
  }
  fileStatus.textContent = skipped ? "Можно выбрать до 5 непустых изображений." : "";
  listFiles();
}
references.addEventListener("change", () => {
  addFiles(references.files);
  references.value = "";
});
drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("dragging");
});
drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("dragging");
  addFiles(event.dataTransfer.files);
});
document.getElementById("copy-brief").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(briefText());
    orderStatus.textContent = "Бриф скопирован. Вставьте его в сообщении боту.";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(summary);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    orderStatus.textContent = "Скопируйте выделенный бриф вручную.";
  }
});
form.hidden = false;
