import { esc, fmtPct, fmtDate, fmtTime, LEVELS } from "./utils.js?v=4";
import { getAllCatalogWords, getWordMasteryPct, isWordDue, isWordMastered, SRS_LABELS } from "./srs.js?v=4";
import { getGrammarTopicScore, getWeakGrammarTopics, isWithin90Days } from "./scoring.js?v=4";
import { hasSpeechRecognition } from "./speech.js?v=4";
import { getStorageBackendName } from "./storage.js?v=4";
import { CATALOG_PATHS, ONLINE_CATALOG_SOURCES, DEFAULT_NGSL_BANDS } from "./catalog.js?v=4";

function renderSrsDots(prog) {
  if (!prog) return `<span class="badge">Im Pool</span>`;
  if (prog.archived) {
    return `<span class="srs-dots" title="Im Vokabel-Archiv (gekonnt)">${'<span class="srs-dot archived"></span>'.repeat(5)}</span> <span class="badge badge-info">📦 Archiv</span>`;
  }
  const st = prog.stage || 0;
  let dots = "";
  for (let i = 0; i < 5; i++) dots += `<span class="srs-dot ${i < st ? "on" : ""}"></span>`;
  const pct = getWordMasteryPct(prog);
  return `<span class="srs-dots" title="${esc(SRS_LABELS[st] || "")}">${dots}</span> <span class="small muted">${pct}%</span>`;
}

function renderDurationPills(selectedMin) {
  return `<div class="pill-group">
    ${[5, 10, 15, 30].map((m) => `<button class="pill ${selectedMin === m ? "active" : ""}" data-action="set-duration" data-min="${m}">${m} Min.</button>`).join("")}
  </div>`;
}

export function renderDashboard(ctx) {
  const { state, evalData, grammarData } = ctx;
  const vb = evalData.vocabBreak;
  const weakGram = getWeakGrammarTopics(grammarData, state, 4);
  const recentTests = (state.placementTests || []).slice().reverse().slice(0, 5);

  return `
    <section class="card">
      <div class="cefr-hero">
        <div class="cefr-cube">
          <div class="lvl">${esc(evalData.level)}</div>
          <div class="pct">${evalData.levelProgressPct} %</div>
        </div>
        <div class="cefr-info">
          <div class="row-between">
            <div>
              <span class="badge badge-primary">90-TAGE-SPRACHNIVEAU</span>
              <span class="badge">${evalData.finalScore} / 600 Pkt.${evalData.rawScore > evalData.finalScore ? ` (Roh: ${evalData.rawScore})` : ""}</span>
              <span class="badge badge-warn">🔥 ${state.streak.count || 0} Tage</span>
            </div>
            <button class="btn btn-sm btn-soft" data-action="start-placement">🎯 3-Min. Einstufungstest</button>
          </div>
          <h2 style="margin:6px 0 4px;font-size:20px;">Niveau ${esc(evalData.level)} · ${evalData.levelProgressPct} %</h2>
          <div class="row-between small muted" style="margin-bottom:4px;">
            <span>0 % (nah an ${esc(evalData.prevLevel)})</span>
            <span>100 % (nah an ${esc(evalData.nextLevel)})</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${evalData.levelProgressPct}%"></div>
          </div>
          <div class="small muted mt-8">
            90-Tage-Evidenz: <strong>${evalData.evidence.correct90d} ✓</strong> / <strong>${evalData.evidence.wrong90d} ✗</strong> (${evalData.evidence.accuracy90d} %)
            · Tests ≤90T: <strong>${evalData.evidence.placements90d}</strong>
            · Dialoge ≤90T: <strong>${evalData.evidence.dialogs90d}</strong>
          </div>
        </div>
      </div>

      <div class="cefr-ladder">
        ${LEVELS.map((l, i) => `<div class="ladder-step ${i < evalData.levelIdx ? "done" : i === evalData.levelIdx ? "current" : ""}">${l}</div>`).join("")}
      </div>

      <div class="grid-4 mt-12">
        ${[
          { label: "Wortschatz (35%)", val: evalData.pillars.vocab, cls: "success" },
          { label: "Grammatik (30%)", val: evalData.pillars.grammar, cls: "" },
          { label: "3-Min.-Tests (20%)", val: evalData.pillars.placement, cls: "info" },
          { label: "Aktive Prod. (15%)", val: evalData.pillars.production, cls: "warn" }
        ].map((p) => `
          <div class="card-soft">
            <div class="row-between small"><strong>${p.label}</strong><span>${p.val}/600</span></div>
            <div class="progress-track sm mt-8"><div class="progress-fill ${p.cls}" style="width:${Math.round((p.val / 600) * 100)}%"></div></div>
          </div>
        `).join("")}
      </div>

      ${evalData.brakes.length ? `
        <div class="brake-box">
          <strong>🛑 Aktive Aufstiegs-Bremsen (ehrliche 90-Tage-Prüfung):</strong>
          ${evalData.brakes.map((b) => `<div class="brake-item">• <strong>${esc(b.name)}</strong> (${esc(b.cap)}): ${esc(b.reason)}</div>`).join("")}
        </div>
      ` : `<div class="small mt-8" style="color:var(--success);font-weight:650;">✓ Keine Aufstiegs-Bremse aktiv – dein Score spiegelt deine volle 90-Tage-Leistung wider.</div>`}
    </section>

    <section class="card">
      <div class="card-title">
        <span>🚀 Tägliche Einheit starten</span>
        ${renderDurationPills(state.sessionMinutes)}
      </div>
      <div class="row-gap">
        <button class="btn btn-primary" data-action="start-adaptive">▶ Adaptive Einheit (${state.sessionMinutes} Min.)</button>
        <button class="btn btn-soft" data-action="start-vocab-mode" data-mode="translate_de_en">🇩🇪→🇬🇧 Sätze übersetzen</button>
        <button class="btn btn-soft" data-action="start-vocab-mode" data-mode="translate_en_de">🇬🇧→🇩🇪 Sätze verstehen</button>
        <button class="btn btn-ghost" data-action="nav" data-tab="dialog">💬 Konversation</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>📚 Wortschatz-Stand (A1–C2 &amp; Gesamt)</span>
        <button class="btn btn-sm btn-soft" data-action="nav" data-tab="vocab">Zum Wortschatz →</button>
      </div>
      <div class="card-soft mb-8">
        <div class="level-stat-line">
          <strong>Gesamt geladen: ${vb.total.loaded} Wörter</strong>
          <span class="muted">(${vb.total.active} aktiv · ${vb.total.archived} Archiv · ${vb.total.due} fällig · ${vb.total.openInCatalog} offen im Katalog)</span>
        </div>
        <div class="level-stat-line mt-8">
          <span>Gekonnt (von geladenen): <strong>${vb.total.mastered} / ${vb.total.loaded}</strong></span>
          <strong>${fmtPct(vb.total.pctMasteredOfLoaded)}</strong>
        </div>
        <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, vb.total.pctMasteredOfLoaded)}%"></div></div>
        <div class="level-stat-line mt-8">
          <span>Vom Gesamtwortschatz (EVP-Ref ${vb.total.target.toLocaleString("de-DE")}): <strong>${vb.total.mastered} / ${vb.total.target.toLocaleString("de-DE")}</strong></span>
          <strong>${fmtPct(vb.total.pctMasteredOfTarget)}</strong>
        </div>
        <div class="progress-track sm"><div class="progress-fill info" style="width:${Math.min(100, vb.total.pctMasteredOfTarget)}%"></div></div>
      </div>

      <div class="grid-3">
        ${vb.levels.map((r) => `
          <div class="level-card">
            <div class="row-between">
              <strong>Niveau ${r.level}</strong>
              <span class="badge">${r.loaded} geladen (${r.openInCatalog} offen)</span>
            </div>
            <div class="level-stat-line">
              <span>Gekonnt (geladen): ${r.mastered}/${r.loaded}</span>
              <strong>${fmtPct(r.pctMasteredOfLoaded)}</strong>
            </div>
            <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, r.pctMasteredOfLoaded)}%"></div></div>
            <div class="level-stat-line">
              <span>Gesamt (${r.target}): ${r.mastered}/${r.target}</span>
              <strong>${fmtPct(r.pctMasteredOfTarget)}</strong>
            </div>
            <div class="progress-track sm"><div class="progress-fill info" style="width:${Math.min(100, r.pctMasteredOfTarget)}%"></div></div>
          </div>
        `).join("")}
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-title">
          <span>🎯 Nächste Grammatik-Lücken</span>
          <button class="btn btn-xs btn-soft" data-action="nav" data-tab="grammar">Alle 22 Themen</button>
        </div>
        ${weakGram.map(({ topic, stat }) => `
          <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--border);">
            <div>
              <div style="font-weight:650;font-size:14px;">${esc(topic.title)}</div>
              <div class="small muted">${topic.level} · Stand: ${stat.pct} % (${stat.attempts} Versuche)</div>
            </div>
            <button class="btn btn-xs btn-primary" data-action="start-grammar-topic" data-id="${topic.id}">Üben</button>
          </div>
        `).join("")}
      </div>

      <div class="card">
        <div class="card-title">
          <span>🧪 Einstufungstest-Historie (90-Tage-Regel)</span>
          <button class="btn btn-xs btn-soft" data-action="start-placement">Neu testen</button>
        </div>
        ${recentTests.length === 0 ? `<p class="muted small">Noch kein 3-Min.-Test absolviert. Starte deinen ersten Test für eine präzisere Basis-Einschätzung.</p>` : `
          <div class="table-wrap">
            <table class="mini-table">
              <thead><tr><th>Datum</th><th>Score</th><th>Ergebnis</th><th>Status</th></tr></thead>
              <tbody>
                ${recentTests.map((t) => {
                  const active = isWithin90Days(t.ts);
                  return `<tr>
                    <td>${fmtDate(t.ts)}</td>
                    <td><strong>${t.score}</strong> (${esc(t.level)})</td>
                    <td>${t.correct}/${t.total}</td>
                    <td>${active ? `<span class="badge badge-success">Zählt</span>` : `<span class="badge">Archiviert (&gt;90T)</span>`}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </section>
  `;
}

export function renderLearnView(ctx) {
  const { state, session, placement, evalData } = ctx;

  if (placement && placement.active) return renderPlacementView(placement);
  if (session && session.active) return renderActiveSession(ctx);

  const vb = evalData.vocabBreak;
  return `
    <section class="card">
      <div class="card-title">
        <span>⏱️ Lernzeit wählen</span>
        ${renderDurationPills(state.sessionMinutes)}
      </div>
      <p class="section-sub">Wähle zwischen 5, 10, 15 oder 30 Minuten. Die adaptive Einheit kombiniert fällige 5-Stufen-Vokabeln, deine Grammatik-Lücken, Hören, Aussprache und ganze Satzübersetzungen.</p>
      <div class="row-gap">
        <button class="btn btn-primary" data-action="start-adaptive">▶ Adaptive Einheit starten (${state.sessionMinutes} Min.)</button>
        <button class="btn btn-soft" data-action="start-placement">🎯 3-Min. Einstufungstest (15 Fragen)</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title"><span>🎯 Gezielte Trainingsmodi</span></div>
      <div class="grid-3">
        <div class="card-soft">
          <strong>⏰ Fällige Wörter (${vb.total.due})</strong>
          <p class="small muted">Strenges 5-Stufen-SRS (4 Std. → 1 Tag → 3 Tage → 1 Wo. → 3 Wo.).</p>
          <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="due" ${vb.total.due === 0 ? "disabled" : ""}>Fällige üben</button>
        </div>
        <div class="card-soft">
          <strong>⚡ Optimierter Mix (60/40)</strong>
          <p class="small muted">Kombiniert neue Vokabeln mit älteren Wörtern zur Festigung.</p>
          <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="optimized">Mix starten</button>
        </div>
        <div class="card-soft">
          <strong>✨ Neue Wörter (Stufe 0)</strong>
          <p class="small muted">Frisch gezogene Vokabeln das erste Mal aktiv festigen.</p>
          <button class="btn btn-sm btn-soft btn-block" data-action="start-vocab-mode" data-mode="new">Neue üben</button>
        </div>
        <div class="card-soft">
          <strong>🇩🇪→🇬🇧 Ganze Sätze ins Englische</strong>
          <p class="small muted">Aktives Übersetzen mit Kontraktions-Normalisierung &amp; Wort-Diff.</p>
          <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="translate_de_en">DE → EN starten</button>
        </div>
        <div class="card-soft">
          <strong>🇬🇧→🇩🇪 Ganze Sätze ins Deutsche</strong>
          <p class="small muted">Hör- und Leseverständnis ganzer englischer Beispielsätze.</p>
          <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="translate_en_de">EN → DE starten</button>
        </div>
        <div class="card-soft">
          <strong>🎲 Grammatik Blind-Mix</strong>
          <p class="small muted">Gemischte Aufgaben – das Thema wird erst nach der Antwort verraten.</p>
          <button class="btn btn-sm btn-soft btn-block" data-action="start-grammar-blind" data-mode="weak">Blind-Mix starten</button>
        </div>
      </div>
    </section>
  `;
}

function renderActiveSession(ctx) {
  const { session, state, evalData } = ctx;

  if (session.finished) {
    const okCount = session.results.filter((r) => r.ok).length;
    const total = session.results.length;
    const pct = total ? Math.round((okCount / total) * 100) : 0;
    const wrongItems = session.results.filter((r) => !r.ok);
    const touchedWords = [];
    const seenW = new Set();
    for (const r of session.results) {
      if (r.task.word && !seenW.has(r.task.word.id)) {
        seenW.add(r.task.word.id);
        touchedWords.push(r.task.word);
      }
    }

    return `
      <section class="card">
        <div class="card-title">
          <span>🏁 Session-Auswertung: ${esc(session.title)}</span>
          <span class="badge ${pct >= 75 ? "badge-success" : "badge-warn"}">${okCount}/${total} richtig (${pct} %)</span>
        </div>
        <p class="muted">Dein 90-Tage-Profil wurde automatisch aktualisiert: <strong>Niveau ${esc(evalData.level)} · ${evalData.levelProgressPct} % (${evalData.finalScore}/600 Pkt.)</strong>.</p>

        ${wrongItems.length ? `
          <div class="card-soft mt-12">
            <strong>🔍 Korrekturen &amp; Verbesserungen:</strong>
            ${wrongItems.map((w) => `
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13.5px;">
                <div>Deine Antwort: <span class="diff-miss">${esc(w.userAnswer || "(leer)")}</span> → Besser: <span class="diff-ok">${esc(w.expected)}</span></div>
                <div class="small muted">${esc(w.explanation)}</div>
              </div>
            `).join("")}
          </div>
        ` : `<div class="feedback-box ok"><strong>Stark!</strong> Alle Aufgaben dieser Einheit sitzen sauber.</div>`}

        ${touchedWords.length ? `
          <div class="mt-12">
            <strong>📚 Geübte Vokabeln (gekonnte direkt ins Archiv schieben):</strong>
            <div class="grid-2 mt-8">
              ${touchedWords.map((w) => {
                const p = state.vocabProgress[w.id];
                const isArch = p && p.archived;
                return `<div class="card-soft row-between">
                  <div>
                    <strong>${esc(w.en)}</strong> <span class="small muted">(${esc(w.de)})</span>
                    <div>${renderSrsDots(p)}</div>
                  </div>
                  ${isArch
                    ? `<button class="btn btn-xs btn-ghost" data-action="unarchive-word" data-id="${w.id}">↩️ Reaktivieren</button>`
                    : `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}">📦 Ins Archiv</button>`}
                </div>`;
              }).join("")}
            </div>
          </div>
        ` : ""}

        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="close-session">Zurück zum Dashboard</button>
          <button class="btn btn-soft" data-action="start-adaptive">Weitere Einheit starten</button>
        </div>
      </section>
    `;
  }

  const task = session.tasks[session.index];
  if (!task) {
    return `<section class="card"><p>Keine Aufgaben für diesen Modus verfügbar.</p><button class="btn btn-primary" data-action="close-session">Zurück</button></section>`;
  }

  const mm = String(Math.floor(session.secondsLeft / 60)).padStart(2, "0");
  const ss = String(session.secondsLeft % 60).padStart(2, "0");
  const progressPct = Math.round(((session.index) / Math.max(1, session.tasks.length)) * 100);
  const res = session.lastResult;

  let bodyHtml = "";
  if (task.kind === "vocab_mc") {
    bodyHtml = `
      <div class="row-between">
        <h2 style="margin:6px 0;font-size:24px;">${esc(task.word.en)}</h2>
        <button class="btn btn-sm btn-soft" data-action="speak" data-text="${esc(task.word.en)}">🔊 Anhören</button>
      </div>
      <p class="small muted">Register: ${esc(task.word.register || "neutral")}${task.word.collocation ? ` · Kollokation: <em>${esc(task.word.collocation)}</em>` : ""}</p>
      <div class="grid-2 mt-8">
        ${task.opts.map((o) => {
          let cls = "";
          if (session.answered) {
            if (o === task.ans) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>${esc(o)}</button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "vocab_listen") {
    bodyHtml = `
      <p class="muted">Höre dir den Satz genau an und wähle die passende deutsche Bedeutung für <strong>das Zielwort</strong>:</p>
      <div class="row-gap mb-8">
        <button class="btn btn-primary" data-action="speak" data-text="${esc(task.audioText)}">🔊 Satz abspielen (${state.speechRate}x)</button>
        <button class="btn btn-ghost btn-sm" data-action="speak" data-text="${esc(task.word.en)}">🔊 Nur Wort</button>
      </div>
      <div class="grid-2 mt-8">
        ${task.opts.map((o) => {
          let cls = "";
          if (session.answered) {
            if (o === task.ans) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>${esc(o)}</button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "vocab_speak") {
    const canMic = hasSpeechRecognition();
    bodyHtml = `
      <p class="muted">Sprich den folgenden englischen Satz laut nach (oder tippe ihn als Fallback ein):</p>
      <div class="card-soft">
        <div style="font-size:18px;font-weight:750;">${esc(task.targetSentence)}</div>
        <div class="small muted mt-8">Deutsch: ${esc(task.word.exDe || task.word.de)}</div>
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-soft" data-action="speak" data-text="${esc(task.targetSentence)}">🔊 Vorhören</button>
        ${canMic ? `<button class="btn btn-primary" data-action="start-speech-rec" data-target="session-text-input" ${session.answered ? "disabled" : ""}>🎙️ Nachsprechen</button>` : `<span class="badge badge-warn">Browser ohne Spracherkennung – Text-Fallback aktiv</span>`}
      </div>
      <div class="row-gap mt-12">
        <input id="session-text-input" class="input" placeholder="Erkanntes Transkript oder Texteingabe…" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  } else if (task.kind === "vocab_cloze" || task.kind === "translate_de_en" || task.kind === "translate_en_de") {
    const isEnDe = task.kind === "translate_en_de";
    bodyHtml = `
      <div class="card-soft">
        <div class="row-between">
          <div style="font-size:17px;font-weight:700;">${esc(task.prompt)}</div>
          ${isEnDe ? `<button class="btn btn-xs btn-soft" data-action="speak" data-text="${esc(task.prompt)}">🔊 Anhören</button>` : ""}
        </div>
        <div class="small muted mt-8">💡 ${esc(task.hint)}</div>
      </div>
      <div class="row-gap mt-12">
        <input id="session-text-input" class="input" placeholder="${isEnDe ? "Deutsche Übersetzung eingeben…" : "Englische Antwort eingeben…"}" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        ${!isEnDe && hasSpeechRecognition() ? `<button class="btn btn-soft" data-action="start-speech-rec" data-target="session-text-input" ${session.answered ? "disabled" : ""}>🎙️</button>` : ""}
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  } else if (task.kind === "grammar_mc") {
    bodyHtml = `
      ${!task.blind ? `<span class="badge badge-info mb-8">${esc(task.topicTitle)} (${task.level})</span>` : `<span class="badge badge-warn mb-8">🎲 Blind-Modus – Thema noch verdeckt</span>`}
      <h3 style="margin:6px 0 12px;">${esc(task.q)}</h3>
      <div class="grid-2">
        ${task.opts.map((o) => {
          let cls = "";
          if (session.answered) {
            if (task.ans.includes(o)) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>${esc(o)}</button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "grammar_gap") {
    bodyHtml = `
      ${!task.blind ? `<span class="badge badge-info mb-8">${esc(task.topicTitle)} (${task.level})</span>` : `<span class="badge badge-warn mb-8">🎲 Blind-Modus – Thema noch verdeckt</span>`}
      <h3 style="margin:6px 0 12px;">${esc(task.q)}</h3>
      <div class="row-gap">
        <input id="session-text-input" class="input" placeholder="Fehlende Form eingeben…" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  }

  return `
    <section class="card">
      <div class="row-between mb-8">
        <div>
          <strong>${esc(session.title)}</strong>
          <div class="small muted">Aufgabe ${session.index + 1} von ${session.tasks.length} · <span class="badge">${esc(task.reason)}</span> <span class="badge badge-primary">${task.level}</span></div>
        </div>
        <div class="row-gap">
          <span class="timer-chip" id="session-timer">⏱ ${mm}:${ss}</span>
          <button class="btn btn-xs btn-ghost" data-action="finish-session-early">Beenden</button>
        </div>
      </div>
      <div class="progress-track sm mb-8"><div class="progress-fill" style="width:${progressPct}%"></div></div>

      ${bodyHtml}

      ${session.answered && res ? `
        <div class="feedback-box ${res.ok ? "ok" : "bad"}">
          <div class="row-between">
            <strong>${res.ok ? "✅ Richtig!" : "❌ Noch nicht ganz – wir festigen das gleich nochmal!"}</strong>
            ${task.word ? `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${task.word.id}">📦 Ins Archiv</button>` : ""}
          </div>
          ${res.diffHtml ? `<div class="mt-8">Vergleich: ${res.diffHtml}</div>` : ""}
          <div class="mt-8 small"><strong>Lösung:</strong> ${esc(res.expected)}</div>
          <div class="small muted mt-8">${esc(res.explanation)}</div>
          ${task.blind && task.topicTitle ? `<div class="small mt-8"><strong>Enthülltes Grammatik-Thema:</strong> ${esc(task.topicTitle)} (${task.level})</div>` : ""}
          ${task.word && task.word.ex ? `
            <div class="card-soft mt-8 small">
              <div class="row-between">
                <span>🇬🇧 ${esc(task.word.ex)}</span>
                <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(task.word.ex)}">🔊</button>
              </div>
              <div class="muted">🇩🇪 ${esc(task.word.exDe || task.word.de)}</div>
              ${task.word.hook ? `<div class="mt-8">🧠 <em>${esc(task.word.hook)}</em></div>` : ""}
            </div>
          ` : ""}
          <div class="mt-12">
            <button class="btn btn-primary" data-action="next-session-task" id="btn-next-task">
              ${session.index + 1 < session.tasks.length ? "Weiter (Enter) →" : "Auswertung anzeigen →"}
            </button>
          </div>
        </div>
      ` : ""}
    </section>
  `;
}

export function renderPlacementView(placement) {
  if (placement.finished) {
    return `
      <section class="card">
        <div class="card-title">
          <span>🎯 Ergebnis: 3-Min.-Einstufungstest</span>
          <span class="badge badge-primary">${placement.result.score} / 600 Pkt. (${esc(placement.result.level)})</span>
        </div>
        <p>Du hast <strong>${placement.result.correct} von ${placement.result.total}</strong> Fragen korrekt gelöst. Das Ergebnis fließt für die nächsten 90 Tage direkt in deinen Gesamtscore ein.</p>
        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="finish-placement">Zum Dashboard</button>
          <button class="btn btn-soft" data-action="start-placement">Test erneut starten</button>
        </div>
      </section>
    `;
  }

  const q = placement.questions[placement.index];
  const res = placement.lastResult;
  const pct = Math.round((placement.index / placement.questions.length) * 100);

  return `
    <section class="card">
      <div class="row-between mb-8">
        <div>
          <strong>🎯 Adaptiver 3-Min.-Einstufungstest</strong>
          <div class="small muted">Frage ${placement.index + 1} von ${placement.questions.length} · Zielstufe <span class="badge badge-primary">${q.level}</span></div>
        </div>
        <button class="btn btn-xs btn-ghost" data-action="cancel-placement">Abbrechen</button>
      </div>
      <div class="progress-track sm mb-8"><div class="progress-fill" style="width:${pct}%"></div></div>

      <h3 style="margin:8px 0 12px;">${esc(q.q)}</h3>
      ${q.kind === "mc" ? `
        <div class="grid-2">
          ${q.opts.map((o) => {
            let cls = "";
            if (placement.answered) {
              if (q.ans.includes(o)) cls = "correct";
              else if (res && res.userAnswer === o) cls = "wrong";
            }
            return `<button class="option-btn ${cls}" data-action="answer-placement-mc" data-opt="${esc(o)}" ${placement.answered ? "disabled" : ""}>${esc(o)}</button>`;
          }).join("")}
        </div>
      ` : `
        <div class="row-gap">
          <input id="placement-text-input" class="input" placeholder="Antwort eingeben…" ${placement.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
          <button class="btn btn-primary" data-action="submit-placement-text" ${placement.answered ? "disabled" : ""}>Prüfen</button>
        </div>
      `}

      ${placement.answered && res ? `
        <div class="feedback-box ${res.ok ? "ok" : "bad"}">
          <strong>${res.ok ? "✅ Korrekt!" : "❌ Falsch"}</strong>
          <div class="small mt-8"><strong>Lösung:</strong> ${esc(q.ans[0])}</div>
          <div class="small muted mt-8">${esc(q.exp)}</div>
          <div class="mt-12">
            <button class="btn btn-primary" data-action="next-placement" id="btn-next-placement">
              ${placement.index + 1 < placement.questions.length ? "Weiter (Enter) →" : "Ergebnis berechnen →"}
            </button>
          </div>
        </div>
      ` : ""}
    </section>
  `;
}

export function renderVocabView(ctx) {
  const { state, baseVocab, evalData, ui } = ctx;
  const vb = evalData.vocabBreak;
  const allWords = getAllCatalogWords(baseVocab, state);
  const subtab = ui.vocabSubtab || "active";
  const pullVal = ui.pullCount ?? state.pullCount ?? 100;

  // Apply filters
  const q = (ui.vocabSearch || "").toLowerCase().trim();
  const lvlFilter = ui.vocabLevel || "ALL";
  const typeFilter = ui.vocabType || "ALL";
  const statusFilter = ui.vocabStatus || "ALL";

  const filtered = allWords.filter((w) => {
    const p = state.vocabProgress[w.id];
    if (subtab === "active" && (!p || p.archived)) return false;
    if (subtab === "pool" && p) return false;
    if (subtab === "archive" && (!p || !p.archived)) return false;
    if (lvlFilter !== "ALL" && w.level !== lvlFilter) return false;
    if (typeFilter === "custom" && w.source !== "custom") return false;
    if ((typeFilter === "word" || typeFilter === "idiom") && w.type !== typeFilter) return false;
    if (statusFilter === "due" && !isWordDue(p)) return false;
    if (statusFilter === "new" && (!p || p.stage > 0)) return false;
    if (statusFilter === "mastered" && !isWordMastered(p)) return false;
    if (q && !(w.en.toLowerCase().includes(q) || w.de.toLowerCase().includes(q) || (w.ex || "").toLowerCase().includes(q))) return false;
    return true;
  });

  return `
    <section class="card">
      <div class="card-title">
        <span>⚡ Schnellstart Wortschatz &amp; Sätze</span>
        <div class="row-gap">
          <button class="btn btn-sm btn-soft" data-action="open-catalog">🧭 Wortschatz-Pfad: ${esc(state.activeCatalogName || "Starter (600)")}</button>
          <button class="btn btn-sm btn-primary" data-action="open-import">📥 Eigene Vokabel / Datei</button>
        </div>
      </div>
      <div class="row-gap">
        <button class="btn btn-sm btn-primary" data-action="start-vocab-mode" data-mode="due" ${vb.total.due === 0 ? "disabled" : ""}>⏰ Fällige (${vb.total.due})</button>
        <button class="btn btn-sm btn-soft" data-action="start-vocab-mode" data-mode="new">✨ Neue Wörter</button>
        <button class="btn btn-sm btn-soft" data-action="start-vocab-mode" data-mode="optimized">⚡ Optimierte Einheit (60/40)</button>
        <button class="btn btn-sm btn-soft" data-action="start-vocab-mode" data-mode="translate_de_en">🇩🇪→🇬🇧 Ganze Sätze EN</button>
        <button class="btn btn-sm btn-soft" data-action="start-vocab-mode" data-mode="translate_en_de">🇬🇧→🇩🇪 Ganze Sätze DE</button>
      </div>
    </section>

    ${!state.catalogReplaceBase ? `
      <section class="card" style="border-color:var(--primary);background:var(--primary-soft);">
        <div class="card-title">
          <span>🌐 Vollen Open-Source-Wortschatz per 1-Klick laden (1.500+ Wörter je Niveau)</span>
          <span class="badge badge-primary">Aktuell: Starter (100/Stufe)</span>
        </div>
        <p class="section-sub" style="margin-bottom:10px;">Im eingebauten Starter stecken 100 Wörter je Stufe (600 gesamt). Tippe auf einen der drei freien Vollkataloge, um direkt <strong>5.000 bis 9.500 Wörter inkl. EN–DE-Übersetzungen</strong> zu laden – danach kannst du pro Niveau alle ~1.500+ Wörter ziehen:</p>
        ${ui.catalogLoadingMsg ? `<div class="small mb-8" style="font-weight:700;color:var(--primary);">⏳ ${esc(ui.catalogLoadingMsg)}</div>` : ""}
        ${ui.catalogErrorMsg ? `<div class="small mb-8" style="color:var(--danger);">⚠️ ${esc(ui.catalogErrorMsg)}</div>` : ""}
        <div class="row-gap">
          <button class="btn btn-sm btn-primary" data-action="quick-load-online-catalog" data-path="kelly" ${ui.catalogLoadingMsg ? "disabled" : ""}>🌐 Kelly laden (~9.000 · ~1.500/Stufe)</button>
          <button class="btn btn-sm btn-primary" data-action="quick-load-online-catalog" data-path="cefrj" ${ui.catalogLoadingMsg ? "disabled" : ""}>🌐 CEFR-J + Octanove (~9.500)</button>
          <button class="btn btn-sm btn-soft" data-action="quick-load-online-catalog" data-path="ngsl" ${ui.catalogLoadingMsg ? "disabled" : ""}>🌐 NGSL + NAWL + BSL (~5.000+)</button>
          <button class="btn btn-sm btn-ghost" data-action="open-catalog">⚙️ Optionen / Eigene Dateien</button>
        </div>
      </section>
    ` : ""}

    <section class="card">
      <div class="card-title">
        <span>📊 Niveau-Übersicht (A1–C2) &amp; Neue Vokabeln nachziehen</span>
        <button class="btn btn-xs btn-primary" data-action="pull-all-levels" ${vb.total.openInCatalog === 0 ? "disabled" : ""}>＋ Alle offenen über alle Stufen (${vb.total.openInCatalog.toLocaleString("de-DE")})</button>
      </div>
      <div class="row-gap mb-8">
        <span class="small muted">Zieh-Menge pro Klick:</span>
        ${[10, 25, 50, 100, 250, 500, 1500, "all"].map((c) => `
          <button class="pill ${String(pullVal) === String(c) ? "active" : ""}" data-action="set-pull-count" data-count="${c}">
            ${c === "all" ? "Alle offenen" : c}
          </button>
        `).join("")}
        <input id="custom-pull-input" class="input input-sm" type="number" min="1" max="50000" style="width:92px;" value="${pullVal === "all" ? "" : pullVal}" placeholder="z. B. 1500" />
      </div>

      <div class="card-soft mb-8">
        <div class="level-stat-line">
          <strong>Gesamt geladen: ${vb.total.loaded} Wörter</strong>
          <span class="small muted">Aktiv: ${vb.total.active} · Archiv: ${vb.total.archived} · Offen im Katalog: ${vb.total.openInCatalog}</span>
        </div>
        <div class="level-stat-line mt-8">
          <span>Gekonnt (von geladenen): <strong>${vb.total.mastered} / ${vb.total.loaded}</strong></span>
          <strong>${fmtPct(vb.total.pctMasteredOfLoaded)}</strong>
        </div>
        <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, vb.total.pctMasteredOfLoaded)}%"></div></div>
        <div class="level-stat-line mt-8">
          <span>Vom Gesamtwortschatz (Ref ${vb.total.target.toLocaleString("de-DE")}): <strong>${vb.total.mastered} / ${vb.total.target.toLocaleString("de-DE")}</strong></span>
          <strong>${fmtPct(vb.total.pctMasteredOfTarget)}</strong>
        </div>
        <div class="progress-track sm"><div class="progress-fill info" style="width:${Math.min(100, vb.total.pctMasteredOfTarget)}%"></div></div>
      </div>

      <div class="grid-3">
        ${vb.levels.map((r) => `
          <div class="level-card">
            <div class="row-between">
              <strong>Niveau ${r.level}</strong>
              <span class="badge">${r.loaded} geladen</span>
            </div>
            <div class="small muted">Im Katalog: <strong>${r.catalogCount.toLocaleString("de-DE")}</strong> · Offen: <strong>${r.openInCatalog.toLocaleString("de-DE")}</strong> · Archiv: ${r.archived.toLocaleString("de-DE")}</div>
            <div class="level-stat-line">
              <span>Gekonnt (geladen): ${r.mastered.toLocaleString("de-DE")}/${r.loaded.toLocaleString("de-DE")}</span>
              <strong>${fmtPct(r.pctMasteredOfLoaded)}</strong>
            </div>
            <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, r.pctMasteredOfLoaded)}%"></div></div>
            <div class="level-stat-line">
              <span>Gesamt (${r.target.toLocaleString("de-DE")}): ${r.mastered.toLocaleString("de-DE")}/${r.target.toLocaleString("de-DE")}</span>
              <strong>${fmtPct(r.pctMasteredOfTarget)}</strong>
            </div>
            <div class="progress-track sm"><div class="progress-fill info" style="width:${Math.min(100, r.pctMasteredOfTarget)}%"></div></div>
            <div class="row-gap mt-8">
              <button class="btn btn-xs btn-primary" data-action="pull-level" data-level="${r.level}" data-count="${pullVal}" ${r.openInCatalog === 0 ? "disabled" : ""}>
                ＋ ${pullVal === "all" ? `Alle (${r.openInCatalog.toLocaleString("de-DE")})` : `${Number(pullVal).toLocaleString("de-DE")} ziehen`}
              </button>
              <button class="btn btn-xs btn-soft" data-action="pull-level" data-level="${r.level}" data-count="all" ${r.openInCatalog === 0 ? "disabled" : ""}>
                ＋ Komplette Stufe (${r.openInCatalog.toLocaleString("de-DE")})
              </button>
              ${state.ai?.apiKey ? `<button class="btn btn-xs btn-ghost" data-action="ai-generate-pool" data-level="${r.level}" ${ui.aiGeneratingLevel ? "disabled" : ""}>${ui.aiGeneratingLevel === r.level ? "⏳ …" : "✨ +50 KI"}</button>` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    </section>

    <section class="card">
      <div class="row-between mb-8">
        <div class="pill-group">
          <button class="pill ${subtab === "active" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="active">Aktiv im Training (${vb.total.active})</button>
          <button class="pill ${subtab === "pool" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="pool">CEFR-Pool (${vb.total.openInCatalog})</button>
          <button class="pill ${subtab === "archive" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="archive">📦 Vokabel-Archiv (${vb.total.archived})</button>
        </div>
        <button class="btn btn-sm btn-success" data-action="start-filtered-vocab" ${filtered.length === 0 ? "disabled" : ""}>
          ▶ Gefilterte Wörter starten (${filtered.length})
        </button>
      </div>

      <div class="grid-4 mb-8">
        <input id="vocab-search" class="input" placeholder="🔍 Suchen (EN, DE, Satz)…" value="${esc(ui.vocabSearch || "")}" />
        <select id="vocab-level-filter" class="select">
          <option value="ALL" ${lvlFilter === "ALL" ? "selected" : ""}>Alle Stufen (A1–C2)</option>
          ${LEVELS.map((l) => `<option value="${l}" ${lvlFilter === l ? "selected" : ""}>Stufe ${l}</option>`).join("")}
        </select>
        <select id="vocab-type-filter" class="select">
          <option value="ALL" ${typeFilter === "ALL" ? "selected" : ""}>Alle Typen</option>
          <option value="word" ${typeFilter === "word" ? "selected" : ""}>Wörter</option>
          <option value="idiom" ${typeFilter === "idiom" ? "selected" : ""}>Idioms &amp; Phrasen</option>
          <option value="custom" ${typeFilter === "custom" ? "selected" : ""}>Eigene Vokabeln</option>
        </select>
        <select id="vocab-status-filter" class="select">
          <option value="ALL" ${statusFilter === "ALL" ? "selected" : ""}>Alle SRS-Status</option>
          <option value="due" ${statusFilter === "due" ? "selected" : ""}>⏰ Fällig</option>
          <option value="new" ${statusFilter === "new" ? "selected" : ""}>✨ Neu (Stufe 0)</option>
          <option value="mastered" ${statusFilter === "mastered" ? "selected" : ""}>✅ Gekonnt (5/5 / Archiv)</option>
        </select>
      </div>

      ${filtered.length === 0 ? `<p class="muted center-box">Keine Einträge in dieser Ansicht. Ziehe oben neue Wörter aus dem Pool oder passe die Filter an.</p>` : `
        <div class="grid-2">
          ${filtered.slice(0, ui.vocabPageSize || 60).map((w) => {
            const p = state.vocabProgress[w.id];
            return `
              <div class="vocab-card">
                <div class="row-between">
                  <div>
                    <span class="badge badge-primary">${w.level}</span>
                    ${w.type === "idiom" ? `<span class="badge badge-warn">Idiom</span>` : ""}
                    ${w.source === "custom" ? `<span class="badge badge-info">EIGENE</span>` : ""}
                  </div>
                  <div class="row-gap">
                    <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(w.en)}">🔊</button>
                    ${subtab === "pool"
                      ? `<button class="btn btn-xs btn-primary" data-action="activate-word" data-id="${w.id}">＋ Lernen</button>
                         <button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}">📦 Archiv</button>`
                      : subtab === "archive"
                      ? `<button class="btn btn-xs btn-soft" data-action="unarchive-word" data-id="${w.id}">↩️ Reaktivieren</button>`
                      : `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}">📦 Ins Archiv</button>`}
                  </div>
                </div>
                <div class="vocab-en">${esc(w.en)}</div>
                <div class="vocab-de">${esc(w.de)}</div>
                ${w.ex ? `<div class="vocab-ex">🇬🇧 ${esc(w.ex)}</div>` : ""}
                ${w.exDe ? `<div class="vocab-ex-de">🇩🇪 ${esc(w.exDe)}</div>` : ""}
                ${w.hook ? `<div class="vocab-hook">🧠 ${esc(w.hook)}</div>` : ""}
                <div class="row-between mt-8">
                  <div>${renderSrsDots(p)}</div>
                  ${w.collocation ? `<span class="small muted">${esc(w.collocation)}</span>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
        ${filtered.length > (ui.vocabPageSize || 60) ? `
          <div class="row-between mt-12">
            <span class="small muted">Zeige ${Math.min(ui.vocabPageSize || 60, filtered.length)} von ${filtered.length} Treffern</span>
            <div class="row-gap">
              <button class="btn btn-sm btn-soft" data-action="vocab-load-more" data-step="100">＋ 100 weitere anzeigen</button>
              <button class="btn btn-sm btn-ghost" data-action="vocab-load-more" data-step="all">Alle ${filtered.length} anzeigen</button>
            </div>
          </div>
        ` : ""}
      `}
    </section>
  `;
}

export function renderGrammarView(ctx) {
  const { grammarData, state, ui } = ctx;
  const activeCluster = ui.grammarCluster || "ALL";
  const openTopicId = ui.openGrammarTopic || null;

  const filteredTopics = grammarData.topics.filter((t) => activeCluster === "ALL" || t.cluster === activeCluster);

  return `
    <section class="card">
      <div class="card-title">
        <span>🎲 Grammatik Blind-Mix (Kombiniertes Training)</span>
      </div>
      <p class="section-sub">Im Blind-Modus wird das Grammatik-Thema erst nach deiner Antwort enthüllt – ideal gegen reines Auswendigratten.</p>
      <div class="row-gap">
        <button class="btn btn-primary" data-action="start-grammar-blind" data-mode="weak">🎯 Blind-Mix: Schwachstellen</button>
        <button class="btn btn-soft" data-action="start-grammar-blind" data-mode="all">🎲 Blind-Mix: Alle 22 Themen</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title"><span>🗺️ 6-Cluster-Matrix (Alle 22 Grammatik-Themen)</span></div>
      <div class="pill-group mb-8">
        <button class="pill ${activeCluster === "ALL" ? "active" : ""}" data-action="set-grammar-cluster-filter" data-cluster="ALL">Alle (22)</button>
        ${grammarData.clusters.map((c) => `
          <button class="pill ${activeCluster === c.id ? "active" : ""}" data-action="set-grammar-cluster-filter" data-cluster="${c.id}">
            ${c.icon} ${esc(c.name)}
          </button>
        `).join("")}
      </div>

      <div class="matrix-grid">
        ${filteredTopics.map((t) => {
          const st = getGrammarTopicScore(state, t.id);
          const bg = st.attempts === 0 ? "var(--surface-2)"
            : st.pct >= 80 ? "var(--success-soft)"
            : st.pct >= 45 ? "var(--warn-soft)"
            : "var(--danger-soft)";
          return `
            <div class="matrix-cell" style="background:${bg};" data-action="toggle-grammar-topic" data-id="${t.id}">
              <div class="row-between small">
                <span class="badge">${t.level}</span>
                <strong>${st.pct} %</strong>
              </div>
              <div style="font-weight:700;font-size:13px;margin-top:4px;">${esc(t.title)}</div>
              <div class="small muted">${st.attempts} Versuche</div>
            </div>
          `;
        }).join("")}
      </div>
    </section>

    ${grammarData.clusters
      .filter((c) => activeCluster === "ALL" || c.id === activeCluster)
      .map((c) => {
        const topics = grammarData.topics.filter((t) => t.cluster === c.id);
        return `
          <section class="card">
            <div class="card-title">
              <span>${c.icon} ${esc(c.name)} (${topics.length} Themen)</span>
              <button class="btn btn-xs btn-soft" data-action="start-grammar-cluster" data-id="${c.id}">▶ Cluster üben</button>
            </div>
            ${topics.map((t) => {
              const st = getGrammarTopicScore(state, t.id);
              const isOpen = openTopicId === t.id;
              return `
                <div style="border-top:1px solid var(--border);padding:10px 0;">
                  <div class="row-between">
                    <div style="cursor:pointer;flex:1;" data-action="toggle-grammar-topic" data-id="${t.id}">
                      <strong>${isOpen ? "▾" : "▸"} ${esc(t.title)}</strong>
                      <span class="badge badge-primary">${t.level}</span>
                      <span class="small muted">· ${st.pct} % (${st.attempts} Versuche)</span>
                    </div>
                    <button class="btn btn-xs btn-primary" data-action="start-grammar-topic" data-id="${t.id}">Üben (${t.exercises.length})</button>
                  </div>
                  <div class="progress-track sm mt-8"><div class="progress-fill ${st.pct >= 80 ? "success" : st.pct >= 45 ? "warn" : ""}" style="width:${st.pct}%"></div></div>
                  ${isOpen ? `
                    <div class="card-soft mt-8 small">
                      <div><strong>Kompakt-Regel:</strong> ${esc(t.rule)}</div>
                      <div class="mt-8" style="color:var(--warn);"><strong>⚠️ DE→EN Stolperstein:</strong> ${esc(t.pitfall)}</div>
                      ${t.examples.map((ex) => `
                        <div class="mt-8 row-between">
                          <div>🇬🇧 <strong>${esc(ex.en)}</strong><br/><span class="muted">🇩🇪 ${esc(ex.de)}</span></div>
                          <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(ex.en)}">🔊</button>
                        </div>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </section>
        `;
      }).join("")}
  `;
}

export function renderDialogView(ctx) {
  const { scenarios, dialog, state } = ctx;

  if (dialog && dialog.active) {
    if (dialog.finished && dialog.evaluation) {
      const ev = dialog.evaluation;
      return `
        <section class="card">
          <div class="card-title">
            <span>📊 Konversations-Auswertung: ${esc(ev.title)}</span>
            <span class="badge badge-primary">${ev.score} / 600 Pkt.</span>
          </div>
          <p class="muted">Beiträge: <strong>${ev.turns}</strong> · Wörter geschrieben: <strong>${ev.wordsWritten}</strong> · Missions-Wörter: <strong>${ev.missionsHit}/${ev.totalMissions}</strong>. Diese Bewertung fließt für 90 Tage direkt in deine Säule „Aktive Produktion“ ein.</p>
          <div class="grid-2 mt-12">
            <div class="card-soft">
              <strong>✅ Was gut lief</strong>
              <ul>${ev.strengths.map((s) => `<li class="small">${esc(s)}</li>`).join("")}</ul>
            </div>
            <div class="card-soft">
              <strong>🎯 Verbesserungen &amp; nächster Fokus</strong>
              <ul>${ev.improvements.length ? ev.improvements.map((s) => `<li class="small">${esc(s)}</li>`).join("") : `<li class="small">Keine offensichtlichen DE→EN-Fehler entdeckt!</li>`}</ul>
            </div>
          </div>
          <div class="row-gap mt-12">
            <button class="btn btn-primary" data-action="close-dialog">Weitere Szenarien</button>
            <button class="btn btn-soft" data-action="nav" data-tab="dashboard">Zum Dashboard</button>
          </div>
        </section>
      `;
    }

    return `
      <section class="card">
        <div class="row-between mb-8">
          <div>
            <strong>${dialog.scenario.icon} ${esc(dialog.scenario.title)}</strong>
            <span class="badge badge-primary">${dialog.scenario.level}</span>
            <span class="badge">${state.ai?.apiKey ? "✨ KI-Modus aktiv" : "Lokal-Modus"}</span>
          </div>
          <button class="btn btn-sm btn-success" data-action="finish-dialog">📊 Konversation auswerten &amp; beenden</button>
        </div>

        <div class="card-soft mb-8 small">
          <strong>Missions-Wörter einbauen:</strong>
          ${dialog.scenario.missions.map((m) => `
            <span class="badge ${dialog.missionsHit.includes(m) ? "badge-success" : ""}">${dialog.missionsHit.includes(m) ? "✓ " : ""}${esc(m)}</span>
          `).join(" ")}
        </div>

        <div class="chat-box" id="dialog-chat-box">
          ${dialog.messages.map((m) => `
            <div class="msg ${m.role === "ai" ? "msg-ai" : "msg-user"}">
              <div>${esc(m.text)}</div>
              <div class="msg-meta row-between">
                <span>${fmtTime(m.ts)}</span>
                ${m.role === "ai" ? `<button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(m.text)}">🔊</button>` : ""}
              </div>
              ${m.hints && m.hints.length ? `<div class="small mt-8" style="background:rgba(255,255,255,0.18);padding:4px 7px;border-radius:6px;">💡 ${esc(m.hints.join(" "))}</div>` : ""}
            </div>
          `).join("")}
        </div>

        <div class="row-gap mt-12">
          <input id="dialog-input" class="input" placeholder="Antworte auf Englisch (Enter zum Senden)…" ${dialog.loading ? "disabled" : ""} />
          ${hasSpeechRecognition() ? `<button class="btn btn-soft" data-action="dialog-mic" title="Per Spracheingabe antworten">🎙️</button>` : ""}
          <button class="btn btn-primary" data-action="send-dialog" ${dialog.loading ? "disabled" : ""}>${dialog.loading ? "…" : "Senden"}</button>
        </div>
      </section>
    `;
  }

  const recentDialogs = (state.conversations || []).slice().reverse().slice(0, 5);
  return `
    <section class="card">
      <div class="card-title">
        <span>💬 Konversations-Studio</span>
        <span class="badge ${state.ai?.apiKey ? "badge-success" : ""}">${state.ai?.apiKey ? "✨ BYOK KI-Modus bereit" : "Lokal-Modus (API-Key optional in Einstellungen)"}</span>
      </div>
      <p class="section-sub">Trainiere echte Alltagssituationen per Text oder Mikrofon. Baue die Missions-Wörter ein und werte das Gespräch für deinen 90-Tage-Score aus.</p>
      <div class="grid-2">
        ${scenarios.dialogs.map((sc) => `
          <div class="card-soft">
            <div class="row-between">
              <strong>${sc.icon} ${esc(sc.title)}</strong>
              <span class="badge badge-primary">${sc.level}</span>
            </div>
            <p class="small muted">${esc(sc.description)}</p>
            <div class="small mb-8">Missions-Wörter: ${sc.missions.map((m) => `<span class="badge">${esc(m)}</span>`).join(" ")}</div>
            <button class="btn btn-sm btn-primary" data-action="start-dialog" data-id="${sc.id}">▶ Dialog starten</button>
          </div>
        `).join("")}
      </div>
    </section>

    ${recentDialogs.length ? `
      <section class="card">
        <div class="card-title"><span>📜 Letzte Konversations-Bewertungen</span></div>
        <div class="table-wrap">
          <table class="mini-table">
            <thead><tr><th>Datum</th><th>Szenario</th><th>Score</th><th>Missions</th><th>90-Tage-Status</th></tr></thead>
            <tbody>
              ${recentDialogs.map((d) => `
                <tr>
                  <td>${fmtDate(d.ts)}</td>
                  <td>${esc(d.title)}</td>
                  <td><strong>${d.score}/600</strong></td>
                  <td>${d.missionsHit}/${d.totalMissions}</td>
                  <td>${isWithin90Days(d.ts) ? `<span class="badge badge-success">Zählt</span>` : `<span class="badge">Archiviert</span>`}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    ` : ""}
  `;
}

export function renderSettingsView(ctx) {
  const { state } = ctx;
  return `
    <section class="card">
      <div class="card-title"><span>✨ Optionaler KI-Modus (BYOK – nur lokal im Browser)</span></div>
      <p class="section-sub">Hinterlege optional deinen eigenen Gemini- oder OpenAI-API-Key für komplett freie Konversationen. Der Key verlässt deinen Browser nur direkt an den gewählten Anbieter.</p>
      <div class="grid-3">
        <div>
          <label class="small muted">Anbieter</label>
          <select id="ai-provider" class="select">
            <option value="gemini" ${state.ai?.provider !== "openai" ? "selected" : ""}>Google Gemini API</option>
            <option value="openai" ${state.ai?.provider === "openai" ? "selected" : ""}>OpenAI API</option>
          </select>
        </div>
        <div>
          <label class="small muted">Modell</label>
          <input id="ai-model" class="input" value="${esc(state.ai?.model || "gemini-2.5-flash")}" />
        </div>
        <div>
          <label class="small muted">API-Key (leer = Lokal-Modus)</label>
          <input id="ai-key" class="input" type="password" placeholder="AIza… oder sk-…" value="${esc(state.ai?.apiKey || "")}" />
        </div>
      </div>
      <div class="mt-12">
        <button class="btn btn-primary btn-sm" data-action="save-ai-settings">💾 KI-Einstellungen speichern</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>🧭 Aktiver Wortschatz-Pfad (Open-Source-Katalog)</span>
        <span class="badge badge-primary">${esc(state.activeCatalogName || "FluencyLoop Starter (600 Wörter)")}</span>
      </div>
      <p class="section-sub">Wechsle sauber zwischen dem eingebauten Starter-Set (600) und den drei offenen Vollkatalogen: <strong>CEFR-J + Octanove</strong>, <strong>Kelly Wordlist</strong> oder <strong>NGSL / NAWL / BSL</strong> (mit automatischem Frequenz-Mapping A1–C2). Dein bisheriger Stand wird vor jedem Wechsel automatisch als Backup-Slot gesichert.</p>
      <div class="row-gap">
        <button class="btn btn-sm btn-primary" data-action="open-catalog">🧭 Wortschatz-Pfad wählen / laden</button>
        ${state.catalogReplaceBase ? `<button class="btn btn-sm btn-ghost" data-action="reset-starter-catalog">↩️ Zurück zum Starter-Katalog (600)</button>` : ""}
      </div>
    </section>

    <section class="card">
      <div class="card-title"><span>🎯 Referenz-Gesamtwortschatz (je Stufe A1–C2)</span></div>
      <p class="section-sub">Basis für die Prozentberechnung „Vom Gesamtwortschatz“ je Stufe (Standard: 11.500 Wörter gesamt).</p>
      <div class="grid-3">
        ${LEVELS.map((l) => `
          <div>
            <label class="small muted">Zielgröße ${l}</label>
            <input id="evp-target-${l}" class="input" type="number" min="50" max="20000" value="${state.evpTargets?.[l] || 600}" />
          </div>
        `).join("")}
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-primary btn-sm" data-action="save-evp-targets">💾 Zielgrößen speichern</button>
        <button class="btn btn-ghost btn-sm" data-action="reset-evp-targets">Auf EVP-Standard zurücksetzen</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>⏩ Test- &amp; Backup-Werkzeuge</span>
        <span class="badge badge-success">Speicher: ${esc(getStorageBackendName())}</span>
      </div>
      <p class="section-sub">Teste das 5-Stufen-SRS oder die 90-Tage-Verfallsregel sofort im Browser, oder lade deine Stände als JSON-Datei herunter.</p>
      <div class="row-gap mb-8">
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="4">⏩ SRS +4 Std.</button>
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="24">⏩ SRS +1 Tag</button>
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="168">⏩ SRS +1 Woche</button>
        <button class="btn btn-sm btn-warn" data-action="age-history-91d">⏳ Älteste Antworten/Tests +91 Tage altern</button>
      </div>
      <div class="row-gap">
        <button class="btn btn-sm btn-primary" data-action="export-active-json">⬇ Aktiven Stand als JSON</button>
        <button class="btn btn-sm btn-ghost" data-action="export-all-json">⬇ Alle Slots als JSON</button>
        <button class="btn btn-sm btn-soft" data-action="open-slots">💾 Speicherstand-Manager öffnen</button>
      </div>
    </section>
  `;
}

export function renderSlotsModal(ctx) {
  const { container, legacyFound } = ctx;
  const slots = Object.values(container.slots);

  return `
    <div class="row-between mb-8">
      <h3 style="margin:0;">💾 Speicherstand-Manager (Mind. 3 Slots &amp; Legacy-Import)</h3>
      <button class="btn btn-xs btn-ghost" data-action="close-modal">✕</button>
    </div>
    <p class="small muted">Dein aktiver Stand wird automatisch nach jeder Aktion gespeichert und beim Öffnen direkt geladen. Lege jederzeit Zwischenstände ab oder lade ältere JSON-Exports.</p>

    <div style="display:flex;flex-direction:column;gap:8px;">
      ${slots.map((s) => {
        const isActive = s.id === container.activeSlotId;
        const vocabCount = s.state ? Object.keys(s.state.vocabProgress || {}).length : 0;
        const ansCount = s.state ? (s.state.answerLog || []).length : 0;
        return `
          <div class="card-soft" style="${isActive ? "border-color:var(--primary);" : ""}">
            <div class="row-between">
              <div>
                <strong>${esc(s.name)}</strong>
                ${isActive ? `<span class="badge badge-primary">AKTIV</span>` : ""}
                ${s.fixed ? `<span class="badge">Fester Slot</span>` : ""}
                <div class="small muted">
                  ${s.state ? `Stand: ${fmtDate(s.updatedAt)} ${fmtTime(s.updatedAt)} · ${vocabCount} Wörter · ${ansCount} Antworten` : "Noch leer"}
                </div>
              </div>
              <div class="row-gap">
                <button class="btn btn-xs btn-primary" data-action="slot-save" data-id="${s.id}" title="Aktuellen Stand hier sichern">💾 Hier speichern</button>
                <button class="btn btn-xs btn-soft" data-action="slot-load" data-id="${s.id}" ${!s.state || isActive ? "disabled" : ""}>📂 Laden</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-export" data-id="${s.id}" ${!s.state ? "disabled" : ""}>⬇ JSON</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-rename" data-id="${s.id}">✏️</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-delete" data-id="${s.id}">🗑</button>
              </div>
            </div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="card-soft mt-12">
      <strong>＋ Neuen benannten Slot anlegen (Kopie des aktuellen Stands)</strong>
      <div class="row-gap mt-8">
        <input id="new-slot-name" class="input" placeholder="z. B. Vor B2-Test Dezember" />
        <button class="btn btn-sm btn-primary" data-action="slot-create">Anlegen</button>
      </div>
    </div>

    <div class="card-soft mt-12">
      <strong>📥 JSON-Backup importieren (auch aus älteren FluencyLoop-Versionen)</strong>
      <div class="row-gap mt-8">
        <select id="import-slot-target" class="select" style="width:auto;">
          ${slots.map((s) => `<option value="${s.id}" ${s.id === container.activeSlotId ? "selected" : ""}>Ziel: ${esc(s.name)}</option>`).join("")}
        </select>
        <input id="slot-json-file" type="file" accept=".json,application/json" class="input" style="width:auto;flex:1;" />
        <button class="btn btn-sm btn-primary" data-action="slot-import-json">Importieren</button>
      </div>
    </div>

    ${legacyFound && legacyFound.length ? `
      <div class="card-soft mt-12" style="border-color:var(--info);">
        <strong>🔎 Ältere lokale Browser-Stände gefunden:</strong>
        <div class="row-gap mt-8">
          ${legacyFound.map((l) => `<button class="btn btn-xs btn-soft" data-action="slot-migrate-legacy" data-key="${esc(l.key)}">♻️ Migrieren: ${esc(l.key)}</button>`).join("")}
        </div>
      </div>
    ` : ""}
  `;
}

export function renderImportModal(ctx) {
  const { ui } = ctx;
  const tab = ui.importTab || "single";
  const rows = ui.importPreview || [];
  const dest = ui.importDest || "pool";
  const defaultLvl = ui.importDefaultLevel || "B1";
  const autoActivate = Boolean(ui.importAutoActivate);
  const onlyMissing = Boolean(ui.importOnlyMissing);
  const levelCounts = LEVELS.map((l) => ({ l, n: rows.filter((r) => r.selected && r.level === l).length })).filter((x) => x.n > 0);
  const missingCount = rows.filter((r) => r.selected && !r.ex.trim()).length;
  const readyCount = rows.filter((r) => r.selected && (dest === "pool" || r.ex.trim())).length;
  const visibleRows = onlyMissing ? rows.filter((r) => !r.ex.trim()) : rows;

  return `
    <div class="row-between mb-8">
      <h3 style="margin:0;">📥 Eigene Vokabeln &amp; Dateien importieren</h3>
      <button class="btn btn-xs btn-ghost" data-action="close-modal">✕</button>
    </div>

    <div class="pill-group mb-8">
      <button class="pill ${tab === "single" ? "active" : ""}" data-action="set-import-tab" data-tab="single">Einzelne Vokabel</button>
      <button class="pill ${tab === "bulk" ? "active" : ""}" data-action="set-import-tab" data-tab="bulk">Datei (CSV/TSV/TXT/JSON) &amp; Liste</button>
    </div>

    ${tab === "single" ? `
      <div class="grid-2">
        <div><label class="small muted">Englisch *</label><input id="imp-en" class="input" placeholder="z. B. resilient" /></div>
        <div><label class="small muted">Deutsch *</label><input id="imp-de" class="input" placeholder="z. B. widerstandsfähig" /></div>
        <div>
          <label class="small muted">Niveau</label>
          <select id="imp-level" class="select">${LEVELS.map((l) => `<option value="${l}" ${l === "B1" ? "selected" : ""}>${l}</option>`).join("")}</select>
        </div>
        <div>
          <label class="small muted">Typ</label>
          <select id="imp-type" class="select"><option value="word">Wort</option><option value="idiom">Idiom / Phrase</option></select>
        </div>
      </div>
      <div class="mt-8">
        <div class="row-between">
          <label class="small muted">Englischer Beispielsatz * (Pflicht fürs aktive Lernen)</label>
          <button class="btn btn-xs btn-soft" data-action="import-single-template">💡 Satz-Vorlage</button>
        </div>
        <input id="imp-ex" class="input mt-8" placeholder="z. B. A modular codebase is far more resilient." />
      </div>
      <div class="grid-2 mt-8">
        <div><label class="small muted">Deutsche Satzübersetzung (optional)</label><input id="imp-exde" class="input" placeholder="Eine modulare Codebasis ist viel widerstandsfähiger." /></div>
        <div><label class="small muted">Gedächtnisanker / Merkhilfe (optional)</label><input id="imp-hook" class="input" placeholder="Wie deutsch 'Resilienz'" /></div>
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-primary" data-action="import-single-submit">✓ Vokabel speichern &amp; aktivieren</button>
      </div>
    ` : `
      <div class="row-between mb-8">
        <div class="pill-group">
          <button class="pill ${dest === "pool" ? "active" : ""}" data-action="set-import-dest" data-dest="pool">Groß-Import / Pool (Satz optional, 1.500–15.000+)</button>
          <button class="pill ${dest === "active" ? "active" : ""}" data-action="set-import-dest" data-dest="active">Kuratierter Import (Satz Pflicht)</button>
        </div>
        <button class="btn btn-xs btn-soft" data-action="download-sample-csv">⬇ Beispiel-CSV</button>
      </div>
      <div class="row-between mb-8 small">
        <label class="row-gap">
          <span class="muted">Standard-Niveau (falls Spalte fehlt):</span>
          <select id="bulk-default-level" class="select" style="width:auto;padding:4px 8px;">
            ${LEVELS.map((l) => `<option value="${l}" ${defaultLvl === l ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </label>
        ${dest === "pool" ? `
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="bulk-auto-activate" ${autoActivate ? "checked" : ""} />
            <span>Alle importierten Wörter sofort ins aktive Training laden</span>
          </label>
        ` : ""}
      </div>

      <div id="import-dropzone" class="dropzone">
        <strong>📂 Datei hier ablegen oder auswählen</strong> (.csv, .tsv, .txt, .json)
        <div class="mt-8"><input id="bulk-file-input" type="file" accept=".csv,.tsv,.txt,.json" /></div>
      </div>

      <div class="mt-8">
        <label class="small muted">Oder direkt einfügen (Spalten: <code>en;de;level;type;ex;exDe;hook</code>):</label>
        <textarea id="bulk-textarea" class="textarea" placeholder="reliable;zuverlässig;B1;word;A modular setup is reliable.;Ein modularer Aufbau ist zuverlässig.;"></textarea>
        <div class="row-gap mt-8">
          <button class="btn btn-sm btn-soft" data-action="parse-bulk-text">🔍 Vorschau erstellen</button>
        </div>
      </div>

      ${rows.length ? `
        <div class="card-soft mt-12">
          <div class="row-between mb-8">
            <div>
              <strong>Vorschau: ${rows.length.toLocaleString("de-DE")} Zeilen · Bereit: ${readyCount.toLocaleString("de-DE")}${dest === "active" && missingCount > 0 ? ` · ⚠️ ${missingCount} ohne Beispielsatz` : ""}</strong>
              ${levelCounts.length ? `<div class="small muted mt-8">${levelCounts.map((x) => `${x.l}: <strong>${x.n}</strong>`).join(" · ")}</div>` : ""}
            </div>
            ${missingCount > 0 ? `<button class="btn btn-xs btn-warn" data-action="toggle-import-only-missing">${onlyMissing ? "Alle zeigen" : `Nur fehlende Sätze (${missingCount})`}</button>` : ""}
          </div>
          <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${visibleRows.slice(0, 80).map((r) => {
              const needsEx = dest === "active" && r.selected && !r.ex.trim();
              return `
                <div style="border:1px solid var(--border);border-radius:8px;padding:8px;background:var(--surface);">
                  <div class="row-between small">
                    <label style="display:flex;align-items:center;gap:6px;">
                      <input type="checkbox" class="imp-row-check" data-temp-id="${r.tempId}" ${r.selected ? "checked" : ""} />
                      <strong>${esc(r.en)}</strong> – ${esc(r.de)} <span class="badge">${r.level}</span>
                      ${r.isDup ? `<span class="badge badge-warn">Duplikat</span>` : ""}
                    </label>
                  </div>
                  <input class="input input-sm imp-row-ex mt-8 ${needsEx ? "input-missing" : ""}" style="width:100%;" data-temp-id="${r.tempId}" value="${esc(r.ex)}" placeholder="${needsEx ? "⚠️ Englischen Beispielsatz ergänzen…" : "Englischer Beispielsatz (optional im Pool)"}" />
                </div>
              `;
            }).join("")}
          </div>
          <div class="row-gap mt-12">
            <button class="btn btn-primary" data-action="commit-bulk-import" ${readyCount === 0 ? "disabled" : ""}>✓ ${readyCount} Vokabeln importieren</button>
          </div>
        </div>
      ` : ""}
    `}
  `;
}


export function renderCatalogModal(ctx) {
  const { state, ui } = ctx;
  const selPath = ui.catalogSelectedPath || "kelly";
  const pathInfo = CATALOG_PATHS[selPath] || CATALOG_PATHS.kelly;
  const sources = ONLINE_CATALOG_SOURCES[selPath] || [];
  const preview = ui.catalogPreview || null;
  const dictCount = ui.catalogDictMap ? ui.catalogDictMap.size : 0;
  const bands = ui.ngslBands || DEFAULT_NGSL_BANDS;
  const carryOver = ui.catalogCarryOver !== false;
  const loadingMsg = ui.catalogLoadingMsg || "";
  const errorMsg = ui.catalogErrorMsg || "";
  const missingDeCount = (state.catalogWords || []).filter((w) => !w.de || w.de === "(noch ohne DE-Übersetzung)").length;

  return `
    <div class="row-between mb-8">
      <h3 style="margin:0;">🧭 Wortschatz-Pfad wählen &amp; Open-Source-Katalog laden</h3>
      <button class="btn btn-xs btn-ghost" data-action="close-modal">✕</button>
    </div>

    <div class="card-soft mb-8">
      <div class="row-between">
        <div>
          <span class="small muted">Aktuell aktiv:</span>
          <strong>${esc(state.activeCatalogName || "FluencyLoop Starter (600 Wörter)")}</strong>
        </div>
        ${state.catalogReplaceBase ? `<button class="btn btn-xs btn-ghost" data-action="reset-starter-catalog">↩️ Zurück zu Starter (600)</button>` : `<span class="badge badge-success">Standard (100/Stufe)</span>`}
      </div>
      ${state.catalogReplaceBase && missingDeCount > 0 ? `
        <div class="row-between mt-8 small">
          <span style="color:var(--warn);">⚠️ ${missingDeCount.toLocaleString("de-DE")} Wörter noch ohne DE-Übersetzung.</span>
          <div class="row-gap">
            <button class="btn btn-xs btn-primary" data-action="enrich-online-dict" ${loadingMsg ? "disabled" : ""}>🌐 Online EN–DE nachladen</button>
            <label class="btn btn-xs btn-soft" style="cursor:pointer;">
              📖 Datei laden
              <input id="enrich-dict-file" type="file" accept=".tei,.xml,.tsv,.csv,.txt,.json,.jsonl" style="display:none;" />
            </label>
          </div>
        </div>
      ` : ""}
    </div>

    <div class="small muted mb-8">Wähle <strong>einen</strong> der drei offenen Vollkataloge (5.000 bis 9.500 Wörter). Per <strong>1-Klick Online-Download</strong> lädt FluencyLoop Katalog + EN–DE-Wörterbuch direkt im Browser und setzt alle Stufen-Zielgrößen automatisch auf die echten Wortzahlen:</div>

    <div class="grid-3 mb-8">
      ${["kelly", "cefrj", "ngsl"].map((pid) => {
        const p = CATALOG_PATHS[pid];
        const active = selPath === pid;
        return `
          <div class="card-soft" style="cursor:pointer;${active ? "border-color:var(--primary);background:var(--primary-soft);" : ""}" data-action="select-catalog-path" data-path="${pid}">
            <div class="row-between">
              <strong style="font-size:13.5px;">${esc(p.shortName)}</strong>
              <span class="badge ${active ? "badge-primary" : ""}">${esc(p.badge)}</span>
            </div>
            <div class="small muted mt-8">${esc(p.desc)}</div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="card-soft" style="border-color:var(--primary);">
      <div class="row-between">
        <strong>⚡ Option A: 1-Klick Online-Download (${esc(pathInfo.shortName)})</strong>
        <span class="badge badge-success">Inkl. EN–DE-Wörterbuch</span>
      </div>
      <div class="small muted mt-8">Lädt die Open-Source-Wortliste direkt von GitHub/CDN inkl. automatischer deutscher Übersetzungen in den Browser – keine manuelle Dateisuche nötig.</div>
      ${loadingMsg ? `<div class="small mt-8" style="color:var(--primary);font-weight:700;">⏳ ${esc(loadingMsg)}</div>` : ""}
      ${errorMsg ? `<div class="small mt-8" style="color:var(--danger);">⚠️ ${esc(errorMsg)}</div>` : ""}
      <div class="row-gap mt-8">
        <button class="btn btn-primary" data-action="load-online-catalog" data-path="${selPath}" ${loadingMsg ? "disabled" : ""}>
          ${loadingMsg ? "⏳ Lädt…" : `🌐 ${esc(pathInfo.shortName)} jetzt online laden`}
        </button>
      </div>
    </div>

    <details class="card-soft mt-12">
      <summary style="cursor:pointer;font-weight:700;font-size:13.5px;">📂 Option B: Eigene Datei(en) manuell hochladen (CSV / TSV / JSON / FreeDict)</summary>
      <div class="mt-8">
        <div class="small muted">${esc(pathInfo.expectedHint)}</div>
        ${sources.length ? `
          <div class="small muted mt-8">Direkt-Links (falls Offline-Download gewünscht):
            ${sources.map((s) => `<a href="${esc(s.urls[0])}" target="_blank" rel="noopener" style="color:var(--primary);margin-right:8px;">${esc(s.name)}</a>`).join("")}
          </div>
        ` : ""}
        <div class="mt-8">
          <label class="small muted">Katalog-Datei(en):</label>
          <input id="catalog-main-files" type="file" multiple accept=".csv,.tsv,.txt,.json" class="input mt-8" />
        </div>
        <div class="mt-12">
          <label class="small muted">Optionales EN–DE-Wörterbuch (FreeDict <code>.tei</code>, Wiktionary <code>.jsonl</code>, dict.cc, <code>en;de</code>-CSV):</label>
          <div class="row-gap mt-8">
            <input id="catalog-dict-file" type="file" accept=".tei,.xml,.tsv,.csv,.txt,.json,.jsonl" class="input" style="flex:1;" />
            ${dictCount > 0 ? `<span class="badge badge-success">✓ ${dictCount.toLocaleString("de-DE")} Einträge</span>` : ""}
          </div>
        </div>
      </div>
    </details>

    ${selPath === "ngsl" ? `
      <div class="card-soft mt-12">
        <strong>Frequenz-Mapping für NGSL → CEFR (häufigste = A1, seltenste = C2)</strong>
        <div class="small muted">Kernliste (NGSL) wird nach Häufigkeitsrang gemappt; NAWL/BSL automatisch auf B2 (45 %), C1 (35 %) &amp; C2 (20 %):</div>
        <div class="grid-3 mt-8">
          <div><label class="small muted">A1 bis Rang</label><input id="ngsl-a1" class="input input-sm" style="width:100%;" type="number" value="${bands.a1Max}" /></div>
          <div><label class="small muted">A2 bis Rang</label><input id="ngsl-a2" class="input input-sm" style="width:100%;" type="number" value="${bands.a2Max}" /></div>
          <div><label class="small muted">B1 bis Rang</label><input id="ngsl-b1" class="input input-sm" style="width:100%;" type="number" value="${bands.b1Max}" /></div>
          <div><label class="small muted">B2 bis Rang</label><input id="ngsl-b2" class="input input-sm" style="width:100%;" type="number" value="${bands.b2Max}" /></div>
          <div><label class="small muted">C1 bis Rang (darüber C2)</label><input id="ngsl-c1" class="input input-sm" style="width:100%;" type="number" value="${bands.c1Max}" /></div>
          <div style="display:flex;align-items:flex-end;"><button class="btn btn-xs btn-soft btn-block" data-action="reparse-catalog-preview">🔄 Neu berechnen</button></div>
        </div>
      </div>
    ` : ""}

    ${preview ? `
      <div class="card-soft mt-12" style="border-color:var(--success);background:var(--success-soft);">
        <div class="row-between">
          <strong>✅ Vorschau bereit: ${preview.stats.total.toLocaleString("de-DE")} eindeutige Wörter</strong>
          <span class="badge badge-success">DE übersetzt: ${preview.stats.translatedCount.toLocaleString("de-DE")} (${Math.round((preview.stats.translatedCount / Math.max(1, preview.stats.total)) * 100)} %)</span>
        </div>
        <div class="grid-3 mt-8 small">
          ${LEVELS.map((l) => `<div class="card-soft" style="padding:7px 9px;background:var(--surface);"><strong>${l}:</strong> ${(preview.stats.perLevel[l] || 0).toLocaleString("de-DE")} Wörter</div>`).join("")}
        </div>
        ${preview.stats.untranslatedCount > 0 ? `
          <div class="small muted mt-8">ℹ️ ${preview.stats.untranslatedCount.toLocaleString("de-DE")} sehr seltene Wörter ohne Treffer im Basis-Wörterbuch – du kannst später jederzeit eine FreeDict-Datei nachladen.</div>
        ` : ""}
        <label class="row-gap mt-12 small" style="cursor:pointer;">
          <input type="checkbox" id="catalog-carry-over" ${carryOver ? "checked" : ""} />
          <span>Lernfortschritt übereinstimmender englischer Wörter in den neuen Pfad mitnehmen</span>
        </label>
        <div class="small muted mt-8">🛡️ Vor dem Umschalten wird automatisch ein Backup-Slot deines aktuellen Stands angelegt.</div>
        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="activate-catalog-path">✓ Pfad „${esc(pathInfo.shortName)}“ jetzt aktivieren &amp; Zielgrößen setzen</button>
        </div>
      </div>
    ` : ""}
  `;
}
