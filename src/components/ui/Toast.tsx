import { useCallback, useState, type ReactNode } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { ToastContext } from './ToastContext.ts'

interface ToastMessage {
  id: number
  text: string
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const showToast = useCallback((text: string) => setToast({ id: Date.now(), text }), [])
  const t = useT()

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite" key={toast.id}>
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label={t('common.dismiss')}>×</button>
        </div>
      )}
    </ToastContext.Provider>
  )
}
