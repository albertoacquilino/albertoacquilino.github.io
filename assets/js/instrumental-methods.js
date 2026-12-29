"use strict";

const viewer = document.querySelector(".corpus-viewer");
const chooser = viewer.querySelector("input");
const select = viewer.querySelector("select");
const score = viewer.querySelector(".corpus-score");
const download = viewer.querySelector(".corpus-download");
const notice = viewer.querySelector("[role=status]");
const heading = viewer.querySelector("h3");
const scoreControls = viewer.querySelector(".corpus-score-controls");
const methods = document.querySelectorAll(".corpus-table button");
const archives = new Map();
let current;
let revision = 0;
let displayUrls = [];

function clearScore() {
  score.replaceChildren();
  download.hidden = true;
  download.removeAttribute("href");
  for (const url of displayUrls) URL.revokeObjectURL(url);
  displayUrls = [];
}

function objectUrl(data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  displayUrls.push(url);
  return url;
}

function extract(bytes, paths) {
  const selected = new Set(paths);
  return fflate.unzipSync(bytes, { filter: file => selected.has(file.name) });
}

function indexArchive(bytes, method) {
  const { "catalog.json": catalog } = extract(bytes, ["catalog.json"]);
  const data = JSON.parse(fflate.strFromU8(catalog));
  const entries = data.entries.filter(entry => entry.method === method);
  if (!entries.length) throw new Error("Missing method");
  archives.set(method, { bytes, entries });
}

function openScore() {
  clearScore();
  const archive = archives.get(current.dataset.method);
  const entry = select.value === "" ? null : archive?.entries[Number(select.value)];
  if (!entry) return;
  try {
    const contents = extract(archive.bytes, [entry.musicxml, ...entry.engravings]);
    if (!contents[entry.musicxml] || !entry.engravings.length) throw new Error("Missing score");
    for (const [index, path] of entry.engravings.entries()) {
      if (!contents[path]) throw new Error("Missing page");
      const image = document.createElement("img");
      image.src = objectUrl(contents[path], "image/svg+xml");
      image.alt = `${select.selectedOptions[0].textContent} · ${index + 1}`;
      score.append(image);
    }
    download.href = objectUrl(contents[entry.musicxml], "application/vnd.recordare.musicxml+xml");
    download.download = entry.musicxml.split("/").at(-1);
    download.hidden = false;
    notice.textContent = "";
  } catch {
    clearScore();
    notice.textContent = viewer.dataset.error;
  }
}

function listScores() {
  const archive = archives.get(current.dataset.method);
  scoreControls.hidden = !archive;
  if (!archive) return;
  select.replaceChildren(new Option(viewer.dataset.choose, ""));
  for (const [index, entry] of archive.entries.entries()) {
    const [, section, number, variant] = entry.source_identifier.split("_");
    const label = [
      `${viewer.dataset.section} ${section} · ${viewer.dataset.exercise} ${number}`,
      variant === "accompaniment" ? viewer.dataset.accompaniment : variant,
    ].filter(Boolean).join(" · ");
    select.add(new Option(label, String(index)));
  }
  notice.textContent = "";
}

for (const button of methods) {
  button.addEventListener("click", () => {
    current?.setAttribute("aria-expanded", "false");
    current = button;
    current.setAttribute("aria-expanded", "true");
    heading.textContent = current.textContent;
    viewer.hidden = false;
    chooser.value = "";
    clearScore();
    revision++;
    notice.textContent = "";
    listScores();
    heading.focus();
  });
}

chooser.addEventListener("change", async () => {
  const file = chooser.files[0];
  if (!file) return;
  const localRevision = ++revision;
  const method = current.dataset.method;
  clearScore();
  scoreControls.hidden = true;
  notice.textContent = viewer.dataset.loading;
  try {
    indexArchive(new Uint8Array(await file.arrayBuffer()), method);
    if (localRevision === revision) listScores();
  } catch {
    if (localRevision === revision) notice.textContent = viewer.dataset.error;
  }
});

select.addEventListener("change", openScore);
