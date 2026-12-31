const ts=require('typescript');
const fs=require('fs'),path=require('path');const R=path.resolve(process.argv[2])+'/';
const APPS={ 'cal.diy':['packages/prisma/schema.prisma'],'dub.link':['apps/web/prisma/schema'],documenso:['packages/prisma/schema.prisma'],formbricks:['packages/database/schema'],
langfuse:['packages/shared/prisma/schema.prisma'],'trigger.dev':['internal-packages/database/prisma/schema.prisma'],civitai:['packages/civitai-db-schema/prisma/schema.full.prisma'],papermark:['prisma/schema'],
ghostfolio:['prisma/schema.prisma'],hoppscotch:['packages/hoppscotch-backend/prisma/schema.prisma'],amplication:['packages/amplication-prisma-db/prisma/schema.prisma'],linkwarden:['packages/prisma/schema.prisma'],
'inbox-zero':['apps/web/prisma/schema.prisma'],rallly:['packages/database/prisma'],AFFiNE:['packages/backend/server/schema.prisma'],teable:['packages/db-main-prisma/prisma/postgres/schema.prisma'],plunk:['packages/db/prisma/schema.prisma'],umami:['prisma/schema.prisma'],blinko:['prisma/schema.prisma']};
const ROOT={amplication:'packages/amplication-server',AFFiNE:'packages/backend',hoppscotch:'packages/hoppscotch-backend',teable:'apps/nestjs-backend'};
const SKIP=/(^|\/)(node_modules|tests?|__tests__|__[a-z]+__|mocks?|e2e|playwright|fixtures?|seeds?|scripts?|migrations?|migration-scripts|data-migrations?|examples?|docs|dist|generated|app-tests|integration|storybook|stories|benchmarks?|testing|testkit)(\/|$)|[.-](test|spec|e2e|stories|mocks?|fixtures?|bench|integration|test-utils?|d)\.|seed[^/]*\.[tj]sx?$|\.min\.js$/i;
const READ=['findUnique','findUniqueOrThrow','findFirst','findFirstOrThrow','findMany'],AGG=['count','aggregate','groupBy'],
WRITE=['create','createMany','createManyAndReturn','update','updateMany','updateManyAndReturn','upsert','delete','deleteMany'],ALL=new Set([...READ,...AGG,...WRITE]);
const NEST=['create','createMany','connectOrCreate','upsert','update','updateMany','delete','deleteMany','connect','disconnect','set'];
function walkDir(d,f,o=[]){for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='.git'||e.isSymbolicLink())continue;const p=d+'/'+e.name;e.isDirectory()?walkDir(p,f,o):f(p)&&o.push(p)}return o}
function schema(ps){const m={};for(const p of ps){const fl=fs.statSync(p).isDirectory()?walkDir(p,x=>x.endsWith('.prisma')):[p];for(const f of fl)for(const b of fs.readFileSync(f,'utf8').matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)){const o=Object.create(null);for(const l of b[2].split('\n')){const r=l.match(/^\s+(\w+)\s+(\w+)(\[\])?/);if(r)o[r[1]]={t:r[2],many:!!r[3],id:/@(id|unique)\b/.test(l)}}m[b[1]]=o}}return m}
const low=s=>s[0].toLowerCase()+s.slice(1);
const un=e=>{while(e&&(ts.isAsExpression(e)||ts.isSatisfiesExpression?.(e)||ts.isParenthesizedExpression(e)||ts.isNonNullExpression(e)||ts.isAwaitExpression(e)))e=e.expression;return e};
const calls=[],apps={},reqs=[],loops=[];
for(const [app,sp] of Object.entries(APPS)){
 const root=R+app,M=schema(sp.map(s=>root+'/'+s)),byKey=Object.create(null);for(const k in M)byKey[low(k)]=k;
 const files=walkDir(ROOT[app]?root+'/'+ROOT[app]:root,p=>/\.(tsx?|mjs|js)$/.test(p)&&!SKIP.test(p.slice(root.length+1)));
 const SF=Object.create(null),consts=Object.create(null),st=apps[app]={files:0,tx:0,txArr:0,txFn:0,raw:0,models:Object.keys(M).length};
 const cand=files.filter(f=>fs.statSync(f).size<1.5e6);
 for(const f of cand){const sf=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true,f.endsWith('x')?ts.ScriptKind.TSX:undefined);SF[f]=sf;
  for(const s of sf.statements)if(ts.isVariableStatement(s))for(const d of s.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.initializer)(consts[d.name.text]??=[]).push(d.initializer)}
 const res=(id)=>{let n=id;while(n=n.parent){const bl=ts.isBlock(n)||ts.isSourceFile(n)?n.statements:null;if(bl)for(const s of bl)if(ts.isVariableStatement(s))for(const d of s.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.name.text===id.text)return d.initializer}
  const c=consts[id.text];return c&&c.length===1?c[0]:null};
 // props: list of [key,value]; flag opaque
 function props(e,o={p:[],op:false},d=0){e=un(e);if(!e||d>6){o.op=true;return o}
  if(ts.isObjectLiteralExpression(e)){for(const p of e.properties){if(ts.isSpreadAssignment(p))props(p.expression,o,d+1);else if(ts.isShorthandPropertyAssignment(p))o.p.push([p.name.text,p.name]);else if(p.name&&(ts.isIdentifier(p.name)||ts.isStringLiteral(p.name)))o.p.push([p.name.text,p.initializer||p]);else o.op=true}}
  else if(ts.isConditionalExpression(e)){props(e.whenTrue,o,d+1);props(e.whenFalse,o,d+1)}
  else if(ts.isBinaryExpression(e)){props(e.right,o,d+1)}
  else if(ts.isIdentifier(e)){if(e.text==='undefined')return o;const r=res(e);r&&un(r)!==e?props(r,o,d+1):o.op=true}
  else if(ts.isCallExpression(e)&&/validator|defineExtension/.test(e.expression.getText())&&e.arguments.length)props(e.arguments[0],o,d+1);
  else if([ts.SyntaxKind.NullKeyword,ts.SyntaxKind.FalseKeyword,ts.SyntaxKind.TrueKeyword].includes(e.kind)){}
  else o.op=true;return o}
 function where(e,model,c,d=0){if(d>8)return;const {p,op}=props(e);if(op)c.whereOpaque=1;for(const [k,v] of p){
   if(k==='AND'||k==='OR'||k==='NOT'){if(k==='OR')c.or=1;const u=un(v);(u&&ts.isArrayLiteralExpression(u)?u.elements:[v]).forEach(x=>where(ts.isSpreadElement(x)?x.expression:x,model,c,d+1));continue}
   const f=M[model]?.[k];c.nf=(c.nf||0)+1;
   if(f&&M[f.t]){c.relFilter=1;const u=un(v);if(u&&ts.isObjectLiteralExpression(u))for(const [k2,v2] of props(v).p){if(['some','every','none','is','isNot'].includes(k2))where(v2,f.t,c,d+1);else where(v,f.t,c,d+1)}continue}
   const u=un(v);if(u&&ts.isObjectLiteralExpression(u))for(const [k2] of props(v).p){if(['contains','startsWith','endsWith','search'].includes(k2))c.search=1;if(['in','notIn'].includes(k2))c.in=1;if(['gt','gte','lt','lte'].includes(k2))c.range=1}}}
 function sel(e,model,c,depth){const {p,op}=props(e);if(op)c.selOpaque=1;for(const [k,v] of p){const u=un(v);if(u&&u.kind===ts.SyntaxKind.FalseKeyword)continue;if(k==='_count'){c._count=1;continue}const f=M[model]?.[k];if(f&&M[f.t]){c.rels.push({many:f.many,depth});c.depth=Math.max(c.depth,depth);
   const q=props(v);const ks=q.p.map(x=>x[0]);if(f.many){if(ks.includes('take'))c.childTake=1;else c.childNoTake=1}for(const [k2,v2] of q.p)if(k2==='include'||k2==='select')sel(v2,f.t,c,depth+1)}}}
 function data(e,model,c,d=0){if(d>8)return;const u=un(e);if(u&&ts.isArrayLiteralExpression(u)){u.elements.forEach(x=>data(x,model,c,d));return}const {p,op}=props(e);if(op)c.dataOpaque=1;for(const [k,v] of p){const f=M[model]?.[k];if(f&&M[f.t])for(const [k2,v2] of props(v).p)if(NEST.includes(k2)){(c.nest??=[]).push(k2);if(['create','update','upsert','connectOrCreate'].includes(k2)){c.nestDepth=Math.max(c.nestDepth||0,d+1);const w=un(v2);if(w&&ts.isCallExpression(w)&&/\.map$/.test(w.expression.getText())||w&&ts.isArrayLiteralExpression(w))c.nestList=1;let inner=v2;data(inner,f.t,c,d+1)}}}}
 const FN=n=>ts.isArrowFunction(n)||ts.isFunctionExpression(n)||ts.isFunctionDeclaration(n)||ts.isMethodDeclaration(n);
 const isIter=(n)=>ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&['map','forEach','flatMap','reduce','filter'].includes(n.expression.name.text);
 function inLoop(n){let c=n;while(c.parent){const p=c.parent;if((ts.isForStatement(p)||ts.isForOfStatement(p)||ts.isForInStatement(p)||ts.isWhileStatement(p)||ts.isDoStatement(p))&&p.statement===c)return ts.isForOfStatement(p)?'forof':ts.isForInStatement(p)?'forof':(ts.isForStatement(p)?'for':'while');
   if(FN(p)){if(p.parent&&(isIter(p.parent))&&p.parent.arguments.includes(p))return 'map';if(p.parent&&ts.isCallExpression(p.parent)&&p.parent.arguments.includes(p)&&!(ts.isPropertyAccessExpression(p.parent.expression)&&/query|mutation|action/.test(p.parent.expression.name.text))){/* inline callback e.g. $transaction, limit */}else return null}c=p}return null}
 function isPrisma(n){if(!ts.isCallExpression(n)||!ts.isPropertyAccessExpression(n.expression))return null;const m=n.expression.name.text;const r=n.expression.expression;
  if(ALL.has(m)&&ts.isPropertyAccessExpression(r)&&byKey[r.name.text]){const b=r.expression.getText();if(/^z\b|schema/i.test(b))return null;return {kind:'m',method:m,model:byKey[r.name.text]}}
  if(/^\$transaction$/.test(m))return {kind:'tx'};if(/^\$(queryRaw|executeRaw)(Unsafe)?$/.test(m))return {kind:'raw'};return null}
 const isRawTag=n=>ts.isTaggedTemplateExpression(n)&&/\$(queryRaw|executeRaw)$/.test(n.tag.getText().replace(/<[\s\S]*>$/,''));
 const filesWith=new Set();
 function visit(n,f){const r=isPrisma(n);
  if(isRawTag(n)){st.raw++;filesWith.add(f)}
  if(r?.kind==='raw'){st.raw++}
  if(r?.kind==='tx'){st.tx++;const a=un(n.arguments[0]);a&&FN(a)?st.txFn++:st.txArr++}
  if(r?.kind==='m'){filesWith.add(f);const sf=SF[f],c={app,f:f.slice(root.length+1),l:sf.getLineAndCharacterOfPosition(n.expression.name.getStart()).line+1,m:r.method,model:r.model,rels:[],depth:0};
   const recv=n.expression.expression.expression.getText();c.tx=/^(tx|trx|txn|transaction|prismaTx|t)$/i.test(recv)?1:0;
   if(n.arguments.length){const {p,op}=props(n.arguments[0]);if(op)c.opaque=1;const ks=new Set(p.map(x=>x[0]));for(const k of ['where','select','include','omit','orderBy','take','skip','cursor','distinct','data','relationLoadStrategy'])if(ks.has(k))c[k+'_']=1;
    for(const [k,v] of p){if(k==='where')where(v,r.model,c);if(k==='select'||k==='include')sel(v,r.model,c,1);if(['data','create','update'].includes(k)&&WRITE.includes(r.method))data(v,r.model,c);
     if(k==='take'){let u=un(v);if(u&&ts.isIdentifier(u))u=un(res(u))||u;const lit=u&&u.getText().replace(/_/g,'');if(lit&&/^\d+$/.test(lit))c.takeN=+lit;else c.takeVar=1}}}
   const lp=inLoop(n);if(lp){c.loop=lp}
   calls.push(c)}
  ts.forEachChild(n,x=>visit(x,f))}
 for(const f in SF)visit(SF[f],f);st.files=filesWith.size;
 // ---- call graph
 const top=Object.create(null),cls=Object.create(null);const tail=Object.create(null);
 for(const f in SF){const t=top[f]=Object.create(null);for(const s of SF[f].statements){if(ts.isFunctionDeclaration(s)&&s.body)t[s.name?.text||'default']=s;if(ts.isFunctionDeclaration(s)&&s.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword))t.default=s;if(ts.isExportAssignment(s))t.default=s.expression;
   if(ts.isVariableStatement(s))for(const d of s.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.initializer)t[d.name.text]=d.initializer;
   if(ts.isClassDeclaration(s)&&s.name){const mm=Object.create(null);for(const m of s.members)if((ts.isMethodDeclaration(m)&&m.body||ts.isPropertyDeclaration(m)&&m.initializer)&&m.name)mm[m.name.getText()]=m;(cls[s.name.text.toLowerCase()]??=[]).push(mm)}}
  const b=f.replace(/\.(tsx?|mjs|js)$/,'').replace(/\/index$/,'');const seg=b.split('/');for(let i=1;i<=Math.min(8,seg.length);i++)(tail[seg.slice(-i).join('/')]??=[]).push(f)}
 const idx=Object.create(null);for(const f in top)for(const k in top[f])(idx[k]??=[]).push(f);
 function mod(spec,from){spec=spec.replace(/\.(js|ts|tsx)$/,'');if(spec.startsWith('.')){const b=path.join(path.dirname(from),spec);for(const x of ['.ts','.tsx','.js','/index.ts','/index.tsx'])if(SF[b+x])return b+x;return null}
  let seg=spec.replace(/^[@~]?\//,'').split('/');for(let i=0;i<seg.length;i++){const c=tail[seg.slice(i).join('/')];if(c){if(c.length===1)return c[0];if(i<=1&&seg.length-i>1){const s=c.filter(x=>x.split('/').slice(0,ROOT[app]?20:7).join('/').startsWith(from.split('/').slice(0,7).join('/')));if(s.length===1)return s[0]}}}return null}
 const imp={};function imports(f){if(imp[f])return imp[f];const o=Object.create(null);for(const s of SF[f].statements)if(ts.isImportDeclaration(s)&&s.importClause){const sp=s.moduleSpecifier.text;if(s.importClause.name)o[s.importClause.name.text]=[sp,'default'];const nb=s.importClause.namedBindings;if(nb&&ts.isNamedImports(nb))for(const e of nb.elements)o[e.name.text]=[sp,(e.propertyName||e.name).text]}return imp[f]=o}
 function find(name,f){if(top[f][name])return {n:top[f][name],f};const i=imports(f)[name];if(i){const m=mod(i[0],f);if(m&&top[m][i[1]])return {n:top[m][i[1]],f:m};const c=idx[i[1]];if(i[1]!=='default'&&i[1]!=='handler'&&c&&c.length===1&&(i[0][0]!=='.'||m))return {n:top[c[0]][i[1]],f:c[0]}}return null}
 function klass(n){const c=cls[n.toLowerCase()];return c&&c.length===1?c[0]:null}
 const memo=new Map();let unresolved=0;
 function cost(n,f,stack){ // max over branches, {q,loop}
  if(memo.has(n))return memo.get(n);if(stack.has(n)||stack.size>25)return {q:0,l:0,w:0};stack.add(n);const r=ev(n,f,stack,n);stack.delete(n);if(stack.size===0)memo.set(n,r);else memo.set(n,r);return r}
 const cap=(x,y)=>!x?y:!y?x:x.concat(y).slice(0,40);const add=(a,b)=>({q:a.q+b.q,l:a.l+b.l,w:a.w+b.w,s:cap(a.s,b.s)}),mx=(a,b)=>a.q>=b.q?a:b,Z={q:0,l:0,w:0};
 function kids(n,f,s){let t=Z;ts.forEachChild(n,c=>{t=add(t,ev(c,f,s))});return t}
 const fileOf=n=>n.getSourceFile().fileName;
 function ev(n,f,s,rootN){if(!n)return Z;
  if(ts.isIfStatement(n))return add(ev(n.expression,f,s),mx(ev(n.thenStatement,f,s),n.elseStatement?ev(n.elseStatement,f,s):Z));
  if(ts.isConditionalExpression(n))return add(ev(n.condition,f,s),mx(ev(n.whenTrue,f,s),ev(n.whenFalse,f,s)));
  if(ts.isSwitchStatement(n))return add(ev(n.expression,f,s),n.caseBlock.clauses.map(c=>kids(c,f,s)).reduce(mx,Z));
  if(ts.isTypeNode(n)||ts.isImportDeclaration(n))return Z;
  if(ts.isCatchClause(n))return Z;
  if(n!==rootN&&ts.isVariableDeclaration(n)&&n.initializer&&(ts.isArrowFunction(n.initializer)||ts.isFunctionExpression(n.initializer)))return Z; // local helper: counted where called
  if(n!==rootN&&ts.isFunctionDeclaration(n))return Z;
  if((ts.isForStatement(n)||ts.isForOfStatement(n)||ts.isWhileStatement(n)||ts.isForInStatement(n)||ts.isDoStatement(n))){const r=kids(n,f,s);return {...r,l:r.l||(r.q?1:0)}}
  if(isRawTag(n))return {q:1,l:0,w:0,s:['raw']};
  if(ts.isCallExpression(n)){const p=isPrisma(n);if(p&&p.kind!=='tx'){const r=n.arguments.map(a=>ev(a,f,s)).reduce(add,Z);return add(r,{q:1,l:0,w:p.kind==='m'&&WRITE.includes(p.method)?1:0,s:[f.slice(root.length+1)+':'+(n.getSourceFile().getLineAndCharacterOfPosition(n.expression.name.getStart()).line+1)+' '+(p.kind==='m'?p.model+'.'+p.method:'raw')]})}
   let t=kids(n,f,s);if(isIter(n)&&t.q){const a=n.arguments.map(a=>ev(a,f,s)).reduce(add,Z);if(a.q)t={...t,l:1}}
   let e=n.expression,tg=null;
   if(ts.isIdentifier(e)){let l=null,x=n;while(x=x.parent){if(ts.isBlock(x)||ts.isSourceFile(x)&&false)for(const q of x.statements){if(ts.isFunctionDeclaration(q)&&q.name?.text===e.text)l=q;if(ts.isVariableStatement(q))for(const d of q.declarationList.declarations){if(ts.isIdentifier(d.name)&&d.name.text===e.text&&d.initializer&&FN(d.initializer))l=d.initializer;if(ts.isObjectBindingPattern(d.name)&&d.initializer)for(const b of d.name.elements)if(b.name.getText()===e.text){const mm=d.initializer.getText().match(/^await import\(\s*["'](.+?)["']/);if(mm){const m=mod(mm[1],f);const nm=(b.propertyName||b.name).getText();if(m&&top[m][nm])tg={n:top[m][nm],f:m}}}}}if(l||tg)break}
     tg=tg||(l?{n:l,f}:find(e.text,f))}
   else if(ts.isPropertyAccessExpression(e)){const mn=e.name.text;let o=un(e.expression);let k=null;
     if(o.kind===ts.SyntaxKind.ThisKeyword){let x=n;while(x&&!ts.isClassDeclaration(x))x=x.parent;if(x){const m=x.members.find(m=>m.name?.getText()===mn&&(m.body||m.initializer));if(m)tg={n:m,f}}}
     else{if(ts.isNewExpression(o))k=klass(o.expression.getText());else{const nm=ts.isIdentifier(o)?o.text:ts.isPropertyAccessExpression(o)?o.name.text:null;if(nm){k=klass(nm.replace(/^_/,''))||klass(nm.replace(/^_/,'')+'service');if(!k&&ts.isIdentifier(o)){const r=res(o);const u=r&&un(r);if(u&&ts.isNewExpression(u))k=klass(u.expression.getText())}}}if(k&&k[mn])tg={n:k[mn],f:fileOf(k[mn])}}}
   if(tg&&tg.n)t=add(t,cost(tg.n,tg.f,s));return t}
  return kids(n,f,s)}
 function entry(kind,name,n,f){const r=cost(n,f,new Set());reqs.push({app,kind,name,f:f.slice(root.length+1),...r})}
 for(const f in SF){const rel=f.slice(root.length+1),t=top[f];
  if(/\/route\.tsx?$/.test(rel))for(const m of ['GET','POST','PUT','PATCH','DELETE'])if(t[m])entry(m==='GET'?'read':'write',m,t[m],f);
  if(/(^|\/)pages\/api\//.test(rel)&&t.default){let n=t.default;if(ts.isIdentifier(n)&&t[n.text])n=t[n.text];entry('api','default',n,f)}
  if(/(^|\/)routes\//.test(rel)){if(t.loader)entry('read','loader',t.loader,f);if(t.action)entry('write','action',t.action,f)}
  (function v(n){if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&['query','mutation','action'].includes(n.expression.name.text)&&n.arguments.length===1&&/procedure|actionclient|client|\.input|\.use|\.inputSchema|\.metadata/i.test(n.expression.expression.getText().slice(0,3000))){let a=n.arguments[0],g=f;if(ts.isIdentifier(a)){const r=find(a.text,f);if(r){a=r.n;g=r.f}else a=null}if(a&&(FN(a)||ts.isCallExpression(a)))entry(n.expression.name.text==='query'?'read':'write',n.expression.name.text,a,g)}
    if(ts.isMethodDeclaration(n)&&n.body){const ds=(ts.getDecorators(n)||[]).map(d=>d.expression.getText().match(/^(Get|Post|Put|Patch|Delete|Query|Mutation)\b/)?.[1]).filter(Boolean);if(ds.length)entry(/Get|Query/.test(ds[0])?'read':'write',ds[0],n,f)}
    ts.forEachChild(n,v)})(SF[f])}
}
fs.writeFileSync(process.argv[3],JSON.stringify({apps,calls,reqs}));
for(const a in apps)console.log(a,JSON.stringify(apps[a]),calls.filter(c=>c.app===a).length,reqs.filter(r=>r.app===a).length);
