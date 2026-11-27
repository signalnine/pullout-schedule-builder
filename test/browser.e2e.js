// Run: node test/browser.e2e.js [path/to/html]. Screenshot of the rules tab lands in $TMPDIR/rules.png.
// Drives headless chromium over CDP: edit -> reload -> persisted, new year, forget.
const { spawn } = require('child_process');
const fs = require('fs');
const { demoStudents, defaultGrades, defaultSettings } = require('./harness.js').load();
// Stands in for her clicking Load setup with a saved file.
const ROSTER_SETUP = JSON.stringify({ students: demoStudents(), grades: defaultGrades(), settings: defaultSettings(), seed: 1 });
const os = require('os');
const path = require('path');
// Any Chromium/Chrome works. Defaults to a Playwright-installed Chromium if one is present.
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(pw)) for (const d of fs.readdirSync(pw).filter(d => d.startsWith('chromium-')).sort().reverse()) {
    const p = path.join(pw, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(p)) return p;
  }
  return 'chromium';
}
const CHROME = findChrome();
const PAGE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'pullout-schedule-builder.html'));
const OUT = os.tmpdir();
const prof = fs.mkdtempSync(OUT + '/pullout-e2e-');
const port = 9333;
const ch = spawn(CHROME, ['--headless=new', '--no-sandbox', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
  '--window-size=1300,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  let ws;
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const pg = l.find(x => x.type === 'page'); if (pg) { ws = new WebSocket(pg.webSocketDebuggerUrl); break; } } catch (e) {}
    await sleep(100);
  }
  await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; const errors = [];
  ws.onmessage = ev => { const m = JSON.parse(ev.data);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const cmd = (method, params) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(expr + ' -> ' + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const nav = async url => { await cmd('Page.navigate', { url }); await sleep(1500); };
  await cmd('Page.enable'); await cmd('Runtime.enable');

  await nav(PAGE);
  ok(await ev('localStorage.getItem("pullout-sched:setup:v1")') === null, 'fresh load writes nothing to storage');
  ok(await ev('state.students.length') === 0, 'new teacher starts with no students');
  ok((await ev('document.getElementById("warnings").textContent')).includes('No students yet'), 'empty state offers demo / load / add');

  // Demo link: made-up students, sandboxed.
  await nav(PAGE + '?demo');
  ok(await ev('state.students.length') === 8 && await ev('document.getElementById("demobanner").style.display') === '', 'demo link opens demo with banner');
  ok(await ev('document.querySelectorAll(".blk").length') > 0, 'demo schedule rendered');
  await ev('state.students[0].needs[0].minutes = 30; document.body.click()'); await sleep(200);
  ok(await ev('localStorage.getItem("pullout-sched:setup:v1")') === null, 'editing the demo saves nothing');

  // Load a real setup (as Load setup would), then confirm the demo can't clobber it.
  await nav(PAGE);
  await ev(`applySetup(normalizeSetup(${ROSTER_SETUP})); generate(); autosave()`);
  await ev('startDemo(); state.students.pop(); document.body.click()'); await sleep(200);
  ok(JSON.parse(await ev('localStorage.getItem("pullout-sched:setup:v1")')).students.length === 8, 'demo from empty state does not overwrite saved setup');
  await ev('exitDemo()'); await sleep(1500);
  ok(await ev('state.students.length') === 8 && await ev('demoMode') === false, 'exit demo returns to her saved setup');
  ok(await ev('document.querySelectorAll(".blk").length') > 0, 'schedule rendered');

  // Edit via the real inputs, the way she would.
  await ev(`showTab("rules"); (() => { const i = document.querySelector("#grades-table input[type=text]"); i.value = "K - Ms. Begay"; i.dispatchEvent(new Event("change", {bubbles:true})); })()`);
  await ev(`(() => { const i = document.querySelector("#set-dayStart"); i.value = "08:10"; i.dispatchEvent(new Event("change", {bubbles:true})); })()`);
  await ev(`addSubject(); (() => { const ins = document.querySelectorAll("#subjects-list input"); const i = ins[ins.length-1]; i.value = "Speech"; i.dispatchEvent(new Event("change", {bubbles:true})); })()`);
  await ev(`renameSubject(state.settings.subjects.indexOf("Reading"), "ELA"); document.body.click()`);
  await sleep(200);
  ok((await ev('document.getElementById("savestatus").textContent')).includes('saved'), 'status says saved');
  await cmd('Page.captureScreenshot', { format: 'png' }).then(r => fs.writeFileSync(OUT + '/rules.png', Buffer.from(r.result.data, 'base64')));

  await nav(PAGE);
  ok(await ev('state.grades[0].label') === 'K - Ms. Begay', 'grade label survives reload');
  ok(await ev('state.settings.dayStart') === 490, 'day start survives reload');
  ok(await ev('state.settings.subjects.includes("Speech") && !state.settings.subjects.includes("Reading")'), 'subject list survives reload');
  ok(await ev('state.students.every(s => s.needs.every(n => n.subject !== "Reading"))'), 'subject rename propagated to students');
  ok(await ev('state.result.warnings.filter(w => w.level === "error").length') === 0, 'renamed setup still schedules cleanly');
  ok((await ev('[...document.querySelectorAll(".stucard .stuhead")].map(e => e.textContent).join()')).includes('K - Ms. Begay') ||
     await ev('state.students.some(s => s.grade === "K")') === false, 'student cards show grade label');

  // Block removing an in-use grade / subject.
  await ev('window.alert = m => { window.__alert = m; }; removeGrade(0)');
  ok(await ev('state.grades.length') === 6 && (await ev('window.__alert')).includes('KO'), 'cannot remove a grade students are in');
  await ev('removeSubject(state.settings.subjects.indexOf("Math"))');
  ok(await ev('state.settings.subjects.includes("Math")'), 'cannot remove a subject in use');

  // New year: confirm yes, decline backup.
  await ev('{ let n = 0; window.confirm = () => (n++ === 0); } startNewYear(); document.body.click()');
  await sleep(200);
  ok(await ev('state.students.length') === 0 && await ev('state.grades[0].label') === 'K - Ms. Begay', 'new year clears students, keeps grades');
  await nav(PAGE);
  ok(await ev('state.students.length') === 0, 'empty caseload survives reload');
  await ev('addStudent(); document.body.click()'); await sleep(200);
  ok(await ev('state.students.length') === 1 && await ev('state.grades.some(g => g.id === state.students[0].grade)'), 'can add a student after new year');

  // Forget this computer.
  await ev('{ let n = 0; window.confirm = () => (n++ === 0); } forgetThisComputer()');
  await sleep(1500);
  ok(await ev('localStorage.getItem("pullout-sched:setup:v1")') === null, 'forget clears storage');
  ok(await ev('state.students.length') === 0 && await ev('state.grades[0].label') === 'Kindergarten', 'forget returns to a blank start');

  // Corrupt storage falls back to defaults with a warning.
  await ev('localStorage.setItem("pullout-sched:setup:v1", "{nope")'); await nav(PAGE);
  ok(await ev('state.students.length') === 0 && (await ev('document.getElementById("savestatus").textContent')).includes("Couldn't"), 'corrupt save -> blank start + warning');

  // Keep the demo as a starting point.
  await ev('localStorage.clear()'); await nav(PAGE + '?demo');
  await ev('keepDemo()'); await sleep(200);
  ok(await ev('location.search') === '' && JSON.parse(await ev('localStorage.getItem("pullout-sched:setup:v1")')).students.length === 8, 'keep demo saves it and drops ?demo');
  await nav(PAGE);
  ok(await ev('state.students.length') === 8 && await ev('document.getElementById("demobanner").style.display') === 'none', 'kept demo loads as a normal setup');

  ok(errors.length === 0, 'no page exceptions' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${fails} failed`);
  ch.on("exit", () => { try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {} process.exit(fails ? 1 : 0); }); ch.kill();
})().catch(e => { console.error(e); ch.kill(); process.exit(1); });
