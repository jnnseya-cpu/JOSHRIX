/**
 * A PAGE AND ITS SCRIPTS, READ TOGETHER.
 *
 * On 12 Dec 2026 every inline <script> was extracted from the static pages into
 * frontend/assets/p/ so the Content-Security-Policy could stop allowing inline
 * script at all. No behaviour moved — but tests that read a page's HTML looking
 * for its logic suddenly found an empty shell, and a test that reads the wrong
 * file does not fail loudly, it passes or fails for the wrong reason.
 *
 * So anything asserting about a page's behaviour reads it through here: the
 * markup plus every script the page actually loads from /assets/p/.
 */
const fs = require('fs');
const path = require('path');

function pageSource(root, page) {
  const name = page.endsWith('.html') ? page : page + '.html';
  const htmlPath = path.join(root, 'frontend', name);
  let out = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, 'utf8') : '';
  const dir = path.join(root, 'frontend/assets/p');
  if (!fs.existsSync(dir)) return out;
  const stem = name.replace(/\.html$/, '');
  for (const f of fs.readdirSync(dir).sort()) {
    /* `admin-3.js` belongs to admin.html; `admin-keys-1.js` would not. */
    if (new RegExp(`^${stem}-\\d+\\.js$`).test(f)) {
      out += '\n' + fs.readFileSync(path.join(dir, f), 'utf8');
    }
  }
  return out;
}

module.exports = { pageSource };
