/**
 * Логика кабинета учителя:
 * - «Мои классы» с созданием разных классов и свободным переключением
 * - Реальный 6-значный код + реальный сканируемый QR-код (без фейковых учеников!)
 * - Полноэкранный «Режим доски» (QR-код входа / Готовые команды + ✕ Закрыть)
 * - Приглушение отсутствующих и сборка/пересборка команд реальным алгоритмом Лексимин
 * - Чистый экран готовых команд с живыми ролями из лобби учеников
 * - «Закрыть проект» -> запуск пульс-опроса и просмотр сводки
 * - «Стресс-тест алгоритма» на 100 виртуальных классах
 */
window.App = window.App || {};

window.App.Teacher = (function () {
  const UI = window.App.UI;
  const Storage = window.App.Storage;
  const QR = window.App.QR;
  const Algo = window.App.Algorithm;

  let currentCode = null;
  let currentUnsub = null;
  let currentClass = null;

  function bindEvents() {
    document.getElementById("btn-teacher-switch-role").addEventListener("click", () => {
      leaveRoom();
      UI.showScreen("screen-landing");
    });

    document.getElementById("btn-open-create-class").addEventListener("click", openCreateClassModal);
    document.getElementById("btn-submit-create-class").addEventListener("click", handleCreateClass);

    document.getElementById("btn-teacher-back").addEventListener("click", () => {
      leaveRoom();
      showClassesView();
    });

    document.getElementById("btn-copy-code").addEventListener("click", () => {
      if (!currentClass) return;
      copyText(currentClass.code, `Код ${currentClass.code} скопирован!`);
    });

    document.getElementById("btn-copy-link").addEventListener("click", () => {
      if (!currentClass) return;
      const urlInput = document.getElementById("input-public-url").value.trim();
      const payload = QR.buildJoinPayload(currentClass.code, urlInput);
      copyText(payload, "Ссылка для входа скопирована!");
    });

    document.getElementById("input-public-url").addEventListener("input", (e) => {
      localStorage.setItem("k22_public_url", e.target.value.trim());
      if (currentClass) renderRoomQR(currentClass);
    });

    document.getElementById("select-team-size").addEventListener("change", () => {
      if (currentClass) renderPresenceCounters(currentClass);
    });

    document.getElementById("btn-assemble-teams").addEventListener("click", runTeamAssembly);
    document.getElementById("btn-reassemble-teams").addEventListener("click", runTeamAssembly);
    document.getElementById("btn-close-project").addEventListener("click", handleCloseProject);

    // Полноэкранный режим доски
    document.getElementById("btn-open-board").addEventListener("click", openBoardMode);
    document.getElementById("btn-close-board").addEventListener("click", closeBoardMode);
    document.getElementById("btn-board-tab-qr").addEventListener("click", () => switchBoardTab("qr"));
    document.getElementById("btn-board-tab-teams").addEventListener("click", () => switchBoardTab("teams"));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeBoardMode();
    });

    // Стресс-тест алгоритма
    document.getElementById("btn-open-stresstest").addEventListener("click", () => {
      UI.openModal("modal-stresstest");
    });
    document.getElementById("btn-run-stresstest").addEventListener("click", runStressTest100);
  }

  function enter() {
    UI.showScreen("screen-teacher");
    leaveRoom();
    showClassesView();
  }

  function leaveRoom() {
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
    closeBoardMode();
    currentCode = null;
    currentClass = null;
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => UI.toast(successMsg, "success"),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    UI.toast(successMsg, "success");
  }

  // ==================== СПИСОК КЛАССОВ УЧИТЕЛЯ ====================

  async function showClassesView() {
    document.getElementById("teacher-view-classes").classList.remove("hidden");
    document.getElementById("teacher-view-room").classList.add("hidden");

    const listEl = document.getElementById("teacher-classes-list");
    const codes = Storage.getTeacherOwnedCodes();
    const classes = await Storage.listClassesByCodes(codes);

    if (!classes.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🏫</div>
          <h3>У вас пока нет созданных классов</h3>
          <p class="muted">Нажмите «+ Создать класс», чтобы получить уникальный 6-значный код и QR-код для учеников.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = classes.map((cls) => {
      const fmt = window.App.FORMATS[cls.format] || window.App.FORMATS.presentation;
      const count = Object.keys(cls.students || {}).length;
      const teamsCount = (cls.teams || []).length;

      let badge = `<span class="badge badge-blue">⏳ Сбор класса</span>`;
      if (cls.status === "teams_ready") badge = `<span class="badge badge-green">👥 Команд: ${teamsCount}</span>`;
      if (cls.status === "closed") badge = `<span class="badge badge-amber">✅ Проект закрыт</span>`;

      return `
        <div class="project-card">
          <div class="project-card-top">
            <span class="badge badge-sky">${UI.escapeHtml(cls.subject || "Проект")}</span>
            ${badge}
          </div>
          <h3>${UI.escapeHtml(cls.name)}</h3>
          <div class="muted">Код: <strong>${UI.escapeHtml(cls.code)}</strong> · ${UI.escapeHtml(fmt.name)}</div>
          <div class="project-card-footer">
            <span class="muted">Учеников: ${count}</span>
            <button class="btn btn-secondary btn-sm" data-open-class="${UI.escapeHtml(cls.code)}" type="button">
              Открыть класс →
            </button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-open-class]").forEach((btn) => {
      btn.addEventListener("click", () => openClassRoom(btn.dataset.openClass));
    });
  }

  function openCreateClassModal() {
    document.getElementById("input-teacher-name").value = Storage.getTeacherName();
    document.getElementById("input-class-name").value = "";
    document.getElementById("input-class-subject").value = "";

    const fmtSelect = document.getElementById("select-class-format");
    fmtSelect.innerHTML = Object.values(window.App.FORMATS)
      .map((f) => `<option value="${f.id}">${UI.escapeHtml(f.name)}</option>`)
      .join("");

    UI.openModal("modal-create-class");
  }

  async function handleCreateClass() {
    const teacherName = document.getElementById("input-teacher-name").value.trim();
    const className = document.getElementById("input-class-name").value.trim();
    const subject = document.getElementById("input-class-subject").value.trim() || "Проектная работа";
    const format = document.getElementById("select-class-format").value;
    const maxAnchors = Number(document.getElementById("select-max-anchors").value || 4);
    const maxVetoes = Number(document.getElementById("select-max-vetoes").value || 2);

    if (!className) {
      UI.toast("Введите название класса или проекта", "error");
      return;
    }

    Storage.saveTeacherName(teacherName || "Преподаватель");
    const code = UI.generateCode(6);

    const classObj = {
      code,
      name: className,
      subject,
      teacherName: teacherName || "Преподаватель",
      format,
      maxAnchors,
      maxVetoes,
      status: "waiting", // waiting | teams_ready | closed
      createdAt: Date.now(),
      students: {},
      teams: [],
      pastPairs: [],
      roles: {},
      confirmedRoles: {},
      climateAlert: false,
      pulseResponses: {}
    };

    await Storage.createClass(classObj);
    UI.closeModal("modal-create-class");
    UI.toast(`Класс «${className}» создан! Код: ${code}`, "success");
    openClassRoom(code);
  }

  // ==================== УПРАВЛЕНИЕ КЛАССОМ ====================

  function openClassRoom(code) {
    leaveRoom();
    currentCode = code;
    document.getElementById("teacher-view-classes").classList.add("hidden");
    document.getElementById("teacher-view-room").classList.remove("hidden");

    const urlInput = document.getElementById("input-public-url");
    urlInput.value = QR.getDefaultBaseUrl();

    currentUnsub = Storage.subscribeClass(code, (cls) => {
      currentClass = cls;
      if (!cls) return;
      renderClassRoom(cls);
      renderBoardLive(cls);
    });
  }

  function renderRoomQR(cls) {
    const urlInput = document.getElementById("input-public-url").value.trim();
    const payload = QR.buildJoinPayload(cls.code, urlInput);
    QR.renderQR(document.getElementById("room-qr-canvas"), payload);
    document.getElementById("room-qr-caption").textContent =
      /^https?:\/\//i.test(payload) ? "Открывает сайт с автоподстановкой кода" : `Кодирует код класса: ${cls.code}`;

    // Также обновляем QR в режиме доски
    QR.renderQR(document.getElementById("board-qr-box"), payload);
    document.getElementById("board-url-hint").textContent = payload;
  }

  function renderPresenceCounters(cls) {
    const students = Object.values(cls.students || {});
    const active = students.filter((s) => s.present !== false);
    const size = Number(document.getElementById("select-team-size").value || 4);
    const caps = Algo.computeTeamCapacities(active.length, size);

    document.getElementById("room-active-count").textContent = `В игре: ${active.length} из ${students.length}`;
    document.getElementById("room-teams-preview").textContent = caps.length
      ? `Команд: ${caps.length} (${caps.join("+")})`
      : "Команд: 0";
  }

  function renderClassRoom(cls) {
    const fmt = window.App.FORMATS[cls.format] || window.App.FORMATS.presentation;

    document.getElementById("room-subject-badge").textContent = cls.subject || "Проект";
    document.getElementById("room-format-badge").textContent = fmt.name;
    document.getElementById("room-title").textContent = cls.name;
    document.getElementById("room-teacher-meta").textContent =
      `Преподаватель: ${cls.teacherName} · Якорей до ${cls.maxAnchors || 4} · Вето до ${cls.maxVetoes || 2}`;
    document.getElementById("room-code-display").textContent = cls.code;

    const statusPill = document.getElementById("room-status-pill");
    const closeBtn = document.getElementById("btn-close-project");
    if (cls.status === "waiting") {
      statusPill.className = "badge badge-blue";
      statusPill.textContent = "Сбор участников";
      closeBtn.classList.remove("hidden");
    } else if (cls.status === "teams_ready") {
      statusPill.className = "badge badge-green";
      statusPill.textContent = "Команды в работе";
      closeBtn.classList.remove("hidden");
    } else {
      statusPill.className = "badge badge-amber";
      statusPill.textContent = "Проект завершён";
      closeBtn.classList.add("hidden");
    }

    renderRoomQR(cls);
    renderPresenceCounters(cls);

    // Сетка реальных подключившихся учеников (0 при создании!)
    const grid = document.getElementById("teacher-students-grid");
    const students = Object.values(cls.students || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

    if (!students.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📱</div>
          <h3>Пока никто не подключился</h3>
          <p class="muted">Откройте «Режим доски» или передайте ученикам код <strong>${UI.escapeHtml(cls.code)}</strong> — они появятся здесь в реальном времени.</p>
        </div>`;
    } else {
      grid.innerHTML = students.map((s) => {
        const isPresent = s.present !== false;
        const st = UI.getStyleInfo(s.style);
        return `
          <div class="teacher-student-card ${isPresent ? "" : "absent"}" data-toggle-student="${UI.escapeHtml(s.id)}">
            ${UI.avatarHtml(s.avatar, "avatar-sm")}
            <div>
              <div class="teacher-student-name">${UI.escapeHtml(s.name)}</div>
              <div class="teacher-student-sub">
                ${isPresent ? (st ? `${st.emoji} ${st.code}` : "В классе") : "Отсутствует"}
              </div>
            </div>
          </div>
        `;
      }).join("");

      grid.querySelectorAll("[data-toggle-student]").forEach((card) => {
        card.addEventListener("click", () => toggleStudentPresence(card.dataset.toggleStudent));
      });
    }

    // Тихий нейтральный сигнал о климате (без фамилий)
    const climateBox = document.getElementById("teacher-climate-note");
    if (cls.climateAlert) {
      climateBox.classList.remove("hidden");
      climateBox.textContent = "💬 Подсказка по атмосфере: в классе обнаружено повышенное социальное напряжение. Алгоритм мягко учёл это при рассадке.";
    } else {
      climateBox.classList.add("hidden");
    }

    // Готовые команды (чистый вид без технических метрик пузырей/вето!)
    const teamsSection = document.getElementById("teacher-teams-section");
    const teamsGrid = document.getElementById("teacher-teams-grid");
    const assembleBtn = document.getElementById("btn-assemble-teams");
    assembleBtn.disabled = students.filter((s) => s.present !== false).length < 2 || cls.status === "closed";

    if (cls.teams && cls.teams.length > 0) {
      teamsSection.classList.remove("hidden");
      teamsGrid.innerHTML = renderTeamsCardsHtml(cls, fmt);
      document.getElementById("btn-reassemble-teams").classList.toggle("hidden", cls.status === "closed");
    } else {
      teamsSection.classList.add("hidden");
    }

    // Пульс-опрос (если проект завершён)
    const pulseSection = document.getElementById("teacher-pulse-section");
    if (cls.status === "closed") {
      pulseSection.classList.remove("hidden");
      renderPulseStats(cls);
    } else {
      pulseSection.classList.add("hidden");
    }
  }

  function renderTeamsCardsHtml(cls, fmt) {
    const rolesMap = cls.roles || {};
    const confirmedMap = cls.confirmedRoles || {};

    return (cls.teams || []).map((team, idx) => {
      const members = (team.memberIds || []).map((id) => cls.students[id]).filter(Boolean);
      return `
        <div class="team-card">
          <div class="team-card-head">
            <h4>Команда №${idx + 1}</h4>
            <span class="badge badge-sky">${members.length} чел.</span>
          </div>
          ${members.map((m) => {
            const roleId = rolesMap[m.id];
            const roleObj = fmt.roles.find((r) => r.id === roleId);
            const confirmed = !!confirmedMap[m.id];
            return `
              <div class="team-member-line">
                <div class="team-member-left">
                  ${UI.avatarHtml(m.avatar, "avatar-sm")}
                  <span>${UI.escapeHtml(m.name)}</span>
                </div>
                ${roleObj
                  ? `<span class="team-role-pill ${confirmed ? "confirmed" : ""}">
                       ${roleObj.icon} ${UI.escapeHtml(roleObj.name)}${confirmed ? " ✓" : ""}
                     </span>`
                  : `<span class="muted" style="font-size:0.75rem;">Выбирает роль…</span>`
                }
              </div>
            `;
          }).join("")}
        </div>
      `;
    }).join("");
  }

  async function toggleStudentPresence(studentId) {
    if (!currentCode) return;
    await Storage.updateClass(currentCode, (cls) => {
      if (cls.students && cls.students[studentId]) {
        cls.students[studentId].present = cls.students[studentId].present === false ? true : false;
      }
      return cls;
    });
  }

  async function runTeamAssembly() {
    if (!currentClass) return;
    const activeStudents = Object.values(currentClass.students || {}).filter((s) => s.present !== false);
    if (activeStudents.length < 2) {
      UI.toast("Для сборки команд нужно минимум 2 активных ученика", "error");
      return;
    }

    const teamSize = Number(document.getElementById("select-team-size").value || 4);
    const result = Algo.formTeams(activeStudents, {
      teamSize,
      pastPairs: currentClass.pastPairs || []
    });

    await Storage.updateClass(currentCode, (cls) => {
      cls.status = "teams_ready";
      cls.teams = result.teams.map((members, idx) => ({
        id: `team_${idx + 1}`,
        memberIds: members.map((m) => m.id)
      }));
      cls.pastPairs = Array.from(new Set([...(cls.pastPairs || []), ...result.newPairs]));
      cls.climateAlert = !!result.meta.outcastAlert;
      cls.roles = {};
      cls.confirmedRoles = {};
      return cls;
    });

    UI.launchConfetti();
    UI.toast(`Собрано команд: ${result.teams.length}! Ученики уже видят игровое лобби.`, "success");
  }

  async function handleCloseProject() {
    if (!currentCode) return;
    if (!confirm("Закрыть этот проект? Ученикам автоматически откроется короткий пульс-опрос обратной связи.")) {
      return;
    }
    await Storage.updateClass(currentCode, (cls) => {
      cls.status = "closed";
      cls.closedAt = Date.now();
      return cls;
    });
    UI.toast("Проект завершён! Пульс-опрос открыт для учеников.", "success");
  }

  function renderPulseStats(cls) {
    const responses = Object.values(cls.pulseResponses || {});
    document.getElementById("teacher-pulse-count").textContent = `Ответов: ${responses.length}`;
    const container = document.getElementById("teacher-pulse-stats");

    if (!responses.length) {
      container.innerHTML = `<div class="muted">Пока нет ответов. Ученики увидят опрос в разделе «Мои проекты».</div>`;
      return;
    }

    const avg = (key) => (responses.reduce((s, r) => s + (r[key] || 0), 0) / responses.length).toFixed(1);
    const pct = (key) => Math.round((responses.filter((r) => r[key] >= 2).length / responses.length) * 100);

    container.innerHTML = `
      <div class="metric-tile">
        <div class="metric-value good">${avg("comfort")} / 3</div>
        <div class="metric-label">Комфорт в команде (${pct("comfort")}% позитивных)</div>
      </div>
      <div class="metric-tile">
        <div class="metric-value good">${avg("fairness")} / 3</div>
        <div class="metric-label">Честность ролей (${pct("fairness")}% позитивных)</div>
      </div>
      <div class="metric-tile">
        <div class="metric-value">${avg("repeat")} / 3</div>
        <div class="metric-label">Готовность повторить (${pct("repeat")}% «да»)</div>
      </div>
    `;
  }

  // ==================== ПОЛНОЭКРАННЫЙ «РЕЖИМ ДОСКИ» ====================

  function openBoardMode() {
    if (!currentClass) return;
    document.getElementById("board-overlay").classList.remove("hidden");
    renderBoardLive(currentClass);
    switchBoardTab(currentClass.teams && currentClass.teams.length ? "teams" : "qr");
  }

  function closeBoardMode() {
    document.getElementById("board-overlay").classList.add("hidden");
  }

  function switchBoardTab(tab) {
    document.getElementById("btn-board-tab-qr").classList.toggle("active", tab === "qr");
    document.getElementById("btn-board-tab-teams").classList.toggle("active", tab === "teams");
    document.getElementById("board-view-qr").classList.toggle("hidden", tab !== "qr");
    document.getElementById("board-view-teams").classList.toggle("hidden", tab !== "teams");
  }

  function renderBoardLive(cls) {
    if (!cls) return;
    document.getElementById("board-title").textContent = `${cls.name} · ${cls.subject || "Проект"}`;
    document.getElementById("board-code-huge").textContent = cls.code;

    const students = Object.values(cls.students || {});
    document.getElementById("board-live-count").textContent = String(students.length);

    const liveList = document.getElementById("board-live-list");
    if (!students.length) {
      liveList.innerHTML = `<div style="opacity:0.75;font-size:1.1rem;">Ожидаем подключения учеников…</div>`;
    } else {
      liveList.innerHTML = students.map((s) => `
        <div class="board-student-chip">
          ${UI.avatarHtml(s.avatar, "avatar-sm")}
          <span>${UI.escapeHtml(s.name)}</span>
        </div>
      `).join("");
    }

    const fmt = window.App.FORMATS[cls.format] || window.App.FORMATS.presentation;
    const teamsEl = document.getElementById("board-teams-grid");
    if (cls.teams && cls.teams.length) {
      teamsEl.innerHTML = renderTeamsCardsHtml(cls, fmt);
    } else {
      teamsEl.innerHTML = `<div style="opacity:0.8;font-size:1.15rem;">Команды ещё не собраны. Нажмите «Собрать команды» в панели учителя.</div>`;
    }
  }

  // ==================== СТРЕСС-ТЕСТ АЛГОРИТМА (100 ВИРТУАЛЬНЫХ КЛАССОВ) ====================

  function runStressTest100() {
    const btn = document.getElementById("btn-run-stresstest");
    const statusText = document.getElementById("stress-progress-text");
    const fill = document.getElementById("stress-progress-fill");
    const resultsEl = document.getElementById("stress-results");

    btn.disabled = true;
    resultsEl.classList.add("hidden");

    const totalRuns = 100;
    let done = 0;
    let totalBubbles = 0;
    let totalHardVetoes = 0;
    let totalOutcastCases = 0;
    let outcastResolved = 0;
    let totalTimeMs = 0;
    const minTeamScores = [];
    const avgTeamScores = [];

    function runBatch() {
      const batchEnd = Math.min(totalRuns, done + 10);
      for (; done < batchEnd; done++) {
        const { students, hasOutcastScenario } = Algo.generateSyntheticClass(24);
        const res = Algo.formTeams(students, { teamSize: 4, restarts: 35, steps: 140 });
        totalBubbles += res.meta.bubbles;
        totalHardVetoes += res.meta.hardVetoes;
        totalTimeMs += res.meta.durationMs;

        if (hasOutcastScenario) {
          totalOutcastCases++;
          if (res.teams.length > 0 && res.meta.hardVetoes === 0) outcastResolved++;
        }

        const vec = res.meta.leximinVector;
        if (vec.length) {
          minTeamScores.push(vec[0]);
          avgTeamScores.push(vec.reduce((a, b) => a + b, 0) / vec.length);
        }
      }

      const pct = Math.round((done / totalRuns) * 100);
      fill.style.width = `${pct}%`;
      statusText.textContent = `Проверено классов: ${done} / ${totalRuns}`;

      if (done < totalRuns) {
        setTimeout(runBatch, 16);
      } else {
        btn.disabled = false;
        statusText.textContent = "Стресс-тест завершён (100 классов по 24 ученика)";

        const bubbleRate = ((totalBubbles / (totalRuns * 6)) * 100).toFixed(1);
        const vetoRate = ((totalHardVetoes / (totalRuns * 6)) * 100).toFixed(1);
        const avgTime = (totalTimeMs / totalRuns).toFixed(1);
        const meanMin = (minTeamScores.reduce((a, b) => a + b, 0) / minTeamScores.length).toFixed(0);
        const meanAvg = (avgTeamScores.reduce((a, b) => a + b, 0) / avgTeamScores.length).toFixed(0);

        resultsEl.classList.remove("hidden");
        resultsEl.innerHTML = `
          <div class="stress-metrics-grid">
            <div class="metric-tile">
              <div class="metric-value ${totalBubbles === 0 ? "good" : ""}">${bubbleRate}%</div>
              <div class="metric-label">Дружеских «пузырей»</div>
            </div>
            <div class="metric-tile">
              <div class="metric-value ${totalHardVetoes === 0 ? "good" : ""}">${vetoRate}%</div>
              <div class="metric-label">Нарушений тайного вето</div>
            </div>
            <div class="metric-tile">
              <div class="metric-value good">${totalOutcastCases ? Math.round((outcastResolved / totalOutcastCases) * 100) : 100}%</div>
              <div class="metric-label">Разрешено «тупиков изгоя» (${outcastResolved}/${totalOutcastCases})</div>
            </div>
            <div class="metric-tile">
              <div class="metric-value">${avgTime} мс</div>
              <div class="metric-label">Среднее время расчёта</div>
            </div>
          </div>

          <div class="stress-bars">
            <div style="font-weight:900;margin-bottom:10px;">Качество команд по критерию Лексимин (максимум ~144 балла)</div>
            <div class="stress-bar-row">
              <span style="width:140px;">Худшая команда</span>
              <div class="stress-bar-track"><div class="stress-bar-fill" style="width:${Math.min(100, Math.max(10, Math.round((meanMin / 144) * 100)))}%"></div></div>
              <span>${meanMin} б.</span>
            </div>
            <div class="stress-bar-row">
              <span style="width:140px;">Средняя команда</span>
              <div class="stress-bar-track"><div class="stress-bar-fill" style="width:${Math.min(100, Math.max(10, Math.round((meanAvg / 144) * 100)))}%"></div></div>
              <span>${meanAvg} б.</span>
            </div>
          </div>
        `;
      }
    }

    runBatch();
  }

  return {
    bindEvents,
    enter
  };
})();
