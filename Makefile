# 在本仓库根目录运行 make，或使用 make -C 项目目录。
.NOTPARALLEL:
.PHONY: help install dev dev-api dev-web test build nginx services activate deploy start stop restart status logs disable check

help:
	@echo '/pratise-intonation/   dev 5173   api 8000'
	@echo 'install  dev  dev-api  dev-web  test  build  nginx  deploy  activate'
	@echo 'services  start  stop  restart  status  logs  disable  check'

install:
	cd server && uv sync --locked
	cd client && ../deploy/node npm ci

test:
	cd server && .venv/bin/python -m pytest -q
	cd client && ../deploy/node npm test

build:
	cd client && ../deploy/node npm run build

nginx:
	@bash deploy/nginx.sh

deploy: build activate

activate: nginx
	@python3 -B deploy/manage.py activate

dev dev-api dev-web services start stop restart status logs disable check:
	@python3 -B deploy/manage.py $@
