import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const project = new URL('../', import.meta.url);
await mkdir(new URL('pdfjs/', output), { recursive: true });
await cp(new URL('public/', project), output, { recursive: true });
for (const file of ['outreach.mjs', 'pdf-text.mjs']) {
  await cp(new URL(`lib/${file}`, project), new URL(file, output));
}
await cp(new URL('data/startups.json', project), new URL('startups.json', output));
for (const file of ['pdf.mjs', 'pdf.worker.mjs']) {
  await cp(new URL(`node_modules/pdfjs-dist/build/${file}`, project), new URL(`pdfjs/${file}`, output));
}
const index = new URL('index.html', output);
const html = await readFile(index, 'utf8');
await writeFile(index, html.replace('<script defer src="/app.js"></script>', '<script type="module" src="/hosted.mjs"></script>'));
