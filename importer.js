import { LEVELS, uid, normalizeText } from "./utils.js?v=4";
import { getAllCatalogWords, addWordToActive } from "./srs.js?v=4";

export const SAMPLE_CSV = `en;de;level;type;ex;exDe;hook
reliable;zuverlässig;B1;word;A modular setup is far more reliable.;Ein modularer Aufbau ist viel zuverlässiger.;Von rely on (sich verlassen auf)
cut corners;an der Qualität sparen;B2;idiom;;;Wörtlich: Ecken abschneiden
mitigate;abmildern / entschärfen;B2;word;Tests mitigate the risk of bugs.;Tests mindern das Risiko von Fehlern.;Typisch im Risikomanagement
endeavor;Bestreben / Unterfangen;C1;word;;;Gehobenes Wort für effort
`;

function detectDelimiter(headerLine) {
  const counts = {
    ";": (headerLine.match(/;/g) || []).length,
    "\t": (headerLine.match(/\t/g) || []).length,
    ",": (headerLine.match(/,/g) || []).length
  };
  if (counts["\t"] >= counts[";"] && counts["\t"] >= counts[","] && counts["\t"] > 0) return "\t";
  if (counts[";"] >= counts[","] && counts[";"] > 0) return ";";
  return ",";
}

function splitDelimitedLine(line, delim) {
  const out = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === delim && !inQuotes) {
      out.push(cur.trim()); cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseImportText(rawText, existingWords, defaultLevel = "B1") {
  const text = String(rawText || "").trim();
  if (!text) return [];
  const fallbackLvl = LEVELS.includes(defaultLevel) ? defaultLevel : "B1";
  const existingSet = new Set(existingWords.map((w) => normalizeText(w.en)));
  const seenInBatch = new Set();

  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : (parsed.words || parsed.vocab || []);
      const out = [];
      for (const x of arr) {
        if (!x || !(x.en || x.english || x.word)) continue;
        const en = String(x.en || x.english || x.word).trim();
        const de = String(x.de || x.german || x.translation || en).trim();
        const key = normalizeText(en);
        if (!key) continue;
        const isDup = existingSet.has(key) || seenInBatch.has(key);
        seenInBatch.add(key);
        const rawLvl = String(x.level || x.cefr || "").toUpperCase().trim();
        out.push({
          tempId: uid("imp"),
          en,
          de,
          level: LEVELS.includes(rawLvl) ? rawLvl : fallbackLvl,
          type: x.type === "idiom" ? "idiom" : "word",
          ex: String(x.ex || x.example || "").trim(),
          exDe: String(x.exDe || x.exampleDe || "").trim(),
          hook: String(x.hook || "").trim(),
          isDup,
          selected: !isDup
        });
      }
      return out;
    } catch { /* fall through to delimited */ }
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const delim = detectDelimiter(lines[0]);
  const firstCols = splitDelimitedLine(lines[0], delim).map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) => ["en", "english", "englisch", "word", "wort", "headword"].includes(c));

  let idxMap = { en: 0, de: 1, level: 2, type: 3, ex: 4, exDe: 5, hook: 6 };
  let startRow = 0;
  if (hasHeader) {
    startRow = 1;
    const findIdx = (names) => firstCols.findIndex((c) => names.includes(c));
    idxMap = {
      en: Math.max(0, findIdx(["en", "english", "englisch", "word", "wort", "headword"])),
      de: findIdx(["de", "german", "deutsch", "translation", "bedeutung"]),
      level: findIdx(["level", "cefr", "ger", "niveau", "stufe"]),
      type: findIdx(["type", "typ", "kind", "pos"]),
      ex: findIdx(["ex", "example", "beispiel", "beispielsatz", "sentence"]),
      exDe: findIdx(["exde", "examplede", "beispiel_de", "übersetzung", "sentence_de"]),
      hook: findIdx(["hook", "merkhilfe", "hint", "notiz"])
    };
  }

  const rows = [];
  for (let i = startRow; i < lines.length; i++) {
    const cols = splitDelimitedLine(lines[i], delim);
    const en = (cols[idxMap.en] || "").trim();
    if (!en) continue;
    // Support 2-col (en;de), 3-col (en;de;level) or even 2-col (en;level) lists cleanly
    let de = idxMap.de >= 0 ? (cols[idxMap.de] || "").trim() : "";
    let rawLvl = idxMap.level >= 0 ? (cols[idxMap.level] || "").toUpperCase().trim() : "";
    if (!hasHeader && LEVELS.includes(de.toUpperCase()) && !rawLvl) {
      rawLvl = de.toUpperCase();
      de = en;
    }
    if (!de) de = en;
    const level = LEVELS.includes(rawLvl) ? rawLvl : fallbackLvl;
    const type = idxMap.type >= 0 && (cols[idxMap.type] || "").toLowerCase().includes("idiom") ? "idiom" : "word";
    const ex = idxMap.ex >= 0 ? (cols[idxMap.ex] || "").trim() : "";
    const exDe = idxMap.exDe >= 0 ? (cols[idxMap.exDe] || "").trim() : "";
    const hook = idxMap.hook >= 0 ? (cols[idxMap.hook] || "").trim() : "";
    const key = normalizeText(en);
    const isDup = existingSet.has(key) || seenInBatch.has(key);
    seenInBatch.add(key);
    rows.push({ tempId: uid("imp"), en, de, level, type, ex, exDe, hook, isDup, selected: !isDup });
  }
  return rows;
}

export function commitImportedWords(baseVocab, state, rows, destination = "active", autoActivatePool = false) {
  const existing = getAllCatalogWords(baseVocab, state);
  const existingSet = new Set(existing.map((w) => normalizeText(w.en)));
  const added = [];

  for (const r of rows) {
    if (!r.selected) continue;
    const en = String(r.en || "").trim();
    const de = String(r.de || "").trim();
    const ex = String(r.ex || "").trim();
    if (!en || !de) continue;
    if (destination === "active" && !ex) continue;
    const key = normalizeText(en);
    if (existingSet.has(key)) continue;

    const word = {
      id: uid("cust"),
      level: LEVELS.includes(r.level) ? r.level : "B1",
      type: r.type === "idiom" ? "idiom" : "word",
      en,
      de,
      ex,
      exDe: String(r.exDe || "").trim(),
      collocation: "",
      register: "neutral",
      hook: String(r.hook || "").trim(),
      source: "custom"
    };
    state.customWords.push(word);
    existingSet.add(key);
    if (destination === "active" || autoActivatePool) addWordToActive(state, word.id);
    added.push(word);
  }
  return added;
}
