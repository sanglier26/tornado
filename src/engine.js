/* Tornado puzzle engine: rules, solver, generator. No DOM. */
const Engine = (() => {
  const EMPTY = 0, SUN = 1, MOON = 2;

  // Board sizes and difficulty presets. Add new entries here to add options.
  // level 0 = solvable with direct rules only; level 1 = may need one-step "what if" reasoning.
  const CONFIG = {
    sizes: [6, 8],
    difficulties: {
      easy:   { label: 'Easy',   level: 0, extra: 4 },
      medium: { label: 'Medium', level: 0, extra: 0 },
      hard:   { label: 'Hard',   level: 1, extra: 0, needsLevel: 1 },
    },
    givenShare: 0.4, // chance a new hint is a given tile rather than a = / x sign
  };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (arr, rnd) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const modelCache = {};
  function lines(n) {
    if (modelCache[n]) return modelCache[n];
    const ls = [], triples = [];
    for (let r = 0; r < n; r++) ls.push([...Array(n)].map((_, c) => r * n + c));
    for (let c = 0; c < n; c++) ls.push([...Array(n)].map((_, r) => r * n + c));
    for (const l of ls) for (let i = 0; i + 2 < n; i++) triples.push([l[i], l[i + 1], l[i + 2]]);
    return (modelCache[n] = { lines: ls, triples });
  }
  // clues: [{a, b, same}] where a, b are adjacent cell indexes
  function model(n, clues) {
    const { lines: ls, triples } = lines(n);
    return { n, half: n / 2, lines: ls, triples, clues };
  }

  // Apply forced moves until nothing changes. Returns false on contradiction.
  function propagate(m, g, trail) {
    let changed = true;
    const set = (i, v) => { g[i] = v; changed = true; if (trail) trail.push(i); };
    while (changed) {
      changed = false;
      for (const k of m.clues) {
        const x = g[k.a], y = g[k.b];
        if (x && y) { if ((x === y) !== k.same) return false; }
        else if (x) set(k.b, k.same ? x : 3 - x);
        else if (y) set(k.a, k.same ? y : 3 - y);
      }
      for (const [a, b, c] of m.triples) {
        const x = g[a], y = g[b], z = g[c];
        if (x && x === y && y === z) return false;
        if (x && x === y && !z) set(c, 3 - x);
        else if (y && y === z && !x) set(a, 3 - y);
        else if (x && x === z && !y) set(b, 3 - x);
      }
      for (const l of m.lines) {
        let s = 0, o = 0;
        for (const i of l) { if (g[i] === SUN) s++; else if (g[i] === MOON) o++; }
        if (s > m.half || o > m.half) return false;
        if (s === m.half && o < m.half) { for (const i of l) if (!g[i]) set(i, MOON); }
        else if (o === m.half && s < m.half) { for (const i of l) if (!g[i]) set(i, SUN); }
      }
    }
    return true;
  }

  // Count solutions up to limit (used to prove uniqueness).
  function countSolutions(m, g0, limit = 2) {
    const g = g0.slice();
    if (!propagate(m, g)) return 0;
    const i = g.indexOf(EMPTY);
    if (i < 0) return 1;
    let total = 0;
    for (const v of [SUN, MOON]) {
      const h = g.slice(); h[i] = v;
      total += countSolutions(m, h, limit - total);
      if (total >= limit) break;
    }
    return total;
  }

  // Solve by deduction only (no guessing). Returns solved grid or null.
  function logicSolve(m, g0, level, trail) {
    const g = g0.slice();
    for (;;) {
      if (!propagate(m, g, trail)) return null;
      if (g.indexOf(EMPTY) < 0) return g;
      if (level < 1) return null;
      let progress = false;
      for (let i = 0; i < g.length && !progress; i++) {
        if (g[i]) continue;
        for (const v of [SUN, MOON]) {
          const h = g.slice(); h[i] = v;
          if (!propagate(m, h)) { g[i] = 3 - v; if (trail) trail.push(i); progress = true; break; }
        }
      }
      if (!progress) return null;
    }
  }

  function randomSolution(n, rnd) {
    const m = model(n, []);
    const walk = (g) => {
      if (!propagate(m, g)) return null;
      const i = g.indexOf(EMPTY);
      if (i < 0) return g;
      for (const v of rnd() < 0.5 ? [SUN, MOON] : [MOON, SUN]) {
        const h = g.slice(); h[i] = v;
        const r = walk(h);
        if (r) return r;
      }
      return null;
    };
    return walk(new Int8Array(n * n));
  }

  function startGrid(n, givens, sol) {
    const g = new Int8Array(n * n);
    for (const i of givens) g[i] = sol[i];
    return g;
  }

  function generate(n = 6, diff = 'medium', seed = Math.floor(Math.random() * 1e9)) {
    const d = CONFIG.difficulties[diff];
    const rnd = rng(seed);
    let best = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const sol = randomSolution(n, rnd);
      const cells = shuffle([...Array(n * n).keys()], rnd);
      const edges = [];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const i = r * n + c;
        if (c < n - 1) edges.push({ a: i, b: i + 1 });
        if (r < n - 1) edges.push({ a: i, b: i + n });
      }
      for (const e of edges) e.same = sol[e.a] === sol[e.b];
      shuffle(edges, rnd);

      let givens = [], clues = [];
      const solvable = (lv = d.level) => !!logicSolve(model(n, clues), startGrid(n, givens, sol), lv);

      // add random hints until the puzzle is deducible
      while (!solvable()) {
        if ((rnd() < CONFIG.givenShare && cells.length) || !edges.length) givens.push(cells.pop());
        else clues.push(edges.pop());
      }
      // remove every hint that is not needed
      const hints = shuffle([...givens.map(i => ['g', i]), ...clues.map(e => ['c', e])], rnd);
      for (const [t, h] of hints) {
        if (t === 'g') { givens = givens.filter(x => x !== h); if (!solvable()) givens.push(h); }
        else { clues = clues.filter(x => x !== h); if (!solvable()) clues.push(h); }
      }
      const puzzle = { n, diff, seed, solution: Array.from(sol), givens, clues };
      if (d.needsLevel && solvable(d.needsLevel - 1)) { best = best || puzzle; continue; }
      best = puzzle;
      break;
    }
    // easy: sprinkle extra hints back in
    const p = best;
    const sol = p.solution;
    const isGiven = new Set(p.givens);
    const pool = [];
    for (let i = 0; i < n * n; i++) if (!isGiven.has(i)) pool.push(['g', i]);
    shuffle(pool, rnd);
    for (let k = 0; k < d.extra && pool.length; k++) p.givens.push(pool.pop()[1]);
    p.givens.sort((a, b) => a - b);
    p.clues.forEach(e => (e.same = sol[e.a] === sol[e.b]));
    return p;
  }

  // Find rule breaks in a player grid, for display.
  function check(n, g, clues) {
    const m = model(n, clues);
    const bad = new Set(), badClues = new Set(), badLines = new Set();
    m.triples.forEach(([a, b, c]) => { if (g[a] && g[a] === g[b] && g[b] === g[c]) { bad.add(a); bad.add(b); bad.add(c); } });
    m.lines.forEach((l, li) => {
      for (const v of [SUN, MOON]) {
        if (l.filter(i => g[i] === v).length > m.half) { badLines.add(li); l.forEach(i => g[i] === v && bad.add(i)); }
      }
    });
    clues.forEach((k, ki) => {
      if (g[k.a] && g[k.b] && (g[k.a] === g[k.b]) !== k.same) { badClues.add(ki); bad.add(k.a); bad.add(k.b); }
    });
    const full = g.every(v => v);
    return { bad, badClues, badLines, full, solved: full && !bad.size };
  }

  // Next cell a player could deduce from the current (error-free) grid.
  function nextDeduction(n, g, clues) {
    const m = model(n, clues);
    for (const lv of [0, 1, 2]) {
      const trail = [];
      if (lv < 2) logicSolve(m, Int8Array.from(g), lv, trail);
      const i = trail.find(i => !g[i]);
      if (i !== undefined) return i;
    }
    return g.findIndex(v => !v);
  }

  // ---- Explained hints ----
  // One simple deduction with its reason, or null.
  function findStep(m, g) {
    for (const k of m.clues) {
      const x = g[k.a], y = g[k.b];
      if (x && !y) return { i: k.b, v: k.same ? x : 3 - x, rule: 'clue', from: [k.a], same: k.same, src: x };
      if (y && !x) return { i: k.a, v: k.same ? y : 3 - y, rule: 'clue', from: [k.b], same: k.same, src: y };
    }
    for (const [a, b, c] of m.triples) {
      const x = g[a], y = g[b], z = g[c];
      if (x && x === y && !z) return { i: c, v: 3 - x, rule: 'pair', from: [a, b], src: x };
      if (y && y === z && !x) return { i: a, v: 3 - y, rule: 'pair', from: [b, c], src: y };
      if (x && x === z && !y) return { i: b, v: 3 - x, rule: 'gap', from: [a, c], src: x };
    }
    for (let li = 0; li < m.lines.length; li++) {
      const l = m.lines[li];
      for (const full of [SUN, MOON]) {
        const cnt = l.filter(i => g[i] === full).length, empty = l.find(i => !g[i]);
        if (cnt === m.half && empty !== undefined)
          return { i: empty, v: 3 - full, rule: 'count', from: l.filter(i => g[i] === full), line: li, src: full };
      }
    }
    return null;
  }
  // First rule break in a grid: {cells, kind, v, li, cnt, same}.
  function findBreak(m, g) {
    for (const [a, b, c] of m.triples)
      if (g[a] && g[a] === g[b] && g[b] === g[c])
        return { cells: [a, b, c], kind: 'three', v: g[a], li: m.lines.findIndex(l => l.includes(a) && l.includes(b) && l.includes(c)) };
    for (let li = 0; li < m.lines.length; li++)
      for (const v of [SUN, MOON]) {
        const cs = m.lines[li].filter(i => g[i] === v);
        if (cs.length > m.half) return { cells: cs, kind: 'over', v, li, cnt: cs.length };
      }
    for (const k of m.clues)
      if (g[k.a] && g[k.b] && (g[k.a] === g[k.b]) !== k.same) return { cells: [k.a, k.b], kind: 'clue', same: k.same };
    return null;
  }
  // What happens if cell i were v: follow simple steps until a rule breaks.
  function tryValue(m, g0, i, v) {
    const g = Array.from(g0); g[i] = v;
    const chain = [];
    for (let steps = 0; steps < g.length; steps++) {
      const br = findBreak(m, g);
      if (br) return { steps, br, chain };
      const st = findStep(m, g);
      if (!st) return null;
      chain.push(st);
      g[st.i] = st.v;
    }
    return null;
  }
  // Direction of `from` as seen from `to`: 0 left, 1 right, 2 above, 3 below.
  const dirOf = (n, from, to) => { const d = to - from; return d === 1 ? 0 : d === -1 ? 1 : d === n ? 2 : 3; };

  // Hint wording per language. Add a language by adding an entry with the same functions.
  const TEXTS = {
    en: {
      w: v => (v === SUN ? 'sun' : 'moon'),
      pl: (v, k) => (v === SUN ? 'sun' : 'moon') + (k === 1 ? '' : 's'),
      dir: ['on its left', 'on its right', 'above it', 'below it'],
      line: (m, li) => (li < m.n ? `row ${li + 1}` : `column ${li - m.n + 1}`),
      cap: t => t[0].toUpperCase() + t.slice(1),
      brk(m, br) {
        if (br.kind === 'three') return `three ${this.pl(br.v)} in a row in ${this.line(m, br.li)}`;
        if (br.kind === 'over') return `${br.cnt} ${this.pl(br.v)} in ${this.line(m, br.li)}, but only ${m.half} fit`;
        return `a broken ${br.same ? '=' : '×'} sign (two tiles that should ${br.same ? 'match' : 'differ'})`;
      },
      clue: (t, st, d) => st.same
        ? `The = sign links this tile to the ${t.w(st.src)} ${t.dir[d]}, so it must be a ${t.w(st.v)} too.`
        : `The × sign links this tile to the ${t.w(st.src)} ${t.dir[d]}, so it must be the opposite: a ${t.w(st.v)}.`,
      pair: (t, st) => `Two ${t.pl(st.src)} already sit side by side next to this tile. Another ${t.w(st.src)} here would make three in a row, so it must be a ${t.w(st.v)}.`,
      gap: (t, st) => `This tile sits between two ${t.pl(st.src)}. Another ${t.w(st.src)} here would make three in a row, so it must be a ${t.w(st.v)}.`,
      count: (t, st, m) => `${t.cap(t.line(m, st.line))} already has all ${m.half} of its ${t.pl(st.src)}, so every empty tile left in it must be a ${t.w(st.v)}.`,
      why: (t, st, m) => st.rule === 'clue' ? `by the ${st.same ? '=' : '×'} sign` : st.rule === 'count' ? `because ${t.line(m, st.line)} has all its ${t.pl(st.src)}` : 'to avoid three in a row',
      at: (t, st, n) => `row ${Math.floor(st.i / n) + 1}, column ${st.i % n + 1} would be a ${t.w(st.v)}`,
      trial: (t, st, m, chain, br) => `Suppose this tile were a ${t.w(3 - st.v)}. ` +
        (!st.steps ? `That gives ${br}` : chain ? `Then ${chain.join(', then ')}, which gives ${br}` : `Following the rules from there forces ${st.steps} more tiles and ends with ${br}`) +
        `. So it must be a ${t.w(st.v)}.`,
      answer: (t, st) => `This one needs deeper reasoning, so here is the answer: a ${t.w(st.v)}.`,
    },
    pl: {
      F: { [SUN]: ['słońce', 'słońca', 'ze słońcem', 'słońca', 'słońc', 'słońcami'], [MOON]: ['księżyc', 'księżyca', 'z księżycem', 'księżyce', 'księżyców', 'księżycami'] },
      w(v) { return this.F[v][0]; },
      pl(v, k) { const f = this.F[v]; return k === undefined || (k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14)) ? f[3] : f[4]; },
      pola: k => (k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14)) ? 'pola' : 'pól',
      dir: ['po lewej', 'po prawej', 'powyżej', 'poniżej'],
      loc: (m, li) => (li < m.n ? `wierszu ${li + 1}` : `kolumnie ${li - m.n + 1}`),
      brk(m, br) {
        if (br.kind === 'three') return `trzy ${this.pl(br.v, 3)} z rzędu w ${this.loc(m, br.li)}`;
        if (br.kind === 'over') return `${br.cnt} ${this.pl(br.v, br.cnt)} w ${this.loc(m, br.li)}, a może ich być najwyżej ${m.half}`;
        return `złamany znak ${br.same ? '=' : '×'} (pola, które powinny być ${br.same ? 'takie same' : 'różne'})`;
      },
      clue: (t, st, d) => st.same
        ? `Znak = łączy to pole ${t.F[st.src][2]} ${t.dir[d]}, więc tu też musi być ${t.w(st.v)}.`
        : `Znak × łączy to pole ${t.F[st.src][2]} ${t.dir[d]}, więc musi tu być przeciwieństwo: ${t.w(st.v)}.`,
      pair: (t, st) => `Tuż obok tego pola są już dwa ${t.pl(st.src, 2)} z rzędu. Postawienie tu kolejnego ${t.F[st.src][1]} dałoby trzy w rzędzie, więc musi tu być ${t.w(st.v)}.`,
      gap: (t, st) => `To pole leży między dwoma ${t.F[st.src][5]}. Postawienie tu kolejnego ${t.F[st.src][1]} dałoby trzy w rzędzie, więc musi tu być ${t.w(st.v)}.`,
      count: (t, st, m) => `W ${t.loc(m, st.line)} są już wszystkie ${m.half} ${t.pl(st.src, m.half)}, więc na pozostałych pustych polach ${st.line < m.n ? 'tego wiersza' : 'tej kolumny'} muszą być ${t.pl(st.v, 2)}.`,
      why: (t, st, m) => st.rule === 'clue' ? `przez znak ${st.same ? '=' : '×'}` : st.rule === 'count' ? `bo w ${t.loc(m, st.line)} są już wszystkie ${t.pl(st.src, m.half)}` : 'żeby nie było trzech w rzędzie',
      at: (t, st, n) => `w polu (wiersz ${Math.floor(st.i / n) + 1}, kolumna ${st.i % n + 1}) wypada ${t.w(st.v)}`,
      trial: (t, st, m, chain, br) => `Załóżmy, że tu jest ${t.w(3 - st.v)}. ` +
        (!st.steps ? `Wtedy od razu mamy ${br}` : chain ? `Wtedy ${chain.join(', potem ')} i mamy ${br}` : `Wtedy zasady wymuszają jeszcze ${st.steps} ${t.pola(st.steps)} i w efekcie mamy ${br}`) +
        `. Zatem musi tu być ${t.w(st.v)}.`,
      answer: (t, st) => `To pole wymaga głębszego rozumowania, więc oto odpowiedź: ${t.w(st.v)}.`,
    },
  };
  function explain(m, step, lang = 'pl') {
    const t = TEXTS[lang] || TEXTS.en, n = m.n;
    if (step.rule === 'clue') return t.clue(t, step, dirOf(n, step.from[0], step.i));
    if (step.rule === 'pair' || step.rule === 'gap' || step.rule === 'count') return t[step.rule](t, step, m);
    if (step.rule === 'trial') {
      const chain = step.steps <= 3 ? step.chain.map(st => `${t.at(t, st, n)} (${t.why(t, st, m)})`) : null;
      return t.trial(t, step, m, chain, t.brk(m, step.br));
    }
    return t.answer(t, step);
  }
  // Best next hint for an error-free grid: {i, v, rule, from, text}. solution used only as a last resort.
  function explainedHint(n, g, clues, solution, lang) {
    const m = model(n, clues);
    let step = findStep(m, g);
    if (!step) {
      let best = null;
      g.forEach((x, i) => {
        if (x) return;
        for (const v of [SUN, MOON]) {
          const r = tryValue(m, g, i, v);
          if (r && (!best || r.steps < best.steps)) best = { i, v: 3 - v, rule: 'trial', from: r.br.cells, steps: r.steps, br: r.br, chain: r.chain };
        }
      });
      step = best;
    }
    if (!step) { const i = Array.from(g).findIndex(x => !x); if (i < 0) return null; step = { i, v: solution[i], rule: 'answer', from: [] }; }
    step.text = explain(m, step, lang);
    return step;
  }

  return { EMPTY, SUN, MOON, CONFIG, rng, model, propagate, countSolutions, logicSolve, generate, check, nextDeduction, explainedHint };
})();
if (typeof module !== 'undefined') module.exports = Engine;
