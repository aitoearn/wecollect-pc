import sys
import asyncio

# Windows 需要使用 ProactorEventLoop 以支持 Playwright 子进程
if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

import uvicorn
from core.print import print_warning, print_info, print_success
import threading
from driver.auth import start_auth_service
import os


def resolve_uvicorn_app(auto_reload: bool):
    """解析 uvicorn 应用目标。PyInstaller 打包后无法通过字符串动态导入 web 模块。"""
    if auto_reload and not getattr(sys, "frozen", False):
        return "web:app"
    from web import app

    return app


def run():
    from core.config import cfg

    if cfg.get("redis.server.enabled", False):
        from tools.redis_server import run_redis_server
        run_redis_server(config_path=cfg.config_path)

    print("环境变量:")
    for k,v in os.environ.items():
        print(f"{k}={v}")
    if cfg.args.init=="True":
        import init_sys as init
        init.init()
    start_auth_service()

    from core.playwright_bootstrap import bootstrap_desktop_playwright

    bootstrap_desktop_playwright()

    if  cfg.args.job =="True" and cfg.get("server.enable_job",False):
        from jobs import start_job
        threading.Thread(target=start_job,daemon=False).start()
        print_success("已开启定时任务")
    else:
        print_warning("未开启定时任务")
    
    if cfg.get("gather.content_auto_check",False):
        from jobs import start_fix_article
        start_fix_article()
        print_success("已开启自动修正文章任务")
    else:
        print_warning("未开启自动修正文章任务")
    
    # 启动文章统计定时刷新任务
    if cfg.get("server.article_stats_refresh_enabled", False):  # 默认关闭
        from jobs.mps import start_article_stats_refresh
        start_article_stats_refresh()
    else:
        print_warning("文章统计定时刷新任务未启用")
    
    print("启动服务器")
    AutoReload=cfg.get("server.auto_reload",False)
    thread=cfg.get("server.threads",1)
    reload_dirs = ["apis", "core", "driver", "jobs", "tools", "web_ui"]
    
    # Windows 上禁用 reload 模式，因为会导致事件循环问题
    if sys.platform == 'win32' and AutoReload:
        print_warning("Windows 平台上禁用 reload 模式以确保 Playwright 正常工作")
        AutoReload = False
    
    app_target = resolve_uvicorn_app(AutoReload)
    # 桌面免登：默认仅本机监听；可通过配置 host 覆盖（勿对局域网开放）
    listen_host = str(cfg.get("host", "127.0.0.1") or "127.0.0.1")
    listen_port = int(cfg.get("port", 8001))

    # Windows 上使用自定义配置确保 ProactorEventLoop
    if sys.platform == 'win32':
        # 使用 uvicorn 的 Config 和 Server 类来控制事件循环
        config = uvicorn.Config(
            app_target,
            host=listen_host,
            port=listen_port,
            reload=False,
            reload_dirs=reload_dirs,
            reload_excludes=['static', 'data', 'node_modules', '*.pnpm*'],
            workers=thread,
        )
        server = uvicorn.Server(config)
        
        # 确保使用 ProactorEventLoop
        if not isinstance(asyncio.get_event_loop(), asyncio.ProactorEventLoop):
            asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        asyncio.run(server.serve())
    else:
        uvicorn.run(
            app_target,
            host=listen_host,
            port=listen_port,
            reload=AutoReload and not getattr(sys, "frozen", False),
            reload_dirs=reload_dirs,
            reload_excludes=['static', 'data', 'node_modules', '*.pnpm*'],
            workers=thread,
        )


if __name__ == '__main__':
    run()
