let tiktokSocket = null;
let kickPusherSocket = null;
let streamerBotSocket = null;

function setStatusBadge(elId, isOnline) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = isOnline ? "ONLINE" : "OFFLINE";
  el.classList.toggle("online", isOnline);
  el.classList.toggle("offline", !isOnline);
}

// =========================================================
// 1. TIKTOK LIVE (VÍA TIKFINITY LOCAL WS)
// =========================================================
function connectTikTok(wsUrl) {
  if (tiktokSocket) {
    try { tiktokSocket.close(); } catch (e) {}
    tiktokSocket = null;
  }

  const url = (wsUrl || "ws://localhost:21213/").trim();
  appState.tiktokWsUrl = url;
  saveState(true);

  try {
    tiktokSocket = new WebSocket(url);

    tiktokSocket.onopen = () => {
      setStatusBadge("tiktok-status", true);
      pushChatMessage({
        platform: "tiktok",
        user: "Sistema",
        role: "INFO",
        text: `TikTok conectado (${url})`
      });
      if (typeof renderDashboard === "function") renderDashboard();
    };

    tiktokSocket.onclose = () => {
      setStatusBadge("tiktok-status", false);
    };

    tiktokSocket.onerror = () => {
      setStatusBadge("tiktok-status", false);
    };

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
          if (typeof renderDashboard === "function") renderDashboard();
        } else if (evtName === "gift") {
          const donorName = data.uniqueId || data.nickname || "TikTokUser";
          const coins = Number(data.diamondCount || data.coins || data.repeatCount || 1);
          const secs = coins * Number(appState.conversions.tiktokCoin || 1);
          registerDonor("tiktok", donorName, coins);
          addTime(secs, `${donorName} envió ${coins} monedas TT`, "tiktok");
          if (typeof renderDashboard === "function") renderDashboard();
        }
      } catch (err) {}
    };
  } catch (err) {
    setStatusBadge("tiktok-status", false);
  }
}

// =========================================================
// 2. KICK LIVE (CHAT POR CHATROOM ID O NOMBRE DE CANAL)
// =========================================================
async function resolveKickChatroomId(input) {
  const clean = String(input || "").trim().replace(/^@/, "");
  if (!clean) return null;
  if (/^\d+$/.test(clean)) return clean;

  const endpoints = [
    `https://kick.com/api/v2/channels/${encodeURIComponent(clean)}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://kick.com/api/v2/channels/${clean}`)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(`https://kick.com/api/v2/channels/${clean}`)}` ];  for (const url of endpoints) { try { const res = await fetch(url, { cache: "no-store" }); if (!res.ok) continue; const text = await res.text(); const json = JSON.parse(text); const id = json?.chatroom?.id \vert{}\vert{} json?.chatroom_id \vert{}\vert{} json?.id; if (id) return String(id); } catch (e) {} } return null; }  function openKickPusher(chatroomId) { if (kickPusherSocket) { try { kickPusherSocket.close(); } catch (e) {} kickPusherSocket = null; }  const pusherUrl = "wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=8.4.0-rc2&flash=false";  kickPusherSocket = new WebSocket(pusherUrl);  kickPusherSocket.onopen = () => { setStatusBadge("kick-status", true); kickPusherSocket.send( JSON.stringify({ event: "pusher:subscribe", data: { auth: "", channel: `chatrooms.${chatroomId}.v2` }
      })
    );
    pushChatMessage({
      platform: "kick",
      user: "Sistema",
      role: "INFO",
      text: `Kick conectado al chatroom #${chatroomId}`
    });
    if (typeof renderDashboard === "function") renderDashboard();
  };

  kickPusherSocket.onclose = () => {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
  };

  kickPusherSocket.onerror = () => {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
  };

  kickPusherSocket.onmessage = (event) => {
    try {
      const packet = JSON.parse(event.data);
      if (packet.event === "App\\Events\\ChatMessageEvent") {
        const msgData = typeof packet.data === "string" ? JSON.parse(packet.data) : packet.data;
        const sender = msgData?.sender || {};
        const badges = sender?.identity?.badges || [];
        let role = "";
        if (badges.some((b) => b.type === "broadcaster")) role = "STREAMER";
        else if (badges.some((b) => b.type === "moderator")) role = "MOD";
        else if (badges.some((b) => b.type === "subscriber")) role = "SUB";

        pushChatMessage({
          platform: "kick",
          user: sender.username || "KickUser",
          role,
          text: msgData.content || ""
        });
        if (typeof renderDashboard === "function") renderDashboard();
      }
    } catch (e) {}
  };
}

async function connectKickChannel(channelOrId) {
  const clean = (channelOrId || "").trim();
  appState.kickChannel = clean;
  saveState(true);

  if (kickPusherSocket) {
    try { kickPusherSocket.close(); } catch (e) {}
    kickPusherSocket = null;
  }

  if (!clean) {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
    return;
  }

  const chatroomId = await resolveKickChatroomId(clean);
  if (!chatroomId) {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
    pushChatMessage({
      platform: "kick",
      user: "Sistema",
      role: "AVISO",
      text: "Kick bloqueó el nombre de canal. Escribe el número de Chatroom ID (solo dígitos) y pulsa Conectar."
    });
    if (typeof renderDashboard === "function") renderDashboard();
    return;
  }

  openKickPusher(chatroomId);
}

// =========================================================
// 3. PUENTE LOCAL OPCIONAL (STREAMER.BOT -> ws://localhost:8080/)
// =========================================================
function connectStreamerBotBridge(enabled) {
  appState.useStreamerBot = Boolean(enabled);
  saveState(true);

  if (streamerBotSocket) {
    try { streamerBotSocket.close(); } catch (e) {}
    streamerBotSocket = null;
  }

  if (!enabled) {
    setStatusBadge("kick-status", Boolean(kickPusherSocket && kickPusherSocket.readyState === 1));
    return;
  }

  try {
    streamerBotSocket = new WebSocket("ws://localhost:8080/");
    streamerBotSocket.onopen = () => setStatusBadge("kick-status", true);
    streamerBotSocket.onclose = () =>
      setStatusBadge("kick-status", Boolean(kickPusherSocket && kickPusherSocket.readyState === 1));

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
        if (typeof renderDashboard === "function") renderDashboard();
      } catch (e) {}
    };
  } catch (e) {}
}
