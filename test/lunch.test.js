const assert = require('assert');
const { load } = require('./harness.js');
const M = load();
const { caseloadFor, realRoster, skip } = require('./caseload.js');
const caseload = caseloadFor(M);

const { t, solve, defaultSettings, defaultGrades, overlap, DAY_NAMES, fmtTime } = M;

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); console.log('  PASS  ' + name); pass++; }
  catch (e) { console.log('  FAIL  ' + name + '\n          ' + e.message); fail++; }
}

console.log('\n--- teacher lunch ---');

check('defaultSettings exposes a 30-min teacher lunch in an 11:00-14:00 window', () => {
  const L = defaultSettings().teacherLunch;
  assert.ok(L, 'settings.teacherLunch missing');
  assert.strictEqual(L.enabled, true);
  assert.strictEqual(L.minutes, 30);
  assert.strictEqual(L.windowStart, t(11, 0));
  assert.strictEqual(L.windowEnd, t(14, 0));
});

check('solve() returns one lunch per school day', () => {
  const S = defaultSettings();
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  assert.ok(Array.isArray(r.lunch), 'result.lunch is not an array');
  assert.strictEqual(r.lunch.length, S.days, `expected ${S.days} lunches, got ${r.lunch.length}`);
  r.lunch.forEach((l, d) => assert.ok(l && typeof l.start === 'number',
    `no lunch on ${DAY_NAMES[d]}`));
});

check('a 5-day week still gets 5 lunches', () => {
  const S = defaultSettings(); S.days = 5;
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  assert.strictEqual(r.lunch.length, 5);
  assert.ok(r.lunch.every(Boolean));
});

check('every lunch is exactly 30 min and sits inside the 11:00-14:00 window', () => {
  const S = defaultSettings();
  for (let seed = 1; seed <= 8; seed++) {
    const r = solve(caseload(), defaultGrades(), S, { seed });
    r.lunch.forEach((l, d) => {
      assert.strictEqual(l.len, 30, `seed ${seed} ${DAY_NAMES[d]}: len ${l.len}`);
      assert.ok(l.start >= S.teacherLunch.windowStart,
        `seed ${seed} ${DAY_NAMES[d]}: starts ${fmtTime(l.start)} before window`);
      assert.ok(l.start + l.len <= S.teacherLunch.windowEnd,
        `seed ${seed} ${DAY_NAMES[d]}: ends ${fmtTime(l.start + l.len)} after window`);
    });
  }
});

check('no pullout block ever overlaps the lunch on the same day', () => {
  const S = defaultSettings();
  for (let seed = 1; seed <= 8; seed++) {
    const r = solve(caseload(), defaultGrades(), S, { seed });
    for (const b of r.blocks) {
      const l = r.lunch[b.day];
      if (!l) continue;
      const ov = overlap(b.start, b.start + b.len, l.start, l.start + l.len);
      assert.strictEqual(ov, 0,
        `seed ${seed} ${DAY_NAMES[b.day]}: ${b.members.join('+')} ${fmtTime(b.start)}-${fmtTime(b.start + b.len)} overlaps lunch ${fmtTime(l.start)}-${fmtTime(l.start + l.len)} by ${ov}min`);
    }
  }
});

// Scoped to a 5-day week on purpose: this test exists to prove that reserving
// lunch does not itself cost anyone their minutes. Whether a 4-day week has
// enough hours at all is a separate question, covered in week.test.js.
check('REGRESSION: reserving lunch costs nobody their minutes (5-day week)', () => {
  const S = defaultSettings(); S.days = 5;
  for (let seed = 1; seed <= 8; seed++) {
    const r = solve(caseload(), defaultGrades(), S, { seed });
    const errs = r.warnings.filter(w => w.level === 'error');
    assert.strictEqual(errs.length, 0,
      `seed ${seed}: ${errs.length} errors, first: ${errs[0] && errs[0].text}`);
  }
});

check('lunch can be turned off', () => {
  const S = defaultSettings(); S.days = 5;
  S.teacherLunch.enabled = false;
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  assert.ok(r.lunch.every(l => l === null), 'expected no lunch when disabled');
  assert.strictEqual(r.warnings.filter(w => w.level === 'error').length, 0);
});

check('an impossible window reports an error instead of silently skipping lunch', () => {
  const S = defaultSettings();
  S.teacherLunch.windowStart = t(11, 0);
  S.teacherLunch.windowEnd = t(11, 20);   // 20 min window, needs 30
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  const errs = r.warnings.filter(w => w.level === 'error');
  assert.ok(errs.some(e => /lunch/i.test(e.text)),
    'expected a lunch-related error, got: ' + JSON.stringify(errs.map(e => e.text).slice(0, 3)));
});

check('a custom window is honoured', () => {
  const S = defaultSettings();
  S.teacherLunch.windowStart = t(12, 30);
  S.teacherLunch.windowEnd = t(13, 30);
  S.teacherLunch.minutes = 45;
  const r = solve(caseload(), defaultGrades(), S, { seed: 3 });
  r.lunch.forEach((l, d) => {
    assert.ok(l, `no lunch on ${DAY_NAMES[d]}`);
    assert.strictEqual(l.len, 45);
    assert.ok(l.start >= t(12, 30) && l.start + 45 <= t(13, 30),
      `${DAY_NAMES[d]}: ${fmtTime(l.start)} outside custom window`);
  });
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
