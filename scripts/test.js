// Generator self-test: every puzzle must have exactly one solution, be solvable by logic,
// and hints must always be correct.
const E = require('../src/engine.js');
let fail = 0;
for (const n of E.CONFIG.sizes) for (const d of Object.keys(E.CONFIG.difficulties)) for (let s = 1; s <= 15; s++) {
  const p = E.generate(n, d, s * 7919 + n);
  const g = new Int8Array(n * n); p.givens.forEach(i => (g[i] = p.solution[i]));
  const m = E.model(n, p.clues);
  if (E.countSolutions(m, g, 2) !== 1) { fail++; console.log('not unique', n, d, s); }
  while (g.includes(0)) {
    const h = E.explainedHint(n, g, p.clues, p.solution, s % 2 ? 'pl' : 'en');
    if (h.v !== p.solution[h.i]) { fail++; console.log('bad hint', n, d, s, h.text); }
    g[h.i] = h.v;
  }
}
console.log(fail ? `${fail} failures` : 'all puzzles OK');
process.exit(fail ? 1 : 0);
