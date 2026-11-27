// The caseload the solver tests run against. A real roster can live in private/roster.js
// (gitignored: it's IEP data). When it's there the tests also check that real load fits;
// otherwise (e.g. a fresh clone) they run against the app's fictional demo caseload.
const fs = require('fs');
const path = require('path');

const REAL = path.join(__dirname, '..', 'private', 'roster.js');
const realRoster = fs.existsSync(REAL) ? require(REAL).realRoster : null;

function caseloadFor(M) { return () => (realRoster ? realRoster() : M.demoStudents()); }
function skip(name) { console.log('  SKIP  ' + name + ' (no private/roster.js)'); }

module.exports = { caseloadFor, realRoster, skip };
