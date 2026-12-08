let tiktokSocket = null;
let streamerBotSocket = null;

function setStatusBadge(elId, isOnline) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = isOnline ? "ONLINE" : "OFFLINE";
  el.classList.toggle("online", isOnline);
  el.classList.toggle("offline", !isOnline);
}

// Conexión a TikFinity WebSocket (ws://localhost:21213/)
function connectTikTok(wsUrl) {
  if (tiktokSocket) {
    tiktokSocket.close();
    tiktokSocket = null;
  }

  const url = (wsUrl || "").trim();
  if (!url) return;
  appState.tiktokWsUrl = url;
  saveState(true);

  try {
    tiktokSocket = new WebSocket(url);

    tiktokSocket.onopen = () => setStatusBadge("tiktok-status", true);
    tiktokSocket.onclose = () => setStatusBadge("tiktok-status", false);
    tiktokSocket.onerror = () => setStatusBadge("tiktok-status", false);

    tiktokSocket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const evtName = payload.event || payload.type || "";
        const data = payload.data || payload;

        if (evtName === "chat") {
          pushChatMessage({
            platform: "tiktok",
            user: data.uniqueId || data.nickname || "TikTokUser",
            role: data.isModerator ? "MOD" : "",
            text: data.comment || data.message || ""
          });
        } else if (evtName === "gift") {
          const donorName = data.uniqueId || data.nickname || "TikTokUser";
          const coins = Number(data.diamondCount || data.coins || data.repeatCount || 1);
          const secs = coins * Number(appState.conversions.tiktokCoin || 1);
          registerDonor("tiktok", donorName, coins);
          addTime(secs, `${donorName} envió ${coins} monedas TT`, "tiktok");
        }
      } catch (err) {}
    };
  } catch (err) {
    setStatusBadge("tiktok-status", false);
  }
}

// Puente local / Streamer.bot para Kick (ws://localhost:8080)
function connectStreamerBotBridge(enabled) {
  appState.useStreamerBot = Boolean(enabled);
  saveState(true);

  if (streamerBotSocket) {
    streamerBotSocket.close();
    streamerBotSocket = null;
  }

  if (!enabled) {
    setStatusBadge("kick-status", Boolean(appState.kickChannel));
    return;
  }

  try {
    streamerBotSocket = new WebSocket("ws://localhost:8080/");
    streamerBotSocket.onopen = () => setStatusBadge("kick-status", true);
    streamerBotSocket.onclose = () => setStatusBadge("kick-status", Boolean(appState.kickChannel));
    streamerBotSocket.onerror = () => setStatusBadge("kick-status", Boolean(appState.kickChannel));

    streamerBotSocket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const kind = data.type || data.event || "";
        const donorName = data.user || "ViewerKick";

        if (kind === "kick_sub") {
          const count = Number(data.count || 1);
          registerDonor("kick", donorName, count);
          addTime(count * Number(appState.conversions.kickSub || 1200), `${donorName} Sub en Kick (x${count})`, "kick");
        } else if (kind === "kick_kicks") {
          const kicks = Number(data.amount || data.kicks || 1);
          registerDonor("kick", donorName, kicks);
          addTime(kicks * Number(appState.conversions.kickCoin || 2), `${donorName} envió ${kicks} KICKs`, "kick");
        } else if (kind === "kick_chat") {
          pushChatMessage({
            platform: "kick",
            user: donorName,
            role: data.role || "",
            text: data.message || ""
          });
        }
      } catch (e) {}
    };
  } catch (e) {
    setStatusBadge("kick-status", false);
  }
}

function connectKickChannel(channelName) {
  const clean = (channelName || "").trim();
  appState.kickChannel = clean;
  saveState(true);
  setStatusBadge("kick-status", Boolean(clean) || appState.useStreamerBot);
}
