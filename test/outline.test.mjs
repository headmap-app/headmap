// SPDX-License-Identifier: AGPL-3.0-only
// 外框導引（2D）：下巴尖與脖子輪廓怎麼量、選的 cm 對到的位置、前長後短／前短後長的判斷。執行：npm test
// 改寫自 ZIN624/headmap（commit 840e79d，AGPL-3.0）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadMeshes } from '../src/glb.js';
import { Scalp } from '../src/scalp.js';
import { computeLandmarks, findLandmark } from '../src/landmarks.js';
import * as OL from '../src/flat/outline.js';
import * as S from '../src/flat/shapes.js';
import { VIEW_IDS } from '../src/flat/views.js';

const dir = fileURLToPath(new URL('../assets/heads/', import.meta.url));
function anchorsOf(id) {
  const f = readFileSync(dir + id + '.glb');
  const meshes = loadMeshes(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));
  const meta = JSON.parse(readFileSync(dir + id + '.json', 'utf8'));
  const lms = computeLandmarks(new Scalp(meshes), meta);
  return OL.profileAnchors(meshes, findLandmark(lms, 'N.P').point.y);
}
const A = anchorsOf('bl_f'); // 2D 用頭模 2

test('外框：頭模 2 的下巴尖在 N.P 下面、臉的前面', () => {
  assert.ok(A.chin[1] > A.np + 20 && A.chin[1] < A.np + 60, '下巴尖的高度 ' + A.chin[1]);
  assert.ok(A.chin[0] > 80 && A.chin[0] < 130, '下巴尖的前後 ' + A.chin[0]);
  assert.ok(A.backX(A.np) < -50, '髮際高度的脖子後面');
});

test('外框：照選的 cm 放位置，判斷前長後短、水平、前短後長', () => {
  const g = OL.outlineGeometry(A, { front: 3, back: 0 });
  assert.equal(g.frontPt[1], Math.round((A.chin[1] + 30) * 10) / 10);
  assert.equal(g.backPt[1], A.np);
  assert.equal(g.kind, '前長後短');
  assert.equal(g.label, '下巴下3cm・前長後短');
  const up = OL.outlineGeometry(A, { front: -6, back: 8 });
  assert.equal(up.kind, '前短後長');
  assert.ok(OL.outlineGeometry(A, { front: 1, back: 4 }).frontPt[1] > OL.outlineGeometry(A, { front: 0, back: 4 }).frontPt[1]);
});

test('外框：標字與範圍', () => {
  assert.equal(OL.frontLabel(0), '下巴高度');
  assert.equal(OL.frontLabel(3), '下巴下3cm');
  assert.equal(OL.frontLabel(-2), '下巴上2cm');
  assert.equal(OL.backLabel(0), '頸背髮際');
  assert.equal(OL.backLabel(2), '髮際下2cm');
  assert.equal(OL.backLabel(-2), '髮際上2cm');
  assert.equal(OL.backLabel(1.5), '髮際下1.5cm');
  assert.equal(OL.clampCm(99, OL.FRONT_RANGE), OL.FRONT_RANGE[1]);
  assert.equal(OL.clampCm(-99, OL.BACK_RANGE), OL.BACK_RANGE[0]);
});

test('外框：右側與左側是一對鏡像，背面是橫過脖子的線；存檔再讀回來一樣', () => {
  const specs = OL.outlineSpecs(OL.outlineGeometry(A, OL.DEFAULT_OUTLINE), ['a', 'b', 'c']);
  assert.deepEqual(specs.map(s => s.view), ['right', 'left', 'back']);
  assert.equal(specs[0].mirrorPairId, 'b');
  assert.equal(specs[1].mirrorPairId, 'a');
  assert.deepEqual(specs[1].pts, specs[0].pts.map(p => [-p[0], p[1]]));
  assert.equal(specs[2].pts[0][0], -specs[2].pts[1][0]);
  const shapes = specs.map(S.newShape);
  assert.deepEqual(S.saveShapes(S.parseShapes(S.saveShapes(shapes), VIEW_IDS)), S.saveShapes(shapes));
});
