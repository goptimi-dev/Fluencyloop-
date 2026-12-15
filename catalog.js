import { LEVELS, LEVEL_INDEX, normalizeText } from "./utils.js?v=3";
import { createCustomSlot, DEFAULT_EVP_TARGETS } from "./storage.js?v=3";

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
  cefrj: {
    id: "cefrj",
    name: "CEFR-J + Octanove (~9.500 Wörter, A1–C2)",
    shortName: "CEFR-J + Octanove",
    badge: "Empfohlen",
    desc: "Wissenschaftliche CEFR-Liste (Tokyo Univ. of Foreign Studies): CEFR-J (A1–B2) + Octanove (C1–C2). Mit optionaler EN–DE-Wörterbuchdatei werden deutsche Übersetzungen automatisch zugeordnet.",
    expectedHint: "Dateien: cefrj-vocabulary-profile-1.5.csv (+ optional octanove-vocabulary-profile-c1c2-1.0.csv)",
    needsFiles: true
  },
  kelly: {
    id: "kelly",
    name: "Kelly Wordlist (~9.000 Wörter, A1–C2)",
    shortName: "Kelly Wordlist",
    badge: "Open Source (CC BY-SA)",
    desc: "EU-Forschungsprojekt (Univ. Göteborg) mit ~1.500 Wörtern je Stufe A1–C2, sortiert nach Worthäufigkeit (WPM). Erkennt sowohl zweisprachige als auch englische Kelly-CSVs (+ optionales EN–DE-Wörterbuch).",
    expectedHint: "Datei: kelly_en.csv / kelly_english.tsv (CSV, TSV oder JSON)",
    needsFiles: true
  },
  ngsl: {
    id: "ngsl",
    name: "NGSL + NAWL + BSL (~5.000+ Wörter, Frequenz-Mapping)",
    shortName: "NGSL / NAWL / BSL",
    badge: "Open Source (CC BY-SA)",
    desc: "New General Service List (Alltag), Academic (NAWL) & Business (BSL). Mappt Häufigkeitsränge automatisch auf A1 (am häufigsten) bis C2 (selten/fachspezifisch).",
    expectedHint: "Dateien: NGSL.csv (+ optional NAWL.csv und/oder BSL.csv – alle zusammen auswählbar)",
    needsFiles: true
  }
};

// Default frequency rank cutoffs for NGSL core vocabulary (1 = most frequent -> A1!)
export const DEFAULT_NGSL_BANDS = {
  a1Max: 500,   // Rang 1–500 -> A1 (häufigste Kernwörter)
  a2Max: 1200,  // Rang 501–1.200 -> A2
  b1Max: 2100,  // Rang 1.201–2.100 -> B1
  b2Max: 3200,  // Rang 2.101–3.200 -> B2
  c1Max: 5000   // Rang 3.201–5.000 -> C1, darüber -> C2
};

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
  // Remove trailing homograph numbers or parenthetical notes like "bank (1)" or "lead_1"
  s = s.replace(/\s*\([^)]*\)\s*$/g, "").replace(/_\d+$/g, "").trim();
  // If slash-separated variants like "color/colour", take primary headword
  if (s.includes("/") && s.length < 40) s = s.split("/")[0].trim();
  return s;
}

// Parse an open EN->DE dictionary file (FreeDict TEI XML, TSV, CSV, dict.cc, JSON/JSONL)
export function parseDictionaryText(rawText) {
  const dict = new Map();
  const text = String(rawText || "").trim();
  if (!text) return dict;

  const addEntry = (enRaw, deRaw) => {
    const en = cleanLemma(enRaw);
    const de = String(deRaw || "").replace(/\s+/g, " ").trim();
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

  // 1. FreeDict TEI XML (<entry>...<orth>word</orth>...<quote>Übersetzung</quote>...</entry>)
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
      if (quotes.length) addEntry(orthMatch[1], quotes.join(" / "));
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
          if (typeof v === "string") addEntry(k, v);
          else if (Array.isArray(v)) addEntry(k, v.slice(0, 3).join(" / "));
        }
      }
      if (dict.size > 0) return dict;
    } catch { /* fall through */ }
  }

  // 3. JSONL (e.g. Kaikki.org Wiktionary extract)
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
          const deTr = obj.translations.filter((t) => t.lang_code === "de" || t.code === "de" || t.lang === "German").map((t) => t.word).filter(Boolean);
          de = deTr.slice(0, 3).join(" / ");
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
      } catch { /* skip malformed line */ }
    }
    if (dict.size > 0) return dict;
  }

  // 4. TSV / CSV / dict.cc plain text
  const lines = text.split(/\r?\n/);
  let delim = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    if (!delim) delim = detectDelim(line);
    const cols = splitCsvLine(line, delim);
    if (cols.length < 2) continue;
    const c0 = cols[0].toLowerCase();
    if (["en", "english", "word", "headword", "lemma"].includes(c0)) continue;
    // Strip bracketed grammar tags like "{m}" or "[coll.]" from dict.cc exports
    const enClean = cols[0].replace(/\{[^}]*\}|\[[^\]]*\]/g, "").trim();
    const deClean = cols[1].replace(/\{[^}]*\}|\[[^\]]*\]/g, "").trim();
    if (enClean && deClean) addEntry(enClean, deClean);
  }
  return dict;
}

// Parse one or more uploaded catalog files according to path ("cefrj" | "kelly" | "ngsl")
export function parseCatalogFiles({ pathId, files, dictMap = null, baseVocab = [], ngslBands = DEFAULT_NGSL_BANDS }) {
  const baseByKey = new Map();
  for (const w of baseVocab) baseByKey.set(normalizeText(w.en), w);

  // Collect raw parsed candidates across all uploaded files
  const candidates = [];

  for (const fileObj of files) {
    const fname = String(fileObj.name || "").toLowerCase();
    const text = String(fileObj.text || "").trim();
    if (!text) continue;

    // Detect sub-corpus for NGSL/NAWL/BSL based on filename
    let subCorpus = "core";
    if (fname.includes("nawl") || fname.includes("academic")) subCorpus = "nawl";
    else if (fname.includes("bsl") || fname.includes("business")) subCorpus = "bsl";
    else if (fname.includes("octanove") || fname.includes("c1c2")) subCorpus = "octanove";

    // JSON catalog support
    if (text.startsWith("[") || text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        const arr = Array.isArray(parsed) ? parsed : (parsed.words || parsed.vocab || []);
        arr.forEach((item, idx) => {
          const en = cleanLemma(item.en || item.english || item.headword || item.word || item.lemma || item.item);
          if (!en) return;
          candidates.push({
            en,
            de: String(item.de || item.german || item.translation || "").trim(),
            cefr: normalizeCefr(item.level || item.cefr || item.CEFR),
            pos: String(item.pos || item.type || "").trim(),
            freq: Number(item.wpm || item.sfi || item.frequency || item.freq || 0) || 0,
            rank: Number(item.rank || item.index || (idx + 1)) || (idx + 1),
            ex: String(item.ex || item.example || "").trim(),
            exDe: String(item.exDe || item.exampleDe || "").trim(),
            hook: String(item.hook || "").trim(),
            subCorpus
          });
        });
        continue;
      } catch { /* fall through to CSV */ }
    }

    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (!lines.length) continue;

    const delim = detectDelim(lines[0]);
    const headerCols = splitCsvLine(lines[0], delim).map((c) => c.toLowerCase().replace(/[^a-z0-9_ -]/g, "").trim());
    const hasHeader = headerCols.some((c) => [
      "headword", "word", "lemma", "item", "en", "english", "cefr", "level", "pos", "sfi", "rank", "wpm", "frequency"
    ].includes(c));

    const findCol = (names) => headerCols.findIndex((c) => names.some((n) => c === n || c.includes(n)));
    let idx = { en: 0, de: -1, cefr: -1, pos: -1, freq: -1, rank: -1, ex: -1, exDe: -1 };
    let startRow = 0;

    if (hasHeader) {
      startRow = 1;
      idx.en = Math.max(0, findCol(["headword", "lemma", "item", "word", "english", "en"]));
      idx.de = findCol(["german", "deutsch", "translation", "de", "meaning", "bedeutung"]);
      idx.cefr = findCol(["cefr", "level", "ger", "grade", "stufe"]);
      idx.pos = findCol(["pos", "part of speech", "word class", "type"]);
      idx.freq = findCol(["wpm", "sfi", "freq", "frequency", "adjusted"]);
      idx.rank = findCol(["rank", "id", "order", "number"]);
      idx.ex = findCol(["example", "sentence", "ex"]);
      idx.exDe = findCol(["exde", "example_de", "sentence_de"]);
    } else {
      // Headerless heuristic by path
      if (pathId === "cefrj") idx = { en: 0, pos: 1, cefr: 2, de: 3, freq: -1, rank: -1, ex: -1, exDe: -1 };
      else if (pathId === "kelly") idx = { en: 0, cefr: 1, pos: 2, freq: 3, de: 4, rank: -1, ex: -1, exDe: -1 };
      else idx = { en: 0, rank: 1, freq: 2, de: 3, cefr: -1, pos: -1, ex: -1, exDe: -1 };
    }

    let rowRank = 0;
    for (let i = startRow; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i], delim);
      const rawEn = cols[idx.en] || "";
      const en = cleanLemma(rawEn);
      if (!en || en.length > 60 || /^\d+$/.test(en)) continue;
      rowRank++;

      let cefr = idx.cefr >= 0 ? normalizeCefr(cols[idx.cefr]) : null;
      // Fallback: scan any column for CEFR tag if headerless or column shifted
      if (!cefr && pathId !== "ngsl") {
        for (const c of cols) {
          const found = normalizeCefr(c);
          if (found) { cefr = found; break; }
        }
      }

      const rawFreq = idx.freq >= 0 ? parseFloat(String(cols[idx.freq] || "").replace(",", ".")) : NaN;
      const rawRank = idx.rank >= 0 ? parseInt(String(cols[idx.rank] || ""), 10) : NaN;
      let de = idx.de >= 0 ? (cols[idx.de] || "").trim() : "";
      if (normalizeCefr(de)) de = ""; // Don't accidentally treat CEFR badge as German translation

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

  // Assign CEFR levels for NGSL/NAWL/BSL via scientific frequency bands (most frequent = A1 -> rare = C2!)
  if (pathId === "ngsl") {
    const coreItems = candidates.filter((c) => c.subCorpus === "core");
    const specItems = candidates.filter((c) => c.subCorpus === "nawl" || c.subCorpus === "bsl");

    // Sort core by frequency descending if present, else by rank ascending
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

    // Map NAWL (academic) & BSL (business) across B2 (top 45%), C1 (mid 35%), C2 (bottom 20%)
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

  // Deduplicate by normalized English lemma: keep lowest CEFR level (first encountered/core sense)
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

  // Build final FluencyLoop word objects, enriching from uploaded dictionary AND built-in 600 curated starter words
  const words = [];
  let translatedCount = 0;
  let enrichedFromStarter = 0;
  let untranslatedCount = 0;
  const perLevelCounts = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };

  // Sort within each level by frequency desc / rank asc so pulling 100 words gives the most important ones first!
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

    let de = item.de || dictHit || (starterHit ? starterHit.de : "");
    let hasTranslation = Boolean(de);
    if (hasTranslation) translatedCount++;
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

// Cleanly switch the active catalog path:
// 1) Automatically snapshots current state into a backup slot
// 2) Optionally carries over SRS progress for matching English words
// 3) Sets exact evpTargets = real level word counts of the new catalog!
export function activateCatalogPath({ container, state, baseVocab, parsedCatalog, carryOverProgress = true }) {
  const pathMeta = CATALOG_PATHS[parsedCatalog.pathId] || { shortName: parsedCatalog.pathId };

  // 1. Auto-backup before switching
  const prevName = state.activeCatalogName || "Starter (600)";
  createCustomSlot(container, `Auto-Backup (${prevName})`, state);

  // 2. Build old word progress map keyed by normalized English word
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

  // 3. Replace catalog cleanly
  state.activeCatalogPath = parsedCatalog.pathId;
  state.activeCatalogName = `${pathMeta.shortName} (${parsedCatalog.stats.total.toLocaleString("de-DE")} Wörter)`;
  state.catalogReplaceBase = true;
  state.catalogWords = parsedCatalog.words;

  // Rebuild vocabProgress cleanly for the new path (carrying over matching words + keeping customWords progress)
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

  // 4. Set exact CEFR target sizes from the real loaded catalog!
  for (const lvl of LEVELS) {
    const cnt = parsedCatalog.stats.perLevel[lvl] || 0;
    state.evpTargets[lvl] = cnt > 0 ? cnt : DEFAULT_EVP_TARGETS[lvl];
  }

  return { carriedCount, total: parsedCatalog.stats.total };
}

// Enrich an already-loaded catalog in place with a newly uploaded EN->DE dictionary (zero progress loss!)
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
  // Carry over matching words back into starter catalog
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
