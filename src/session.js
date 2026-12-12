// SPDX-License-Identifier: AGPL-3.0-only
// 圖庫與編輯器共用同一份資料，首頁不依賴 WebGL。
import * as L from './library.js';
import * as H from './heads.js';
import { media } from './flat/media.js';

export const $ = id => document.querySelector(id);
export const loadingBox = $('#loading');
export let lib, headList;
let snapshot, toastTimer, locked = false;

export function toast(msg, ms = 2200) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
export function showLoading(text) {
  loadingBox.hidden = false;
  loadingBox.classList.remove('failed');
  loadingBox.querySelector('span').textContent = text;
}
export async function loadCatalog() {
  const response = await fetch(H.HEADS_URL);
  if (!response.ok) throw new Error('頭模清單 HTTP ' + response.status);
  const list = await response.json();
  const bad = H.validateHeads(list);
  if (bad.length) throw new Error(bad[0]);
  headList = list;
}

function warn(message) {
  $('#save-warning').hidden = false;
  $('#save-warning span').textContent = message;
}
export function loadLibrary() {
  lib = L.newLibrary();
  try {
    snapshot = localStorage.getItem(L.STORAGE_KEY);
    if (snapshot !== null) lib = L.parseLibrary(snapshot);
  } catch {
    locked = true;
    if (snapshot != null) {
      warn('原圖庫讀取失敗，已保留原檔。新作品暫時無法自動儲存。');
      $('#save-original').hidden = false;
      $('#save-original').onclick = () => downloadJSON(snapshot, '頭圖_原始檔');
    } else warn('此瀏覽器無法儲存。離開前請匯出備份。');
  }
}
// 即使其他分頁正在編輯，也不拿舊圖庫覆蓋別人的新內容。
export function saveLib() {
  if (locked) return false;
  try {
    if (localStorage.getItem(L.STORAGE_KEY) !== snapshot) {
      warn('另一個分頁已更新圖庫。請先匯出這裡的變更，再重新整理。');
      return false;
    }
    lib.updatedAt = new Date().toISOString();
    const text = L.serializeLibrary(lib);
    localStorage.setItem(L.STORAGE_KEY, text);
    snapshot = text;
    $('#save-warning').hidden = true;
    return true;
  } catch {
    warn('自動儲存失敗。請先匯出備份，再檢查瀏覽器的可用空間。');
    return false;
  }
}

function downloadJSON(json, filename) {
  downloadBlob(new Blob([json], { type: 'application/json' }), filename + '_' + stamp() + '.json');
}
export async function exportDrawingFile(d) {
  const list = d ? [d] : lib.drawings.filter(x => !x.trashedAt);
  const files = {};
  let missing = 0;
  for (const id of new Set(list.flatMap(L.mediaIds))) {
    const data = await media.dataUrl(id).catch(() => null);
    if (data) files[id] = data;
    else missing++;
  }
  downloadJSON(d ? L.exportDrawing(d, files) : L.exportLibrary(lib, files), d ? '頭圖_' + fileSafe(d.title) : '頭圖_全部');
  toast(missing ? '已匯出，但有 ' + missing + ' 份圖片無法讀取。請保留原圖。' : '已匯出 ' + list.length + ' 張頭圖', missing ? 6000 : 2200);
}
$('#save-backup').onclick = () => exportDrawingFile();

export function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); }
// 檔案網址留 60 秒才收回：iPhone、iPad 的 Safari 會先問「要下載嗎」，使用者還沒按就收回的話，下載卡住、網址列的進度條一直停著
export function downloadBlob(blob, name) { const a = document.createElement('a'); const url = URL.createObjectURL(blob); a.href = url; a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
export const fileSafe = s => s.replace(/[\\/:*?"<>|\s]+/g, '_');
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const kindLabel = d => (L.is2d(d) ? '2D 五視圖' : '3D');
