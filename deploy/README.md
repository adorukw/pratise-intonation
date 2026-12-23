# pratise-intonation 部署指南

在仓库根目录运行命令。需要 GNU Make、Bash、Python 3、Node 26 和 npm。FastAPI 后端还需要 uv。正式部署使用 Debian 风格的 Nginx 目录和用户级 systemd。请用普通用户执行 make。

| 入口 | 位置 |
| --- | --- |
| Nginx | `/pratise-intonation/` |
| 开发前端 | `127.0.0.1:5173` |
| API | `127.0.0.1:8000` |
| 发布前端 | 静态目录 `/var/www/pratise-intonation/` |
| 用户服务 | `webapps-pratise-intonation-api.service` |
| 路由副本 | `/etc/nginx/apps-enabled/pratise-intonation.conf` |

本项目保留静态页面对所有来源开放的例外，API 继承网关访问限制。

## 日常操作

```bash
make install    # 首次安装或锁文件更新
make dev        # 联调，优先复用本项目正式 API
make deploy     # 构建、同步本站路由、安装并启动后台服务
make check      # 从 Nginx 检查页面和接口
```

- `make dev-web` 和 `make dev-api` 单独开发一端。调试后端前用 `make stop` 释放端口，退出后 `make start` 恢复正式服务。
- `make build` 仅构建。`make activate` 发布现有构建。`make services` 只安装并启用模板，之后用 `make restart` 让现有进程采用新配置。移动目录或更换 Node 版本后重新发布。
- `make status`、`make logs` 查看状态和日志。`make disable` 停止并取消服务自启，保留路由和发布文件。
- 只改 [nginx.conf](nginx.conf) 后执行 `make nginx`。若文件已同步会直接返回。修改时只替换本站副本，检查或重载失败会恢复原配置。路由文件安装为副本，直接编辑服务器上的副本会在下次发布时被覆盖。

## 新主机首次接入

已有 gateway 的主机跳过此节。本机旧站点须先完成整机切换。全新主机上，先确认端口 80 没有冲突的默认站点。用 `sudoedit /etc/nginx/sites-available/gateway` 写入下列最小网关。默认只允许本机及 SSH 转发，可在 deny 前添加获准的设备地址。

```nginx
server {
    listen 80;
    server_name _;
    root /var/www;
    index index.html;
    absolute_redirect off;
    allow 127.0.0.1;
    deny all;
    include /etc/nginx/apps-enabled/*.conf;
}
```

```bash
sudo install -d -m 0755 /etc/nginx/apps-enabled
sudo ln -s /etc/nginx/sites-available/gateway /etc/nginx/sites-enabled/gateway
sudo /usr/sbin/nginx -t && sudo systemctl reload nginx
sudo loginctl enable-linger "$(id -un)"
```

最后一条让用户服务在退出 SSH 后持续运行并在开机时启动。然后按上面的日常操作安装和发布。在开发电脑通过 `ssh -N -L 127.0.0.1:18080:127.0.0.1:80 server` 转发，打开 [本站](http://127.0.0.1:18080/pratise-intonation/)。把 server 换成实际 SSH 别名。
