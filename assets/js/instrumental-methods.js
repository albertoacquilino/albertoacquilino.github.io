"use strict";

const viewer = document.querySelector(".corpus-viewer");
const select = viewer.querySelector("select");
const score = viewer.querySelector(".corpus-score");
const notice = viewer.querySelector("[role=status]");
const heading = viewer.querySelector("h3");
const methods = document.querySelectorAll(".corpus-table button");
const indexUrl = new URL("/assets/notation/index.json?v=1.2.0", location.href);
const archiveCache = new Map();
const exerciseOrder = new Intl.Collator("en", { numeric: true });
let indexPromise;
let entries = [];
let current;
let revision = 0;
let displayUrls = [];

function localizeKey(key) {
  if (!key) return viewer.dataset.keyUnknown;
  const language = document.documentElement.lang;
  const match = /^([A-G])([#b]?) (major|minor)$/.exec(key);
  if (!match) return key;
  const [, tonic, accidental, mode] = match;
  const symbol = { "#": "♯", b: "♭" }[accidental] ?? "";
  if (language !== "it" && language !== "fr") return `${tonic}${symbol} ${mode}`;
  const notes = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
  const label = language === "it"
    ? { major: "maggiore", minor: "minore" }[mode]
    : { major: "majeur", minor: "mineur" }[mode];
  return `${notes[tonic]}${symbol} ${label}`;
}

function clearScore() {
  score.replaceChildren();
  for (const url of displayUrls) URL.revokeObjectURL(url);
  displayUrls = [];
}

async function getIndex() {
  indexPromise ??= fetch(indexUrl).then(response => {
    if (!response.ok) throw new Error("Missing score index");
    return response.json();
  }).catch(error => {
    indexPromise = null;
    throw error;
  });
  return indexPromise;
}

async function getArchive(filename) {
  if (!archiveCache.has(filename)) {
    const request = fetch(new URL(filename, indexUrl)).then(async response => {
      if (!response.ok) throw new Error("Missing score archive");
      return JSON.parse(fflate.strFromU8(fflate.gunzipSync(new Uint8Array(await response.arrayBuffer()))));
    }).catch(error => {
      archiveCache.delete(filename);
      throw error;
    });
    archiveCache.set(filename, request);
  }
  return archiveCache.get(filename);
}

for (const button of methods) {
  button.addEventListener("click", async () => {
    current?.setAttribute("aria-expanded", "false");
    current = button;
    current.setAttribute("aria-expanded", "true");
    heading.textContent = `${current.textContent} · ${current.dataset.instrument}`;
    viewer.hidden = false;
    select.disabled = true;
    select.replaceChildren(new Option(viewer.dataset.choose, ""));
    heading.focus();
    clearScore();
    const localRevision = ++revision;
    notice.textContent = viewer.dataset.loading;
    try {
      const index = await getIndex();
      if (revision !== localRevision) return;
      entries = [...index[button.dataset.method]].sort((a, b) =>
        exerciseOrder.compare(a[1], b[1]) ||
        exerciseOrder.compare(a[2], b[2]) ||
        exerciseOrder.compare(a[3], b[3])
      );
      for (const [position, [, section, number, variant]] of entries.entries()) {
        const label = [
          `${viewer.dataset.section} ${section} · ${viewer.dataset.exercise} ${number}`,
          variant === "accompaniment" ? viewer.dataset.accompaniment : variant,
        ].filter(Boolean).join(" · ");
        select.add(new Option(label, String(position)));
      }
      select.disabled = false;
      notice.textContent = "";
    } catch {
      if (revision === localRevision) notice.textContent = viewer.dataset.error;
    }
  });
}

select.addEventListener("change", async () => {
  const localRevision = ++revision;
  clearScore();
  notice.textContent = "";
  if (select.value === "") return;
  const [id, , , , filename, writtenKey] = entries[Number(select.value)];
  const label = select.selectedOptions[0].textContent;
  notice.textContent = viewer.dataset.loading;
  try {
    const archive = await getArchive(filename);
    if (revision !== localRevision) return;
    for (const [index, svg] of archive[id].entries()) {
      const src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      displayUrls.push(src);
      const image = document.createElement("img");
      image.src = src;
      image.alt = `${label} · ${index + 1}`;
      if (index) image.loading = "lazy";
      score.append(image);
    }
    notice.textContent = `${viewer.dataset.keyLabel} · ${localizeKey(writtenKey)}`;
  } catch {
    if (revision === localRevision) {
      clearScore();
      notice.textContent = viewer.dataset.error;
    }
  }
});
