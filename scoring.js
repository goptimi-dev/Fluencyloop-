import { LEVELS, LEVEL_INDEX, DAY_MS, WINDOW_DAYS, clamp } from "./utils.js?v=7";
import { getLevelVocabBreakdown } from "./srs.js?v=7";

export function isWithin90Days(ts, now = Date.now()) {
  return (now - (Number(ts) || 0)) <= WINDOW_DAYS * DAY_MS;
}

export function updateStreak(state) {
  const today = new Date().toISOString().slice(0, 10);
  if (state.streak.lastDay === today) return;
  const yesterday = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  state.streak.count = state.streak.lastDay === yesterday ? (state.streak.count || 0) + 1 : 1;
  state.streak.lastDay = today;
}

export function recordDailyXp(state, isCorrect, combo = 1) {
  const today = new Date().toISOString().slice(0, 10);
  if (!state.dailyStats || state.dailyStats.day !== today) {
    state.dailyStats = { day: today, done: 0, xp: 0 };
  }
  state.dailyStats.done++;
  const gained = isCorrect ? (10 + Math.min(combo, 5) * 3) : 3;
  state.dailyStats.xp += gained;
  return gained;
}

export function getTodayStats(state) {
  const today = new Date().toISOString().slice(0, 10);
  const goal = Math.max(5, Number(state.dailyGoal) || 15);
  if (!state.dailyStats || state.dailyStats.day !== today) {
    return { done: 0, xp: 0, goal, pct: 0 };
  }
  const done = Number(state.dailyStats.done) || 0;
  const xp = Number(state.dailyStats.xp) || 0;
  return { done, xp, goal, pct: Math.min(100, Math.round((done / goal) * 100)) };
}

// Merge base grammar.json with any extra loaded or AI-generated exercises in state.extraGrammar
export function getEffectiveGrammarData(baseGrammar, state) {
  const extraMap = (state && state.extraGrammar && typeof state.extraGrammar === "object") ? state.extraGrammar : {};
  const topics = (baseGrammar.topics || []).map((t) => {
    const extras = Array.isArray(extraMap[t.id]) ? extraMap[t.id] : [];
    return {
      ...t,
      coreCount: t.exercises.length,
      extraCount: extras.length,
      exercises: [...t.exercises, ...extras]
    };
  });
  return { clusters: baseGrammar.clusters || [], topics };
}

// Strict 90-day CEFR Evaluation Engine (0..600 internal score -> A1..C2 + real-world pillar metrics!)
export function evaluateProfile(baseVocab, grammarData, state) {
  const now = Date.now();
  const recentAnswers = (state.answerLog || []).filter((a) => isWithin90Days(a.ts, now));
  const recentPlacements = (state.placementTests || []).filter((t) => isWithin90Days(t.ts, now));
  const recentDialogs = (state.conversations || []).filter((c) => isWithin90Days(c.ts, now));

  const effGrammar = getEffectiveGrammarData(grammarData, state);
  const vocabBreak = getLevelVocabBreakdown(baseVocab, state);

  // Pillar 1: Vocabulary Substance & Mastery (35%)
  let vocabLevelPts = 0;
  for (const row of vocabBreak.levels) {
    const effective = row.mastered + row.active * 0.18;
    const ratio = clamp(effective / Math.max(1, row.target * 0.35), 0, 1);
    vocabLevelPts += ratio * 100;
  }
  const vocabAns = recentAnswers.filter((a) => a.area === "vocab" || a.area === "listening" || a.area === "speaking");
  const vocabAcc = vocabAns.length > 0 ? vocabAns.filter((a) => a.correct).length / vocabAns.length : 0;
  const vocabConf = vocabAns.length / (vocabAns.length + 18);
  const vocabScore = clamp(Math.round(vocabLevelPts * 0.72 + (vocabAcc * 600 * vocabConf) * 0.28), 0, 600);

  // Pillar 2: Grammar Accuracy & Breadth (30%)
  const gramAns = recentAnswers.filter((a) => a.area === "grammar");
  const gramByLevel = {};
  for (const lvl of LEVELS) gramByLevel[lvl] = { ok: 0, total: 0 };
  for (const a of gramAns) {
    if (gramByLevel[a.level]) {
      gramByLevel[a.level].total++;
      if (a.correct) gramByLevel[a.level].ok++;
    }
  }
  let gramScore = 0;
  for (const lvl of LEVELS) {
    const bucket = gramByLevel[lvl];
    const conf = bucket.total / (bucket.total + 6);
    const acc = bucket.total > 0 ? bucket.ok / bucket.total : 0;
    const errorPenalty = bucket.total > 0 ? Math.max(0, (1 - acc) - 0.15) * 40 : 0;
    gramScore += clamp(acc * conf * 100 - errorPenalty, 0, 100);
  }
  gramScore = clamp(Math.round(gramScore), 0, 600);

  // Real grammar exercise counts (never fake /600!)
  let totalGrammarEx = 0, coreGrammarEx = 0, extraGrammarEx = 0, solvedGrammarEx = 0, topicsStarted = 0, weakTopicsCount = 0;
  for (const t of effGrammar.topics) {
    totalGrammarEx += t.exercises.length;
    coreGrammarEx += t.coreCount;
    extraGrammarEx += t.extraCount;
    const st = getGrammarTopicScore(state, t.id);
    if (st.attempts > 0) {
      topicsStarted++;
      // Cap solved count per topic at its real exercise count
      solvedGrammarEx += Math.min(t.exercises.length, st.correct || 0);
      if (st.wrong > 0 || st.pct < 85) weakTopicsCount++;
    }
  }

  // Pillar 3: Placement Tests <= 90 days (20%)
  let placementScore = 0;
  if (recentPlacements.length > 0) {
    let wSum = 0, valSum = 0;
    recentPlacements.forEach((t, idx) => {
      const w = idx + 1;
      wSum += w;
      valSum += (Number(t.score) || 0) * w;
    });
    placementScore = clamp(Math.round(valSum / wSum), 0, 600);
  }

  // Pillar 4: Sprechen & Schreiben (Dialogs + Sentence Translations/Writing <= 90 days) (15%)
  const writeAns = recentAnswers.filter((a) => a.area === "writing" || a.area === "translation");
  const writeAcc = writeAns.length > 0 ? writeAns.filter((a) => a.correct).length / writeAns.length : 0;
  const writeConf = writeAns.length / (writeAns.length + 12);
  const writePts = writeAcc * writeConf * 600;
  const dialogPts = recentDialogs.length > 0
    ? recentDialogs.reduce((s, d) => s + (Number(d.score) || 0), 0) / recentDialogs.length
    : 0;
  const productionScore = clamp(Math.round(
    recentDialogs.length > 0 && writeAns.length > 0 ? (writePts * 0.5 + dialogPts * 0.5)
    : recentDialogs.length > 0 ? dialogPts * 0.8
    : writePts * 0.85
  ), 0, 600);

  // Weighted raw score
  const rawScore = clamp(Math.round(
    vocabScore * 0.35 +
    gramScore * 0.30 +
    placementScore * 0.20 +
    productionScore * 0.15
  ), 0, 600);

  // 5 Hard Promotion Brakes
  const brakes = [];
  let cappedScore = rawScore;

  const totalEvidence = recentAnswers.length + recentPlacements.length * 10 + recentDialogs.length * 8;
  if (totalEvidence < 15 && cappedScore > 140) {
    cappedScore = 140;
    brakes.push({ name: "Stichproben-Bremse", cap: "max. A2 (40 %)", reason: `Erst ${totalEvidence} 90-Tage-Belege vorhanden (mind. 15 nötig).` });
  } else if (totalEvidence < 40 && cappedScore > 280) {
    cappedScore = 280;
    brakes.push({ name: "Stichproben-Bremse", cap: "max. B1 (80 %)", reason: `Für B2+ werden mind. 40 aktuelle 90-Tage-Belege benötigt (aktuell ${totalEvidence}).` });
  }

  for (const lvl of ["A1", "A2", "B1"]) {
    const lvlAns = recentAnswers.filter((a) => a.level === lvl);
    if (lvlAns.length >= 6) {
      const acc = lvlAns.filter((a) => a.correct).length / lvlAns.length;
      const capLimit = (LEVEL_INDEX[lvl] + 1) * 100 + 45;
      if (acc < 0.75 && cappedScore > capLimit) {
        cappedScore = capLimit;
        brakes.push({
          name: `Fundament-Bremse (${lvl})`,
          cap: `gedeckelt bei ${LEVELS[Math.min(5, Math.floor(capLimit / 100))]}`,
          reason: `Trefferquote auf ${lvl} liegt bei ${Math.round(acc * 100)} % (mind. 75 % für Aufstieg nötig).`
        });
      }
    }
  }

  const totalMastered = vocabBreak.total.mastered;
  if (totalMastered < 20 && cappedScore > 260) {
    cappedScore = 260;
    brakes.push({ name: "Wortschatz-Substanz-Tor", cap: "max. B1 (60 %)", reason: `Erst ${totalMastered} dauerhaft gekonnte Wörter (Stufe 5 / Archiv); mind. 20 für B2.` });
  } else if (totalMastered < 60 && cappedScore > 380) {
    cappedScore = 380;
    brakes.push({ name: "Wortschatz-Substanz-Tor", cap: "max. B2 (80 %)", reason: `Für C1 werden mind. 60 dauerhaft gekonnte Wörter verlangt (aktuell ${totalMastered}).` });
  }

  const coreMin = Math.min(vocabScore, gramScore);
  if (cappedScore > coreMin + 220 && cappedScore > 180) {
    cappedScore = Math.max(180, coreMin + 220);
    brakes.push({ name: "Ausgewogenheits-Tor", cap: `max. ${LEVELS[Math.min(5, Math.floor(cappedScore / 100))]}`, reason: "Wortschatz und Grammatik liegen zu weit auseinander – stärke die schwächere Säule." });
  }

  const prodCount = writeAns.length + recentDialogs.length * 3;
  if (prodCount < 5 && cappedScore > 295) {
    cappedScore = 295;
    brakes.push({ name: "Sprechen-&-Schreiben-Tor", cap: "max. B1 (95 %)", reason: `Für B2+ braucht es Dialoge oder Satzübersetzungen (aktuell ${prodCount}/5 in den letzten 90 Tagen).` });
  }

  const finalScore = clamp(Math.round(cappedScore), 0, 599);
  const lvlIdx = Math.min(5, Math.floor(finalScore / 100));
  const level = LEVELS[lvlIdx];
  const levelProgressPct = finalScore >= 599 ? 100 : (finalScore % 100);
  const prevLevel = lvlIdx > 0 ? LEVELS[lvlIdx - 1] : "Start";
  const nextLevel = lvlIdx < 5 ? LEVELS[lvlIdx + 1] : "C2+";

  const recentOk = recentAnswers.filter((a) => a.correct).length;
  const recentWrong = recentAnswers.length - recentOk;
  const overallAcc = recentAnswers.length > 0 ? Math.round((recentOk / recentAnswers.length) * 100) : 0;

  return {
    rawScore,
    finalScore,
    level,
    levelIdx: lvlIdx,
    levelProgressPct,
    prevLevel,
    nextLevel,
    pillars: { vocab: vocabScore, grammar: gramScore, placement: placementScore, production: productionScore },
    pillarDetails: {
      vocab: {
        pct: Math.round((vocabScore / 600) * 100),
        loaded: vocabBreak.total.loaded,
        mastered: vocabBreak.total.mastered,
        masteredOfLoadedPct: vocabBreak.total.pctMasteredOfLoaded,
        catalogTotal: vocabBreak.total.catalogCount,
        targetTotal: vocabBreak.total.target
      },
      grammar: {
        pct: Math.round((gramScore / 600) * 100),
        totalExercises: totalGrammarEx,
        coreExercises: coreGrammarEx,
        extraExercises: extraGrammarEx,
        solvedExercises: solvedGrammarEx,
        solvedPct: totalGrammarEx > 0 ? Math.round((solvedGrammarEx / totalGrammarEx) * 100) : 0,
        topicsTotal: effGrammar.topics.length,
        topicsStarted,
        weakTopicsCount
      },
      placement: {
        pct: Math.round((placementScore / 600) * 100),
        tests90d: recentPlacements.length,
        lastTest: recentPlacements.length ? recentPlacements[recentPlacements.length - 1] : null
      },
      production: {
        pct: Math.round((productionScore / 600) * 100),
        dialogs90d: recentDialogs.length,
        sentences90d: writeAns.length
      }
    },
    brakes,
    evidence: {
      answers90d: recentAnswers.length,
      correct90d: recentOk,
      wrong90d: recentWrong,
      accuracy90d: overallAcc,
      placements90d: recentPlacements.length,
      archivedPlacements: (state.placementTests || []).length - recentPlacements.length,
      dialogs90d: recentDialogs.length,
      sentences90d: writeAns.length
    },
    vocabBreak
  };
}

export function getGrammarTopicScore(state, topicId) {
  const s = state.grammarStats?.[topicId];
  if (!s || !s.attempts) return { pct: 0, attempts: 0, correct: 0, wrong: 0, status: "new" };
  const acc = s.correct / s.attempts;
  const conf = s.attempts / (s.attempts + 2);
  const pct = Math.round(acc * conf * 100);
  const status = pct >= 80 ? "strong" : pct >= 45 ? "mid" : "weak";
  return { pct, attempts: s.attempts, correct: s.correct || 0, wrong: s.wrong || 0, status };
}

export function getWeakGrammarTopics(grammarData, state, limit = 4) {
  return grammarData.topics
    .map((t) => ({ topic: t, stat: getGrammarTopicScore(state, t.id) }))
    .sort((a, b) => a.stat.pct - b.stat.pct || a.stat.attempts - b.stat.attempts)
    .slice(0, limit);
}
