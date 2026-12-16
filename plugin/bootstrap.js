const { classes: Cc, interfaces: Ci } = Components;
const PACKAGE = 'jdsk-quote-card';
const LABEL = '生成 Z·Card';
const TEXT_ANNOTATIONS = new Set(['highlight', 'underline']);
let chromeRegistration;
let listeners = [];
const previews = new Set();

function startup({ id, rootURI }) {
  const manager = Cc['@mozilla.org/addons/addon-manager-startup;1']
    .getService(Ci.amIAddonManagerStartup);
  chromeRegistration = manager.registerChrome(Services.io.newURI(`${rootURI}manifest.json`), [
    ['content', PACKAGE, 'content/'],
  ]);
  listeners = [
    ['renderTextSelectionPopup', onSelection],
    ['createAnnotationContextMenu', onAnnotationMenu],
  ];
  for (const [name, handler] of listeners) Zotero.Reader.registerEventListener(name, handler, id);
}

function shutdown() {
  for (const [name, handler] of listeners) Zotero.Reader.unregisterEventListener(name, handler);
  listeners = [];
  for (const win of previews) if (!win.closed) win.close();
  previews.clear();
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

async function getPageContext(reader, position) {
  const pageIndex = position?.pageIndex;
  const pdfDocument = reader?._internalReader?._primaryView?._iframeWindow
    ?.PDFViewerApplication?.pdfDocument;
  if (!pdfDocument) return {};
  const context = { totalPages: pdfDocument.numPages };
  if (!Number.isInteger(pageIndex)) return context;
  context.pageNumber = pageIndex + 1;
  try {
    const outline = await pdfDocument.getOutline();
    let chapter = null;
    async function visit(items, depth = 0) {
      for (const item of items || []) {
        let itemPage = -1;
        if (item.dest) {
          const destination = typeof item.dest === 'string'
            ? await pdfDocument.getDestination(item.dest) : item.dest;
          const ref = destination?.[0];
          if (Number.isInteger(ref)) itemPage = ref;
          else if (ref) itemPage = await pdfDocument.getPageIndex(ref);
        }
        if (itemPage >= 0 && itemPage <= pageIndex
          && (!chapter || itemPage > chapter.pageIndex
            || (itemPage === chapter.pageIndex && depth > chapter.depth))) {
          chapter = { title: plain(item.title), pageIndex: itemPage, depth };
        }
        await visit(item.items, depth + 1);
      }
    }
    await visit(outline);
    if (chapter?.title) context.chapter = chapter.title;
  } catch (err) {
    Zotero.logError(err);
  }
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
  button.addEventListener('click', () => {
    const attachment = Zotero.Items.get(reader.itemID);
    if (attachment) openPreview(makeCard(attachment, annotation.text, annotation.pageLabel), reader, annotation.position);
  });
  append(button);
}

function onAnnotationMenu({ reader, params, append }) {
  if (reader.type !== 'pdf' || params?.ids?.length !== 1) return;
  const attachment = Zotero.Items.get(reader.itemID);
  if (!attachment) return;
  const annotation = Zotero.Items.getByLibraryAndKey(attachment.libraryID, params.ids[0]);
  if (!annotation?.isAnnotation() || annotation.parentID !== attachment.id
    || !TEXT_ANNOTATIONS.has(annotation.annotationType) || !plain(annotation.annotationText)) return;
  append({ label: LABEL, onCommand() {
    setTimeout(() => {
      if (!chromeRegistration) return;
      openPreview(makeCard(attachment, annotation.annotationText, annotation.annotationPageLabel,
        annotation.annotationComment), reader, annotationPosition(annotation));
    }, 50);
  } });
}

async function openPreview(card, reader, position) {
  const owner = Zotero.getMainWindow();
  if (!owner || !card.text) return;
  Object.assign(card, await getPageContext(reader, position));
  const translate = Zotero.PDFTranslate?.api?.translate;
  const win = owner.openDialog(`chrome://${PACKAGE}/content/preview.xhtml`, '',
    'chrome,centerscreen,resizable,width=620,height=760',
    { wrappedJSObject: { card, translate } });
  if (!win) return;
  previews.add(win);
  win.addEventListener('unload', () => previews.delete(win), { once: true });
}
