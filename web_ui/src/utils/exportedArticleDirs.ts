/** 单篇导出后的「查看」目录：跨页面切换持久化 */

const STORAGE_KEY = 'werss_exported_article_dirs'

export type ExportedArticleDirMap = Record<string, string>

export function loadExportedArticleDirs(): ExportedArticleDirMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    const result: ExportedArticleDirMap = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string' && value.trim()) {
        result[String(key)] = value.trim()
      }
    }
    return result
  } catch (error) {
    console.error('读取导出目录缓存失败:', error)
    return {}
  }
}

export function saveExportedArticleDirs(map: ExportedArticleDirMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch (error) {
    console.error('保存导出目录缓存失败:', error)
  }
}

export function setExportedArticleDir(articleId: string | number, folderPath: string): ExportedArticleDirMap {
  const next = {
    ...loadExportedArticleDirs(),
    [String(articleId)]: folderPath
  }
  saveExportedArticleDirs(next)
  return next
}

export function removeExportedArticleDir(articleId: string | number): ExportedArticleDirMap {
  const next = { ...loadExportedArticleDirs() }
  delete next[String(articleId)]
  saveExportedArticleDirs(next)
  return next
}
