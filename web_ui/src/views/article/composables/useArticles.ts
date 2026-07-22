import { computed, onBeforeUnmount, ref, type ComputedRef, type Ref } from 'vue'
import {
  getArticles,
  type Article,
  type ArticleListParams
} from '@/api/article'

export type AsyncViewState = 'initial-loading' | 'refreshing' | 'empty' | 'error' | 'data'
export type ArticleFilter = '' | 'favorite' | 'has_content' | 'no_content' | 'updating' | 'deleted'

export type ArticleListItem = Article

export interface ArticlePagination {
  current: number
  pageSize: number
  total: number
  showTotal: boolean
  showJumper: boolean
  showPageSize: boolean
  pageSizeOptions: number[]
}

interface UseArticlesResult {
  articles: Ref<ArticleListItem[]>
  searchText: Ref<string>
  articleFilterType: Ref<ArticleFilter>
  pagination: Ref<ArticlePagination>
  loading: ComputedRef<boolean>
  state: ComputedRef<AsyncViewState>
  errorMessage: Ref<string>
  hasLoaded: Ref<boolean>
  fetchArticles: (mode?: 'initial' | 'refresh') => Promise<void>
  handlePageChange: (page: number) => void
  handlePageSizeChange: (pageSize: number) => void
  handleSearch: () => void
  handleArticleFilterChange: () => void
}

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message
  }
  return String(error || '获取文章列表失败')
}

export const useArticles = (activeMpId: Ref<string>): UseArticlesResult => {
  const articles = ref<ArticleListItem[]>([])
  const searchText = ref('')
  const articleFilterType = ref<ArticleFilter>('')
  const pagination = ref<ArticlePagination>({
    current: 1,
    pageSize: 10,
    total: 0,
    showTotal: true,
    showJumper: true,
    showPageSize: true,
    pageSizeOptions: [10, 20, 50, 100]
  })
  const pendingMode = ref<'initial' | 'refresh' | null>(null)
  const hasLoaded = ref(false)
  const errorMessage = ref('')
  let requestSequence = 0
  let disposed = false

  onBeforeUnmount(() => {
    disposed = true
    requestSequence += 1
  })

  const loading = computed(() => pendingMode.value !== null)
  const state = computed<AsyncViewState>(() => {
    if (pendingMode.value === 'initial') {
      return 'initial-loading'
    }
    if (pendingMode.value === 'refresh') {
      return 'refreshing'
    }
    if (!hasLoaded.value && errorMessage.value) {
      return 'error'
    }
    return articles.value.length ? 'data' : 'empty'
  })

  const fetchArticles = async (mode?: 'initial' | 'refresh') => {
    if (disposed) {
      return
    }
    const requestId = ++requestSequence
    const requestMode = mode ?? (hasLoaded.value ? 'refresh' : 'initial')
    pendingMode.value = requestMode
    errorMessage.value = ''
    try {
      const params: ArticleListParams = {
        page: pagination.value.current - 1,
        pageSize: pagination.value.pageSize,
        search: searchText.value,
        mp_id: activeMpId.value
      }

      const filter = articleFilterType.value
      if (filter === 'favorite') {
        params.only_favorite = true
      } else if (filter === 'has_content') {
        params.has_content = true
      } else if (filter === 'no_content') {
        params.has_content = false
      } else if (filter === 'updating') {
        params.status = 'updating'
      } else if (filter === 'deleted') {
        params.status = 'deleted'
      }

      console.log('请求文章列表参数:', params)
      const res = await getArticles(params)
      if (requestId !== requestSequence) {
        return
      }
      const nextArticles = (res.list || []).map((item) => ({
        ...item,
        mp_name: item.mp_name || item.account_name || '未知公众号',
        publish_time: item.publish_time || item.create_time || '-',
        url: item.url || `https://mp.weixin.qq.com/s/${item.id}`,
        is_favorite: item.is_favorite === 1 ? 1 : 0
      }))

      articles.value = nextArticles
      pagination.value.total = res.total || 0
      hasLoaded.value = true
    } catch (error) {
      if (requestId !== requestSequence) {
        return
      }
      errorMessage.value = getErrorMessage(error)
      console.error('获取文章列表错误:', error)
    } finally {
      if (requestId === requestSequence) {
        pendingMode.value = null
      }
    }
  }

  const handlePageChange = (page: number) => {
    console.log('文章分页事件触发:', { page })
    pagination.value.current = page
    void fetchArticles('refresh')
  }

  const handlePageSizeChange = (pageSize: number) => {
    console.log('文章页面大小改变:', { pageSize })
    pagination.value.pageSize = pageSize
    pagination.value.current = 1
    void fetchArticles('refresh')
  }

  const handleSearch = () => {
    pagination.value.current = 1
    void fetchArticles('refresh')
  }

  const handleArticleFilterChange = () => {
    pagination.value.current = 1
    void fetchArticles('refresh')
  }

  return {
    articles,
    searchText,
    articleFilterType,
    pagination,
    loading,
    state,
    errorMessage,
    hasLoaded,
    fetchArticles,
    handlePageChange,
    handlePageSizeChange,
    handleSearch,
    handleArticleFilterChange
  }
}
