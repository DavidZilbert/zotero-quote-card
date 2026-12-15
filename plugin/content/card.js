'use strict';

const QuoteCard = (() => {
  const W = 1080, MAX_HEIGHT = 4600, LEFT = 116, WIDTH = W - 2 * LEFT;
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

  function render(canvas, card, theme, includeComment, fontChoice = 'auto', includeTranslation = false) {
    const ctx = canvas.getContext('2d');
    const palette = themes[theme] || themes.paper;
    const bodyFont = `46px ${bodyFamilies(card.text, fontChoice)}`;
    const commentFont = `31px ${bodyFamilies(card.comment || '', fontChoice)}`;
    if (card.text.length > 6000 || (includeComment && card.comment.length > 6000)
      || (includeTranslation && (card.translation || '').length > 6000)) throw new RangeError('摘录、译文或评注过长，请缩短内容后重试。');
    function lines(text, font, width = WIDTH) {
      if (!text) return [];
      ctx.font = font;
      return wrap(ctx, text, width);
    }
    const body = lines(card.text, bodyFont);
    const title = lines(card.title, fonts.title);
    const meta = lines([card.author, card.page && `页码 ${card.page}`].filter(Boolean).join('  ·  '), fonts.meta);
    const bodyY = 280;
    const end = bodyY + body.length * 75;
    const translation = includeTranslation ? lines(card.translation || '', `36px ${bodyFamilies(card.translation || '', fontChoice)}`) : [];
    const translatedEnd = end + (translation.length ? translation.length * 61 + 76 : 0);
    const comment = includeComment ? lines(card.comment, commentFont, WIDTH - 64) : [];
    const commentStart = translatedEnd;
    const commentHeight = comment.length ? comment.length * 50 + 92 : 0;
    const sourceY = commentStart + (comment.length ? commentHeight + 30 : 0) + (translation.length || comment.length ? 34 : 52);
    const H = Math.max(920, sourceY + 36 + title.length * 49 + meta.length * 44 + 90);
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
    box(44, 44, W - 88, H - 88, 20, palette.panel, palette.edge);
    box(LEFT, 108, 23, 14, 7, palette.accent);
    text('书 摘', fonts.brand, palette.accent, LEFT + 42, 124);
    text('“', fonts.mark, palette.faint, LEFT - 8, 277);
    rows(body, bodyFont, palette.text, LEFT, bodyY + 41, 75);
    if (translation.length) {
      const dividerY = end + 32;
      ctx.fillStyle = palette.edge;
      ctx.fillRect(LEFT, dividerY, WIDTH, 2);
      text('译 文', fonts.brand, palette.accent, LEFT, end + 68);
      rows(translation, `36px ${bodyFamilies(card.translation, fontChoice)}`, palette.text, LEFT, end + 132, 61);
    }
    if (comment.length) {
      box(LEFT, commentStart + 16, WIDTH, commentHeight, 14, palette.comment);
      text('我的评注', fonts.brand, palette.accent, LEFT + 32, commentStart + 61);
      rows(comment, commentFont, palette.text, LEFT + 32, commentStart + 114, 50);
    }
    if (title.length || meta.length) {
      ctx.fillStyle = palette.edge;
      const footer = Math.max(sourceY, H - 126 - title.length * 49 - meta.length * 44);
      ctx.fillRect(LEFT, footer, 80, 3);
      rows(title, fonts.title, palette.text, LEFT, footer + 55, 49);
      rows(meta, fonts.meta, palette.muted, LEFT, footer + 52 + title.length * 49, 44);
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
