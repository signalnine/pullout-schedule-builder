const assert = require('assert');
const { load } = require('./harness.js');
const M = load();
const { caseloadFor, realRoster, skip } = require('./caseload.js');
const caseload = caseloadFor(M);
const { solve, compatible, gradeLevel, normalizeSetup, defaultSettings, defaultGrades } = M;

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); console.log('  PASS  ' + name); pass++; }
  catch (e) { console.log('  FAIL  ' + name + '\n          ' + e.message); fail++; }
}

const stu = (id, grade, extra) => Object.assign(
  { id, grade, level: 0, soloMode: 'open', okWith: [], notWith: [], needs: [{ subject: 'Math', minutes: 60 }] }, extra);

console.log('\n--- editable grades & setup ---');

check('default grades carry a numeric grade level', () => {
  const nums = defaultGrades().map(g => g.num);
  assert.deepStrictEqual(nums, [0, 1, 2, 3, 4, 5]);
});

check('gradeLevel uses num, then falls back to parsing the id (old saves)', () => {
  const grades = [{ id: 'G1', label: '3rd A', num: 3 }, { id: 'K' }, { id: '4' }, { id: 'weird' }];
  assert.strictEqual(gradeLevel(stu('A', 'G1'), grades), 3);
  assert.strictEqual(gradeLevel(stu('B', 'K'), grades), 0);
  assert.strictEqual(gradeLevel(stu('C', '4'), grades), 4);
  assert.strictEqual(gradeLevel(stu('D', 'weird'), grades), null);
});

check('grade gap uses grade level, not the id (no NaN bypass)', () => {
  const grades = [{ id: 'KA', label: 'K - Smith', num: 0 }, { id: 'G5', label: '5th', num: 5 }];
  const S = defaultSettings(); S.maxGradeGap = 2;
  assert.strictEqual(compatible(stu('A', 'KA'), stu('B', 'G5'), S, grades), false);
});

check('two homerooms of the same grade level can group', () => {
  const grades = [{ id: '3A', label: '3rd - A', num: 3 }, { id: '3B', label: '3rd - B', num: 3 }];
  const S = defaultSettings(); S.maxGradeGap = 0;
  assert.strictEqual(compatible(stu('A', '3A'), stu('B', '3B'), S, grades), true);
});

check('unknown grade level is never grouped on gap rules alone', () => {
  const grades = [{ id: 'x', label: 'x' }, { id: '3', label: '3rd', num: 3 }];
  assert.strictEqual(compatible(stu('A', 'x'), stu('B', '3'), defaultSettings(), grades), false);
});

check('okWith still bypasses the grade gap', () => {
  const grades = [{ id: 'KA', num: 0 }, { id: 'G5', num: 5 }];
  assert.strictEqual(compatible(stu('A', 'KA', { okWith: ['B'] }), stu('B', 'G5'), defaultSettings(), grades), true);
});

check('the public page ships with no students (IEP data stays out of it)', () => {
  assert.deepStrictEqual(M.defaultStudents(), []);
});

(realRoster ? check : skip)('demo caseload is fictional: no initials shared with the real roster', () => {
  const real = new Set(realRoster().map(s => s.id));
  const demo = M.demoStudents();
  assert.ok(demo.length >= 6, 'demo too small to show anything');
  for (const s of demo) assert.ok(!real.has(s.id), `demo reuses real initials ${s.id}`);
});

check('demo fits cleanly and shows off every grouping rule', () => {
  const demo = M.demoStudents();
  assert.ok(demo.some(s => s.soloMode === 'always'), 'no always-alone student');
  assert.ok(demo.some(s => s.soloMode === 'preferred' && s.okWith.length), 'no OK-with student');
  assert.ok(demo.some(s => s.notWith.length), 'no never-with rule');
  for (let seed = 1; seed <= 6; seed++) {
    const r = solve(M.demoStudents(), defaultGrades(), defaultSettings(), { seed });
    const errs = r.warnings.filter(w => w.level === 'error');
    assert.strictEqual(errs.length, 0, `seed ${seed}: ${errs[0] && errs[0].text}`);
    assert.ok(r.blocks.some(b => b.members.length > 1), `seed ${seed}: demo forms no groups`);
    for (const b of r.blocks) for (const id of b.members) {
      const st = demo.find(s => s.id === id);
      for (const other of b.members) assert.ok(!st.notWith.includes(other), `seed ${seed}: ${id} grouped with ${other}`);
      if (st.soloMode === 'always') assert.strictEqual(b.members.length, 1, `seed ${seed}: ${id} grouped`);
    }
  }
});

check('default settings include the editable subject list', () => {
  assert.deepStrictEqual(defaultSettings().subjects, ['Math', 'Reading', 'Writing', 'SEL / Any', 'Other']);
});

check('normalizeSetup rejects things that are not a setup', () => {
  for (const bad of [null, 'x', {}, { students: [], grades: [] }, { students: 1, grades: [], settings: {} }])
    assert.throws(() => normalizeSetup(bad));
});

check('normalizeSetup migrates an old save (no subjects, no grade num, no seed)', () => {
  const old = { students: caseload(), grades: defaultGrades().map(({ num, ...g }) => g),
                settings: { dayStart: 480, dayEnd: 936 } };
  const n = normalizeSetup(old);
  assert.deepStrictEqual(n.settings.subjects, defaultSettings().subjects);
  assert.strictEqual(n.settings.teacherLunch.minutes, 30);
  assert.deepStrictEqual(n.grades.map(g => g.num), [0, 1, 2, 3, 4, 5]);
  assert.strictEqual(n.seed, 1);
});

check('normalizeSetup adds subjects used by students but missing from the list', () => {
  const s = defaultSettings(); s.subjects = ['Math'];
  const n = normalizeSetup({ students: [stu('A', 'K', { needs: [{ subject: 'Speech', minutes: 30 }] })],
                             grades: defaultGrades(), settings: s });
  assert.ok(n.settings.subjects.includes('Speech'));
});

check('relabeled grades with new ids schedule the same as the defaults', () => {
  const ren = { K: 'KA', 1: 'G1', 2: 'G2', 3: 'G3', 4: 'G4', 5: 'G5' };
  const grades = defaultGrades().map(g => Object.assign({}, g, { id: ren[g.id], label: g.label + ' (Rm ' + g.id + ')' }));
  const students = caseload().map(s => Object.assign({}, s, { grade: ren[s.grade] }));
  for (let seed = 1; seed <= 4; seed++) {
    const a = solve(caseload(), defaultGrades(), defaultSettings(), { seed });
    const b = solve(students, grades, defaultSettings(), { seed });
    assert.deepStrictEqual(b.blocks, a.blocks, `seed ${seed}: schedule changed after relabel`);
  }
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
