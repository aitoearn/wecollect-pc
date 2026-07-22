"""微信扫码授权相关接口（桌面版无账号登录）"""
from fastapi import APIRouter, HTTPException, status
from .base import success_response, error_response
from driver.base import WX_API
from core.config import set_config, cfg
from driver.success import Success

router = APIRouter(prefix="/auth", tags=["微信授权"])

def ApiSuccess(data):
    if data is not None:
        print("\n登录结果:")
        print(f"Token: {data['token']}")
        set_config("token", data["token"])
        cfg.reload()
    else:
        print("\n登录失败，请检查上述错误信息")

@router.get("/qr/code", summary="获取登录二维码")
async def get_qrcode():
    code_url = WX_API.GetCode(Success)
    return success_response(code_url)

@router.get("/qr/image", summary="获取登录二维码图片")
async def qr_image():
    return success_response(WX_API.GetHasCode())

@router.get("/qr/status", summary="获取扫描状态")
async def qr_status():
    return success_response(WX_API.QrStatus())

@router.get("/qr/over", summary="扫码完成")
async def qr_success():
    return success_response(await WX_API.Close())

@router.post("/switch", summary="切换微信账号")
async def switch_wechat_account():
    """在已登录的微信公众平台会话中切换到其他公众号/服务号。"""
    try:
        result = await WX_API.switch_account()
        if not result:
            return error_response(
                code=50001,
                message="切换账号失败：请先扫码授权，并确认当前微信下有其他可切换的公众号",
                data=False,
            )
        return success_response(True, "切换账号成功")
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_response(code=50001, message=f"切换账号失败: {str(e)}"),
        )
