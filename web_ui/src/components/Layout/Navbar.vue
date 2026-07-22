<template>
  <div class="app-navbar">
    <router-link class="app-navbar__brand" to="/" aria-label="返回订阅管理">
      <img class="app-navbar__logo" :src="logo" alt="">
      <span class="app-navbar__brand-name">WeCollect</span>
    </router-link>

    <nav class="app-navbar__navigation" aria-label="主导航">
      <a-tooltip
        v-for="item in NAV_ITEMS"
        :key="item.key"
        :content="item.label"
        position="right"
      >
        <a-button
          class="app-navbar__nav-item"
          :class="{ 'app-navbar__nav-item--active': isNavigationSelected(item.key) }"
          type="text"
          :aria-current="isNavigationSelected(item.key) ? 'page' : undefined"
          @click="handleMenuClick(item.key)"
        >
          <component class="app-navbar__nav-icon" :is="item.icon" />
          {{ item.label }}
        </a-button>
      </a-tooltip>
    </nav>

    <div class="app-navbar__actions" aria-label="微信授权">
      <a-tooltip :content="authStatusHint" position="right">
        <a-button
          class="auth-status"
          type="text"
          :aria-label="authStatusText"
          @click="handleAuthStatusClick"
        >
          <span class="auth-status__dot" :class="`auth-status__dot--${authState}`" aria-hidden="true" />
          <span>{{ authStatusShortLabel }}</span>
        </a-button>
      </a-tooltip>
      <a-tooltip
        v-if="needsAuthScan"
        content="扫码授权"
        position="right"
      >
        <a-button
          class="scan-auth-entry"
          type="primary"
          aria-label="扫码授权"
          @click="wechatAuth?.showAuthQrcode()"
        >
          <icon-scan />
          扫码
        </a-button>
      </a-tooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, type Component } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  IconExport,
  IconHome,
  IconInfoCircle,
  IconNotification,
  IconScan,
} from '@arco-design/web-vue/es/icon'
import { WECHAT_AUTH_CONTEXT_KEY } from '@/types/wechatAuth'
import type { WechatAuthState } from '@/types/wechatAuth'
import logo from '@/assets/logo.png'

interface NavItem {
  key: string
  label: string
  icon: Component
}

const NAV_ITEMS: NavItem[] = [
  { key: '/', label: '订阅', icon: IconHome },
  { key: '/export/records', label: '导出', icon: IconExport },
  { key: '/message-tasks', label: '任务', icon: IconNotification },
  { key: '/sys-info', label: '系统', icon: IconInfoCircle },
]

const NAVIGATION_GROUP_PREFIXES = [
  '/message-tasks',
  '/sys-info',
] as const

const router = useRouter()
const route = useRoute()
const wechatAuth = inject(WECHAT_AUTH_CONTEXT_KEY)

const getNavigationKey = (path: string) => {
  return NAVIGATION_GROUP_PREFIXES.find((prefix) => (
    path === prefix || path.startsWith(`${prefix}/`)
  )) ?? path
}

const authState = computed<WechatAuthState>(() => wechatAuth?.authState.value ?? 'unknown')

const needsAuthScan = computed(() => (
  authState.value === 'unauthorized' || authState.value === 'unknown'
))

const getAuthStatusText = (state: WechatAuthState) => {
  switch (state) {
    case 'authorized':
      return '微信已授权'
    case 'unauthorized':
      return '微信未授权'
    case 'unknown':
      return '授权状态未知'
    default: {
      const exhaustiveCheck: never = state
      return exhaustiveCheck
    }
  }
}

const authStatusText = computed(() => getAuthStatusText(authState.value))

const authStatusShortLabel = computed(() => {
  switch (authState.value) {
    case 'authorized':
      return '已授权'
    case 'unauthorized':
      return '未授权'
    case 'unknown':
      return '未知'
    default: {
      const exhaustiveCheck: never = authState.value
      return exhaustiveCheck
    }
  }
})

const authStatusHint = computed(() => {
  if (authState.value === 'authorized') {
    return '微信授权有效，点击打开授权管理'
  }
  if (authState.value === 'unauthorized') {
    return '点击扫码授权'
  }
  return '无法确认授权状态，点击扫码授权'
})

const selectedKeys = computed(() => {
  return [getNavigationKey(route.path)]
})

const isNavigationSelected = (key: string) => selectedKeys.value.includes(key)

const handleAuthStatusClick = () => {
  if (authState.value === 'authorized') {
    if (getNavigationKey(route.path) !== '/wechat-status') {
      router.push('/wechat-status').catch((err) => {
        if (!err.message?.includes('Avoided redundant navigation')) {
          console.error('路由导航失败:', err)
        }
      })
    }
    return
  }
  wechatAuth?.showAuthQrcode()
}

const handleMenuClick = (key: string) => {
  if (getNavigationKey(route.path) === key) return

  router.push(key).catch((err) => {
    if (!err.message?.includes('Avoided redundant navigation')) {
      console.error('路由导航失败:', err)
    }
  })
}
</script>

<style scoped>
.app-navbar {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  height: 100%;
  padding: var(--werss-space-2) var(--werss-space-1);
  box-sizing: border-box;
  gap: var(--werss-space-2);
}

.app-navbar__brand {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: var(--werss-space-1) 0;
  color: var(--werss-text);
  font-size: 9px;
  font-weight: var(--werss-font-weight-semibold);
  line-height: var(--werss-line-height-tight);
  letter-spacing: -0.04em;
}

.app-navbar__brand:hover {
  color: var(--werss-primary);
}

.app-navbar__logo {
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.app-navbar__brand-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-navbar__navigation {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: stretch;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  gap: var(--werss-space-1);
}

/* 对齐 AIGCPanel page-nav：默认黑字，选中蓝字，无选中底色 */
.app-navbar__nav-item.arco-btn,
.app-navbar__nav-item.arco-btn-text {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 48px;
  padding: var(--werss-space-1);
  color: #000000;
  font-size: 11px;
  line-height: var(--werss-line-height-tight);
  border-radius: var(--werss-radius-control);
  background: transparent;
}

.app-navbar__nav-item.arco-btn:hover,
.app-navbar__nav-item.arco-btn-text:hover {
  color: #000000;
  background: transparent;
}

.app-navbar__nav-item--active.arco-btn,
.app-navbar__nav-item--active.arco-btn-text,
.app-navbar__nav-item--active.arco-btn:hover,
.app-navbar__nav-item--active.arco-btn-text:hover {
  color: var(--werss-primary);
  background: transparent;
}

.app-navbar__nav-item :deep(.arco-icon) {
  color: inherit;
}

.app-navbar__nav-icon {
  margin-bottom: 2px;
  font-size: 18px;
}

.app-navbar__actions {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: center;
  gap: var(--werss-space-1);
  padding-top: var(--werss-space-2);
  border-top: 1px solid var(--werss-border);
}

.auth-status,
.scan-auth-entry {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 40px;
  padding: var(--werss-space-1);
  color: var(--werss-text-secondary);
  font-size: 11px;
  line-height: var(--werss-line-height-tight);
  border-radius: var(--werss-radius-control);
  transition:
    color var(--werss-duration-fast) var(--werss-ease-standard),
    background-color var(--werss-duration-fast) var(--werss-ease-standard);
}

.auth-status:hover {
  color: var(--werss-primary);
  background: var(--werss-primary-soft);
}

.auth-status__dot {
  width: 7px;
  height: 7px;
  margin-bottom: 2px;
  border-radius: 50%;
  background: var(--werss-text-muted);
}

.auth-status__dot--authorized {
  background: var(--werss-wechat);
  box-shadow: 0 0 0 3px rgba(7, 193, 96, 0.14);
}

.auth-status__dot--unauthorized {
  background: var(--werss-warning);
}

.auth-status__dot--unknown {
  background: var(--werss-text-muted);
}
</style>
