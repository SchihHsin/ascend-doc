"""Prepare compact previews for VitePress's title-only storedFields. Run at deploy/preview time."""
from html import unescape
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote

assets = Path(__file__).resolve().parent / ".vitepress/dist-static/assets"
(index,) = (assets / "chunks").glob("@localSearchIndexroot.*.js")
previews = {}
directories = {}
figures = {}
available = {p.name for p in (assets.parent / 'api' / 'figures').glob('*.png')}
# Reused illustrations have their own asset modules.
figure_chunks = {p.name: p.read_text(encoding='utf-8') for p in (assets / 'chunks').glob('*.js')
                 if not p.name.startswith(('framework.', '@localSearch', 'theme.', 'VPLocalSearch'))}


def plain(text):
    return unescape(re.sub(r'<[^>]*>', '', text)).replace('\\n', '\n').strip()


for bundle in sorted(assets.glob("*.md.*.js")):
    if bundle.name.endswith(".lean.js"):
        continue
    source = bundle.read_text(encoding="utf-8")
    path = re.search(r'"relativePath":"((?:api|guide)/[^"]+)\.md"', source)
    if not path:
        continue
    # Take prose only. No execution of JS, no raw HTML or code in snippets.
    body = source[source.find('<h1 id='):]
    key = '/' + path[1] + '.html'
    if key == '/guide/index.html':
        key = '/guide/'
    # The export keeps the original PNGs in api/figures, but page modules
    # reference hashed filenames in assets. Only expose files present here.
    imports = re.findall(r'from"\./chunks/([^"/]+)"', source)
    image_refs = source + ''.join(figure_chunks.get(module, '') for module in imports)
    for name in re.findall(r'/assets/([^/"\s]+?\.[\w-]{8}\.png)', image_refs):
        original = unquote(name.rsplit('.', 2)[0]) + '.png'
        if original in available:
            figures.setdefault(key, {})[name] = original
    if '<h2 ' not in body:
        children = re.findall(r'<strong><a href="(\./[^"]+\.html)">', body)
        if children:
            directories[key] = [unescape(href) for href in children]
    body = re.sub(r'<(table|pre)\b.*?</\1>', '', body, flags=re.S)
    for para in re.finditer(r'<p>(.*?)</p>', body, re.S):
        text = plain(para[1]).replace('<sup>2</sup>', '²').replace('<sup>3</sup>', '³')
        text = ' '.join(text.split())
        if len(text) >= 10 and not text.startswith(('<', '图', '表', '参见')):
            previews[key] = text[:120] + ('…' if len(text) > 120 else '')
            break
json.dump({'index': index.name, 'previews': previews, 'directories': directories, 'figures': figures}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
