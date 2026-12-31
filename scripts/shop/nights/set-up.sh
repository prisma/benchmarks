#!/usr/bin/env bash
# Sets up an Ubuntu machine that measures the shop every night. Run it there as root:
#   ssh root@<machine> bash -s < scripts/shop/nights/set-up.sh
# It can be run again, for example to change the time. The machine needs no key or token: it only reads this
# public repository and package registries. Another machine fetches the results (publish.ts).
set -euo pipefail

branch=performance-site
# Nothing else uses this folder, because every night resets it.
folder=/root/shop-nights/benchmarks
pnpm=10.27.0
pnpm_sha256=0bbea51c4fe9dc0b5b94f147a2b7441fba3a75fe54f03a317149d738408e0496

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq docker.io git curl iproute2
systemctl enable --now docker

# Delays the network of the database.
echo sch_netem > /etc/modules-load.d/shop-nights.conf
modprobe sch_netem

curl -fsSL -o /usr/local/bin/pnpm.new "https://github.com/pnpm/pnpm/releases/download/v$pnpm/pnpm-linux-x64"
echo "$pnpm_sha256  /usr/local/bin/pnpm.new" | sha256sum --check --quiet
chmod +x /usr/local/bin/pnpm.new
mv /usr/local/bin/pnpm.new /usr/local/bin/pnpm

[[ -d $folder ]] || git clone --quiet --branch "$branch" https://github.com/prisma/benchmarks "$folder"

# The servers run in systemd's session of root, which otherwise exists only while somebody is logged in.
loginctl enable-linger root

# Nothing else may run beside the measurement, and updates are made by hand.
systemctl disable --now apt-daily.timer apt-daily-upgrade.timer unattended-upgrades.service || true

cat > /etc/systemd/system/shop-night.service <<UNIT
[Unit]
Description=Measures the shop
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=HOME=/root XDG_RUNTIME_DIR=/run/user/0
WorkingDirectory=$folder
# The code of tonight brings the script of tonight.
ExecStartPre=/usr/bin/git fetch --quiet origin $branch
ExecStartPre=/usr/bin/git reset --quiet --hard FETCH_HEAD
ExecStart=$folder/scripts/shop/nights/run.sh
TimeoutStartSec=12h
UNIT
cat > /etc/systemd/system/shop-night.timer <<UNIT
[Unit]
Description=Measures the shop every night

[Timer]
OnCalendar=21:00 UTC

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now shop-night.timer
systemctl list-timers shop-night.timer --no-pager
