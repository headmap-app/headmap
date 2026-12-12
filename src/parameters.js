// SPDX-License-Identifier: AGPL-3.0-only
// 存檔與繪圖共用的分線和提拉參數，不能依賴 three.js。
const REFERENCES = ['CENTER', 'WORLD']; // CENTER＝頭皮（髮片用中心那根的基準，平行提拉）；WORLD＝垂直向下為 0°
const PANEL_STYLES = ['ARROWS', 'OUTLINE', 'STRANDS', 'TINT', 'RIBBONS', 'BLOCK']; // 根線＋箭頭＋虛線髮尾／只有外框／外框＋髮束線／半透明色面＋髮束線／間隔色帶＋髮束線／實心色塊＋細邊
export const SWIVEL_MAX = 80; // 轉向 ±80°（±90° 會無限長）
export const CUT_MIN = 0.05; // 切口最少留 5%
export const DEFAULT_LIFT = () => ({ elevation: 90, length_cm: 8, reference: 'CENTER', swivel: 0, style: 'ARROWS', strands: 3 });

// 固定方向提拉（方形層次用）。lift.fixed＝UP／BACK／SIDE／FRONT：每根髮束都朝同一個「世界座標」的方向拉，
// 不跟頭皮的弧度走（頭皮 90° 是每個位置垂直自己那塊頭皮；固定方向是整片都朝上／正後／正側／正前）。
// SIDE＝朝自己那一側（髮片在模型左側朝 +X、右側朝 −X；剛好在正中線上算左側），所以鏡像配對兩邊各朝各的外側。
// fixed 開著時提拉角度與基準不起作用（值留著，關掉固定方向就回到設定的角度）；轉向照常有作用。
export const FIXED_DIRS = ['UP', 'BACK', 'SIDE', 'FRONT'];

// 切口：合法就回排好序、夾在範圍內、四捨五入到千分位的 [[u, r], …]；不合法、少於兩點、或全部都是 1（沒剪到）就回 undefined
export function normalizeCut(cut) {
  if (!Array.isArray(cut)) return undefined;
  const pts = cut.filter(c => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
    .map(c => [Math.min(1, Math.max(0, c[0])), Math.min(1, Math.max(CUT_MIN, c[1]))]).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2 || pts.every(c => c[1] >= 1 - 1e-9)) return undefined;
  return pts.map(c => [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000]);
}

// 把一份 lift 整理成合法的值：數字夾在範圍內，不認得的基準、畫法用預設；cut、fixed、follow 有才帶。
export function normalizeLift(l = {}) {
  const d = DEFAULT_LIFT();
  const num = (v, lo, hi, def) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
  const out = {
    elevation: num(l.elevation, 0, 180, d.elevation), length_cm: num(l.length_cm, 0.5, 60, d.length_cm),
    reference: REFERENCES.includes(l.reference) ? l.reference : d.reference, swivel: num(l.swivel, -SWIVEL_MAX, SWIVEL_MAX, d.swivel),
    style: PANEL_STYLES.includes(l.style) ? l.style : d.style, strands: Math.round(num(l.strands, 2, 30, d.strands)),
  };
  const cut = normalizeCut(l.cut); if (cut) out.cut = cut;
  if (FIXED_DIRS.includes(l.fixed)) out.fixed = l.fixed; // 固定方向提拉
  if (l.follow === true) out.follow = true; // 跟前一片（移動導線）：角度、髮長、切口照這一頁的前一片髮片（effectiveLift）
  return out;
}


const SECTION_KINDS = ['H', 'V', 'F', 'B', 'R'];
export const SECTION_LABELS = { H: '水平', V: '垂直', F: '前斜', B: '後斜', R: '放射' };
export const DIAG_DEFAULT = 45, DIAG_MIN = 15, DIAG_MAX = 75, DIAG_STEP = 5;
export const isDiag = kind => kind === 'F' || kind === 'B';
export const canRepeat = section => !!section && SECTION_KINDS.includes(section.kind) && section.kind !== 'R';

export function normalizeSection(s) {
  if (!s || typeof s !== 'object' || !SECTION_KINDS.includes(s.kind)) return null;
  const out = { kind: s.kind };
  if (isDiag(s.kind)) { const d = Number(s.deg); out.deg = Number.isFinite(d) ? Math.min(DIAG_MAX, Math.max(DIAG_MIN, Math.round(d))) : DIAG_DEFAULT; }
  if (s.kind === 'R') out.pivot = s.pivot === 1 ? 1 : 0;
  if (s.kind === 'V' && s.az !== null && s.az !== undefined && Number.isFinite(Number(s.az))) out.az = ((Math.round(Number(s.az) * 10) / 10) % 180 + 180) % 180;
  return out;
}
