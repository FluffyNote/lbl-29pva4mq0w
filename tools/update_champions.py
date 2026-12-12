#!/usr/bin/env python3
"""Rebuild data/champion_stats.js from Riot Data Dragon + the League Wiki champion data module.

Usage (run with python -I; inputs are untrusted downloads):
  python -I tools/update_champions.py <champion.json> <ChampionData.lua> <dd_version> <patch> [--write]

  champion.json      https://ddragon.leagueoflegends.com/cdn/<dd>/data/en_US/champion.json
  ChampionData.lua   https://wiki.leagueoflegends.com/en-us/Module:ChampionData/data?action=raw

Data Dragon is the primary source for HP/armor/MR/AD/AS/range and their growth, EXCEPT AD growth:
Data Dragon has exported attackdamageperlevel=0 for every champion since late 2026, so AD growth (and
any value Data Dragon leaves at 0 or missing) comes from the wiki module. Every value present in both
sources is cross-checked and differences are printed, so a human (or the weekly update run) can see
what changed. Without --write the script only reports.
"""
import json, re, sys, datetime, os

FIELDS = [  # (output column, Data Dragon key, wiki key)
    ('hp', 'hp', 'hp_base'), ('hpg', 'hpperlevel', 'hp_lvl'),
    ('armor', 'armor', 'arm_base'), ('armorg', 'armorperlevel', 'arm_lvl'),
    ('mr', 'spellblock', 'mr_base'), ('mrg', 'spellblockperlevel', 'mr_lvl'),
    ('ad', 'attackdamage', 'dam_base'), ('adg', 'attackdamageperlevel', 'dam_lvl'),
    ('as', 'attackspeed', 'as_base'), ('asg', 'attackspeedperlevel', 'as_lvl'),
    ('range', 'attackrange', 'range'),
]


def eval_arith(expr):
    import ast, operator
    ops = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
    def ev(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in ops:
            return ops[type(n.op)](ev(n.left), ev(n.right))
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            return -ev(n.operand)
        raise ValueError('Unsupported expression: ' + expr)
    return ev(ast.parse(expr, mode='eval').body)


class Lua:
    """Minimal parser for the data-only Lua table the wiki module returns."""
    def __init__(self, s):
        self.s, self.i = s, 0

    def ws(self):
        s = self.s
        while self.i < len(s):
            if s[self.i].isspace():
                self.i += 1
            elif s.startswith('--', self.i):
                j = s.find('\n', self.i)
                self.i = len(s) if j < 0 else j + 1
            else:
                break

    def value(self):
        self.ws(); s = self.s; c = s[self.i]
        if c == '{':
            return self.table()
        if c in '"\'':
            q = c; self.i += 1; out = []
            while s[self.i] != q:
                if s[self.i] == '\\':
                    self.i += 1
                out.append(s[self.i]); self.i += 1
            self.i += 1
            return ''.join(out)
        m = re.compile(r'-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?').match(s, self.i)
        if m:
            # numbers, or simple arithmetic like 400+1000/17 that the module uses for a few values
            e = re.compile(r'[-+*/().\d\seE]+').match(s, self.i)
            expr = e.group(0).rstrip()
            while expr and expr[-1] in '+-*/(':
                expr = expr[:-1].rstrip()
            if not re.fullmatch(r'[-+*/().\deE ]+', expr):
                raise ValueError('Bad number at %d' % self.i)
            self.i += len(expr)
            t = expr.strip()
            if re.fullmatch(r'-?\d+', t):
                return int(t)
            if re.fullmatch(r'-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?', t):
                return float(t)
            return eval_arith(t)
        for word, val in (('true', True), ('false', False), ('nil', None)):
            if s.startswith(word, self.i):
                self.i += len(word); return val
        raise ValueError('Unexpected Lua at %d: %r' % (self.i, s[self.i:self.i + 40]))

    def table(self):
        self.i += 1; out = {}; n = 1
        while True:
            self.ws()
            if self.s[self.i] == '}':
                self.i += 1; return out
            if self.s[self.i] == '[':
                self.i += 1; k = self.value(); self.ws()
                assert self.s[self.i] == ']'; self.i += 1; self.ws()
                assert self.s[self.i] == '='; self.i += 1
                out[k] = self.value()
            else:
                m = re.compile(r'[A-Za-z_]\w*\s*=(?!=)').match(self.s, self.i)
                if m:
                    k = m.group(0).split('=')[0].strip(); self.i = m.end(); out[k] = self.value()
                else:
                    out[n] = self.value(); n += 1
            self.ws()
            if self.s[self.i] in ',;':
                self.i += 1


def parse_wiki(text):
    i = text.index('return')
    p = Lua(text); p.i = i + len('return')
    return p.value()


def fmt(v):
    if v is None:
        return 'null'
    v = round(float(v), 4)
    return str(int(v)) if v == int(v) else repr(v)


def main(argv):
    if len(argv) < 5:
        print(__doc__); return 2
    dd = json.load(open(argv[1], encoding='utf-8'))['data']
    wiki = parse_wiki(open(argv[2], encoding='utf-8').read())
    dd_version, patch, write = argv[3], argv[4], '--write' in argv
    if not re.fullmatch(r'\d+\.\d+\.\d+', dd_version) or not re.fullmatch(r'\d+\.\d+', patch):
        raise SystemExit('Bad version arguments')
    wiki_by_api = {}
    for name, entry in wiki.items():
        if isinstance(entry, dict):
            wiki_by_api[str(entry.get('apiname', name)).lower()] = (name, entry.get('stats') or {})
    rows, diffs, missing_wiki, unresolved = [], [], [], []
    for key, champ in sorted(dd.items(), key=lambda kv: kv[1]['name'].lower()):
        name = champ['name']
        st = champ.get('stats') or {}
        w = wiki_by_api.get(key.lower()) or wiki_by_api.get(re.sub(r'[^a-z]', '', name.lower()))
        wst = w[1] if w else {}
        if not w:
            missing_wiki.append(name)
        out, srcs = [], set()
        for col, dk, wk in FIELDS:
            dv, wv = st.get(dk), wst.get(wk)
            dv = dv if isinstance(dv, (int, float)) else None
            wv = wv if isinstance(wv, (int, float)) else None
            # Only AD growth is overridden when Data Dragon says 0 (export defect). A real 0 elsewhere
            # (e.g. Jhin's attack speed growth, which his passive converts to AD) is kept.
            use_wiki = dv is None or (col == 'adg' and not dv)
            val = wv if use_wiki else dv
            if use_wiki and wv is not None:
                srcs.add('wiki')
            if dv is not None and wv is not None and not use_wiki and abs(dv - wv) > 1e-6:
                diffs.append('%s %s: DataDragon %s vs wiki %s (kept Data Dragon)' % (name, col, fmt(dv), fmt(wv)))
            if val is None and col != 'asg' and col != 'adg':
                unresolved.append('%s %s' % (name, col))
            out.append(fmt(val))
        if out[7] == 'null' or out[9] == 'null':
            unresolved.append('%s growth' % name)
        rows.append('|'.join([name] + out + ['dd+wiki' if 'wiki' in srcs else 'dd']))
    print('Champions from Data Dragon: %d' % len(rows))
    print('Missing in wiki module: %s' % (', '.join(missing_wiki) or 'none'))
    print('Unresolved values: %s' % (', '.join(unresolved) or 'none'))
    print('Data Dragon / wiki differences (%d):' % len(diffs))
    for d in diffs:
        print('  ' + d)
    if not write:
        return 0
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'champion_stats.js')
    src = open(path, encoding='utf-8').read()
    head, rest = src.split('const TABLE=`', 1)
    _, tail = rest.split('\n`.trim();', 1)
    today = datetime.date.today().isoformat()
    head = re.sub(r"const PATCH='[^']*',DD_VERSION='[^']*',COLLECTED='[^']*';",
                  "const PATCH='%s',DD_VERSION='%s',COLLECTED='%s';" % (patch, dd_version, today), head)
    head = re.sub(r'patch \d+\.\d+ \(Data Dragon \d+\.\d+\.\d+\)', 'patch %s (Data Dragon %s)' % (patch, dd_version), head)
    open(path, 'w', encoding='utf-8').write(head + 'const TABLE=`\n' + '\n'.join(rows) + '\n`.trim();' + tail)
    print('Wrote %s (%d rows)' % (os.path.normpath(path), len(rows)))
    # Roster: names and Data Dragon ids, so champions released in a new patch appear automatically.
    rpath = os.path.join(os.path.dirname(path), '..', 'roster.js')
    r = open(rpath, encoding='utf-8').read()
    champs = sorted(dd.values(), key=lambda c: c['name'].lower())
    names = '|'.join(c['name'] for c in champs)
    if '`' in names:
        raise SystemExit('Unexpected character in champion names')
    exc = {c['name']: c['id'] for c in champs if re.sub(r'[^a-zA-Z0-9]', '', c['name']) != c['id']}
    exc_js = ','.join('%s:%s' % (json.dumps(k), json.dumps(v)) for k, v in exc.items())
    r = re.sub(r'const rosterNames = `\n.*?\n`', lambda m: 'const rosterNames = `\n' + names + '\n`', r, count=1, flags=re.S)
    r = re.sub(r'const ddExceptions=\{.*?\};', lambda m: 'const ddExceptions={' + exc_js + '};', r, count=1, flags=re.S)
    r = re.sub(r"PATCH:'[\d.]+',CHAMPION_URL:'https://ddragon.leagueoflegends.com/cdn/[\d.]+/",
               "PATCH:'%s',CHAMPION_URL:'https://ddragon.leagueoflegends.com/cdn/%s/" % (dd_version, dd_version), r)
    r = re.sub(r'offline names/IDs for patch [\d.]+', 'offline names/IDs for patch ' + patch, r)
    open(rpath, 'w', encoding='utf-8').write(r)
    print('Wrote roster.js (%d champions)' % len(champs))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
