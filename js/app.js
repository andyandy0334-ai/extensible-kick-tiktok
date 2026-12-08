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
      const
