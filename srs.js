import { DAY_MS, LEVELS } from "./utils.js?v=4";

// Strict 5-stage long-term intervals: 4h -> 1d -> 3d -> 7d -> 21d (Stage 5 = Mastered)
export const SRS_INTERVALS_MS = [
  4 * 3600 * 1000,   // Stage 0 -> 1: 4 Std.
  1 * DAY_MS,        // Stage 1 -> 2: 1 Tag
  3 * DAY_MS,        // Stage 2 -> 3: 3 Tage
  7 * DAY_MS,        // Stage 3 -> 4: 1 Woche
  21 * DAY_MS        // Stage 4 -> 5: 3 Wochen (Gemeistert)
];

export const SRS_LABELS = ["Neu (0/5)", "4 Std. (1/5)", "1 Tag (2/5)", "3 Tage (3/5)", "1 Wo. (4/5)", "Gemeistert (5/5)"];

export function getAllCatalogWords(baseVocab, state) {
  const map = new Map();
  const baseList = (state.catalogReplaceBase && Array.isArray(state.catalogWords) && state.catalogWords.length > 0)
    ? state.catalogWords
    : baseVocab;
  for (const w of baseList) map.set(w.id, w);
  for (const w of (state.customWords || [])) map.set(w.id, w);
  return Array.from(map.values());
}

export function getWordMasteryPct(prog) {
  if (!prog) return 0;
  if (prog.archived || prog.stage >= 5) return 100;
  const stageBase = (prog.stage / 5) * 85;
  const accBonus = prog.reviews > 0 ? (prog.correct / prog.reviews) * 15 : 0;
  return Math.min(99, Math.round(stageBase + accBonus));
}

export function isWordMastered(prog) {
  return Boolean(prog && (prog.archived || prog.stage >= 5));
}

export function isWordDue(prog, now = Date.now()) {
  if (!prog || prog.archived) return false;
  return prog.stage < 5 && (prog.nextDue || 0) <= now;
}

export function addWordToActive(state, wordId) {
  if (state.vocabProgress[wordId]) {
    state.vocabProgress[wordId].archived = false;
    return false;
  }
  state.vocabProgress[wordId] = {
    stage: 0,
    nextDue: Date.now(),
    reviews: 0,
    correct: 0,
    wrong: 0,
    archived: false,
    addedAt: Date.now()
  };
  return true;
}

export function archiveWord(state, wordId) {
  const cur = state.vocabProgress[wordId];
  if (!cur) {
    state.vocabProgress[wordId] = {
      stage: 5, nextDue: Date.now() + 90 * DAY_MS, reviews: 5, correct: 5, wrong: 0, archived: true, addedAt: Date.now()
    };
  } else {
    cur.archived = true;
  }
}

export function unarchiveWord(state, wordId) {
  const cur = state.vocabProgress[wordId];
  if (!cur) return;
  cur.archived = false;
  if (cur.stage >= 5) cur.stage = 3;
  cur.nextDue = Date.now();
}

export function recordWordReview(state, wordId, isCorrect, level = "B1", area = "vocab") {
  if (!state.vocabProgress[wordId]) addWordToActive(state, wordId);
  const p = state.vocabProgress[wordId];
  p.reviews = (p.reviews || 0) + 1;
  if (isCorrect) {
    p.correct = (p.correct || 0) + 1;
    const nextStage = Math.min(5, (p.stage || 0) + 1);
    const interval = SRS_INTERVALS_MS[Math.min(p.stage || 0, SRS_INTERVALS_MS.length - 1)];
    p.stage = nextStage;
    p.nextDue = Date.now() + interval;
  } else {
    p.wrong = (p.wrong || 0) + 1;
    p.stage = Math.max(0, (p.stage || 0) - 1);
    p.nextDue = Date.now() + 15 * 60 * 1000; // 15 Min
  }
  state.answerLog.push({ ts: Date.now(), level, area, correct: Boolean(isCorrect), wordId });
  if (state.answerLog.length > 2000) state.answerLog = state.answerLog.slice(-2000);
}

// Pull N (or "all") open pool words from a given level (or across all levels)
export function pullWordsFromPool(baseVocab, state, levelOrAll, countOrAll) {
  const allWords = getAllCatalogWords(baseVocab, state);
  const open = allWords.filter((w) => {
    if (levelOrAll !== "ALL" && w.level !== levelOrAll) return false;
    return !state.vocabProgress[w.id];
  });
  const limit = countOrAll === "all" ? open.length : Math.max(1, Number(countOrAll) || 10);
  const picked = open.slice(0, limit);
  for (const w of picked) addWordToActive(state, w.id);
  return picked;
}

export function getLevelVocabBreakdown(baseVocab, state) {
  const allWords = getAllCatalogWords(baseVocab, state);
  const targets = state.evpTargets || { A1: 600, A2: 900, B1: 1500, B2: 2500, C1: 2500, C2: 3500 };
  const rows = [];
  let sumCatalog = 0, sumLoaded = 0, sumActive = 0, sumArchived = 0, sumMastered = 0, sumDue = 0, sumTarget = 0;

  for (const lvl of LEVELS) {
    const lvlWords = allWords.filter((w) => w.level === lvl);
    let loaded = 0, active = 0, archived = 0, mastered = 0, due = 0;
    for (const w of lvlWords) {
      const p = state.vocabProgress[w.id];
      if (!p) continue;
      loaded++;
      if (p.archived) archived++;
      else active++;
      if (isWordMastered(p)) mastered++;
      if (isWordDue(p)) due++;
    }
    const target = Number(targets[lvl]) || 600;
    const openInCatalog = Math.max(0, lvlWords.length - loaded);
    const pctMasteredOfLoaded = loaded > 0 ? (mastered / loaded) * 100 : 0;
    const pctMasteredOfTarget = target > 0 ? (mastered / target) * 100 : 0;

    rows.push({
      level: lvl,
      catalogCount: lvlWords.length,
      openInCatalog,
      loaded,
      active,
      archived,
      mastered,
      due,
      target,
      pctMasteredOfLoaded,
      pctMasteredOfTarget
    });

    sumCatalog += lvlWords.length;
    sumLoaded += loaded;
    sumActive += active;
    sumArchived += archived;
    sumMastered += mastered;
    sumDue += due;
    sumTarget += target;
  }

  return {
    levels: rows,
    total: {
      catalogCount: sumCatalog,
      openInCatalog: Math.max(0, sumCatalog - sumLoaded),
      loaded: sumLoaded,
      active: sumActive,
      archived: sumArchived,
      mastered: sumMastered,
      due: sumDue,
      target: sumTarget,
      pctMasteredOfLoaded: sumLoaded > 0 ? (sumMastered / sumLoaded) * 100 : 0,
      pctMasteredOfTarget: sumTarget > 0 ? (sumMastered / sumTarget) * 100 : 0
    }
  };
}
