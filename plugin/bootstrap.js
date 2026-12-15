const { classes: Cc, interfaces: Ci } = Components;
const PACKAGE = 'jdsk-quote-card';
const LABEL = '生成书摘卡片';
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
    author, page: plain(pageLabel), itemID: source.id };
}

function onSelection({ reader, doc, params, append }) {
  const annotation = params?.annotation;
  if (reader.type !== 'pdf' || !plain(annotation?.text)) return;
  const button = doc.createElementNS('http://www.w3.org/1999/xhtml', 'button');
  button.type = 'button';
  button.className = 'quote-card-selection';
  button.textContent = LABEL;
  button.style.cssText = 'display:block; width:100%; padding:6px 10px; margin-top:4px; border:1px solid currentColor; border-radius:5px; background:transparent; color:inherit; cursor:pointer; white-space:nowrap; font:inherit;';
  button.addEventListener('click', () => {
    const attachment = Zotero.Items.get(reader.itemID);
    if (attachment) openPreview(makeCard(attachment, annotation.text, annotation.pageLabel));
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
        annotation.annotationComment));
    }, 50);
  } });
}

function openPreview(card) {
  const owner = Zotero.getMainWindow();
  if (!owner || !card.text) return;
  const translate = Zotero.PDFTranslate?.api?.translate;
  const win = owner.openDialog(`chrome://${PACKAGE}/content/preview.xhtml`, '',
    'chrome,centerscreen,resizable,width=620,height=760',
    { wrappedJSObject: { card, translate } });
  if (!win) return;
  previews.add(win);
  win.addEventListener('unload', () => previews.delete(win), { once: true });
}
