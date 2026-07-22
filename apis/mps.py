from logging import info
from fastapi import APIRouter, Depends, HTTPException, status, Query, Body, UploadFile, File
from fastapi.responses import FileResponse
from fastapi.background import BackgroundTasks

from core.db import DB
from core.wx import search_Biz
from driver.wx import Wx
from .base import success_response, error_response
from datetime import datetime
from core.config import cfg
from core.res import save_avatar_locally
from core.models.feed import FEATURED_MP_ID
import io
import os
from jobs.article import UpdateArticle
from driver.wxarticle import WXArticleFetcher
import threading
router = APIRouter(prefix=f"/mps", tags=["公众号管理"])
# import core.db as db
# UPDB=db.Db("数据抓取")
# def UpdateArticle(art:dict):
#             return UPDB.add_article(art)

def _start_mp_article_sync(feed, start_page: int = 0, max_page: int | None = None) -> None:
    """后台拉取公众号文章列表（与手动刷新 /update 一致）"""
    page_count = max_page if max_page is not None else int(cfg.get("max_page", "2"))

    def sync():
        from core.wx import WxGather
        wx = WxGather().Model()
        wx.get_Articles(
            feed.faker_id,
            Mps_id=feed.id,
            Mps_title=feed.mp_name,
            CallBack=UpdateArticle,
            start_page=start_page,
            MaxPage=page_count)

    threading.Thread(target=sync, daemon=True).start()

@router.get("/search/{kw}", summary="搜索公众号")
async def search_mp(
    kw: str = "",
    limit: int = 10,
    offset: int = 0
):
    session = DB.get_session()
    try:
        result = search_Biz(kw,limit=limit,offset=offset)
        data={
            'list':result.get('list') if result is not None else [],
            'page':{
                'limit':limit,
                'offset':offset
            },
            'total':result.get('total') if result is not None else 0
        }
        return success_response(data)
    except Exception as e:
        print(f"搜索公众号错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message=f"搜索公众号失败,请重新扫码授权！")
        )

@router.get("", summary="获取公众号列表")
async def get_mps(
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    kw: str = Query(""),
    status: int = Query(None, description="状态筛选: 1=启用, 0=停用, 不传=全部")
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        query = session.query(Feed).filter(Feed.id != FEATURED_MP_ID)
        if kw:
            query = query.filter(Feed.mp_name.ilike(f"%{kw}%"))
        if status is not None:
            query = query.filter(Feed.status == status)
        total = query.count()
        mps = query.order_by(Feed.created_at.desc()).limit(limit).offset(offset).all()
        mps_list = [{
                "id": mp.id,
                "mp_name": mp.mp_name,
                "mp_cover": mp.mp_cover,
                "mp_intro": mp.mp_intro,
                "status": mp.status,
                "created_at": mp.created_at.isoformat()
            } for mp in mps]
        return success_response({
            "list": mps_list,
            "page": {
                "limit": limit,
                "offset": offset,
                "total": total
            },
            "total": total
        })
    except Exception as e:
        print(f"获取公众号列表错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="获取公众号列表失败"
            )
        )

def _eligible_for_sync(mp, sync_interval: int, now: int) -> tuple[bool, int]:
    """检查公众号是否满足同步间隔，返回 (可同步, 距上次更新秒数)"""
    update_time = mp.update_time
    if update_time is None:
        update_time = now - sync_interval
    time_span = now - int(update_time)
    return time_span >= sync_interval, time_span


def _start_all_mp_article_sync(feeds, start_page: int = 0, max_page: int | None = None) -> None:
    """后台按序同步多个公众号，避免并发打爆微信接口"""
    import time
    # 先拷贝字段，避免会话关闭后 ORM 对象失效
    jobs = [
        {"id": feed.id, "faker_id": feed.faker_id, "mp_name": feed.mp_name}
        for feed in feeds
    ]
    page_count = max_page if max_page is not None else int(cfg.get("max_page", "2"))

    def sync_all():
        from core.wx import WxGather
        for job in jobs:
            try:
                print(f"开始同步公众号文章: {job['mp_name']} ({job['id']})")
                wx = WxGather().Model()
                wx.get_Articles(
                    job["faker_id"],
                    Mps_id=job["id"],
                    Mps_title=job["mp_name"],
                    CallBack=UpdateArticle,
                    start_page=start_page,
                    MaxPage=page_count)
            except Exception as e:
                print(f"同步公众号文章失败: {job.get('mp_name', job.get('id'))} - {e}")
            # 轻微间隔，降低风控风险
            time.sleep(1)

    threading.Thread(target=sync_all, daemon=True).start()


@router.get("/update/{mp_id}", summary="更新公众号文章")
async def update_mps(
     mp_id: str,
     start_page: int = 0,
     end_page: int = 1
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        import time
        sync_interval = cfg.get("sync_interval", 60)
        now = int(time.time())

        # 一键同步全部已启用公众号（排除精选虚拟源）
        if mp_id in ("all", "ALL"):
            feeds = (
                session.query(Feed)
                .filter(Feed.id != FEATURED_MP_ID)
                .filter(Feed.status == 1)
                .all()
            )
            if not feeds:
                return error_response(
                    code=40401,
                    message="暂无已启用的公众号可同步"
                )
            to_sync = []
            skipped = 0
            for mp in feeds:
                ok, _ = _eligible_for_sync(mp, sync_interval, now)
                if not ok:
                    skipped += 1
                    continue
                to_sync.append(mp)
            if not to_sync:
                return error_response(
                    code=40402,
                    message="请不要频繁更新操作",
                    data={"skipped": skipped, "total": len(feeds)}
                )
            # 先更新 update_time，避免短时间重复触发全部同步
            for mp in to_sync:
                mp.update_time = now
            session.commit()
            _start_all_mp_article_sync(to_sync, start_page=start_page, max_page=end_page)
            print(f"已启动全部公众号同步: 排队 {len(to_sync)} 个，跳过 {skipped} 个")
            return success_response({
                "started": len(to_sync),
                "skipped": skipped,
                "total": len(feeds),
                "list": [],
            })

        mp = session.query(Feed).filter(Feed.id == mp_id).first()
        if not mp:
           return error_response(
                    code=40401,
                    message="请选择一个公众号"
                )
        ok, time_span = _eligible_for_sync(mp, sync_interval, now)
        if not ok:
           return error_response(
                    code=40402,
                    message="请不要频繁更新操作",
                    data={"time_span": time_span}
                )
        _start_mp_article_sync(mp, start_page=start_page, max_page=end_page)
        return success_response({
            "time_span": time_span,
            "list": [],
            "total": 0,
            "mps": mp
        })
    except Exception as e:
        print(f"更新公众号文章: {str(e)}",e)
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message=f"更新公众号文章{str(e)}"
            )
        )

@router.get("/{mp_id}", summary="获取公众号详情")
async def get_mp(
    mp_id: str,
    #
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        mp = session.query(Feed).filter(Feed.id == mp_id).first()
        if not mp:
            raise HTTPException(
                status_code=status.HTTP_201_CREATED,
                detail=error_response(
                    code=40401,
                    message="公众号不存在"
                )
            )
        return success_response(mp)
    except Exception as e:
        print(f"获取公众号详情错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="获取公众号详情失败"
            )
        )
@router.post("/by_article", summary="通过文章链接获取公众号详情")
async def get_mp_by_article(
    url: str=Query(..., min_length=1)
):
    try:
        info = await WXArticleFetcher().get_article_content(url)
        
        if not info:
            raise HTTPException(
                status_code=status.HTTP_201_CREATED,
                detail=error_response(
                    code=40401,
                    message="公众号不存在"
                )
            )
        return success_response(info)
    except Exception as e:
        print(f"获取公众号详情错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="请输入正确的公众号文章链接"
            )
        )

@router.post("", summary="添加公众号")
async def add_mp(
    mp_name: str = Body(..., min_length=1, max_length=255),
    mp_cover: str = Body(None, max_length=255),
    mp_id: str = Body(None, max_length=255),
    avatar: str = Body(None, max_length=500),
    mp_intro: str = Body(None, max_length=255)
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        import time
        now = datetime.now()
        
        import base64
        mpx_id = base64.b64decode(mp_id).decode("utf-8")
        local_avatar_path = f"{save_avatar_locally(avatar)}"
        
        # 检查公众号是否已存在
        existing_feed = session.query(Feed).filter(Feed.faker_id == mp_id).first()
        
        if existing_feed:
            # 更新现有记录
            existing_feed.mp_name = mp_name
            existing_feed.mp_cover = local_avatar_path
            existing_feed.mp_intro = mp_intro
            existing_feed.updated_at = now
        else:
            # 创建新的Feed记录
            new_feed = Feed(
                id=f"MP_WXS_{mpx_id}",
                mp_name=mp_name,
                mp_cover= local_avatar_path,
                mp_intro=mp_intro,
                status=1,  # 默认启用状态
                created_at=now,
                updated_at=now,
                faker_id=mp_id,
                update_time=0,
                sync_time=0)
            session.add(new_feed)
           
        session.commit()
        
        feed = existing_feed if existing_feed else new_feed
        # 首次添加时立即后台同步文章（与手动刷新行为一致）
        if not existing_feed:
            _start_mp_article_sync(feed)
            print(f"已启动新公众号文章同步: {mp_name} ({feed.id})")

        return success_response({
            "id": feed.id,
            "mp_name": feed.mp_name,
            "mp_cover": feed.mp_cover,
            "mp_intro": feed.mp_intro,
            "status": feed.status,
            "faker_id":mp_id,
            "created_at": feed.created_at.isoformat()
        })
    except Exception as e:
        session.rollback()
        print(f"添加公众号错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="添加公众号失败"
            )
        )

@router.delete("/{mp_id}", summary="删除订阅号")
async def delete_mp(
    mp_id: str
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        mp = session.query(Feed).filter(Feed.id == mp_id).first()
        if not mp:
            raise HTTPException(
                status_code=status.HTTP_201_CREATED,
                detail=error_response(
                    code=40401,
                    message="订阅号不存在"
                )
            )
        
        session.delete(mp)
        session.commit()
        return success_response({
            "message": "订阅号删除成功",
            "id": mp_id
        })
    except Exception as e:
        session.rollback()
        print(f"删除订阅号错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="删除订阅号失败"
            )
        )

@router.put("/{mp_id}", summary="更新订阅号状态")
async def update_mp_status(
    mp_id: str,
    mp_name: str = Body(None),
    mp_cover: str = Body(None),
    mp_intro: str = Body(None),
    status: int = Body(None)
):
    session = DB.get_session()
    try:
        from core.models.feed import Feed
        mp = session.query(Feed).filter(Feed.id == mp_id).first()
        if not mp:
            raise HTTPException(
                status_code=status.HTTP_201_CREATED,
                detail=error_response(
                    code=40401,
                    message="订阅号不存在"
                )
            )
        
        if mp_name is not None:
            mp.mp_name = mp_name
        if mp_cover is not None:
            mp.mp_cover = mp_cover
        if mp_intro is not None:
            mp.mp_intro = mp_intro
        if status is not None:
            mp.status = status
        
        mp.updated_at = datetime.now()
        session.commit()
        
        return success_response({
            "message": "更新成功",
            "id": mp_id,
            "status": mp.status
        })
    except Exception as e:
        session.rollback()
        print(f"更新订阅号错误: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_201_CREATED,
            detail=error_response(
                code=50001,
                message="更新订阅号失败"
            )
        )
