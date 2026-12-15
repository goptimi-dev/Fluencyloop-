import { LEVELS, LEVEL_INDEX, DAY_MS, WINDOW_DAYS, clamp } from "./utils.js?v=3";
import { getLevelVocabBreakdown } from "./srs.js?v=3";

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

// Strict 90-day CEFR Evaluation Engine (0..600 points -> A1..C2 with 0..100% scale)
export function evaluateProfile(baseVocab, grammarData, state) {
  const now = Date.now();
  const recentAnswers = (state.answerLog || []).filter((a) => isWithin90Days(a.ts, now));
  const recentPlacements = (state.placementTests || []).filter((t) => isWithin90Days(t.ts, now));
  const recentDialogs = (state.conversations || []).filter((c) => isWithin90Days(c.ts, now));

  const vocabBreak = getLevelVocabBreakdown(baseVocab, state);

  // Pillar 1: Vocabulary Substance & Mastery (0..600) — weighted 35%
  // Based on real EVP targets + active/mastered words + 90-day vocab accuracy
  let vocabLevelPts = 0;
  for (const row of vocabBreak.levels) {
    // Give meaningful credit for mastered words relative to EVP target (plus partial credit for active learning)
    const effective = row.mastered + row.active * 0.18;
    const ratio = clamp(effective / Math.max(1, row.target * 0.35), 0, 1); // 35% of full EVP tier yields full tier points
    vocabLevelPts += ratio * 100;
  }
  const vocabAns = recentAnswers.filter((a) => a.area === "vocab" || a.area === "listening" || a.area === "speaking");
  const vocabAcc = vocabAns.length > 0 ? vocabAns.filter((a) => a.correct).length / vocabAns.length : 0;
  const vocabConf = vocabAns.length / (vocabAns.length + 18); // Bayesian dampening
  const vocabScore = clamp(Math.round(vocabLevelPts * 0.72 + (vocabAcc * 600 * vocabConf) * 0.28), 0, 600);

  // Pillar 2: Grammar Accuracy & Breadth (0..600) — weighted 30%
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

  // Pillar 3: Placement Tests <= 90 days (0..600) — weighted 20%
  let placementScore = 0;
  if (recentPlacements.length > 0) {
    // Weighted average favoring most recent test
    let wSum = 0, valSum = 0;
    recentPlacements.forEach((t, idx) => {
      const w = idx + 1;
      wSum += w;
      valSum += (Number(t.score) || 0) * w;
    });
    placementScore = clamp(Math.round(valSum / wSum), 0, 600);
  }

  // Pillar 4: Active Production (Writing, Translations, Conversations) <= 90 days (0..600) — weighted 15%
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

  // 5 Hard Promotion Brakes (anti-inflation!)
  const brakes = [];
  let cappedScore = rawScore;

  // Brake 1: Sample Size Brake (need real 90-day evidence)
  const totalEvidence = recentAnswers.length + recentPlacements.length * 10 + recentDialogs.length * 8;
  if (totalEvidence < 15 && cappedScore > 140) {
    cappedScore = 140;
    brakes.push({ name: "Stichproben-Bremse", cap: "max. A2 (40 %)", reason: `Erst ${totalEvidence} 90-Tage-Belege vorhanden (mind. 15 für volle Freigabe nötig).` });
  } else if (totalEvidence < 40 && cappedScore > 280) {
    cappedScore = 280;
    brakes.push({ name: "Stichproben-Bremse", cap: "max. B1 (80 %)", reason: `Für B2+ werden mind. 40 aktuelle 90-Tage-Belege benötigt (aktuell ${totalEvidence}).` });
  }

  // Brake 2: Foundation Error Brake (<75% accuracy on A1/A2/B1 caps higher tier)
  for (const lvl of ["A1", "A2", "B1"]) {
    const lvlAns = recentAnswers.filter((a) => a.level === lvl);
    if (lvlAns.length >= 6) {
      const acc = lvlAns.filter((a) => a.correct).length / lvlAns.length;
      const capLimit = (LEVEL_INDEX[lvl] + 1) * 100 + 45;
      if (acc < 0.75 && cappedScore > capLimit) {
        cappedScore = capLimit;
        brakes.push({
          name: `Fundament-Bremse (${lvl})`,
          cap: `gedeckelt bei ${capLimit} Pkt.`,
          reason: `Trefferquote auf ${lvl} liegt bei ${Math.round(acc * 100)} % (mind. 75 % für Aufstieg nötig).`
        });
      }
    }
  }

  // Brake 3: Vocabulary Substance Gate (need mastered/archived words for B1/B2/C1)
  const totalMastered = vocabBreak.total.mastered;
  if (totalMastered < 20 && cappedScore > 260) {
    cappedScore = 260;
    brakes.push({ name: "Wortschatz-Substanz-Tor", cap: "max. B1 (60 %)", reason: `Erst ${totalMastered} dauerhaft gekonnte Wörter (Stufe 5 / Archiv); mind. 20 für B2-Freigabe.` });
  } else if (totalMastered < 60 && cappedScore > 380) {
    cappedScore = 380;
    brakes.push({ name: "Wortschatz-Substanz-Tor", cap: "max. B2 (80 %)", reason: `Für C1 werden mind. 60 dauerhaft gekonnte Wörter verlangt (aktuell ${totalMastered}).` });
  }

  // Brake 4: Balance Gate (weakest core pillar cannot lag > 220 pts behind)
  const coreMin = Math.min(vocabScore, gramScore);
  if (cappedScore > coreMin + 220 && cappedScore > 180) {
    cappedScore = Math.max(180, coreMin + 220);
    brakes.push({ name: "Ausgewogenheits-Tor", cap: `max. ${cappedScore} Pkt.`, reason: "Wortschatz und Grammatik liegen zu weit auseinander – stärke die schwächere Säule." });
  }

  // Brake 5: Active Production Gate (cannot reach B2+ without writing/dialog evidence)
  const prodCount = writeAns.length + recentDialogs.length * 3;
  if (prodCount < 5 && cappedScore > 295) {
    cappedScore = 295;
    brakes.push({ name: "Aktive-Produktions-Tor", cap: "max. B1 (95 %)", reason: `Für B2+ braucht es aktive Sätze/Dialoge (aktuell ${prodCount}/5 in den letzten 90 Tagen).` });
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
    brakes,
    evidence: {
      answers90d: recentAnswers.length,
      correct90d: recentOk,
      wrong90d: recentWrong,
      accuracy90d: overallAcc,
      placements90d: recentPlacements.length,
      archivedPlacements: (state.placementTests || []).length - recentPlacements.length,
      dialogs90d: recentDialogs.length
    },
    vocabBreak
  };
}

export function getGrammarTopicScore(state, topicId) {
  const s = state.grammarStats?.[topicId];
  if (!s || !s.attempts) return { pct: 0, attempts: 0, status: "new" };
  const acc = s.correct / s.attempts;
  const conf = s.attempts / (s.attempts + 2);
  const pct = Math.round(acc * conf * 100);
  const status = pct >= 80 ? "strong" : pct >= 45 ? "mid" : "weak";
  return { pct, attempts: s.attempts, correct: s.correct, wrong: s.wrong, status };
}

export function getWeakGrammarTopics(grammarData, state, limit = 4) {
  return grammarData.topics
    .map((t) => ({ topic: t, stat: getGrammarTopicScore(state, t.id) }))
    .sort((a, b) => a.stat.pct - b.stat.pct || a.stat.attempts - b.stat.attempts)
    .slice(0, limit);
}
