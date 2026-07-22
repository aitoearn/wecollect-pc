<template>
  <section class="article-card-list" aria-label="文章列表">
    <a-alert
      v-if="errorMessage && state !== 'error'"
      class="article-card-list__refresh-error"
      type="warning"
      closable
    >
      刷新失败，已保留当前文章列表
      <template #action>
        <a-button size="small" @click="emit('retry')">重试</a-button>
      </template>
    </a-alert>

    <WerssStatePanel
      :state="state"
      :title="state === 'error' ? '文章加载失败' : '暂无文章'"
      :description="state === 'error' ? errorMessage : '当前范围内没有符合条件的文章，请调整筛选或刷新后重试'"
      :retryable="state === 'error'"
      @retry="emit('retry')"
    >
      <div class="article-card-list__content">
        <div class="article-card-list__rows" :class="{ 'article-card-list__rows--compact': compact }">
          <article
            v-for="record in data"
            :key="record.id"
            class="article-card-list__row"
            :class="{ 'article-card-list__row--active': record.id === activeArticleId }"
          >
            <a-checkbox
              class="article-card-list__checkbox"
              :model-value="isSelected(record.id)"
              :aria-label="`选择文章：${record.title}`"
              @change="toggleRecordSelection(record.id)"
            />

            <div class="article-card-list__article">
              <a
                class="article-card-list__title"
                :href="record.url || '#'"
                target="_blank"
                rel="noopener noreferrer"
                :title="record.title"
              >
                {{ record.title || '未命名文章' }}
              </a>
              <div class="article-card-list__meta">
                <span>{{ record.mp_name || record.account_name || '未知公众号' }}</span>
                <span aria-hidden="true">·</span>
                <span>发表 {{ formatPublishTime(record) }}</span>
                <span aria-hidden="true">·</span>
                <span :class="{ 'article-card-list__unread': record.is_read !== 1 }">
                  {{ record.is_read === 1 ? '已读' : '未读' }}
                </span>
              </div>
            </div>

            <div class="article-card-list__actions">
              <a-button type="primary" size="small" :loading="loading" @click="emit('read', record)">
                阅读
              </a-button>
              <a-button
                v-if="getExportedDir(record.id)"
                size="small"
                type="outline"
                @click="emit('viewExport', record)"
              >
                查看
              </a-button>
              <a-button
                v-else
                size="small"
                :loading="isExporting(record.id)"
                @click="emit('exportOne', record)"
              >
                导出
              </a-button>
              <a-dropdown trigger="click" position="br">
                <a-button type="text" size="small" aria-label="更多文章操作">
                  <template #icon><icon-more /></template>
                </a-button>
                <template #content>
                  <a-doption @click="emit('toggleFavorite', record)">
                    {{ record.is_favorite === 1 ? '取消收藏' : '收藏文章' }}
                  </a-doption>
                  <a-doption @click="emit('refresh', record)">刷新文章</a-doption>
                  <a-doption class="article-card-list__danger-option" @click="emit('delete', record.id)">
                    删除文章
                  </a-doption>
                </template>
              </a-dropdown>
            </div>
          </article>
        </div>

        <div class="article-card-list__pagination">
          <a-pagination
            :current="pagination.current"
            :page-size="pagination.pageSize"
            :total="pagination.total"
            :show-total="pagination.showTotal"
            :show-jumper="pagination.showJumper"
            :show-page-size="pagination.showPageSize"
            :page-size-options="pagination.pageSizeOptions"
            @change="emit('pageChange', $event)"
            @page-size-change="emit('pageSizeChange', $event)"
          />
        </div>
      </div>
    </WerssStatePanel>
  </section>
</template>

<script setup lang="ts">
import { IconMore } from '@arco-design/web-vue/es/icon'
import WerssStatePanel from '@/components/ui/WerssStatePanel.vue'
import { formatDateTime, formatTimestamp } from '@/utils/date'
import type { ArticleId } from '../composables/useArticleSelection'
import type {
  ArticleListItem,
  ArticlePagination,
  AsyncViewState
} from '../composables/useArticles'

/** 列表行展示的发表时间（优先 publish_time） */
const formatPublishTime = (record: ArticleListItem) => {
  const publishTime = record.publish_time
  if (typeof publishTime === 'number' && publishTime > 0) {
    return formatTimestamp(publishTime)
  }
  if (typeof publishTime === 'string' && publishTime.trim() && publishTime !== '-') {
    const asNumber = Number(publishTime)
    if (Number.isFinite(asNumber) && asNumber > 0) {
      return formatTimestamp(asNumber)
    }
    return formatDateTime(publishTime)
  }
  if (record.created_at) {
    return formatDateTime(record.created_at)
  }
  if (record.create_time) {
    const createTime = record.create_time
    if (typeof createTime === 'number') {
      return formatTimestamp(createTime)
    }
    return formatDateTime(String(createTime))
  }
  return '-'
}

const props = defineProps<{
  data: ArticleListItem[]
  state: AsyncViewState
  errorMessage: string
  loading: boolean
  compact: boolean
  pagination: ArticlePagination
  selectedKeys: ArticleId[]
  activeArticleId?: ArticleId | null
  /** 单篇导出完成后的目录：articleId -> folderPath */
  exportedDirs?: Record<string, string>
  /** 正在导出的文章 ID（显示按钮 loading） */
  exportingIds?: ArticleId[]
}>()

const emit = defineEmits<{
  retry: []
  pageChange: [page: number]
  pageSizeChange: [pageSize: number]
  'update:selectedKeys': [keys: ArticleId[]]
  read: [record: ArticleListItem]
  exportOne: [record: ArticleListItem]
  viewExport: [record: ArticleListItem]
  toggleFavorite: [record: ArticleListItem]
  refresh: [record: ArticleListItem]
  delete: [id: ArticleId]
}>()

const isSelected = (id: ArticleId) => props.selectedKeys.includes(id)

const getExportedDir = (id: ArticleId) => props.exportedDirs?.[String(id)] || ''

const isExporting = (id: ArticleId) => (props.exportingIds || []).some((item) => String(item) === String(id))

const toggleRecordSelection = (id: ArticleId) => {
  const nextKeys = isSelected(id)
    ? props.selectedKeys.filter((key) => key !== id)
    : [...props.selectedKeys, id]
  emit('update:selectedKeys', nextKeys)
}
</script>

<style scoped>
.article-card-list {
  min-width: 0;
  background: var(--werss-surface);
  border: 1px solid var(--werss-border);
  border-radius: var(--werss-radius-card);
  box-shadow: var(--werss-shadow-sm);
  overflow: hidden;
}

.article-card-list__refresh-error {
  margin: var(--werss-space-3);
}

.article-card-list__content {
  min-width: 0;
}

.article-card-list__rows {
  display: flex;
  flex-direction: column;
  gap: var(--werss-space-2);
  padding: var(--werss-space-2);
}

.article-card-list__row {
  display: flex;
  align-items: center;
  gap: var(--werss-space-2);
  min-width: 0;
  padding: 8px 12px;
  background: var(--werss-surface);
  border: 1px solid var(--werss-border);
  border-radius: var(--werss-radius-control);
  transition: background var(--werss-duration-fast) var(--werss-ease-standard),
    border-color var(--werss-duration-fast) var(--werss-ease-standard);
}

.article-card-list__row:hover {
  background: var(--werss-primary-soft);
}

.article-card-list__row--active {
  background: var(--werss-primary-soft);
  border-color: var(--werss-primary);
}

.article-card-list__checkbox {
  flex: 0 0 auto;
}

.article-card-list__article {
  flex: 1;
  min-width: 0;
}

.article-card-list__title {
  display: block;
  overflow: hidden;
  color: var(--werss-text);
  font-size: var(--werss-font-size-md);
  font-weight: var(--werss-font-weight-medium);
  line-height: var(--werss-line-height-tight);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-card-list__title:hover {
  color: var(--werss-primary);
}

.article-card-list__meta {
  display: flex;
  gap: var(--werss-space-1);
  margin-top: 4px;
  overflow: hidden;
  color: var(--werss-text-secondary);
  font-size: var(--werss-font-size-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-card-list__unread {
  color: var(--werss-primary);
  font-weight: var(--werss-font-weight-semibold);
}

.article-card-list__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: var(--werss-space-1);
}

.article-card-list__danger-option {
  color: var(--werss-danger);
}

.article-card-list__pagination {
  display: flex;
  justify-content: flex-end;
  padding: var(--werss-space-3);
  border-top: 1px solid var(--werss-border);
}

.article-card-list :deep(.werss-state-panel__center) {
  min-height: 360px;
}

@media (max-width: 1199px) {
  .article-card-list__row {
    padding: 8px;
  }

  .article-card-list__rows--compact .article-card-list__meta {
    max-width: 260px;
  }

  .article-card-list__pagination {
    justify-content: center;
  }

  .article-card-list :deep(.werss-state-panel__center) {
    min-height: 260px;
  }
}
</style>
