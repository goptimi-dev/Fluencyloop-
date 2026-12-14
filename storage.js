import { LEVELS, uid, fmtTime } from "./utils.js";

const STORE_KEY = "fluencyloop_modular_v1";
const LEGACY_KEYS = [
  "fluencyloop_slots_v1", "fluencyloop_master_v9", "fluencyloop_master_v8",
  "fluencyloop_master_v7", "fluencyloop_v5", "fluencyloop_v4", "fluencyloop_v3",
  "fluencyloop_v2", "fluencyloop_v1", "fluencyloop_state", "fluencyloop_data"
];

export const DEFAULT_EVP_TARGETS = { A1: 600, A2: 900, B1: 1500, B2: 2500, C1: 2500, C2: 3500 };

const memoryFallback = {};
const SafeStorage = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch { return memoryFallback[key] || null; }
  },
  set(key, val) {
    try { window.localStorage.setItem(key, val); } catch { memoryFallback[key] = val; }
  },
  keys() {
    try { return Object.keys(window.localStorage); } catch { return Object.keys(memoryFallback); }
  }
};

export function createEmptyProfile(name = "Hauptprofil") {
  return {
    schemaVersion: 2,
    profileName: name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    theme: "light",
    speechRate: 1.0,
    sessionMinutes: 10,
    pullCount: 15,
    evpTargets: { ...DEFAULT_EVP_TARGETS },
    streak: { count: 0, lastDay: null },
    // active/archived vocab tracked by word id:
    // { stage: 0..5, nextDue: ts, reviews: n, correct: n, wrong: n, archived: bool, addedAt: ts }
    vocabProgress: {},
    // custom / imported words (pool or active):
    customWords: [],
    // grammar mastery per topic id: { attempts, correct, wrong, lastAt }
    grammarStats: {},
    // 90-day granular answer log: { ts, level, area, correct, topicId?, wordId? }
    answerLog: [],
    // repeatable placement tests: { ts, score, level, correct, total, details }
    placementTests: [],
    // assessed conversations: { ts, scenarioId, title, score, turns, missionsHit, totalMissions, feedback }
    conversations: [],
    // completed session summaries:
    sessionHistory: [],
    // BYOK AI settings (only stored locally):
    ai: { provider: "gemini", apiKey: "", model: "gemini-2.5-flash" }
  };
}

export function migrateLegacyState(raw, fallbackName = "Importierter Stand") {
  if (!raw || typeof raw !== "object") return createEmptyProfile(fallbackName);
  // If raw is an envelope with slots, pick active slot
  if (raw.slots && typeof raw.slots === "object") {
    const active = raw.activeSlotId && raw.slots[raw.activeSlotId]
      ? raw.slots[raw.activeSlotId].state
      : Object.values(raw.slots)[0]?.state;
    if (active) return migrateLegacyState(active, fallbackName);
  }
  const base = createEmptyProfile(raw.profileName || raw.name || fallbackName);
  base.theme = raw.theme === "dark" ? "dark" : "light";
  base.speechRate = Number(raw.speechRate) || 1.0;
  base.sessionMinutes = [5, 10, 15, 30].includes(Number(raw.sessionMinutes)) ? Number(raw.sessionMinutes) : 10;
  base.pullCount = Number(raw.pullCount) || 15;

  if (raw.evpTargets && typeof raw.evpTargets === "object") {
    for (const lvl of LEVELS) {
      const n = Number(raw.evpTargets[lvl]);
      if (n >= 50) base.evpTargets[lvl] = n;
    }
  }

  if (raw.streak && typeof raw.streak === "object") {
    base.streak = { count: Number(raw.streak.count) || 0, lastDay: raw.streak.lastDay || null };
  } else if (typeof raw.streak === "number") {
    base.streak = { count: raw.streak, lastDay: raw.lastStudyDay || null };
  }

  // Migrate vocab progress from various old structures (vocabProgress, savedWords, srs, vocab)
  const vp = raw.vocabProgress || raw.srs || raw.savedWords || {};
  if (Array.isArray(vp)) {
    for (const item of vp) {
      if (!item || !item.id) continue;
      base.vocabProgress[item.id] = {
        stage: Number(item.stage ?? item.box ?? item.reps ?? 0),
        nextDue: Number(item.nextDue ?? item.due ?? Date.now()),
        reviews: Number(item.reviews ?? item.attempts ?? 0),
        correct: Number(item.correct ?? 0),
        wrong: Number(item.wrong ?? 0),
        archived: Boolean(item.archived),
        addedAt: Number(item.addedAt ?? Date.now())
      };
    }
  } else if (vp && typeof vp === "object") {
    for (const [id, v] of Object.entries(vp)) {
      if (!v || typeof v !== "object") continue;
      base.vocabProgress[id] = {
        stage: Number(v.stage ?? v.box ?? v.reps ?? 0),
        nextDue: Number(v.nextDue ?? v.due ?? Date.now()),
        reviews: Number(v.reviews ?? v.attempts ?? 0),
        correct: Number(v.correct ?? 0),
        wrong: Number(v.wrong ?? 0),
        archived: Boolean(v.archived),
        addedAt: Number(v.addedAt ?? Date.now())
      };
    }
  }

  // Also migrate archivedVocab array if old version kept it separately
  if (Array.isArray(raw.archivedVocab)) {
    for (const id of raw.archivedVocab) {
      if (!base.vocabProgress[id]) {
        base.vocabProgress[id] = { stage: 5, nextDue: Date.now(), reviews: 5, correct: 5, wrong: 0, archived: true, addedAt: Date.now() };
      } else {
        base.vocabProgress[id].archived = true;
      }
    }
  }

  if (Array.isArray(raw.customWords || raw.customVocab)) {
    base.customWords = (raw.customWords || raw.customVocab).filter((w) => w && w.en && w.de).map((w) => ({
      id: w.id || uid("cust"),
      level: LEVELS.includes(w.level) ? w.level : "B1",
      type: w.type === "idiom" ? "idiom" : "word",
      en: String(w.en).trim(),
      de: String(w.de).trim(),
      ex: String(w.ex || "").trim(),
      exDe: String(w.exDe || "").trim(),
      collocation: String(w.collocation || ""),
      register: String(w.register || "neutral"),
      hook: String(w.hook || ""),
      source: "custom"
    }));
  }

  if (raw.grammarStats && typeof raw.grammarStats === "object") {
    base.grammarStats = { ...raw.grammarStats };
  }
  if (Array.isArray(raw.answerLog)) base.answerLog = raw.answerLog.slice(-1500);
  if (Array.isArray(raw.placementTests)) base.placementTests = raw.placementTests.slice(-40);
  if (Array.isArray(raw.conversations)) base.conversations = raw.conversations.slice(-40);
  if (Array.isArray(raw.sessionHistory)) base.sessionHistory = raw.sessionHistory.slice(-40);
  if (raw.ai && typeof raw.ai === "object") {
    base.ai = {
      provider: raw.ai.provider === "openai" ? "openai" : "gemini",
      apiKey: String(raw.ai.apiKey || ""),
      model: String(raw.ai.model || (raw.ai.provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash"))
    };
  }
  base.updatedAt = Date.now();
  return base;
}

export function createDefaultContainer() {
  return {
    version: 1,
    activeSlotId: "slot_1",
    slots: {
      slot_1: { id: "slot_1", name: "Slot 1: Hauptprofil", fixed: true, updatedAt: Date.now(), state: createEmptyProfile("Slot 1: Hauptprofil") },
      slot_2: { id: "slot_2", name: "Slot 2: Zwischenstand A", fixed: true, updatedAt: null, state: null },
      slot_3: { id: "slot_3", name: "Slot 3: Zwischenstand B", fixed: true, updatedAt: null, state: null }
    }
  };
}

export function scanLegacyLocalStorage() {
  const found = [];
  for (const key of LEGACY_KEYS) {
    const rawStr = SafeStorage.get(key);
    if (!rawStr) continue;
    try {
      const parsed = JSON.parse(rawStr);
      if (parsed && typeof parsed === "object") {
        found.push({ key, data: parsed });
      }
    } catch { /* ignore invalid JSON */ }
  }
  return found;
}

export function loadContainer() {
  const raw = SafeStorage.get(STORE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.slots && parsed.slots.slot_1) {
        // Ensure 3 fixed slots always exist
        if (!parsed.slots.slot_2) parsed.slots.slot_2 = { id: "slot_2", name: "Slot 2: Zwischenstand A", fixed: true, updatedAt: null, state: null };
        if (!parsed.slots.slot_3) parsed.slots.slot_3 = { id: "slot_3", name: "Slot 3: Zwischenstand B", fixed: true, updatedAt: null, state: null };
        if (!parsed.activeSlotId || !parsed.slots[parsed.activeSlotId] || !parsed.slots[parsed.activeSlotId].state) {
          parsed.activeSlotId = "slot_1";
          if (!parsed.slots.slot_1.state) parsed.slots.slot_1.state = createEmptyProfile("Slot 1: Hauptprofil");
        }
        parsed.slots[parsed.activeSlotId].state = migrateLegacyState(parsed.slots[parsed.activeSlotId].state, parsed.slots[parsed.activeSlotId].name);
        return parsed;
      }
    } catch { /* fallback below */ }
  }

  const container = createDefaultContainer();
  // Auto-detect legacy data on very first launch
  const legacy = scanLegacyLocalStorage();
  if (legacy.length > 0) {
    container.slots.slot_1.state = migrateLegacyState(legacy[0].data, "Slot 1: Hauptprofil (migriert)");
    container.slots.slot_1.updatedAt = Date.now();
  }
  saveContainer(container);
  return container;
}

export function saveContainer(container) {
  const slot = container.slots[container.activeSlotId];
  if (slot && slot.state) {
    slot.state.updatedAt = Date.now();
    slot.updatedAt = Date.now();
  }
  SafeStorage.set(STORE_KEY, JSON.stringify(container));
  const statusEl = document.getElementById("save-status");
  if (statusEl && slot) {
    statusEl.textContent = `✓ Gespeichert · ${fmtTime(slot.updatedAt)} · ${slot.name}`;
  }
}

export function saveStateToSlot(container, targetSlotId, currentState) {
  const slot = container.slots[targetSlotId];
  if (!slot) return false;
  slot.state = JSON.parse(JSON.stringify(currentState));
  slot.state.profileName = slot.name;
  slot.state.updatedAt = Date.now();
  slot.updatedAt = Date.now();
  SafeStorage.set(STORE_KEY, JSON.stringify(container));
  return true;
}

export function loadSlotAsActive(container, slotId) {
  const slot = container.slots[slotId];
  if (!slot || !slot.state) return null;
  container.activeSlotId = slotId;
  slot.state = migrateLegacyState(slot.state, slot.name);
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
  SafeStorage.set(STORE_KEY, JSON.stringify(container));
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
  SafeStorage.set(STORE_KEY, JSON.stringify(container));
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
