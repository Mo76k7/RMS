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
  Banknote, Smartphone, Building2, CheckCheck, BellOff, HandCoins, FileImage, Volume2, VolumeX, AlertCircle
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

function getCurrencySymbol(currency, lang) {
  if (!currency) return lang === 'am' ? 'ብር' : 'Br';
  if (currency.toUpperCase() === 'ETB' || currency.toLowerCase() === 'ethiopian birr') return lang === 'am' ? 'ብር' : 'Br';
  return currency;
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
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [tipAmount, setTipAmount] = useState(0);
  const [successToast, setSuccessToast] = useState('');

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
        const validOrders = data.filter(o => 
          Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
        );
        setOrders(validOrders);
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
              const isValid = Array.isArray(payload.new.items) && payload.new.items.length > 0 && Number(payload.new.total_amount) > 0;
              if (!isValid) return;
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
              const isValid = Array.isArray(payload.new.items) && payload.new.items.length > 0 && Number(payload.new.total_amount) > 0;
              if (payload.new.status === 'cancelled' || payload.new.status === 'void' || !isValid) {
                setOrders((prev) => prev.filter((ord) => ord.id !== payload.new.id));
              } else {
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
    if (tableOrders.some(o => o?.payment_status === 'pending_verification' || o?.status === 'verifying')) {
      return;
    }
    const customerRequestedMethod = order?.payment_method || tableOrders.find(o => o?.payment_method)?.payment_method;
    const initialTip = tableOrders.reduce((sum, o) => sum + (Number(o?.tip_amount ?? o?.tip ?? 0) || 0), 0);

    setSelectedOrderId(orderId);
    setActivePaymentTable(order?.table_number ?? null);
    setPaymentMethod(customerRequestedMethod || 'cash');
    setTipAmount(initialTip);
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

      const updatePayload = {
        payment_status: 'pending_verification',
        payment_method: detectedMethod,
        collected_by_waiter: currentStaff?.name || 'Waiter',
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('orders')
        .update(updatePayload)
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNo))
        .in('payment_status', ['unpaid', 'requested', 'rejected']);

      if (error) {
        console.error('Payment Error Details:', error);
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

  const requestPaymentSubmit = async (receiptFile = null, paymentRef = '', tipAmount = 0) => {
    await executePaymentSubmit(null, receiptFile, paymentRef, tipAmount);
  };

  const executePaymentSubmit = async (overrideStaff = null, receiptFile = null, paymentRef = '', tipAmount = 0) => {
    if (!activePaymentTable || !restaurant?.id) {
      setShowPaymentModal(false);
      return;
    }

    setPaymentProcessing(true);
    try {
      const currentStaff = overrideStaff || staff;
      const activeStaffPin = currentStaff?.sessionPin;

      if (!activeStaffPin) {
        setPaymentProcessing(false);
        setPendingAuthAction(() => (authenticatedStaff) => executePaymentSubmit(authenticatedStaff, receiptFile, paymentRef, tipAmount));
        return;
      }

      const finalPaymentMethod = (paymentMethod || 'cash').trim().toLowerCase();
      const isCash = finalPaymentMethod === 'cash' || finalPaymentMethod === 'card';
      const isDigital = !isCash;

      let finalReceiptUrl = null;

      if (!isCash && receiptFile) {
        const fileExt = receiptFile.name.split('.').pop();
        const fileName = `${restaurant.id}-${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('receipts')
          .upload(fileName, receiptFile);

        if (uploadError) {
          console.error('Failed to upload receipt:', uploadError);
          alert(lang === 'am' ? 'ደረሰኝ ማስገባት አልተቻለም' : 'Failed to upload receipt');
          setPaymentProcessing(false);
          return;
        }

        const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
        finalReceiptUrl = publicUrlData.publicUrl;
      }

      const numTip = Number(tipAmount) || 0;

      // Find active orders for this table
      const targetTableOrders = orders.filter(
        o => String(o.table_number) === String(activePaymentTable) &&
        Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0 &&
        ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status)
      );

      const round2 = (num) => Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
      const combinedSubtotal = round2(targetTableOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0));
      const combinedService = round2(targetTableOrders.reduce((s, o) => s + Number(o.service_charge || 0), 0));
      let combinedTax = round2(targetTableOrders.reduce((s, o) => s + Number(o.tax_amount || 0), 0));
      const rawSum = round2(targetTableOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0));

      if (combinedTax === 0 && combinedSubtotal > 0) {
        if (rawSum > (combinedSubtotal + combinedService)) {
          combinedTax = round2(rawSum - (combinedSubtotal + combinedService));
        } else if (restaurant?.enable_tax !== false) {
          const rawTax = parseFloat(restaurant?.tax_rate) || 26;
          const taxRateDec = rawTax > 1 ? rawTax / 100 : rawTax;
          if (taxRateDec > 0) combinedTax = round2((combinedSubtotal + combinedService) * taxRateDec);
        }
      }

      const baseBillTotal = round2(combinedSubtotal + combinedService + combinedTax) || rawSum;
      const finalPayableTotal = round2(baseBillTotal + numTip);

      const baseUpdatePayload = {
        payment_status: 'pending_verification',
        verification_status: 'pending',
        payment_method: finalPaymentMethod,
        receipt_url: finalReceiptUrl,
        payment_reference: paymentRef || null,
        collected_by_waiter: currentStaff?.name || 'Waiter',
        updated_at: new Date().toISOString()
      };

      if (targetTableOrders.length > 0) {
        const primaryOrder = targetTableOrders[0];
        const restOrders = targetTableOrders.slice(1);

        const primarySubtotal = Number(primaryOrder.subtotal || 0);
        const primaryService = Number(primaryOrder.service_charge || 0);
        const primaryTax = Number(primaryOrder.tax_amount || 0);
        const primaryBase = (primarySubtotal + primaryService + primaryTax) > 0
          ? (primarySubtotal + primaryService + primaryTax)
          : Number(primaryOrder.total_amount || 0);

        const updatedPrimaryTotal = round2(primaryBase + numTip);

        await supabase
          .from('orders')
          .update({
            ...baseUpdatePayload,
            tip_amount: numTip,
            tip: numTip,
            total_amount: updatedPrimaryTotal,
            total: updatedPrimaryTotal
          })
          .eq('id', primaryOrder.id)
          .eq('restaurant_id', restaurant.id);

        if (restOrders.length > 0) {
          await supabase
            .from('orders')
            .update({
              ...baseUpdatePayload,
              tip_amount: 0,
              tip: 0
            })
            .in('id', restOrders.map(o => o.id))
            .eq('restaurant_id', restaurant.id);
        }
      } else {
        await supabase
          .from('orders')
          .update({
            ...baseUpdatePayload,
            tip_amount: numTip,
            tip: numTip,
            total_amount: finalPayableTotal,
            total: finalPayableTotal
          })
          .eq('restaurant_id', restaurant.id)
          .eq('table_number', String(activePaymentTable))
          .in('payment_status', ['unpaid', 'requested', 'rejected']);
      }

      // Resolve calls for this table
      await supabase
        .from('table_calls')
        .update({ status: 'completed' })
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(activePaymentTable))
        .eq('status', 'pending');

      setOrders(prev => prev.map(o => {
        if (String(o.table_number) === String(activePaymentTable) &&
          ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status)) {
          const isPrimary = targetTableOrders.length > 0 && o.id === targetTableOrders[0].id;
          const oBase = (Number(o.subtotal || 0) + Number(o.service_charge || 0) + Number(o.tax_amount || 0)) > 0
            ? (Number(o.subtotal || 0) + Number(o.service_charge || 0) + Number(o.tax_amount || 0))
            : Number(o.total_amount || 0);
          return {
            ...o,
            ...baseUpdatePayload,
            tip_amount: isPrimary ? numTip : 0,
            tip: isPrimary ? numTip : 0,
            total_amount: isPrimary ? round2(oBase + numTip) : oBase,
            total: isPrimary ? round2(oBase + numTip) : oBase
          };
        }
        return o;
      }));

      if (isCash) {
        setSuccessToast(lang === 'am' ? 'የጥሬ ገንዘብ ክፍያ ተልኳል — የካሸር ማረጋገጫ ይጠብቃል' : 'Cash payment submitted — awaiting cashier handoff & verification.');
      } else {
        setSuccessToast(lang === 'am' ? 'ደረሰኝ ወደ ካሸር ተልኳል' : 'Receipt submitted to Cashier for verification.');
      }

      setCalls(prev => prev.filter(c => String(c.table_number) !== String(activePaymentTable) || c.status !== 'pending'));

      try {
        playAlertSound('ping');
      } catch (e) {}

      setTimeout(() => setSuccessToast(''), 4000);

    } catch (err) {
      console.error('Payment submission exception:', err);
    } finally {
      setPaymentProcessing(false);
      setShowPaymentModal(false);
      setSelectedOrderId(null);
      setActivePaymentTable(null);
      setTipAmount(0);
    }
  };

  const handleCancelOrder = async (orderId, reason) => {
    let { error } = await supabase
      .from('orders')
      .update({
        status: 'cancelled',
        payment_status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancelled_by: staff?.name || 'Waiter',
        rejection_reason: reason || 'Waiter cancelled per customer request'
      })
      .eq('id', orderId);

    if (error) {
      const fallbackRes = await supabase
        .from('orders')
        .update({
          status: 'cancelled',
          cancelled_at: new Date().toISOString(),
          cancelled_by: staff?.name || 'Waiter',
          rejection_reason: reason || 'Waiter cancelled per customer request'
        })
        .eq('id', orderId);
      error = fallbackRes.error;
    }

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
    const targetOrder = orders.find(o => o.id === orderId);
    if (targetOrder) {
      const tableOrders = orders.filter(o => String(o.table_number) === String(targetOrder.table_number));
      if (tableOrders.some(o => o?.payment_status === 'pending_verification' || o?.status === 'verifying')) {
        return;
      }
    }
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
    if (pin.trim() !== String(staff?.sessionPin).trim()) {
      alert(lang === 'am' ? 'የተሳሳተ ፒን። እባክዎ የራስዎን ፒን ያስገቡ።' : 'Incorrect PIN. Please enter your waiter PIN.');
      return;
    }
    handleCancelOrder(orderId, reason);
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
                        const combinedSubtotal = round2(tableOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0));
                        let combinedTax = round2(tableOrders.reduce((s, o) => s + Number(o.tax_amount || 0), 0));
                        const combinedService = round2(tableOrders.reduce((s, o) => s + Number(o.service_charge || 0), 0));
                        const rawSum = round2(tableOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0));
                        const orderTip = round2(tableOrders.reduce((sum, o) => sum + (Number(o.tip_amount ?? o.tip ?? 0) || 0), 0));

                        if (combinedTax === 0 && combinedSubtotal > 0) {
                          if (rawSum > (combinedSubtotal + combinedService + orderTip)) {
                            combinedTax = round2(rawSum - (combinedSubtotal + combinedService + orderTip));
                          } else if (restaurant?.enable_tax !== false) {
                            const rawTax = parseFloat(restaurant?.tax_rate) || 26;
                            const taxRateDec = rawTax > 1 ? rawTax / 100 : rawTax;
                            if (taxRateDec > 0) {
                              combinedTax = round2((combinedSubtotal + combinedService) * taxRateDec);
                            }
                          }
                        }

                        const calculatedSubtotalWithTax = round2(combinedSubtotal + combinedTax + combinedService);
                        const tableTotal = rawSum >= (calculatedSubtotalWithTax + (orderTip > 0 ? orderTip * 0.95 : 0))
                          ? rawSum
                          : round2(calculatedSubtotalWithTax + orderTip);

                        let worstStatus = 'unpaid';
                        if (tableOrders.some(o => o.payment_status === 'rejected')) {
                          worstStatus = 'rejected';
                        } else if (tableOrders.some(o => o.payment_status === 'pending_verification' || o.status === 'verifying')) {
                          worstStatus = 'pending_verification';
                        } else if (tableOrders.some(o => o.payment_status === 'requested')) {
                          worstStatus = 'requested';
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
                          tip_amount: orderTip,
                          total_amount: tableTotal,
                          payment_status: worstStatus,
                          _roundCount: tableOrders.length,
                          _tableOrders: tableOrders,
                        };
                        return (
                          <BillCard
                            key={`table-${tableNo}`}
                            order={syntheticOrder}
                            tableOrders={tableOrders}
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
                        tableOrders={[order]}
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
              ? orders.filter(o => String(o.table_number) === String(ord.table_number) && ['unpaid', 'requested', 'rejected', 'pending_verification'].includes(o.payment_status))
              : [ord];
            const foundMethod = ord.payment_method || tableOrders.find(o => o.payment_method)?.payment_method;

            const combinedSubtotal = tableOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
            const combinedService = tableOrders.reduce((s, o) => s + Number(o.service_charge || 0), 0);
            const combinedTax = tableOrders.reduce((s, o) => s + Number(o.tax_amount || 0), 0);
            const combinedTotal = tableOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);

            return {
              ...ord,
              payment_method: foundMethod || ord.payment_method,
              subtotal: combinedSubtotal > 0 ? combinedSubtotal : ord.subtotal,
              service_charge: combinedService > 0 ? combinedService : ord.service_charge,
              tax_amount: combinedTax > 0 ? combinedTax : ord.tax_amount,
              total_amount: combinedTotal > 0 ? combinedTotal : ord.total_amount
            };
          })()}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          tipAmount={tipAmount}
          setTipAmount={setTipAmount}
          isProcessing={paymentProcessing}
          onConfirm={requestPaymentSubmit}
          onCancel={() => { setShowPaymentModal(false); setSelectedOrderId(null); setActivePaymentTable(null); setTipAmount(0); }}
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
                  {lang === 'am' ? 'የአስተናጋጅ ፒን' : 'Waiter PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={cancelModal.pin}
                  onChange={e => setCancelModal(prev => ({ ...prev, pin: e.target.value }))}
                  placeholder={lang === 'am' ? 'የእርስዎን ባለ 4 አሃዝ ፒን ያስገቡ' : 'Enter your 4-digit PIN'}
                  className="w-full bg-[#fdfcfb] border border-gray-200 focus:border-red-500 rounded-xl px-4 py-3 text-sm font-semibold outline-none transition tracking-widest"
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

      {successToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[200] bg-[#10B981] text-white px-6 py-3 rounded-full font-bold shadow-lg animate-[toastIn_0.3s_ease-out]">
          {successToast}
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
    const taxableAmount = cartSubtotal + serviceAmount;
    taxAmount = taxableAmount * taxRateDecimal;
    cartTotal += taxAmount;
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
        price: Number(item.price || 0),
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
      const round2 = (num) => Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
      const dbSubtotal = round2(Number(createdOrder.subtotal) > 0 ? createdOrder.subtotal : cartSubtotal);
      const dbService = round2(Number(createdOrder.service_charge) > 0 ? createdOrder.service_charge : serviceAmount);
      const dbTax = round2(Number(createdOrder.tax_amount) > 0 ? createdOrder.tax_amount : taxAmount);
      const dbTotal = round2(dbSubtotal + dbService + dbTax);

      try {
        await supabase
          .from('orders')
          .update({
            subtotal: dbSubtotal,
            service_charge: dbService,
            tax_amount: dbTax,
            total_amount: dbTotal,
            total: dbTotal,
            tax_mode: 'exclusive'
          })
          .eq('id', finalOrderId);
      } catch (syncErr) {
        console.warn('Could not sync exact unified totals to order in Waiter:', syncErr);
      }

      const finalTotal = dbTotal;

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
                  {Number(item.price || 0).toFixed(0)} {getCurrencySymbol(restaurant?.currency, lang)}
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
            <span>{lang === 'am' ? 'ትዕዛዝ ላክ' : 'Send Order'}</span><span className="bg-white/20 px-3 py-1 rounded-full text-sm">{totalCount} {lang === 'am' ? 'እቃ' : 'items'}</span><span className="font-bold">{cartTotal.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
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
                {cartArray.map(item => <div key={item.id} className="flex justify-between text-sm border-b border-border-tint/60 py-1"><span><span className="font-bold">{item.quantity}x</span> {item.name_en}</span><span className="font-bold">{(item.price * item.quantity).toFixed(0)} {getCurrencySymbol(restaurant?.currency, lang)}</span></div>)}
              </div>
              <div className="border-t border-border-tint/60 mt-3 pt-2 space-y-1 text-xs text-text-muted">
                <div className="flex justify-between">
                  <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                  <span className="font-bold text-text-dark">{cartSubtotal.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
                </div>
                {isServiceEnabled && serviceAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'am' ? 'የአገልግሎት ክፍያ' : 'Service Charge'} ({rawServiceRate}%)</span>
                    <span className="font-bold text-text-dark">+{serviceAmount.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
                  </div>
                )}
                {isTaxEnabled && taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}%)` : `VAT (${rawTaxRate}%)`}</span>
                    <span className="font-bold text-text-dark">+{taxAmount.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
                  </div>
                )}
              </div>
              <div className="border-t border-gray-300 mt-2 pt-2 flex justify-between font-extrabold text-lg"><span className="text-text-dark">{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span><span className="text-brand-primary">{cartTotal.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span></div>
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
                <p className="font-extrabold text-lg text-text-dark">{showOrderConfirmation.total.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</p>
              </div>
              <button onClick={() => setShowOrderConfirmation(null)} className="mt-6 w-full py-3 bg-brand-primary text-white font-bold rounded-xl hover:bg-orange-700 transition">{lang === 'am' ? 'አዲስ ትዕዛዝ ጀምር' : 'Start New Order'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BillCard({ order, tableOrders, lang, restaurant, onAddMore, onHandleBill, waiterVerification = 'quick_settle', onQuickSettle, onCancelOrder }) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const ordersToCheck = Array.isArray(tableOrders) && tableOrders.length > 0
    ? tableOrders
    : (Array.isArray(order?._tableOrders) && order._tableOrders.length > 0 ? order._tableOrders : (order ? [order] : []));

  const isVerifying = 
    order?.payment_status === 'pending_verification' || 
    order?.status === 'verifying' ||
    ordersToCheck.some(o => 
      o?.payment_status === 'pending_verification' || 
      o?.status === 'verifying'
    );

  const orderTip = ordersToCheck.reduce((sum, o) => sum + (Number(o.tip_amount ?? o.tip ?? 0) || 0), 0) || Number(order?.tip_amount ?? order?.tip ?? 0);

  const getStatusBadge = (status) => {
    if (isVerifying) {
      return <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase animate-pulse">{lang === 'am' ? 'በማረጋገጥ ላይ' : 'VERIFYING WITH CASHIER'}</span>;
    }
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
              <span className="font-bold text-text-dark">{(item.price * item.quantity).toFixed(0)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between items-center py-3 border-t border-b border-border-tint mb-4">
          <div className="flex flex-col">
            <span className="font-bold text-text-muted">{lang === 'am' ? 'ድምር' : 'Total'}</span>
            {orderTip > 0 && (
              <span className="text-[11px] font-semibold text-emerald-600">
                ({lang === 'am' ? 'ጉርሻ ጨምሮ' : 'Includes Tip'}: +{orderTip.toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)})
              </span>
            )}
          </div>
          <span className="font-extrabold text-brand-primary text-lg">{Number(order.total_amount || 0).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
        </div>
        <div className="mb-2">
          {(['unpaid', 'requested', 'rejected', 'pending_verification'].includes(order.payment_status) || isVerifying) ? (
            <div className="grid grid-cols-2 gap-3">
              <button 
                type="button"
                disabled={isVerifying}
                onClick={() => onAddMore(order.table_number)} 
                className="py-3 bg-gray-50 text-text-dark font-bold rounded-xl border border-border-tint hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2 text-sm shadow-sm"
              >
                <PlusCircle className="w-4 h-4"/> {lang === 'am' ? 'ተጨማሪ' : 'Add Items'}
              </button>
              {isVerifying ? (
                <div className="py-3 px-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-xl text-center flex items-center justify-center gap-1.5 shadow-xs select-none">
                  <span>⏳</span>
                  <span className="truncate">{lang === 'am' ? 'የካሸር ማረጋገጫ በመጠበቅ ላይ' : 'Awaiting Cashier Approval'}</span>
                </div>
              ) : (
                <button 
                  type="button"
                  onClick={() => onHandleBill(order.id)} 
                  className="py-3 bg-brand-primary text-white font-bold rounded-xl hover:bg-orange-700 transition flex items-center justify-center gap-2 text-sm shadow-sm"
                >
                  <Banknote className="w-4 h-4"/>
                  <span>{lang === 'am' ? 'ሂሳብ ዝጋ' : 'Settle Bill'}</span>
                </button>
              )}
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
        {(['unpaid', 'requested', 'rejected', 'pending_verification'].includes(order.payment_status) || isVerifying) && (
          <div className="flex flex-col gap-2 w-full mt-2">
            <button onClick={() => setShowBreakdown(true)} className="w-full py-2 text-brand-primary text-xs font-bold hover:underline bg-transparent">
              {lang === 'am' ? 'ዝርዝር ሂሳብ እይ' : 'View Full Breakdown'}
            </button>
            {!isVerifying && (
              <button onClick={() => onCancelOrder(order.id)} className="w-full py-2 text-red-600 text-xs font-bold hover:underline bg-transparent">
                {lang === 'am' ? 'ትዕዛዝ ሰርዝ' : 'Cancel Ticket'}
              </button>
            )}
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
              <span className="font-bold text-text-dark">{(item.price * item.quantity).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-border-tint pt-4 space-y-2 text-sm text-text-muted mb-4">
          <div className="flex justify-between"><span>{lang === 'am' ? 'ያለ ታክስ' : 'Subtotal'}</span><span className="font-bold text-text-dark">{Number(order.subtotal || 0).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span></div>
          {Number(order.tax_amount) > 0 && (
            <div className="flex justify-between">
              <span>{lang === 'am' ? `ታክስ (${taxRate}%)` : `Tax (${taxRate}%)`}</span>
              <span className="font-bold text-text-dark">{Number(order.tax_amount).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
            </div>
          )}
          {Number(order.service_charge) > 0 && (
            <div className="flex justify-between">
              <span>{lang === 'am' ? `አገልግሎት (${serviceRate}%)` : `Service Charge (${serviceRate}%)`}</span>
              <span className="font-bold text-text-dark">{Number(order.service_charge).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
            </div>
          )}
        </div>
        <div className="flex justify-between items-center py-4 border-t border-border-tint bg-gray-50 -mx-6 px-6 mb-4">
          <span className="font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}</span>
          <span className="font-extrabold text-brand-primary text-2xl">{Number(order.total_amount || 0).toFixed(2)} {getCurrencySymbol(restaurant?.currency, lang)}</span>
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

function PaymentModal({ lang, restaurant, order, paymentMethod, setPaymentMethod, tipAmount = 0, setTipAmount, isProcessing, onConfirm, onCancel }) {
  const [step, setStep] = React.useState(1);
  const [copiedText, setCopiedText] = React.useState(null);
  const [receiptFile, setReceiptFile] = React.useState(null);
  const [paymentRef, setPaymentRef] = React.useState('');
  const [previewUrl, setPreviewUrl] = React.useState(null);
  const [customTip, setCustomTip] = React.useState(() => tipAmount > 0 && ![0, 20, 50, 100].includes(tipAmount) ? String(tipAmount) : '');
  const [isCustomTip, setIsCustomTip] = React.useState(() => tipAmount > 0 && ![0, 20, 50, 100].includes(tipAmount));

  const methods = React.useMemo(() => {
    if (!restaurant) return [];
    
    const rawMethods = restaurant.payment_methods || {};
    const standardKeys = Array.isArray(rawMethods)
      ? rawMethods
      : Object.keys(rawMethods).filter((k) => Boolean(rawMethods[k]));
      
    const standardFormatted = standardKeys.map(pm => {
      const norm = pm.toLowerCase();
      let label = pm.charAt(0).toUpperCase() + pm.slice(1);
      
      const creds = restaurant.payment_credentials || {};
      let accountName = creds[norm]?.account_name || creds[norm]?.name || restaurant.name;
      let accountNo = '';

      if (norm === 'cbebirr' || norm === 'cbe') {
        label = 'CBE Birr';
        accountNo = creds.cbe_no || creds.cbe?.account_number || creds.cbebirr?.account_number || '';
        accountName = creds.cbe_name || accountName;
      }
      if (norm === 'telebirr') {
        label = 'Telebirr';
        accountNo = creds.telebirr_no || creds.telebirr?.account_number || creds.telebirr?.account || '';
        accountName = creds.telebirr_name || accountName;
      }
      if (norm === 'cash') label = lang === 'am' ? 'ጥሬ ገንዘብ' : 'Cash';
      if (norm === 'card') label = lang === 'am' ? 'ካርድ / POS' : 'Card / POS';
      
      return { 
        id: pm, 
        label,
        accountName,
        accountNo,
        isCash: norm === 'cash' || norm === 'card'
      };
    });
    
    const customList = Array.isArray(restaurant.custom_payment_methods)
      ? restaurant.custom_payment_methods.filter((c) => c.active !== false)
      : [];
      
    const customFormatted = customList.map(c => ({
      id: c.id || c.name.toLowerCase().replace(/\s+/g, '_'),
      label: c.name,
      accountName: c.account_name || c.account_holder || restaurant.name,
      accountNo: c.account_no || c.account_number || c.phone_number || '',
      isCash: false
    }));

    return [...standardFormatted, ...customFormatted];
  }, [restaurant, lang]);

  React.useEffect(() => {
    if (step === 1) {
      setReceiptFile(null);
      setPaymentRef('');
      setPreviewUrl(null);
    }
  }, [step]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setReceiptFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleCopy = async (text) => {
    if (!text) return;
    await copyTextToClipboard(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleMethodSelect = (id) => {
    setPaymentMethod(id);
    setStep(2);
  };

  const selectedMethodObj = Array.isArray(methods)
    ? methods.find(m => (
        m.id === paymentMethod ||
        m.name === paymentMethod ||
        m.label === paymentMethod ||
        (m.id && paymentMethod && String(m.id).toLowerCase() === String(paymentMethod).toLowerCase()) ||
        m === paymentMethod
      ))
    : (typeof paymentMethod === 'object' ? paymentMethod : null);

  const currencySymbol = getCurrencySymbol(restaurant?.currency, lang);
  const subtotal = Number(order?.subtotal || 0);
  const serviceCharge = Number(order?.service_charge || 0);
  const taxAmount = Number(order?.tax_amount || 0);
  const baseOrderTotal = (subtotal + serviceCharge + taxAmount) > 0
    ? (subtotal + serviceCharge + taxAmount)
    : Number(order?.total_amount || 0);
  const grandTotal = baseOrderTotal + Number(tipAmount || 0);

  const renderTipSelector = (isCompact = false) => (
    <div className={`space-y-2 ${isCompact ? 'p-3 bg-gray-50/80 rounded-2xl border border-gray-100 mb-1' : 'mt-4 pt-3 border-t border-gray-100'}`}>
      <div className="flex justify-between items-center ml-1">
        <label className="text-[10px] font-bold uppercase text-gray-500 tracking-widest">
          {lang === 'am' ? 'ጉርሻ (ቲፕ)' : 'Add Tip'}
        </label>
        {tipAmount > 0 && (
          <span className="text-xs font-black text-emerald-600 font-mono">
            +{Number(tipAmount).toFixed(2)} {currencySymbol}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 20, 50, 100].map(amt => {
          const isSelected = !isCustomTip && tipAmount === amt;
          return (
            <button
              key={amt}
              type="button"
              onClick={() => { setTipAmount(amt); setIsCustomTip(false); setCustomTip(''); }}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${isSelected ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'}`}
            >
              +{amt} {currencySymbol}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => { setIsCustomTip(true); setTipAmount(Number(customTip) || 0); }}
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${isCustomTip ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'}`}
        >
          {lang === 'am' ? 'ሌላ' : 'Custom'}
        </button>
      </div>
      {isCustomTip && (
        <input
          type="number"
          min="0"
          value={customTip}
          onChange={e => {
            const val = e.target.value;
            setCustomTip(val);
            setTipAmount(Math.max(0, Number(val) || 0));
          }}
          placeholder={lang === 'am' ? 'የቲፕ መጠን ያስገቡ' : 'Enter tip amount'}
          className="w-full mt-2 px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500"
        />
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/45 backdrop-blur-[4px]" onClick={onCancel}>
      <div className="bg-white rounded-[32px] w-full max-w-sm shadow-2xl transition-all flex flex-col max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
        
        {/* Header fixed at top */}
        <div className="px-6 pt-6 pb-4 border-b border-gray-100 shrink-0">
          {step === 1 ? (
            <>
              <h3 className="text-2xl font-black text-[#1E1E1E] tracking-tight mb-1">
                {lang === 'am' ? 'ሂሳብ ዝጋ' : 'Settle Bill'}
              </h3>
              <p className="text-xs text-gray-500 font-medium">
                {lang === 'am' ? 'ጠረጴዛ ' : 'Table '}
                <span className="font-extrabold text-[#E5601F]">T{order?.table_number}</span>
                {' · '}{lang === 'am' ? 'ጠቅላላ ' : 'Total '}
                <span className="font-extrabold text-[#1E1E1E]">{grandTotal.toFixed(2)} {currencySymbol}</span>
              </p>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(1)} className="p-2 -ml-2 bg-gray-50 hover:bg-gray-100 rounded-full transition-colors active:scale-95 shrink-0">
                <ArrowLeft className="w-5 h-5 text-gray-700" />
              </button>
              <div>
                <h3 className="text-lg font-black text-[#1E1E1E] tracking-tight truncate">
                  {selectedMethodObj?.label || selectedMethodObj?.name || paymentMethod || ''}
                </h3>
                <p className="text-[11px] text-gray-500 font-bold uppercase tracking-wider">
                  {lang === 'am' ? 'ጠቅላላ ' : 'Total '}: {grandTotal.toFixed(2)} {currencySymbol}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="px-6 py-4 overflow-y-auto grow">
          {step === 1 && (
            <div className="flex flex-col gap-2">
              {renderTipSelector(true)}

              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 ml-1 mt-1">
                {lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Method'}
              </label>
              {methods.length === 0 ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-14 bg-gray-100 rounded-xl w-full"></div>
                  <div className="h-14 bg-gray-100 rounded-xl w-full"></div>
                </div>
              ) : (
                methods.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => handleMethodSelect(method.id)}
                    className="w-full px-5 py-4 rounded-xl text-sm font-bold transition-all border-2 border-gray-100 text-left flex items-center justify-between bg-white text-gray-800 hover:border-emerald-500 hover:bg-emerald-50/50 active:scale-[0.98] group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gray-50 group-hover:bg-emerald-100 flex items-center justify-center transition-colors">
                        {method.isCash ? <Banknote className="w-4 h-4 text-emerald-600" /> : <Smartphone className="w-4 h-4 text-blue-600" />}
                      </div>
                      <span>{method.label}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-emerald-500 transition-colors" />
                  </button>
                ))
              )}
            </div>
          )}

          {step === 2 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
              {(selectedMethodObj?.isCash ?? (paymentMethod === 'cash' || paymentMethod === 'card')) ? (
                <div className="py-5 flex flex-col items-center justify-center text-center space-y-2 bg-emerald-50/50 rounded-2xl border border-emerald-100 mb-3">
                  <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center mb-1">
                    <HandCoins className="w-7 h-7 text-emerald-600" />
                  </div>
                  <h4 className="font-black text-emerald-900 text-base">
                    {lang === 'am' ? 'ጥሬ ገንዘብ' : 'Cash Settlement'}
                  </h4>
                  <p className="text-xs font-bold text-emerald-700/80 px-4">
                    {lang === 'am' ? 'ገንዘቡን መቀበልዎን ያረጋግጡ' : 'Confirm you have received physical cash from the customer.'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {/* Digital Transfer Amount Banner */}
                  <div className="p-3.5 bg-emerald-50/80 border border-emerald-200/80 rounded-2xl flex items-center justify-between shadow-xs">
                    <div>
                      <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                        {lang === 'am' ? 'የሚተላለፍ ጠቅላላ ሂሳብ' : 'Amount to Transfer'}
                      </span>
                      <span className="text-[11px] text-emerald-600 font-medium">
                        {lang === 'am' ? '(ሂሳብ + ቲፕ ተካትቷል)' : '(Includes Bill + Tip)'}
                      </span>
                    </div>
                    <span className="text-lg font-black text-emerald-950 font-mono tracking-tight">
                      {grandTotal.toFixed(2)} {currencySymbol}
                    </span>
                  </div>

                  {(selectedMethodObj?.accountNo || selectedMethodObj?.account_number || selectedMethodObj?.accountName || selectedMethodObj?.account_name) && (
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between shadow-sm">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                          {selectedMethodObj?.accountName || selectedMethodObj?.account_name || ''}
                        </span>
                        <span className="text-base font-black text-gray-800 font-mono tracking-tight">
                          {selectedMethodObj?.accountNo || selectedMethodObj?.account_number || ''}
                        </span>
                      </div>
                      {(selectedMethodObj?.accountNo || selectedMethodObj?.account_number) && (
                        <button 
                          type="button" 
                          onClick={() => handleCopy(selectedMethodObj?.accountNo || selectedMethodObj?.account_number)}
                          className="w-10 h-10 flex items-center justify-center bg-white border border-gray-200 rounded-xl text-gray-500 hover:text-brand-primary hover:border-brand-primary transition-all active:scale-95 shrink-0 ml-3 shadow-xs"
                          title="Copy Account Number"
                        >
                          {copiedText === (selectedMethodObj?.accountNo || selectedMethodObj?.account_number) ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-400 tracking-widest block mb-1.5 ml-1">
                        {lang === 'am' ? 'የግብይት ማጣቀሻ (አማራጭ)' : 'Transaction Ref (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="e.g. FT260..."
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 uppercase placeholder:normal-case placeholder:font-medium placeholder:text-gray-400 transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-400 tracking-widest block mb-1.5 ml-1">
                        {lang === 'am' ? 'ደረሰኝ ምስል*' : 'Payment Receipt*'}
                      </label>
                      <label className="cursor-pointer flex items-center justify-center w-full h-16 border-2 border-dashed border-gray-300 bg-gray-50 rounded-xl hover:bg-emerald-50 hover:border-emerald-400 transition-all group overflow-hidden relative">
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        {previewUrl ? (
                          <div className="absolute inset-0 w-full h-full">
                            <img src={previewUrl} alt="Receipt preview" className="w-full h-full object-cover opacity-60" />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                              <div className="flex items-center gap-2 px-4 py-2 bg-white/90 rounded-lg shadow-sm">
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                                <span className="text-xs font-black text-gray-800 truncate max-w-[120px]">{receiptFile?.name}</span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1 text-gray-400 group-hover:text-emerald-600 transition-colors">
                            <Camera className="w-5 h-5 mb-0.5" />
                            <span className="text-[10px] font-bold uppercase tracking-wider">{lang === 'am' ? 'ምስል ይምረጡ' : 'Tap to Upload'}</span>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Tip Selector: Shared across all payment methods (Cash and Digital) */}
              {renderTipSelector(false)}
            </div>
          )}
        </div>

        {/* Footer actions fixed at bottom */}
        <div className="p-6 pt-3 border-t border-gray-100 bg-white shrink-0 z-10 relative">
          {step === 1 ? (
            <button
              onClick={onCancel}
              className="w-full py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-extrabold rounded-2xl text-xs uppercase tracking-widest transition-all"
            >
              {lang === 'am' ? 'ሰርዝ' : 'Cancel'}
            </button>
          ) : (
            <div>
              {/* Grand Total breakdown dynamically recalculated: (Subtotal + Charges + Tax + tipAmount) */}
              <div className="mb-3 space-y-1 bg-gray-50/80 rounded-2xl p-3 border border-gray-100 text-xs">
                <div className="flex justify-between text-gray-500 font-medium">
                  <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}:</span>
                  <span className="font-mono">{subtotal.toFixed(2)} {currencySymbol}</span>
                </div>
                {serviceCharge > 0 && (
                  <div className="flex justify-between text-gray-500 font-medium">
                    <span>{lang === 'am' ? 'የአገልግሎት ክፍያ' : 'Service Charge'}:</span>
                    <span className="font-mono">+{serviceCharge.toFixed(2)} {currencySymbol}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-gray-500 font-medium">
                    <span>{lang === 'am' ? 'ግብር / ተ.እ.ታ' : 'Tax / VAT'}:</span>
                    <span className="font-mono">+{taxAmount.toFixed(2)} {currencySymbol}</span>
                  </div>
                )}
                {tipAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>{lang === 'am' ? 'ጉርሻ (ቲፕ)' : 'Tip'}:</span>
                    <span className="font-mono">+{Number(tipAmount).toFixed(2)} {currencySymbol}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-gray-900 pt-1.5 mt-1 border-t border-gray-200">
                  <span>{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}:</span>
                  <span className="font-mono text-[#E5601F] text-base">{grandTotal.toFixed(2)} {currencySymbol}</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={onCancel}
                  className="flex-1 py-4 bg-gray-100 hover:bg-gray-200 text-gray-600 font-extrabold rounded-2xl text-xs uppercase tracking-widest transition-all"
                >
                  {lang === 'am' ? 'ሰርዝ' : 'Cancel'}
                </button>
                <button
                  onClick={() => onConfirm(receiptFile, paymentRef, tipAmount)}
                  disabled={isProcessing || (!(selectedMethodObj?.isCash ?? (paymentMethod === 'cash' || paymentMethod === 'card')) && !receiptFile)}
                  className="flex-[2] py-4 bg-[#E5601F] hover:bg-[#d9560e] disabled:opacity-50 disabled:bg-gray-300 disabled:text-gray-500 text-white font-extrabold rounded-2xl text-xs uppercase tracking-widest shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  {isProcessing && (
                    <svg className="animate-spin h-4 w-4 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                  )}
                  {isProcessing
                    ? (lang === 'am' ? 'በማስቀመጥ ላይ...' : 'Processing...')
                    : (!(selectedMethodObj?.isCash ?? (paymentMethod === 'cash' || paymentMethod === 'card')) ? (lang === 'am' ? 'ወደ ካሸር ላክ' : 'Submit to Cashier') : (lang === 'am' ? 'ጥሬ ገንዘብ ወደ ካሸር ላክ' : 'Submit Cash to Cashier'))
                  }
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}