'use strict';
const editor = (() => {
  let active, undoState, timer;
  const order = () => items().map(x => x.id).join(',');
  function sync() {
    if (undoState && undoState.after !== order()) {
      undoState = null;
      $('undo').hidden = true;
    }
  }
  function change(fn, deletion = false) {
    if (busy) return;
    const before = [...items()], old = order();
    fn();
    if (old === order()) return;
    undoState = { before, after: order() };
    bridge.changed();
    $('undo').textContent = deletion ? '已移除段落　撤销' : '已调整顺序　撤销';
    $('undo').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => $('undo').hidden = true, 4000);
  }
  function undo() {
    sync();
    if (busy || !undoState) return;
    items().splice(0, items().length, ...undoState.before);
    undoState = null;
    $('undo').hidden = true;
    bridge.changed();
  }
  function move(id, to, subset = selected()) {
    const next = [...subset], from = next.findIndex(x => x.id === id);
    if (from < 0 || from === to || to < 0 || to >= next.length) return;
    const ids = new Set(next.map(x => x.id));
    next.splice(to, 0, next.splice(from, 1)[0]);
    change(() => {
      let j = 0;
      items().forEach((item, i) => { if (ids.has(item.id)) items()[i] = next[j++]; });
    });
  }
  function remove(id) {
    const i = items().findIndex(x => x.id === id);
    if (i >= 0) change(() => items().splice(i, 1), true);
  }
  function cancel() {
    $('edit-menu').hidden = true;
    if (!active) return;
    const g = active;
    active = null;
    cancelAnimationFrame(g.frame);
    if (g.node.hasPointerCapture(g.pointer)) g.node.releasePointerCapture(g.pointer);
    g.node.classList.remove('moving', 'swiping');
    g.node.replaceChildren();
    g.line?.remove();
  }
  function reset(clearHistory = false) {
    cancel();
    $('regions').replaceChildren();
    $('undo').hidden = true;
    if (clearHistory) {
      undoState = null;
      clearTimeout(timer);
    }
  }
  function menu(e, id) {
    e.preventDefault();
    cancel();
    if (busy) return;
    const box = $('edit-menu'), list = selected(), i = list.findIndex(x => x.id === id);
    box.replaceChildren();
    for (const [label, target] of [['上移', i-1], ['下移', i+1], ['置顶', 0], ['置底', list.length-1], ['移除段落', null]]) {
      const button = html('button');
      button.textContent = label;
      button.disabled = target !== null && (target === i || target < 0 || target >= list.length);
      button.onclick = () => { cancel(); target === null ? remove(id) : move(id, target); };
      box.append(button);
    }
    box.hidden = false;
    box.style.left = `${Math.max(0, Math.min(e.clientX, window.innerWidth-box.offsetWidth-6))}px`;
    box.style.top = `${Math.max(0, Math.min(e.clientY, window.innerHeight-box.offsetHeight-6))}px`;
  }
  function begin(e, node, region) {
    if (busy || e.button !== 0 || e.target !== node || active) return;
    e.preventDefault();
    node.setPointerCapture(e.pointerId);
    active = { node, region, pointer:e.pointerId, x:e.clientX, y:e.clientY, rect:node.getBoundingClientRect() };
  }
  function lift(g) {
    const ghost = g.ghost = html('canvas');
    ghost.width = canvas.width;
    ghost.height = Math.ceil(g.region.bottom - g.region.top);
    ghost.getContext('2d').drawImage(canvas, 0, -g.region.top);
    ghost.className = 'fragment';
    g.node.append(ghost);
    if (g.axis === 'y') {
      g.node.classList.add('moving');
      g.line = html('div');
      g.line.className = 'insertion';
      $('regions').append(g.line);
    } else {
      g.node.classList.add('swiping');
      const button = g.button = html('button');
      button.onclick = () => remove(g.region.id);
      g.node.append(button);
      g.limit = Math.min(160, Math.max(100, g.rect.width * .32));
    }
  }
  function position(g) {
    const top = g.node.getBoundingClientRect().top;
    g.ghost.style.transform = `translateY(${g.cy - g.y + g.rect.top - top}px)`;
    const nodes = [...$('regions').children].filter(n => n !== g.node && n !== g.line);
    const pos = nodes.findIndex(n => {
      const r = n.getBoundingClientRect();
      return g.cy < (r.top + r.bottom) / 2;
    });
    g.to = pos < 0 ? nodes.length : pos;
    const ref = nodes[pos] || nodes[nodes.length - 1];
    g.line.style.top = `${ref.offsetTop + (pos < 0 ? ref.offsetHeight + 4 : -5)}px`;
  }
  function scroll(g) {
    if (active !== g) return;
    const r = preview.getBoundingClientRect();
    const speed = Math.min(0, g.cy-r.top-42) + Math.max(0, g.cy-r.bottom+42);
    if (speed) preview.scrollTop += Math.max(-18, Math.min(18, speed / 3));
    position(g);
    g.frame = requestAnimationFrame(() => scroll(g));
  }
  function drag(e) {
    const g = active;
    if (!g || g.pointer !== e.pointerId || g.open) return;
    const dx = g.x-e.clientX, dy = e.clientY-g.y;
    if (!g.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      if (Math.abs(dx) > Math.abs(dy) && dx < 0) return cancel();
      g.axis = dx > Math.abs(dy) * 1.25 ? 'x' : 'y';
      lift(g);
    }
    if (g.axis === 'y') {
      g.cy = e.clientY;
      if (!g.frame) scroll(g);
      else position(g);
    } else {
      g.distance = Math.max(0, Math.min(dx, g.limit + 20));
      g.ghost.style.transform = `translateX(${-g.distance}px)`;
      g.button.textContent = g.distance >= g.limit ? '松开移除' : '移除';
      g.button.style.width = `${g.distance}px`;
    }
  }
  function finish(e) {
    const g = active;
    if (!g || g.pointer !== e.pointerId || g.open) return;
    drag(e);
    if (!active) return;
    if (g.axis === 'x' && g.distance < g.limit) {
      g.open = true;
      const show = g.distance >= 42;
      g.ghost.style.transition = 'transform 140ms ease-out';
      g.ghost.style.transform = `translateX(${show ? -76 : 0}px)`;
      g.button.style.width = show ? '76px' : '0';
      if (!show) setTimeout(() => { if (active === g) cancel(); }, 150);
      return;
    }
    cancel();
    if (g.axis === 'x') remove(g.region.id);
    if (g.axis === 'y') move(g.region.id, g.to);
  }
  function mount(layout) {
    for (const region of layout.regions) {
      const node = html('div');
      node.className = 'region';
      node.style.top = `${100 * region.top / layout.height}%`;
      node.style.height = `${100 * (region.bottom-region.top) / layout.height}%`;
      node.oncontextmenu = e => menu(e, region.id);
      node.onpointerdown = e => begin(e, node, region);
      node.onpointermove = drag;
      node.onpointerup = finish;
      node.onpointercancel = cancel;
      node.onlostpointercapture = () => { if (active?.node === node && !active.open) cancel(); };
      $('regions').append(node);
    }
  }
  function setup() {
    $('undo').onclick = undo;
    window.addEventListener('blur', cancel);
    document.addEventListener('pointerdown', e => {
      if (!$('edit-menu').contains(e.target) && !active?.button?.contains(e.target)) cancel();
    }, true);
    window.addEventListener('keydown', e => {
      if (busy) return;
      if (e.key === 'Escape' && (active || !$('edit-menu').hidden)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cancel();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoState) {
        e.preventDefault();
        undo();
      }
    }, true);
  }
  return { setup, mount, reset, change, move, remove, sync };
})();
