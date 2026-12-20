import { WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { isEmbedded } from '../../lib/embed.ts'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const isOnline = () => navigator.onLine

/** A slim saffron bar at the top of every page while the browser reports no connection. */
export function OfflineBar() {
  const t = useT()
  const online = useSyncExternalStore(subscribe, isOnline, () => true)
  // The /demo page shows its own bar above both frames.
  if (online || isEmbedded()) return null
  return (
    <div className="offline-bar" role="status">
      <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} />
      <span>{t('offline.bar')}</span>
    </div>
  )
}
