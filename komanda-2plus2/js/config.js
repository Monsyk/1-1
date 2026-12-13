/**
 * Конфигурация приложения «Команда 2+2»
 *
 * Чтобы сайт синхронизировался в реальном времени между разными телефонами
 * и компьютером учителя, вставьте ниже ключи из вашего бесплатного проекта
 * Firebase Firestore (подробная инструкция — в файле README.md).
 *
 * Пока поля пустые, сайт автоматически работает в локальном режиме
 * (синхронизация между вкладками одного браузера через BroadcastChannel).
 */
window.App = window.App || {};

window.App.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// 6 круглых векторных аватарок-пёсиков
window.App.AVATARS = [
  {
    id: "corgi",
    name: "Корги",
    bg: "#ffedd5",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#ffedd5"/>
      <polygon points="18,44 26,14 44,34" fill="#f59e0b"/>
      <polygon points="23,40 28,21 39,34" fill="#fed7aa"/>
      <polygon points="82,44 74,14 56,34" fill="#f59e0b"/>
      <polygon points="77,40 72,21 61,34" fill="#fed7aa"/>
      <circle cx="50" cy="57" r="30" fill="#f59e0b"/>
      <ellipse cx="50" cy="65" rx="22" ry="18" fill="#ffffff"/>
      <ellipse cx="50" cy="48" rx="9" ry="12" fill="#ffffff"/>
      <circle cx="38" cy="52" r="4" fill="#1e293b"/>
      <circle cx="62" cy="52" r="4" fill="#1e293b"/>
      <circle cx="39.3" cy="50.7" r="1.4" fill="#fff"/>
      <circle cx="63.3" cy="50.7" r="1.4" fill="#fff"/>
      <ellipse cx="50" cy="61" rx="5.5" ry="4" fill="#1e293b"/>
      <path d="M44 68 Q50 74 56 68" stroke="#1e293b" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <ellipse cx="50" cy="73" rx="4" ry="4.5" fill="#fb7185"/>
    </svg>`
  },
  {
    id: "shiba",
    name: "Сиба-ину",
    bg: "#fef3c7",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#fef3c7"/>
      <polygon points="20,45 27,18 44,36" fill="#d97706"/>
      <polygon points="80,45 73,18 56,36" fill="#d97706"/>
      <circle cx="50" cy="58" r="29" fill="#ea580c"/>
      <path d="M22 62 Q36 52 50 62 Q64 52 78 62 Q75 86 50 87 Q25 86 22 62 Z" fill="#fffbeb"/>
      <circle cx="38" cy="54" r="3.8" fill="#1e293b"/>
      <circle cx="62" cy="54" r="3.8" fill="#1e293b"/>
      <ellipse cx="38" cy="46" rx="3.2" ry="2" fill="#fffbeb"/>
      <ellipse cx="62" cy="46" rx="3.2" ry="2" fill="#fffbeb"/>
      <ellipse cx="50" cy="63" rx="5" ry="3.8" fill="#1e293b"/>
      <path d="M43 70 Q50 75 57 70" stroke="#1e293b" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "husky",
    name: "Хаски",
    bg: "#e0f2fe",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#e0f2fe"/>
      <polygon points="20,44 28,15 44,34" fill="#475569"/>
      <polygon points="80,44 72,15 56,34" fill="#475569"/>
      <circle cx="50" cy="57" r="29" fill="#475569"/>
      <path d="M24 58 Q33 40 46 47 L50 53 L54 47 Q67 40 76 58 Q74 85 50 86 Q26 85 24 58 Z" fill="#ffffff"/>
      <circle cx="38" cy="55" r="4.2" fill="#38bdf8"/>
      <circle cx="62" cy="55" r="4.2" fill="#38bdf8"/>
      <circle cx="38" cy="55" r="2" fill="#0f172a"/>
      <circle cx="62" cy="55" r="2" fill="#0f172a"/>
      <ellipse cx="50" cy="64" rx="5" ry="3.8" fill="#1e293b"/>
      <path d="M44 71 Q50 76 56 71" stroke="#1e293b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "pug",
    name: "Мопс",
    bg: "#f3e8ff",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#f3e8ff"/>
      <ellipse cx="23" cy="44" rx="11" ry="15" transform="rotate(18 23 44)" fill="#44403c"/>
      <ellipse cx="77" cy="44" rx="11" ry="15" transform="rotate(-18 77 44)" fill="#44403c"/>
      <circle cx="50" cy="57" r="29" fill="#e7d3b7"/>
      <ellipse cx="50" cy="66" rx="18" ry="14" fill="#44403c"/>
      <circle cx="36" cy="52" r="5" fill="#1e293b"/>
      <circle cx="64" cy="52" r="5" fill="#1e293b"/>
      <circle cx="37.5" cy="50.5" r="1.7" fill="#fff"/>
      <circle cx="65.5" cy="50.5" r="1.7" fill="#fff"/>
      <ellipse cx="50" cy="62" rx="5" ry="3.5" fill="#1c1917"/>
      <path d="M45 70 Q50 74 55 70" stroke="#e7d3b7" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "beagle",
    name: "Бигль",
    bg: "#dcfce7",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#dcfce7"/>
      <ellipse cx="21" cy="58" rx="11" ry="20" fill="#92400e"/>
      <ellipse cx="79" cy="58" rx="11" ry="20" fill="#92400e"/>
      <circle cx="50" cy="56" r="28" fill="#b45309"/>
      <path d="M44 30 L56 30 L58 58 Q74 62 72 74 Q63 85 50 85 Q37 85 28 74 Q26 62 42 58 Z" fill="#ffffff"/>
      <circle cx="38" cy="52" r="4" fill="#1e293b"/>
      <circle cx="62" cy="52" r="4" fill="#1e293b"/>
      <circle cx="39.2" cy="50.8" r="1.3" fill="#fff"/>
      <circle cx="63.2" cy="50.8" r="1.3" fill="#fff"/>
      <ellipse cx="50" cy="63" rx="5.5" ry="4" fill="#1e293b"/>
      <path d="M44 71 Q50 76 56 71" stroke="#1e293b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "poodle",
    name: "Пудель",
    bg: "#fce7f3",
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#fce7f3"/>
      <circle cx="36" cy="30" r="13" fill="#f472b6"/>
      <circle cx="50" cy="26" r="15" fill="#f472b6"/>
      <circle cx="64" cy="30" r="13" fill="#f472b6"/>
      <circle cx="22" cy="56" r="12" fill="#ec4899"/>
      <circle cx="78" cy="56" r="12" fill="#ec4899"/>
      <circle cx="50" cy="58" r="26" fill="#fbcfe8"/>
      <circle cx="40" cy="53" r="3.8" fill="#1e293b"/>
      <circle cx="60" cy="53" r="3.8" fill="#1e293b"/>
      <ellipse cx="50" cy="63" rx="5" ry="3.8" fill="#1e293b"/>
      <path d="M44 70 Q50 75 56 70" stroke="#1e293b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`
  }
];

window.App.EMPTY_AVATAR_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" fill="#e6f2ff"/>
  <circle cx="50" cy="39" r="16" fill="#93c5fd"/>
  <path d="M22 86 C22 67, 78 67, 78 86" fill="#93c5fd"/>
</svg>`;

// 4 проектных стиля на базе темпераментов Кирси / MBTI
window.App.STYLES = {
  NT: {
    code: "NT",
    title: "Стратег-аналитик",
    emoji: "🧠",
    short: "Видит общую картину, придумывает нестандартные идеи и логику проекта",
    tags: ["Генерация идей", "Логика и структура", "Сложные задачи"]
  },
  SJ: {
    code: "SJ",
    title: "Организатор-планировщик",
    emoji: "📋",
    short: "Следит за сроками, порядком, критериями и доводит работу до идеального вида",
    tags: ["План и дедлайны", "Чёткость", "Проверка деталей"]
  },
  NF: {
    code: "NF",
    title: "Дипломат-коммуникатор",
    emoji: "💬",
    short: "Объединяет команду, чувствует аудиторию и блестяще защищает проект",
    tags: ["Командный дух", "Выступление", "Истории и смыслы"]
  },
  SP: {
    code: "SP",
    title: "Практик-мастер",
    emoji: "🛠️",
    short: "Быстро переходит от слов к делу, собирает прототипы, слайды и решения",
    tags: ["Быстрый результат", "Практика", "Гибкость"]
  }
};

// Экспресс-анкета проектных предпочтений (5 вопросов)
window.App.TEST_QUESTIONS = [
  {
    id: "q1",
    text: "1. Команде дали новую проектную тему. С чего вы начнёте в первые 5 минут?",
    options: [
      { style: "NT", label: "Придумаю необычную концепцию и как всё связать в единую систему" },
      { style: "SJ", label: "Составлю список задач, сроки и проверю требования учителя" },
      { style: "NF", label: "Спрошу у всех, кому что интересно, чтобы всем было комфортно" },
      { style: "SP", label: "Сразу открою редактор или материалы и начну собирать первый черновик" }
    ]
  },
  {
    id: "q2",
    text: "2. До сдачи проекта остался один день, а готово только 70%. Ваши действия?",
    options: [
      { style: "NT", label: "Найду самое важное ядро работы и отрежу лишнее, не теряя смысла" },
      { style: "SJ", label: "Распределю оставшиеся пункты по часам и проверю чек-лист" },
      { style: "NF", label: "Подбодрю команду, помогу разгрузить уставших и отрепетирую речь" },
      { style: "SP", label: "Возьму самый срочный кусок руками и быстро доделаю его сам" }
    ]
  },
  {
    id: "q3",
    text: "3. Какая часть школьного проекта приносит вам больше всего удовольствия?",
    options: [
      { style: "NT", label: "Исследовать закономерности, спорить об идеях и искать неочевидное" },
      { style: "SJ", label: "Навести порядок в фактах, оформить всё аккуратно и без ошибок" },
      { style: "NF", label: "Выступать перед классом, рассказывать историю и вовлекать слушателей" },
      { style: "SP", label: "Делать руками: дизайн, макет, код, монтаж или эксперимент" }
    ]
  },
  {
    id: "q4",
    text: "4. В команде разгорелся спор между двумя идеями. Как вы обычно поступаете?",
    options: [
      { style: "NT", label: "Сравниваю обе идеи по плюсам, минусам и логике результата" },
      { style: "SJ", label: "Проверяю, какая идея реалистичнее и точно уложится в критерии оценки" },
      { style: "NF", label: "Ищу компромисс, чтобы объединить лучшее из обеих и никого не обидеть" },
      { style: "SP", label: "Предлагаю быстро сделать мини-пробу и посмотреть, что работает лучше" }
    ]
  },
  {
    id: "q5",
    text: "5. За что одноклассники чаще всего благодарят вас после защиты?",
    options: [
      { style: "NT", label: "«Без твоей идеи наш проект был бы обычным и скучным»" },
      { style: "SJ", label: "«Ты спас нас от хаоса, всё было сдано вовремя и чётко»" },
      { style: "NF", label: "«Ты круто выступил и держал классную атмосферу в команде»" },
      { style: "SP", label: "«Ты взял и реально всё собрал, пока остальные только обсуждали»" }
    ]
  }
];

// 4 шаблона ролей для игрового лобби
window.App.FORMATS = {
  presentation: {
    id: "presentation",
    name: "Презентация / Доклад",
    roles: [
      { id: "architect", name: "Архитектор идеи", icon: "🧭", desc: "Логика выступления и главные выводы", rec: "NT" },
      { id: "factcheck", name: "Редактор и тайм-кипер", icon: "📋", desc: "Проверка фактов, текста и сроков", rec: "SJ" },
      { id: "speaker", name: "Спикер защиты", icon: "🎤", desc: "Речь, ответы на вопросы жюри и класса", rec: "NF" },
      { id: "designer", name: "Дизайнер слайдов", icon: "🎨", desc: "Оформление, схемы и визуал презентации", rec: "SP" }
    ]
  },
  research: {
    id: "research",
    name: "Исследование / Эксперимент",
    roles: [
      { id: "analyst", name: "Аналитик гипотез", icon: "🔬", desc: "Формулировка гипотезы и анализ данных", rec: "NT" },
      { id: "methodist", name: "Координатор методики", icon: "📐", desc: "План опытов, таблицы и оформление отчёта", rec: "SJ" },
      { id: "presenter", name: "Коммуникатор", icon: "💬", desc: "Опросы, интервью и защита выводов", rec: "NF" },
      { id: "experimenter", name: "Экспериментатор", icon: "⚗️", desc: "Проведение замеров и практических проб", rec: "SP" }
    ]
  },
  prototype: {
    id: "prototype",
    name: "ИТ-прототип / Сайт / Бот",
    roles: [
      { id: "systems", name: "Системный архитектор", icon: "🧩", desc: "Сценарии, логика работы и алгоритм", rec: "NT" },
      { id: "pm", name: "Менеджер задач и QA", icon: "✅", desc: "Дедлайны, тестирование и поиск багов", rec: "SJ" },
      { id: "pitch", name: "Питч-лид и UX-тексты", icon: "🚀", desc: "Понятные тексты и демонстрация продукта", rec: "NF" },
      { id: "builder", name: "Разработчик / Верстальщик", icon: "💻", desc: "Сборка интерфейса и кода прототипа", rec: "SP" }
    ]
  },
  model: {
    id: "model",
    name: "Физический макет / Постер",
    roles: [
      { id: "engineer", name: "Конструктор концепции", icon: "⚙️", desc: "Чертёж, расчёты и принцип работы макета", rec: "NT" },
      { id: "planner", name: "Снабженец и контролёр", icon: "📦", desc: "Материалы, этапы сборки и аккуратность", rec: "SJ" },
      { id: "guide", name: "Экскурсовод проекта", icon: "🗣️", desc: "Рассказ о макете и командная координация", rec: "NF" },
      { id: "maker", name: "Мастер сборки", icon: "🛠️", desc: "Изготовление, склейка и оформление деталей", rec: "SP" }
    ]
  }
};
