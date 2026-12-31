#!/usr/bin/env bash
# Sets up an Ubuntu machine that measures the shop every night. Run it there as root:
#   ssh root@<machine> bash -s < scripts/shop/nights/set-up.sh
# It can be run again, for example to change the time.
#
# The machine runs the newest builds of many packages, so nothing of them runs as root. All of a night belongs
# to the user `nights`, who has no sudo and no Docker, and so can't change the firewall. The machine needs no
# key or token: it only reads this public repository and package registries. Another machine fetches the
# results (publish.ts).
set -euo pipefail

branch=performance-site
user=nights
home=/home/$user
# Nothing else uses this folder, because every night resets it.
folder=$home/benchmarks
pnpm=10.27.0
pnpm_sha256=0bbea51c4fe9dc0b5b94f147a2b7441fba3a75fe54f03a317149d738408e0496

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq podman slirp4netns uidmap dbus-user-session git curl iproute2

# Delays the network of the database.
echo sch_netem > /etc/modules-load.d/shop-nights.conf
modprobe sch_netem

curl -fsSL -o /usr/local/bin/pnpm.new "https://github.com/pnpm/pnpm/releases/download/v$pnpm/pnpm-linux-x64"
echo "$pnpm_sha256  /usr/local/bin/pnpm.new" | sha256sum --check --quiet
chmod +x /usr/local/bin/pnpm.new
mv /usr/local/bin/pnpm.new /usr/local/bin/pnpm

id "$user" > /dev/null 2>&1 || useradd --create-home --shell /bin/bash "$user"
uid=$(id -u "$user")
for group in sudo docker; do
  if id -nG "$user" | grep -qw "$group"; then echo "$user is in the group $group" >&2; exit 1; fi
done
# Systemd's session of this user, which otherwise exists only while they are logged in.
loginctl enable-linger "$user"

# Whoever may log in as root may fetch the results as this user, so that nobody follows this user's links as
# root. For the same reason, the keys aren't in their home folder. They allow commands, and no forwarding.
sed -E 's/^(ssh-|ecdsa-|sk-)/restrict \1/' /root/.ssh/authorized_keys > "/etc/ssh/authorized_keys_$user"
chmod 644 "/etc/ssh/authorized_keys_$user"
ssh_settings=/etc/ssh/sshd_config.d/shop-nights.conf
printf 'Match User %s\n  AuthorizedKeysFile /etc/ssh/authorized_keys_%s\n' "$user" "$user" > "$ssh_settings"
# A mistake here could lock everybody out.
sshd -t || { rm "$ssh_settings"; echo "sshd refuses $ssh_settings, so it was removed again" >&2; exit 1; }
systemctl try-reload-or-restart ssh

runuser -u "$user" -- env HOME="$home" bash -c "
  set -e
  mkdir -p ~/.config/containers
  # Podman's other network, pasta, holds back some answers of 16 KB and more for 41 ms in the version of Ubuntu 24.04.
  printf '[network]\ndefault_rootless_network_cmd = \"slirp4netns\"\n' > ~/.config/containers/containers.conf
  [[ -d $folder ]] || git clone --quiet --branch $branch https://github.com/prisma/benchmarks $folder
"

# Nothing else may run beside the measurement, and updates are made by hand. The user needs no Podman of root's.
for unit in apt-daily.timer apt-daily-upgrade.timer unattended-upgrades.service \
  podman.socket podman.service podman-auto-update.timer podman-auto-update.service podman-restart.service; do
  if systemctl cat "$unit" > /dev/null 2>&1; then systemctl disable --quiet --now "$unit"; fi
done

service="Type=oneshot
User=$user
Environment=HOME=$home XDG_RUNTIME_DIR=/run/user/$uid DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$uid/bus
WorkingDirectory=$folder"
cat > /etc/systemd/system/shop-prepare.service <<UNIT
[Unit]
Description=Installs what the shop is measured with
After=network-online.target user@$uid.service
Wants=network-online.target

[Service]
$service
ExecStartPre=/usr/bin/git fetch --quiet origin $branch
# The code of tonight brings the scripts of tonight.
ExecStartPre=/usr/bin/git reset --quiet --hard FETCH_HEAD
ExecStart=$folder/scripts/shop/nights/run.sh prepare
TimeoutStartSec=2h
UNIT
# The servers and PostgreSQL run in the session of the user, for which only root can cut the internet off. So
# this is a service of root's own, which takes nothing from the user. It ends with the night.
# 10.0.2.100 is the container of PostgreSQL, in its own network.
cat > /etc/systemd/system/shop-offline.service <<UNIT
[Unit]
Description=Cuts the internet off for the user who measures the shop
After=shop-prepare.service
StopWhenUnneeded=yes

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/bin/systemctl set-property --runtime user-$uid.slice IPAddressDeny=any IPAddressAllow=127.0.0.1 IPAddressAllow=10.0.2.100
ExecStop=/usr/bin/systemctl set-property --runtime user-$uid.slice IPAddressDeny= IPAddressAllow=
UNIT
cat > /etc/systemd/system/shop-night.service <<UNIT
[Unit]
Description=Measures the shop
Requires=shop-prepare.service shop-offline.service
After=shop-prepare.service shop-offline.service

[Service]
$service
IPAddressDeny=any
IPAddressAllow=127.0.0.1
ExecStart=$folder/scripts/shop/nights/run.sh measure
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
echo "Ready. To measure once: systemctl start shop-night. To measure every night, once that has worked:"
echo "  systemctl enable --now shop-night.timer"
