import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { getSubscriptions } from '@/api/subscription'

export type SubscriptionFilter = 'all' | 'active' | 'disabled'
export type SubscriptionViewState = 'initial-loading' | 'refreshing' | 'empty' | 'error' | 'data'

export interface SubscriptionListItem {
  id: string
  name: string
  avatar: string
  mp_intro: string
  article_count: number | null
  status: number | null
  sync_time: string | null
  isResolved: boolean
}

interface SubscriptionListResponse {
  list?: Array<Record<string, unknown>>
  total?: number
}

interface SubscriptionPagination {
  current: number
  pageSize: number
  total: number
  showPageSize: boolean
  showJumper: boolean
  showTotal: boolean
  pageSizeOptions: number[]
}

interface UseSubscriptionsResult {
  mpList: Ref<SubscriptionListItem[]>
  mpLoading: ComputedRef<boolean>
  mpSearchText: Ref<string>
  mpFilterType: Ref<SubscriptionFilter>
  mpPagination: Ref<SubscriptionPagination>
  activeMpId: Ref<string>
  activeFeed: Ref<SubscriptionListItem | undefined>
  state: ComputedRef<SubscriptionViewState>
  errorMessage: Ref<string>
  fetchSubscriptions: (mode?: 'initial' | 'refresh') => Promise<void>
  handleMpSearch: () => void
  handleMpPageChange: (page: number, pageSize: number) => void
  selectSubscription: (mpId: string) => void
}

const ALL_SUBSCRIPTIONS_ITEM: SubscriptionListItem = {
  id: '',
  name: '全部',
  avatar: '/static/logo.png',
  mp_intro: '显示所有公众号文章',
  article_count: null,
  status: 1,
  sync_time: null,
  isResolved: true
}

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message
  }
  return String(error || '获取公众号列表失败')
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null
)

const normalizeSubscriptionResponse = (response: unknown): SubscriptionListResponse => {
  if (!isRecord(response)) {
    return { list: [], total: 0 }
  }
  return {
    list: Array.isArray(response.list) ? response.list.filter(isRecord) : [],
    total: typeof response.total === 'number' ? response.total : 0
  }
}

export const useSubscriptions = (): UseSubscriptionsResult => {
  const mpList = ref<SubscriptionListItem[]>([])
  const mpSearchText = ref('')
  const mpFilterType = ref<SubscriptionFilter>('all')
  const activeMpId = ref('')
  const activeFeed = ref<SubscriptionListItem | undefined>({ ...ALL_SUBSCRIPTIONS_ITEM })
  const mpPagination = ref<SubscriptionPagination>({
    current: 1,
    pageSize: 10,
    total: 0,
    showPageSize: false,
    showJumper: false,
    showTotal: true,
    pageSizeOptions: [5, 10, 15]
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

  const mpLoading = computed(() => pendingMode.value !== null)
  const state = computed<SubscriptionViewState>(() => {
    if (pendingMode.value === 'initial') {
      return 'initial-loading'
    }
    if (pendingMode.value === 'refresh') {
      return 'refreshing'
    }
    if (!hasLoaded.value && errorMessage.value) {
      return 'error'
    }
    return mpList.value.length ? 'data' : 'empty'
  })

  const fetchSubscriptions = async (mode?: 'initial' | 'refresh') => {
    if (disposed) {
      return
    }
    const requestId = ++requestSequence
    const requestMode = mode ?? (hasLoaded.value ? 'refresh' : 'initial')
    pendingMode.value = requestMode
    errorMessage.value = ''
    try {
      let status: number | undefined
      if (mpFilterType.value === 'active') {
        status = 1
      } else if (mpFilterType.value === 'disabled') {
        status = 0
      }

      const response = await getSubscriptions({
        page: mpPagination.value.current - 1,
        pageSize: mpPagination.value.pageSize,
        kw: mpSearchText.value,
        status
      })
      if (requestId !== requestSequence) {
        return
      }
      const res = normalizeSubscriptionResponse(response)

      const nextList: SubscriptionListItem[] = (res.list || []).map((item) => ({
        id: String(item.id || item.mp_id || ''),
        name: String(item.name || item.mp_name || ''),
        avatar: String(item.avatar || item.mp_cover || ''),
        mp_intro: String(item.mp_intro || ''),
        article_count: typeof item.article_count === 'number' ? item.article_count : null,
        status: typeof item.status === 'number' ? item.status : 1,
        sync_time: typeof item.sync_time === 'string' && item.sync_time ? item.sync_time : null,
        isResolved: true
      }))

      mpList.value = nextList
      mpPagination.value.total = res.total || 0
      hasLoaded.value = true

      if (!activeMpId.value) {
        activeFeed.value = {
          ...ALL_SUBSCRIPTIONS_ITEM,
          article_count: typeof res.total === 'number' ? res.total : null
        }
      } else {
        const current = nextList.find((item) => item.id === activeMpId.value)
        if (current) {
          activeFeed.value = current
        }
      }
    } catch (error) {
      if (requestId !== requestSequence) {
        return
      }
      errorMessage.value = getErrorMessage(error)
      console.error('获取公众号列表错误:', error)
    } finally {
      if (requestId === requestSequence) {
        pendingMode.value = null
      }
    }
  }

  const handleMpSearch = () => {
    mpPagination.value.current = 1
    void fetchSubscriptions('refresh')
  }

  const handleMpPageChange = (page: number, pageSize: number) => {
    mpPagination.value.current = page
    mpPagination.value.pageSize = pageSize
    void fetchSubscriptions('refresh')
  }

  const selectSubscription = (mpId: string) => {
    activeMpId.value = mpId
    const matchedSubscription = mpList.value.find((item) => item.id === mpId)
    if (matchedSubscription) {
      activeFeed.value = matchedSubscription
      return
    }
    if (!mpId) {
      activeFeed.value = { ...ALL_SUBSCRIPTIONS_ITEM }
      return
    }
    activeFeed.value = {
      id: mpId,
      name: mpId,
      avatar: '',
      mp_intro: '',
      article_count: null,
      status: null,
      sync_time: null,
      isResolved: false
    }
  }

  watch(mpFilterType, () => {
    mpPagination.value.current = 1
    void fetchSubscriptions('refresh')
  })

  return {
    mpList,
    mpLoading,
    mpSearchText,
    mpFilterType,
    mpPagination,
    activeMpId,
    activeFeed,
    state,
    errorMessage,
    fetchSubscriptions,
    handleMpSearch,
    handleMpPageChange,
    selectSubscription
  }
}
