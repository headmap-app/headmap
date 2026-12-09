// SPDX-License-Identifier: AGPL-3.0-only
// 外框導引（2D）：前面的終點選「下巴往上／往下幾 cm」，後面的始點選「頸背髮際往上／往下幾 cm」，
// 在左右側面與背面畫出外框線。位置從頭模的網格（臉與脖子的輪廓）和 N.P 量出來。純資料，瀏覽器與 Node 共用。
// 改寫自 ZIN624/headmap（commit 840e79d，AGPL-3.0），畫面文字改成中文。
// 座標和 views.js 一樣：視圖平面上的公釐，+x 往右、+y 往下。右側（臉朝右）x＝z，左側 x＝−z，背面 x＝−X。

export const FRONT_RANGE = [-6, 12]; // 下巴上 6cm ～ 下巴下 12cm
export const BACK_RANGE = [-8, 8];   // 髮際上 8cm ～ 髮際下 8cm
export const DEFAULT_OUTLINE = { front: 3, back: 0 };
export const OUTLINE_COLOR = '#C63B32';

const fmt = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const frontLabel = cm => (cm === 0 ? '下巴高度' : cm > 0 ? '下巴下' + fmt(cm) + 'cm' : '下巴上' + fmt(-cm) + 'cm');
export const backLabel = cm => (cm === 0 ? '頸背髮際' : cm > 0 ? '髮際下' + fmt(cm) + 'cm' : '髮際上' + fmt(-cm) + 'cm');
export const clampCm = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Math.round(v * 2) / 2));

// 從網格量側面的輪廓。meshes＝loadMeshes() 的結果（HD_HEAD_BASE、HD_BUST），npY＝N.P 的高度（公尺，+Y 向上）
export function profileAnchors(meshes, npY) {
  const front = new Map(), back = new Map(), backHalf = new Map();
  const add = (m, k, v, pick) => { const o = m.get(k); m.set(k, o === undefined ? v : pick(o, v)); };
  for (const key of ['HD_HEAD_BASE', 'HD_BUST']) {
    const P = meshes[key] && meshes[key].positions;
    if (!P) throw new Error('頭模沒有 ' + key);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] * 1000, y = Math.round(-P[i + 1] * 1000), z = P[i + 2] * 1000;
      add(front, y, z, Math.max);
      add(back, y, z, Math.min);
      if (z < -20) add(backHalf, y, Math.abs(x), Math.max); // 脖子後半的寬度（背面看得到的脖子）
    }
  }
  const at = (m, y) => { for (let d = 0; d <= 4; d++) { if (m.has(y + d)) return m.get(y + d); if (m.has(y - d)) return m.get(y - d); } return null; };
  // 下巴尖：N.P 以下，臉前面的輪廓突然往脖子凹進去的地方（3mm 內往後縮 15mm 以上）
  const np = Math.round(-npY * 1000);
  let chin = null;
  for (let y = np - 40; y < np + 120; y++) {
    const a = at(front, y - 3), b = at(front, y);
    if (a !== null && b !== null && b < a - 15) {
      let x = -Infinity; for (let k = y - 12; k < y; k++) { const v = at(front, k); if (v !== null) x = Math.max(x, v); }
      chin = [x, y - 1];
      break;
    }
  }
  if (!chin) throw new Error('找不到下巴尖的位置');
  return {
    chin,                                         // 右側視圖的 [x, y]（mm）
    np,                                           // N.P 的高度（mm，往下為 +）
    backX: y => at(back, Math.round(y)),          // 右側視圖中，這個高度脖子／後腦的後輪廓（mm）
    neckHalf: y => at(backHalf, Math.round(y)),   // 背面視圖中，這個高度脖子的半寬（mm）
  };
}

// 從選的值算出外框的位置。front、back 單位是 cm
export function outlineGeometry(anchors, { front, back }) {
  const yb = anchors.np + back * 10, xb = anchors.backX(yb);
  if (xb === null) throw new Error('這個高度沒有脖子');
  // 前面的終點：下巴尖的下方。高過下巴時頭髮會貼著臉頰，所以越往上越往後一點
  const yf = anchors.chin[1] + front * 10, xf = anchors.chin[0] - 5 - Math.max(0, -front) * 4;
  const deg = Math.atan2(yf - yb, xf - xb) * 180 / Math.PI;
  const kind = deg > 3 ? '前長後短' : deg < -3 ? '前短後長' : '水平';
  const r = v => Math.round(v * 10) / 10;
  return { backPt: [r(xb), r(yb)], frontPt: [r(xf), r(yf)], deg: r(deg), kind, label: frontLabel(front) + '・' + kind, neckHalf: anchors.neckHalf(yb) };
}

// 要畫的線（交給 shapes.js 的 newShape）。右側與左側是一對鏡像，背面是橫過脖子後面的一條線
export function outlineSpecs(geo, ids, style = {}) {
  const st = { color: OUTLINE_COLOR, width: 1.4, dash: 'solid', ...style };
  const flip = p => [-p[0], p[1]];
  const out = [
    { id: ids[0], type: 'line', view: 'right', pts: [geo.backPt, geo.frontPt], style: st, label: geo.label, mirrorPairId: ids[1] },
    { id: ids[1], type: 'line', view: 'left', pts: [flip(geo.backPt), flip(geo.frontPt)], style: st, label: geo.label, mirrorPairId: ids[0] },
  ];
  if (geo.neckHalf) out.push({ id: ids[2], type: 'line', view: 'back', pts: [[-geo.neckHalf, geo.backPt[1]], [geo.neckHalf, geo.backPt[1]]], style: st });
  return out;
}
