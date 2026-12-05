// 站点专属：同步赞赏码图片
function syncThemeAssets() {
    syncQrImage();
}

// 按当前主题给赞赏码取址
function syncQrImage() {
    const img = document.querySelector('.modal-qr');
    if (!img) return;
    const wanted = document.documentElement.getAttribute('data-theme') === 'dark'
        ? img.dataset.srcDark
        : img.dataset.srcLight;
    if (wanted && img.getAttribute('src') !== wanted) img.setAttribute('src', wanted);
}

// 空闲时把另一种主题的赞赏码也抓下来，弹窗开着切主题就不会再闪一下空白
function prefetchQrVariant() {
    const img = document.querySelector('.modal-qr');
    if (!img) return;
    const other = document.documentElement.getAttribute('data-theme') === 'dark'
        ? img.dataset.srcLight
        : img.dataset.srcDark;
    if (!other) return;
    const idle = window.requestIdleCallback || function (fn) { setTimeout(fn, 1200); };
    idle(function () { new Image().src = other; });
}

// 7. 页面加载完成后自动触发初始化
document.addEventListener('DOMContentLoaded', prefetchQrVariant);

// 弹窗控制
function toggleModal(id, show) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    
    if (show) {
        syncQrImage();
        document.body.style.overflow = 'hidden';
        overlay.classList.add('active');
    } else {
        overlay.classList.remove('active');
        setTimeout(() => {
            // 只有当没有激活的弹窗时才恢复滚动
            if (!document.querySelector('.modal-overlay.active')) {
                document.body.style.overflow = '';
            }
        }, 300);
    }
}

// 复制功能
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        const isEn = document.documentElement.lang === 'en-US';
        const msg = isEn ? 'Copied to clipboard' : '已复制到剪贴板';
        showToast(msg);
    }).catch(err => {
        console.error('Failed to copy: ', err);
        showToast('Copy failed', true);
    });
}

// 背景图案视差：只改变独立图层的 transform，mask 本身保持静止。
var DOODLE_RATE = 0.35;
var DOODLE_TILES = [1360, 920];
function shiftDoodles() {
    var body = document.body;
    if (!body) return;
    var y = (window.scrollY || window.pageYOffset || 0) * DOODLE_RATE;
    body.style.setProperty('--bg-shift-a', (-(y % DOODLE_TILES[0])).toFixed(2) + 'px');
    body.style.setProperty('--bg-shift-b', (-(y % DOODLE_TILES[1])).toFixed(2) + 'px');
}
window.addEventListener('scroll', shiftDoodles, { passive: true });
shiftDoodles();


// 页脚「Charlie」连点三下的彩蛋：显示区域中央弹一颗米子星，三秒后收
function initCharlieEgg() {
    var footer = document.querySelector('footer');
    if (!footer) return;
    var walker = document.createTreeWalker(footer, NodeFilter.SHOW_TEXT, null);
    var node = null;
    while ((node = walker.nextNode())) {
        if (node.nodeValue.indexOf('Charlie') >= 0) break;
    }
    if (!node) return;
    var at = node.nodeValue.indexOf('Charlie');
    node.splitText(at + 7);
    var mid = node.splitText(at);
    var word = document.createElement('span');
    word.className = 'charlie-word';
    word.textContent = 'Charlie';
    mid.parentNode.replaceChild(word, mid);

    var star = document.createElement('div');
    star.className = 'charlie-star';
    star.setAttribute('aria-hidden', 'true');
    // 米子星原坐标只占 0..24，viewBox 就按这个盒子留一点余量；填充用蓝紫渐变（颜色见 CSS）
    star.innerHTML = '<svg viewBox="-1 -1 26 26" fill="url(#charlieStarGrad)">'
        + '<defs><linearGradient id="charlieStarGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs>'
        + '<path d="M23.69,11.56l-6.44-2.24,1.05-3.39c.04-.14-.09-.28-.23-.23l-3.39,1.05L12.44.31c-.14-.41-.73-.41-.87,0l-2.24,6.44-3.39-1.05c-.14-.04-.28.09-.23.23l1.05,3.39L.31,11.56c-.41.14-.41.73,0,.87l6.44,2.24-1.05,3.39c-.04.14.09.28.23.23l3.39-1.05,2.24,6.44c.14.41.73.41.87,0l2.24-6.44,3.39,1.05c.14.04.28-.09.23-.23l-1.05-3.39,6.44-2.24c.41-.14.41-.73,0-.87Z"/></svg>';
    document.body.appendChild(star);

    var hits = 0, lastHit = 0;
    word.addEventListener('click', function () {
        var now = Date.now();
        hits = now - lastHit > 1500 ? 1 : hits + 1;
        lastHit = now;
        if (hits < 3) return;
        hits = 0;
        star.classList.remove('is-on');
        void star.offsetWidth;   // 强制一次重排，让动画能重新播
        star.classList.add('is-on');
    });
    // 动画播完自己收场（出入场都在那条 keyframes 里，所以不用计时器）
    star.addEventListener('animationend', function () {
        star.classList.remove('is-on');
    });
}
document.addEventListener('DOMContentLoaded', initCharlieEgg);
