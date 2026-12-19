import { esc, fmtPct, fmtDate, fmtTime, LEVELS } from "./utils.js?v=7";
import { getAllCatalogWords, getWordMasteryPct, isWordDue, isWordMastered, SRS_LABELS } from "./srs.js?v=7";
import { getGrammarTopicScore, getWeakGrammarTopics, isWithin90Days, getTodayStats, getEffectiveGrammarData } from "./scoring.js?v=7";
import { hasSpeechRecognition } from "./speech.js?v=7";
import { getStorageBackendName } from "./storage.js?v=7";
import { CATALOG_PATHS, ONLINE_CATALOG_SOURCES, DEFAULT_NGSL_BANDS } from "./catalog.js?v=7";

const SVG_ICONS = {
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5" rx="1"/><line x1="10" y1="12" x2="14" y2="12"/>',
  undo: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  sparkles: '<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9z"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  chevronDown: '<polyline points="6 9 12 15 18 9"/>',
  chevronUp: '<polyline points="18 15 12 9 6 15"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  translate: '<path d="M5 8l6 6"/><path d="M4 14l6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="M22 22l-5-10-5 10"/><path d="M14 18h6"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
};

function ico(name, size = 16) {
  const path = SVG_ICONS[name] || "";
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function lvlBadge(lvl) {
  return `<span class="badge lvl-badge lvl-${esc(lvl)}">${esc(lvl)}</span>`;
}

function renderSrsDots(prog) {
  if (!prog) return `<span class="badge">Im Pool</span>`;
  if (prog.archived) {
    return `<span class="srs-dots" title="Im Vokabel-Archiv (gekonnt)">${'<span class="srs-dot archived"></span>'.repeat(5)}</span> <span class="badge badge-info">${ico("archive", 12)} Archiv</span>`;
  }
  const st = prog.stage || 0;
  let dots = "";
  for (let i = 0; i < 5; i++) dots += `<span class="srs-dot ${i < st ? "on" : ""}"></span>`;
  const pct = getWordMasteryPct(prog);
  return `<span class="srs-dots" title="${esc(SRS_LABELS[st] || "")}">${dots}</span> <span class="small muted">${pct}%</span>`;
}

function renderDurationSegmented(selectedMin) {
  return `<div class="segmented" role="group" aria-label="Lernzeit">
    ${[5, 10, 15, 30].map((m) => `<button class="seg-btn ${selectedMin === m ? "active" : ""}" data-action="set-duration" data-min="${m}">${m} Min</button>`).join("")}
  </div>`;
}

function getCurrentCombo(results) {
  let streak = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    if (results[i].ok) streak++;
    else break;
  }
  return streak;
}

export function renderDashboard(ctx) {
  const { state, evalData, grammarData, ui } = ctx;
  const vb = evalData.vocabBreak;
  const pd = evalData.pillarDetails;
  const effGrammar = getEffectiveGrammarData(grammarData, state);
  const weakGram = getWeakGrammarTopics(effGrammar, state, 4);
  const topGap = weakGram[0];
  const recentTests = (state.placementTests || []).slice().reverse().slice(0, 5);
  const showDetails = Boolean(ui.dashboardDetailsOpen);
  const today = getTodayStats(state);

  const circ = 226.2;
  const ringOffset = circ - (circ * Math.max(4, evalData.levelProgressPct)) / 100;

  return `
    <section class="hero-stage">
      <div class="hero-top">
        <div class="hero-ring-wrap">
          <div class="ring-box" aria-label="Niveau ${esc(evalData.level)} zu ${evalData.levelProgressPct} Prozent">
            <svg class="ring-svg" viewBox="0 0 88 88">
              <defs>
                <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#2dd4bf" />
                  <stop offset="100%" stop-color="#fb925c" />
                </linearGradient>
              </defs>
              <circle class="ring-bg" cx="44" cy="44" r="36" />
              <circle class="ring-fg" cx="44" cy="44" r="36" stroke-dasharray="${circ}" stroke-dashoffset="${ringOffset.toFixed(1)}" />
            </svg>
            <div class="ring-center">
              <span class="ring-lvl">${esc(evalData.level)}</span>
              <span class="ring-pct">${evalData.levelProgressPct}%</span>
            </div>
          </div>

          <div>
            <div class="row-gap">
              <span class="badge badge-primary">Niveau ${esc(evalData.level)} · ${evalData.levelProgressPct} %</span>
              <span class="badge badge-warn">${ico("flame", 12)} ${state.streak.count || 0} Tage</span>
              <span class="xp-pill">${ico("zap", 11)} ${today.xp} XP heute</span>
              ${vb.total.due > 0 ? `<span class="badge badge-success">${vb.total.due} fällig</span>` : ""}
            </div>
            <h1 class="hero-headline">${today.done >= today.goal ? "Tagesziel geknackt! Bonusrunde?" : "Bereit für deine nächste Runde?"}</h1>
            <div class="small muted">
              90-Tage-Quote: <strong>${evalData.evidence.accuracy90d} %</strong> (${evalData.evidence.correct90d} ✓ / ${evalData.evidence.wrong90d} ✗) · Nächste Stufe: <strong>${esc(evalData.nextLevel)}</strong>
            </div>
          </div>
        </div>

        <button class="btn btn-sm btn-soft" data-action="start-placement">
          ${ico("target", 14)} 3-Min. Test
        </button>
      </div>

      <div class="daily-goal-bar">
        <div class="row-between small">
          <span><strong>Tagesziel:</strong> ${today.done} / ${today.goal} Aufgaben</span>
          <span style="color:var(--primary);font-weight:700;">${today.pct} %</span>
        </div>
        <div class="progress-track sm"><div class="progress-fill" style="width:${today.pct}%"></div></div>
      </div>

      <div class="hero-cta-bar">
        <div class="hero-cta-actions">
          <button class="btn btn-hero" data-action="start-adaptive">
            ${ico("play", 17)} Jetzt lernen (${state.sessionMinutes} Min.)
          </button>
          <button class="btn btn-soft btn-sm" data-action="start-vocab-mode" data-mode="translate_de_en">
            ${ico("translate", 14)} Sätze DE→EN
          </button>
          <button class="btn btn-ghost btn-sm" data-action="nav" data-tab="dialog">
            ${ico("chat", 14)} Dialog
          </button>
        </div>
        ${renderDurationSegmented(state.sessionMinutes)}
      </div>

      ${evalData.brakes.length ? `
        <div class="brake-box">
          <strong>${ico("shield", 14)} ${evalData.brakes.length} aktive Aufstiegs-Bremse${evalData.brakes.length > 1 ? "n" : ""}:</strong>
          <span class="small"> ${esc(evalData.brakes[0].name)} (${esc(evalData.brakes[0].cap)}) – ${esc(evalData.brakes[0].reason)}</span>
        </div>
      ` : ""}
    </section>

    <section class="bento-strip">
      <button class="bento-tile" data-action="nav" data-tab="vocab">
        <div class="row-between">
          <span class="badge badge-primary">${ico("book", 12)} Wortschatz</span>
          <span class="small muted">${fmtPct(vb.total.pctMasteredOfLoaded)} gekonnt</span>
        </div>
        <div class="bento-num">${vb.total.mastered.toLocaleString("de-DE")} <span class="small muted">/ ${vb.total.loaded.toLocaleString("de-DE")} geladen</span></div>
        <div class="bento-label">${vb.total.due} fällig · Katalog gesamt: ${vb.total.catalogCount.toLocaleString("de-DE")} Wörter</div>
        <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, vb.total.pctMasteredOfLoaded)}%"></div></div>
      </button>

      <button class="bento-tile" data-action="start-grammar-topic" data-id="${topGap ? topGap.topic.id : ""}">
        <div class="row-between">
          <span class="badge badge-warn">${ico("grid", 12)} Grammatik-Fokus</span>
          ${topGap ? lvlBadge(topGap.topic.level) : `<span class="badge">Top</span>`}
        </div>
        <div class="bento-num" style="font-size:16.5px;line-height:1.25;">${topGap ? esc(topGap.topic.title) : "Alle stark"}</div>
        <div class="bento-label">${pd.solvedExercises}/${pd.totalExercises} Übungen gelöst (${pd.topicsTotal} Themen) · Tippen zum Üben</div>
        <div class="progress-track sm"><div class="progress-fill warn" style="width:${topGap ? topGap.stat.pct : 100}%"></div></div>
      </button>

      <button class="bento-tile" data-action="toggle-dashboard-details">
        <div class="row-between">
          <span class="badge badge-info">${ico("sliders", 12)} 4 Säulen &amp; Details</span>
          <span class="small muted">${showDetails ? ico("chevronUp", 15) : ico("chevronDown", 15)}</span>
        </div>
        <div class="bento-num">${fmtPct(vb.total.pctMasteredOfTarget)}</div>
        <div class="bento-label">Vom Gesamtkatalog (${vb.total.target.toLocaleString("de-DE")}) · ${showDetails ? "Einklappen" : "4 Säulen & A1–C2 öffnen"}</div>
        <div class="progress-track sm"><div class="progress-fill info" style="width:${Math.min(100, vb.total.pctMasteredOfTarget)}%"></div></div>
      </button>
    </section>

    ${showDetails ? `
      <section class="card">
        <div class="card-title">
          <span>Die 4 Säulen deines Sprachniveaus (90-Tage-Wertung)</span>
          <button class="btn btn-xs btn-ghost" data-action="toggle-dashboard-details">${ico("chevronUp", 14)} Kompakt</button>
        </div>
        <p class="section-sub">Alle Prozentwerte beziehen sich auf deine <strong>echten geladenen Wörter &amp; Übungen</strong> – tippe auf eine Kachel, um direkt dorthin zu springen.</p>

        <div class="cefr-ladder">
          ${LEVELS.map((l, i) => `<div class="ladder-step ${i < evalData.levelIdx ? "done" : i === evalData.levelIdx ? "current" : ""}">${l}</div>`).join("")}
        </div>

        <div class="grid-4 mt-12">
          <button class="pillar-card" style="--pillar-color:var(--success);" data-action="nav" data-tab="vocab">
            <div class="row-between small"><strong>Wortschatz</strong><span class="badge badge-success">35 % Gewicht</span></div>
            <div class="pillar-pct">${fmtPct(pd.vocab.masteredOfLoadedPct)}</div>
            <div class="pillar-sub"><strong>${pd.vocab.mastered.toLocaleString("de-DE")}</strong> von <strong>${pd.vocab.loaded.toLocaleString("de-DE")}</strong> geladenen Wörtern gekonnt (Katalog: ${pd.vocab.catalogTotal.toLocaleString("de-DE")})</div>
            <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, pd.vocab.masteredOfLoadedPct)}%"></div></div>
          </button>

          <button class="pillar-card" style="--pillar-color:var(--primary);" data-action="nav" data-tab="grammar">
            <div class="row-between small"><strong>Grammatik</strong><span class="badge badge-primary">30 % Gewicht</span></div>
            <div class="pillar-pct">${pd.grammar.solvedPct} %</div>
            <div class="pillar-sub"><strong>${pd.grammar.solvedExercises}</strong> von <strong>${pd.grammar.totalExercises}</strong> Übungen gemeistert (${pd.grammar.topicsStarted}/${pd.grammar.topicsTotal} Themen)</div>
            <div class="progress-track sm"><div class="progress-fill" style="width:${Math.min(100, pd.grammar.solvedPct)}%"></div></div>
          </button>

          <button class="pillar-card" style="--pillar-color:var(--info);" data-action="start-placement">
            <div class="row-between small"><strong>3-Min.-Tests</strong><span class="badge badge-info">20 % Gewicht</span></div>
            <div class="pillar-pct">${pd.placement.pct} %</div>
            <div class="pillar-sub">${pd.placement.tests90d > 0 ? `${pd.placement.tests90d} Test${pd.placement.tests90d > 1 ? "s" : ""} ≤90T · Letzter: <strong>${esc(pd.placement.lastTest.level)}</strong> (${pd.placement.lastTest.correct}/${pd.placement.lastTest.total})` : "Noch kein 3-Min.-Test ≤90T – tippen zum Starten"}</div>
            <div class="progress-track sm"><div class="progress-fill info" style="width:${pd.placement.pct}%"></div></div>
          </button>

          <button class="pillar-card" style="--pillar-color:var(--accent);" data-action="nav" data-tab="dialog">
            <div class="row-between small"><strong>Sprechen &amp; Schreiben</strong><span class="badge badge-warn">15 % Gewicht</span></div>
            <div class="pillar-pct">${pd.production.pct} %</div>
            <div class="pillar-sub">Zählt <strong>Dialoge</strong> (Tab „Dialog“) &amp; <strong>Satzübersetzungen</strong> (Tab „Lernen“): <strong>${pd.production.dialogs90d}</strong> Dialoge · <strong>${pd.production.sentences90d}</strong> Sätze</div>
            <div class="progress-track sm"><div class="progress-fill warn" style="width:${pd.production.pct}%"></div></div>
          </button>
        </div>

        ${evalData.brakes.length > 0 ? `
          <div class="brake-box">
            <strong>Aktive Aufstiegs-Bremsen:</strong>
            ${evalData.brakes.map((b) => `<div class="brake-item">• <strong>${esc(b.name)}</strong> (${esc(b.cap)}): ${esc(b.reason)}</div>`).join("")}
          </div>
        ` : ""}

        <div class="grid-3 mt-12">
          ${vb.levels.map((r) => `
            <div class="level-card accent-${r.level}">
              <div class="row-between">
                <div class="row-gap">${lvlBadge(r.level)} <strong>Niveau ${r.level}</strong></div>
                <span class="badge">${r.loaded.toLocaleString("de-DE")} / ${r.catalogCount.toLocaleString("de-DE")}</span>
              </div>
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
            </div>
          `).join("")}
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div class="card-title">
            <span>Nächste Grammatik-Lücken</span>
            <button class="btn btn-xs btn-soft" data-action="nav" data-tab="grammar">Alle 22 Themen</button>
          </div>
          ${weakGram.map(({ topic, stat }) => `
            <div class="row-between" style="padding:9px 0;border-bottom:1px solid var(--border);">
              <div>
                <div class="row-gap">${lvlBadge(topic.level)} <strong style="font-size:14px;">${esc(topic.title)}</strong></div>
                <div class="small muted">${stat.pct} % (${stat.attempts} Versuche · ${topic.exercises.length} Übungen)</div>
              </div>
              <button class="btn btn-xs btn-primary" data-action="start-grammar-topic" data-id="${topic.id}">Üben</button>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <div class="card-title">
            <span>Einstufungstest-Historie (90-Tage-Regel)</span>
            <button class="btn btn-xs btn-soft" data-action="start-placement">Neu testen</button>
          </div>
          ${recentTests.length === 0 ? `<p class="muted small">Noch kein 3-Min.-Test absolviert. Starte deinen ersten Test für eine präzisere Basis-Einschätzung.</p>` : `
            <div class="table-wrap">
              <table class="mini-table">
                <thead><tr><th>Datum</th><th>Niveau</th><th>Ergebnis</th><th>Status</th></tr></thead>
                <tbody>
                  ${recentTests.map((t) => {
                    const active = isWithin90Days(t.ts);
                    return `<tr>
                      <td>${fmtDate(t.ts)}</td>
                      <td>${lvlBadge(t.level)}</td>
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
    ` : ""}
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
        <span>Adaptive Trainingseinheit</span>
        ${renderDurationSegmented(state.sessionMinutes)}
      </div>
      <p class="section-sub">Kombiniert fällige 5-Stufen-Vokabeln, deine Grammatik-Lücken, Hören, Aussprache und ganze Satzübersetzungen im ablenkungsfreien Fokus-Modus.</p>
      <div class="row-gap">
        <button class="btn btn-hero" data-action="start-adaptive">${ico("play", 16)} Einheit starten (${state.sessionMinutes} Min.)</button>
        <button class="btn btn-soft" data-action="start-placement">${ico("target", 15)} 3-Min. Einstufungstest</button>
      </div>
    </section>

    <section class="grid-3">
      <div class="mode-tile grad-teal">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon">${ico("clock", 18)}</div>
            <span class="badge badge-primary">${vb.total.due} fällig</span>
          </div>
          <strong>Fällige Wörter (SRS)</strong>
          <p class="small muted mt-8">5-Stufen-Langzeitgedächtnis von 4 Std. bis 3 Wochen.</p>
        </div>
        <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="due" ${vb.total.due === 0 ? "disabled" : ""}>Fällige üben</button>
      </div>

      <div class="mode-tile grad-coral">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon accent">${ico("sparkles", 18)}</div>
            <span class="badge badge-warn">60 / 40</span>
          </div>
          <strong>Optimierter Mix</strong>
          <p class="small muted mt-8">Verbindet frische Vokabeln mit älteren Wiederholungen.</p>
        </div>
        <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="optimized">Mix starten</button>
      </div>

      <div class="mode-tile grad-emerald">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon">${ico("plus", 18)}</div>
            <span class="badge badge-success">Stufe 0</span>
          </div>
          <strong>Neue Wörter</strong>
          <p class="small muted mt-8">Frisch gezogene Pool-Vokabeln erstmals aktiv abrufen.</p>
        </div>
        <button class="btn btn-sm btn-soft btn-block" data-action="start-vocab-mode" data-mode="new">Neue üben</button>
      </div>

      <div class="mode-tile grad-gold">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon accent">${ico("translate", 18)}</div>
            <span class="badge badge-warn">DE → EN · Zählt für 15%</span>
          </div>
          <strong>Ganze Sätze ins Englische</strong>
          <p class="small muted mt-8">Aktive Übersetzung mit Kontraktions-Check &amp; Wort-Diff.</p>
        </div>
        <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="translate_de_en">DE → EN starten</button>
      </div>

      <div class="mode-tile grad-plum">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon info">${ico("volume", 18)}</div>
            <span class="badge badge-info">EN → DE</span>
          </div>
          <strong>Ganze Sätze verstehen</strong>
          <p class="small muted mt-8">Hör- und Leseverständnis ganzer englischer Beispielsätze.</p>
        </div>
        <button class="btn btn-sm btn-primary btn-block" data-action="start-vocab-mode" data-mode="translate_en_de">EN → DE starten</button>
      </div>

      <div class="mode-tile grad-berry">
        <div>
          <div class="row-between mb-8">
            <div class="mode-icon info">${ico("shuffle", 18)}</div>
            <span class="badge badge-info">Blind-Modus</span>
          </div>
          <strong>Grammatik Blind-Mix</strong>
          <p class="small muted mt-8">Gemischte Regeln – das Thema wird erst nach der Antwort enthüllt.</p>
        </div>
        <button class="btn btn-sm btn-soft btn-block" data-action="start-grammar-blind" data-mode="weak">Blind-Mix starten</button>
      </div>
    </section>
  `;
}

function renderActiveSession(ctx) {
  const { session, state, evalData, grammarExtra } = ctx;

  if (session.finished) {
    const okCount = session.results.filter((r) => r.ok).length;
    const total = session.results.length;
    const pct = total ? Math.round((okCount / total) * 100) : 0;
    const totalXp = session.results.reduce((s, r) => s + (r.xpGained || 0), 0);
    const wrongItems = session.results.filter((r) => !r.ok);
    const touchedWords = [];
    const seenW = new Set();
    const weakGramIds = new Map();
    for (const r of session.results) {
      if (r.task.word && !seenW.has(r.task.word.id)) {
        seenW.add(r.task.word.id);
        touchedWords.push(r.task.word);
      }
      if (!r.ok && r.task.topicId) {
        weakGramIds.set(r.task.topicId, r.task.topicTitle || r.task.topicId);
      }
    }

    return `
      <section class="card">
        <div class="card-title">
          <span>Auswertung: ${esc(session.title)}</span>
          <div class="row-gap">
            <span class="xp-pill">${ico("zap", 11)} +${totalXp} XP</span>
            <span class="badge ${pct >= 75 ? "badge-success" : "badge-warn"}">${okCount}/${total} richtig (${pct} %)</span>
          </div>
        </div>
        <p class="muted">Dein 90-Tage-Profil wurde aktualisiert: <strong>Niveau ${esc(evalData.level)} · ${evalData.levelProgressPct} %</strong>.</p>

        ${wrongItems.length ? `
          <div class="card-soft mt-12">
            <strong>Korrekturen &amp; Verbesserungen</strong>
            ${wrongItems.map((w) => `
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13.5px;">
                <div>Deine Antwort: <span class="diff-miss">${esc(w.userAnswer || "(leer)")}</span> → Besser: <span class="diff-ok">${esc(w.expected)}</span></div>
                <div class="small muted">${esc(w.explanation)}</div>
              </div>
            `).join("")}
          </div>
        ` : `<div class="feedback-box ok"><strong>Fehlerfrei!</strong> Alle Aufgaben dieser Einheit sitzen sauber.</div>`}

        ${weakGramIds.size > 0 ? `
          <div class="card-soft mt-12" style="border-color:var(--accent);">
            <strong>Extra-Übungen für Fehler-Themen nachladen:</strong>
            <div class="row-gap mt-8">
              ${Array.from(weakGramIds.entries()).map(([tid, tTitle]) => {
                const avail = (grammarExtra?.[tid] || []).length;
                const loaded = (state.extraGrammar?.[tid] || []).length;
                const remaining = Math.max(0, avail - loaded);
                return remaining > 0
                  ? `<button class="btn btn-xs btn-warn" data-action="load-extra-grammar-topic" data-id="${tid}">${ico("plus", 12)} +${remaining} Extra: ${esc(tTitle)}</button>`
                  : `<button class="btn btn-xs btn-soft" data-action="start-grammar-topic" data-id="${tid}">Nochmal üben: ${esc(tTitle)}</button>`;
              }).join("")}
            </div>
          </div>
        ` : ""}

        ${touchedWords.length ? `
          <div class="mt-12">
            <strong>Geübte Vokabeln (gekonnte direkt archivieren):</strong>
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
                    ? `<button class="btn btn-xs btn-ghost" data-action="unarchive-word" data-id="${w.id}">${ico("undo", 12)} Reaktivieren</button>`
                    : `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}">${ico("archive", 12)} Archiv</button>`}
                </div>`;
              }).join("")}
            </div>
          </div>
        ` : ""}

        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="close-session">Zurück zum Start</button>
          <button class="btn btn-soft" data-action="start-adaptive">${ico("play", 14)} Weitere Einheit</button>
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
  const combo = getCurrentCombo(session.results);
  const keyLetters = ["A", "B", "C", "D"];

  let bodyHtml = "";
  if (task.kind === "vocab_mc") {
    bodyHtml = `
      <div class="row-between">
        <div class="task-word-big">${esc(task.word.en)}</div>
        <button class="btn btn-sm btn-soft" data-action="speak" data-text="${esc(task.word.en)}">${ico("volume", 15)} Anhören</button>
      </div>
      <p class="small muted">Register: ${esc(task.word.register || "neutral")}${task.word.collocation ? ` · Kollokation: <em>${esc(task.word.collocation)}</em>` : ""}</p>
      <div class="grid-2 mt-12">
        ${task.opts.map((o, idx) => {
          let cls = "";
          if (session.answered) {
            if (o === task.ans) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>
            <span class="option-key">${keyLetters[idx] || idx + 1}</span>
            <span>${esc(o)}</span>
          </button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "vocab_listen") {
    bodyHtml = `
      <p class="muted">Höre dir den Satz genau an und tippe auf die passende deutsche Bedeutung:</p>
      <div class="row-gap mt-8 mb-8">
        <button class="btn btn-primary" data-action="speak" data-text="${esc(task.audioText)}">${ico("volume", 16)} Satz abspielen (${state.speechRate}x)</button>
        <button class="btn btn-soft btn-sm" data-action="speak" data-text="${esc(task.word.en)}">Nur Wort</button>
      </div>
      <div class="grid-2 mt-12">
        ${task.opts.map((o, idx) => {
          let cls = "";
          if (session.answered) {
            if (o === task.ans) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>
            <span class="option-key">${keyLetters[idx] || idx + 1}</span>
            <span>${esc(o)}</span>
          </button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "vocab_speak") {
    const canMic = hasSpeechRecognition();
    bodyHtml = `
      <p class="muted">Sprich den englischen Satz laut nach (oder tippe ihn als Fallback):</p>
      <div class="card-soft mt-8">
        <div style="font-family:var(--font-display);font-size:20px;font-weight:700;">${esc(task.targetSentence)}</div>
        <div class="small muted mt-8">Deutsch: ${esc(task.word.exDe || task.word.de)}</div>
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-soft" data-action="speak" data-text="${esc(task.targetSentence)}">${ico("volume", 15)} Vorhören</button>
        ${canMic ? `<button class="btn btn-primary" data-action="start-speech-rec" data-target="session-text-input" ${session.answered ? "disabled" : ""}>${ico("mic", 15)} Nachsprechen</button>` : `<span class="badge badge-warn">Text-Fallback aktiv</span>`}
      </div>
      <div class="row-gap mt-12">
        <input id="session-text-input" class="input" placeholder="Erkanntes Transkript oder Texteingabe…" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  } else if (task.kind === "vocab_cloze" || task.kind === "translate_de_en" || task.kind === "translate_en_de") {
    const isEnDe = task.kind === "translate_en_de";
    bodyHtml = `
      <div class="card-soft mt-8">
        <div class="row-between">
          <div style="font-family:var(--font-display);font-size:18px;font-weight:700;">${esc(task.prompt)}</div>
          ${isEnDe ? `<button class="btn btn-xs btn-soft" data-action="speak" data-text="${esc(task.prompt)}">${ico("volume", 13)} Anhören</button>` : ""}
        </div>
        <div class="small muted mt-8">${esc(task.hint)}</div>
      </div>
      <div class="row-gap mt-12">
        <input id="session-text-input" class="input" placeholder="${isEnDe ? "Deutsche Übersetzung eingeben…" : "Englische Antwort eingeben…"}" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        ${!isEnDe && hasSpeechRecognition() ? `<button class="btn btn-soft" data-action="start-speech-rec" data-target="session-text-input" ${session.answered ? "disabled" : ""}>${ico("mic", 16)}</button>` : ""}
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  } else if (task.kind === "grammar_mc") {
    bodyHtml = `
      ${!task.blind ? `<span class="badge badge-info mb-8">${esc(task.topicTitle)} (${task.level})</span>` : `<span class="badge badge-warn mb-8">${ico("shuffle", 12)} Blind-Modus</span>`}
      <h3 style="margin:8px 0 14px;font-family:var(--font-display);font-size:20px;">${esc(task.q)}</h3>
      <div class="grid-2">
        ${task.opts.map((o, idx) => {
          let cls = "";
          if (session.answered) {
            if (task.ans.includes(o)) cls = "correct";
            else if (res && res.userAnswer === o) cls = "wrong";
          }
          return `<button class="option-btn ${cls}" data-action="answer-session-mc" data-opt="${esc(o)}" ${session.answered ? "disabled" : ""}>
            <span class="option-key">${keyLetters[idx] || idx + 1}</span>
            <span>${esc(o)}</span>
          </button>`;
        }).join("")}
      </div>
    `;
  } else if (task.kind === "grammar_gap") {
    bodyHtml = `
      ${!task.blind ? `<span class="badge badge-info mb-8">${esc(task.topicTitle)} (${task.level})</span>` : `<span class="badge badge-warn mb-8">${ico("shuffle", 12)} Blind-Modus</span>`}
      <h3 style="margin:8px 0 14px;font-family:var(--font-display);font-size:20px;">${esc(task.q)}</h3>
      <div class="row-gap">
        <input id="session-text-input" class="input" placeholder="Fehlende Form eingeben…" ${session.answered ? "disabled" : ""} value="${esc(res ? res.userAnswer : "")}" />
        <button class="btn btn-primary" data-action="submit-session-text" ${session.answered ? "disabled" : ""}>Prüfen</button>
      </div>
    `;
  }

  return `
    <div class="focus-hud">
      <button class="icon-btn" data-action="finish-session-early" title="Einheit beenden" aria-label="Einheit beenden">${ico("x", 17)}</button>
      <div class="hud-progress">
        <div class="hud-meta">
          <span>${esc(session.title)}</span>
          <span>${session.index + 1} / ${session.tasks.length}</span>
        </div>
        <div class="progress-track sm"><div class="progress-fill" style="width:${progressPct}%"></div></div>
      </div>
      ${combo >= 2 ? `<span class="combo-chip">${ico("flame", 12)} ${combo}x</span>` : ""}
      <span class="timer-chip" id="session-timer">${mm}:${ss}</span>
    </div>

    <section class="task-stage">
      <div class="row-between mb-8">
        <span class="badge">${esc(task.reason)}</span>
        ${lvlBadge(task.level)}
      </div>

      ${bodyHtml}

      ${session.answered && res ? `
        <div class="feedback-box ${res.ok ? "ok" : "bad"}">
          <div class="row-between">
            <strong>${res.ok ? `${ico("check", 16)} Treffer! ${res.xpGained ? `(+${res.xpGained} XP)` : ""}` : `${ico("x", 16)} Noch nicht ganz – wir festigen das gleich nochmal`}</strong>
            ${task.word ? `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${task.word.id}">${ico("archive", 12)} Ins Archiv</button>` : ""}
          </div>
          ${res.diffHtml ? `<div class="mt-8">Vergleich: ${res.diffHtml}</div>` : ""}
          <div class="mt-8 small"><strong>Lösung:</strong> ${esc(res.expected)}</div>
          <div class="small muted mt-8">${esc(res.explanation)}</div>
          ${task.blind && task.topicTitle ? `<div class="small mt-8"><strong>Enthülltes Thema:</strong> ${esc(task.topicTitle)} (${task.level})</div>` : ""}
          ${task.word && task.word.ex ? `
            <div class="card-soft mt-8 small">
              <div class="row-between">
                <span><strong>EN:</strong> ${esc(task.word.ex)}</span>
                <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(task.word.ex)}" aria-label="Beispielsatz vorlesen">${ico("volume", 13)}</button>
              </div>
              <div class="muted"><strong>DE:</strong> ${esc(task.word.exDe || task.word.de)}</div>
              ${task.word.hook ? `<div class="mt-8"><em>${esc(task.word.hook)}</em></div>` : ""}
            </div>
          ` : ""}
          <div class="mt-12">
            <button class="btn btn-primary btn-block" data-action="next-session-task" id="btn-next-task">
              ${session.index + 1 < session.tasks.length ? `Weiter (Enter) ${ico("arrowRight", 15)}` : `Auswertung anzeigen ${ico("arrowRight", 15)}`}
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
          <span>Ergebnis: 3-Min.-Einstufungstest</span>
          ${lvlBadge(placement.result.level)}
        </div>
        <p>Du hast <strong>${placement.result.correct} von ${placement.result.total}</strong> Fragen korrekt gelöst (Einstufung: <strong>${esc(placement.result.level)}</strong>). Das Ergebnis fließt für 90 Tage direkt in dein Profil ein.</p>
        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="finish-placement">Zum Start</button>
          <button class="btn btn-soft" data-action="start-placement">Test erneut starten</button>
        </div>
      </section>
    `;
  }

  const q = placement.questions[placement.index];
  const res = placement.lastResult;
  const pct = Math.round((placement.index / placement.questions.length) * 100);
  const keyLetters = ["A", "B", "C", "D"];

  return `
    <div class="focus-hud">
      <button class="icon-btn" data-action="cancel-placement" title="Test abbrechen" aria-label="Abbrechen">${ico("x", 17)}</button>
      <div class="hud-progress">
        <div class="hud-meta">
          <span>3-Min.-Einstufungstest</span>
          <span>${placement.index + 1} / ${placement.questions.length}</span>
        </div>
        <div class="progress-track sm"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
      ${lvlBadge(q.level)}
    </div>

    <section class="task-stage">
      <h3 style="margin:6px 0 14px;font-family:var(--font-display);font-size:20px;">${esc(q.q)}</h3>
      ${q.kind === "mc" ? `
        <div class="grid-2">
          ${q.opts.map((o, idx) => {
            let cls = "";
            if (placement.answered) {
              if (q.ans.includes(o)) cls = "correct";
              else if (res && res.userAnswer === o) cls = "wrong";
            }
            return `<button class="option-btn ${cls}" data-action="answer-placement-mc" data-opt="${esc(o)}" ${placement.answered ? "disabled" : ""}>
              <span class="option-key">${keyLetters[idx] || idx + 1}</span>
              <span>${esc(o)}</span>
            </button>`;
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
          <strong>${res.ok ? `${ico("check", 16)} Korrekt!` : `${ico("x", 16)} Falsch`}</strong>
          <div class="small mt-8"><strong>Lösung:</strong> ${esc(q.ans[0])}</div>
          <div class="small muted mt-8">${esc(q.exp)}</div>
          <div class="mt-12">
            <button class="btn btn-primary btn-block" data-action="next-placement" id="btn-next-placement">
              ${placement.index + 1 < placement.questions.length ? `Weiter (Enter) ${ico("arrowRight", 15)}` : `Ergebnis berechnen ${ico("arrowRight", 15)}`}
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
  const showLevels = ui.vocabLevelsOpen !== false;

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
    <div class="catalog-strip">
      <div>
        <div class="small muted">Aktiver Wortschatz-Pfad</div>
        <strong>${esc(state.activeCatalogName || "FluencyLoop Starter (600 Wörter)")}</strong>
        ${ui.catalogLoadingMsg ? `<div class="small mt-8" style="color:var(--primary);font-weight:700;">${esc(ui.catalogLoadingMsg)}</div>` : ""}
        ${ui.catalogErrorMsg ? `<div class="small mt-8" style="color:var(--danger);">${esc(ui.catalogErrorMsg)}</div>` : ""}
      </div>
      <div class="row-gap">
        ${!state.catalogReplaceBase ? `
          <button class="btn btn-xs btn-primary" data-action="quick-load-online-catalog" data-path="kelly" ${ui.catalogLoadingMsg ? "disabled" : ""}>${ico("globe", 13)} Kelly (~9.000)</button>
          <button class="btn btn-xs btn-primary" data-action="quick-load-online-catalog" data-path="cefrj" ${ui.catalogLoadingMsg ? "disabled" : ""}>${ico("globe", 13)} CEFR-J (~9.500)</button>
          <button class="btn btn-xs btn-soft" data-action="quick-load-online-catalog" data-path="ngsl" ${ui.catalogLoadingMsg ? "disabled" : ""}>NGSL</button>
        ` : ""}
        <button class="btn btn-xs btn-ghost" data-action="open-catalog">${ico("compass", 13)} Pfad</button>
        <button class="btn btn-xs btn-soft" data-action="open-import">${ico("upload", 13)} Import</button>
      </div>
    </div>

    <section class="card">
      <div class="card-title">
        <span>Nachziehen &amp; Stufen-Fortschritt (A1–C2)</span>
        <div class="row-gap">
          <button class="btn btn-xs btn-primary" data-action="pull-all-levels" ${vb.total.openInCatalog === 0 ? "disabled" : ""}>${ico("plus", 12)} Alle offenen (${vb.total.openInCatalog.toLocaleString("de-DE")})</button>
          <button class="btn btn-xs btn-ghost" data-action="toggle-vocab-levels">${showLevels ? `${ico("chevronUp", 13)} Einklappen` : `${ico("chevronDown", 13)} Stufen öffnen`}</button>
        </div>
      </div>

      <div class="row-between small muted mb-8">
        <span>Geladen: <strong>${vb.total.loaded.toLocaleString("de-DE")}</strong> von ${vb.total.catalogCount.toLocaleString("de-DE")} (${vb.total.active.toLocaleString("de-DE")} aktiv · ${vb.total.archived.toLocaleString("de-DE")} Archiv · ${vb.total.due} fällig)</span>
        <span>Gekonnt: <strong>${fmtPct(vb.total.pctMasteredOfLoaded)}</strong> geladen · <strong>${fmtPct(vb.total.pctMasteredOfTarget)}</strong> gesamt</span>
      </div>

      ${showLevels ? `
        <div class="row-gap mb-8">
          <span class="small muted">Zieh-Menge:</span>
          ${[10, 25, 50, 100, 250, 500, 1500, "all"].map((c) => `
            <button class="pill ${String(pullVal) === String(c) ? "active" : ""}" data-action="set-pull-count" data-count="${c}">
              ${c === "all" ? "Alle" : c}
            </button>
          `).join("")}
          <input id="custom-pull-input" class="input input-sm" type="number" min="1" max="50000" style="width:86px;" value="${pullVal === "all" ? "" : pullVal}" placeholder="Zahl" />
        </div>

        <div class="grid-3">
          ${vb.levels.map((r) => `
            <div class="level-card accent-${r.level}">
              <div class="row-between">
                <div class="row-gap">${lvlBadge(r.level)} <strong>Niveau ${r.level}</strong></div>
                <span class="badge">${r.loaded.toLocaleString("de-DE")} / ${r.catalogCount.toLocaleString("de-DE")}</span>
              </div>
              <div class="level-stat-line">
                <span class="muted">Gekonnt: ${r.mastered.toLocaleString("de-DE")} (${fmtPct(r.pctMasteredOfLoaded)})</span>
                <span class="muted">Gesamt: ${fmtPct(r.pctMasteredOfTarget)}</span>
              </div>
              <div class="progress-track sm"><div class="progress-fill success" style="width:${Math.min(100, r.pctMasteredOfLoaded)}%"></div></div>
              <div class="row-gap mt-8">
                <button class="btn btn-xs btn-primary" data-action="pull-level" data-level="${r.level}" data-count="${pullVal}" ${r.openInCatalog === 0 ? "disabled" : ""}>
                  ＋ ${pullVal === "all" ? `Alle (${r.openInCatalog.toLocaleString("de-DE")})` : `${Number(pullVal).toLocaleString("de-DE")} ziehen`}
                </button>
                <button class="btn btn-xs btn-soft" data-action="pull-level" data-level="${r.level}" data-count="all" ${r.openInCatalog === 0 ? "disabled" : ""}>
                  Komplett (${r.openInCatalog.toLocaleString("de-DE")})
                </button>
                ${state.ai?.apiKey ? `<button class="btn btn-xs btn-ghost" data-action="ai-generate-pool" data-level="${r.level}" ${ui.aiGeneratingLevel ? "disabled" : ""}>${ui.aiGeneratingLevel === r.level ? "…" : `${ico("sparkles", 12)} +50`}</button>` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    </section>

    <section class="card">
      <div class="row-between mb-8">
        <div class="segmented">
          <button class="seg-btn ${subtab === "active" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="active">Aktiv (${vb.total.active.toLocaleString("de-DE")})</button>
          <button class="seg-btn ${subtab === "pool" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="pool">Pool (${vb.total.openInCatalog.toLocaleString("de-DE")})</button>
          <button class="seg-btn ${subtab === "archive" ? "active" : ""}" data-action="set-vocab-subtab" data-subtab="archive">Archiv (${vb.total.archived.toLocaleString("de-DE")})</button>
        </div>
        <div class="row-gap">
          <button class="btn btn-xs btn-soft" data-action="start-vocab-mode" data-mode="due" ${vb.total.due === 0 ? "disabled" : ""}>${ico("clock", 13)} Fällige (${vb.total.due})</button>
          <button class="btn btn-xs btn-success" data-action="start-filtered-vocab" ${filtered.length === 0 ? "disabled" : ""}>${ico("play", 12)} Gefilterte (${filtered.length.toLocaleString("de-DE")})</button>
        </div>
      </div>

      <div class="grid-4 mb-8">
        <input id="vocab-search" class="input" placeholder="Suchen (EN, DE, Satz)…" value="${esc(ui.vocabSearch || "")}" />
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
          <option value="due" ${statusFilter === "due" ? "selected" : ""}>Fällig</option>
          <option value="new" ${statusFilter === "new" ? "selected" : ""}>Neu (Stufe 0)</option>
          <option value="mastered" ${statusFilter === "mastered" ? "selected" : ""}>Gekonnt (5/5 / Archiv)</option>
        </select>
      </div>

      ${filtered.length === 0 ? `<p class="muted center-box">Keine Einträge in dieser Ansicht. Ziehe oben neue Wörter aus dem Pool oder passe die Filter an.</p>` : `
        <div class="grid-2">
          ${filtered.slice(0, ui.vocabPageSize || 60).map((w) => {
            const p = state.vocabProgress[w.id];
            return `
              <div class="vocab-card accent-${w.level}">
                <div class="row-between">
                  <div class="row-gap">
                    ${lvlBadge(w.level)}
                    ${w.type === "idiom" ? `<span class="badge badge-warn">Idiom</span>` : ""}
                    ${w.source === "custom" ? `<span class="badge badge-info">Eigene</span>` : ""}
                  </div>
                  <div class="row-gap">
                    <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(w.en)}" aria-label="Vorlesen">${ico("volume", 13)}</button>
                    ${subtab === "pool"
                      ? `<button class="btn btn-xs btn-primary" data-action="activate-word" data-id="${w.id}">${ico("plus", 12)} Lernen</button>
                         <button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}" aria-label="Archivieren">${ico("archive", 12)}</button>`
                      : subtab === "archive"
                      ? `<button class="btn btn-xs btn-soft" data-action="unarchive-word" data-id="${w.id}">${ico("undo", 12)} Reaktivieren</button>`
                      : `<button class="btn btn-xs btn-soft" data-action="archive-word" data-id="${w.id}">${ico("archive", 12)} Archiv</button>`}
                  </div>
                </div>
                <div class="vocab-en">${esc(w.en)}</div>
                <div class="vocab-de">${esc(w.de)}</div>
                ${w.ex ? `<div class="vocab-ex">${esc(w.ex)}</div>` : ""}
                ${w.exDe ? `<div class="vocab-ex-de">${esc(w.exDe)}</div>` : ""}
                ${w.hook ? `<div class="vocab-hook">${esc(w.hook)}</div>` : ""}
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
            <span class="small muted">Zeige ${Math.min(ui.vocabPageSize || 60, filtered.length).toLocaleString("de-DE")} von ${filtered.length.toLocaleString("de-DE")} Treffern</span>
            <div class="row-gap">
              <button class="btn btn-sm btn-soft" data-action="vocab-load-more" data-step="100">＋ 100 weitere</button>
              <button class="btn btn-sm btn-ghost" data-action="vocab-load-more" data-step="all">Alle ${filtered.length.toLocaleString("de-DE")} zeigen</button>
            </div>
          </div>
        ` : ""}
      `}
    </section>
  `;
}

export function renderGrammarView(ctx) {
  const { grammarData, grammarExtra, state, ui, evalData } = ctx;
  const effGrammar = getEffectiveGrammarData(grammarData, state);
  const activeCluster = ui.grammarCluster || "ALL";
  const openTopicId = ui.openGrammarTopic || null;
  const gd = evalData.pillarDetails.grammar;

  // Count how many bundled extra exercises are still available to load
  let remainingExtraTotal = 0;
  let remainingWeakExtra = 0;
  for (const t of effGrammar.topics) {
    const avail = (grammarExtra?.[t.id] || []).length;
    const loaded = t.extraCount || 0;
    const rem = Math.max(0, avail - loaded);
    remainingExtraTotal += rem;
    const st = getGrammarTopicScore(state, t.id);
    if (rem > 0 && (st.wrong > 0 || (st.attempts > 0 && st.pct < 100))) remainingWeakExtra += rem;
  }

  const filteredTopics = effGrammar.topics.filter((t) => activeCluster === "ALL" || t.cluster === activeCluster);

  return `
    <section class="card">
      <div class="card-title">
        <span>Grammatik-Training (${gd.solvedExercises} / ${gd.totalExercises} Übungen gelöst)</span>
        <div class="row-gap">
          <button class="btn btn-sm btn-primary" data-action="start-grammar-blind" data-mode="weak">${ico("target", 14)} Blind-Mix: Schwachstellen</button>
          <button class="btn btn-sm btn-soft" data-action="start-grammar-blind" data-mode="all">${ico("shuffle", 14)} Alle 22 Themen</button>
        </div>
      </div>
      <p class="section-sub">Basis: <strong>${gd.coreExercises}</strong> Übungen + <strong>${gd.extraExercises}</strong> nachgeladene Extra-Übungen. Bei Fehlern kannst du direkt pro Thema weitere Übungen nachladen.</p>
      ${remainingExtraTotal > 0 ? `
        <div class="row-gap">
          ${remainingWeakExtra > 0 ? `<button class="btn btn-xs btn-warn" data-action="load-extra-grammar-weak">${ico("download", 13)} +${remainingWeakExtra} Extra-Übungen für Fehler-Themen laden</button>` : ""}
          <button class="btn btn-xs btn-soft" data-action="load-extra-grammar-all">${ico("download", 13)} Alle ${remainingExtraTotal} offenen Extra-Übungen laden (auf ${gd.totalExercises + remainingExtraTotal})</button>
        </div>
      ` : `<span class="badge badge-success">${ico("check", 12)} Alle 110 Extra-Übungen geladen (${gd.totalExercises} aktiv)</span>`}
    </section>

    <section class="card">
      <div class="card-title"><span>6-Cluster-Matrix (22 Themen)</span></div>
      <div class="pill-group mb-8">
        <button class="pill ${activeCluster === "ALL" ? "active" : ""}" data-action="set-grammar-cluster-filter" data-cluster="ALL">Alle (22)</button>
        ${effGrammar.clusters.map((c) => `
          <button class="pill ${activeCluster === c.id ? "active" : ""}" data-action="set-grammar-cluster-filter" data-cluster="${c.id}">
            ${esc(c.name)}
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
                ${lvlBadge(t.level)}
                <strong>${st.pct} %</strong>
              </div>
              <div style="font-weight:700;font-size:13px;margin-top:5px;">${esc(t.title)}</div>
              <div class="small muted">${t.exercises.length} Übungen · ${st.attempts} Versuche</div>
            </div>
          `;
        }).join("")}
      </div>
    </section>

    ${effGrammar.clusters
      .filter((c) => activeCluster === "ALL" || c.id === activeCluster)
      .map((c) => {
        const topics = effGrammar.topics.filter((t) => t.cluster === c.id);
        return `
          <section class="card">
            <div class="card-title">
              <span>${esc(c.name)} (${topics.length})</span>
              <button class="btn btn-xs btn-soft" data-action="start-grammar-cluster" data-id="${c.id}">${ico("play", 12)} Cluster üben</button>
            </div>
            ${topics.map((t) => {
              const st = getGrammarTopicScore(state, t.id);
              const isOpen = openTopicId === t.id;
              const availExtra = (grammarExtra?.[t.id] || []).length;
              const remainingExtra = Math.max(0, availExtra - (t.extraCount || 0));
              const hadMistakes = st.wrong > 0 || (st.attempts > 0 && st.pct < 100);
              return `
                <div style="border-top:1px solid var(--border);padding:11px 0;">
                  <div class="row-between">
                    <div style="cursor:pointer;flex:1;" data-action="toggle-grammar-topic" data-id="${t.id}">
                      <strong>${isOpen ? ico("chevronUp", 14) : ico("chevronDown", 14)} ${esc(t.title)}</strong>
                      ${lvlBadge(t.level)}
                      <span class="small muted">· ${st.pct} % (${st.correct}✓ / ${st.wrong}✗)</span>
                    </div>
                    <div class="row-gap">
                      ${remainingExtra > 0 ? `<button class="btn btn-xs ${hadMistakes ? "btn-warn" : "btn-soft"}" data-action="load-extra-grammar-topic" data-id="${t.id}" title="Zusätzliche Übungen für dieses Thema laden">${ico("plus", 12)} +${remainingExtra} Extra</button>` : ""}
                      ${state.ai?.apiKey ? `<button class="btn btn-xs btn-ghost" data-action="ai-extra-grammar" data-id="${t.id}" ${ui.aiGrammarTopic ? "disabled" : ""}>${ui.aiGrammarTopic === t.id ? "…" : `${ico("sparkles", 12)} +5 KI`}</button>` : ""}
                      <button class="btn btn-xs btn-primary" data-action="start-grammar-topic" data-id="${t.id}">Üben (${t.exercises.length})</button>
                    </div>
                  </div>
                  <div class="progress-track sm mt-8"><div class="progress-fill ${st.pct >= 80 ? "success" : st.pct >= 45 ? "warn" : ""}" style="width:${st.pct}%"></div></div>
                  ${isOpen ? `
                    <div class="card-soft mt-8 small">
                      <div><strong>Kompakt-Regel:</strong> ${esc(t.rule)}</div>
                      <div class="mt-8" style="color:var(--accent);"><strong>DE→EN Stolperstein:</strong> ${esc(t.pitfall)}</div>
                      ${t.examples.map((ex) => `
                        <div class="mt-8 row-between">
                          <div><strong>${esc(ex.en)}</strong><br/><span class="muted">${esc(ex.de)}</span></div>
                          <button class="btn btn-xs btn-ghost" data-action="speak" data-text="${esc(ex.en)}" aria-label="Beispielsatz anhören">${ico("volume", 13)}</button>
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
  const grads = ["grad-teal", "grad-coral", "grad-plum", "grad-gold", "grad-berry", "grad-emerald"];

  if (dialog && dialog.active) {
    if (dialog.finished && dialog.evaluation) {
      const ev = dialog.evaluation;
      return `
        <section class="card">
          <div class="card-title">
            <span>Konversations-Auswertung: ${esc(ev.title)}</span>
            <span class="badge badge-primary">${Math.round((ev.score / 600) * 100)} % Score</span>
          </div>
          <p class="muted">Beiträge: <strong>${ev.turns}</strong> · Wörter: <strong>${ev.wordsWritten}</strong> · Missions-Wörter: <strong>${ev.missionsHit}/${ev.totalMissions}</strong>. Fließt für 90 Tage in deine Säule „Sprechen &amp; Schreiben (15 %)“ ein.</p>
          <div class="grid-2 mt-12">
            <div class="card-soft">
              <strong>Was gut lief</strong>
              <ul>${ev.strengths.map((s) => `<li class="small">${esc(s)}</li>`).join("")}</ul>
            </div>
            <div class="card-soft">
              <strong>Verbesserungen &amp; nächster Fokus</strong>
              <ul>${ev.improvements.length ? ev.improvements.map((s) => `<li class="small">${esc(s)}</li>`).join("") : `<li class="small">Keine offensichtlichen DE→EN-Fehler entdeckt!</li>`}</ul>
            </div>
          </div>
          <div class="row-gap mt-12">
            <button class="btn btn-primary" data-action="close-dialog">Weitere Szenarien</button>
            <button class="btn btn-soft" data-action="nav" data-tab="dashboard">Zum Start</button>
          </div>
        </section>
      `;
    }

    return `
      <section class="card">
        <div class="row-between mb-8">
          <div class="row-gap">
            <strong>${esc(dialog.scenario.title)}</strong>
            ${lvlBadge(dialog.scenario.level)}
            <span class="badge">${state.ai?.apiKey ? `${ico("sparkles", 12)} KI aktiv` : "Lokal"}</span>
          </div>
          <button class="btn btn-sm btn-success" data-action="finish-dialog">${ico("check", 14)} Auswerten &amp; beenden</button>
        </div>

        <div class="card-soft mb-8 small">
          <strong>Missions-Wörter einbauen:</strong>
          ${dialog.scenario.missions.map((m) => `
            <span class="badge ${dialog.missionsHit.includes(m) ? "badge-success" : ""}">${dialog.missionsHit.includes(m) ? `${ico("check", 11)} ` : ""}${esc(m)}</span>
          `).join(" ")}
        </div>

        <div class="chat-box" id="dialog-chat-box">
          ${dialog.messages.map((m) => `
            <div class="msg ${m.role === "ai" ? "msg-ai" : "msg-user"}">
              <div>${esc(m.text)}</div>
              <div class="msg-meta row-between">
                <span>${fmtTime(m.ts)}</span>
                <button class="btn btn-xs ${m.role === "ai" ? "btn-soft" : "btn-ghost"}" data-action="speak" data-text="${esc(m.text)}" title="Vorlesen" aria-label="Nachricht vorlesen" style="${m.role === "user" ? "color:inherit;border-color:rgba(255,255,255,0.35);" : ""}">
                  ${ico("volume", 13)} ${m.role === "ai" ? "Anhören" : ""}
                </button>
              </div>
              ${m.hints && m.hints.length ? `<div class="small mt-8" style="background:rgba(255,255,255,0.18);padding:5px 8px;border-radius:8px;">${esc(m.hints.join(" "))}</div>` : ""}
            </div>
          `).join("")}
        </div>

        <div class="row-gap mt-12">
          <input id="dialog-input" class="input" placeholder="Antworte auf Englisch (Enter zum Senden)…" ${dialog.loading ? "disabled" : ""} />
          ${hasSpeechRecognition() ? `<button class="btn btn-soft" data-action="dialog-mic" title="Per Spracheingabe antworten" aria-label="Sprechen">${ico("mic", 16)}</button>` : ""}
          <button class="btn btn-primary" data-action="send-dialog" ${dialog.loading ? "disabled" : ""}>${dialog.loading ? "…" : "Senden"}</button>
        </div>
      </section>
    `;
  }

  const recentDialogs = (state.conversations || []).slice().reverse().slice(0, 5);
  return `
    <section class="card">
      <div class="card-title">
        <span>Konversations-Studio (Sprechen &amp; Schreiben · 15 %)</span>
        <span class="badge ${state.ai?.apiKey ? "badge-success" : ""}">${state.ai?.apiKey ? `${ico("sparkles", 12)} BYOK KI bereit` : "Lokal-Modus (API optional)"}</span>
      </div>
      <p class="section-sub">Trainiere echte Alltagssituationen per Text oder Mikrofon. Jede ausgewertete Konversation zählt 90 Tage direkt in deine Säule <strong>Sprechen &amp; Schreiben (15 %)</strong>.</p>
      <div class="grid-2">
        ${scenarios.dialogs.map((sc, i) => `
          <div class="mode-tile ${grads[i % grads.length]}">
            <div>
              <div class="row-between">
                <strong>${esc(sc.title)}</strong>
                ${lvlBadge(sc.level)}
              </div>
              <p class="small muted mt-8">${esc(sc.description)}</p>
              <div class="row-gap mt-8">${sc.missions.map((m) => `<span class="badge">${esc(m)}</span>`).join("")}</div>
            </div>
            <button class="btn btn-sm btn-primary" data-action="start-dialog" data-id="${sc.id}">${ico("play", 13)} Dialog starten</button>
          </div>
        `).join("")}
      </div>
    </section>

    ${recentDialogs.length ? `
      <section class="card">
        <div class="card-title"><span>Letzte Konversations-Bewertungen</span></div>
        <div class="table-wrap">
          <table class="mini-table">
            <thead><tr><th>Datum</th><th>Szenario</th><th>Wertung</th><th>Missions</th><th>90-Tage-Status</th></tr></thead>
            <tbody>
              ${recentDialogs.map((d) => `
                <tr>
                  <td>${fmtDate(d.ts)}</td>
                  <td>${esc(d.title)}</td>
                  <td><strong>${Math.round((d.score / 600) * 100)} %</strong></td>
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
      <div class="card-title"><span>Tagesziel &amp; Feedback</span></div>
      <div class="row-between">
        <div>
          <strong>Tägliches Aufgaben-Ziel</strong>
          <div class="small muted">Wird im Dashboard-Banner als Tagesziel angezeigt.</div>
        </div>
        <div class="row-gap">
          ${[10, 15, 25, 40].map((g) => `<button class="pill ${(state.dailyGoal || 15) === g ? "active" : ""}" data-action="set-daily-goal" data-goal="${g}">${g} / Tag</button>`).join("")}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title"><span>Optionaler KI-Modus (BYOK – lokal im Browser)</span></div>
      <p class="section-sub">Hinterlege optional deinen Gemini- oder OpenAI-API-Key für komplett freie Konversationen, KI-Vokabelnachschub und zusätzliche KI-Grammatikübungen.</p>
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
        <button class="btn btn-primary btn-sm" data-action="save-ai-settings">${ico("save", 14)} KI-Einstellungen speichern</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>Aktiver Wortschatz-Pfad (Open-Source-Katalog)</span>
        <span class="badge badge-primary">${esc(state.activeCatalogName || "FluencyLoop Starter (600 Wörter)")}</span>
      </div>
      <p class="section-sub">Wechsle sauber zwischen Starter (600) und den drei offenen Vollkatalogen: <strong>Kelly Wordlist</strong>, <strong>CEFR-J + Octanove</strong> oder <strong>NGSL / NAWL / BSL</strong>.</p>
      <div class="row-gap">
        <button class="btn btn-sm btn-primary" data-action="open-catalog">${ico("compass", 14)} Wortschatz-Pfad wählen / laden</button>
        ${state.catalogReplaceBase ? `<button class="btn btn-sm btn-ghost" data-action="reset-starter-catalog">${ico("undo", 14)} Zurück zum Starter (600)</button>` : ""}
      </div>
    </section>

    <section class="card">
      <div class="card-title"><span>Referenz-Gesamtwortschatz (je Stufe A1–C2)</span></div>
      <p class="section-sub">Basis für die Prozentberechnung „Vom Gesamtkatalog“ je Stufe.</p>
      <div class="grid-3">
        ${LEVELS.map((l) => `
          <div>
            <label class="small muted">Zielgröße ${l}</label>
            <input id="evp-target-${l}" class="input" type="number" min="1" max="20000" value="${state.evpTargets?.[l] || 600}" />
          </div>
        `).join("")}
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-primary btn-sm" data-action="save-evp-targets">${ico("save", 14)} Zielgrößen speichern</button>
        <button class="btn btn-ghost btn-sm" data-action="reset-evp-targets">Standard wiederherstellen</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>Test- &amp; Backup-Werkzeuge</span>
        <span class="badge badge-success">Speicher: ${esc(getStorageBackendName())}</span>
      </div>
      <div class="row-gap mb-8">
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="4">SRS +4 Std.</button>
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="24">SRS +1 Tag</button>
        <button class="btn btn-sm btn-soft" data-action="time-travel" data-hours="168">SRS +1 Woche</button>
        <button class="btn btn-sm btn-warn" data-action="age-history-91d">Älteste +91 Tage altern</button>
      </div>
      <div class="row-gap">
        <button class="btn btn-sm btn-primary" data-action="export-active-json">${ico("download", 14)} Aktiven Stand (JSON)</button>
        <button class="btn btn-sm btn-ghost" data-action="export-all-json">${ico("download", 14)} Alle Slots (JSON)</button>
        <button class="btn btn-sm btn-soft" data-action="open-slots">${ico("save", 14)} Speicherstand-Manager</button>
      </div>
    </section>
  `;
}

export function renderSlotsModal(ctx) {
  const { container, legacyFound, ui } = ctx;
  const slots = Object.values(container.slots);

  return `
    <div class="row-between mb-8">
      <h3 style="margin:0;font-family:var(--font-display);">Speicherstand-Manager</h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Schließen">${ico("x", 16)}</button>
    </div>
    <p class="small muted">Dein aktiver Stand wird automatisch nach jeder Aktion gespeichert (IndexedDB + LocalStorage). Lade hier bestehende Slots oder alte JSON-Backups aus jeder älteren FluencyLoop-Version.</p>

    ${ui.slotImportStatus ? `<div class="feedback-box ${ui.slotImportError ? "bad" : "ok"} mb-8 small">${esc(ui.slotImportStatus)}</div>` : ""}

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
                  ${s.state ? `Stand: ${fmtDate(s.updatedAt)} ${fmtTime(s.updatedAt)} · ${vocabCount.toLocaleString("de-DE")} Wörter · ${ansCount} Antworten` : "Noch leer"}
                </div>
              </div>
              <div class="row-gap">
                <button class="btn btn-xs btn-primary" data-action="slot-save" data-id="${s.id}">${ico("save", 12)} Speichern</button>
                <button class="btn btn-xs btn-soft" data-action="slot-load" data-id="${s.id}" ${!s.state || isActive ? "disabled" : ""}>Laden</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-export" data-id="${s.id}" ${!s.state ? "disabled" : ""} aria-label="Exportieren">${ico("download", 12)}</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-rename" data-id="${s.id}" aria-label="Umbenennen">${ico("edit", 12)}</button>
                <button class="btn btn-xs btn-ghost" data-action="slot-delete" data-id="${s.id}" aria-label="Löschen">${ico("trash", 12)}</button>
              </div>
            </div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="card-soft mt-12" style="border-color:var(--primary);">
      <strong>Alte JSON-Datei / Backup laden (alle FluencyLoop-Versionen)</strong>
      <div class="small muted mt-8">Funktioniert für einzelne Stände, <code>alle-slots.json</code> und ältere Single-File-Exports. Keine Dateifilter-Sperre auf Android – wähle einfach deine <code>.json</code>-Datei aus Downloads.</div>
      <div class="row-gap mt-8">
        <select id="import-slot-target" class="select" style="width:auto;">
          ${slots.map((s) => `<option value="${s.id}" ${s.id === container.activeSlotId ? "selected" : ""}>Ziel: ${esc(s.name)}</option>`).join("")}
        </select>
        <input id="slot-json-file" type="file" class="input" style="width:auto;flex:1;" />
      </div>
      <div class="row-gap mt-8 small">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="slot-import-activate" checked />
          <span>Nach Import sofort aktivieren</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="slot-import-all" />
          <span>Alle Slots übernehmen (bei <code>alle-slots.json</code>)</span>
        </label>
      </div>
      <div class="row-gap mt-8">
        <button class="btn btn-sm btn-primary" data-action="slot-import-json">${ico("upload", 14)} Datei jetzt laden &amp; migrieren</button>
      </div>

      <details class="mt-12">
        <summary class="small" style="cursor:pointer;font-weight:700;color:var(--primary);">Alternative: JSON-Inhalt direkt einfügen (falls Dateiauswahl am Handy klemmt)</summary>
        <textarea id="slot-json-paste" class="textarea mt-8" placeholder='Füge hier den kopierten Inhalt deiner alten .json-Datei ein…'></textarea>
        <button class="btn btn-xs btn-soft mt-8" data-action="slot-import-paste">${ico("check", 13)} Eingefügtes JSON laden</button>
      </details>
    </div>

    <div class="card-soft mt-12">
      <strong>Neuen benannten Slot anlegen (Kopie des aktuellen Stands)</strong>
      <div class="row-gap mt-8">
        <input id="new-slot-name" class="input" placeholder="z. B. Vor B2-Test Dezember" />
        <button class="btn btn-sm btn-primary" data-action="slot-create">Anlegen</button>
      </div>
    </div>

    ${legacyFound && legacyFound.length ? `
      <div class="card-soft mt-12" style="border-color:var(--info);">
        <strong>Ältere lokale Browser-Stände gefunden:</strong>
        <div class="row-gap mt-8">
          ${legacyFound.map((l) => `<button class="btn btn-xs btn-soft" data-action="slot-migrate-legacy" data-key="${esc(l.key)}">Migrieren: ${esc(l.key)}</button>`).join("")}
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
      <h3 style="margin:0;font-family:var(--font-display);">Eigene Vokabeln &amp; Dateien importieren</h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Schließen">${ico("x", 16)}</button>
    </div>

    <div class="segmented mb-8">
      <button class="seg-btn ${tab === "single" ? "active" : ""}" data-action="set-import-tab" data-tab="single">Einzelne Vokabel</button>
      <button class="seg-btn ${tab === "bulk" ? "active" : ""}" data-action="set-import-tab" data-tab="bulk">Datei (CSV/TSV/TXT/JSON) &amp; Liste</button>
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
          <button class="btn btn-xs btn-soft" data-action="import-single-template">Satz-Vorlage</button>
        </div>
        <input id="imp-ex" class="input mt-8" placeholder="z. B. A modular codebase is far more resilient." />
      </div>
      <div class="grid-2 mt-8">
        <div><label class="small muted">Deutsche Satzübersetzung (optional)</label><input id="imp-exde" class="input" placeholder="Eine modulare Codebasis ist viel widerstandsfähiger." /></div>
        <div><label class="small muted">Gedächtnisanker / Merkhilfe (optional)</label><input id="imp-hook" class="input" placeholder="Wie deutsch 'Resilienz'" /></div>
      </div>
      <div class="row-gap mt-12">
        <button class="btn btn-primary" data-action="import-single-submit">${ico("check", 15)} Speichern &amp; aktivieren</button>
      </div>
    ` : `
      <div class="row-between mb-8">
        <div class="segmented">
          <button class="seg-btn ${dest === "pool" ? "active" : ""}" data-action="set-import-dest" data-dest="pool">Groß-Import / Pool (Satz optional)</button>
          <button class="seg-btn ${dest === "active" ? "active" : ""}" data-action="set-import-dest" data-dest="active">Kuratiert (Satz Pflicht)</button>
        </div>
        <button class="btn btn-xs btn-soft" data-action="download-sample-csv">${ico("download", 13)} Beispiel-CSV</button>
      </div>
      <div class="row-between mb-8 small">
        <label class="row-gap">
          <span class="muted">Standard-Niveau:</span>
          <select id="bulk-default-level" class="select" style="width:auto;padding:5px 9px;">
            ${LEVELS.map((l) => `<option value="${l}" ${defaultLvl === l ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </label>
        ${dest === "pool" ? `
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="bulk-auto-activate" ${autoActivate ? "checked" : ""} />
            <span>Sofort ins aktive Training laden</span>
          </label>
        ` : ""}
      </div>

      <div id="import-dropzone" class="dropzone">
        <strong>Datei hier ablegen oder auswählen</strong> (.csv, .tsv, .txt, .json)
        <div class="mt-8"><input id="bulk-file-input" type="file" /></div>
      </div>

      <div class="mt-8">
        <label class="small muted">Oder direkt einfügen (Spalten: <code>en;de;level;type;ex;exDe;hook</code>):</label>
        <textarea id="bulk-textarea" class="textarea" placeholder="reliable;zuverlässig;B1;word;A modular setup is reliable.;Ein modularer Aufbau ist zuverlässig.;"></textarea>
        <div class="row-gap mt-8">
          <button class="btn btn-sm btn-soft" data-action="parse-bulk-text">Vorschau erstellen</button>
        </div>
      </div>

      ${rows.length ? `
        <div class="card-soft mt-12">
          <div class="row-between mb-8">
            <div>
              <strong>Vorschau: ${rows.length.toLocaleString("de-DE")} Zeilen · Bereit: ${readyCount.toLocaleString("de-DE")}${dest === "active" && missingCount > 0 ? ` · ${missingCount} ohne Satz` : ""}</strong>
              ${levelCounts.length ? `<div class="small muted mt-8">${levelCounts.map((x) => `${x.l}: <strong>${x.n}</strong>`).join(" · ")}</div>` : ""}
            </div>
            ${missingCount > 0 ? `<button class="btn btn-xs btn-warn" data-action="toggle-import-only-missing">${onlyMissing ? "Alle zeigen" : `Nur fehlende Sätze (${missingCount})`}</button>` : ""}
          </div>
          <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${visibleRows.slice(0, 80).map((r) => {
              const needsEx = dest === "active" && r.selected && !r.ex.trim();
              return `
                <div style="border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface);">
                  <div class="row-between small">
                    <label style="display:flex;align-items:center;gap:6px;">
                      <input type="checkbox" class="imp-row-check" data-temp-id="${r.tempId}" ${r.selected ? "checked" : ""} />
                      <strong>${esc(r.en)}</strong> – ${esc(r.de)} ${lvlBadge(r.level)}
                      ${r.isDup ? `<span class="badge badge-warn">Duplikat</span>` : ""}
                    </label>
                  </div>
                  <input class="input input-sm imp-row-ex mt-8 ${needsEx ? "input-missing" : ""}" style="width:100%;" data-temp-id="${r.tempId}" value="${esc(r.ex)}" placeholder="${needsEx ? "Englischen Beispielsatz ergänzen…" : "Englischer Beispielsatz (optional im Pool)"}" />
                </div>
              `;
            }).join("")}
          </div>
          <div class="row-gap mt-12">
            <button class="btn btn-primary" data-action="commit-bulk-import" ${readyCount === 0 ? "disabled" : ""}>${ico("check", 15)} ${readyCount.toLocaleString("de-DE")} Vokabeln importieren</button>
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
      <h3 style="margin:0;font-family:var(--font-display);">Wortschatz-Pfad wählen &amp; Open-Source laden</h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Schließen">${ico("x", 16)}</button>
    </div>

    <div class="card-soft mb-8">
      <div class="row-between">
        <div>
          <span class="small muted">Aktuell aktiv:</span>
          <strong>${esc(state.activeCatalogName || "FluencyLoop Starter (600 Wörter)")}</strong>
        </div>
        ${state.catalogReplaceBase ? `<button class="btn btn-xs btn-ghost" data-action="reset-starter-catalog">${ico("undo", 12)} Zurück zu Starter</button>` : `<span class="badge badge-success">Standard (100/Stufe)</span>`}
      </div>
      ${state.catalogReplaceBase && missingDeCount > 0 ? `
        <div class="row-between mt-8 small">
          <span style="color:var(--accent);">${missingDeCount.toLocaleString("de-DE")} Wörter noch ohne DE-Übersetzung.</span>
          <div class="row-gap">
            <button class="btn btn-xs btn-primary" data-action="enrich-online-dict" ${loadingMsg ? "disabled" : ""}>${ico("globe", 12)} Online EN–DE</button>
            <label class="btn btn-xs btn-soft" style="cursor:pointer;">
              ${ico("upload", 12)} Datei
              <input id="enrich-dict-file" type="file" style="display:none;" />
            </label>
          </div>
        </div>
      ` : ""}
    </div>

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
        <strong>Option A: 1-Klick Online-Download (${esc(pathInfo.shortName)})</strong>
        <span class="badge badge-success">Inkl. EN–DE</span>
      </div>
      <div class="small muted mt-8">Lädt die offene Wortliste direkt von GitHub/CDN samt deutscher Übersetzungen – alle CEFR-Zielgrößen werden exakt gesetzt.</div>
      ${loadingMsg ? `<div class="small mt-8" style="color:var(--primary);font-weight:700;">${esc(loadingMsg)}</div>` : ""}
      ${errorMsg ? `<div class="small mt-8" style="color:var(--danger);">${esc(errorMsg)}</div>` : ""}
      <div class="row-gap mt-8">
        <button class="btn btn-primary" data-action="load-online-catalog" data-path="${selPath}" ${loadingMsg ? "disabled" : ""}>
          ${loadingMsg ? "Lädt…" : `${ico("globe", 15)} ${esc(pathInfo.shortName)} jetzt online laden`}
        </button>
      </div>
    </div>

    <details class="card-soft mt-12">
      <summary style="cursor:pointer;font-weight:700;font-size:13.5px;">Option B: Eigene Datei(en) manuell hochladen (CSV / TSV / JSON / FreeDict)</summary>
      <div class="mt-8">
        <div class="small muted">${esc(pathInfo.expectedHint)}</div>
        ${sources.length ? `
          <div class="small muted mt-8">Direkt-Links:
            ${sources.map((s) => `<a href="${esc(s.urls[0])}" target="_blank" rel="noopener" style="color:var(--primary);margin-right:8px;">${esc(s.name)}</a>`).join("")}
          </div>
        ` : ""}
        <div class="mt-8">
          <label class="small muted">Katalog-Datei(en):</label>
          <input id="catalog-main-files" type="file" multiple class="input mt-8" />
        </div>
        <div class="mt-12">
          <label class="small muted">Optionales EN–DE-Wörterbuch (FreeDict <code>.tei</code>, Wiktionary <code>.jsonl</code>, dict.cc, <code>en;de</code>-CSV):</label>
          <div class="row-gap mt-8">
            <input id="catalog-dict-file" type="file" class="input" style="flex:1;" />
            ${dictCount > 0 ? `<span class="badge badge-success">${dictCount.toLocaleString("de-DE")} Einträge</span>` : ""}
          </div>
        </div>
      </div>
    </details>

    ${selPath === "ngsl" ? `
      <div class="card-soft mt-12">
        <strong>Frequenz-Mapping für NGSL → CEFR (häufigste = A1, seltenste = C2)</strong>
        <div class="grid-3 mt-8">
          <div><label class="small muted">A1 bis Rang</label><input id="ngsl-a1" class="input input-sm" style="width:100%;" type="number" value="${bands.a1Max}" /></div>
          <div><label class="small muted">A2 bis Rang</label><input id="ngsl-a2" class="input input-sm" style="width:100%;" type="number" value="${bands.a2Max}" /></div>
          <div><label class="small muted">B1 bis Rang</label><input id="ngsl-b1" class="input input-sm" style="width:100%;" type="number" value="${bands.b1Max}" /></div>
          <div><label class="small muted">B2 bis Rang</label><input id="ngsl-b2" class="input input-sm" style="width:100%;" type="number" value="${bands.b2Max}" /></div>
          <div><label class="small muted">C1 bis Rang (darüber C2)</label><input id="ngsl-c1" class="input input-sm" style="width:100%;" type="number" value="${bands.c1Max}" /></div>
          <div style="display:flex;align-items:flex-end;"><button class="btn btn-xs btn-soft btn-block" data-action="reparse-catalog-preview">Neu berechnen</button></div>
        </div>
      </div>
    ` : ""}

    ${preview ? `
      <div class="card-soft mt-12" style="border-color:var(--success);background:var(--success-soft);">
        <div class="row-between">
          <strong>Vorschau bereit: ${preview.stats.total.toLocaleString("de-DE")} eindeutige Wörter</strong>
          <span class="badge badge-success">DE übersetzt: ${preview.stats.translatedCount.toLocaleString("de-DE")} (${Math.round((preview.stats.translatedCount / Math.max(1, preview.stats.total)) * 100)} %)</span>
        </div>
        <div class="grid-3 mt-8 small">
          ${LEVELS.map((l) => `<div class="card-soft" style="padding:7px 9px;background:var(--surface);"><strong>${l}:</strong> ${(preview.stats.perLevel[l] || 0).toLocaleString("de-DE")} Wörter</div>`).join("")}
        </div>
        <label class="row-gap mt-12 small" style="cursor:pointer;">
          <input type="checkbox" id="catalog-carry-over" ${carryOver ? "checked" : ""} />
          <span>Lernfortschritt übereinstimmender englischer Wörter mitnehmen</span>
        </label>
        <div class="small muted mt-8">Vor dem Umschalten wird automatisch ein Backup-Slot deines aktuellen Stands angelegt.</div>
        <div class="row-gap mt-12">
          <button class="btn btn-primary" data-action="activate-catalog-path">${ico("check", 15)} Pfad „${esc(pathInfo.shortName)}“ aktivieren</button>
        </div>
      </div>
    ` : ""}
  `;
}
