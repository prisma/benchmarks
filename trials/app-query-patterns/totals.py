import gzip, sys
import json,statistics as S,collections as C
d=json.load(gzip.open(sys.argv[1]));cs=d['calls'];A=list(d['apps'])
RD={'findUnique','findUniqueOrThrow','findFirst','findFirstOrThrow','findMany'};AG={'count','aggregate','groupBy'}
rd=lambda c:c['m'] in RD;wr=lambda c:c['m'] not in RD|AG;fm=lambda c:c['m']=='findMany';one=lambda c:rd(c) and not fm(c)
def row(n,num,den,L=cs):
  ps=[];
  for a in A:
    x=[c for c in L if c['app']==a and den(c)]
    if len(x)>=15: ps.append(100*sum(1 for c in x if num(c))/len(x))
  X=[c for c in L if den(c)];k=sum(1 for c in X if num(c))
  q=S.quantiles(ps,n=4) if len(ps)>3 else [0,0,0]
  print(f"{n:42} pooled {k:6}/{len(X):6}={100*k/max(1,len(X)):5.1f}%  median {S.median(ps):5.1f} IQR {q[0]:.0f}-{q[2]:.0f} range {min(ps):.0f}-{max(ps):.0f} apps {len(ps)}")
al=lambda c:True
print(len(cs))
for g in [('findUnique','findUniqueOrThrow'),('findFirst','findFirstOrThrow'),('findMany',),('count',),('aggregate',),('groupBy',),('create',),('createMany','createManyAndReturn'),('update',),('updateMany','updateManyAndReturn'),('upsert',),('delete',),('deleteMany',)]: row('/'.join(g[:1]),lambda c:c['m'] in g,al)
row('READ',lambda c:rd(c),al);row('AGG',lambda c:c['m'] in AG,al);row('WRITE',wr,al)
g=lambda k:(lambda c:bool(c.get(k)))
print('--reads');row('select',g('select_'),rd);row('include',g('include_'),rd);row('neither (all columns)',lambda c:not c.get('select_') and not c.get('include_') and not c.get('opaque'),rd);row('opaque arg',g('opaque'),rd)
row('omit',g('omit_'),rd)
for x in (0,1,2,3): row(f'relation depth {x}{"+" if x==3 else ""}',lambda c:(c['depth']>=3 if x==3 else c['depth']==x),rd)
row('selOpaque',g('selOpaque'),rd);row('_count',g('_count'),rd);row('reads >=1 to-many',lambda c:any(r['many'] for r in c['rels']),rd)
row('  of with to-many: some child no take',g('childNoTake'),lambda c:rd(c) and any(r['many'] for r in c['rels']))
row('  2+ relations',lambda c:len(c['rels'])>1,lambda c:rd(c) and c['depth']>0)
row(' findMany w/ relation',lambda c:c['depth']>0,fm);row(' single w/ relation',lambda c:c['depth']>0,one)
print('--where all reads+agg');W=lambda c:not wr(c)
for k in['relFilter','search','in','range','or','whereOpaque']: row(k,g(k),W)
print('--findMany')
for k in ['take_','skip_','cursor_','orderBy_','distinct_','search','in','relFilter','range','or','opaque','whereOpaque']: row(k,g(k),fm)
row('no where',lambda c:not c.get('where_') and not c.get('opaque'),fm)
row('no take, no in',lambda c:not c.get('take_') and not c.get('in')and not c.get('opaque'),fm)
row('take only (no skip/cursor)',lambda c:c.get('take_') and not c.get('skip_') and not c.get('cursor_'),fm)
row('skip no cursor',lambda c:c.get('skip_') and not c.get('cursor_'),fm)
n=C.Counter(c['takeN'] for c in cs if fm(c) and 'takeN' in c);print('take lit',sum(n.values()),n.most_common(20));v=sorted(n.elements());print('quant',S.quantiles(v,n=4),'var',sum(1 for c in cs if fm(c) and c.get('takeVar')))
n2=C.Counter(c['takeN'] for c in cs if fm(c) and 'takeN' in c and (c.get('skip_') or c.get('cursor_')));print('paged lit',n2)
print('--writes');ws=lambda c:c['m'] in('create','update','upsert')
row('nested write any',g('nest'),ws);row('nested create/upd/upsert/cOC',lambda c:c.get('nestDepth',0)>0,ws);row(' only connect-ish',lambda c:c.get('nest') and not c.get('nestDepth'),ws);row('nest list',g('nestList'),ws);row('nest depth2+',lambda c:c.get('nestDepth',0)>1,ws);row('dataOpaque',g('dataOpaque'),ws);row('nested in create',lambda c:c.get('nestDepth',0)>0,lambda c:c['m']=='create')
row('tx receiver',g('tx'),wr);row('relation read back in write',lambda c:c['depth']>0,wr)
print(C.Counter(x for c in cs for x in c.get('nest',[])))
print('--loops');row('in loop',g('loop'),al);row('read in loop',g('loop'),rd);row('write in loop',g('loop'),wr);print(C.Counter((c['loop'],c['m']) for c in cs if c.get('loop')).most_common(30));print(C.Counter(c['app'] for c in cs if c.get('loop')))
print('tx',{a:(d['apps'][a]['txFn'],d['apps'][a]['txArr'],d['apps'][a]['raw']) for a in A});print(sum(d['apps'][a]['txFn'] for a in A),sum(d['apps'][a]['txArr'] for a in A),sum(d['apps'][a]['raw'] for a in A))
print('--requests')
for kinds in (('read',),('write',),('api',),('read','write','api')):
  R=[r for r in d['reqs'] if r['kind'] in kinds];Z=[r for r in R if r['q']>0]
  if not Z: continue
  q=sorted(r['q'] for r in Z);p=lambda x:q[int(x*len(q))]
  ms=[S.median([r['q'] for r in Z if r['app']==a]) for a in A if sum(r['app']==a for r in Z)>=20]
  print(kinds,'entries',len(R),'with q',len(Z),'med',p(.5),'p75',p(.75),'p90',p(.9),'p99',p(.99),'max',q[-1],'loop%',100*sum(r['l']>0 for r in Z)/len(Z),'one%',100*sum(x==1 for x in q)/len(q),'2-5%',100*sum(2<=x<=5 for x in q)/len(q),'>10%',100*sum(x>10 for x in q)/len(q),'app medians',sorted(ms),'write%',100*sum(r['w']>0 for r in Z)/len(Z))
for a in A:
  Z=[r['q'] for r in d['reqs'] if r['app']==a];z=[x for x in Z if x];print(a,len(Z),len(z),S.median(z) if z else None,sorted(z)[int(.9*len(z))] if z else None)
