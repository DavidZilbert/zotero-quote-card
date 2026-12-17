'use strict';

const QuoteCard = (() => {
  const W = 1080, MAX_HEIGHT = 4600;
  const sans = '"Microsoft YaHei UI", "Microsoft YaHei", "微软雅黑", sans-serif';
  const fonts = { brand: `600 24px ${sans}`, mark: '145px Georgia, serif',
    title: `600 33px ${sans}`, meta: `28px ${sans}` };
  const cjk = {
    zhongSong: '"STZhongsong", "华文中宋"', song: '"SimSun", "宋体"',
    kai: '"KaiTi", "楷体"', hei: '"Microsoft YaHei", "微软雅黑"',
    fang: '"FangSong", "仿宋"', deng: '"DengXian", "等线"',
  };
  const serif = `${cjk.song}, serif`;
  const fontGroups = [
    ['英文', [
      ['palatino', 'Palatino Linotype', `"Palatino Linotype", ${serif}`],
      ['garamond', 'Garamond', `"Garamond", ${serif}`],
      ['georgia', 'Georgia', `"Georgia", ${serif}`],
      ['cambria', 'Cambria', `"Cambria", ${serif}`],
      ['segoe', 'Segoe UI', `"Segoe UI", ${cjk.hei}, sans-serif`],
      ['fraunces', 'Fraunces · 复古圆润', `"Quote Fraunces", ${serif}`, 'Quote Fraunces'],
      ['newsreader', 'Newsreader · 杂志书卷', `"Quote Newsreader", ${serif}`, 'Quote Newsreader'],
      ['manrope', 'Manrope · 现代几何', `"Quote Manrope", ${cjk.hei}, sans-serif`, 'Quote Manrope'],
    ]],
    ['中文', [
      ['zhong-song', '华文中宋', `${cjk.zhongSong}, ${serif}`],
      ['song', '宋体', serif],
      ['kai', '楷体', `${cjk.kai}, ${serif}`],
      ['yahei', '微软雅黑', `${cjk.hei}, sans-serif`],
      ['fang-song', '仿宋', `${cjk.fang}, ${serif}`],
    ]],
    ['中英混排', [
      ['mixed-book', 'Palatino ＋ 华文中宋', `"Palatino Linotype", ${cjk.zhongSong}, ${serif}`],
      ['mixed-classic', 'Georgia ＋ 宋体', `"Georgia", ${serif}`],
      ['mixed-hand', 'Garamond ＋ 楷体', `"Garamond", ${cjk.kai}, ${serif}`],
      ['mixed-clean', 'Segoe UI ＋ 微软雅黑', `"Segoe UI", ${cjk.hei}, sans-serif`],
      ['mixed-modern', 'Calibri ＋ 等线', `"Calibri", ${cjk.deng}, ${cjk.hei}, sans-serif`],
      ['mixed-fraunces', 'Fraunces ＋ 华文中宋', `"Quote Fraunces", ${cjk.zhongSong}, ${serif}`, 'Quote Fraunces'],
      ['mixed-newsreader', 'Newsreader ＋ 宋体', `"Quote Newsreader", ${serif}`, 'Quote Newsreader'],
      ['mixed-manrope', 'Manrope ＋ 微软雅黑', `"Quote Manrope", ${cjk.hei}, sans-serif`, 'Quote Manrope'],
    ]],
  ];
  const presets = fontGroups.flatMap(([, options]) => options);
  const fontChoices = new Map(presets.map(([id, , families]) => [id, families]));
  const bundledFonts = new Map(presets.filter(([, , , face]) => face)
    .map(([id, , , face]) => [id, face]));

  async function loadFont(fontSet, id) {
    const family = bundledFonts.get(id);
    if (!family) return;
    const loaded = await fontSet.load(`46px "${family}"`);
    if (!loaded.some(face => face.status === 'loaded')) throw new Error('无法加载所选字体。');
  }

  function bodyFamilies(text, id) {
    if (fontChoices.has(id)) return fontChoices.get(id);
    const auto = /\p{Script=Han}/u.test(text)
      ? (/\p{Script=Latin}/u.test(text) ? 'mixed-book' : 'zhong-song')
      : 'palatino';
    return fontChoices.get(auto);
  }
  const themes = {
    paper: { top: '#e4eadf', base: '#d1dfd6', panel: '#fbf7ed', edge: '#b6c4b4', text: '#202f2a', muted: '#4a625a', accent: '#3c6e5e', faint: '#83a797', comment: '#e9eee4' },
    night: { top: '#192b32', base: '#102329', panel: '#16272d', edge: '#37555e', text: '#f6eee0', muted: '#bed0ce', accent: '#a8d8c5', faint: '#709d93', comment: '#20363c' },
  };
  const words = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const graphemes = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' });
  const closePunctuation = /^[、，。！？；：）》】〕」』〉]/u;
  const openPunctuation = /[（《【〔「『〈]$/u;

  function wrap(ctx, text, maxWidth) {
    const result = [];
    for (const paragraph of text.split(/\r\n?|\n/u)) {
      let line = '';
      const fits = (s) => ctx.measureText(s.trimEnd()).width <= maxWidth;
      function next(token) {
        let tail = '';
        const graphemeList = [...graphemes.segment(line.trimEnd())];
        if (closePunctuation.test(token) || openPunctuation.test(line.trimEnd())) {
          while (graphemeList.length > 1) {
            const last = graphemeList.pop();
            tail = last.segment + tail;
            line = line.slice(0, last.index);
            if (fits(tail + token) && !openPunctuation.test(line.trimEnd())) break;
          }
        }
        result.push(line.trimEnd());
        line = tail + token.trimStart();
      }
      for (const { segment } of words.segment(paragraph)) {
        const parts = fits(segment) ? [segment] : [...graphemes.segment(segment)].map(p => p.segment);
        for (let token of parts) {
          if (!line) token = token.trimStart();
          if (line && !fits(line + token)) next(token);
          else line += token;
        }
      }
      result.push(line.trimEnd());
    }
    return result;
  }

  function render(canvas, card, theme, includeComment, fontChoice = 'auto', includeTranslation = false, layoutWidth = 470) {
    const ctx = canvas.getContext('2d');
    const palette = themes[theme] || themes.paper;
    const scale = Math.max(0.4, layoutWidth / 470);
    const inverseScale = 1 / scale;
    const LEFT = Math.round(116 * inverseScale);
    const WIDTH = W - 2 * LEFT;
    const parts = card.segments || [card];
    const titleFont = `${33 * inverseScale}px ${sans}`;
    const metaFont = `${28 * inverseScale}px ${sans}`;
    function lines(text, font, width = WIDTH) {
      if (!text) return [];
      if (text.length > 6000) throw new RangeError('单段内容超过 6000 字，请缩短后重试。');
      ctx.font = font;
      return wrap(ctx, text, width);
    }
    function locationLabel(item) {
      const page = item.pageNumber || item.page;
      const label = page && /^\d+$/.test(page) ? `P${page}${item.totalPages ? `/P${item.totalPages}` : ''}` : page;
      return [item.chapter, label].filter(Boolean).join('  ·  ');
    }
    const title = lines(card.title, titleFont);
    const meta = lines([card.author, parts.length === 1 && locationLabel(parts[0])].filter(Boolean).join('  ·  '), metaFont);
    const s = inverseScale;
    let sourceY = 280 * s;
    const blocks = [];
    const tooTall = () => new RangeError(parts.length > 1 ? '合并超过 4600px，请拉宽窗口、减少勾选或逐段导出。' : '此段超过 4600px，请拉宽窗口或缩短内容。');
    for (const item of parts) {
      const fontFor = (size, text) => `${size * s}px ${bodyFamilies(text || '', fontChoice)}`;
      const bodyFont = fontFor(46, item.text);
      const translationFont = fontFor(36, item.translation);
      const commentFont = fontFor(31, item.comment);
      const body = lines(item.text, bodyFont);
      const translation = includeTranslation ? lines(item.translation, translationFont) : [];
      const comment = includeComment ? lines(item.comment, commentFont, WIDTH - 64 * s) : [];
      const location = parts.length > 1 ? lines(locationLabel(item), metaFont) : [];
      const bodyY = sourceY + (blocks.length ? 84 * s : 0);
      const end = bodyY + body.length * 75 * s;
      const commentStart = end + (translation.length ? translation.length * 61 + 98 : 0) * s;
      const commentHeight = comment.length ? (comment.length * 50 + 92) * s : 0;
      const locationY = commentStart + commentHeight + (comment.length ? 30 : 0) * s + (translation.length || comment.length ? 34 : 52) * s;
      sourceY = locationY + location.length * 44 * s;
      if (sourceY > MAX_HEIGHT) throw tooTall();
      blocks.push({ id: item.id, top: bodyY - 8 * s, bottom: sourceY, bodyFont, translationFont, commentFont, body, translation, comment, location, bodyY, end, commentStart, commentHeight, locationY });
    }
    const H = Math.ceil(Math.max(920 * s, sourceY + (126 + title.length * 49 + meta.length * 44) * s));
    if (H > MAX_HEIGHT) throw tooTall();
    canvas.width = W;
    canvas.height = H;
    ctx.textBaseline = 'alphabetic';
    const ramp = ctx.createLinearGradient(0, 0, W, H);
    ramp.addColorStop(0, palette.top);
    ramp.addColorStop(1, palette.base);
    ctx.fillStyle = ramp;
    ctx.fillRect(0, 0, W, H);

    function box(x, y, w, h, radius, color, border) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fillStyle = color;
      ctx.fill();
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    function text(value, font, color, x, y) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    }
    function rows(values, font, color, x, y, dy) {
      values.forEach((line, i) => text(line, font, color, x, y + i * dy));
    }
    box(0, 0, W, H, 20 * inverseScale, palette.panel, palette.edge);
    box(LEFT, 108 * inverseScale, 23 * inverseScale, 14 * inverseScale, 7 * inverseScale, palette.accent);
    text('书 摘', `${46 * inverseScale}px ${sans}`, palette.accent, LEFT + 42 * inverseScale, 124 * inverseScale);
    text('“', `${145 * inverseScale}px Georgia, serif`, palette.faint, LEFT - 8 * inverseScale, 277 * inverseScale);
    for (const [index, block] of blocks.entries()) {
      const { bodyFont, translationFont, commentFont, body, translation, comment, location, bodyY, end, commentStart, commentHeight, locationY } = block;
      if (index) {
        ctx.textAlign = 'center';
        text('·  ·  ·', bodyFont, palette.faint, W / 2, bodyY - 38 * s);
        ctx.textAlign = 'left';
      }
      rows(body, bodyFont, palette.text, LEFT, bodyY + 41 * s, 75 * s);
      if (translation.length) {
        ctx.fillStyle = palette.edge;
        ctx.fillRect(LEFT, end + 32 * s, WIDTH, 2 * s);
        text('译 文', `${46 * s}px ${sans}`, palette.accent, LEFT, end + 92 * s);
        rows(translation, translationFont, palette.text, LEFT, end + 154 * s, 61 * s);
      }
      if (comment.length) {
        box(LEFT, commentStart + 16 * s, WIDTH, commentHeight, 14 * s, palette.comment);
        text('我的评注', `${24 * s}px ${sans}`, palette.accent, LEFT + 32 * s, commentStart + 61 * s);
        rows(comment, commentFont, palette.text, LEFT + 32 * s, commentStart + 114 * s, 50 * s);
      }
      ctx.textAlign = 'right';
      rows(location, metaFont, palette.muted, W - LEFT, locationY + 20 * s, 44 * s);
      ctx.textAlign = 'left';
    }
    if (title.length || meta.length) {
      ctx.fillStyle = palette.edge;
      const footer = Math.max(sourceY, H - 126 * inverseScale - title.length * 49 * inverseScale - meta.length * 44 * inverseScale);
      ctx.fillRect(LEFT, footer, 80 * inverseScale, 3 * inverseScale);
      rows(title, titleFont, palette.text, LEFT, footer + 55 * inverseScale, 49 * inverseScale);
      rows(meta, metaFont, palette.muted, LEFT, footer + 52 * inverseScale + title.length * 49 * inverseScale, 44 * inverseScale);
    }
    if (card.username) {
      ctx.font = metaFont;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = 'right';
      ctx.fillText(`by ${card.username}`, W - LEFT, H - 36 * inverseScale);
      ctx.textAlign = 'left';
    }
    return { width: W, height: H, regions: blocks.map(({ id, top, bottom }) => ({ id, top, bottom })) };
  }

  function filename(title) {
    let name = (title || 'Zotero').replace(/[<>:"/\\|?*\x00-\x1f]/gu, ' ').trim();
    name = [...graphemes.segment(name)].slice(0, 56).map(p => p.segment).join('').replace(/[. ]+$/u, '');
    return `${name || 'Zotero'}-书摘.png`;
  }

  return { render, filename, fontGroups, loadFont };
})();
