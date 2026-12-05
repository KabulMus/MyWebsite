/**
 * MyWebsite 静态站构建脚本
 * -------------------------
 * 用法:
 *   node build.js            # 渲染 HTML 到 dist/ 并复制静态资源
 *
 * 说明:
 *   - 页面正文模板位于 src/zh/*.njk 与 src/en/*.njk
 *   - 公共部分(layout/nav/footer/按钮)位于 src/_includes/
 *   - 每页元数据(标题/样式/脚本/导航高亮)集中配置在下方 PAGES
 *   - 构建产物输出到 dist/(HTML + css/js/images/favicon)，供 Cloudflare Pages 等部署。
 */
const fs = require('fs');
const path = require('path');
const nunjucks = require('nunjucks');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
/* 公共样式：由 npm run sync:static 从 ../MyStatic 同步，构建时前置到 main.css */
const STATIC_CSS = path.join(ROOT, 'vendor', 'site.css');
const THEME_INIT_SCRIPT_PATH = path.join(ROOT, 'vendor', 'theme-init.js');

/* ---------------------------- 静态资源复制 ---------------------------- */
const STATIC_DIRS = ['css', 'js', 'images'];
function copyStatic() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  for (const d of STATIC_DIRS) {
    fs.cpSync(path.join(ROOT, d), path.join(DIST, d), { recursive: true });
  }
  if (fs.existsSync(path.join(ROOT, 'favicon.webp'))) {
    fs.copyFileSync(path.join(ROOT, 'favicon.webp'), path.join(DIST, 'favicon.webp'));
  }
  for (const f of ['_headers', '_redirects']) {
    if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
  }
  inlineCssBackgrounds();
}

/* --------------------- CSS 里的背景线稿 → 内联 data URI ---------------------
 * bg-doodle-*.svg 只被 body::before 的 mask-image 使用。Chrome 对 mask 图是「绘制时」
 * 才发请求，既不认 <link rel=preload>，也不与隐藏 <img> 的请求合并（实测都会多下一份），
 * 结果首帧画不出底纹、要到 1s 后才冒出来。内联进 CSS 后彻底没有这个请求：
 * 少 2 个请求 + 2 个 RTT，gzip 后反而比单独下载小约 1.4 KB。
 * SVG 源文件仍是可编辑母版，改完重新构建即可。 */
const INLINE_CSS_BACKGROUNDS = ['bg-doodle-a', 'bg-doodle-b'];

function encodeSvgDataUri(svg) {
  const min = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
  return 'data:image/svg+xml,' + min
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/"/g, '%22')
    .replace(/'/g, '%27')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E');
}

function inlineCssBackgrounds() {
  const cssPath = path.join(DIST, 'css', 'main.css');
  if (!fs.existsSync(cssPath)) return;
  if (!fs.existsSync(STATIC_CSS)) {
    throw new Error('缺少 vendor/site.css，先执行 npm run sync:static');
  }
  // 公共样式排在站点样式之前：站点规则仍按原顺序覆盖
  let css = fs.readFileSync(STATIC_CSS, 'utf8') + '\n' + fs.readFileSync(cssPath, 'utf8');
  for (const name of INLINE_CSS_BACKGROUNDS) {
    const svgPath = path.join(ROOT, 'images', name + '.svg');
    if (!fs.existsSync(svgPath)) continue;
    const dataUri = encodeSvgDataUri(fs.readFileSync(svgPath, 'utf8'));
    css = css.split('/images/' + name + '.svg').join(dataUri);
  }
  css = inlineFontFaces(css);
  fs.writeFileSync(cssPath, css);
}

/* ------------------------- 自托管字体的 @font-face -------------------------
 * 自托管字体已按站点字符子集化，生成声明只在这里拼接：
 * 把 @font-face 放到阻塞渲染的 main.css 最前面，浏览器解析到就立刻请求字体，
 * 不必像以前那样先等 6 个 Google Fonts / rsms.me 的 CSS 回来再发现字体。 */
function inlineFontFaces(css) {
  const generatedFiles = ['_fonts.generated.css', '_heading-font.generated.css']
    .map((file) => path.join(ROOT, 'css', file))
    .filter((file) => fs.existsSync(file));
  if (!generatedFiles.length) return css;
  const faces = generatedFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const marker = '/* --- 1. 字体声明 --- */';
  return css.includes(marker) ? css.replace(marker, faces + '\n' + marker) : faces + '\n' + css;
}

/* -------------------------------- 文案 -------------------------------- */
const I18N = {
  zh: {
    'menu.aria': '菜单',
    'lang.aria': 'Switch to English',
    'theme.aria': '切换亮暗模式',
    'nav.about': '关于我',
    'nav.milestones': '里程碑',
    'nav.explore': '探索',
    'footer.info': '技术与版权',
    main: [
      { key: 'blog', href: 'https://blog.ethan929.com', text: '博客' },
      { key: 'channels', href: 'channels', text: '频道列表' },
      { key: 'toolkit', href: 'toolkit', text: '工具箱' },
      { key: 'support', href: 'support', text: '联系支持' },
      { key: 'charlie', href: 'charlie', text: '关于周深' },
    ],
  },
  en: {
    'menu.aria': 'Menu',
    'lang.aria': '切换为中文',
    'theme.aria': 'Toggle Theme',
    'nav.about': 'About Me',
    'nav.milestones': 'Milestones',
    'nav.explore': 'Explore',
    'footer.info': 'Tech & Copyright',
    main: [
      { key: 'blog', href: 'https://blog.ethan929.com/en-US/', text: 'Blog' },
      { key: 'channels', href: 'channels', text: 'Channels' },
      { key: 'toolkit', href: 'toolkit', text: 'Toolkit' },
      { key: 'support', href: 'support', text: 'Support' },
      { key: 'charlie', href: 'charlie', text: 'About Charlie' },
    ],
  },
};

/* -------------------------------- 图标 -------------------------------- */
const ICONS = {
  back: '<svg width="24" height="24" viewBox="0 0 48 48" fill="none"><path d="M31 36L19 24L31 12"/></svg>',
  menu: '<svg width="24" height="24" viewBox="0 0 48 48" fill="none"><path d="M7.94971 11.9497H39.9497"/><path d="M7.94971 23.9497H39.9497"/><path d="M7.94971 35.9497H39.9497"/></svg>',
  globe:
    '<svg width="24" height="24" viewBox="0 0 48 48" fill="none"><path d="M24 44.0002C35.0457 44.0002 44 35.0459 44 24.0002C44 12.9545 35.0457 4.00024 24 4.00024C12.9543 4.00024 4 12.9545 4 24.0002C4 35.0459 12.9543 44.0002 24 44.0002Z" stroke="currentColor" stroke-width="4"/><path d="M6 30.9856C8.63192 32.041 10.5266 32.041 11.6839 30.9856C13.4199 29.4025 11.9219 24.5978 14.3532 23.2727C16.7844 21.9476 20.4886 27.8214 23.9508 25.8887C27.4129 23.9559 23.6246 18.8023 26.0272 16.713C28.4298 14.6237 31.554 16.98 32.1001 13.4865C32.6462 9.99304 29.5521 11.5082 28.9584 8.20693C28.5625 6.00611 28.5625 4.84884 28.9584 4.73511" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M29.0209 43.3505C27.1468 41.4325 26.4721 39.6497 26.9969 38.0019C27.7841 35.5303 29.0826 35.6764 29.6488 34.1482C30.2149 32.6199 28.6156 30.4433 32.1643 28.5826C34.5301 27.3421 37.783 28.7794 41.9228 32.8944" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>',
  theme:
    '<svg viewBox="0 0 48 48">\n\t\t\t<!-- 太阳/月亮组合图标 -->\n\t\t\t<path d="M9.15039 9.15088L11.3778 11.3783" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 24H6.15" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.15039 38.8495L11.3778 36.6221" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M38.8495 38.8495L36.6221 36.6221" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M44.9996 24H41.8496" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M38.8495 9.15088L36.6221 11.3783" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 3V6.15" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 36C30.6274 36 36 30.6274 36 24C36 17.3726 30.6274 12 24 12C17.3726 12 12 17.3726 12 24C12 30.6274 17.3726 36 24 36Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M24 45.0001V41.8501" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>\n\t\t</svg>',
  theme_moon:
    '<svg viewBox="0 0 48 48">\n\t\t\t<path d="M28.0527 4.41085C22.5828 5.83695 18.5455 10.8106 18.5455 16.7273C18.5455 23.7564 24.2436 29.4545 31.2727 29.4545C37.1894 29.4545 42.1631 25.4172 43.5891 19.9473C43.8585 21.256 44 22.6115 44 24C44 35.0457 35.0457 44 24 44C12.9543 44 4 35.0457 4 24C4 12.9543 12.9543 4 24 4C25.3885 4 26.744 4.14149 28.0527 4.41085Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>\n\t\t</svg>',
};

/* --------------------- 智能引号（构建期：状态机 + HTML 保护） --------------------- */
// 纯文本状态机：双引号对转弯引号；单引号按结构判断——
// 单词中的撇号(it's/somethin')→右单引号 ’，开头撇号缩写('cause/'Twas/'em)→右单引号 ’，
// 只有“成对”的单引号才转成左右弯引号 ‘…’。
function smartQuotesText(text) {
  // 1) 双引号对
  text = text.replace(/"([^"\n]*)"/g, '\u201C$1\u201D');

  // 2) 单引号状态机（纯结构判断，不猜单词）
  const chars = text.split('');
  const positions = [];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === "'") positions.push(i);
  }
  if (positions.length === 0) return text;
  const isAlnum = (ch) => /[A-Za-z0-9]/.test(ch);
  let inQuote = false;
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== "'") continue;
    const prev = i > 0 ? chars[i - 1] : '';
    const next = i < chars.length - 1 ? chars[i + 1] : '';
    if (inQuote) {
      if (isAlnum(next)) {
        chars[i] = '\u2019';               // 后是字母 → 撇号（it's）
      } else if (next === '' || /\s/.test(next)) {
        chars[i] = '\u2019';               // 后是空白/结尾 → 闭引号
        inQuote = false;
      } else {
        // 后是标点：若后面还有 ' → 是撇号（somethin'.' 中间），否则闭引号
        if (positions.some((p) => p > i)) {
          chars[i] = '\u2019';
        } else {
          chars[i] = '\u2019';
          inQuote = false;
        }
      }
    } else {
      if (isAlnum(prev)) {
        chars[i] = '\u2019';               // 前是字母 → 撇号（it's）
      } else {
        // 只有后面存在“闭引号候选”（某个 ' 后是非字母/结尾）才当开引号；
        // 否则是开头撇号缩写（'cause / 'Twas / 'em / 'til）
        const hasClosing = positions.some(
          (j) => j > i && (j === chars.length - 1 || !isAlnum(chars[j + 1]))
        );
        if (hasClosing) {
          chars[i] = '\u2018';             // 开引号
          inQuote = true;
        } else {
          chars[i] = '\u2019';             // 开头撇号
        }
      }
    }
  }
  return chars.join('');
}

// HTML 感知转换：保护标签属性与 script/style/pre/code/svg/textarea/option
// 等内容区（含 svg 的 path 数据），只转换普通可见文本。
const SMART_PROTECTED = /^(script|style|pre|code|svg|textarea|option)$/i;
function smartQuotesHTML(html) {
  let out = '';
  let i = 0;
  const n = html.length;
  let rawTag = null; // 当前受保护元素名（小写）

  while (i < n) {
    // 1) 处于受保护元素内部：整段原样复制（含结束标签），直到 </rawTag>
    if (rawTag) {
      const closeIdx = html.toLowerCase().indexOf('</' + rawTag, i);
      if (closeIdx === -1) { out += html.slice(i); break; }
      const gt = html.indexOf('>', closeIdx);
      const segEnd = (gt === -1) ? html.length : gt + 1;
      out += html.slice(i, segEnd);
      i = segEnd;
      rawTag = null;
      continue;
    }

    // 2) 找下一个 '<'
    const lt = html.indexOf('<', i);
    if (lt === -1) { out += smartQuotesText(html.slice(i)); break; }

    // 3) '<' 之前的文本 → 转换
    out += smartQuotesText(html.slice(i, lt));

    // 4) 注释
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt);
      const segEnd = (end === -1) ? html.length : end + 3;
      out += html.slice(lt, segEnd);
      i = segEnd;
      continue;
    }

    // 5) 标签：整体原样复制，需找到真正的 '>'（跳过属性引号内的 >）
    let j = lt + 1;
    let q = null;
    while (j < n) {
      const ch = html[j];
      if (q) {
        if (ch === q) q = null;
      } else if (ch === '"' || ch === "'") {
        q = ch;
      } else if (ch === '>') {
        break;
      }
      j++;
    }
    const tagEnd = (j < n) ? j + 1 : n;
    const tagStr = html.slice(lt, tagEnd);
    out += tagStr;

    // 判断是否为受保护元素的开标签（非自闭合、非结束标签）
    if (!/^<\s*\//.test(tagStr)) {
      const m = tagStr.match(/^<\s*([a-zA-Z][a-zA-Z0-9-]*)/);
      const tagName = m ? m[1].toLowerCase() : '';
      if (tagName && SMART_PROTECTED.test(tagName) && !/\/\s*>$/.test(tagStr)) {
        rawTag = tagName;
      }
    }
    i = tagEnd;
  }
  return out;
}

/* ------------------ 开明式标点（构建期：摊平判定 + 包 span） ------------------ */
// 中文排版「开明式」：句内点号半宽、句末点号全角。半宽靠 CJK 字体的 "halt" 特性实现（body 上已经开着），
// 而该特性按元素生效、不能按字符挑，所以只能把「该占全角的句末号」单独包一层 span.punct-full 来关掉它。
// 判定前必须把整块的文字摊平：反例是 **周！深！**）——最后一个感叹号在加粗里，只看单个文本节点
// 会把它当成「后面没字」而误判成半宽，其实它后面还跟着一个「）」。硬换行、代码段和块的起止
// 摊平时插哨兵 U+0002，不用 \n 是因为软换行本来就会出现在正文里。
const K_BLOCKS = new Set(['p', 'li', 'figcaption', 'blockquote', 'td', 'th', 'dd', 'dt']);
const K_RAW = new Set(['script', 'style', 'code', 'pre', 'kbd', 'samp', 'textarea', 'svg']); // 整段跳过，点号一律不动
const K_VOID = new Set(['br', 'img', 'input', 'hr', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const K_SENTINEL = '\u0002';            // 正文绝不会出现的控制字符
const K_FULL = /[。！？]/;
const K_CLOSER = /[）」』》】〕〉｝］〗”’]/;
const K_SPAN = '<span class="punct-full">';

function kaimingPunct(html) {
  const inserts = [];                  // 待插入的标签：{ at, close }
  const stack = [];                    // 打开中的文本块
  const n = html.length;
  let i = 0;

  const blockTop = () => (stack.length ? stack[stack.length - 1] : null);
  const pushText = (start, end) => {
    const b = blockTop();
    if (b) b.items.push({ start: start, text: html.slice(start, end) });
  };
  const pushSentinel = () => {
    const b = blockTop();
    if (b) b.items.push({ sentinel: true });
  };

  /* 一块收尾：摊平成一条字符串（哨兵占一位），逐字判命中的就记下插入位置 */
  const flush = (b) => {
    const flat = [];                   // 每一位存源串下标；哨兵存 -1
    for (const it of b.items) {
      if (it.sentinel) { flat.push(-1); continue; }
      for (let k = 0; k < it.text.length; k++) flat.push(it.start + k);
    }
    // 源码是美化过的，块内首尾往往挂着缩进空白；不裁掉的话段末的句末号会看到后面还有一个空白，
    // 被当成「段中」而错包成全角
    let from = 0;
    let to = flat.length;
    const blank = (p) => p < 0 || /\s/.test(html.charAt(p));
    while (from < to && blank(flat[from])) from++;
    while (to > from && blank(flat[to - 1])) to--;
    for (let p = from; p < to; p++) {
      const at = flat[p];
      if (at < 0 || !K_FULL.test(html.charAt(at))) continue;
      const next = p + 1 < to ? flat[p + 1] : undefined;
      if (next === undefined) continue;              // 块末 = 行尾，保持半宽
      if (next < 0) continue;                        // 硬换行或代码段之后，同样算行尾
      if (K_CLOSER.test(html.charAt(next))) continue; // 紧跟闭标号，那半格已经由括号给出
      if (K_FULL.test(html.charAt(next))) continue;   // 连用：只有最后一个占全角
      inserts.push({ at: at, close: false });
      inserts.push({ at: at + 1, close: true });
    }
  };

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { pushText(i, n); break; }
    if (lt > i) pushText(i, lt);
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (html.startsWith('<!', lt)) {
      const end = html.indexOf('>', lt);
      i = end === -1 ? n : end + 1;
      continue;
    }

    // 找标签真正的 '>'，跳过属性引号里的 >
    let j = lt + 1, q = null;
    while (j < n) {
      const ch = html.charAt(j);
      if (q) { if (ch === q) q = null; }
      else if (ch === '"' || ch === "'") q = ch;
      else if (ch === '>') break;
      j++;
    }
    const tagEnd = j < n ? j + 1 : n;
    const tagStr = html.slice(lt, tagEnd);
    const m = tagStr.match(/^<\s*\/?\s*([a-zA-Z][a-zA-Z0-9-]*)/);
    const name = m ? m[1].toLowerCase() : '';

    if (!name || K_VOID.has(name)) {
      // 硬换行 = 新的行尾，判定时当边界（其余空元素不产生文字，忽略即可）
      if (name === 'br' && !/^<\s*\//.test(tagStr)) pushSentinel();
      i = tagEnd;
      continue;
    }

    if (/^<\s*\//.test(tagStr)) {
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].name === name) {
          const closed = stack.splice(k);
          for (const el of closed) {
            el.items.push({ sentinel: true });         // 块末也是行尾
            if (el.items.length) flush(el);
            if (stack.length) pushSentinel();          // 块的起止对外层块也是边界
          }
          break;
        }
      }
      i = tagEnd;
      continue;
    }

    if (K_RAW.has(name) && !/\/\s*>$/.test(tagStr)) {
      // 代码段/脚本/样式/SVG：整段原样复制，只在两端插哨兵
      pushSentinel();
      const close = html.toLowerCase().indexOf('</' + name, tagEnd);
      if (close === -1) { i = n; continue; }
      const gt = html.indexOf('>', close);
      i = gt === -1 ? n : gt + 1;
      pushSentinel();
      continue;
    }

    if (K_BLOCKS.has(name)) {
      pushSentinel();                                  // 嵌套块的起点
      stack.push({ name: name, items: [] });
    }
    i = tagEnd;
  }

  while (stack.length) {                               // 标签没闭合时也别把已收的内容丢了
    const el = stack.pop();
    if (el.items.length) flush(el);
  }

  if (!inserts.length) return html;
  // 从后往前插，位置才不会错；同一位置时先补开标签
  inserts.sort((a, b) => (b.at - a.at) || (a.close ? 1 : -1));
  let out = html;
  for (const ins of inserts) {
    out = out.slice(0, ins.at) + (ins.close ? '</span>' : K_SPAN) + out.slice(ins.at);
  }
  return out;
}

/* ------------------------------ 页面配置 ------------------------------ */
/**
 * 每页配置字段:
 *   key       页面标识(用于语言切换与输出文件名)
 *   path      站内路径(不含语言前缀)。默认等于 key；工具箱下的子页面写成
 *             'toolkit/scales' 这样，输出到 dist/toolkit/scales.html
 *   titles    中/英文标题 { zh, en }
 *   css       <link> 追加的样式表(不含 main.css)
 *   js        <script> 追加的脚本(不含 core.js)
 *   preload   首屏图预加载的文件名(images/ 下，AVIF)。必须与模板里 <source> 的
 *             唯一候选一致，否则会白下一份；preload 一旦和 <img> 选的不是同一张，
 *             Chromium 会多抓一次。
 *   preconnect  需要提前建连的第三方源(数组)
 *   nav       是否渲染导航栏(默认 true)
 *   isHome    是否主页(主页导航/hero 特例)
 *   active    右侧主链接高亮 key(null 表示不高亮)
 *   navLeft   左侧导航链接 { zh: [...], en: [...] }
 *   showLangToggle  是否渲染语言切换按钮(默认 true)
 *   showFooterLink  页脚是否带「技术与版权」链接(默认 true)
 *   inlineHead      <head> 内追加的原始内容(如 404 样式)
 */
const PAGES = {
  index: {
    key: 'index', isHome: true,
    titles: { zh: '个人主页 | Ethan Shaw', en: 'Home | Ethan Shaw' },
    desc: { zh: 'Ethan Shaw 的个人主页——一名热爱音乐的中学生、B 站 up 主，也是一枚深爱周深的「生米」。这里有我的简介、成长里程碑、创作频道与音乐小工具。', en: 'The personal homepage of Ethan Shaw — a music-loving student, Bilibili creator, and a devoted fan of Zhou Shen (Charlie). Explore my story, milestones, channels, and music tools.' },
    css: ['home.css', 'milestone.css'],
    js: ['home.js'],
    preload: 'ZhouShenALPHA-333w.avif',
    active: null,
  },
  channels: {
    key: 'channels',
    titles: { zh: '频道列表 | Ethan Shaw', en: 'Channels | Ethan Shaw' },
    desc: { zh: 'Ethan Shaw 在哔哩哔哩、YouTube、小红书等平台的频道列表，欢迎来关注我的创作。', en: "Ethan Shaw's channels on Bilibili, YouTube, Xiaohongshu, and more — come follow my creations." },
    css: ['channels.css'],
    js: ['home.js'],
    preconnect: ['https://fansapi.ethan929.com'],
    active: 'channels',
    navLeft: {
      zh: [
        { href: '#bilibili', text: '哔哩哔哩' },
        { href: '#rednote', text: '小红书' },
        { href: '#youtube', text: 'YouTube' },
      ],
      en: [
        { href: '#bilibili', text: 'Bilibili' },
        { href: '#rednote', text: 'Rednote' },
        { href: '#youtube', text: 'YouTube' },
      ],
    },
  },
  charlie: {
    key: 'charlie',
    titles: { zh: '关于周深 | Ethan Shaw', en: 'About Charlie | Ethan Shaw' },
    desc: { zh: '关于歌手周深的介绍、音乐作品与工作室信息——来自一枚「生米」的深深热爱。', en: 'An introduction to singer Charlie Zhou Shen, his music, and his studio — with deep love from a devoted fan.' },
    css: ['charlie.css', 'milestone.css'],
    js: ['home.js'],
    preload: 'charlie-1101w.avif',
    active: 'charlie',
    navLeft: {
      zh: [
        { href: '#intro', text: '介绍' },
        { href: '#charlie', text: '追踪周深' },
        { href: '#studio', text: '工作室' },
        { href: '#music', text: '「深」声不息' },
      ],
      en: [
        { href: '#intro', text: 'Introduction' },
        { href: '#charlie', text: 'Charlie' },
        { href: '#studio', text: 'Studio' },
        { href: '#music', text: 'Echoes' },
      ],
    },
  },
  analyzer: {
    key: 'analyzer',
    path: 'toolkit/analyzer',
    titles: { zh: '音频分析仪 | Ethan Shaw', en: 'Audio Analyzer | Ethan Shaw' },
    desc: { zh: '使用麦克风实时测量声音频率与音高的音频分析仪，适用于乐器调音、练耳与音高训练。', en: 'A real-time audio analyzer that measures sound frequency and pitch via your microphone — ideal for tuning, ear training, and pitch practice.' },
    css: ['analyzer.css', 'pages.css', 'notationbtn.css'],
    js: ['analyzer.js'],
    active: 'analyzer',
    navLeft: {
      zh: [
        { href: 'toolkit/scales', text: '音阶构成' },
        { href: '#', text: '音频分析仪', active: true },
        { href: 'toolkit/piano', text: '在线钢琴' },
      ],
      en: [
        { href: 'toolkit/scales', text: 'Scales' },
        { href: '#', text: 'Analyzer', active: true },
        { href: 'toolkit/piano', text: ' Piano' },
      ],
    },
  },
  info: {
    key: 'info',
    titles: { zh: '技术与版权 | Ethan Shaw', en: 'Tech & Copyright | Ethan Shaw' },
    desc: { zh: '本站背后的技术支持与版权归属：开源仓库、托管服务、图标字体、字体与协议说明。', en: 'The technology and copyright behind this site: source repository, hosting, icon fonts, typefaces, and licenses.' },
    css: ['pages.css'],
    js: ['home.js'],
    active: null,
    showFooterLink: false,
    noindex: true,
    navLeft: {
      zh: [
        { href: '#tech', text: '技术支持' },
        { href: '#inspiration', text: '设计灵感' },
        { href: '#copyright', text: '版权归属' },
      ],
      en: [
        { href: '#tech', text: 'Tech' },
        { href: '#inspiration', text: 'Design' },
        { href: '#copyright', text: 'Copyright' },
      ],
    },
  },
  piano: {
    key: 'piano',
    path: 'toolkit/piano',
    titles: { zh: '在线钢琴 | Ethan Shaw', en: 'Online Piano | Ethan Shaw' },
    desc: { zh: '在线钢琴：显示音名、黑键标注、移调与全键盘模式，可直接用电脑键盘弹奏。', en: 'An online piano with note labels, notation options, transpose, and full-keyboard mode — playable with your computer keyboard.' },
    css: ['piano.css'],
    js: ['soundfont-player.js', 'piano.js'],
    active: 'piano',
    navLeft: {
      zh: [
        { href: 'toolkit/scales', text: '音阶构成' },
        { href: 'toolkit/analyzer', text: '音频分析仪' },
        { href: '#', text: '在线钢琴', active: true },
      ],
      en: [
        { href: 'toolkit/scales', text: 'Scales' },
        { href: 'toolkit/analyzer', text: 'Analyzer' },
        { href: '#', text: 'Piano', active: true },
      ],
    },
  },
  scales: {
    key: 'scales',
    path: 'toolkit/scales',
    titles: { zh: '音阶构成 | Ethan Shaw', en: 'Scale Explorer | Ethan Shaw' },
    desc: { zh: '直观展示 12 个自然大调的音阶构成及其关系小调，支持升号降号与根音选择。', en: 'Explore the 12 major scales and their relative minors, with sharp/flat and root-note switching.' },
    css: ['scales.css', 'notationbtn.css'],
    js: ['scales.js'],
    active: 'scales',
    navLeft: {
      zh: [
        { href: '#', text: '音阶构成', active: true },
        { href: 'toolkit/analyzer', text: '音频分析仪' },
        { href: 'toolkit/piano', text: '在线钢琴' },
      ],
      en: [
        { href: '#', text: 'Scales', active: true },
        { href: 'toolkit/analyzer', text: 'Analyzer' },
        { href: 'toolkit/piano', text: 'Piano' },
      ],
    },
  },
  support: {
    key: 'support',
    titles: { zh: '联系支持 | Ethan Shaw', en: 'Support | Ethan Shaw' },
    desc: { zh: '联系 Ethan Shaw：加入交流群、反馈问题或通过邮箱与我取得联系。', en: 'Get in touch with Ethan Shaw: join the community, report issues, or reach me by email.' },
    css: ['pages.css'],
    js: ['home.js'],
    active: 'support',
    navLeft: {
      zh: [
        { href: '#email', text: '个人邮箱' },
        { href: '#qq', text: 'QQ群' },
        { href: '#discord', text: 'Discord' },
        { href: '#github', text: 'GitHub' },
        { href: '#reward', text: '赞赏码' },
        { href: '#duolingo', text: '多邻国' },
      ],
      en: [
        { href: '#email', text: 'Email' },
        { href: '#qq', text: 'QQ' },
        { href: '#discord', text: 'Discord' },
        { href: '#github', text: 'GitHub' },
        { href: '#reward', text: 'Reward' },
        { href: '#duolingo', text: 'Duolingo' },
      ],
    },
  },
  toolkit: {
    key: 'toolkit',
    titles: { zh: '工具箱 | Ethan Shaw', en: 'Toolkit | Ethan Shaw' },
    desc: { zh: 'Ethan Shaw 的音乐工具箱：在线钢琴、音阶构成、音频分析仪等实用小工具。', en: "Ethan's music toolkit: online piano, scale explorer, audio analyzer, and more handy tools." },
    css: ['pages.css', 'toolkit.css'],
    js: [],
    active: 'toolkit',
    navLeft: {
      zh: [
        { href: '#scales', text: '音阶构成' },
        { href: '#analyzer', text: '音频分析仪' },
        { href: '#piano', text: '在线钢琴' },
      ],
      en: [
        { href: '#scales', text: 'Scales' },
        { href: '#analyzer', text: 'Analyzer' },
        { href: '#piano', text: 'Piano' },
      ],
    },
  },
  notfound: {
    key: 'notfound',
    titles: { zh: '404 - Page Not Found | Ethan Shaw', en: '404 - Page Not Found | Ethan Shaw' },
    css: [],
    js: [],
    nav: false,
    showLangToggle: false,
    showFooterLink: false,
    inlineHead: '<style>\n' +
      '\t\t/* 404 页面专用样式 */\n' +
      '\t\t.content-section { padding: 120px 20px 60px; text-align: left; min-height: 80vh; display: flex; align-items: center; justify-content: center; }\n' +
      '\t\t.error-title {\n' +
      '\t\t\tfont-size: clamp(5rem, 15vw, 8rem); font-weight: 900; line-height: 1.1; margin-bottom: 20px;\n' +
      '\t\t\tbackground: linear-gradient(135deg, var(--primary-blue) 0%, #0b122a 60%); \n' +
      '\t\t\t-webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;\n' +
      '\t\t}\n' +
      '\t\t[data-theme=\'dark\'] .error-title { background: linear-gradient(90deg, #ffffff 0%, var(--primary-blue) 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }\n' +
      '\t\t@media (prefers-color-scheme: dark) {\n' +
      '\t\t\t:root:not([data-theme=\'light\']) .error-title {\n' +
      '\t\t\t\tbackground: linear-gradient(135deg, #ffffff 0%, var(--primary-blue) 60%);\n' +
      '\t\t\t\t-webkit-background-clip: text;\n' +
      '\t\t\t\tbackground-clip: text; /* 标准属性，提升兼容性 */\n' +
      '\t\t\t\t-webkit-text-fill-color: transparent;\n' +
      '\t\t\t}\n' +
      '\t\t}\n' +
      '\t\t.error-tagline { font-size: 1.2rem; font-weight: 500; margin-bottom: 15px; }\n' +
      '\t\t.section-content { margin-bottom: 70px; }\n' +
      '\t\t.about-text p { max-width: 600px; margin: 0 auto; color: var(--text-sub); }\n' +
      '\n' +
      '\t\t/* 移动端自动去掉换行：将段落设为行内显示 */\n' +
      '\t\t@media (max-width: 768px) {\n' +
      '\t\t\t.section-content p { display: inline; margin: 0; }\n' +
      '\t\t\t/* 缩小不同区块间的间距，若想完全合并可以将 div 也设为 inline */\n' +
      '\t\t\t.section-content div { margin-bottom: 10px !important; }\n' +
      '\t\t\t.modal-btn { display: block; margin-top: 25px; width: fit-content; }\n' +
      '\t\t}\n' +
      '\t</style>',
  },
};

/* ---------------------------- 渲染环境与全局 ---------------------------- */
/* 页面在站内的路径（不含语言前缀）：默认取 key，工具箱子页面取 path */
function pagePath(page) {
  return page.path || (page.isHome ? '' : page.key);
}

/* 字体文件名清单（内容哈希），由 tools/build-fonts.py 生成 */
const FONT_MANIFEST_PATH = path.join(ROOT, 'css', 'fonts', 'manifest.json');
const FONT_MANIFEST = fs.existsSync(FONT_MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(FONT_MANIFEST_PATH, 'utf8'))
  : {};

/* 公共字体的最终 URL，由 npm run sync:static 从 MyStatic 写入 */
const STATIC_FONT_MANIFEST_PATH = path.join(ROOT, 'vendor', 'static-fonts.json');
const STATIC_FONTS = fs.existsSync(STATIC_FONT_MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(STATIC_FONT_MANIFEST_PATH, 'utf8'))
  : {};
if (!fs.existsSync(THEME_INIT_SCRIPT_PATH)) {
  throw new Error('缺少 vendor/theme-init.js，先执行 npm run sync:static');
}
const THEME_INIT_SCRIPT = fs.readFileSync(THEME_INIT_SCRIPT_PATH, 'utf8');

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(SRC), {
  autoescape: true,
  trimBlocks: true,
  lstripBlocks: true,
});

env.addGlobal('ICONS', ICONS);
env.addGlobal('currentYear', new Date().getFullYear());
// 字体文件名（带内容哈希）: {{ fontFile('Inter.woff2') }}
// 清单由 tools/build-fonts.py 生成；没有清单时（尚未跑过字体脚本）退回原名。
env.addGlobal('fontFile', (name) => FONT_MANIFEST[name] || name);
// 公共字体的绝对 URL（Musical / Icons，来自 static.ethan929.com）
env.addGlobal('staticFont', (name) => STATIC_FONTS[name] || '');
env.addGlobal('themeInitScript', THEME_INIT_SCRIPT);
// 文案取值: {{ t('key', page.lang) }}
env.addGlobal('t', (key, lang) => I18N[lang || 'zh'][key]);
// 语言切换链接: {{ langHref(page) }}
env.addGlobal('langHref', (page) => page.root + (page.lang === 'en' ? '' : 'en-US/') + pagePath(page));
// 站内相对链接: {{ rel('toolkit/scales', page) }}
// 传入的是相对站点根的路径，按当前页面深度及语言补前缀；绝对 URL、锚点、根路径原样返回
env.addGlobal('rel', (href, page) => (
  /^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(href)
    ? href
    : page.root + (page.lang === 'en' ? 'en-US/' : '') + href
));

/* -------------------------------- 构建 -------------------------------- */
const TEMPLATES = {
  zh: [
    { tpl: 'zh/index.njk', out: 'index.html', page: PAGES.index },
    { tpl: 'zh/channels.njk', out: 'channels.html', page: PAGES.channels },
    { tpl: 'zh/charlie.njk', out: 'charlie.html', page: PAGES.charlie },
    { tpl: 'zh/analyzer.njk', out: 'toolkit/analyzer.html', page: PAGES.analyzer },
    { tpl: 'zh/info.njk', out: 'info.html', page: PAGES.info },
    { tpl: 'zh/piano.njk', out: 'toolkit/piano.html', page: PAGES.piano },
    { tpl: 'zh/scales.njk', out: 'toolkit/scales.html', page: PAGES.scales },
    { tpl: 'zh/support.njk', out: 'support.html', page: PAGES.support },
    { tpl: 'zh/toolkit.njk', out: 'toolkit.html', page: PAGES.toolkit },
    { tpl: 'zh/404.njk', out: '404.html', page: PAGES.notfound },
  ],
  en: [
    { tpl: 'en/index.njk', out: 'en-US/index.html', page: PAGES.index },
    { tpl: 'en/channels.njk', out: 'en-US/channels.html', page: PAGES.channels },
    { tpl: 'en/charlie.njk', out: 'en-US/charlie.html', page: PAGES.charlie },
    { tpl: 'en/analyzer.njk', out: 'en-US/toolkit/analyzer.html', page: PAGES.analyzer },
    { tpl: 'en/info.njk', out: 'en-US/info.html', page: PAGES.info },
    { tpl: 'en/piano.njk', out: 'en-US/toolkit/piano.html', page: PAGES.piano },
    { tpl: 'en/scales.njk', out: 'en-US/toolkit/scales.html', page: PAGES.scales },
    { tpl: 'en/support.njk', out: 'en-US/support.html', page: PAGES.support },
    { tpl: 'en/toolkit.njk', out: 'en-US/toolkit.html', page: PAGES.toolkit },
  ],
};

/* ---------------------------- SEO: Sitemap / Robots ---------------------------- */
const SITE_URL = 'https://www.ethan929.com';

// 页路径 → 站点 URL（中文在根，英文在 /en-US 下）
function pageUrl(page, lang) {
  const root = lang === 'zh' ? '' : '/en-US';
  const p = pagePath(page);
  return p ? root + '/' + p : (root || '/');
}

function generateSitemap() {
  const lastmod = new Date().toISOString().slice(0, 10);
  const pages = new Map();
  for (const lang of ['zh', 'en']) {
    for (const { page } of TEMPLATES[lang]) {
      if (page.key !== 'notfound' && !page.noindex) pages.set(pagePath(page), page);
    }
  }
  const urls = [];
  for (const page of pages.values()) {
    const zh = SITE_URL + pageUrl(page, 'zh');
    const en = SITE_URL + pageUrl(page, 'en');
    for (const [lang, loc] of [['zh-CN', zh], ['en-US', en]]) {
      urls.push(
        '  <url>\n' +
        `    <loc>${loc}</loc>\n` +
        `    <lastmod>${lastmod}</lastmod>\n` +
        `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${zh}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="en-US" href="${en}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/"/>\n` +
        '  </url>'
      );
    }
  }
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    urls.join('\n') + '\n' +
    '</urlset>\n';
  const out = path.join(DIST, 'sitemap.xml');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, xml, 'utf8');
  console.log('✓ sitemap.xml (' + pages.size * 2 + ' 个 URL)');
}

function generateRobots() {
  const out = path.join(DIST, 'robots.txt');
  fs.writeFileSync(out,
    'User-agent: *\n' +
    'Allow: /\n\n' +
    `Sitemap: ${SITE_URL}/sitemap.xml\n`, 'utf8');
  console.log('✓ robots.txt');
}

/* 页面正文是否真的出现 CJK：整页无中文的页面（多数 en-US 页）不需要思源黑体，
   删掉对应的 Google Fonts 样式表，避免额外请求。 */
const CJK_RE = /[\u2E80-\u9FFF\u3000-\u303F\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;

function hasCJKText(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  return CJK_RE.test(text);
}

const CJK_FONT_BLOCK_RE = /[ \t]*<!-- cjk-font:start -->[\s\S]*?<!-- cjk-font:end -->[ \t]*\r?\n?/;

function dropCJKFontBlock(html) {
  return html.replace(CJK_FONT_BLOCK_RE, '');
}

function build() {
  copyStatic();
  for (const lang of ['zh', 'en']) {
    for (const { tpl, out, page } of TEMPLATES[lang]) {
      const ctx = {
        page: Object.assign({}, page, {
          lang,
          htmlLang: lang === 'zh' ? 'zh-CN' : 'en-US',
          title: page.titles[lang],
          description: page.desc ? page.desc[lang] : null,
          url: SITE_URL + pageUrl(page, lang),
          // 相对站点根的路径深度决定资源/链接要补几层 ../
          root: '../'.repeat(pagePath(page).split('/').length || 1),
          navLeft: page.navLeft ? page.navLeft[lang] : null,
        }),
      };
      const rendered = smartQuotesHTML(env.render(tpl, ctx));
      // 开明式标点只给中文页做：英文页正文里没有 CJK 标点，不需要也不应去动
      let html = lang === 'zh' ? kaimingPunct(rendered) : rendered;
      if (!hasCJKText(html)) html = dropCJKFontBlock(html);
      const outPath = path.join(DIST, out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
      console.log('✓', out);
    }
  }
  generateSitemap();
  generateRobots();
  console.log('\n构建完成 →', DIST);
}

// 直接 node build.js 时照旧构建；被 require 时只导出转换函数（用于排版自测）
if (require.main === module) build();
module.exports = { kaimingPunct: kaimingPunct };
