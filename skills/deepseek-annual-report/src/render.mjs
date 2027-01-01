import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDocument as renderCore } from './render-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(HERE, '..', 'assets');

/** Node.js adapter: inject the report assets before rendering. */
export function renderDocument(stats, options = {}) {
  const assets = options.assets || {
    template: fs.readFileSync(path.join(ASSETS, 'template.html'), 'utf8'),
    css: fs.readFileSync(path.join(ASSETS, 'report.css'), 'utf8'),
    js: fs.readFileSync(path.join(ASSETS, 'report.js'), 'utf8'),
  };
  return renderCore(stats, { ...options, assets });
}
