'use strict';

window.renderStashCard = async card => {
  const canvas = document.getElementById('card');
  const error = document.getElementById('error');
  const loading = document.getElementById('loading');
  const parts = card.segments || [];
  const options = card.options || ['paper', false, 'auto', false, 470];
  try {
    await QuoteCard.loadFont(document.fonts, options[2]);
    QuoteCard.render(canvas, { ...parts[0], segments: parts }, ...options);
    canvas.hidden = false;
    loading.hidden = true;
    error.hidden = true;
    return { width: canvas.width, height: canvas.height };
  } catch (err) {
    canvas.hidden = true;
    loading.hidden = true;
    error.hidden = false;
    error.textContent = err.message;
    throw err;
  }
};

window.parent.postMessage({
  type: 'zcard-stash-preview-ready',
  token: new URLSearchParams(window.location.search).get('preview'),
}, '*');
