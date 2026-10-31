import React, { useState, useEffect, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { 
  Calculator, ShieldCheck, Printer, Search, Clock, 
  Image as ImageIcon, X, ChevronRight, CheckSquare, 
  Landmark, Lock, Receipt, Smartphone, Check, 
  Plus, Minus, MessageSquare, PlusCircle, ZoomIn, Copy,
  Upload, Utensils, CheckCircle, Volume2, VolumeX,
  AlertTriangle, DollarSign, Key, RefreshCw, Trash2, Monitor, Menu
} from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';
import CashierDesktopView from '../components/cashier/CashierDesktopView';
import { copyTextToClipboard } from '../utils/clipboard';
import { timeAgo } from '../utils/time';
import { playAlertSound } from '../utils/audio';
import { getBusinessDayRange } from '../utils/businessDay';
import { calculateOrderTotals, calculateBatchTotals, round2 } from '../utils/billing';

function PaymentMethodBadge({ method }) {
  const map = {
    cash:     'bg-green-100 text-green-700',
    telebirr: 'bg-[#00B4D8]/10 text-[#00B4D8]',
    cbe:      'bg-[#6B21A8]/10 text-[#6B21A8]',
    chapa:    'bg-[#10B981]/10 text-[#10B981]',
    bank:     'bg-blue-100 text-blue-700',
  };
  return (
    <span className={`px-2.5 py-1 rounded-md uppercase font-bold text-xs ${map[method] || 'bg-gray-100 text-gray-600'}`}>
      {method || '—'}
    </span>
  );
}

const formatCurrency = (val) => `${Number(val || 0).toFixed(2)} Br`;

export default function Cashier({ initialStaff = null, embedded = false }) {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [staff, setStaff] = useState(() => {
    if (initialStaff) return initialStaff;
    try {
      const saved = sessionStorage.getItem('current_cashier_staff');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });

  useEffect(() => {
    if (initialStaff) {
      setStaff(initialStaff);
    }
  }, [initialStaff]);
  
  const [activeTab, setActiveTab] = useState('orders');
  const [layoutMode, setLayoutMode] = useState(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('rms_cashier_layout') : null;
    if (saved === 'desktop' || saved === 'mobile') return saved;
    return typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'desktop' : 'mobile';
  });
  const toggleLayoutMode = (mode) => {
    const nextMode = mode || (layoutMode === 'desktop' ? 'mobile' : 'desktop');
    setLayoutMode(nextMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('rms_cashier_layout', nextMode);
    }
  };
  
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [verifyOrders, setVerifyOrders] = useState([]);
  const [verifiedHistoryOrders, setVerifiedHistoryOrders] = useState([]);
  const [settledOrders, setSettledOrders] = useState([]);
  
  const [verifySubTab, setVerifySubTab] = useState('pending'); // 'pending' | 'history'
  const [searchQuery, setSearchQuery] = useState('');
  const [directTableNumber, setDirectTableNumber] = useState('Counter');

  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [clearedHistoryBefore, setClearedHistoryBefore] = useState(() => {
    if (typeof window !== 'undefined' && restaurant?.id) {
      return localStorage.getItem(`cashier_cleared_history_before_${restaurant.id}`) || null;
    }
    return null;
  });

  useEffect(() => {
    if (restaurant?.id && typeof window !== 'undefined') {
      const saved = localStorage.getItem(`cashier_cleared_history_before_${restaurant.id}`);
      if (saved) setClearedHistoryBefore(saved);
    }
  }, [restaurant?.id]);

  const handleConfirmClearHistory = () => {
    const nowIso = new Date().toISOString();
    setClearedHistoryBefore(nowIso);
    if (restaurant?.id) {
      try {
        localStorage.setItem(`cashier_cleared_history_before_${restaurant.id}`, nowIso);
        localStorage.removeItem(`cashier_verified_history_${restaurant.id}`);
        localStorage.removeItem(`verified_history_${restaurant.id}`);
      } catch (e) {
        console.warn('Could not save cleared history timestamp to localStorage', e);
      }
    }
    setVerifiedHistoryOrders([]);
    setShowClearConfirmModal(false);
  };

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
  const [showDigitalModal, setShowDigitalModal] = useState(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [transactionReferenceInput, setTransactionReferenceInput] = useState('');
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [selectedTableTip, setSelectedTableTip] = useState('');

  // Digital Proof Upload (Merchant Phone Modes - Derived from Restaurant Strict Audit Policy)
  const [cashierProofFile, setCashierProofFile] = useState(null);
  const [cashierProofRef, setCashierProofRef] = useState('');
  const requireCashierProof = Boolean(restaurant?.require_digital_proof);

  // Receipt printing
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [isReprint, setIsReprint] = useState(false);

  // Verify tab: expanded image modal
  const [expandedImage, setExpandedImage] = useState(null);

  // Copy ref state
  const [copiedRef, setCopiedRef] = useState(null);

  // Auto-print preference state (persisted to localStorage)
  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem('cashier_auto_print') === 'true');
  const [showShiftModal, setShowShiftModal] = useState(false);

  // Mobile single-row header menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleClickOutside = (e) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [mobileMenuOpen]);

  // ── Formal Shift Session Management ──
  const [activeShift, setActiveShift] = useState(null);
  const [isShiftLoading, setIsShiftLoading] = useState(true);
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [showEndShiftModal, setShowEndShiftModal] = useState(false);
  const [startingFloatInput, setStartingFloatInput] = useState('500');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [signoffPinInput, setSignoffPinInput] = useState('');
  const [shiftClosingNotes, setShiftClosingNotes] = useState('');
  const [endShiftError, setEndShiftError] = useState('');
  const [isClosingShift, setIsClosingShift] = useState(false);
  const [isOpeningShift, setIsOpeningShift] = useState(false);
  const [lastClosedShift, setLastClosedShift] = useState(null);
  const [shiftSummary, setShiftSummary] = useState(null);
  const [zReportToPrint, setZReportToPrint] = useState(null);
  const [settledViewMode, setSettledViewMode] = useState('shift'); // 'shift' | 'all'

  // Fetch active shift on mount / staff change
  useEffect(() => {
    if (!restaurant?.id || !staff) return;

    const fetchActiveShift = async () => {
      setIsShiftLoading(true);
      try {
        const { data: shift, error } = await supabase
          .from('shift_sessions')
          .select('*')
          .eq('restaurant_id', restaurant.id)
          .eq('status', 'open')
          .order('opened_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && shift) {
          setActiveShift(shift);
          localStorage.setItem(`active_shift_${restaurant.id}`, JSON.stringify(shift));
        } else {
          // Check local storage fallback
          const saved = localStorage.getItem(`active_shift_${restaurant.id}`);
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (parsed && parsed.status === 'open') {
                setActiveShift(parsed);
              } else {
                setActiveShift(null);
                setShowOpenShiftModal(true);
              }
            } catch {
              setActiveShift(null);
              setShowOpenShiftModal(true);
            }
          } else {
            setActiveShift(null);
            setShowOpenShiftModal(true);
          }
        }
      } catch (err) {
        console.error('Error fetching active shift session:', err);
        const saved = localStorage.getItem(`active_shift_${restaurant.id}`);
        if (saved) {
          try { setActiveShift(JSON.parse(saved)); } catch {}
        } else {
          setShowOpenShiftModal(true);
        }
      } finally {
        setIsShiftLoading(false);
      }
    };

    fetchActiveShift();
  }, [restaurant?.id, staff]);

  // Open Shift Handler
  const handleOpenShift = async (floatAmount) => {
    if (!restaurant?.id || !staff) return;
    setIsOpeningShift(true);
    const floatVal = Number(floatAmount || 0);
    const newShiftPayload = {
      restaurant_id: restaurant.id,
      status: 'open',
      opened_at: new Date().toISOString(),
      cashier_name: staff.name,
      starting_cash: floatVal,
      expected_cash: floatVal
    };

    try {
      const { data: createdShift, error } = await supabase
        .from('shift_sessions')
        .insert(newShiftPayload)
        .select()
        .single();

      if (!error && createdShift) {
        setActiveShift(createdShift);
        localStorage.setItem(`active_shift_${restaurant.id}`, JSON.stringify(createdShift));
      } else {
        console.warn('shift_sessions insert fallback (RLS policy may be active):', error?.message);
        const fallbackShift = { ...newShiftPayload, id: crypto.randomUUID(), _localOnly: true };
        setActiveShift(fallbackShift);
        localStorage.setItem(`active_shift_${restaurant.id}`, JSON.stringify(fallbackShift));
      }
      setShowOpenShiftModal(false);
    } catch (err) {
      console.error('Error opening shift:', err);
      const fallbackShift = { ...newShiftPayload, id: crypto.randomUUID(), _localOnly: true };
      setActiveShift(fallbackShift);
      localStorage.setItem(`active_shift_${restaurant.id}`, JSON.stringify(fallbackShift));
      setShowOpenShiftModal(false);
    } finally {
      setIsOpeningShift(false);
    }
  };

  // Thermal Z-Report Print Trigger
  const handlePrintZReport = (shiftData) => {
    setReceiptOrder(null);
    setZReportToPrint(shiftData);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const toggleAutoPrint = () => {
    setAutoPrint(prev => {
      const next = !prev;
      localStorage.setItem('cashier_auto_print', String(next));
      return next;
    });
  };

  const copyToClipboard = async (text) => {
    if (!text) return;
    await copyTextToClipboard(text);
    setCopiedRef(text);
    setTimeout(() => setCopiedRef(null), 2000);
  };

  const isWithin24Hours = (createdAt) => (Date.now() - new Date(createdAt).getTime()) <= 24 * 60 * 60 * 1000;
  const formatOrderRef = (id) => '#ORD-' + String(id || '').slice(-4).toUpperCase();

  useEffect(() => {
    if (!restaurant || !staff) return;

    const fetchOrders = async () => {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .not('status', 'in', '("cancelled","void")')
        .order('created_at', { ascending: false })
        .limit(300);
      
      if (data) {
        const validOrders = data.filter(o => 
          Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
        );
        setUnpaidOrders(validOrders.filter(o => isWithin24Hours(o.created_at) && (o.payment_status === 'unpaid' || o.payment_status === 'requested' || o.payment_status === 'rejected')));
        setVerifyOrders(validOrders.filter(o => isWithin24Hours(o.created_at) && (o.payment_status === 'pending_verification' || o.payment_status === 'verifying')));
        
        const paidOrders = validOrders.filter(o => o.payment_status === 'paid');
        const storageKey = restaurant?.id ? `cashier_cleared_history_before_${restaurant.id}` : null;
        
        if (paidOrders.length === 0) {
          if (restaurant?.id) {
            try {
              localStorage.removeItem(`cashier_cleared_history_before_${restaurant.id}`);
              localStorage.removeItem(`cashier_verified_history_${restaurant.id}`);
              localStorage.removeItem(`verified_history_${restaurant.id}`);
            } catch (_) {}
          }
          setClearedHistoryBefore(null);
          setVerifiedHistoryOrders([]);
          setSettledOrders([]);
        } else {
          const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
          const { startIso } = getBusinessDayRange(cutoff);
          const savedClearedBefore = storageKey ? localStorage.getItem(storageKey) : null;

          const verifiedHistory = paidOrders.filter(o => {
            const orderDate = o.updated_at || o.created_at;
            const isToday = orderDate && new Date(orderDate) >= new Date(startIso);
            const isNotCleared = !savedClearedBefore || (orderDate && new Date(orderDate) > new Date(savedClearedBefore));
            const isVerified = Boolean(o.verification_status === 'verified' || o.receipt_url || o.payment_reference);
            return isToday && isNotCleared && isVerified;
          }).sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
          setVerifiedHistoryOrders(verifiedHistory);

          const settled = paidOrders.filter(o => {
            const orderDate = o.updated_at || o.created_at;
            return orderDate && new Date(orderDate) >= new Date(startIso);
          });
          setSettledOrders(settled);
        }
      }
    };
    
    fetchOrders();

    const channelId = `cashier-orders-${restaurant.id}-${crypto.randomUUID()}`;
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
          const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
          if (rid && String(rid) !== String(restaurant.id)) return;

        // Sound alert for cashier: new orders or payment status changes
        if (soundEnabledRef.current) {
          if (payload.eventType === 'INSERT') {
            playAlertSound('bill');
          } else if (payload.eventType === 'UPDATE') {
            const newPaymentStatus = payload.new?.payment_status;
            const oldPaymentStatus = payload.old?.payment_status;
            if (
              ['requested', 'pending_verification'].includes(newPaymentStatus) &&
              oldPaymentStatus !== newPaymentStatus
            ) {
              playAlertSound('bill');
            }
          }
        }

        if (payload.eventType === 'UPDATE' && (payload.new?.status === 'cancelled' || payload.new?.status === 'void')) {
          setUnpaidOrders((prev) => prev.filter((o) => o.id !== payload.new.id));
          setVerifyOrders((prev) => prev.filter((o) => o.id !== payload.new.id));
        }

        fetchOrders();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchOrders();
        }
      });

    return () => supabase.removeChannel(channel);
  }, [restaurant, staff]);

  // ── Table-wide settlement (clears all unpaid/requested rounds for a table) ──
  const [isSettling, setIsSettling] = useState(false);

  const handleVoidOrderClick = async (orderId) => {
    const reason = window.prompt(lang === 'am' ? 'ምክንያት ያስገቡ:' : 'Reason for void/refund (e.g. Customer left, Wrong item, Spill):');
    if (!reason) return;
    const pin = window.prompt(lang === 'am' ? 'የማናጀር/ካሸር ፒን:' : 'Manager/Cashier PIN:');
    if (!pin) return;
    const { data, error } = await supabase.rpc('void_or_refund_order', {
      p_restaurant_id: restaurant.id,
      p_order_id: orderId,
      p_reason: reason || 'Customer cancellation',
      p_staff_pin: pin
    });
    if (error) {
      alert('Void failed: ' + error.message);
      return false;
    }
    alert(lang === 'am' ? 'ትዕዛዙ ተሰርዟል' : 'Order voided successfully.');
    setUnpaidOrders(prev => prev.filter(o => o.id !== orderId));
    setSettledOrders(prev => prev.filter(o => o.id !== orderId));
    setVerifyOrders(prev => prev.filter(o => o.id !== orderId));
    return true;
  };

  const handleSettleTable = async (tableNo, method, overrideStaff = null, overrideTip = null) => {
    if (isSettling) return;
    setIsSettling(true);
    try {
      const finalPaymentMethod = (method || 'cash').trim().toLowerCase();

      if (requireCashierProof && finalPaymentMethod !== 'cash') {
        if (!cashierProofFile) {
          alert(lang === 'am' ? 'እባክዎ ከመክፈልዎ በፊት የክፍያ ማረጋገጫ ፎቶ ያያይዙ!' : 'Strict Audit Policy: Please upload digital proof photo before settling.');
          setIsSettling(false);
          return;
        }
        if (!cashierProofRef || !cashierProofRef.trim()) {
          alert(lang === 'am' ? 'እባክዎ የክፍያ ማጣቀሻ ቁጥር (Ref #) ያስገቡ!' : 'Strict Audit Policy: Please enter transaction Ref # before settling.');
          setIsSettling(false);
          return;
        }
      }

      let uploadedUrl = null;
      if (cashierProofFile) {
        try {
          const fileExt = cashierProofFile.name.split('.').pop();
          const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('receipts')
            .upload(`cashier-proofs/${fileName}`, cashierProofFile);
          if (!uploadError && uploadData) {
            const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(uploadData.path);
            uploadedUrl = publicUrlData.publicUrl;
          } else if (uploadError) {
            console.warn('Cashier proof upload error:', uploadError);
          }
        } catch (uploadErr) {
          console.error('Failed to upload cashier proof:', uploadErr);
        }
      }

      const updatePayload = {
        status: 'completed',
        payment_status: 'paid',
        payment_method: finalPaymentMethod,
        cashier_name: staff.name,
        shift_id: activeShift?.id || null,
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

    const currentStaff = overrideStaff || staff;

    const targetOrders = unpaidOrders.filter(o => String(o.table_number) === String(tableNo));
    const tipSource = (overrideTip !== null && overrideTip !== undefined && overrideTip !== '')
      ? overrideTip
      : selectedTableTip;
    const effectiveTip = tipSource !== '' && tipSource !== null && tipSource !== undefined
      ? Number(tipSource)
      : undefined;

    const billing = calculateBatchTotals({
      orders: targetOrders,
      restaurant,
      tipAmount: effectiveTip
    });

    const effectiveAmount = paymentAmountInput ? Number(paymentAmountInput) : billing.grandTotal;
    const finalTip = effectiveTip !== undefined ? effectiveTip : billing.tip;

    const effectiveTxRef = (cashierProofRef && cashierProofRef.trim()) || transactionReferenceInput || null;
    const effectiveProofUrl = uploadedUrl || proofUrlInput || null;

    const { data, error } = await supabase.rpc('record_table_payment', {
      p_restaurant_id: restaurant.id,
      p_table_number: String(tableNo),
      p_amount: effectiveAmount,
      p_tip_amount: finalTip,
      p_payment_method: finalPaymentMethod,
      p_transaction_reference: effectiveTxRef,
      p_proof_url: effectiveProofUrl,
      p_settled_by_name: currentStaff?.name || 'Cashier',
      p_staff_pin: null,
      p_shift_id: activeShift?.id || null
    });

    if (error) {
      console.error('Payment Error Details:', {
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code
      });
      alert(lang === 'am' ? 'ክፍያው አልተሳካም። እባክዎ እንደገና ይሞክሩ።' : 'Payment failed. Please try again.');
      setIsSettling(false);
      return;
    }

    if (data.fully_settled) {
      alert(`Table ${tableNo} fully paid and settled!`);
      // Update tip on the primary order for waiter tip tracking and reports
      if (finalTip > 0 && targetOrders.length > 0) {
        await supabase
          .from('orders')
          .update({
            tip: finalTip,
            tip_amount: finalTip
          })
          .eq('id', targetOrders[0].id)
          .eq('restaurant_id', restaurant.id);
      }

      // Attach receipt_url and transaction_ref to settled orders if provided
      const proofUpdates = {};
      if (effectiveProofUrl) {
        proofUpdates.receipt_url = effectiveProofUrl;
      }
      if (effectiveTxRef) {
        proofUpdates.transaction_ref = effectiveTxRef;
        proofUpdates.payment_reference = effectiveTxRef;
      }
      if (Object.keys(proofUpdates).length > 0 && targetOrders.length > 0) {
        await supabase
          .from('orders')
          .update(proofUpdates)
          .in('id', targetOrders.map(o => o.id))
          .eq('restaurant_id', restaurant.id);
      }

      // Resolve any pending table calls for this table
      await supabase
        .from('table_calls')
        .update({ status: 'completed' })
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNo))
        .eq('status', 'pending');

      setUnpaidOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
      // Auto-print if enabled
      if (autoPrint && targetOrders.length > 0) {
        const sampleOrder = {
          id: targetOrders[0].id,
          table_number: tableNo,
          items: targetOrders.flatMap(o => o.items || []),
          subtotal: billing.subtotal,
          tax_amount: billing.vat,
          service_charge: billing.serviceCharge,
          tip_amount: finalTip,
          total_amount: billing.grandTotal,
          payment_method: method,
          payment_reference: effectiveTxRef,
          receipt_url: effectiveProofUrl,
          cashier_name: staff.name,
          shift_id: activeShift?.id || null,
          created_at: targetOrders[0].created_at
        };
        handlePrint(sampleOrder);
      }
    } else {
      alert(`Partial payment recorded: ${data.amount_paid_now} ETB. Remaining balance: ${data.remaining_due} ETB.`);
    }
    } catch (err) {
      console.error('Settlement error:', err);
    } finally {
      setIsSettling(false);
      setShowDigitalModal(null);
      setPaymentAmountInput('');
      setTransactionReferenceInput('');
      setProofUrlInput('');
      setSelectedTableTip('');
      setCashierProofFile(null);
      setCashierProofRef('');
    }
  };

  // ── Verify tab: approve or reject ──
  const handleApproveReceipt = async (orderId, overrideStaff = null) => {
    if (isSettling || !restaurant?.id) return;
    setIsSettling(true);
    try {
      const currentStaff = overrideStaff || staff;

      const targetOrder = verifyOrders.find(o => o.id === orderId);
      const finalPaymentMethod = (targetOrder?.payment_method || 'cash').trim().toLowerCase();
      const orderTable = targetOrder?.table_number ? String(targetOrder.table_number) : '1';

      const { data: settleResult, error } = await supabase.rpc('settle_table_order', {
        p_restaurant_id: restaurant.id,
        p_table_number: orderTable,
        p_payment_method: finalPaymentMethod,
        p_settled_by_name: currentStaff?.name || 'Cashier',
        p_staff_pin: null,
        p_shift_id: activeShift?.id || null
      });

      if (error) {
        console.error('Payment Error Details:', {
          message: error?.message,
          details: error?.details,
          hint: error?.hint,
          code: error?.code
        });
        alert(lang === 'am' ? 'ክፍያው አልተሳካም። እባክዎ እንደገና ይሞክሩ።' : 'Failed to approve receipt. Please try again.');
        return;
      }

      if (targetOrder?.table_number) {
        await supabase
          .from('table_calls')
          .update({ status: 'completed' })
          .eq('restaurant_id', restaurant.id)
          .eq('table_number', String(targetOrder.table_number))
          .eq('status', 'pending');
      }
      setVerifyOrders(prev => prev.filter(o => o.id !== orderId));
      alert(lang === 'am' ? 'ማረጋገጫው ተሳክቷል!' : 'Verification successful!');
    } catch (err) {
      console.error('Error verifying receipt:', err);
      alert('Failed to approve receipt: ' + err.message);
    } finally {
      setIsSettling(false);
    }
  };

  const handleRejectReceipt = async (orderId) => {
    if (isSettling || !restaurant?.id) return;
    
    const reason = window.prompt(lang === 'am' ? "የክፍያ ውድቅ ማድረጊያ ምክንያት:" : "Reason for rejecting receipt (e.g., Invalid transaction ID, wrong amount):");
    if (reason === null) return;
    
    setIsSettling(true);

    try {
      let { error } = await supabase
        .from('orders')
        .update({
          payment_status: 'rejected',
          receipt_url: null,
          rejection_reason: reason || 'Receipt verification failed',
          updated_at: new Date().toISOString()
        })
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);

      if (error) {
        console.warn('Could not set payment_status to rejected, falling back with note', error);
        const fallback = await supabase
          .from('orders')
          .update({
            payment_status: 'unpaid',
            receipt_url: null,
            rejection_reason: reason || 'Receipt verification failed',
            updated_at: new Date().toISOString()
          })
          .eq('id', orderId)
          .eq('restaurant_id', restaurant.id);
        if (fallback.error) throw fallback.error;
      }

      setVerifyOrders(prev => prev.filter(o => o.id !== orderId));
    } catch (err) {
      console.error('Error rejecting receipt:', err);
      alert('Failed to reject receipt: ' + err.message);
    } finally {
      setIsSettling(false);
    }
  };

  const handleVerifyTable = async (tableNo, approved, sampleOrder = null, overrideStaff = null) => {
    if (isSettling) return;

    if (approved) {
      setIsSettling(true);
      try {
        const currentStaff = overrideStaff || staff;

        const finalPaymentMethod = (sampleOrder?.payment_method || 'cash').trim().toLowerCase();

        const { data: settleResult, error } = await supabase.rpc('settle_table_order', {
          p_restaurant_id: restaurant.id,
          p_table_number: String(tableNo),
          p_payment_method: finalPaymentMethod,
          p_settled_by_name: currentStaff?.name || 'Cashier',
          p_staff_pin: null,
          p_shift_id: activeShift?.id || null
        });

        if (error) {
          console.error('Payment Error Details:', {
            message: error?.message,
            details: error?.details,
            hint: error?.hint,
            code: error?.code
          });
          alert(lang === 'am' ? 'ማረጋገጫ አልተሳካም። እባክዎ እንደገና ይሞክሩ።' : 'Verification approval failed. Please try again.');
          return;
        }

        if (tableNo) {
          await supabase
            .from('table_calls')
            .update({ status: 'completed' })
            .eq('restaurant_id', restaurant.id)
            .eq('table_number', String(tableNo))
            .eq('status', 'pending');
        }
        setVerifyOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
        if (sampleOrder && autoPrint) {
          handlePrint({ ...sampleOrder, shift_id: activeShift?.id || null });
        }
        alert(lang === 'am' ? 'ማረጋገጫው ተሳክቷል!' : 'Verification successful!');
      } catch (err) {
        console.error('Verification error:', err);
      } finally {
        setIsSettling(false);
      }
      return;
    }

    const reason = window.prompt(lang === 'am' ? "የክፍያ ውድቅ ማድረጊያ ምክንያት:" : "Reason for rejecting receipt (e.g., Invalid transaction ID, wrong amount):");
    if (reason === null) return; // User cancelled prompt

    setIsSettling(true);

    try {
      const updatePayload = {
        payment_status: 'rejected',
        receipt_url: null,
        rejection_reason: reason || 'Receipt verification failed',
        updated_at: new Date().toISOString()
      };

      let { error } = await supabase
        .from('orders')
        .update(updatePayload)
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNo))
        .in('payment_status', ['pending_verification', 'verifying', 'unpaid', 'requested']);

      if (error) {
        console.warn('Could not set payment_status to rejected, falling back with note', error);
        const fallback = await supabase
          .from('orders')
          .update({
            payment_status: 'unpaid',
            receipt_url: null,
            rejection_reason: reason || 'Receipt verification failed',
            updated_at: new Date().toISOString()
          })
          .eq('restaurant_id', restaurant.id)
          .eq('table_number', String(tableNo))
          .in('payment_status', ['pending_verification', 'verifying', 'unpaid', 'requested']);
        if (fallback.error) error = fallback.error;
      }

      if (!error) {
        setVerifyOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
        alert(lang === 'am' ? `ክፍያ ውድቅ ተደርጓል (ጠረጴዛ ${tableNo})` : `Payment rejected for Table ${tableNo}`);
      } else {
        console.error('Verification action technical error:', error);
        alert(lang === 'am' ? 'ማረጋገጫ አልተሳካም። እባክዎ እንደገና ይሞክሩ።' : 'Verification action failed. Please try again.');
      }
    } catch (err) {
      console.error('Verification error:', err);
    } finally {
      setIsSettling(false);
    }
  };

  // ── Print Receipt ──
  const handlePrint = (order) => {
    setZReportToPrint(null);
    setIsReprint(false);
    setReceiptOrder(order);
    setTimeout(() => window.print(), 120);
  };

  const handleReprintOrder = (order) => {
    setIsReprint(true);
    setReceiptOrder(order);
    setTimeout(() => {
      window.print();
      setIsReprint(false);
    }, 120);
  };

  // ── End Shift & Close Register Action ──
  const handleEndShift = async () => {
    if (!activeShift || !restaurant?.id || !staff) return;
    setEndShiftError('');

    if (countedCashInput === '' || isNaN(Number(countedCashInput))) {
      setEndShiftError(lang === 'am' ? 'እባክዎ የተቆጠረውን ጥሬ ገንዘብ መጠን ያስገቡ!' : 'Please enter the actual counted cash in drawer.');
      return;
    }

    if (!signoffPinInput || !signoffPinInput.trim()) {
      setEndShiftError(lang === 'am' ? 'እባክዎ የይለፍ ቃልዎን ያስገቡ!' : 'Please enter your Cashier PIN to close shift.');
      return;
    }

    setIsClosingShift(true);
    try {
      const currentStaff = staff;
      const { data, error } = await supabase.rpc('close_shift_session', {
        p_shift_id: activeShift.id,
        p_restaurant_id: restaurant.id,
        p_staff_id: currentStaff.id,
        p_staff_pin: signoffPinInput.trim(),
        p_counted_cash: Number(countedCashInput || 0),
        p_closing_notes: shiftClosingNotes || ''
      });

      if (error) {
        setEndShiftError(error.message);
        return;
      }

      // Reset local shift session and inputs
      localStorage.removeItem(`active_shift_${restaurant.id}`);

      // Calculate shift cash metrics for summary
      const shiftCashOrders = currentShiftOrders.filter(o => (o.payment_method || '').toLowerCase() === 'cash');
      const calculatedCashTips = shiftCashOrders.reduce((sum, o) => sum + (parseFloat(o.tip) || 0), 0);
      const calculatedCashSales = shiftCashOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);
      const calculatedStartingCash = Number(data?.starting_cash ?? activeShift?.starting_cash ?? 0);
      const calculatedExpectedCash = Number(data?.expected_cash ?? (calculatedStartingCash + calculatedCashSales + calculatedCashTips));

      const summaryPayload = (data && typeof data === 'object')
        ? {
            ...data,
            restaurant_name: restaurant.name,
            cashier_name: data.cashier_name || currentStaff.name,
            starting_cash: Number(data.starting_cash ?? calculatedStartingCash),
            cash_sales: Number(data.cash_sales ?? calculatedCashSales),
            cash_tips: Number(data.cash_tips ?? calculatedCashTips),
            expected_cash: Number(data.expected_cash ?? calculatedExpectedCash),
            counted_cash: Number(data.counted_cash ?? countedCashInput ?? 0),
            cash_discrepancy: Number(data.cash_discrepancy ?? (Number(countedCashInput || 0) - calculatedExpectedCash))
          }
        : {
            ...activeShift,
            cashier_name: currentStaff.name,
            restaurant_name: restaurant.name,
            starting_cash: calculatedStartingCash,
            cash_sales: calculatedCashSales,
            cash_tips: calculatedCashTips,
            expected_cash: calculatedExpectedCash,
            counted_cash: Number(countedCashInput || 0),
            cash_discrepancy: Number(countedCashInput || 0) - calculatedExpectedCash
          };

      // Use verified server totals for summary modal
      setActiveShift(null);
      setShiftSummary(summaryPayload);
      setShowEndShiftModal(false);
      setCountedCashInput('');
      setSignoffPinInput('');
      setShiftClosingNotes('');
      setEndShiftError('');

      setLastClosedShift(summaryPayload);
      if (summaryPayload) {
        handlePrintZReport(summaryPayload);
      }
    } catch (err) {
      console.error('Error closing shift:', err);
      setEndShiftError('Failed to close shift: ' + err.message);
    } finally {
      setIsClosingShift(false);
    }
  };

  // ── Orders tab: group by table ──
  const filteredBySearch = unpaidOrders.filter(o =>
    o.table_number?.toString().toLowerCase().includes(searchQuery.toLowerCase()) ||
    o.id.toString().includes(searchQuery)
  );

  // Build consolidated table cards
  const tableMap = {};
  filteredBySearch.forEach(o => {
    const t = o.table_number;
    if (!tableMap[t]) tableMap[t] = [];
    tableMap[t].push(o);
  });
  const tableGroups = Object.entries(tableMap).map(([tableNo, rows]) => {
    const billing = calculateBatchTotals({
      orders: rows,
      restaurant
    });

    return {
      tableNo,
      orders: rows,
      items: rows.flatMap(o => o.items || []),
      subtotal: billing.subtotal,
      tax_amount: billing.vat,
      service_charge: billing.serviceCharge,
      tip_amount: billing.tip,
      total_amount: billing.grandTotal,
      base_payable: billing.basePayable,
      tax_mode: billing.taxMode,
      payment_status: rows.some(o => o.payment_status === 'rejected') ? 'rejected' : rows.some(o => o.payment_status === 'requested') ? 'requested' : 'unpaid',
      roundCount: rows.length,
      latestAt: rows[0]?.created_at,
    };
  });

  const handleOpenPaySplit = (group) => {
    const tip = Number(group.tip_amount || 0);
    const total = Number(group.total_amount || 0);
    setPaymentAmountInput(total > 0 ? total.toFixed(2) : '');
    setSelectedTableTip(tip > 0 ? String(tip) : '');
    setTransactionReferenceInput('');
    setProofUrlInput('');
    setShowDigitalModal(group.tableNo);
  };

  // Build consolidated verification table cards
  const verifyTableMap = {};
  verifyOrders.forEach(o => {
    const t = o.table_number;
    if (!verifyTableMap[t]) verifyTableMap[t] = [];
    verifyTableMap[t].push(o);
  });
  const verifyTableGroups = Object.entries(verifyTableMap).map(([tableNo, rows]) => {
    const items = rows.flatMap(o => o.items || []);
    const billing = calculateBatchTotals({
      orders: rows,
      restaurant
    });
    const total_amount = billing.grandTotal;
    const subtotal = billing.subtotal;
    const tax_amount = billing.vat;
    const service_charge = billing.serviceCharge;
    const tip_amount = billing.tip;
    const payment_method = rows[0]?.payment_method || 'cash';
    const payment_reference = rows.find(o => o.payment_reference)?.payment_reference || null;
    const receipt_url = rows.find(o => o.receipt_url)?.receipt_url || null;
    const collected_by_waiter = rows[0]?.collected_by_waiter || rows[0]?.waiter_name || null;

    const syntheticOrder = {
      id: rows[0].id,
      table_number: tableNo,
      items,
      subtotal,
      tax_amount,
      service_charge,
      tip_amount,
      total_amount,
      base_payable: billing.basePayable,
      tax_mode: billing.taxMode,
      payment_method,
      payment_reference,
      receipt_url,
      cashier_name: staff.name,
      waiter_name: collected_by_waiter,
      created_at: rows[0].created_at
    };

    return {
      tableNo,
      rows,
      orders: rows,
      items,
      subtotal,
      tax_amount,
      service_charge,
      tip_amount,
      total_amount,
      base_payable: billing.basePayable,
      tax_mode: billing.taxMode,
      payment_method,
      payment_reference,
      receipt_url,
      collected_by_waiter,
      syntheticOrder,
      latestAt: rows[0]?.created_at,
      roundCount: rows.length
    };
  });

  const verifiedHistoryMap = {};
  verifiedHistoryOrders.forEach(o => {
    const orderDate = o.updated_at || o.created_at;
    if (clearedHistoryBefore && orderDate && new Date(orderDate) <= new Date(clearedHistoryBefore)) {
      return;
    }
    const timeKey = orderDate ? new Date(orderDate).toISOString().slice(0, 16) : 'unknown';
    const key = `${o.table_number}_${timeKey}`;
    if (!verifiedHistoryMap[key]) verifiedHistoryMap[key] = [];
    verifiedHistoryMap[key].push(o);
  });
  
  const verifiedHistoryGroups = Object.entries(verifiedHistoryMap).map(([key, rows]) => {
    const tableNo = rows[0].table_number;
    const items = rows.flatMap(o => o.items || []);
    const totalAmount = rows.reduce((acc, o) => acc + (Number(o.total_amount) || 0), 0);
    const total_amount = Math.round((Number(totalAmount) + Number.EPSILON) * 100) / 100;
    const payment_method = rows[0]?.payment_method || 'cash';
    const payment_reference = rows.find(o => o.payment_reference)?.payment_reference || null;
    const receipt_url = rows.find(o => o.receipt_url)?.receipt_url || null;
    const collected_by_waiter = rows[0]?.collected_by_waiter || rows[0]?.waiter_name || null;
    const cashier_name = rows[0]?.cashier_name || null;
    const settled_at = rows[0]?.updated_at || rows[0]?.created_at;

    return {
      id: key,
      tableNo,
      items,
      total_amount,
      payment_method,
      payment_reference,
      receipt_url,
      collected_by_waiter,
      cashier_name,
      settled_at,
      roundCount: rows.length,
      orders: rows
    };
  }).sort((a, b) => new Date(b.settled_at || 0) - new Date(a.settled_at || 0));

  // ── Settled tab: shift metrics ──
  const PRIMARY_METHODS = ['cash', 'telebirr', 'cbe', 'bank'];

  // Current Shift vs All Day settled orders filter
  const currentShiftOrders = settledOrders.filter(o => {
    if (settledViewMode === 'all') return true;
    if (activeShift?.id && o.shift_id === activeShift.id) return true;
    if (activeShift?.opened_at) {
      const orderDate = o.updated_at || o.created_at;
      return orderDate && new Date(orderDate) >= new Date(activeShift.opened_at);
    }
    return true;
  });

  const shiftCashTotal = currentShiftOrders
    .filter(o => (o.payment_method || '').toLowerCase() === 'cash')
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const shiftTelebirrTotal = currentShiftOrders
    .filter(o => (o.payment_method || '').toLowerCase() === 'telebirr')
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const shiftCbeTotal = currentShiftOrders
    .filter(o => {
      const m = (o.payment_method || '').toLowerCase();
      return m === 'cbe' || m === 'cbe birr' || m === 'bank';
    })
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const customTenderOrders = currentShiftOrders.filter(o => {
    const m = (o.payment_method || '').toLowerCase();
    return !PRIMARY_METHODS.includes(m) && m !== 'cbe birr';
  });

  const customTenderBreakdown = customTenderOrders.reduce((acc, o) => {
    const method = o.payment_method || 'Other';
    acc[method] = (acc[method] || 0) + (parseFloat(o.total_amount) || 0);
    return acc;
  }, {});

  const shiftCustomTotal = customTenderOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);
  const shiftTotal = shiftCashTotal + shiftTelebirrTotal + shiftCbeTotal + shiftCustomTotal;

  // Expected Cash Drawer Balance: Starting Cash Float + Cash Sales
  const shiftStartingFloat = Number(activeShift?.starting_cash || 0);
  const shiftExpectedCash = shiftStartingFloat + shiftCashTotal;

  // Backward compatibility alias variables for existing views
  const shiftCash = shiftCashTotal;
  const shiftTelebirr = shiftTelebirrTotal;
  const shiftBank = shiftCbeTotal;

  const getEmptyState = (message, Icon) => (
    <div className="flex flex-col items-center justify-center py-20 text-text-muted">
      <Icon className="w-12 h-12 mb-4 opacity-20" />
      <p className="font-bold">{message}</p>
    </div>
  );

  if (!staff) {
    return <StaffPinAuth onAuthenticated={(staff) => setStaff(staff)} requiredRole="cashier" />;
  }

  return (
    <div className={layoutMode === 'desktop' && !embedded ? 'min-h-screen bg-slate-100 flex flex-col font-sans' : `min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-24 ${embedded ? 'bg-transparent min-h-0 pb-6' : ''}`}>
      {layoutMode === 'desktop' && !embedded ? (
        <CashierDesktopView
          restaurant={restaurant}
          staff={staff}
          lang={lang}
          setLang={setLang}
          soundEnabled={soundEnabled}
          toggleSound={toggleSound}
          autoPrint={autoPrint}
          toggleAutoPrint={toggleAutoPrint}
          activeShift={activeShift}
          onOpenShift={() => setShowOpenShiftModal(true)}
          onEndShift={() => setShowEndShiftModal(true)}
          onShowShiftSummary={() => setShowShiftModal(true)}
          onLock={() => { sessionStorage.removeItem('current_cashier_staff'); setStaff(null); }}
          onSwitchLayout={toggleLayoutMode}
          directTableNumber={directTableNumber}
          setDirectTableNumber={setDirectTableNumber}
          tableGroups={tableGroups}
          verifyTableGroups={verifyTableGroups}
          settledOrders={settledOrders}
          currentShiftOrders={currentShiftOrders}
          verifiedHistoryGroups={verifiedHistoryGroups}
          shiftTotal={shiftTotal}
          shiftCashTotal={shiftCashTotal}
          shiftTelebirrTotal={shiftTelebirrTotal}
          shiftCbeTotal={shiftCbeTotal}
          customTenderBreakdown={customTenderBreakdown}
          shiftStartingFloat={shiftStartingFloat}
          shiftExpectedCash={shiftExpectedCash}
          settledViewMode={settledViewMode}
          setSettledViewMode={setSettledViewMode}
          onSettleTable={handleSettleTable}
          onVerifyTable={handleVerifyTable}
          onPrintReceipt={handlePrint}
          onPrintZReport={handlePrintZReport}
          onVoidOrder={handleVoidOrderClick}
          onClearHistory={() => setShowClearConfirmModal(true)}
          lastClosedShift={lastClosedShift}
          requireCashierProof={requireCashierProof}
          cashierProofFile={cashierProofFile}
          setCashierProofFile={setCashierProofFile}
          cashierProofRef={cashierProofRef}
          setCashierProofRef={setCashierProofRef}
        />
      ) : (
        <>
      {!embedded && (
        <header className="h-12 px-3 border-b border-slate-200 bg-white flex justify-between items-center shrink-0 sticky top-0 z-30 shadow-xs">
          {/* Left: Compact orange icon + Staff: {activeStaff?.name} */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 bg-brand-primary rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs">
              <Calculator className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold truncate text-slate-800">
              Staff: {staff?.name || 'Cashier'}
            </span>
          </div>

          {/* Right: Flex gap-1.5 */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 1. Desktop Switcher: Compact icon button (🖥️) */}
            <button
              type="button"
              onClick={() => toggleLayoutMode('desktop')}
              className="p-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
              title="Switch to Desktop View"
            >
              <span>🖥️</span>
            </button>

            {/* 2. Shift Pill: 🟢 {shiftFloat} Br */}
            <button
              type="button"
              onClick={() => activeShift ? setShowEndShiftModal(true) : setShowOpenShiftModal(true)}
              className="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg font-bold text-slate-800 transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
              title={activeShift ? (lang === 'am' ? 'ፈረቃ ዝጋ' : 'Active shift · Click to end') : (lang === 'am' ? 'ፈረቃ ክፈት' : 'Open Shift')}
            >
              <span>{activeShift ? '🟢' : '🔴'}</span>
              <span>{activeShift?.starting_cash || 0} Br</span>
            </button>

            {/* 3. Dropdown Menu (☰) */}
            <div className="relative" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(prev => !prev)}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition flex items-center justify-center shadow-2xs cursor-pointer active:scale-95"
                title="Options Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              {mobileMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-50 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100">
                  {/* Auto-Print */}
                  <button
                    type="button"
                    onClick={() => { toggleAutoPrint(); setMobileMenuOpen(false); }}
                    className="w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-2 hover:bg-slate-50 transition text-slate-700 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-500" />
                    <span className="flex-1">{lang === 'am' ? 'ራስ-ሰር ደረሰኝ' : 'Auto-Print'}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-black uppercase ${autoPrint ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                      {autoPrint ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Sound */}
                  <button
                    type="button"
                    onClick={() => { toggleSound(); setMobileMenuOpen(false); }}
                    className="w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-2 hover:bg-slate-50 transition text-slate-700 cursor-pointer"
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                    <span className="flex-1">{lang === 'am' ? 'ድምጽ' : 'Sound'}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-black uppercase ${soundEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                      {soundEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Language */}
                  <button
                    type="button"
                    onClick={() => { setLang(lang === 'en' ? 'am' : 'en'); setMobileMenuOpen(false); }}
                    className="w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-2 hover:bg-slate-50 transition text-slate-700 cursor-pointer"
                  >
                    <span className="w-4 text-center text-xs font-black">🌐</span>
                    <span className="flex-1">{lang === 'am' ? 'ቋንቋ (Language)' : 'Language'}</span>
                    <span className="text-[11px] font-black px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded-md">
                      {lang === 'en' ? 'አማ' : 'EN'}
                    </span>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  {/* Lock */}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      sessionStorage.removeItem('current_cashier_staff');
                      setStaff(null);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-2 hover:bg-rose-50 transition text-rose-600 cursor-pointer"
                  >
                    <Lock className="w-4 h-4 text-rose-500" />
                    <span>{lang === 'am' ? 'ቆልፍ' : 'Lock Terminal'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {embedded && (
        <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs mb-4 flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
                activeTab === 'orders' ? 'bg-orange-600 text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>{lang === 'am' ? 'ትዕዛዞች' : 'Pending Bills'}</span>
              {unpaidOrders.length > 0 && (
                <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black">
                  {unpaidOrders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('verify')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
                activeTab === 'verify' ? 'bg-amber-500 text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{lang === 'am' ? 'አረጋግጥ' : 'Approve Receipts'}</span>
              {verifyOrders.length > 0 && (
                <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black">
                  {verifyOrders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('direct')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
                activeTab === 'direct' ? 'bg-orange-600 text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>{lang === 'am' ? 'ቀጥታ' : 'Walk-in / Direct POS'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settled')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
                activeTab === 'settled' ? 'bg-orange-600 text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span>{lang === 'am' ? 'የተከፈሉ' : 'Settled Orders'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeShift ? (
              <button
                type="button"
                onClick={() => setShowEndShiftModal(true)}
                className="px-2.5 py-2 bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 rounded-xl font-bold text-xs transition shadow-2xs flex items-center gap-1.5"
                title={lang === 'am' ? 'የፈረቃ ክፍለ ጊዜ ጨርስ' : 'Active shift · Click to end shift'}
              >
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                <span>{lang === 'am' ? 'ፈረቃ' : 'Shift'}</span>
                <span className="font-extrabold text-amber-800">({activeShift.starting_cash || 0} Br)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowOpenShiftModal(true)}
                className="px-2.5 py-2 bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-xl font-bold text-xs transition shadow-2xs flex items-center gap-1"
                title={lang === 'am' ? 'ፈረቃ ክፈት' : 'Open new cashier shift'}
              >
                <div className="w-2 h-2 rounded-full bg-rose-500"></div>
                <span>{lang === 'am' ? 'ፈረቃ ክፈት' : 'Open Shift'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute notification sounds" : "Enable notification sounds"}
              className="p-2 border border-gray-200 hover:bg-gray-100 rounded-xl transition-colors flex items-center justify-center"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600"/>
              ) : (
                <VolumeX className="w-4 h-4 text-gray-400"/>
              )}
            </button>
            <button
              type="button"
              onClick={toggleAutoPrint}
              className={`px-3 py-2 border rounded-xl font-extrabold text-xs transition shadow-2xs flex items-center gap-1.5 shrink-0 ${
                autoPrint 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                  : 'bg-gray-50 text-gray-500 border-gray-200'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{autoPrint ? 'Auto-Print: ON' : 'Auto-Print: OFF'}</span>
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto">
        {/* ── ORDERS TAB: grouped by table ── */}
        {activeTab === 'orders' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            <div className="relative flex items-center">
              <Search className="w-5 h-5 absolute left-4 text-gray-400" />
              <input 
                type="text"
                placeholder={lang === 'am' ? 'በጠረጴዛ ወይም በክፍያ ቁጥር ፈልግ...' : 'Search Table # or Order ID...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 bg-white border border-border-tint rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-primary shadow-sm text-text-dark text-sm font-bold"
              />
            </div>

            {tableGroups.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ያልተከፈለ ሂሳብ የለም' : 'No unpaid orders found', Receipt) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tableGroups.map(group => (
                  <div key={group.tableNo} className={`bg-white p-5 rounded-[24px] shadow-sm border flex flex-col ${group.payment_status === 'rejected' ? 'border-red-400 shadow-[0_4px_20px_rgba(239,68,68,0.15)] ring-1 ring-red-200' : group.payment_status === 'requested' ? 'border-amber-300 shadow-[0_4px_20px_rgba(245,158,11,0.15)]' : 'border-border-tint'}`}>
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {group.tableNo}</h3>
                        {group.roundCount > 1 && (
                          <span className="bg-brand-primary/10 text-brand-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {group.roundCount} {lang === 'am' ? 'ዙር' : 'Rounds'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-text-muted font-bold">
                        {group.payment_status === 'rejected' && (
                          <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-lg text-xs font-bold uppercase animate-pulse">{lang === 'am' ? 'ውድቅ የተደረገ' : 'Rejected'}</span>
                        )}
                        {group.payment_status === 'requested' && (
                          <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-lg text-xs uppercase animate-pulse">{lang === 'am' ? 'የተጠየቀ' : 'Requested'}</span>
                        )}
                        <Clock className="w-4 h-4 ml-1" />
                        {timeAgo(group.latestAt, lang)}
                      </div>
                    </div>

                    <div className="space-y-3 mb-4 max-h-48 overflow-y-auto pr-1">
                      {group.orders.map((order) => (
                        <div key={order.id} className="border-b border-gray-100 pb-2 mb-2 last:border-0 last:pb-0 last:mb-0">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-bold text-gray-500 font-mono bg-gray-100 px-1.5 py-0.5 rounded">{formatOrderRef(order.id)}</span>
                          </div>
                          {order.items?.map((item, idx) => (
                            <div key={idx} className="flex justify-between text-sm mb-1">
                              <span className="text-text-muted"><span className="font-bold text-text-dark mr-1">{item.quantity}x</span>{item.name}</span>
                              <span className="font-bold text-text-dark">{(Number(item.price) * item.quantity).toFixed(0)} Br</span>
                            </div>
                          ))}
                          <div className="flex justify-end mt-1">
                            <button
                              onClick={() => handleVoidOrderClick(order.id)}
                              className="text-[10px] font-bold text-red-600 bg-red-50 hover:bg-red-100 px-2 py-1 rounded transition-colors"
                            >
                              {lang === 'am' ? 'ሰርዝ / መልስ' : 'Void / Refund'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-between items-center py-3 border-t border-border-tint mb-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}</span>
                        {group.tip_amount > 0 && (
                          <span className="text-[11px] font-semibold text-emerald-600">
                            ({lang === 'am' ? 'ጉርሻ ጨምሮ' : 'Includes Tip'}: +{group.tip_amount.toFixed(2)} Br)
                          </span>
                        )}
                      </div>
                      <span className="font-extrabold text-brand-primary text-xl">{group.total_amount.toFixed(2)} Br</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-auto">
                      <button onClick={() => handleSettleTable(group.tableNo, 'cash')} disabled={isSettling} className="py-3.5 bg-gray-900 text-white font-bold rounded-[16px] shadow-md hover:bg-black transition active:scale-95 text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                        {lang === 'am' ? 'ሙሉ ጥሬ ገንዘብ' : 'Full Cash'}
                      </button>
                      <button onClick={() => handleOpenPaySplit(group)} disabled={isSettling} className="py-3.5 bg-brand-primary text-white font-bold rounded-[16px] shadow-md hover:bg-orange-700 transition active:scale-95 text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        <Smartphone className="w-4 h-4" />
                        {lang === 'am' ? 'ክፍያ/Split' : 'Pay / Split'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── VERIFY TAB: Two-step verification pipeline ── */}
        {activeTab === 'verify' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            
            {/* Sub-tab pills */}
            <div className="flex bg-gray-100 p-1 rounded-xl max-w-sm mx-auto mb-6">
              <button
                onClick={() => setVerifySubTab('pending')}
                className={`flex-1 py-2.5 text-xs uppercase tracking-wider font-extrabold rounded-lg transition-all flex items-center justify-center gap-2 ${
                  verifySubTab === 'pending' ? 'bg-white shadow-sm text-amber-600' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {lang === 'am' ? 'ማረጋገጫ ይጠብቃል' : 'Pending'}
                {verifyTableGroups.length > 0 && <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-md text-[10px]">{verifyTableGroups.length}</span>}
              </button>
              <button
                onClick={() => setVerifySubTab('history')}
                className={`flex-1 py-2.5 text-xs uppercase tracking-wider font-extrabold rounded-lg transition-all flex items-center justify-center gap-2 ${
                  verifySubTab === 'history' ? 'bg-white shadow-sm text-green-600' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {lang === 'am' ? 'የተረጋገጡ' : 'Verified History'}
                {verifiedHistoryGroups.length > 0 && (
                  <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-md text-[10px]">
                    {verifiedHistoryGroups.length}
                  </span>
                )}
              </button>
            </div>

            {verifySubTab === 'pending' && (
              <>
                {verifyTableGroups.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ማረጋገጫ የለም' : 'No pending verifications', ShieldCheck) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {verifyTableGroups.map(group => {
                  let receiptPublicUrl = group.receipt_url;
                  if (receiptPublicUrl && !receiptPublicUrl.startsWith('http')) {
                    const { data } = supabase.storage.from('payment-receipts').getPublicUrl(receiptPublicUrl);
                    receiptPublicUrl = data?.publicUrl || null;
                  }

                  const isCash = group.payment_method === 'cash';

                  return (
                    <div key={group.tableNo} className="bg-white p-5 rounded-[24px] shadow-md border-2 border-amber-300 flex flex-col">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {group.tableNo}</h3>
                            {group.roundCount > 1 && (
                              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {group.roundCount} {lang === 'am' ? 'ዙር' : 'Rounds'}
                              </span>
                            )}
                          </div>
                          {group.collected_by_waiter ? (
                            <p className="text-xs text-amber-700 font-bold mt-1 bg-amber-50 px-2 py-0.5 rounded-md inline-block">
                              👤 {lang === 'am' ? 'የሰበሰበው አስተናጋጅ' : 'Collected by'}: <strong>{group.collected_by_waiter}</strong>
                            </p>
                          ) : (
                            <p className="text-xs text-emerald-700 font-bold mt-1 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">
                              📱 {lang === 'am' ? 'በደንበኛ የተከፈለ' : 'Customer Self-Pay'}
                            </p>
                          )}
                        </div>
                          {isCash ? (
                            <span className="text-[11px] font-bold text-green-800 bg-green-100 px-2.5 py-1 rounded-lg animate-pulse border border-green-200">
                              {lang === 'am' ? 'የጥሬ ገንዘብ ርክክብ' : 'CASH HANDOVER'}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg animate-pulse border border-amber-200">
                              {lang === 'am' ? 'ማረጋገጫ ይጠብቃል' : 'Pending Verification'}
                            </span>
                          )}
                      </div>

                      <div className="flex flex-col mb-3 bg-gray-50 p-3 rounded-2xl border border-gray-100">
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ክፍያ' : 'Total Amount'}:</span>
                          <span className="font-black text-brand-primary text-2xl">{(group.total_amount + group.tip_amount).toFixed(2)} Br</span>
                        </div>
                        {group.tip_amount > 0 && (
                          <div className="flex justify-between items-center text-xs font-bold text-gray-500 mt-1 pt-1 border-t border-gray-200/60">
                            <span>{lang === 'am' ? 'ቲፕ' : 'Tip Included'}:</span>
                            <span>{Number(group.tip_amount).toFixed(2)} Br</span>
                          </div>
                        )}
                      </div>

                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-500">{lang === 'am' ? 'የክፍያ ዓይነት' : 'Tender'}:</span>
                        <PaymentMethodBadge method={group.payment_method} />
                      </div>

                      {/* Cash Handoff Prompt */}
                      {isCash ? (
                        <div className="my-3 p-3.5 bg-green-50 border border-green-200 rounded-2xl flex items-start gap-2.5">
                          <span className="text-xl shrink-0">💵</span>
                          <div>
                            <h4 className="text-xs font-extrabold text-green-800 uppercase tracking-wider">
                              {lang === 'am' ? `ከ ${group.collected_by_waiter || 'አስተናጋጅ'} ጥሬ ገንዘብ ርክክብ` : `Physical Cash Handover from ${group.collected_by_waiter || 'Waiter'}`}
                            </h4>
                            <p className="text-[11px] text-green-700 font-medium mt-0.5">
                              {lang === 'am' ? 'እባክዎ ገንዘቡ በሳጥኑ መገባቱን አረጋግጠው ያፅድቁ።' : 'Confirm physical cash is received in drawer before verifying.'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        /* Digital Payment Reference & Receipt Screenshot */
                        <div className="my-2 space-y-2">
                          {group.payment_reference && (
                            <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-800">
                              <span>Ref: <strong>{group.payment_reference}</strong></span>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(group.payment_reference)}
                                className="flex items-center gap-1 text-[10px] font-bold text-brand-primary hover:underline ml-2"
                              >
                                {copiedRef === group.payment_reference ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedRef === group.payment_reference ? (lang === 'am' ? 'ተቀድቷል!' : 'Copied!') : (lang === 'am' ? 'ቅዳ' : 'Copy')}
                              </button>
                            </div>
                          )}

                          <div className="rounded-[16px] overflow-hidden border border-gray-200 bg-gray-50">
                            {receiptPublicUrl ? (
                              <div className="relative group cursor-pointer" onClick={() => setExpandedImage(receiptPublicUrl)}>
                                <img
                                  src={receiptPublicUrl}
                                  alt="Payment receipt"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  className="w-full object-cover max-h-48 group-hover:opacity-90 transition"
                                />
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition bg-black/30">
                                  <ZoomIn className="w-8 h-8 text-white drop-shadow" />
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 flex flex-col items-center text-gray-400">
                                <ImageIcon className="w-8 h-8 mb-1" />
                                <span className="text-[11px] font-bold text-text-muted">{lang === 'am' ? 'ቅጂ አልተያያዘም' : 'No receipt attached'}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2 mt-4 pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => handleVerifyTable(group.tableNo, false)}
                          className="py-3 px-3 bg-red-50 text-red-700 font-extrabold rounded-[16px] hover:bg-red-100 border border-red-200 transition active:scale-95 text-xs flex-1"
                        >
                          ❌ {lang === 'am' ? 'ውድቅ አድርግ' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(group.syntheticOrder)}
                          className="py-3 px-3 bg-gray-100 text-gray-700 hover:bg-gray-200 font-extrabold rounded-[16px] border border-gray-200 transition active:scale-95 text-xs flex items-center justify-center gap-1.5 shrink-0"
                          title={lang === 'am' ? 'ደረሰኝ አትም' : 'Print Receipt'}
                        >
                          <Printer className="w-4 h-4 text-gray-600" />
                          <span className="hidden sm:inline">{lang === 'am' ? 'ማተሚያ' : 'Print'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyTable(group.tableNo, true, group.syntheticOrder)}
                          className="py-3 px-3 bg-[#10B981] hover:bg-green-600 text-white font-extrabold rounded-[16px] shadow-md transition active:scale-95 text-xs flex-1 flex items-center justify-center gap-1"
                        >
                          <Check className="w-4 h-4" />
                          {isCash ? (lang === 'am' ? 'ገንዘብ መቀበሉን አረጋግጥ' : 'Confirm Cash Received') : (lang === 'am' ? 'አፅድቅ' : 'Verify & Pay')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </>
          )}

          {verifySubTab === 'history' && (
            <>
              {/* Top control bar with count and Clear button */}
              <div className="flex items-center justify-between px-1 mb-2">
                <span className="text-xs font-bold text-gray-500">
                  {lang === 'am' ? 'የተረጋገጡ ክፍያዎች' : 'Verified Settlements'}{' '}
                  {verifiedHistoryGroups.length > 0 && <span className="text-gray-400 font-semibold">({verifiedHistoryGroups.length})</span>}
                </span>
                <button
                  type="button"
                  onClick={() => setShowClearConfirmModal(true)}
                  disabled={verifiedHistoryGroups.length === 0}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-stone-300 bg-white text-stone-600 hover:bg-stone-50 hover:text-stone-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <span>{lang === 'am' ? 'አጽዳ' : 'Clear'}</span>
                </button>
              </div>

              {verifiedHistoryGroups.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም የተረጋገጠ ታሪክ የለም' : 'No verified history today', CheckSquare) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {verifiedHistoryGroups.map(group => {
                    let receiptPublicUrl = group.receipt_url;
                    if (receiptPublicUrl && !receiptPublicUrl.startsWith('http')) {
                      const { data } = supabase.storage.from('payment-receipts').getPublicUrl(receiptPublicUrl);
                      receiptPublicUrl = data?.publicUrl || null;
                    }

                    return (
                      <div key={group.id} className="bg-white p-5 rounded-[24px] shadow-sm border border-gray-200 flex flex-col opacity-90 hover:opacity-100 transition-opacity">
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-extrabold text-lg text-gray-800">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {group.tableNo}</h3>
                              {group.roundCount > 1 && (
                                <span className="bg-gray-100 text-gray-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  {group.roundCount} {lang === 'am' ? 'ዙር' : 'Rounds'}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col gap-1 mt-1">
                              {group.collected_by_waiter && (
                                <p className="text-[10px] text-gray-500 font-bold">
                                  👤 Waiter: <strong className="text-gray-700">{group.collected_by_waiter}</strong>
                                </p>
                              )}
                              {group.cashier_name && (
                                <p className="text-[10px] text-gray-500 font-bold">
                                  ✅ Cashier: <strong className="text-green-700">{group.cashier_name}</strong>
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-col items-end">
                            <span className="text-[10px] font-bold text-green-700 bg-green-100 px-2 py-1 rounded-lg border border-green-200 flex items-center gap-1 shadow-xs">
                              <CheckCircle className="w-3 h-3" /> VERIFIED
                            </span>
                            {group.settled_at && (
                              <span className="text-[10px] text-gray-400 font-bold mt-1 font-mono">
                                {new Date(group.settled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>

                        {(() => {
                          const totalAmount = Array.isArray(group.orders)
                            ? group.orders.reduce((acc, o) => acc + (Number(o.total_amount) || 0), 0)
                            : (Number(group.total_amount) || 0);
                          return (
                            <div className="flex items-baseline justify-between mb-3 bg-gray-50 p-3 rounded-2xl border border-gray-100">
                              <span className="text-xs font-bold text-gray-500">{lang === 'am' ? 'አጠቃላይ ክፍያ' : 'Total Amount'}:</span>
                              <span className="font-black text-gray-800 text-xl">{totalAmount.toFixed(2)} Br</span>
                            </div>
                          );
                        })()}

                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-bold text-gray-500">{lang === 'am' ? 'የክፍያ ዓይነት' : 'Tender'}:</span>
                          <PaymentMethodBadge method={group.payment_method} />
                        </div>

                        {!group.payment_method?.includes('cash') && (
                          <div className="my-2 space-y-2">
                            {group.payment_reference && (
                              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-[11px] font-mono text-gray-700">
                                <span>Ref: <strong>{group.payment_reference}</strong></span>
                              </div>
                            )}

                            {receiptPublicUrl && (
                              <div className="rounded-[16px] overflow-hidden border border-gray-200 bg-gray-50">
                                <div className="relative group cursor-pointer" onClick={() => setExpandedImage(receiptPublicUrl)}>
                                  <img
                                    src={receiptPublicUrl}
                                    alt="Payment receipt"
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                    className="w-full object-cover max-h-32 group-hover:opacity-90 transition"
                                  />
                                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition bg-black/30">
                                    <ZoomIn className="w-6 h-6 text-white drop-shadow" />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          </div>
        )}

        {/* ── SETTLED TAB: shift metrics + order list ── */}
        {activeTab === 'settled' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            {/* Shift Session Drawer & Reconciliation Banner */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-border-tint shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-white shadow-sm shrink-0 ${
                  activeShift ? 'bg-emerald-600' : 'bg-gray-400'
                }`}>
                  {activeShift ? <CheckCircle className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-gray-900">
                      {activeShift 
                        ? (lang === 'am' ? 'ንቁ ፈረቃ ክፍለ ጊዜ' : 'Active Shift Session') 
                        : (lang === 'am' ? 'ምንም ክፍት ፈረቃ የለም' : 'No Open Shift Session')}
                    </h3>
                    {activeShift && (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                        {lang === 'am' ? 'በርቷል' : 'OPEN'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 font-medium flex-wrap">
                    {activeShift ? (
                      <>
                        <span>{lang === 'am' ? 'የተጀመረበት' : 'Opened'}: <strong>{new Date(activeShift.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong></span>
                        <span>•</span>
                        <span>{lang === 'am' ? 'መነሻ ካዝና' : 'Starting Float'}: <strong>{shiftStartingFloat.toFixed(2)} Br</strong></span>
                        <span>•</span>
                        <span className="text-emerald-700 font-bold">{lang === 'am' ? 'የሚጠበቅ ጥሬ ገንዘብ' : 'Expected Drawer'}: <strong>{shiftExpectedCash.toFixed(2)} Br</strong></span>
                      </>
                    ) : (
                      <span>{lang === 'am' ? 'ክፍያዎችን ከፈረቃ ጋር ለማያያዝ እባክዎ ፈረቃ ይክፈቱ።' : 'Open a shift session to track cash drawer balance and bind settlements.'}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeShift ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowShiftModal(true)}
                      className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>{lang === 'am' ? 'ዝርዝር' : 'Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEndShiftModal(true)}
                      className="px-4 py-2 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-black transition shadow-sm flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{lang === 'am' ? 'ፈረቃ ዝጋ' : 'End Shift'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowOpenShiftModal(true)}
                    className="px-4 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl text-xs font-black transition shadow-sm flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'am' ? 'ፈረቃ ክፈት' : 'Open Shift'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Shift Revenue Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: lang === 'am' ? 'ጠቅላላ ሽያጭ' : 'Total Revenue', value: shiftTotal, color: 'text-brand-primary', bg: 'bg-brand-primary/5 border-brand-primary/20' },
                { label: lang === 'am' ? 'ጥሬ ገንዘብ' : 'Cash', value: shiftCashTotal, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
                { label: 'Telebirr', value: shiftTelebirrTotal, color: 'text-[#00B4D8]', bg: 'bg-[#00B4D8]/5 border-[#00B4D8]/20' },
                { label: lang === 'am' ? 'ባንክ / CBE' : 'CBE / Bank', value: shiftCbeTotal, color: 'text-[#6B21A8]', bg: 'bg-[#6B21A8]/5 border-[#6B21A8]/20' },
                ...Object.entries(customTenderBreakdown).map(([name, amount]) => ({
                  label: name,
                  value: amount,
                  color: 'text-blue-900',
                  bg: 'bg-blue-50 border-blue-200'
                }))
              ].map((m, i) => (
                <div key={i} className={`rounded-[18px] border p-4 ${m.bg}`}>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 mb-1 capitalize">{m.label}</p>
                  <p className={`text-xl font-black ${m.color}`}>{m.value.toFixed(2)} <span className="text-xs font-bold">Br</span></p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettledViewMode('shift')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settledViewMode === 'shift'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {lang === 'am' ? 'የአሁን ፈረቃ' : 'Active Shift'} ({currentShiftOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSettledViewMode('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settledViewMode === 'all'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {lang === 'am' ? 'የዛሬ በሙሉ' : 'Entire Day'} ({settledOrders.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {lastClosedShift && (
                  <button
                    type="button"
                    onClick={() => handlePrintZReport(lastClosedShift)}
                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    title="Reprint last closed shift Z-Report"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'am' ? 'የመጨረሻ ሪፖርት' : 'Last Z-Report'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowShiftModal(true)}
                  className="px-3 py-1.5 bg-brand-primary/10 text-brand-primary border border-brand-primary/20 rounded-xl text-xs font-bold hover:bg-brand-primary/20 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{lang === 'am' ? 'የክፍለ ጊዜ ዝርዝር' : 'Shift Summary'}</span>
                </button>
              </div>
            </div>

            {((settledViewMode === 'shift' ? currentShiftOrders : settledOrders).length === 0) ? getEmptyState(lang === 'am' ? 'ምንም ሽያጭ የለም' : 'No settled orders yet', CheckSquare) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(settledViewMode === 'shift' ? currentShiftOrders : settledOrders).map(order => (
                  <div key={order.id} className="bg-white p-5 rounded-[20px] shadow-sm border border-border-tint flex items-center justify-between hover:shadow-md transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-lg text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
                        {order.id && <span className="text-xs font-bold text-gray-500 font-mono bg-gray-100 px-1.5 py-0.5 rounded">{formatOrderRef(order.id)}</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-text-muted flex-wrap">
                        <span className="font-extrabold text-text-dark">{Number(order.total_amount || 0).toFixed(2)} Br</span>
                        <span>•</span>
                        <PaymentMethodBadge method={order.payment_method} />
                        <span>•</span>
                        <span className="font-medium">{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      {order.cashier_name && (
                        <p className="text-[10px] text-gray-400 font-bold mt-1">Cashier: {order.cashier_name}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-3">
                      <button
                        onClick={() => handleVoidOrderClick(order.id)}
                        className="w-12 h-12 bg-red-50 rounded-[14px] border border-red-200 flex items-center justify-center text-red-600 hover:bg-red-100 active:scale-95 transition shadow-sm shrink-0"
                        title={lang === 'am' ? 'ሰርዝ / መልስ' : 'Void / Refund'}
                      >
                        <X className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => handleReprintOrder(order)}
                        className="w-12 h-12 bg-gray-50 rounded-[14px] border border-border-tint flex items-center justify-center text-text-dark hover:bg-gray-100 active:scale-95 transition shadow-sm shrink-0"
                      >
                        <Printer className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'direct' && (
          <div className="p-0">
            <CashierDirectOrder
              restaurant={restaurant}
              cashierStaff={staff}
              lang={lang}
              autoPrint={autoPrint}
              activeShift={activeShift}
              onPrintReceipt={(order) => {
                setZReportToPrint(null);
                setReceiptOrder(order);
                setTimeout(() => window.print(), 120);
              }}
              onSettle={(order) => {
                // Only trigger print dialog if autoPrint toggle is explicitly ON
                if (autoPrint) {
                  setZReportToPrint(null);
                  setReceiptOrder(order);
                  setTimeout(() => window.print(), 120);
                }
              }}
            />
          </div>
        )}
      </main>

      {!embedded && (
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-border-tint pb-safe z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
          <div className="flex justify-around items-center p-2 w-full md:max-w-5xl lg:max-w-7xl mx-auto">
            <DockButton id="orders" icon={Calculator} label={lang==='am'?'ትዕዛዞች':'Orders'} active={activeTab === 'orders'} onClick={() => setActiveTab('orders')} badge={unpaidOrders.length} badgeColor="bg-brand-primary" />
            <DockButton id="verify" icon={ShieldCheck} label={lang==='am'?'አረጋግጥ':'Verify'} active={activeTab === 'verify'} onClick={() => setActiveTab('verify')} badge={verifyOrders.length} badgeColor="bg-amber-500" />
            <DockButton id="direct" icon={PlusCircle} label={lang==='am'?'ቀጥታ':'Direct'} active={activeTab === 'direct'} onClick={() => setActiveTab('direct')} />
            <DockButton id="settled" icon={CheckSquare} label={lang==='am'?'የተከፈሉ':'Settled'} active={activeTab === 'settled'} onClick={() => setActiveTab('settled')} />
          </div>
        </nav>
      )}

      {/* ── Digital Payment Method Picker ── */}
      {showDigitalModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4">
          <div className="bg-white w-full rounded-t-[32px] md:max-w-sm md:rounded-[32px] shadow-2xl overflow-hidden max-h-[90vh] md:max-h-[80vh]">
            <div className="p-6 border-b border-border-tint flex justify-between items-center bg-warm-background/50">
              <div>
                <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'የክፍያ ማስተናገጃ' : 'Table Settlement'}</h3>
                <p className="text-xs text-text-muted font-bold mt-0.5">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {showDigitalModal}</p>
              </div>
              <button onClick={() => setShowDigitalModal(null)} className="w-8 h-8 bg-white border border-border-tint rounded-full flex items-center justify-center hover:bg-gray-50 transition shadow-sm">
                <X className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            <div className="p-5 space-y-4 bg-white">
              <div className="space-y-3 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{lang === 'am' ? 'የሚከፈልበት መጠን (Amount)' : 'Amount to Pay (ETB)'}</label>
                  <input
                    type="number"
                    value={paymentAmountInput}
                    onChange={(e) => setPaymentAmountInput(e.target.value)}
                    placeholder="Full balance if empty"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-primary outline-none text-sm font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{lang === 'am' ? 'የማጣቀሻ ቁጥር (Reference)' : 'Reference #'}</label>
                  <input
                    type="text"
                    value={transactionReferenceInput}
                    onChange={(e) => setTransactionReferenceInput(e.target.value)}
                    placeholder="Optional transaction ID"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-primary outline-none text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{lang === 'am' ? 'ቲፕ (Tip)' : 'Tip Amount'}</label>
                  <div className="flex gap-2">
                    {[20, 50, 100].map(amt => (
                      <button key={amt} type="button" onClick={() => setSelectedTableTip(String(amt))} className={`px-3 py-2 rounded-lg text-xs font-bold transition ${selectedTableTip === String(amt) ? 'bg-brand-primary text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}>+{amt}</button>
                    ))}
                    <input
                      type="number"
                      value={selectedTableTip}
                      onChange={(e) => setSelectedTableTip(e.target.value)}
                      placeholder="Custom Tip"
                      className="flex-1 px-3 py-2 rounded-lg border border-gray-200 outline-none text-xs font-bold bg-white focus:border-brand-primary"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-3 mt-4">
              {[
                { method: 'cash',     label: 'Cash', abbr: 'Br', color: 'bg-green-600', hoverBorder: 'hover:border-green-600/30 hover:bg-green-600/5', chevronHover: 'group-hover:text-green-600' },
                { method: 'telebirr', label: 'Telebirr', abbr: 'TB', color: 'bg-[#00B4D8]', hoverBorder: 'hover:border-[#00B4D8]/30 hover:bg-[#00B4D8]/5', chevronHover: 'group-hover:text-[#00B4D8]' },
                { method: 'cbe',      label: 'CBE Birr', abbr: 'CBE', color: 'bg-[#6B21A8]', hoverBorder: 'hover:border-[#6B21A8]/30 hover:bg-[#6B21A8]/5', chevronHover: 'group-hover:text-[#6B21A8]' },
                { method: 'chapa',    label: 'Chapa Pay', abbr: 'CP', color: 'bg-[#10B981]', hoverBorder: 'hover:border-[#10B981]/30 hover:bg-[#10B981]/5', chevronHover: 'group-hover:text-[#10B981]' },
                { method: 'bank',     label: 'Bank Transfer', abbr: null, color: 'bg-gray-800', hoverBorder: 'hover:bg-gray-50', chevronHover: 'group-hover:text-gray-800' },
              ].map(({ method, label, abbr, color, hoverBorder, chevronHover }) => (
                <button key={method} onClick={() => handleSettleTable(showDigitalModal, method)} className={`w-full flex items-center justify-between p-4 rounded-[20px] border border-border-tint ${hoverBorder} transition group`}>
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 ${color} rounded-full text-white flex items-center justify-center font-bold text-sm shadow-sm`}>
                      {abbr ? abbr : <Landmark className="w-5 h-5" />}
                    </div>
                    <span className="font-bold text-text-dark">{label}</span>
                  </div>
                  <ChevronRight className={`w-5 h-5 text-gray-300 ${chevronHover}`} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    )}
        </>
      )}

      {/* ── Image Expand Modal ── */}
      {expandedImage && (
        <div className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-4" onClick={() => setExpandedImage(null)}>
          <button className="absolute top-4 right-4 w-10 h-10 bg-white/20 rounded-full flex items-center justify-center text-white hover:bg-white/30 transition">
            <X className="w-5 h-5" />
          </button>
          <img
            src={expandedImage}
            alt="Receipt full view"
            className="max-w-full max-h-full rounded-2xl shadow-2xl object-contain"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}

      {/* ── Hidden 80mm Thermal Receipt ── */}
      {receiptOrder && (
        <div className="print-area hidden print:block p-4 text-black bg-white font-mono text-xs w-[80mm]">
          {isReprint && (
            <div className="text-center font-bold text-lg border-b-2 border-black py-1 mb-2">
              *** DUPLICATE / REPRINT ***
            </div>
          )}
          <div className="text-center pb-2 border-b border-dashed border-black">
            <h2 className="text-base font-bold">{restaurant?.name || 'Restaurant'}</h2>
            {(restaurant?.tin_number || restaurant?.tax_id) && (
              <p>TIN/TAX ID: {restaurant?.tin_number || restaurant?.tax_id}</p>
            )}
            <p>Receipt {formatOrderRef(receiptOrder.id)}</p>
            <p>Table: T{receiptOrder.table_number} | Server: {receiptOrder.waiter_name || 'Counter'}</p>
            <p>{new Date(receiptOrder.created_at).toLocaleString()}</p>
          </div>
          <div className="py-2 border-b border-dashed border-black space-y-1">
            {receiptOrder.items?.map((it, idx) => (
              <div key={idx} className="flex justify-between">
                <span>{it.quantity}x {it.name}</span>
                <span>{(Number(it.price) * it.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 space-y-1">
            <div className="flex justify-between"><span>Subtotal:</span><span>{Number(receiptOrder.subtotal || 0).toFixed(2)}</span></div>
            {Number(receiptOrder.tax_amount) > 0 && (
              <div className="flex justify-between">
                <span>{receiptOrder.tax_mode === 'inclusive' ? 'Tax (Incl.):' : 'Tax:'}</span>
                <span>{Number(receiptOrder.tax_amount).toFixed(2)}</span>
              </div>
            )}
            {Number(receiptOrder.service_charge) > 0 && (
              <div className="flex justify-between"><span>Service:</span><span>{Number(receiptOrder.service_charge).toFixed(2)}</span></div>
            )}
            {Number(receiptOrder.tip_amount) > 0 && (
              <div className="flex justify-between"><span>Tip Amount:</span><span>{Number(receiptOrder.tip_amount).toFixed(2)} Br</span></div>
            )}
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-black">
              <span>TOTAL PAID:</span><span>{Number(receiptOrder.total_amount || 0).toFixed(2)} Br</span>
            </div>
            <div className="flex justify-between pt-1"><span>Payment:</span><span className="uppercase">{receiptOrder.payment_method}</span></div>
            {receiptOrder.payment_reference && (
              <div className="flex justify-between text-[10px]"><span>Ref:</span><span>{receiptOrder.payment_reference}</span></div>
            )}
            <div className="flex justify-between"><span>Cashier:</span><span>{receiptOrder.cashier_name || staff.name}</span></div>
          </div>
          <div className="text-center pt-4 text-[10px]">Thank you for your visit!</div>
        </div>
      )}

      {/* ── Hidden 80mm Thermal Z-Report ── */}
      {zReportToPrint && (
        <div className="print-area hidden print:block p-4 text-black bg-white font-mono text-xs w-[80mm]">
          <div className="text-center pb-2 border-b border-dashed border-black">
            <h2 className="text-base font-bold uppercase">{restaurant?.name || 'Restaurant'}</h2>
            <p className="font-extrabold text-sm mt-1">*** SHIFT Z-REPORT ***</p>
            <p className="text-[10px]">Session #{zReportToPrint.id?.slice(0, 8) || 'CURRENT'}</p>
            <p className="text-[10px]">{new Date().toLocaleString()}</p>
          </div>

          <div className="py-2 border-b border-dashed border-black space-y-1 text-xs">
            <div className="flex justify-between"><span>Cashier:</span><span className="font-bold">{zReportToPrint.cashier_name || staff.name}</span></div>
            <div className="flex justify-between"><span>Opened:</span><span>{new Date(zReportToPrint.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
            <div className="flex justify-between"><span>Closed:</span><span>{new Date(zReportToPrint.closed_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
          </div>

          {/* Tender breakdown */}
          <div className="py-2 border-b border-dashed border-black space-y-1 text-xs">
            <p className="font-bold text-[11px] mb-1">SALES BY TENDER:</p>
            <div className="flex justify-between"><span>Cash Sales:</span><span>{Number(zReportToPrint.tender_breakdown?.cash || (zReportToPrint === activeShift ? shiftCashTotal : 0)).toFixed(2)} Br</span></div>
            <div className="flex justify-between"><span>Telebirr:</span><span>{Number(zReportToPrint.tender_breakdown?.telebirr || (zReportToPrint === activeShift ? shiftTelebirrTotal : 0)).toFixed(2)} Br</span></div>
            <div className="flex justify-between"><span>CBE / Bank:</span><span>{Number(zReportToPrint.tender_breakdown?.cbe || (zReportToPrint === activeShift ? shiftCbeTotal : 0)).toFixed(2)} Br</span></div>
            {zReportToPrint.tender_breakdown && Object.entries(zReportToPrint.tender_breakdown).filter(([k]) => !['cash', 'telebirr', 'cbe'].includes(k)).map(([k, v]) => (
              <div key={k} className="flex justify-between capitalize"><span>{k}:</span><span>{Number(v).toFixed(2)} Br</span></div>
            ))}
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-black">
              <span>TOTAL SALES:</span><span>{Number(zReportToPrint.total_sales || (zReportToPrint === activeShift ? shiftTotal : 0)).toFixed(2)} Br</span>
            </div>
          </div>

          {/* Cash drawer reconciliation */}
          <div className="py-2 border-b border-dashed border-black space-y-1 text-xs">
            <p className="font-bold text-[11px] mb-1">DRAWER RECONCILIATION:</p>
            <div className="flex justify-between"><span>Starting Float:</span><span>{Number(zReportToPrint.starting_cash || 0).toFixed(2)} Br</span></div>
            <div className="flex justify-between"><span>+ Cash Collected:</span><span>{Number(zReportToPrint.tender_breakdown?.cash || (zReportToPrint === activeShift ? shiftCashTotal : 0)).toFixed(2)} Br</span></div>
            <div className="flex justify-between font-bold"><span>= Expected Cash:</span><span>{Number(zReportToPrint.expected_cash || (zReportToPrint === activeShift ? shiftExpectedCash : 0)).toFixed(2)} Br</span></div>
            <div className="flex justify-between font-bold"><span>Actual Counted:</span><span>{Number(zReportToPrint.counted_cash || 0).toFixed(2)} Br</span></div>
            <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-dashed border-black">
              <span>DISCREPANCY:</span>
              <span>
                {Number(zReportToPrint.cash_discrepancy || 0) === 0 
                  ? '0.00 Br (Balanced)' 
                  : `${Number(zReportToPrint.cash_discrepancy || 0) > 0 ? '+' : ''}${Number(zReportToPrint.cash_discrepancy || 0).toFixed(2)} Br (${Number(zReportToPrint.cash_discrepancy || 0) > 0 ? 'Over' : 'Short'})`}
              </span>
            </div>
          </div>

          {/* Signatures */}
          <div className="pt-6 pb-2 space-y-5 text-[10px]">
            <div className="border-b border-black pb-1">Cashier Signature: </div>
            <div className="border-b border-black pb-1">Manager Signature: </div>
            <div className="text-center pt-2 font-bold text-[10px]">*** END OF Z-REPORT ***</div>
          </div>
        </div>
      )}



      {/* ── Clear Verified History Confirmation Modal ── */}
      {showClearConfirmModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" 
          onClick={() => setShowClearConfirmModal(false)}
        >
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl animate-[slideUp_0.25s_ease-out]" onClick={e => e.stopPropagation()}>
            <div className="w-12 h-12 bg-stone-100 rounded-2xl flex items-center justify-center text-stone-600 mb-4 mx-auto">
              <Trash2 className="w-6 h-6 text-stone-600" />
            </div>
            
            <h3 className="text-lg font-black text-center text-gray-900 mb-2">
              {lang === 'am' ? 'የተረጋገጡ ታሪኮችን አጽዳ?' : 'Clear Verified History?'}
            </h3>
            
            <p className="text-xs text-gray-500 text-center leading-relaxed mb-6">
              {lang === 'am' 
                ? 'ይህ በካሸር ሰሌዳ ላይ ያሉትን የተረጋገጡ ካርዶች ያጸዳል። በመዝገብ ውስጥ የተቀመጡ የሂሳብ መረጃዎች አይነኩም።' 
                : 'This will dismiss the current verified history cards from your terminal display. Settled financial records in the ledger remain safe.'}
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-extrabold rounded-2xl text-xs uppercase tracking-wider transition-colors active:scale-95"
              >
                {lang === 'am' ? 'ሰርዝ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearHistory}
                className="flex-1 py-3 bg-stone-900 hover:bg-stone-800 text-white font-extrabold rounded-2xl text-xs uppercase tracking-wider transition-colors shadow-md active:scale-95"
              >
                {lang === 'am' ? 'አጽዳ' : 'Confirm Clear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Shift Summary Drawer Modal ── */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={() => setShowShiftModal(false)}>
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-xl font-extrabold text-text-dark">{lang === 'am' ? 'የክፍለ ጊዜ ማጠቃለያ' : 'Shift Summary'}</h3>
                {activeShift && (
                  <p className="text-xs text-gray-400 font-medium mt-0.5">
                    {lang === 'am' ? 'መነሻ ካዝና' : 'Opening Float'}: {shiftStartingFloat.toFixed(2)} Br • {lang === 'am' ? 'የሚጠበቅ ጥሬ ገንዘብ' : 'Expected Cash'}: {shiftExpectedCash.toFixed(2)} Br
                  </p>
                )}
              </div>
              <button onClick={() => setShowShiftModal(false)} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 mb-4 bg-gray-50 p-4 rounded-2xl border border-gray-100">
              {/* Primary Tenders */}
              <div className="flex justify-between py-1 text-xs">
                <span className="text-gray-600">Cash:</span>
                <span className="font-bold text-gray-900">{shiftCashTotal.toFixed(2)} Br</span>
              </div>
              <div className="flex justify-between py-1 text-xs">
                <span className="text-gray-600">Telebirr:</span>
                <span className="font-bold text-gray-900">{shiftTelebirrTotal.toFixed(2)} Br</span>
              </div>
              <div className="flex justify-between py-1 text-xs">
                <span className="text-gray-600">CBE / Bank:</span>
                <span className="font-bold text-gray-900">{shiftCbeTotal.toFixed(2)} Br</span>
              </div>

              {/* Dynamic Custom Tenders (Awash, BOA, Card, etc.) */}
              {Object.entries(customTenderBreakdown).map(([name, amount]) => (
                <div key={name} className="flex justify-between py-1 text-xs text-blue-900 bg-blue-50/50 px-2 rounded-lg">
                  <span className="capitalize">{name}:</span>
                  <span className="font-bold">{amount.toFixed(2)} Br</span>
                </div>
              ))}

              <div className="border-t border-gray-200 pt-2.5 mt-2 flex justify-between text-sm font-extrabold text-gray-900">
                <span>{lang === 'am' ? 'ጠቅላላ ሽያጭ' : 'Total Revenue'}:</span>
                <span className="text-brand-primary">{shiftTotal.toFixed(2)} Br</span>
              </div>
            </div>

            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={async () => {
                  const shiftDate = new Date().toLocaleDateString();
                  let text = `${restaurant?.name || 'RMS'} Z-Report | ${shiftDate}\n` +
                    `Total Sales: Br ${shiftTotal.toFixed(2)}\n` +
                    `Cash: Br ${shiftCashTotal.toFixed(2)}\n` +
                    `Telebirr: Br ${shiftTelebirrTotal.toFixed(2)}\n` +
                    `CBE: Br ${shiftCbeTotal.toFixed(2)}`;
                  if (Object.keys(customTenderBreakdown).length > 0) {
                    Object.entries(customTenderBreakdown).forEach(([name, amt]) => {
                      text += `\n${name}: Br ${Number(amt).toFixed(2)}`;
                    });
                  }

                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(text);
                    }
                  } catch (e) {}

                  const shareUrl = `https://t.me/share/url?text=${encodeURIComponent(text)}`;
                  window.open(shareUrl, '_blank');
                }}
                className="flex-1 py-3 bg-[#E5601F] hover:bg-orange-700 text-white font-bold rounded-xl transition text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
              >
                <span>📤</span>
                <span>{lang === 'am' ? 'ሪፖርት አጋራ' : 'Share (Telegram)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const previewData = {
                    ...activeShift,
                    tender_breakdown: { cash: shiftCashTotal, telebirr: shiftTelebirrTotal, cbe: shiftCbeTotal, ...customTenderBreakdown },
                    total_sales: shiftTotal,
                    expected_cash: shiftExpectedCash,
                    counted_cash: shiftExpectedCash,
                    cash_discrepancy: 0,
                    cashier_name: staff.name
                  };
                  handlePrintZReport(previewData);
                }}
                className="py-3 px-3.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl transition text-xs flex items-center justify-center gap-1.5 active:scale-95 border border-gray-200 cursor-pointer"
                title="Print thermal Z-Report preview"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'am' ? 'አትም' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const shiftDate = new Date().toLocaleDateString();
                  let text = `${restaurant?.name || 'RMS'} Z-Report | ${shiftDate}\n` +
                    `Total Sales: Br ${shiftTotal.toFixed(2)}\n` +
                    `Cash: Br ${shiftCashTotal.toFixed(2)}\n` +
                    `Telebirr: Br ${shiftTelebirrTotal.toFixed(2)}\n` +
                    `CBE: Br ${shiftCbeTotal.toFixed(2)}`;
                  if (Object.keys(customTenderBreakdown).length > 0) {
                    Object.entries(customTenderBreakdown).forEach(([name, amt]) => {
                      text += `\n${name}: Br ${Number(amt).toFixed(2)}`;
                    });
                  }
                  await copyToClipboard(text);
                  alert(lang === 'am' ? 'የፈረቃ ሪፖርት ተቀድቷል!' : 'Z-Report copied to clipboard!');
                }}
                className="py-3 px-3.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl transition text-xs flex items-center justify-center gap-1 active:scale-95 border border-gray-200 cursor-pointer"
                title="Copy Z-Report text"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>

            {activeShift && (
              <button
                type="button"
                onClick={() => {
                  setShowShiftModal(false);
                  setShowEndShiftModal(true);
                }}
                className="w-full mb-2 py-3 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl transition text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{lang === 'am' ? 'ፈረቃ ዝጋ እና ካዝና አረጋግጥ' : 'End Shift & Close Drawer'}</span>
              </button>
            )}

            <button onClick={() => setShowShiftModal(false)} className="w-full py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition text-xs cursor-pointer">
              {lang === 'am' ? 'ዝጋ' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {/* ── Open Shift Modal ── */}
      {showOpenShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[toastIn_0.2s_ease-out]">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center font-bold">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">{lang === 'am' ? 'አዲስ ፈረቃ ክፈት' : 'Open Cashier Shift'}</h3>
                  <p className="text-xs text-gray-500 font-medium">{lang === 'am' ? 'ሰራተኛ' : 'Cashier'}: {staff?.name}</p>
                </div>
              </div>
              <button 
                onClick={() => setShowOpenShiftModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {lang === 'am' ? 'መነሻ ጥሬ ገንዘብ (Starting Float)' : 'Opening Cash Float (Br)'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={startingFloatInput}
                    onChange={(e) => setStartingFloatInput(e.target.value)}
                    placeholder="500"
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-lg font-black text-gray-900 outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                  <span className="absolute right-4 top-3.5 text-xs font-bold text-gray-400">ETB</span>
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  {lang === 'am' ? 'በካዝና ውስጥ ያለ መነሻ ገንዘብ' : 'Base change available in drawer before any sales.'}
                </p>
              </div>

              {/* Quick float presets */}
              <div className="flex gap-2">
                {['0', '200', '500', '1000'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setStartingFloatInput(amt)}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      startingFloatInput === amt 
                        ? 'bg-brand-primary text-white border-brand-primary' 
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {amt} Br
                  </button>
                ))}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowOpenShiftModal(false)}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  {lang === 'am' ? 'ይቅር' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isOpeningShift}
                  onClick={() => handleOpenShift(startingFloatInput)}
                  className="flex-2 py-3 bg-brand-primary hover:bg-brand-primary/90 text-white font-black rounded-xl text-xs transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isOpeningShift ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  <span>{lang === 'am' ? 'ፈረቃ ጀምር' : 'Start Shift'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── End Shift Modal ── */}
      {showEndShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[toastIn_0.2s_ease-out]">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">{lang === 'am' ? 'ፈረቃ ዝጋ / ጨርስ' : 'End Cashier Shift'}</h3>
                  <p className="text-xs text-gray-500 font-medium">{staff?.name} · {restaurant?.name}</p>
                </div>
              </div>
              <button 
                onClick={() => { setShowEndShiftModal(false); setEndShiftError(''); }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {endShiftError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-bold text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{endShiftError}</span>
              </div>
            )}

            {/* Expected Drawer Breakdown Box */}
            <div className="space-y-2 mb-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>{lang === 'am' ? 'መነሻ ካዝና' : 'Opening Float'}:</span>
                <span className="font-bold text-gray-900">{shiftStartingFloat.toFixed(2)} Br</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>{lang === 'am' ? 'የጥሬ ገንዘብ ሽያጭ' : '+ Cash Sales'}:</span>
                <span className="font-bold text-emerald-700">+{shiftCashTotal.toFixed(2)} Br</span>
              </div>
              <div className="border-t border-gray-200 pt-2 flex justify-between font-black text-sm text-gray-900">
                <span>{lang === 'am' ? 'የሚጠበቅ ጥሬ ገንዘብ' : 'Expected Drawer Cash'}:</span>
                <span className="text-brand-primary">{shiftExpectedCash.toFixed(2)} Br</span>
              </div>
              <div className="text-[10px] text-gray-400 pt-1 flex justify-between">
                <span>{lang === 'am' ? 'ዲጂታል ሽያጭ (ቴሌብር/ባንክ)' : 'Digital Sales (TB/CBE)'}:</span>
                <span>{(shiftTotal - shiftCashTotal).toFixed(2)} Br</span>
              </div>
            </div>

            <div className="space-y-4">
              {/* Counted Cash Input */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {lang === 'am' ? 'የተቆጠረ ጥሬ ገንዘብ (Actual Counted Cash)' : 'Counted Cash in Drawer (Br)'} *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    autoFocus
                    value={countedCashInput}
                    onChange={(e) => setCountedCashInput(e.target.value)}
                    placeholder={shiftExpectedCash.toFixed(0)}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-lg font-black text-gray-900 outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                  <span className="absolute right-4 top-3.5 text-xs font-bold text-gray-400">ETB</span>
                </div>

                {/* Dynamic Discrepancy Indicator */}
                {countedCashInput !== '' && !isNaN(Number(countedCashInput)) && (
                  <div className={`mt-2 p-2.5 rounded-xl border text-xs font-extrabold flex justify-between items-center ${
                    Number(countedCashInput) - shiftExpectedCash === 0
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : Number(countedCashInput) - shiftExpectedCash > 0
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    <span>{lang === 'am' ? 'ልዩነት' : 'Discrepancy'}:</span>
                    <span>
                      {Number(countedCashInput) - shiftExpectedCash === 0
                        ? '0.00 Br · Balanced ✓'
                        : `${Number(countedCashInput) - shiftExpectedCash > 0 ? '+' : ''}${(Number(countedCashInput) - shiftExpectedCash).toFixed(2)} Br (${Number(countedCashInput) - shiftExpectedCash > 0 ? 'Surplus / Over' : 'Shortage / Deficit'})`}
                    </span>
                  </div>
                )}
              </div>

              {/* PIN Sign-off */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {lang === 'am' ? 'የገንዘብ ተቀባይ ሚስጥር ቁጥር (Cashier PIN)' : 'Sign-Off PIN'} *
                </label>
                <div className="relative">
                  <input
                    type="password"
                    maxLength={6}
                    value={signoffPinInput}
                    onChange={(e) => setSignoffPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-2xl text-base font-bold text-gray-900 tracking-widest outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                  <Key className="w-4 h-4 absolute right-4 top-3 text-gray-400" />
                </div>
              </div>

              {/* Optional Closing Notes */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {lang === 'am' ? 'የመዝጊያ ማስታወሻ (አማራጭ)' : 'Closing Notes (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={shiftClosingNotes}
                  onChange={(e) => setShiftClosingNotes(e.target.value)}
                  placeholder={lang === 'am' ? 'ምሳሌ፡ የጥሬ ገንዘብ ልዩነት ምክንያት ወይም መልእክት...' : 'e.g. Reason for cash variance, handover notes...'}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-900 outline-none focus:ring-2 focus:ring-brand-primary resize-none"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => { setShowEndShiftModal(false); setEndShiftError(''); }}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isClosingShift}
                  onClick={handleEndShift}
                  className="flex-2 py-3 bg-gray-900 hover:bg-black text-white font-black rounded-xl text-xs transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isClosingShift ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>{lang === 'am' ? 'ፈረቃ ዝጋ እና ሪፖርት አውጣ' : 'Confirm & Close Shift'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Post-Shift Z-Report Modal ── */}
      {lastClosedShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[toastIn_0.2s_ease-out]">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">{lang === 'am' ? 'ፈረቃ በተሳካ ሁኔታ ተዘግቷል' : 'Shift Successfully Closed'}</h3>
                  <p className="text-xs text-gray-500 font-medium">{lastClosedShift.cashier_name} · Z-Report</p>
                </div>
              </div>
              <button 
                onClick={() => setLastClosedShift(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 mb-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-600">Total Shift Sales:</span>
                <span className="font-extrabold text-brand-primary">{formatCurrency(lastClosedShift.total_sales)}</span>
              </div>

              {(shiftSummary || lastClosedShift) && (
                <div className="space-y-2 py-3 border-y border-stone-200 text-sm">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Starting Float:</span>
                    <span className="font-medium">{formatCurrency((shiftSummary || lastClosedShift).starting_cash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Cash Sales:</span>
                    <span className="font-medium">{formatCurrency((shiftSummary || lastClosedShift).cash_sales ?? (shiftSummary || lastClosedShift).total_sales)}</span>
                  </div>
                  {Number((shiftSummary || lastClosedShift).cash_tips || 0) > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Cash Tips Collected:</span>
                      <span className="font-medium">+{formatCurrency((shiftSummary || lastClosedShift).cash_tips)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold border-t pt-2">
                    <span>Total Drawer Target:</span>
                    <span>{formatCurrency((shiftSummary || lastClosedShift).expected_cash)}</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-1">
                <span className="text-gray-600">Counted Cash:</span>
                <span className="font-bold text-gray-900">{formatCurrency(lastClosedShift.counted_cash)}</span>
              </div>
              <div className="border-t border-gray-200 pt-1.5 flex justify-between font-black">
                <span>Discrepancy:</span>
                <span className={Number(lastClosedShift.cash_discrepancy || 0) === 0 ? 'text-emerald-700' : Number(lastClosedShift.cash_discrepancy || 0) > 0 ? 'text-blue-700' : 'text-rose-700'}>
                  {Number(lastClosedShift.cash_discrepancy || 0) === 0 ? '0.00 Br (Balanced)' : `${Number(lastClosedShift.cash_discrepancy || 0) > 0 ? '+' : ''}${formatCurrency(lastClosedShift.cash_discrepancy)}`}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handlePrintZReport(lastClosedShift)}
                className="w-full py-3 bg-brand-primary hover:bg-brand-primary/90 text-white font-black rounded-xl text-xs transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'am' ? 'የፈረቃ ደረሰኝ አትም (Z-Report)' : 'Print Thermal Z-Report'}</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const text = `${restaurant?.name || 'RMS'} Shift Z-Report\n` +
                      `Cashier: ${lastClosedShift.cashier_name}\n` +
                      `Sales: Br ${Number(lastClosedShift.total_sales || 0).toFixed(2)}\n` +
                      `Counted Cash: Br ${Number(lastClosedShift.counted_cash || 0).toFixed(2)}\n` +
                      `Discrepancy: Br ${Number(lastClosedShift.cash_discrepancy || 0).toFixed(2)}`;
                    const shareUrl = `https://t.me/share/url?text=${encodeURIComponent(text)}`;
                    window.open(shareUrl, '_blank');
                  }}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>📤</span>
                  <span>Telegram</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLastClosedShift(null);
                    setShowOpenShiftModal(true);
                  }}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'am' ? 'አዲስ ፈረቃ ክፈት' : 'Open Next Shift'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: fixed; left: 0; top: 0; width: 80mm; font-family: monospace; }
        }
      `}</style>
    </div>
  );
}



function DockButton({ icon: Icon, label, active, onClick, badge, badgeColor }) {
  return (
    <button onClick={onClick} className={`relative flex flex-col items-center justify-center w-20 h-14 transition ${active ? 'text-brand-primary' : 'text-gray-400 hover:text-gray-600'}`}>
      <Icon className={`w-6 h-6 mb-1 ${active ? 'fill-soft-accent text-brand-primary' : ''}`} />
      <span className="text-[10px] font-bold">{label}</span>
      {badge > 0 && (
        <span className={`absolute top-0 right-4 w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ${badgeColor}`}>
          {badge}
        </span>
      )}
    </button>
  );
}


function CashierDirectOrder({ restaurant, cashierStaff, lang, onSettle, autoPrint, onPrintReceipt, activeShift }) {
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [selectedCat, setSelectedCat] = useState('all');
  const [search, setSearch] = useState('');
  
  const [cart, setCart] = useState({});
  const [orderType, setOrderType] = useState('takeaway');
  const [tableNumber, setTableNumber] = useState('Counter');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastSettledOrder, setLastSettledOrder] = useState(null);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);

  // Auto-clear / restore table number when order type changes
  useEffect(() => {
    if (orderType === 'dine_in') {
      setTableNumber(prev => prev === 'Counter' ? '' : prev);
    } else {
      setTableNumber('Counter');
    }
  }, [orderType]);

  useEffect(() => {
    if (!restaurant?.id) return;
    const fetchMenu = async () => {
      const [{ data: cats }, { data: items }] = await Promise.all([
        supabase.from('categories').select('*').eq('restaurant_id', restaurant.id),
        supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_available', true)
      ]);
      if (cats) setCategories(cats);
      if (items) setMenuItems(items);
    };
    fetchMenu();
  }, [restaurant]);

  const updateQuantity = (item, delta) => {
    setCart(prev => {
      const current = prev[item.id] || { ...item, quantity: 0 };
      const nextQty = Math.max(0, current.quantity + delta);
      const updated = { ...prev };
      if (nextQty === 0) delete updated[item.id];
      else updated[item.id] = { ...current, quantity: nextQty };
      return updated;
    });
  };

  const removeItem = (itemId) => {
    setCart(prev => {
      const updated = { ...prev };
      delete updated[itemId];
      return updated;
    });
  };

  const cartList = Object.values(cart);
  const totalItemCount = cartList.reduce((sum, item) => sum + item.quantity, 0);

  const directBilling = calculateOrderTotals({
    items: cartList,
    restaurant
  });
  const subtotal = directBilling.subtotal;
  const serviceAmount = directBilling.serviceCharge;
  const taxAmount = directBilling.vat;
  const grandTotal = directBilling.grandTotal;
  const rawTaxRate = Math.round(directBilling.taxRate * 100);
  const rawServiceRate = Math.round(directBilling.serviceChargeRate * 100);
  const isServiceEnabled = directBilling.isServiceEnabled;
  const isTaxEnabled = directBilling.isTaxEnabled;
  const isInclusive = directBilling.taxMode === 'inclusive';

  const handleRecordOrder = async () => {
    if (!restaurant?.id) {
      alert(lang === 'am' ? 'የሬስቶራንት መረጃ አልተገኘም' : 'Restaurant information missing');
      return false;
    }
    if (cartList.length === 0) {
      alert(lang === 'am' ? 'ቢያንስ አንድ ምግብ ይምረጡ' : 'Please add at least one menu item.');
      return false;
    }

    if (orderType === 'dine_in' && !tableNumber.trim()) {
      alert(lang === 'am' ? 'እባክዎ የጠረጴዛ ቁጥር ያስገቡ' : 'Please enter a Table Number for Dine-In.');
      return false;
    }

    setSubmitting(true);

    try {
      let receiptUrl = null;
      if (receiptFile && paymentStatus === 'paid') {
        try {
          const fileExt = receiptFile.name.split('.').pop();
          const fileName = `direct-${Date.now()}.${fileExt}`;
          const { data: uploadData } = await supabase.storage.from('payment-receipts').upload(fileName, receiptFile);
          if (uploadData) {
            const { data: publicData } = supabase.storage.from('payment-receipts').getPublicUrl(fileName);
            receiptUrl = publicData?.publicUrl || uploadData.path;
          }
        } catch (uploadErr) {
          console.error('Receipt upload failed:', uploadErr);
        }
      }

      const finalTableNo = orderType === 'takeaway' ? 'Counter' : (tableNumber.trim() || 'Counter');

      const payload = {
        restaurant_id: restaurant.id,
        table_number: finalTableNo,
        status: 'pending', // Always send to kitchen KDS
        payment_status: paymentStatus, // 'paid' or 'unpaid'
        payment_method: paymentStatus === 'paid' ? (paymentMethod || 'cash').trim().toLowerCase() : null,
        payment_reference: paymentStatus === 'paid' && paymentReference.trim() ? paymentReference.trim() : null,
        receipt_url: receiptUrl,
        order_type: orderType,
        waiter_name: cashierStaff?.name ? `Cashier (${cashierStaff.name})` : 'Direct Cashier',
        cashier_name: paymentStatus === 'paid' ? (cashierStaff?.name || 'Cashier') : null,
        shift_id: paymentStatus === 'paid' ? (activeShift?.id || null) : null,
        notes: notes.trim() || null,
        subtotal: directBilling.subtotal,
        tax_amount: directBilling.vat,
        service_charge: directBilling.serviceCharge,
        total_amount: directBilling.grandTotal,
        total: directBilling.grandTotal,
        tax_mode: directBilling.taxMode,
        items: cartList.map(i => ({ 
          id: i.id, 
          name: i.name_en || i.name_am, 
          price: i.price, 
          quantity: i.quantity 
        }))
      };

      const { data: insertedOrder, error } = await supabase.from('orders').insert(payload).select('*').single();

      if (error) {
        alert(`Failed to save order: ${error.message}`);
        return false;
      } else {
        if (paymentStatus === 'paid') {
          setLastSettledOrder(insertedOrder);
          if (onSettle && insertedOrder) {
            onSettle(insertedOrder);
          }
          if (!autoPrint) {
            alert(lang === 'am' ? 'ክፍያው ተመዝግቧል፤ ወደ ማእድ ቤት ተልኳል!' : 'Payment recorded & order sent to kitchen!');
          }
        } else {
          setLastSettledOrder(null);
          alert(lang === 'am' ? 'ትዕዛዙ ወደ ማእድ ቤት ተልኳል (ያልተከፈለ)!' : 'Order sent to kitchen (Open Tab)!');
        }
        setCart({});
        setNotes('');
        setPaymentReference('');
        setReceiptFile(null);
        setReceiptPreview(null);
        setTableNumber(orderType === 'dine_in' ? '' : 'Counter');
        return true;
      }
    } catch (err) {
      console.error('Direct order submission error:', err);
      alert('Error submitting order: ' + err.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const filteredItems = menuItems.filter(item => {
    const matchesCat = selectedCat === 'all' || item.category_id === selectedCat;
    const q = search.toLowerCase();
    const nameMatch = (item.name_en?.toLowerCase() || '').includes(q) || (item.name_am?.toLowerCase() || '').includes(q);
    return matchesCat && nameMatch;
  });

  return (
    <div className="flex flex-col min-h-[calc(100vh-120px)] relative font-sans">
      {/* ── Search & Categories Filter Bar ── */}
      <div className="bg-white p-3 border-b border-border-tint space-y-2.5 shrink-0">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-gray-400" />
          <input
            type="text"
            placeholder={lang === 'am' ? 'ፈልግ...' : 'Search food & drinks...'}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-primary"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto w-full scrollbar-hide [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              selectedCat === 'all' ? 'bg-brand-primary text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {lang === 'am' ? 'ሁሉም' : 'All'}
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCat === cat.id ? 'bg-brand-primary text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {lang === 'am' && cat.name_am ? cat.name_am : cat.name_en}
            </button>
          ))}
        </div>
      </div>

      {/* ── Menu Grid: Full scrollable area ── */}
      <div className="flex-1 overflow-y-auto p-3 pb-28">
        {/* Last Settled Order On-Demand Print Banner */}
        {lastSettledOrder && (
          <div className="mb-3 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl flex items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2 text-xs text-emerald-900 font-bold truncate">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">{lang === 'am' ? 'የመጨረሻ ትዕዛዝ' : 'Order Saved'} ({Number(lastSettledOrder.total_amount || 0).toFixed(2)} Br)</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onPrintReceipt ? onPrintReceipt(lastSettledOrder) : (onSettle && onSettle(lastSettledOrder))}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'am' ? 'ደረሰኝ አትም' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLastSettledOrder(null)}
                className="w-5 h-5 rounded-full hover:bg-emerald-200/50 flex items-center justify-center text-emerald-700 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {filteredItems.length === 0 ? (
          <div className="py-12 text-center text-gray-400 text-xs font-semibold">
            {lang === 'am' ? 'ምንም ምግብ አልተገኘም' : 'No menu items found'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {filteredItems.map(item => {
              const qty = cart[item.id]?.quantity || 0;
              const itemName = lang === 'am' && item.name_am ? item.name_am : item.name_en;
              return (
                <div key={item.id} className="bg-white p-3 rounded-2xl border border-border-tint shadow-2xs flex flex-col justify-between hover:border-orange-200 transition">
                  <div>
                    <h4 className="font-bold text-xs text-gray-900 line-clamp-1">{itemName}</h4>
                    <p className="font-extrabold text-xs text-brand-primary mt-1">{Number(item.price).toLocaleString()} Br</p>
                  </div>
                  <div className="mt-3 flex justify-between items-center">
                    <span className="text-[10px] font-bold text-gray-400">{qty > 0 ? `${qty} in cart` : ''}</span>
                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => updateQuantity(item, 1)}
                        className="w-7 h-7 bg-gray-100 hover:bg-brand-primary hover:text-white text-gray-700 rounded-lg flex items-center justify-center transition cursor-pointer active:scale-95"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-orange-50 px-1.5 py-0.5 rounded-lg border border-orange-200">
                        <button type="button" onClick={() => updateQuantity(item, -1)} className="text-brand-primary cursor-pointer active:scale-90"><Minus className="w-3 h-3" /></button>
                        <span className="text-xs font-black w-4 text-center">{qty}</span>
                        <button type="button" onClick={() => updateQuantity(item, 1)} className="text-brand-primary cursor-pointer active:scale-90"><Plus className="w-3 h-3" /></button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Sticky Floating Checkout Bar (when cart has items) ── */}
      {cartList.length > 0 && (
        <div
          onClick={() => setIsCartModalOpen(true)}
          className="fixed bottom-20 left-4 right-4 z-40 bg-slate-900 text-white rounded-xl p-3 flex justify-between items-center shadow-lg cursor-pointer active:scale-[0.99] transition"
        >
          <span>🛒 {totalItemCount} {lang === 'am' ? 'ምግቦች' : 'Items'} • {grandTotal.toFixed(2)} Br</span>
          <span className="font-bold text-orange-400">{lang === 'am' ? 'ክፈል' : 'Checkout'} ➔</span>
        </div>
      )}

      {/* ── Slide-up Cart Modal (isCartModalOpen) ── */}
      {isCartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white w-full rounded-t-[32px] sm:max-w-md sm:rounded-[32px] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-200">
            {/* 1. Modal Header */}
            <div className="p-4 border-b border-border-tint flex justify-between items-center bg-slate-50 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-base">🛒</span>
                <h3 className="font-extrabold text-base text-gray-900">{lang === 'am' ? 'ክፍያና ማጠቃለያ' : 'Checkout'}</h3>
                <span className="text-xs bg-orange-100 text-brand-primary px-2 py-0.5 rounded-full font-black">
                  {totalItemCount} {lang === 'am' ? 'ምግቦች' : 'Items'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsCartModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 hover:text-gray-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 overflow-y-auto space-y-3.5 pb-2">
              {/* 2. Cart Item List (with + / - / trash) */}
              <div className="p-4 pb-0 space-y-2 max-h-48 overflow-y-auto">
                {cartList.length === 0 ? (
                  <div className="py-6 text-center text-xs text-gray-400 font-medium">
                    {lang === 'am' ? 'ቅርጫቱ ባዶ ነው' : 'Cart is empty.'}
                  </div>
                ) : (
                  cartList.map(it => (
                    <div key={it.id} className="flex items-center justify-between py-1.5 border-b border-slate-50 last:border-none">
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="font-bold text-xs text-gray-900 truncate">{it.name_en || it.name_am}</p>
                        <p className="text-[11px] font-semibold text-brand-primary">{(it.price * it.quantity).toFixed(2)} Br</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 bg-slate-50 px-2 py-1 rounded-xl border border-slate-200">
                        <button
                          type="button"
                          onClick={() => removeItem(it.id)}
                          className="text-slate-400 hover:text-red-600 transition p-0.5 cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQuantity(it, -1)}
                          className="text-slate-600 hover:text-slate-900 transition p-0.5 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-black w-5 text-center text-slate-800">{it.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(it, 1)}
                          className="text-slate-600 hover:text-slate-900 transition p-0.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* 3. Compact Order Type selector */}
              <div className="px-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">{lang === 'am' ? 'የትዕዛዝ ዓይነት' : 'Order Type'}</span>
                  <div className="flex bg-slate-100 p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setOrderType('dine_in');
                        setTableNumber(prev => prev === 'Counter' ? '' : prev);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1 ${
                        orderType === 'dine_in'
                          ? 'bg-white shadow-xs text-brand-primary'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🍽️</span>
                      <span>{lang === 'am' ? 'እዚሁ' : 'Dine-In'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderType('takeaway');
                        setTableNumber('Counter');
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1 ${
                        orderType === 'takeaway'
                          ? 'bg-white shadow-xs text-brand-primary'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🛍️</span>
                      <span>{lang === 'am' ? 'ለመውሰድ' : 'Takeaway'}</span>
                    </button>
                  </div>
                </div>

                {orderType === 'dine_in' && (
                  <div className="flex items-center gap-2 bg-orange-50/70 p-2 rounded-xl border border-orange-200">
                    <span className="text-xs font-black text-slate-700 whitespace-nowrap">{lang === 'am' ? 'ጠረጴዛ #:' : 'Table #:'}</span>
                    <input
                      type="text"
                      value={tableNumber}
                      onChange={e => setTableNumber(e.target.value)}
                      placeholder={lang === 'am' ? 'ምሳሌ: 4' : 'e.g. 4'}
                      className="flex-1 px-2.5 py-1 bg-white border border-orange-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                )}
              </div>

              {/* 4. Subtotal / VAT / Total breakdown */}
              <div className="px-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                    <span className="font-bold text-slate-700">{subtotal.toFixed(2)} Br</span>
                  </div>
                  {isServiceEnabled && serviceAmount > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>{lang === 'am' ? 'አገልግሎት' : 'Service'} ({rawServiceRate}%)</span>
                      <span className="font-bold text-slate-700">+{serviceAmount.toFixed(2)} Br</span>
                    </div>
                  )}
                  {isTaxEnabled && taxAmount > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>{lang === 'am' ? 'ታክስ / VAT' : 'VAT / Tax'} ({rawTaxRate}%{isInclusive ? ' Incl.' : ''})</span>
                      <span className="font-bold text-slate-700">{isInclusive ? '' : '+'}{taxAmount.toFixed(2)} Br</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-black text-slate-900 pt-1.5 border-t border-slate-200">
                    <span>{lang === 'am' ? 'ጠቅላላ' : 'Total Due'}</span>
                    <span className="text-brand-primary text-base">{grandTotal.toFixed(2)} Br</span>
                  </div>
                </div>
              </div>

              {/* 5. Compact Payment Method pills */}
              <div className="px-4 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  {lang === 'am' ? 'የክፍያ ዘዴ' : 'Payment Method'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'cash', label: 'Cash', icon: '💵' },
                    { id: 'telebirr', label: 'Telebirr', icon: '📱' },
                    { id: 'cbe', label: 'CBE', icon: '🏦' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentMethod === m.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Kitchen Notes */}
              <div className="px-4">
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder={lang === 'am' ? 'ለማእድ ቤት ማስታወሻ (አማራጭ)...' : 'Kitchen note / instruction (optional)...'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-1 focus:ring-brand-primary"
                />
              </div>
            </div>

            {/* 6. Big orange Settle & Send to Kitchen button */}
            <div className="p-4 pt-2 border-t border-slate-100 bg-white shrink-0">
              <button
                type="button"
                disabled={submitting || cartList.length === 0}
                onClick={async () => {
                  const success = await handleRecordOrder();
                  if (success) {
                    setIsCartModalOpen(false);
                  }
                }}
                className="w-full py-3.5 bg-brand-primary hover:bg-orange-700 text-white font-black text-sm rounded-2xl shadow-md transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Utensils className="w-4 h-4" />
                    <span>{lang === 'am' ? `ክፈልና ላክ (${grandTotal.toFixed(2)} Br)` : `Settle & Send to Kitchen (${grandTotal.toFixed(2)} Br)`}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}