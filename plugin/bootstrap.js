const { classes: Cc, interfaces: Ci } = Components;
const PACKAGE = 'jdsk-quote-card';
const LABEL = '生成 Z·Card';
const TEXT_ANNOTATIONS = new Set(['highlight', 'underline']);
let chromeRegistration;
let listeners = [];
const previews = new Set();
const stashSection = 'zcard-stash';
const stashPath = PathUtils.join(PathUtils.profileDir, 'zcard-stash.json');
let stashCards = [];
let stashQueue = Promise.resolve();
let stashSequence = 0;
let stashRegisteredID;
const stashBodies = new Set();

async function loadStash() {
  try {
    stashCards = JSON.parse(await IOUtils.readUTF8(stashPath));
    if (!Array.isArray(stashCards)) stashCards = [];
    stashSequence = stashCards.reduce((max, card) => Math.max(max, Number(card.id) || 0), 0);
  } catch (err) {
    if (err.name !== 'NotFoundError') Zotero.logError(err);
    stashCards = [];
  }
}

function saveStash() {
  stashQueue = stashQueue.catch(() => {}).then(() => IOUtils.write(stashPath,
    new TextEncoder().encode(JSON.stringify(stashCards))));
  return stashQueue;
}

function updateStashMergeButtons() {
  for (const body of stashBodies) {
    const button = body.querySelector('.zcard-stash-merge');
    if (button) {
      button.textContent = `合并所选 (${selectedStashIDs.size})`;
      button.disabled = selectedStashIDs.size < 2;
    }
  }
}

function refreshStashPanes() {
  for (const body of stashBodies) {
    if (!body.isConnected) stashBodies.delete(body);
    else refreshStashPane(body);
  }
}

const expandedStashIDs = new Set();
const selectedStashIDs = new Set();
const stashPreviewWindows = new Set();
const stashPreviewCards = new WeakMap();
const stashPreviewTokens = new WeakMap();
const renderedStashPreviews = new WeakSet();
let stashPreviewSequence = 0;

function showStashPreviewError(frame, err) {
  Zotero.logError(err);
  const doc = frame.contentDocument;
  const loading = doc?.getElementById('loading');
  const error = doc?.getElementById('error');
  if (loading) loading.hidden = true;
  if (error) { error.hidden = false; error.textContent = err.message; }
}

function renderStashPreview(frame) {
  const card = stashPreviewCards.get(frame);
  if (!card || renderedStashPreviews.has(frame) || !frame.isConnected) return;
  try {
    const view = frame.contentWindow;
    if (typeof view.renderStashCard !== 'function') return;
    renderedStashPreviews.add(frame);
    view.renderStashCard(JSON.parse(JSON.stringify(card)))
      .catch(err => showStashPreviewError(frame, err));
  } catch (err) {
    showStashPreviewError(frame, err);
  }
}

function onStashPreviewMessage(event) {
  if (event.origin !== `chrome://${PACKAGE}` || event.data?.type !== 'zcard-stash-preview-ready') return;
  for (const body of stashBodies) {
    const frame = [...body.querySelectorAll('.zcard-stash-preview')]
      .find(item => stashPreviewTokens.get(item) === event.data.token);
    if (frame) {
      renderStashPreview(frame);
      return;
    }
  }
}

function watchStashPreviewWindow(win) {
  if (!win || stashPreviewWindows.has(win)) return;
  win.addEventListener('message', onStashPreviewMessage);
  stashPreviewWindows.add(win);
}

function refreshStashPane(body) {
  body.replaceChildren();
  const doc = body.ownerDocument;
  watchStashPreviewWindow(doc.defaultView);
  const wrap = doc.createElement('div');
  wrap.className = 'zcard-stash';
  wrap.style.cssText = 'display:grid;gap:8px;padding:8px;font:13px system-ui,sans-serif';
  const toolbar = doc.createElement('div');
  toolbar.className = 'zcard-stash-toolbar';
  toolbar.style.cssText = 'display:flex;align-items:center;gap:8px;justify-content:space-between';
  const heading = doc.createElement('span');
  heading.textContent = stashCards.length ? `已暂存 ${stashCards.length} 张卡片` : '暂存区为空';
  toolbar.append(heading);
  const merge = doc.createElement('button');
  merge.className = 'zcard-stash-merge';
  merge.textContent = `合并所选 (${selectedStashIDs.size})`;
  merge.disabled = selectedStashIDs.size < 2;
  merge.onclick = mergeSelectedStashCards;
  toolbar.append(merge);
  wrap.append(toolbar);
  for (const card of [...stashCards].reverse()) {
    const parts = card.segments || [];
    const entry = doc.createElement('section');
    entry.className = 'zcard-stash-entry';
    entry.style.cssText = 'border-bottom:1px solid color-mix(in srgb,CanvasText 15%,Canvas);padding:6px 0';
    const row = doc.createElement('div');
    row.className = 'zcard-stash-row';
    row.style.cssText = 'display:flex;align-items:center;gap:5px;min-width:0';
    const check = doc.createElement('input');
    check.type = 'checkbox';
    check.checked = selectedStashIDs.has(card.id);
    check.setAttribute('aria-label', '选择暂存项');
    check.onchange = () => {
      if (check.checked) selectedStashIDs.add(card.id);
      else selectedStashIDs.delete(card.id);
      updateStashMergeButtons();
    };
    const toggle = doc.createElement('button');
    toggle.className = 'zcard-stash-toggle';
    toggle.style.cssText = 'flex:none;min-width:24px;border:0;background:transparent;font-size:16px';
    toggle.textContent = expandedStashIDs.has(card.id) ? '▾' : '▸';
    toggle.title = expandedStashIDs.has(card.id) ? '收起预览' : '展开预览';
    toggle.setAttribute('aria-expanded', String(expandedStashIDs.has(card.id)));
    toggle.onclick = () => {
      if (expandedStashIDs.has(card.id)) expandedStashIDs.delete(card.id);
      else expandedStashIDs.add(card.id);
      refreshStashPanes();
    };
    const title = doc.createElement('span');
    title.className = 'zcard-stash-title';
    title.style.cssText = 'flex:1;min-width:0;overflow-wrap:anywhere';
    title.textContent = `${card.name || parts[0]?.title || '书摘'} · ${card.mode === 'merged' ? `合并 · ${parts.length} 段` : '单段'}`;
    const rename = doc.createElement('button');
    rename.textContent = '重命名';
    rename.onclick = () => renameStashCard(card);
    const remove = doc.createElement('button');
    remove.textContent = '删除';
    remove.onclick = () => deleteStashCard(card);
    row.append(check, toggle, title, rename, remove);
    entry.append(row);
    if (expandedStashIDs.has(card.id)) {
      const frame = doc.createElement('iframe');
      frame.className = 'zcard-stash-preview';
      frame.style.cssText = 'display:block;width:100%;height:min(460px,60vh);border:0;margin-top:6px;background:transparent';
      frame.title = '暂存卡片预览';
      stashPreviewCards.set(frame, card);
      const token = String(++stashPreviewSequence);
      stashPreviewTokens.set(frame, token);
      frame.addEventListener('load', () => renderStashPreview(frame), { once: true });
      entry.append(frame);
      frame.src = `chrome://${PACKAGE}/content/stash-preview.xhtml?preview=${token}`;
    }
    wrap.append(entry);
  }
  body.append(wrap);
}

async function deleteStashCard(card) {
  const previous = stashCards;
  stashCards = stashCards.filter(item => item.id !== card.id);
  selectedStashIDs.delete(card.id);
  expandedStashIDs.delete(card.id);
  try { await saveStash(); refreshStashPanes(); }
  catch (err) { stashCards = previous; Zotero.logError(err); refreshStashPanes(); }
}

async function mergeSelectedStashCards() {
  const selected = stashCards.filter(card => selectedStashIDs.has(card.id));
  if (selected.length < 2) return;
  const segments = selected.flatMap(card => card.segments.map(item => ({ ...item })));
  const first = selected[0];
  const merged = {
    id: ++stashSequence,
    mode: 'merged',
    name: `${first.name || first.segments[0]?.title || '书摘'} · 合并`,
    segments,
    options: first.options,
  };
  const previous = stashCards;
  stashCards = stashCards.filter(card => !selectedStashIDs.has(card.id));
  stashCards.push(merged);
  for (const card of selected) {
    selectedStashIDs.delete(card.id);
    expandedStashIDs.delete(card.id);
  }
  expandedStashIDs.add(merged.id);
  try { await saveStash(); refreshStashPanes(); }
  catch (err) {
    stashCards = previous;
    expandedStashIDs.delete(merged.id);
    for (const card of selected) selectedStashIDs.add(card.id);
    Zotero.logError(err);
    refreshStashPanes();
  }
}

async function renameStashCard(card) {
  const owner = Zotero.getMainWindow();
  const name = owner.prompt('重命名暂存项', card.name || card.segments?.[0]?.title || '书摘');
  if (name == null || !name.trim()) return;
  const oldName = card.name;
  card.name = name.trim();
  try { await saveStash(); refreshStashPanes(); }
  catch (err) { card.name = oldName; Zotero.logError(err); refreshStashPanes(); }
}

async function startup({ id, rootURI }) {
  await loadStash();
  const manager = Cc['@mozilla.org/addons/addon-manager-startup;1']
    .getService(Ci.amIAddonManagerStartup);
  chromeRegistration = manager.registerChrome(Services.io.newURI(`${rootURI}manifest.json`), [
    ['content', PACKAGE, 'content/'],
  ]);
  listeners = [
    ['renderToolbar', onToolbar],
    ['renderTextSelectionPopup', onSelection],
    ['createAnnotationContextMenu', onAnnotationMenu],
  ];
  for (const [name, handler] of listeners) Zotero.Reader.registerEventListener(name, handler, id);
  stashRegisteredID = Zotero.ItemPaneManager.registerSection({
    paneID: stashSection,
    pluginID: id,
    header: { l10nID: 'zcard-stash-pane', icon: `chrome://${PACKAGE}/content/icons/Z-Card.svg` },
    sidenav: { l10nID: 'zcard-stash-pane', icon: `chrome://${PACKAGE}/content/icons/Z-Card.svg` },
    onRender: ({ body }) => { stashBodies.add(body); refreshStashPane(body); },
  });
}

function shutdown() {
  for (const [name, handler] of listeners) Zotero.Reader.unregisterEventListener(name, handler);
  listeners = [];
  for (const win of previews) if (!win.closed) win.close();
  previews.clear();
  for (const win of stashPreviewWindows) win.removeEventListener('message', onStashPreviewMessage);
  stashPreviewWindows.clear();
  stashBodies.clear();
  try { if (stashRegisteredID) Zotero.ItemPaneManager.unregisterSection(stashRegisteredID); } catch (err) { Zotero.logError(err); }
  stashRegisteredID = null;
  for (const list of lists.values()) {
    for (const button of list.buttons) button.remove();
  }
  lists.clear();
  chromeRegistration?.destruct();
  chromeRegistration = null;
}

function plain(value) {
  return typeof value === 'string' ? value
    .replace(/<\/?(?:b|i|em|strong|sup|sub)>/gi, '')
    .replace(/\r\n?/g, '\n')
    .trim() : '';
}

function annotationPosition(annotation) {
  if (annotation?.position) return annotation.position;
  try {
    return JSON.parse(annotation?.annotationPosition || '{}');
  } catch (_) {
    return {};
  }
}

const outlines = new WeakMap();
async function chapters(pdf) {
  const entries = [];
  async function visit(items, depth = 0) {
    for (const item of items || []) {
      try {
        const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
        const ref = dest?.[0];
        const index = Number.isInteger(ref) ? ref : ref && await pdf.getPageIndex(ref);
        if (Number.isInteger(index) && index >= 0 && plain(item.title)) {
          entries.push({ index, depth, title: plain(item.title) });
        }
      } catch (err) { Zotero.logError(err); }
      await visit(item.items, depth + 1);
    }
  }
  await visit(await pdf.getOutline());
  return entries.sort((a, b) => b.index - a.index || b.depth - a.depth);
}

async function getPageContext(reader, position) {
  const context = {};
  try {
    const pdf = reader?._internalReader?._primaryView?._iframeWindow?.PDFViewerApplication?.pdfDocument;
    if (!pdf) return context;
    context.totalPages = pdf.numPages;
    if (!Number.isInteger(position.pageIndex)) return context;
    if (!outlines.has(pdf)) outlines.set(pdf, chapters(pdf));
    context.chapter = (await outlines.get(pdf)).find(c => c.index <= position.pageIndex)?.title;
  } catch (err) { Zotero.logError(err); }
  return context;
}

function makeCard(attachment, text, pageLabel, comment = '') {
  const source = (attachment.parentID && Zotero.Items.get(attachment.parentID)) || attachment;
  const creators = source.getCreators();
  const primaryType = Zotero.CreatorTypes.getPrimaryIDForType(source.itemTypeID);
  const writers = creators.filter(({creatorTypeID}) => creatorTypeID === primaryType);
  const author = writers.map(({firstName, lastName, fieldMode}) => {
    if (fieldMode) return plain(lastName);
    if (/^[\p{Script=Han}·]+$/u.test(lastName) && /^[\p{Script=Han}·]*$/u.test(firstName)) {
      return `${lastName}${firstName}`;
    }
    return [firstName, lastName].filter(Boolean).join(' ');
  }).filter(Boolean).join('、');
  return { text: plain(text), comment: plain(comment), title: plain(source.getField('title')),
    author, username: plain(Zotero.Users.getCurrentUsername()), page: plain(pageLabel), itemID: source.id };
}

function onSelection({ reader, doc, params, append }) {
  const annotation = params?.annotation;
  if (reader.type !== 'pdf' || !plain(annotation?.text)) return;
  const button = doc.createElementNS('http://www.w3.org/1999/xhtml', 'button');
  button.type = 'button';
  button.className = 'toolbar-button wide-button';
  button.setAttribute('data-tabstop', '1');
  button.style.gap = '6px';
  function svgElement(tag, attributes) {
    const node = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  const icon = svgElement('svg', {
    width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false',
  });
  icon.style.cssText = 'flex:none;pointer-events:none';
  icon.append(
    svgElement('rect', { y: 4, width: 12, height: 12, rx: 1.3, fill: '#72BDEF' }),
    svgElement('rect', { x: 3, width: 13, height: 13, rx: 1.3, fill: '#218ADF' }),
    svgElement('path', { fill: 'white', d: 'M6 2.5h7V4L8.5 9H13v1.5H6V9l4.5-5H6Z' }),
  );
  button.append(icon, LABEL);
  const list = collection(reader);
  const row = doc.createElementNS('http://www.w3.org/1999/xhtml', 'div');
  row.style.cssText = 'display:flex;gap:5px';
  button.style.flex = '1';
  const plus = button.cloneNode(false);
  plus.style.flex = '0 0 42px';
  const pending = list.pending;
  if (pending) button.textContent = '追加并返回预览';
  plus.textContent = pending ? '取消' : `＋${list.items.length || ''}`;
  plus.title = pending ? '取消追加' : '添加到多段摘录';
  const collect = mode => {
    const attachment = Zotero.Items.get(reader.itemID);
    if (!attachment) return;
    const item = segment(attachment, annotation, false);
    enqueue(list, [item], mode, 0, message => {
      plus.textContent = `＋${list.items.length}`;
      plus.title = message;
      button.textContent = `查看清单 (${list.items.length})`;
      button.onclick = () => show(list);
    });
  };
  button.onclick = () => collect(pending ? 'append' : 'single');
  plus.onclick = () => {
    if (list.pending) {
      list.pending = null;
      show(list);
    } else collect('collect');
  };
  row.append(button, plus);
  append(row);
}

const lists = new Map();
let nextId = 0;
function collection(reader) {
  if (!lists.has(reader.itemID)) lists.set(reader.itemID, {
    items: [], buttons: new Set(), queue: Promise.resolve(),
  });
  const list = lists.get(reader.itemID);
  list.reader = reader;
  return list;
}

function refresh(list, message = '') {
  for (const button of list.buttons) {
    if (!button.isConnected) list.buttons.delete(button);
    else button.textContent = `Z·Card ${list.items.length}`;
  }
  list.notify?.(message);
}

function onToolbar({ reader, doc, append }) {
  if (reader.type !== 'pdf') return;
  const list = collection(reader);
  const button = doc.createElementNS('http://www.w3.org/1999/xhtml', 'button');
  button.className = 'toolbar-button';
  button.style.cssText = 'width:auto;padding:0 6px;white-space:nowrap';
  button.title = '打开多段摘录清单';
  button.textContent = `Z·Card ${list.items.length}`;
  button.onclick = () => show(collection(reader));
  append(button);
  for (const old of list.buttons) if (!old.isConnected) list.buttons.delete(old);
  list.buttons.add(button);
}

function segment(attachment, a, saved) {
  const position = annotationPosition(a) || {};
  const data = saved ? makeCard(attachment, a.annotationText, a.annotationPageLabel, a.annotationComment)
    : makeCard(attachment, a.text, a.pageLabel);
  return { ...data, id: ++nextId, checked: true, key: saved ? a.key : '',
    sortIndex: (saved ? a.annotationSortIndex : a.sortIndex) || '',
    pageNumber: Number.isInteger(position.pageIndex) ? position.pageIndex + 1 : undefined,
    anchor: position.rects?.length && JSON.stringify([position.pageIndex, position.rects, position.nextPageRects]) };
}

function insert(list, item) {
  const existing = list.items.find(s => (item.key && s.key === item.key)
    || (item.anchor && item.anchor === s.anchor && item.text === s.text));
  if (!existing) list.items.push(item);
  else {
    existing.checked = true;
    if (item.key) Object.assign(existing, { key: item.key, comment: item.comment });
    if (item.translation) existing.translation = item.translation;
  }
  return !existing;
}

function enqueue(list, items, mode, skipped = 0, feedback) {
  const reader = list.reader;
  list.queue = list.queue.then(async () => {
    for (const item of items) {
      Object.assign(item, await getPageContext(reader, { pageIndex: item.pageNumber - 1 }));
    }
    if (!chromeRegistration || lists.get(reader.itemID) !== list) return;
    if (mode === 'single') return show({ items, buttons: new Set(), reader, single: true });
    for (const item of items) if (!insert(list, item)) skipped++;
    const message = `已收集 ${list.items.length} 段` + (skipped ? `，跳过 ${skipped} 条无效或重复摘录` : '');
    list.pending = null;
    list.message = message;
    refresh(list, message);
    feedback?.(message);
    if (mode !== 'collect') show(list);
  }).catch(err => Zotero.logError(err));
  return list.queue;
}

function onAnnotationMenu({ reader, params, append }) {
  if (reader.type !== 'pdf' || !params?.ids?.length) return;
  const attachment = Zotero.Items.get(reader.itemID);
  if (!attachment) return;
  const items = params.ids.map(key => Zotero.Items.getByLibraryAndKey(attachment.libraryID, key))
    .filter(a => a?.isAnnotation() && a.parentID === attachment.id && TEXT_ANNOTATIONS.has(a.annotationType) && plain(a.annotationText))
    .map(a => segment(attachment, a, true)).sort(documentOrder);
  if (!items.length) return;
  const list = collection(reader);
  const single = params.ids.length === 1 && !list.pending;
  const label = single ? LABEL : list.items.length ? `追加 ${items.length} 段到已有清单` : `用所选 ${items.length} 段生成 Z·Card`;
  append({ label, onCommand() {
    setTimeout(() => {
      if (chromeRegistration) enqueue(list, items, single ? 'single' : 'append', params.ids.length - items.length);
    }, 50);
  } });
}

function documentOrder(a, b) {
  return (a.pageNumber ?? Infinity) - (b.pageNumber ?? Infinity) || a.sortIndex.localeCompare(b.sortIndex);
}

async function stashCardsFromPreview(parts, mode, options) {
  const saved = mode === 'merged'
    ? [{ id: ++stashSequence, mode, segments: parts.map(item => ({ ...item })), options }]
    : parts.map(item => ({ id: ++stashSequence, mode: 'individual', segments: [{ ...item }], options }));
  stashCards.push(...saved);
  try {
    await saveStash();
    refreshStashPanes();
    return saved.length;
  } catch (err) {
    stashCards = stashCards.filter(card => !saved.some(item => item.id === card.id));
    throw err;
  }
}

function show(list) {
  if (list.win && !list.win.closed) {
    list.pending = null;
    list.win.focus();
    return;
  }
  const owner = Zotero.getMainWindow();
  const bridge = {
    list, documentOrder, translate: list.stashView ? null : Zotero.PDFTranslate?.api?.translate,
    changed: () => refresh(bridge.list),
    stash: (parts, mode, options) => stashCardsFromPreview(parts, mode, options),
    add() {
      const target = collection(bridge.list.reader);
      if (bridge.list.single) {
        if (target.win && !target.win.closed) {
          insert(target, bridge.list.items[0]);
          refresh(target);
          show(target);
          return;
        }
        insert(target, bridge.list.items[0]);
        target.notify = bridge.list.notify;
        target.win = bridge.list.win;
        bridge.list = target;
        refresh(target);
      }
      target.pending = target.win;
      const reader = target.reader;
      const win = reader._window || owner;
      if (reader.tabID) win.Zotero_Tabs?.select(reader.tabID);
      win.focus();
      reader.focus?.();
    },
  };
  const win = owner.openDialog(`chrome://${PACKAGE}/content/preview.xhtml`, '',
    'chrome,centerscreen,resizable,width=680,height=780', { wrappedJSObject: bridge });
  if (!win) return;
  list.win = win;
  previews.add(win);
  win.addEventListener('unload', () => {
    previews.delete(win);
    if (bridge.list.win === win) {
      bridge.list.win = bridge.list.notify = bridge.list.pending = null;
    }
  }, { once: true });
}
