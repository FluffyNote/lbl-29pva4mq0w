#!/usr/bin/env python3
"""Meta builds from Riot's official match data (Riot Games API, match-v5).

Samples ranked solo games of Challenger and Grandmaster players, keeps a running count per champion and
position for the current patch, and writes data/meta_builds.js: the items and boots each champion ends
games with most often, how many games that is, and the win rate. Counts restart when a new patch
arrives. Item order is not known from match results, so items are listed by how often they are built.

Needs a Riot API key in the RIOT_API_KEY environment variable (a free Personal API key from
developer.riotgames.com, saved as a repository secret). Without a key it changes nothing and exits.

Usage:
  python3 -I tools/update_meta.py                       # live: Riot API, then write the files
  python3 -I tools/update_meta.py --fixture DIR         # offline: DIR/items.json + DIR/matches/*.json (tests)
Environment: META_PLATFORMS (default "euw1,kr"), META_MAX_REQUESTS (default 450), META_OUT_DIR (default data).
A Personal API key allows 100 requests every 2 minutes, so the live run paces itself at one request
every 1.25 seconds and stops after META_MAX_REQUESTS (about 10 minutes).
"""
import json, os, sys, time, urllib.request, urllib.error, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get('META_OUT_DIR') or ROOT / 'data')
COUNTS = OUT / 'meta_counts.json'
BUILDS = OUT / 'meta_builds.js'
REGION = {'euw1': 'europe', 'eun1': 'europe', 'tr1': 'europe', 'ru': 'europe', 'kr': 'asia', 'jp1': 'asia',
          'na1': 'americas', 'br1': 'americas', 'la1': 'americas', 'la2': 'americas', 'oc1': 'sea', 'vn2': 'sea'}
POS = {'TOP': 'top', 'JUNGLE': 'jungle', 'MIDDLE': 'mid', 'BOTTOM': 'bot', 'UTILITY': 'support'}
MAX_SEEN = 20000
MIN_GAMES = 1  # every champion with games is written; the site decides how many games it trusts


def patch_of(game_version):
    parts = str(game_version or '').split('.')
    return '.'.join(parts[:2]) if len(parts) >= 2 and parts[0].isdigit() and parts[1].isdigit() else None


def item_kinds(items_json):
    """Split Data Dragon items into finished items and boots (tier 2 and up, upgrades folded to tier 2)."""
    data = items_json.get('data', {})
    finished, boots_base = set(), {}
    for iid, it in data.items():
        if not isinstance(it, dict):
            continue
        tags = set(it.get('tags') or [])
        gold = (it.get('gold') or {})
        maps = it.get('maps') or {}
        if maps and not maps.get('11', False):
            continue  # Summoner's Rift only
        frm = [str(x) for x in (it.get('from') or [])]
        if 'Boots' in tags and iid != '1001':
            # tier 2 boots come from 1001; upgrades come from a tier 2 boot
            if '1001' in frm:
                boots_base[iid] = iid
            continue
        if 'Consumable' in tags or 'Trinket' in tags or not gold.get('purchasable', True):
            continue
        if gold.get('total', 0) >= 2200 and not it.get('into'):
            finished.add(iid)
    for iid, it in data.items():  # tier 3 boots fold into the tier 2 they upgrade (Gunmetal Greaves has no Boots tag)
        if isinstance(it, dict) and iid not in boots_base:
            for f in it.get('from') or []:
                if str(f) in boots_base:
                    boots_base[iid] = str(f)
    finished -= set(boots_base)
    return finished, boots_base


def fold_boots(counts, boots_base):
    """Move boot upgrades counted as items by an older version of this script into the boots counts."""
    for poss in counts['champs'].values():
        for r in poss.values():
            for iid in [i for i in r['items'] if i in boots_base]:
                b = boots_base[iid]
                r['boots'][b] = r['boots'].get(b, 0) + r['items'].pop(iid)
                (r.get('order') or {}).pop(iid, None)


def empty_counts(patch):
    return {'patch': patch, 'seen': [], 'games': 0, 'champs': {}, 'platforms': [], 'updated': None}


def rune_page(perks):
    """'primaryStyle:perk,perk,perk,perk|subStyle:perk,perk|shard,shard,shard', or None."""
    try:
        styles = {st['description']: st for st in perks['styles']}
        pri, sub = styles['primaryStyle'], styles['subStyle']
        sp = perks['statPerks']
        a = [int(x['perk']) for x in pri['selections']]
        b = [int(x['perk']) for x in sub['selections']]
        if len(a) != 4 or len(b) != 2:
            return None
        return f"{int(pri['style'])}:{','.join(map(str, a))}|{int(sub['style'])}:{','.join(map(str, b))}|" \
               f"{int(sp['offense'])},{int(sp['flex'])},{int(sp['defense'])}"
    except (KeyError, TypeError, ValueError):
        return None


def buy_orders(timeline, finished):
    """participantId -> finished items in the order they were first bought (undone purchases removed)."""
    out = {}
    for frame in ((timeline or {}).get('info') or {}).get('frames') or []:
        for ev in frame.get('events') or []:
            pid, iid = ev.get('participantId'), str(ev.get('itemId') or ev.get('beforeId') or 0)
            if ev.get('type') == 'ITEM_PURCHASED' and iid in finished:
                lst = out.setdefault(pid, [])
                if iid not in lst:
                    lst.append(iid)
            elif ev.get('type') == 'ITEM_UNDO' and str(ev.get('beforeId') or 0) in finished:
                lst = out.get(pid) or []
                b = str(ev.get('beforeId'))
                if lst and lst[-1] == b:
                    lst.pop()
    return out


def add_match(counts, match, finished, boots_base, timeline=None):
    info = (match or {}).get('info') or {}
    meta = (match or {}).get('metadata') or {}
    mid = meta.get('matchId')
    if not mid or mid in counts['seen'] or info.get('queueId') != 420:
        return False
    patch = patch_of(info.get('gameVersion'))
    if patch != counts['patch']:
        return False
    if (info.get('gameDuration') or 0) < 15 * 60:  # remakes and early surrenders say little about builds
        return False
    counts['seen'].append(mid)
    counts['games'] += 1
    parts = info.get('participants') or []
    orders = buy_orders(timeline, finished) if timeline else {}
    for p in parts:
        champ, pos = p.get('championName'), POS.get(p.get('teamPosition'))
        if not champ or not pos:
            continue
        row = counts['champs'].setdefault(champ, {}).setdefault(pos, {'games': 0, 'wins': 0, 'items': {}, 'boots': {}})
        row['games'] += 1
        row['wins'] += 1 if p.get('win') else 0
        # Wins by game length: early (under 25 min), mid (25 to 32), late (over 32).
        mins = (info.get('gameDuration') or 0) / 60
        b = 'early' if mins < 25 else 'mid' if mins < 32 else 'late'
        ln = row.setdefault('len', {}).setdefault(b, [0, 0])
        ln[0] += 1
        ln[1] += 1 if p.get('win') else 0
        # Rune page: keystone and primary runes, secondary runes, stat shards.
        page = rune_page(p.get('perks'))
        if page:
            rr = row.setdefault('runes', {})
            rr[page] = rr.get(page, 0) + 1
        # Summoner spells, as a pair (the key each one is on doesn't matter).
        sp = sorted(x for x in (p.get('summoner1Id'), p.get('summoner2Id')) if x)
        if len(sp) == 2:
            ss = row.setdefault('spells', {})
            k = f'{sp[0]},{sp[1]}'
            ss[k] = ss.get(k, 0) + 1
        # Buy order: the position (0 = first) at which each finished item was first bought.
        for idx, iid in enumerate(orders.get(p.get('participantId'), [])):
            o = row.setdefault('order', {}).setdefault(iid, [0, 0])
            o[0] += idx
            o[1] += 1
        # Lane matchup: the enemy in the same position.
        opp = next((q.get('championName') for q in parts if q.get('teamId') != p.get('teamId')
                    and q.get('teamPosition') == p.get('teamPosition') and q.get('championName')), None)
        if opp:
            vs = row.setdefault('vs', {}).setdefault(opp, [0, 0])
            vs[0] += 1
            vs[1] += 1 if p.get('win') else 0
        got = set()
        for k in range(6):
            iid = str(p.get(f'item{k}') or 0)
            if iid in finished and iid not in got:
                got.add(iid)
                row['items'][iid] = row['items'].get(iid, 0) + 1
            elif iid in boots_base:
                b = boots_base[iid]
                row['boots'][b] = row['boots'].get(b, 0) + 1
    return True


def summarize(counts):
    out = {}
    for champ, poss in sorted(counts['champs'].items()):
        for pos, r in poss.items():
            g = r['games']
            if g < MIN_GAMES:
                continue
            top = sorted(r['items'].items(), key=lambda x: (-x[1], x[0]))[:10]
            boots = sorted(r['boots'].items(), key=lambda x: (-x[1], x[0]))[:3]
            out.setdefault(champ, {})[pos] = {
                'games': g, 'winRate': round(100 * r['wins'] / g, 1) if g else None,
                'items': [[int(i), round(100 * c / g)] for i, c in top],
                'boots': [[int(i), round(100 * c / g)] for i, c in boots]}
            pages = sorted((r.get('runes') or {}).items(), key=lambda x: (-x[1], x[0]))[:2]
            if pages:
                out[champ][pos]['runes'] = [[k, round(100 * c / g), c] for k, c in pages]
            spells = sorted((r.get('spells') or {}).items(), key=lambda x: (-x[1], x[0]))[:2]
            if spells:
                out[champ][pos]['spells'] = [[k, round(100 * c / g), c] for k, c in spells]
            order = r.get('order') or {}
            ords = {i: round(order[i][0] / order[i][1], 2) for i, _ in top if i in order and order[i][1] >= 3}
            if ords:
                out[champ][pos]['order'] = {int(k): v for k, v in ords.items()}
            vs = sorted((r.get('vs') or {}).items(), key=lambda x: (-x[1][0], x[0]))[:40]
            if vs:
                out[champ][pos]['vs'] = {k: v for k, v in vs}
            ln = r.get('len') or {}
            if ln:
                out[champ][pos]['byLength'] = {k: v for k, v in sorted(ln.items())}
    return {'patch': counts['patch'], 'updated': counts['updated'], 'games': counts['games'],
            'platforms': counts['platforms'], 'source': 'Riot Games API (match-v5), ranked solo Challenger and Grandmaster games',
            'builds': out}


def write_js(path, var, body, note):
    path.write_text(f'/* {note} Generated by tools/update_meta.py: do not edit by hand. */\n'
                    f'(function(root){{const META=' + json.dumps(body, separators=(',', ':'), ensure_ascii=True) +
                    f';root.{var}=META;if(typeof module!=="undefined")module.exports=META;}})(typeof window!=="undefined"?window:globalThis);\n')


PREV = OUT / 'meta_prev.js'


def write_prev(counts):
    """Keep the finished patch's numbers (win rate, games, top items, keystone) for patch change alerts."""
    if not counts or not counts.get('champs'):
        return
    full = summarize(counts)
    slim = {c: {p: {k: r[k] for k in ('games', 'winRate', 'items', 'runes') if k in r} for p, r in ps.items()}
            for c, ps in full['builds'].items()}
    write_js(PREV, 'LabMetaPrev', {'patch': full['patch'], 'games': full['games'], 'builds': slim}, 'Meta numbers from the previous patch.')


def write_builds(counts):
    body = summarize(counts)
    BUILDS.write_text('/* Meta builds from Riot match data. Generated by tools/update_meta.py: do not edit by hand. */\n'
                      '(function(root){const META=' + json.dumps(body, separators=(',', ':'), ensure_ascii=True) +
                      ';root.LabMeta=META;if(typeof module!=="undefined")module.exports=META;})(typeof window!=="undefined"?window:globalThis);\n')


SHARDS = {5008: 'Adaptive Force', 5005: 'Attack Speed', 5007: 'Ability Haste', 5010: 'Move Speed', 5001: 'Health Scaling',
          5011: 'Health', 5013: 'Tenacity and Slow Resist', 5002: 'Armor', 5003: 'Magic Resist'}


def write_rune_catalog(runes_json):
    """data/runes_catalog.js: names and icons of every rune tree and rune, from Data Dragon."""
    styles, perks = {}, {}
    for st in runes_json or []:
        styles[int(st['id'])] = {'name': st['name'], 'icon': st['icon']}
        for row, slot in enumerate(st.get('slots') or []):
            for r in slot.get('runes') or []:
                perks[int(r['id'])] = {'name': r['name'], 'icon': r['icon'], 'style': int(st['id']), 'row': row}
    body = {'styles': styles, 'perks': perks, 'shards': SHARDS}
    (OUT / 'runes_catalog.js').write_text('/* Rune names and icons from Data Dragon. Generated by tools/update_meta.py: do not edit by hand. */\n'
        '(function(root){const RUNES=' + json.dumps(body, separators=(',', ':'), ensure_ascii=True) +
        ';root.LabRunes=RUNES;if(typeof module!=="undefined")module.exports=RUNES;})(typeof window!=="undefined"?window:globalThis);\n')


class Api:
    def __init__(self, key, budget):
        self.key, self.left, self.last = key, budget, 0.0

    def get(self, url):
        if self.left <= 0:
            raise StopIteration
        for attempt in range(4):
            wait = 1.25 - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            self.left -= 1
            req = urllib.request.Request(url, headers={'X-Riot-Token': self.key, 'User-Agent': 'league-build-lab-meta'})
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    return json.loads(r.read().decode('utf-8'))
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    time.sleep(min(130, int(e.headers.get('Retry-After') or 10)))
                    continue
                if e.code in (500, 502, 503, 504):
                    time.sleep(5)
                    continue
                if e.code in (401, 403):
                    path = url.split('.api.riotgames.com')[-1].split('?')[0]
                    raise SystemExit(f'Riot API refused the key with HTTP {e.code} on {path} '
                                     '(a development key expires after 24 hours; a wrong or partly copied key also fails). Nothing changed.')
                return None
            except (urllib.error.URLError, TimeoutError):
                time.sleep(5)
        return None


def ddragon_items():
    with urllib.request.urlopen('https://ddragon.leagueoflegends.com/api/versions.json', timeout=20) as r:
        v = json.loads(r.read().decode('utf-8'))[0]
    with urllib.request.urlopen(f'https://ddragon.leagueoflegends.com/cdn/{v}/data/en_US/item.json', timeout=30) as r:
        items = json.loads(r.read().decode('utf-8'))
    with urllib.request.urlopen(f'https://ddragon.leagueoflegends.com/cdn/{v}/data/en_US/runesReforged.json', timeout=30) as r:
        runes = json.loads(r.read().decode('utf-8'))
    return v, items, runes


def load_counts():
    try:
        return json.loads(COUNTS.read_text())
    except (OSError, ValueError):
        return None


def save(counts, platforms, boots_base=None):
    if boots_base:
        fold_boots(counts, boots_base)
    counts['seen'] = counts['seen'][-MAX_SEEN:]
    counts['platforms'] = sorted(set(counts.get('platforms') or []) | set(platforms))
    counts['updated'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
    COUNTS.write_text(json.dumps(counts, separators=(',', ':')))
    write_builds(counts)


def run_fixture(d):
    d = Path(d)
    finished, boots = item_kinds(json.loads((d / 'items.json').read_text()))
    if (d / 'runes.json').exists():
        write_rune_catalog(json.loads((d / 'runes.json').read_text()))
    matches = [json.loads(p.read_text()) for p in sorted((d / 'matches').glob('*.json'))]
    tls = {}
    for p in sorted((d / 'timelines').glob('*.json')) if (d / 'timelines').exists() else []:
        t = json.loads(p.read_text())
        tls[(t.get('metadata') or {}).get('matchId')] = t
    newest = max((patch_of(m['info']['gameVersion']) for m in matches), key=lambda p: [int(x) for x in p.split('.')])
    counts = load_counts()
    if not counts or counts.get('patch') != newest:
        write_prev(counts)
        counts = empty_counts(newest)
    n = sum(add_match(counts, m, finished, boots, tls.get(m['metadata']['matchId'])) for m in matches)
    save(counts, ['fixture'], boots)
    print(f'meta: {n} new games, {counts["games"]} this patch ({newest})')


def run_live():
    key = os.environ.get('RIOT_API_KEY', '').strip()
    if not key:
        print('meta: no RIOT_API_KEY set, keeping the current meta builds')
        return
    if not key.startswith('RGAPI-') or len(key) < 30 or any(ch.isspace() for ch in key):
        print(f'meta: the RIOT_API_KEY secret does not look like a Riot key (it should start with RGAPI- and be '
              f'{len("RGAPI-")+36} characters; this one is {len(key)}). Trying it anyway.')
    platforms = [p.strip() for p in os.environ.get('META_PLATFORMS', 'euw1,kr').split(',') if p.strip() in REGION]
    api = Api(key, int(os.environ.get('META_MAX_REQUESTS', '450')))
    _, items, runes = ddragon_items()
    write_rune_catalog(runes)
    finished, boots = item_kinds(items)
    counts = load_counts()
    new = 0
    start = int(time.time()) - 3 * 86400
    try:
        for plat in platforms:
            players = []
            for tier in ('challengerleagues', 'grandmasterleagues'):
                lg = api.get(f'https://{plat}.api.riotgames.com/lol/league/v4/{tier}/by-queue/RANKED_SOLO_5x5') or {}
                players += [e.get('puuid') for e in lg.get('entries') or [] if e.get('puuid')]
            per_platform = api.left // max(1, len(platforms) - platforms.index(plat))
            stop_at = api.left - per_platform
            for puuid in players:
                if api.left <= stop_at:
                    break
                ids = api.get(f'https://{REGION[plat]}.api.riotgames.com/lol/match/v5/matches/by-puuid/{puuid}/ids'
                              f'?queue=420&type=ranked&startTime={start}&start=0&count=5') or []
                for mid in ids:
                    if api.left <= stop_at:
                        break
                    if counts and mid in counts['seen']:
                        continue
                    m = api.get(f'https://{REGION[plat]}.api.riotgames.com/lol/match/v5/matches/{mid}')
                    if not m:
                        continue
                    p = patch_of((m.get('info') or {}).get('gameVersion'))
                    if not p:
                        continue
                    if not counts or [int(x) for x in p.split('.')] > [int(x) for x in counts['patch'].split('.')]:
                        write_prev(counts)
                        counts = empty_counts(p)  # a new patch: start counting again
                    tl = None
                    if new % 2 == 0 and api.left > stop_at + 1:  # timelines for half the games: buy order
                        tl = api.get(f'https://{REGION[plat]}.api.riotgames.com/lol/match/v5/matches/{mid}/timeline')
                    new += add_match(counts, m, finished, boots, tl)
    except StopIteration:
        pass
    if counts:
        save(counts, platforms, boots)
        print(f'meta: {new} new games, {counts["games"]} this patch ({counts["patch"]})')
    else:
        print('meta: no games found, nothing changed')


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--fixture':
        run_fixture(sys.argv[2])
    else:
        run_live()
