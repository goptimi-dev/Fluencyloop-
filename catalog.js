import { LEVELS, LEVEL_INDEX, normalizeText } from "./utils.js?v=7";
import { createCustomSlot, DEFAULT_EVP_TARGETS } from "./storage.js?v=7";

export const CATALOG_PATHS = {
  starter: {
    id: "starter",
    name: "FluencyLoop Starter (600 kuratierte Wörter)",
    shortName: "Starter (600)",
    badge: "Eingebaut",
    desc: "600 handkuratierte Wörter & Idioms (100 je Stufe A1–C2) mit deutschen Übersetzungen, Beispielsätzen und Merkhilfen.",
    expectedHint: "Kein Datei-Upload nötig – direkt eingebaut.",
    needsFiles: false
  },
  kelly: {
    id: "kelly",
    name: "Kelly Wordlist (~9.000 Wörter, ~1.500/Stufe)",
    shortName: "Kelly Wordlist",
    badge: "Open Source · ~1.500/Stufe",
    desc: "EU-Forschungsprojekt (Univ. Göteborg) mit ca. 1.500 Wörtern pro Lernniveau A1–C2, sortiert nach Häufigkeit (IPM/WPM). Direkt per 1-Klick online ladbar oder als eigene Datei.",
    expectedHint: "1-Klick Online-Download oder eigene Datei (en.json / kelly_en.csv / .tsv)",
    needsFiles: true
  },
  cefrj: {
    id: "cefrj",
    name: "CEFR-J + Octanove (~9.500 Wörter, A1–C2)",
    shortName: "CEFR-J + Octanove",
    badge: "Empfohlen · A1–C2",
    desc: "Wissenschaftliches Open-Language-Profile (Tokyo Univ. of Foreign Studies): CEFR-J (A1–B2) + Octanove (C1–C2). Direkt per 1-Klick inkl. EN–DE-Wörterbuch ladbar.",
    expectedHint: "1-Klick Online-Download oder eigene Dateien (cefrj-vocabulary-profile-1.5.csv + octanove-vocabulary-profile-c1c2-1.0.csv)",
    needsFiles: true
  },
  ngsl: {
    id: "ngsl",
    name: "NGSL + NAWL + BSL (~5.000+ Wörter, Frequenz)",
    shortName: "NGSL / NAWL / BSL",
    badge: "Open Source (CC BY-SA)",
    desc: "New General Service List (Alltag), Academic (NAWL) & Business (BSL). Mappt Häufigkeitsränge automatisch auf A1 (am häufigsten) bis C2 (selten/fachspezifisch).",
    expectedHint: "1-Klick Online-Download oder eigene Dateien (NGSL.csv + NAWL.csv + BSL.txt)",
    needsFiles: true
  }
};

export const ONLINE_CATALOG_SOURCES = {
  kelly: [
    {
      name: "kelly_en.json",
      urls: [
        "https://raw.githubusercontent.com/kotoshu/frequency-list-kelly/main/data/en.json",
        "https://cdn.jsdelivr.net/gh/kotoshu/frequency-list-kelly@main/data/en.json",
        "https://raw.githubusercontent.com/kotoshu/frequency-list-kelly/master/data/en.json",
        "https://cdn.jsdelivr.net/gh/kotoshu/frequency-list-kelly@master/data/en.json"
      ]
    }
  ],
  cefrj: [
    {
      name: "cefrj-vocabulary-profile-1.5.csv",
      urls: [
        "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/cefrj-vocabulary-profile-1.5.csv",
        "https://cdn.jsdelivr.net/gh/openlanguageprofiles/olp-en-cefrj@master/cefrj-vocabulary-profile-1.5.csv"
      ]
    },
    {
      name: "octanove-vocabulary-profile-c1c2-1.0.csv",
      urls: [
        "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv",
        "https://cdn.jsdelivr.net/gh/openlanguageprofiles/olp-en-cefrj@master/octanove-vocabulary-profile-c1c2-1.0.csv"
      ]
    }
  ],
  ngsl: [
    {
      name: "NGSL-1.01.csv",
      urls: [
        "https://raw.githubusercontent.com/koba-ninkigumi/ngsl/master/NGSL-1.01.csv",
        "https://cdn.jsdelivr.net/gh/koba-ninkigumi/ngsl@master/NGSL-1.01.csv"
      ]
    },
    {
      name: "NAWL-1.0.csv",
      urls: [
        "https://raw.githubusercontent.com/koba-ninkigumi/ngsl/master/NAWL-1.0.csv",
        "https://cdn.jsdelivr.net/gh/koba-ninkigumi/ngsl@master/NAWL-1.0.csv"
      ]
    },
    {
      name: "BSL-1.01.txt",
      urls: [
        "https://raw.githubusercontent.com/koba-ninkigumi/ngsl/master/BSL-1.01.txt",
        "https://cdn.jsdelivr.net/gh/koba-ninkigumi/ngsl@master/BSL-1.01.txt"
      ]
    }
  ]
};

export const ONLINE_DICT_SOURCES = [
  {
    name: "english_german.json",
    urls: [
      "https://raw.githubusercontent.com/hathibelagal/German-English-JSON-Dictionary/master/english_german.json",
      "https://cdn.jsdelivr.net/gh/hathibelagal/German-English-JSON-Dictionary@master/english_german.json"
    ]
  },
  {
    name: "german_english.json",
    urls: [
      "https://raw.githubusercontent.com/hathibelagal/German-English-JSON-Dictionary/master/german_english.json",
      "https://cdn.jsdelivr.net/gh/hathibelagal/German-English-JSON-Dictionary@master/german_english.json"
    ]
  }
];

export const DEFAULT_NGSL_BANDS = {
  a1Max: 500,
  a2Max: 1200,
  b1Max: 2100,
  b2Max: 3200,
  c1Max: 5000
};

async function fetchWithTimeout(url, ms = 18000) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    if (timer) clearTimeout(timer);
    throw err;
  }
}

async function fetchFirstOk(urls) {
  let lastErr = null;
  for (const url of urls) {
    try {
      return await fetchWithTimeout(url, 18000);
    } catch (err) {
      lastErr = new Error(`${url}: ${err?.message || err}`);
    }
  }
  throw lastErr || new Error("Download fehlgeschlagen");
}

export async function fetchOnlineDictionary(onProgress = null) {
  const merged = new Map();
  let loadedAny = false;
  for (const src of ONLINE_DICT_SOURCES) {
    try {
      if (onProgress) onProgress(`Lade EN–DE-Wörterbuch (${src.name})…`);
      const text = await fetchFirstOk(src.urls);
      const map = parseDictionaryText(text, src.name);
      for (const [k, v] of map.entries()) {
        if (!merged.has(k)) merged.set(k, v);
      }
      if (map.size > 0) loadedAny = true;
    } catch { /* fallback to next dict source */ }
  }
  return loadedAny ? merged : null;
}

export async function fetchOnlineCatalogBundle(pathId, includeDict = true, onProgress = null) {
  const defs = ONLINE_CATALOG_SOURCES[pathId];
  if (!defs || !defs.length) throw new Error(`Unbekannter Online-Pfad: ${pathId}`);

  if (onProgress) onProgress(`Lade ${CATALOG_PATHS[pathId]?.shortName || pathId} von GitHub/CDN…`);
  const filePromises = defs.map(async (d) => ({
    name: d.name,
    text: await fetchFirstOk(d.urls)
  }));
  const dictPromise = includeDict ? fetchOnlineDictionary(onProgress) : Promise.resolve(null);

  const [files, dictMap] = await Promise.all([
    Promise.all(filePromises),
    dictPromise
  ]);
  return { files, dictMap };
}

function detectDelim(line) {
  const counts = {
    "\t": (line.match(/\t/g) || []).length,
    ";": (line.match(/;/g) || []).length,
    ",": (line.match(/,/g) || []).length
  };
  if (counts["\t"] >= counts[";"] && counts["\t"] >= counts[","] && counts["\t"] > 0) return "\t";
  if (counts[";"] >= counts[","] && counts[";"] > 0) return ";";
  return ",";
}

function splitCsvLine(line, delim) {
  const out = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === delim && !inQ) {
      out.push(cur.trim()); cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeCefr(val) {
  const m = String(val || "").toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2)\b/);
  return m ? m[1] : null;
}

function cleanLemma(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/\s*\([^)]*\)\s*$/g, "").replace(/_\d+$/g, "").trim();
  if (s.includes("/") && s.length < 40) s = s.split("/")[0].trim();
  return s;
}

export function parseDictionaryText(rawText, filenameHint = "") {
  const dict = new Map();
  const text = String(rawText || "").trim();
  if (!text) return dict;
  const fname = String(filenameHint || "").toLowerCase();
  const isInvertedDeEn = fname.includes("german_english") || fname.includes("de-en") || fname.includes("deu-eng");

  const addEntry = (enRaw, deRaw) => {
    const en = cleanLemma(String(enRaw || "").replace(/^to\s+/i, "").replace(/\{[^}]*\}|\[[^\]]*\]/g, ""));
    const de = String(deRaw || "").replace(/\{[^}]*\}|\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
    if (!en || !de || en.length > 60) return;
    const key = normalizeText(en);
    if (!key) return;
    const prev = dict.get(key);
    if (!prev) {
      dict.set(key, de.slice(0, 90));
    } else if (!prev.toLowerCase().includes(de.toLowerCase()) && prev.length < 65) {
      dict.set(key, (prev + " / " + de).slice(0, 95));
    }
  };

  // 1. FreeDict TEI XML
  if (text.includes("<TEI") || text.includes("<entry")) {
    const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
    let m;
    while ((m = entryRe.exec(text)) !== null) {
      const block = m[1];
      const orthMatch = block.match(/<orth[^>]*>([^<]+)<\/orth>/i);
      if (!orthMatch) continue;
      const quotes = [];
      const qRe = /<(?:quote|tr)[^>]*>([^<]+)<\/(?:quote|tr)>/gi;
      let qm;
      while ((qm = qRe.exec(block)) !== null && quotes.length < 3) {
        const val = qm[1].trim();
        if (val && !quotes.includes(val)) quotes.push(val);
      }
      if (quotes.length) {
        if (isInvertedDeEn) {
          for (const enCand of quotes) addEntry(enCand, orthMatch[1]);
        } else {
          addEntry(orthMatch[1], quotes.join(" / "));
        }
      }
    }
    if (dict.size > 0) return dict;
  }

  // 2. JSON array or object map
  if (text.startsWith("[") || (text.startsWith("{") && !text.includes("\n{"))) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item) continue;
          const en = item.en || item.english || item.word || item.headword;
          const de = item.de || item.german || item.translation || (Array.isArray(item.translations) ? item.translations.slice(0, 3).join(" / ") : "");
          if (en && de) addEntry(en, de);
        }
      } else if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          const valStr = typeof v === "string" ? v : (Array.isArray(v) ? v.slice(0, 3).join(" / ") : "");
          if (!valStr) continue;
          if (isInvertedDeEn) {
            const enParts = valStr.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
            for (const ep of enParts.slice(0, 4)) addEntry(ep, k);
          } else {
            addEntry(k, valStr);
          }
        }
      }
      if (dict.size > 0) return dict;
    } catch { /* fall through */ }
  }

  // 3. JSONL (Kaikki / Wiktionary)
  if (text.startsWith("{") && text.includes("\n{")) {
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim().startsWith("{")) continue;
      try {
        const obj = JSON.parse(line);
        const en = obj.word || obj.en;
        if (!en) continue;
        let de = obj.de || obj.translation || "";
        if (!de && Array.isArray(obj.translations)) {
          de = obj.translations.filter((t) => t.lang_code === "de" || t.code === "de" || t.lang === "German").map((t) => t.word).filter(Boolean).slice(0, 3).join(" / ");
        }
        if (!de && Array.isArray(obj.senses)) {
          for (const s of obj.senses) {
            if (Array.isArray(s.translations)) {
              const deTr = s.translations.filter((t) => t.code === "de" || t.lang_code === "de" || t.lang === "German").map((t) => t.word).filter(Boolean);
              if (deTr.length) { de = deTr.slice(0, 3).join(" / "); break; }
            }
          }
        }
        if (de) addEntry(en, de);
      } catch { /* skip */ }
    }
    if (dict.size > 0) return dict;
  }

  // 4. TU Chemnitz Ding format ("deutsch :: englisch")
  if (text.includes(" :: ")) {
    const lines = text.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const parts = line.split(" :: ");
      if (parts.length < 2) continue;
      const deSide = parts[0].split("|")[0].split(";")[0].trim();
      const enCandidates = parts[1].split(/[|;]/).map((s) => s.trim()).filter(Boolean);
      for (const enC of enCandidates.slice(0, 3)) {
        if (enC.split(" ").length <= 3) addEntry(enC, deSide);
      }
    }
    if (dict.size > 0) return dict;
  }

  // 5. TSV / CSV / dict.cc plain text
  const lines = text.split(/\r?\n/);
  let delim = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    if (!delim) delim = detectDelim(line);
    const cols = splitCsvLine(line, delim);
    if (cols.length < 2) continue;
    const c0 = cols[0].toLowerCase();
    if (["en", "english", "word", "headword", "lemma", "de", "german"].includes(c0)) continue;
    if (isInvertedDeEn) addEntry(cols[1], cols[0]);
    else addEntry(cols[0], cols[1]);
  }
  return dict;
}

export function parseCatalogFiles({ pathId, files, dictMap = null, baseVocab = [], ngslBands = DEFAULT_NGSL_BANDS }) {
  const baseByKey = new Map();
  for (const w of baseVocab) baseByKey.set(normalizeText(w.en), w);

  const candidates = [];

  for (const fileObj of files) {
    const fname = String(fileObj.name || "").toLowerCase();
    const text = String(fileObj.text || "").trim();
    if (!text) continue;

    let subCorpus = "core";
    if (fname.includes("nawl") || fname.includes("academic")) subCorpus = "nawl";
    else if (fname.includes("bsl") || fname.includes("business")) subCorpus = "bsl";
    else if (fname.includes("octanove") || fname.includes("c1c2")) subCorpus = "octanove";

    // JSON catalog support (Kotoshu Kelly full_list / cefr_levels + generic JSON arrays)
    if (text.startsWith("[") || text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        let arr = Array.isArray(parsed)
          ? parsed
          : (parsed.full_list || parsed.words || parsed.vocab || parsed.entries || null);

        if (!arr && parsed && typeof parsed === "object") {
          const containerObj = parsed.cefr_levels || parsed.levels || parsed.tiers || {};
          arr = [];
          for (const [k, v] of Object.entries(containerObj)) {
            const lvl = normalizeCefr(k);
            if (!lvl) continue;
            const list = Array.isArray(v) ? v : (Array.isArray(v?.words) ? v.words : []);
            list.forEach((w, i) => {
              arr.push(typeof w === "string" ? { word: w, cefr: lvl, rank: i + 1 } : { ...w, cefr: w.cefr || lvl });
            });
          }
        }

        if (Array.isArray(arr) && arr.length > 0) {
          arr.forEach((item, idx) => {
            if (!item) return;
            const en = cleanLemma(typeof item === "string" ? item : (item.en || item.english || item.headword || item.word || item.lemma || item.item));
            if (!en) return;
            candidates.push({
              en,
              de: String(item.de || item.german || item.translation || "").trim(),
              cefr: normalizeCefr(item.level || item.cefr || item.CEFR),
              pos: String(item.pos || item.type || "").trim(),
              freq: Number(item.ipm || item.wpm || item.sfi || item.frequency || item.freq || 0) || 0,
              rank: Number(item.rank || item.index || (idx + 1)) || (idx + 1),
              ex: String(item.ex || item.example || "").trim(),
              exDe: String(item.exDe || item.exampleDe || "").trim(),
              hook: String(item.hook || "").trim(),
              subCorpus
            });
          });
          continue;
        }
      } catch { /* fall through to CSV */ }
    }

    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (!lines.length) continue;

    const delim = detectDelim(lines[0]);
    const headerCols = splitCsvLine(lines[0], delim).map((c) => c.toLowerCase().replace(/[^a-z0-9_ -]/g, "").trim());
    const hasHeader = headerCols.some((c) => [
      "headword", "word", "lemma", "item", "en", "english", "cefr", "level", "pos", "sfi", "rank", "wpm", "ipm", "frequency"
    ].includes(c));

    // Exact match for short keys (<=3 chars) so "de" never matches "grade"/"index"/"order"
    const findCol = (names) => headerCols.findIndex((c) =>
      names.some((n) => (n.length <= 3 ? c === n : (c === n || c.includes(n))))
    );

    let idx = { en: 0, de: -1, cefr: -1, pos: -1, freq: -1, rank: -1, ex: -1, exDe: -1 };
    let startRow = 0;

    if (hasHeader) {
      startRow = 1;
      idx.en = Math.max(0, findCol(["headword", "lemma", "item", "word", "english", "en"]));
      idx.de = findCol(["german", "deutsch", "translation", "de", "meaning", "bedeutung"]);
      idx.cefr = findCol(["cefr", "level", "ger", "stufe"]);
      idx.pos = findCol(["pos", "part of speech", "word class", "type"]);
      idx.freq = findCol(["ipm", "wpm", "sfi", "freq", "frequency", "adjusted"]);
      idx.rank = findCol(["rank", "order", "number"]);
      idx.ex = findCol(["example", "sentence", "ex"]);
      idx.exDe = findCol(["exde", "example_de", "sentence_de"]);
    } else {
      if (pathId === "cefrj") idx = { en: 0, pos: 1, cefr: 2, de: -1, freq: -1, rank: -1, ex: -1, exDe: -1 };
      else if (pathId === "kelly") idx = { en: 0, cefr: 1, pos: 2, freq: 3, de: 4, rank: -1, ex: -1, exDe: -1 };
      else idx = { en: 0, rank: 1, freq: 2, de: -1, cefr: -1, pos: -1, ex: -1, exDe: -1 };
    }

    let rowRank = 0;
    for (let i = startRow; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i], delim);
      const rawEn = cols[idx.en] || "";
      const en = cleanLemma(rawEn);
      if (!en || en.length > 60 || /^\d+$/.test(en)) continue;
      rowRank++;

      let cefr = idx.cefr >= 0 ? normalizeCefr(cols[idx.cefr]) : null;
      if (!cefr && pathId !== "ngsl") {
        for (const c of cols) {
          const found = normalizeCefr(c);
          if (found) { cefr = found; break; }
        }
      }

      const rawFreq = idx.freq >= 0 ? parseFloat(String(cols[idx.freq] || "").replace(",", ".")) : NaN;
      const rawRank = idx.rank >= 0 ? parseInt(String(cols[idx.rank] || ""), 10) : NaN;
      let de = idx.de >= 0 ? (cols[idx.de] || "").trim() : "";
      if (normalizeCefr(de)) de = "";

      candidates.push({
        en,
        de,
        cefr,
        pos: idx.pos >= 0 ? (cols[idx.pos] || "").trim() : "",
        freq: Number.isFinite(rawFreq) ? rawFreq : 0,
        rank: Number.isFinite(rawRank) && rawRank > 0 ? rawRank : rowRank,
        ex: idx.ex >= 0 ? (cols[idx.ex] || "").trim() : "",
        exDe: idx.exDe >= 0 ? (cols[idx.exDe] || "").trim() : "",
        hook: "",
        subCorpus
      });
    }
  }

  // NGSL/NAWL/BSL scientific frequency -> CEFR mapping (most frequent = A1 -> rare/specialized = C2)
  if (pathId === "ngsl") {
    const coreItems = candidates.filter((c) => c.subCorpus === "core");
    const specItems = candidates.filter((c) => c.subCorpus === "nawl" || c.subCorpus === "bsl");

    const hasCoreFreq = coreItems.some((c) => c.freq > 0);
    coreItems.sort((a, b) => hasCoreFreq ? (b.freq - a.freq) : (a.rank - b.rank));

    const bands = { ...DEFAULT_NGSL_BANDS, ...(ngslBands || {}) };
    coreItems.forEach((item, idx) => {
      if (item.cefr) return;
      const r = idx + 1;
      item.computedRank = r;
      if (r <= bands.a1Max) item.cefr = "A1";
      else if (r <= bands.a2Max) item.cefr = "A2";
      else if (r <= bands.b1Max) item.cefr = "B1";
      else if (r <= bands.b2Max) item.cefr = "B2";
      else if (r <= bands.c1Max) item.cefr = "C1";
      else item.cefr = "C2";
    });

    const hasSpecFreq = specItems.some((c) => c.freq > 0);
    specItems.sort((a, b) => hasSpecFreq ? (b.freq - a.freq) : (a.rank - b.rank));
    const totalSpec = Math.max(1, specItems.length);
    specItems.forEach((item, idx) => {
      if (item.cefr) return;
      item.computedRank = coreItems.length + idx + 1;
      const pct = idx / totalSpec;
      if (pct < 0.45) item.cefr = "B2";
      else if (pct < 0.80) item.cefr = "C1";
      else item.cefr = "C2";
    });
  }

  // Deduplicate by normalized English lemma: keep lowest CEFR level
  const merged = new Map();
  for (const c of candidates) {
    const key = normalizeText(c.en);
    if (!key) continue;
    const lvl = c.cefr || (c.subCorpus === "octanove" ? "C1" : "B1");
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...c, cefr: lvl });
    } else {
      if (LEVEL_INDEX[lvl] < LEVEL_INDEX[existing.cefr]) existing.cefr = lvl;
      if (!existing.de && c.de) existing.de = c.de;
      if (!existing.ex && c.ex) existing.ex = c.ex;
      if (!existing.exDe && c.exDe) existing.exDe = c.exDe;
      if (c.freq > existing.freq) existing.freq = c.freq;
    }
  }

  const words = [];
  let translatedCount = 0;
  let enrichedFromStarter = 0;
  let untranslatedCount = 0;
  const perLevelCounts = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };

  const sortedCandidates = Array.from(merged.values()).sort((a, b) => {
    const ld = LEVEL_INDEX[a.cefr] - LEVEL_INDEX[b.cefr];
    if (ld !== 0) return ld;
    if (a.freq !== b.freq) return b.freq - a.freq;
    return (a.computedRank || a.rank || 99999) - (b.computedRank || b.rank || 99999);
  });

  for (const item of sortedCandidates) {
    const key = normalizeText(item.en);
    const starterHit = baseByKey.get(key);
    const dictHit = dictMap ? dictMap.get(key) : null;

    let de = item.de || (starterHit ? starterHit.de : "") || dictHit || "";
    if (de) translatedCount++;
    else {
      untranslatedCount++;
      de = "(noch ohne DE-Übersetzung)";
    }

    const ex = item.ex || (starterHit ? starterHit.ex : "");
    const exDe = item.exDe || (starterHit ? starterHit.exDe : "");
    const hook = item.hook || (starterHit ? starterHit.hook : (item.pos ? `Wortart: ${item.pos}` : ""));
    if (starterHit) enrichedFromStarter++;

    perLevelCounts[item.cefr] = (perLevelCounts[item.cefr] || 0) + 1;
    const seq = perLevelCounts[item.cefr];

    words.push({
      id: `${pathId}_${item.cefr.toLowerCase()}_${String(seq).padStart(4, "0")}`,
      level: item.cefr,
      type: item.en.includes(" ") ? "idiom" : "word",
      en: item.en,
      de,
      ex,
      exDe,
      collocation: starterHit ? starterHit.collocation : "",
      register: item.subCorpus === "nawl" ? "akademisch" : item.subCorpus === "bsl" ? "business" : (starterHit ? starterHit.register : "neutral"),
      hook,
      pos: item.pos || "",
      source: pathId
    });
  }

  return {
    pathId,
    words,
    stats: {
      total: words.length,
      perLevel: perLevelCounts,
      translatedCount,
      untranslatedCount,
      enrichedFromStarter
    }
  };
}

export function activateCatalogPath({ container, state, baseVocab, parsedCatalog, carryOverProgress = true }) {
  const pathMeta = CATALOG_PATHS[parsedCatalog.pathId] || { shortName: parsedCatalog.pathId };
  const prevName = state.activeCatalogName || "Starter (600)";
  createCustomSlot(container, `Auto-Backup (${prevName})`, state);

  const oldProgressByEn = new Map();
  if (carryOverProgress) {
    const oldAll = new Map();
    for (const w of baseVocab) oldAll.set(w.id, w);
    for (const w of (state.catalogWords || [])) oldAll.set(w.id, w);
    for (const w of (state.customWords || [])) oldAll.set(w.id, w);
    for (const [wid, prog] of Object.entries(state.vocabProgress || {})) {
      const wObj = oldAll.get(wid);
      if (wObj && prog) oldProgressByEn.set(normalizeText(wObj.en), prog);
    }
  }

  state.activeCatalogPath = parsedCatalog.pathId;
  state.activeCatalogName = `${pathMeta.shortName} (${parsedCatalog.stats.total.toLocaleString("de-DE")} Wörter)`;
  state.catalogReplaceBase = true;
  state.catalogWords = parsedCatalog.words;

  const nextProgress = {};
  let carriedCount = 0;
  for (const w of parsedCatalog.words) {
    const prev = oldProgressByEn.get(normalizeText(w.en));
    if (prev) {
      nextProgress[w.id] = { ...prev };
      carriedCount++;
    }
  }
  for (const cw of (state.customWords || [])) {
    if (state.vocabProgress[cw.id]) nextProgress[cw.id] = state.vocabProgress[cw.id];
  }
  state.vocabProgress = nextProgress;

  // Set exact CEFR target sizes to the REAL loaded level counts!
  for (const lvl of LEVELS) {
    const cnt = parsedCatalog.stats.perLevel[lvl] || 0;
    state.evpTargets[lvl] = cnt > 0 ? cnt : DEFAULT_EVP_TARGETS[lvl];
  }

  return { carriedCount, total: parsedCatalog.stats.total };
}

export function enrichActiveCatalogWithDict(state, dictMap) {
  if (!dictMap || dictMap.size === 0 || !Array.isArray(state.catalogWords)) return 0;
  let updated = 0;
  for (const w of state.catalogWords) {
    const isMissing = !w.de || w.de === "(noch ohne DE-Übersetzung)" || normalizeText(w.de) === normalizeText(w.en);
    if (!isMissing) continue;
    const hit = dictMap.get(normalizeText(w.en));
    if (hit) {
      w.de = hit;
      updated++;
    }
  }
  return updated;
}

export function resetToStarterCatalog(container, state, baseVocab) {
  const prevName = state.activeCatalogName || "Externer Katalog";
  if (state.catalogReplaceBase && (state.catalogWords || []).length > 0) {
    createCustomSlot(container, `Auto-Backup (${prevName})`, state);
  }
  const oldProgressByEn = new Map();
  const oldById = new Map((state.catalogWords || []).map((w) => [w.id, w]));
  for (const [wid, prog] of Object.entries(state.vocabProgress || {})) {
    const wObj = oldById.get(wid);
    if (wObj && prog) oldProgressByEn.set(normalizeText(wObj.en), prog);
  }

  state.activeCatalogPath = "starter";
  state.activeCatalogName = "FluencyLoop Starter (600 Wörter)";
  state.catalogReplaceBase = false;
  state.catalogWords = [];
  state.evpTargets = { ...DEFAULT_EVP_TARGETS };

  const nextProgress = {};
  for (const w of baseVocab) {
    const hit = oldProgressByEn.get(normalizeText(w.en));
    if (hit) nextProgress[w.id] = { ...hit };
  }
  for (const cw of (state.customWords || [])) {
    if (state.vocabProgress[cw.id]) nextProgress[cw.id] = state.vocabProgress[cw.id];
  }
  state.vocabProgress = nextProgress;
}
