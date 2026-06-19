import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = await mkdtemp(path.join(tmpdir(), 'tot-api-timeout-'));

async function transpileSource(sourcePath, outputPath) {
  let source = await readFile(sourcePath, 'utf8');
  source = source.replace("../utils/legacyCompat';", "../utils/legacyCompat.js';");

  const output = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: sourcePath,
  });

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, output.outputText);
}

try {
  await transpileSource(
    path.join(root, 'src/utils/legacyCompat.ts'),
    path.join(tempRoot, 'src/utils/legacyCompat.js'),
  );
  await transpileSource(
    path.join(root, 'src/services/api.ts'),
    path.join(tempRoot, 'src/services/api.js'),
  );

  const api = await import(path.join(tempRoot, 'src/services/api.js'));
  assert.equal(typeof api.resolveRequestTimeout, 'function');

  assert.equal(api.resolveRequestTimeout('/users'), 30000);
  assert.equal(api.resolveRequestTimeout('/analytics/reports'), 120000);
  assert.equal(api.resolveRequestTimeout('/analytics/exports'), 120000);
  assert.equal(api.resolveRequestTimeout('/workspaces/workspace-123/exports'), 120000);
  assert.equal(api.resolveRequestTimeout('/analytics/reports', { timeout: 45000 }), 45000);
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
