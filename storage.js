import { LEVELS, uid, fmtTime, normalizeText } from "./utils.js?v=7";

const STORE_KEY = "fluencyloop_modular_v1";
const IDB_NAME = "FluencyLoopStoreV2";
const IDB_STORE = "kv";
const IDB_KEY = "container";

const LEGACY_KEYS = [
  "fluencyloop_slots_v1", "fluencyloop_master_v9", "fluencyloop_master_v8",
  "fluencyloop_master_v7", "fluencyloop_master_v6", "fluencyloop_v5",
  "fluencyloop_v4", "fluencyloop_v3", "fluencyloop_v2", "fluencyloop_v1",
  "fluencyloop_state", "fluencyloop_data", "fluencyloop"
];

export const DEFAULT_EVP_TARGETS = { A1: 600, A2: 900, B1: 1500, B2: 2500, C1: 2500, C2: 3500 };

const memoryFallback = {};
let lastStorageBackend = "LocalStorage";

const SafeStorage = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch { return memoryFallback[key] || null; }
  },
  set(key, val) {
    try {
      window.localStorage.setItem(key, val);
      return true;
    } catch {
      memoryFallback[key] = val;
      return false;
    }
  },
  allKeys() {
    try { return Object.keys(window.localStorage); } catch { return Object.keys(memoryFallback); }
  }
};

function openIDB(timeoutMs = 800) {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) return resolve(null);
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => { clearTimeout(timer); done(req.result); };
      req.onerror = () => { clearTimeout(timer); done(null); };
      req.onblocked = () => { clearTimeout(timer); done(null); };
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

async function idbGet(timeoutMs = 1500) {
  const db = await openIDB(timeoutMs);
  if (!db) return null;
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; try { db.close(); } catch {} resolve(val); } };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => { clearTimeout(timer); done(req.result || null); };
      req.onerror = () => { clearTimeout(timer); done(null); };
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

async function idbSet(value, timeoutMs = 2000) {
  const db = await openIDB(timeoutMs);
  if (!db) return false;
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => { if (!settled) { settled = true; try { db.close(); } catch {} resolve(ok); } };
    const timer = setTimeout(() => done(false), timeoutMs);
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(value, IDB_KEY);
      tx.oncomplete = () => { clearTimeout(timer); done(true); };
      tx.onerror = () => { clearTimeout(timer); done(false); };
    } catch {
      clearTimeout(timer);
      done(false);
    }
  });
}

function packVocabProgress(vp) {
  const out = {};
  for (const [id, p] of Object.entries(vp || {})) {
    if (!p) continue;
    out[id] = [
      Number(p.stage) || 0,
      Number(p.nextDue) || 0,
      Number(p.reviews) || 0,
      Number(p.correct) || 0,
      Number(p.wrong) || 0,
      p.archived ? 1 : 0,
      Number(p.addedAt) || 0
    ];
  }
  return out;
}

function unpackVocabProgress(vp) {
  const out = {};
  if (!vp || typeof vp !== "object") return out;
  for (const [id, v] of Object.entries(vp)) {
    if (Array.isArray(v)) {
      out[id] = {
        stage: Number(v[0]) || 0,
        nextDue: Number(v[1]) || Date.now(),
        reviews: Number(v[2]) || 0,
        correct: Number(v[3]) || 0,
        wrong: Number(v[4]) || 0,
        archived: Boolean(v[5]),
        addedAt: Number(v[6]) || Date.now()
      };
    } else if (v && typeof v === "object") {
      out[id] = {
        stage: Number(v.stage ?? v.box ?? v.reps ?? v.level ?? 0),
        nextDue: Number(v.nextDue ?? v.due ?? v.nextReview ?? Date.now()),
        reviews: Number(v.reviews ?? v.attempts ?? v.seen ?? 0),
        correct: Number(v.correct ?? v.hits ?? 0),
        wrong: Number(v.wrong ?? v.misses ?? 0),
        archived: Boolean(v.archived || v.isArchived),
        addedAt: Number(v.addedAt ?? v.createdAt ?? Date.now())
      };
    }
  }
  return out;
}

function packWordEntry(w) {
  return [
    w.id || "",
    w.level || "B1",
    w.type === "idiom" ? 1 : 0,
    w.en || "",
    w.de || "",
    w.ex || "",
    w.exDe || "",
    w.collocation || "",
    w.register || "neutral",
    w.hook || "",
    w.source || "custom"
  ];
}

function unpackWordEntry(x) {
  if (!Array.isArray(x)) return x;
  return {
    id: x[0] || "",
    level: x[1] || "B1",
    type: x[2] ? "idiom" : "word",
    en: x[3] || "",
    de: x[4] || "",
    ex: x[5] || "",
    exDe: x[6] || "",
    collocation: x[7] || "",
    register: x[8] || "neutral",
    hook: x[9] || "",
    source: x[10] || "custom"
  };
}

function buildPackedPayload(container) {
  const sharedMap = new Map();
  for (const w of (container.sharedCustomWords || [])) {
    if (w && w.id) sharedMap.set(w.id, w);
  }
  const sharedCatalogs = {};
  const packedSlots = {};
  for (const [sid, slot] of Object.entries(container.slots || {})) {
    if (!slot) continue;
    if (!slot.state) {
      packedSlots[sid] = { ...slot, state: null };
      continue;
    }
    for (const w of (slot.state.customWords || [])) {
      if (w && w.id) sharedMap.set(w.id, w);
    }
    let catalogKey = null;
    if (slot.state.catalogReplaceBase && Array.isArray(slot.state.catalogWords) && slot.state.catalogWords.length > 0) {
      const trCnt = slot.state.catalogWords.filter((w) => w && w.de && w.de !== "(noch ohne DE-Übersetzung)").length;
      catalogKey = `${slot.state.activeCatalogPath || "ext"}_${slot.state.catalogWords.length}_${trCnt}`;
      if (!sharedCatalogs[catalogKey]) {
        sharedCatalogs[catalogKey] = slot.state.catalogWords.map(packWordEntry);
      }
    }
    const { customWords, catalogWords, vocabProgress, ...restState } = slot.state;
    packedSlots[sid] = {
      ...slot,
      state: {
        ...restState,
        __packedVp: true,
        vocabProgress: packVocabProgress(vocabProgress),
        customWordIds: (customWords || []).map((w) => w.id),
        catalogKey
      }
    };
  }
  return {
    version: 4,
    savedAt: Date.now(),
    activeSlotId: container.activeSlotId,
    sharedCustomWords: Array.from(sharedMap.values()).map(packWordEntry),
    sharedCatalogs,
    slots: packedSlots
  };
}

function hydrateContainer(raw) {
  if (!raw || typeof raw !== "object" || !raw.slots) return null;
  const sharedWords = Array.isArray(raw.sharedCustomWords) ? raw.sharedCustomWords.map(unpackWordEntry) : [];
  const sharedById = new Map(sharedWords.map((w) => [w.id, w]));
  const unpackedCatalogs = {};
  if (raw.sharedCatalogs && typeof raw.sharedCatalogs === "object") {
    for (const [ck, arr] of Object.entries(raw.sharedCatalogs)) {
      if (Array.isArray(arr)) unpackedCatalogs[ck] = arr.map(unpackWordEntry);
    }
  }

  const out = {
    version: 4,
    savedAt: Number(raw.savedAt) || Date.now(),
    activeSlotId: raw.activeSlotId || "slot_1",
    sharedCustomWords: sharedWords,
    slots: {}
  };

  // Support both object-keyed slots AND legacy array-based slots
  const entries = Array.isArray(raw.slots)
    ? raw.slots.map((s, i) => [s?.id || `slot_${i + 1}`, s])
    : Object.entries(raw.slots);

  for (const [sid, slot] of entries) {
    if (!slot || typeof slot !== "object") continue;
    const realId = slot.id || sid;
    const rawState = slot.state || slot.data || null;
    if (!rawState) {
      out.slots[realId] = { id: realId, name: slot.name || realId, fixed: Boolean(slot.fixed), updatedAt: slot.updatedAt || null, state: null };
      continue;
    }
    const st = { ...rawState };
    if (st.__packedVp) {
      st.vocabProgress = unpackVocabProgress(st.vocabProgress);
      delete st.__packedVp;
    }
    if (!Array.isArray(st.customWords)) {
      if (Array.isArray(st.customWordIds) && st.customWordIds.length > 0) {
        st.customWords = st.customWordIds.map((id) => sharedById.get(id)).filter(Boolean);
      } else {
        st.customWords = [];
      }
      delete st.customWordIds;
    }
    if (st.catalogKey && unpackedCatalogs[st.catalogKey]) {
      st.catalogWords = unpackedCatalogs[st.catalogKey];
    }
    delete st.catalogKey;
    out.slots[realId] = {
      id: realId,
      name: slot.name || st.profileName || realId,
      fixed: Boolean(slot.fixed),
      updatedAt: Number(slot.updatedAt) || Number(st.updatedAt) || Date.now(),
      state: migrateLegacyState(st, slot.name || realId)
    };
  }

  if (!out.slots.slot_1) out.slots.slot_1 = { id: "slot_1", name: "Slot 1: Hauptprofil", fixed: true, updatedAt: Date.now(), state: createEmptyProfile("Slot 1: Hauptprofil") };
  if (!out.slots.slot_2) out.slots.slot_2 = { id: "slot_2", name: "Slot 2: Zwischenstand A", fixed: true, updatedAt: null, state: null };
  if (!out.slots.slot_3) out.slots.slot_3 = { id: "slot_3", name: "Slot 3: Zwischenstand B", fixed: true, updatedAt: null, state: null };

  if (!out.slots[out.activeSlotId] || !out.slots[out.activeSlotId].state) {
    const firstWithState = Object.values(out.slots).find((s) => s && s.state);
    out.activeSlotId = firstWithState ? firstWithState.id : "slot_1";
    if (!out.slots[out.activeSlotId].state) out.slots[out.activeSlotId].state = createEmptyProfile("Slot 1: Hauptprofil");
  }
  return out;
}

export function getStorageBackendName() {
  return lastStorageBackend;
}

export function createEmptyProfile(name = "Hauptprofil") {
  return {
    schemaVersion: 4,
    profileName: name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    theme: "light",
    soundEnabled: true,
    speechRate: 1.0,
    sessionMinutes: 10,
    pullCount: 100,
    dailyGoal: 15,
    dailyStats: { day: new Date().toISOString().slice(0, 10), done: 0, xp: 0 },
    evpTargets: { ...DEFAULT_EVP_TARGETS },
    streak: { count: 0, lastDay: null },
    activeCatalogPath: "starter",
    activeCatalogName: "FluencyLoop Starter (600 Wörter)",
    catalogReplaceBase: false,
    catalogWords: [],
    vocabProgress: {},
    customWords: [],
    grammarStats: {},
    extraGrammar: {},
    answerLog: [],
    placementTests: [],
    conversations: [],
    sessionHistory: [],
    ai: { provider: "gemini", apiKey: "", model: "gemini-2.5-flash" }
  };
}

// Re-link legacy word progress entries onto current catalog when IDs changed between old single-file & modular versions
function relinkLegacyVocab(state, baseVocab) {
  if (!Array.isArray(baseVocab) || !baseVocab.length) return state;
  const knownIds = new Set();
  const byEn = new Map();
  const activeBase = (state.catalogReplaceBase && state.catalogWords.length) ? state.catalogWords : baseVocab;
  for (const w of activeBase) {
    knownIds.add(w.id);
    byEn.set(normalizeText(w.en), w.id);
  }
  for (const w of (state.customWords || [])) {
    knownIds.add(w.id);
    byEn.set(normalizeText(w.en), w.id);
  }
  const remapped = {};
  for (const [id, prog] of Object.entries(state.vocabProgress || {})) {
    if (knownIds.has(id)) {
      remapped[id] = prog;
    } else {
      // Check if the old key itself was an English word or matches an embedded lemma
      const hitId = byEn.get(normalizeText(id));
      if (hitId) remapped[hitId] = prog;
      else remapped[id] = prog; // preserve untouched rather than dropping
    }
  }
  state.vocabProgress = remapped;
  return state;
}

export function migrateLegacyState(rawInput, fallbackName = "Importierter Stand", baseVocab = null) {
  if (!rawInput || typeof rawInput !== "object") return createEmptyProfile(fallbackName);

  // Unwrap common legacy wrapper envelopes ({ state: ... }, { data: ... }, { profile: ... }, { backup: ... })
  let raw = rawInput;
  if (raw.slots && typeof raw.slots === "object") {
    const hydrated = hydrateContainer(raw);
    if (hydrated && hydrated.slots[hydrated.activeSlotId]?.state) {
      return relinkLegacyVocab(hydrated.slots[hydrated.activeSlotId].state, baseVocab);
    }
  }
  if (!raw.vocabProgress && !raw.srs && !raw.savedWords && !raw.vocab && !raw.words) {
    if (raw.state && typeof raw.state === "object") raw = raw.state;
    else if (raw.data && typeof raw.data === "object") raw = raw.data;
    else if (raw.profile && typeof raw.profile === "object") raw = raw.profile;
    else if (raw.backup && typeof raw.backup === "object") raw = raw.backup;
  }

  const base = createEmptyProfile(raw.profileName || raw.name || fallbackName);
  base.theme = raw.theme === "dark" ? "dark" : "light";
  base.soundEnabled = raw.soundEnabled !== false;
  base.speechRate = Number(raw.speechRate) || 1.0;
  base.sessionMinutes = [5, 10, 15, 30].includes(Number(raw.sessionMinutes)) ? Number(raw.sessionMinutes) : 10;
  base.pullCount = raw.pullCount === "all" ? "all" : (Number(raw.pullCount) || 100);
  base.dailyGoal = Math.max(5, Number(raw.dailyGoal) || 15);
  if (raw.dailyStats && typeof raw.dailyStats === "object") {
    base.dailyStats = {
      day: String(raw.dailyStats.day || new Date().toISOString().slice(0, 10)),
      done: Number(raw.dailyStats.done) || 0,
      xp: Number(raw.dailyStats.xp) || 0
    };
  }

  if (raw.evpTargets && typeof raw.evpTargets === "object") {
    for (const lvl of LEVELS) {
      const n = Number(raw.evpTargets[lvl]);
      if (n >= 1) base.evpTargets[lvl] = n;
    }
  }

  if (raw.streak && typeof raw.streak === "object") {
    base.streak = { count: Number(raw.streak.count) || 0, lastDay: raw.streak.lastDay || null };
  } else if (typeof raw.streak === "number") {
    base.streak = { count: raw.streak, lastDay: raw.lastStudyDay || null };
  } else if (typeof raw.streakDays === "number") {
    base.streak = { count: raw.streakDays, lastDay: raw.lastStudyDay || null };
  }

  // Extract customWords first so we can map legacy arrays with embedded words
  const rawCustom = raw.customWords || raw.customVocab || [];
  if (Array.isArray(rawCustom)) {
    base.customWords = rawCustom.filter((w) => w && (w.en || w.english) && (w.de || w.german)).map((w) => ({
      id: w.id || uid("cust"),
      level: LEVELS.includes(w.level) ? w.level : "B1",
      type: w.type === "idiom" ? "idiom" : "word",
      en: String(w.en || w.english).trim(),
      de: String(w.de || w.german).trim(),
      ex: String(w.ex || w.example || "").trim(),
      exDe: String(w.exDe || w.exampleDe || "").trim(),
      collocation: String(w.collocation || ""),
      register: String(w.register || "neutral"),
      hook: String(w.hook || ""),
      source: "custom"
    }));
  }

  // Build lookup of current baseVocab by normalized English word for legacy array migration
  const baseByEn = new Map();
  if (Array.isArray(baseVocab)) {
    for (const w of baseVocab) baseByEn.set(normalizeText(w.en), w.id);
  }
  const customByEn = new Map(base.customWords.map((w) => [normalizeText(w.en), w.id]));

  const vp = raw.vocabProgress || raw.srs || raw.savedWords || raw.vocab || raw.words || raw.cards || raw.wordStats || {};
  if (Array.isArray(vp)) {
    for (const item of vp) {
      if (!item || typeof item !== "object") continue;
      let targetId = item.id;
      const enVal = String(item.en || item.english || item.word || "").trim();
      if (enVal) {
        const key = normalizeText(enVal);
        if (baseByEn.has(key)) {
          targetId = baseByEn.get(key);
        } else if (customByEn.has(key)) {
          targetId = customByEn.get(key);
        } else if (item.de || item.german || item.translation) {
          // Preserve unknown legacy word as custom word so it never disappears!
          const newId = item.id || uid("leg");
          base.customWords.push({
            id: newId,
            level: LEVELS.includes(item.level) ? item.level : "B1",
            type: item.type === "idiom" ? "idiom" : "word",
            en: enVal,
            de: String(item.de || item.german || item.translation).trim(),
            ex: String(item.ex || item.example || "").trim(),
            exDe: String(item.exDe || item.exampleDe || "").trim(),
            collocation: String(item.collocation || ""),
            register: String(item.register || "neutral"),
            hook: String(item.hook || ""),
            source: "custom"
          });
          customByEn.set(key, newId);
          targetId = newId;
        }
      }
      if (!targetId) continue;
      const hasProgress = item.stage != null || item.box != null || item.reps != null || item.reviews != null || item.correct != null || item.archived || item.active !== false;
      if (!hasProgress) continue;
      base.vocabProgress[targetId] = {
        stage: Number(item.stage ?? item.box ?? item.reps ?? 0),
        nextDue: Number(item.nextDue ?? item.due ?? item.nextReview ?? Date.now()),
        reviews: Number(item.reviews ?? item.attempts ?? 0),
        correct: Number(item.correct ?? 0),
        wrong: Number(item.wrong ?? 0),
        archived: Boolean(item.archived),
        addedAt: Number(item.addedAt ?? Date.now())
      };
    }
  } else {
    base.vocabProgress = unpackVocabProgress(vp);
  }

  if (Array.isArray(raw.archivedVocab || raw.archivedWords)) {
    for (const id of (raw.archivedVocab || raw.archivedWords)) {
      if (!base.vocabProgress[id]) {
        base.vocabProgress[id] = { stage: 5, nextDue: Date.now(), reviews: 5, correct: 5, wrong: 0, archived: true, addedAt: Date.now() };
      } else {
        base.vocabProgress[id].archived = true;
      }
    }
  }

  if (raw.activeCatalogPath) base.activeCatalogPath = String(raw.activeCatalogPath);
  if (raw.activeCatalogName) base.activeCatalogName = String(raw.activeCatalogName);
  base.catalogReplaceBase = Boolean(raw.catalogReplaceBase);
  if (Array.isArray(raw.catalogWords)) base.catalogWords = raw.catalogWords.map(unpackWordEntry);

  const gStats = raw.grammarStats || raw.grammarProgress || raw.grammar || {};
  if (gStats && typeof gStats === "object" && !Array.isArray(gStats)) {
    base.grammarStats = { ...gStats };
  }
  if (raw.extraGrammar && typeof raw.extraGrammar === "object") {
    base.extraGrammar = { ...raw.extraGrammar };
  }

  const aLog = raw.answerLog || raw.history || raw.log || [];
  if (Array.isArray(aLog)) base.answerLog = aLog.slice(-2000);
  const pTests = raw.placementTests || raw.placements || raw.tests || [];
  if (Array.isArray(pTests)) base.placementTests = pTests.slice(-40);
  const convs = raw.conversations || raw.dialogs || [];
  if (Array.isArray(convs)) base.conversations = convs.slice(-40);
  if (Array.isArray(raw.sessionHistory)) base.sessionHistory = raw.sessionHistory.slice(-50);

  if (raw.ai && typeof raw.ai === "object") {
    base.ai = {
      provider: raw.ai.provider === "openai" ? "openai" : "gemini",
      apiKey: String(raw.ai.apiKey || ""),
      model: String(raw.ai.model || (raw.ai.provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash"))
    };
  }
  base.updatedAt = Date.now();
  return relinkLegacyVocab(base, baseVocab);
}

// Universal JSON Backup Importer: handles single-slot, multi-slot ("alle-slots.json"), AND old single-file versions!
export function inspectAndImportBackup({ rawText, container, targetSlotId, baseVocab, activateAfter = true, restoreAllSlots = false }) {
  const cleanText = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!cleanText) throw new Error("Die Datei oder Eingabe ist leer.");
  let parsed;
  try {
    parsed = JSON.parse(cleanText);
  } catch (err) {
    throw new Error("Ungültiges JSON-Format: " + (err?.message || "Datei konnte nicht gelesen werden."));
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Die JSON-Datei enthält kein gültiges FluencyLoop-Objekt.");
  }

  // Case A: Full multi-slot container backup ("fluencyloop-alle-slots.json")
  if (parsed.slots && typeof parsed.slots === "object") {
    const hydrated = hydrateContainer(parsed);
    if (!hydrated) throw new Error("Multi-Slot-Backup konnte nicht entpackt werden.");
    if (restoreAllSlots) {
      // Merge imported slots cleanly into container
      for (const [sid, slot] of Object.entries(hydrated.slots)) {
        if (!slot || !slot.state) continue;
        slot.state = relinkLegacyVocab(slot.state, baseVocab);
        container.slots[sid] = slot;
      }
      if (activateAfter && hydrated.activeSlotId && container.slots[hydrated.activeSlotId]?.state) {
        container.activeSlotId = hydrated.activeSlotId;
      }
      saveContainer(container);
      const activeSt = container.slots[container.activeSlotId].state;
      return {
        mode: "multi",
        slotsImported: Object.values(hydrated.slots).filter((s) => s && s.state).length,
        wordCount: Object.keys(activeSt.vocabProgress || {}).length,
        activeState: activeSt
      };
    }
    // Import active slot of the multi-slot file into targetSlotId
    const srcSlot = hydrated.slots[hydrated.activeSlotId] || Object.values(hydrated.slots).find((s) => s && s.state);
    if (!srcSlot || !srcSlot.state) throw new Error("Im Backup wurde kein gefüllter Slot gefunden.");
    const migrated = relinkLegacyVocab(srcSlot.state, baseVocab);
    saveStateToSlot(container, targetSlotId, migrated);
    if (activateAfter) container.activeSlotId = targetSlotId;
    saveContainer(container);
    return {
      mode: "single",
      wordCount: Object.keys(migrated.vocabProgress || {}).length,
      customCount: (migrated.customWords || []).length,
      activeState: container.slots[container.activeSlotId].state
    };
  }

  // Case B: Single profile / legacy export (from any older FluencyLoop version)
  const slotName = container.slots[targetSlotId]?.name || "Importierter Stand";
  const migrated = migrateLegacyState(parsed, slotName, baseVocab);
  saveStateToSlot(container, targetSlotId, migrated);
  if (activateAfter) container.activeSlotId = targetSlotId;
  saveContainer(container);
  return {
    mode: "single",
    wordCount: Object.keys(migrated.vocabProgress || {}).length,
    customCount: (migrated.customWords || []).length,
    activeState: container.slots[container.activeSlotId].state
  };
}

export function createDefaultContainer() {
  return {
    version: 4,
    savedAt: Date.now(),
    activeSlotId: "slot_1",
    sharedCustomWords: [],
    slots: {
      slot_1: { id: "slot_1", name: "Slot 1: Hauptprofil", fixed: true, updatedAt: Date.now(), state: createEmptyProfile("Slot 1: Hauptprofil") },
      slot_2: { id: "slot_2", name: "Slot 2: Zwischenstand A", fixed: true, updatedAt: null, state: null },
      slot_3: { id: "slot_3", name: "Slot 3: Zwischenstand B", fixed: true, updatedAt: null, state: null }
    }
  };
}

export function scanLegacyLocalStorage() {
  const found = [];
  const seenKeys = new Set(LEGACY_KEYS);
  // Also auto-discover any other localStorage key mentioning fluencyloop
  for (const k of SafeStorage.allKeys()) {
    if (k !== STORE_KEY && k.toLowerCase().includes("fluencyloop")) seenKeys.add(k);
  }
  for (const key of seenKeys) {
    const rawStr = SafeStorage.get(key);
    if (!rawStr) continue;
    try {
      const parsed = JSON.parse(rawStr);
      if (parsed && typeof parsed === "object") found.push({ key, data: parsed });
    } catch { /* ignore */ }
  }
  return found;
}

export function loadContainer() {
  const raw = SafeStorage.get(STORE_KEY);
  if (raw) {
    try {
      const hydrated = hydrateContainer(JSON.parse(raw));
      if (hydrated) {
        lastStorageBackend = "LocalStorage";
        return hydrated;
      }
    } catch { /* fallback */ }
  }
  const container = createDefaultContainer();
  const legacy = scanLegacyLocalStorage();
  if (legacy.length > 0) {
    container.slots.slot_1.state = migrateLegacyState(legacy[0].data, "Slot 1: Hauptprofil (migriert)");
    container.slots.slot_1.updatedAt = Date.now();
  }
  return container;
}

export async function loadContainerAsync() {
  const lsContainer = loadContainer();
  const idbRaw = await idbGet(1500);
  if (idbRaw) {
    const idbContainer = hydrateContainer(idbRaw);
    if (idbContainer) {
      const lsTs = Number(lsContainer.savedAt) || Number(lsContainer.slots[lsContainer.activeSlotId]?.updatedAt) || 0;
      const idbTs = Number(idbContainer.savedAt) || Number(idbContainer.slots[idbContainer.activeSlotId]?.updatedAt) || 0;
      const lsSt = lsContainer.slots[lsContainer.activeSlotId]?.state;
      const idbSt = idbContainer.slots[idbContainer.activeSlotId]?.state;
      const lsWords = Object.keys(lsSt?.vocabProgress || {}).length + (lsSt?.customWords?.length || 0) + (lsSt?.catalogWords?.length || 0);
      const idbWords = Object.keys(idbSt?.vocabProgress || {}).length + (idbSt?.customWords?.length || 0) + (idbSt?.catalogWords?.length || 0);
      if (idbTs >= lsTs || idbWords > lsWords) {
        lastStorageBackend = "IndexedDB";
        return idbContainer;
      }
    }
  }
  return lsContainer;
}

export function saveContainer(container) {
  const slot = container.slots[container.activeSlotId];
  const now = Date.now();
  container.savedAt = now;
  if (slot && slot.state) {
    slot.state.updatedAt = now;
    slot.updatedAt = now;
  }
  const packed = buildPackedPayload(container);
  container.sharedCustomWords = packed.sharedCustomWords.map(unpackWordEntry);

  let lsOk = false;
  try {
    lsOk = SafeStorage.set(STORE_KEY, JSON.stringify(packed));
  } catch {
    lsOk = false;
  }

  idbSet(packed, 2000).then((idbOk) => {
    if (idbOk && !lsOk) lastStorageBackend = "IndexedDB (Großspeicher)";
    else if (idbOk && lsOk) lastStorageBackend = "IndexedDB + Local";
    else if (lsOk) lastStorageBackend = "LocalStorage";
    else lastStorageBackend = "Nur Arbeitsspeicher (JSON exportieren!)";
    updateSaveBadge(slot);
  });

  if (lsOk) lastStorageBackend = "LocalStorage";
  updateSaveBadge(slot);
}

function updateSaveBadge(slot) {
  const statusEl = document.getElementById("save-status");
  if (statusEl && slot) {
    statusEl.textContent = `✓ ${fmtTime(slot.updatedAt)} · ${slot.name}`;
  }
}

export function saveStateToSlot(container, targetSlotId, currentState) {
  const slot = container.slots[targetSlotId];
  if (!slot) return false;
  slot.state = JSON.parse(JSON.stringify(currentState));
  slot.state.profileName = slot.name;
  slot.state.updatedAt = Date.now();
  slot.updatedAt = Date.now();
  saveContainer(container);
  return true;
}

export function loadSlotAsActive(container, slotId, baseVocab = null) {
  const slot = container.slots[slotId];
  if (!slot || !slot.state) return null;
  container.activeSlotId = slotId;
  slot.state = migrateLegacyState(slot.state, slot.name, baseVocab);
  saveContainer(container);
  return slot.state;
}

export function createCustomSlot(container, name, stateToCopy) {
  const id = uid("slot");
  const cleanName = String(name || "Neuer Zwischenstand").trim();
  container.slots[id] = {
    id,
    name: cleanName,
    fixed: false,
    updatedAt: Date.now(),
    state: JSON.parse(JSON.stringify(stateToCopy))
  };
  container.slots[id].state.profileName = cleanName;
  saveContainer(container);
  return id;
}

export function deleteOrClearSlot(container, slotId) {
  const slot = container.slots[slotId];
  if (!slot) return false;
  if (slotId === container.activeSlotId) {
    slot.state = createEmptyProfile(slot.name);
    slot.updatedAt = Date.now();
  } else if (slot.fixed) {
    slot.state = null;
    slot.updatedAt = null;
  } else {
    delete container.slots[slotId];
  }
  saveContainer(container);
  return true;
}

export function renameSlot(container, slotId, newName) {
  const slot = container.slots[slotId];
  if (!slot || !newName.trim()) return false;
  slot.name = newName.trim();
  if (slot.state) slot.state.profileName = slot.name;
  saveContainer(container);
  return true;
}
