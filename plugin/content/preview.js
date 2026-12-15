'use strict';

const arg = window.arguments?.[0];
const card = (arg?.wrappedJSObject || arg)?.card;
const $ = (id) => document.getElementById(id);
const canvas = $('card');
const theme = makePicker('theme', [['', [['paper', '米白纸页'], ['night', '深色']]]]);
const font = makePicker('font', [['', [['auto', '按正文语言自动选择']]], ...QuoteCard.fontGroups]);
const comment = $('comment');
const status = $('status');
const save = $('save');
let ready = false;
let saving = false;
let renderId = 0;

let closeOpenPicker;

function makePicker(id, groups) {
  const button = $(id);
  const menu = $(`${id}-options`);
  const options = [];
  let selected = 0;
  let active = 0;
  const element = (className) => {
    const node = document.createElementNS(menu.namespaceURI, 'div');
    node.className = className;
    return node;
  };
  for (const [label, items] of groups) {
    const group = label ? element('picker-group') : menu;
    if (label) {
      const heading = element('picker-group-label');
      heading.id = `${id}-group-${options.length}`;
      heading.textContent = label;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-labelledby', heading.id);
      group.append(heading);
      menu.append(group);
    }
    for (const [value, name] of items) {
      const index = options.length;
      const row = element('picker-option');
      row.id = `${id}-option-${index}`;
      row.textContent = name;
      row.setAttribute('role', 'option');
      row.addEventListener('mousedown', (event) => event.preventDefault());
      row.addEventListener('click', () => {
        if (button.disabled) return;
        select(index);
        hide();
        button.focus();
      });
      group.append(row);
      options.push({ value, name, row });
    }
  }

  function select(index, notify = true) {
    const changed = index !== selected;
    selected = index;
    button.textContent = options[index].name;
    options.forEach(({ row }, i) => row.setAttribute('aria-selected', String(i === index)));
    if (changed && notify) button.dispatchEvent(new Event('change'));
  }

  function highlight(index) {
    active = index;
    options.forEach(({ row }, i) => row.classList.toggle('active', i === index));
    const row = options[index].row;
    button.setAttribute('aria-activedescendant', row.id);
    const bounds = menu.getBoundingClientRect();
    const target = row.getBoundingClientRect();
    if (target.top < bounds.top + 4) menu.scrollTop -= bounds.top + 4 - target.top;
    else if (target.bottom > bounds.bottom - 4) menu.scrollTop += target.bottom - bounds.bottom + 4;
  }

  function show() {
    closeOpenPicker?.();
    closeOpenPicker = hide;
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    highlight(selected);
  }

  function hide() {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    if (closeOpenPicker === hide) closeOpenPicker = undefined;
  }

  button.addEventListener('click', () => menu.hidden ? show() : hide());
  button.addEventListener('blur', hide);
  button.addEventListener('keydown', (event) => {
    const index = menu.hidden ? selected : active;
    let next;
    switch (event.key) {
      case 'ArrowDown': next = Math.min(options.length - 1, index + 1); break;
      case 'ArrowUp': next = Math.max(0, index - 1); break;
      case 'Home': next = 0; break;
      case 'End': next = options.length - 1; break;
      case 'Enter':
      case ' ':
        if (menu.hidden) show();
        else { select(active); hide(); }
        break;
      case 'Escape':
        if (menu.hidden) return;
        hide();
        break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (next !== undefined) menu.hidden ? select(next) : highlight(next);
  });
  document.addEventListener('click', (event) => {
    if (!button.parentElement.contains(event.target)) hide();
  });
  select(0, false);
  return {
    get value() { return options[selected].value; },
    set disabled(disabled) { if (disabled) hide(); button.disabled = disabled; },
    addEventListener(type, listener) { button.addEventListener(type, listener); },
  };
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

$('comment-option').hidden = !card?.comment;
theme.addEventListener('change', updatePreview);
font.addEventListener('change', updatePreview);
comment.addEventListener('change', updatePreview);
$('close').addEventListener('click', () => window.close());
save.addEventListener('click', saveCard);
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !saving) window.close(); });
updatePreview();
