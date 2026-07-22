import http from './http'

/**
 * 文章实体接口
 * @property id 文章ID
 * @property title 文章标题
 * @property content 文章内容
 * @property mp_name 公众号名称
 * @property publish_time 发布时间
 * @property status 文章状态
 * @property link 文章链接
 * @property created_at 创建时间
 * @property is_read 阅读状态
 */
export interface Article {
  id: number | string
  title: string
  content: string
  mp_name: string
  mp_id?: string
  account_name?: string
  publish_time: string | number
  create_time?: string | number
  status: number | string
  link: string
  url?: string
  pic_url?: string
  created_at: string
  has_content?: number
  copyright_stat?: number
  item_show_type?: number
  show_type?: number
  is_read?: number
  is_favorite?: number
}

/**
 * 文章列表查询参数接口
 * @property offset 分页偏移量
 * @property limit 每页数量
 * @property search 搜索关键词
 * @property status 文章状态
 * @property mp_id 公众号ID
 */
export interface ArticleListParams {
  page?: number
  pageSize?: number
  offset?: number
  limit?: number
  search?: string
  status?: number | string
  mp_id?: string
  has_content?: boolean
  only_favorite?: boolean
}

/**
 * 文章列表查询结果接口
 * @property code 状态码
 * @property data 文章列表数据
 */
export interface ArticleListResult {
  list: Article[]
  total: number
}

/**
 * 获取文章列表
 * @param params 查询参数
 * @returns 文章列表结果
 */
export const getArticles = (params: ArticleListParams) => {
  // 转换分页参数
  const apiParams = {
    offset: (params.page || 0) * (params.pageSize || 10),
    limit: params.pageSize || 10,
    search: params.search,
    status: params.status,
    mp_id: params.mp_id,
    has_content: params.has_content,
    only_favorite: params.only_favorite
  }
  return http.get<ArticleListResult, ArticleListResult>('/wx/articles', {
    params: apiParams
  })
}

/**
 * 获取文章详情
 * @param id 文章ID
 * @parama 类型 0当前,-1上一篇,1下一篇
 * @returns 文章详情结果
 */
export const getArticleDetail = (id: number, action_type: number = 0) => {
  const detailParams = { params: { content: true } }
  switch(action_type){
    case -1:
      return http.get<{code: number, data: Article}>(`/wx/articles/${id}/prev`, detailParams)
    case 1:
      return http.get<{code: number, data: Article}>(`/wx/articles/${id}/next`, detailParams)
    default:
      // 默认获取当前文章详情
      return http.get<{code: number, data: Article}>(`/wx/articles/${id}`, detailParams)
  }
}

/**
 * 删除文章
 * @param id 文章ID
 * @returns 删除结果
 */
export const deleteArticle = (id: number | string) => {
  return http.delete<{code: number, message: string}>(`/wx/articles/${id}`)
}

/**
 * 刷新单篇文章内容
 * @param id 文章ID
 * @returns 任务信息
 */
export const refreshArticle = (id: number | string) => {
  return http.post<{code: number, message: string}>(`/wx/articles/${id}/refresh`)
}

/**
 * 查询单篇文章刷新任务状态
 * @param taskId 任务ID
 * @returns 任务状态
 */
export const getRefreshArticleTaskStatus = (taskId: string) => {
  return http.get<{code: number, data: any}>(`/wx/articles/refresh/tasks/${taskId}`)
}

/**
 * 切换文章阅读状态
 * @param id 文章ID
 * @param is_read 阅读状态
 * @returns 操作结果
 */
export const toggleArticleReadStatus = (id: number | string, is_read: boolean) => {
  return http.put<{code: number, message: string, is_read: boolean}>(`/wx/articles/${id}/read`, null, {
    params: { is_read }
  })
}

/**
 * 切换文章收藏状态
 * @param id 文章ID
 * @param is_favorite 收藏状态
 * @returns 操作结果
 */
export const toggleArticleFavoriteStatus = (id: number | string, is_favorite: boolean) => {
  return http.put<{code: number, message: string, is_favorite: boolean}>(`/wx/articles/${id}/favorite`, null, {
    params: { is_favorite }
  })
}

