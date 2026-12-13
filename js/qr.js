/**
 * Реальная генерация QR-кодов (ISO/IEC 18004 через qrcode-generator)
 * и сканирование с камеры телефона (jsQR)
 */
window.App = window.App || {};

window.App.QR = (function () {
  let activeStream = null;
  let scanFrameId = null;

  function getDefaultBaseUrl() {
    const saved = localStorage.getItem("k22_public_url");
    if (saved) return saved;
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      return window.location.origin + window.location.pathname;
    }
    return "";
  }

  function buildJoinPayload(code, customBaseUrl) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const base = (customBaseUrl !== undefined ? customBaseUrl : getDefaultBaseUrl()).trim();
    if (base && /^https?:\/\//i.test(base)) {
      const sep = base.includes("?") ? "&" : "?";
      return `${base}${sep}code=${encodeURIComponent(cleanCode)}`;
    }
    // Если сайт открыт локально без домена, кодируем чистый код (сканер сайта и камера его распознают)
    return cleanCode;
  }

  function renderQR(containerEl, text) {
    if (!containerEl) return;
    if (typeof window.qrcode !== "function") {
      containerEl.innerHTML = `<div class="muted center-text">QR-библиотека не загружена (нет сети)</div>`;
      return;
    }
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(text);
      qr.make();
      // Создаём SVG с чёткой белой тихой зоной (margin = 2 модуля)
      containerEl.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
    } catch (err) {
      console.error("QR render error:", err);
      containerEl.innerHTML = `<div class="muted center-text">Ошибка генерации QR</div>`;
    }
  }

  function extractCodeFromQrText(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return "";
    try {
      if (/^https?:\/\//i.test(text)) {
        const url = new URL(text);
        const param = url.searchParams.get("code");
        if (param) return param.trim().toUpperCase();
      }
    } catch (_) {
      // не URL — пробуем как чистый код
    }
    const match = text.match(/[A-Z0-9]{6,10}/i);
    return match ? match[0].toUpperCase() : "";
  }

  async function startScanner(videoEl, canvasEl, statusEl, onDetected) {
    stopScanner(videoEl);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = "Камера недоступна в этом браузере. Введите код вручную.";
      return;
    }
    if (typeof window.jsQR !== "function") {
      statusEl.textContent = "Библиотека сканера jsQR не загружена (проверьте интернет).";
      return;
    }
    try {
      statusEl.textContent = "Запрашиваем доступ к камере…";
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false
      });
      videoEl.srcObject = activeStream;
      await videoEl.play();
      statusEl.textContent = "Наведите камеру на QR-код с доски учителя";

      const ctx = canvasEl.getContext("2d", { willReadFrequently: true });

      const tick = () => {
        if (!activeStream) return;
        if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
          canvasEl.width = videoEl.videoWidth;
          canvasEl.height = videoEl.videoHeight;
          ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
          const imageData = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
          const decoded = window.jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert"
          });
          if (decoded && decoded.data) {
            const code = extractCodeFromQrText(decoded.data);
            if (code) {
              stopScanner(videoEl);
              onDetected(code);
              return;
            }
          }
        }
        scanFrameId = requestAnimationFrame(tick);
      };
      scanFrameId = requestAnimationFrame(tick);
    } catch (err) {
      console.error("Camera error:", err);
      statusEl.textContent = "Нет доступа к камере (нужен HTTPS и разрешение). Введите код вручную.";
    }
  }

  function stopScanner(videoEl) {
    if (scanFrameId) {
      cancelAnimationFrame(scanFrameId);
      scanFrameId = null;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
  }

  return {
    getDefaultBaseUrl,
    buildJoinPayload,
    renderQR,
    extractCodeFromQrText,
    startScanner,
    stopScanner
  };
})();
