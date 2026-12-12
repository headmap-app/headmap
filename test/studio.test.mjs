// SPDX-License-Identifier: AGPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';

test('搜尋涵蓋步驟、視圖筆記、全形與多個關鍵字，可以搭配分類', () => {
  const lib = L.newLibrary(), d = L.newDrawing('ＢＯＢ 練習', { kind: '2d' });
  d.steps[0].title = '修後頸';
  d.viewNotes = { back: '耳後' };
  lib.drawings.push(d, L.newDrawing('短髮'));
  assert.deepEqual(L.listDrawings(lib, { query: 'bob 後頸  耳後' }), [d]);
  assert.deepEqual(L.listDrawings(lib, { query: '耳後', box: 'star' }), []);
  assert.deepEqual(L.listDrawings(lib, { query: '短髮', kind: '2d' }), []);
});

test('重複匯入的照片和底圖不覆蓋現有媒體，共用同一張的仍共用', () => {
  const lib = L.newLibrary(), d = L.newDrawing('原稿', { kind: '2d' });
  d.photos = ['img-test']; d.backs = { front: 'img-test' }; lib.drawings.push(d);
  const data = 'data:image/png;base64,AAAA';
  const { added: [other], media } = L.importInto(lib, L.exportDrawing(d, { 'img-test': data, 'unused': data }));
  assert.notEqual(other.photos[0], d.photos[0]);
  assert.equal(other.backs.front, other.photos[0]);
  assert.deepEqual(Object.keys(media), [other.photos[0]]);
  assert.equal(media[other.photos[0]], data);
});
