"""Builds data/ability_cc.js: crowd control, dashes and projectiles for every champion's Q/W/E/R.

Source: the League Wiki ability data templates (Template:Data <Champion>/<Q|W|E|R>), read through
the wiki API in batches. Usage:
    python3 -I tools/update_cc.py <champion.json from Data Dragon> <work dir> <dd version>
Only numbers written in the wiki text are used. A crowd-control effect whose duration the text
does not state is left out, and so is any effect that needs terrain (wall stuns)."""
import json, os, re, sys, time, urllib.parse, urllib.request

API = 'https://wiki.leagueoflegends.com/en-us/api.php'
HARD = {'stun': 'stun', 'stunned': 'stun', 'airborne': 'airborne', 'knockup': 'airborne', 'knockback': 'airborne',
        'root': 'root', 'rooted': 'root', 'snare': 'root', 'suppression': 'suppress', 'suppress': 'suppress', 'suppressed': 'suppress',
        'charm': 'charm', 'charmed': 'charm', 'fear': 'fear', 'flee': 'fear', 'feared': 'fear', 'terrify': 'fear', 'taunt': 'taunt', 'taunted': 'taunt',
        'sleep': 'sleep', 'asleep': 'sleep', 'silence': 'silence', 'silenced': 'silence', 'ground': 'ground', 'grounded': 'ground',
        'polymorph': 'polymorph', 'berserk': 'berserk', 'blind': 'blind', 'blinded': 'blind', 'nearsight': None, 'slow': None, 'cripple': None,
        'knockdown': None, 'pull': 'airborne', 'stasis': None, 'disarm': 'blind', 'kinematics': None}


def fetch(titles):
    q = {'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'format': 'json',
         'redirects': '1', 'titles': '|'.join(titles)}
    req = urllib.request.Request(API + '?' + urllib.parse.urlencode(q), headers={'User-Agent': 'LeagueBuildLab-data/1.0'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception:
            time.sleep(2 * (attempt + 1))
    raise SystemExit('wiki API unreachable')


def fields(text):
    out = {}
    for m in re.finditer(r'^\|\s*([a-z0-9 _]+?)\s*=(.*?)(?=^\||^\}\}\s*$|\Z)', text, re.S | re.M):
        out[m.group(1).strip()] = m.group(2).strip()
    return out


def numbers(expr, ranks):
    """Values by rank from wiki markup such as {{fd|1.5}}, {{ap|1 to 2}}, {{ap|1|1.25|1.5}} or plain 1.5."""
    expr = expr.strip()
    m = re.match(r'\{\{(?:fd|tt\|\{\{fd)\|([0-9.]+)', expr)
    if m:
        return [float(m.group(1))] * ranks
    m = re.match(r'\{\{ap\|([0-9.]+)\s+to\s+([0-9.]+)', expr)
    if m:
        a, b = float(m.group(1)), float(m.group(2))
        return [round(a + (b - a) * i / max(1, ranks - 1), 3) for i in range(ranks)]
    m = re.match(r'\{\{ap\|([0-9.|]+)\}\}', expr)
    if m:
        vals = [float(x) for x in m.group(1).split('|') if x]
        if len(vals) >= ranks:
            return vals[:ranks]
    m = re.match(r'\{\{pp\|([0-9.]+)\s+to\s+([0-9.]+)', expr)
    if m:  # by level: keep the lower bound, the honest minimum
        return [float(m.group(1))] * ranks
    m = re.match(r'([0-9]+(?:\.[0-9]+)?)\b', expr)
    if m:
        return [float(m.group(1))] * ranks
    return None


TIP = re.compile(r'\{\{tip\|([a-z\- ]+)(?:\|[^{}]*)?\}\}', re.I)


def parse(name, skill, f):
    ranks = 3 if skill == 'R' else 5
    desc = ' '.join(v for k, v in sorted(f.items()) if k.startswith('description'))
    out = {'cc': [], 'dash': False, 'projectile': (f.get('projectile') or '').lower() == 'true'}
    first = name.split(' ')[0].split("'")[0]
    if re.search(r"'''[^']*" + re.escape(first) + r"[^']*'''[^.]{0,40}?(\{\{tip\|dash(?:\|dash(?:es)?)?\}\}|\bdashes\b)", desc):
        out['dash'] = True
    for sentence in re.split(r'(?<=[.!?])\s+', desc):
        if re.search(r'terrain|wall|impassable', sentence, re.I):
            continue  # wall stuns and similar need positions the duel does not model
        for m in TIP.finditer(sentence):
            key = m.group(1).lower().strip()
            kind = HARD.get(key)
            if not kind:
                continue
            rest = sentence[m.end():m.end() + 140]
            d = re.match(r'[^.{}]{0,40}?\bfor\s+(\{\{[^}]*\}\}\}?|[0-9.]+)(\s*seconds?)?', rest)
            if d and not (d.group(2) or 'second' in d.group(1)):
                d = None
            if not d:  # "channels for up to 2.5 seconds, suppressing ..."
                before = sentence[max(0, m.start() - 90):m.start()]
                d = re.search(r'\bfor\s+(?:up to\s+)?(\{\{[^}]*\}\}\}?|[0-9.]+)\s*seconds?,?\s*(?:and\s+)?$', before)
            if not d:
                continue
            vals = numbers(d.group(1), ranks)
            if vals and all(0 < v <= 5 for v in vals):
                if not any(c['type'] == kind for c in out['cc']):
                    out['cc'].append({'type': kind, 'dur': vals})
    # "... stuns them for a duration" with the duration in the rank table ({{st|Stun Duration|...}}).
    lev = ' '.join(v for k, v in sorted(f.items()) if k.startswith('leveling'))
    safe = ' '.join(s for s in re.split(r'(?<=[.!?])\s+', desc) if not re.search(r'terrain|wall|impassable', s, re.I))
    tips = {HARD.get(m.group(1).lower().strip()) for m in TIP.finditer(safe)} - {None}
    for m in re.finditer(r'\{\{st\|([A-Za-z ]+?) [Dd]uration\|(\{\{[^}]*\}\}|[0-9.]+)', lev):
        label = m.group(1).lower().replace(' ', '')
        kind = {'stun': 'stun', 'charm': 'charm', 'root': 'root', 'snare': 'root', 'knockup': 'airborne', 'airborne': 'airborne',
                'fear': 'fear', 'flee': 'fear', 'silence': 'silence', 'taunt': 'taunt', 'sleep': 'sleep', 'suppression': 'suppress',
                'polymorph': 'polymorph', 'berserk': 'berserk', 'blind': 'blind', 'ground': 'ground'}.get(label)
        if kind is None and label in ('disable', 'crowdcontrol', 'cc') and len(tips) == 1:
            kind = next(iter(tips))
        if not kind or kind not in tips or any(c['type'] == kind for c in out['cc']):
            continue
        vals = numbers(m.group(2), ranks)
        if vals and all(0 < v <= 5 for v in vals):
            out['cc'].append({'type': kind, 'dur': vals})
    return out


def main(champion_json, work, version):
    champs = json.load(open(champion_json))['data']
    titles = {}
    for cid, c in champs.items():
        for s in 'QWER':
            titles[f"Template:Data {c['name']}/{s}"] = (cid, s, c['name'])
    result = {}
    keys = list(titles)
    for i in range(0, len(keys), 50):
        data = fetch(keys[i:i + 50])['query']
        redirect = {r['from']: r['to'] for r in data.get('redirects', [])}
        norm = {r['from']: r['to'] for r in data.get('normalized', [])}
        pages = {p['title']: p for p in data.get('pages', {}).values()}
        for t in keys[i:i + 50]:
            cid, s, name = titles[t]
            real = redirect.get(norm.get(t, t), norm.get(t, t))
            p = pages.get(real)
            if not p or 'revisions' not in p:
                continue
            text = p['revisions'][0]['slots']['main']['*']
            info = parse(name, s, fields(text))
            if info['cc'] or info['dash'] or info['projectile']:
                result.setdefault(cid, {})[s] = info
        time.sleep(0.5)
    if len(result) < 150:
        raise SystemExit(f'only {len(result)} champions parsed; keeping the old file')
    body = json.dumps(result, separators=(',', ':'), sort_keys=True)
    js = ('/* League Build Lab: crowd control, dashes and projectiles by ability, from the League Wiki ability data\n'
          f' * (checked with Riot Data Dragon {version}). Generated by tools/update_cc.py. Do not edit by hand. */\n'
          f"(function(root){{const CC={body};\nroot.LabCC=CC;if(typeof module!=='undefined')module.exports=CC;\n}})(typeof window!=='undefined'?window:globalThis);\n")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    open(os.path.join(root, 'data', 'ability_cc.js'), 'w').write(js)
    print('ability_cc.js:', len(result), 'champions')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
