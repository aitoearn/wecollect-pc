<template>
  <a-drawer
    class="article-read-drawer"
    placement="right"
    :width="drawerWidth"
    :visible="visible"
    :mask-closable="true"
    :esc-to-close="true"
    :closable="false"
    unmount-on-close
    :body-style="drawerBodyStyle"
    @update:visible="emit('update:visible', $event)"
  >
    <template #title>
      <div class="article-read-drawer__header">
        <div class="article-read-drawer__header-main">
          <h2 class="article-read-drawer__title">{{ article?.title || '文章详情' }}</h2>
          <a-link
            v-if="article?.url"
            :href="article.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            在浏览器打开
          </a-link>
        </div>
        <a-button type="text" aria-label="关闭文章阅读" @click="closeDrawer">
          <template #icon><icon-close /></template>
        </a-button>
      </div>
    </template>

    <div class="article-read-drawer__content">
      <div v-if="article && (article.time || article.mp_name)" class="article-read-drawer__meta">
        <span v-if="article.mp_name">{{ article.mp_name }}</span>
        <span v-if="article.mp_name && article.time" aria-hidden="true">·</span>
        <span v-if="article.time">{{ article.time }}</span>
      </div>

      <a-spin v-if="loading" class="article-read-drawer__state" :loading="true" tip="正在加载文章详情" />
      <a-result
        v-else-if="error"
        class="article-read-drawer__state"
        status="error"
        title="文章加载失败"
        :subtitle="error"
      />
      <a-empty
        v-else-if="!article?.content"
        class="article-read-drawer__state"
        description="暂无文章正文"
      />
      <div v-else ref="shadowContainer" class="article-read-drawer__body"></div>
    </div>

    <template #footer>
      <div class="article-read-drawer__footer">
        <a-button @click="emit('prev')">上一篇</a-button>
        <a-button type="primary" @click="emit('next')">下一篇</a-button>
      </div>
    </template>
  </a-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { IconClose } from '@arco-design/web-vue/es/icon'

interface ArticleDetail {
  id?: number | string
  title: string
  content: string
  time: string
  url: string
  mp_name?: string
}

const props = withDefaults(defineProps<{
  visible: boolean
  article: ArticleDetail | null
  loading: boolean
  error?: string
}>(), {
  error: ''
})

const emit = defineEmits<{
  'update:visible': [visible: boolean]
  prev: []
  next: []
}>()

const shadowContainer = ref<HTMLElement | null>(null)
const viewportWidth = ref(typeof window === 'undefined' ? 1200 : window.innerWidth)

const drawerWidth = computed(() => {
  if (typeof window === 'undefined') return 680
  // 阅读抽屉加宽，便于长文阅读
  return viewportWidth.value < 1200 ? '94%' : Math.min(720, Math.floor(viewportWidth.value * 0.52))
})

/** 仅保留纵向滚动，避免抽屉 body 与正文各出一条横向滚动条 */
const drawerBodyStyle = {
  overflowX: 'hidden',
  overflowY: 'auto',
  maxWidth: '100%',
} as const

const closeDrawer = () => {
  emit('update:visible', false)
}

const updateViewportWidth = () => {
  viewportWidth.value = window.innerWidth
}

const sanitizeArticleHtml = (rawHtml: string) => {
  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html')
  parsed.querySelectorAll('script, object, embed, base, meta, link').forEach((node) => node.remove())

  const svgNamespace = 'http://www.w3.org/2000/svg'
  const mathMlNamespace = 'http://www.w3.org/1998/Math/MathML'
  Array.from(parsed.querySelectorAll('*')).forEach((element) => {
    const belongsToForeignNamespace = (
      element.namespaceURI === svgNamespace
      || element.namespaceURI === mathMlNamespace
      || element.closest('svg, math') !== null
    )
    if (belongsToForeignNamespace) {
      element.remove()
      return
    }

    // 去掉固定宽高，避免公众号正文撑出横向滚动
    if (element.hasAttribute('width')) {
      element.removeAttribute('width')
    }
    if (element.hasAttribute('height') && (element instanceof HTMLImageElement || element instanceof HTMLVideoElement)) {
      element.removeAttribute('height')
    }
  })

  const urlAttributes = new Set([
    'href',
    'src',
    'xlink:href',
    'action',
    'formaction',
    'poster',
    'background'
  ])
  parsed.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      const attributeName = attribute.name.toLowerCase()
      if (attributeName.startsWith('on') || attributeName === 'srcdoc' || attributeName === 'srcset') {
        element.removeAttribute(attribute.name)
        return
      }

      if (attributeName === 'style') {
        const compactStyle = attribute.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase()
        if (
          compactStyle.includes('javascript:')
          || compactStyle.includes('vbscript:')
          || compactStyle.includes('data:text/html')
        ) {
          element.removeAttribute(attribute.name)
          return
        }
        // 剥离固定尺寸相关声明，交给 Shadow CSS 做自适应
        const cleaned = attribute.value
          .replace(/(?:^|;)\s*(?:min-|max-)?width\s*:[^;]*/gi, '')
          .replace(/(?:^|;)\s*white-space\s*:\s*nowrap\s*/gi, '')
          .replace(/^;+|;+$/g, '')
          .trim()
        if (cleaned) {
          element.setAttribute('style', cleaned)
        } else {
          element.removeAttribute('style')
        }
        return
      }

      if (!urlAttributes.has(attributeName)) {
        return
      }

      const compactUrl = attribute.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '')
      const lowerUrl = compactUrl.toLowerCase()
      const isSafeImageData = (
        element.tagName === 'IMG'
        && attributeName === 'src'
        && /^data:image\/(?:png|gif|jpe?g|webp|avif);/i.test(compactUrl)
      )
      if (lowerUrl.startsWith('data:') && !isSafeImageData) {
        element.removeAttribute(attribute.name)
        return
      }

      try {
        const parsedUrl = new URL(compactUrl, window.location.origin)
        const allowedProtocols = attributeName === 'href'
          ? new Set(['http:', 'https:', 'mailto:', 'tel:'])
          : new Set(['http:', 'https:'])
        if (!isSafeImageData && !allowedProtocols.has(parsedUrl.protocol)) {
          element.removeAttribute(attribute.name)
        }
      } catch {
        element.removeAttribute(attribute.name)
      }
    })

    if (element instanceof HTMLIFrameElement) {
      const source = element.getAttribute('src')
      try {
        const parsedSource = source ? new URL(source, window.location.origin) : null
        if (!parsedSource || !['http:', 'https:'].includes(parsedSource.protocol)) {
          element.remove()
          return
        }
        element.setAttribute('src', parsedSource.href)
        element.setAttribute('sandbox', 'allow-scripts allow-presentation')
        element.setAttribute('referrerpolicy', 'no-referrer')
        element.setAttribute('loading', 'lazy')
      } catch {
        element.remove()
      }
      return
    }

    if (element instanceof HTMLAnchorElement && element.target === '_blank') {
      element.setAttribute('rel', 'noopener noreferrer')
    }
  })

  // 这是写入 Shadow DOM 前的无依赖最小净化边界，不替代服务端净化与 CSP（内容安全策略）。
  return parsed.body.innerHTML
}

const renderArticleContent = () => {
  if (!shadowContainer.value || !props.article?.content || props.loading || props.error) {
    return
  }

  shadowContainer.value.replaceChildren()
  const shadowHost = document.createElement('div')
  shadowHost.className = 'article-read-drawer__shadow-host'
  const shadowRoot = shadowHost.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  // 正文自适应抽屉宽度：禁止横向滚动；图片/表格/代码块按容器收缩
  style.textContent = `
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      overflow-x: hidden;
      color: var(--color-text-1, #111);
      word-wrap: break-word;
      overflow-wrap: anywhere;
    }
    .article-body {
      width: 100%;
      max-width: 100%;
      overflow-x: hidden;
    }
    .article-body, .article-body * {
      box-sizing: border-box;
      max-width: 100% !important;
    }
    .article-body section,
    .article-body div,
    .article-body p,
    .article-body span,
    .article-body figure {
      width: auto !important;
      min-width: 0 !important;
    }
    img, video {
      display: block;
      width: 100% !important;
      max-width: 100% !important;
      height: auto !important;
      margin: 0.75em auto;
      object-fit: contain;
    }
    iframe, embed {
      display: block;
      width: 100% !important;
      max-width: 100% !important;
      border: 0;
    }
    table {
      display: block;
      width: 100% !important;
      max-width: 100% !important;
      overflow-x: auto;
      border-collapse: collapse;
    }
    pre, code {
      white-space: pre-wrap !important;
      word-break: break-word;
    }
    p, li {
      margin: 0.85em 0;
      line-height: 1.75;
    }
    a { color: #265BD7; }
  `
  const content = document.createElement('div')
  content.className = 'article-body'
  content.innerHTML = sanitizeArticleHtml(props.article.content)
  shadowRoot.append(style, content)
  shadowContainer.value.appendChild(shadowHost)
}

watch(
  () => [props.visible, props.article?.content, props.loading, props.error],
  async ([visible]) => {
    if (!visible) {
      return
    }
    await nextTick()
    renderArticleContent()
  },
  { immediate: true }
)

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      updateViewportWidth()
      window.addEventListener('resize', updateViewportWidth)
      return
    }
    window.removeEventListener('resize', updateViewportWidth)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportWidth)
})
</script>

<style scoped>
.article-read-drawer__header,
.article-read-drawer__header-main,
.article-read-drawer__footer {
  display: flex;
  align-items: center;
}

.article-read-drawer__header {
  justify-content: space-between;
  gap: var(--werss-space-2);
  width: 100%;
  min-width: 0;
}

.article-read-drawer__header-main {
  min-width: 0;
  flex: 1;
  gap: var(--werss-space-2);
}

.article-read-drawer__title {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  font-size: var(--werss-font-size-lg);
  line-height: var(--werss-line-height-tight);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-read-drawer__content {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
}

.article-read-drawer__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--werss-space-1);
  padding-bottom: var(--werss-space-3);
  margin-bottom: var(--werss-space-3);
  color: var(--werss-text-secondary);
  font-size: var(--werss-font-size-sm);
  border-bottom: 1px solid var(--werss-border);
}

.article-read-drawer__state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

.article-read-drawer__body {
  min-width: 0;
  max-width: 100%;
  overflow-x: hidden;
  font-size: var(--werss-font-size-md);
  line-height: 1.75;
}

.article-read-drawer__footer {
  justify-content: flex-end;
  gap: var(--werss-space-2);
}
</style>

<!-- 抽屉挂到 body，需非 scoped 约束 Arco 滚动容器，避免双横向滚动条 -->
<style>
.article-read-drawer.arco-drawer .arco-drawer-body {
  overflow-x: hidden !important;
  overflow-y: auto;
}

.article-read-drawer.arco-drawer .arco-drawer-header,
.article-read-drawer.arco-drawer .arco-drawer-footer {
  overflow: hidden;
}

.article-read-drawer.arco-drawer .arco-drawer-body,
.article-read-drawer.arco-drawer .arco-drawer-content {
  min-width: 0;
  max-width: 100%;
}
</style>
