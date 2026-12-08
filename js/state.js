const STORAGE_KEY = "extensible_kick_tiktok_state_v2";
const CHANNEL_NAME = "extensible_kick_tiktok_sync";

const DEFAULT_STATE = {
  remainingSeconds: 3600, // 01:00:00 inicial
  addedSeconds: 0,        // Tiempo añadido acumulado (desbloquea los retos)
  running: false,
  conversions: {
    kickSub: 1200,        // 1 Sub Kick = 20 minutos (1200 seg)
    kickCoin: 2,          // 1 KICK = 2 segundos
    tiktokCoin: 1         // 1 moneda TikTok = 1 segundo
  },
  challenges: [
    { id: "c-1", title: "Ruleta de Castigos", goalMinutes: 30, unlocked: false },
    { id: "c-2", title: "Jugando con Subs", goalMinutes: 60, unlocked: false },
    { id: "c-3", title: "Cambio de Juego / Especial", goalMinutes: 120, unlocked: false },
    { id: "c-4", title: "24 Horas Despierto", goalMinutes: 240, unlocked: false }
  ],
  kickDonors: [],         // { id, user, amount }
  tiktokDonors: [],       // { id, user, amount }
  messages: [],
  history: [],
  kickChannel: "",
  tiktokWsUrl: "ws://localhost:21213/",
  useStreamerBot: false,
  chatFilter: "all"
};

const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      conversions: {
        ...DEFAULT_STATE.conversions,
        ...(parsed.conversions || {})
      },
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : structuredClone(DEFAULT_STATE.challenges),
      kickDonors: Array.isArray(parsed.kickDonors) ? parsed.kickDonors : [],
      tiktokDonors: Array.isArray(parsed.tiktokDonors) ? parsed.tiktokDonors : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch (e) {
    return structuredClone(DEFAULT_STATE);
  }
}

let appState = loadState();

// Desbloquea retos automáticamente cuando el tiempo añadido alcanza la meta en minutos
function evaluateChallenges() {
  const addedMinutes = appState.addedSeconds / 60;
  appState.challenges.forEach((ch) => {
    if (addedMinutes >= Number(ch.goalMinutes)) {
      ch.unlocked = true;
    }
  });
}

function saveState(broadcast = true) {
  evaluateChallenges();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch (e) {}
  if (broadcast && syncChannel) {
    syncChannel.postMessage({ type: "STATE_UPDATE", state: appState });
  }
}

function formatHMS(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

function parseHMSToSeconds(hmsStr) {
  const parts = String(hmsStr || "").trim().split(":").map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 3) {
    return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  if (parts.length === 2) {
    return Math.max(0, parts[0] * 60 + parts[1]);
  }
  if (parts.length === 1) {
    return Math.max(0, parts[0] * 60);
  }
  return null;
}

function registerDonor(platform, user, amount) {
  const cleanUser = (user || "").trim();
  const val = Number(amount) || 0;
  if (!cleanUser || val <= 0) return;

  const list = platform === "tiktok" ? appState.tiktokDonors : appState.kickDonors;
  const existing = list.find((d) => d.user.toLowerCase() === cleanUser.toLowerCase());
  if (existing) {
    existing.amount += val;
  } else {
    list.push({
      id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user: cleanUser,
      amount: val
    });
  }
  list.sort((a, b) => b.amount - a.amount);
}

function addTime(secondsToAdd, reasonLabel = "Ajuste manual", platform = "system") {
  const delta = Number(secondsToAdd) || 0;
  if (delta === 0) return;

  appState.remainingSeconds = Math.max(0, appState.remainingSeconds + delta);
  if (delta > 0) {
    appState.addedSeconds += delta;
  }

  const sign = delta > 0 ? "+" : "";
  appState.history.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    platform,
    label: reasonLabel,
    deltaText: `${sign}${delta}s`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  });
  appState.history = appState.history.slice(0, 60);

  saveState(true);
}

function pushChatMessage({ platform, user, role = "", text }) {
  if (!text || !text.trim()) return;
  appState.messages.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    platform: platform === "tiktok" ? "tiktok" : "kick",
    user: (user || "Espectador").trim(),
    role: (role || "").trim(),
    text: text.trim(),
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  });
  appState.messages = appState.messages.slice(-80);
  saveState(true);
}
