import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const ssrDir = path.join(rootDir, 'dist-ssr');
const entryUrl = pathToFileURL(path.join(ssrDir, 'entry-server.js')).href;

const ROOT_PLACEHOLDER = '<div id="root"></div>';

async function prerender() {
  const { renderMain, renderBio } = await import(entryUrl);

  const targets = [
    { filePath: path.join(distDir, 'index.html'), render: renderMain, label: 'index.html' },
    { filePath: path.join(distDir, 'bio', 'index.html'), render: renderBio, label: 'bio/index.html' },
  ];

  for (const target of targets) {
    if (!fs.existsSync(target.filePath)) {
      console.error(`[prerender] Arquivo não encontrado: ${target.filePath}`);
      process.exit(1);
    }

    const template = fs.readFileSync(target.filePath, 'utf-8');
    if (!template.includes(ROOT_PLACEHOLDER)) {
      console.error(`[prerender] Placeholder "${ROOT_PLACEHOLDER}" não encontrado em ${target.label}`);
      process.exit(1);
    }

    const renderedHtml = target.render();
    const outputHtml = template.replace(ROOT_PLACEHOLDER, `<div id="root">${renderedHtml}</div>`);
    fs.writeFileSync(target.filePath, outputHtml, 'utf-8');
    console.log(`[prerender] Pré-renderizado: ${target.label} (${renderedHtml.length} chars)`);
  }

  fs.rmSync(ssrDir, { recursive: true, force: true });
}

prerender().catch((err) => {
  console.error('[prerender] Falha:', err);
  process.exit(1);
});
