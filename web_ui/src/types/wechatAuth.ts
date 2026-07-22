import type { InjectionKey, Ref } from 'vue'

export type WechatAuthState = 'authorized' | 'unauthorized' | 'unknown'

export type WechatLoginInfo = {
  ext_data?: {
    wx_logo?: string
    wx_app_name?: string
    wx_read_yesterday?: number
    wx_share_yesterday?: number
  }
  expiry?: {
    expiry_time?: string
  }
}

export type WechatAuthContext = {
  hasWxLoggedIn: Readonly<Ref<boolean>>
  wxLoginInfo: Readonly<Ref<WechatLoginInfo | null>>
  authState: Readonly<Ref<WechatAuthState>>
  showAuthQrcode: () => void
  showWxAccountInfo: () => void
  refreshAuthStatus: () => Promise<void>
}

export const WECHAT_AUTH_CONTEXT_KEY: InjectionKey<WechatAuthContext> = Symbol('werss-wechat-auth')
