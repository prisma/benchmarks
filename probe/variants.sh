#!/usr/bin/env bash
# variants.sh <name>... : makes tgz-<name> from tgz-after, with the built framework package changed as variants.py says
set -euo pipefail; cd "$(dirname "$0")"
for v in "$@"; do rm -rf "tgz-$v" x; cp -r tgz-after "tgz-$v"; mkdir x; f=$(ls tgz-"$v"/prisma-orm-framework-8*.tgz); tar xzf "$f" -C x; python3 variants.py "$v" x/package/dist; tar czf "$f" -C x package; rm -rf x; done
