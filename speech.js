export function speakText(text, rate = 1.0, lang = "en-US") {
  if (!("speechSynthesis" in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text || ""));
    u.lang = lang;
    u.rate = Number(rate) || 1.0;
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (match) u.voice = match;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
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
