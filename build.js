// Builds index.html: one self-contained file (styles, scripts and example data inlined),
// so it works when opened straight from disk as well as from a web server.
// Run: npm run build
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function stripModuleSyntax(code, name) {
  return code
    .replace(/^import\s[^;]*?from\s+'[^']+';\s*$/gm, '')
    .replace(/^export\s+(async\s+function|function|const|let)\s/gm, '$1 ')
    .replace(/^export\s*\{[^}]*\};?\s*$/gm, '')
    .replace(/^\/\/ (Number and money|Plain-text summary|Interface for).*$/gm, (m) => m) // keep header comments
    + `\n/* end ${name} */\n`;
}

export function buildHtml() {
  const example = JSON.parse(read('data/example-cases.json'));
  const parts = ['src/engine.js', 'src/format.js', 'src/export.js', 'src/app.js'].map((f) => stripModuleSyntax(read(f), f));
  let js = parts.join('\n');

  const loader = /async function loadExample\(\) \{[\s\S]*?\n\}\n/;
  if (!loader.test(js)) throw new Error('build: loadExample not found in app.js');
  js = js.replace(loader, `async function loadExample() {\n  return ${JSON.stringify(example)};\n}\n`);
  if (/^\s*(import|export)\s/m.test(js)) throw new Error('build: leftover import/export');

  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  const css = read('src/style.css');
  const html = read('src/template.html')
    .replace('/*__STYLE__*/', () => css)
    .replace('/*__SCRIPT__*/', () => `(function () {\n'use strict';\n${safeJs}\n})();`);
  return html;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(root, 'index.html'), buildHtml());
  console.log('wrote index.html');
}
