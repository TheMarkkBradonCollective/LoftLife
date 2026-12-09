/**
 * Furnished templates against the real suite shell.
 *
 * The suite geometry is shipped TypeScript (bathroom, closet, suite and
 * bathroom doorways, circulation). This bundles it with esbuild and runs the
 * same `validateRoomLayout` the builder uses, so a template cannot overlap the
 * bathroom, block a doorway or leave a door unreachable.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOM_TEMPLATES, roomTemplateState } from '../../shared/room-templates.mjs';

const ROOT = process.cwd();
const TMP = path.join(ROOT, '.tmp', `room-template-layout-${process.pid}`);

function installCanvasShim() {
  const makeCtx = () =>
    new Proxy(
      { canvas: { width: 256, height: 256 } },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (prop === 'measureText') return () => ({ width: 12 });
          if (
            prop === 'createLinearGradient' ||
            prop === 'createRadialGradient' ||
            prop === 'createPattern'
          ) {
            return () => ({ addColorStop() {} });
          }
          if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
          return () => {};
        },
        set() {
          return true;
        },
      }
    );
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return { width: 256, height: 256, getContext: () => makeCtx() };
      return {};
    },
  };
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.self = globalThis;
}

let api;

test.before(async () => {
  installCanvasShim();
  const { build } = await import('esbuild');
  mkdirSync(TMP, { recursive: true });
  const entry = path.join(TMP, 'entry.ts');
  const outfile = path.join(TMP, 'bundle.mjs');
  writeFileSync(
    entry,
    [
      `export { validateRoomLayout } from ${JSON.stringify(path.join(ROOT, 'src/game/roomLayoutCheck.ts'))};`,
      `export { getCatalogItem } from ${JSON.stringify(path.join(ROOT, 'src/game/catalog.ts'))};`,
    ].join('\n')
  );
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    external: ['three'],
    logLevel: 'silent',
  });
  api = await import(pathToFileURL(outfile).href);
});

test.after(() => {
  rmSync(TMP, { recursive: true, force: true });
});

test('templates: every furnished default obeys the suite shell', () => {
  for (const template of ROOM_TEMPLATES) {
    const state = roomTemplateState(template);
    const items = state.items.map((entry) => ({ ...entry, level: 0 }));
    for (const item of items) {
      assert.ok(api.getCatalogItem(item.catalogId), `${template.id}/${item.uid} catalog id exists`);
    }
    const issues = api.validateRoomLayout(items);
    assert.deepEqual(
      issues.map((issue) => `${issue.code}: ${issue.message}`),
      [],
      `${template.id} must fit the real suite`
    );
  }
});
