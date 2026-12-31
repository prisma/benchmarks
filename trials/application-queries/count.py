"""The counts in README.md, by text search. It reads code and runs none of it.

    python3 count.py fetch <folder>   get the 35 apps at their commits (about 2 GB, needs git)
    python3 count.py <folder>         print the counts
"""
import collections, os, re, statistics, subprocess, sys

APPS = {
    'prisma': '''civitai/civitai e992f35166c6df0d72166f4d82373f95c2d13f8e
langfuse/langfuse d0a9c7210de9022ec8cf9fa2dcce91dddf657a6c
triggerdotdev/trigger.dev 33ff850594f22d5bb0303c45cc9a5be500c6e039
dubinc/dub.link 583cebf4b435774dbf3bcd74c8eecf489a479820
documenso/documenso 1af80278910157ec04783552cfeafd2ce017fbad
formbricks/formbricks f7d0102b775a6883d53d0a64a5e701d805a5b928
papermark/papermark ed19717ec02a1ac79aecf5569159aa9d2d869312
calcom/cal.diy f54cedca20f59de526c432f06d26e26ecd71b9ee
ghostfolio/ghostfolio 87ebdc510ce8ad0ab0cb965d88ac88a86d6c63d1
hoppscotch/hoppscotch 807421e03691b6c0c1355a34b7dbde17a7a16200
amplication/amplication 7656495d27f0dceff89657590c3f14149e45c7a6
linkwarden/linkwarden 3bfe4e55aeacdfdc07f1c1a39ec441d7f86c6493
elie222/inbox-zero e7f4f579f8d1225cd9b89c3ace757bb17626be9c
lukevella/rallly 799547c7472739e58a14f1b7d486c80723702e05
toeverything/AFFiNE 216fe12f27018d6eb1b35776bf8a5cb0d03cadb6
teableio/teable 7282031133c9bef01469ae45d2b89933f2b3da45
useplunk/plunk b2d0aa7260a73ee2537d10730fcb48dca4853ca4
umami-software/umami 71b7be542490e6b7b342e4cf6873af592fbc1833
blinkospace/blinko 328ab1074eaffe9aac2ce54b48f05b5cf53f4820''',
    'rails': '''spree/spree 4d7c62bf577ee0b51b081d0f928862c08eed242a
solidusio/solidus 1b847ce6b1a3a27d1402e0518bd91005f2fcb21c
openfoodfoundation/openfoodnetwork 74d4f237a36e423f8849bc61ca482b6c4d785d24
discourse/discourse c03bc369460d1b00fc5c32a5dba88c22ce72b8ce
mastodon/mastodon aa681189f3ef03f319cdb8674c3bdb623f6da4f1
forem/forem 9e3bf6ffd59738d6e542c96b65751bc304495755
chatwoot/chatwoot 1c3094e974253d0a6641fde7590c7e8cba33a036
redmine/redmine fa1aa8c1d796a3f6e1b823c69736104e64e59dae''',
    'django': '''saleor/saleor 30e96205b5ec2045a8f298aea62f831a296eecfe
django-oscar/django-oscar b2231ba8e6a8c3161515ccf4ec9e59ffc0439da5
pretix/pretix 8dcb625506a15b14844488c6c48b9198f7b8dfb3
zulip/zulip 03730feb0fbae8d80e750ceae4520daf512de762
netbox-community/netbox 1051972aa3cbf6a95831ea2e65f67494aabdbfff
readthedocs/readthedocs.org 5ff65ef0af94568c93125caf1c6b2a14583122f0
paperless-ngx/paperless-ngx df6617aebc560361a9ed36c97787fc16594ead69
wger-project/wger d4ce46b9e8ea22bddc4173e06c246b31abed52c3''',
}
APPS = {k: [l.split() for l in v.splitlines()] for k, v in APPS.items()}

# Paths that aren't counted. NEVER: left out for every app.
NEVER = re.compile(r'/(node_modules|spec|locale|\.claude|\.git)/')
SKIP_RUBY_PYTHON = re.compile(r'/(node_modules|tests?|spec|__tests__|migrations?|migrate|db|fixtures?|seeds?|docs|examples?|testing|testing_support|testutil\w*|dist|generated|locale|factories)/|_test\.|test_|\.test\.|\.spec\.|_spec\.')
SKIP_PRISMA = re.compile(r'/(node_modules|tests?|__tests__|mocks?|e2e|migrations?|seeds?|scripts?|docs|examples?|dist|generated)/|\.test\.|\.spec\.')
SKIP_RAW_SQL = re.compile(r'/(node_modules|tests?|__tests__|__\w+__|mocks?|e2e|playwright|fixtures?|seeds?|scripts?|migrations?|migration-scripts|data-migrations?|examples?|docs|dist|generated)(/)|\.(test|spec|stories)\.|/seed')

# Uses for every 100 reads. READ is what counts as a read.
READ = {
    'rails': r'\.where\(|\.find\(|\.find_by|\.find_each|\.pluck\(|\.exists\?|\.order\(',
    'django': r'\.objects\.|\.filter\(|\.exclude\(|\.get\(\s*\w+=',
}
NEEDS = {
    'rails': {
        'load related': r'\.(includes|preload|eager_load)\(|(?<!\w)preload:|Preloader',
        'existence': r'\.exists\?|\.any\?|where\.(missing|associated)|EXISTS',
        'counter cache': r'counter_cache',
        'grouping': r'\.group\(',
        'window functions': r'over\s*\(|ROW_NUMBER|DISTINCT ON|LATERAL',
        'update_all': r'\.update_all\(',
        'any lock (first search, also finds locks in Redis)': r'\.lock\b|with_lock|lock!|FOR UPDATE|SKIP LOCKED|with_advisory|DistributedMutex',
        'skip locked rows': r'SKIP LOCKED',
        # The 2 hits in Mastodon lock the specification of a search index, not a row
        'row lock': r'(?<!redis)\.lock\b(?!\s*[({]?\s*["\'])|(?<![\w])with_lock\b|\.lock!|(?<![\w.])lock!|FOR (NO KEY )?UPDATE\b|SKIP LOCKED',
        'soft delete': r'acts_as_paranoid|deleted_at|discarded',
        'text search': r'ILIKE|LIKE|tsquery|ransack|_cont\b',
    },
    'django': {
        'load related': r'select_related\(|prefetch_related\(',
        'existence': r'\.exists\(\)|\bExists\(',
        'annotate': r'\.annotate\(',
        'window functions': r'\bWindow\(|RowNumber|DISTINCT ON|distinct\(\s*["\']|over\s*\(',
        'F()': r'\bF\(',
        'bulk upsert, own call': r'update_conflicts',
        'bulk_update': r'bulk_update\(',
        'any lock (first search, also finds advisory locks)': r'select_for_update\(|advisory',
        'row lock': r'select_for_update\(|FOR (NO KEY )?UPDATE\b',
        'skip locked rows': r'skip_locked',
        'text search': r'icontains|SearchVector|SearchQuery|Trigram',
    },
}

# What people write in Prisma apps, in files that name Prisma, `db.` or `tx.`
WORKAROUNDS = {
    'groupBy, then a merge in code': r'\.groupBy\(\{[\s\S]{0,900}?\}\)[\s\S]{0,500}?(new Map|\.reduce\(|Object\.fromEntries|keyBy|\.find\()',
    'read an id to see whether one exists': r'findFirst\(\{[^;]{0,400}select:\s*\{\s*id:\s*true\s*,?\s*\}',
    'increment': r'\bincrement:\s',
    'filter out deleted records': r'deletedAt:\s*null|isDeleted:\s*false|deleted:\s*false',
    'extension': r'\$extends\(',
    'TypedSQL': r'\$queryRawTyped',
    'Kysely or Knex': r'prisma-extension-kysely|from [\'"]kysely[\'"]|from [\'"]knex[\'"]',
}


def files(root, app, ext, skip):
    d = os.path.join(root, app)
    for r, _, fs in os.walk(d):
        for f in fs:
            p = r + '/' + f
            if f.endswith(ext) and not NEVER.search(p[len(d):]) and not skip.search(p[len(d):]):
                yield open(p, errors='ignore').read()


def name(repo):
    return repo.split('/')[1]


def fetch(root):
    for repo, sha in sum(APPS.values(), []):
        d = os.path.join(root, name(repo))
        os.makedirs(d, exist_ok=True)
        for a in (['init', '-q'], ['fetch', '-q', '--depth', '1', 'https://github.com/' + repo, sha], ['checkout', '-q', 'FETCH_HEAD']):
            subprocess.run(['git', '-C', d, '-c', 'core.hooksPath=/dev/null'] + a, check=True)


def stacks(root):
    for stack, ext in (('rails', '.rb'), ('django', '.py')):
        P = {k: re.compile(v, re.M) for k, v in {'reads': READ[stack], **NEEDS[stack]}.items()}
        T = {name(r): collections.Counter() for r, _ in APPS[stack]}
        for a, c in T.items():
            for t in files(root, a, ext, SKIP_RUBY_PYTHON):
                t = re.sub(r'^\s*#.*$', '', t, flags=re.M)
                for k, x in P.items():
                    c[k] += len(x.findall(t))
        print('\n' + stack, ', '.join(T))
        for k in P:
            v = [T[a][k] for a in T]
            m = statistics.median(100 * T[a][k] / T[a]['reads'] for a in T)
            print('  %-52s apps %d  median for 100 reads %5.1f  %s' % (k, sum(x > 0 for x in v), m, v))


def workarounds(root):
    res = {k: collections.Counter() for k in WORKAROUNDS}
    for repo, _ in APPS['prisma']:
        for t in files(root, name(repo), ('.ts', '.tsx'), SKIP_PRISMA):
            if len(t) > 900000 or not re.search(r'prisma|Prisma|db\.|tx\.', t):
                continue
            for k, x in WORKAROUNDS.items():
                n = len(re.findall(x, t))
                if n:
                    res[k][name(repo)] += n
    print('\nprisma')
    for k, v in res.items():
        print('  %-52s places %4d  apps %2d' % (k, sum(v.values()), len(v)))


def statement(t, i, generic):
    """The template string or the arguments after $queryRaw or $executeRaw."""
    j = i
    if generic:
        d = 1
        while j < len(t) and d:
            d += (t[j] == '<') - (t[j] == '>' and t[j - 1] != '=')
            j += 1
    while j < len(t) and t[j].isspace():
        j += 1
    if t[j:j + 1] == '`':
        k = j + 1
        d = 0
        while k < len(t):
            if t[k] == '\\':
                k += 2
                continue
            if t[k:k + 2] == '${':
                d += 1
                k += 2
                continue
            if d and t[k] == '{':
                d += 1
            elif d and t[k] == '}':
                d -= 1
            elif t[k] == '`' and not d:
                break
            k += 1
        return t[j:k]
    if t[j:j + 1] == '(':
        d = 1
        k = j + 1
        while k < len(t) and d and k - j < 12000:
            d += (t[k] == '(') - (t[k] == ')')
            k += 1
        return t[j:k]
    return None


def purpose(s):
    s = re.sub(r'--[^\n]*|/\*.*?\*/', ' ', s, flags=re.S)
    l = s.lower()
    if not s.strip():
        return 'built elsewhere'
    if re.search(r'advisory|for\s+(no\s+key\s+)?update|for\s+(key\s+)?share|skip\s+locked', l):
        return 'locks and queues'
    if re.search(r'^\W*(select\s+1\W*$|set\s|savepoint|rollback|release|create\s|drop\s|alter\s|vacuum|analyze|truncate|refresh|grant|revoke|show|explain)|set_config|setval|pg_(class|catalog|stat|total|indexes|database|size|notify)|information_schema|current_setting|select version', l):
        return 'checks and administration'
    w = re.search(r'\b(insert\s+into|update\s+("|\$|only\s|\w+\s+(as\s+)?\w*\s*set|\w+\."?\w+)|delete\s+from)', l)
    if w:
        k = w.group(1).split()[0]
        if k == 'delete':
            return 'other'
        many = re.search(r'unnest|from\s*\(\s*values|json(b)?_(array_elements|to_recordset|populate)|\bvalues\s*\$\{?\s*(prisma\.)?join|join\(', l)
        if k == 'insert':
            if 'on conflict' in l or 'on duplicate' in l:
                return 'bulk upsert, bulk update' if many or re.search(r'\bselect\b', l) else 'other'
            return 'other'
        return 'bulk upsert, bulk update' if many or re.search(r'\bfrom\s+\(', l) else 'update with a condition, a calculation or in JSON'
    if re.search(r'over\s*\(|distinct\s+on|lateral', l):
        return 'window functions, newest of each'
    if re.search(r'with\s+recursive', l):
        return 'other'
    if re.search(r'\bgroup\s+by\b|date_trunc|generate_series|\b(count|sum|avg|min|max)\s*\(', l):
        return 'reports and totals'
    return 'other'


def raw_sql(root):
    n = collections.defaultdict(collections.Counter)
    for repo, _ in APPS['prisma']:
        a = name(repo)
        for t in files(root, a, ('.ts', '.tsx'), SKIP_RAW_SQL):
            for m in re.finditer(r'\$(?:queryRaw|executeRaw)(?:Unsafe)?\s*(<)?', t):
                s = statement(t, m.end(), m.group(1))
                if s is None:
                    continue
                if not re.search(r'\b(select|insert|update|delete|set|create|refresh|truncate|with|savepoint)\b', s, re.I):
                    # A variable: look for its assignment in the 3,000 characters before
                    v = re.search(r'^\(?\s*(?:Prisma\.raw\()?(\w+)', s)
                    before = t[max(0, m.start() - 3000):m.start()] if len(s) < 160 else ''
                    i = before.rfind(v.group(1) + ' =') if v else -1
                    s = before[i:] if i >= 0 else ''
                n[purpose(s)][a] += 1
    total = sum(sum(c.values()) for c in n.values())
    rest = total - sum(c['civitai'] for c in n.values())
    print('\nraw SQL in the Prisma apps: %d calls, %d without civitai' % (total, rest))
    for k, c in sorted(n.items(), key=lambda x: -sum(x[1].values())):
        s = sum(c.values())
        o = s - c['civitai']
        print('  %-52s %4d %3.0f%%  without civitai %4d %3.0f%%  apps %2d' % (k, s, 100 * s / total, o, 100 * o / rest, len(+c)))


if len(sys.argv) == 3 and sys.argv[1] == 'fetch':
    fetch(sys.argv[2])
elif len(sys.argv) == 2:
    stacks(sys.argv[1])
    workarounds(sys.argv[1])
    raw_sql(sys.argv[1])
else:
    sys.exit(__doc__)
