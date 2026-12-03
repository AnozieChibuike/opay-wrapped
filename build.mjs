// Copies only the listed app files to dist/ and stamps the offline cache version.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const FILES = ['index.html', 'style.css', 'manifest.webmanifest', 'icon.svg', 'vendor/fflate.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/pdfjs-LICENSE.txt',
  ...['main', 'parse', 'pdf', 'table', 'banks', 'stats', 'slides', 'card', 'fx', 'music', 'store', 'track'].map((f) => `js/${f}.js`),
  ...readdirSync('app/fonts').filter((f) => /\.(woff2|css)$/.test(f)).sort().map((f) => `fonts/${f}`)];

const hash = createHash('sha256');
for (const d of ['dist/js', 'dist/vendor', 'dist/fonts']) mkdirSync(d, { recursive: true });
for (const f of FILES) {
  hash.update(f).update(readFileSync(`app/${f}`));
  cpSync(`app/${f}`, `dist/${f}`);
}
const sw = readFileSync('app/sw.js', 'utf8');
hash.update(sw);
const version = `wrapped-${hash.digest('hex').slice(0, 12)}`;
const stamped = sw
  .replace(/const CACHE = '[^']*'/, `const CACHE = '${version}'`)
  .replace(/const FILES = \[[^\]]*\]/, `const FILES = ${JSON.stringify(['./', ...FILES])}`)
  .replace('c.addAll(FILES)', "c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))");
if (!stamped.includes(version) || !stamped.includes("cache: 'reload'")) throw new Error('Could not stamp sw.js');
writeFileSync('dist/sw.js', stamped);
console.log(`Built ${FILES.length + 1} files as ${version}`);
