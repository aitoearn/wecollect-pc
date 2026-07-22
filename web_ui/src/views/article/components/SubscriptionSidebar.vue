<template>
  <aside class="subscription-sidebar" aria-label="公众号订阅">
    <div class="subscription-sidebar__header">
      <a-dropdown trigger="click">
        <a-button type="primary" size="small" long>
          <template #icon><icon-plus /></template>
          添加订阅
          <icon-down />
        </a-button>
        <template #content>
          <a-doption @click="emit('addSubscription')">添加公众号</a-doption>
          <a-doption @click="emit('exportSubscriptions')">导出公众号</a-doption>
          <a-doption @click="emit('importSubscriptions')">导入公众号</a-doption>
          <a-doption @click="emit('exportOpml')">导出 OPML</a-doption>
        </template>
      </a-dropdown>
    </div>

    <section class="subscription-sidebar__section subscription-sidebar__subscriptions">
      <div class="subscription-sidebar__section-heading">
        <span class="subscription-sidebar__section-title">我的公众号</span>
        <span v-if="pagination.total > 0" class="subscription-sidebar__count">
          {{ pagination.total }}
        </span>
      </div>

      <a-input-search
        :model-value="searchText"
        allow-clear
        size="small"
        placeholder="搜索公众号名称"
        @update:model-value="emit('update:searchText', String($event ?? ''))"
        @search="emit('search')"
      />

      <a-radio-group
        :model-value="filterType"
        class="subscription-sidebar__filters"
        type="button"
        size="small"
        @update:model-value="emit('update:filterType', $event as SubscriptionFilter)"
      >
        <a-radio value="all">全部</a-radio>
        <a-radio value="active">启用</a-radio>
        <a-radio value="disabled">停用</a-radio>
      </a-radio-group>

      <a-alert
        v-if="errorMessage && state !== 'error'"
        class="subscription-sidebar__refresh-error"
        type="warning"
        closable
      >
        刷新失败，已保留原有数据
        <template #action>
          <a-button size="mini" @click="emit('retry')">重试</a-button>
        </template>
      </a-alert>

      <div
        class="subscription-sidebar__item-row subscription-sidebar__all-row"
        :class="{ 'is-active': activeId === '' }"
      >
        <button
          type="button"
          class="subscription-sidebar__all-item"
          :aria-current="activeId === '' ? 'page' : undefined"
          @click="emit('select', '')"
        >
          <span class="subscription-sidebar__all-icon" aria-hidden="true">
            <icon-apps />
          </span>
          <span class="subscription-sidebar__item-copy">
            <strong>全部文章</strong>
            <small>所有已订阅公众号</small>
          </span>
        </button>
        <a-tooltip content="同步所有公众号文章" position="right">
          <a-button
            class="subscription-sidebar__refresh"
            type="text"
            size="mini"
            aria-label="同步所有公众号文章"
            @click.stop="emit('refreshArticles', '')"
          >
            <template #icon><icon-refresh /></template>
          </a-button>
        </a-tooltip>
      </div>

      <div class="subscription-sidebar__list">
        <WerssStatePanel
          :state="sidebarState"
          :title="state === 'error' ? '公众号加载失败' : '暂无公众号'"
          :description="state === 'error' ? errorMessage : '点击“添加订阅”开始关注公众号'"
          :retryable="state === 'error'"
          @retry="emit('retry')"
        >
          <div class="subscription-sidebar__items">
            <div
              v-for="item in realSubscriptions"
              :key="item.id"
              class="subscription-sidebar__item-row"
              :class="{ 'is-active': activeId === item.id, 'is-disabled': item.status === 0 }"
            >
              <button
                type="button"
                class="subscription-sidebar__item"
                :title="item.mp_intro || displayName(item)"
                :aria-current="activeId === item.id ? 'page' : undefined"
                @click="emit('select', item.id)"
              >
                <img :src="Avatar(item.avatar)" :alt="`${displayName(item)}头像`" />
                <span class="subscription-sidebar__item-copy">
                  <strong>{{ displayName(item) }}</strong>
                  <small>{{ item.status === 0 ? '已停用' : '已启用' }}</small>
                </span>
              </button>
              <a-tooltip content="同步文章列表" position="right">
                <a-button
                  class="subscription-sidebar__refresh"
                  type="text"
                  size="mini"
                  :aria-label="`同步文章：${displayName(item)}`"
                  @click.stop="emit('refreshArticles', item.id)"
                >
                  <template #icon><icon-refresh /></template>
                </a-button>
              </a-tooltip>
              <a-dropdown trigger="click" position="br">
                <a-button
                  class="subscription-sidebar__more"
                  type="text"
                  size="mini"
                  :aria-label="`管理公众号：${displayName(item)}`"
                >
                  <template #icon><icon-more /></template>
                </a-button>
                <template #content>
                  <a-doption @click="emit('copyId', item.id)">复制 ID</a-doption>
                  <a-doption @click="emit('toggleStatus', item.id, item.status === 1 ? 0 : 1)">
                    {{ item.status === 1 ? '停用公众号' : '启用公众号' }}
                  </a-doption>
                  <a-doption class="subscription-sidebar__danger-option" @click="emit('delete', item.id)">
                    删除公众号
                  </a-doption>
                </template>
              </a-dropdown>
            </div>
          </div>
        </WerssStatePanel>
      </div>

      <a-pagination
        v-if="pagination.total > 0"
        class="subscription-sidebar__pagination"
        :current="pagination.current"
        :page-size="pagination.pageSize"
        :total="pagination.total"
        simple
        @change="(page: number) => emit('pageChange', page, pagination.pageSize)"
      />
    </section>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  IconApps,
  IconDown,
  IconMore,
  IconPlus,
  IconRefresh
} from '@arco-design/web-vue/es/icon'
import { Avatar } from '@/utils/constants'
import WerssStatePanel from '@/components/ui/WerssStatePanel.vue'
import {
  type SubscriptionFilter,
  type SubscriptionListItem,
  type SubscriptionViewState
} from '../composables/useSubscriptions'

interface SubscriptionPagination {
  current: number
  pageSize: number
  total: number
}

const props = defineProps<{
  items: SubscriptionListItem[]
  activeId: string
  searchText: string
  filterType: SubscriptionFilter
  pagination: SubscriptionPagination
  state: SubscriptionViewState
  errorMessage: string
  loading: boolean
}>()

const emit = defineEmits<{
  'update:searchText': [value: string]
  'update:filterType': [value: SubscriptionFilter]
  search: []
  pageChange: [page: number, pageSize: number]
  select: [id: string]
  addSubscription: []
  exportSubscriptions: []
  importSubscriptions: []
  exportOpml: []
  retry: []
  delete: [id: string]
  toggleStatus: [id: string, status: number]
  copyId: [id: string]
  refreshArticles: [id: string]
}>()

const realSubscriptions = computed(() => (
  props.items.filter((item) => item.id !== '')
))

const sidebarState = computed<SubscriptionViewState>(() => {
  if (props.state === 'initial-loading' || props.state === 'error') {
    return props.state
  }
  if (props.state === 'refreshing' || props.loading) {
    return realSubscriptions.value.length ? 'refreshing' : 'initial-loading'
  }
  return realSubscriptions.value.length ? 'data' : 'empty'
})

const displayName = (item: SubscriptionListItem) => (
  item.name.trim() || item.id || '未命名公众号'
)
</script>

<style scoped>
.subscription-sidebar {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  color: var(--werss-text);
}

.subscription-sidebar__header,
.subscription-sidebar__section {
  padding: var(--werss-space-4);
}

.subscription-sidebar__header {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid var(--werss-border);
}

.subscription-sidebar__header :deep(.arco-btn) {
  width: 100%;
}

.subscription-sidebar__section-title {
  color: var(--werss-text-muted);
  font-size: var(--werss-font-size-xs);
  font-weight: var(--werss-font-weight-semibold);
  letter-spacing: 0.06em;
}

.subscription-sidebar__section {
  border-bottom: 1px solid var(--werss-border);
}

.subscription-sidebar__all-row {
  grid-template-columns: minmax(0, 1fr) 28px;
}

.subscription-sidebar__all-item {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  min-width: 0;
  gap: var(--werss-space-2);
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.subscription-sidebar__all-icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--werss-primary);
  background: var(--werss-primary-soft);
  border-radius: var(--werss-radius-sm);
  font-size: 16px;
}

.subscription-sidebar__item-row:hover {
  background: var(--werss-surface-muted);
}

.subscription-sidebar__item-row.is-active {
  color: var(--werss-primary);
  background: var(--werss-primary-soft);
  border-radius: var(--werss-radius-control);
}

.subscription-sidebar__subscriptions {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: var(--werss-space-3);
  border-bottom: 0;
}

.subscription-sidebar__section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.subscription-sidebar__count {
  color: var(--werss-text-muted);
  font-family: var(--werss-font-mono);
  font-size: var(--werss-font-size-xs);
}

.subscription-sidebar__filters {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}

.subscription-sidebar__filters :deep(.arco-radio-button) {
  text-align: center;
}

.subscription-sidebar__refresh-error {
  font-size: var(--werss-font-size-xs);
}

.subscription-sidebar__list {
  flex: 1;
  min-height: 160px;
}

.subscription-sidebar__list :deep(.werss-state-panel__center) {
  min-height: 160px;
  padding: var(--werss-space-4) var(--werss-space-2);
}

.subscription-sidebar__items {
  display: flex;
  flex-direction: column;
  gap: var(--werss-space-1);
}

.subscription-sidebar__item-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px 28px;
  align-items: center;
  gap: var(--werss-space-1);
  padding: var(--werss-space-2);
  border-radius: var(--werss-radius-md);
  transition: background var(--werss-duration-fast) var(--werss-ease-standard);
}

.subscription-sidebar__item {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  min-width: 0;
  gap: var(--werss-space-2);
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.subscription-sidebar__item-row.is-disabled {
  opacity: 0.58;
}

.subscription-sidebar__refresh,
.subscription-sidebar__more {
  flex: 0 0 auto;
  color: var(--werss-text-secondary);
}

.subscription-sidebar__refresh:hover {
  color: var(--werss-primary);
  background: var(--werss-primary-soft);
}

.subscription-sidebar__item img {
  width: 32px;
  height: 32px;
  object-fit: cover;
  border-radius: var(--werss-radius-sm);
}

.subscription-sidebar__item-copy {
  min-width: 0;
}

.subscription-sidebar__item-copy strong,
.subscription-sidebar__item-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subscription-sidebar__item-copy strong {
  color: inherit;
  font-size: var(--werss-font-size-sm);
  font-weight: var(--werss-font-weight-medium);
}

.subscription-sidebar__item-copy small {
  margin-top: 2px;
  color: var(--werss-text-muted);
  font-size: var(--werss-font-size-xs);
}

.subscription-sidebar__danger-option {
  color: var(--werss-danger);
}

.subscription-sidebar__pagination {
  align-self: center;
}

@media (max-width: 1199px) {
  .subscription-sidebar__header,
  .subscription-sidebar__section {
    padding: var(--werss-space-3);
  }

  .subscription-sidebar__header :deep(.arco-btn) {
    padding-right: var(--werss-space-2);
    padding-left: var(--werss-space-2);
  }
}
</style>
