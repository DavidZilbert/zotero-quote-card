'use strict';

const canvas = document.getElementById('card');
const error = document.getElementById('error');
const loading = document.getElementById('loading');
let activeCard, generation = 0, width = 0;

async function render() {
  if (!activeCard) return;
  const id = ++generation;
  const parts = activeCard.segments || [];
  const options = [...(activeCard.options || ['paper', false, 'auto', false, 470])];
  options[4] = width;
  try {
    await QuoteCard.loadFont(document.fonts, options[2]);
    if (id !== generation) return;
    QuoteCard.render(canvas, { ...parts[0], segments: parts }, ...options);
    canvas.hidden = false;
    loading.hidden = true;
    error.hidden = true;
    return { width: canvas.width, height: canvas.height };
  } catch (err) {
    if (id !== generation) return;
    canvas.hidden = true;
    loading.hidden = true;
    error.hidden = false;
    error.textContent = err.message;
    throw err;
  }
}

window.renderStashCard = card => {
  activeCard = card;
  width = canvas.getBoundingClientRect().width;
  return render();
};

new ResizeObserver(([entry]) => {
  const next = entry.contentRect.width;
  if (next > 0 && next !== width) {
    width = next;
    if (activeCard) render().catch(() => {});
  }
}).observe(canvas);

window.parent.postMessage({
  type: 'zcard-stash-preview-ready',
  token: new URLSearchParams(window.location.search).get('preview'),
}, '*');
