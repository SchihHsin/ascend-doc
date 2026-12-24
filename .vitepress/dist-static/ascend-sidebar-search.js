(function () {
  var BASE = (location.pathname === '/ascend-doc' || location.pathname.indexOf('/ascend-doc/') === 0)
    ? '/ascend-doc'
    : '';

  /* ── Logo ── */
  function insertLogo() {
    var a = document.querySelector('.VPNavBarTitle .title');
    if (!a) return;
    var img = a.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.className = 'logo';
      img.src = BASE + '/CANNlogo.png';
      a.prepend(img);
    }
    img.alt = 'CANN';
    var title = a.querySelector('span');
    if (title && title.textContent !== 'Docs') title.textContent = 'Docs';
  }

  function updateFooter() {
    var el = document.querySelector('.VPFooter .copyright');
    if (!el) return;
    if ((el.textContent || '').indexOf('版权所有 © 2026 华为技术有限公司') !== -1) return;
    el.innerHTML = 'Copyright © 2026 Huawei Technologies Co., Ltd. All Rights Reserved.<br>版权所有 © 2026 华为技术有限公司 保留一切权利';
  }

  /* 预构建文档里有些原始 HTML 表格被 markdown 转义成了段落文本（&lt;table&gt;…），
     这里在浏览器里把它们还原成真正的表格块。 */
  function fixEscapedTables() {
    var root = document.querySelector('.vp-doc');
    if (!root) return;
    var ps = root.querySelectorAll('p');
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var t = (p.textContent || '').trim();
      if (t.indexOf('<table') !== 0 || t.indexOf('</table>') === -1) continue;
      var tmp = document.createElement('div');
      tmp.innerHTML = t;
      if (!tmp.querySelector('table')) continue;
      var parent = p.parentNode;
      while (tmp.firstChild) parent.insertBefore(tmp.firstChild, p);
      parent.removeChild(p);
    }
    // 保留原生表格和合并单元格，超宽时只滚动表格本身。
    root.querySelectorAll('table:not(.doc-table-scroll > table, table table)').forEach(function (table) {
      var scroller = document.createElement('div');
      scroller.className = 'doc-table-scroll';
      table.before(scroller);
      scroller.appendChild(table);
    });
  }

  /* ── 顶部导航：按首页卡片分类 ── */
  var CATEGORY_NAV = [
    ['首页', '/'],
    ['算子库', '/#cat-ops'],
    ['通信库', '/#cat-comm'],
    ['图引擎', '/#cat-graph'],
    ['算子编程', '/#cat-programming'],
    ['运行时', '/#cat-runtime'],
    ['调试与分析工具', '/#cat-tools'],
    ['参考', '/#cat-reference'],
  ];
  function currentCategory() {
    var path = location.pathname.slice(BASE.length);
    if (!path || path === '/' || path === '/index.html') {
      var hash = location.hash;
      if (hash && CATEGORY_NAV.some(function (item) { return item[1] === '/' + hash; })) {
        return hash.slice('#cat-'.length);
      }
      return 'home';
    }
    // Match a linked article to the same category used by the home cards.
    var match = (NAV_CATS || []).find(function (cat) {
      return (cat.items || []).some(function (item) {
        return item.href && encodeURI(item.href) === path;
      });
    });
    if (match) return match.id;
    if (path.startsWith('/guide/') || path.startsWith('/api/')) return 'programming';
    return '';
  }

  function ensureCategoryNav() {
    var current = currentCategory();
    var filter = document.querySelector('.VPNavBar .filter-select');
    if (filter) {
      filter.setAttribute('aria-label', '筛选适用芯片');
      var chip = filter.querySelector('option[value="950"]');
      if (chip && chip.label !== 'Ascend 950') chip.label = 'Ascend 950';
    }
    var menus = document.querySelectorAll('.VPNavBarMenu, .VPNavScreenMenu');
    for (var m = 0; m < menus.length; m++) {
      var menu = menus[m];
      var links = menu.querySelectorAll('a');
      if (!links.length) continue;
      while (links.length < CATEGORY_NAV.length) {
        var clone = links[0].cloneNode(true);
        // 克隆出来的新栏目没有 VitePress 的手机菜单关闭事件。
        if (menu.classList.contains('VPNavScreenMenu')) {
          clone.addEventListener('click', function () {
            var toggle = document.querySelector('.VPNavBarHamburger.active');
            if (toggle) toggle.click();
          });
        }
        menu.insertBefore(clone, menu.querySelector('.asc-nav-more'));
        links = menu.querySelectorAll('a');
      }
      while (links.length > CATEGORY_NAV.length) {
        var last = links[links.length - 1];
        last.parentNode.removeChild(last);
        links = menu.querySelectorAll('a');
      }
      for (var i = 0; i < CATEGORY_NAV.length; i++) {
        var a = links[i];
        var href = CATEGORY_NAV[i][1];
        var key = href === '/' ? 'home' : href.slice('/#cat-'.length);
        a.setAttribute('href', BASE + href);
        a.setAttribute('data-nav', key);
        a.classList.toggle('active', current === key);
        if (current === key) a.setAttribute('aria-current', key === 'home' ? 'page' : 'location');
        else a.removeAttribute('aria-current');
        var label = a.querySelector('span') || a;
        if (label.textContent !== CATEGORY_NAV[i][0]) label.textContent = CATEGORY_NAV[i][0];
        if (label.dataset.navTitle !== label.textContent) label.dataset.navTitle = label.textContent;
      }
    }
  }

  /* ── 分类导航下拉：只列有真实正文地址的条目 ── */
  var NAV_CATS = null;
  var NAV_DD = null;
  var NAV_DD_HIDE = null;
  var NAV_DD_TRIGGER = null;

  function navEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function navHref(href) {
    if (!href || href.charAt(0) === '#' || /^[a-z]+:/i.test(href)) return href;
    if (BASE && href.indexOf(BASE + '/') === 0) return href;
    return BASE + (href.charAt(0) === '/' ? href : '/' + href);
  }

  function closeNavDropdown() {
    clearTimeout(NAV_DD_HIDE);
    if (NAV_DD) NAV_DD.style.display = 'none';
    if (NAV_DD_TRIGGER) NAV_DD_TRIGGER.setAttribute('aria-expanded', 'false');
    NAV_DD_TRIGGER = null;
  }

  function hideNavDropdown() {
    clearTimeout(NAV_DD_HIDE);
    NAV_DD_HIDE = setTimeout(closeNavDropdown, 120);
  }

  function navPanel() {
    if (!NAV_DD) {
      NAV_DD = document.createElement('div');
      NAV_DD.id = 'ascend-nav-dropdown';
      NAV_DD.className = 'asc-nav-dropdown';
      NAV_DD.style.display = 'none';
      NAV_DD.addEventListener('mouseenter', function () { clearTimeout(NAV_DD_HIDE); });
      NAV_DD.addEventListener('mouseleave', hideNavDropdown);
      NAV_DD.addEventListener('focusin', function () { clearTimeout(NAV_DD_HIDE); });
      NAV_DD.addEventListener('focusout', hideNavDropdown);
      NAV_DD.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a') : null;
        if (a) hideNavDropdown();
      });
      document.body.appendChild(NAV_DD);
    }
    return NAV_DD;
  }

  function showNavDropdown(anchor, cat) {
    var items = cat.items || [];
    if (!items.length) return;
    var html = items.map(function (it) {
      if (it.href && it.href.charAt(0) !== '#') {
        return '<a class="asc-dd-item" href="' + navEsc(navHref(it.href)) + '">' + navEsc(it.title) + '</a>';
      }
      return '<span class="asc-dd-item is-disabled"><span>' + navEsc(it.title) + '</span><em>待补充</em></span>';
    }).join('') +
      '<a class="asc-dd-item asc-dd-all" href="' + BASE + '/#cat-' + cat.id + '">查看该分类 ›</a>';
    openNavPanel(anchor, html, false);
  }

  function openNavPanel(anchor, html, more) {
    closeNavDropdown();
    var panel = navPanel();
    NAV_DD_TRIGGER = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    anchor.setAttribute('aria-controls', panel.id);
    panel.classList.toggle('asc-more-panel', more);
    panel.innerHTML = html;
    panel.style.display = 'block';
    panel.style.visibility = 'hidden';
    var r = anchor.getBoundingClientRect();
    var w = panel.offsetWidth;
    var start = more ? r.right - w : r.left + r.width / 2 - w / 2;
    var left = Math.min(Math.max(12, start), window.innerWidth - w - 12);
    panel.style.left = left + 'px';
    panel.style.top = (r.bottom + 8) + 'px';
    panel.style.visibility = 'visible';
    clearTimeout(NAV_DD_HIDE);
  }

  function addMoreButton(menu) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'asc-nav-more asc-has-dropdown asc-nav-overflow';
    button.innerHTML = '<span>更多</span>';
    button.setAttribute('aria-expanded', 'false');
    function open() {
      var links = menu.querySelectorAll('a.asc-nav-overflow');
      var html = Array.from(links, function (link) {
        var current = link.hasAttribute('aria-current') ? ' aria-current="location"' : '';
        return '<a class="asc-dd-item"' + current + ' href="' + navEsc(link.getAttribute('href')) +
          '">' + navEsc(link.textContent.trim()) + '</a>';
      }).join('');
      if (html) openNavPanel(button, html, true);
    }
    button.addEventListener('mouseenter', open);
    button.addEventListener('mouseleave', hideNavDropdown);
    button.addEventListener('blur', hideNavDropdown);
    button.addEventListener('click', function (e) {
      if (NAV_DD_TRIGGER !== button) open();
      if (!e.detail && NAV_DD_TRIGGER === button) NAV_DD.querySelector('a').focus();
    });
    button.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown') return;
      e.preventDefault();
      open();
      NAV_DD.querySelector('a').focus({ preventScroll: true });
    });
    menu.appendChild(button);
    return button;
  }

  // 按栏目实际宽度保留最长前缀，先收紧间距，再把尾部放入“更多”。
  // 所有页面为 API 筛选预留相同空间，正文切换和选中状态都不重排栏目。
  function fitCategoryNav() {
    var menu = document.querySelector('.VPNavBarMenu');
    if (!menu || !menu.offsetWidth) return;
    var links = Array.from(menu.querySelectorAll('a[data-nav]'));
    if (!links.length) return;
    var more = menu.querySelector('.asc-nav-more') || addMoreButton(menu);
    var style = getComputedStyle(menu);
    var gap = parseFloat(style.rowGap); // CSS 原始间距，横向调整只写 column-gap
    var minGap = Math.min(16, gap);
    // Keep the same tab positions on the homepage and API pages, even when
    // the latter needs both the chip selector and the compact search button.
    var search = menu.parentElement.querySelector('#ascend-nav-search');
    var filter = menu.parentElement.querySelector('.cann-filter-bar');
    var hasFilter = filter && filter.offsetWidth;
    var chipWidth = parseFloat(style.getPropertyValue('--nav-filter-width'));
    var fullWidth = parseFloat(style.getPropertyValue('--nav-search-width'));
    var compactWidth = parseFloat(style.getPropertyValue('--nav-search-icon'));
    var toolGap = parseFloat(style.getPropertyValue('--nav-tool-gap'));
    var reserve = Math.max(fullWidth, chipWidth + toolGap + compactWidth);
    var right = menu.closest('.container').getBoundingClientRect().right;
    var available = right - menu.getBoundingClientRect().left - 20;
    var room = available - reserve;
    var widths = links.map(function (link) { return link.getBoundingClientRect().width; });
    var sum = widths.reduce(function (a, b) { return a + b; }, 0);
    var count = links.length;
    var spaces = count - 1;
    if (sum + spaces * minGap > room) {
      sum += more.getBoundingClientRect().width;
      do {
        sum -= widths[--count];
        spaces = count;
      } while (count > 0 && sum + spaces * minGap > room);
    }
    var fit = spaces ? Math.floor(10 * (room - sum) / spaces) / 10 : gap;
    menu.style.columnGap = fit < gap ? Math.max(minGap, fit) + 'px' : '';
    var free = available - sum - spaces * Math.min(gap, Math.max(minGap, fit));
    if (search) search.classList.toggle('compact', !!hasFilter && free < fullWidth + chipWidth + toolGap);
    links.forEach(function (link, i) { link.classList.toggle('asc-nav-overflow', i >= count); });
    more.classList.toggle('asc-nav-overflow', count === links.length);
    var selected = menu.querySelector('a.asc-nav-overflow[aria-current]');
    if (selected) more.setAttribute('aria-current', 'location');
    else more.removeAttribute('aria-current');
    more.setAttribute('aria-label', selected ? '更多，当前栏目：' + selected.textContent.trim() : '更多');
    if (NAV_DD_TRIGGER && NAV_DD_TRIGGER.classList.contains('asc-nav-overflow')) closeNavDropdown();
  }

  function bindNavDropdowns() {
    if (!NAV_CATS) return;
    var menu = document.querySelector('.VPNavBarMenu');
    if (!menu) return;
    var byTitle = {};
    NAV_CATS.forEach(function (c) { byTitle[c.title] = c; });
    var links = menu.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var cat = byTitle[(a.textContent || '').trim()];
      var hasItems = cat && (cat.items || []).length > 0;
      if (!cat || !hasItems) {
        a.classList.remove('asc-has-dropdown');
        continue;
      }
      if (a.getAttribute('data-asc-dd-bound') === '1') continue;
      a.setAttribute('data-asc-dd-bound', '1');
      a.classList.add('asc-has-dropdown');
      a.setAttribute('aria-expanded', 'false');
      (function (anchor, category) {
        anchor.addEventListener('mouseenter', function () { showNavDropdown(anchor, category); });
        anchor.addEventListener('mouseleave', hideNavDropdown);
        anchor.addEventListener('focus', function () { showNavDropdown(anchor, category); });
        anchor.addEventListener('blur', hideNavDropdown);
        anchor.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowDown') return;
          e.preventDefault();
          showNavDropdown(anchor, category);
          NAV_DD.querySelector('a').focus({ preventScroll: true });
        });
      })(a, cat);
    }
  }

  function loadNavConfig() {
    fetch(BASE + '/docs-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg && Array.isArray(cfg.categories)) {
          NAV_CATS = cfg.categories;
          if (NAV_CATS.length) {
            CATEGORY_NAV = [['首页', '/']].concat(NAV_CATS.map(function (cat) {
              return [cat.title, '/#cat-' + cat.id];
            }));
          }
          ensureCategoryNav();
          bindNavDropdowns();
          fitCategoryNav();
        }
      })
      .catch(function () {});
  }
  loadNavConfig();
  window.addEventListener('scroll', function (event) {
    if (event.target !== NAV_DD) closeNavDropdown();
  }, true);
  window.addEventListener('resize', function () {
    closeNavDropdown();
    fitCategoryNav();
  });
  if (document.fonts) document.fonts.ready.then(fitCategoryNav);
  window.matchMedia('(max-width: 1139px)').addEventListener('change', function (event) {
    var toggle = document.querySelector('.VPNavBarHamburger.active');
    if (!event.matches && toggle) toggle.click();
  });
  function updateSelectedNav() {
    closeNavDropdown();
    ensureCategoryNav();
    fitCategoryNav();
  }
  window.addEventListener('hashchange', updateSelectedNav);
  window.addEventListener('popstate', updateSelectedNav);
  document.addEventListener('keydown', function (e) {
    if (NAV_DD_TRIGGER && NAV_DD.classList.contains('asc-more-panel') &&
        NAV_DD.contains(e.target) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      var links = Array.from(NAV_DD.querySelectorAll('a'));
      var next = links.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
      links[(next + links.length) % links.length].focus();
    }
    if (e.key !== 'Escape' || !NAV_DD_TRIGGER) return;
    if (NAV_DD.contains(document.activeElement)) NAV_DD_TRIGGER.focus({ preventScroll: true });
    closeNavDropdown();
  });
  document.addEventListener('click', function (e) {
    if (NAV_DD && NAV_DD.style.display !== 'none') {
      if (!NAV_DD.contains(e.target) && !(NAV_DD_TRIGGER && NAV_DD_TRIGGER.contains(e.target))) hideNavDropdown();
    }
  });

  // The module worker and its VitePress index are both relative to this site.
  var workerUrl = BASE + '/navigation/docs-search-worker.js' + new URL(document.currentScript.src).search;
  var worker, nextId = 0;
  var requests = new Map();
  function searchDocs(query, offset, limit, filter) {
    return new Promise(function (resolve, reject) {
      if (!worker) {
        worker = new Worker(workerUrl, { type: 'module' });
        worker.onmessage = function (event) {
          var data = event.data;
          var request = requests.get(data.id);
          requests.delete(data.id);
          if (!request) return;
          if (data.error) return request.reject(new Error(data.error));
          data.items.forEach(function (item) { item.href = BASE + item.href; });
          request.resolve(data);
        };
        worker.onerror = function (e) {
          worker.terminate();
          worker = null;
          requests.forEach(function (request) { request.reject(new Error(e.message)); });
          requests.clear();
        };
      }
      var id = ++nextId;
      requests.set(id, { resolve: resolve, reject: reject });
      worker.postMessage({ id: id, query: query, offset: offset, limit: limit, filter: filter, categories: NAV_CATS || [] });
    });
  }
  // Use the same VitePress 1.6.4 runtime and full page module as VPLocalSearchBox.
  // These two export aliases belong to the checked-in prebuilt framework chunk.
  async function loadArticle(item) {
    const {f: createApp, S: pathToFile} = await import(BASE + '/assets/chunks/framework.DOi4mjdC.js');
    const file = pathToFile(item.href.split('#')[0]);
    if (!file) throw new Error('Missing document module');
    const page = await import(file);
    // An inert document keeps Vue from requesting stale /assets image URLs
    // before the preview resolves them to the original files.
    const root = document.implementation.createHTMLDocument().createElement('div');
    const app = createApp(page.default);
    app.mount(root);
    try {
      return root.firstElementChild.innerHTML;
    } finally {
      app.unmount();
    }
  }

  var docsSearch = window.createCannSearch({
    site: 'docs', placeholder: '搜索文档、API 或章节', delay: 100, preview: true,
    filters: {api: 'API', guide: '指南'},
    keywords: ['Ascend C', 'HCCL', '通信库', 'SIMD', '性能调优', 'DataCopy'],
    heading: '常用文档',
    shortcuts: function () {
      return [
        { title: 'Ascend C 概述与学习路径', type: '入门教程', href: BASE + '/guide/入门教程/Ascend-C概述与学习路径.html', icon: 'book' },
        { title: 'Ascend C API 列表', type: 'API 参考', href: BASE + '/api/Ascend-C-API列表.html', icon: 'code' },
        { title: 'HCCL 通信类', type: '通信库', href: BASE + '/api/SIMD-API/高阶API/HCCL通信类/HCCL通信类.html', icon: 'network' },
        { title: '性能调优', type: '编程指南', href: BASE + '/guide/编程指南/调试调优/性能调优.html', icon: 'gauge' }
      ];
    },
    search: searchDocs,
    loadArticle,
    articleImage(item, src) {
      const file = item.figures?.[src.split('/').pop()];
      return file && BASE + '/api/figures/' + encodeURIComponent(file);
    },
    beforeOpen: function () {
      closeNavDropdown();
      var toggle = document.querySelector('.VPNavBarHamburger.active');
      if (toggle) toggle.click();
    }
  });

  function insertSearch() {
    var body = document.querySelector('.VPNav .content-body');
    if (!body || body.querySelector('#ascend-nav-search')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'ascend-nav-search';
    button.setAttribute('aria-label', '搜索文档');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-keyshortcuts', 'Control+k Meta+k /');
    button.title = '搜索文档 (' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K') + ')';
    button.innerHTML = window.createCannSearch.lens + '<span>搜索文档</span>';
    button.onclick = docsSearch.open;
    body.insertBefore(button, body.querySelector('.cann-filter-bar, .VPNavBarHamburger'));
  }

  /* 顶部导航链接是「相对站点根」的相对路径（如 guide/...、api/README.html、./），
     只有在首页能正确解析；在深层页面点击会把路径叠加导致 404。
     这里把它们改写成绝对路径（相对站点根解析），修复跨页导航。 */
  function absolutizeNav() {
    var basePrefix = (location.pathname === '/ascend-doc' || location.pathname.indexOf('/ascend-doc/') === 0)
      ? '/ascend-doc'
      : '';
    var root = location.origin + basePrefix + '/';
    var links = document.querySelectorAll('.VPNavBarMenu a, .VPNavScreenMenu a, .VPNavBarTitle .title');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var h = a.getAttribute('href');
      if (!h || h.charAt(0) === '#' || /^[a-z]+:/i.test(h)) continue;
      if (basePrefix && h.charAt(0) === '/' && h.indexOf(basePrefix + '/') !== 0) {
        a.setAttribute('href', basePrefix + h);
        continue;
      }
      var u;
      try { u = new URL(h, root); } catch (e) { continue; }
      if (u.origin !== location.origin) continue;
      var abs = u.pathname + u.search + u.hash;
      if (h !== abs) a.setAttribute('href', abs);
    }
  }

  /* 正文里以 emoji 开头的引用块 → 按 emoji 归到状态色（info/tip/caution/danger）。
     只加 class，不改正文文字；emoji 由 CSS ::first-letter 藏掉，图标由 CSS 生成。 */
  var BQ_MAP = {
    '💡': 'info', '📌': 'info', '🧬': 'info', 'ℹ': 'info', '📖': 'info',
    '✅': 'tip', '🚀': 'tip', '🎯': 'tip', '✨': 'tip',
    '⚠': 'caution', '📢': 'caution', '❗': 'caution',
    '❌': 'danger', '🚫': 'danger', '⛔': 'danger'
  };
  function classifyBlockquotes() {
    var bqs = document.querySelectorAll('.vp-doc blockquote');
    for (var i = 0; i < bqs.length; i++) {
      var bq = bqs[i];
      var p = bq.querySelector('p');
      bq.classList.remove('bq-info', 'bq-tip', 'bq-caution', 'bq-danger', 'bq-noword');
      if (!p) continue;
      var t = (p.textContent || '').replace(/^\s+/, '');
      var first = Array.from(t)[0] || '';        // 首个码位（含 astral emoji）
      var cls = BQ_MAP[first];
      if (!cls) continue;
      bq.classList.add('bq-' + cls);
      // 预构建包未包含 API 选择指南，链接到 Ascend C 文档中的同名页面。
      var guide = bq.querySelector('a[href$="/asc_how_to_choose_api.html"]');
      if (guide && guide.origin === location.origin && guide.pathname === BASE + '/asc_how_to_choose_api.html') {
        guide.href = 'https://asc.gitcode.com/asc_how_to_choose_api.html';
      }
      // 有原文标题时保留原词，风险提示缺少标题时由 CSS 补充等级。
      var hasWord = p.firstElementChild && p.firstElementChild.tagName === 'STRONG';
      if (!hasWord) bq.classList.add('bq-noword');
    }
  }

  function syncHomeNav() {
    var bar = document.querySelector('.VPNavBar.home');
    var y = window.scrollY || document.documentElement.scrollTop || 0;
    document.documentElement.classList.toggle('ascend-nav-scrolled', !!bar && y > 0);
  }

  function tryAll() { insertLogo(); insertSearch(); ensureCategoryNav(); bindNavDropdowns(); fitCategoryNav(); fixEscapedTables(); updateFooter(); syncHomeNav(); absolutizeNav(); classifyBlockquotes(); }

  [0, 100, 300, 600, 1000, 1500, 2000].forEach(function (ms) {
    setTimeout(tryAll, ms);
  });

  window.addEventListener('scroll', syncHomeNav, { passive: true });

  // 持久监听：SPA 换页后导航会重渲染为相对链接，需再次改写
  var raf = null;
  var mo = new MutationObserver(function () {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = null; tryAll(); });
  });
  mo.observe(document.body, { childList: true, subtree: true });
})();

/* ── Sidebar resize + collapse ── */
(function () {
  var W_KEY = 'ascend-sidebar-width';
  var C_KEY = 'ascend-sidebar-collapsed';
  var root = document.documentElement;
  var collapsed = localStorage.getItem(C_KEY) === '1';
  var resizer = null, tab = null, activeItem = null;

  // CSS 根据当前栅格计算 --vp-sidebar-width。仅在用户拖动后覆盖当前档位。
  function widthKey() {
    var w = window.innerWidth;
    return W_KEY + '-' + (w <= 840 ? 'drawer' : w <= 1200 ? '3' : w <= 1440 ? '5' : w <= 1680 ? '4' : 'wide');
  }
  var currentKey = widthKey();
  function applyWidth(px) {
    if (px > 0 && px <= 480) root.style.setProperty('--doc-manual', px + 'px');
    else root.style.removeProperty('--doc-manual');
  }
  function restoreWidth() {
    currentKey = widthKey();
    applyWidth(Number(localStorage.getItem(currentKey)));
  }
  restoreWidth();
  window.addEventListener('resize', function () {
    if (currentKey === widthKey()) return;
    restoreWidth();
    // VitePress 在 960px 才自行关闭抽屉，提前离开移动布局时一并释放遮罩。
    if (window.innerWidth > 840 && document.querySelector('.VPSidebar.open')) {
      var backdrop = document.querySelector('.VPBackdrop');
      if (backdrop) backdrop.click();
    }
  });

  function animate() {
    root.classList.add('ascend-sb-animating');
    setTimeout(function () { root.classList.remove('ascend-sb-animating'); }, 300);
  }

  function setCollapsed(state, withAnim) {
    collapsed = state;
    localStorage.setItem(C_KEY, state ? '1' : '0');
    if (withAnim) animate();
    // 只切换折叠状态，保留再次展开时的侧栏宽度
    root.classList.toggle('ascend-sb-collapsed', state);
    if (tab) {
      tab.classList.toggle('collapsed', state);
      tab.setAttribute('aria-expanded', String(!state));
    }
  }

  if (collapsed) root.classList.add('ascend-sb-collapsed');

  function attachDrag(el) {
    el.title = '拖动调整目录宽度，双击恢复自动宽度';
    el.addEventListener('dblclick', function () {
      localStorage.removeItem(currentKey);
      applyWidth(0);
    });
    el.addEventListener('pointerdown', function (e) {
      if (collapsed || e.button !== 0 || !e.isPrimary) return;
      var sidebar = document.querySelector('.VPSidebar');
      // clientWidth 不含滚动条，直接使用分隔线所在的外边界计算拖动距离。
      var inset = parseFloat(getComputedStyle(sidebar).paddingLeft) + 1;
      var start = sidebar.getBoundingClientRect().width - inset;
      var key = currentKey;
      el.setPointerCapture(e.pointerId);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      function move(ev) {
        if (ev.pointerId !== e.pointerId || currentKey !== key) return;
        applyWidth(Math.min(480, start + ev.clientX - e.clientX));
      }
      function up(ev) {
        if (ev.pointerId !== e.pointerId) return;
        el.removeEventListener('pointermove', move);
        el.removeEventListener('lostpointercapture', up);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        if (currentKey !== key) return;
        // 以实际宽度为准，拖回栅格最小宽度时恢复自动伸缩。
        var width = sidebar.getBoundingClientRect().width;
        applyWidth(0);
        var extra = width - sidebar.getBoundingClientRect().width;
        if (extra > 1) {
          var px = Math.round(width - inset);
          localStorage.setItem(key, String(px));
          applyWidth(px);
        } else localStorage.removeItem(key);
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('lostpointercapture', up);
    });
  }

  // 只在切换文档时展开当前路径，保留用户随后手动折叠的分组。
  function revealCurrent(sidebar) {
    var item = sidebar.querySelector('.VPSidebarItem.is-active');
    if (item === activeItem) return;
    activeItem = item;
    if (!item) return;
    for (var group = item.parentElement; group && group !== sidebar; group = group.parentElement) {
      if (!group.matches('.VPSidebarItem.collapsed')) continue;
      var caret = group.querySelector(':scope > .item > .caret');
      if (caret) caret.click();
    }
    requestAnimationFrame(function () {
      if (item !== activeItem || !item.isConnected) return;
      var row = item.getBoundingClientRect();
      var view = sidebar.getBoundingClientRect();
      if (row.top < view.top || row.bottom > view.bottom) {
        sidebar.scrollTop += row.top - view.top - view.height / 3;
      }
    });
  }

  function showFullTitle(e) {
    var row = e.target.closest('.VPSidebarItem > .item');
    if (!row) return;
    var label = row.querySelector('.text');
    if (label && label.scrollHeight > label.clientHeight) row.title = label.textContent.trim();
    else row.removeAttribute('title');
  }

  function build() {
    var sidebar = document.querySelector('.VPSidebar');
    var isHome = !!document.querySelector('.VPHome');

    if (!sidebar || isHome) {
      activeItem = null;
      if (resizer) { resizer.remove(); resizer = null; }
      if (tab) { tab.remove(); tab = null; }
      return;
    }

    revealCurrent(sidebar);
    if (!resizer) {
      resizer = document.createElement('div');
      resizer.id = 'ascend-sb-resizer';
      document.body.appendChild(resizer);
      attachDrag(resizer);
    }
    if (!tab) {
      tab = document.createElement('button');
      tab.type = 'button';
      tab.id = 'ascend-sb-tab';
      tab.setAttribute('aria-controls', 'VPSidebarNav');
      tab.setAttribute('aria-expanded', String(!collapsed));
      tab.title = '收起/展开目录';
      tab.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"' +
        ' stroke="currentColor" stroke-width="2.5" stroke-linecap="round"' +
        ' stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
      document.body.appendChild(tab);
      tab.addEventListener('click', function () { setCollapsed(!collapsed, true); });
      tab.classList.toggle('collapsed', collapsed);
    }
  }

  document.addEventListener('mouseover', showFullTitle);
  document.addEventListener('focusin', showFullTitle);
  [0, 100, 300, 600, 1000, 1500, 2000].forEach(function (ms) {
    setTimeout(build, ms);
  });

  var raf = null;
  var mo = new MutationObserver(function () {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = null; build(); });
  });
  mo.observe(document.body, { childList: true, subtree: true });
})();

/* ── Back to top FAB ── */
(function () {
  var btn = null;

  function build() {
    if (btn) return;
    btn = document.createElement('div');
    btn.id = 'ascend-back-top';
    btn.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"' +
      ' stroke="currentColor" stroke-width="2" stroke-linecap="round"' +
      ' stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/>' +
      '<polyline points="5 12 12 5 19 12"/></svg><span>返回顶部</span>';
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.body.appendChild(btn);
  }

  function onScroll() {
    if (!btn) return;
    btn.classList.toggle('show', window.scrollY > 300);
  }

  build();
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  [0, 300, 800].forEach(function (ms) {
    setTimeout(function () { build(); onScroll(); }, ms);
  });
})();

/* ── Breadcrumb above H1 banner ── */
(function () {
  var HOME_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"' +
    ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round"' +
    ' stroke-linejoin="round"><path d="M3 9.5 12 3l9 6.5"/>' +
    '<path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/></svg>';
  var SEP_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"' +
    ' stroke="currentColor" stroke-width="2" stroke-linecap="round"' +
    ' stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';

  function trail() {
    var homeHref = (location.pathname === '/ascend-doc' || location.pathname.indexOf('/ascend-doc/') === 0)
      ? '/ascend-doc/'
      : '/';
    var items = [{ text: '__home__', href: homeHref }, { text: 'CANN社区版', href: homeHref }];
    var navActive = document.querySelector('.VPNavBarMenu .VPNavBarMenuLink.active');
    if (navActive) {
      items.push({ text: navActive.textContent.trim(), href: navActive.getAttribute('href') });
    }
    var nodes = document.querySelectorAll(
      '.VPSidebar .VPSidebarItem.has-active, .VPSidebar .VPSidebarItem.is-active');
    nodes.forEach(function (node) {
      var item = node.querySelector(':scope > .item');
      if (!item) return;
      var textEl = item.querySelector('.text');
      var link = item.querySelector('a.link');
      var t = textEl ? textEl.textContent.trim() : '';
      if (t) items.push({ text: t, href: link ? link.getAttribute('href') : null });
    });
    return items;
  }

  // 面包屑挂在 body（Vue 不会清空 body 直接子节点），绝对定位浮在 banner 上方
  var el = null;

  function fill(items) {
    el.innerHTML = '';
    items.forEach(function (it, i) {
      var isLast = i === items.length - 1;
      if (i > 0) {
        var sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.innerHTML = SEP_SVG;
        el.appendChild(sep);
      }
      var c;
      if (it.href && !isLast) {
        c = document.createElement('a');
        c.href = it.href;
      } else {
        c = document.createElement('span');
      }
      c.className = 'crumb' + (isLast ? ' current' : '');
      if (it.text === '__home__') {
        c.classList.add('crumb-home');
        c.innerHTML = HOME_SVG;
        c.setAttribute('aria-label', '首页');
      } else {
        c.textContent = it.text;
        c.title = it.text;
      }
      el.appendChild(c);
    });
  }

  function position(h1) {
    // 与 H1 底色卡片（banner）左对齐：banner 即 h1 元素（含负边距外扩），用它的 rect
    var hr = h1.getBoundingClientRect();
    var sx = window.scrollX || window.pageXOffset || 0;
    var sy = window.scrollY || window.pageYOffset || 0;
    el.style.left = (hr.left + sx) + 'px';
    el.style.maxWidth = hr.width + 'px';
    el.style.top = (hr.top + sy - el.offsetHeight - 8) + 'px';
  }

  // 侧栏拖拽、折叠只改变内容区宽度，不触发 window.resize。
  var layout = null;
  var layoutObserver = new ResizeObserver(function () {
    var h1 = layout && layout.querySelector('.vp-doc h1');
    if (el && h1) position(h1);
  });

  function build() {
    var doc = document.querySelector('.vp-doc');
    var h1 = doc && doc.querySelector('h1');
    var nextLayout = h1 && doc.closest('.VPDoc');
    if (layout !== nextLayout) {
      layoutObserver.disconnect();
      layout = nextLayout;
      if (layout) layoutObserver.observe(layout);
    }
    var isHome = !!document.querySelector('.VPHome');
    if (!doc || !h1 || isHome) {
      if (el) el.style.display = 'none';
      if (doc) doc.classList.remove('ascend-has-crumb');
      return;
    }
    doc.classList.add('ascend-has-crumb');
    var items = trail();
    var key = items.map(function (i) { return i.text; }).join('>');
    if (!el) {
      el = document.createElement('nav');
      el.className = 'ascend-breadcrumb';
      el.setAttribute('aria-label', 'breadcrumb');
      document.body.appendChild(el);
    }
    if (el.getAttribute('data-key') !== key) {
      el.setAttribute('data-key', key);
      fill(items);
    }
    el.style.display = 'flex';
    position(h1);
  }

  [0, 100, 300, 600, 1000, 1500, 2200].forEach(function (ms) {
    setTimeout(build, ms);
  });
  window.addEventListener('resize', build);
  var raf = null;
  var mo = new MutationObserver(function () {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = null; build(); });
  });
  mo.observe(document.body, { childList: true, subtree: true });
})();


/* ── CANN Home (配置驱动 3 列卡片首页：Hero 检索 + 白卡文档入口) ── */
(function () {
  var BASE = (location.pathname === '/ascend-doc' || location.pathname.indexOf('/ascend-doc/') === 0)
    ? '/ascend-doc'
    : '';
  var FALLBACK_CONFIG = {
  "hero": {
    "title": "CANN 开源文档",
    "subtitle": "CANN开源文档中心，汇聚编程指南、API参考、通信库等各类技术文档，为开发者提供一站式参考。",
    "noticeHtml": "本站内容基于<a href=\"https://gitee.com/ascend/CANN\" target=\"_blank\" rel=\"noopener\">CANN开源社区</a>master分支的文档自动编译生成，属于持续开发版本，可能存在缺陷，仅供预览与参考。如需稳定发布文档，请查阅<a href=\"https://support.huawei.com/enterprise/zh/cann\" target=\"_blank\" rel=\"noopener\">昇腾社区-CANN产品文档</a>。",
    "searchPlaceholder": "按下 / 快速定位文档模块或接口（如：Ascend C、PyPTO、HCCL...）"
  },
  "quickTags": [
    {
      "label": "Ascend C",
      "query": "Ascend C"
    },
    {
      "label": "PyPTO",
      "query": "PyPTO"
    },
    {
      "label": "HCCL通信",
      "query": "HCCL"
    },
    {
      "label": "性能调优",
      "query": "调优"
    },
    {
      "label": "故障处理",
      "query": "故障"
    }
  ],
  "categories": [
    {
      "id": "ops",
      "title": "算子库",
      "tier": "standard",
      "icon": "cube",
      "accent": "indigo",
      "items": [
        {
          "title": "算子库API",
          "href": "#ops-api",
          "keywords": "算子库 算子库API"
        }
      ]
    },
    {
      "id": "comm",
      "title": "通信库",
      "tier": "standard",
      "icon": "wifi",
      "accent": "sky",
      "items": [
        {
          "title": "HCCL集合通信库",
          "href": "/api/SIMD-API/高阶API/HCCL通信类/HCCL通信类.html",
          "keywords": "HCCL 通信库 HCCL集合通信库"
        },
        {
          "title": "HIXL单边通信库",
          "href": "#hixl",
          "keywords": "HIXL 通信库 HIXL单边通信库"
        },
        {
          "title": "通信算子开发",
          "href": "#comm-op",
          "keywords": "通信算子 通信算子开发"
        }
      ]
    },
    {
      "id": "graph",
      "title": "图引擎",
      "tier": "standard",
      "icon": "network",
      "accent": "purple",
      "items": [
        {
          "title": "图开发",
          "href": "#graph-dev",
          "keywords": "图开发 图开发"
        },
        {
          "title": "GE图引擎API",
          "href": "#ge",
          "keywords": "GE 图引擎 GE图引擎API"
        },
        {
          "title": "LLM DataDist开发",
          "href": "#llm-datadist",
          "keywords": "LLM DataDist LLM DataDist开发"
        },
        {
          "title": "DataFlow开发",
          "href": "#dataflow",
          "keywords": "DataFlow DataFlow开发"
        }
      ]
    },
    {
      "id": "programming",
      "title": "算子编程",
      "tier": "standard",
      "icon": "code",
      "accent": "blue",
      "items": [
        {
          "title": "Ascend C算子开发（计算类）",
          "href": "/guide/入门教程/Ascend-C概述与学习路径.html",
          "keywords": "Ascend C 算子开发 计算类 Ascend C算子开发（计算类）",
          "group": "ascend"
        },
        {
          "title": "Ascend C API（计算类）",
          "href": "/api/Ascend-C-API列表.html",
          "keywords": "Ascend C API 计算类 Ascend C API（计算类）",
          "group": "ascend"
        },
        {
          "title": "Ascend C算子开发（通算融合类）",
          "href": "/guide/算子实践参考/SIMD算子实现/融合算子编程/通算融合/基础知识.html",
          "keywords": "Ascend C 通算融合 Ascend C算子开发（通算融合类）",
          "group": "ascend"
        },
        {
          "title": "Ascend C API（通算融合类）",
          "href": "#api-fusion",
          "keywords": "Ascend C API 通算融合 Ascend C API（通算融合类）",
          "group": "ascend"
        },
        {
          "title": "CANNBot-DSL算子开发",
          "href": "#cannbot-dsl",
          "keywords": "CANNBot DSL 算子开发 CANNBot-DSL算子开发",
          "group": "cannbot"
        },
        {
          "title": "CANNBot-DSL API",
          "href": "#cannbot-dsl-api",
          "keywords": "CANNBot DSL API CANNBot-DSL API",
          "group": "cannbot"
        },
        {
          "title": "PyPTO算子开发",
          "href": "#pypto",
          "keywords": "PyPTO 算子开发 PyPTO算子开发",
          "group": "pypto"
        },
        {
          "title": "PyPTO API",
          "href": "#pypto-api",
          "keywords": "PyPTO API PyPTO API",
          "group": "pypto"
        },
        {
          "title": "PTO虚拟指令集",
          "href": "#pto",
          "keywords": "PTO 虚拟指令集 PTO虚拟指令集",
          "group": "pypto"
        }
      ],
      "important": true,
      "groups": [
        {
          "id": "ascend",
          "title": "Ascend C"
        },
        {
          "id": "cannbot",
          "title": "CANNBot-DSL"
        },
        {
          "id": "pypto",
          "title": "PyPTO"
        }
      ]
    },
    {
      "id": "runtime",
      "title": "运行时",
      "tier": "standard",
      "icon": "pulse",
      "accent": "emerald",
      "items": [
        {
          "title": "应用开发",
          "href": "#app-dev",
          "keywords": "应用开发 应用开发"
        },
        {
          "title": "Runtime运行时API",
          "href": "#runtime-api",
          "keywords": "Runtime 运行时 API Runtime运行时API"
        }
      ],
      "important": true,
      "itemColumns": 2
    },
    {
      "id": "tools",
      "title": "调试与分析工具",
      "tier": "standard",
      "icon": "tool",
      "accent": "amber",
      "items": [
        {
          "title": "算子编译工具",
          "href": "#op-compile",
          "keywords": "算子编译工具 算子编译工具"
        },
        {
          "title": "性能调优工具",
          "href": "/guide/编程指南/调试调优/性能调优.html",
          "keywords": "性能调优工具 性能调优工具"
        },
        {
          "title": "ATC离线模型编译工具",
          "href": "#atc",
          "keywords": "ATC 离线模型编译 ATC离线模型编译工具"
        },
        {
          "title": "HCCL性能测试工具",
          "href": "#hccl-perf",
          "keywords": "HCCL 性能测试 HCCL性能测试工具"
        }
      ]
    },
    {
      "id": "reference",
      "title": "参考",
      "tier": "standard",
      "icon": "doc",
      "accent": "slate",
      "items": [
        {
          "title": "故障处理",
          "href": "#troubleshooting",
          "keywords": "故障处理 故障处理"
        },
        {
          "title": "日志参考",
          "href": "#log-ref",
          "keywords": "日志参考 日志参考"
        },
        {
          "title": "环境变量参考",
          "href": "#env-ref",
          "keywords": "环境变量参考 环境变量参考"
        },
        {
          "title": "图融合和UB融合规则参考",
          "href": "#fusion-ref",
          "keywords": "图融合 UB融合 图融合和UB融合规则参考"
        },
        {
          "title": "基础数据结构和接口",
          "href": "/api/SIMD-API/基础数据结构/Layout/Layout简介.html",
          "keywords": "基础数据结构 Layout 基础数据结构和接口"
        }
      ]
    }
  ]
};

  var cachedConfig = null;
  var loadingConfig = false;

  function withBase(href) {
    if (!href || href.charAt(0) === '#' || /^[a-z]+:/i.test(href)) return href;
    if (BASE && href.indexOf(BASE + '/') === 0) return href;
    return BASE + (href.charAt(0) === '/' ? href : '/' + href);
  }

  var ICON_MAP = {
    code: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
    network: '<path d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/>',
    pulse: '<path d="M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/>',
    database: '<path d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4"/>',
    wifi: '<path d="M5 12.55a10 10 0 0 1 14 0"/><path d="M8.5 16.03a5.5 5.5 0 0 1 7 0"/><path d="M12 19.5h.01"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    tool: '<path d="M4 7h9M18 7h2M4 17h3M12 17h8"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    grid: '<path d="M4 6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6zM14 6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V6zM4 16a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2zM14 16a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2z"/>',
    book: '<path d="M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5s3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18s-3.33.48-4.5 1.25"/>',
    cube: '<path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>'
  };

  var ACCENT = {
    blue:    { softBg: '#DDF2FB', softFg: '#2EA7DE' },
    indigo:  { softBg: '#ECE9FE', softFg: '#8B5CF6' },
    sky:     { softBg: '#DCEBFE', softFg: '#2563EB' },
    emerald: { softBg: '#D6F5E7', softFg: '#10B981' },
    purple:  { softBg: '#F3E8FF', softFg: '#9333EA' },
    amber:   { softBg: '#FEF0DC', softFg: '#F59E0B' },
    rose:    { softBg: '#FCE4F1', softFg: '#EC4899' },
    slate:   { softBg: '#F1F3F5', softFg: '#6B7280' }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function svgIcon(name) {
    return '<svg fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">' + (ICON_MAP[name] || ICON_MAP.cube) + '</svg>';
  }

  function renderTile(it, fallbackAccent, isExtra) {
    var tagAcc = ACCENT[it.tagAccent] || fallbackAccent;
    var tag = it.tag
      ? '<span class="abh-tile-tag" style="color:' + tagAcc.softFg + '">' + esc(it.tag) + '</span>'
      : '';
    var kw = ((it.keywords || '') + ' ' + (it.title || '')).toLowerCase();
    return '<a class="abh-tile' + (it.tag ? ' has-tag' : '') + (isExtra ? ' abh-extra abh-hidden' : '') + '" href="' + esc(withBase(it.href || '#')) + '" data-kw="' + esc(kw) + '">' +
      tag +
      '<span class="abh-tile-title">' + esc(it.title) + '</span>' +
    '</a>';
  }

  function renderCard(cat) {
    var acc = ACCENT[cat.accent] || ACCENT.slate;
    var items = cat.items || [];
    var isImportant = cat.important === true;
    var limit = isImportant ? Infinity : (cat.collapse === false ? Infinity : (cat.tier === 'standard' ? 5 : Infinity));
    var overflow = items.length > limit;
    var right = cat.badge
      ? '<span class="abh-badge">' + esc(cat.badge) + '</span>'
      : (cat.showCount ? '<span class="abh-badge">' + items.length + ' Modules</span>' : '');
    var flow = (cat.flowSteps && cat.flowSteps.length >= 2)
      ? '<div class="abh-flow">' + cat.flowSteps.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('<span class="abh-flow-arrow"><svg width="34" height="8" viewBox="0 0 34 8" fill="none" aria-hidden="true"><path d="M0 4h30M27 1l4 3-4 3" stroke="currentColor" stroke-width="1"/></svg></span>') + '</div>'
      : '';
    var itemsHtml;
    if (isImportant && cat.groups && cat.groups.length) {
      itemsHtml = '<div class="abh-subgrid cols-' + cat.groups.length + '">' + cat.groups.map(function (g) {
        var gItems = items.filter(function (it) { return it.group === g.id; });
        return '<div class="abh-group-col" data-group="' + esc(g.id) + '">' + gItems.map(function (it) {
          return renderTile(it, acc, false);
        }).join('') + '</div>';
      }).join('') + '</div>';
    } else {
      var itemCols = cat.itemColumns || (isImportant ? 3 : (cat.tier === 'strip' ? 5 : (cat.tier === 'featured' ? 2 : 1)));
      itemsHtml = '<div class="abh-subgrid cols-' + itemCols + '">' + items.map(function (it, idx) { return renderTile(it, acc, overflow && idx >= limit); }).join('') + '</div>';
    }
    return '<section class="abh-card' + (isImportant ? ' abh-card-important' : '') + '" id="cat-' + esc(cat.id) + '" data-cat="' + esc(cat.id) + '">' +
      '<div class="abh-card-head">' +
        '<div class="abh-card-title-wrap">' +
          '<span class="abh-icon-box" style="background:' + acc.softBg + ';color:' + acc.softFg + '">' + svgIcon(cat.icon) + '</span>' +
          '<h2 class="abh-card-title">' + esc(cat.title) + '</h2>' +
        '</div>' +
        right +
      '</div>' +
      flow +
      itemsHtml +
      (overflow ? '<button type="button" class="abh-expand-btn" data-total="' + items.length + '">展开全部（共 ' + items.length + ' 项）</button>' : '') +
    '</section>';
  }

  function buildStandardSlots(categories, allowPair) {
    var slots = [];
    for (var i = 0; i < categories.length; i++) {
      var cur = categories[i];
      var next = categories[i + 1];
      var curLen = (cur.items || []).length;
      var nextLen = next ? (next.items || []).length : Infinity;
      var isVerySparsePair = allowPair !== false && categories.length % 3 !== 0 && next && (
        (Math.min(curLen, nextLen) === 1 && (curLen + nextLen) <= 4) ||
        (curLen <= 2 && nextLen <= 2)
      );
      if (isVerySparsePair) {
        slots.push({ type: 'pair', items: [cur, next] });
        i++;
      } else {
        slots.push({ type: 'single', items: [cur] });
      }
    }
    return slots;
  }

  function renderStandardRun(run, config) {
    if (!run.length) return '';
    var slots = buildStandardSlots(run, config.pairSparse !== false);
    var n = slots.length;
    return '<div class="abh-grid-standard">' + slots.map(function (slot, idx) {
      var sp = 'abh-span-2';
      if (n === 1) sp = 'abh-span-6';
      else if (n % 3 === 2 && idx >= n - 2) sp = 'abh-span-3';
      else if (n % 3 === 1 && idx >= n - 4) sp = 'abh-span-3';
      return '<div class="abh-slot ' + sp + '">' + slot.items.map(function (c) {
        return renderCard(c);
      }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function scrollToCategoryHash() {
    // Called on hash changes and after each home render, including async data.
    // A single scroll lets the user immediately move away from the category.
    if (!location.hash.startsWith('#cat-')) return;
    var el = document.getElementById(location.hash.slice(1));
    if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
  window.addEventListener('hashchange', function () {
    setTimeout(scrollToCategoryHash, 60);
  });

  function renderBentoRoot(config) {
    var vpHome = document.querySelector('.VPHome');
    if (!vpHome || document.getElementById('ascend-bento-root')) return;

    var hero = config.hero || {};
    var cats = config.categories || [];
    var catMap = {};
    cats.forEach(function (c) { catMap[c.id] = c; });

    var layoutHtml = '';
    var ci = 0;
    while (ci < cats.length) {
      var cat = cats[ci];
      if (cat.important === true) {
        layoutHtml += '<div class="abh-grid-important">' + renderCard(cat) + '</div>';
        ci++;
        continue;
      }
      if (cat.tier === 'featured') {
        var featuredRun = [];
        while (ci < cats.length && cats[ci].important !== true && cats[ci].tier === 'featured') {
          featuredRun.push(cats[ci]); ci++;
        }
        layoutHtml += '<div class="abh-grid-featured' + (featuredRun.length > 1 ? ' cols-2' : '') + '">' +
          featuredRun.map(function (c) { return renderCard(c); }).join('') + '</div>';
        continue;
      }
      if (cat.tier === 'strip') {
        var stripRun = [];
        while (ci < cats.length && cats[ci].important !== true && cats[ci].tier === 'strip') {
          stripRun.push(cats[ci]); ci++;
        }
        layoutHtml += '<div class="abh-grid-strip">' + stripRun.map(function (c) { return renderCard(c); }).join('') + '</div>';
        continue;
      }
      var standardRun = [];
      while (ci < cats.length && cats[ci].important !== true && cats[ci].tier !== 'featured' && cats[ci].tier !== 'strip') {
        standardRun.push(cats[ci]); ci++;
      }
      layoutHtml += renderStandardRun(standardRun, config);
    }

    var root = document.createElement('div');
    root.id = 'ascend-bento-root';
    root.innerHTML =
      '<section class="abh-hero">' +
        '<div class="abh-container"><div class="abh-hero-inner">' +
          '<h1 class="abh-hero-title">' +
            '<img class="abh-hero-logo" src="' + BASE + '/CANNlogo.png" alt="CANN" />' +
            '<span class="abh-hero-brand">CANN</span>' +
            '<span>' + esc((hero.title || 'CANN 开源文档').replace(/^CANN\s*/, '') || '开源文档') + '</span>' +
          '</h1>' +
          '<p class="abh-hero-sub">' + esc(hero.subtitle || '') + '</p>' +
          '<p class="abh-notice"><svg fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" viewBox="0 0 24 24"><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg><span>' + (hero.noticeHtml || esc(hero.notice || '')) + '</span></p>' +
        '</div></div>' +
      '</section>' +
      '<div class="abh-container">' +
        '<div class="abh-main">' +
          '<div class="abh-rows">' + layoutHtml + '</div>' +
          '<div id="abh-empty" class="abh-empty abh-hidden">未找到与 “<b></b>” 匹配的文档模块 <button type="button" id="abh-empty-reset">重置筛选</button></div>' +
        '</div>' +
      '</div>';

    vpHome.classList.add('abh-replaced');
    vpHome.parentNode.insertBefore(root, vpHome.nextSibling);
    setTimeout(scrollToCategoryHash, 60);

    var input = root.querySelector('#abh-search-input');
    var empty = root.querySelector('#abh-empty');

    function applyFilter(raw) {
      var q = String(raw || '').trim().toLowerCase();
      var any = false;
      root.querySelectorAll('.abh-card').forEach(function (card) {
        var hits = 0;
        var expandBtn = card.querySelector('.abh-expand-btn');
        var expanded = !!(expandBtn && expandBtn.getAttribute('data-expanded') === '1');
        card.querySelectorAll('.abh-tile').forEach(function (tile) {
          var match = !q || (tile.getAttribute('data-kw') || '').indexOf(q) >= 0;
          var isExtra = tile.classList.contains('abh-extra');
          var show = q ? match : (!isExtra || expanded);
          tile.classList.toggle('abh-hidden', !show);
          if (match) hits++;
        });
        card.classList.toggle('abh-hidden', !!q && hits === 0);
        if (hits) any = true;
      });
      root.querySelectorAll('.abh-group-col').forEach(function (col) {
        var has = Array.prototype.some.call(col.querySelectorAll('.abh-tile'), function (t) {
          return !t.classList.contains('abh-hidden');
        });
        col.classList.toggle('abh-hidden', !!q && !has);
      });
      root.querySelectorAll('.abh-slot').forEach(function (slot) {
        var has = Array.prototype.some.call(slot.querySelectorAll('.abh-card'), function (c) {
          return !c.classList.contains('abh-hidden');
        });
        slot.classList.toggle('abh-hidden', !!q && !has);
      });
      root.querySelectorAll('.abh-grid-featured, .abh-grid-standard, .abh-grid-strip').forEach(function (grid) {
        var has = Array.prototype.some.call(grid.querySelectorAll('.abh-card'), function (c) {
          return !c.classList.contains('abh-hidden');
        });
        grid.classList.toggle('abh-hidden', !!q && !has);
      });
      if (q) empty.querySelector('b').textContent = raw.trim();
      empty.classList.toggle('abh-hidden', !q || any);
    }

    if (input) {
      input.addEventListener('input', function () { applyFilter(input.value); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; applyFilter(''); input.blur(); }
      });
    }
    root.querySelectorAll('.abh-quick-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = btn.getAttribute('data-query') || btn.textContent;
        if (input) { input.value = q; applyFilter(q); input.focus(); }
      });
    });
    root.querySelectorAll('.abh-expand-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var card = btn.closest('.abh-card');
        var expanded = btn.getAttribute('data-expanded') === '1';
        if (card) {
          card.querySelectorAll('.abh-tile.abh-extra').forEach(function (tile) {
            tile.classList.toggle('abh-hidden', expanded);
          });
        }
        btn.setAttribute('data-expanded', expanded ? '0' : '1');
        btn.textContent = expanded ? ('展开全部（共 ' + btn.getAttribute('data-total') + ' 项）') : '收起部分';
      });
    });
    var reset = root.querySelector('#abh-empty-reset');
    if (reset) reset.addEventListener('click', function () {
      if (input) { input.value = ''; input.focus(); }
      applyFilter('');
    });
  }

  function ensureHomeBento() {
    var vpHome = document.querySelector('.VPHome');
    var existing = document.getElementById('ascend-bento-root');
    if (!vpHome) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) renderBentoRoot(cachedConfig || FALLBACK_CONFIG);
    if (cachedConfig || loadingConfig) return;
    loadingConfig = true;
    fetch(withBase('/docs-config.json'), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        loadingConfig = false;
        if (cfg && Array.isArray(cfg.categories)) {
          cachedConfig = cfg;
          var cur = document.getElementById('ascend-bento-root');
          if (cur && document.querySelector('.VPHome')) {
            cur.remove();
            renderBentoRoot(cfg);
          }
        }
      })
      .catch(function () { loadingConfig = false; });
  }

  function startObserver() {
    requestAnimationFrame(ensureHomeBento);
    var raf = null;
    var mo = new MutationObserver(function () {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = null; ensureHomeBento(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
