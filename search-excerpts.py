"""Prepare compact previews for VitePress's title-only storedFields. Run at deploy/preview time."""
from html import unescape
import json
from pathlib import Path
import re
import sys

assets = Path(__file__).resolve().parent / ".vitepress/dist-static/assets"
(index,) = (assets / "chunks").glob("@localSearchIndexroot.*.js")
previews = {}
for bundle in sorted(assets.glob("*.md.*.js")):
    if bundle.name.endswith(".lean.js"):
        continue
    source = bundle.read_text(encoding="utf-8")
    path = re.search(r'"relativePath":"((?:api|guide)/[^"]+)\.md"', source)
    if not path:
        continue
    # Take prose only. No execution of JS, no raw HTML or code in snippets.
    body = source[source.find('<h1 id='):]
    body = re.sub(r'<(table|pre)\b.*?</\1>', '', body, flags=re.S)
    for para in re.finditer(r'<p>(.*?)</p>', body, re.S):
        text = unescape(re.sub(r'<[^>]*>', '', para[1]))
        text = ' '.join(text.replace('\\n', ' ').split())
        if len(text) >= 10 and not text.startswith(('<', '图', '表', '参见')):
            previews['/' + path[1] + '.html'] = text[:100]
            break
json.dump({'index': index.name, 'previews': previews}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
