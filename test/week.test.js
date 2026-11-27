const assert = require('assert');
const { load } = require('./harness.js');
const M = load();
const { caseloadFor } = require('./caseload.js');
const caseload = caseloadFor(M);
const { solve, splitSessions, defaultSettings, defaultGrades, DAY_NAMES } = M;

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); console.log('  PASS  ' + name); pass++; }
  catch (e) { console.log('  FAIL  ' + name + '\n          ' + e.message); fail++; }
}

console.log('\n--- 4-day school week ---');

check('default is a 4-day week (Mon-Thu)', () => {
  assert.strictEqual(defaultSettings().days, 4);
});

check('nothing is ever scheduled on a day outside the school week', () => {
  for (const days of [4, 5]) {
    const S = defaultSettings(); S.days = days;
    for (let seed = 1; seed <= 6; seed++) {
      const r = solve(caseload(), defaultGrades(), S, { seed });
      for (const b of r.blocks)
        assert.ok(b.day < days,
          `days=${days} seed=${seed}: block on ${DAY_NAMES[b.day]} (index ${b.day})`);
      assert.strictEqual(r.lunch.length, days);
    }
  }
});

check('a subject is never split into more sessions than there are school days', () => {
  const S = defaultSettings(); S.days = 4;
  for (const mins of [80, 120, 150, 160, 300]) {
    const parts = splitSessions(mins, S);
    assert.ok(parts.length <= S.days,
      `${mins} min -> ${parts.length} sessions on a ${S.days}-day week`);
    assert.strictEqual(parts.reduce((a, b) => a + b, 0), mins,
      `${mins} min -> parts sum to ${parts.reduce((a, b) => a + b, 0)}`);
  }
});

check('5-day week still splits up to 5 sessions', () => {
  const S = defaultSettings(); S.days = 5;
  assert.strictEqual(splitSessions(150, S).length, 5, '150 min should be 5x30 on a 5-day week');
});

check('shortfalls are reported, never silently dropped', () => {
  // 4 days with the current bell schedule genuinely cannot fit every minute.
  // The tool must SAY so rather than quietly under-serving an IEP.
  const S = defaultSettings(); S.days = 4;
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  const students = caseload();
  let short = 0;
  for (const s of students) for (const n of s.needs) {
    const got = r.blocks.filter(b => b.members.includes(s.id) && b.subject === n.subject)
      .reduce((a, b) => a + b.len, 0);
    short += Math.max(0, n.minutes - got);
  }
  const errs = r.warnings.filter(w => w.level === 'error');
  if (short > 0) assert.ok(errs.length > 0,
    `${short} minutes unscheduled but zero errors raised — silent under-service`);
  // and every shortfall must name the student and subject
  for (const s of students) for (const n of s.needs) {
    const got = r.blocks.filter(b => b.members.includes(s.id) && b.subject === n.subject)
      .reduce((a, b) => a + b.len, 0);
    if (got < n.minutes)
      assert.ok(errs.some(e => e.text.includes(s.id) && e.text.includes(n.subject)),
        `no error names ${s.id} ${n.subject} despite ${n.minutes - got} min short`);
  }
});

check('blocked times pinned to a removed day do not leak into the schedule', () => {
  const S = defaultSettings(); S.days = 4;
  S.blockedTimes = [{ day: 4, start: 9 * 60, end: 10 * 60, label: 'friday thing' }];
  const r = solve(caseload(), defaultGrades(), S, { seed: 1 });
  assert.ok(r.blocks.every(b => b.day < 4), 'block landed on a non-school day');
});


console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
