import { useEffect } from 'react'

interface PageTitleOptions {
  /** Ask search engines not to list the page (seller, rider and customer pages hold private links). */
  noindex?: boolean
  /** Unseen items, shown as "(3) Title" in the tab. */
  count?: number
}

let noindexUsers = 0
let noindexMeta: HTMLMetaElement | null = null

function addNoIndex() {
  noindexUsers += 1
  if (noindexMeta) return
  noindexMeta = document.createElement('meta')
  noindexMeta.name = 'robots'
  noindexMeta.content = 'noindex'
  document.head.append(noindexMeta)
}

function removeNoIndex() {
  noindexUsers = Math.max(0, noindexUsers - 1)
  if (noindexUsers > 0 || !noindexMeta) return
  noindexMeta.remove()
  noindexMeta = null
}

/**
 * Names the browser tab for the current page. Pass null while a parent route should leave the
 * title to the page inside it: React runs a child's effects before its parent's, so a parent
 * that always set a title would overwrite the child's.
 */
export function usePageTitle(title: string | null, { count = 0, noindex = false }: PageTitleOptions = {}) {
  useEffect(() => {
    if (title === null) return
    document.title = count > 0 ? `(${count}) ${title}` : title
  }, [count, title])

  useEffect(() => {
    if (!noindex) return
    addNoIndex()
    return removeNoIndex
  }, [noindex])
}
