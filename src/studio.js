// SPDX-License-Identifier: AGPL-3.0-only
import * as L from './library.js';
import * as H from './heads.js';
import { media } from './flat/media.js';
import { $, esc, lib, headList, saveLib, loadLibrary, loadCatalog, loadingBox, showLoading,
  toast, kindLabel, exportDrawingFile } from './session.js';

const home = { box: 'all', sort: 'updated', query: '', kind: 'all' };
const presets = [
  ['four', '四區分線', '正中線與耳到耳', '#6852eb'],
  ['uzone', 'U 型分區', '沿頭頂劃出馬蹄形', '#098f91'],
  ['fringe', '瀏海三角', '從頭頂前方連到兩側額角', '#d57542'],
  ['ear', '耳到耳分線', '經過頭頂，分出前後區', '#4275d9'],
];
const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const container = $('#home-list');
const boxes = $('#home-boxes');
const search = $('#home-search');
let opening = false, templateKind = '3d';

function resetFilters() {
  search.value = home.query = '';
  home.kind = $('#home-filter').value = 'all';
}
function updateNavigation() {
  const active = document.activeElement?.dataset.box;
  const lastScroll = boxes.scrollTop;
  const live = lib.drawings.filter(d => !d.trashedAt);
  const counts = new Map();
  for (const d of live) if (d.folder) counts.set(d.folder, (counts.get(d.folder) || 0) + 1);
  function nav(key, name, symbol, count) {
    const on = key === home.box;
    return `<button type="button" data-box="${esc(key)}" aria-pressed="${on}">${icon(symbol)}<span>${esc(name)}</span><small>${count}</small></button>`;
  }
  boxes.innerHTML = nav('all', '全部頭圖', 'library', live.length)
    + nav('star', '我的收藏', 'star', live.filter(d => d.star).length)
    + nav('trash', '回收桶', 'trash', lib.drawings.length - live.length)
    + '<div class="folders-title">資料夾</div>'
    + lib.folders.map(f => nav(f.id, f.name, 'folder', counts.get(f.id) || 0)).join('')
    + '<button type="button" id="home-add-folder" aria-label="新增資料夾">' + icon('folder-plus') + '<span>新增資料夾</span></button>';
  boxes.scrollTop = lastScroll;
  if (active) boxes.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  if (active) {
    boxes.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function drawingCard(d) {
  const trash = !!d.trashedAt;
  const model = H.modelById(headList, H.headOf(headList, d));
  const when = shortDate(trash ? d.trashedAt : d.updatedAt);
  const folder = lib.folders.find(f => f.id === d.folder);
  const extra = [model?.label, home.box === 'all' && folder?.name].filter(Boolean).join(' · ');
  const id = esc(d.id), title = esc(d.title);
  const drawn = d.steps.filter(s => L.stepItems(s).length).length;
  return `<article class="drawing-item${lib.current?.drawingId === d.id ? ' cur' : ''}" data-drawing="${id}">
    <button type="button" class="di-open" data-open="${id}" aria-label="${trash ? '管理' : '打開'}${title}">
      <span class="di-ico" data-thumb="${id}">${icon(L.is2d(d) ? 'grid4' : 'cube')}</span>
      <span class="di-kind">${kindLabel(d)}</span>
      <span class="di-txt"><strong>${title}</strong>
        <span>${esc(extra)} · ${d.steps.length} 步${drawn ? '（已畫 ' + drawn + '）' : ''}</span>
        <span>${trash ? '刪除於 ' : ''}${when}</span>
      </span>
    </button>
    ${trash ? '' : `<button type="button" class="di-star" data-star="${id}" aria-pressed="${!!d.star}" aria-label="${d.star ? '取消收藏' : '收藏'}${title}">${icon('star')}</button>`}
    <button type="button" class="di-more" data-more="${id}" aria-label="${title}的更多動作">${icon('more')}</button>
  </article>`;
}

// 只讀取可見的縮圖。變更排序、搜尋或換頁時，釋放無人使用的網址。
const thumbs = new Map();
function releaseThumb(el) {
  if (thumbs.has(el)) URL.revokeObjectURL(thumbs.get(el));
  thumbs.delete(el);
  el.replaceChildren();
}
async function loadThumb(el, blob) {
  if (!thumbs.has(el)) return;
  const url = thumbs.get(el);
  if (!blob) blob = await media.get('thumb:' + el.dataset.thumb).catch(() => null);
  if (!blob || !thumbs.has(el) || url !== thumbs.get(el)) return;
  if (url) URL.revokeObjectURL(url);
  const img = new Image();
  img.alt = '';
  img.src = URL.createObjectURL(blob);
  thumbs.set(el, img.src);
  el.replaceChildren(img);
}
const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting || !container.contains(target)) continue;
    observer.unobserve(target);
    thumbs.set(target, null);
    loadThumb(target);
  }
}, { root: $('#studio'), rootMargin: '240px' });

function renderHome() {
  const folder = lib.folders.find(f => f.id === home.box);
  if (!folder && !['all', 'star', 'trash'].includes(home.box)) home.box = 'all';
  const trash = home.box === 'trash', all = home.box === 'all';
  const filtered = !!home.query.trim() || home.kind !== 'all';
  const list = L.listDrawings(lib, home);
  const start = all && !filtered && !list.length;
  updateNavigation();
  $('#studio-title').textContent = folder?.name || (trash ? '回收桶' : all ? '我的頭圖' : '我的收藏');
  $('#edit-folder').hidden = !folder;
  $('#create-options').hidden = trash || !all || filtered;
  $('#collection').hidden = start;
  $('#template-section').hidden = !all || filtered;
  $('#collection-title').textContent = filtered ? '搜尋結果' : trash ? '刪除後保留 30 天' : '頭圖作品';
  $('#result-count').textContent = list.length + ' 張';
  observer.disconnect();
  for (const el of thumbs.keys()) releaseThumb(el);
  container.innerHTML = list.map(drawingCard).join('');
  container.querySelectorAll('[data-thumb]').forEach(el => observer.observe(el));
  $('#empty').hidden = !!list.length;
  $('#empty-text').textContent = filtered ? '找不到符合條件的頭圖' : trash ? '回收桶是空的' :
    home.box === 'star' ? '按頭圖上的星號，就能在這裡看到它。' : '這個資料夾還沒有頭圖';
  $('#clear-filters').hidden = !filtered;
  $('#empty-create').hidden = filtered || !folder;
}
function renderTemplates() {
  $('#templates').innerHTML = presets.map(([key, label, hint]) =>
    `<button type="button" class="preset" data-preset="${key}" aria-label="以 ${templateKind.toUpperCase()} 建立${label}">
      <span class="sample"><img alt="" src="assets/studio/${templateKind === '2d' ? 'flat-' : ''}${key}.webp"></span>
      <span class="caption"><strong>${label}</strong><span>${hint}</span>${icon('arrow-up')}</span>
    </button>`).join('');
  $('#template-kind').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(templateKind === b.dataset.format)));
}
$('#template-kind').onclick = e => {
  const btn = e.target.closest('[data-format]');
  if (btn) { templateKind = btn.dataset.format; renderTemplates(); }
};
$('#templates').onclick = e => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const preset = presets.find(p => p[0] === btn.dataset.preset);
  createDrawing(templateKind, preset[1], preset);
};
$('#create-options').onclick = e => {
  const kind = e.target.closest('[data-create]')?.dataset.create;
  if (kind) createDrawing(kind);
};
$('#clear-filters').onclick = () => { resetFilters(); renderHome(); search.focus(); };
$('#edit-folder').onclick = () => openFolderSheet(home.box);
$('#empty-create').onclick = () => $('#home-new').click();
$('#quick-import').onclick = () => $('#file-input').click();
$('#quick-help').onclick = () => $('#helpsheet').showModal();
$('#quick-backup').onclick = () => exportDrawingFile();
$('#home-sort').onchange = e => { home.sort = e.target.value; renderHome(); };
$('#home-filter').onchange = e => { home.kind = e.target.value; renderHome(); };
for (const b of document.querySelectorAll('[data-layout-choice]')) b.onclick = () => {
  container.dataset.layout = b.dataset.layoutChoice;
  for (const btn of document.querySelectorAll('[data-layout-choice]')) btn.setAttribute('aria-pressed', String(btn === b));
};
search.oninput = () => { home.query = search.value; renderHome(); };
document.addEventListener('keydown', e => {
  if ($('#home').hidden || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/' && e.target !== search) { e.preventDefault(); search.focus(); }
  if (e.key === 'Escape' && e.target === search) { resetFilters(); renderHome(); search.blur(); }
});

async function openDrawing(id, i = null, mode = 'draw', preset = null) {
  if (opening) return false;
  const d = L.drawingById(lib, id);
  if (!d || d.trashedAt) return false;
  opening = true;
  showLoading(L.is2d(d) ? '準備五個視圖…' : '載入 3D 頭模…');
  $('#home').inert = true;
  try {
    const editor = await import('./app.js');
    await editor.openDrawing(id, i, mode);
    if (preset) editor.startTemplate(preset[0], preset[3]);
    return true;
  } catch (e) {
    toast('無法開啟頭圖。請確認網路與 WebGL 可用，再重試。' + (e.message || ''), 5500);
    return false;
  } finally {
    $('#home').inert = false;
    loadingBox.hidden = true;
    opening = false;
  }
}
async function createDrawing(kind, title = '', preset = null) {
  if (opening) return;
  const folder = lib.folders.some(f => f.id === home.box) ? home.box : null;
  const head = kind === '2d' ? H.flatHead(headList) : headList.default;
  let name = title.trim().slice(0, 40);
  if (!name || preset) {
    const base = name || kind.toUpperCase() + ' 頭圖';
    const used = new Set(lib.drawings.map(d => d.title));
    name = base;
    for (let n = 2; used.has(name); n++) name = base + ' ' + n;
  }
  const d = L.newDrawing(name, { kind, head, folder });
  lib.drawings.push(d);
  if (await openDrawing(d.id, 0, 'draw', preset)) {
    if (!folder) home.box = 'all';
    resetFilters();
  } else {
    lib.drawings = lib.drawings.filter(x => x !== d);
    renderHome();
  }
}
const newsheet = $('#newsheet');
$('#home-new').onclick = () => { $('#ns-title').value = ''; newsheet.showModal(); };
$('#ns-kind').onclick = e => {
  const b = e.target.closest('[data-kind]');
  if (!b) return;
  newsheet.close();
  createDrawing(b.dataset.kind, $('#ns-title').value);
};
$('#ns-close').onclick = () => newsheet.close();
newsheet.onclick = e => { if (e.target === newsheet) newsheet.close(); };

async function importFile(file) {
  if (opening) return;
  opening = true;
  showLoading('匯入頭圖…');
  $('#home').inert = true;
  try {
    const copy = { ...lib, drawings: [...lib.drawings], folders: [...lib.folders] };
    const { added, media: files } = L.importInto(copy, await file.text());
    await media.addFiles(files);
    lib.drawings = copy.drawings;
    lib.folders = copy.folders;
    home.box = 'all';
    resetFilters();
    const saved = saveLib();
    renderHome();
    toast('已匯入 ' + added.length + ' 張頭圖' + (saved ? '' : '，尚未儲存'));
  } catch (e) { toast('匯入失敗，原圖庫已保留。' + e.message, 4500); }
  finally { opening = false; $('#home').inert = false; loadingBox.hidden = true; }
}
function removeDrawingFiles(d) {
  const still = new Set(lib.drawings.flatMap(L.mediaIds));
  for (const id of [...L.mediaIds(d), 'thumb:' + d.id]) if (!still.has(id)) media.del(id).catch(() => {});
}
function purge(trash) {
  if (!trash.length) return;
  const original = lib.drawings;
  lib.drawings = original.filter(d => !trash.includes(d));
  if (saveLib()) trash.forEach(removeDrawingFiles);
  else lib.drawings = original;
}
document.addEventListener('headmap:home', renderHome);
document.addEventListener('headmap:thumbnail', ({ detail }) => {
  const el = container.querySelector('[data-thumb="' + CSS.escape(detail.id) + '"]');
  if (el) loadThumb(el, detail.blob);
});

async function start() {
  loadLibrary();
  try { await loadCatalog(); }
  catch (e) {
    loadingBox.classList.add('failed');
    loadingBox.querySelector('span').textContent = '頭模清單載入失敗，請檢查連線後再試。';
    return;
  }
  purge(L.expiredDrawings(lib));
  renderTemplates();
  renderHome();
  $('#home').hidden = false;
  loadingBox.hidden = true;
  window.head3d = { ready: true, lib, mode: 'home', openDrawing };
  const last = lib.current;
  if (last && ['draw', 'preview'].includes(last.mode)) await openDrawing(last.drawingId, null, last.mode);
}
$('#retry').onclick = () => location.reload();

const shortDate = iso => { const t = new Date(iso); if (Number.isNaN(+t)) return ''; const p = n => String(n).padStart(2, '0'); return t.getFullYear() + '/' + p(t.getMonth() + 1) + '/' + p(t.getDate()) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()); };
$('#home-boxes').addEventListener('click', e => {
  if (e.target.closest('#home-add-folder')) { openFolderSheet(); return; }
  const b = e.target.closest('[data-box]'); if (!b) return;
  if (home.box === b.dataset.box && lib.folders.some(f => f.id === b.dataset.box)) { openFolderSheet(b.dataset.box); return; } // 再按一次已選的資料夾＝改名、刪除
  home.box = b.dataset.box; resetFilters(); renderHome();
});
$('#home-list').addEventListener('click', e => {
  const star = e.target.closest('[data-star]');
  if (star) {
    const d = L.drawingById(lib, star.dataset.star);
    if (d.star) delete d.star; else d.star = true;
    saveLib();
    updateNavigation();
    if (home.box === 'star') renderHome();
    else {
      star.setAttribute('aria-pressed', String(!!d.star));
      star.setAttribute('aria-label', (d.star ? '取消收藏' : '收藏') + d.title);
    }
    return;
  }
  const more = e.target.closest('[data-more]'); if (more) { openItemSheet(more.dataset.more); return; }
  const b = e.target.closest('[data-open]'); if (!b) return;
  const d = L.drawingById(lib, b.dataset.open);
  if (d && d.trashedAt) { openItemSheet(d.id); return; }
  openDrawing(b.dataset.open, null, 'draw');
});
// 一張頭圖的動作（首頁的 ⋯）：改名、收藏、移到資料夾、複製、匯出、刪除；回收桶裡：還原、永久刪除
const itemsheet = $('#itemsheet');
let itemId = null;
function openItemSheet(id) {
  const d = L.drawingById(lib, id); if (!d) return;
  itemId = id;
  $('#is-title').textContent = d.title;
  $('#is-sub').textContent = kindLabel(d) + '・' + H.headLabel(H.modelById(headList, H.headOf(headList, d)));
  const trash = !!d.trashedAt;
  for (const el of itemsheet.querySelectorAll('[data-live]')) el.hidden = trash;
  for (const el of itemsheet.querySelectorAll('[data-trash]')) el.hidden = !trash;
  $('#is-star').textContent = d.star ? '取消收藏' : '★ 加入收藏';
  $('#is-folder').innerHTML = '<option value="">（不放資料夾）</option>' + lib.folders.map(f => `<option value="${esc(f.id)}"${d.folder === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('');
  itemsheet.showModal();
}
const itemDrawing = () => L.drawingById(lib, itemId);
itemsheet.addEventListener('click', e => { if (e.target === itemsheet) itemsheet.close(); });
$('#is-close').addEventListener('click', () => itemsheet.close());
$('#is-open').addEventListener('click', () => { itemsheet.close(); openDrawing(itemId, null, 'draw'); });
$('#is-rename').onclick = () => {
  const d = itemDrawing();
  itemsheet.close();
  editName('修改圖名', d.title, 40, value => { d.title = value; L.touch(d); });
};
$('#is-star').addEventListener('click', () => { const d = itemDrawing(); if (d.star) delete d.star; else d.star = true; saveLib(); itemsheet.close(); renderHome(); });
$('#is-folder').addEventListener('change', e => { const d = itemDrawing(); if (e.target.value) d.folder = e.target.value; else delete d.folder; saveLib(); itemsheet.close(); renderHome(); toast(e.target.value ? '移到「' + lib.folders.find(f => f.id === e.target.value).name + '」' : '移出資料夾'); });
$('#is-dup').addEventListener('click', async () => { const d = itemDrawing(); const c = L.duplicateDrawing(lib, d); const t = await media.get('thumb:' + d.id).catch(() => null); if (t) await media.put('thumb:' + c.id, t).catch(() => {}); saveLib(); itemsheet.close(); renderHome(); toast('複製好了：' + c.title); });
$('#is-export').addEventListener('click', async () => { const d = itemDrawing(); itemsheet.close(); await exportDrawingFile(d); });
$('#is-trash').addEventListener('click', () => { const d = itemDrawing(); L.trashDrawing(d); if (lib.current && lib.current.drawingId === d.id) lib.current = null; saveLib(); itemsheet.close(); renderHome(); toast('「' + d.title + '」移到回收桶（' + L.TRASH_DAYS + ' 天後自動清掉）', 3000); });
$('#is-restore').addEventListener('click', () => { const d = itemDrawing(); L.restoreDrawing(d); saveLib(); itemsheet.close(); renderHome(); toast('「' + d.title + '」還原了'); });
$('#is-purge').addEventListener('click', () => {
  const d = itemDrawing(); if (!confirm('永久刪除「' + d.title + '」？刪了就找不回來。')) return;
  purge([d]); itemsheet.close(); renderHome();
});
const nameSheet = $('#name-sheet');
$('#name-close').onclick = () => nameSheet.close();
nameSheet.onclick = e => { if (e.target === nameSheet) nameSheet.close(); };
function editName(title, initial, limit, submit, remove = null) {
  const field = $('#name-input'), error = $('#name-error');
  $('#name-title').textContent = title;
  $('#name-submit').textContent = initial ? '儲存' : '建立';
  field.maxLength = limit;
  field.value = initial;
  error.hidden = true;
  $('#folder-remove').hidden = !remove;
  $('#folder-remove').onclick = remove;
  $('#name-form').onsubmit = e => {
    e.preventDefault();
    try {
      const value = field.value.trim();
      if (!value) throw new Error('請輸入名稱');
      submit(value);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      field.focus();
      return;
    }
    nameSheet.close();
    saveLib();
    renderHome();
    boxes.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  nameSheet.showModal();
  field.select();
}
function openFolderSheet(id) {
  const f = lib.folders.find(x => x.id === id);
  editName(f ? '編輯資料夾' : '新增資料夾', f?.name || '', 30, value => {
    if (f) L.renameFolder(lib, id, value);
    else { home.box = L.addFolder(lib, value).id; resetFilters(); }
  }, f ? () => {
    if (!confirm('刪除資料夾「' + f.name + '」？裡面的頭圖會保留在「全部頭圖」。')) return;
    L.deleteFolder(lib, id);
    nameSheet.close();
    home.box = 'all';
    resetFilters();
    saveLib();
    renderHome();
  } : null);
}
const homesheet = $('#homesheet'), aboutsheet = $('#aboutsheet');
$('#home-more').addEventListener('click', () => {
  const live = lib.drawings.filter(d => !d.trashedAt).length;
  $('#home-status').textContent = live + ' 張頭圖・自動存在這個瀏覽器裡（清除瀏覽器資料會不見，記得匯出備份）';
  homesheet.showModal();
});
homesheet.addEventListener('click', e => { if (e.target === homesheet) homesheet.close(); });
$('#hs-close').addEventListener('click', () => homesheet.close());
$('#hs-import').addEventListener('click', () => { homesheet.close(); $('#file-input').click(); });
$('#hs-export').onclick = () => { homesheet.close(); exportDrawingFile(); };
$('#hs-about').addEventListener('click', () => { homesheet.close(); aboutsheet.showModal(); });
$('#hs-help').addEventListener('click', () => { homesheet.close(); $('#helpsheet').showModal(); });
$('#help-close').addEventListener('click', () => $('#helpsheet').close());
$('#helpsheet').addEventListener('click', e => { if (e.target === $('#helpsheet')) $('#helpsheet').close(); });
aboutsheet.addEventListener('click', e => { if (e.target === aboutsheet) aboutsheet.close(); });
$('#as-close').addEventListener('click', () => aboutsheet.close());
$('#file-input').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });

start();
