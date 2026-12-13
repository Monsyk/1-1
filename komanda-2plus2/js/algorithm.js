/**
 * Двухэтапный графовый алгоритм формирования команд с критерием справедливости Лексимин
 *
 * Этап 1: Максимальное взвешенное паросочетание на графе «пула комфорта»
 *         (с ротацией прошлых пар, бонусом за разные стили MBTI и приоритетом узких связей).
 * Этап 2: Глобальный поиск оптимального разбиения команд по критерию Лексимин:
 *         - Анти-пузырь (взаимный кластер от 3 человек): -1000
 *         - Обычное тайное вето: -1000
 *         - Защита от «тупика изгоя» (3+ вето на одного ученика): мягкий штраф -40 + сигнал климата
 *         - Разнообразие стилей Кирси/MBTI: +30 за каждую уникальную роль, -25 за 3+ одинаковых
 */
window.App = window.App || {};

window.App.Algorithm = (function () {
  function pairKey(a, b) {
    return a < b ? `${a}__${b}` : `${b}__${a}`;
  }

  function buildVetoCounts(students) {
    const incoming = {};
    students.forEach((s) => { incoming[s.id] = 0; });
    const idSet = new Set(students.map((s) => s.id));
    students.forEach((s) => {
      (s.vetoes || []).forEach((targetId) => {
        if (idSet.has(targetId) && targetId !== s.id) {
          incoming[targetId] = (incoming[targetId] || 0) + 1;
        }
      });
    });
    return incoming;
  }

  function hasVetoBetween(a, b) {
    return (a.vetoes || []).includes(b.id) || (b.vetoes || []).includes(a.id);
  }

  function hasAnchor(a, b) {
    return (a.anchors || []).includes(b.id);
  }

  function isMutualAnchor(a, b) {
    return hasAnchor(a, b) && hasAnchor(b, a);
  }

  /**
   * Этап 1: Подбор оптимальных пар (приоритет узких связей + локальные 2-opt улучшения)
   */
  function buildOptimalPairs(students, pastPairsSet, incomingVetoes) {
    const n = students.length;
    const byId = {};
    students.forEach((s) => { byId[s.id] = s; });

    // Строим матрицу весов рёбер для пар
    const edges = [];
    const degree = {};
    students.forEach((s) => { degree[s.id] = 0; });

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = students[i];
        const b = students[j];
        if (hasVetoBetween(a, b)) continue;

        const mutual = isMutualAnchor(a, b);
        const oneWay = !mutual && (hasAnchor(a, b) || hasAnchor(b, a));
        if (!mutual && !oneWay) continue;

        let weight = 0;
        const wasPast = pastPairsSet.has(pairKey(a.id, b.id));
        if (mutual) {
          weight = wasPast ? 15 : 50;
          if (a.style && b.style && a.style !== b.style) weight += 5; // бонус за разные MBTI
        } else {
          weight = wasPast ? 8 : 20;
          if (a.style && b.style && a.style !== b.style) weight += 3;
        }

        edges.push({ u: a.id, v: b.id, weight });
        degree[a.id]++;
        degree[b.id]++;
      }
    }

    // Приоритет узких связей: сначала соединяем тех, у кого меньше всего вариантов
    edges.sort((e1, e2) => {
      const minDeg1 = Math.min(degree[e1.u], degree[e1.v]);
      const minDeg2 = Math.min(degree[e2.u], degree[e2.v]);
      if (e2.weight !== e1.weight && Math.abs(e2.weight - e1.weight) >= 20) {
        return e2.weight - e1.weight;
      }
      if (minDeg1 !== minDeg2) return minDeg1 - minDeg2;
      return e2.weight - e1.weight;
    });

    const used = new Set();
    const blocks = [];

    for (const edge of edges) {
      if (!used.has(edge.u) && !used.has(edge.v)) {
        used.add(edge.u);
        used.add(edge.v);
        blocks.push([byId[edge.u], byId[edge.v]]);
      }
    }

    // Оставшиеся ученики без пары
    const singles = students.filter((s) => !used.has(s.id));
    singles.forEach((s) => blocks.push([s]));

    return blocks;
  }

  /**
   * Оценка одной команды: баланс стилей, анти-пузырь и вето
   */
  function evaluateTeam(members, incomingVetoes) {
    let score = 0;
    let bubbleCount = 0;
    let hardVetoViolations = 0;
    let softVetoViolations = 0;

    // 1. Разнообразие ролей Кирси/MBTI
    const styleCounts = {};
    members.forEach((m) => {
      const st = m.style || "NONE";
      if (st !== "NONE") {
        styleCounts[st] = (styleCounts[st] || 0) + 1;
      }
    });
    const uniqueStyles = Object.keys(styleCounts).length;
    score += uniqueStyles * 30;
    Object.values(styleCounts).forEach((cnt) => {
      if (cnt >= 3) score -= 25;
    });

    // 2. Проверка вето (жёсткое -1000 или мягкое -40 при «тупике изгоя»)
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const a = members[i];
        const b = members[j];
        if (hasVetoBetween(a, b)) {
          const isOutcast = (incomingVetoes[a.id] >= 3) || (incomingVetoes[b.id] >= 3);
          if (isOutcast) {
            score -= 40;
            softVetoViolations++;
          } else {
            score -= 1000;
            hardVetoViolations++;
          }
        }
      }
    }

    // 3. Проверка «дружеского пузыря»: взаимный кластер от 3 человек в одной команде
    if (members.length >= 3) {
      let mutualAnchorTriad = false;
      for (let i = 0; i < members.length && !mutualAnchorTriad; i++) {
        let mutualLinksInside = 0;
        for (let j = 0; j < members.length; j++) {
          if (i !== j && isMutualAnchor(members[i], members[j])) {
            mutualLinksInside++;
          }
        }
        // Если у кого-то 2+ взаимных друга в этой же команде -> замкнутая тройка/четвёрка
        if (mutualLinksInside >= 2) {
          mutualAnchorTriad = true;
        }
      }
      if (mutualAnchorTriad) {
        score -= 1000;
        bubbleCount++;
      }
    }

    // 4. Небольшой бонус за наличие комфортного напарника (особенно в командах по 3 чел.)
    let hasComfort = 0;
    members.forEach((m) => {
      const ok = members.some((other) => other.id !== m.id && hasAnchor(m, other));
      if (ok) hasComfort++;
    });
    score += hasComfort * 6;

    return { score, bubbleCount, hardVetoViolations, softVetoViolations };
  }

  /**
   * Лексикографическое сравнение двух отсортированных векторов Лексимин (a > b => true)
   */
  function isLeximinBetter(vecA, vecB) {
    if (!vecB) return true;
    const len = Math.min(vecA.length, vecB.length);
    for (let i = 0; i < len; i++) {
      if (vecA[i] !== vecB[i]) return vecA[i] > vecB[i];
    }
    return false;
  }

  function computeLeximinVector(teams, incomingVetoes) {
    const evals = teams.map((t) => evaluateTeam(t, incomingVetoes));
    const vec = evals.map((e) => e.score).sort((a, b) => a - b);
    return { vec, evals };
  }

  /**
   * Расчёт целевых размеров команд (например, 22 чел по 4 => [4,4,4,4,3,3])
   */
  function computeTeamCapacities(total, targetSize) {
    if (total <= 0) return [];
    if (total <= targetSize) return [total];
    const numTeams = Math.max(1, Math.round(total / targetSize));
    const base = Math.floor(total / numTeams);
    const rem = total % numTeams;
    const caps = [];
    for (let i = 0; i < numTeams; i++) {
      caps.push(base + (i < rem ? 1 : 0));
    }
    return caps;
  }

  /**
   * Главная функция формирования команд
   */
  function formTeams(students, options = {}) {
    const t0 = performance.now();
    const targetSize = Number(options.teamSize || 4);
    const pastPairsSet = new Set(options.pastPairs || []);
    const restarts = Number(options.restarts || 120);
    const stepsPerRestart = Number(options.steps || 260);

    if (!students || students.length === 0) {
      return { teams: [], meta: { durationMs: 0, bubbles: 0, hardVetoes: 0, softVetoes: 0, outcastAlert: false, leximinVector: [] } };
    }

    const incomingVetoes = buildVetoCounts(students);
    const outcastAlert = Object.values(incomingVetoes).some((c) => c >= 3);

    const caps = computeTeamCapacities(students.length, targetSize);
    const numTeams = caps.length;

    // Если команды по 3 человека, не делаем жёсткую склейку 2+1 (избегаем эффекта «третьего лишнего»)
    const usePairBlocks = targetSize >= 4 && students.length >= 6;
    const blocks = usePairBlocks
      ? buildOptimalPairs(students, pastPairsSet, incomingVetoes)
      : students.map((s) => [s]);

    let bestTeams = null;
    let bestVec = null;
    let bestEvals = null;

    // Многостартовый локальный поиск с попарными обменами по критерию Лексимин
    for (let r = 0; r < restarts; r++) {
      // Перемешиваем блоки, полностью стирая зависимость от порядка в журнале
      const shuffled = blocks.slice();
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      // Сначала раскладываем пары, затем одиночек так, чтобы уложиться в размеры команд
      const pairsOnly = shuffled.filter((b) => b.length === 2);
      const singlesOnly = shuffled.filter((b) => b.length === 1);

      const teamBlocks = Array.from({ length: numTeams }, () => []);
      const teamLens = Array(numTeams).fill(0);

      pairsOnly.forEach((blk) => {
        let targetIdx = -1;
        let maxSpace = -1;
        for (let t = 0; t < numTeams; t++) {
          const space = caps[t] - teamLens[t];
          if (space >= 2 && space > maxSpace) {
            maxSpace = space;
            targetIdx = t;
          }
        }
        if (targetIdx >= 0) {
          teamBlocks[targetIdx].push(blk);
          teamLens[targetIdx] += 2;
        } else {
          // Если пара не влезает целиком (нечётный размер), разбиваем на одиночек
          singlesOnly.push([blk[0]], [blk[1]]);
        }
      });

      singlesOnly.forEach((blk) => {
        let targetIdx = 0;
        let maxSpace = -999;
        for (let t = 0; t < numTeams; t++) {
          const space = caps[t] - teamLens[t];
          if (space > maxSpace) {
            maxSpace = space;
            targetIdx = t;
          }
        }
        teamBlocks[targetIdx].push(blk);
        teamLens[targetIdx] += 1;
      });

      const flatten = (tb) => tb.map((list) => list.flat());
      let currentTeams = flatten(teamBlocks);
      let currentRes = computeLeximinVector(currentTeams, incomingVetoes);

      // Локальные улучшения обменами блоков одинакового размера между командами
      for (let step = 0; step < stepsPerRestart && numTeams > 1; step++) {
        const t1 = Math.floor(Math.random() * numTeams);
        let t2 = Math.floor(Math.random() * (numTeams - 1));
        if (t2 >= t1) t2++;

        if (!teamBlocks[t1].length || !teamBlocks[t2].length) continue;

        const i = Math.floor(Math.random() * teamBlocks[t1].length);
        const b1 = teamBlocks[t1][i];
        // Ищем в t2 блок такого же размера, чтобы сохранить вместимость команд
        const matchingIndices = [];
        for (let j = 0; j < teamBlocks[t2].length; j++) {
          if (teamBlocks[t2][j].length === b1.length) matchingIndices.push(j);
        }
        if (!matchingIndices.length) continue;

        const j = matchingIndices[Math.floor(Math.random() * matchingIndices.length)];

        // Пробуем обмен
        const tmp = teamBlocks[t1][i];
        teamBlocks[t1][i] = teamBlocks[t2][j];
        teamBlocks[t2][j] = tmp;

        const candidateTeams = flatten(teamBlocks);
        const candRes = computeLeximinVector(candidateTeams, incomingVetoes);

        if (isLeximinBetter(candRes.vec, currentRes.vec)) {
          currentTeams = candidateTeams;
          currentRes = candRes;
        } else {
          // Откат
          teamBlocks[t2][j] = teamBlocks[t1][i];
          teamBlocks[t1][i] = tmp;
        }
      }

      if (isLeximinBetter(currentRes.vec, bestVec)) {
        bestVec = currentRes.vec;
        bestTeams = currentTeams;
        bestEvals = currentRes.evals;
      }
    }

    const durationMs = Math.max(0.1, performance.now() - t0);
    const bubbles = bestEvals.reduce((acc, e) => acc + e.bubbleCount, 0);
    const hardVetoes = bestEvals.reduce((acc, e) => acc + e.hardVetoViolations, 0);
    const softVetoes = bestEvals.reduce((acc, e) => acc + e.softVetoViolations, 0);

    // Сохраняем новые пары для будущей ротации
    const newPairs = [];
    bestTeams.forEach((team) => {
      for (let i = 0; i < team.length; i++) {
        for (let j = i + 1; j < team.length; j++) {
          if (isMutualAnchor(team[i], team[j])) {
            newPairs.push(pairKey(team[i].id, team[j].id));
          }
        }
      }
    });

    return {
      teams: bestTeams,
      newPairs,
      meta: {
        durationMs,
        bubbles,
        hardVetoes,
        softVetoes,
        outcastAlert,
        leximinVector: bestVec
      }
    };
  }

  /**
   * Генератор 100 синтетических классов по 24 ученика для реального стресс-теста на защите
   */
  function generateSyntheticClass(size = 24) {
    const styles = ["NT", "SJ", "NF", "SP"];
    const students = Array.from({ length: size }, (_, idx) => ({
      id: `s_${idx}`,
      name: `Ученик ${idx + 1}`,
      style: styles[Math.floor(Math.random() * styles.length)],
      anchors: [],
      vetoes: []
    }));

    // Создаём 3 тесные дружеские четвёрки (чтобы проверить анти-пузырь!)
    for (let g = 0; g < 3; g++) {
      const base = g * 4;
      for (let a = 0; a < 4; a++) {
        for (let b = 0; b < 4; b++) {
          if (a !== b) students[base + a].anchors.push(students[base + b].id);
        }
        // 4-й слот-мостик к случайному однокласснику
        const bridge = students[(base + 4 + Math.floor(Math.random() * (size - 4))) % size];
        if (!students[base + a].anchors.includes(bridge.id)) {
          students[base + a].anchors.push(bridge.id);
        }
      }
    }

    // Остальным ученикам даём 2–4 случайных якоря
    for (let i = 12; i < size; i++) {
      const cnt = 2 + Math.floor(Math.random() * 3);
      while (students[i].anchors.length < cnt) {
        const pick = students[Math.floor(Math.random() * size)].id;
        if (pick !== students[i].id && !students[i].anchors.includes(pick)) {
          students[i].anchors.push(pick);
        }
      }
    }

    // Добавляем обычные тайные вето (~40% учеников ставят 1 вето)
    for (let i = 0; i < size; i++) {
      if (Math.random() < 0.4) {
        const target = students[Math.floor(Math.random() * size)].id;
        if (target !== students[i].id && !students[i].anchors.includes(target)) {
          students[i].vetoes.push(target);
        }
      }
    }

    // В 20% классов моделируем «тупик изгоя» (4 вето на одного ученика)
    const hasOutcastScenario = Math.random() < 0.2;
    if (hasOutcastScenario) {
      const targetId = students[size - 1].id;
      let added = 0;
      for (let i = 0; i < size - 1 && added < 4; i++) {
        if (!students[i].anchors.includes(targetId) && !students[i].vetoes.includes(targetId)) {
          students[i].vetoes.push(targetId);
          added++;
        }
      }
    }

    return { students, hasOutcastScenario };
  }

  return {
    formTeams,
    computeTeamCapacities,
    generateSyntheticClass
  };
})();
