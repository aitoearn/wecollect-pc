<div align=center>
<img src="static/logo.svg" alt="WeCollect Logo" width="20%">
<h1>WeCollect - WeChat Official Account Subscription Assistant</h1>

[![Python Version](https://img.shields.io/badge/python-3.13.1+-red.svg)]()
[![License](https://img.shields.io/badge/license-MIT-green.svg)]()
[![Version](https://img.shields.io/badge/version-1.0.1-blue.svg)]()

[中文](README.zh-CN.md)

**Electron desktop client** with a bundled Python backend — subscribe to, read, and export WeChat Official Account articles on your PC.

</div>

## Quick Start

1. Download the installer from [Releases](https://github.com/aitoearn/wecollect-pc/releases) (macOS `.dmg` / Windows `.exe`)
2. Install and launch **WeCollect**
3. **No account login required** — open WeChat Status, complete QR authorization, then add subscriptions

Build from source:

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt pyinstaller
python scripts/build_electron.py
# macOS example: electron/dist/WeCollect-*-arm64.dmg
```

> Get new versions from GitHub Releases. In-app “Check for updates” has been removed.

## About

This project is a fork of [rachelos/we-mp-rss](https://github.com/rachelos/we-mp-rss). On top of RSS and scraping, it adds an Electron desktop shell, desktop no-auth UX, configurable export directories, Markdown image localization, and more. Thanks to the original author and contributors.

This repository is [aitoearn/wecollect-pc](https://github.com/aitoearn/wecollect-pc); the product name is **WeCollect**. Upstream open-source project: `rachelos/we-mp-rss`.

## Features

- WeChat Official Account scraping and full-text fetch
- RSS / Atom feeds for common readers
- Vue 3 admin UI (articles, subscriptions, export, system info)
- Scheduled jobs and message tasks (Webhook / DingTalk / Feishu, etc.)
- Databases: SQLite by default; MySQL / PostgreSQL optional
- Multiple gather drivers (app / web / api)
- Authorization expiry reminders and WeChat QR login
- Export to md / docx / pdf / json / csv (desktop folder picker)
- Markdown export can localize images into `_assets` and zip them
- **Electron desktop app**: embedded backend, local data dir, no-auth desktop mode
- HTML filter rules (global / per-account)
- Themes and responsive layout
- Environment exception stats and task queue view
- Custom Headers / Cookies on message tasks

## Screenshots

- Main UI  
<img src="docs/主界面.png" alt="Main UI" width="80%"/><br/>
- QR authorization  
<img src="docs/扫码授权.png" alt="QR authorization" width="80%"/><br/>
- Add subscription  
<img src="docs/添加订阅.png" alt="Add subscription" width="80%"/><br/>
- RSS client example  
<img src="docs/folo.webp" alt="RSS client" width="80%"/><br/>

## Architecture

```
Desktop client (Electron / WeCollect)
  └─ Embedded Python backend (FastAPI + jobs)
       └─ Vue 3 UI (built into static/)
```

- Backend: Python + FastAPI
- Frontend: Vue 3 + Vite (`web_ui/`)
- Desktop shell: Electron (`electron/`)
- Database: SQLite (default) / MySQL / PostgreSQL

<img src="docs/架构原理.png" alt="Architecture" width="80%"/>

## Desktop Data Directory

| OS | Path |
|----|------|
| macOS | `~/Library/Application Support/we-mp-rss-desktop/we-mp-rss/` |
| Windows | `%APPDATA%/we-mp-rss-desktop/we-mp-rss/` |
| Linux | `~/.config/we-mp-rss-desktop/we-mp-rss/` |

Contains `config.yaml`, SQLite (`data/db.db`), export history, Playwright browser cache, etc.

### Custom default export directory

Edit `export_prefs.json` in the data directory:

```json
{
  "defaultExportDir": "/your/export/path",
  "lastExportDir": "/your/export/path"
}
```

Or set `export.default_dir` in `config.yaml`, or `WERSS_EXPORT_DIR`.

## Install & Development

### Desktop development

```bash
git clone https://github.com/aitoearn/wecollect-pc.git
cd wecollect-pc
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

cd web_ui && npm install && npm run build && cd ..
python scripts/build.py   # build frontend into static/

cd electron && npm install && npm run dev
```

`npm run dev` starts the embedded backend and opens the desktop window.

### Desktop packaging

```bash
source .venv/bin/activate
pip install pyinstaller
python scripts/build_electron.py                 # full build
python scripts/build_electron.py --skip-frontend # backend + Electron only
```

Artifacts land in `electron/dist/` and can be published to GitHub Releases via CI.

### Source development (optional, browser)

Requires Python >= 3.13.1 and Node >= 20.

```bash
git clone https://github.com/aitoearn/wecollect-pc.git
cd wecollect-pc
pip install -r requirements.txt
cp config.example.yaml config.yaml
python main.py -job True -init True
```

Frontend:

```bash
cd web_ui
npm install
npm run dev
# http://localhost:3000
```

## Usage

1. Launch WeCollect (no account login on desktop).
2. Open **WeChat Status** and complete QR authorization.
3. Add subscriptions; wait for jobs or trigger collection manually.
4. Read, favorite, or batch-export from the article list.
5. **System** shows app version, resources, and article stats.

### Article export

| Option | Description |
|--------|-------------|
| Formats | PDF, Markdown, Word, JSON, Excel, etc. |
| Default dir | `data/docs/{account-id}/` under the data directory |
| Custom folder | Desktop can pick a local path (e.g. Obsidian vault) |
| Strip images | Without this, Markdown downloads images to `{title}_assets/` |

### API access

Desktop mode skips login; HTTP listens on `127.0.0.1` by default. Call management APIs locally. Do not expose `0.0.0.0` without authentication.

## HTML filter rules

Global or per-account rules: remove nodes by ID / Class / CSS selector / attribute / regex. Configure under **Filter Rules** in the UI.

## FAQ

- **How do I upgrade?**  
  Download a new installer from [Releases](https://github.com/aitoearn/wecollect-pc/releases). There is no in-app updater.

- **Where are exports?**  
  Default: `data/docs/{account-id}/` under the data directory, or paths from `export_prefs.json` / the folder picker.

- **PDF failed?**  
  Playwright browsers must be ready and the article body must be fetched; the UI shows the reason.

- **Change database?**  
  Edit `db` in `config.yaml` under the data directory, or set `DB`.

- **Connection examples**  
  - SQLite: `sqlite:///data/db.db`  
  - PostgreSQL: `postgresql://user:pass@host/db`  
  - MySQL: `mysql+pymysql://user:pass@host/db?charset=utf8mb4`

## Configuration (selected)

See `config.example.yaml` for the full list. Common settings:

| Key | Description |
|-----|-------------|
| `PORT` | API port (default `8001`) |
| `DB` | Database URL |
| `ENABLE_JOB` | Enable scheduled jobs |
| `GATHER.MODEL` | Gather mode (`app` / `web` / `api`) |
| `WERSS_EXPORT_DIR` | Default export root |
| `WERSS_DESKTOP` | Desktop mode flag (set by Electron) |

## License

MIT
