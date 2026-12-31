#!/usr/bin/env bash
# run.sh <bench file> <rounds> <modes> <build>...: one line per round, build and mode in probe/results.txt. The first build is run twice.
set -euo pipefail
cd "$(dirname "$0")"; bench=$1 rounds=$2 modes=$3; shift 3; first=$1; builds=("$@" "$first-again")
for b in "$@"; do mkdir -p "apps/$b"; cp ./*.mjs ./*.json "apps/$b/"; ( cd "apps/$b"
  if [ "$b" = 8.0.1 ]; then dep() { echo "8.0.1"; }; supa=8.0.1-ea.0; else dep() { echo "file:$(ls ../../tgz-"$b"/prisma-orm-"$1"-8*.tgz)"; }; supa=$(dep extension-supabase); fi
  node -e 'const [f,s,t,p,k,u]=process.argv.slice(1);const d={"@prisma/orm-family-sql":s,"@prisma/orm-framework":f,"@prisma/orm-target-postgres":t,"@prisma/orm-postgres":p,"@prisma/orm-toolchain":k,"@prisma/orm-extension-supabase":u,pg:"8.22.0","@types/pg":"8.20.4",typescript:"5.9.3"};require("fs").writeFileSync("package.json",JSON.stringify({private:true,type:"module",dependencies:d}));require("fs").writeFileSync("pnpm-workspace.yaml","overrides:\n"+Object.entries(d).filter(([k])=>k.startsWith("@prisma")).map(([k,v])=>`  "${k}": "${v}"\n`).join(""))' "$(dep framework)" "$(dep family-sql)" "$(dep target-postgres)" "$(dep postgres)" "$(dep toolchain)" "$supa"
  pnpm install --ignore-scripts --no-frozen-lockfile >/dev/null ); done
(cd "apps/$first" && node -e 'import("./base.mjs").then(async (b)=>{await b.setup();process.exit(0)})' && node "$bench" setup && if [ "$bench" != bench.mjs ]; then node bench.mjs setup; fi)
: > results.txt; n=${#builds[@]}
for ((r = 0; r < rounds; r++)); do for ((i = 0; i < n; i++)); do b=${builds[$(((i + r) % n))]}; for m in $modes; do echo "$r $b $m $(cd "apps/${b%-again}" && node "$bench" "$m")" | tee -a results.txt; done; done; done
