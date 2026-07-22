<template>
  <router-view />

  <a-modal v-model:visible="wxAccountVisible" title="公众号信息" :footer="false" :width="400">
    <div v-if="wxLoginInfo?.ext_data" class="wx-account-info">
      <div class="wx-account-header">
        <a-avatar :size="64" class="wx-account-avatar">
          <img
            v-if="wxLoginInfo.ext_data.wx_logo"
            :src="wxLoginInfo.ext_data.wx_logo"
            alt="公众号头像"
          >
          <icon-wechat v-else />
        </a-avatar>
        <div class="wx-account-name">
          {{ wxLoginInfo.ext_data.wx_app_name || '未知公众号' }}
        </div>
      </div>
      <a-descriptions :column="1" bordered size="small">
        <a-descriptions-item label="昨日阅读">
          {{ wxLoginInfo.ext_data.wx_read_yesterday || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="昨日分享">
          {{ wxLoginInfo.ext_data.wx_share_yesterday || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="授权状态">
          <a-tag :color="hasWxLoggedIn ? 'green' : 'red'">
            {{ hasWxLoggedIn ? '已授权' : '未授权' }}
          </a-tag>
        </a-descriptions-item>
        <a-descriptions-item v-if="wxLoginInfo.expiry?.expiry_time" label="到期时间">
          {{ wxLoginInfo.expiry.expiry_time }}
        </a-descriptions-item>
      </a-descriptions>
    </div>
    <div v-else class="wx-account-empty">
      <a-empty description="暂无公众号信息" />
    </div>
  </a-modal>

  <WechatAuthQrcode ref="qrcodeRef" @success="handleQrAuthSuccess" />
</template>

<script setup lang="ts">
import { nextTick, onMounted, provide, ref, watch } from 'vue'
import { Message } from '@arco-design/web-vue'
import { useRoute } from 'vue-router'
import { getSysInfo } from '@/api/sysInfo'
import WechatAuthQrcode from '@/components/WechatAuthQrcode.vue'
import {
  WECHAT_AUTH_CONTEXT_KEY,
} from '@/types/wechatAuth'
import type {
  WechatAuthContext,
  WechatAuthState,
  WechatLoginInfo,
} from '@/types/wechatAuth'
import { initBrowserNotification } from '@/utils/browserNotification'

type WechatAuthQrcodeExpose = {
  startAuth: () => void
}

const WX_AUTH_AUTO_PROMPT_KEY = 'wx_auth_auto_prompted'

const route = useRoute()
const qrcodeRef = ref<WechatAuthQrcodeExpose | null>(null)
const hasWxLoggedIn = ref(false)
const wxLoginInfo = ref<WechatLoginInfo | null>(null)
const authState = ref<WechatAuthState>('unknown')
const wxAccountVisible = ref(false)
let authRequestSequence = 0

const showAuthQrcode = () => {
  qrcodeRef.value?.startAuth()
}

const showWxAccountInfo = () => {
  wxAccountVisible.value = true
}

const refreshAuthStatus = async () => {
  const requestSequence = ++authRequestSequence
  try {
    const res = await getSysInfo()
    if (requestSequence !== authRequestSequence) {
      return
    }
    hasWxLoggedIn.value = Boolean(res?.wx?.login)
    wxLoginInfo.value = res?.wx?.info || null
    authState.value = hasWxLoggedIn.value ? 'authorized' : 'unauthorized'
  } catch (error) {
    if (requestSequence !== authRequestSequence) {
      return
    }
    hasWxLoggedIn.value = false
    wxLoginInfo.value = null
    authState.value = 'unknown'
    console.error('获取微信授权状态失败', error)
  }
}

const handleQrAuthSuccess = async () => {
  await refreshAuthStatus()
  Message.success('微信授权成功')
}

const checkWxAuthAndPrompt = async () => {
  await refreshAuthStatus()
  if (authState.value === 'authorized') {
    return
  }
  if (sessionStorage.getItem(WX_AUTH_AUTO_PROMPT_KEY) === '1') {
    return
  }
  sessionStorage.setItem(WX_AUTH_AUTO_PROMPT_KEY, '1')
  if (authState.value === 'unknown') {
    Message.warning('无法确认微信授权状态，请扫码完成授权')
  } else {
    Message.warning('微信授权已失效或未授权，请扫码完成授权')
  }
  await nextTick()
  showAuthQrcode()
}

provide<WechatAuthContext>(WECHAT_AUTH_CONTEXT_KEY, {
  hasWxLoggedIn,
  wxLoginInfo,
  authState,
  showAuthQrcode,
  showWxAccountInfo,
  refreshAuthStatus,
})
provide('showAuthQrcode', showAuthQrcode)

onMounted(() => {
  checkWxAuthAndPrompt()
  initBrowserNotification()
})

watch(
  () => route.path,
  () => {
    checkWxAuthAndPrompt()
  },
)
</script>

<style scoped>
.wx-account-info {
  padding: var(--werss-space-4) 0;
}

.wx-account-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: var(--werss-space-5);
}

.wx-account-name {
  margin-top: var(--werss-space-3);
  font-size: var(--werss-font-size-lg);
  font-weight: var(--werss-font-weight-medium);
}

.wx-account-empty {
  padding: 40px 0;
}
</style>