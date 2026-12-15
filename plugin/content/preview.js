'use strict';

const arg = window.arguments?.[0];
const card = (arg?.wrappedJSObject || arg)?.card;
const $ = (id) => document.getElementById(id);
const canvas = $('card');
const theme = $('theme');
const font = $('font');
const comment = $('comment');
const status = $('status');
const save = $('save');
let ready = false;
let saving = false;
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
    const {width, height} = QuoteCard.render(canvas, card, theme.value, comment.checked, font.value);
    canvas.hidden = false;
    status.textContent = `${width} × ${height} 像素`;
    ready = true;
  } catch (err) {
    if (id !== renderId) return;
    canvas.hidden = true;
    status.textContent = err.message;
  }
  save.disabled = !ready || saving;
}

async function saveCard() {
  if (saving || !ready) return;
  saving = true;
  save.disabled = theme.disabled = font.disabled = comment.disabled = true;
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
    theme.disabled = font.disabled = comment.disabled = false;
    save.disabled = !ready;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupPickers();
  $('comment-option').hidden = !card?.comment;
  comment.addEventListener('change', updatePreview);
  $('close').addEventListener('click', () => window.close());
  save.addEventListener('click', saveCard);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !saving
      && $('theme-options').state === 'closed' && $('font-options').state === 'closed') window.close();
  });
  updatePreview();
}, { once: true });
