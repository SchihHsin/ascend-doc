"""Prepare compact previews for VitePress's title-only storedFields. Run at deploy/preview time."""
from html import unescape
import json
from pathlib import Path
import re
import sys

assets = Path(__file__).resolve().parent / ".vitepress/dist-static/assets"
(index,) = (assets / "chunks").glob("@localSearchIndexroot.*.js")
previews = {}
directories = {}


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
    if '<h2 ' not in body:
        children = re.findall(r'<strong><a href="(\./[^"]+\.html)">', body)
        if children:
            directories[key] = [unescape(href) for href in children]
    body = re.sub(r'<(table|pre)\b.*?</\1>', '', body, flags=re.S)
    for para in re.finditer(r'<p>(.*?)</p>', body, re.S):
        text = plain(para[1]).replace('<sup>2</sup>', '²').replace('<sup>3</sup>', '³')
        text = ' '.join(text.replace('\\n', ' ').split())
        if len(text) >= 10 and not text.startswith(('<', '图', '表', '参见')):
            previews[key] = text[:120] + ('…' if len(text) > 120 else '')
            break
json.dump({'index': index.name, 'previews': previews, 'directories': directories}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
