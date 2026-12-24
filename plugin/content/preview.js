'use strict';
const arg = window.arguments[0];
const bridge = arg.wrappedJSObject || arg;
const $ = id => document.getElementById(id);
const html = tag => document.createElementNS('http://www.w3.org/1999/xhtml', tag);
const canvas = $('card'), preview = $('preview'), statusLine = $('status');
const items = () => bridge.list.items;
const selected = () => items().filter(item => item.checked);
let index = 0, busy = false, cancelled = false, generation = 0, failed = [], width = 470;

function settings() {
  return [$('theme').value, $('comment').checked, $('font').value, $('include-translation').checked, width];
}
function snapshot() {
  return Array.from(selected(), item => ({ ...item }));
}
function payload(parts) {
  return { ...parts[0], segments: parts };
}
function updateScrollbar() {
  const track = $('scroll-track'), thumb = $('scroll-thumb');
  const range = preview.scrollHeight - preview.clientHeight;
  track.hidden = range <= 1;
  if (track.hidden) return;
  const h = track.clientHeight;
  const size = Math.min(h, Math.max(36, h * preview.clientHeight / preview.scrollHeight));
  const fraction = Math.min(1, Math.max(0, preview.scrollTop / range));
  thumb.style.height = `${size}px`;
  thumb.style.transform = `translateY(${(h - size) * fraction}px)`;
  track.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
}
function setupScrollbar() {
  const track = $('scroll-track'), thumb = $('scroll-thumb');
  let offset = 0;
  function move(e) {
    const travel = track.clientHeight - thumb.offsetHeight;
    if (travel > 0) preview.scrollTop = (e.clientY - track.getBoundingClientRect().top - offset) / travel * (preview.scrollHeight - preview.clientHeight);
  }
  track.onpointerdown = e => {
    if (e.button !== 0) return;
    e.preventDefault();
    offset = e.target === thumb ? e.clientY - thumb.getBoundingClientRect().top : thumb.offsetHeight / 2;
    track.setPointerCapture(e.pointerId);
    move(e);
  };
  track.onpointermove = e => { if (track.hasPointerCapture(e.pointerId)) move(e); };
  preview.onscroll = updateScrollbar;
  track.onkeydown = preview.onkeydown = e => {
    const page = preview.clientHeight * 0.85;
    const steps = { ArrowUp: -72, ArrowDown: 72, PageUp: -page, PageDown: page, Home: -preview.scrollTop, End: preview.scrollHeight };
    if (!(e.key in steps)) return;
    e.preventDefault();
    preview.scrollTop += steps[e.key];
  };
  track.onwheel = e => { preview.scrollTop += e.deltaY * (e.deltaMode === 1 ? 18 : 1); };
  const observer = new ResizeObserver(([entry]) => {
    const next = entry.contentRect.width;
    if (next > 0 && next !== width) {
      width = next;
      if (!busy) render();
    }
    updateScrollbar();
  });
  observer.observe(preview);
}

async function render() {
  editor.reset();
  const id = ++generation;
  const parts = snapshot();
  const individual = $('individual').checked;
  index = Math.max(0, Math.min(index, parts.length - 1));
  $('prev').hidden = $('next').hidden = $('index').hidden = !individual;
  $('prev').disabled = index === 0;
  $('next').disabled = index + 1 >= parts.length;
  $('index').textContent = `${parts.length ? index + 1 : 0}/${parts.length}`;
  $('export').disabled = busy || !parts.length;
  $('stash').disabled = busy || !parts.length || bridge.list.stashView;
  $('save').disabled = true;
  $('batch').disabled = busy || !parts.length;
  $('retry').hidden = !failed.length;
  $('retry').disabled = busy;
  $('translate').disabled = busy || !parts.length;
  try {
    if (!parts.length) throw new Error(items().length ? '请勾选段落' : '请在 PDF 中选中文字，点击 ＋ 收集');
    const options = settings();
    await QuoteCard.loadFont(document.fonts, options[2]);
    if (id !== generation || busy) return;
    const layout = QuoteCard.render(canvas, payload(individual ? [parts[index]] : parts), ...options);
    canvas.hidden = false;
    if (bridge.list.stashView) {
      if (bridge.list.stashTarget != null) {
        const region = layout.regions[bridge.list.stashTarget];
        preview.scrollTop = region ? region.top / layout.height * canvas.getBoundingClientRect().height : 0;
        bridge.list.stashTarget = null;
      }
    } else if (!individual && parts.length > 1) editor.mount(layout);
    statusLine.textContent = `${canvas.width} × ${canvas.height} 像素`;
    $('save').disabled = false;
  } catch (error) {
    if (id !== generation) return;
    canvas.hidden = true;
    statusLine.textContent = error.message;
  }
  updateScrollbar();
}

function panel(open) {
  $('panel').hidden = !open;
  $('manage').setAttribute('aria-expanded', String(open));
  if (open) $('all').focus();
}
function applyListOptions() {
  const opts = bridge.list.savedOptions || [];
  $('theme').value = opts[0] || 'paper';
  $('comment').checked = !!opts[1];
  $('font').value = opts[2] || 'auto';
  $('include-translation').checked = !!opts[3];
  $('strip').hidden = !!bridge.list.stashView;
  $('translate').hidden = !!bridge.list.stashView;
  $('stash').hidden = !!bridge.list.stashView;
  $('individual').checked = false;
  $('merged').checked = true;
}
function renderPin(pinned) {
  const button = $('pin');
  button.setAttribute('aria-pressed', String(pinned));
  button.title = pinned ? '取消窗口置顶' : '置顶窗口';
  document.title = pinned ? 'Z·Card（已置顶）' : 'Z·Card';
}
function refresh(message = '', resetSession = false) {
  if (busy) return;
  if (resetSession) {
    ++generation;
    index = 0;
    failed = [];
    preview.scrollTop = 0;
    panel(false);
    editor.reset(true);
    applyListOptions();
  }
  const list = items(), n = selected().length;
  $('notice').textContent = message;
  const multi = list.length > 1;
  $('modes').hidden = bridge.list.stashView || !multi;
  $('add').hidden = bridge.list.stashView;
  $('manage').hidden = bridge.list.stashView || (!multi && n === list.length);
  if (!multi) {
    $('merged').checked = true;
    if ($('manage').hidden) panel(false);
  }
  $('add').textContent = '＋ 添加段落';
  $('manage').textContent = (n === list.length ? `共 ${n} 段` : `已选 ${n}/${list.length} 段`) + ' ▾';
  $('count').textContent = `已选 ${n}/${list.length}`;
  editor.sync();
  $('all').checked = n > 0 && n === list.length;
  $('all').indeterminate = n > 0 && n < list.length;
  $('comment-option').hidden = !list.some(x => x.comment);
  $('translation-option').hidden = !list.some(x => x.translation);
  const container = $('segments');
  const scroll = container.scrollTop;
  container.replaceChildren();
  function reorder(from, to) {
    if (from < 0 || to < 0 || to >= list.length || from === to) return;
    editor.move(list[from].id, to, list);
  }
  list.forEach((item, i) => {
    const row = html('div'), label = html('label'), check = html('input'), summary = html('span');
    row.className = 'segment';
    row.draggable = true;
    row.ondragstart = e => e.dataTransfer.setData('application/x-zcard-id', String(item.id));
    row.ondragover = e => e.preventDefault();
    row.ondrop = e => {
      e.preventDefault();
      const id = Number(e.dataTransfer.getData('application/x-zcard-id'));
      reorder(list.findIndex(x => x.id === id), i);
    };
    check.type = 'checkbox';
    check.checked = item.checked;
    check.onchange = () => { item.checked = check.checked; bridge.changed(); };
    const page = item.pageNumber ? `P${item.pageNumber}` : item.page;
    summary.textContent = `${i + 1}${page ? ' · ' + page : ''}`;
    label.append(check, summary);
    row.append(label);
    for (const [name, delta] of [['↑', -1], ['↓', 1], ['移除', 0]]) {
      const button = html('button');
      button.textContent = name;
      button.disabled = i + delta < 0 || i + delta >= list.length;
      button.onclick = () => {
        if (delta) return reorder(i, i + delta);
        editor.remove(item.id);
      };
      row.append(button);
    }
    container.append(row);
  });
  container.scrollTop = scroll;
  failed = failed.filter(job => list.some(s => s.id === job.id && s.checked));
  render();
}
function lock(value) {
  if (value) { panel(false); editor.reset(); }
  busy = value;
  ++generation;
  document.querySelector('header').inert = value;
  for (const key of ['close', 'stash', 'export', 'save', 'batch', 'retry', 'theme', 'font']) $(key).disabled = value;
  if (!value) {
    $('stop').hidden = true;
    refresh($('notice').textContent);
  }
}
async function translateQuote() {
  if (busy) return;
  const notice = $('notice');
  if (typeof bridge.translate !== 'function') {
    notice.textContent = '请安装或启用 Translate for Zotero';
    return;
  }
  const parts = selected();
  const errors = [];
  lock(true);
  try {
    for (const [i, item] of parts.entries()) {
      if (item.translation) continue;
      notice.textContent = `翻译中 ${i + 1}/${parts.length}`;
      try {
        const task = await bridge.translate(item.text, { pluginID: 'quote-card@jdsk.local', itemID: item.itemID });
        if (task.status !== 'success' || !task.result?.trim()) throw new Error('翻译失败');
        item.translation = task.result.trim();
      } catch (err) { errors.push(i + 1); }
    }
    $('include-translation').checked = parts.some(x => x.translation);
    notice.textContent = errors.length ? `选中项第 ${errors.join('、')} 段翻译失败，点击翻译摘录重试` : '翻译完成';
  } finally { lock(false); }
}

function pickerFor(folder) {
  const { FilePicker } = ChromeUtils.importESModule('chrome://zotero/content/modules/filePicker.mjs');
  const picker = new FilePicker();
  picker.init(window, folder ? '选择 Z·Card 导出文件夹' : '保存 Z·Card', folder ? picker.modeGetFolder : picker.modeSave);
  return picker;
}
async function png(target) {
  const blob = await new Promise(resolve => target.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('无法生成 PNG');
  return new Uint8Array(await blob.arrayBuffer());
}
async function saveCard() {
  if (busy || $('save').disabled) return;
  const parts = snapshot(), options = settings();
  if (!parts.length) return;
  lock(true);
  try {
    const target = html('canvas');
    await QuoteCard.loadFont(document.fonts, options[2]);
    QuoteCard.render(target, payload(parts), ...options);
    const picker = pickerFor(false);
    picker.appendFilter('PNG 图片', '*.png');
    picker.defaultString = QuoteCard.filename(parts[0].title);
    picker.defaultExtension = 'png';
    const result = await picker.show();
    if (![picker.returnOK, picker.returnReplace].includes(result)) return;
    await IOUtils.write(picker.file, await png(target));
    $('notice').textContent = '已保存 PNG';
  } catch (err) { $('notice').textContent = `保存失败：${err.message}`; }
  finally { lock(false); }
}
async function writeUnique(folder, base, bytes) {
  for (let n = 0; ; n++) {
    const path = PathUtils.join(folder, `${base}${n ? ` (${n})` : ''}.png`);
    try {
      await IOUtils.write(path, bytes, { mode: 'create' });
      return;
    } catch (err) {
      if (err.name !== 'NoModificationAllowedError' || !await IOUtils.exists(path)) throw err;
    }
  }
}
async function batch(retry) {
  if (busy) return;
  const jobs = snapshot().map((part, i) => ({ part, id: part.id, number: i + 1 }))
    .filter(job => !retry || failed.some(old => old.id === job.id));
  if (!jobs.length) return;
  const options = settings(), notice = $('notice');
  lock(true);
  cancelled = false;
  try {
    const picker = pickerFor(true);
    if (await picker.show() !== picker.returnOK) return;
    const folder = picker.file;
    await QuoteCard.loadFont(document.fonts, options[2]);
    const target = html('canvas');
    let saved = 0;
    failed = [];
    $('stop').hidden = false;
    for (const job of jobs) {
      if (cancelled || window.closed) break;
      const { part, number } = job;
      notice.textContent = `导出中 ${saved + failed.length + 1}/${jobs.length}`;
      try {
        QuoteCard.render(target, part, ...options);
        const title = QuoteCard.filename(part.title).replace(/-书摘\.png$/, '');
        const page = part.pageNumber || (/^\d+$/.test(part.page) ? part.page : '');
        const base = `${title}-${String(number).padStart(3, '0')}${page ? '-P' + page : ''}`;
        await writeUnique(folder, base, await png(target));
        saved++;
      } catch (err) { failed.push({ id: job.id, number, reason: err.message }); }
    }
    target.width = 0;
    notice.textContent = `成功 ${saved}，失败 ${failed.length}，未处理 ${jobs.length - saved - failed.length}`
      + (failed.length ? `。第 ${failed.map(f => f.number).join('、')} 张：${failed[0].reason}` : '');
  } catch (err) { notice.textContent = `导出失败：${err.message}`; }
  finally { lock(false); }
}

document.addEventListener('DOMContentLoaded', () => {
  const popup = $('font-options');
  for (const [group, choices] of QuoteCard.fontGroups) {
    popup.append(document.createXULElement('menuseparator'));
    for (const [value, label] of [['', group], ...choices]) {
      const option = document.createXULElement('menuitem');
      option.setAttribute('label', label);
      if (value) option.setAttribute('value', value);
      else { option.className = 'font-group'; option.setAttribute('disabled', 'true'); }
      popup.append(option);
    }
  }
  applyListOptions();
  for (const key of ['theme', 'font']) $(key).addEventListener('command', render);
  for (const key of ['comment', 'include-translation', 'individual']) $(key).onchange = render;
  $('add').onclick = () => { bridge.add(); $('notice').textContent = '请在原 PDF 中选中文字，点击「追加并返回预览」'; };
  $('manage').onclick = () => panel($('panel').hidden);
  $('all').onchange = () => { for (const item of items()) item.checked = $('all').checked; bridge.changed(); };
  $('sort').onclick = () => { editor.change(() => items().sort(bridge.documentOrder)); };
  $('clear').onclick = () => {
    if (items().length && window.confirm('清空这份 PDF 的摘录清单？')) {
      editor.change(() => items().length = 0, true);
    }
  };
  $('prev').onclick = () => { index--; preview.scrollTop = 0; render(); };
  $('next').onclick = () => { index++; preview.scrollTop = 0; render(); };
  $('translate').onclick = translateQuote;
  $('stash').onclick = async () => {
    const parts = snapshot();
    if (busy || !parts.length) return;
    lock(true);
    try {
      const count = await bridge.stash(parts, $('individual').checked ? 'individual' : 'merged', settings());
      $('notice').textContent = `已保存 ${count} 张卡片到 Z·Card 暂存区`;
    } catch (err) { $('notice').textContent = `暂存失败：${err.message}`; }
    finally { lock(false); }
  };
  const exportMenu = $('export-options'), exportButton = $('export');
  exportButton.onclick = () => exportMenu.openPopup(exportButton, 'before_end');
  exportMenu.addEventListener('popupshown', () => exportButton.setAttribute('aria-expanded', 'true'));
  exportMenu.addEventListener('popuphidden', () => exportButton.setAttribute('aria-expanded', 'false'));
  $('save').addEventListener('command', saveCard);
  $('batch').addEventListener('command', () => batch(false));
  $('retry').onclick = () => batch(true);
  $('stop').onclick = () => { cancelled = true; };
  $('close').onclick = () => window.close();
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !busy && !e.defaultPrevented && exportMenu.state === 'closed' && $('theme-options').state === 'closed' && $('font-options').state === 'closed') window.close();
  });
  bridge.refresh = (message, resetSession) => refresh(message, resetSession);
  bridge.list.notify = bridge.refresh;
  bridge.isBusy = () => busy;
  bridge.getSession = () => ({
    options: settings(),
    individual: $('individual').checked,
    index,
    scrollTop: preview.scrollTop,
    panelOpen: !$('panel').hidden,
  });
  bridge.applySession = s => {
    if (!s) return;
    if (s.options) {
      $('theme').value = s.options[0] || 'paper';
      $('comment').checked = !!s.options[1];
      $('font').value = s.options[2] || 'auto';
      $('include-translation').checked = !!s.options[3];
    }
    const multi = items().length > 1 && !bridge.list.stashView;
    $('individual').checked = multi && !!s.individual;
    $('merged').checked = !$('individual').checked;
    index = Number.isInteger(s.index) ? s.index : 0;
    panel(!!s.panelOpen && !bridge.list.stashView);
    refresh($('notice').textContent);
    preview.scrollTop = s.scrollTop || 0;
  };
  renderPin(!!bridge.pinned);
  $('pin').onclick = () => {
    const next = bridge.togglePin?.();
    if (typeof next === 'boolean') renderPin(next);
  };
  if (bridge.list.stashView) width = $('sheet').getBoundingClientRect().width || width;
  setupScrollbar();
  panel(false);
  $('merged').onchange = render;
  editor.setup();
  document.addEventListener('pointerdown', e => {
    if (!$('panel').hidden && !['panel','manage'].some(key => $(key).contains(e.target))) panel(false);
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('panel').hidden) {
      e.preventDefault();
      panel(false);
      $('manage').focus();
    }
  }, true);
  refresh(bridge.list.message);
  if (bridge.initialSession) bridge.applySession(bridge.initialSession);
}, { once: true });
