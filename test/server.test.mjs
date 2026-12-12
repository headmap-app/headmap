// SPDX-License-Identifier: AGPL-3.0-only
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { get } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { once } from 'node:events';

let child, base;
before(async () => {
  child = spawn(process.execPath, ['server.mjs', '--port', '0'], { windowsHide: true });
  let log = '';
  for await (const chunk of child.stdout) {
    log += chunk;
    const match = log.match(/http:\/\/127\.0\.0\.1:\d+/);
    if (match) { base = match[0]; break; }
  }
  assert.ok(base);
});
after(async () => {
  if (child?.exitCode === null) { const done = once(child, 'exit'); child.kill(); await done; }
});

function read(path, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    get(base + path, { headers, method }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ body: Buffer.concat(chunks), status: res.statusCode, ...res.headers }));
      res.on('error', reject);
    }).on('error', reject);
  });
}

test('HTML、JS 可壓縮，解壓後與原檔完全相同', async () => {
  for (const path of ['/', '/src/app.js']) {
    const raw = await read(path);
    const zipped = await read(path, { 'Accept-Encoding': 'deflate, gzip, br' });
    assert.equal(zipped['content-encoding'], 'gzip');
    assert.equal(zipped.vary, 'Accept-Encoding');
    assert.ok(zipped.body.length < raw.body.length);
    assert.deepEqual(gunzipSync(zipped.body), raw.body);
    const no = await read(path, { 'Accept-Encoding': 'gzip;q=0, *;q=1' });
    assert.deepEqual(no.body, raw.body);
  }
});

test('重訪有條件請求回 304，HEAD 不送內容', async () => {
  const path = '/style.css?v=1';
  const first = await read(path);
  assert.ok(first.etag);
  assert.equal(first['cache-control'], 'no-cache');
  const second = await read(path, { 'If-None-Match': first.etag });
  assert.equal(second.status, 304);
  assert.equal(second.body.length, 0);
  const head = await read(path, {}, 'HEAD');
  assert.equal(head.etag, first.etag);
  assert.equal(+head['content-length'], first.body.length);
  assert.equal(head.body.length, 0);
  assert.equal((await read(path, { 'If-None-Match': '"old"' })).status, 200);
});

test('頭模串流、縮圖格式、回應標頭與預覽範圍', async () => {
  const glb = await read('/assets/heads/ict.glb');
  assert.equal(glb.body.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.body.length, +glb['content-length']);
  assert.match(glb['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(glb['x-frame-options'], 'DENY');
  assert.equal((await read('/assets/studio/cover.webp'))['content-type'], 'image/webp');
  assert.equal((await read('/server.mjs')).status, 404);
  assert.equal((await read('/', {}, 'POST')).status, 405);
});
