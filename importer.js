import { LEVELS, uid, normalizeText } from "./utils.js";
import { getAllCatalogWords, addWordToActive } from "./srs.js";

export const SAMPLE_CSV = `en;de;level;type;ex;exDe;hook
reliable;zuverlässig;B1;word;A modular setup is far more reliable.;Ein modularer Aufbau ist viel zuverlässiger.;Von rely on (sich verlassen auf)
cut corners;an der Qualität sparen;B2;idiom;;;Wörtlich: Ecken abschneiden
mitigate;abmildern / entschärfen;B2;word;Tests mitigate the risk of bugs.;Tests mindern das Risiko von Fehlern.;Typisch im Risikomanagement
endeavor;Bestreben / Unterfangen;C1;word;;;Gehobenes Wort für effort
`;

function detectDelimiter(headerLine) {
  const counts = { ";": (headerLine.match(/;/g) || []).length, "\t": (headerLine.match(/\t/g) || []).length, ",": (headerLine.match(/,/g) || []).length };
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

export function parseImportText(rawText, existingWords) {
  const text = String(rawText || "").trim();
  if (!text) return [];
  const existingSet = new Set(existingWords.map((w) => normalizeText(w.en)));

  // Try JSON first
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : (parsed.words || parsed.vocab || []);
      return arr.filter((x) => x && (x.en || x.english) && (x.de || x.german)).map((x) => {
        const en = String(x.en || x.english).trim();
        const de = String(x.de || x.german).trim();
        const isDup = existingSet.has(normalizeText(en));
        return {
          tempId: uid("imp"),
          en,
          de,
          level: LEVELS.includes(String(x.level || "").toUpperCase()) ? String(x.level).toUpperCase() : "B1",
          type: x.type === "idiom" ? "idiom" : "word",
          ex: String(x.ex || x.example || "").trim(),
          exDe: String(x.exDe || x.exampleDe || "").trim(),
          hook: String(x.hook || "").trim(),
          isDup,
          selected: !isDup
        };
      });
    } catch { /* fall through to delimited */ }
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const delim = detectDelimiter(lines[0]);
  const firstCols = splitDelimitedLine(lines[0], delim).map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) => ["en", "english", "englisch", "word", "wort"].includes(c));

  let idxMap = { en: 0, de: 1, level: 2, type: 3, ex: 4, exDe: 5, hook: 6 };
  let startRow = 0;
  if (hasHeader) {
    startRow = 1;
    const findIdx = (names) => firstCols.findIndex((c) => names.includes(c));
    idxMap = {
      en: Math.max(0, findIdx(["en", "english", "englisch", "word", "wort"])),
      de: findIdx(["de", "german", "deutsch", "translation", "bedeutung"]),
      level: findIdx(["level", "cefr", "ger", "niveau", "stufe"]),
      type: findIdx(["type", "typ", "kind"]),
      ex: findIdx(["ex", "example", "beispiel", "beispielsatz", "sentence"]),
      exDe: findIdx(["exde", "examplede", "beispiel_de", "übersetzung", "sentence_de"]),
      hook: findIdx(["hook", "merkhilfe", "hint", "notiz"])
    };
    if (idxMap.de < 0) idxMap.de = 1;
  }

  const rows = [];
  for (let i = startRow; i < lines.length; i++) {
    const cols = splitDelimitedLine(lines[i], delim);
    const en = (cols[idxMap.en] || "").trim();
    const de = (cols[idxMap.de] || "").trim();
    if (!en || !de) continue;
    const rawLvl = idxMap.level >= 0 ? (cols[idxMap.level] || "").toUpperCase() : "B1";
    const level = LEVELS.includes(rawLvl) ? rawLvl : "B1";
    const type = idxMap.type >= 0 && (cols[idxMap.type] || "").toLowerCase().includes("idiom") ? "idiom" : "word";
    const ex = idxMap.ex >= 0 ? (cols[idxMap.ex] || "").trim() : "";
    const exDe = idxMap.exDe >= 0 ? (cols[idxMap.exDe] || "").trim() : "";
    const hook = idxMap.hook >= 0 ? (cols[idxMap.hook] || "").trim() : "";
    const isDup = existingSet.has(normalizeText(en));
    rows.push({ tempId: uid("imp"), en, de, level, type, ex, exDe, hook, isDup, selected: !isDup });
  }
  return rows;
}

export function commitImportedWords(baseVocab, state, rows, destination = "active") {
  const existing = getAllCatalogWords(baseVocab, state);
  const existingSet = new Set(existing.map((w) => normalizeText(w.en)));
  const added = [];

  for (const r of rows) {
    if (!r.selected) continue;
    if (!r.en.trim() || !r.de.trim()) continue;
    if (destination === "active" && !r.ex.trim()) continue;
    if (existingSet.has(normalizeText(r.en))) continue;

    const word = {
      id: uid("cust"),
      level: LEVELS.includes(r.level) ? r.level : "B1",
      type: r.type === "idiom" ? "idiom" : "word",
      en: r.en.trim(),
      de: r.de.trim(),
      ex: r.ex.trim(),
      exDe: r.exDe.trim(),
      collocation: "",
      register: "neutral",
      hook: r.hook.trim(),
      source: "custom"
    };
    state.customWords.push(word);
    existingSet.add(normalizeText(word.en));
    if (destination === "active") addWordToActive(state, word.id);
    added.push(word);
  }
  return added;
}
