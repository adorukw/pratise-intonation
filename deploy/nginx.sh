#!/bin/bash
# Install just this site's location fragment. Run as the deployment user.
set -euo pipefail
cd "$(dirname "$0")"
gateway=/etc/nginx/sites-enabled/gateway
dest=/etc/nginx/apps-enabled/pratise-intonation.conf
if [[ ! -f "$gateway" ]] || ! grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/apps-enabled/\*\.conf;' "$gateway"; then
    echo "请先按 deploy/README.md 配置系统网关。" >&2
    exit 1
fi
# 所有项目使用同一目录锁，避免同时修改再重载。
exec 9</etc/nginx
flock -x 9
destdir=/var/www/pratise-intonation
if [[ ! -d "$destdir" ]]; then
    sudo install -d -m 0755 -o "$(id -un)" -g "$(id -gn)" "$destdir"
fi
[[ -w "$destdir" ]] || { echo "$destdir 不可写" >&2; exit 1; }
if cmp -s nginx.conf "$dest"; then
    echo "$dest 已同步"
    exit 0
fi
sudo -v
sudo install -d -m 0755 /etc/nginx/apps-enabled
if [[ -L "$dest" ]]; then
    echo "$dest 是符号链接，请核对后再替换。" >&2
    exit 1
fi
backup=
if [[ -f "$dest" ]]; then
    backup=$(sudo mktemp "$dest.bak.XXXXXXXX")
    sudo cp -p "$dest" "$backup"
    echo "旧配置已备份到 $backup"
fi
staged=$(sudo mktemp "$dest.new.XXXXXXXX")
rollback() {
    trap - ERR INT TERM HUP
    sudo rm -f "$staged"
    if [[ -n "$backup" ]]; then
        sudo cp -p "$backup" "$dest"
    else
        sudo rm -f "$dest"
    fi
    sudo /usr/sbin/nginx -t && sudo systemctl reload nginx
    echo '更新失败，已撤销本次路由变更。' >&2
    exit 1
}
trap rollback ERR INT TERM HUP
sudo install -m 0644 nginx.conf "$staged"
sudo mv -T "$staged" "$dest"
sudo /usr/sbin/nginx -t
sudo systemctl reload nginx
trap - ERR INT TERM HUP
