"""How many foreign keys of the 19 Prisma apps have no index? It reads code and runs none of it.

    python3 count.py fetch <folder>          get the apps at their commits
    python3 foreign_keys.py <folder> [-v]    print the counts, with -v also each foreign key without an index
"""
import collections, gzip, json, os, re, statistics, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# The schema of each app, as in ../app-query-patterns/count.cjs, and the folder of its SQL migrations
APPS = {
    'cal.diy': ('packages/prisma/schema.prisma', 'packages/prisma/migrations'),
    'dub.link': ('apps/web/prisma/schema', None),
    'documenso': ('packages/prisma/schema.prisma', 'packages/prisma/migrations'),
    'formbricks': ('packages/database/schema', 'packages/database/migration'),
    'langfuse': ('packages/shared/prisma/schema.prisma', 'packages/shared/prisma/migrations'),
    'trigger.dev': ('internal-packages/database/prisma/schema.prisma', 'internal-packages/database/prisma/migrations'),
    'civitai': ('packages/civitai-db-schema/prisma/schema.full.prisma', 'packages/civitai-db-schema/prisma/migrations'),
    'papermark': ('prisma/schema', 'prisma/migrations'),
    'ghostfolio': ('prisma/schema.prisma', 'prisma/migrations'),
    'hoppscotch': ('packages/hoppscotch-backend/prisma/schema.prisma', 'packages/hoppscotch-backend/prisma/migrations'),
    'amplication': ('packages/amplication-prisma-db/prisma/schema.prisma', 'packages/amplication-prisma-db/prisma/migrations'),
    'linkwarden': ('packages/prisma/schema.prisma', 'packages/prisma/migrations'),
    'inbox-zero': ('apps/web/prisma/schema.prisma', 'apps/web/prisma/migrations'),
    'rallly': ('packages/database/prisma', 'packages/database/prisma/migrations'),
    'AFFiNE': ('packages/backend/server/schema.prisma', 'packages/backend/server/migrations'),
    'teable': ('packages/db-main-prisma/prisma/postgres/schema.prisma', 'packages/db-main-prisma/prisma/postgres/migrations'),
    'plunk': ('packages/db/prisma/schema.prisma', 'packages/db/prisma/migrations'),
    'umami': ('prisma/schema.prisma', 'prisma/migrations'),
    'blinko': ('prisma/schema.prisma', 'prisma/migrations'),
}


def read(p):
    return open(p, errors='ignore').read()


def names(s):
    """Field names in a list such as `a, b(sort: Desc)`."""
    return re.findall(r'(\w+)\s*(?:\([^()]*(?:\([^()]*\))?[^()]*\))?\s*(?:,|$)', s)


def schema(path):
    if os.path.isdir(path):
        t = '\n'.join(read(os.path.join(r, f)) for r, _, fs in os.walk(path) for f in sorted(fs) if f.endswith('.prisma'))
    else:
        t = read(path)
    M = {}
    for m in re.finditer(r'^model\s+(\w+)\s*\{(.*?)^\}', t, re.S | re.M):
        o = M[m.group(1)] = dict(name=m.group(1), table=m.group(1), fields={}, col={}, idx=[])
        for l in m.group(2).splitlines():
            l = re.sub(r'(^|\s)//.*$', '', l).strip()
            if l.startswith('@@'):
                k = re.match(r'@@(\w+)', l).group(1)
                if k == 'map':
                    o['table'] = re.search(r'"([^"]+)"', l).group(1)
                elif k in ('id', 'unique', 'index'):
                    b = re.search(r'\[(.*?)\]', l) or re.search(r'\((\w+)\)', l)  # @@index([a, b]) or @@index(a)
                    if b and not re.search(r'type:\s*(Gin|Gist|SpGist|Brin)', l) and not re.search(r'\bwhere:', l):
                        o['idx'].append(names(b.group(1)))
                continue
            f = re.match(r'(\w+)\s+(\w+)(\[\])?(\?)?(.*)', l)
            if not f:
                continue
            n, ty, many, _, attr = f.groups()
            r = re.search(r'@relation\((.*)\)', attr)
            r = r.group(1) if r else ''
            fk = re.search(r'fields:\s*\[([^\]]*)\]', r)
            rn = re.search(r'(?:^|name:\s*)\s*"([^"]+)"', r)
            o['fields'][n] = dict(type=ty, many=bool(many), fk=[x.strip() for x in fk.group(1).split(',')] if fk else None, rel=rn.group(1) if rn else None)
            c = re.search(r'(?<!@)@map\("([^"]+)"\)', attr)
            o['col'][n] = c.group(1) if c else n
            if re.search(r'(?<!@)@(id|unique)\b', attr):
                o['idx'].append([n])
    return M


def leads(idx, cols):
    """An index whose first columns are the foreign key's, in any order."""
    return any(set(i[:len(cols)]) == set(cols) and len(i) >= len(cols) for i in idx)


# --- Indexes that the SQL migrations create, replayed in order ---

ID = r'"?([\w$.-]+)"?'
TABLE = r'(?:"?[\w$]+"?\s*\.\s*)?"?([\w$-]+)"?'


def columns(s):
    """Columns up to the first expression, which no foreign key can use."""
    out = []
    for c in re.split(r',(?![^()]*\))', s):
        m = re.match(r'\s*"?([\w$]+)"?(?:\s+(?:"?\w+"?\.)?\w*_ops)?(?:\s+(?:asc|desc))?(?:\s+nulls\s+\w+)?\s*$', c, re.I)
        if not m:
            break
        out.append(m.group(1))
    return out


def migrations(path):
    """{table: [columns, ...]} and the same for indexes with a WHERE."""
    I = {}  # name -> [table, columns, partial]
    for r, ds, fs in sorted(os.walk(path)):
        for f in sorted(fs):
            if not f.endswith('.sql') or re.search(r'down|rollback', f, re.I):
                continue
            t = re.sub(r'--[^\n]*|/\*.*?\*/', ' ', read(os.path.join(r, f)), flags=re.S)
            for s in t.split(';'):
                m = re.search(r'\bcreate\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(?:"?([\w$.-]+)"?\s+)?on\s+(?:only\s+)?' + TABLE + r'\s*(?:using\s+(\w+)\s*)?\((.*)', s, re.I | re.S)
                if m:
                    d, k, b = 1, 0, m.group(4)
                    while k < len(b) and d:
                        d += (b[k] == '(') - (b[k] == ')')
                        k += 1
                    if (m.group(3) or 'btree').lower() in ('btree', 'hash'):
                        I[m.group(1) or len(I)] = [m.group(2), columns(b[:k - 1]), bool(re.search(r'\bwhere\b', b[k:], re.I))]
                    continue
                m = re.search(r'\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?' + TABLE + r'\s*\((.*)', s, re.I | re.S)
                if m:
                    for c in re.finditer(r'(?:constraint\s+"?([\w$-]+)"?\s+)?(?:primary\s+key|unique)\s*\(([^)]*)\)', m.group(2), re.I):
                        I[c.group(1) or (m.group(1), c.group(2))] = [m.group(1), columns(c.group(2)), False]
                    for c in re.finditer(r'(?:^|,)\s*"?(\w+)"?\s+[^,]*?\b(?:primary\s+key|unique)\b(?!\s*\()', m.group(2), re.I):
                        I[(m.group(1), c.group(1))] = [m.group(1), [c.group(1)], False]
                    continue
                m = re.search(r'\bdrop\s+index\s+(?:concurrently\s+)?(?:if\s+exists\s+)?(.*)', s, re.I | re.S)
                if m:
                    for n in re.findall(r'(?:"?\w+"?\.)?"?([\w$-]+)"?', m.group(1)):
                        I.pop(n, None)
                    continue
                m = re.search(r'\balter\s+index\s+(?:if\s+exists\s+)?' + TABLE + r'\s+rename\s+to\s+' + ID, s, re.I)
                if m:
                    if m.group(1) in I:
                        I[m.group(2)] = I.pop(m.group(1))
                    continue
                m = re.search(r'\bdrop\s+table\s+(?:if\s+exists\s+)?(.*)', s, re.I | re.S)
                if m:
                    gone = set(re.findall(r'"?([\w$-]+)"?', m.group(1)))
                    I = {k: v for k, v in I.items() if v[0] not in gone}
                    continue
                m = re.search(r'\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?' + TABLE + r'\s+(.*)', s, re.I | re.S)
                if m:
                    tb, b = m.groups()
                    for c in re.finditer(r'\badd\s+constraint\s+"?([\w$-]+)"?\s+(?:primary\s+key|unique)\s*\(([^)]*)\)', b, re.I):
                        I[c.group(1)] = [tb, columns(c.group(2)), False]
                    for c in re.finditer(r'\bdrop\s+constraint\s+(?:if\s+exists\s+)?"?([\w$-]+)"?', b, re.I):
                        I.pop(c.group(1), None)
                    for c in re.finditer(r'\brename\s+constraint\s+"?([\w$-]+)"?\s+to\s+"?([\w$-]+)"?', b, re.I):
                        if c.group(1) in I:
                            I[c.group(2)] = I.pop(c.group(1))
                    for c in re.finditer(r'\bdrop\s+column\s+(?:if\s+exists\s+)?"?([\w$-]+)"?', b, re.I):
                        I = {k: v for k, v in I.items() if not (v[0] == tb and c.group(1) in v[1])}
                    c = re.match(r'rename\s+to\s+"?([\w$-]+)"?', b, re.I)
                    if c:
                        for v in I.values():
                            if v[0] == tb:
                                v[0] = c.group(1)
                    c = re.match(r'rename\s+(?:column\s+)?"?([\w$-]+)"?\s+to\s+"?([\w$-]+)"?', b, re.I)
                    if c and c.group(1).lower() not in ('to', 'constraint'):
                        for v in I.values():
                            if v[0] == tb:
                                v[1] = [c.group(2) if x == c.group(1) else x for x in v[1]]
    full, part = collections.defaultdict(list), collections.defaultdict(list)
    for tb, cs, p in I.values():
        (part if p else full)[tb].append(cs)
    return full, part


# --- Children that the app loads by include or select ---

def match(t, i):
    """The position after the bracket that closes the one at i. Skips strings, templates and comments."""
    d = 0
    while i < len(t):
        c = t[i]
        if c in '"\'`':
            q = c
            i += 1
            while i < len(t) and t[i] != q:
                if q == '`' and t[i:i + 2] == '${':
                    i = match(t, i + 1)
                    continue
                i += 2 if t[i] == '\\' else 1
        elif t[i:i + 2] == '//':
            i = t.find('\n', i)
            if i < 0:
                return len(t)
        elif t[i:i + 2] == '/*':
            i = t.find('*/', i) + 1
            if i < 1:
                return len(t)
        elif c in '([{':
            d += 1
        elif c in ')]}':
            d -= 1
            if not d:
                return i + 1
        i += 1
    return i


def parts(t):
    """The entries of an object literal."""
    i = b = 1
    out = []
    while i < len(t) - 1:
        c = t[i]
        if c in '([{"\'`' or t[i:i + 2] in ('//', '/*'):
            if c in '([{':
                i = match(t, i)
            else:
                i += skip(t, i)
            continue
        if c == ',':
            out.append(t[b:i])
            b = i + 1
        i += 1
    out.append(t[b:len(t) - 1])
    return [re.sub(r'^(\s|//[^\n]*\n|/\*.*?\*/)+', '', x, flags=re.S).strip() for x in out]


def skip(t, i):
    """The length of the string or comment at i."""
    if t[i:i + 2] == '//':
        return max(1, t.find('\n', i) - i)
    if t[i:i + 2] == '/*':
        return max(2, t.find('*/', i) + 2 - i)
    if t[i] in '"\'`':
        j = i + 1
        while j < len(t) and t[j] != t[i]:
            j += 2 if t[j] == '\\' else 1
        return j + 1 - i
    return 1


class App:
    def __init__(self, root):
        self.root = root
        self.cache = {}
        self.consts = None

    def text(self, f):
        if f not in self.cache:
            self.cache[f] = read(os.path.join(self.root, f))
        return self.cache[f]

    def const(self, n, f):
        """The value of a constant in the same file, or of the only one with this name in the app."""
        x = re.compile(r'\bconst\s+' + re.escape(n) + r'\b\s*(?::[^=]+)?=\s*')
        m = x.search(self.text(f))
        if m:
            return self.text(f)[m.end():], f
        if self.consts is None:
            self.consts = collections.defaultdict(list)
            for r, ds, fs in os.walk(self.root):
                ds[:] = [d for d in ds if d not in ('node_modules', '.git', 'dist')]
                for g in fs:
                    if g.endswith(('.ts', '.tsx')):
                        p = os.path.relpath(os.path.join(r, g), self.root)
                        for m in re.finditer(r'^(?:export\s+)?const\s+(\w+)\b\s*(?::[^=\n]+)?=\s*', read(os.path.join(self.root, p)), re.M):
                            self.consts[m.group(1)].append((p, m.end()))
        c = self.consts.get(n, [])
        return (self.text(c[0][0])[c[0][1]:], c[0][0]) if len(c) == 1 else None

    def props(self, v, f, d=0):
        """The (key, value, file) entries of a value, through constants, spreads and conditions."""
        v = v.strip()
        if d > 6 or not v:
            return
        while v[0] == '(':
            v = v[1:].strip()
        m = re.match(r'[\w.]*(?:validator|defineExtension)[^(]*(?:\([^)]*\))?\s*\(\s*', v)
        if m:
            v = v[m.end():]
        if v[0] == '{':
            for p in parts(v[:match(v, 0)]):
                if p.startswith('...'):
                    yield from self.props(p[3:], f, d + 1)
                    continue
                m = re.match(r'["\']?(\w+)["\']?\s*:\s*(.*)', p, re.S)
                if m:
                    yield m.group(1), m.group(2), f
                elif re.match(r'\w+$', p):
                    yield p, p, f
            return
        m = re.match(r'([A-Za-z_]\w*)\s*(?:as\s+\w+\s*|satisfies\s+[\w.]+\s*)?[,;)}\n]?\s*$', v)
        if m and m.group(1) not in ('true', 'false', 'undefined', 'null'):
            c = self.const(m.group(1), f)
            if c and not re.match(re.escape(m.group(1)) + r'\b', c[0]):
                yield from self.props(c[0], c[1], d + 1)
            return
        for m in re.finditer(r'(?:\?|:|&&)\s*(?=\{)', v):  # a ? {...} : {...}
            if v[:m.start()].count('{') == v[:m.start()].count('}'):
                yield from self.props(v[m.end():], f, d + 1)


def children(app, M, c):
    """(model, relation field, has a limit, for several parents) for each list of children that a call loads."""
    t = app.text(c['f'])
    at = sum(len(x) + 1 for x in t.split('\n')[:c['l'] - 1])
    m = re.compile(r'\.?\b' + c['m'] + r'\s*(?:<[^(]*>)?\s*\(').search(t, at)
    if not m or m.start() > at + 400:
        return
    def walk(v, f, model, several, d=0):
        for k, w, g in app.props(v, f):
            if k not in ('include', 'select') or d > 8:
                continue
            for n, x, h in app.props(w, g):
                r = M[model]['fields'].get(n)
                if not r or r['type'] not in M or re.match(r'false\b', x):
                    continue
                if r['many']:
                    yield model, n, any(a == 'take' for a, _, _ in app.props(x, h)), several
                yield from walk(x, h, r['type'], several or r['many'], d + 1)
    yield from walk(t[m.end():match(t, m.end() - 1) - 1], c['f'], c['model'], c['m'] == 'findMany')


def key_of(M, model, n):
    """The foreign key behind a list of children, or None for an implicit many-to-many relation."""
    f = M[model]['fields'][n]
    for k, g in M[f['type']]['fields'].items():
        if g['fk'] and g['type'] == model and g['rel'] == f['rel']:
            return f['type'], k


root = sys.argv[1]
verbose = '-v' in sys.argv
calls = collections.defaultdict(list)
for c in json.load(gzip.open(os.path.join(HERE, '../app-query-patterns/calls.json.gz')))['calls']:
    if c.get('childTake') or c.get('childNoTake'):
        calls[c['app']].append(c)
T = collections.Counter()
rates = []
check = collections.Counter()
load = collections.defaultdict(set)
print('%-12s %9s %8s %8s %8s %8s %6s' % ('app', 'relations', 'indexed', 'only SQL', 'partial', 'none', '%'))
for a, (sp, mp) in APPS.items():
    M = schema(os.path.join(root, a, sp))
    full, part = migrations(os.path.join(root, a, mp)) if mp else ({}, {})
    state = {}
    for o in M.values():
        for n, f in o['fields'].items():
            if not f['fk']:
                continue
            cols = [o['col'][x] for x in f['fk']]
            if leads(o['idx'], f['fk']):
                state[o['name'], n] = 'indexed'
                if mp:
                    check['schema'] += 1
                    check['both'] += leads(full.get(o['table'], []), cols)
            elif leads(full.get(o['table'], []), cols):
                state[o['name'], n] = 'only SQL'
            elif leads(part.get(o['table'], []), cols):
                state[o['name'], n] = 'partial'
            else:
                state[o['name'], n] = 'none'
                first = {i[0] for i in o['idx'] if i and i[0] in f['fk']} if len(cols) > 1 else set()
                if first:
                    T['none, but an index begins with one of several columns'] += 1
                    print('      part of', o['name'] + '.' + n, f['fk'], 'is indexed:', *first)
                T['none, but an index holds the columns in a later place'] += any(set(f['fk']) <= set(i) for i in o['idx'])
                if verbose:
                    print('   ', o['name'] + '.' + n, f['fk'])
    s = collections.Counter(state.values())
    n = len(state)
    T.update(s)
    T['relations'] += n
    rates.append(100 * s['none'] / n)
    print('%-12s %9d %8d %8d %8d %8d %5.0f%%' % (a, n, s['indexed'], s['only SQL'], s['partial'], s['none'], rates[-1]))
    app = App(os.path.join(root, a))
    for c in calls[a]:
        got = list(children(app, M, c))
        T['calls that load children'] += 1
        T['calls that load children, understood'] += bool(got)
        if c.get('childTake'):
            T['calls with take'] += 1
            T['calls with take, understood'] += any(x[2] for x in got)
        for model, n, take, several in got:
            k = key_of(M, model, n)
            where = '%s:%d' % (c['f'], c['l'])
            for kind in ['children'] + ['children with take'] * take + ['children of several parents'] * several + ['children with take of several parents'] * (take and several):
                load[kind, state[k] if k else 'many-to-many'].add((a, k or (model, n)))
                if k and state[k] == 'none' and kind == 'children with take of several parents':
                    T['places: take, several parents, no index'] += 1
                    print('      take without an index:', '.'.join(k), where)
n = T['relations']
print('%-12s %9d %8d %8d %8d %8d %5.0f%%   median app %.0f%%, range %.0f to %.0f%%' % ('all', n, T['indexed'], T['only SQL'], T['partial'], T['none'], 100 * T['none'] / n, statistics.median(rates), min(rates), max(rates)))
print('check: of %(schema)d foreign keys with an index in the schema, the migrations have one for %(both)d' % check)
for k, v in T.items():
    if ' ' in k and k != 'only SQL':
        print('%s: %d' % (k, v))
for kind in ('children with take of several parents', 'children with take', 'children of several parents', 'children'):
    print(kind + ', distinct relations:', {s: len(v) for (k, s), v in load.items() if k == kind})
    print('   without an index:', dict(collections.Counter(a for a, _ in load[kind, 'none'])))
    if verbose:
        print('   ', *sorted('%s: %s.%s' % (a, *k) for a, k in load[kind, 'none']), sep='\n      ')
