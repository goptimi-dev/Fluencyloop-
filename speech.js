let cachedVoices = [];
let activeUtterances = [];
let speakSeqId = 0;
let activeBtnEl = null;
let audioCtx = null;

function refreshVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  try {
    const v = window.speechSynthesis.getVoices();
    if (v && v.length) cachedVoices = v;
  } catch { /* ignore */ }
  return cachedVoices;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
  } catch {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }
}

function pickBestVoice(lang = "en-US") {
  const voices = refreshVoices();
  if (!voices.length) return null;
  const target = String(lang || "en-US").toLowerCase();
  const prefix = target.slice(0, 2);
  // Prefer local/offline-safe voices first so Android Chrome never silently stalls on remote voices
  const exactLocal = voices.find((v) => v.localService && v.lang && v.lang.toLowerCase() === target);
  if (exactLocal) return exactLocal;
  const prefixLocal = voices.find((v) => v.localService && v.lang && v.lang.toLowerCase().startsWith(prefix));
  if (prefixLocal) return prefixLocal;
  const exactAny = voices.find((v) => v.lang && v.lang.toLowerCase() === target);
  if (exactAny) return exactAny;
  return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix)) || null;
}

function splitIntoChunks(text, maxLen = 140) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  // Split at sentence punctuation so long Dialog messages never hit Chromium's 15-second TTS cutoff
  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const chunks = [];
  let buf = "";
  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if ((buf + " " + part).trim().length <= maxLen) {
      buf = (buf + " " + part).trim();
    } else {
      if (buf) chunks.push(buf);
      if (part.length <= maxLen) {
        buf = part;
      } else {
        // Hard-split very long clause by words
        const words = part.split(" ");
        let wBuf = "";
        for (const w of words) {
          if ((wBuf + " " + w).trim().length <= maxLen) wBuf = (wBuf + " " + w).trim();
          else { if (wBuf) chunks.push(wBuf); wBuf = w; }
        }
        buf = wBuf;
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

function clearActiveBtn() {
  if (activeBtnEl) {
    activeBtnEl.classList.remove("is-speaking");
    activeBtnEl = null;
  }
}

export function stopSpeaking() {
  speakSeqId++;
  activeUtterances = [];
  clearActiveBtn();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
}

export function speakText(text, rate = 1.0, lang = "en-US", opts = {}) {
  const clean = String(text || "").trim();
  if (!clean) return false;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (opts.onError) opts.onError("Vorlesen (Web Speech) wird in diesem Browser leider nicht unterstützt.");
    return false;
  }

  const synth = window.speechSynthesis;
  const seq = ++speakSeqId;
  clearActiveBtn();
  if (opts.btnEl) {
    activeBtnEl = opts.btnEl;
    activeBtnEl.classList.add("is-speaking");
  }

  const chunks = splitIntoChunks(clean, 140);
  const voice = pickBestVoice(lang);
  const clampedRate = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));

  const runQueue = () => {
    if (seq !== speakSeqId) return;
    try { if (synth.paused) synth.resume(); } catch { /* ignore */ }
    activeUtterances = [];

    let idx = 0;
    const speakNext = () => {
      if (seq !== speakSeqId) return;
      if (idx >= chunks.length) {
        activeUtterances = [];
        clearActiveBtn();
        if (opts.onEnd) opts.onEnd();
        return;
      }
      const u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.lang = voice && voice.lang ? voice.lang : lang;
      u.rate = clampedRate;
      u.pitch = 1.0;
      u.volume = 1.0;
      if (voice) u.voice = voice;

      u.onstart = () => {
        if (idx === 1 && opts.onStart) opts.onStart();
      };
      u.onend = () => {
        if (seq !== speakSeqId) return;
        speakNext();
      };
      u.onerror = (ev) => {
        if (seq !== speakSeqId) return;
        const errCode = ev && ev.error ? ev.error : "";
        if (errCode === "interrupted" || errCode === "canceled") {
          clearActiveBtn();
          return;
        }
        // Retry once WITHOUT forced voice in case Android choked on a specific voice engine
        if (voice && !u.__retried) {
          const fallbackU = new SpeechSynthesisUtterance(u.text);
          fallbackU.__retried = true;
          fallbackU.lang = lang;
          fallbackU.rate = clampedRate;
          fallbackU.onend = () => { if (seq === speakSeqId) speakNext(); };
          fallbackU.onerror = () => {
            clearActiveBtn();
            if (opts.onError) opts.onError("Vorlesen blockiert – prüfe Medienlautstärke & Android-Sprachausgabe (TTS).");
          };
          activeUtterances.push(fallbackU);
          try { synth.speak(fallbackU); return; } catch { /* fall through */ }
        }
        clearActiveBtn();
        if (opts.onError) opts.onError("Sprachausgabe nicht verfügbar (" + (errCode || "TTS-Fehler") + ").");
      };

      // Retain strong reference so Chrome/Android GC never kills utterance mid-sentence
      activeUtterances.push(u);
      try {
        synth.speak(u);
      } catch (err) {
        clearActiveBtn();
        if (opts.onError) opts.onError("Vorlesen fehlgeschlagen: " + (err?.message || String(err)));
      }
    };

    speakNext();
  };

  // Critical Android Chrome fix: NEVER call cancel() blindly right before speak() without a short gap
  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
      setTimeout(runQueue, 60);
    } else {
      runQueue();
    }
    return true;
  } catch (err) {
    clearActiveBtn();
    if (opts.onError) opts.onError("Vorlesen fehlgeschlagen: " + (err?.message || String(err)));
    return false;
  }
}

export function hasSpeechRecognition() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startRecognition({ lang = "en-US", onResult, onError, onEnd }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (onError) onError("Spracherkennung wird in diesem Browser nicht unterstützt – bitte Texteingabe nutzen.");
    return null;
  }
  stopSpeaking();
  try {
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      if (onResult) onResult(transcript);
    };
    rec.onerror = (ev) => {
      if (onError) onError("Mikrofon-Hinweis: " + (ev.error || "nicht verfügbar"));
    };
    rec.onend = () => {
      if (onEnd) onEnd();
    };
    rec.start();
    return rec;
  } catch (err) {
    if (onError) onError("Konnte Spracherkennung nicht starten: " + err.message);
    return null;
  }
}

// ===== SUBTLE WEB AUDIO ARCADE SOUND EFFECTS (zero external files) =====
function getAudioCtx() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") {
    try { audioCtx.resume(); } catch { /* ignore */ }
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, type = "sine", peakGain = 0.08) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(kind = "tap", combo = 1, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (kind === "tap") {
      playTone(ctx, 520, 0, 0.045, "triangle", 0.035);
    } else if (kind === "ok") {
      const boost = Math.min(combo, 6) * 28;
      playTone(ctx, 523.25 + boost, 0, 0.11, "triangle", 0.075);
      playTone(ctx, 659.25 + boost, 0.075, 0.16, "triangle", 0.085);
    } else if (kind === "combo") {
      playTone(ctx, 587.33, 0, 0.09, "triangle", 0.08);
      playTone(ctx, 783.99, 0.07, 0.09, "triangle", 0.085);
      playTone(ctx, 1046.5, 0.14, 0.22, "sine", 0.09);
    } else if (kind === "wrong") {
      playTone(ctx, 240, 0, 0.12, "sawtooth", 0.045);
      playTone(ctx, 195, 0.09, 0.18, "triangle", 0.055);
    } else if (kind === "finish") {
      playTone(ctx, 523.25, 0, 0.12, "triangle", 0.08);
      playTone(ctx, 659.25, 0.09, 0.12, "triangle", 0.08);
      playTone(ctx, 783.99, 0.18, 0.14, "triangle", 0.085);
      playTone(ctx, 1046.5, 0.28, 0.28, "sine", 0.095);
    }
  } catch { /* silent fallback */ }
}
