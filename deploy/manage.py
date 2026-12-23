"""本仓库的前台开发、发布和用户服务管理。"""
import os
import shutil
import signal
import subprocess as sp
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CLIENT = ROOT / "client"
SERVER = ROOT / "server"
NODE = HERE / "node"
UNIT_DIR = Path(os.getenv("XDG_CONFIG_HOME", Path.home() / ".config")) / "systemd/user"
SLUG = "pratise-intonation"
API_PORT = 8000
HEALTH = "/api/health"
ROLES = ['api']
UNITS = [f"webapps-{SLUG}-{role}.service" for role in ROLES]


def run(*args, cwd=None):
    sp.run(args, cwd=cwd, check=True)


def systemctl(*args):
    run("systemctl", "--user", *args)


def active(unit):
    return bool(shutil.which("systemctl")) and sp.run(["systemctl", "--user", "is-active", "--quiet", unit],
                  stderr=sp.DEVNULL).returncode == 0


def develop(action):
    children = []
    api_running = active(UNITS[0])
    if action == "dev-api" and api_running:
        sys.exit(f"{UNITS[0]} 正在运行，调试后端前先停止它。")
    try:
        if action != "dev-web":
            if api_running:
                print(f"复用 {UNITS[0]}", flush=True)
            else:
                command = [SERVER / ".venv/bin/python", "-m", "uvicorn", "app.main:app",
                           "--host", "127.0.0.1", "--port", str(API_PORT), "--reload", "--reload-dir", "app"]
                children.append(sp.Popen(command, cwd=SERVER, start_new_session=True))
        if action != "dev-api":
            command = [NODE, "npm", "run", "dev"]
            children.append(sp.Popen(command, cwd=CLIENT, start_new_session=True))
        while all(p.poll() is None for p in children):
            time.sleep(0.2)
        sys.exit(next(p.returncode for p in children if p.returncode is not None))
    finally:
        # npm、Vite 和 uvicorn reloader 会派生子进程，只清理本次创建的进程组。
        for p in children:
            try:
                os.killpg(p.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
        for p in children:
            try:
                p.wait(5)
            except sp.TimeoutExpired:
                os.killpg(p.pid, signal.SIGKILL)
                p.wait()


def publish():
    src = CLIENT / "dist"
    dest = Path("/var/www") / SLUG
    entry = src / "index.html"
    if not entry.is_file():
        sys.exit(f"缺少 {entry}，请先 make build")
    dest.mkdir(exist_ok=True, parents=True)
    # 保留旧的哈希文件。最后替换入口，避免加载到尚未复制的资源。
    for path in [*sorted(p for p in src.rglob("*") if p.is_file() and p != entry), entry]:
        target = dest / path.relative_to(src)
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
            copy = Path(tmp) / path.name
            shutil.copyfile(path, copy)
            copy.chmod(0o644)
            copy.replace(target)


def check_url(url, timeout=0):
    deadline = time.monotonic() + timeout
    http = build_opener(ProxyHandler({}))
    while True:
        try:
            with http.open(url, timeout=3) as response:
                if "/api/" in url and response.headers.get_content_type() != "application/json":
                    raise OSError("API 返回的不是 JSON，请检查代理")
                print(response.status, url, flush=True)
                return
        except OSError as exc:
            if time.monotonic() >= deadline:
                sys.exit(f"{url} 检查失败，使用 make logs 排查。{exc}")
            time.sleep(0.5)


def install_services():
    systemctl("show", "--property=Version")
    UNIT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=UNIT_DIR) as tmp:
        for role, unit in zip(ROLES, UNITS):
            template = (HERE / f"{role}.service.in").read_text()
            if "@NODE@" in template:
                node = sp.check_output([NODE, "node", "-p", "process.execPath"],
                                       cwd=SERVER if role == "api" else CLIENT, text=True)
                template = template.replace("@NODE@", node.strip().replace("%", "%%"))
            text = template.replace("@ROOT@", str(ROOT).replace("%", "%%"))
            (Path(tmp) / unit).write_text(text)
        for unit in UNITS:
            (Path(tmp) / unit).replace(UNIT_DIR / unit)
    systemctl("daemon-reload")
    systemctl("enable", *UNITS)


def main(action):
    if action.startswith("dev"):
        return develop(action)
    if action == "logs":
        return run("journalctl", "--user", "-n", "80", "-f", *["-u" + u for u in UNITS])
    if action in ("stop", "status", "disable"):
        return systemctl(action, "--now" if action == "disable" else "--no-pager", *UNITS)
    if action == "check":
        check_url(f"http://127.0.0.1/{SLUG}/")
        return check_url(f"http://127.0.0.1/{SLUG}{HEALTH}")
    if action in ("activate", "services"):
        if not os.access(SERVER / ".venv/bin/python", os.X_OK):
            sys.exit("缺少后端虚拟环境，请先 make install")
        install_services()
        if action == "services":
            return
        publish()
        action = "restart"
    if action not in ("start", "restart"):
        sys.exit("未知命令，请运行 make help")
    systemctl(action, *UNITS)
    check_url(f"http://127.0.0.1:{API_PORT}{HEALTH}", 20)
    for unit in UNITS:
        if not active(unit):
            sys.exit(f"{unit} 未正常运行，请检查日志与端口占用。")


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    signal.signal(signal.SIGHUP, lambda *_: sys.exit(129))
    try:
        main(sys.argv[1])
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, sp.CalledProcessError) as error:
        sys.exit(str(error))
