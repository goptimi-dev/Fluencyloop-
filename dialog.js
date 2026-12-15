import { normalizeText, clamp } from "./utils.js?v=3";
import { updateStreak } from "./scoring.js?v=3";

export function startDialogState(scenario, state) {
  return {
    active: true,
    finished: false,
    scenario,
    turnIndex: 0,
    missionsHit: [],
    messages: [
      { role: "ai", text: scenario.opening, ts: Date.now() }
    ],
    evaluation: null,
    loading: false
  };
}

function detectMissions(text, missions, alreadyHit) {
  const norm = normalizeText(text);
  const hits = new Set(alreadyHit);
  for (const m of missions) {
    if (norm.includes(normalizeText(m))) hits.add(m);
  }
  return Array.from(hits);
}

function localFeedbackHint(text) {
  const hints = [];
  const lower = text.toLowerCase();
  if (/\bi am agree\b/.test(lower)) hints.push("Tipp: 'I agree' (ohne 'am').");
  if (/\bexplain me\b/.test(lower)) hints.push("Tipp: 'explain it to me' (mit 'to').");
  if (/\bsince \d+ (day|week|month|year)/.test(lower)) hints.push("Tipp: Bei Zeitdauer 'for' statt 'since' nutzen.");
  if (/\bdespite of\b/.test(lower)) hints.push("Tipp: 'despite' steht immer ohne 'of'.");
  if (/\binform(ation)?s\b|\badvices\b/.test(lower)) hints.push("Tipp: 'information' und 'advice' sind unzählbar (kein Plural-s).");
  if (/\bmustn't\b/.test(lower) && /optional|need/.test(lower)) hints.push("Tipp: 'nicht müssen' = 'don't have to' (mustn't = verboten).");
  return hints;
}

async function callBYOK(aiConfig, systemPrompt, historyMessages) {
  if (!aiConfig || !aiConfig.apiKey) return null;
  const key = aiConfig.apiKey.trim();
  if (!key) return null;

  if (aiConfig.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: aiConfig.model || "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          ...historyMessages.map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text }))
        ],
        temperature: 0.7
      })
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  }

  // Gemini REST API
  const model = aiConfig.model || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const contents = historyMessages.map((m) => ({
    role: m.role === "ai" ? "model" : "user",
    parts: [{ text: m.text }]
  }));
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents
    })
  });
  if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

export async function sendDialogMessage(dialog, state, userText) {
  const clean = String(userText || "").trim();
  if (!clean) return null;

  const hints = localFeedbackHint(clean);
  dialog.messages.push({ role: "user", text: clean, hints, ts: Date.now() });
  dialog.missionsHit = detectMissions(clean, dialog.scenario.missions, dialog.missionsHit);

  let aiReply = null;
  if (state.ai && state.ai.apiKey) {
    try {
      const sys = `You are a friendly, natural English conversation partner for a German learner. Scenario: "${dialog.scenario.title}" (${dialog.scenario.description}). Target CEFR: ${dialog.scenario.level}. Keep replies concise (2-3 sentences), ask one engaging follow-up question, and gently model natural phrasing.`;
      aiReply = await callBYOK(state.ai, sys, dialog.messages.slice(-10));
    } catch (err) {
      aiReply = null;
    }
  }

  if (!aiReply) {
    const turns = dialog.scenario.turns || [];
    if (dialog.turnIndex < turns.length) {
      aiReply = turns[dialog.turnIndex];
    } else {
      aiReply = "Thanks for sharing that! You can add another thought or click '📊 Konversation auswerten & beenden' whenever you're ready for your detailed feedback.";
    }
  }

  dialog.turnIndex++;
  dialog.messages.push({ role: "ai", text: aiReply, ts: Date.now() });
  return aiReply;
}

export function evaluateAndFinishDialog(dialog, state) {
  const userMsgs = dialog.messages.filter((m) => m.role === "user");
  const allText = userMsgs.map((m) => m.text).join(" ");
  const tokens = normalizeText(allText).split(" ").filter(Boolean);
  const uniqueTokens = new Set(tokens);
  const avgLen = userMsgs.length > 0 ? tokens.length / userMsgs.length : 0;
  const lexicalDiversity = tokens.length > 0 ? uniqueTokens.size / tokens.length : 0;
  const longWords = Array.from(uniqueTokens).filter((w) => w.length >= 7).length;
  const missionRatio = dialog.scenario.missions.length > 0
    ? dialog.missionsHit.length / dialog.scenario.missions.length
    : 0;
  const grammarHints = userMsgs.flatMap((m) => m.hints || []);

  // Honest 0..600 conversation score
  const lengthPts = clamp((avgLen / 18) * 180, 0, 180);
  const varietyPts = clamp(lexicalDiversity * 140 + Math.min(longWords, 12) * 8, 0, 180);
  const missionPts = Math.round(missionRatio * 140);
  const fluencyBonus = clamp(userMsgs.length * 25, 0, 100);
  const penalty = grammarHints.length * 35;

  const score = userMsgs.length === 0 ? 0 : clamp(Math.round(lengthPts + varietyPts + missionPts + fluencyBonus - penalty), 40, 560);

  const strengths = [];
  if (userMsgs.length >= 3) strengths.push(`${userMsgs.length} aktive Gesprächsbeiträge formuliert.`);
  if (dialog.missionsHit.length > 0) strengths.push(`Missions-Wörter eingebaut: ${dialog.missionsHit.join(", ")}.`);
  if (longWords >= 4) strengths.push(`Differenzierte Wortwahl (${longWords} anspruchsvollere Wörter).`);
  if (strengths.length === 0) strengths.push("Guter Einstieg – längere eigene Sätze erhöhen die Aussagekraft.");

  const improvements = [...grammarHints];
  const missingMissions = dialog.scenario.missions.filter((m) => !dialog.missionsHit.includes(m));
  if (missingMissions.length > 0) {
    improvements.push(`Noch nicht genutzte Ziel-Wörter: ${missingMissions.join(", ")}.`);
  }
  if (avgLen < 8 && userMsgs.length > 0) {
    improvements.push("Versuche, Antworten mit Begründungen (because, although, however) auf 10–15 Wörter auszubauen.");
  }

  const record = {
    ts: Date.now(),
    scenarioId: dialog.scenario.id,
    title: dialog.scenario.title,
    level: dialog.scenario.level,
    score,
    turns: userMsgs.length,
    wordsWritten: tokens.length,
    missionsHit: dialog.missionsHit.length,
    totalMissions: dialog.scenario.missions.length,
    strengths,
    improvements
  };

  if (userMsgs.length > 0) {
    updateStreak(state);
    state.conversations.push(record);
    if (state.conversations.length > 50) state.conversations = state.conversations.slice(-50);
  }

  dialog.finished = true;
  dialog.evaluation = record;
  return record;
}
