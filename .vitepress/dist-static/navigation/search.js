/* Shared by Learning Hub, Ascend C and Docs. Each site supplies its own results. */
(() => {
  'use strict';
  const svg = path => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  const lens = svg('<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>');
  const keycap = path => '<kbd>' + svg('<path d="' + path + '"/>') + '</kbd>';
  const keyHints = keycap('M12 20V4m-7 7 7-7 7 7') + keycap('M12 4v16m-7-7 7 7 7-7') +
    '选择' + keycap('M20 5v9H4m6-6-6 6 6 6') + '打开';
  const icons = {
    code: svg('<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>'),
    book: svg('<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>'),
    grid: svg('<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>')
  };
  function node(tag, name, text) {
    const el = document.createElement(tag);
    el.className = name;
    if (text) el.textContent = text;
    return el;
  }
  function button(name, text, action) {
    const el = node('button', name, text);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  function highlight(name, value, query) {
    const el = node('span', name);
    if (!query) {
      el.textContent = value;
      return el;
    }
    const words = query.split(/\s+/).sort((a, b) => b.length - a.length);
    const pattern = new RegExp('(' + words.map(w => w.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('|') + ')', 'ig');
    value.split(pattern).forEach((part, i) => el.append(i % 2 ? node('mark', '', part) : part));
    return el;
  }

  window.createCannSearch = function (options) {
    const key = 'cann.search.' + options.site;
    const pageSize = 24;
    const dialog = node('dialog', 'cann-search');
    dialog.setAttribute('aria-label', options.placeholder);
    dialog.innerHTML =
      '<div class="cs-field">' + lens +
      '<input type="search" autofocus autocomplete="off" maxlength="120" spellcheck="false" role="combobox" aria-controls="cs-options" aria-expanded="false" aria-autocomplete="list">' +
      '<button type="button" class="cs-clear" aria-label="清空搜索" hidden>' + svg('<path d="m6 6 12 12M6 18 18 6"/>') + '</button>' +
      '<button type="button" class="cs-close" aria-label="关闭搜索"><kbd>Esc</kbd><span>取消</span></button></div>' +
      '<div class="cs-scroll"><div class="cs-suggestions"></div>' +
      '<div class="cs-heading"><span id="cs-status" role="status"></span>' +
      '<span class="cs-keys" aria-hidden="true">' + keyHints + '</span></div>' +
      '<div id="cs-options" role="listbox" aria-labelledby="cs-status"></div>' +
      '<button type="button" class="cs-more" hidden>显示更多结果</button></div>';
    document.body.append(dialog);
    const $ = selector => dialog.querySelector(selector);
    const input = $('input'), scroll = $('.cs-scroll'), suggestions = $('.cs-suggestions');
    const list = $('#cs-options'), status = $('#cs-status'), more = $('.cs-more'), clear = $('.cs-clear');
    input.placeholder = options.placeholder;
    input.setAttribute('aria-label', options.placeholder);
    let selected = -1, request = 0, timer, pending = false, composing = false;

    function recent() {
      try {
        return JSON.parse(localStorage.getItem(key) || '[]').filter(s => typeof s === 'string' && s.length <= 120).slice(0, 5);
      } catch { return []; }
    }
    function save(query) {
      try {
        if (!query) return localStorage.removeItem(key);
        const history = recent().filter(word => word.toLowerCase() !== query.toLowerCase());
        localStorage.setItem(key, JSON.stringify([query, ...history].slice(0, 5)));
      } catch { /* Search also works without browser storage. */ }
    }
    function fill(value) {
      input.value = value;
      input.focus({preventScroll: true});
      refresh();
    }
    function chips(label, words, history = false) {
      if (!words.length) return;
      const heading = node('div', 'cs-heading', label);
      if (history) heading.append(button('cs-forget', '清空记录', () => { save(''); fill(''); }));
      const group = node('div', 'cs-chips');
      for (const word of words) group.append(button('cs-chip', word, () => fill(word)));
      suggestions.append(heading, group);
    }
    function select(index, reveal = false) {
      const previous = list.children[selected], row = list.children[index];
      if (previous) previous.setAttribute('aria-selected', 'false');
      selected = row ? index : -1;
      if (!row) return input.removeAttribute('aria-activedescendant');
      row.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', row.id);
      if (reveal) row.scrollIntoView({block: 'nearest', behavior: 'instant'});
    }
    function append(item, query) {
      const index = list.childElementCount;
      const row = node(item.href ? 'a' : 'button', 'cs-row');
      row.id = 'cs-result-' + index;
      row.tabIndex = -1;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      if (item.href) row.href = item.href;
      if (item.color) row.style.setProperty('--cs-tint', item.color);
      const glyph = node('span', 'cs-icon');
      glyph.innerHTML = options.icon ? options.icon(item) : icons[item.icon] || icons.book;
      const text = node('span', 'cs-text');
      text.append(highlight('cs-title', item.title, query));
      if (item.desc) text.append(highlight('cs-desc', item.desc, query));
      const arrow = node('span', 'cs-arrow');
      arrow.innerHTML = svg(item.external ? '<path d="M6 18 18 6H7m11 0v11"/>' : '<path d="m9 6 6 6-6 6"/>');
      row.append(glyph, text);
      if (item.type) row.append(node('span', 'cs-type', item.type));
      row.append(arrow);
      if (item.external && !item.href) row.setAttribute('aria-label', item.title + '，在新标签页打开');
      row.onclick = () => {
        if (query) save(query);
        close();
        if (!item.href) options.activate(item);
      };
      row.onpointermove = e => {
        if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && selected !== index) select(index);
      };
      list.append(row);
    }
    function label(text, hasResults) {
      status.textContent = text;
      $('.cs-keys').hidden = !hasResults;
      input.setAttribute('aria-expanded', String(hasResults));
    }
    async function render(query, offset, id) {
      pending = true;
      more.disabled = true;
      try {
        const results = query ? await options.search(query, offset, pageSize) : options.shortcuts();
        if (id !== request) return;
        const total = results.total ?? results.length;
        const items = Array.isArray(results) ? results.slice(offset, offset + pageSize) : results.items;
        if (!total) {
          const empty = node('div', 'cs-empty', '没有找到相关内容，试试其他关键词');
          empty.setAttribute('role', 'status');
          suggestions.append(empty);
          chips('常用关键词', options.keywords);
          label('', false);
          return;
        }
        label(query ? '搜索结果 · ' + total : options.heading, true);
        for (const item of items) append(item, query);
        more.hidden = list.childElementCount >= total;
        select(query ? offset : -1, offset > 0);
      } catch (err) {
        if (id !== request) return;
        console.error('搜索加载失败', err);
        label('搜索暂时不可用', false);
        suggestions.append(button('cs-retry', '重新加载', () => fill(query)));
      } finally {
        if (id === request) {
          pending = false;
          more.disabled = false;
        }
      }
    }
    function refresh() {
      const id = ++request, query = input.value.trim();
      clearTimeout(timer);
      clear.hidden = !input.value;
      more.hidden = true;
      select(-1);
      list.replaceChildren();
      suggestions.replaceChildren();
      scroll.scrollTop = 0;
      if (!query) {
        chips('最近搜索', recent(), true);
        chips('常用关键词', options.keywords);
      }
      label('', false);
      if (query && options.delay) {
        timer = setTimeout(() => {
          label('正在搜索…', false);
          render(query, 0, id);
        }, options.delay);
      } else render(query, 0, id);
    }
    more.onclick = () => {
      input.focus({preventScroll: true});
      if (!pending) render(input.value.trim(), list.childElementCount, request);
    };
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; refresh(); });
    input.oninput = e => { if (!composing && !e.isComposing) refresh(); };
    input.onkeydown = e => {
      if (composing || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        // A native search input would otherwise consume Escape just to clear its value.
        e.preventDefault();
        close();
        return;
      }
      const count = list.childElementCount;
      if (!count) return;
      if (e.key === 'Enter' && selected >= 0) {
        e.preventDefault();
        list.children[selected].click();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const down = e.key === 'ArrowDown';
        if (down && selected === count - 1 && !more.hidden) return more.click();
        select(down ? (selected + 1) % count : selected <= 0 ? count - 1 : selected - 1, true);
      }
    };
    function fit() {
      const viewport = window.visualViewport;
      if (!dialog.open || !viewport || viewport.scale !== 1) return;
      dialog.style.setProperty('--cs-height', viewport.height + 'px');
      dialog.style.setProperty('--cs-top', viewport.offsetTop + 'px');
    }
    function open() {
      if (dialog.open) { input.focus(); input.select(); return; }
      if (options.beforeOpen?.() === false) return;
      dialog.showModal();
      fit();
      fill('');
    }
    function close() {
      if (!dialog.open) return;
      ++request;
      clearTimeout(timer);
      composing = false;
      dialog.close();
    }
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    window.addEventListener('popstate', close);
    window.addEventListener('pagehide', close);
    $('.cs-close').onclick = close;
    clear.onclick = () => fill('');
    dialog.oncancel = e => { e.preventDefault(); close(); };
    dialog.onclick = e => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
    };
    // Capture ahead of the native VitePress shortcut, including inside the dialog.
    window.addEventListener('keydown', e => {
      const combo = (e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k';
      const slash = e.key === '/' && !e.metaKey && !e.ctrlKey;
      if (e.altKey || (!combo && !slash)) return;
      e.stopImmediatePropagation();
      if (composing || e.isComposing || e.keyCode === 229 || (slash &&
          (e.target.isContentEditable || e.target.matches?.('input,textarea,select')))) return;
      e.preventDefault();
      open();
    }, true);
    return {open, close};
  };
  window.createCannSearch.lens = lens;
})();
