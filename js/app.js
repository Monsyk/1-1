/**
 * Точка входа приложения «Команда 2+2»
 */
(function () {
  const UI = window.App.UI;
  const Storage = window.App.Storage;
  const Student = window.App.Student;
  const Teacher = window.App.Teacher;

  async function bootstrap() {
    await Storage.init();

    Student.bindEvents();
    Teacher.bindEvents();

    // Глобальные закрывашки модалок
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.close;
        if (id === "modal-join") {
          window.App.QR.stopScanner(document.getElementById("qr-video"));
        }
        UI.closeModal(id);
      });
    });

    // Клик по затемнению вокруг модалки тоже закрывает её
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) {
          if (backdrop.id === "modal-join") {
            window.App.QR.stopScanner(document.getElementById("qr-video"));
          }
          UI.closeModal(backdrop.id);
        }
      });
    });

    // Стартовые кнопки «Кто вы?»
    document.getElementById("btn-enter-student").addEventListener("click", () => {
      Student.enter();
    });

    document.getElementById("btn-enter-teacher").addEventListener("click", () => {
      Teacher.enter();
    });

    // Автоматический вход по QR-ссылке вида https://site.github.io/?code=K7M4P2
    const params = new URLSearchParams(window.location.search);
    const codeFromUrl = params.get("code");
    if (codeFromUrl) {
      Student.enter(codeFromUrl);
    } else {
      UI.showScreen("screen-landing");
    }
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
