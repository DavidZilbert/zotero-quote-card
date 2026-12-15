'use strict';

const arg = window.arguments?.[0];
const card = (arg?.wrappedJSObject || arg)?.card;
const translate = (arg?.wrappedJSObject || arg)?.translate;
const $ = (id) => document.getElementById(id);
const canvas = $('card');
const theme = $('theme');
const font = $('font');
const comment = $('comment');
const includeTranslation = $('include-translation');
const translateButton = $('translate');
const translationOption = $('translation-option');
const status = $('status');
const save = $('save');
let ready = false;
let saving = false;
let translating = false;
let renderId = 0;

function setupPickers() {
  const popup = $('font-options');
  for (const [group, items] of QuoteCard.fontGroups) {
    popup.append(document.createXULElement('menuseparator'));
    const heading = document.createXULElement('menuitem');
    heading.className = 'font-group';
    heading.setAttribute('label', group);
    heading.setAttribute('disabled', 'true');
    popup.append(heading);
    for (const [value, label] of items) {
      const item = document.createXULElement('menuitem');
      item.setAttribute('value', value);
      item.setAttribute('label', label);
      popup.append(item);
    }
  }
  theme.value = 'paper';
  font.value = 'auto';
  theme.addEventListener('command', updatePreview);
  font.addEventListener('command', updatePreview);
}

async function updatePreview() {
  const id = ++renderId;
  ready = false;
  save.disabled = true;
  try {
    if (!card?.text) throw new Error('没有可生成书摘的文字。');
    await QuoteCard.loadFont(document.fonts, font.value);
    if (id !== renderId) return;
    const {width, height} = QuoteCard.render(canvas, card, theme.value, comment.checked, font.value, includeTranslation.checked);
    canvas.hidden = false;
    status.textContent = `${width} × ${height} 像素`;
    ready = true;
  } catch (err) {
    if (id !== renderId) return;
    canvas.hidden = true;
    status.textContent = err.message;
  }
  save.disabled = !ready || saving;
  translateButton.disabled = saving || translating;
}

async function translateQuote() {
  if (translating || saving) return;
  if (typeof translate !== 'function') {
    status.textContent = '未检测到 Translate for Zotero，请安装或启用该插件后重试。';
    return;
  }
  translating = true;
  translateButton.disabled = true;
  translateButton.label = '翻译中…';
  translateButton.textContent = '翻译中…';
  try {
    const task = await translate(card.text, { pluginID: 'quote-card@jdsk.local', itemID: card.itemID });
    if (task.status !== 'success' || typeof task.result !== 'string' || !task.result.trim()) {
      throw new Error(task.result || `翻译未完成（${task.status || '未知状态'}）。`);
    }
    card.translation = task.result.trim();
    translationOption.hidden = false;
    includeTranslation.checked = true;
    status.textContent = '翻译完成';
    await updatePreview();
  } catch (err) {
    card.translation = '';
    translationOption.hidden = true;
    includeTranslation.checked = false;
    status.textContent = `翻译失败：${String(err?.message || err).slice(0, 240)}`;
  } finally {
    translating = false;
    translateButton.disabled = false;
    translateButton.label = '翻译摘录';
    translateButton.textContent = '翻译摘录';
  }
}

async function saveCard() {
  if (saving || !ready) return;
  saving = true;
  save.disabled = translateButton.disabled = theme.disabled = font.disabled = comment.disabled = includeTranslation.disabled = true;
  try {
    const { FilePicker } = ChromeUtils.importESModule('chrome://zotero/content/modules/filePicker.mjs');
    const picker = new FilePicker();
    picker.init(window, '保存书摘卡片', picker.modeSave);
    picker.appendFilter('PNG 图片', '*.png');
    picker.defaultString = QuoteCard.filename(card.title);
    picker.defaultExtension = 'png';
    const result = await picker.show();
    if (![picker.returnOK, picker.returnReplace].includes(result)) return;
    const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw new Error('无法生成 PNG');
    await IOUtils.write(picker.file, new Uint8Array(await image.arrayBuffer()));
    status.textContent = '已保存 PNG';
  } catch (err) {
    status.textContent = `保存失败：${err.message}`;
    console.error(err);
  } finally {
    saving = false;
    theme.disabled = font.disabled = comment.disabled = includeTranslation.disabled = false;
    translateButton.disabled = false;
    translateButton.textContent = '翻译摘录';
    save.disabled = !ready;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupPickers();
  $('comment-option').hidden = !card?.comment;
  translationOption.hidden = !card?.translation;
  translateButton.addEventListener('click', translateQuote);
  theme.addEventListener('command', updatePreview);
  font.addEventListener('command', updatePreview);
  comment.addEventListener('change', updatePreview);
  includeTranslation.addEventListener('change', updatePreview);
  const preview = $('preview');
  preview.addEventListener('keydown', (event) => {
    const steps = { PageDown: preview.clientHeight * 0.85, PageUp: -preview.clientHeight * 0.85,
      ArrowDown: 72, ArrowUp: -72, Home: -preview.scrollTop, End: preview.scrollHeight };
    if (!(event.key in steps) || /^(INPUT|BUTTON|MENULIST|TEXTAREA)$/.test(event.target.tagName)) return;
    event.preventDefault();
    preview.scrollBy({ top: steps[event.key], behavior: 'auto' });
  });
  window.addEventListener('wheel', (event) => {
    if (preview.contains(event.target) || $('theme').contains(event.target) || $('font').contains(event.target)) return;
    preview.scrollBy({ top: event.deltaY, behavior: 'auto' });
  }, { passive: true });
  $('close').addEventListener('click', () => window.close());
  save.addEventListener('click', saveCard);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !saving
      && $('theme-options').state === 'closed' && $('font-options').state === 'closed') window.close();
  });
  updatePreview();
}, { once: true });
