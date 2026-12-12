#!/usr/bin/env python3
"""Download champion portraits and item icons from Riot Data Dragon into assets/ as 80x80 WebP.

Usage: python -I tools/update_assets.py <dd_version> [--all]
Fetches only images that are missing unless --all is given. The champion list comes from roster.js
and the item list from data/items.js + data/items_catalog.js (the `dd` icon ids), so run the data
updaters first. Needs Pillow and network access to ddragon.leagueoflegends.com.
"""
import io, re, sys, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
version = sys.argv[1] if len(sys.argv) > 1 else ''
if not re.fullmatch(r'\d+\.\d+\.\d+', version):
    raise SystemExit(__doc__)
refresh = '--all' in sys.argv

roster = (ROOT / 'roster.js').read_text(encoding='utf-8')
names = re.search(r'const rosterNames = `\n(.*?)\n`', roster, re.S).group(1).split('|')
exc = dict(re.findall(r'"([^"]+)":"([A-Za-z0-9]+)"', re.search(r'const ddExceptions=\{(.*?)\};', roster, re.S).group(1)))
exc.update(dict(re.findall(r"'([^']+)':'([A-Za-z0-9]+)'", re.search(r'const ddExceptions=\{(.*?)\};', roster, re.S).group(1))))
champs = sorted({exc.get(n, re.sub(r'[^a-zA-Z0-9]', '', n)) for n in names})
items = set()
for f in ('data/items.js', 'data/items_catalog.js'):
    t = (ROOT / f).read_text(encoding='utf-8')
    items |= set(re.findall(r'\bdd"?\s*:\s*(\d{4,6})', t))
    if f == 'data/items.js':  # I(id,name,cost,dd,kind,...)
        items |= set(re.findall(r"\bI\('[^']+',(?:'[^']*'|\"[^\"]*\"),\d+,(\d{4,6}),", t))

def fetch(url):
    with urllib.request.urlopen(url, timeout=30) as r:
        if r.status != 200:
            raise IOError('HTTP %s' % r.status)
        return r.read()

done = failed = 0
jobs = [('champion', c, 'https://ddragon.leagueoflegends.com/cdn/%s/img/champion/%s.png' % (version, c)) for c in champs]
jobs += [('item', i, 'https://ddragon.leagueoflegends.com/cdn/%s/img/item/%s.png' % (version, i)) for i in sorted(items)]
for kind, name, url in jobs:
    out = ROOT / 'assets' / kind / (name + '.webp')
    if out.exists() and not refresh:
        continue
    try:
        im = Image.open(io.BytesIO(fetch(url)))
        im.verify()
        im = Image.open(io.BytesIO(fetch(url))).convert('RGB').resize((80, 80), Image.LANCZOS)
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, 'WEBP', quality=82, method=6)
        done += 1
    except Exception as e:  # keep going; the UI falls back to monograms
        failed += 1
        print('FAILED %s %s: %s' % (kind, name, e))
print('Images: %d champions, %d items wanted; %d downloaded, %d failed.' % (len(champs), len(items), done, failed))
sys.exit(1 if failed else 0)
