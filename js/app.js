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
                    <span class="obs-challenge-title">#${i + 1}${escapeHtml(d.user)}</span>
                    <span class="obs-challenge-goal">${d.amount}${suffix}</span>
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

  renderDonorsList("kick-donors-list", appState.kickDonors, "kick", "pts");
  renderDonorsList("tt-donors-list", appState.tiktokDonors, "tiktok", "mon");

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

window.editChatMessage = function (id) {
  const msg = appState.messages.find((m) => m.id === id);
  if (!msg) return;
  const newUser =
