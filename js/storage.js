/**
 * Слой хранения и синхронизации в реальном времени.
 *
 * Режим 1 (Облачный — реальные телефоны и ПК):
 *   Активируется автоматически, если в js/config.js указаны ключи Firebase Firestore.
 * Режим 2 (Локальный — без настройки сервера):
 *   Использует localStorage + BroadcastChannel, чтобы сразу тестировать работу
 *   «Учитель в 1-й вкладке ↔ Ученики во 2-й вкладке» прямо сейчас.
 */
window.App = window.App || {};

window.App.Storage = (function () {
  const LS_DB_KEY = "k22_local_classes_v1";
  const LS_STUDENT_KEY = "k22_student_profile_v1";
  const LS_TEACHER_NAME_KEY = "k22_teacher_name_v1";
  const LS_TEACHER_CLASSES_KEY = "k22_teacher_owned_codes_v1";

  let mode = "local"; // "firebase" | "local"
  let db = null;
  let channel = null;
  const listeners = new Map(); // code -> Set<fn>

  function hasFirebaseKeys() {
    const cfg = window.App.FIREBASE_CONFIG;
    return !!(cfg && cfg.apiKey && cfg.projectId);
  }

  async function init() {
    if (hasFirebaseKeys() && window.firebase) {
      try {
        if (!window.firebase.apps.length) {
          window.firebase.initializeApp(window.App.FIREBASE_CONFIG);
        }
        try {
          await window.firebase.auth().signInAnonymously();
        } catch (authErr) {
          console.warn("Firebase anonymous auth skipped/disabled:", authErr.message);
        }
        db = window.firebase.firestore();
        mode = "firebase";
      } catch (err) {
        console.warn("Firebase init failed, falling back to local mode:", err);
        mode = "local";
      }
    }

    if (mode === "local") {
      if ("BroadcastChannel" in window) {
        channel = new BroadcastChannel("komanda_2plus2_sync");
        channel.onmessage = (ev) => {
          if (ev.data && ev.data.code) {
            notifyLocalListeners(ev.data.code);
          }
        };
      }
      window.addEventListener("storage", (ev) => {
        if (ev.key === LS_DB_KEY) {
          listeners.forEach((_, code) => notifyLocalListeners(code));
        }
      });
    }

    updateSyncIndicators();
    return mode;
  }

  function updateSyncIndicators() {
    const landing = document.getElementById("sync-status-landing");
    const dotS = document.getElementById("sync-status-student");
    const dotT = document.getElementById("sync-status-teacher");

    if (mode === "firebase") {
      if (landing) landing.innerHTML = `<span class="sync-dot online"></span> Облачная синхронизация активна (Firebase)`;
      if (dotS) { dotS.className = "sync-dot online"; dotS.title = "Облачная синхронизация (Firebase)"; }
      if (dotT) { dotT.className = "sync-dot online"; dotT.title = "Облачная синхронизация (Firebase)"; }
    } else {
      if (landing) landing.innerHTML = `<span class="sync-dot local"></span> Локальный режим браузера (добавьте ключи Firebase в js/config.js для разных устройств)`;
      if (dotS) { dotS.className = "sync-dot local"; dotS.title = "Локальный режим (синхронизация между вкладками)"; }
      if (dotT) { dotT.className = "sync-dot local"; dotT.title = "Локальный режим (синхронизация между вкладками)"; }
    }
  }

  function readLocalDb() {
    try {
      return JSON.parse(localStorage.getItem(LS_DB_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function writeLocalDb(allClasses, changedCode) {
    localStorage.setItem(LS_DB_KEY, JSON.stringify(allClasses));
    if (channel && changedCode) {
      channel.postMessage({ code: changedCode });
    }
    if (changedCode) {
      notifyLocalListeners(changedCode);
    }
  }

  function notifyLocalListeners(code) {
    const subs = listeners.get(code);
    if (!subs) return;
    const all = readLocalDb();
    const data = all[code] || null;
    subs.forEach((fn) => fn(data));
  }

  // ==================== Профиль ученика и учителя (локально на устройстве) ====================

  function getStudentProfile() {
    try {
      const raw = localStorage.getItem(LS_STUDENT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveStudentProfile(profile) {
    localStorage.setItem(LS_STUDENT_KEY, JSON.stringify(profile));
  }

  function resetStudentData() {
    localStorage.removeItem(LS_STUDENT_KEY);
  }

  function getTeacherName() {
    return localStorage.getItem(LS_TEACHER_NAME_KEY) || "";
  }

  function saveTeacherName(name) {
    localStorage.setItem(LS_TEACHER_NAME_KEY, name || "");
  }

  function getTeacherOwnedCodes() {
    try {
      return JSON.parse(localStorage.getItem(LS_TEACHER_CLASSES_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function addTeacherOwnedCode(code) {
    const list = getTeacherOwnedCodes();
    if (!list.includes(code)) {
      list.unshift(code);
      localStorage.setItem(LS_TEACHER_CLASSES_KEY, JSON.stringify(list));
    }
  }

  // ==================== Операции с классами (Cloud / Local) ====================

  async function getClass(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return null;
    if (mode === "firebase") {
      const snap = await db.collection("classes").doc(clean).get();
      return snap.exists ? snap.data() : null;
    }
    const all = readLocalDb();
    return all[clean] || null;
  }

  async function createClass(classObj) {
    const code = classObj.code.toUpperCase();
    if (mode === "firebase") {
      await db.collection("classes").doc(code).set(classObj);
    } else {
      const all = readLocalDb();
      all[code] = classObj;
      writeLocalDb(all, code);
    }
    addTeacherOwnedCode(code);
    return classObj;
  }

  async function updateClass(code, updaterFn) {
    const clean = String(code || "").trim().toUpperCase();
    if (mode === "firebase") {
      const ref = db.collection("classes").doc(clean);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const current = snap.data();
        const updated = updaterFn(JSON.parse(JSON.stringify(current)));
        if (!updated) return current;
        tx.set(ref, updated);
        return updated;
      });
    }
    const all = readLocalDb();
    if (!all[clean]) return null;
    const updated = updaterFn(JSON.parse(JSON.stringify(all[clean])));
    if (updated) {
      all[clean] = updated;
      writeLocalDb(all, clean);
    }
    return all[clean];
  }

  function subscribeClass(code, callback) {
    const clean = String(code || "").trim().toUpperCase();
    if (mode === "firebase") {
      return db.collection("classes").doc(clean).onSnapshot((snap) => {
        callback(snap.exists ? snap.data() : null);
      });
    }
    if (!listeners.has(clean)) listeners.set(clean, new Set());
    listeners.get(clean).add(callback);
    // Мгновенно отдаём текущее состояние
    const all = readLocalDb();
    callback(all[clean] || null);
    return () => {
      const set = listeners.get(clean);
      if (set) set.delete(callback);
    };
  }

  async function listClassesByCodes(codes) {
    const results = [];
    for (const c of codes) {
      const cls = await getClass(c);
      if (cls) results.push(cls);
    }
    return results;
  }

  return {
    init,
    getMode: () => mode,
    getStudentProfile,
    saveStudentProfile,
    resetStudentData,
    getTeacherName,
    saveTeacherName,
    getTeacherOwnedCodes,
    createClass,
    getClass,
    updateClass,
    subscribeClass,
    listClassesByCodes
  };
})();
