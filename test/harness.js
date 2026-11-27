// Extracts the first <script> block from the builder HTML and loads it as a module.
const fs = require('fs');
const path = require('path');

const SRC = process.env.SRC || path.join(__dirname, '..', 'pullout-schedule-builder.html');

function load() {
  const html = fs.readFileSync(SRC, 'utf8');
  const open = html.indexOf('<script>');
  const close = html.indexOf('</script>', open);
  if (open < 0 || close < 0) throw new Error('no <script> block found');
  const js = html.slice(open + '<script>'.length, close);
  const tmp = path.join(__dirname, '_solver.js');
  fs.writeFileSync(tmp, js);
  delete require.cache[require.resolve(tmp)];
  return require(tmp);
}

module.exports = { load };
