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
// 1. TIKTOK LIVE (VÍA TIKFINITY DESKTOP WS)
// =========================================================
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

// =========================================================
// 2. KICK LIVE (CHAT EN TIEMPO REAL POR CANAL O CHATROOM ID)
// =========================================================
async function resolveKickChatroomId(input) {
  const clean = String(input || "").trim().replace(/^@/, "");
  if (!clean) return null;
  if (/^\d+$/.test(clean)) return clean;

  const endpoints = [
    `https://kick.com/api/v2/channels/${encodeURIComponent(clean)}`,
    `https://corsproxy.io/?${encodeURIComponent(`https://kick.com/api/v2/channels/${clean}`)}`
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = await res.json();
      const id = json?.chatroom?.id;
      if (id) return String(id);
    } catch (e) {}
  }
  return null;
}

async function connectKickChannel(channelOrId) {
  const clean = (channelOrId || "").trim();
  appState.kickChannel = clean;
  saveState(true);

  if (kickPusherSocket) {
    kickPusherSocket.close();
    kickPusherSocket = null;
  }

  if (!clean) {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
    return;
  }

  const chatroomId = await resolveKickChatroomId(clean);
  if (!chatroomId) {
    alert("No se pudo obtener el Chatroom ID automáticamente. Escribe el número de Chatroom ID de Kick.");
    setStatusBadge("kick-status", false);
    return;
  }

  const pusherUrl =
    "wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=8.4.0-rc2&flash=false";

  kickPusherSocket = new WebSocket(pusherUrl);

  kickPusherSocket.onopen = () => {
    setStatusBadge("kick-status", true);
    kickPusherSocket.send(
      JSON.stringify({
        event: "pusher:subscribe",
        data: { auth: "", channel: `chatrooms.${chatroomId}.v2` }
      })
    );
  };

  kickPusherSocket.onclose = () => {
    setStatusBadge("kick-status", Boolean(appState.useStreamerBot));
  };

  kickPusherSocket.onerror = () => {
    setStatusBadge("kick-status", false);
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
      }
    } catch (e) {}
  };
}

// =========================================================
// 3. PUENTE LOCAL OPCIONAL PARA SUBS / KICKS (STREAMER.BOT)
// =========================================================
function connectStreamerBotBridge(enabled) {
  appState.useStreamerBot = Boolean(enabled);
  saveState(true);

  if (streamerBotSocket) {
    streamerBotSocket.close();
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
      } catch (e) {}
    };
  } catch (e) {}
}
