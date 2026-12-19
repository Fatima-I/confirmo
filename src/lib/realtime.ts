import type { RealtimeChannel } from '@supabase/supabase-js'
import { getSupabaseClient } from './supabase.ts'

export function subscribeKey(key: string, callback: () => void): () => void {
  const client = getSupabaseClient()
  const channel: RealtimeChannel = client
    .channel(`signal:${key}`)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'signals',
      filter: `key=eq.${key}`,
    }, callback)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'signals',
      filter: `key=eq.${key}`,
    }, callback)
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}
