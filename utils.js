export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const LEVEL_INDEX = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };
export const DAY_MS = 86400000;
export const WINDOW_DAYS = 90;

export function esc(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fmtPct(num, digits = 1) {
  if (!Number.isFinite(num) || num <= 0) return "0 %";
  if (num > 0 && num < 0.1) return num.toFixed(2).replace(".", ",") + " %";
  return num.toFixed(digits).replace(".", ",") + " %";
}

export function fmtTime(ts) {
  const d = new Date(ts || Date.now());
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export function fmtDate(ts) {
  const d = new Date(ts || Date.now());
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const CONTRACTIONS = [
  [/\bi'm\b/g, "i am"], [/\byou're\b/g, "you are"], [/\bhe's\b/g, "he is"],
  [/\bshe's\b/g, "she is"], [/\bit's\b/g, "it is"], [/\bwe're\b/g, "we are"],
  [/\bthey're\b/g, "they are"], [/\bdon't\b/g, "do not"], [/\bdoesn't\b/g, "does not"],
  [/\bdidn't\b/g, "did not"], [/\bwon't\b/g, "will not"], [/\bcan't\b/g, "cannot"],
  [/\bcouldn't\b/g, "could not"], [/\bwouldn't\b/g, "would not"], [/\bshouldn't\b/g, "should not"],
  [/\bhaven't\b/g, "have not"], [/\bhasn't\b/g, "has not"], [/\bhadn't\b/g, "had not"],
  [/\bisn't\b/g, "is not"], [/\baren't\b/g, "are not"], [/\bwasn't\b/g, "was not"],
  [/\bweren't\b/g, "were not"], [/\bi've\b/g, "i have"], [/\bi'll\b/g, "i will"],
  [/\bi'd\b/g, "i would"], [/\blet's\b/g, "let us"]
];

export function normalizeText(str) {
  let s = String(str || "").toLowerCase().trim()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:"()„“‚‘—–-]/g, " ")
    .replace(/\s+/g, " ");
  for (const [re, rep] of CONTRACTIONS) s = s.replace(re, rep);
  return s.replace(/\s+/g, " ").trim();
}

export function wordDiffHtml(target, actual) {
  const tWords = normalizeText(target).split(" ").filter(Boolean);
  const aWords = normalizeText(actual).split(" ").filter(Boolean);
  const aSet = new Set(aWords);
  const tSet = new Set(tWords);
  const parts = tWords.map((w) =>
    aSet.has(w)
      ? `<span class="diff-ok">${esc(w)}</span>`
      : `<span class="diff-miss">${esc(w)}</span>`
  );
  const extras = aWords.filter((w) => !tSet.has(w)).map((w) => `<span class="diff-extra">+${esc(w)}</span>`);
  return parts.join(" ") + (extras.length ? " &nbsp; " + extras.join(" ") : "");
}

export function sentenceSimilarity(userInput, acceptedList, keywords = []) {
  const normUser = normalizeText(userInput);
  if (!normUser) return { ok: false, score: 0, best: acceptedList[0] || "" };
  let bestScore = 0;
  let bestTarget = acceptedList[0] || "";

  for (const cand of acceptedList) {
    const normCand = normalizeText(cand);
    if (normUser === normCand) return { ok: true, score: 1, best: cand };
    const uTokens = normUser.split(" ").filter(Boolean);
    const cTokens = normCand.split(" ").filter(Boolean);
    const cSet = new Set(cTokens);
    const uSet = new Set(uTokens);
    let overlap = 0;
    for (const w of cSet) if (uSet.has(w)) overlap++;
    const recall = cSet.size ? overlap / cSet.size : 0;
    const prec = uSet.size ? overlap / uSet.size : 0;
    const f1 = (recall + prec) ? (2 * recall * prec) / (recall + prec) : 0;
    if (f1 > bestScore) {
      bestScore = f1;
      bestTarget = cand;
    }
  }

  let kwPass = true;
  if (keywords && keywords.length) {
    const hit = keywords.filter((k) => normUser.includes(normalizeText(k))).length;
    kwPass = hit >= Math.ceil(keywords.length * 0.65);
  }
  return { ok: bestScore >= 0.72 && kwPass, score: bestScore, best: bestTarget };
}

export function showToast(msg) {
  const box = document.getElementById("toast-container");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s";
    setTimeout(() => el.remove(), 260);
  }, 2800);
}

export function downloadFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 200);
}
