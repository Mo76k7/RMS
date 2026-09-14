import React, { useEffect, useState, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { ChefHat, CheckCircle, Clock, Volume2, VolumeX, AlertTriangle, AlertCircle, RotateCcw } from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';

export default function Kitchen() {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [activeStaff, setActiveStaff] = useState(null);
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all', 'pending', 'preparing'
  const [now, setNow] = useState(Date.now());
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [completedItems, setCompletedItems] = useState({});
  const [lastCompletedOrder, setLastCompletedOrder] = useState(null); // { id, previousStatus, tableNumber }
  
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

  useEffect(() => {
    if (!restaurant?.id) return;

    // 1. Initial fetch definition
    const fetchKitchenOrders = async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .in('status', ['pending', 'in_prep', 'preparing'])
        .order('created_at', { ascending: true });

      if (!error && data) {
        setOrders((prev) => {
          if (prev.length === 0) return data;
          const merged = [...data];
          prev.forEach((ord) => {
            const index = merged.findIndex((o) => o.id === ord.id);
            if (index === -1) {
              if (['pending', 'in_prep', 'preparing'].includes(ord.status)) {
                merged.push(ord);
              }
            } else {
              merged[index] = ord;
            }
          });
          return merged;
        });
      }
    };

    // 2. Realtime listener for incoming orders from waiters (subscribe FIRST)
    const channel = supabase
      .channel(`kitchen-orders-${restaurant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          console.log('[KITCHEN REALTIME]', payload.eventType, payload.new);
          if (payload.eventType === 'INSERT') {
            if (['pending', 'in_prep', 'preparing'].includes(payload.new.status)) {
              setOrders((prev) => {
                const exists = prev.some((ord) => ord.id === payload.new.id);
                if (exists) {
                  return prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord));
                }
                return [...prev, payload.new];
              });
              if (payload.new.status === 'pending') playChime();
            }
          } else if (payload.eventType === 'UPDATE') {
            setOrders((prev) => {
              if (['pending', 'in_prep', 'preparing'].includes(payload.new.status)) {
                const exists = prev.some((ord) => ord.id === payload.new.id);
                if (!exists) {
                  return [...prev, payload.new];
                }
                return prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord));
              } else {
                return prev.filter((ord) => ord.id !== payload.new.id);
              }
            });
          } else if (payload.eventType === 'DELETE') {
            setOrders((prev) => prev.filter((ord) => ord.id !== payload.old?.id));
          }
        }
      )
      .subscribe((status) => {
        console.log('[KITCHEN REALTIME STATUS]', status);
      });

    // 3. Initial fetch AFTER channel subscription
    fetchKitchenOrders();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id]);

  const updateOrderStatus = async (order, newStatus) => {
    const { data, error } = await supabase
      .from('orders')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', order.id)
      .select()
      .single();

    if (error) {
      console.error('[KITCHEN] Failed to update order:', error);
      return;
    }

    console.log('[KITCHEN] Order updated:', data);

    // Record the ticket before bumping so it can be recalled
    setLastCompletedOrder({
      id: order.id,
      previousStatus: order.status,
      tableNumber: order.table_number,
    });

    if (data) {
      setOrders((prev) =>
        prev
          .map((ord) => (ord.id === data.id ? data : ord))
          .filter((ord) => ['pending', 'in_prep', 'preparing'].includes(ord.status))
      );
    }
  };

  const handleUndoLastAction = async () => {
    if (!lastCompletedOrder) return;
    const { id, previousStatus } = lastCompletedOrder;
    const { data, error } = await supabase
      .from('orders')
      .update({
        status: previousStatus || 'preparing',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[KITCHEN] Failed to undo order:', error);
      return;
    }

    console.log('[KITCHEN] Order undone:', data);

    if (data) {
      setOrders((prev) => {
        const exists = prev.some((ord) => ord.id === data.id);
        if (exists) {
          return prev.map((ord) => (ord.id === data.id ? data : ord));
        }
        return [...prev, data];
      });
    }
    setLastCompletedOrder(null);
  };

  const getElapsedMinutes = (createdAt) => {
    return Math.floor((now - new Date(createdAt).getTime()) / 60000);
  };

  const toggleItemDone = (orderId, idx) => {
    const key = `${orderId}-${idx}`;
    setCompletedItems(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAuthSuccess = (staff) => {
    setActiveStaff(staff);
    initAudio();
  };

  const filteredOrders = orders.filter(o => filter === 'all' || o.status === filter);

  if (!activeStaff) {
    return <StaffPinAuth onAuthenticated={handleAuthSuccess} requiredRole="kitchen" />;
  }

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-safe">
      {/* Header */}
      <header className="bg-white border-b border-border-tint sticky top-0 z-30 shadow-sm">
        <div className="p-4 flex items-center justify-between w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand-primary rounded-full flex items-center justify-center text-white shadow-sm">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-black text-text-dark leading-none tracking-tight">KDS</h1>
            <div className="flex items-center gap-1.5 mt-1">
              <div className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></div>
              <span className="text-[11px] font-extrabold text-text-muted">
                {lang === 'am' ? 'ንቁ' : 'Active'}: {orders.length}
              </span>
            </div>
          </div>
        </div>
        
        <div className="flex gap-2">
          {/* Undo / Recall last bumped ticket */}
          <button
            type="button"
            onClick={handleUndoLastAction}
            disabled={!lastCompletedOrder}
            title={lang === 'am' ? 'የመጨረሻውን ምለስ' : 'Recall last bumped ticket'}
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition shadow-xs active:scale-90 ${
              lastCompletedOrder
                ? 'bg-[#FFF9F5] border-[#E5601F] text-[#E5601F] cursor-pointer hover:bg-orange-50'
                : 'bg-white border-gray-200 text-gray-300 cursor-not-allowed opacity-50'
            }`}
          >
            <RotateCcw className="w-5 h-5 stroke-[2.2]" />
          </button>
          <button 
            onClick={() => audioEnabled ? setAudioEnabled(false) : initAudio()} 
            className={`px-4 min-h-[44px] border text-sm rounded-xl font-bold transition shadow-sm flex items-center justify-center gap-2 ${
              audioEnabled ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' : 'bg-gray-50 text-gray-500 border-border-tint hover:bg-gray-100'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline">{lang === 'am' ? (audioEnabled ? 'ድምፅ በርቷል' : 'ድምፅ አብራ') : (audioEnabled ? 'Sound On' : 'Sound Off')}</span>
          </button>
          <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-4 min-h-[44px] bg-white border border-border-tint text-text-dark hover:bg-gray-50 rounded-xl font-bold text-sm transition shadow-sm flex items-center justify-center">
            {lang === 'en' ? 'አማ' : 'EN'}
          </button>
        </div>
        </div>
      </header>

      {/* Filters */}
      <div className="p-4 flex gap-2 overflow-x-auto scrollbar-hide shrink-0 bg-[#FFF5EC] w-full md:max-w-5xl lg:max-w-7xl mx-auto">
        <button onClick={() => setFilter('all')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'all' ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'ሁሉም' : 'All Active'}
        </button>
        <button onClick={() => setFilter('pending')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'pending' ? 'bg-amber-500 text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'በመጠባበቅ ላይ' : 'Pending'}
        </button>
        <button onClick={() => setFilter('preparing')} className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${filter === 'preparing' ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint hover:bg-gray-50'}`}>
          {lang === 'am' ? 'እየተዘጋጀ ያለ' : 'In Preparation'}
        </button>
      </div>

      {/* Ticket Board */}
      <main className="flex-1 p-4 pt-0 overflow-y-auto w-full md:max-w-5xl lg:max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start pb-8">
          {filteredOrders.map(order => {
            const elapsed = getElapsedMinutes(order.created_at);
            const isWarning = elapsed >= 10 && elapsed < 20;
            const isDanger = elapsed >= 20;
            
            return (
              <div
                key={order.id}
                className={`bg-white rounded-[24px] shadow-sm flex flex-col transition hover:shadow-md overflow-hidden ${
                  isDanger ? 'border-2 border-red-500 shadow-md' :
                  isWarning ? 'border-2 border-amber-400' :
                  'border border-border-tint'
                }`}
              >
                {/* Card Header */}
                <div className={`p-4 border-b border-border-tint flex justify-between items-start bg-gray-50 rounded-t-[24px] ${
                  isDanger ? 'border-t-4 border-t-red-500' :
                  isWarning ? 'border-t-4 border-t-amber-400' : ''
                }`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-xl text-text-dark">T{order.table_number}</span>
                      <span className="text-xs font-bold text-text-muted bg-gray-200 px-2 py-0.5 rounded-md">#ORD-{order.id.toString().slice(0,4)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-text-muted font-bold mt-1">
                      <span className="w-2 h-2 rounded-full bg-[#E5601F] shrink-0"></span>
                      <span>{order.waiter_name ? `Server: ${order.waiter_name}` : 'Customer QR'}</span>
                    </div>
                  </div>
                  <div className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    isDanger ? 'bg-red-100 text-red-800 animate-pulse border border-red-200' :
                    isWarning ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                    'bg-gray-100 text-gray-600 border border-gray-200'
                  }`}>
                    {isDanger ? <AlertCircle className="w-3.5 h-3.5" /> : (isWarning ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />)}
                    <span>{elapsed}m</span>
                  </div>
                </div>

                {/* Global Kitchen Notes Banner */}
                {order.notes && (
                  <div className="mx-4 mt-3 p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-black text-red-700 leading-tight">{order.notes}</p>
                  </div>
                )}

                {/* Items List */}
                <div className="p-4 flex-1">
                  <ul className="space-y-3">
                    {order.items?.map((item, idx) => {
                      const isStruck = completedItems[`${order.id}-${idx}`];
                      return (
                        <li
                          key={idx}
                          onClick={() => toggleItemDone(order.id, idx)}
                          className={`flex items-start gap-3 border-b border-gray-100 pb-3 last:border-0 last:pb-0 cursor-pointer select-none transition-opacity ${
                            isStruck ? 'opacity-40 line-through' : 'opacity-100'
                          }`}
                        >
                          <div className={`w-7 h-7 shrink-0 rounded-full font-bold text-sm flex items-center justify-center shadow-xs ${
                            isStruck ? 'bg-gray-200 text-gray-500' : 'bg-soft-accent text-brand-primary'
                          }`}>
                            {isStruck ? '✓' : `${item.quantity}×`}
                          </div>
                          <div className="pt-0.5">
                            <span className="font-bold text-text-dark leading-tight block">{item.name}</span>
                            {item.notes && (
                              <p className="text-xs text-amber-700 italic mt-1 font-bold bg-amber-100 px-2 py-0.5 rounded-md inline-block">
                                ⚠️ {item.notes}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Actions */}
                <div className="p-4 bg-white border-t border-border-tint rounded-b-[24px]">
                  {order.status === 'pending' ? (
                    <button
                      onClick={() => updateOrderStatus(order, 'preparing')}
                      className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-[16px] transition shadow-sm active:scale-95"
                    >
                      {lang === 'am' ? 'ማዘጋጀት ጀምር' : 'Start Preparing'}
                    </button>
                  ) : (
                    <button
                      onClick={() => updateOrderStatus(order, 'ready')}
                      className="w-full py-3.5 bg-brand-primary hover:bg-[#d9560e] text-white font-bold rounded-[16px] transition shadow-sm active:scale-95 flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="w-5 h-5" />
                      {lang === 'am' ? 'ዝግጁ' : 'Mark Ready'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        
        {filteredOrders.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 mt-20">
            <ChefHat className="w-20 h-20 mb-4 text-border-tint opacity-30" />
            <h2 className="text-xl font-bold text-text-muted">{lang === 'am' ? 'ምንም ትዕዛዝ የለም' : 'All clear!'}</h2>
          </div>
        )}
      </main>
    </div>
  );
}
