"""Prepare compact previews for VitePress's title-only storedFields. Run at deploy/preview time."""
from html import unescape
import json
from pathlib import Path
import re
import sys

assets = Path(__file__).resolve().parent / ".vitepress/dist-static/assets"
(index,) = (assets / "chunks").glob("@localSearchIndexroot.*.js")
previews = {}
details = {}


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
    chapters = re.findall(r'<h2 id="([^"]+)"', body)[:10]
    signature = ''
    prototype = re.search(r'<h2 id="函数原型".*?(?=<h2 |$)', body, re.S)
    if prototype:
        for block in re.findall(r'<pre[^>]*>(.*?)</pre>', prototype[0], re.S):
            code = plain(block)
            if '(' in code and ')' in code:
                signature = code[:460] + ('…' if len(code) > 460 else '')
                break
    # Index pages usually point to subpages rather than headings of their own.
    children = []
    if not chapters:
        for href, label in re.findall(r'<strong><a href="(\./[^"]+\.html)">(.*?)</a>', body):
            if (assets.parent / key.lstrip('/')).parent.joinpath(unescape(href)).is_file():
                children.append([plain(label), unescape(href)])
            if len(children) == 8:
                break
    if chapters or signature or children:
        details[key] = [chapters, signature, children]
    body = re.sub(r'<(table|pre)\b.*?</\1>', '', body, flags=re.S)
    for para in re.finditer(r'<p>(.*?)</p>', body, re.S):
        text = unescape(re.sub(r'<[^>]*>', '', para[1]))
        text = ' '.join(text.replace('\\n', ' ').split())
        if len(text) >= 10 and not text.startswith(('<', '图', '表', '参见')):
            previews[key] = text[:120] + ('…' if len(text) > 120 else '')
            break
json.dump({'index': index.name, 'previews': previews, 'details': details}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
