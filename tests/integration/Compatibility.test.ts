import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

for (const session of ['assignment-session','flowchart']) {
  test(session + ' matches final stdout, stderr and saved SVG in both hosts', t => {
    const input = readFileSync('examples/' + session + '.commands');
    const fixture = 'tests/fixtures/final/' + session;
    const cwd = mkdtempSync(join(tmpdir(),'svg-compat-'));
    t.after(() => rmSync(cwd,{recursive:true,force:true}));
    mkdirSync(join(cwd,'.artifacts'));
    copyFileSync('tests/fixtures/other.svg',join(cwd,'other.svg'));
    const svg = join(cwd,session === 'flowchart' ? '.artifacts/flowchart.svg' : 'demo.svg');
    for (const args of [['--code'], ['--config',resolve('tests/fixtures/empty.json')]]) {
      const result = spawnSync(process.execPath,[resolve('dist/src/main.js'),...args],{input,cwd});
      assert.equal(result.status,0);
      assert.deepEqual(result.stdout,readFileSync(fixture + '.stdout'));
      assert.deepEqual(result.stderr,readFileSync(fixture + '.stderr'));
      assert.deepEqual(readFileSync(svg),readFileSync(fixture + '.svg'));
      rmSync(svg);
    }
  });
}
