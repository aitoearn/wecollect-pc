<template>
  <a-spin
    class="article-list-loading"
    :loading="fullLoading"
    tip="正在处理..."
    size="large"
  >
    <WerssSplitLayout class="article-list">
      <template #aside>
        <SubscriptionSidebar
          :items="mpList"
          :active-id="activeMpId"
          :search-text="mpSearchText"
          :filter-type="mpFilterType"
          :pagination="mpPagination"
          :state="subscriptionState"
          :error-message="subscriptionErrorMessage"
          :loading="mpLoading"
          @update:search-text="mpSearchText = $event"
          @update:filter-type="mpFilterType = $event"
          @search="handleMpSearch"
          @page-change="handleMpPageChange"
          @select="handleMpClick"
          @add-subscription="showAddModal"
          @export-subscriptions="exportMPS"
          @import-subscriptions="importMPS"
          @export-opml="exportOPML"
          @retry="fetchSubscriptions(subscriptionState === 'error' ? 'initial' : 'refresh')"
          @delete="deleteMp"
          @toggle-status="toggleMpStatus"
          @copy-id="copyMpId"
          @refresh-articles="showRefreshModalForMp"
        />
      </template>

      <template #main>
        <main class="article-list__main">
          <ArticleToolbar
            :search-text="searchText"
            :filter-type="articleFilterType"
            :refreshing="articleState === 'refreshing' || fullLoading"
            :can-refresh="activeMpId !== ''"
            :has-selection="hasSelection"
            :selection-count="selectedRowKeys.length"
            :has-page-items="articles.length > 0"
            :all-current-page-selected="allCurrentPageSelected"
            :current-page-partially-selected="currentPagePartiallySelected"
            :context="articleContext"
            @update:search-text="searchText = $event"
            @update:filter-type="articleFilterType = $event"
            @search="handleArticleSearch"
            @filter-change="handleArticleFilter"
            @export-articles="handleExportShow"
            @batch-delete="handleBatchDelete"
            @batch-export="handleExportShow"
            @batch-mark-read="markSelectedArticlesAsRead"
            @clear-selection="clearSelection"
            @toggle-page-selection="toggleCurrentPageSelection"
          />

          <ExportModal
            ref="exportModal"
            @confirm="handleExportConfirm"
            @completed="handleExportCompleted"
          />

          <ArticleCardList
            :data="articles"
            :state="articleState"
            :error-message="articleErrorMessage"
            :loading="loading"
            :compact="isCompactDesktop"
            :pagination="pagination"
            :selected-keys="selectedRowKeys"
            :active-article-id="activeArticleId"
            :exported-dirs="exportedArticleDirs"
            :exporting-ids="exportingArticleIds"
            @retry="fetchArticles(articleState === 'error' ? 'initial' : 'refresh')"
            @page-change="handlePageChange"
            @page-size-change="handlePageSizeChange"
            @update:selected-keys="selectedRowKeys = $event"
            @read="viewArticle"
            @export-one="handleExportOne"
            @view-export="handleViewExport"
            @toggle-favorite="toggleFavoriteStatus"
            @refresh="refreshSingleArticle"
            @delete="deleteArticle"
          />


          <a-modal
            v-model:visible="refreshModalVisible"
            :title="refreshTargetMpId === 'all' ? '同步全部公众号文章' : '同步公众号文章'"
          >
            <p v-if="refreshTargetMpId === 'all'" class="refresh-modal-tip">
              将对所有已启用公众号按序同步抓取（需已扫码授权）。页码范围对每个号生效。
            </p>
            <a-form :model="refreshForm" :rules="refreshRules">
              <a-form-item label="起始页" field="startPage">
                <a-input-number v-model="refreshForm.startPage" :min="0" />
              </a-form-item>
              <a-form-item label="结束页" field="endPage">
                <a-input-number v-model="refreshForm.endPage" :min="1" />
              </a-form-item>
            </a-form>
            <template #footer>
              <a-button @click="refreshModalVisible = false">取消</a-button>
              <a-button type="primary" @click="handleRefresh">确定</a-button>
            </template>
          </a-modal>
          <ArticleReadDrawer
            v-model:visible="articleDrawerVisible"
            :article="currentArticle"
            :loading="articleDetailLoading"
            @prev="viewArticle(currentArticle, -1)"
            @next="viewArticle(currentArticle, 1)"
          />
        </main>
      </template>
    </WerssSplitLayout>
  </a-spin>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, inject, watch } from 'vue'
import { Message, Modal } from '@arco-design/web-vue'
import { deleteArticle as deleteArticleApi, getArticleDetail, getRefreshArticleTaskStatus, refreshArticle as refreshArticleApi, toggleArticleFavoriteStatus, toggleArticleReadStatus } from '@/api/article'
import { ExportOPML, ExportMPS, ImportMPS } from '@/api/export'
import ExportModal from '@/components/ExportModal.vue'
import { UpdateMps, toggleMpStatus as toggleMpStatusApi } from '@/api/subscription'
import { formatDateTime } from '@/utils/date'
import { openExportDirectory } from '@/utils/exportDir'
import {
  loadExportedArticleDirs,
  removeExportedArticleDir,
  setExportedArticleDir
} from '@/utils/exportedArticleDirs'
import router from '@/router'
import { useRoute } from 'vue-router'
import { deleteMpApi } from '@/api/subscription'
import { ProxyImage } from '@/utils/constants'
import { WECHAT_AUTH_CONTEXT_KEY, type WechatAuthState } from '@/types/wechatAuth'
import WerssSplitLayout from '@/components/ui/WerssSplitLayout.vue'
import ArticleCardList from './components/ArticleCardList.vue'
import ArticleReadDrawer from './components/ArticleReadDrawer.vue'
import ArticleToolbar from './components/ArticleToolbar.vue'
import SubscriptionSidebar from './components/SubscriptionSidebar.vue'
import { useArticles } from './composables/useArticles'
import { useArticleContext } from './composables/useArticleContext'
import { useArticleSelection } from './composables/useArticleSelection'
import { useSubscriptions } from './composables/useSubscriptions'

const {
  mpList,
  mpLoading,
  mpSearchText,
  mpFilterType,
  mpPagination,
  activeMpId,
  activeFeed,
  state: subscriptionState,
  errorMessage: subscriptionErrorMessage,
  fetchSubscriptions,
  handleMpSearch,
  handleMpPageChange,
  selectSubscription
} = useSubscriptions()
const {
  articles,
  searchText,
  articleFilterType,
  pagination,
  loading,
  state: articleState,
  errorMessage: articleErrorMessage,
  hasLoaded: articlesLoaded,
  fetchArticles,
  handlePageChange,
  handlePageSizeChange,
  handleSearch,
  handleArticleFilterChange
} = useArticles(activeMpId)
const {
  selectedRowKeys,
  hasSelection,
  clearSelection,
  handleBatchDelete
} = useArticleSelection(() => fetchArticles('refresh'))

const allCurrentPageSelected = computed(() => (
  articles.value.length > 0
  && articles.value.every((record) => selectedRowKeys.value.includes(record.id))
))

const currentPagePartiallySelected = computed(() => (
  !allCurrentPageSelected.value
  && articles.value.some((record) => selectedRowKeys.value.includes(record.id))
))

const toggleCurrentPageSelection = () => {
  const currentPageIds = articles.value.map((record) => record.id)
  selectedRowKeys.value = allCurrentPageSelected.value
    ? selectedRowKeys.value.filter((key) => !currentPageIds.includes(key))
    : [...new Set([...selectedRowKeys.value, ...currentPageIds])]
}
const wechatAuthContext = inject(WECHAT_AUTH_CONTEXT_KEY)
const articleAuthState = computed<WechatAuthState>(
  () => wechatAuthContext?.authState.value ?? 'unknown'
)
const articleContext = useArticleContext({
  activeFeed,
  articleCount: computed(() => pagination.value.total),
  articlesLoaded,
  authStatus: articleAuthState
})
const COMPACT_DESKTOP_MAX_WIDTH = 1199
const isCompactDesktop = ref(window.innerWidth <= COMPACT_DESKTOP_MAX_WIDTH)
const updateDesktopDensity = () => {
  isCompactDesktop.value = window.innerWidth <= COMPACT_DESKTOP_MAX_WIDTH
}
let disposed = false
onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('resize', updateDesktopDensity)
})
const waitForPollingInterval = async (milliseconds: number) => {
  await new Promise((resolve) => setTimeout(resolve, milliseconds))
  return !disposed
}
const exportModal = ref()

const canManageMp = (mpId: string) => mpId !== ''

const handleMpClick = (mpId: string) => {
  clearSelection()
  selectSubscription(mpId)
  pagination.value.current = 1
  void fetchArticles()
}

const handleArticleSearch = () => {
  clearSelection()
  handleSearch()
}

const handleArticleFilter = () => {
  clearSelection()
  handleArticleFilterChange()
}

const route = useRoute()

const exportOPML = async () => {
  try {
    const response = await ExportOPML();
    const blob = new Blob([response], { type: 'application/xml' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rss_feed.opml';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  } catch (error) {
    console.error('导出OPML失败:', error);
    Message.error(error?.message || '导出OPML失败');
  }
};
const exportMPS = async () => {
  try {
    const res = await ExportMPS();
    const data = (res as any).data ?? res;
    const blob = data instanceof Blob
      ? data
      : new Blob([data], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '公众号列表.csv';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  } catch (error: any) {
    Message.error(error?.message || '导出公众号失败');
  }
};

const importMPS = async () => {
  try {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const formData = new FormData();
      formData.append('file', file);
      const response = await ImportMPS(formData);
      Message.info(response?.message || "导入成功");
    };
    input.click();
  } catch (error) {
    Message.error(error?.message || '导入公众号失败');
  }
};

const fullLoading = ref(false)

const refreshModalVisible = ref(false)
const refreshTargetMpId = ref('')
const refreshForm = ref({
  startPage: 0,
  endPage: 1
})
const refreshRules = {
  startPage: [{ required: true, message: '请输入开始页码' }],
  endPage: [{ required: true, message: '请输入结束页码' }]
}

/** 侧栏：全部文章 / 单个公众号均打开同步页码设置（全部 → UpdateMps('all')） */
const showRefreshModalForMp = async (mpId: string) => {
  if (!mpId) {
    refreshTargetMpId.value = 'all'
    if (activeMpId.value !== '') {
      handleMpClick('')
    }
    refreshModalVisible.value = true
    return
  }
  refreshTargetMpId.value = mpId
  if (activeMpId.value !== mpId) {
    handleMpClick(mpId)
  }
  refreshModalVisible.value = true
}

const handleRefresh = async () => {
  const mpId = refreshTargetMpId.value || activeMpId.value
  if (!mpId) {
    Message.warning('请选择要同步的公众号')
    return
  }
  fullLoading.value = true
  try {
    const res = await UpdateMps(mpId, {
      start_page: refreshForm.value.startPage,
      end_page: refreshForm.value.endPage
    }) as { started?: number; skipped?: number } | undefined
    if (mpId === 'all') {
      const started = res?.started
      const skipped = res?.skipped
      if (typeof started === 'number') {
        Message.success(
          skipped
            ? `已开始同步 ${started} 个公众号（跳过 ${skipped} 个冷却中）`
            : `已开始同步 ${started} 个公众号`
        )
      } else {
        Message.success('已开始同步全部公众号文章')
      }
    } else {
      Message.success('已开始同步文章列表')
    }
    refreshModalVisible.value = false
    await fetchArticles('refresh')
  } catch (error) {
    console.error('刷新公众号文章失败:', error)
    Message.error(String(error || '刷新失败，请稍后重试'))
  } finally {
    fullLoading.value = false
  }
}

const showAddModal = () => {
  router.push('/add-subscription')
}

const processedContent = (record: any) => ProxyImage(record.content)

const articleDetailLoading = ref(false)
const viewArticle = async (record: any, action_type: number = 0) => {
  articleDetailLoading.value = true
  try {
    // console.log(record)
    const article = await getArticleDetail(record.id,action_type)
    currentArticle.value = {
      id: article.id,
      title: article.title,
      content: processedContent(article),
      time: formatDateTime(article.created_at),
      url: article.url,
      mp_name: article.mp_name || record.mp_name || record.account_name
    }
    activeArticleId.value = record.id
    articleDrawerVisible.value = true

    // 自动标记为已读（仅在查看当前文章时，不是上一篇/下一篇）
    if (action_type === 0 && record.is_read !== 1) {
      await toggleReadStatus(record)
    }
  } catch (error) {
    console.error('获取文章详情错误:', error)
    Message.error(error)
  } finally {
    articleDetailLoading.value = false
  }
}
const currentArticle = ref<{
  id?: number | string
  title: string
  content: string
  time: string
  url: string
  mp_name?: string
} | null>(null)
const articleDrawerVisible = ref(false)
const activeArticleId = ref<number | string | null>(null)
watch(articleDrawerVisible, (visible) => {
  if (!visible) {
    activeArticleId.value = null
  }
})
const refreshingArticleIds = ref<string[]>([])

const deleteArticle = (id: number) => {
  Modal.confirm({
    title: '确认删除',
    content: '确定要删除该文章吗？删除后将无法恢复。',
    okText: '确认',
    cancelText: '取消',
    onOk: async () => {
      await deleteArticleApi(id);
      Message.success('删除成功');
      fetchArticles();
    },
    onCancel: () => {
      Message.info('已取消删除操作');
    }
  });
}

const pollRefreshArticleTask = async (taskId: string) => {
  for (let i = 0; i < 15; i++) {
    if (!(await waitForPollingInterval(2000))) {
      return
    }
    try {
      const task = await getRefreshArticleTaskStatus(taskId)
      if (disposed) {
        return
      }
      if (task?.status === 'success') {
        Message.success(task?.message || '文章刷新成功')
        await fetchArticles()
        return
      }
      if (task?.status === 'failed') {
        Message.error(task?.message || '文章刷新失败')
        return
      }
    } catch (error) {
      console.error('查询文章刷新任务失败:', error)
    }
  }

  if (!disposed) {
    Message.info('刷新任务仍在执行，请稍后手动刷新列表查看结果')
  }
}

const refreshSingleArticle = async (record: any) => {
  const articleId = String(record.id)
  if (refreshingArticleIds.value.includes(articleId)) {
    return
  }

  refreshingArticleIds.value = [...refreshingArticleIds.value, articleId]
  try {
    const res = await refreshArticleApi(record.id)
    if (disposed) {
      return
    }
    const taskId = res?.task_id
    Message.success(res?.message || '已开始刷新，请稍后查看')
    if (taskId) {
      await pollRefreshArticleTask(taskId)
    }
  } catch (error) {
    if (!disposed) {
      console.error('刷新文章失败:', error)
      Message.error(String(error || '刷新文章失败'))
    }
  } finally {
    if (!disposed) {
      refreshingArticleIds.value = refreshingArticleIds.value.filter((id) => id !== articleId)
    }
  }
}

/** 单篇导出完成后：文章 ID → 导出目录（localStorage 持久化，切换页面不丢失） */
const exportedArticleDirs = ref<Record<string, string>>(loadExportedArticleDirs())
/** 正在导出中的单篇文章 ID */
const exportingArticleIds = ref<Array<number | string>>([])

const handleExportShow = async () => {
  const mp_id = articleContext.value.id
  const ids = selectedRowKeys.value
  const mp_name = articleContext.value.name
  let articleTitle: string | undefined
  if (ids.length === 1) {
    articleTitle = articles.value.find((item) => String(item.id) === String(ids[0]))?.title
  }
  exportModal.value.show(mp_id, ids, mp_name, articleTitle)
}

const handleExportOne = (record: { id: number | string; title?: string }) => {
  selectedRowKeys.value = [record.id]
  // 单篇导出时带上标题，用于预填 zip 文件名
  exportModal.value.show(
    articleContext.value.id,
    [record.id],
    articleContext.value.name,
    record.title
  )
}

/** 确认开始导出：单篇时显示按钮 loading */
const handleExportConfirm = (params: { ids?: Array<number | string> }) => {
  const ids = params.ids || []
  if (ids.length !== 1) {
    return
  }
  const articleId = ids[0]
  if (!exportingArticleIds.value.some((id) => String(id) === String(articleId))) {
    exportingArticleIds.value = [...exportingArticleIds.value, articleId]
  }
}

const handleExportCompleted = (payload: { ids: string[]; folderPath: string }) => {
  const ids = payload.ids || []
  exportingArticleIds.value = exportingArticleIds.value.filter(
    (id) => !ids.some((exportedId) => String(exportedId) === String(id))
  )
  if (ids.length !== 1 || !payload.folderPath) {
    return
  }
  // 写入本地缓存，避免切换侧栏/页面后「查看」变回「导出」
  exportedArticleDirs.value = setExportedArticleDir(ids[0], payload.folderPath)
}

const handleViewExport = async (record: { id: number | string }) => {
  const articleId = String(record.id)
  const folderPath = exportedArticleDirs.value[articleId] || loadExportedArticleDirs()[articleId]
  if (!folderPath) {
    Message.warning('未找到导出目录，请重新导出')
    return
  }
  // 同步内存，防止仅缓存有值时界面不一致
  if (!exportedArticleDirs.value[articleId]) {
    exportedArticleDirs.value = {
      ...exportedArticleDirs.value,
      [articleId]: folderPath
    }
  }
  const opened = await openExportDirectory(folderPath)
  if (!opened) {
    // 目录已删或不存在时清掉缓存，按钮恢复为「导出」
    exportedArticleDirs.value = removeExportedArticleDir(articleId)
    Message.warning('导出文件夹不存在或无法打开，请重新导出')
  }
}

const markSelectedArticlesAsRead = async () => {
  const selectedIds = [...selectedRowKeys.value]
  const unreadIds = selectedIds.filter((id) => (
    articles.value.find((article) => article.id === id)?.is_read !== 1
  ))

  if (!unreadIds.length) {
    Message.info('选中的文章均已标记为已读')
    return
  }

  const results = await Promise.allSettled(
    unreadIds.map((id) => toggleArticleReadStatus(id, true))
  )
  const failedIds = unreadIds.filter((_, index) => results[index].status === 'rejected')

  articles.value.forEach((article) => {
    if (unreadIds.includes(article.id) && !failedIds.includes(article.id)) {
      article.is_read = 1
    }
  })

  if (!failedIds.length) {
    Message.success(`已标记${unreadIds.length}篇文章为已读`)
    return
  }

  console.error('批量标记文章已读失败:', failedIds)
  const successCount = unreadIds.length - failedIds.length
  if (successCount > 0) {
    Message.warning(`已标记${successCount}篇文章为已读，${failedIds.length}篇操作失败`)
  } else {
    Message.error(`标记已读失败，共${failedIds.length}篇文章未更新`)
  }
}


const waitForNewMpArticles = async (mpId: string) => {
  handleMpClick(mpId)
  fullLoading.value = true
  try {
    for (let i = 0; i < 15; i++) {
      if (i > 0) {
        if (!(await waitForPollingInterval(2000))) {
          return
        }
      }
      if (disposed) {
        return
      }
      await fetchArticles()
      if (disposed) {
        return
      }
      if (pagination.value.total > 0) {
        Message.success('文章同步完成')
        return
      }
    }
    if (!disposed) {
      Message.info('同步任务仍在执行，请稍后刷新查看')
    }
  } finally {
    if (!disposed) {
      fullLoading.value = false
      router.replace({ path: '/', query: mpId ? { mp_id: mpId } : {} })
    }
  }
}

const initArticlePage = async () => {
  console.log('组件挂载，开始获取数据')
  await fetchSubscriptions()
  console.log('公众号列表获取完成')

  const mpId = typeof route.query.mp_id === 'string' ? route.query.mp_id : ''
  const shouldSync = route.query.sync === '1'

  if (mpId && shouldSync) {
    await waitForNewMpArticles(mpId)
    return
  }

  if (mpId) {
    handleMpClick(mpId)
    return
  }

  fetchArticles()
}

onMounted(() => {
  updateDesktopDensity()
  window.addEventListener('resize', updateDesktopDensity)
  initArticlePage().catch((err) => {
    console.error('初始化失败:', err)
  })
})

const copyMpId = async (mpId: string) => {
  try {
    await navigator.clipboard.writeText(mpId);
    Message.success('MP ID 已复制到剪贴板');
  } catch (error) {
    // 如果 clipboard API 不可用，使用传统方法
    const textArea = document.createElement('textarea');
    textArea.value = mpId;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      Message.success('MP ID 已复制到剪贴板');
    } catch (err) {
      Message.error('复制失败，请手动复制');
      console.error('复制失败:', err);
    }
    document.body.removeChild(textArea);
  }
}

const deleteMp = (mpId: string) => {
  if (!canManageMp(mpId)) {
    return
  }
  Modal.confirm({
    title: '确认删除',
    content: '确定要删除该订阅号吗？删除后将无法恢复。',
    okText: '确认',
    cancelText: '取消',
    onOk: async () => {
      const deletingActiveSubscription = activeMpId.value === mpId
      try {
        await deleteMpApi(mpId);
        Message.success('订阅号删除成功');
      } catch (error) {
        console.error('删除订阅号失败:', error);
        Message.error('删除订阅号失败，请稍后重试');
        return
      }

      if (deletingActiveSubscription) {
        clearSelection()
        selectSubscription('')
        pagination.value.current = 1
        if (route.query.mp_id || route.query.sync) {
          void router.replace({ path: route.path, query: {} }).catch((error) => {
            console.error('清理已删除公众号路由参数失败:', error)
          })
        }
      }

      const refreshSubscriptionsAfterDelete = async () => {
        await fetchSubscriptions('refresh')
        if (subscriptionErrorMessage.value) {
          throw new Error(subscriptionErrorMessage.value)
        }
      }
      const refreshArticlesAfterDelete = async () => {
        await fetchArticles('refresh')
        if (articleErrorMessage.value) {
          throw new Error(articleErrorMessage.value)
        }
      }
      const refreshTasks = [refreshSubscriptionsAfterDelete()]
      if (deletingActiveSubscription) {
        refreshTasks.push(refreshArticlesAfterDelete())
      }

      const refreshResults = await Promise.allSettled(refreshTasks)
      const refreshErrors = refreshResults
        .filter((result) => result.status === 'rejected')
        .map((result) => result.status === 'rejected' ? result.reason : null)
      if (refreshErrors.length) {
        console.error('删除公众号后部分列表刷新失败:', refreshErrors)
        Message.warning('删除成功，但部分列表刷新失败，请稍后重试')
      }
    },
    onCancel: () => {
      Message.info('已取消删除操作');
    }
  });
}

const toggleMpStatus = async (mpId: string, newStatus: number) => {
  if (!canManageMp(mpId)) {
    return
  }
  try {
    await toggleMpStatusApi(mpId, newStatus);
    Message.success(newStatus === 0 ? '公众号已禁用' : '公众号已启用');
    // 更新本地数据
    const index = mpList.value.findIndex(item => item.id === mpId);
    if (index !== -1) {
      mpList.value[index].status = newStatus;
    }
  } catch (error) {
    console.error('更新公众号状态失败:', error);
    Message.error('更新公众号状态失败');
  }
}

const importArticles = () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      const data = JSON.parse(content);
      // 这里应该调用API导入数据
      Message.success(`成功导入${data.length}篇文章`);
    } catch (error) {
      console.error('导入文章失败:', error);
      Message.error('导入失败，请检查文件格式');
    }
  };
  input.click();
};

const exportArticles = () => {
  if (!articles.value.length) {
    Message.warning('没有文章可导出');
    return;
  }

  const data = JSON.stringify(articles.value, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `articles_${activeMpId.value || 'all'}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  Message.success('导出成功');
};

// 切换文章阅读状态
const toggleReadStatus = async (record: any) => {
  try {
    const newReadStatus = record.is_read === 1 ? false : true;
    await toggleArticleReadStatus(record.id, newReadStatus);

    // 更新本地数据
    const index = articles.value.findIndex(item => item.id === record.id);
    if (index !== -1) {
      articles.value[index].is_read = newReadStatus ? 1 : 0;
    }

    Message.success(`文章已标记为${newReadStatus ? '已读' : '未读'}`);
  } catch (error) {
    console.error('更新阅读状态失败:', error);
    Message.error('更新阅读状态失败');
  }
};

const toggleFavoriteStatus = async (record: any) => {
  try {
    const newFavoriteStatus = record.is_favorite === 1 ? false : true
    await toggleArticleFavoriteStatus(record.id, newFavoriteStatus)

    const index = articles.value.findIndex(item => item.id === record.id)
    if (index !== -1) {
      articles.value[index].is_favorite = newFavoriteStatus ? 1 : 0
    }

    Message.success(newFavoriteStatus ? '收藏成功' : '已取消收藏')

    // 如果当前筛选是"已收藏"且取消了收藏,需要刷新列表
    if (articleFilterType.value === 'favorite' && !newFavoriteStatus) {
      pagination.value.current = 1
      fetchArticles()
    }
  } catch (error) {
    console.error('更新收藏状态失败:', error)
    Message.error('更新收藏状态失败')
  }
}
</script>

<style scoped>
.article-list-loading,
.article-list-loading :deep(.arco-spin),
.article-list {
  width: 100%;
  height: 100%;
}

.article-list-loading :deep(.arco-spin-children) {
  height: 100%;
}

.article-list__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 100%;
  gap: var(--werss-space-3);
  padding: var(--werss-space-5);
  background: var(--werss-page-bg);
}

.article-list__danger-option {
  color: var(--werss-danger);
}

.refresh-modal-tip {
  margin: 0 0 var(--werss-space-3);
  color: var(--werss-text-secondary, #666);
  font-size: 13px;
  line-height: 1.5;
}

@media (max-width: 1199px) {
  .article-list__main {
    gap: var(--werss-space-2);
    padding: var(--werss-space-3);
  }
}

</style>
