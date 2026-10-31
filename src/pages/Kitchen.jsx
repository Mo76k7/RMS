import React, { useEffect, useState, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { ChefHat, CheckCircle, Clock, Volume2, VolumeX, AlertTriangle, AlertCircle, RotateCcw } from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';
import { timeAgo } from '../utils/time';
import { getBusinessDayRange } from '../utils/businessDay';

export default function Kitchen() {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [activeStaff, setActiveStaff] = useState(null);
  const [orders, setOrders] = useState([]);
  const [recentReadyOrders, setRecentReadyOrders] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all', 'pending', 'preparing', 'ready'
  const [updatingOrders, setUpdatingOrders] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [audioEnabled, setAudioEnabled] = useState(false);

  const toggleItemCompleted = async (orderId, itemIndex) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !Array.isArray(order.items)) return;

    const updatedItems = order.items.map((item, idx) => {
      if (idx === itemIndex) {
        return { ...item, completed: !item.completed };
      }
      return item;
    });

    // Optimistic local state update
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, items: updatedItems } : o))
    );

    // Cross-device sync via Supabase
    try {
      await supabase
        .from('orders')
        .update({
          items: updatedItems,
          updated_at: new Date().toISOString()
        })
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);
    } catch (err) {
      console.error('Failed to sync item completion to Supabase:', err);
    }
  };
  
  const audioContextRef = useRef(null);
  const audioEnabledRef = useRef(audioEnabled);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  // Timer to update elapsed times every minute
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const initAudio = () => {
    if (!audioContextRef.current) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new AudioContext();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    setAudioEnabled(true);
  };

  const playChime = () => {
    if (!audioEnabledRef.current || !audioContextRef.current) return;
    try {
      const ctx = audioContextRef.current;
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.5);
      gainNode.gain.setValueAtTime(1, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.log('Audio playback failed', e);
    }
  };

  const isWithin24Hours = (createdAt) => (Date.now() - new Date(createdAt).getTime()) <= 24 * 60 * 60 * 1000;

  const KITCHEN_STATUS_SET = ['pending', 'in_prep', 'preparing', 'confirmed', 'cooking'];

  const fetchKitchenOrders = async () => {
    if (!restaurant?.id) return;
    const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
    const { startIso } = getBusinessDayRange(cutoff);

    const [{ data: activeData, error: activeErr }, { data: readyData, error: readyErr }] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .in('status', KITCHEN_STATUS_SET)
        .order('created_at', { ascending: true }),
      supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('status', 'ready')
        .order('updated_at', { ascending: false })
        .limit(15)
    ]);

    if (!activeErr && activeData) setOrders(activeData.filter(o => isWithin24Hours(o.created_at)));
    if (!readyErr && readyData) setRecentReadyOrders(readyData.filter(o => isWithin24Hours(o.created_at || o.updated_at)));
  };

  useEffect(() => {
    if (!restaurant?.id) return;

    // 2. Realtime listener for incoming orders from waiters (subscribe FIRST)
    const channelId = `kitchen-orders-${restaurant.id}-${crypto.randomUUID()}`;
    const channel = supabase
      .channel(channelId)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          console.log('[KITCHEN REALTIME] orders', payload.eventType, payload.new);
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;
          const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
          const { startIso } = getBusinessDayRange(cutoff);
          
          const isOlder = payload.new?.created_at && new Date(payload.new.created_at) < new Date(startIso);
          const isActive = payload.new?.status && (KITCHEN_STATUS_SET.includes(payload.new.status) || payload.new.status === 'ready');
          
          if (isOlder && !isActive) return;
          if (payload.new?.created_at && !isWithin24Hours(payload.new.created_at)) return;

          if (payload.eventType === 'INSERT') {
            if (KITCHEN_STATUS_SET.includes(payload.new.status)) {
              setOrders((prev) => {
                const exists = prev.some((ord) => ord.id === payload.new.id);
                if (exists) {
                  return prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord));
                }
                return [...prev, payload.new];
              });
              if (['pending', 'confirmed'].includes(payload.new.status)) playChime();
            } else if (payload.new.status === 'ready') {
              setRecentReadyOrders((prev) => [payload.new, ...prev.filter(o => o.id !== payload.new.id)].slice(0, 15));
            }
          } else if (payload.eventType === 'UPDATE') {
            const inKitchenSet = KITCHEN_STATUS_SET.includes(payload.new?.status);
            const isReady = payload.new?.status === 'ready';
            const isCancelled = payload.new?.status === 'cancelled';

            setOrders((prev) => {
              const exists = prev.some((ord) => ord.id === payload.new.id);
              if (inKitchenSet) {
                return exists
                  ? prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord))
                  : [...prev, payload.new];
              }
              if (isCancelled) {
                if (exists) {
                  return prev.map((ord) => {
                    if (ord.id === payload.new.id) {
                      return { ...ord, status: 'cancelled', cancelledReason: payload.new.notes || 'Order cancelled' };
                    }
                    return ord;
                  });
                }
              }
              return prev.filter((ord) => ord.id !== payload.new.id);
            });

            if (isReady) {
              setRecentReadyOrders((prev) => [payload.new, ...prev.filter(o => o.id !== payload.new.id)].slice(0, 15));
            } else {
              setRecentReadyOrders((prev) => prev.filter(o => o.id !== payload.new.id));
            }
          } else if (payload.eventType === 'DELETE') {
            setOrders((prev) => prev.filter((ord) => ord.id !== payload.old?.id));
            setRecentReadyOrders((prev) => prev.filter((ord) => ord.id !== payload.old?.id));
          }
        }
      )
      .subscribe((status) => {
        console.log(`[KITCHEN REALTIME STATUS ${Date.now()}]`, status);
        if (status === 'SUBSCRIBED') {
          fetchKitchenOrders();
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Resubscribe channel and fetch active tickets when screen turns on
        fetchKitchenOrders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [restaurant?.id]);

  const updateOrderStatus = async (order, newStatus) => {
    setUpdatingOrders((prev) => [...prev, order.id]);
    try {
      const { data, error } = await supabase.rpc('update_order_status', {
        p_restaurant_id: restaurant.id,
        p_order_id: order.id,
        p_new_status: newStatus
      });

      if (error) {
        console.error('[KITCHEN] Failed to update order:', error);
        return;
      }

      console.log('[KITCHEN] Order updated:', data);

      if (data) {
        if (newStatus === 'ready' || newStatus === 'served' || newStatus === 'completed') {
          clearOrderCompletedItems(data.id);
          setRecentReadyOrders((prev) => [data, ...prev.filter(o => o.id !== data.id)].slice(0, 15));
          setOrders((prev) => prev.filter((ord) => ord.id !== data.id));
        } else {
          setOrders((prev) =>
            prev.map((ord) => (ord.id === data.id ? data : ord))
          );
        }
      }
    } finally {
      setUpdatingOrders((prev) => prev.filter((id) => id !== order.id));
    }
  };

  const recallOrderToKitchen = async (orderId) => {
    if (!restaurant?.id) return;
    const { data, error } = await supabase.rpc('update_order_status', {
      p_restaurant_id: restaurant.id,
      p_order_id: orderId,
      p_new_status: 'preparing'
    });

    if (error) {
      console.error('Failed to recall ticket:', error);
      return;
    }

    if (data) {
      setRecentReadyOrders((prev) => prev.filter((o) => o.id !== data.id));
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === data.id);
        return exists ? prev.map((o) => (o.id === data.id ? data : o)) : [...prev, data];
      });
    }
  };

  const formatOrderRef = (id) => '#ORD-' + String(id || '').slice(-4).toUpperCase();

  const getElapsedMinutes = (createdAt) => {
    return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60000));
  };

  const toggleItemDone = (orderId, idx) => {
    toggleItemCompleted(orderId, idx);
  };

  const handleAuthSuccess = (staff) => {
    setActiveStaff(staff);
    initAudio();
  };

  const activeOrders = orders.filter(o => isWithin24Hours(o.created_at));
  const readyOrders = recentReadyOrders.filter(o => isWithin24Hours(o.created_at || o.updated_at));

  const displayedOrders = filter === 'ready' 
    ? readyOrders 
    : activeOrders.filter(o => filter === 'all' || o.status === filter);

  if (!activeStaff) {
    return <StaffPinAuth onAuthenticated={handleAuthSuccess} requiredRole="kitchen" />;
  }

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-safe">
      {/* Header */}
      <header className="h-12 px-3 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 sticky top-0 z-30 shadow-xs">
        <div className="flex items-center justify-between w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          {/* Left side: Compact orange KDS icon + KDS + small badge Active: {activeCount} */}
          <div className="flex items-center gap-2 text-xs font-bold whitespace-nowrap">
            <div className="w-7 h-7 bg-brand-primary rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs">
              <ChefHat className="w-3.5 h-3.5" />
            </div>
            <span className="text-sm font-black text-slate-800 tracking-tight">KDS</span>
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
              {lang === 'am' ? 'ንቁ' : 'Active'}: {activeOrders.length}
            </span>
          </div>

          {/* Right side: Compact w-8 h-8 rounded-lg buttons for Refresh, Sound, and Language (አማ) */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fetchKitchenOrders()}
              title={lang === 'am' ? 'አድስ' : 'Refresh'}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition flex items-center justify-center text-slate-700 shadow-2xs cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-4 h-4 text-slate-600" />
            </button>
            <button 
              type="button"
              onClick={() => audioEnabled ? setAudioEnabled(false) : initAudio()} 
              title={lang === 'am' ? (audioEnabled ? 'ድምፅ በርቷል' : 'ድምፅ አብራ') : (audioEnabled ? 'Sound On' : 'Sound Off')}
              className={`w-8 h-8 rounded-lg border flex items-center justify-center transition shadow-2xs cursor-pointer active:scale-95 ${
                audioEnabled ? 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100' : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {audioEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button 
              type="button"
              onClick={() => setLang(lang === 'en' ? 'am' : 'en')} 
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition flex items-center justify-center text-xs font-bold text-slate-700 shadow-2xs cursor-pointer active:scale-95"
              title="Toggle Language"
            >
              {lang === 'en' ? 'አማ' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      {/* Filters */}
      <div className="p-4 flex gap-2 overflow-x-auto scrollbar-hide [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] shrink-0 bg-[#FFF5EC] w-full md:max-w-5xl lg:max-w-7xl mx-auto">
        <button onClick={() => setFilter('all')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'all' ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'ሁሉም ንቁ' : 'All Active'} ({activeOrders.length})
        </button>
        <button onClick={() => setFilter('pending')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'pending' ? 'bg-amber-500 text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'በመጠባበቅ ላይ' : 'Pending'} ({activeOrders.filter(o => o.status === 'pending').length})
        </button>
        <button onClick={() => setFilter('preparing')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'preparing' ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'እየተዘጋጀ ያለ' : 'In Preparation'} ({activeOrders.filter(o => o.status === 'preparing' || o.status === 'in_prep').length})
        </button>
        <button onClick={() => setFilter('ready')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition flex items-center gap-1.5 ${filter === 'ready' ? 'bg-emerald-600 text-white shadow-md' : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'}`}>
          <RotateCcw className="w-4 h-4" />
          <span>{lang === 'am' ? 'ያለቁ / መልስ' : 'Recently Ready / Recall'}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${filter === 'ready' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
            {readyOrders.length}
          </span>
        </button>
      </div>

      {/* Ticket Board */}
      <main className="flex-1 p-4 pt-0 overflow-y-auto w-full md:max-w-5xl lg:max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start pb-8">
          {displayedOrders.map(order => {
            const elapsed = getElapsedMinutes(order.created_at);
            const isWarning = elapsed >= 10 && elapsed < 20;
            const isDanger = elapsed >= 20;
            const isReadyCard = order.status === 'ready';
            const isCancelledCard = order.status === 'cancelled';
            
            return (
              <div
                key={order.id}
                className={`bg-white rounded-[24px] shadow-sm flex flex-col transition hover:shadow-md overflow-hidden ${
                  isReadyCard ? 'border-2 border-emerald-300 bg-emerald-50/10' :
                  isCancelledCard ? 'border-2 border-red-600 bg-red-50/10' :
                  isDanger ? 'border-2 border-red-500 shadow-md' :
                  isWarning ? 'border-2 border-amber-400' :
                  'border border-border-tint'
                }`}
              >
                {/* Card Header */}
                <div className={`p-4 border-b border-border-tint flex justify-between items-start rounded-t-[24px] ${
                  isReadyCard ? 'bg-emerald-50 border-t-4 border-t-emerald-500' :
                  isCancelledCard ? 'bg-red-50 border-t-4 border-t-red-600' :
                  isDanger ? 'bg-gray-50 border-t-4 border-t-red-500' :
                  isWarning ? 'bg-gray-50 border-t-4 border-t-amber-400' : 'bg-gray-50'
                }`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-black text-stone-900">T{order.table_number}</span>
                      <span className="text-sm font-bold text-text-muted bg-gray-200 px-2 py-0.5 rounded-md">{formatOrderRef(order.id)}</span>
                    </div>

                  </div>
                  <div className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    isReadyCard ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                    isCancelledCard ? 'bg-red-100 text-red-800 border border-red-200' :
                    isDanger ? 'bg-red-100 text-red-800 animate-pulse border border-red-200' :
                    isWarning ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                    'bg-gray-100 text-gray-600 border border-gray-200'
                  }`}>
                    {isReadyCard ? <CheckCircle className="w-3.5 h-3.5" /> : (isDanger || isCancelledCard) ? <AlertCircle className="w-3.5 h-3.5" /> : (isWarning ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />)}
                    <span>{isReadyCard ? (lang === 'am' ? 'ተጠናቋል' : 'Ready') : isCancelledCard ? 'Cancelled' : `${elapsed}m`}</span>
                  </div>
                </div>

                {/* Global Kitchen Notes Banner */}
                {isCancelledCard && (
                  <div className="mx-4 mt-3 p-3 bg-red-600 border border-red-700 rounded-xl flex items-start gap-2 shadow-sm animate-pulse">
                    <AlertTriangle className="w-5 h-5 text-white shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-black text-white leading-tight">⚠️ CANCELLED — STOP PREPARATION</p>
                      {order.cancelledReason && (
                        <p className="text-xs font-bold text-red-100 mt-1">{order.cancelledReason}</p>
                      )}
                    </div>
                  </div>
                )}
                {order.notes && !isCancelledCard && (
                  <div className="mx-4 mt-3 p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-black text-red-700 leading-tight">{order.notes}</p>
                  </div>
                )}

                {/* Items List */}
                <div className="p-4 flex-1">
                  {(Array.isArray(order.items) ? order.items : []).map((item, idx) => {
                    const isDone = Boolean(item.completed);
                    const isStruck = isDone || isReadyCard;
                    return (
                      <div
                        key={idx}
                        onClick={() => !isReadyCard && toggleItemCompleted(order.id, idx)}
                        className={`flex items-center justify-between py-2 border-b border-gray-100 last:border-0 select-none transition-all cursor-pointer ${
                          isReadyCard ? 'opacity-80' : isStruck ? 'bg-gray-100/60 opacity-50' : 'hover:bg-gray-50 opacity-100'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-7 h-7 rounded-lg font-extrabold text-xs flex items-center justify-center shrink-0 border transition-all ${
                            isStruck ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60' : 'bg-orange-50 text-orange-600 border-orange-200/60'
                          }`}>
                            {isStruck ? '✓' : `${item.quantity || 1}×`}
                          </span>
                          <span className={`text-lg font-bold truncate ${isStruck ? 'line-through text-gray-400' : 'text-stone-800'}`}>
                            {item.name || item.name_en || item.dish_name || 'Item'}
                          </span>
                        </div>
                        {item.notes && (
                          <span className="text-sm font-semibold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded ml-2 shrink-0">
                            {item.notes}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Actions */}
                <div className="p-4 bg-white border-t border-border-tint rounded-b-[24px]">
                  {isCancelledCard ? (
                    <button
                      onClick={() => setOrders(prev => prev.filter(o => o.id !== order.id))}
                      className="w-full py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-extrabold rounded-[16px] transition shadow-xs active:scale-95 flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>{lang === 'am' ? 'አረጋግጥ / አጥፋ' : 'Acknowledge / Dismiss'}</span>
                    </button>
                  ) : isReadyCard ? (
                    <button
                      onClick={() => recallOrderToKitchen(order.id)}
                      className="w-full py-3.5 bg-[#FFF9F5] hover:bg-orange-100/70 text-[#E5601F] border border-[#E5601F]/40 font-extrabold rounded-[16px] transition shadow-xs active:scale-95 flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{lang === 'am' ? 'ወደ ዝግጅት መልስ' : 'Undo / Return to Prep'}</span>
                    </button>
                  ) : order.status === 'pending' ? (
                    <button
                      onClick={() => updateOrderStatus(order, 'preparing')}
                      disabled={updatingOrders.includes(order.id)}
                      className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-[16px] transition shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {lang === 'am' ? 'ማዘጋጀት ጀምር' : 'Start Preparing'}
                    </button>
                  ) : (
                    <button
                      onClick={() => updateOrderStatus(order, 'ready')}
                      disabled={updatingOrders.includes(order.id)}
                      className="w-full py-3.5 bg-brand-primary hover:bg-[#d9560e] text-white font-bold rounded-[16px] transition shadow-sm active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <CheckCircle className="w-5 h-5" />
                      <span>{lang === 'am' ? 'ዝግጁ' : 'Mark Ready'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        
        {displayedOrders.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 mt-20">
            <ChefHat className="w-20 h-20 mb-4 text-border-tint opacity-30" />
            <h2 className="text-xl font-bold text-text-muted">{lang === 'am' ? 'ምንም ትዕዛዝ የለም' : 'All clear!'}</h2>
          </div>
        )}
      </main>
    </div>
  );
}
