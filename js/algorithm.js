/**
 * =============================================================================
 * МАТЕМАТИЧЕСКОЕ ЯДРО «КОМАНДА 2+2»
 * Двухэтапный графовый алгоритм формирования проектных команд
 * с критерием справедливости Лексимин (Leximin)
 * =============================================================================
 *
 * Реализованные правила и социально-психологические предохранители:
 *
 * 1. Независимость от порядка списка (Order-Bias Elimination):
 *    Перед расчётом входной список активных учеников перемешивается (Fisher–Yates),
 *    а поиск ведётся глобально по всему классу.
 *
 * 2. Защита от «тупика изгоя» (Outcast Deadlock Protection):
 *    - Обычное тайное вето (у обоих < 3 входящих вето): жёсткий штраф -1000.
 *    - Если на одного ученика поступило >= 3 вето от активных одноклассников,
 *      его вето автоматически смягчаются до -40 за каждое, чтобы алгоритм никогда
 *      не заходил в тупик и подбирал команду с минимумом трений.
 *    - Учителю передаётся скрытый нейтральный флаг climateAlert (без фамилий).
 *
 * 3. Этап 1 — Максимальное взвешенное паросочетание на графе «пула комфорта»:
 *    - Взаимный якорь (А ↔ Б), разные стили Кирси/MBTI:       +55
 *    - Взаимный якорь (А ↔ Б), одинаковые / неизвестные:      +50
 *    - Повторная пара с прошлого проекта (ротация пар):       +15 (+18 при разных MBTI)
 *    - Односторонний якорь (А → Б, мостик для одиночек):      +20 (+22 при разных MBTI)
 *    - Приоритет «узких связей»: ученики с наименьшим числом связей
 *      получают приоритет при соединении в пары.
 *    - Поиск увеличивающих путей (Augmenting Paths, длина 1 и 3) + 2-opt по рёбрам.
 *    - АВТООТКЛЮЧЕНИЕ при размере команды = 3: жёсткая склейка пар отключается,
 *      чтобы не возникал эффект «третьего лишнего» (2 + 1).
 *
 * 4. Этап 2 — Глобальная оптимизация по критерию справедливости Лексимин:
 *    - Уникальный стиль Кирси/MBTI (NT, SJ, NF, SP):          +30 за каждый (до +120)
 *    - Перекос ролей (3+ одинаковых стиля в команде):         -25 (при 4 одинаковых: -40)
 *    - «Дружеский пузырь» (связный взаимный кластер >= 3):    -1000 (жёсткий запрет)
 *    - Односторонняя закрытая тройка (квази-пузырь):          -300
 *    - Нарушение обычного тайного вето:                       -1000
 *    - Мягкое вето (режим «тупика изгоя»):                    -40
 *    - Ротация состава между проектами (повторная пара):      -12
 *    - Комфорт + анти-изоляция «2 + 1» в тройках.
 *    - Для парных классов (<= 14 блоков, ~до 28 учеников):
 *      Точный метод ветвей и границ (Branch and Bound) с каноническим
 *      устранением симметрии и мгновенным отсечением плохих веток.
 *    - Для больших классов, троек (size=3), пятёрок/шестёрок или аварийной
 *      расклейки тупиковых пар: целенаправленный Лексимин-поиск (2-opt + 3-циклы).
 *
 * 5. Автоматическая «Карта рисков» и микро-ледокол для каждой команды.
 */
window.App = window.App || {};

window.App.Algorithm = (function () {
  // ---- Константы матрицы весов ----
  const WEIGHTS = {
    // Этап 1: паросочетание
    PAIR_MUTUAL_DIFF_MBTI: 55,
    PAIR_MUTUAL_SAME_MBTI: 50,
    PAIR_MUTUAL_ROTATED_DIFF: 18,
    PAIR_MUTUAL_ROTATED_SAME: 15,
    PAIR_ONEWAY_DIFF_MBTI: 22,
    PAIR_ONEWAY_SAME_MBTI: 20,
    PAIR_ONEWAY_ROTATED: 8,

    // Этап 2: оценка команды
    UNIQUE_MBTI_BONUS: 30,
    SKEW_3_PENALTY: -25,
    SKEW_4_PENALTY: -40,
    HARD_BUBBLE_PENALTY: -1000,
    SOFT_CLIQUE_PENALTY: -300,
    HARD_VETO_PENALTY: -1000,
    OUTCAST_VETO_PENALTY: -40,
    OUTCAST_VETO_THRESHOLD: 3,

    // Комфорт и ротация
    COMFORT_MUTUAL_BONUS: 8,
    COMFORT_ONEWAY_BONUS: 5,
    COMFORT_TRIAD_BONUS: 14,
    THIRD_WHEEL_PENALTY: -15,
    ROTATION_REPEAT_PENALTY: -12
  };

  // Короткие микро-ледоколы (30 секунд), чтобы пары в схеме 2+2 сразу разговорились
  const ICEBREAKERS = [
    "За 30 секунд придумайте смешное кодовое название для вашей команды.",
    "Найдите одну вещь (фильм, игру или еду), которая нравится вам всем.",
    "Назовите по одной суперспособности, которая пригодится именно в этом проекте.",
    "Договоритесь, какой эмодзи станет официальным талисманом вашей команды.",
    "Быстрый вопрос: если бы ваш проект был стартапом на миллион, как бы он назывался?",
    "Найдите одну школьную мелочь, которая одинаково раздражает всю команду."
  ];

  function pairKey(a, b) {
    return a < b ? `${a}__${b}` : `${b}__${a}`;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * 1. Очистка входных данных и построение быстрых структур смежности (O(1) проверки)
   */
  function buildGraphContext(rawStudents, pastPairsList) {
    // Перемешиваем порядок учеников, чтобы полностью убрать зависимость от алфавита/журнала
    const students = shuffleArray(rawStudents).map((s, idx) => ({
      idx,
      id: String(s.id),
      name: s.name || `Ученик ${idx + 1}`,
      avatar: s.avatar || "corgi",
      style: s.style && ["NT", "SJ", "NF", "SP"].includes(s.style) ? s.style : null,
      rawAnchors: Array.isArray(s.anchors) ? s.anchors.map(String) : [],
      rawVetoes: Array.isArray(s.vetoes) ? s.vetoes.map(String) : [],
      original: s
    }));

    const n = students.length;
    const idToIdx = new Map();
    students.forEach((s, idx) => idToIdx.set(s.id, idx));

    // Матрицы смежности: anchors[i][j] = 1, vetoes[i][j] = 1
    const anchorMat = Array.from({ length: n }, () => new Uint8Array(n));
    const vetoMat = Array.from({ length: n }, () => new Uint8Array(n));
    const mutualAnchorMat = Array.from({ length: n }, () => new Uint8Array(n));
    const anyVetoMat = Array.from({ length: n }, () => new Uint8Array(n));
    const pastPairMat = Array.from({ length: n }, () => new Uint8Array(n));
    const incomingVetoes = new Int32Array(n);
    const comfortDegree = new Int32Array(n);

    // Заполняем вето (приоритет безопасности выше якорей)
    for (let i = 0; i < n; i++) {
      const seenVeto = new Set();
      for (const targetId of students[i].rawVetoes) {
        const j = idToIdx.get(targetId);
        if (j !== undefined && j !== i && !seenVeto.has(j)) {
          seenVeto.add(j);
          vetoMat[i][j] = 1;
          anyVetoMat[i][j] = 1;
          anyVetoMat[j][i] = 1;
          incomingVetoes[j]++;
        }
      }
    }

    // Заполняем якоря (исключаем самоссылки и пары с вето)
    for (let i = 0; i < n; i++) {
      const seenAnchor = new Set();
      for (const targetId of students[i].rawAnchors) {
        const j = idToIdx.get(targetId);
        if (j !== undefined && j !== i && !seenAnchor.has(j) && !vetoMat[i][j]) {
          seenAnchor.add(j);
          anchorMat[i][j] = 1;
        }
      }
    }

    // Взаимные якоря и степени «узких связей»
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (anchorMat[i][j] && anchorMat[j][i] && !anyVetoMat[i][j]) {
          mutualAnchorMat[i][j] = 1;
          mutualAnchorMat[j][i] = 1;
        }
        if ((anchorMat[i][j] || anchorMat[j][i]) && !anyVetoMat[i][j]) {
          comfortDegree[i]++;
          comfortDegree[j]++;
        }
      }
    }

    // История прошлых пар (ротация между проектами)
    const pastSet = new Set(pastPairsList || []);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (pastSet.has(pairKey(students[i].id, students[j].id))) {
          pastPairMat[i][j] = 1;
          pastPairMat[j][i] = 1;
        }
      }
    }

    // Определяем режим «тупика изгоя» (>= 3 входящих вето)
    const isOutcast = new Uint8Array(n);
    let outcastAlert = false;
    for (let i = 0; i < n; i++) {
      if (incomingVetoes[i] >= WEIGHTS.OUTCAST_VETO_THRESHOLD) {
        isOutcast[i] = 1;
        outcastAlert = true;
      }
    }

    return {
      n,
      students,
      idToIdx,
      anchorMat,
      vetoMat,
      mutualAnchorMat,
      anyVetoMat,
      pastPairMat,
      incomingVetoes,
      comfortDegree,
      isOutcast,
      outcastAlert
    };
  }

  /**
   * 2. Умный расчёт размеров команд для любого класса и выбора учителя (2, 3, 4, 5, 6)
   *    Гарантия: никогда не создаёт команду из 1 человека (при total >= 2).
   *    Пример: 22 чел. по 4 -> [4, 4, 4, 4, 3, 3]
   */
  function computeTeamCapacities(total, targetSize) {
    const n = Number(total || 0);
    const k = Math.max(2, Math.min(6, Number(targetSize || 4)));
    if (n <= 0) return [];
    if (n <= k) return [n];

    // Подбираем число команд так, чтобы все команды были максимально близки к k
    // и размер каждой команды был >= 2.
    const minTeams = Math.max(n >= 4 ? 2 : 1, Math.floor(n / (k + 1)));
    const maxTeams = Math.max(1, Math.floor(n / 2));

    let bestCaps = null;
    let bestCost = Infinity;

    for (let t = Math.max(1, minTeams); t <= maxTeams; t++) {
      const base = Math.floor(n / t);
      const rem = n % t;
      if (base < 2) continue;

      const maxSize = base + (rem > 0 ? 1 : 0);
      const minSize = base;

      // Оцениваем отклонение от целевого размера k
      let cost = 0;
      for (let i = 0; i < t; i++) {
        const sz = base + (i < rem ? 1 : 0);
        const diff = Math.abs(sz - k);
        cost += diff * diff * 10;
        // Слегка предпочитаем недобор на 1 (например 4+4+4+4+3+3), чем перебор на 1,
        // если отклонение одинаково по сумме квадратов
        if (sz > k) cost += 2;
      }
      // Сильный штраф, если размер ушёл дальше чем на +-1 от k (когда можно ближе)
      if (maxSize > k + 1 || minSize < k - 1) cost += 1000;

      if (cost < bestCost) {
        bestCost = cost;
        bestCaps = [];
        for (let i = 0; i < t; i++) {
          bestCaps.push(base + (i < rem ? 1 : 0));
        }
      }
    }

    if (!bestCaps) {
      const numTeams = Math.max(1, Math.round(n / k));
      const base = Math.floor(n / numTeams);
      const rem = n % numTeams;
      bestCaps = Array.from({ length: numTeams }, (_, i) => base + (i < rem ? 1 : 0));
    }

    return bestCaps;
  }

  /**
   * 3. ЭТАП 1 — Максимальное взвешенное паросочетание на графе «пула комфорта»
   *    с приоритетом «узких связей» и улучшением увеличивающими путями (Augmenting Paths)
   */
  function buildStage1Pairs(ctx) {
    const { n, students, anchorMat, mutualAnchorMat, anyVetoMat, pastPairMat, comfortDegree } = ctx;

    // Строим матрицу весов рёбер для пар
    const edgeWeight = Array.from({ length: n }, () => new Float64Array(n).fill(-1));
    const candidateEdges = [];

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        // Не склеиваем в пару учеников с любым вето
        if (anyVetoMat[i][j]) continue;

        const mutual = mutualAnchorMat[i][j] === 1;
        const oneWay = !mutual && (anchorMat[i][j] === 1 || anchorMat[j][i] === 1);
        if (!mutual && !oneWay) continue;

        const diffMbti = !!(students[i].style && students[j].style && students[i].style !== students[j].style);
        const rotated = pastPairMat[i][j] === 1;

        let baseW = 0;
        if (mutual) {
          if (rotated) {
            baseW = diffMbti ? WEIGHTS.PAIR_MUTUAL_ROTATED_DIFF : WEIGHTS.PAIR_MUTUAL_ROTATED_SAME;
          } else {
            baseW = diffMbti ? WEIGHTS.PAIR_MUTUAL_DIFF_MBTI : WEIGHTS.PAIR_MUTUAL_SAME_MBTI;
          }
        } else {
          if (rotated) {
            baseW = WEIGHTS.PAIR_ONEWAY_ROTATED;
          } else {
            baseW = diffMbti ? WEIGHTS.PAIR_ONEWAY_DIFF_MBTI : WEIGHTS.PAIR_ONEWAY_SAME_MBTI;
          }
        }

        // Приоритет «узких связей» (tie-breaker до +1.99 балла — не ломает главные классы весов,
        // но гарантирует, что ученики с 1–2 друзьями получают пару первыми)
        const narrowBonus = (1 / Math.max(1, comfortDegree[i])) + (1 / Math.max(1, comfortDegree[j]));
        const totalW = baseW + narrowBonus * 0.9;

        edgeWeight[i][j] = totalW;
        edgeWeight[j][i] = totalW;
        candidateEdges.push({ u: i, v: j, w: totalW });
      }
    }

    // Стартовое паросочетание: сортируем по убыванию веса (включая приоритет узких связей)
    candidateEdges.sort((a, b) => b.w - a.w);
    const mate = new Int32Array(n).fill(-1);

    for (const e of candidateEdges) {
      if (mate[e.u] === -1 && mate[e.v] === -1) {
        mate[e.u] = e.v;
        mate[e.v] = e.u;
      }
    }

    // Оптимизация паросочетания увеличивающими путями (длина 3: freeU - a == b - freeV)
    // и перекрёстными обменами (2-opt: a==b, c==d -> a==c, b==d) до полной сходимости
    let improved = true;
    let guard = 0;
    while (improved && guard < 80) {
      improved = false;
      guard++;

      // 3a. Увеличивающий путь длины 3: u(свободен) — a == b — v(свободен)
      for (let u = 0; u < n; u++) {
        if (mate[u] !== -1) continue;
        for (let a = 0; a < n; a++) {
          if (edgeWeight[u][a] < 0) continue;
          const b = mate[a];
          if (b === -1) {
            // Прямое соединение двух свободных вершин (путь длины 1)
            mate[u] = a;
            mate[a] = u;
            improved = true;
            break;
          }
          // Ищем свободную вершину v, соединённую с b
          let bestV = -1;
          let bestGain = 1e-6;
          for (let v = 0; v < n; v++) {
            if (v === u || mate[v] !== -1) continue;
            if (edgeWeight[b][v] < 0) continue;
            const gain = edgeWeight[u][a] + edgeWeight[b][v] - edgeWeight[a][b];
            if (gain > bestGain) {
              bestGain = gain;
              bestV = v;
            }
          }
          if (bestV !== -1) {
            mate[u] = a; mate[a] = u;
            mate[b] = bestV; mate[bestV] = b;
            improved = true;
            break;
          }
          // Замена одного конца пары: u — a выгоднее, чем a == b (освобождаем b)
          if (edgeWeight[u][a] > edgeWeight[a][b] + 1e-6) {
            mate[b] = -1;
            mate[u] = a;
            mate[a] = u;
            improved = true;
            break;
          }
        }
      }

      // 3b. Перекрёстный 2-opt обмен между двумя существующими парами (a==b и c==d)
      for (let a = 0; a < n; a++) {
        const b = mate[a];
        if (b === -1 || b < a) continue;
        for (let c = a + 1; c < n; c++) {
          const d = mate[c];
          if (d === -1 || d < c || c === b || d === a) continue;

          const curW = edgeWeight[a][b] + edgeWeight[c][d];
          if (edgeWeight[a][c] >= 0 && edgeWeight[b][d] >= 0) {
            if (edgeWeight[a][c] + edgeWeight[b][d] > curW + 1e-6) {
              mate[a] = c; mate[c] = a;
              mate[b] = d; mate[d] = b;
              improved = true;
              break;
            }
          }
          if (edgeWeight[a][d] >= 0 && edgeWeight[b][c] >= 0) {
            if (edgeWeight[a][d] + edgeWeight[b][c] > curW + 1e-6) {
              mate[a] = d; mate[d] = a;
              mate[b] = c; mate[c] = b;
              improved = true;
              break;
            }
          }
        }
      }
    }

    // Собираем итоговые блоки: пары [u, v] и одиночки [u]
    const visited = new Uint8Array(n);
    const blocks = [];
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      if (mate[i] !== -1) {
        const j = mate[i];
        visited[i] = 1;
        visited[j] = 1;
        blocks.push([i, j]);
      } else {
        visited[i] = 1;
        blocks.push([i]);
      }
    }

    return blocks;
  }

  /**
   * 4. Единая функция оценки одной команды S(Команда_i)
   *    Работает по индексам учеников (максимальная скорость для Branch-and-Bound!)
   */
  function evaluateTeamIndices(memberIndices, ctx, targetSize) {
    const m = memberIndices.length;
    const { students, anchorMat, mutualAnchorMat, anyVetoMat, pastPairMat, isOutcast } = ctx;

    let score = 0;
    let bubbleCount = 0;
    let hardVetoViolations = 0;
    let softVetoViolations = 0;
    let rotatedPairsCount = 0;

    // 4.1. Баланс стилей Кирси / MBTI
    let cNT = 0, cSJ = 0, cNF = 0, cSP = 0;
    for (let i = 0; i < m; i++) {
      const st = students[memberIndices[i]].style;
      if (st === "NT") cNT++;
      else if (st === "SJ") cSJ++;
      else if (st === "NF") cNF++;
      else if (st === "SP") cSP++;
    }
    const uniqueStyles = (cNT > 0 ? 1 : 0) + (cSJ > 0 ? 1 : 0) + (cNF > 0 ? 1 : 0) + (cSP > 0 ? 1 : 0);
    score += uniqueStyles * WEIGHTS.UNIQUE_MBTI_BONUS;

    // Штраф за перекос ролей (3+ одинаковых стиля в одной команде)
    const counts = [cNT, cSJ, cNF, cSP];
    for (let k = 0; k < 4; k++) {
      if (counts[k] === 3) score += WEIGHTS.SKEW_3_PENALTY;
      else if (counts[k] >= 4) score += WEIGHTS.SKEW_4_PENALTY;
    }

    // 4.2. Проверка тайного вето и ротации прошлых пар
    for (let i = 0; i < m; i++) {
      const u = memberIndices[i];
      for (let j = i + 1; j < m; j++) {
        const v = memberIndices[j];
        if (anyVetoMat[u][v]) {
          if (isOutcast[u] || isOutcast[v]) {
            score += WEIGHTS.OUTCAST_VETO_PENALTY;
            softVetoViolations++;
          } else {
            score += WEIGHTS.HARD_VETO_PENALTY;
            hardVetoViolations++;
          }
        }
        if (pastPairMat[u][v]) {
          score += WEIGHTS.ROTATION_REPEAT_PENALTY;
          rotatedPairsCount++;
        }
      }
    }

    // 4.3. Проверка «дружеского пузыря»:
    // Любая связная компонента взаимных якорей размером >= 3 внутри одной команды -> -1000
    if (m >= 3) {
      const compVisited = new Uint8Array(m);
      for (let i = 0; i < m; i++) {
        if (compVisited[i]) continue;
        // BFS внутри команды по рёбрам mutualAnchorMat
        const queue = [i];
        compVisited[i] = 1;
        let compSize = 0;
        while (queue.length > 0) {
          const cur = queue.pop();
          compSize++;
          const u = memberIndices[cur];
          for (let nxt = 0; nxt < m; nxt++) {
            if (!compVisited[nxt] && mutualAnchorMat[u][memberIndices[nxt]]) {
              compVisited[nxt] = 1;
              queue.push(nxt);
            }
          }
        }
        if (compSize >= 3) {
          bubbleCount++;
          score += WEIGHTS.HARD_BUBBLE_PENALTY;
        }
      }

      // Дополнительная проверка «квази-пузыря» (3+ человек, каждый из которых отметил >= 2 внутри команды)
      if (bubbleCount === 0 && m >= 4) {
        let tightlyLinked = 0;
        for (let i = 0; i < m; i++) {
          const u = memberIndices[i];
          let outDegInside = 0;
          for (let j = 0; j < m; j++) {
            if (i !== j && anchorMat[u][memberIndices[j]]) outDegInside++;
          }
          if (outDegInside >= 2) tightlyLinked++;
        }
        if (tightlyLinked >= 3) {
          score += WEIGHTS.SOFT_CLIQUE_PENALTY;
        }
      }
    }

    // 4.4. Комфорт внутри команды и защита от «третьего лишнего» (2 + 1) при размере 3
    let mutualPairInside = false;
    let isolatedCount = 0;
    for (let i = 0; i < m; i++) {
      const u = memberIndices[i];
      let hasMutual = false;
      let hasOneWay = false;
      for (let j = 0; j < m; j++) {
        if (i === j) continue;
        const v = memberIndices[j];
        if (mutualAnchorMat[u][v]) {
          hasMutual = true;
          mutualPairInside = true;
        } else if (anchorMat[u][v] || anchorMat[v][u]) {
          hasOneWay = true;
        }
      }
      if (targetSize === 3) {
        if (hasMutual || hasOneWay) score += WEIGHTS.COMFORT_TRIAD_BONUS;
        else isolatedCount++;
      } else {
        if (hasMutual) score += WEIGHTS.COMFORT_MUTUAL_BONUS;
        else if (hasOneWay) score += WEIGHTS.COMFORT_ONEWAY_BONUS;
      }
    }

    // Штраф за эффект «третьего лишнего» в тройке (двое взаимных друзей + один чужой без связей)
    if (m === 3 && mutualPairInside && isolatedCount === 1) {
      score += WEIGHTS.THIRD_WHEEL_PENALTY;
    }

    return { score, bubbleCount, hardVetoViolations, softVetoViolations, rotatedPairsCount };
  }

  /**
   * Лексикографическое сравнение двух отсортированных по возрастанию векторов Лексимин.
   * Возвращает true, если vecA строго лучше vecB (максимизируем самую слабую команду!).
   */
  function isLeximinBetter(vecA, vecB) {
    if (!vecB) return true;
    const len = Math.min(vecA.length, vecB.length);
    for (let i = 0; i < len; i++) {
      if (vecA[i] !== vecB[i]) return vecA[i] > vecB[i];
    }
    return false;
  }

  function evaluatePartition(teamsIndices, ctx, targetSize) {
    const evals = teamsIndices.map((t) => evaluateTeamIndices(t, ctx, targetSize));
    const vec = evals.map((e) => e.score).sort((a, b) => a - b);
    return { vec, evals };
  }

  /**
   * 5A. ЭТАП 2 (Точный поиск) — Метод ветвей и границ (Branch and Bound)
   *     Идеален для схемы 2+2 (например, 24 ученика -> 12 пар -> 10 395 разбиений на 6 команд).
   *     Использует каноническое устранение симметрии и мгновенное отсечение веток.
   */
  function solveExactBranchAndBound(blocks, caps, ctx, targetSize, timeBudgetMs = 65) {
    const numTeams = caps.length;
    const numBlocks = blocks.length;
    const startTime = performance.now();

    // Сортируем вместимости по убыванию, а блоки — пары вперёд
    const sortedCaps = caps.slice().sort((a, b) => b - a);
    const sortedBlocks = blocks.slice().sort((a, b) => b.length - a.length);

    // Проверка: помещаются ли блоки в заданные вместимости без расклейки
    const pairsCount = sortedBlocks.filter((b) => b.length === 2).length;
    const maxPairSlots = sortedCaps.reduce((acc, c) => acc + Math.floor(c / 2), 0);
    if (pairsCount > maxPairSlots) return null;

    const currentTeams = Array.from({ length: numTeams }, () => []);
    const currentLens = new Int32Array(numTeams);
    const finishedScores = new Float64Array(numTeams);
    const finishedMask = new Uint8Array(numTeams);

    let bestTeams = null;
    let bestVec = null;
    let nodesVisited = 0;
    let timedOut = false;

    function dfs(blockIdx, currentMinFinished) {
      nodesVisited++;
      if ((nodesVisited & 1023) === 0 && (performance.now() - startTime) > timeBudgetMs) {
        timedOut = true;
        return;
      }
      if (timedOut) return;

      // Если уже собранная команда строго хуже худшей команды в лучшем решении — ОТСЕКАЕМ ВЕТКУ!
      if (bestVec && currentMinFinished < bestVec[0]) {
        return;
      }

      if (blockIdx === numBlocks) {
        const vec = Array.from(finishedScores).sort((a, b) => a - b);
        if (isLeximinBetter(vec, bestVec)) {
          bestVec = vec;
          bestTeams = currentTeams.map((t) => t.slice());
        }
        return;
      }

      const blk = sortedBlocks[blockIdx];
      const blkLen = blk.length;
      const triedEmptyWithCap = new Set();

      for (let t = 0; t < numTeams; t++) {
        const rem = sortedCaps[t] - currentLens[t];
        if (rem < blkLen) continue;

        // Каноническое устранение симметрии: не пробуем две одинаковые пустые команды
        if (currentLens[t] === 0) {
          if (triedEmptyWithCap.has(sortedCaps[t])) continue;
          triedEmptyWithCap.add(sortedCaps[t]);
        }

        // Добавляем блок в команду t
        for (let k = 0; k < blkLen; k++) currentTeams[t].push(blk[k]);
        currentLens[t] += blkLen;

        let nextMin = currentMinFinished;
        let justFinished = false;
        let pruned = false;

        if (currentLens[t] === sortedCaps[t]) {
          justFinished = true;
          const ev = evaluateTeamIndices(currentTeams[t], ctx, targetSize);
          finishedScores[t] = ev.score;
          finishedMask[t] = 1;
          if (ev.score < nextMin) nextMin = ev.score;
          // Мгновенное отсечение: если эта готовая команда хуже лучшего минимума (или нарушила жёсткий запрет при наличии чистого решения)
          if (bestVec && ev.score < bestVec[0]) {
            pruned = true;
          }
        }

        if (!pruned) {
          dfs(blockIdx + 1, nextMin);
        }

        // Откат (backtrack)
        if (justFinished) {
          finishedMask[t] = 0;
        }
        currentLens[t] -= blkLen;
        for (let k = 0; k < blkLen; k++) currentTeams[t].pop();

        if (timedOut) return;
      }
    }

    dfs(0, Infinity);

    if (!bestTeams) return null;
    const evalRes = evaluatePartition(bestTeams, ctx, targetSize);
    return {
      teams: bestTeams,
      vec: evalRes.vec,
      evals: evalRes.evals,
      exact: !timedOut,
      nodesVisited
    };
  }

  /**
   * 5B. ЭТАП 2 (Многостартовый Лексимин-поиск с 2-opt и 3-циклами)
   *     Целенаправленно вытягивает именно самые слабые команды класса.
   */
  function solveLeximinLocalSearch(blocks, caps, ctx, targetSize, restarts, stepsPerRestart) {
    const numTeams = caps.length;
    let bestTeams = null;
    let bestVec = null;
    let bestEvals = null;

    for (let r = 0; r < restarts; r++) {
      const shuffled = shuffleArray(blocks);
      const pairsOnly = shuffled.filter((b) => b.length === 2);
      const singlesOnly = shuffled.filter((b) => b.length === 1);

      const teamBlocks = Array.from({ length: numTeams }, () => []);
      const teamLens = new Int32Array(numTeams);

      // Раскладываем пары
      for (const blk of pairsOnly) {
        let bestT = -1;
        let maxSpace = -1;
        for (let t = 0; t < numTeams; t++) {
          const sp = caps[t] - teamLens[t];
          if (sp >= 2 && sp > maxSpace) {
            maxSpace = sp;
            bestT = t;
          }
        }
        if (bestT >= 0) {
          teamBlocks[bestT].push(blk);
          teamLens[bestT] += 2;
        } else {
          // Если пара не поместилась из-за нечётной вместимости — делим на двух одиночек
          singlesOnly.push([blk[0]], [blk[1]]);
        }
      }

      // Раскладываем одиночек
      for (const blk of singlesOnly) {
        let bestT = 0;
        let maxSpace = -999;
        for (let t = 0; t < numTeams; t++) {
          const sp = caps[t] - teamLens[t];
          if (sp > maxSpace) {
            maxSpace = sp;
            bestT = t;
          }
        }
        teamBlocks[bestT].push(blk);
        teamLens[bestT] += 1;
      }

      const flatten = (tb) => tb.map((list) => list.flat());
      let curTeams = flatten(teamBlocks);
      let curRes = evaluatePartition(curTeams, ctx, targetSize);

      for (let step = 0; step < stepsPerRestart && numTeams > 1; step++) {
        // В 65% шагов прицельно берём САМУЮ СЛАБУЮ команду (ускоряет Лексимин!)
        let t1;
        if (Math.random() < 0.65) {
          let minScore = Infinity;
          const worstList = [];
          for (let t = 0; t < numTeams; t++) {
            const sc = curRes.evals[t].score;
            if (sc < minScore) {
              minScore = sc;
              worstList.length = 0;
              worstList.push(t);
            } else if (sc === minScore) {
              worstList.push(t);
            }
          }
          t1 = worstList[Math.floor(Math.random() * worstList.length)];
        } else {
          t1 = Math.floor(Math.random() * numTeams);
        }

        let t2 = Math.floor(Math.random() * (numTeams - 1));
        if (t2 >= t1) t2++;

        if (!teamBlocks[t1].length || !teamBlocks[t2].length) continue;

        const i = Math.floor(Math.random() * teamBlocks[t1].length);
        const b1 = teamBlocks[t1][i];

        const sameSizeIndices = [];
        for (let j = 0; j < teamBlocks[t2].length; j++) {
          if (teamBlocks[t2][j].length === b1.length) sameSizeIndices.push(j);
        }

        if (sameSizeIndices.length > 0) {
          const j = sameSizeIndices[Math.floor(Math.random() * sameSizeIndices.length)];

          // Пробуем 2-opt обмен
          const tmp = teamBlocks[t1][i];
          teamBlocks[t1][i] = teamBlocks[t2][j];
          teamBlocks[t2][j] = tmp;

          const candTeams = flatten(teamBlocks);
          const candRes = evaluatePartition(candTeams, ctx, targetSize);

          if (isLeximinBetter(candRes.vec, curRes.vec)) {
            curTeams = candTeams;
            curRes = candRes;
            continue;
          }

          // Откат 2-opt
          teamBlocks[t2][j] = teamBlocks[t1][i];
          teamBlocks[t1][i] = tmp;
        }

        // Редкий 3-циклический обмен (t1 -> t2 -> t3 -> t1) для выхода из локальных ям
        if (numTeams >= 3 && Math.random() < 0.2) {
          let t3 = Math.floor(Math.random() * numTeams);
          if (t3 === t1 || t3 === t2) continue;

          const m2 = [];
          const m3 = [];
          for (let j = 0; j < teamBlocks[t2].length; j++) {
            if (teamBlocks[t2][j].length === b1.length) m2.push(j);
          }
          for (let k = 0; k < teamBlocks[t3].length; k++) {
            if (teamBlocks[t3][k].length === b1.length) m3.push(k);
          }
          if (!m2.length || !m3.length) continue;

          const j = m2[Math.floor(Math.random() * m2.length)];
          const k = m3[Math.floor(Math.random() * m3.length)];

          const a = teamBlocks[t1][i];
          const b = teamBlocks[t2][j];
          const c = teamBlocks[t3][k];

          teamBlocks[t1][i] = c;
          teamBlocks[t2][j] = a;
          teamBlocks[t3][k] = b;

          const candTeams = flatten(teamBlocks);
          const candRes = evaluatePartition(candTeams, ctx, targetSize);

          if (isLeximinBetter(candRes.vec, curRes.vec)) {
            curTeams = candTeams;
            curRes = candRes;
          } else {
            teamBlocks[t1][i] = a;
            teamBlocks[t2][j] = b;
            teamBlocks[t3][k] = c;
          }
        }
      }

      if (isLeximinBetter(curRes.vec, bestVec)) {
        bestVec = curRes.vec;
        bestTeams = curTeams;
        bestEvals = curRes.evals;
      }
    }

    return { teams: bestTeams, vec: bestVec, evals: bestEvals, exact: false };
  }

  /**
   * 6. Генератор «Карты рисков» для каждой собранной команды
   *    (1 короткий бейдж + 1 микро-действие на 30 секунд)
   */
  function buildTeamRiskCard(members) {
    const counts = { NT: 0, SJ: 0, NF: 0, SP: 0 };
    let typed = 0;
    members.forEach((m) => {
      if (m.style && counts[m.style] !== undefined) {
        counts[m.style]++;
        typed++;
      }
    });

    if (typed === 0) {
      return {
        level: "info",
        badge: "Свободный старт",
        action: "Стили ещё не заполнены — договоритесь, кто отвечает за сроки, а кто за защиту."
      };
    }

    // Идеальный комплект из всех 4 стилей
    if (counts.NT > 0 && counts.SJ > 0 && counts.NF > 0 && counts.SP > 0) {
      return {
        level: "balanced",
        badge: "Идеальный баланс стилей (4 из 4)",
        action: "В команде есть все роли: стратег, организатор, дипломат и практик — смело разбирайте слоты!"
      };
    }

    // Перекос (3+ одинаковых стиля)
    if (counts.NT >= 3) {
      return {
        level: "warn",
        badge: "Много стратегов (NT) — риск бесконечных споров",
        action: "Ограничьте обсуждение идей 5 минутами и сразу зафиксируйте один план действий."
      };
    }
    if (counts.SP >= 3) {
      return {
        level: "warn",
        badge: "Много практиков (SP) — риск начать без плана",
        action: "Перед началом сборки потратьте 2 минуты на чёткий список критериев оценки."
      };
    }
    if (counts.SJ >= 3) {
      return {
        level: "warn",
        badge: "Много организаторов (SJ) — не бойтесь смелых идей",
        action: "Выберите одного человека, который предложит нестандартную фишку для защиты."
      };
    }
    if (counts.NF >= 3) {
      return {
        level: "warn",
        badge: "Много дипломатов (NF) — риск отложить сложные детали",
        action: "Сразу назначьте ответственного за финальную сборку и проверку фактов."
      };
    }

    // Нехватка критичной роли
    if (counts.SJ === 0) {
      return {
        level: "warn",
        badge: "Нет контролёра сроков (SJ)",
        action: "За 30 секунд выберите того, кто поставит напоминание о дедлайне за день до сдачи."
      };
    }
    if (counts.SP === 0) {
      return {
        level: "warn",
        badge: "Нет практика-мастера (SP)",
        action: "Заранее договоритесь, кто руками соберёт итоговые слайды, макет или прототип."
      };
    }
    if (counts.NF === 0) {
      return {
        level: "warn",
        badge: "Нет дипломата-спикера (NF)",
        action: "Определите сейчас, кто выйдет защищать проект перед классом, и оставьте время на репетицию."
      };
    }
    if (counts.NT === 0) {
      return {
        level: "warn",
        badge: "Нет стратега-аналитика (NT)",
        action: "Проверьте в начале, какая главная идея объединяет все ваши части в один проект."
      };
    }

    return null;
  }

  /**
   * 7. ГЛАВНАЯ ФУНКЦИЯ СБОРКИ КОМАНД
   */
  function formTeams(rawStudents, options = {}) {
    const t0 = performance.now();
    const targetSize = Math.max(2, Math.min(6, Number(options.teamSize || 4)));
    const pastPairs = Array.isArray(options.pastPairs) ? options.pastPairs : [];
    const restarts = Number(options.restarts || 90);
    const steps = Number(options.steps || 260);

    if (!rawStudents || rawStudents.length === 0) {
      return {
        teams: [],
        teamDetails: [],
        newPairs: [],
        meta: {
          durationMs: 0,
          bubbles: 0,
          hardVetoes: 0,
          softVetoes: 0,
          outcastAlert: false,
          exactSearchUsed: false,
          pairGluingUsed: false,
          leximinVector: []
        }
      };
    }

    const ctx = buildGraphContext(rawStudents, pastPairs);
    const caps = computeTeamCapacities(ctx.n, targetSize);

    // Определяем, используем ли жёсткую склейку пар (Этап 1):
    // - Для размера 3: ОТКЛЮЧАЕМ склейку пар (защита от «третьего лишнего» 2+1!)
    // - Для размера 2, 4, 5, 6 (при классе >= 4 чел.): ВКЛЮЧАЕМ Этап 1.
    const usePairGluing = targetSize !== 3 && ctx.n >= 4;
    const stage1Blocks = usePairGluing
      ? buildStage1Pairs(ctx)
      : Array.from({ length: ctx.n }, (_, i) => [i]);

    let bestSolution = null;

    // Если размер команды = 2 и все команды по 2 — пары Этапа 1 + быстрый Лексимин-доводчик
    // Если пар <= 14 и команд <= 8 — запускаем ТОЧНЫЙ метод ветвей и границ (Branch and Bound)
    if (usePairGluing && stage1Blocks.length <= 14 && caps.length <= 8 && caps.length > 1) {
      const exactSol = solveExactBranchAndBound(stage1Blocks, caps, ctx, targetSize, 75);
      if (exactSol) {
        bestSolution = exactSol;
      }
    }

    // Если точный поиск не запускался (большой класс, размер 3 и т.д.) или прервался по таймауту —
    // дополняем мощным многостартовым Лексимин-поиском
    if (!bestSolution || !bestSolution.exact) {
      const localSol = solveLeximinLocalSearch(stage1Blocks, caps, ctx, targetSize, restarts, steps);
      if (!bestSolution || isLeximinBetter(localSol.vec, bestSolution.vec)) {
        bestSolution = localSol;
      }
    }

    // Аварийный предохранитель: если жёсткая склейка пар всё-таки не смогла избежать
    // жёсткого вето или пузыря (оценка худшей команды < -500), пробуем свободную перестановку
    // отдельных учеников — безопасность и анти-пузырь всегда важнее жёсткой пары!
    if (usePairGluing && bestSolution && bestSolution.vec[0] < -500) {
      const singleBlocks = Array.from({ length: ctx.n }, (_, i) => [i]);
      const freeSol = solveLeximinLocalSearch(singleBlocks, caps, ctx, targetSize, Math.max(80, restarts), steps + 100);
      if (isLeximinBetter(freeSol.vec, bestSolution.vec)) {
        bestSolution = freeSol;
      }
    }

    // Преобразуем индексы обратно в объекты исходных учеников
    const finalTeams = bestSolution.teams.map((idxs) =>
      idxs.map((i) => ctx.students[i].original)
    );

    // Карты рисков и ледоколы для каждой команды
    const shuffledIcebreakers = shuffleArray(ICEBREAKERS);
    const teamDetails = finalTeams.map((members, idx) => ({
      teamIndex: idx,
      memberIds: members.map((m) => m.id),
      riskCard: buildTeamRiskCard(members),
      icebreaker: shuffledIcebreakers[idx % shuffledIcebreakers.length]
    }));

    // Записываем ВСЕ пары внутри сформированных команд для ротации на следующем проекте
    const newPairs = [];
    for (const members of finalTeams) {
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          newPairs.push(pairKey(members[i].id, members[j].id));
        }
      }
    }

    const durationMs = Math.max(0.1, performance.now() - t0);
    const bubbles = bestSolution.evals.reduce((acc, e) => acc + e.bubbleCount, 0);
    const hardVetoes = bestSolution.evals.reduce((acc, e) => acc + e.hardVetoViolations, 0);
    const softVetoes = bestSolution.evals.reduce((acc, e) => acc + e.softVetoViolations, 0);

    return {
      teams: finalTeams,
      teamDetails,
      newPairs,
      meta: {
        durationMs,
        bubbles,
        hardVetoes,
        softVetoes,
        outcastAlert: ctx.outcastAlert,
        exactSearchUsed: !!bestSolution.exact,
        pairGluingUsed: usePairGluing,
        leximinVector: bestSolution.vec
      }
    };
  }

  return {
    WEIGHTS,
    formTeams,
    computeTeamCapacities,
    buildTeamRiskCard
  };
})();
