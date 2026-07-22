<template>
  <WerssListToolbar class="article-toolbar" :class="{ 'article-toolbar--selecting': hasSelection }">
    <template #left>
      <div class="article-toolbar__selection">
        <a-checkbox
          class="article-toolbar__select-all"
          :model-value="allCurrentPageSelected"
          :indeterminate="currentPagePartiallySelected"
          :disabled="!hasPageItems"
          @change="emit('togglePageSelection')"
        >
          全选本页
        </a-checkbox>

        <div class="article-toolbar__context" aria-label="当前文章范围">
          <span class="article-toolbar__context-item">
            <span class="article-toolbar__context-label">当前范围</span>
            <strong class="article-toolbar__context-value" :title="context.name">
              {{ context.name }}
            </strong>
          </span>
          <span
            v-if="context.articleCount !== null"
            class="article-toolbar__context-item"
          >
            <span class="article-toolbar__context-label">文章数量</span>
            <strong class="article-toolbar__context-value">
              {{ context.articleCount }} 篇
            </strong>
          </span>
        </div>

        <template v-if="hasSelection">
          <span class="article-toolbar__selection-count">已选 {{ selectionCount }} 篇</span>
          <a-button size="small" @click="emit('batchExport')">导出</a-button>
          <a-button size="small" @click="emit('batchMarkRead')">标记已读</a-button>
          <a-button size="small" status="danger" @click="emit('batchDelete')">删除</a-button>
          <a-button size="small" type="text" @click="emit('clearSelection')">取消</a-button>
        </template>
      </div>
    </template>

    <template #search>
      <a-input-search
        class="article-toolbar__search"
        :model-value="searchText"
        allow-clear
        placeholder="搜索文章标题"
        @update:model-value="emit('update:searchText', String($event ?? ''))"
        @search="emit('search')"
      />
    </template>

    <template #filters>
      <a-select
        class="article-toolbar__filter"
        :model-value="filterType"
        placeholder="筛选文章"
        @update:model-value="handleFilterChange"
      >
        <a-option value="">全部文章</a-option>
        <a-option value="favorite">已收藏</a-option>
        <a-option value="has_content">有正文</a-option>
        <a-option value="no_content">无正文</a-option>
        <a-option value="updating">更新中</a-option>
        <a-option value="deleted">已删除</a-option>
      </a-select>
    </template>

    <template v-if="!hasSelection" #more>
      <a-button aria-label="导出文章" @click="emit('exportArticles')">
        <template #icon><icon-export /></template>
        导出
      </a-button>
    </template>
  </WerssListToolbar>
</template>

<script setup lang="ts">
import { IconExport } from '@arco-design/web-vue/es/icon'
import WerssListToolbar from '@/components/ui/WerssListToolbar.vue'
import type { ArticleContext } from '../composables/useArticleContext'
import type { ArticleFilter } from '../composables/useArticles'

defineProps<{
  searchText: string
  filterType: ArticleFilter
  refreshing: boolean
  canRefresh: boolean
  hasSelection: boolean
  selectionCount: number
  hasPageItems: boolean
  allCurrentPageSelected: boolean
  currentPagePartiallySelected: boolean
  context: ArticleContext
}>()

const emit = defineEmits<{
  'update:searchText': [value: string]
  'update:filterType': [value: ArticleFilter]
  search: []
  filterChange: []
  exportArticles: []
  batchDelete: []
  batchExport: []
  batchMarkRead: []
  clearSelection: []
  togglePageSelection: []
}>()

const handleFilterChange = (value: unknown) => {
  emit('update:filterType', String(value ?? '') as ArticleFilter)
  emit('filterChange')
}
</script>

<style scoped>
.article-toolbar__selection {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: var(--werss-space-3);
  min-width: 0;
}

.article-toolbar__select-all {
  flex: 0 0 auto;
  white-space: nowrap;
}

.article-toolbar__context {
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  min-width: 0;
  gap: var(--werss-space-3);
  padding-left: var(--werss-space-3);
  border-left: 1px solid var(--werss-border);
}

.article-toolbar__context-item {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}

.article-toolbar__context-label {
  color: var(--werss-text-muted);
  font-size: var(--werss-font-size-xs);
}

.article-toolbar__context-value {
  max-width: 140px;
  overflow: hidden;
  color: var(--werss-text);
  font-size: var(--werss-font-size-sm);
  font-weight: var(--werss-font-weight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-toolbar__selection-count {
  flex: 0 0 auto;
  font-size: var(--werss-font-size-sm);
  color: var(--werss-primary);
  white-space: nowrap;
}

.article-toolbar--selecting :deep(.werss-list-toolbar__left) {
  flex-wrap: nowrap;
}

.article-toolbar__search {
  width: min(240px, 100%);
}

.article-toolbar__filter {
  width: 120px;
}

@media (max-width: 1199px) {
  .article-toolbar__context-label {
    display: none;
  }

  .article-toolbar__search {
    width: min(180px, 100%);
  }

  .article-toolbar__filter {
    width: 104px;
  }
}
</style>
