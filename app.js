import { LEVELS, DAY_MS, uid, showToast, downloadFile, normalizeText, sentenceSimilarity } from "./utils.js?v=7";
import {
  loadContainer, loadContainerAsync, saveContainer, saveStateToSlot, loadSlotAsActive,
  createCustomSlot, deleteOrClearSlot, renameSlot, migrateLegacyState,
  scanLegacyLocalStorage, inspectAndImportBackup, DEFAULT_EVP_TARGETS
} from "./storage.js?v=7";
import { speakText, stopSpeaking, startRecognition, playSfx } from "./speech.js?v=7";
import {
  getAllCatalogWords, addWordToActive, archiveWord, unarchiveWord,
  pullWordsFromPool
} from "./srs.js?v=7";
import { evaluateProfile, updateStreak } from "./scoring.js?v=7";
import {
  buildAdaptiveSession, buildVocabModeSession, buildGrammarSession,
  evaluateTaskAnswer
} from "./session.js?v=7";
import { startDialogState, sendDialogMessage, evaluateAndFinishDialog } from "./dialog.js?v=7";
import { SAMPLE_CSV, parseImportText, commitImportedWords } from "./importer.js?v=7";
import { DEFAULT_NGSL_BANDS, fetchOnlineCatalogBundle, fetchOnlineDictionary, parseDictionaryText, parseCatalogFiles, activateCatalogPath, enrichActiveCatalogWithDict, resetToStarterCatalog } from "./catalog.js?v=7";
import {
  renderDashboard, renderLearnView, renderVocabView, renderGrammarView,
  renderDialogView, renderSettingsView, renderSlotsModal, renderImportModal, renderCatalogModal
} from "./views.js?v=7";

const app = {
  baseVocab: [],
  grammarData: { clusters: [], topics: [] },
  grammarExtra: {},
  scenarios: { dialogs: [], placement: [] },
  container: null,
  state: null,
  tab: "dashboard",
  session: null,
  sessionTimer: null,
  placement: null,
  dialog: null,
  modal: null, // null | "slots" | "import"
  lastImportedWords: [],
  ui: {
    dashboardDetailsOpen: false,
    vocabLevelsOpen: true,
    vocabSubtab: "active",
    vocabSearch: "",
    vocabLevel: "ALL",
    vocabType: "ALL",
    vocabStatus: "ALL",
    vocabPageSize: 60,
    pullCount: 100,
    grammarCluster: "ALL",
    openGrammarTopic: null,
    importTab: "single",
    importDest: "pool",
    importDefaultLevel: "B1",
    importAutoActivate: false,
    importPreview: [],
    importOnlyMissing: false,
    aiGeneratingLevel: null,
    aiGrammarTopic: null,
    slotImportStatus: "",
    slotImportError: false,
    catalogSelectedPath: "kelly",
    catalogLoadingMsg: "",
    catalogErrorMsg: "",
    catalogRawFiles: [],
    catalogDictMap: null,
    catalogPreview: null,
    catalogCarryOver: true,
    ngslBands: { ...DEFAULT_NGSL_BANDS }
  }
};

const SOUND_ON_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
const SOUND_OFF_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

function launchConfetti(count = 26) {
  const layer = document.getElementById("confetti-layer");
  if (!layer) return;
  const colors = ["#0f8a83", "#2dd4bf", "#e06338", "#fbbf24", "#10b981", "#c084fc", "#f472b6"];
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.className = "confetti-piece";
    el.style.left = `${Math.random() * 96 + 2}%`;
    el.style.background = colors[i % colors.length];
    el.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
    el.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1850);
  }
}

const SUN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
const MOON_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

function haptic(pattern = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch { /* ignore on unsupported platforms */ }
}

function applyThemeAndHeader() {
  const isDark = app.state.theme === "dark";
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  const themeBtn = document.getElementById("btn-theme");
  if (themeBtn) themeBtn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
  const speedBtn = document.getElementById("btn-speed");
  if (speedBtn) speedBtn.textContent = `${app.state.speechRate}x`;
  const soundBtn = document.getElementById("btn-sound");
  if (soundBtn) {
    const sOn = app.state.soundEnabled !== false;
    soundBtn.innerHTML = sOn ? SOUND_ON_SVG : SOUND_OFF_SVG;
    soundBtn.classList.toggle("active", sOn);
  }
  document.querySelectorAll(".nav-pill, .dock-item, .nav-settings-btn, .tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === app.tab);
  });
  const inFocus = app.tab === "learn" && Boolean(
    (app.session && app.session.active && !app.session.finished) ||
    (app.placement && app.placement.active && !app.placement.finished)
  );
  document.body.classList.toggle("focus-mode", inFocus);
}

function persist() {
  app.container.slots[app.container.activeSlotId].state = app.state;
  saveContainer(app.container);
}

function stopSessionTimer() {
  if (app.sessionTimer) {
    clearInterval(app.sessionTimer);
    app.sessionTimer = null;
  }
}

function startSessionTimer() {
  stopSessionTimer();
  app.sessionTimer = setInterval(() => {
    if (!app.session || !app.session.active || app.session.finished) {
      stopSessionTimer();
      return;
    }
    if (app.session.secondsLeft > 0) {
      app.session.secondsLeft--;
      const el = document.getElementById("session-timer");
      if (el) {
        const mm = String(Math.floor(app.session.secondsLeft / 60)).padStart(2, "0");
        const ss = String(app.session.secondsLeft % 60).padStart(2, "0");
        el.textContent = `${mm}:${ss}`;
      }
    } else {
      finishActiveSession();
    }
  }, 1000);
}

function finishActiveSession() {
  stopSessionTimer();
  if (!app.session) return;
  app.session.finished = true;
  const okCount = app.session.results.filter((r) => r.ok).length;
  app.state.sessionHistory.push({
    ts: Date.now(),
    title: app.session.title,
    correct: okCount,
    total: app.session.results.length
  });
  if (app.state.sessionHistory.length > 50) app.state.sessionHistory = app.state.sessionHistory.slice(-50);
  persist();
  const sOn = app.state.soundEnabled !== false;
  if (app.session.results.length > 0) {
    playSfx("finish", 1, sOn);
    if (okCount / app.session.results.length >= 0.7) launchConfetti(32);
  }
  render();
}

function launchSession(sess) {
  if (!sess || !sess.tasks || sess.tasks.length === 0) {
    showToast("Keine passenden Aufgaben gefunden – ziehe erst neue Vokabeln aus dem Pool.");
    return;
  }
  app.placement = null;
  app.session = sess;
  app.tab = "learn";
  startSessionTimer();
  persist();
  render();
}

function startPlacementTest() {
  stopSessionTimer();
  app.session = null;
  app.placement = {
    active: true,
    finished: false,
    questions: app.scenarios.placement.slice(),
    index: 0,
    answered: false,
    lastResult: null,
    records: [],
    result: null
  };
  app.tab = "learn";
  render();
}

function evaluatePlacementAnswer(userAnswer) {
  const pl = app.placement;
  if (!pl || pl.answered) return;
  const q = pl.questions[pl.index];
  let ok = false;
  if (q.kind === "mc" || q.kind === "gap") {
    ok = q.ans.some((a) => normalizeText(a) === normalizeText(userAnswer));
  } else {
    const sim = sentenceSimilarity(userAnswer, q.ans, q.keywords || []);
    ok = sim.ok;
  }
  pl.answered = true;
  pl.lastResult = { ok, userAnswer: String(userAnswer || "") };
  haptic(ok ? [12, 30, 18] : [38]);
  pl.records.push({ level: q.level, ok });
  // Also log to 90-day answer log
  app.state.answerLog.push({ ts: Date.now(), level: q.level, area: q.kind === "translate" ? "translation" : "grammar", correct: ok });
  updateStreak(app.state);
  persist();
  render();
}

function advancePlacement() {
  const pl = app.placement;
  if (!pl) return;
  if (pl.index + 1 < pl.questions.length) {
    pl.index++;
    pl.answered = false;
    pl.lastResult = null;
    render();
    return;
  }
  // Strict placement calculation: anti-guessing + level-weighted ceiling
  const weights = { A1: 1, A2: 1.5, B1: 2.2, B2: 3.0, C1: 3.8, C2: 4.5 };
  let earned = 0, maxPts = 0, correct = 0;
  const byLvl = {};
  for (const r of pl.records) {
    const w = weights[r.level] || 1;
    maxPts += w;
    if (!byLvl[r.level]) byLvl[r.level] = { ok: 0, total: 0 };
    byLvl[r.level].total++;
    if (r.ok) { earned += w; correct++; byLvl[r.level].ok++; }
  }
  let score = Math.round((earned / Math.max(1, maxPts)) * 580);
  // Strict foundation cap inside placement test itself
  for (const [idx, lvl] of ["A1", "A2", "B1"].entries()) {
    if (byLvl[lvl] && byLvl[lvl].ok / byLvl[lvl].total < 0.65) {
      score = Math.min(score, (idx + 1) * 100 + 35);
    }
  }
  const lvl = LEVELS[Math.min(5, Math.floor(score / 100))];
  const entry = { ts: Date.now(), score, level: lvl, correct, total: pl.records.length };
  app.state.placementTests.push(entry);
  if (app.state.placementTests.length > 40) app.state.placementTests = app.state.placementTests.slice(-40);
  pl.finished = true;
  pl.result = entry;
  persist();
  render();
}

function getFilteredVocabList() {
  const allWords = getAllCatalogWords(app.baseVocab, app.state);
  const subtab = app.ui.vocabSubtab || "active";
  const q = (app.ui.vocabSearch || "").toLowerCase().trim();
  const lvl = app.ui.vocabLevel || "ALL";
  const typ = app.ui.vocabType || "ALL";
  const st = app.ui.vocabStatus || "ALL";

  return allWords.filter((w) => {
    const p = app.state.vocabProgress[w.id];
    if (subtab === "active" && (!p || p.archived)) return false;
    if (subtab === "pool" && p) return false;
    if (subtab === "archive" && (!p || !p.archived)) return false;
    if (lvl !== "ALL" && w.level !== lvl) return false;
    if (typ === "custom" && w.source !== "custom") return false;
    if ((typ === "word" || typ === "idiom") && w.type !== typ) return false;
    if (st === "due" && (!p || p.archived || p.stage >= 5 || (p.nextDue || 0) > Date.now())) return false;
    if (st === "new" && (!p || p.stage > 0)) return false;
    if (st === "mastered" && (!p || (!p.archived && p.stage < 5))) return false;
    if (q && !(w.en.toLowerCase().includes(q) || w.de.toLowerCase().includes(q) || (w.ex || "").toLowerCase().includes(q))) return false;
    return true;
  });
}

function renderModal() {
  const backdrop = document.getElementById("modal-backdrop");
  const content = document.getElementById("modal-content");
  if (!backdrop || !content) return;
  if (!app.modal) {
    backdrop.classList.add("hidden");
    content.innerHTML = "";
    return;
  }
  backdrop.classList.remove("hidden");
  if (app.modal === "slots") {
    content.innerHTML = renderSlotsModal({ container: app.container, legacyFound: scanLegacyLocalStorage(), ui: app.ui });
  } else if (app.modal === "import") {
    content.innerHTML = renderImportModal({ ui: app.ui });
    wireDropzone();
  } else if (app.modal === "catalog") {
    content.innerHTML = renderCatalogModal({ state: app.state, ui: app.ui });
    wireCatalogFileInputs();
  }
}

function wireDropzone() {
  const dz = document.getElementById("import-dropzone");
  const fileIn = document.getElementById("bulk-file-input");
  const readFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const ta = document.getElementById("bulk-textarea");
      if (ta) ta.value = text;
      app.ui.importPreview = parseImportText(text, getAllCatalogWords(app.baseVocab, app.state), app.ui.importDefaultLevel);
      renderModal();
      showToast(`${app.ui.importPreview.length} Zeilen eingelesen.`);
    };
    reader.readAsText(file);
  };
  if (fileIn) fileIn.onchange = () => readFile(fileIn.files?.[0]);
  if (dz) {
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("dragover"); };
    dz.ondragleave = () => dz.classList.remove("dragover");
    dz.ondrop = (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      readFile(e.dataTransfer?.files?.[0]);
    };
  }
}


function rebuildCatalogPreview() {
  if (!app.ui.catalogRawFiles || app.ui.catalogRawFiles.length === 0) {
    app.ui.catalogPreview = null;
    return;
  }
  app.ui.catalogPreview = parseCatalogFiles({
    pathId: app.ui.catalogSelectedPath,
    files: app.ui.catalogRawFiles,
    dictMap: app.ui.catalogDictMap,
    baseVocab: app.baseVocab,
    ngslBands: app.ui.ngslBands
  });
}

function wireCatalogFileInputs() {
  const mainIn = document.getElementById("catalog-main-files");
  if (mainIn) {
    mainIn.onchange = async () => {
      const files = Array.from(mainIn.files || []);
      if (!files.length) return;
      showToast(`Lese ${files.length} Datei(en) ein…`);
      const loaded = [];
      for (const f of files) {
        loaded.push({ name: f.name, text: await f.text() });
      }
      app.ui.catalogRawFiles = loaded;
      rebuildCatalogPreview();
      renderModal();
      if (app.ui.catalogPreview) {
        showToast(`${app.ui.catalogPreview.stats.total.toLocaleString("de-DE")} Wörter erkannt!`);
      }
    };
  }
  const dictIn = document.getElementById("catalog-dict-file");
  if (dictIn) {
    dictIn.onchange = async () => {
      const file = dictIn.files?.[0];
      if (!file) return;
      showToast("Lese EN–DE-Wörterbuch ein…");
      const text = await file.text();
      app.ui.catalogDictMap = parseDictionaryText(text);
      rebuildCatalogPreview();
      renderModal();
      showToast(`Wörterbuch geladen: ${app.ui.catalogDictMap.size.toLocaleString("de-DE")} Übersetzungen.`);
    };
  }
  const enrichIn = document.getElementById("enrich-dict-file");
  if (enrichIn) {
    enrichIn.onchange = async () => {
      const file = enrichIn.files?.[0];
      if (!file) return;
      showToast("Wende EN–DE-Wörterbuch auf aktiven Katalog an…");
      const text = await file.text();
      const map = parseDictionaryText(text);
      const count = enrichActiveCatalogWithDict(app.state, map);
      persist();
      render();
      showToast(`📖 ${count.toLocaleString("de-DE")} Wörter mit deutschen Übersetzungen ergänzt!`);
    };
  }
}

function render() {
  applyThemeAndHeader();
  const root = document.getElementById("app-root");
  if (!root) return;
  const evalData = evaluateProfile(app.baseVocab, app.grammarData, app.state);
  const ctx = {
    state: app.state,
    baseVocab: app.baseVocab,
    grammarData: app.grammarData,
    grammarExtra: app.grammarExtra,
    scenarios: app.scenarios,
    session: app.session,
    placement: app.placement,
    dialog: app.dialog,
    evalData,
    ui: app.ui
  };

  if (app.tab === "dashboard") root.innerHTML = renderDashboard(ctx);
  else if (app.tab === "learn") root.innerHTML = renderLearnView(ctx);
  else if (app.tab === "vocab") root.innerHTML = renderVocabView(ctx);
  else if (app.tab === "grammar") root.innerHTML = renderGrammarView(ctx);
  else if (app.tab === "dialog") root.innerHTML = renderDialogView(ctx);
  else if (app.tab === "settings") root.innerHTML = renderSettingsView(ctx);

  // Scroll chat to bottom if dialog is open
  const chat = document.getElementById("dialog-chat-box");
  if (chat) chat.scrollTop = chat.scrollHeight;

  renderModal();
}

async function handleAction(action, el) {
  switch (action) {
    case "nav":
      haptic(8);
      app.tab = el.dataset.tab || "dashboard";
      window.scrollTo({ top: 0, behavior: "instant" });
      render();
      break;
    case "toggle-dashboard-details":
      haptic(8);
      app.ui.dashboardDetailsOpen = !app.ui.dashboardDetailsOpen;
      render();
      break;
    case "toggle-vocab-levels":
      haptic(8);
      app.ui.vocabLevelsOpen = app.ui.vocabLevelsOpen === false;
      render();
      break;
    case "toggle-theme":
      app.state.theme = app.state.theme === "dark" ? "light" : "dark";
      persist();
      render();
      break;
    case "cycle-speed": {
      const speeds = [0.75, 1.0, 1.15];
      const next = speeds[(speeds.indexOf(app.state.speechRate) + 1) % speeds.length];
      app.state.speechRate = next;
      persist();
      applyThemeAndHeader();
      showToast(`Vorlese-Tempo: ${next}x`);
      break;
    }
    case "toggle-sound":
      app.state.soundEnabled = app.state.soundEnabled === false;
      persist();
      applyThemeAndHeader();
      if (app.state.soundEnabled) playSfx("ok", 1, true);
      showToast(app.state.soundEnabled ? "Arcade-Sounds eingeschaltet." : "Arcade-Sounds stummgeschaltet.");
      break;
    case "set-daily-goal":
      app.state.dailyGoal = Math.max(5, Number(el.dataset.goal) || 15);
      persist();
      render();
      showToast(`Tagesziel auf ${app.state.dailyGoal} Aufgaben gesetzt.`);
      break;
    case "speak": {
      if (el.classList.contains("is-speaking")) {
        stopSpeaking();
        break;
      }
      const txt = el.dataset.text || "";
      speakText(txt, app.state.speechRate, "en-US", {
        btnEl: el,
        onError: (msg) => showToast(msg)
      });
      break;
    }
    case "set-duration":
      app.state.sessionMinutes = Number(el.dataset.min) || 10;
      persist();
      render();
      break;
    case "start-adaptive":
      launchSession(buildAdaptiveSession(app.baseVocab, app.grammarData, app.state, app.state.sessionMinutes));
      break;
    case "start-vocab-mode":
      launchSession(buildVocabModeSession(app.baseVocab, app.state, el.dataset.mode, null, app.state.sessionMinutes));
      break;
    case "start-filtered-vocab": {
      const list = getFilteredVocabList();
      for (const w of list) if (!app.state.vocabProgress[w.id]) addWordToActive(app.state, w.id);
      launchSession(buildVocabModeSession(app.baseVocab, app.state, "filtered", list, app.state.sessionMinutes));
      break;
    }
    case "answer-session-mc": {
      const r = evaluateTaskAnswer(app.session, app.state, el.dataset.opt || "");
      const sOn = app.state.soundEnabled !== false;
      let combo = 0;
      for (let i = app.session.results.length - 1; i >= 0; i--) { if (app.session.results[i].ok) combo++; else break; }
      haptic(r && r.ok ? [12, 30, 18] : [38]);
      if (r && r.ok) {
        playSfx(combo >= 3 ? "combo" : "ok", combo, sOn);
        if (combo === 3 || combo === 5 || combo === 8) launchConfetti(22);
      } else {
        playSfx("wrong", 1, sOn);
      }
      persist();
      render();
      break;
    }
    case "submit-session-text": {
      const inp = document.getElementById("session-text-input");
      const r = evaluateTaskAnswer(app.session, app.state, inp ? inp.value : "");
      const sOn = app.state.soundEnabled !== false;
      let combo = 0;
      for (let i = app.session.results.length - 1; i >= 0; i--) { if (app.session.results[i].ok) combo++; else break; }
      haptic(r && r.ok ? [12, 30, 18] : [38]);
      if (r && r.ok) {
        playSfx(combo >= 3 ? "combo" : "ok", combo, sOn);
        if (combo === 3 || combo === 5 || combo === 8) launchConfetti(22);
      } else {
        playSfx("wrong", 1, sOn);
      }
      persist();
      render();
      break;
    }
    case "start-speech-rec": {
      const targetId = el.dataset.target;
      showToast("🎙️ Sprich jetzt auf Englisch…");
      startRecognition({
        lang: "en-US",
        onResult: (txt) => {
          const inp = document.getElementById(targetId);
          if (inp) inp.value = txt;
          showToast(`Erkannt: "${txt}"`);
        },
        onError: (msg) => showToast(msg)
      });
      break;
    }
    case "next-session-task":
      if (!app.session) return;
      if (app.session.index + 1 < app.session.tasks.length) {
        app.session.index++;
        app.session.answered = false;
        app.session.lastResult = null;
        render();
      } else {
        finishActiveSession();
      }
      break;
    case "finish-session-early":
      finishActiveSession();
      break;
    case "close-session":
      stopSessionTimer();
      app.session = null;
      app.tab = "dashboard";
      render();
      break;

    // Placement test
    case "start-placement":
      startPlacementTest();
      break;
    case "answer-placement-mc":
      evaluatePlacementAnswer(el.dataset.opt || "");
      break;
    case "submit-placement-text": {
      const inp = document.getElementById("placement-text-input");
      evaluatePlacementAnswer(inp ? inp.value : "");
      break;
    }
    case "next-placement":
      advancePlacement();
      break;
    case "finish-placement":
    case "cancel-placement":
      app.placement = null;
      app.tab = "dashboard";
      render();
      break;

    // Vocab actions
    case "set-vocab-subtab":
      app.ui.vocabSubtab = el.dataset.subtab || "active";
      app.ui.vocabPageSize = 60;
      render();
      break;
    case "set-pull-count": {
      const c = el.dataset.count;
      app.ui.pullCount = c === "all" ? "all" : Number(c);
      app.state.pullCount = app.ui.pullCount;
      persist();
      render();
      break;
    }
    case "pull-level": {
      const lvl = el.dataset.level;
      const customEl = document.getElementById("custom-pull-input");
      let count = el.dataset.count;
      if (count !== "all" && customEl && customEl.value && Number(customEl.value) > 0) {
        count = Number(customEl.value);
      }
      const pulled = pullWordsFromPool(app.baseVocab, app.state, lvl, count);
      persist();
      render();
      showToast(`${pulled.length.toLocaleString("de-DE")} Wörter aus Stufe ${lvl} ins Training geladen.`);
      break;
    }
    case "pull-all-levels": {
      const pulled = pullWordsFromPool(app.baseVocab, app.state, "ALL", "all");
      persist();
      render();
      showToast(`${pulled.length.toLocaleString("de-DE")} offene Wörter über alle Stufen geladen.`);
      break;
    }
    case "vocab-load-more": {
      const step = el.dataset.step;
      if (step === "all") app.ui.vocabPageSize = 999999;
      else app.ui.vocabPageSize = (app.ui.vocabPageSize || 60) + (Number(step) || 100);
      render();
      break;
    }
    case "ai-generate-pool": {
      const lvl = el.dataset.level || "B1";
      if (!app.state.ai?.apiKey) {
        showToast("Bitte zuerst in den Einstellungen einen Gemini- oder OpenAI-API-Key hinterlegen.");
        return;
      }
      if (app.ui.aiGeneratingLevel) return;
      app.ui.aiGeneratingLevel = lvl;
      render();
      try {
        const existing = getAllCatalogWords(app.baseVocab, app.state);
        const existingLvl = existing.filter((w) => w.level === lvl).map((w) => w.en);
        const existingSet = new Set(existing.map((w) => normalizeText(w.en)));
        const prompt = `Generate 50 useful English CEFR level ${lvl} vocabulary words or idioms for German learners that are NOT in this existing list: [${existingLvl.slice(-120).join(", ")}]. Return ONLY a valid JSON array of objects with keys: en, de, type ("word" or "idiom"), ex (natural English example sentence), exDe (German translation of example), hook (short German memory tip). No markdown fences, no commentary.`;
        let rawReply = "";
        if (app.state.ai.provider === "openai") {
          const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${app.state.ai.apiKey.trim()}` },
            body: JSON.stringify({
              model: app.state.ai.model || "gpt-4o-mini",
              messages: [{ role: "user", content: prompt }],
              temperature: 0.7
            })
          });
          if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
          const d = await res.json();
          rawReply = d.choices?.[0]?.message?.content || "";
        } else {
          const model = app.state.ai.model || "gemini-2.5-flash";
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(app.state.ai.apiKey.trim())}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] })
          });
          if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
          const d = await res.json();
          rawReply = d.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }
        const cleaned = rawReply.replace(/```json|```/gi, "").trim();
        const startIdx = cleaned.indexOf("[");
        const endIdx = cleaned.lastIndexOf("]");
        if (startIdx < 0 || endIdx < 0) throw new Error("KI-Antwort enthielt kein gültiges JSON-Array.");
        const arr = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
        let addedCount = 0;
        for (const item of arr) {
          if (!item || !item.en || !item.de) continue;
          const k = normalizeText(item.en);
          if (!k || existingSet.has(k)) continue;
          existingSet.add(k);
          app.state.customWords.push({
            id: uid("ai"),
            level: lvl,
            type: item.type === "idiom" ? "idiom" : "word",
            en: String(item.en).trim(),
            de: String(item.de).trim(),
            ex: String(item.ex || "").trim(),
            exDe: String(item.exDe || "").trim(),
            collocation: "",
            register: "neutral",
            hook: String(item.hook || "").trim(),
            source: "custom"
          });
          addedCount++;
        }
        persist();
        showToast(`✨ ${addedCount} neue ${lvl}-Wörter in den Pool generiert!`);
      } catch (err) {
        showToast("KI-Nachschub fehlgeschlagen: " + (err?.message || String(err)));
      } finally {
        app.ui.aiGeneratingLevel = null;
        render();
      }
      break;
    }
    case "activate-word":
      addWordToActive(app.state, el.dataset.id);
      persist();
      render();
      showToast("Wort ins aktive Training aufgenommen.");
      break;
    case "archive-word":
      archiveWord(app.state, el.dataset.id);
      persist();
      render();
      showToast("📦 Wort ins Vokabel-Archiv verschoben.");
      break;
    case "unarchive-word":
      unarchiveWord(app.state, el.dataset.id);
      persist();
      render();
      showToast("↩️ Wort wieder fürs Training reaktiviert.");
      break;

    // Grammar actions
    case "set-grammar-cluster-filter":
      app.ui.grammarCluster = el.dataset.cluster || "ALL";
      render();
      break;
    case "toggle-grammar-topic":
      app.ui.openGrammarTopic = app.ui.openGrammarTopic === el.dataset.id ? null : el.dataset.id;
      render();
      break;
    case "start-grammar-topic":
      launchSession(buildGrammarSession(app.grammarData, app.state, { topicId: el.dataset.id }));
      break;
    case "start-grammar-cluster":
      launchSession(buildGrammarSession(app.grammarData, app.state, { clusterId: el.dataset.id }));
      break;
    case "start-grammar-blind":
      launchSession(buildGrammarSession(app.grammarData, app.state, { blindMode: el.dataset.mode || "weak" }));
      break;
    case "load-extra-grammar-topic": {
      const tid = el.dataset.id;
      const pack = app.grammarExtra?.[tid] || [];
      if (!pack.length) { showToast("Keine weiteren Extra-Übungen im Paket."); break; }
      if (!app.state.extraGrammar) app.state.extraGrammar = {};
      const cur = Array.isArray(app.state.extraGrammar[tid]) ? app.state.extraGrammar[tid] : [];
      const existingQs = new Set(cur.map((e) => e.q));
      const toAdd = pack.filter((e) => !existingQs.has(e.q));
      app.state.extraGrammar[tid] = [...cur, ...toAdd];
      persist();
      playSfx("ok", 2, app.state.soundEnabled !== false);
      render();
      showToast(`＋${toAdd.length} Extra-Übungen geladen – direkt bereit zum Üben!`);
      break;
    }
    case "load-extra-grammar-weak": {
      if (!app.state.extraGrammar) app.state.extraGrammar = {};
      let addedTotal = 0;
      for (const t of app.grammarData.topics) {
        const s = app.state.grammarStats?.[t.id];
        if (!s || (!s.wrong && s.correct >= s.attempts)) continue;
        const pack = app.grammarExtra?.[t.id] || [];
        const cur = Array.isArray(app.state.extraGrammar[t.id]) ? app.state.extraGrammar[t.id] : [];
        const existingQs = new Set(cur.map((e) => e.q));
        const toAdd = pack.filter((e) => !existingQs.has(e.q));
        if (toAdd.length) {
          app.state.extraGrammar[t.id] = [...cur, ...toAdd];
          addedTotal += toAdd.length;
        }
      }
      persist();
      playSfx("combo", 3, app.state.soundEnabled !== false);
      render();
      showToast(`＋${addedTotal} Extra-Übungen für deine Fehler-Themen geladen!`);
      break;
    }
    case "load-extra-grammar-all": {
      if (!app.state.extraGrammar) app.state.extraGrammar = {};
      let addedTotal = 0;
      for (const [tid, pack] of Object.entries(app.grammarExtra || {})) {
        const cur = Array.isArray(app.state.extraGrammar[tid]) ? app.state.extraGrammar[tid] : [];
        const existingQs = new Set(cur.map((e) => e.q));
        const toAdd = (pack || []).filter((e) => !existingQs.has(e.q));
        if (toAdd.length) {
          app.state.extraGrammar[tid] = [...cur, ...toAdd];
          addedTotal += toAdd.length;
        }
      }
      persist();
      playSfx("combo", 3, app.state.soundEnabled !== false);
      render();
      showToast(`＋${addedTotal} Extra-Übungen für alle 22 Themen freigeschaltet!`);
      break;
    }
    case "ai-extra-grammar": {
      const tid = el.dataset.id;
      const topic = app.grammarData.topics.find((t) => t.id === tid);
      if (!topic || !app.state.ai?.apiKey || app.ui.aiGrammarTopic) break;
      app.ui.aiGrammarTopic = tid;
      render();
      try {
        const prompt = `Create 5 fresh English grammar exercises for German learners on topic "${topic.title}" (CEFR ${topic.level}). Rule: ${topic.rule}. Return ONLY a valid JSON array of 5 objects. Each object has either {"kind":"mc","q":"...___...","opts":["a","b","c","d"],"ans":"...","exp":"short German explanation"} or {"kind":"gap","q":"...___ (verb)...","ans":["..."],"exp":"short German explanation"}. No markdown fences.`;
        let rawReply = "";
        if (app.state.ai.provider === "openai") {
          const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${app.state.ai.apiKey.trim()}` },
            body: JSON.stringify({ model: app.state.ai.model || "gpt-4o-mini", messages: [{ role: "user", content: prompt }], temperature: 0.7 })
          });
          if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
          const d = await res.json();
          rawReply = d.choices?.[0]?.message?.content || "";
        } else {
          const model = app.state.ai.model || "gemini-2.5-flash";
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(app.state.ai.apiKey.trim())}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] })
          });
          if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
          const d = await res.json();
          rawReply = d.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }
        const cleaned = rawReply.replace(/```json|```/gi, "").trim();
        const sIdx = cleaned.indexOf("["), eIdx = cleaned.lastIndexOf("]");
        if (sIdx < 0 || eIdx < 0) throw new Error("Kein gültiges JSON-Array erhalten.");
        const arr = JSON.parse(cleaned.slice(sIdx, eIdx + 1));
        const valid = arr.filter((x) => x && x.q && x.ans && (x.kind === "gap" || (Array.isArray(x.opts) && x.opts.length >= 2)));
        if (!app.state.extraGrammar) app.state.extraGrammar = {};
        const cur = Array.isArray(app.state.extraGrammar[tid]) ? app.state.extraGrammar[tid] : [];
        app.state.extraGrammar[tid] = [...cur, ...valid];
        persist();
        showToast(`✨ ${valid.length} neue KI-Übungen für "${topic.title}" ergänzt!`);
      } catch (err) {
        showToast("KI-Übungen fehlgeschlagen: " + (err?.message || String(err)));
      } finally {
        app.ui.aiGrammarTopic = null;
        render();
      }
      break;
    }

    // Dialog actions
    case "start-dialog": {
      const sc = app.scenarios.dialogs.find((x) => x.id === el.dataset.id);
      if (!sc) return;
      app.dialog = startDialogState(sc, app.state);
      render();
      break;
    }
    case "send-dialog": {
      if (!app.dialog || app.dialog.loading) return;
      const inp = document.getElementById("dialog-input");
      const text = inp ? inp.value.trim() : "";
      if (!text) return;
      app.dialog.loading = true;
      render();
      await sendDialogMessage(app.dialog, app.state, text);
      app.dialog.loading = false;
      persist();
      render();
      break;
    }
    case "dialog-mic":
      showToast("🎙️ Sprich deinen Gesprächsbeitrag…");
      startRecognition({
        lang: "en-US",
        onResult: (txt) => {
          const inp = document.getElementById("dialog-input");
          if (inp) inp.value = txt;
        },
        onError: (msg) => showToast(msg)
      });
      break;
    case "finish-dialog":
      if (!app.dialog) return;
      evaluateAndFinishDialog(app.dialog, app.state);
      persist();
      render();
      break;
    case "close-dialog":
      app.dialog = null;
      render();
      break;

    // Settings
    case "save-ai-settings": {
      const provider = document.getElementById("ai-provider")?.value || "gemini";
      const model = document.getElementById("ai-model")?.value.trim() || "gemini-2.5-flash";
      const apiKey = document.getElementById("ai-key")?.value.trim() || "";
      app.state.ai = { provider, model, apiKey };
      persist();
      showToast("KI-Einstellungen lokal gespeichert.");
      render();
      break;
    }
    case "save-evp-targets": {
      for (const l of LEVELS) {
        const val = Number(document.getElementById(`evp-target-${l}`)?.value);
        if (val >= 1) app.state.evpTargets[l] = val;
      }
      persist();
      showToast("EVP-Zielgrößen gespeichert.");
      render();
      break;
    }
    case "reset-evp-targets":
      app.state.evpTargets = { ...DEFAULT_EVP_TARGETS };
      persist();
      showToast("Standard-Zielgrößen wiederhergestellt.");
      render();
      break;
    case "time-travel": {
      const ms = (Number(el.dataset.hours) || 24) * 3600 * 1000;
      for (const p of Object.values(app.state.vocabProgress)) {
        if (p && !p.archived) p.nextDue = (p.nextDue || Date.now()) - ms;
      }
      persist();
      showToast(`SRS-Timer um +${el.dataset.hours} Std. vorgespult.`);
      render();
      break;
    }
    case "age-history-91d": {
      const delta = 91 * DAY_MS;
      app.state.answerLog.slice(0, Math.ceil(app.state.answerLog.length / 2)).forEach((a) => { a.ts -= delta; });
      if (app.state.placementTests.length > 0) app.state.placementTests[0].ts -= delta;
      if (app.state.conversations.length > 0) app.state.conversations[0].ts -= delta;
      persist();
      showToast("Älteste Einträge um 91 Tage gealtert (90-Tage-Regel greift).");
      render();
      break;
    }
    case "export-active-json":
      downloadFile(`fluencyloop-${app.container.activeSlotId}.json`, JSON.stringify(app.state, null, 2));
      break;
    case "export-all-json":
      downloadFile("fluencyloop-alle-slots.json", JSON.stringify(app.container, null, 2));
      break;

    // Slots Modal
    case "open-slots":
      app.ui.slotImportStatus = "";
      app.ui.slotImportError = false;
      app.modal = "slots";
      renderModal();
      break;
    case "close-modal":
      app.modal = null;
      renderModal();
      break;
    case "close-modal-backdrop":
      if (el.id === "modal-backdrop") {
        app.modal = null;
        renderModal();
      }
      break;
    case "slot-save":
      saveStateToSlot(app.container, el.dataset.id, app.state);
      showToast("Zwischenstand im Slot gespeichert.");
      renderModal();
      break;
    case "slot-load": {
      const loaded = loadSlotAsActive(app.container, el.dataset.id, app.baseVocab);
      if (loaded) {
        stopSessionTimer();
        app.session = null;
        app.placement = null;
        app.dialog = null;
        app.state = loaded;
        app.modal = null;
        showToast(`Stand "${app.container.slots[el.dataset.id].name}" geladen.`);
        render();
      }
      break;
    }
    case "slot-export": {
      const s = app.container.slots[el.dataset.id];
      if (s && s.state) downloadFile(`fluencyloop-${s.id}.json`, JSON.stringify(s.state, null, 2));
      break;
    }
    case "slot-rename": {
      const s = app.container.slots[el.dataset.id];
      const next = window.prompt("Neuer Slot-Name:", s ? s.name : "");
      if (next && next.trim()) {
        renameSlot(app.container, el.dataset.id, next);
        renderModal();
      }
      break;
    }
    case "slot-delete": {
      if (!window.confirm("Diesen Slot wirklich leeren bzw. löschen?")) return;
      deleteOrClearSlot(app.container, el.dataset.id);
      app.state = app.container.slots[app.container.activeSlotId].state;
      render();
      break;
    }
    case "slot-create": {
      const name = document.getElementById("new-slot-name")?.value.trim();
      createCustomSlot(app.container, name || "Zwischenstand", app.state);
      showToast("Neuer Speicher-Slot erstellt.");
      renderModal();
      break;
    }
    case "slot-import-json":
    case "slot-import-paste": {
      const targetSlot = document.getElementById("import-slot-target")?.value || app.container.activeSlotId;
      const activateAfter = document.getElementById("slot-import-activate")?.checked !== false;
      const restoreAllSlots = Boolean(document.getElementById("slot-import-all")?.checked);
      app.ui.slotImportStatus = "";
      app.ui.slotImportError = false;
      try {
        let rawText = "";
        if (action === "slot-import-paste") {
          rawText = document.getElementById("slot-json-paste")?.value || "";
          if (!rawText.trim()) throw new Error("Bitte zuerst JSON-Text ins Feld einfügen.");
        } else {
          const fileIn = document.getElementById("slot-json-file");
          const file = fileIn?.files?.[0];
          if (!file) throw new Error("Bitte zuerst eine JSON-Datei über „Datei auswählen“ aussuchen.");
          rawText = await file.text();
        }
        const res = inspectAndImportBackup({
          rawText,
          container: app.container,
          targetSlotId: targetSlot,
          baseVocab: app.baseVocab,
          activateAfter,
          restoreAllSlots
        });
        if (activateAfter || targetSlot === app.container.activeSlotId) {
          stopSessionTimer();
          app.session = null;
          app.placement = null;
          app.dialog = null;
          app.state = res.activeState;
        }
        const msg = res.mode === "multi"
          ? `✓ ${res.slotsImported} Slots wiederhergestellt (${res.wordCount.toLocaleString("de-DE")} Wörter im aktiven Slot).`
          : `✓ Stand erfolgreich geladen & migriert (${res.wordCount.toLocaleString("de-DE")} Wörter${res.customCount ? `, ${res.customCount} eigene` : ""}).`;
        app.ui.slotImportStatus = msg;
        app.ui.slotImportError = false;
        playSfx("ok", 2, app.state.soundEnabled !== false);
        showToast(msg);
        render();
      } catch (err) {
        const msg = "Laden fehlgeschlagen: " + (err?.message || String(err));
        app.ui.slotImportStatus = msg;
        app.ui.slotImportError = true;
        playSfx("wrong", 1, app.state.soundEnabled !== false);
        showToast(msg);
        renderModal();
      }
      break;
    }
    case "slot-migrate-legacy": {
      const key = el.dataset.key;
      const found = scanLegacyLocalStorage().find((x) => x.key === key);
      if (!found) return;
      const migrated = migrateLegacyState(found.data, app.container.slots[app.container.activeSlotId].name, app.baseVocab);
      app.state = migrated;
      persist();
      showToast(`Alter Stand "${key}" erfolgreich migriert.`);
      render();
      break;
    }

    // Import Modal
    case "open-import":
      app.modal = "import";
      renderModal();
      break;
    case "set-import-tab":
      app.ui.importTab = el.dataset.tab || "single";
      renderModal();
      break;
    case "set-import-dest":
      app.ui.importDest = el.dataset.dest || "active";
      renderModal();
      break;
    case "toggle-import-only-missing":
      app.ui.importOnlyMissing = !app.ui.importOnlyMissing;
      renderModal();
      break;
    case "download-sample-csv":
      downloadFile("fluencyloop-beispiel.csv", SAMPLE_CSV, "text/csv;charset=utf-8");
      break;
    case "import-single-template": {
      const en = document.getElementById("imp-en")?.value.trim() || "this word";
      const ex = document.getElementById("imp-ex");
      if (ex) ex.value = `In everyday situations, "${en}" is a very useful expression.`;
      break;
    }
    case "import-single-submit": {
      const en = document.getElementById("imp-en")?.value.trim() || "";
      const de = document.getElementById("imp-de")?.value.trim() || "";
      const ex = document.getElementById("imp-ex")?.value.trim() || "";
      const exDe = document.getElementById("imp-exde")?.value.trim() || "";
      const hook = document.getElementById("imp-hook")?.value.trim() || "";
      const level = document.getElementById("imp-level")?.value || "B1";
      const type = document.getElementById("imp-type")?.value || "word";
      if (!en || !de || !ex) {
        showToast("Bitte Englisch, Deutsch und den englischen Beispielsatz ausfüllen.");
        return;
      }
      const added = commitImportedWords(app.baseVocab, app.state, [{ en, de, ex, exDe, hook, level, type, selected: true }], "active");
      if (!added.length) { showToast("Dieses Wort existiert bereits."); return; }
      app.lastImportedWords = added;
      app.modal = null;
      persist();
      render();
      showToast(`"${en}" gespeichert & fürs Training aktiviert.`);
      break;
    }
    case "parse-bulk-text": {
      const text = document.getElementById("bulk-textarea")?.value || "";
      app.ui.importPreview = parseImportText(text, getAllCatalogWords(app.baseVocab, app.state), app.ui.importDefaultLevel);
      renderModal();
      break;
    }
    case "commit-bulk-import": {
      const added = commitImportedWords(app.baseVocab, app.state, app.ui.importPreview, app.ui.importDest, app.ui.importAutoActivate);
      app.lastImportedWords = added;
      app.ui.importPreview = [];
      app.modal = null;
      persist();
      render();
      showToast(`${added.length.toLocaleString("de-DE")} Vokabeln erfolgreich importiert!`);
      break;
    }
    case "practice-last-imported":
      if (app.lastImportedWords.length) {
        launchSession(buildVocabModeSession(app.baseVocab, app.state, "filtered", app.lastImportedWords, app.state.sessionMinutes));
      }
      break;

    // Catalog Path Assistant
    case "open-catalog":
      app.modal = "catalog";
      renderModal();
      break;
    case "select-catalog-path":
      app.ui.catalogSelectedPath = el.dataset.path || "kelly";
      app.ui.catalogErrorMsg = "";
      if (app.ui.catalogRawFiles.length > 0) rebuildCatalogPreview();
      renderModal();
      break;
    case "quick-load-online-catalog":
    case "load-online-catalog": {
      const pid = el.dataset.path || app.ui.catalogSelectedPath || "kelly";
      const autoActivate = action === "quick-load-online-catalog";
      app.ui.catalogSelectedPath = pid;
      app.ui.catalogErrorMsg = "";
      app.ui.catalogLoadingMsg = "Verbinde mit Open-Source-Datenbank…";
      render();
      try {
        const bundle = await fetchOnlineCatalogBundle(pid, true, (msg) => {
          app.ui.catalogLoadingMsg = msg;
          render();
        });
        app.ui.catalogRawFiles = bundle.files;
        if (bundle.dictMap && bundle.dictMap.size > 0) app.ui.catalogDictMap = bundle.dictMap;
        app.ui.catalogLoadingMsg = "Verarbeite Wortliste & ordne Übersetzungen zu…";
        render();
        rebuildCatalogPreview();
        app.ui.catalogLoadingMsg = "";
        if (!app.ui.catalogPreview || !app.ui.catalogPreview.words.length) {
          throw new Error("Die geladene Datei enthielt keine verwertbaren Wörter.");
        }
        if (autoActivate) {
          const res = activateCatalogPath({
            container: app.container,
            state: app.state,
            baseVocab: app.baseVocab,
            parsedCatalog: app.ui.catalogPreview,
            carryOverProgress: true
          });
          app.ui.catalogPreview = null;
          app.ui.catalogRawFiles = [];
          app.modal = null;
          persist();
          render();
          showToast(`🌐 ${res.total.toLocaleString("de-DE")} Wörter aktiv! Du kannst jetzt pro Stufe alle offenen Wörter ziehen.`);
        } else {
          app.modal = "catalog";
          render();
          showToast(`✅ ${app.ui.catalogPreview.stats.total.toLocaleString("de-DE")} Wörter geladen – prüfe die Vorschau & klicke auf Aktivieren!`);
        }
      } catch (err) {
        app.ui.catalogLoadingMsg = "";
        app.ui.catalogErrorMsg = "Online-Abruf fehlgeschlagen (" + (err?.message || String(err)) + "). Prüfe deine Internetverbindung oder lade die Datei unten unter Option B manuell hoch.";
        if (autoActivate) app.modal = "catalog";
        render();
        showToast("⚠️ Online-Download fehlgeschlagen – Details im Fenster.");
      }
      break;
    }
    case "enrich-online-dict": {
      app.ui.catalogErrorMsg = "";
      app.ui.catalogLoadingMsg = "Lade EN–DE-Wörterbuch von GitHub/CDN…";
      renderModal();
      try {
        const map = await fetchOnlineDictionary();
        app.ui.catalogLoadingMsg = "";
        if (!map || map.size === 0) throw new Error("Wörterbuch konnte nicht geladen werden.");
        const updated = enrichActiveCatalogWithDict(app.state, map);
        persist();
        render();
        showToast(`📖 ${updated.toLocaleString("de-DE")} Wörter mit deutschen Übersetzungen ergänzt!`);
      } catch (err) {
        app.ui.catalogLoadingMsg = "";
        app.ui.catalogErrorMsg = "Wörterbuch-Abruf fehlgeschlagen: " + (err?.message || String(err));
        renderModal();
      }
      break;
    }
    case "reparse-catalog-preview": {
      const a1 = Number(document.getElementById("ngsl-a1")?.value) || DEFAULT_NGSL_BANDS.a1Max;
      const a2 = Number(document.getElementById("ngsl-a2")?.value) || DEFAULT_NGSL_BANDS.a2Max;
      const b1 = Number(document.getElementById("ngsl-b1")?.value) || DEFAULT_NGSL_BANDS.b1Max;
      const b2 = Number(document.getElementById("ngsl-b2")?.value) || DEFAULT_NGSL_BANDS.b2Max;
      const c1 = Number(document.getElementById("ngsl-c1")?.value) || DEFAULT_NGSL_BANDS.c1Max;
      app.ui.ngslBands = { a1Max: a1, a2Max: a2, b1Max: b1, b2Max: b2, c1Max: c1 };
      rebuildCatalogPreview();
      renderModal();
      showToast("Frequenzbänder neu berechnet.");
      break;
    }
    case "activate-catalog-path": {
      if (!app.ui.catalogPreview || !app.ui.catalogPreview.words.length) {
        showToast("Bitte zuerst mindestens eine Katalog-Datei auswählen.");
        return;
      }
      const res = activateCatalogPath({
        container: app.container,
        state: app.state,
        baseVocab: app.baseVocab,
        parsedCatalog: app.ui.catalogPreview,
        carryOverProgress: app.ui.catalogCarryOver
      });
      app.ui.catalogPreview = null;
      app.ui.catalogRawFiles = [];
      app.modal = null;
      persist();
      render();
      showToast(`🧭 Pfad aktiviert: ${res.total.toLocaleString("de-DE")} Wörter (${res.carriedCount} Lernstände übernommen, Auto-Backup erstellt).`);
      break;
    }
    case "reset-starter-catalog": {
      if (!window.confirm("Zurück zum eingebauten 600-Wörter-Starter-Katalog wechseln? (Dein aktueller Stand wird automatisch als Backup-Slot gesichert.)")) return;
      resetToStarterCatalog(app.container, app.state, app.baseVocab);
      app.modal = null;
      persist();
      render();
      showToast("↩️ Starter-Katalog (600 Wörter) wieder aktiv.");
      break;
    }
  }
}

function bindEvents() {
  document.body.addEventListener("click", (ev) => {
    const target = ev.target.closest("[data-action]");
    if (!target) return;
    if (target.dataset.action === "close-modal-backdrop" && ev.target !== target) return;
    if (target.classList.contains("btn") || target.classList.contains("pill") || target.classList.contains("seg-btn")) {
      haptic(8);
      if (target.dataset.action !== "speak" && target.dataset.action !== "answer-session-mc" && target.dataset.action !== "submit-session-text") {
        playSfx("tap", 1, app.state?.soundEnabled !== false);
      }
    }
    handleAction(target.dataset.action, target);
  });

  document.body.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.id === "vocab-search") { app.ui.vocabSearch = t.value; render(); }
    else if (t.id === "custom-pull-input") {
      const v = Number(t.value);
      if (v > 0) {
        app.ui.pullCount = v;
        app.state.pullCount = v;
        document.querySelectorAll('[data-action="pull-level"]').forEach((btn) => {
          if (btn.dataset.count !== "all") {
            btn.dataset.count = String(v);
            btn.textContent = `＋ ${v} ziehen`;
          }
        });
      }
    } else if (t.classList.contains("imp-row-ex")) {
      const row = app.ui.importPreview.find((r) => r.tempId === t.dataset.tempId);
      if (row) {
        row.ex = t.value;
        t.classList.toggle("input-missing", app.ui.importDest === "active" && row.selected && !row.ex.trim());
      }
    }
  });

  document.body.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "vocab-level-filter") { app.ui.vocabLevel = t.value; app.ui.vocabPageSize = 60; render(); }
    else if (t.id === "vocab-type-filter") { app.ui.vocabType = t.value; app.ui.vocabPageSize = 60; render(); }
    else if (t.id === "vocab-status-filter") { app.ui.vocabStatus = t.value; app.ui.vocabPageSize = 60; render(); }
    else if (t.id === "bulk-default-level") {
      app.ui.importDefaultLevel = t.value;
      const ta = document.getElementById("bulk-textarea");
      if (ta && ta.value.trim()) {
        app.ui.importPreview = parseImportText(ta.value, getAllCatalogWords(app.baseVocab, app.state), app.ui.importDefaultLevel);
      }
      renderModal();
    }
    else if (t.id === "bulk-auto-activate") { app.ui.importAutoActivate = t.checked; }
    else if (t.id === "catalog-carry-over") { app.ui.catalogCarryOver = t.checked; }
    else if (t.classList.contains("imp-row-check")) {
      const row = app.ui.importPreview.find((r) => r.tempId === t.dataset.tempId);
      if (row) { row.selected = t.checked; renderModal(); }
    }
  });

  document.body.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    const activeEl = document.activeElement;
    if (activeEl && activeEl.id === "session-text-input") {
      ev.preventDefault();
      handleAction("submit-session-text", activeEl);
    } else if (activeEl && activeEl.id === "placement-text-input") {
      ev.preventDefault();
      handleAction("submit-placement-text", activeEl);
    } else if (activeEl && activeEl.id === "dialog-input") {
      ev.preventDefault();
      handleAction("send-dialog", activeEl);
    } else if (app.session && app.session.active && app.session.answered && !app.session.finished) {
      ev.preventDefault();
      handleAction("next-session-task", document.body);
    } else if (app.placement && app.placement.active && app.placement.answered && !app.placement.finished) {
      ev.preventDefault();
      handleAction("next-placement", document.body);
    }
  });
}

async function boot() {
  const [loadedContainer, vocabRes, grammarRes, scenRes, extraGramRes] = await Promise.all([
    loadContainerAsync(),
    fetch("./vocab.json?v=7"),
    fetch("./grammar.json?v=7"),
    fetch("./scenarios.json?v=7"),
    fetch("./grammar_extra.json?v=7").catch(() => null)
  ]);
  app.container = loadedContainer;
  app.state = app.container.slots[app.container.activeSlotId].state;
  app.ui.pullCount = app.state.pullCount ?? 100;
  if (!vocabRes.ok || !grammarRes.ok || !scenRes.ok) {
    throw new Error("Konnte JSON-Dateien (vocab.json, grammar.json, scenarios.json) nicht laden. Stelle sicher, dass die App über GitHub Pages oder einen lokalen Webserver läuft.");
  }
  app.baseVocab = await vocabRes.json();
  app.grammarData = await grammarRes.json();
  app.scenarios = await scenRes.json();
  if (extraGramRes && extraGramRes.ok) {
    try { app.grammarExtra = await extraGramRes.json(); } catch { app.grammarExtra = {}; }
  }

  // Starter convenience: if brand new profile has 0 words, pull 10 A1 words so user can start right away
  if (Object.keys(app.state.vocabProgress).length === 0 && (app.state.answerLog || []).length === 0) {
    pullWordsFromPool(app.baseVocab, app.state, "A1", 10);
  }

  bindEvents();
  persist();
  render();
}

boot().catch((err) => {
  const b = document.getElementById("error-banner");
  const d = document.getElementById("error-details");
  if (b && d) {
    b.classList.remove("hidden");
    d.textContent = err && err.message ? err.message : String(err);
  }
});
