import { computed, type ComputedRef, type Ref } from 'vue'
import type { WechatAuthState } from '@/types/wechatAuth'
import type { SubscriptionListItem } from './useSubscriptions'

export type ArticleAuthStatus = WechatAuthState

export interface ArticleContext {
  id: string
  name: string
  articleCount: number | null
  authStatus: ArticleAuthStatus
  updatedAt: string | null
}

interface UseArticleContextOptions {
  activeFeed: Ref<SubscriptionListItem | undefined>
  articleCount: Ref<number>
  articlesLoaded: Ref<boolean>
  authStatus?: Readonly<Ref<ArticleAuthStatus>>
}

export const useArticleContext = ({
  activeFeed,
  articleCount,
  articlesLoaded,
  authStatus
}: UseArticleContextOptions): ComputedRef<ArticleContext> => computed(() => ({
  id: activeFeed.value?.id ?? '',
  name: activeFeed.value?.name || '全部',
  articleCount: articlesLoaded.value ? articleCount.value : null,
  authStatus: activeFeed.value?.isResolved === false
    ? 'unknown'
    : authStatus?.value ?? 'unknown',
  updatedAt: activeFeed.value?.sync_time ?? null
}))
