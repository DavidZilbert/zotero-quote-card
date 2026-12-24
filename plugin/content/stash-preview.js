'use strict';

const canvas = document.getElementById('card');
const error = document.getElementById('error');
const loading = document.getElementById('loading');
const sheet = document.getElementById('sheet');
const regions = document.getElementById('regions');
const sourceStatus = document.getElementById('source-status');
const doubleClickDelay = 500;
let activeCard, generation = 0, width = 0, jumpTimer, statusTimer;
const loadingTimer = setTimeout(() => {
  if (!loading.hidden) showError('预览加载超时，请收起后重新展开，或单击标题打开主预览。');
}, 5000);

function cancelJump() {
  clearTimeout(jumpTimer);
}

function resetRegions() {
  cancelJump();
  regions.replaceChildren();
}

function showError(message) {
  clearTimeout(loadingTimer);
  resetRegions();
  canvas.hidden = loading.hidden = true;
  error.textContent = message;
  error.hidden = false;
}

function mountRegions(layout) {
  for (const [index, region] of layout.regions.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'region';
    button.style.top = `${100 * region.top / layout.height}%`;
    button.style.height = `${100 * (region.bottom - region.top) / layout.height}%`;
    button.title = '单击跳转到 PDF 原文，双击在 Z·Card 主预览中打开';
    button.setAttribute('aria-label', `第 ${index + 1} 段，跳转到 PDF 原文`);
    const jump = () => {
      if (button.isConnected) document.dispatchEvent(new CustomEvent('zcard-stash-source', { detail: index }));
    };
    button.onclick = event => {
      cancelJump();
      if (event.detail === 0) jump();
      else if (event.detail === 1) jumpTimer = setTimeout(jump, doubleClickDelay);
    };
    button.ondblclick = () => openPreview(index);
    regions.append(button);
  }
}

async function render() {
  const id = ++generation;
  resetRegions();
  try {
    const parts = activeCard.segments;
    if (!parts?.length) throw new Error('暂存卡片没有可预览的段落。');
    const [theme = 'paper', comment = false, font = 'auto', translation = false] = activeCard.options || [];
    await QuoteCard.loadFont(document.fonts, font);
    if (id !== generation) return;
    const layout = QuoteCard.render(canvas, { ...parts[0], segments: parts }, theme, comment, font, translation, width);
    clearTimeout(loadingTimer);
    canvas.hidden = false;
    loading.hidden = error.hidden = true;
    mountRegions(layout);
  } catch (err) {
    if (id === generation) showError(err.message);
  }
}

function openPreview(index) {
  cancelJump();
  document.dispatchEvent(new CustomEvent('zcard-stash-open', { detail: index }));
}

canvas.title = '双击在 Z·Card 主预览中打开';
canvas.ondblclick = () => openPreview(-1);
sheet.addEventListener('pointerdown', cancelJump);
window.addEventListener('pagehide', cancelJump);
document.addEventListener('zcard-stash-status', event => {
  clearTimeout(statusTimer);
  sourceStatus.textContent = event.detail;
  statusTimer = setTimeout(() => { sourceStatus.textContent = ''; }, 4000);
}, false, true);

new ResizeObserver(([entry]) => {
  const next = entry.contentRect.width;
  if (next > 0 && next !== width) {
    width = next;
    if (activeCard) render();
  }
}).observe(sheet);

document.addEventListener('zcard-stash-render', event => {
  event.preventDefault();
  try {
    activeCard = JSON.parse(event.detail);
    width = sheet.getBoundingClientRect().width || 470;
    render();
  } catch (err) {
    showError(err.message);
  }
}, false, true);
window.frameElement?.dispatchEvent(new CustomEvent('zcard-stash-ready'));
