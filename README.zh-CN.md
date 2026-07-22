<div align=center>
<img src="static/logo.svg" alt="WeCollect Logo" width="20%">
<h1>WeCollect - 微信公众号订阅助手</h1>

[![Python Version](https://img.shields.io/badge/python-3.13.1+-red.svg)]()
[![License](https://img.shields.io/badge/license-MIT-green.svg)]()
[![Version](https://img.shields.io/badge/version-1.0.1-blue.svg)]()

[English](./README.md)

**Electron 桌面客户端**，内置 Python 后端，适合在个人电脑上订阅、阅读与导出公众号文章。

</div>

## 快速开始

1. 从 [Releases](https://github.com/aitoearn/wecollect-pc/releases) 下载安装包（macOS `.dmg` / Windows `.exe`）
2. 安装并启动 **WeCollect**
3. **无需登录账号**；进入「微信状态」完成扫码授权后即可添加订阅

自行构建：

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt pyinstaller
python scripts/build_electron.py
# macOS 产物示例：electron/dist/WeCollect-*-arm64.dmg
```

> 新版本通过 GitHub Releases 获取安装包；应用内不再提供「检查更新」。

## 关于本项目

基于开源项目 [rachelos/we-mp-rss](https://github.com/rachelos/we-mp-rss) 二次开发，在公众号采集与 RSS 能力之上增加 Electron 桌面壳、免登体验、可配置导出目录、Markdown 图片本地化等。感谢原作者与社区贡献者。

本仓库为 [aitoearn/wecollect-pc](https://github.com/aitoearn/wecollect-pc)，产品名 **WeCollect**；上游开源项目为 `rachelos/we-mp-rss`。

## 功能特性

- 微信公众号内容抓取与正文补全
- RSS / Atom 等订阅输出，兼容常见 RSS 客户端
- Vue 3 管理界面（文章列表、订阅、导出、系统信息等）
- 定时任务与消息任务（Webhook / 钉钉 / 飞书等）
- 多数据库：默认 SQLite，可选 MySQL / PostgreSQL
- 多种采集驱动（app / web / api）
- 授权过期提醒与微信扫码授权
- 导出 md / docx / pdf / json / csv（桌面版可自选文件夹）
- Markdown 导出可将图片本地化到 `_assets` 并打入 zip
- **桌面客户端（Electron）**：内嵌后端、本地数据目录、桌面免登
- HTML 内容过滤规则（全局 / 公众号专属）
- 多主题与响应式布局（桌面 / 移动）
- 环境异常统计、任务队列查看
- 消息任务支持自定义 Headers / Cookies

## 界面截图

- 主界面  
<img src="docs/主界面.png" alt="主界面" width="80%"/><br/>
- 扫码授权  
<img src="docs/扫码授权.png" alt="扫码授权" width="80%"/><br/>
- 添加订阅  
<img src="docs/添加订阅.png" alt="添加订阅" width="80%"/><br/>
- RSS 客户端示例  
<img src="docs/folo.webp" alt="RSS 客户端" width="80%"/><br/>

## 系统架构

```
桌面客户端（Electron / WeCollect）
  └─ 内嵌 Python 后端（FastAPI + 定时任务）
       └─ Vue 3 界面（构建产物 static/）
```

- 后端：Python + FastAPI
- 前端：Vue 3 + Vite（`web_ui/`）
- 桌面壳：Electron（`electron/`）
- 数据库：SQLite（默认）/ MySQL / PostgreSQL

<img src="docs/架构原理.png" alt="架构原理" width="80%"/>

## 桌面版数据目录

| 系统 | 路径 |
|------|------|
| macOS | `~/Library/Application Support/we-mp-rss-desktop/we-mp-rss/` |
| Windows | `%APPDATA%/we-mp-rss-desktop/we-mp-rss/` |
| Linux | `~/.config/we-mp-rss-desktop/we-mp-rss/` |

目录内含：`config.yaml`、SQLite（`data/db.db`）、导出记录、Playwright 浏览器缓存等。

### 自定义默认导出目录

编辑数据目录下的 `export_prefs.json`：

```json
{
  "defaultExportDir": "/你的/导出/目录",
  "lastExportDir": "/你的/导出/目录"
}
```

也可在 `config.yaml` 设置 `export.default_dir`，或使用环境变量 `WERSS_EXPORT_DIR`。

## 安装与开发

### 桌面版开发

```bash
git clone https://github.com/aitoearn/wecollect-pc.git
cd wecollect-pc
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 建议使用 conda 环境（如 werss）亦可
cd web_ui && npm install && npm run build && cd ..
python scripts/build.py   # 构建前端并同步到 static/

cd electron && npm install && npm run dev
```

`npm run dev` 会拉起内嵌后端并打开桌面窗口。

### 桌面版打包

```bash
source .venv/bin/activate
pip install pyinstaller
python scripts/build_electron.py                 # 完整构建
python scripts/build_electron.py --skip-frontend # 仅后端 + Electron
```

产物在 `electron/dist/`，可由 CI 上传至 GitHub Releases。

### 源码开发（可选，浏览器访问）

环境：Python >= 3.13.1，Node >= 20

```bash
git clone https://github.com/aitoearn/wecollect-pc.git
cd wecollect-pc
pip install -r requirements.txt
cp config.example.yaml config.yaml
python main.py -job True -init True
```

前端：

```bash
cd web_ui
npm install
npm run dev
# http://localhost:3000
```

## 使用说明

1. 启动 WeCollect（桌面版无需账号登录）。
2. 打开「微信状态」，完成扫码授权。
3. 添加公众号订阅；等待定时任务或手动触发采集。
4. 在文章列表阅读、收藏，或批量导出。
5. 「系统」页可查看当前版本、资源与文章统计。

### 文章导出

| 选项 | 说明 |
|------|------|
| 格式 | PDF、Markdown、Word、JSON、Excel 等，可多选 |
| 默认目录 | `数据目录/data/docs/{公众号ID}/`，亦可在「导出记录」下载 |
| 自选文件夹 | 桌面版可选本地目录（如 Obsidian 库） |
| 移除图片 | Markdown 不勾选时会下载图片到 `{文章名}_assets/` |

### API 访问

桌面版默认免登，HTTP 默认监听 `127.0.0.1`。本机可直接调用管理 API。请勿在无鉴权情况下将 `host` 改为 `0.0.0.0` 对局域网开放。

## HTML 内容过滤规则

支持全局规则与公众号专属规则：按 ID / Class / CSS 选择器 / 属性 / 正则清理广告与无关节点。在界面「过滤规则」中配置。

## 常见问题

- **如何升级桌面版？**  
  到 [Releases](https://github.com/aitoearn/wecollect-pc/releases) 下载新安装包覆盖安装；应用内无检查更新入口。

- **导出文件在哪？**  
  默认在数据目录 `data/docs/{公众号ID}/`，或 `export_prefs.json` / 导出时自选路径。

- **PDF 失败？**  
  需 Playwright 浏览器就绪且文章已采集正文；界面会提示原因。

- **如何改数据库？**  
  修改数据目录中的 `config.yaml` 的 `db`，或环境变量 `DB`。

- **数据库连接示例**  
  - SQLite：`sqlite:///data/db.db`  
  - PostgreSQL：`postgresql://user:pass@host/db`  
  - MySQL：`mysql+pymysql://user:pass@host/db?charset=utf8mb4`

## 主要配置（节选）

更多项见 `config.example.yaml`。常用环境变量 / 配置：

| 项 | 说明 |
|----|------|
| `PORT` | API 端口，默认 `8001` |
| `DB` | 数据库连接串 |
| `ENABLE_JOB` | 是否启用定时任务 |
| `GATHER.MODEL` | 采集模式（app / web / api） |
| `WERSS_EXPORT_DIR` | 默认导出根目录 |
| `WERSS_DESKTOP` | 桌面模式标记（由 Electron 注入） |

## License

MIT
