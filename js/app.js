const params = new URLSearchParams(window.location.search);
const obsMode = (params.get("obs") || "").toLowerCase(); // "reloj" | "retos" | "chat" | "donadores" | ""

function buildObsUrl(mode) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?obs=${encodeURIComponent(mode)}&transparent=1`;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderObsOverlay() {
  document.body.classList.add("obs-mode");
  document.getElementById("dashboard-root").classList.add("hidden");
  const root = document.getElementById("obs-overlay-root");
  root.classList.remove("hidden");

  if (obsMode === "reloj") {
    root.innerHTML = `
      <div class="obs-frame-cyan obs-timer-box">
        <div class="obs-timer-label">EXTENSIBLE KICK + TIKTOK</div>
        <div class="obs-timer-digits">${formatHMS(appState.remainingSeconds)}</div>
      </div>
    `;
    return;
  }

  if (obsMode === "retos") {
    const addedMins = Math.floor(appState.addedSeconds / 60);
    const rowsHtml = appState.challenges
      .map((ch) => {
        const icon = ch.unlocked ? "🔓" : "🔒";
        return `
          <div class="obs-challenge-row ${ch.unlocked ? "done" : ""}">
            <span class="obs-challenge-title">${icon} ${escapeHtml(ch.title)}</span>
            <span class="obs-challenge-goal">${ch.goalMinutes} MIN</span>
          </div>
        `;
      })
      .join("");

    root.innerHTML = `
      <div class="obs-frame-cyan obs-challenges-box">
        <div class="obs-challenges-head">
          <h3>RETOS EXTENSIBLE</h3>
          <span class="obs-added-pill">+${addedMins} min añadidos</span>
        </div>
        <div>${rowsHtml}</div>
      </div>
    `;
    return;
  }

  if (obsMode === "chat") {
    const visibleMsgs = appState.messages.slice(-14);
    const listHtml = visibleMsgs.length
      ? visibleMsgs
          .map((m) => {
            const tag = m.platform === "tiktok" ? "♪ TIKTOK" : "K KICK";
            return `
              <div class="chat-msg platform-${m.platform}">
                <div class="msg-header">
                  <span class="plat-tag ${m.platform}">${tag}</span>
                  <span class="msg-user">${escapeHtml(m.user)}</span>
                  ${m.role ? `<span class="msg-role">${escapeHtml(m.role)}</span>` : ""}
                </div>
                <div class="msg-text">${escapeHtml(m.text)}</div>
              </div>
            `;
          })
          .join("")
      : `<div class="empty-state">Esperando mensajes...</div>`;

    root.innerHTML = `
      <div class="obs-frame-purple obs-chat-box">
        <div class="obs-chat-head">
          <h3>CHAT UNIFICADO • KICK + TIKTOK</h3>
        </div>
        <div class="obs-chat-list">${listHtml}</div>
      </div>
    `;
    return;
  }

  if (obsMode === "donadores") {
    const renderCol = (title, list, suffix) => {
      const items = list.slice(0, 5);
      return `
        <div>
          <div class="obs-challenges-head"><h3>${title}</h3></div>
          ${
            items.length
              ? items
                  .map(
                    (d, i) => `
                  <div class="obs-challenge-row">
                    <span class="obs-challenge-title">#${i + 1} ${escapeHtml(d.user)}</span>
                    <span class="obs-challenge-goal">${d.amount} ${suffix}</span>
                  </div>
                `
                  )
                  .join("")
              : `<div class="empty-state">Sin donadores aún</div>`
          }
        </div>
      `;
    };

    root.innerHTML = `
      <div class="obs-frame-cyan obs-donors-grid">
        ${renderCol("TOP KICK", appState.kickDonors, "pts")}
        ${renderCol("TOP TIKTOK", appState.tiktokDonors, "mon")}
      </div>
    `;
  }
}

function renderDonorsList(containerId, list, platform, unitLabel) {
  const el = document.getElementById(containerId);
  if (!list.length) {
    el.innerHTML = `<div class="empty-state">Sin donadores registrados aún.</div>`;
    return;
  }
  el.innerHTML = list
    .map(
      (d, idx) => `
      <div class="donor-item">
        <div class="donor-left">
          <span class="donor-rank">#${idx + 1}</span>
          <strong>${escapeHtml(d.user)}</strong>
        </div>
        <div class="donor-right">
          <span class="donor-amount">${d.amount} ${unitLabel}</span>
          <button type="button" class="btn-small" title="Editar" onclick="editDonor('${platform}', '${d.id}')">✏️</button>
          <button type="button" class="btn-small" title="Eliminar" onclick="deleteDonor('${platform}', '${d.id}')">✕</button>
        </div>
      </div>
    `
    )
    .join("");
}

function renderDashboard() {
  document.getElementById("timer-display").textContent = formatHMS(appState.remainingSeconds);

  const badge = document.getElementById("timer-status-badge");
  badge.textContent = appState.running ? "EN CURSO" : "PAUSADO";
  badge.className = `badge ${appState.running ? "badge-running" : "badge-paused"}`;

  const addMins = Math.floor(appState.addedSeconds / 60);
  const addSecs = appState.addedSeconds % 60;
  document.getElementById("timer-added-badge").textContent = `TIEMPO AÑADIDO: +${addMins}m ${addSecs}s`;

  const c = appState.conversions;
  document.getElementById("conversion-summary").innerHTML =
    `1 Sub Kick = <strong>+${Math.round(c.kickSub / 60)}m (${c.kickSub}s)</strong> · 1 KICK = <strong>+${c.kickCoin}s</strong> · 1 Moneda TikTok = <strong>+${c.tiktokCoin}s</strong>`;

  document.getElementById("btn-toggle-timer").textContent = appState.running
    ? "⏸ Pausar Reloj"
    : "▶ Iniciar / Reanudar Reloj";

  // Retos (bloqueados hasta llegar al tiempo añadido, editables desde la web)
  const addedMinutes = appState.addedSeconds / 60;
  const challengesEl = document.getElementById("challenges-list");
  challengesEl.innerHTML = appState.challenges
    .map((ch, idx) => {
      const progressPct = Math.min(100, Math.round((addedMinutes / Math.max(1, ch.goalMinutes)) * 100));
      return `
        <div class="challenge-item ${ch.unlocked ? "unlocked" : ""}">
          <div class="challenge-meta">
            <span class="challenge-goal">${ch.unlocked ? "🔓" : "🔒"} ${ch.goalMinutes}m</span>
            <div>
              <strong>${escapeHtml(ch.title)}</strong>
              <div class="helper-text">${ch.unlocked ? "DESBLOQUEADO" : `Bloqueado · ${Math.floor(addedMinutes)}/${ch.goalMinutes}m (${progressPct}%)`}</div>
            </div>
          </div>
          <div class="challenge-actions">
            <button type="button" class="btn-small" title="Bloquear/Desbloquear" onclick="toggleChallengeLock('${ch.id}')">${ch.unlocked ? "🔒" : "🔓"}</button>
            <button type="button" class="btn-small" title="Editar reto" onclick="editChallenge('${ch.id}')">✏️</button>
            <button type="button" class="btn-small" onclick="moveChallenge(${idx}, -1)">↑</button>
            <button type="button" class="btn-small" onclick="moveChallenge(${idx}, 1)">↓</button>
            <button type="button" class="btn-small" onclick="deleteChallenge('${ch.id}')">✕</button>
          </div>
        </div>
      `;
    })
    .join("");

  // Listas de donadores Kick y TikTok
  renderDonorsList("kick-donors-list", appState.kickDonors, "kick", "pts");
  renderDonorsList("tt-donors-list", appState.tiktokDonors, "tiktok", "mon");

  // Chat unificado editable
  const filtered = appState.messages.filter((m) =>
    appState.chatFilter === "all" ? true : m.platform === appState.chatFilter
  );
  const chatEl = document.getElementById("chat-messages");
  if (!filtered.length) {
    chatEl.innerHTML = `<div class="empty-state">Esperando mensajes de Kick y TikTok...</div>`;
  } else {
    chatEl.innerHTML = filtered
      .map((m) => {
        const badgeText = m.platform === "tiktok" ? "♪ TIKTOK" : "K KICK";
        return `
          <div class="chat-msg platform-${m.platform}">
            <div class="msg-header">
              <span class="plat-tag ${m.platform}">${badgeText}</span>
              <span class="msg-user">${escapeHtml(m.user)}</span>
              ${m.role ? `<span class="msg-role">${escapeHtml(m.role)}</span>` : ""}
              <div class="msg-actions">
                <button type="button" class="btn-small" title="Editar mensaje" onclick="editChatMessage('${m.id}')">✏️</button>
                <button type="button" class="btn-small" title="Borrar mensaje" onclick="deleteChatMessage('${m.id}')">✕</button>
              </div>
            </div>
            <div class="msg-text">${escapeHtml(m.text)}</div>
          </div>
        `;
      })
      .join("");
    chatEl.scrollTop = chatEl.scrollHeight;
  }

  // Historial
  const histEl = document.getElementById("history-list");
  if (!appState.history.length) {
    histEl.innerHTML = `<div class="empty-state">Sin actividad registrada aún.</div>`;
  } else {
    histEl.innerHTML = appState.history
      .map(
        (h) => `
        <div class="history-item">
          <span>${escapeHtml(h.label)} <small style="color:var(--text-muted)">(${h.time})</small></span>
          <strong style="color:var(--cyan)">${escapeHtml(h.deltaText)}</strong>
        </div>
      `
      )
      .join("");
  }
}

function renderAll() {
  if (obsMode) {
    renderObsOverlay();
  } else {
    renderDashboard();
  }
}

// --- ACCIONES DE EDICIÓN DE RETOS ---
window.editChallenge = function (id) {
  const ch = appState.challenges.find((c) => c.id === id);
  if (!ch) return;
  const newTitle = prompt("Nuevo nombre del reto:", ch.title);
  if (newTitle === null) return;
  const newGoal = prompt("Minutos añadidos para desbloquear:", ch.goalMinutes);
  if (newGoal === null) return;

  if (newTitle.trim()) ch.title = newTitle.trim();
  const parsedGoal = Number(newGoal);
  if (!Number.isNaN(parsedGoal) && parsedGoal >= 1) {
    ch.goalMinutes = Math.floor(parsedGoal);
    ch.unlocked = appState.addedSeconds / 60 >= ch.goalMinutes;
  }
  saveState(true);
  renderDashboard();
};

window.toggleChallengeLock = function (id) {
  const ch = appState.challenges.find((c) => c.id === id);
  if (!ch) return;
  ch.unlocked = !ch.unlocked;
  saveState(true);
  renderDashboard();
};

window.moveChallenge = function (index, dir) {
  const target = index + dir;
  if (target < 0 || target >= appState.challenges.length) return;
  const copy = [...appState.challenges];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  appState.challenges = copy;
  saveState(true);
  renderDashboard();
};

window.deleteChallenge = function (id) {
  appState.challenges = appState.challenges.filter((c) => c.id !== id);
  saveState(true);
  renderDashboard();
};

// --- ACCIONES DE EDICIÓN DE DONADORES ---
window.editDonor = function (platform, id) {
  const list = platform === "tiktok" ? appState.tiktokDonors : appState.kickDonors;
  const item = list.find((d) => d.id === id);
  if (!item) return;

  const newUser = prompt("Nombre del donador:", item.user);
  if (newUser === null) return;
  const newAmount = prompt("Cantidad:", item.amount);
  if (newAmount === null) return;

  if (newUser.trim()) item.user = newUser.trim();
  const val = Number(newAmount);
  if (!Number.isNaN(val) && val >= 0) item.amount = val;

  list.sort((a, b) => b.amount - a.amount);
  saveState(true);
  renderDashboard();
};

window.deleteDonor = function (platform, id) {
  if (platform === "tiktok") {
    appState.tiktokDonors = appState.tiktokDonors.filter((d) => d.id !== id);
  } else {
    appState.kickDonors = appState.kickDonors.filter((d) => d.id !== id);
  }
  saveState(true);
  renderDashboard();
};

// --- ACCIONES DE EDICIÓN DE CHAT ---
window.editChatMessage = function (id) {
  const msg = appState.messages.find((m) => m.id === id);
  if (!msg) return;
  const newUser = prompt("Editar usuario:", msg.user);
  if (newUser === null) return;
  const newText = prompt("Editar mensaje:", msg.text);
  if (newText === null) return;

  if (newUser.trim()) msg.user = newUser.trim();
  if (newText.trim()) msg.text = newText.trim();
  saveState(true);
  renderDashboard();
};

window.deleteChatMessage = function (id) {
  appState.messages = appState.messages.filter((m) => m.id !== id);
  saveState(true);
  renderDashboard();
};

function setupEvents() {
  if (obsMode) return;

  const relojUrl = buildObsUrl("reloj");
  const retosUrl = buildObsUrl("retos");
  const chatUrl = buildObsUrl("chat");
  const donorsUrl = buildObsUrl("donadores");

  document.getElementById("url-reloj-input").value = relojUrl;
  document.getElementById("url-retos-input").value = retosUrl;
  document.getElementById("url-chat-input").value = chatUrl;
  document.getElementById("url-donors-input").value = donorsUrl;

  document.getElementById("btn-copy-reloj").addEventListener("click", () => copyText(relojUrl, "URL Reloj OBS copiada"));
  document.getElementById("btn-copy-retos").addEventListener("click", () => copyText(retosUrl, "URL Retos OBS copiada"));
  document.getElementById("btn-copy-chat").addEventListener("click", () => copyText(chatUrl, "URL Chat OBS copiada"));
  document.getElementById("btn-copy-donors").addEventListener("click", () => copyText(donorsUrl, "URL Donadores OBS copiada"));

  document.getElementById("btn-toggle-urls").addEventListener("click", () => {
    document.getElementById("obs-urls-box").classList.toggle("hidden");
  });

  // Reloj y edición de tiempo
  document.getElementById("btn-toggle-timer").addEventListener("click", () => {
    appState.running = !appState.running;
    saveState(true);
    renderDashboard();
  });

  document.getElementById("btn-reset-timer").addEventListener("click", () => {
    appState.running = false;
    appState.remainingSeconds = 3600;
    appState.addedSeconds = 0;
    appState.challenges.forEach((c) => (c.unlocked = false));
    saveState(true);
    renderDashboard();
  });

  document.querySelectorAll("[data-adjust]").forEach((btn) => {
    btn.addEventListener("click", () => {
      addTime(Number(btn.dataset.adjust), "Ajuste rápido", "system");
      renderDashboard();
    });
  });

  document.getElementById("btn-set-exact-hms").addEventListener("click", () => {
    const parsed = parseHMSToSeconds(document.getElementById("exact-hms-input").value);
    if (parsed !== null) {
      appState.remainingSeconds = parsed;
      saveState(true);
      renderDashboard();
    }
  });

  document.getElementById("btn-set-added-min").addEventListener("click", () => {
    const mins = Number(document.getElementById("exact-added-min-input").value);
    if (!Number.isNaN(mins) && mins >= 0) {
      appState.addedSeconds = Math.floor(mins * 60);
      appState.challenges.forEach((ch) => {
        ch.unlocked = mins >= Number(ch.goalMinutes);
      });
      saveState(true);
      renderDashboard();
    }
  });

  document.getElementById("btn-relock-all").addEventListener("click", () => {
    appState.challenges.forEach((ch) => (ch.unlocked = false));
    saveState(true);
    renderDashboard();
  });

  // Conversiones
  const convSub = document.getElementById("conv-kick-sub");
  const convKick = document.getElementById("conv-kick-coin");
  const convTt = document.getElementById("conv-tt-coin");
  convSub.value = appState.conversions.kickSub;
  convKick.value = appState.conversions.kickCoin;
  convTt.value = appState.conversions.tiktokCoin;

  function updateConversions() {
    appState.conversions.kickSub = Math.max(1, Number(convSub.value) || 1200);
    appState.conversions.kickCoin = Math.max(0.1, Number(convKick.value) || 2);
    appState.conversions.tiktokCoin = Math.max(0.1, Number(convTt.value) || 1);
    saveState(true);
    renderDashboard();
  }

  convSub.addEventListener("change", updateConversions);
  convKick.addEventListener("change", updateConversions);
  convTt.addEventListener("change", updateConversions);

  // Kick y TikTok
  document.getElementById("kick-channel-input").value = appState.kickChannel || "";
  document.getElementById("kick-streamerbot-check").checked = Boolean(appState.useStreamerBot);
  document.getElementById("tiktok-ws-input").value = appState.tiktokWsUrl || "ws://localhost:21213/";

  document.getElementById("btn-kick-connect").addEventListener("click", () => {
    connectKickChannel(document.getElementById("kick-channel-input").value);
  });

  document.getElementById("kick-streamerbot-check").addEventListener("change", (e) => {
    connectStreamerBotBridge(e.target.checked);
  });

  document.getElementById("btn-tiktok-connect").addEventListener("click", () => {
    connectTikTok(document.getElementById("tiktok-ws-input").value);
  });

  // Simulaciones (también suman a donadores)
  document.getElementById("btn-sim-kick-sub").addEventListener("click", () => {
    const secs = Number(appState.conversions.kickSub || 1200);
    registerDonor("kick", "SuscriptorKick", 1);
    addTime(secs, "+1 Sub Kick", "kick");
    renderDashboard();
  });

  document.getElementById("btn-sim-kick-100").addEventListener("click", () => {
    const secs = 100 * Number(appState.conversions.kickCoin || 2);
    registerDonor("kick", "DonadorKick", 100);
    addTime(secs, "+100 KICKs", "kick");
    renderDashboard();
  });

  document.getElementById("btn-sim-kick-chat").addEventListener("click", () => {
    pushChatMessage({ platform: "kick", user: "ViewerKick", role: "SUB", text: "¡Vamos con todo en Kick!" });
    renderDashboard();
  });

  document.getElementById("btn-sim-tt-100").addEventListener("click", () => {
    const secs = 100 * Number(appState.conversions.tiktokCoin || 1);
    registerDonor("tiktok", "DonadorTikTok", 100);
    addTime(secs, "+100 Monedas TikTok", "tiktok");
    renderDashboard();
  });

  document.getElementById("btn-sim-tt-500").addEventListener("click", () => {
    const secs = 500 * Number(appState.conversions.tiktokCoin || 1);
    registerDonor("tiktok", "VIPTikTok", 500);
    addTime(secs, "+500 Monedas TikTok", "tiktok");
    renderDashboard();
  });

  document.getElementById("btn-sim-tt-chat").addEventListener("click", () => {
    pushChatMessage({ platform: "tiktok", user: "FanTikTok", role: "", text: "¡Saludos desde TikTok LIVE!" });
    renderDashboard();
  });

  // Agregar donadores manualmente
  document.getElementById("kick-donor-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document.getElementById("kick-donor-user").value;
    const amount = document.getElementById("kick-donor-amount").value;
    registerDonor("kick", user, amount);
    document.getElementById("kick-donor-user").value = "";
    document.getElementById("kick-donor-amount").value = "";
    saveState(true);
    renderDashboard();
  });

  document.getElementById("tt-donor-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document.getElementById("tt-donor-user").value;
    const amount = document.getElementById("tt-donor-amount").value;
    registerDonor("tiktok", user, amount);
    document.getElementById("tt-donor-user").value = "";
    document.getElementById("tt-donor-amount").value = "";
    saveState(true);
    renderDashboard();
  });

  document.getElementById("btn-clear-kick-donors").addEventListener("click", () => {
    appState.kickDonors = [];
    saveState(true);
    renderDashboard();
  });

  document.getElementById("btn-clear-tt-donors").addEventListener("click", () => {
    appState.tiktokDonors = [];
    saveState(true);
    renderDashboard();
  });

  // Agregar reto (inicia bloqueado 🔒)
  document.getElementById("challenge-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("challenge-name-input").value.trim();
    const goalMinutes = Number(document.getElementById("challenge-min-input").value);
    if (!title || !goalMinutes || goalMinutes < 1) return;

    const addedMinutes = appState.addedSeconds / 60;
    appState.challenges.push({
      id: `c-${Date.now()}`,
      title,
      goalMinutes,
      unlocked: addedMinutes >= goalMinutes
    });
    document.getElementById("challenge-name-input").value = "";
    document.getElementById("challenge-min-input").value = "";
    saveState(true);
    renderDashboard();
  });

  // Chat
  document.querySelectorAll(".filter-btn[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      appState.chatFilter = btn.dataset.filter;
      saveState(false);
      renderDashboard();
    });
  });

  document.getElementById("btn-clear-chat").addEventListener("click", () => {
    appState.messages = [];
    saveState(true);
    renderDashboard();
  });

  document.getElementById("btn-clear-history").addEventListener("click", () => {
    appState.history = [];
    saveState(true);
    renderDashboard();
  });

  document.getElementById("chat-test-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const platform = document.getElementById("test-chat-platform").value;
    const user = document.getElementById("test-chat-user").value;
    const role = document.getElementById("test-chat-badge").value;
    const text = document.getElementById("test-chat-msg").value;
    pushChatMessage({ platform, user, role, text });
    document.getElementById("test-chat-msg").value = "";
    renderDashboard();
  });

  // Atajos F1 y F2
  window.addEventListener("keydown", (e) => {
    if (e.key === "F1") {
      e.preventDefault();
      addTime(Number(appState.conversions.kickSub || 1200), "+1 Sub Kick (F1)", "kick");
      renderDashboard();
    } else if (e.key === "F2") {
      e.preventDefault();
      appState.running = !appState.running;
      saveState(true);
      renderDashboard();
    }
  });
}

function copyText(text, msg) {
  navigator.clipboard?.writeText(text).then(() => {
    alert(msg);
  }).catch(() => {
    prompt("Copia esta URL:", text);
  });
}

setInterval(() => {
  if (appState.running && appState.remainingSeconds > 0) {
    appState.remainingSeconds -= 1;
    if (appState.remainingSeconds === 0) {
      appState.running = false;
    }
    saveState(true);
    renderAll();
  }
}, 1000);

if (syncChannel) {
  syncChannel.onmessage = (event) => {
    if (event.data && event.data.type === "STATE_UPDATE" && event.data.state) {
      appState = event.data.state;
      renderAll();
    }
  };
}

window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY && e.newValue) {
    appState = loadState();
    renderAll();
  }
});

setupEvents();
renderAll();
