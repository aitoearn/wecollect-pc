"""桌面端 Playwright 浏览器检测与自动安装"""

from __future__ import annotations

import os
import subprocess
import threading
from pathlib import Path

from core.print import print_error, print_info, print_success, print_warning

_install_lock = threading.Lock()
_install_checked = False


SUPPORTED_BROWSER_TYPES = ("webkit", "chromium", "firefox")


def get_browsers_path() -> str:
    return os.environ.get("PLAYWRIGHT_BROWSERS_PATH", "").strip()


def _dir_looks_like_browser(browser_type: str, browser_dir: Path) -> bool:
    """判断 Playwright 浏览器目录是否可用（各引擎目录结构不同）"""
    if (browser_dir / "pw_run.sh").exists() or (browser_dir / "pw_run.bat").exists():
        return True
    name = browser_type.lower()
    if name == "chromium":
        # chromium-* 或 chromium_headless_shell-*
        for pattern in (
            "chrome-mac/Chromium.app",
            "chrome-mac/headless_shell",
            "chrome-linux/chrome",
            "chrome-linux/headless_shell",
            "chrome-win/chrome.exe",
            "chrome-win/headless_shell.exe",
        ):
            if (browser_dir / pattern).exists():
                return True
        # headless_shell 独立目录
        if browser_dir.name.startswith("chromium_headless_shell-"):
            return any(browser_dir.rglob("headless_shell*"))
    if name == "firefox":
        for pattern in (
            "firefox/Nightly.app",
            "firefox/firefox",
            "firefox/firefox.exe",
        ):
            if (browser_dir / pattern).exists():
                return True
    return False


def is_playwright_browser_installed(browser_type: str = "webkit") -> bool:
    """检查指定浏览器是否已下载到 PLAYWRIGHT_BROWSERS_PATH"""
    browsers_path = get_browsers_path()
    if not browsers_path:
        return False

    root = Path(browsers_path)
    if not root.is_dir():
        return False

    name = (browser_type or "webkit").strip().lower()
    prefixes = [f"{name}-"]
    if name == "chromium":
        prefixes.append("chromium_headless_shell-")

    for child in root.iterdir():
        if not child.is_dir():
            continue
        if not any(child.name.startswith(prefix) for prefix in prefixes):
            continue
        if _dir_looks_like_browser(name, child):
            return True
    return False


def list_installed_playwright_browsers() -> list[str]:
    """返回当前已安装的浏览器类型列表（按偏好顺序）"""
    return [bt for bt in SUPPORTED_BROWSER_TYPES if is_playwright_browser_installed(bt)]


def resolve_playwright_browser_type(preferred: str | None = None) -> str:
    """
    解析实际可用的 Playwright 浏览器：
    优先 preferred；不可用则回退到已安装的浏览器；都没有则返回 preferred（或 webkit）。
    """
    preferred_name = (preferred or "webkit").strip().lower()
    if preferred_name not in SUPPORTED_BROWSER_TYPES:
        preferred_name = "webkit"

    if is_playwright_browser_installed(preferred_name):
        return preferred_name

    installed = list_installed_playwright_browsers()
    if installed:
        fallback = installed[0]
        print_warning(
            f"配置的 Playwright 浏览器「{preferred_name}」未安装，"
            f"自动改用已安装的「{fallback}」"
        )
        return fallback
    return preferred_name


def resolve_and_ensure_playwright_browser(preferred: str | None = None) -> str:
    """解析可用浏览器；若都不存在则尝试安装 preferred（失败再试 webkit）"""
    browser_type = resolve_playwright_browser_type(preferred)
    if is_playwright_browser_installed(browser_type):
        return browser_type

    # 桌面端目录为空时，先装配置项，再回退 webkit
    for candidate in (browser_type, "webkit", "chromium", "firefox"):
        if ensure_playwright_browser_blocking(candidate):
            if candidate != (preferred or "").strip().lower():
                print_warning(f"已安装并改用 Playwright 浏览器「{candidate}」")
            return candidate
    return browser_type


def install_playwright_browser(browser_type: str = "webkit") -> bool:
    """下载安装 Playwright 浏览器到 PLAYWRIGHT_BROWSERS_PATH"""
    browsers_path = get_browsers_path()
    if not browsers_path:
        print_warning("未设置 PLAYWRIGHT_BROWSERS_PATH，无法安装 Playwright 浏览器")
        return False

    os.makedirs(browsers_path, exist_ok=True)
    print_info(f"正在安装 Playwright {browser_type} 浏览器（首次使用需下载约 70MB，请稍候）…")

    try:
        from playwright._impl._driver import compute_driver_executable, get_driver_env

        driver_executable, driver_cli = compute_driver_executable()
        env = get_driver_env()
        env["PLAYWRIGHT_BROWSERS_PATH"] = browsers_path
        completed = subprocess.run(
            [driver_executable, driver_cli, "install", browser_type],
            env=env,
            check=False,
        )
        if completed.returncode == 0 and is_playwright_browser_installed(browser_type):
            print_success(f"Playwright {browser_type} 浏览器安装完成: {browsers_path}")
            return True

        print_error(f"Playwright {browser_type} 浏览器安装失败，退出码: {completed.returncode}")
        return False
    except Exception as exc:
        print_error(f"Playwright {browser_type} 浏览器安装异常: {exc}")
        return False


def ensure_playwright_browser(browser_type: str = "webkit", *, background: bool = False) -> None:
    """确保浏览器已安装；background=True 时在后台线程安装"""
    global _install_checked

    if is_playwright_browser_installed(browser_type):
        _install_checked = True
        return

    def _install() -> None:
        global _install_checked
        with _install_lock:
            if is_playwright_browser_installed(browser_type):
                _install_checked = True
                return
            install_playwright_browser(browser_type)
            _install_checked = is_playwright_browser_installed(browser_type)

    if background:
        threading.Thread(target=_install, daemon=True, name="playwright-install").start()
        return

    _install()


def ensure_playwright_browser_blocking(browser_type: str = "webkit") -> bool:
    """阻塞式确保浏览器可用，供首次抓取前调用"""
    if is_playwright_browser_installed(browser_type):
        return True

    with _install_lock:
        if is_playwright_browser_installed(browser_type):
            return True
        return install_playwright_browser(browser_type)


def bootstrap_desktop_playwright() -> None:
    """桌面版启动时预检查 Playwright 浏览器（按配置优先，缺失则装 webkit）"""
    if os.environ.get("WERSS_DESKTOP") != "1":
        return
    if not get_browsers_path():
        return
    preferred = "webkit"
    try:
        from core.config import cfg

        preferred = str(cfg.get("gather.browser_type", "webkit") or "webkit")
    except Exception:
        preferred = "webkit"

    # 已有任一浏览器即可；否则后台安装配置项（失败时再装 webkit）
    if list_installed_playwright_browsers():
        return

    def _install_preferred_or_webkit() -> None:
        if ensure_playwright_browser_blocking(preferred):
            return
        if preferred != "webkit":
            ensure_playwright_browser_blocking("webkit")

    threading.Thread(
        target=_install_preferred_or_webkit,
        daemon=True,
        name="playwright-install",
    ).start()
