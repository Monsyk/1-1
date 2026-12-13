/**
 * Общие утилиты интерфейса: безопасное экранирование, аватарки, тосты, модалки, конфетти
 */
window.App = window.App || {};

window.App.UI = (function () {
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getAvatarSvg(avatarId) {
    const found = window.App.AVATARS.find((a) => a.id === avatarId);
    return found ? found.svg : window.App.EMPTY_AVATAR_SVG;
  }

  function avatarHtml(avatarId, sizeClass = "avatar-md") {
    return `<span class="${sizeClass}">${getAvatarSvg(avatarId)}</span>`;
  }

  function getStyleInfo(styleCode) {
    return window.App.STYLES[styleCode] || null;
  }

  function toast(message, type = "default") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("hidden");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  }

  function showScreen(screenId) {
    ["screen-landing", "screen-student", "screen-teacher"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== screenId);
    });
  }

  function launchConfetti() {
    const layer = document.getElementById("confetti-layer");
    if (!layer) return;
    const colors = ["#2185f5", "#38bdf8", "#22c55e", "#f59e0b", "#ec4899", "#a855f7"];
    for (let i = 0; i < 42; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.45) + "s";
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      layer.appendChild(piece);
      setTimeout(() => piece.remove(), 2600);
    }
  }

  function generateCode(len = 6) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < len; i++) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  }

  function generateId(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  return {
    escapeHtml,
    getAvatarSvg,
    avatarHtml,
    getStyleInfo,
    toast,
    openModal,
    closeModal,
    showScreen,
    launchConfetti,
    generateCode,
    generateId
  };
})();
