import { shuffle, sentenceSimilarity, normalizeText, wordDiffHtml } from "./utils.js?v=7";
import { getAllCatalogWords, isWordDue, recordWordReview, addWordToActive } from "./srs.js?v=7";
import { getWeakGrammarTopics, updateStreak, getEffectiveGrammarData, recordDailyXp } from "./scoring.js?v=7";

export const DURATION_TASKS = { 5: 7, 10: 14, 15: 21, 30: 38 };

function buildDistractors(allWords, targetWord, field = "de", count = 3) {
  const picked = [];
  const n = allWords.length;
  const maxTries = Math.min(n * 3, 240);
  for (let i = 0; i < maxTries && picked.length < count && n > 1; i++) {
    const w = allWords[Math.floor(Math.random() * n)];
    if (!w || w.id === targetWord.id) continue;
    const val = w[field];
    if (!val || val === "(noch ohne DE-Übersetzung)" || val === targetWord[field]) continue;
    if (!picked.includes(val)) picked.push(val);
  }
  if (picked.length < count) {
    for (const w of allWords) {
      if (picked.length >= count) break;
      if (!w || w.id === targetWord.id) continue;
      const val = w[field];
      if (!val || val === "(noch ohne DE-Übersetzung)" || val === targetWord[field]) continue;
      if (!picked.includes(val)) picked.push(val);
    }
  }
  return shuffle([targetWord[field], ...picked]);
}

function makeClozeSentence(word) {
  if (!word.ex) return { prompt: `Ergänze das gesuchte englische Wort für "${word.de}": ___`, answer: word.en };
  const escaped = word.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b${escaped}\\b`, "i");
  if (re.test(word.ex)) {
    return { prompt: word.ex.replace(re, "_____"), answer: word.en };
  }
  return { prompt: `${word.ex} → Gesuchte Vokabel (${word.de}): _____`, answer: word.en };
}

export function createVocabTask(word, allWords, mode = "auto", reason = "") {
  let chosenMode = mode === "auto"
    ? (["vocab_mc", "vocab_listen", "vocab_cloze", "vocab_speak"][Math.floor(Math.random() * 4)])
    : mode;
  // If word comes from an open corpus without example sentence, skip cloze & prefer MC / listening / speaking
  if (chosenMode === "vocab_cloze" && !word.ex) chosenMode = "vocab_mc";
  if ((chosenMode === "vocab_mc" || chosenMode === "vocab_listen") && (!word.de || word.de === "(noch ohne DE-Übersetzung)")) chosenMode = "vocab_speak";

  if (chosenMode === "translate_de_en") {
    return {
      kind: "translate_de_en",
      area: "translation",
      level: word.level,
      wordId: word.id,
      word,
      reason: reason || "Satz-Übersetzung DE → EN",
      prompt: word.exDe || `Übersetze mit "${word.en}": ${word.de}`,
      accepted: [word.ex || word.en],
      keywords: [word.en.split(" ")[0]],
      hint: `Kernvokabel: ${word.en} (${word.de})`
    };
  }
  if (chosenMode === "translate_en_de") {
    return {
      kind: "translate_en_de",
      area: "translation",
      level: word.level,
      wordId: word.id,
      word,
      reason: reason || "Satz-Übersetzung EN → DE",
      prompt: word.ex || word.en,
      accepted: [word.exDe || word.de],
      keywords: [word.de.split("/")[0].trim().split(" ")[0]],
      hint: `Schlüsselwort: ${word.en} = ${word.de}`
    };
  }
  if (chosenMode === "vocab_listen") {
    return {
      kind: "vocab_listen",
      area: "listening",
      level: word.level,
      wordId: word.id,
      word,
      reason: reason || "Hörverständnis (Web Speech)",
      audioText: word.ex || word.en,
      opts: buildDistractors(allWords, word, "de", 3),
      ans: word.de
    };
  }
  if (chosenMode === "vocab_speak") {
    return {
      kind: "vocab_speak",
      area: "speaking",
      level: word.level,
      wordId: word.id,
      word,
      reason: reason || "Aussprache & Nachsprechen",
      targetSentence: word.ex || word.en
    };
  }
  if (chosenMode === "vocab_cloze") {
    const cloze = makeClozeSentence(word);
    return {
      kind: "vocab_cloze",
      area: "writing",
      level: word.level,
      wordId: word.id,
      word,
      reason: reason || "Aktives Einsetzen (Lückentext)",
      prompt: cloze.prompt,
      accepted: [word.en],
      hint: `Bedeutung: ${word.de}`
    };
  }
  return {
    kind: "vocab_mc",
    area: "vocab",
    level: word.level,
    wordId: word.id,
    word,
    reason: reason || "Wortschatz-Abruf",
    opts: buildDistractors(allWords, word, "de", 3),
    ans: word.de
  };
}

export function createGrammarTask(topic, ex, blind = false, reason = "") {
  return {
    kind: ex.kind === "gap" ? "grammar_gap" : "grammar_mc",
    area: "grammar",
    level: topic.level,
    topicId: topic.id,
    topicTitle: topic.title,
    rule: topic.rule,
    pitfall: topic.pitfall,
    blind,
    reason: reason || (blind ? "🎲 Blind-Mix (Thema wird nach Antwort enthüllt)" : `Grammatik: ${topic.title}`),
    q: ex.q,
    opts: ex.opts || [],
    ans: Array.isArray(ex.ans) ? ex.ans : [ex.ans],
    exp: ex.exp
  };
}

export function buildAdaptiveSession(baseVocab, grammarData, state, minutes = 10) {
  const targetCount = DURATION_TASKS[minutes] || 14;
  const allWords = getAllCatalogWords(baseVocab, state);
  const now = Date.now();

  // 1. Due active words
  const dueWords = allWords.filter((w) => isWordDue(state.vocabProgress[w.id], now));
  // 2. Active non-due words (if few due)
  const activeWords = allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived);
  // 3. New pool words if user has very few active words
  const poolWords = allWords.filter((w) => !state.vocabProgress[w.id]);

  let vocabPool = [...dueWords];
  if (vocabPool.length < Math.ceil(targetCount * 0.5)) {
    const extraActive = shuffle(activeWords.filter((w) => !vocabPool.some((v) => v.id === w.id)));
    vocabPool.push(...extraActive);
  }
  if (vocabPool.length < 4 && poolWords.length > 0) {
    const newOnes = poolWords.slice(0, 4);
    for (const w of newOnes) addWordToActive(state, w.id);
    vocabPool.push(...newOnes);
  }

  const tasks = [];
  const vocabSlots = Math.max(3, Math.round(targetCount * 0.45));
  const transSlots = Math.max(2, Math.round(targetCount * 0.25));
  const gramSlots = Math.max(2, targetCount - vocabSlots - transSlots);

  const modes = ["vocab_mc", "vocab_listen", "vocab_cloze", "vocab_speak"];
  for (let i = 0; i < vocabSlots && vocabPool.length > 0; i++) {
    const w = vocabPool[i % vocabPool.length];
    const p = state.vocabProgress[w.id];
    const reason = p && isWordDue(p, now) ? `⏰ Fällig (Stufe ${p.stage}/5)` : "🎯 Wortschatz-Festigung";
    tasks.push(createVocabTask(w, allWords, modes[i % modes.length], reason));
  }

  const transCandidates = shuffle(vocabPool.filter((w) => w.ex && w.exDe));
  for (let i = 0; i < transSlots && transCandidates.length > 0; i++) {
    const w = transCandidates[i % transCandidates.length];
    const dir = i % 2 === 0 ? "translate_de_en" : "translate_en_de";
    tasks.push(createVocabTask(w, allWords, dir, dir === "translate_de_en" ? "🇩🇪→🇬🇧 Aktive Satz-Übersetzung" : "🇬🇧→🇩🇪 Satz-Verständnis"));
  }

  const effGram = getEffectiveGrammarData(grammarData, state);
  const weakTopics = getWeakGrammarTopics(effGram, state, 6);
  for (let i = 0; i < gramSlots && weakTopics.length > 0; i++) {
    const item = weakTopics[i % weakTopics.length];
    const ex = item.topic.exercises[i % item.topic.exercises.length];
    const reason = item.stat.attempts === 0
      ? `🆕 Neues Grammatik-Thema (${item.topic.level})`
      : `🎯 Grammatik-Lücke (${item.stat.pct} %)`;
    tasks.push(createGrammarTask(item.topic, ex, false, reason));
  }

  return createSessionState({
    title: `Adaptive Einheit (${minutes} Min.)`,
    minutes,
    tasks: shuffle(tasks).slice(0, targetCount)
  });
}

export function buildVocabModeSession(baseVocab, state, mode, customWordList = null, minutes = 10) {
  const allWords = getAllCatalogWords(baseVocab, state);
  const now = Date.now();
  let words = [];
  let title = "Wortschatz-Training";
  let taskMode = "auto";

  if (customWordList && customWordList.length > 0) {
    words = shuffle(customWordList);
    title = `Gefilterte Wörter (${words.length})`;
  } else if (mode === "due") {
    words = shuffle(allWords.filter((w) => isWordDue(state.vocabProgress[w.id], now)));
    title = "⏰ Fällige Wörter (5-Stufen-SRS)";
  } else if (mode === "new") {
    words = shuffle(allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived && state.vocabProgress[w.id].stage === 0));
    title = "✨ Neue Wörter (Stufe 0)";
  } else if (mode === "optimized") {
    const due = shuffle(allWords.filter((w) => isWordDue(state.vocabProgress[w.id], now)));
    const fresh = shuffle(allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived && state.vocabProgress[w.id].stage <= 1));
    const old = shuffle(allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived && state.vocabProgress[w.id].stage >= 2));
    words = [...due.slice(0, 6), ...fresh.slice(0, 5), ...old.slice(0, 4)];
    title = "⚡ Optimierte Einheit (60/40 Neu + Alt)";
  } else if (mode === "translate_de_en") {
    const active = allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived && w.ex && w.exDe);
    words = shuffle(active.length >= 4 ? active : allWords.filter((w) => w.ex && w.exDe).slice(0, 20));
    title = "🇩🇪→🇬🇧 Ganze Sätze ins Englische";
    taskMode = "translate_de_en";
  } else if (mode === "translate_en_de") {
    const active = allWords.filter((w) => state.vocabProgress[w.id] && !state.vocabProgress[w.id].archived && w.ex && w.exDe);
    words = shuffle(active.length >= 4 ? active : allWords.filter((w) => w.ex && w.exDe).slice(0, 20));
    title = "🇬🇧→🇩🇪 Ganze Sätze ins Deutsche";
    taskMode = "translate_en_de";
  }

  // Deduplicate by id
  const seen = new Set();
  words = words.filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)));
  const maxTasks = Math.min(DURATION_TASKS[minutes] || 14, Math.max(words.length, 1));
  const modesCycle = ["vocab_mc", "vocab_cloze", "vocab_listen", "vocab_speak"];
  const tasks = words.slice(0, maxTasks).map((w, i) =>
    createVocabTask(w, allWords, taskMode === "auto" ? modesCycle[i % modesCycle.length] : taskMode, title)
  );

  return createSessionState({ title, minutes, tasks });
}

export function buildGrammarSession(rawGrammarData, state, { topicId = null, clusterId = null, blindMode = null, customClusters = [] }) {
  const grammarData = getEffectiveGrammarData(rawGrammarData, state);
  let topics = [];
  let title = "Grammatik-Training";
  let blind = false;

  if (topicId) {
    topics = grammarData.topics.filter((t) => t.id === topicId);
    title = topics[0] ? `Grammatik: ${topics[0].title}` : title;
  } else if (clusterId) {
    const c = grammarData.clusters.find((x) => x.id === clusterId);
    topics = grammarData.topics.filter((t) => t.cluster === clusterId);
    title = c ? `Cluster: ${c.name}` : title;
  } else if (blindMode === "weak") {
    topics = getWeakGrammarTopics(grammarData, state, 6).map((x) => x.topic);
    title = "🎲 Blind-Mix: Schwachstellen";
    blind = true;
  } else if (blindMode === "all") {
    topics = shuffle(grammarData.topics).slice(0, 8);
    title = "🎲 Blind-Mix: Alle 22 Themen";
    blind = true;
  } else if (blindMode === "custom") {
    topics = grammarData.topics.filter((t) => customClusters.includes(t.cluster));
    title = "🎲 Blind-Mix: Eigene Cluster-Auswahl";
    blind = true;
  }

  const tasks = [];
  for (const t of topics) {
    for (const ex of t.exercises) {
      tasks.push(createGrammarTask(t, ex, blind));
    }
  }
  return createSessionState({
    title,
    minutes: 10,
    tasks: (blind ? shuffle(tasks) : tasks).slice(0, 15)
  });
}

export function createSessionState({ title, minutes, tasks }) {
  return {
    active: true,
    finished: false,
    title,
    minutes,
    secondsLeft: minutes * 60,
    tasks,
    index: 0,
    answered: false,
    lastResult: null,
    results: [],
    reinforcedIds: new Set()
  };
}

export function evaluateTaskAnswer(session, state, userAnswer) {
  const task = session.tasks[session.index];
  if (!task || session.answered) return null;

  let ok = false;
  let expected = "";
  let diffHtml = "";
  let explanation = "";

  if (task.kind === "vocab_mc" || task.kind === "vocab_listen") {
    expected = task.ans;
    ok = normalizeText(userAnswer) === normalizeText(expected);
    explanation = `${task.word.en} = ${task.word.de}. Beispiel: "${task.word.ex}" (${task.word.exDe})`;
  } else if (task.kind === "vocab_cloze") {
    expected = task.accepted[0];
    const sim = sentenceSimilarity(userAnswer, task.accepted);
    ok = sim.ok || normalizeText(userAnswer) === normalizeText(expected);
    diffHtml = wordDiffHtml(expected, userAnswer);
    explanation = `${task.word.en} (${task.word.de}) – ${task.word.hook || ""}`;
  } else if (task.kind === "vocab_speak") {
    expected = task.targetSentence;
    const sim = sentenceSimilarity(userAnswer, [expected]);
    ok = sim.score >= 0.65;
    diffHtml = wordDiffHtml(expected, userAnswer);
    explanation = `Übereinstimmung: ${Math.round(sim.score * 100)} %. Übersetzung: ${task.word.exDe || task.word.de}`;
  } else if (task.kind === "translate_de_en" || task.kind === "translate_en_de") {
    const sim = sentenceSimilarity(userAnswer, task.accepted, task.keywords);
    expected = sim.best;
    ok = sim.ok;
    diffHtml = wordDiffHtml(expected, userAnswer);
    explanation = `Mustersatz: "${expected}" · Kernvokabel: ${task.word.en} = ${task.word.de}`;
  } else if (task.kind === "grammar_mc") {
    expected = task.ans[0];
    ok = normalizeText(userAnswer) === normalizeText(expected);
    explanation = task.exp;
  } else if (task.kind === "grammar_gap") {
    expected = task.ans[0];
    ok = task.ans.some((a) => normalizeText(userAnswer) === normalizeText(a));
    diffHtml = wordDiffHtml(expected, userAnswer);
    explanation = task.exp;
  }

  // Persist into SRS / grammar stats / 90-day answer log
  updateStreak(state);
  let comboNow = 0;
  for (let ci = session.results.length - 1; ci >= 0; ci--) { if (session.results[ci].ok) comboNow++; else break; }
  const xpGained = recordDailyXp(state, ok, ok ? comboNow + 1 : 0);
  if (task.wordId) {
    recordWordReview(state, task.wordId, ok, task.level, task.area);
  } else if (task.topicId) {
    if (!state.grammarStats[task.topicId]) {
      state.grammarStats[task.topicId] = { attempts: 0, correct: 0, wrong: 0, lastAt: Date.now() };
    }
    const g = state.grammarStats[task.topicId];
    g.attempts++;
    if (ok) g.correct++; else g.wrong++;
    g.lastAt = Date.now();
    state.answerLog.push({ ts: Date.now(), level: task.level, area: "grammar", correct: ok, topicId: task.topicId });
    if (state.answerLog.length > 2000) state.answerLog = state.answerLog.slice(-2000);
  }

  // Interleaving reinforcement: if wrong, re-queue once 2 steps later inside the same session
  const reKey = task.wordId || (task.topicId + "_" + task.q);
  if (!ok && !session.reinforcedIds.has(reKey)) {
    session.reinforcedIds.add(reKey);
    const clone = { ...task, reason: "🔁 Sofort-Festigung nach Fehler" };
    const insertAt = Math.min(session.tasks.length, session.index + 3);
    session.tasks.splice(insertAt, 0, clone);
  }

  const res = {
    ok,
    userAnswer: String(userAnswer || ""),
    expected,
    diffHtml,
    explanation,
    xpGained,
    task
  };
  session.answered = true;
  session.lastResult = res;
  session.results.push(res);
  return res;
}
