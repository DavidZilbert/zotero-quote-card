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
    const bodyFont = `${46 * inverseScale}px ${bodyFamilies(card.text, fontChoice)}`;
    const commentFont = `${31 * inverseScale}px ${bodyFamilies(card.comment || '', fontChoice)}`;
    const bodyLineHeight = 75 * inverseScale;
    const translationLineHeight = 61 * inverseScale;
    const commentLineHeight = 50 * inverseScale;
    const titleFont = `${33 * inverseScale}px ${sans}`;
    const metaFont = `${28 * inverseScale}px ${sans}`;
    if (card.text.length > 6000 || (includeComment && card.comment.length > 6000)
      || (includeTranslation && (card.translation || '').length > 6000)) throw new RangeError('摘录、译文或评注过长，请缩短内容后重试。');
    function lines(text, font, width = WIDTH) {
      if (!text) return [];
      ctx.font = font;
      return wrap(ctx, text, width);
    }
    const body = lines(card.text, bodyFont);
    const title = lines(card.title, titleFont);
    const pageNumber = card.pageNumber || (/^\d+$/u.test(card.page || '') ? Number(card.page) : null);
    const pageInfo = pageNumber
      ? `P${pageNumber}${card.totalPages ? `/P${card.totalPages}` : ''}` : card.page;
    const meta = lines([card.author, card.chapter, pageInfo].filter(Boolean).join('  ·  '), metaFont);
    const bodyY = Math.round(280 * inverseScale);
    const end = bodyY + body.length * bodyLineHeight;
    const translation = includeTranslation ? lines(card.translation || '', `${36 * inverseScale}px ${bodyFamilies(card.translation || '', fontChoice)}`) : [];
    const translatedEnd = end + (translation.length ? translation.length * translationLineHeight + 98 * inverseScale : 0);
    const comment = includeComment ? lines(card.comment, commentFont, WIDTH - 64 * inverseScale) : [];
    const commentStart = translatedEnd;
    const commentHeight = comment.length ? comment.length * commentLineHeight + 92 * inverseScale : 0;
    const sourceY = commentStart + (comment.length ? commentHeight + 30 * inverseScale : 0) + (translation.length || comment.length ? 34 * inverseScale : 52 * inverseScale);
    const H = Math.max(920 * inverseScale, sourceY + 36 * inverseScale + title.length * 49 * inverseScale + meta.length * 44 * inverseScale + 90 * inverseScale);
    if (H > MAX_HEIGHT) throw new RangeError('卡片过长，请缩短选区或关闭评注后重试。');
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
    rows(body, bodyFont, palette.text, LEFT, bodyY + 41 * inverseScale, bodyLineHeight);
    if (translation.length) {
      const dividerY = end + 32 * inverseScale;
      ctx.fillStyle = palette.edge;
      ctx.fillRect(LEFT, dividerY, WIDTH, 2 * inverseScale);
      text('译 文', `${46 * inverseScale}px ${sans}`, palette.accent, LEFT, end + 92 * inverseScale);
      rows(translation, `${36 * inverseScale}px ${bodyFamilies(card.translation, fontChoice)}`, palette.text, LEFT, end + 154 * inverseScale, translationLineHeight);
    }
    if (comment.length) {
      box(LEFT, commentStart + 16 * inverseScale, WIDTH, commentHeight, 14 * inverseScale, palette.comment);
      text('我的评注', `${24 * inverseScale}px ${sans}`, palette.accent, LEFT + 32 * inverseScale, commentStart + 61 * inverseScale);
      rows(comment, commentFont, palette.text, LEFT + 32 * inverseScale, commentStart + 114 * inverseScale, commentLineHeight);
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
    return { width: W, height: H };
  }

  function filename(title) {
    let name = (title || 'Zotero').replace(/[<>:"/\\|?*\x00-\x1f]/gu, ' ').trim();
    name = [...graphemes.segment(name)].slice(0, 56).map(p => p.segment).join('').replace(/[. ]+$/u, '');
    return `${name || 'Zotero'}-书摘.png`;
  }

  return { render, filename, fontGroups, loadFont };
})();
