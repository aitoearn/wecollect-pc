import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { Message, Modal } from '@arco-design/web-vue'
import { deleteArticle } from '@/api/article'

export type ArticleId = number | string

type SettledResult<T> =
  | { status: 'fulfilled'; value: T }
  | { status: 'rejected'; reason: unknown }

declare global {
  interface PromiseConstructor {
    // Electron 运行时支持 allSettled；此声明兼容项目仍使用 ES2015 lib 的 tsconfig。
    allSettled<T>(
      values: readonly (T | PromiseLike<T>)[]
    ): Promise<SettledResult<Awaited<T>>[]>
  }
}

interface UseArticleSelectionResult {
  selectedRowKeys: Ref<ArticleId[]>
  hasSelection: ComputedRef<boolean>
  clearSelection: () => void
  handleBatchDelete: () => void
}

export const useArticleSelection = (
  refreshArticles: () => void | Promise<void>
): UseArticleSelectionResult => {
  const selectedRowKeys = ref<ArticleId[]>([])
  const hasSelection = computed(() => selectedRowKeys.value.length > 0)

  const clearSelection = () => {
    selectedRowKeys.value = []
  }

  const handleBatchDelete = () => {
    const confirmedIds = [...selectedRowKeys.value]
    if (!confirmedIds.length) {
      return
    }
    Modal.confirm({
      title: '确认批量删除',
      content: `确定要删除选中的${confirmedIds.length}篇文章吗？删除后将无法恢复。`,
      okText: '确认',
      cancelText: '取消',
      onOk: async () => {
        const results = await Promise.allSettled(
          confirmedIds.map((id) => deleteArticle(id))
        )
        const failedIds = confirmedIds.filter((_, index) => results[index].status === 'rejected')
        const failedReasons: unknown[] = []
        results.forEach((result) => {
          if (result.status === 'rejected') {
            failedReasons.push(result.reason)
          }
        })
        const successCount = confirmedIds.length - failedIds.length

        selectedRowKeys.value = failedIds
        if (failedReasons.length) {
          console.error('批量删除部分文章失败:', failedReasons)
        }
        if (successCount > 0) {
          try {
            await refreshArticles()
          } catch (error) {
            console.error('批量删除后刷新文章列表失败:', error)
          }
        }

        if (!failedIds.length) {
          Message.success(`成功删除${successCount}篇文章`)
        } else if (successCount > 0) {
          Message.warning(`成功删除${successCount}篇文章，${failedIds.length}篇删除失败`)
        } else {
          Message.error(`删除失败，共${failedIds.length}篇文章未删除`)
        }
      },
      onCancel: () => {
        Message.info('已取消批量删除操作')
      }
    })
  }

  return {
    selectedRowKeys,
    hasSelection,
    clearSelection,
    handleBatchDelete
  }
}
