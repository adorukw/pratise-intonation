# 项目协作约定

## 目录与开发

- 先阅读 README.md 和相关文档，执行 `git status --short` 查看已有改动。只修改本次任务涉及的文件，保留用户原有工作。
- 前端放 `client/`，后端放 `server/`，项目文档放 `docs/`，外部参考放 `references/`。依赖、锁文件、测试和脚本归所属端。本仓库的 Makefile 和 `deploy/` 独立管理部署，不依赖父目录。改动端口时同步更新开发代理、Nginx、服务模板和健康检查。
- 在项目根目录使用 `make install`、`make dev`、`make build`。按改动范围选择检查，完整项目检查入口是 `make test`。交付时说明实际执行的检查、结果和未验证项。
- 本地配置由 Git 忽略，变量变化同步更新所属端的 `.env.example`。密钥、运行数据、依赖目录、缓存和构建产物不入库。未经要求不发布、不推送。

## 文档与提交

- 相关任务先查阅 [外部参考](references/README.md)。新增外部资料时记录来源与用途，仅本机使用的文件放 `references/local/`。外部资料不占用项目文档编号。
- 功能、配置、目录或操作方式变化时，同步更新 `docs/` 对应中文文档和 README 导航。已有主题优先更新原文，保留原编号。
- 新文档取 `docs/` 内已有文件的最大数字编号加一，空目录从 1 开始。Markdown 和 HTML 共用编号，文件名采用 `编号_中文标题.md`，例如已有最大编号 3 时新增 `4_气息与钢琴带练.md`。
- 完成改动后，按目的分别暂存相关文件，检查 `git diff --cached`，再执行 `git commit -m "类型: 中文描述"`。代码和文档分开提交，避免一次暂存所有改动。用户另有提交要求时按其要求执行。
- 遵循 Conventional Commits。新增功能用 `feat`，修复用 `fix`，重构用 `refactor`，文档用 `docs`，测试用 `test`，构建用 `build`。可加作用域，如 `fix(client): 修复列表分页`。标题描述和正文使用中文，交付时列出提交号。

## 本项目约定

- Vue 入口在 `client/src/app/`，练习业务在 `client/src/modules/practice/`，音频资源在 `client/src/assets/`，全局样式在 `client/src/styles/`。测试在 `client/tests/` 下按 audio、domain 等模块组织，直接引用已有素材。
- 麦克风采集、音高分析和练习记录留在浏览器。修改音频或资源路径时兼顾开发页和离线单文件。FastAPI 入口是 `server/app/main.py`。
