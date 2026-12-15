"""Inline the exact production CSS/JS into the single-file standalone demo."""
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parent
html=(ROOT/'index.html').read_text()
html=html.replace('<link rel="stylesheet" href="style.css">','<style>\n'+(ROOT/'style.css').read_text()+'\n</style>')
for name in ['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','data/patch_notes.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','data/ability_cooldowns.js','data/ability_cc.js','data/ability_heals.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','search.js','data/champion_profiles.js','item_fit.js','data/champion_draft.js','data/meta_builds.js','data/runes_catalog.js','data/meta_prev.js','data/champion_keys.js','data/live_config.js','draft.js','smart_search.js','review.js','app.js','tour.js']:
    marker=f'<script src="{name}"></script>'
    assert marker in html,name
    src=(ROOT/name).read_text()
    assert '</script' not in src.lower(), f'Unexpected script termination in {name}'
    html=html.replace(marker, f'<script>\n{src}\n</script>')
# Inline the bundled artwork so the single file shows real portraits and icons offline.
import base64,json as _json
imgs={}
for kind in ['champion','item']:
    for f in sorted((ROOT/'assets'/kind).glob('*.webp')):
        imgs[f'{kind}/{f.stem}']='data:image/webp;base64,'+base64.b64encode(f.read_bytes()).decode()
html=html.replace('<script>\n'+(ROOT/'app.js').read_text(),'<script>window.LAB_IMAGES='+_json.dumps(imgs)+';</script>\n<script>\n'+(ROOT/'app.js').read_text(),1)
assert 'window.LAB_IMAGES' in html
for kind,name in [('champion','MasterYi'),('champion','Veigar')]:
    html=html.replace(f'src="assets/{kind}/{name}.webp"',f'src="{imgs[kind+"/"+name]}"')
assert not re.search(r'<script src=',html)
# Single-file and hosted builds have no sibling files: inline the favicon and drop the PWA manifest link.
icon='data:image/svg+xml;base64,'+base64.b64encode((ROOT/'icon.svg').read_bytes()).decode()
html=html.replace('<link rel="manifest" href="manifest.webmanifest">','').replace('href="icon.svg"',f'href="{icon}"')
assert 'icon.svg' not in html and 'manifest.webmanifest' not in html
(ROOT/'Standalone_Demo.html').write_text(html)
# Hosted variant: same page, artwork loaded from the assets/ folder instead of data URIs.
import sys
if '--site' in sys.argv:
    site=html.replace('<script>window.LAB_IMAGES='+_json.dumps(imgs)+';</script>\n','')
    for kind,name in [('champion','MasterYi'),('champion','Veigar')]:
        site=site.replace(imgs[kind+'/'+name],f'assets/{kind}/{name}.webp')
    assert 'data:image/webp' not in site
    out=Path(sys.argv[sys.argv.index('--site')+1]);out.write_text(site);print('Built hosted page',out)
print('Built standalone demo from exact current sources')
