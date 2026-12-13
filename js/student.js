/**
 * Логика кабинета ученика:
 * - Ненавязчивый вход на «Мои проекты»
 * - 3-вкладочный личный кабинет (1. Имя и аватар + сброс, 2. Характеристика, 3. Секретный друг)
 * - Закрываемый экспресс-тест из 5 вопросов
 * - Подключение по коду или реальному QR-сканеру
 * - Комната ожидания + игровое лобби ролей + встроенный пульс-опрос
 */
window.App = window.App || {};

window.App.Student = (function () {
  const UI = window.App.UI;
  const Storage = window.App.Storage;
  const QR = window.App.QR;

  let currentSubView = "home"; // home | waiting | lobby
  let activeClassCode = null;
  let activeUnsub = null;
  let activeClassData = null;

  let selectedAvatarId = "corgi";
  let draftTestAnswers = {};
  let draftSecretAnchors = [];
  let draftSecretVetoes = [];
  let lobbyTimerInterval = null;
  let lobbySecondsLeft = 120;
  let pulseDrafts = {}; // code -> { comfort, fairness, repeat }
  let pendingJoinCode = null;

  function ensureStudentObj() {
    let p = Storage.getStudentProfile();
    if (!p) {
      p = {
        id: UI.generateId("stu"),
        firstName: "",
        lastName: "",
        avatar: "",
        style: null,
        answers: {},
        joinedCodes: []
      };
    }
    return p;
  }

  function hasIdentity(p) {
    return !!(p && p.firstName && p.firstName.trim().length > 0);
  }

  function displayName(p) {
    if (!hasIdentity(p)) return "Без имени";
    return `${p.firstName.trim()}${p.lastName ? " " + p.lastName.trim() : ""}`;
  }

  function bindEvents() {
    document.getElementById("btn-student-switch-role").addEventListener("click", () => {
      cleanupSubscriptions();
      UI.showScreen("screen-landing");
    });

    document.getElementById("btn-open-profile").addEventListener("click", () => {
      openProfileModal("identity");
    });

    document.getElementById("btn-open-join-modal").addEventListener("click", () => {
      openJoinModal();
    });

    // Переключение вкладок профиля
    document.querySelectorAll("[data-profile-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchProfileTab(btn.dataset.profileTab);
      });
    });

    // Live-превью имени во вкладке «Имя и аватар»
    ["input-first-name", "input-last-name"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateIdentityPreview);
    });

    document.getElementById("btn-save-identity").addEventListener("click", saveIdentity);
    document.getElementById("btn-reset-student-data").addEventListener("click", handleResetData);
    document.getElementById("btn-submit-test").addEventListener("click", submitTest);
    document.getElementById("btn-save-secret").addEventListener("click", saveSecretCircle);
    document.getElementById("secret-class-select").addEventListener("change", renderSecretClassmates);

    // Модалка подключения
    document.querySelectorAll("[data-join-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchJoinTab(btn.dataset.joinTab));
    });
    document.getElementById("btn-confirm-join").addEventListener("click", () => {
      const code = document.getElementById("input-join-code").value.trim().toUpperCase();
      joinClassByCode(code);
    });
    document.getElementById("btn-stop-qr").addEventListener("click", () => {
      QR.stopScanner(document.getElementById("qr-video"));
      switchJoinTab("code");
    });

    // Навигация внутри комнаты ожидания и лобби
    document.getElementById("btn-waiting-back").addEventListener("click", () => {
      cleanupSubscriptions();
      showSubView("home");
      renderProjectsHome();
    });

    document.getElementById("btn-waiting-secret").addEventListener("click", () => {
      openProfileModal("secret", activeClassCode);
    });

    document.getElementById("btn-lobby-back").addEventListener("click", () => {
      cleanupSubscriptions();
      showSubView("home");
      renderProjectsHome();
    });

    document.getElementById("btn-confirm-role").addEventListener("click", confirmMyRole);
  }

  function enter(preloadedCode) {
    UI.showScreen("screen-student");
    renderProfileEmblem();
    showSubView("home");
    renderProjectsHome();

    if (preloadedCode) {
      pendingJoinCode = preloadedCode.toUpperCase();
      const profile = Storage.getStudentProfile();
      if (!hasIdentity(profile)) {
        UI.toast(`Код ${pendingJoinCode} распознан! Сначала заполните имя и аватар.`, "default");
        openProfileModal("identity");
      } else {
        joinClassByCode(pendingJoinCode);
        pendingJoinCode = null;
      }
    }
  }

  function cleanupSubscriptions() {
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
    if (lobbyTimerInterval) {
      clearInterval(lobbyTimerInterval);
      lobbyTimerInterval = null;
    }
    QR.stopScanner(document.getElementById("qr-video"));
    activeClassCode = null;
    activeClassData = null;
  }

  function showSubView(name) {
    currentSubView = name;
    document.getElementById("student-view-home").classList.toggle("hidden", name !== "home");
    document.getElementById("student-view-waiting").classList.toggle("hidden", name !== "waiting");
    document.getElementById("student-view-lobby").classList.toggle("hidden", name !== "lobby");
  }

  function renderProfileEmblem() {
    const p = Storage.getStudentProfile();
    const wrap = document.getElementById("profile-emblem-avatar");
    wrap.innerHTML = p && p.avatar ? UI.getAvatarSvg(p.avatar) : window.App.EMPTY_AVATAR_SVG;

    const greeting = document.getElementById("student-greeting");
    if (hasIdentity(p)) {
      const styleInfo = UI.getStyleInfo(p.style);
      greeting.textContent = styleInfo
        ? `${displayName(p)} · ${styleInfo.emoji} ${styleInfo.title}`
        : `${displayName(p)} · нажмите на аватарку справа сверху, чтобы открыть характеристику`;
    } else {
      greeting.textContent = "Нажмите на значок человечка справа сверху, чтобы создать профиль, или сразу подключитесь к проекту";
    }
  }

  // ==================== ГЛАВНАЯ УЧЕНИКА: МОИ ПРОЕКТЫ ====================

  async function renderProjectsHome() {
    renderProfileEmblem();
    const listEl = document.getElementById("student-projects-list");
    const p = Storage.getStudentProfile();
    const codes = (p && p.joinedCodes) || [];

    if (!codes.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🧭</div>
          <h3>Пока нет активных проектов</h3>
          <p class="muted">Нажмите «+ Подключиться к проекту», введите код от учителя или отсканируйте QR-код с доски.</p>
        </div>`;
      return;
    }

    const classes = await Storage.listClassesByCodes(codes);
    if (!classes.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📭</div>
          <h3>Проекты не найдены</h3>
          <p class="muted">Подключитесь к новому проекту учителя по коду или QR-коду.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = classes.map((cls) => {
      const fmt = window.App.FORMATS[cls.format] || window.App.FORMATS.presentation;
      const myTeam = findMyTeam(cls, p.id);
      const myRoleId = cls.roles && cls.roles[p.id];
      const myRoleObj = fmt.roles.find((r) => r.id === myRoleId);

      let statusBadge = `<span class="badge badge-blue">⏳ Ожидание сборки</span>`;
      if (cls.status === "teams_ready") statusBadge = `<span class="badge badge-green">🎯 Команды собраны</span>`;
      if (cls.status === "closed") statusBadge = `<span class="badge badge-amber">✅ Проект завершён</span>`;

      const alreadyPulsed = cls.pulseResponses && cls.pulseResponses[p.id];
      let pulseHtml = "";
      if (cls.status === "closed") {
        if (alreadyPulsed) {
          pulseHtml = `<div class="pulse-box"><h4>💚 Спасибо! Ваш отзыв в пульс-опросе сохранён.</h4></div>`;
        } else {
          const d = pulseDrafts[cls.code] || { comfort: 0, fairness: 0, repeat: 0 };
          pulseHtml = renderPulseSurveyHtml(cls.code, d);
        }
      }

      return `
        <div class="project-card">
          <div class="project-card-top">
            <span class="badge badge-sky">${UI.escapeHtml(cls.subject || "Проект")}</span>
            ${statusBadge}
          </div>
          <h3>${UI.escapeHtml(cls.name)}</h3>
          <div class="muted">Учитель: ${UI.escapeHtml(cls.teacherName || "—")} · Код: <strong>${UI.escapeHtml(cls.code)}</strong></div>
          <div class="muted">Формат: ${UI.escapeHtml(fmt.name)}</div>
          ${myRoleObj ? `<div><span class="badge badge-green">Ваша роль: ${myRoleObj.icon} ${UI.escapeHtml(myRoleObj.name)}</span></div>` : ""}
          ${pulseHtml}
          <div class="project-card-footer">
            <span class="muted">${Object.keys(cls.students || {}).length} участн.</span>
            <button class="btn btn-secondary btn-sm" data-open-project="${UI.escapeHtml(cls.code)}" type="button">
              ${cls.status === "waiting" ? "В комнату ожидания →" : myTeam ? "Открыть лобби команды →" : "Открыть →"}
            </button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-open-project]").forEach((btn) => {
      btn.addEventListener("click", () => openClassLive(btn.dataset.openProject));
    });

    bindPulseSurveyHandlers(listEl);
  }

  function renderPulseSurveyHtml(code, draft) {
    const emojis = [
      { v: 1, icon: "😕" },
      { v: 2, icon: "🙂" },
      { v: 3, icon: "🤩" }
    ];
    const row = (field, label) => `
      <div class="pulse-question">
        <span>${label}</span>
        <div class="emoji-rating">
          ${emojis.map((e) => `
            <button type="button" class="emoji-btn ${draft[field] === e.v ? "picked" : ""}"
              data-pulse-code="${UI.escapeHtml(code)}" data-pulse-field="${field}" data-pulse-val="${e.v}">
              ${e.icon}
            </button>
          `).join("")}
        </div>
      </div>
    `;
    return `
      <div class="pulse-box">
        <h4>📊 Пульс-опрос: как прошла работа?</h4>
        ${row("comfort", "Комфорт в команде")}
        ${row("fairness", "Честность ролей")}
        ${row("repeat", "Повторить формат")}
        <button type="button" class="btn btn-primary btn-sm btn-block" data-submit-pulse="${UI.escapeHtml(code)}">
          Отправить отзыв
        </button>
      </div>
    `;
  }

  function bindPulseSurveyHandlers(rootEl) {
    rootEl.querySelectorAll("[data-pulse-code]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.pulseCode;
        const field = btn.dataset.pulseField;
        const val = Number(btn.dataset.pulseVal);
        pulseDrafts[code] = pulseDrafts[code] || { comfort: 0, fairness: 0, repeat: 0 };
        pulseDrafts[code][field] = val;
        renderProjectsHome();
      });
    });

    rootEl.querySelectorAll("[data-submit-pulse]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const code = btn.dataset.submitPulse;
        const d = pulseDrafts[code] || {};
        if (!d.comfort || !d.fairness || !d.repeat) {
          UI.toast("Отметьте все три пункта пульс-опроса", "error");
          return;
        }
        const p = Storage.getStudentProfile();
        await Storage.updateClass(code, (cls) => {
          cls.pulseResponses = cls.pulseResponses || {};
          cls.pulseResponses[p.id] = {
            comfort: d.comfort,
            fairness: d.fairness,
            repeat: d.repeat,
            at: Date.now()
          };
          return cls;
        });
        UI.toast("Спасибо! Отзыв отправлен учителю.", "success");
        renderProjectsHome();
      });
    });
  }

  // ==================== ЛИЧНЫЙ КАБИНЕТ (3 ВКЛАДКИ) ====================

  function openProfileModal(tabName = "identity", preselectClassCode = null) {
    const p = ensureStudentObj();
    document.getElementById("input-first-name").value = p.firstName || "";
    document.getElementById("input-last-name").value = p.lastName || "";
    selectedAvatarId = p.avatar || "corgi";

    renderAvatarPicker();
    updateIdentityPreview();
    renderStyleTab();
    populateSecretClassSelect(preselectClassCode);

    switchProfileTab(tabName);
    UI.openModal("modal-profile");
  }

  function switchProfileTab(tabName) {
    document.querySelectorAll("[data-profile-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.profileTab === tabName);
    });
    ["identity", "style", "secret"].forEach((t) => {
      document.getElementById(`profile-tab-${t}`).classList.toggle("hidden", t !== tabName);
    });
    if (tabName === "secret") {
      renderSecretClassmates();
    }
  }

  function renderAvatarPicker() {
    const grid = document.getElementById("avatar-picker-grid");
    grid.innerHTML = window.App.AVATARS.map((a) => `
      <button type="button" class="avatar-option ${a.id === selectedAvatarId ? "selected" : ""}" data-pick-avatar="${a.id}">
        <span class="avatar-md">${a.svg}</span>
        <span>${a.name}</span>
      </button>
    `).join("");

    grid.querySelectorAll("[data-pick-avatar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedAvatarId = btn.dataset.pickAvatar;
        renderAvatarPicker();
        updateIdentityPreview();
      });
    });
  }

  function updateIdentityPreview() {
    const f = document.getElementById("input-first-name").value.trim();
    const l = document.getElementById("input-last-name").value.trim();
    document.getElementById("identity-avatar-preview").innerHTML = UI.getAvatarSvg(selectedAvatarId);
    document.getElementById("identity-name-preview").textContent = f ? `${f}${l ? " " + l : ""}` : "Новичок";
  }

  async function saveIdentity() {
    const firstName = document.getElementById("input-first-name").value.trim();
    const lastName = document.getElementById("input-last-name").value.trim();
    if (!firstName) {
      UI.toast("Введите хотя бы имя", "error");
      return;
    }

    const p = ensureStudentObj();
    p.firstName = firstName;
    p.lastName = lastName;
    p.avatar = selectedAvatarId;
    Storage.saveStudentProfile(p);

    // Синхронизируем обновлённое имя и аватар во все классы, где состоит ученик
    for (const code of p.joinedCodes || []) {
      await Storage.updateClass(code, (cls) => {
        if (cls.students && cls.students[p.id]) {
          cls.students[p.id].name = displayName(p);
          cls.students[p.id].avatar = p.avatar;
        }
        return cls;
      });
    }

    renderProfileEmblem();
    renderProjectsHome();
    UI.closeModal("modal-profile");
    UI.toast("Профиль сохранён!", "success");

    // Если был отложенный вход по QR-коду — сразу присоединяемся
    if (pendingJoinCode) {
      const code = pendingJoinCode;
      pendingJoinCode = null;
      joinClassByCode(code);
    } else if (!p.style) {
      // Ненавязчиво предлагаем пройти 5-вопросную анкету (её можно закрыть в любой момент)
      openTestModal();
    }
  }

  function handleResetData() {
    if (!confirm("Сбросить ваш локальный профиль ученика, результаты теста и список проектов на этом устройстве?")) {
      return;
    }
    cleanupSubscriptions();
    Storage.resetStudentData();
    UI.closeModal("modal-profile");
    showSubView("home");
    renderProjectsHome();
    UI.toast("Данные профиля сброшены", "default");
  }

  // ==================== ВКЛАДКА 2: ХАРАКТЕРИСТИКА И ЭКСПРЕСС-ТЕСТ ====================

  function renderStyleTab() {
    const p = Storage.getStudentProfile();
    const box = document.getElementById("style-result-container");
    const info = p && UI.getStyleInfo(p.style);

    if (!info) {
      box.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">✨</div>
          <h3>Проектный стиль ещё не определён</h3>
          <p class="muted">Ответьте на 5 коротких вопросов — алгоритм подберёт вам сбалансированную команду и подскажет подходящие роли.</p>
          <div style="margin-top: 14px;">
            <button id="btn-start-test-from-tab" class="btn btn-primary" type="button">Пройти экспресс-анкету (5 вопросов)</button>
          </div>
        </div>
      `;
      document.getElementById("btn-start-test-from-tab").addEventListener("click", () => {
        UI.closeModal("modal-profile");
        openTestModal();
      });
      return;
    }

    box.innerHTML = `
      <div class="style-hero">
        <div style="font-size: 2.2rem;">${info.emoji}</div>
        <h3 style="margin: 6px 0 4px;">${UI.escapeHtml(info.title)} (${info.code})</h3>
        <p class="muted">${UI.escapeHtml(info.short)}</p>
        <div class="style-tags">
          ${info.tags.map((t) => `<span class="badge badge-blue">${UI.escapeHtml(t)}</span>`).join("")}
        </div>
      </div>
      <div class="modal-footer-end">
        <button id="btn-retake-test" class="btn btn-secondary" type="button">🔄 Пройти тест заново</button>
      </div>
    `;

    document.getElementById("btn-retake-test").addEventListener("click", () => {
      UI.closeModal("modal-profile");
      openTestModal();
    });
  }

  function openTestModal() {
    const p = ensureStudentObj();
    draftTestAnswers = { ...(p.answers || {}) };
    renderTestQuestions();
    UI.openModal("modal-test");
  }

  function renderTestQuestions() {
    const container = document.getElementById("test-questions-container");
    const answeredCount = Object.keys(draftTestAnswers).length;
    const total = window.App.TEST_QUESTIONS.length;
    document.getElementById("test-progress-fill").style.width = `${Math.round((answeredCount / total) * 100)}%`;

    container.innerHTML = window.App.TEST_QUESTIONS.map((q) => `
      <div class="question-box">
        <h4>${UI.escapeHtml(q.text)}</h4>
        <div class="q-options">
          ${q.options.map((opt) => `
            <button type="button"
              class="q-option ${draftTestAnswers[q.id] === opt.style ? "selected" : ""}"
              data-qid="${q.id}" data-style="${opt.style}">
              ${UI.escapeHtml(opt.label)}
            </button>
          `).join("")}
        </div>
      </div>
    `).join("");

    container.querySelectorAll(".q-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        draftTestAnswers[btn.dataset.qid] = btn.dataset.style;
        renderTestQuestions();
      });
    });
  }

  async function submitTest() {
    const total = window.App.TEST_QUESTIONS.length;
    if (Object.keys(draftTestAnswers).length < total) {
      UI.toast("Ответьте на все 5 вопросов или закройте окно, чтобы пройти позже", "error");
      return;
    }

    const counts = { NT: 0, SJ: 0, NF: 0, SP: 0 };
    Object.values(draftTestAnswers).forEach((s) => { counts[s] = (counts[s] || 0) + 1; });
    const bestStyle = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];

    const p = ensureStudentObj();
    p.style = bestStyle;
    p.answers = { ...draftTestAnswers };
    Storage.saveStudentProfile(p);

    for (const code of p.joinedCodes || []) {
      await Storage.updateClass(code, (cls) => {
        if (cls.students && cls.students[p.id]) {
          cls.students[p.id].style = bestStyle;
        }
        return cls;
      });
    }

    UI.closeModal("modal-test");
    renderProfileEmblem();
    UI.launchConfetti();
    const info = UI.getStyleInfo(bestStyle);
    UI.toast(`Ваш стиль: ${info.emoji} ${info.title}!`, "success");
  }

  // ==================== ВКЛАДКА 3: СЕКРЕТНЫЙ ДРУГ (РЕАЛЬНЫЕ ОДНОКЛАССНИКИ) ====================

  async function populateSecretClassSelect(preselectCode) {
    const select = document.getElementById("secret-class-select");
    const p = Storage.getStudentProfile();
    const codes = (p && p.joinedCodes) || [];

    if (!codes.length) {
      select.innerHTML = `<option value="">Сначала подключитесь к классу учителя</option>`;
      document.getElementById("secret-counters-bar").classList.add("hidden");
      document.getElementById("secret-classmates-list").innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🔒</div>
          <h3>Нет подключённых классов</h3>
          <p class="muted">Как только вы войдёте в класс по коду или QR-коду, здесь появятся ваши реальные одноклассники.</p>
        </div>`;
      return;
    }

    const classes = await Storage.listClassesByCodes(codes);
    select.innerHTML = classes.map((c) =>
      `<option value="${UI.escapeHtml(c.code)}">${UI.escapeHtml(c.name)} (${UI.escapeHtml(c.code)})</option>`
    ).join("");

    if (preselectCode && classes.some((c) => c.code === preselectCode)) {
      select.value = preselectCode;
    }
    renderSecretClassmates();
  }

  async function renderSecretClassmates() {
    const code = document.getElementById("secret-class-select").value;
    const listEl = document.getElementById("secret-classmates-list");
    const countersEl = document.getElementById("secret-counters-bar");
    if (!code) {
      countersEl.classList.add("hidden");
      return;
    }

    const cls = await Storage.getClass(code);
    const p = Storage.getStudentProfile();
    if (!cls || !p) return;

    const myRecord = cls.students && cls.students[p.id];
    draftSecretAnchors = myRecord ? [...(myRecord.anchors || [])] : [];
    draftSecretVetoes = myRecord ? [...(myRecord.vetoes || [])] : [];

    drawSecretListUI(cls, p.id);
  }

  function drawSecretListUI(cls, myId) {
    const maxA = Number(cls.maxAnchors || 4);
    const maxV = Number(cls.maxVetoes || 2);
    const listEl = document.getElementById("secret-classmates-list");
    const countersEl = document.getElementById("secret-counters-bar");

    countersEl.classList.remove("hidden");
    document.getElementById("secret-anchor-counter").textContent = `⚓ Якоря: ${draftSecretAnchors.length} / ${maxA}`;
    document.getElementById("secret-veto-counter").textContent = `🛡️ Вето: ${draftSecretVetoes.length} / ${maxV}`;

    const others = Object.values(cls.students || {}).filter((s) => s.id !== myId);
    if (!others.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">⏳</div>
          <h3>Пока вы первый в этом классе</h3>
          <p class="muted">Как только одноклассники подключатся по коду, их имена сразу появятся здесь.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = others.map((s) => {
      const isA = draftSecretAnchors.includes(s.id);
      const isV = draftSecretVetoes.includes(s.id);
      return `
        <div class="secret-row">
          <div class="secret-person">
            ${UI.avatarHtml(s.avatar, "avatar-sm")}
            <span>${UI.escapeHtml(s.name)}</span>
          </div>
          <div class="secret-btns">
            <button type="button" class="secret-toggle ${isA ? "anchor-on" : ""}" data-sec-action="anchor" data-target="${UI.escapeHtml(s.id)}">
              ⚓ Якорь
            </button>
            <button type="button" class="secret-toggle ${isV ? "veto-on" : ""}" data-sec-action="veto" data-target="${UI.escapeHtml(s.id)}">
              🛡️ Вето
            </button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-sec-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.secAction;
        const targetId = btn.dataset.target;

        if (action === "anchor") {
          if (draftSecretAnchors.includes(targetId)) {
            draftSecretAnchors = draftSecretAnchors.filter((x) => x !== targetId);
          } else {
            if (draftSecretAnchors.length >= maxA) {
              UI.toast(`Можно выбрать максимум ${maxA} якоря`, "error");
              return;
            }
            draftSecretVetoes = draftSecretVetoes.filter((x) => x !== targetId);
            draftSecretAnchors.push(targetId);
          }
        } else {
          if (draftSecretVetoes.includes(targetId)) {
            draftSecretVetoes = draftSecretVetoes.filter((x) => x !== targetId);
          } else {
            if (draftSecretVetoes.length >= maxV) {
              UI.toast(`Можно выбрать максимум ${maxV} вето`, "error");
              return;
            }
            draftSecretAnchors = draftSecretAnchors.filter((x) => x !== targetId);
            draftSecretVetoes.push(targetId);
          }
        }
        drawSecretListUI(cls, myId);
      });
    });
  }

  async function saveSecretCircle() {
    const code = document.getElementById("secret-class-select").value;
    const p = Storage.getStudentProfile();
    if (!code || !p) {
      UI.closeModal("modal-profile");
      return;
    }

    await Storage.updateClass(code, (cls) => {
      if (cls.students && cls.students[p.id]) {
        cls.students[p.id].anchors = [...draftSecretAnchors];
        cls.students[p.id].vetoes = [...draftSecretVetoes];
      }
      return cls;
    });

    UI.closeModal("modal-profile");
    UI.toast("Секретный круг сохранён и зашифрован", "success");
  }

  // ==================== ПОДКЛЮЧЕНИЕ ПО КОДУ И QR-СКАНЕРУ ====================

  function openJoinModal() {
    document.getElementById("input-join-code").value = "";
    switchJoinTab("code");
    UI.openModal("modal-join");
  }

  function switchJoinTab(tab) {
    document.querySelectorAll("[data-join-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.joinTab === tab);
    });
    document.getElementById("join-tab-code").classList.toggle("hidden", tab !== "code");
    document.getElementById("join-tab-qr").classList.toggle("hidden", tab !== "qr");

    const video = document.getElementById("qr-video");
    const canvas = document.getElementById("qr-scan-canvas");
    const status = document.getElementById("qr-scanner-status");

    if (tab === "qr") {
      QR.startScanner(video, canvas, status, (detectedCode) => {
        UI.toast(`QR-код распознан: ${detectedCode}`, "success");
        joinClassByCode(detectedCode);
      });
    } else {
      QR.stopScanner(video);
    }
  }

  async function joinClassByCode(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code || code.length < 4) {
      UI.toast("Введите корректный код класса", "error");
      return;
    }

    const p = ensureStudentObj();
    if (!hasIdentity(p)) {
      pendingJoinCode = code;
      UI.closeModal("modal-join");
      UI.toast("Сначала введите имя и выберите аватарку", "default");
      openProfileModal("identity");
      return;
    }

    const cls = await Storage.getClass(code);
    if (!cls) {
      UI.toast(`Класс с кодом ${code} не найден. Проверьте код у учителя.`, "error");
      return;
    }

    await Storage.updateClass(code, (c) => {
      c.students = c.students || {};
      const existing = c.students[p.id] || {};
      c.students[p.id] = {
        id: p.id,
        name: displayName(p),
        avatar: p.avatar || "corgi",
        style: p.style || null,
        present: existing.present !== undefined ? existing.present : true,
        anchors: existing.anchors || [],
        vetoes: existing.vetoes || [],
        joinedAt: existing.joinedAt || Date.now()
      };
      return c;
    });

    p.joinedCodes = p.joinedCodes || [];
    if (!p.joinedCodes.includes(code)) {
      p.joinedCodes.unshift(code);
      Storage.saveStudentProfile(p);
    }

    QR.stopScanner(document.getElementById("qr-video"));
    UI.closeModal("modal-join");
    UI.toast(`Вы присоединились к классу «${cls.name}»!`, "success");
    openClassLive(code);
  }

  // ==================== ЖИВАЯ КОМНАТА ОЖИДАНИЯ И ЛОББИ РОЛЕЙ ====================

  function openClassLive(code) {
    cleanupSubscriptions();
    activeClassCode = code;
    activeUnsub = Storage.subscribeClass(code, (cls) => {
      activeClassData = cls;
      if (!cls) {
        UI.toast("Класс недоступен", "error");
        showSubView("home");
        return;
      }
      const p = Storage.getStudentProfile();
      const myTeam = findMyTeam(cls, p && p.id);

      if (cls.status === "waiting" || !myTeam) {
        showSubView("waiting");
        renderWaitingRoom(cls);
      } else {
        showSubView("lobby");
        renderLobby(cls, myTeam);
      }
    });
  }

  function findMyTeam(cls, studentId) {
    if (!cls || !cls.teams || !studentId) return null;
    for (let i = 0; i < cls.teams.length; i++) {
      if ((cls.teams[i].memberIds || []).includes(studentId)) {
        return { index: i, ...cls.teams[i] };
      }
    }
    return null;
  }

  function renderWaitingRoom(cls) {
    document.getElementById("waiting-class-code-pill").textContent = `Код: ${cls.code}`;
    document.getElementById("waiting-title").textContent = `${cls.name} — ждём старта`;
    const students = Object.values(cls.students || {});
    document.getElementById("waiting-count-badge").textContent = `${students.length} чел.`;

    document.getElementById("waiting-students-grid").innerHTML = students.map((s) => `
      <div class="student-chip">
        ${UI.avatarHtml(s.avatar, "avatar-sm")}
        <span>${UI.escapeHtml(s.name)}</span>
      </div>
    `).join("");
  }

  function startLobbyTimer() {
    if (lobbyTimerInterval) return;
    lobbySecondsLeft = 120;
    const pill = document.getElementById("lobby-timer-pill");
    const update = () => {
      const m = String(Math.floor(lobbySecondsLeft / 60)).padStart(2, "0");
      const s = String(lobbySecondsLeft % 60).padStart(2, "0");
      pill.textContent = `⏱ ${m}:${s}`;
      if (lobbySecondsLeft <= 0) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
        autoAssignMissingRole();
      }
      lobbySecondsLeft--;
    };
    update();
    lobbyTimerInterval = setInterval(update, 1000);
  }

  async function autoAssignMissingRole() {
    const p = Storage.getStudentProfile();
    if (!activeClassData || !p) return;
    const existingRole = activeClassData.roles && activeClassData.roles[p.id];
    if (existingRole) return;
    const fmt = window.App.FORMATS[activeClassData.format] || window.App.FORMATS.presentation;
    const preferred = fmt.roles.find((r) => r.rec === p.style) || fmt.roles[0];
    await pickRole(preferred.id);
    UI.toast(`Время вышло — назначена рекомендованная роль «${preferred.name}»`, "default");
  }

  function renderLobby(cls, myTeam) {
    if (cls.status !== "closed") {
      startLobbyTimer();
    } else {
      if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
      }
      document.getElementById("lobby-timer-pill").textContent = "Проект завершён";
    }
    const p = Storage.getStudentProfile();
    const fmt = window.App.FORMATS[cls.format] || window.App.FORMATS.presentation;
    const myRecord = cls.students[p.id] || {};
    const myAnchors = myRecord.anchors || [];
    const rolesMap = cls.roles || {};
    const confirmedMap = cls.confirmedRoles || {};

    document.getElementById("lobby-project-name").textContent = cls.name;
    document.getElementById("lobby-team-title").textContent = `Команда №${myTeam.index + 1}`;
    document.getElementById("lobby-format-pill").textContent = fmt.name;
    document.getElementById("lobby-status-badge").textContent =
      cls.status === "closed" ? "Проект завершён" : "Команда собрана";

    const members = myTeam.memberIds.map((id) => cls.students[id]).filter(Boolean);

    document.getElementById("lobby-members-list").innerHTML = members.map((m) => {
      const isMe = m.id === p.id;
      const isAnchor = !isMe && myAnchors.includes(m.id);
      const st = UI.getStyleInfo(m.style);
      return `
        <div class="member-pill ${isMe ? "is-me" : ""}">
          ${UI.avatarHtml(m.avatar, "avatar-sm")}
          <div>
            <div style="font-weight:800;font-size:0.9rem;">
              ${UI.escapeHtml(m.name)} ${isMe ? "(вы)" : ""}
            </div>
            <div class="teacher-student-sub">
              ${st ? `${st.emoji} ${st.title}` : "Стиль не указан"}
              ${isAnchor ? " · ⚓ Твой якорь" : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");

    // Карта рисков + 30-секундный микро-ледокол из математического ядра
    const riskBox = document.getElementById("lobby-risk-map");
    const riskCard = myTeam.riskCard || (window.App.Algorithm ? window.App.Algorithm.buildTeamRiskCard(members) : null);
    if (riskCard) {
      riskBox.classList.remove("hidden");
      riskBox.className = `risk-map risk-${riskCard.level || "warn"}`;
      const icon = riskCard.level === "balanced" ? "✅" : riskCard.level === "info" ? "💡" : "⚠️";
      const iceHtml = myTeam.icebreaker
        ? `<div class="icebreaker-line">🧊 <strong>Старт за 30 секунд:</strong> ${UI.escapeHtml(myTeam.icebreaker)}</div>`
        : "";
      riskBox.innerHTML = `
        <div><strong>${icon} ${UI.escapeHtml(riskCard.badge)}:</strong> ${UI.escapeHtml(riskCard.action)}</div>
        ${iceHtml}
      `;
    } else {
      riskBox.classList.add("hidden");
    }

    // Карточки ролей
    const myCurrentRole = rolesMap[p.id] || null;
    const isConfirmed = !!(confirmedMap[p.id]);
    let disputedRole = null;

    document.getElementById("lobby-roles-grid").innerHTML = fmt.roles.map((role) => {
      const occupants = members.filter((m) => rolesMap[m.id] === role.id);
      const isRec = p.style && role.rec === p.style;
      const isSelected = myCurrentRole === role.id;
      const isDisputed = occupants.length > 1;
      if (isDisputed && isSelected) disputedRole = { role, occupants };

      return `
        <div class="role-slot-card ${isRec ? "recommended" : ""} ${isSelected ? "selected" : ""} ${isDisputed ? "disputed" : ""}"
          data-pick-role="${UI.escapeHtml(role.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="font-size:1.5rem;">${role.icon}</span>
            ${isRec ? `<span class="badge badge-sky">✨ Рекомендовано</span>` : ""}
          </div>
          <div style="font-weight:900;font-size:1rem;">${UI.escapeHtml(role.name)}</div>
          <div class="muted" style="font-size:0.82rem;">${UI.escapeHtml(role.desc)}</div>
          <div class="role-occupants">
            ${occupants.length
              ? occupants.map((o) => `<span class="badge badge-blue">${UI.escapeHtml(o.name)}</span>`).join("")
              : `<span class="muted" style="font-size:0.78rem;">Свободно</span>`
            }
          </div>
        </div>
      `;
    }).join("");

    document.querySelectorAll("[data-pick-role]").forEach((card) => {
      card.addEventListener("click", () => {
        if (cls.status === "closed") return;
        pickRole(card.dataset.pickRole);
      });
    });

    // Механика спора и жребия
    const disputeBox = document.getElementById("lobby-dispute-box");
    if (disputedRole) {
      disputeBox.classList.remove("hidden");
      disputeBox.innerHTML = `
        <span>⚡ На роль «${UI.escapeHtml(disputedRole.role.name)}» претендуют несколько участников!</span>
        <button id="btn-roll-dice" class="btn btn-primary btn-sm" type="button">🎲 Бросить жребий</button>
      `;
      document.getElementById("btn-roll-dice").addEventListener("click", () => {
        resolveDisputeByDice(disputedRole.role, disputedRole.occupants, fmt);
      });
    } else {
      disputeBox.classList.add("hidden");
    }

    const confirmBtn = document.getElementById("btn-confirm-role");
    confirmBtn.disabled = !myCurrentRole || !!disputedRole || cls.status === "closed";
    confirmBtn.textContent = isConfirmed ? "✅ Роль подтверждена (можно поменять)" : "Подтвердить роль";
  }

  async function pickRole(roleId) {
    const p = Storage.getStudentProfile();
    if (!activeClassCode || !p) return;
    await Storage.updateClass(activeClassCode, (cls) => {
      cls.roles = cls.roles || {};
      cls.confirmedRoles = cls.confirmedRoles || {};
      cls.roles[p.id] = roleId;
      cls.confirmedRoles[p.id] = false;
      return cls;
    });
  }

  async function resolveDisputeByDice(role, occupants, fmt) {
    const winner = occupants[Math.floor(Math.random() * occupants.length)];
    await Storage.updateClass(activeClassCode, (cls) => {
      cls.roles = cls.roles || {};
      const taken = new Set(Object.values(cls.roles));
      occupants.forEach((o) => {
        if (o.id === winner.id) {
          cls.roles[o.id] = role.id;
        } else {
          const freeRole = fmt.roles.find((r) => !taken.has(r.id)) || fmt.roles[0];
          cls.roles[o.id] = freeRole.id;
          taken.add(freeRole.id);
        }
      });
      return cls;
    });
    UI.toast(`🎲 Жребий решил: роль «${role.name}» достаётся ${winner.name}!`, "success");
  }

  async function confirmMyRole() {
    const p = Storage.getStudentProfile();
    if (!activeClassCode || !p) return;
    await Storage.updateClass(activeClassCode, (cls) => {
      cls.confirmedRoles = cls.confirmedRoles || {};
      cls.confirmedRoles[p.id] = true;
      return cls;
    });
    UI.launchConfetti();
    UI.toast("Роль подтверждена и видна учителю!", "success");
  }

  return {
    bindEvents,
    enter
  };
})();
