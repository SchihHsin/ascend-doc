// VitePress indexes sections. Show the strongest matching section of each page once.
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/ascend\s*c\b/g, 'ascendc').replace(/\s+/g, ' ').trim();
let records, terms, previews, directories, figures;
async function load() {
  const response = await fetch('search-data.json' + location.search);
  if (!response.ok) throw new Error('Missing search metadata');
  const data = await response.json();
  const source = await import('../assets/chunks/' + data.index);
  const index = JSON.parse(source.default);
  if (index.fieldIds.text !== 2) throw new Error('Unsupported VitePress search format');
  previews = data.previews;
  directories = data.directories || {};
  figures = data.figures || {};
  terms = index.index;
  records = Object.entries(index.documentIds).map(([id, href]) => {
    const {title, titles} = index.storedFields[id];
    const path = href.split('#')[0];
    const parts = path.split('/').slice(2, -1);
    const api = path.startsWith('/api/');
    return {
      id, href, path, title, titles, api, key: normalize(title),
      parents: normalize(titles.join(' ')), folder: normalize(parts.join(' ')),
      type: parts[0]?.replaceAll('-', ' ') || (api ? 'API' : '开发指南')
    };
  });
}

function search(raw, categories) {
  const query = normalize(raw);
  const words = [...new Set(query.split(' '))];
  const matches = new Map();
  function add(path, score, item) {
    // Link-only document directories are useful for browsing, not reading search results.
    if (path.startsWith('/#cat-') || directories[path.split('#')[0]]) return;
    if (!matches.has(path) || matches.get(path).score < score) matches.set(path, {score, item});
  }
  for (const cat of categories) {
    const group = '/#cat-' + cat.id;
    const items = cat.items || [];
    const categoryMatch = words.every(w => normalize(cat.title).includes(w));
    const aliasMatch = items.some(i => words.every(w => normalize(i.title + ' ' + i.keywords).includes(w)) && !i.href?.startsWith('/'));
    if (categoryMatch || aliasMatch) {
      add(group, categoryMatch ? 200 : 40, {
        title: cat.title, href: group, type: '文档栏目', icon: 'grid',
        desc: items.map(i => i.title).join(' · ')
      });
    }
    for (const item of items) {
      // Placeholder hashes in the homepage config are not documentation routes.
      if (!/^\/(api|guide)\//.test(item.href)) continue;
      const context = normalize([cat.title, item.title, item.keywords].join(' '));
      if (!words.every(word => context.includes(word))) continue;
      add(item.href, normalize(item.title) === query ? 190 : 88, {
        href: item.href, title: item.title, type: cat.title, icon: 'book',
        desc: previews[item.href] || item.href.split('/').slice(2, -1).join(' · ')
      });
    }
  }

  // VitePress keeps some Chinese phrases as a single token. Match inside those
  // tokens as well as in the stored titles, paths and parent headings.
  const body = words.map(() => new Uint8Array(records.length));
  for (const [token, fields] of terms) {
    if (!fields[2]) continue;
    for (let i = 0; i < words.length; i++) {
      if (!token.includes(words[i])) continue;
      const weight = token === words[i] ? 8 : 4;
      for (const id in fields[2]) body[i][id] = Math.max(body[i][id], weight);
    }
  }
  for (const r of records) {
    let score = r.key === query ? 120 : r.key.startsWith(query) ? 50 : r.key.includes(query) ? 30 : 0;
    let matched = true;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const points = r.key.includes(w) ? 25 : r.parents.includes(w) ? 14 :
        body[i][r.id] || (r.folder.includes(w) ? 2 : 0);
      if (!points) { matched = false; break; }
      score += points;
    }
    if (!matched) continue;
    if (!r.titles.length) score += 3;
    const title = [...r.titles, r.title].join(' › ');
    const snippet = previews[r.path];
    const breadcrumb = r.path.split('/').slice(2, -1).join(' › ');
    add(r.path, score, {
      title, href: r.href, type: r.type, desc: snippet || breadcrumb,
      icon: r.api ? 'code' : 'book'
    });
  }
  const results = [...matches.values()];
  for (const entry of results) {
    const title = normalize(entry.item.title);
    entry.item.group = title === query ? 0 : title.includes(query) ? 1 : 2;
    // An overview whose title directly names the topic is a useful starting point
    // when the broader subject otherwise matches many specific interfaces.
    if (['使用说明', '简介', '概述', '介绍'].some(suffix => title === query + suffix)) entry.score += 80;
  }
  return results.sort((a, b) => a.item.group - b.item.group || b.score - a.score).map(result => result.item);
}

function preview(item) {
  const path = item.href.split('#')[0];
  const folders = path.split('/').slice(2, -1).map(part => part.replaceAll('-', ' ').replace(/^(Memory|Reg)(?=[一-龥])/, '$1 '));
  const context = folders.find(part => /^(Memory|Reg) /.test(part)) ||
    folders.filter(part => !item.title.includes(part)).at(-1);
  const summaries = {};
  for (const child of directories[path] || []) {
    const url = new URL(child, location.origin + path);
    summaries[child] = (previews[decodeURI(url.pathname)] || '').replace(/[，。]?计算公式如下[：:]?$/, '').trim();
  }
  const desc = item.desc.replace(/[，。]?计算公式如下[：:]?$/, '').trim();
  const icon = item.title === '性能调优' ? 'gauge' : item.title === 'HCCL 通信类' ? 'network' : item.icon;
  return {...item, icon, desc, context, breadcrumb: folders.join(' › '), summaries, figures: figures[path]};
}

let ready, lastQuery, results, lastCategories;
self.onmessage = async ({data}) => {
  const {id, query, categories, offset, limit, filter} = data;
  try {
    await (ready ||= load());
    if (lastQuery !== query || lastCategories !== categories.length) {
      results = search(query, categories);
      lastQuery = query;
      lastCategories = categories.length;
    }
    const list = filter ? results.filter(item => item.href.startsWith('/' + filter + '/')) : results;
    const items = list.slice(offset, offset + limit).map(preview);
    const spellings = !results.length && /^[a-z0-9_]{4,40}$/i.test(query)
      ? records.filter(r => !r.titles.length && !directories[r.path] && Math.abs(query.length - r.title.length) <= 1).map(r => r.title)
      : [];
    self.postMessage({id, total: list.length, items, hasOther: results.length > 0, spellings});
  } catch (error) {
    ready = null;
    self.postMessage({id, error: error.message});
  }
};
