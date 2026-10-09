import React, { useState, useEffect, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { extractReceiptReference } from '../utils/receiptOcr';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  MenuSquare, Receipt, BellRing, CheckCircle, Plus, Minus, Search,
  Utensils, Lock, Image as ImageIcon, Check, SlidersHorizontal, ChevronRight, Clock, PlusCircle, MessageSquare,
  HelpCircle, Droplets, MoreHorizontal, ClipboardCheck, X, Camera, Copy, CheckSquare, Upload, ArrowLeft,
  Banknote, Smartphone, Building2, CheckCheck, BellOff, HandCoins, FileImage, Volume2, VolumeX
} from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';
import { timeAgo } from '../utils/time';
import { queueOfflineOrder, isNetworkError, syncPendingOrders } from '../utils/orderQueue';
import { playAlertSound } from '../utils/audio';
import { getBusinessDayRange } from '../utils/businessDay';

function getCallTypeLabel(type, lang) {
  const map = { help: { en: 'Need Help', am: 'እርዳታ ያስፈልጋል' }, bill: { en: 'Request Bill', am: 'ሂሳብ ይፈልጋል' }, water: { en: 'Need Water', am: 'ውሃ ይፈልጋል' }, more: { en: 'Order More', am: 'ተጨማሪ ማዘዝ' }, other: { en: 'Other', am: 'ሌላ' } };
  return map[type] ? map[type][lang] : type;
}

function getCallIcon(type) {
  const map = { help: HelpCircle, bill: Receipt, water: Droplets, more: PlusCircle, other: MoreHorizontal };
  return map[type] || BellRing;
}

export default function Waiter() {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();

  const [staff, setStaff] = useState(() => {
    try {
      const saved = sessionStorage.getItem('current_waiter_staff');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [activeTab, setActiveTab] = useState('pos');
  const [posTableNo, setPosTableNo] = useState('1');

  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);

  const [billFilter, setBillFilter] = useState('unpaid');
  const [readyFilter, setReadyFilter] = useState('ready');

  // Payment modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [activePaymentTable, setActivePaymentTable] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [paymentProcessing, setPaymentProcessing] = useState(false);

  // Confirmation Modals State
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'serve' | 'pay' | 'call', payload: any }
  const [pendingAuthAction, setPendingAuthAction] = useState(null);
  const [cancelModal, setCancelModal] = useState({ isOpen: false, orderId: null, reason: '', pin: '' });

  // Persistent Sound Toggle State
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('rms_sound_enabled');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      localStorage.setItem('rms_sound_enabled', JSON.stringify(next));
      return next;
    });
  };

  const playReadyChime = () => {
    if (!soundEnabledRef.current) return;
    try {
      playAlertSound('ping');
      if ('vibrate' in navigator) navigator.vibrate([150, 80, 150]);
    } catch (e) {
      console.log('Audio chime error:', e);
    }
  };

  useEffect(() => {
    if (!restaurant?.id || !staff) return;
    console.log('[WAITER] effect running', { rid: restaurant?.id, sid: staff?.id, ts: Date.now() });

    // 1. Fetch functions definitions
    const fetchActiveOrders = async () => {
      const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
      const { startIso } = getBusinessDayRange(cutoff);

      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .or(`created_at.gte.${startIso},payment_status.in.(unpaid,requested,pending_verification)`)
        .in('status', ['pending', 'in_prep', 'preparing', 'ready', 'served', 'completed'])
        .order('created_at', { ascending: false });

      if (!error && data) {
        setOrders(data);
      }
    };

    const fetchCalls = async () => {
      const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
      const { startIso } = getBusinessDayRange(cutoff);

      const { data } = await supabase
        .from('table_calls')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .gte('created_at', startIso)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (data) setCalls(data);
    };

    const fetchMenu = async () => {
      const [{ data: cats }, { data: items }] = await Promise.all([
        supabase.from('categories').select('*').eq('restaurant_id', restaurant.id),
        supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_available', true)
      ]);
      if (cats) setCategories(cats);
      if (items) setMenuItems(items);
    };

    // ---- ORDERS channel ----
    const ordersChannel = supabase
      .channel(`waiter-orders-${restaurant.id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          console.log('[WAITER REALTIME] orders', payload.eventType, payload.new);
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;
          const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
          const { startIso } = getBusinessDayRange(cutoff);
          
          const isOlder = payload.new?.created_at && new Date(payload.new.created_at) < new Date(startIso);
          const isActivePayment = payload.new?.payment_status && ['unpaid', 'requested', 'pending_verification'].includes(payload.new.payment_status);
          
          if (isOlder && !isActivePayment) return;
          if (payload.eventType === 'INSERT') {
            if (payload.new && payload.new.id) {
              setOrders((prev) => {
                const exists = prev.some((ord) => ord.id === payload.new.id);
                if (!exists) {
                  return [payload.new, ...prev];
                }
                return prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord));
              });
              if (payload.new?.status === 'ready') {
                playReadyChime();
              }
            }
          } else if (payload.eventType === 'UPDATE') {
            if (payload.new && payload.new.id) {
              setOrders((prev) => {
                const exists = prev.some((ord) => ord.id === payload.new.id);
                if (!exists) {
                  return [payload.new, ...prev];
                }
                return prev.map((ord) => (ord.id === payload.new.id ? payload.new : ord));
              });
              // Alert when an order becomes 'ready'
              if (payload.new?.status === 'ready') {
                playReadyChime();
              }
            }
          } else if (payload.eventType === 'DELETE') {
            if (payload.old && payload.old.id) {
              setOrders((prev) => prev.filter((ord) => ord.id !== payload.old.id));
            }
          }
        }
      )
      .subscribe((status) => {
        console.log(`[WAITER REALTIME orders STATUS ${Date.now()}]`, status);
        if (status === 'SUBSCRIBED') {
          fetchActiveOrders();
        }
      });

    // ---- CALLS channel ----
    const callsChannel = supabase
      .channel(`waiter-calls-${restaurant.id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'table_calls',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          console.log('[WAITER REALTIME] calls', payload.eventType, payload.new);
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;
          if (payload.eventType === 'INSERT' && payload.new?.status === 'pending') {
            if (soundEnabledRef.current) {
              playAlertSound('ping');
            }
            if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
          }
          fetchCalls();
        }
      )
      .subscribe((status) => {
        console.log(`[WAITER REALTIME calls STATUS ${Date.now()}]`, status);
        if (status === 'SUBSCRIBED') fetchCalls();
      });

    // ---- MENU channel (categories + menu_items) ----
    const menuChannel = supabase
      .channel(`waiter-menu-${restaurant.id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'categories',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;
          fetchMenu();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'menu_items',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;
          fetchMenu();
        }
      )
      .subscribe((status) => {
        console.log(`[WAITER REALTIME menu STATUS ${Date.now()}]`, status);
        if (status === 'SUBSCRIBED') fetchMenu();
      });

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(callsChannel);
      supabase.removeChannel(menuChannel);
    };
  }, [restaurant?.id, staff]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleOnline = async () => {
      await syncPendingOrders(supabase);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  if (!staff) {
    return <StaffPinAuth onAuthenticated={(staff) => setStaff(staff)} requiredRole="waiter" />;
  }

  const handleMarkServed = async (orderId) => {
    // 1. Optimistic Local Update (instantly removes it from 'Ready' section)
    setOrders((prevOrders) =>
      prevOrders.map((ord) =>
        ord.id === orderId ? { ...ord, status: 'served' } : ord
      )
    );

    // 2. Persist update to Supabase
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: 'served', updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);

      if (error) {
        console.error("Failed to mark order as served:", error);
        // Revert if database write fails
        const { data } = await supabase
          .from('orders')
          .select('*')
          .eq('id', orderId)
          .eq('restaurant_id', restaurant.id)
          .single();
        if (data) {
          setOrders((prev) => prev.map((ord) => (ord.id === orderId ? data : ord)));
        }
      }
    } catch (err) {
      console.error("Network error marking served:", err);
    }
  };

  const requestMarkServed = (id) => {
    setConfirmAction({ type: 'serve', payload: id });
  };

  const executeMarkServed = async () => {
    if (!confirmAction?.payload) return;
    const orderId = confirmAction.payload;
    setConfirmAction(null);
    await handleMarkServed(orderId);
  };

  const requestAcknowledgeCall = (id) => {
    setConfirmAction({ type: 'call', payload: id });
  };

  const executeAcknowledgeCall = async () => {
    if (!confirmAction?.payload || !restaurant?.id) return;
    const callId = confirmAction.payload;
    setConfirmAction(null);
    await supabase
      .from('table_calls')
      .update({ status: 'resolved' })
      .eq('id', callId)
      .eq('restaurant_id', restaurant.id);
  };

  const waiterPaymentVerification =
    restaurant?.settings?.waiter_payment_verification ||
    restaurant?.dna_config?.waiter_payment_verification ||
    'quick_settle';

  const handleOpenPaymentModal = (orderId) => {
    const order = orders.find(o => o.id === orderId);
    const tableOrders = order?.table_number
      ? orders.filter(o => String(o.table_number) === String(order.table_number) && ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status))
      : [order];
    const customerRequestedMethod = order?.payment_method || tableOrders.find(o => o?.payment_method)?.payment_method;

    setSelectedOrderId(orderId);
    setActivePaymentTable(order?.table_number ?? null);
    setPaymentMethod(customerRequestedMethod || 'Cash');
    setPaymentReference(order?.payment_reference || '');
    setReceiptFile(null);
    setShowPaymentModal(true);
  };

  const handleQuickSettleTable = async (tableNo, overrideStaff = null) => {
    if (!tableNo || !restaurant?.id) return;

    try {
      const tableOrders = orders.filter(
        o => String(o.table_number) === String(tableNo) &&
        ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status)
      );
      const detectedMethod = (tableOrders.find(o => o.payment_method)?.payment_method || 'cash').trim().toLowerCase();

      const currentStaff = overrideStaff || staff;
      const activeStaffPin = currentStaff?.sessionPin;

      if (!activeStaffPin) {
        setPendingAuthAction(() => (authenticatedStaff) => handleQuickSettleTable(tableNo, authenticatedStaff));
        return;
      }

      const { data: settleResult, error } = await supabase.rpc('settle_table_order', {
        p_restaurant_id: restaurant.id,
        p_table_number: String(tableNo),
        p_payment_method: detectedMethod,
        p_settled_by_name: currentStaff?.name || 'Waiter',
        p_staff_pin: activeStaffPin || null,
        p_shift_id: null
      });

      if (error) {
        console.error('Payment Error Details:', {
          message: error?.message,
          details: error?.details,
          hint: error?.hint,
          code: error?.code
        });
        alert(lang === 'am' ? 'ስህተት ተከስቷል። እባክዎ እንደገና ይሞክሩ።' : 'Error settling table. Please try again.');
        return;
      }

      // Close pending calls for this table
      await supabase
        .from('table_calls')
        .update({ status: 'completed' })
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNo))
        .eq('status', 'pending');

      const updatePayload = {
        status: 'completed',
        payment_status: 'paid',
        payment_method: detectedMethod,
        collected_by_waiter: currentStaff?.name || 'Waiter',
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      setOrders(prev => prev.map(o =>
        String(o.table_number) === String(tableNo) &&
        ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status)
          ? { ...o, ...updatePayload }
          : o
      ));

      setCalls(prev => prev.filter(c => String(c.table_number) !== String(tableNo) || c.status !== 'pending'));

      try {
        playAlertSound('ping');
      } catch (e) {}

    } catch (err) {
      console.error('Quick settle exception:', err);
    }
  };

  const requestPaymentSubmit = async () => {
    const isCash = (paymentMethod || '').toLowerCase() === 'cash';
    if (!isCash && !paymentReference.trim() && !receiptFile) {
      alert(lang === 'am' ? 'እባክዎ የመጨረሻ 4 አሃዞች ወይም የደረሰኝ ፎቶ ያስገቡ' : 'Please enter last 4 digits / transaction ref or attach receipt photo');
      return;
    }
    await executePaymentSubmit();
  };

  const executePaymentSubmit = async (overrideStaff = null) => {
    if (!activePaymentTable || !restaurant?.id) {
      setShowPaymentModal(false);
      return;
    }

    setPaymentProcessing(true);
    try {
      let receiptUrl = null;
      if (receiptFile) {
        const fileExt = receiptFile.name.split('.').pop() || 'jpg';
        const fileName = `waiter-receipt-${activePaymentTable}-${Date.now()}.${fileExt}`;
        const { data: uploadData, error: uploadErr } = await supabase.storage
          .from('payment-receipts')
          .upload(fileName, receiptFile, { upsert: true });
        if (!uploadErr && uploadData) {
          const { data: publicData } = supabase.storage.from('payment-receipts').getPublicUrl(fileName);
          receiptUrl = publicData?.publicUrl || uploadData.path;
        }
      }

      const currentStaff = overrideStaff || staff;
      const activeStaffPin = currentStaff?.sessionPin;

      if (!activeStaffPin) {
        setPaymentProcessing(false);
        setPendingAuthAction(() => (authenticatedStaff) => executePaymentSubmit(authenticatedStaff));
        return;
      }

      const finalPaymentMethod = (paymentMethod || 'cash').trim().toLowerCase();
      const isCash = finalPaymentMethod === 'cash';

      const { data: settleResult, error } = await supabase.rpc('settle_table_order', {
        p_restaurant_id: restaurant.id,
        p_table_number: String(activePaymentTable),
        p_payment_method: finalPaymentMethod,
        p_settled_by_name: currentStaff?.name || 'Waiter',
        p_staff_pin: activeStaffPin || null,
        p_shift_id: null
      });

      if (error) {
        console.error('Payment Error Details:', {
          message: error?.message,
          details: error?.details,
          hint: error?.hint,
          code: error?.code
        });
        alert(lang === 'am' ? 'ክፍያ መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።' : 'Payment settlement failed. Please try again.');
        return;
      }

      // Optionally attach receipt_url / payment_reference if present
      if (receiptUrl || (!isCash && paymentReference.trim())) {
        await supabase
          .from('orders')
          .update({
            ...(receiptUrl ? { receipt_url: receiptUrl } : {}),
            ...(!isCash && paymentReference.trim() ? { payment_reference: paymentReference.trim() } : {})
          })
          .eq('restaurant_id', restaurant.id)
          .eq('table_number', String(activePaymentTable))
          .eq('payment_status', 'paid');
      }

      const updatePayload = {
        status: 'completed',
        payment_status: 'paid',
        payment_method: finalPaymentMethod,
        collected_by_waiter: staff.name,
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      if (!isCash && paymentReference.trim()) {
        updatePayload.payment_reference = paymentReference.trim();
      }

      if (receiptUrl) {
        updatePayload.receipt_url = receiptUrl;
      }

      // Resolve calls for this table
      await supabase
        .from('table_calls')
        .update({ status: 'completed' })
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(activePaymentTable))
        .eq('status', 'pending');

        // Optimistically update all matching orders in local state
        setOrders(prev => prev.map(o =>
          String(o.table_number) === String(activePaymentTable) &&
          ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status)
            ? { ...o, ...updatePayload }
            : o
        ));

        setCalls(prev => prev.filter(c => String(c.table_number) !== String(activePaymentTable) || c.status !== 'pending'));

        try {
          playAlertSound('ping');
        } catch (e) {}

        alert(lang === 'am' ? 'ጠረጴዛው በሚገባ ተዘግቷል!' : 'Table settled and marked as paid.');
    } catch (err) {
      console.error('Payment submission exception:', err);
    } finally {
      setPaymentProcessing(false);
      setShowPaymentModal(false);
      setSelectedOrderId(null);
      setActivePaymentTable(null);
      setPaymentReference('');
      setReceiptFile(null);
    }
  };

  const handleCancelOrder = async (orderId, reason, pin) => {
    const { data, error } = await supabase.rpc('void_or_refund_order', {
      p_restaurant_id: restaurant.id,
      p_order_id: orderId,
      p_reason: reason || 'Waiter cancelled per customer request',
      p_staff_pin: pin
    });
    if (error) {
      console.error('Cancellation failed:', error);
      alert(lang === 'am' ? 'መሰረዝ አልተሳካም። እባክዎ እንደገና ይሞክሩ።' : 'Cancellation failed. Please try again.');
      return;
    }
    alert(lang === 'am' ? 'ትዕዛዝ በተሳካ ሁኔታ ተሰርዟል' : 'Order successfully cancelled.');
    // Refresh table view by removing cancelled order
    setOrders(prev => prev.filter(o => o.id !== orderId));
  };

  const requestCancelOrder = (orderId) => {
    setCancelModal({ isOpen: true, orderId, reason: '', pin: '' });
  };

  const confirmCancelOrder = () => {
    const { orderId, reason, pin } = cancelModal;
    if (!reason) {
      alert(lang === 'am' ? 'እባክዎ ምክንያት ያስገቡ' : 'Please enter a reason');
      return;
    }
    if (!pin) {
      alert(lang === 'am' ? 'እባክዎ የሰራተኛ ፒን ያስገቡ' : 'Please enter staff PIN');
      return;
    }
    handleCancelOrder(orderId, reason, pin);
    setCancelModal({ isOpen: false, orderId: null, reason: '', pin: '' });
  };

  const handleCancelConfirmation = () => {
    setConfirmAction(null);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('current_waiter_staff');
    setStaff(null);
  };

  const handleAddMore = (table) => {
    setPosTableNo(table);
    setActiveTab('pos');
  };

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const now = Date.now();

  const activeBills = orders.filter(o => {
    if (billFilter === 'unpaid') {
      return o.payment_status === 'unpaid' || o.payment_status === 'requested' || o.payment_status === 'pending_verification';
    } else {
      const orderTime = new Date(o.created_at).getTime();
      return o.payment_status === 'paid' && (now - orderTime < ONE_DAY_MS);
    }
  });

  const filteredReady = orders.filter(o => {
    const isOrderReady = o.status === 'ready' || (Array.isArray(o.items) && o.items.some(item => item.status === 'ready'));
    const isOrderServed = o.status === 'served' || (Array.isArray(o.items) && o.items.length > 0 && o.items.every(item => item.status === 'served'));

    if (readyFilter === 'ready') {
      return isOrderReady && !isOrderServed;
    } else {
      const orderTime = new Date(o.created_at).getTime();
      return isOrderServed && (now - orderTime < ONE_DAY_MS);
    }
  });
  const pendingCalls = calls;

  const getEmptyState = (message) => (
    <div className="flex flex-col items-center justify-center py-20 text-text-muted">
      <Utensils className="w-12 h-12 mb-4 opacity-20" />
      <p className="font-bold">{message}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-20">
      <header className="bg-white border-b border-border-tint sticky top-0 z-30 shadow-sm">
        <div className="p-4 flex items-center justify-between w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-primary rounded-full flex items-center justify-center text-white shadow-sm">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-text-dark leading-tight">{lang === 'am' ? 'አስተናጋጅ ፖስ' : 'Waiter POS'}</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></div>
                <span className="text-xs font-bold text-text-muted">{lang === 'am' ? 'ሰራተኛ' : 'Staff'}: {staff?.name || ''}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <button 
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute notification sounds" : "Enable notification sounds"}
              className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 dark:border-neutral-700 dark:hover:bg-neutral-800 transition-colors flex items-center justify-center w-10 h-10"
            >
              {soundEnabled ? (
                <Volume2 className="w-5 h-5 text-emerald-600"/>
              ) : (
                <VolumeX className="w-5 h-5 text-gray-400"/>
              )}
            </button>
            <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-3 h-10 bg-white border border-border-tint text-text-dark hover:bg-gray-50 rounded-xl font-bold text-sm shadow-sm flex items-center justify-center">
              {lang === 'en' ? 'አማ' : 'EN'}
            </button>
            <button onClick={() => {
              sessionStorage.removeItem('current_waiter_staff');
              setStaff(null);
            }} className="w-10 h-10 bg-white border border-border-tint text-text-dark hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-xl transition shadow-sm flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {activeTab === 'pos' && (
          <WaiterPOS
            restaurant={restaurant}
            lang={lang}
            staff={staff}
            tableNo={posTableNo}
            setTableNo={setPosTableNo}
            orders={orders}
            setOrders={setOrders}
            categories={categories}
            menuItems={menuItems}
          />
        )}

        {activeTab === 'bills' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            <div className="flex bg-gray-100 p-1 rounded-[14px]">
              <button
                onClick={() => setBillFilter('unpaid')}
                className={`flex-1 py-2 text-sm font-bold rounded-[10px] transition ${billFilter === 'unpaid' ? 'bg-white shadow text-text-dark' : 'text-gray-500'}`}
              >
                {lang === 'am' ? 'ያልተከፈሉ' : 'Unpaid'}
              </button>
              <button
                onClick={() => setBillFilter('settled')}
                className={`flex-1 py-2 text-sm font-bold rounded-[10px] transition ${billFilter === 'settled' ? 'bg-white shadow text-text-dark' : 'text-gray-500'}`}
              >
                {lang === 'am' ? 'የተከፈሉ' : 'Settled'}
              </button>
            </div>

            {activeBills.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ሂሳብ የለም' : 'No bills found') : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {billFilter === 'unpaid'
                  ? (() => {
                      // Group open orders by table number into unified table cards
                      const tableMap = {};
                      activeBills.forEach(o => {
                        const t = o.table_number;
                        if (!tableMap[t]) tableMap[t] = [];
                        tableMap[t].push(o);
                      });
                      return Object.entries(tableMap).map(([tableNo, tableOrders]) => {
                        const combinedItems = tableOrders.flatMap(o => o.items || []);
                        const round2 = (num) => Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
                        const combinedTotal = round2(tableOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0));
                        const combinedSubtotal = round2(tableOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0));
                        const combinedTax = round2(tableOrders.reduce((s, o) => s + Number(o.tax_amount || 0), 0));
                        const combinedService = round2(tableOrders.reduce((s, o) => s + Number(o.service_charge || 0), 0));
                        let worstStatus = 'unpaid';
                        if (tableOrders.some(o => o.payment_status === 'rejected')) {
                          worstStatus = 'rejected';
                        } else if (tableOrders.every(o => o.payment_status === 'pending_verification')) {
                          worstStatus = 'pending_verification';
                        } else if (tableOrders.some(o => o.payment_status === 'requested')) {
                          worstStatus = 'requested';
                        } else if (tableOrders.some(o => o.payment_status === 'pending_verification')) {
                          worstStatus = 'pending_verification';
                        }
                        // Use first order's id as anchor for payment (executePaymentSubmit targets by table_number)
                        const anchorId = tableOrders[0].id;
                        const syntheticOrder = {
                          ...tableOrders[0],
                          id: anchorId,
                          table_number: tableNo,
                          items: combinedItems,
                          subtotal: combinedSubtotal,
                          tax_amount: combinedTax,
                          service_charge: combinedService,
                          total_amount: combinedTotal,
                          payment_status: worstStatus,
                          _roundCount: tableOrders.length,
                        };
                        return (
                          <BillCard
                            key={`table-${tableNo}`}
                            order={syntheticOrder}
                            lang={lang}
                            restaurant={restaurant}
                            onAddMore={handleAddMore}
                            onHandleBill={handleOpenPaymentModal}
                            waiterVerification={waiterPaymentVerification}
                            onQuickSettle={handleQuickSettleTable}
                            onCancelOrder={requestCancelOrder}
                          />
                        );
                      });
                    })()
                  : activeBills.map(order => (
                      <BillCard 
                        key={order.id} 
                        order={order} 
                        lang={lang} 
                        restaurant={restaurant} 
                        onAddMore={handleAddMore} 
                        onHandleBill={handleOpenPaymentModal}
                        waiterVerification={waiterPaymentVerification}
                        onQuickSettle={handleQuickSettleTable}
                        onCancelOrder={requestCancelOrder}
                      />
                    ))
                }
              </div>
            )}
          </div>
        )}

        {activeTab === 'ready' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            <div className="flex bg-gray-100 p-1 rounded-[14px]">
              <button
                onClick={() => setReadyFilter('ready')}
                className={`flex-1 py-2 text-sm font-bold rounded-[10px] transition ${readyFilter === 'ready' ? 'bg-white shadow text-text-dark' : 'text-gray-500'}`}
              >
                {lang === 'am' ? 'ዝግጁ' : 'Ready'}
              </button>
              <button
                onClick={() => setReadyFilter('served')}
                className={`flex-1 py-2 text-sm font-bold rounded-[10px] transition ${readyFilter === 'served' ? 'bg-white shadow text-text-dark' : 'text-gray-500'}`}
              >
                {lang === 'am' ? 'የተስተናገዱ' : 'Served'}
              </button>
            </div>

            {filteredReady.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ትዕዛዝ የለም' : 'No orders found') : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredReady.map(order => <ReadyCard key={order.id} order={order} lang={lang} onMarkServed={requestMarkServed} timeAgo={timeAgo} />)}
              </div>
            )}
          </div>
        )}

        {activeTab === 'calls' && (
          <div className="p-4 space-y-4 max-w-lg mx-auto pb-24">
            <h2 className="text-xl font-extrabold text-text-dark mb-2 px-1">{lang === 'am' ? 'የደንበኛ ጥሪዎች' : 'Table Calls'}</h2>
            {pendingCalls.length === 0 ? getEmptyState(lang === 'am' ? 'አሁን ፀጥታ ነው' : 'Quiet right now') : (
              pendingCalls.map(call => <CallCard key={call.id} call={call} lang={lang} onHandled={requestAcknowledgeCall} timeAgo={timeAgo} />)
            )}
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-border-tint pb-safe z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="flex justify-around items-center p-2 w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          <DockButton id="pos" icon={MenuSquare} label={lang === 'am' ? 'ፖስ' : 'POS'} active={activeTab === 'pos'} onClick={() => setActiveTab('pos')} />
          <DockButton id="bills" icon={Receipt} label={lang === 'am' ? 'ሂሳብ' : 'Bills'} active={activeTab === 'bills'} onClick={() => setActiveTab('bills')} badge={orders.filter(o => o.payment_status === 'unpaid' || o.payment_status === 'requested' || o.payment_status === 'pending_verification').length} badgeColor="bg-brand-primary" />
          <DockButton id="ready" icon={CheckCircle} label={lang === 'am' ? 'ዝግጁ' : 'Ready'} active={activeTab === 'ready'} onClick={() => setActiveTab('ready')} badge={orders.filter(o => (o.status === 'ready' || (Array.isArray(o.items) && o.items.some(item => item.status === 'ready'))) && o.status !== 'served').length} badgeColor="bg-[#10B981]" />
          <DockButton id="calls" icon={BellRing} label={lang === 'am' ? 'ጥሪ' : 'Calls'} active={activeTab === 'calls'} onClick={() => setActiveTab('calls')} badge={pendingCalls.length} badgeColor="bg-red-500" />
        </div>
      </nav>

      {showPaymentModal && (
        <PaymentModal
          lang={lang}
          restaurant={restaurant}
          order={(() => {
            const ord = orders.find(o => o.id === selectedOrderId);
            if (!ord) return null;
            const tableOrders = ord.table_number
              ? orders.filter(o => String(o.table_number) === String(ord.table_number))
              : [ord];
            const foundMethod = ord.payment_method || tableOrders.find(o => o.payment_method)?.payment_method;
            return {
              ...ord,
              payment_method: foundMethod || ord.payment_method
            };
          })()}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          paymentReference={paymentReference}
          setPaymentReference={setPaymentReference}
          receiptFile={receiptFile}
          setReceiptFile={setReceiptFile}
          isProcessing={paymentProcessing}
          onConfirm={requestPaymentSubmit}
          onCancel={() => { setShowPaymentModal(false); setSelectedOrderId(null); setActivePaymentTable(null); setPaymentReference(''); setReceiptFile(null); }}
        />
      )}

      {/* Global Action Confirmation Modal — serve & call only (payment is handled inline) */}
      {confirmAction && confirmAction.type !== 'pay' && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={handleCancelConfirmation}>
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl text-center" onClick={e => e.stopPropagation()}>
            <div className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center mb-4 ${confirmAction.type === 'serve' ? 'bg-[#10B981]/10 text-[#10B981]' : 'bg-blue-100 text-blue-600'}`}>
              {confirmAction.type === 'serve' ? <CheckCheck className="w-8 h-8" /> : <BellOff className="w-8 h-8" />}
            </div>
            <h3 className="text-xl font-extrabold text-gray-800 mb-2">
              {lang === 'am' ? 'እርግጠኛ ነዎት?' : 'Are you sure?'}
            </h3>
            <p className="text-sm text-gray-500 font-medium mb-6">
              {confirmAction.type === 'serve'
                ? (lang === 'am' ? 'ይህ ትዕዛዝ መስተናገዱን ያረጋግጡ።' : 'Confirm this order has been served to the table.')
                : (lang === 'am' ? 'ይህ ጥሪ መስተናገዱን ያረጋግጡ።' : 'Confirm this call has been handled.')}
            </p>
            <div className="flex gap-3">
              <button onClick={handleCancelConfirmation} className="flex-1 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition">
                {lang === 'am' ? 'አይ ተመለስ' : 'No, Cancel'}
              </button>
              <button
                onClick={confirmAction.type === 'serve' ? executeMarkServed : executeAcknowledgeCall}
                className={`flex-1 py-3 text-white font-bold rounded-xl transition ${confirmAction.type === 'serve' ? 'bg-[#10B981] hover:bg-green-600' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {lang === 'am' ? 'አዎ አረጋግጥ' : 'Yes, Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Pending Auth PIN Modal ── */}
      {pendingAuthAction && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]">
          <div className="w-full h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto sm:max-w-md sm:rounded-[36px] bg-white shadow-2xl relative flex flex-col">
            <button onClick={() => setPendingAuthAction(null)} className="absolute top-4 right-4 z-[110] w-10 h-10 flex items-center justify-center bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 shadow-sm transition">
              <X className="w-5 h-5" />
            </button>
            <div className="flex-1 overflow-hidden sm:rounded-[36px] relative [&>div]:min-h-0 [&>div]:py-10">
              <StaffPinAuth
                requiredRole="waiter"
                preSelectedStaff={staff}
                title={lang === 'am' ? 'ክፍያ ለማረጋገጥ ፒን ያስገቡ' : 'Enter PIN to Authorize'}
                onAuthenticated={(authenticatedStaff) => {
                  setStaff(authenticatedStaff);
                  sessionStorage.setItem('current_waiter_staff', JSON.stringify(authenticatedStaff));
                  pendingAuthAction(authenticatedStaff);
                  setPendingAuthAction(null);
                }}
              />
            </div>
          </div>
        </div>
      )}
      {/* Cancel Order Modal */}
      {cancelModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="bg-white rounded-[24px] shadow-2xl p-6 w-full max-w-sm space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <h3 className="font-black text-lg text-red-600 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                {lang === 'am' ? 'ትዕዛዝ ይሰረዝ?' : 'Cancel Order?'}
              </h3>
              <button onClick={() => setCancelModal({ isOpen: false, orderId: null, reason: '', pin: '' })} className="p-1 rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-600 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                  {lang === 'am' ? 'የመሰረዝ ምክንያት' : 'Reason for Cancellation'}
                </label>
                <input
                  type="text"
                  value={cancelModal.reason}
                  onChange={e => setCancelModal(prev => ({ ...prev, reason: e.target.value }))}
                  placeholder={lang === 'am' ? 'ለምሳሌ፡ ደንበኛው ሃሳቡን ቀይሯል' : 'e.g. Customer changed mind'}
                  className="w-full bg-[#fdfcfb] border border-gray-200 focus:border-red-500 rounded-xl px-4 py-3 text-sm font-semibold outline-none transition"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                  {lang === 'am' ? 'የኃላፊ ፒን' : 'Supervisor PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={cancelModal.pin}
                  onChange={e => setCancelModal(prev => ({ ...prev, pin: e.target.value }))}
                  placeholder="••••"
                  className="w-full bg-[#fdfcfb] border border-gray-200 focus:border-red-500 rounded-xl px-4 py-3 text-sm font-semibold outline-none transition text-center tracking-[0.5em]"
                  onKeyDown={e => {
                    if (e.key === 'Enter') confirmCancelOrder();
                  }}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setCancelModal({ isOpen: false, orderId: null, reason: '', pin: '' })}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition shadow-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Keep Order'}
                </button>
                <button
                  onClick={confirmCancelOrder}
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition shadow-sm"
                >
                  {lang === 'am' ? 'አረጋግጥ' : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}



function DockButton({ icon: Icon, label, active, onClick, badge, badgeColor }) {
  return (
    <button onClick={onClick} className={`relative flex flex-col items-center justify-center w-16 h-14 transition ${active ? 'text-brand-primary' : 'text-gray-400 hover:text-gray-600'}`}>
      <Icon className={`w-6 h-6 mb-1 ${active ? 'fill-soft-accent text-brand-primary' : ''}`} />
      <span className="text-[10px] font-bold">{label}</span>
      {badge > 0 && (
        <span className={`absolute top-0 right-2 w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ${badgeColor}`}>
          {badge}
        </span>
      )}
    </button>
  );
}

function WaiterPOS({ restaurant, lang, staff, tableNo, setTableNo, orders, setOrders, categories, menuItems }) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState({});
  const [waiterNotes, setWaiterNotes] = useState('');
  const [itemNotes, setItemNotes] = useState({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showOrderConfirmation, setShowOrderConfirmation] = useState(null);

  const handleTableChange = (newTable) => {
    const hasItems = Object.keys(cart).length > 0 || Object.keys(itemNotes).length > 0 || waiterNotes.trim();
    if (hasItems && String(newTable) !== String(tableNo)) {
      const confirmSwitch = window.confirm(
        lang === 'am'
          ? `ጋሪው ውስጥ እቃዎች አሉ። ወደ ጠረጴዛ ${newTable} ቀይረው ጋሪውን ማጽዳት ይፈልጋሉ?`
          : `You have items in the cart for Table ${tableNo}. Switch to Table ${newTable} and clear the cart?`
      );
      if (!confirmSwitch) return;
    }
    setTableNo(String(newTable));
    setCart({});
    setItemNotes({});
    setWaiterNotes('');
  };

  const totalTableCount = parseInt(
    restaurant?.total_tables ?? 
    restaurant?.tables_count ?? 
    restaurant?.tables ?? 
    restaurant?.table_count ?? 
    10, 
    10
  );
  const tableCount = totalTableCount;
  const tables = Array.from({ length: totalTableCount }, (_, i) => i + 1);

  const updateQuantity = (item, delta) => {
    setCart(prev => {
      const current = prev[item.id] || { ...item, quantity: 0 };
      const nextQty = Math.max(0, current.quantity + delta);
      const newCart = { ...prev };
      if (nextQty === 0) {
        delete newCart[item.id];
        setItemNotes(pn => { const nn = { ...pn }; delete nn[item.id]; return nn; });
      } else {
        newCart[item.id] = { ...current, quantity: nextQty };
      }
      return newCart;
    });
  };

  const cartArray = Object.values(cart);
  const totalCount = cartArray.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cartArray.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  const rawTaxRate = parseFloat(restaurant?.tax_rate) || 0;
  const taxRateDecimal = rawTaxRate > 1 ? rawTaxRate / 100 : rawTaxRate;
  const rawServiceRate = parseFloat(restaurant?.service_charge) || 0;
  const serviceRateDecimal = rawServiceRate > 1 ? rawServiceRate / 100 : rawServiceRate;

  const isServiceEnabled = Boolean(restaurant?.enable_service_charge || restaurant?.service_charge_enabled);
  const isTaxEnabled = Boolean(restaurant?.enable_tax);
  const taxMode = (restaurant?.tax_mode || restaurant?.vat_mode || 'inclusive').toLowerCase();
  const isInclusive = taxMode === 'inclusive' || taxMode === 'price_includes_vat';

  let serviceAmount = 0;
  let taxAmount = 0;
  let cartTotal = cartSubtotal;

  if (isServiceEnabled) {
    serviceAmount = cartSubtotal * serviceRateDecimal;
    cartTotal += serviceAmount;
  }

  if (isTaxEnabled) {
    if (isInclusive) {
      taxAmount = cartSubtotal - (cartSubtotal / (1 + taxRateDecimal));
    } else {
      taxAmount = cartSubtotal * taxRateDecimal;
      cartTotal += taxAmount;
    }
  }

  const handleSendOrder = () => {
    if (!tableNo) return alert(lang === 'am' ? 'እባክዎ ጠረጴዛ ይምረጡ' : 'Select a table first');
    if (cartArray.length === 0) return;
    setShowConfirmModal(true);
  };

  const [isSendingOrder, setIsSendingOrder] = useState(false);

  const confirmSendOrder = async () => {
    if (isSendingOrder) return;
    setIsSendingOrder(true);

    try {
      const orderSource = 'waiter';
      const idempotencyKey = `${orderSource}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const formattedItems = cartArray.map(item => ({
        id: item.id,
        name: item.name_en || item.name_am || item.name || 'Item',
        quantity: Number(item.quantity),
        options: item.options || {},
        specialInstructions: itemNotes[item.id] || waiterNotes.trim() || '',
        selectedAddonIds: item.selectedAddonIds || item.options?.addOns || []
      }));

      const payload = {
        p_restaurant_id: restaurant.id,
        p_table_number: String(tableNo),
        p_session_id: null,
        p_items: formattedItems,
        p_order_source: orderSource,
        p_idempotency_key: idempotencyKey
      };

      let data, error;
      try {
        const res = await supabase.rpc('create_verified_order', payload);
        data = res.data;
        error = res.error;
        if (error) throw error;
      } catch (err) {
        if (!navigator.onLine || err.message?.includes('Failed to fetch') || err.message?.includes('NetworkError')) {
          queueOfflineOrder({ ...payload, queuedAt: Date.now() });
          alert(lang === 'am' ? 'ኢንተርኔት ተቋርጧል፡ ትዕዛዙ ተቀምጧል፣ ኢንተርኔት ሲመለስ ይላካል።' : 'Network disconnected: Order saved to offline queue. It will automatically submit once connection restores.');
          setCart({});
          setWaiterNotes('');
          setItemNotes({});
          setShowConfirmModal(false);
          setIsSendingOrder(false);
          return;
        }
        console.error('Failed to create verified order:', err);
        alert('Order submission failed: ' + err.message);
        setIsSendingOrder(false);
        setShowConfirmModal(false);
        return;
      }

      const createdOrder = (Array.isArray(data) ? data[0] : data) || {};
      const finalOrderId = createdOrder.id || (typeof data === 'string' ? data : ('ord' + Date.now()));
      const finalTotal = Number(createdOrder.total_amount ?? cartTotal);

      const time = new Date().toLocaleTimeString(lang === 'am' ? 'am-ET' : 'en-US', { hour: '2-digit', minute: '2-digit' });
      setCart({});
      setWaiterNotes('');
      setItemNotes({});
      setShowConfirmModal(false);
      setShowOrderConfirmation({ table: tableNo, orderId: finalOrderId.toString(), total: finalTotal, time });
      setTimeout(() => setShowOrderConfirmation(null), 6000);
    } catch (err) {
      console.error('Order submission error:', err);
    } finally {
      setIsSendingOrder(false);
      setShowConfirmModal(false);
    }
  };

  const filteredItems = menuItems.filter(item => {
    const matchesCat = activeCategory === 'all' || item.category_id == activeCategory;
    const searchLower = searchQuery.toLowerCase();
    const nameEn = item.name_en?.toLowerCase() || '';
    const nameAm = item.name_am?.toLowerCase() || '';
    const matchesSearch = nameEn.includes(searchLower) || nameAm.includes(searchLower);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="flex flex-col pb-24 w-full md:max-w-5xl lg:max-w-7xl mx-auto">
      <div className="px-4 pt-3 pb-2 flex items-center gap-2">
        <input type="number" min="1" max={tableCount} placeholder="T#" value={tableNo} onChange={e => { const v = e.target.value; handleTableChange(v === '' ? '' : (!isNaN(parseInt(v)) && v >= 1 && v <= tableCount) ? String(parseInt(v)) : tableNo); }} className="w-16 h-12 text-center border border-border-tint rounded-xl font-bold text-sm focus:ring-2 focus:ring-brand-primary outline-none bg-white text-text-dark" />
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide flex-1">
          {tables.map(t => <button key={t} onClick={() => handleTableChange(t.toString())} className={`shrink-0 w-12 h-12 rounded-[14px] font-extrabold text-sm transition shadow-sm border ${tableNo === t.toString() ? 'bg-brand-primary text-white border-brand-primary' : 'bg-white text-text-dark border-border-tint hover:bg-gray-50'}`}>T{t}</button>)}
        </div>
      </div>

      <div className="px-4 space-y-3 mb-4">
        <div className="relative flex items-center">
          <Search className="w-5 h-5 absolute left-4 text-gray-400" />
          <input
            type="text"
            placeholder={lang === 'am' ? 'ፈልግ...' : 'Search...'}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-white border border-border-tint rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-primary shadow-sm text-text-dark text-sm font-bold"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 pt-1 scrollbar-hide">
          <button
            onClick={() => setActiveCategory('all')}
            className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${activeCategory === 'all' ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint'}`}
          >
            {lang === 'am' ? 'ሁሉም' : 'All'}
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`shrink-0 px-5 py-3 min-h-[44px] rounded-full font-bold text-sm transition ${activeCategory === cat.id ? 'bg-brand-primary text-white shadow-md' : 'bg-white text-text-muted border border-border-tint'}`}
            >
              {lang === 'am' && cat.name_am ? cat.name_am : cat.name_en}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 space-y-3 pb-36">
        {filteredItems.map(item => {
          const qty = cart[item.id]?.quantity || 0;
          return (
            <div
              key={item.id}
              className="bg-white px-5 py-4 rounded-[22px] border border-gray-200/80 shadow-xs flex items-center justify-between transition-all active:scale-[0.99]"
            >
              {/* Left: Dish Name & Price */}
              <div className="flex flex-col justify-center min-w-0 flex-1 pr-3">
                <h3 className="font-extrabold text-[15px] text-[#1A1A1A] leading-tight truncate">
                  {lang === 'am' && item.name_am ? item.name_am : item.name_en}
                </h3>
                <span className="font-extrabold text-sm text-[#E5601F] mt-1 font-mono">
                  {Number(item.price || 0).toFixed(0)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}
                </span>

                {/* Optional item-level note if item is in cart */}
                {qty > 0 && (
                  <input
                    type="text"
                    placeholder={lang === 'am' ? 'ማስታወሻ (ምሳሌ: ያለ ቃሪያ)...' : 'Note (e.g. no spicy)...'}
                    value={itemNotes[item.id] || ''}
                    onChange={(e) => setItemNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                    className="mt-2 text-xs px-3 py-1.5 bg-[#FFFBF8] border border-[#E8DCD2] rounded-xl text-gray-700 outline-none focus:border-[#E5601F] w-full max-w-xs"
                  />
                )}
              </div>

              {/* Right: Quick-Add or Stepper */}
              <div className="shrink-0 flex items-center">
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => updateQuantity(item, 1)}
                    className="w-11 h-11 rounded-full bg-[#E5601F] hover:bg-[#d9560e] text-white flex items-center justify-center font-bold shadow-xs active:scale-90 transition-transform"
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </button>
                ) : (
                  <div className="bg-[#FFF5EC] border border-[#E5601F]/30 rounded-full p-1 flex items-center gap-2 shadow-xs">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item, -1)}
                      className="w-9 h-9 rounded-full bg-white text-[#E5601F] flex items-center justify-center font-bold active:scale-90 transition-transform shadow-xs"
                    >
                      <Minus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <span className="font-mono font-black text-sm text-[#1A1A1A] w-5 text-center">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item, 1)}
                      className="w-9 h-9 rounded-full bg-[#E5601F] text-white flex items-center justify-center font-bold active:scale-90 transition-transform shadow-xs"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                )}
              </div>


    </div>
          );
        })}
      </div>

      {cartArray.length > 0 && (
        <div className="fixed bottom-[80px] left-4 right-4 z-40 space-y-2 md:max-w-md md:left-1/2 md:-translate-x-1/2">
          <div className="bg-white p-3 rounded-[16px] border border-border-tint shadow-lg">
            <label className="flex items-center gap-1.5 text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
              <MessageSquare className="w-3 h-3 text-brand-primary" />
              {lang === 'am' ? 'ለማእድ ቤት መመሪያ' : 'Kitchen Notes'}
            </label>
            <textarea
              value={waiterNotes}
              onChange={e => setWaiterNotes(e.target.value)}
              placeholder={lang === 'am' ? 'ምንም ልዩ መመሪያ ካለ ይፃፉ...' : 'e.g. No spicy, well-done, extra sauce...'}
              rows={2}
              className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-brand-primary resize-none"
            />
          </div>
          <button onClick={handleSendOrder} className="w-full bg-brand-primary text-white py-4 rounded-[20px] shadow-[0_10px_25px_rgba(232,99,21,0.35)] font-extrabold text-lg flex items-center justify-center gap-3 hover:bg-orange-700 transition active:scale-95">
            <span>{lang === 'am' ? 'ትዕዛዝ ላክ' : 'Send Order'}</span><span className="bg-white/20 px-3 py-1 rounded-full text-sm">{totalCount} {lang === 'am' ? 'እቃ' : 'items'}</span><span className="font-bold">{cartTotal.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
          </button>
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={() => setShowConfirmModal(false)}>
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-4">
              <div className="w-16 h-16 bg-brand-primary/10 rounded-full mx-auto flex items-center justify-center text-brand-primary mb-2"><ClipboardCheck className="w-8 h-8" /></div>
              <h3 className="text-2xl font-extrabold text-text-dark">{lang === 'am' ? 'ትዕዛዝ አረጋግጥ' : 'Confirm Order'}</h3>
              <p className="text-sm text-text-muted font-medium">{lang === 'am' ? 'እባክዎ ትክክለኛ ጠረጴዛ መሆኑን ያረጋግጡ' : 'Verify the table before sending'}</p>
            </div>
            <div className="bg-[#FFF5EC] p-4 rounded-2xl border border-border-tint mb-4">
              <div className="flex justify-between items-center mb-3"><span className="text-sm text-text-muted font-bold">{lang === 'am' ? 'ጠረጴዛ' : 'Table'}</span><span className="text-2xl font-extrabold text-brand-primary">T{tableNo}</span></div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {cartArray.map(item => <div key={item.id} className="flex justify-between text-sm border-b border-border-tint/60 py-1"><span><span className="font-bold">{item.quantity}x</span> {item.name_en}</span><span className="font-bold">{(item.price * item.quantity).toFixed(0)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span></div>)}
              </div>
              <div className="border-t border-border-tint/60 mt-3 pt-2 space-y-1 text-xs text-text-muted">
                <div className="flex justify-between">
                  <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                  <span className="font-bold text-text-dark">{cartSubtotal.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
                </div>
                {isServiceEnabled && serviceAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'am' ? 'የአገልግሎት ክፍያ' : 'Service Charge'} ({rawServiceRate}%)</span>
                    <span className="font-bold text-text-dark">+{serviceAmount.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
                  </div>
                )}
                {isTaxEnabled && taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'am' ? 'ታክስ' : 'Tax / VAT'} ({rawTaxRate}%{isInclusive ? ' Incl.' : ''})</span>
                    <span className="font-bold text-text-dark">{isInclusive ? '' : '+'}{taxAmount.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
                  </div>
                )}
              </div>
              <div className="border-t border-gray-300 mt-2 pt-2 flex justify-between font-extrabold text-lg"><span className="text-text-dark">{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span><span className="text-brand-primary">{cartTotal.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span></div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowConfirmModal(false)} className="flex-1 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition">{lang === 'am' ? 'ተመልስ' : 'Cancel'}</button>
              <button onClick={confirmSendOrder} className="flex-1 py-3 bg-brand-primary text-white font-bold rounded-xl hover:bg-orange-700 transition flex items-center justify-center gap-2">
                <MenuSquare className="w-5 h-5" /> {lang === 'am' ? 'ላክ' : 'Send Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showOrderConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={() => setShowOrderConfirmation(null)}>
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="text-center">
              <div className="w-20 h-20 bg-[#10B981]/10 rounded-full mx-auto flex items-center justify-center text-[#10B981] mb-4"><CheckCircle className="w-10 h-10" /></div>
              <h3 className="text-2xl font-extrabold text-text-dark">{lang === 'am' ? 'ትዕዛዝ ተልኳል' : 'Order Sent'}</h3>
              <div className="mt-2 space-y-1 text-sm text-text-muted">
                <p className="font-bold text-brand-primary text-xl">T{showOrderConfirmation.table}</p>
                <p className="text-text-muted">#{showOrderConfirmation.orderId.slice(0, 6)}</p>
                <p className="text-text-muted">{lang === 'am' ? 'ወደ ማእድ ቤት ተልኳል' : 'Sent to kitchen'} · {showOrderConfirmation.time}</p>
                <p className="font-extrabold text-lg text-text-dark">{showOrderConfirmation.total.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</p>
              </div>
              <button onClick={() => setShowOrderConfirmation(null)} className="mt-6 w-full py-3 bg-brand-primary text-white font-bold rounded-xl hover:bg-orange-700 transition">{lang === 'am' ? 'አዲስ ትዕዛዝ ጀምር' : 'Start New Order'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BillCard({ order, lang, restaurant, onAddMore, onHandleBill, waiterVerification = 'quick_settle', onQuickSettle, onCancelOrder }) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const getStatusBadge = (status) => {
    switch (status) {
      case 'requested': return <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">{lang === 'am' ? 'ተጠይቋል' : 'REQUESTED'}</span>;
      case 'pending_verification': return <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase animate-pulse">{lang === 'am' ? 'በማረጋገጥ ላይ' : 'VERIFYING WITH CASHIER'}</span>;
      case 'rejected': return <span className="bg-red-100 text-red-700 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">{lang === 'am' ? 'ውድቅ ተደርጓል' : 'REJECTED'}</span>;
      case 'paid': return <span className="bg-green-100 text-green-700 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">{lang === 'am' ? 'ተከፍሏል' : 'PAID'}</span>;
      default: return <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">{lang === 'am' ? 'ያልተከፈለ' : 'UNPAID'}</span>;
    }
  };

  return (
    <>
      <div className="bg-white p-5 rounded-[24px] shadow-sm border border-border-tint transition hover:shadow-md">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
            {order._roundCount > 1 && (
              <span className="text-[10px] font-bold bg-brand-primary/10 text-brand-primary px-2 py-0.5 rounded-full">
                {order._roundCount} {lang === 'am' ? 'ዙር' : 'rounds'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {getStatusBadge(order.payment_status)}
          </div>
        </div>
        <div className="space-y-2 mb-4 max-h-32 overflow-y-auto pr-1">
          {order.items?.map((item, idx) => (
            <div key={idx} className="flex justify-between text-sm">
              <span className="text-text-muted"><span className="font-bold text-text-dark mr-1">{item.quantity}x</span> {item.name}</span>
              <span className="font-bold text-text-dark">{(item.price * item.quantity).toFixed(0)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between items-center py-3 border-t border-b border-border-tint mb-4">
          <span className="font-bold text-text-muted">{lang === 'am' ? 'ድምር' : 'Total'}</span>
          <span className="font-extrabold text-brand-primary text-lg">{Number(order.total_amount || 0).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
        </div>
        <div className="mb-2">
          {order.payment_status === 'pending_verification' ? (
            <div className="space-y-2">
              <div className="py-2 px-3 bg-blue-50 border border-blue-200 text-blue-700 font-bold rounded-xl text-xs flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping"></span>
                  <span>{lang === 'am' ? 'በማረጋገጥ ላይ...' : 'Verifying Proof...'}</span>
                </div>
                {order.payment_reference && (
                  <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-blue-200">
                    Ref: {order.payment_reference}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  type="button"
                  onClick={() => onAddMore(order.table_number)} 
                  className="py-2.5 bg-gray-50 text-text-dark font-bold rounded-xl border border-border-tint hover:bg-gray-100 transition flex items-center justify-center gap-2 text-xs shadow-sm"
                >
                  <PlusCircle className="w-4 h-4"/> {lang === 'am' ? 'ተጨማሪ' : 'Add Items'}
                </button>
                <button 
                  type="button"
                  onClick={() => {
                    if (waiterVerification === 'quick_settle') {
                      onQuickSettle(order.table_number);
                    } else {
                      onHandleBill(order.id);
                    }
                  }} 
                  className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-1.5 text-xs shadow-sm"
                >
                  <CheckCircle className="w-4 h-4"/> {lang === 'am' ? 'አረጋግጥ / ዝጋ' : 'Verify / Settle Table'}
                </button>
              </div>
            </div>
          ) : (order.payment_status === 'unpaid' || order.payment_status === 'requested' || order.payment_status === 'rejected') ? (
            <div className="grid grid-cols-2 gap-3">
              <button 
                type="button"
                onClick={() => onAddMore(order.table_number)} 
                className="py-3 bg-gray-50 text-text-dark font-bold rounded-xl border border-border-tint hover:bg-gray-100 transition flex items-center justify-center gap-2 text-sm shadow-sm"
              >
                <PlusCircle className="w-4 h-4"/> {lang === 'am' ? 'ተጨማሪ' : 'Add Items'}
              </button>
              <button 
                type="button"
                onClick={() => {
                  if (waiterVerification === 'quick_settle') {
                    onQuickSettle(order.table_number);
                  } else {
                    onHandleBill(order.id);
                  }
                }} 
                className="py-3 bg-brand-primary text-white font-bold rounded-xl hover:bg-orange-700 transition flex items-center justify-center gap-2 text-sm shadow-sm"
              >
                {waiterVerification === 'quick_settle' ? (
                  <>
                    <CheckCircle className="w-4 h-4"/>
                    <span>{lang === 'am' ? 'አረጋግጥ / ዝጋ' : 'Verify / Settle Table'}</span>
                  </>
                ) : (
                  <>
                    <Banknote className="w-4 h-4"/>
                    <span>{lang === 'am' ? 'ክፍያ አረጋግጥ' : 'Verify / Settle Table'}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <button 
              type="button"
              onClick={() => setShowBreakdown(true)} 
              className="w-full py-3 bg-gray-50 text-text-dark font-bold rounded-xl border border-border-tint hover:bg-gray-100 transition flex items-center justify-center gap-2 text-sm"
            >
              <Receipt className="w-4 h-4"/> {lang === 'am' ? 'ዝርዝር እይ' : 'View Breakdown'}
            </button>
          )}
        </div>
        {(['unpaid', 'requested', 'rejected', 'pending_verification'].includes(order.payment_status)) && (
          <div className="flex flex-col gap-2 w-full mt-2">
            <button onClick={() => setShowBreakdown(true)} className="w-full py-2 text-brand-primary text-xs font-bold hover:underline bg-transparent">
              {lang === 'am' ? 'ዝርዝር ሂሳብ እይ' : 'View Full Breakdown'}
            </button>
            <button onClick={() => onCancelOrder(order.id)} className="w-full py-2 text-red-600 text-xs font-bold hover:underline bg-transparent">
              {lang === 'am' ? 'ትዕዛዝ ሰርዝ' : 'Cancel Ticket'}
            </button>
          </div>
        )}
      </div>
      {showBreakdown && <BillBreakdownModal order={order} lang={lang} restaurant={restaurant} onClose={() => setShowBreakdown(false)} />}
    </>
  );
}

function BillBreakdownModal({ order, lang, restaurant, onClose }) {
  const taxRate = restaurant?.tax_rate || 0;
  const serviceRate = restaurant?.service_charge || 0;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={onClose}>
      <div className="bg-white rounded-t-3xl sm:rounded-3xl p-6 w-full max-w-md shadow-2xl animate-[slideUp_0.3s_ease-out]" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-xl font-extrabold text-text-dark">{lang === 'am' ? 'የሂሳብ ዝርዝር' : 'Bill Breakdown'}</h3>
            <p className="text-sm font-bold text-text-muted mt-1">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-200">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 mb-6 max-h-60 overflow-y-auto pr-2">
          {order.items?.map((item, idx) => (
            <div key={idx} className="flex justify-between text-sm">
              <div>
                <span className="font-bold text-text-dark mr-2">{item.quantity}x</span>
                <span className="text-text-muted">{item.name}</span>
                {item.notes && <div className="text-[10px] text-gray-400 italic ml-6 leading-tight mt-0.5">Note: {item.notes}</div>}
              </div>
              <span className="font-bold text-text-dark">{(item.price * item.quantity).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-border-tint pt-4 space-y-2 text-sm text-text-muted mb-4">
          <div className="flex justify-between"><span>{lang === 'am' ? 'ያለ ታክስ' : 'Subtotal'}</span><span className="font-bold text-text-dark">{Number(order.subtotal || 0).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span></div>
          {Number(order.tax_amount) > 0 && (
            <div className="flex justify-between">
              <span>{lang === 'am' ? `ታክስ (${taxRate}%)` : `Tax (${taxRate}%)`}</span>
              <span className="font-bold text-text-dark">{Number(order.tax_amount).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
            </div>
          )}
          {Number(order.service_charge) > 0 && (
            <div className="flex justify-between">
              <span>{lang === 'am' ? `አገልግሎት (${serviceRate}%)` : `Service Charge (${serviceRate}%)`}</span>
              <span className="font-bold text-text-dark">{Number(order.service_charge).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
            </div>
          )}
        </div>
        <div className="flex justify-between items-center py-4 border-t border-border-tint bg-gray-50 -mx-6 px-6 mb-4">
          <span className="font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}</span>
          <span className="font-extrabold text-brand-primary text-2xl">{Number(order.total_amount || 0).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
        </div>
        <button onClick={onClose} className="w-full py-3.5 bg-gray-100 text-text-dark font-bold rounded-xl hover:bg-gray-200 transition">
          {lang === 'am' ? 'ዝጋ' : 'Close'}
        </button>
      </div>
    </div>
  );
}

function ReadyCard({ order, lang, onMarkServed, timeAgo }) {
  const isServed = order.status === 'served';
  return (
    <div className={`bg-white p-5 rounded-[24px] shadow-sm border transition-all ${
      isServed ? 'border-emerald-200 opacity-80' : 'border-[#10B981] animate-[pulse_3s_ease-in-out_infinite]'
    }`}>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
        <div className="flex items-center gap-2 text-sm text-text-muted font-bold">
          <Clock className={`w-4 h-4 ${isServed ? 'text-emerald-400' : 'text-[#10B981]'}`} />
          <span className={isServed ? 'text-emerald-400' : 'text-[#10B981]'}>{timeAgo(order.created_at, lang)}</span>
        </div>
      </div>
      <div className="space-y-1 mb-5">
        {order.items?.map((item, idx) => (
          <div key={idx} className="flex flex-col py-0.5">
            <div className="flex text-sm">
              <span className="font-bold text-brand-primary w-6">{item.quantity}x</span>
              <span className="text-text-dark font-medium">{item.name}</span>
            </div>
            {item.notes && (
              <span className="text-[10px] text-amber-600 font-semibold italic pl-6">
                ↳ {item.notes}
              </span>
            )}
          </div>
        ))}
      </div>
      {isServed ? (
        <div className="w-full py-2.5 bg-emerald-50 border border-emerald-100 rounded-xl text-center text-emerald-700 font-bold text-xs flex items-center justify-center gap-1.5">
          <CheckCheck className="w-4 h-4" />
          <span>{lang === 'am' ? 'ተስተናግዷል' : 'Served to Table'}</span>
        </div>
      ) : (
        <button
          onClick={() => onMarkServed(order.id)}
          className="w-full py-3.5 bg-[#10B981] hover:bg-green-600 text-white font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2"
        >
          <CheckCircle className="w-5 h-5" />
          {lang === 'am' ? 'አቅርብ' : 'Mark as Served'}
        </button>
      )}
    </div>
  );
}

function CallCard({ call, lang, onHandled, timeAgo }) {
  const Icon = getCallIcon(call.call_type);
  const typeLabel = getCallTypeLabel(call.call_type, lang);
  return (
    <div className="bg-white p-5 rounded-[24px] shadow-sm border border-red-200 flex justify-between items-center animate-[pulse_2s_ease-in-out_infinite]">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center">
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {call.table_number}</h3>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] font-bold bg-red-50 text-red-600 px-2 py-0.5 rounded-full uppercase border border-red-100">{typeLabel}</span>
            <p className="text-xs font-bold text-red-400 flex items-center gap-1"><Clock className="w-3 h-3" /> {timeAgo(call.created_at, lang)}</p>
          </div>
        </div>
      </div>
      <button onClick={() => onHandled(call.id)} className="px-5 py-3 bg-red-50 text-red-700 font-bold rounded-xl border border-red-100 hover:bg-red-100 transition shadow-sm">
        {lang === 'am' ? 'ተቀበል' : 'Clear'}
      </button>
    </div>
  );
}

function PaymentModal({ lang, restaurant, order, paymentMethod, setPaymentMethod, paymentReference, setPaymentReference, receiptFile, setReceiptFile, isProcessing, onConfirm, onCancel }) {
  const [copied, setCopied] = React.useState(false);
  const [isScanningOcr, setIsScanningOcr] = React.useState(false);
  const [ocrError, setOcrError] = React.useState('');

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsScanningOcr(true);
    setOcrError('');

    try {
      const extractedRef = await extractReceiptReference(file);
      setPaymentReference(extractedRef);
      setReceiptFile(file);
    } catch (err) {
      console.warn('OCR error:', err);
      e.target.value = '';
      setReceiptFile(null);
      setOcrError(
        lang === 'am'
          ? 'ትክክለኛ የማጣቀሻ ቁጥር በምስሉ ላይ አልተገኘም። እባክዎ ጥራት ያለው ምስል ይስቀሉ ወይም ቁጥሩን በእጅ ያስገቡ።'
          : 'Invalid receipt: No valid transaction reference ID found in this image. Please upload a clear receipt or enter the reference manually.'
      );
    } finally {
      setIsScanningOcr(false);
    }
  };

  const NOT_CONFIGURED = lang === 'am' ? 'በቅንብሮች አልተዋቀረም' : 'Not configured in settings';

  // Safely extract credentials supporting both flat and nested keys
  const creds = restaurant?.payment_credentials || {};
  const pm = restaurant?.payment_methods || {};

  const telebirrNo = creds.telebirr_no || creds.telebirr?.account_number || creds.telebirr?.account || '';
  const telebirrName = creds.telebirr_name || creds.telebirr?.account_name || restaurant?.name || '';

  const cbeNo = creds.cbe_no || creds.cbe?.account_number || creds.cbebirr?.account_number || '';
  const cbeName = creds.cbe_name || creds.cbe?.account_name || creds.cbebirr?.account_name || restaurant?.name || '';

  const credentials = {
    telebirr: telebirrNo ? { account_number: telebirrNo, account_name: telebirrName } : null,
    cbe: cbeNo ? { account_number: cbeNo, account_name: cbeName } : null
  };

  // Extract enabled payment options from restaurant or settings dynamically
  const configuredMethods = React.useMemo(() => {
    const list = [];
    const addedKeys = new Set();

    const addMethod = (id, name, extra = {}) => {
      const key = (name || id || '').trim().toLowerCase();
      if (!key || addedKeys.has(key)) return;
      addedKeys.add(key);
      list.push({ id: id || key, name: name || id, ...extra });
    };

    // If physical cash is enabled
    if (
      restaurant?.settings?.accept_cash !== false &&
      restaurant?.payment_methods?.cash !== false &&
      restaurant?.enable_cash !== false
    ) {
      addMethod('cash', 'Cash', { isCash: true });
    }

    // Add dynamic bank/mobile accounts (Awash, Abyssinia, Telebirr, CBE, etc.)
    if (Array.isArray(restaurant?.settings?.payment_methods)) {
      restaurant.settings.payment_methods
        .filter(m => m && m.enabled !== false && m.active !== false)
        .forEach(m => addMethod(m.id || m.name?.toLowerCase(), m.name, m));
    } else if (Array.isArray(restaurant?.payment_methods)) {
      restaurant.payment_methods
        .filter(m => m && m.enabled !== false && m.active !== false)
        .forEach(m => addMethod(m.id || m.name?.toLowerCase(), m.name, m));
    } else {
      // Check object form if present, else fallback
      if (restaurant?.payment_methods && typeof restaurant.payment_methods === 'object') {
        if (restaurant.payment_methods.telebirr !== false) addMethod('telebirr', 'Telebirr');
        if (restaurant.payment_methods.cbebirr !== false && restaurant.payment_methods.cbe !== false) addMethod('cbe', 'CBE');
      }
    }

    // Also include any custom added payment methods from restaurant.custom_payment_methods
    if (Array.isArray(restaurant?.custom_payment_methods)) {
      restaurant.custom_payment_methods
        .filter(m => m && m.active !== false && m.enabled !== false)
        .forEach(m => addMethod(m.id || m.name?.toLowerCase(), m.name, {
          account_number: m.account_no || m.account_number,
          account_name: m.account_name
        }));
    }

    // Safe fallback if empty
    if (list.length === 0) {
      list.push(
        { id: 'cash', name: 'Cash', isCash: true },
        { id: 'telebirr', name: 'Telebirr' },
        { id: 'cbe', name: 'CBE' }
      );
    }

    return list;
  }, [restaurant]);

  const selectedPaymentMethod = paymentMethod;
  const setSelectedPaymentMethod = setPaymentMethod;
  const isCashSelected = (selectedPaymentMethod || '').toLowerCase() === 'cash';
  const customerRequestedMethod = order?.payment_method;

  // Pre-select Customer's Requested Method or default to first configured
  useEffect(() => {
    if (order?.payment_method) {
      const match = configuredMethods.find(m =>
        m.name.toLowerCase() === order.payment_method.toLowerCase() ||
        m.id.toLowerCase() === order.payment_method.toLowerCase()
      );
      if (match) {
        setPaymentMethod(match.name);
        return;
      }
      setPaymentMethod(order.payment_method);
      return;
    }

    if (configuredMethods.length > 0) {
      const match = configuredMethods.find(m =>
        m.name.toLowerCase() === (paymentMethod || '').toLowerCase() ||
        m.id.toLowerCase() === (paymentMethod || '').toLowerCase()
      );
      if (!match) {
        setPaymentMethod(configuredMethods[0].name);
      }
    }
  }, [order?.payment_method, configuredMethods]);

  // Find active credential for non-cash methods
  let activeCredential = null;
  if (!isCashSelected) {
    const selLower = (selectedPaymentMethod || '').toLowerCase();
    if (selLower === 'telebirr') {
      activeCredential = credentials.telebirr;
    } else if (selLower === 'cbe' || selLower === 'cbebirr') {
      activeCredential = credentials.cbe;
    } else {
      const found = configuredMethods.find(m =>
        (m.name && m.name.toLowerCase() === selLower) ||
        (m.id && m.id.toLowerCase() === selLower)
      );
      if (found?.account_number) {
        activeCredential = {
          account_number: found.account_number,
          account_name: found.account_name || restaurant?.name || ''
        };
      }
    }
  }

  const copyToClipboard = async () => {
    if (!activeCredential) return;
    const success = await copyTextToClipboard(activeCredential.account_number);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px]" onClick={onCancel}>
      <div className="bg-white rounded-[32px] p-6 max-w-sm w-full shadow-2xl transition-all" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <h3 className="text-2xl font-black text-[#1E1E1E] tracking-tight mb-1">
          {lang === 'am' ? 'ዲጂታል ክፍያ አረጋግጥ እና ሂሳብ ዝጋ' : 'Verify & Settle Table'}
        </h3>
        <p className="text-xs text-gray-500 font-medium mb-5">
          {lang === 'am' ? 'ጠረጴዛ ' : 'Table '}
          <span className="font-extrabold text-[#E5601F]">T{order?.table_number}</span>
          {' · '}{lang === 'am' ? 'ጠቅላላ ' : 'Total '}
          <span className="font-extrabold text-[#1E1E1E]">{Number(order?.total_amount || 0).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
        </p>

        {/* Customer Requested Method Alert */}
        {customerRequestedMethod && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-between">
            <div>
              <p className="text-[11px] text-blue-600 font-bold uppercase tracking-wider">
                {lang === 'am' ? 'ደንበኛው የመረጠው ዘዴ' : 'Customer Requested'}
              </p>
              <p className="text-sm font-black text-blue-900">{customerRequestedMethod}</p>
            </div>
            {selectedPaymentMethod && customerRequestedMethod && (selectedPaymentMethod || '').trim().toLowerCase() !== customerRequestedMethod.trim().toLowerCase() && (
              <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-1 rounded-md font-bold">
                {lang === 'am' ? 'ዘዴው ተቀይሯል!' : 'Method Changed!'}
              </span>
            )}
          </div>
        )}

        {/* Payment Method Segment */}
        {configuredMethods.length > 0 && (
          <>
            <label className="block text-xs font-bold text-[#1E1E1E] mb-1">
              {lang === 'am' ? 'የክፍያ ዘዴ' : 'Payment Method'}
            </label>
            <div className="flex flex-wrap gap-2 my-3">
              {configuredMethods.map((method) => {
                const isSelected = (selectedPaymentMethod || '').toLowerCase() === method.name.toLowerCase() ||
                  (selectedPaymentMethod || '').toLowerCase() === (method.id || '').toLowerCase();
                return (
                  <button
                    key={method.id || method.name}
                    type="button"
                    onClick={() => setSelectedPaymentMethod(method.name)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                      isSelected
                        ? 'bg-[#144734] text-white border-[#144734] shadow-sm'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {method.name}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Dynamic Account Info Card */}
        {!isCashSelected && (
          activeCredential
            ? (
              <div className="bg-[#FFF9F5] border border-[#F3DFC9] rounded-[22px] p-4 flex items-center justify-between mb-4">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider mb-0.5">
                    ACCOUNT INFO
                  </p>
                  <p className="font-black text-lg text-[#1E1E1E] tracking-tight select-all leading-tight">
                    {activeCredential.account_number}
                  </p>
                  <p className="text-xs text-gray-500 font-bold mt-0.5 truncate">
                    {activeCredential.account_name}
                  </p>
                </div>
                <button
                  onClick={copyToClipboard}
                  className="shrink-0 px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 hover:text-[#E5601F] hover:border-[#E5601F] rounded-xl text-xs font-bold shadow-xs active:scale-90 transition-all"
                >
                  {copied ? (lang === 'am' ? 'ተቀድቷል!' : 'Copied!') : (lang === 'am' ? 'ቅዳ' : 'Copy')}
                </button>
              </div>
            )
            : (
              <div className="bg-gray-50 border border-dashed border-gray-200 rounded-[22px] p-4 mb-4 text-center">
                <p className="text-xs font-bold text-gray-400">{NOT_CONFIGURED}</p>
              </div>
            )
        )}

        {/* Reference & Upload — only for non-cash */}
        {!isCashSelected && (
          <div className="bg-white border border-gray-100 rounded-[24px] p-4 mb-5 shadow-xs space-y-3">
            {/* Reference Input */}
            <div>
              <label className="block text-xs font-bold text-[#1E1E1E] mb-1.5">
                {lang === 'am' ? 'የክፍያ ቁጥር (የመጨረሻ 4 አሃዞች ወይም ሙሉ ማጣቀሻ)' : 'Transaction Ref (Last 4 Digits or Full Code)'}
              </label>
              <input
                type="text"
                value={paymentReference}
                onChange={e => setPaymentReference(e.target.value)}
                placeholder={lang === 'am' ? 'ምሳሌ፡ 4821 ወይም CBE123...' : 'e.g. 4821 or full ref'}
                className="w-full bg-white border border-gray-200 px-4 py-3 rounded-xl text-xs font-semibold text-[#1E1E1E] outline-none focus:border-[#E5601F] placeholder:text-gray-400"
              />
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 my-2">
              <div className="h-px bg-gray-200 flex-1"></div>
              <span className="text-[10px] text-gray-400 font-bold uppercase">OR</span>
              <div className="h-px bg-gray-200 flex-1"></div>
            </div>

            {/* Receipt Upload */}
            <div className="relative border-2 border-dashed border-gray-200 hover:border-[#E5601F] rounded-xl p-4 text-center cursor-pointer transition-colors bg-[#FAFAFA]">
              <input
                type="file"
                accept="image/*"
                onChange={handleFile}
                disabled={isScanningOcr}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-not-allowed"
              />
              {isScanningOcr ? (
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#E5601F]">
                  <svg className="animate-spin h-4 w-4 text-[#E5601F]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>{lang === 'am' ? 'ደረሰኝን በመቃኘት ላይ...' : 'Scanning receipt for Transaction ID...'}</span>
                </div>
              ) : (
                <p className="text-xs font-bold text-gray-500">
                  {receiptFile ? (
                    <span className="text-emerald-600 font-extrabold">
                      ✓ {receiptFile.name} {paymentReference ? `(${paymentReference})` : ''}
                    </span>
                  ) : (
                    lang === 'am' ? 'የደረሰኝ ፎቶ አንሳ ወይም ስቀል' : 'Take receipt photo or upload image'
                  )}
                </p>
              )}
            </div>

            {ocrError && (
              <p className="text-[11px] font-bold text-red-500 text-center leading-tight pt-1">
                {ocrError}
              </p>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3 pt-1">
          <button
            onClick={onCancel}
            className="flex-1 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-2xl text-xs uppercase tracking-wider transition-all"
          >
            {lang === 'am' ? 'ሰርዝ' : 'Cancel'}
          </button>
          <button
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex-1 py-3.5 bg-[#E5601F] hover:bg-[#d9560e] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-2xl text-xs uppercase tracking-wider shadow-md active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            {isProcessing && (
              <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
            {isProcessing
              ? (lang === 'am' ? 'በማስቀመጥ ላይ...' : 'Settling...')
              : (lang === 'am' ? 'አረጋግጥ እና ሂሳብ ዝጋ' : 'Verify & Settle Table')
            }
          </button>
        </div>
      </div>
    </div>
  );
}