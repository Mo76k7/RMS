import { supabase } from '../lib/supabase';

const QUEUE_KEY = 'pending_orders_queue';

/**
 * Retrieves all currently queued pending orders from localStorage.
 */
export function getPendingOrderQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error('Error reading pending order queue:', err);
    return [];
  }
}

/**
 * Saves the given array of orders to localStorage.
 */
function savePendingOrderQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.error('Error saving pending order queue:', err);
  }
}

/**
 * Adds an order operation to the offline retry queue.
 * @param {Object} operation - { type: 'insert' | 'update', payload: Object, targetId?: string, localId: string }
 */
export function queueOfflineOrder(operation) {
  const queue = getPendingOrderQueue();
  const entry = {
    localId: operation.localId || `local_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    type: operation.type || 'insert',
    payload: operation.payload,
    targetId: operation.targetId || null,
    queuedAt: new Date().toISOString()
  };

  queue.push(entry);
  savePendingOrderQueue(queue);
  return entry;
}

/**
 * Checks if a given error is a network or connectivity failure.
 */
export function isNetworkError(error) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!error) return false;
  const msg = (error.message || String(error)).toLowerCase();
  return (
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline') ||
    msg.includes('load failed') ||
    error.name === 'TypeError' ||
    error.status === 0
  );
}

let isSyncing = false;

/**
 * Syncs all pending orders from the local queue to Supabase.
 * @param {Function} [onSynced] - Optional callback called with number of successfully synced orders.
 */
export async function syncPendingOrders(onSynced) {
  if (isSyncing) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const queue = getPendingOrderQueue();
  if (!queue || queue.length === 0) return;

  isSyncing = true;
  const remaining = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      if (item.type === 'insert') {
        const { error } = await supabase.from('orders').insert(item.payload);
        if (error) {
          if (isNetworkError(error)) {
            remaining.push(item);
          } else {
            console.error('Failed to sync insert order (permanent):', error);
          }
        } else {
          syncedCount++;
        }
      } else if (item.type === 'update' && item.targetId) {
        const { error } = await supabase
          .from('orders')
          .update(item.payload)
          .eq('id', item.targetId);
        if (error) {
          if (isNetworkError(error)) {
            remaining.push(item);
          } else {
            console.error('Failed to sync update order (permanent):', error);
          }
        } else {
          syncedCount++;
        }
      }
    } catch (err) {
      if (isNetworkError(err)) {
        remaining.push(item);
      } else {
        console.error('Unexpected error syncing order item:', err);
      }
    }
  }

  savePendingOrderQueue(remaining);
  isSyncing = false;

  if (syncedCount > 0 && typeof onSynced === 'function') {
    onSynced(syncedCount);
  }
}

// Automatically register online listener for seamless background sync
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.log('[OrderQueue] Device online: syncing pending orders...');
    syncPendingOrders((count) => {
      console.log(`[OrderQueue] Successfully synced ${count} pending orders.`);
    });
  });
}
