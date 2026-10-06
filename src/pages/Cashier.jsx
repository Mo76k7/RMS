import React, { useState, useEffect, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { 
  Calculator, ShieldCheck, Printer, Search, Clock, 
  Image as ImageIcon, X, ChevronRight, CheckSquare, 
  Landmark, Lock, Receipt, Smartphone, Check, 
  Plus, Minus, MessageSquare, PlusCircle, ZoomIn, Copy,
  Upload, Utensils, CheckCircle, Volume2, VolumeX
} from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';
import { copyTextToClipboard } from '../utils/clipboard';
import { timeAgo } from '../utils/time';
import { playAlertSound } from '../utils/audio';
import { getBusinessDayRange } from '../utils/businessDay';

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

export default function Cashier({ initialStaff = null, embedded = false }) {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [staff, setStaff] = useState(initialStaff);

  useEffect(() => {
    if (initialStaff) {
      setStaff(initialStaff);
    }
  }, [initialStaff]);
  
  const [activeTab, setActiveTab] = useState('orders');
  
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [verifyOrders, setVerifyOrders] = useState([]);
  const [settledOrders, setSettledOrders] = useState([]);
  
  const [searchQuery, setSearchQuery] = useState('');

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
  // showDigitalModal stores the table_number string (not order id) for table-wide settlement
  const [showDigitalModal, setShowDigitalModal] = useState(null);

  // Receipt printing
  const [receiptOrder, setReceiptOrder] = useState(null);

  // Verify tab: expanded image modal
  const [expandedImage, setExpandedImage] = useState(null);

  // Copy ref state
  const [copiedRef, setCopiedRef] = useState(null);

  // Auto-print preference state (persisted to localStorage)
  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem('cashier_auto_print') === 'true');
  const [showShiftModal, setShowShiftModal] = useState(false);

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

  useEffect(() => {
    if (!restaurant || !staff) return;

    const fetchOrders = async () => {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(300);
      
      if (data) {
        setUnpaidOrders(data.filter(o => o.payment_status === 'unpaid' || o.payment_status === 'requested'));
        setVerifyOrders(data.filter(o => o.payment_status === 'pending_verification' || o.payment_status === 'verifying'));
        
        const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
        const { startIso } = getBusinessDayRange(cutoff);
        setSettledOrders(data.filter(o => o.payment_status === 'paid' && new Date(o.created_at) >= new Date(startIso)));
      }
    };
    
    fetchOrders();

    const channelId = `cashier-orders-${restaurant.id}-${crypto.randomUUID()}`;
    const channel = supabase
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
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

  const handleSettleTable = async (tableNo, method) => {
    if (isSettling) return;
    setIsSettling(true);
    try {
      const finalPaymentMethod = (method || 'cash').trim().toLowerCase();
      const updatePayload = {
        status: 'completed',
        payment_status: 'paid',
        payment_method: finalPaymentMethod,
        cashier_name: staff.name,
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

    const targetOrders = unpaidOrders.filter(o => String(o.table_number) === String(tableNo));

    const { error } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('restaurant_id', restaurant.id)
      .eq('table_number', tableNo)
      .in('payment_status', ['unpaid', 'requested']);

    if (!error) {
      setUnpaidOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
      // Auto-print if enabled
      if (autoPrint && targetOrders.length > 0) {
        const sampleOrder = {
          id: targetOrders[0].id,
          table_number: tableNo,
          items: targetOrders.flatMap(o => o.items || []),
          subtotal: targetOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0),
          tax_amount: targetOrders.reduce((s, o) => s + Number(o.tax_amount || 0), 0),
          service_charge: targetOrders.reduce((s, o) => s + Number(o.service_charge || 0), 0),
          total_amount: targetOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0),
          payment_method: method,
          cashier_name: staff.name,
          created_at: targetOrders[0].created_at
        };
        handlePrint(sampleOrder);
      }
    }
    } catch (err) {
      console.error('Settlement error:', err);
    } finally {
      setIsSettling(false);
      setShowDigitalModal(null);
    }
  };

  // ── Verify tab: approve or reject ──
  const handleApproveReceipt = async (orderId) => {
    if (isSettling || !restaurant?.id) return;
    setIsSettling(true);
    try {
      const targetOrder = verifyOrders.find(o => o.id === orderId);
      const finalPaymentMethod = (targetOrder?.payment_method || 'cash').trim().toLowerCase();
      const { error } = await supabase
        .from('orders')
        .update({
          status: 'completed',
          payment_status: 'paid',
          payment_method: finalPaymentMethod,
          cashier_name: staff?.name || 'Cashier',
          settled_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);

      if (error) throw error;
      setVerifyOrders(prev => prev.filter(o => o.id !== orderId));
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
      const { error } = await supabase
        .from('orders')
        .update({
          payment_status: 'rejected',
          rejection_reason: reason || 'Receipt verification failed',
          updated_at: new Date().toISOString()
        })
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);

      if (error) throw error;
      setVerifyOrders(prev => prev.filter(o => o.id !== orderId));
    } catch (err) {
      console.error('Error rejecting receipt:', err);
      alert('Failed to reject receipt: ' + err.message);
    } finally {
      setIsSettling(false);
    }
  };

  const handleVerifyTable = async (tableNo, approved, sampleOrder = null) => {
    if (isSettling) return;

    let updatePayload = {};

    if (approved) {
      const finalPaymentMethod = (sampleOrder?.payment_method || 'cash').trim().toLowerCase();
      updatePayload = {
        status: 'completed',
        payment_status: 'paid',
        payment_method: finalPaymentMethod,
        cashier_name: staff?.name || 'Cashier',
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    } else {
      const reason = window.prompt(lang === 'am' ? "የክፍያ ውድቅ ማድረጊያ ምክንያት:" : "Reason for rejecting receipt (e.g., Invalid transaction ID, wrong amount):");
      if (reason === null) return; // User cancelled prompt

      updatePayload = {
        payment_status: 'rejected',
        rejection_reason: reason || 'Receipt verification failed',
        updated_at: new Date().toISOString()
      };
    }

    setIsSettling(true);

    try {
      const { error } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('restaurant_id', restaurant.id)
      .eq('table_number', tableNo)
      .in('payment_status', ['pending_verification', 'verifying', 'unpaid', 'requested']);

    if (!error) {
      setVerifyOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
      if (approved) {
        if (sampleOrder && autoPrint) {
          handlePrint(sampleOrder);
        }
      } else {
        alert(lang === 'am' ? `ክፍያ ውድቅ ተደርጓል (ጠረጴዛ ${tableNo})` : `Payment rejected for Table ${tableNo}`);
      }
    } else {
      alert(`Verification action failed: ${error.message}`);
    }
    } catch (err) {
      console.error('Verification error:', err);
    } finally {
      setIsSettling(false);
    }
  };

  // ── Print ──
  const handlePrint = (order) => {
    setReceiptOrder(order);
    setTimeout(() => window.print(), 120);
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
  const tableGroups = Object.entries(tableMap).map(([tableNo, rows]) => ({
    tableNo,
    orders: rows,
    items: rows.flatMap(o => o.items || []),
    subtotal: rows.reduce((s, o) => s + Number(o.subtotal || 0), 0),
    tax_amount: rows.reduce((s, o) => s + Number(o.tax_amount || 0), 0),
    service_charge: rows.reduce((s, o) => s + Number(o.service_charge || 0), 0),
    total_amount: rows.reduce((s, o) => s + Number(o.total_amount || 0), 0),
    payment_status: rows.some(o => o.payment_status === 'requested') ? 'requested' : 'unpaid',
    roundCount: rows.length,
    latestAt: rows[0]?.created_at,
  }));

  // Build consolidated verification table cards
  const verifyTableMap = {};
  verifyOrders.forEach(o => {
    const t = o.table_number;
    if (!verifyTableMap[t]) verifyTableMap[t] = [];
    verifyTableMap[t].push(o);
  });
  const verifyTableGroups = Object.entries(verifyTableMap).map(([tableNo, rows]) => {
    const items = rows.flatMap(o => o.items || []);
    const total_amount = rows.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const subtotal = rows.reduce((s, o) => s + Number(o.subtotal || 0), 0);
    const tax_amount = rows.reduce((s, o) => s + Number(o.tax_amount || 0), 0);
    const service_charge = rows.reduce((s, o) => s + Number(o.service_charge || 0), 0);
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
      total_amount,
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
      items,
      total_amount,
      payment_method,
      payment_reference,
      receipt_url,
      collected_by_waiter,
      syntheticOrder,
      latestAt: rows[0]?.created_at,
      roundCount: rows.length
    };
  });

  // ── Settled tab: shift metrics ──
  const PRIMARY_METHODS = ['cash', 'telebirr', 'cbe', 'bank'];

  const shiftCashTotal = settledOrders
    .filter(o => (o.payment_method || '').toLowerCase() === 'cash')
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const shiftTelebirrTotal = settledOrders
    .filter(o => (o.payment_method || '').toLowerCase() === 'telebirr')
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const shiftCbeTotal = settledOrders
    .filter(o => {
      const m = (o.payment_method || '').toLowerCase();
      return m === 'cbe' || m === 'cbe birr' || m === 'bank';
    })
    .reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

  const customTenderOrders = settledOrders.filter(o => {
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
    <div className={`min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-24 ${embedded ? 'bg-transparent min-h-0 pb-6' : ''}`}>
      {!embedded && (
        <header className="bg-white border-b border-border-tint sticky top-0 z-30 shadow-sm">
          <div className="p-4 flex items-center justify-between w-full md:max-w-5xl lg:max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-primary rounded-full flex items-center justify-center text-white shadow-sm">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-text-dark leading-tight">{lang === 'am' ? 'ገንዘብ ተቀባይ' : 'Cashier Terminal'}</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></div>
                <span className="text-xs font-bold text-text-muted">{lang === 'am' ? 'ሰራተኛ' : 'Staff'}: {staff.name}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            {/* Auto-print Quick Toggle */}
            <button
              type="button"
              onClick={toggleAutoPrint}
              className={`px-3 h-10 border rounded-xl font-bold text-xs transition shadow-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                autoPrint 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100' 
                  : 'bg-gray-50 text-gray-500 border-border-tint hover:bg-gray-100'
              }`}
              title={lang === 'am' ? 'ከክፍያ በኋላ ደረሰኝ በራሱ ይትመተም' : 'Auto-Print receipt after settlement'}
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">
                {autoPrint 
                  ? (lang === 'am' ? 'ራስ-ሰር ደረሰኝ: በርቷል' : 'Auto-Print: ON') 
                  : (lang === 'am' ? 'ራስ-ሰር ደረሰኝ: ጠፍቷል' : 'Auto-Print: OFF')}
              </span>
            </button>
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
            <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-3 h-10 bg-white border border-border-tint text-text-dark hover:bg-gray-50 rounded-xl font-bold text-sm transition shadow-sm flex items-center justify-center">
              {lang === 'en' ? 'አማ' : 'EN'}
            </button>
            <button onClick={() => setStaff(null)} className="w-10 h-10 bg-white border border-border-tint text-text-dark hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-xl transition shadow-sm flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </button>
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
                  <div key={group.tableNo} className={`bg-white p-5 rounded-[24px] shadow-sm border flex flex-col ${group.payment_status === 'requested' ? 'border-amber-300 shadow-[0_4px_20px_rgba(245,158,11,0.15)]' : 'border-border-tint'}`}>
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
                        {group.payment_status === 'requested' && (
                          <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-lg text-xs uppercase animate-pulse">{lang === 'am' ? 'የተጠየቀ' : 'Requested'}</span>
                        )}
                        <Clock className="w-4 h-4 ml-1" />
                        {timeAgo(group.latestAt, lang)}
                      </div>
                    </div>

                    <div className="space-y-1.5 mb-4 max-h-36 overflow-y-auto pr-1">
                      {group.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span className="text-text-muted"><span className="font-bold text-text-dark mr-1">{item.quantity}x</span>{item.name}</span>
                          <span className="font-bold text-text-dark">{(Number(item.price) * item.quantity).toFixed(0)} Br</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-between items-center py-3 border-t border-border-tint mb-4">
                      <span className="font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}</span>
                      <span className="font-extrabold text-brand-primary text-xl">{group.total_amount.toFixed(2)} Br</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-auto">
                      <button onClick={() => handleSettleTable(group.tableNo, 'cash')} disabled={isSettling} className="py-3.5 bg-gray-900 text-white font-bold rounded-[16px] shadow-md hover:bg-black transition active:scale-95 text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                        {lang === 'am' ? 'በጥሬ ገንዘብ' : 'Settle Cash'}
                      </button>
                      <button onClick={() => setShowDigitalModal(group.tableNo)} disabled={isSettling} className="py-3.5 bg-brand-primary text-white font-bold rounded-[16px] shadow-md hover:bg-orange-700 transition active:scale-95 text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        <Smartphone className="w-4 h-4" />
                        {lang === 'am' ? 'ዲጂታል ክፍያ' : 'Digital'}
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
                          {group.collected_by_waiter && (
                            <p className="text-xs text-amber-700 font-bold mt-1 bg-amber-50 px-2 py-0.5 rounded-md inline-block">
                              👤 {lang === 'am' ? 'የሰበሰበው አስተናጋጅ' : 'Collected by'}: <strong>{group.collected_by_waiter}</strong>
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg animate-pulse border border-amber-200">
                          {lang === 'am' ? 'ማረጋገጫ ይጠብቃል' : 'Pending Verification'}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between mb-3 bg-gray-50 p-3 rounded-2xl border border-gray-100">
                        <span className="text-xs font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ክፍያ' : 'Total Amount'}:</span>
                        <span className="font-black text-brand-primary text-2xl">{group.total_amount.toFixed(2)} Br</span>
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
                              {lang === 'am' ? 'ለገንዘብ ተቀባይ ጥሬ ገንዘብ ተሰጥቷል' : 'Handed Cash to Cashier'}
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
                          {lang === 'am' ? 'አፅድቅ' : 'Verify & Pay'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── SETTLED TAB: shift metrics + order list ── */}
        {activeTab === 'settled' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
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

            <div className="flex justify-between items-center px-1">
              <h2 className="text-sm font-bold text-text-muted uppercase tracking-wider">{lang === 'am' ? 'የዛሬ ሽያጭ' : 'Today\'s Sales'} ({settledOrders.length})</h2>
              <button
                type="button"
                onClick={() => setShowShiftModal(true)}
                className="px-3 py-1.5 bg-brand-primary/10 text-brand-primary border border-brand-primary/20 rounded-xl text-xs font-bold hover:bg-brand-primary/20 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>{lang === 'am' ? 'የክፍለ ጊዜ ዝርዝር' : 'Shift Summary'}</span>
              </button>
            </div>

            {settledOrders.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ሽያጭ የለም' : 'No settled orders yet', CheckSquare) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {settledOrders.map(order => (
                  <div key={order.id} className="bg-white p-5 rounded-[20px] shadow-sm border border-border-tint flex items-center justify-between hover:shadow-md transition">
                    <div>
                      <h3 className="font-extrabold text-lg text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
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
                    <button
                      onClick={() => handlePrint(order)}
                      className="w-12 h-12 bg-gray-50 rounded-[14px] border border-border-tint flex items-center justify-center text-text-dark hover:bg-gray-100 active:scale-95 transition shadow-sm shrink-0 ml-3"
                    >
                      <Printer className="w-5 h-5" />
                    </button>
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
              onPrintReceipt={(order) => {
                setReceiptOrder(order);
                setTimeout(() => window.print(), 120);
              }}
              onSettle={(order) => {
                // Only trigger print dialog if autoPrint toggle is explicitly ON
                if (autoPrint) {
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
                <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ዲጂታል ክፍያ' : 'Digital Settlement'}</h3>
                <p className="text-xs text-text-muted font-bold mt-0.5">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {showDigitalModal}</p>
              </div>
              <button onClick={() => setShowDigitalModal(null)} className="w-8 h-8 bg-white border border-border-tint rounded-full flex items-center justify-center hover:bg-gray-50 transition shadow-sm">
                <X className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 bg-white">
              {[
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
          <div className="text-center pb-2 border-b border-dashed border-black">
            <h2 className="text-base font-bold">{restaurant?.name || 'Restaurant'}</h2>
            <p>Receipt #{receiptOrder.id.toString().slice(0, 6)}</p>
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
              <div className="flex justify-between"><span>Tax:</span><span>{Number(receiptOrder.tax_amount).toFixed(2)}</span></div>
            )}
            {Number(receiptOrder.service_charge) > 0 && (
              <div className="flex justify-between"><span>Service:</span><span>{Number(receiptOrder.service_charge).toFixed(2)}</span></div>
            )}
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-black">
              <span>TOTAL:</span><span>{Number(receiptOrder.total_amount || 0).toFixed(2)} Br</span>
            </div>
            <div className="flex justify-between pt-1"><span>Payment:</span><span className="uppercase">{receiptOrder.payment_method}</span></div>
            <div className="flex justify-between"><span>Cashier:</span><span>{receiptOrder.cashier_name || staff.name}</span></div>
          </div>
          <div className="text-center pt-4 text-[10px]">Thank you for your visit!</div>
        </div>
      )}

      {/* ── Shift Summary Drawer Modal ── */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[4px] animate-[toastIn_0.25s_ease-out]" onClick={() => setShowShiftModal(false)}>
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-extrabold text-text-dark">{lang === 'am' ? 'የክፍለ ጊዜ ማጠቃለያ' : 'Shift Summary'}</h3>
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
                <span>{lang === 'am' ? 'ጠቅላላ ገቢ' : 'Total Revenue'}:</span>
                <span className="text-brand-primary">{shiftTotal.toFixed(2)} Br</span>
              </div>
            </div>

            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={async () => {
                  const shiftDate = new Date().toLocaleDateString();
                  let text = `${restaurant?.name || 'DineMaster'} Z-Report | ${shiftDate}\n` +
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
                className="flex-1 py-3 bg-[#E5601F] hover:bg-orange-700 text-white font-bold rounded-xl transition text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
              >
                <span>📤</span>
                <span>{lang === 'am' ? 'ሪፖርት አጋራ (Telegram)' : 'Share Summary'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const shiftDate = new Date().toLocaleDateString();
                  let text = `${restaurant?.name || 'DineMaster'} Z-Report | ${shiftDate}\n` +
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
                className="py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl transition text-xs flex items-center justify-center gap-1 active:scale-95 border border-gray-200"
                title="Copy Z-Report text"
              >
                <Copy className="w-4 h-4" />
                <span>{lang === 'am' ? 'ቅዳ' : 'Copy'}</span>
              </button>
            </div>

            <button onClick={() => setShowShiftModal(false)} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition text-xs">
              {lang === 'am' ? 'ዝጋ' : 'Close'}
            </button>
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


function CashierDirectOrder({ restaurant, cashierStaff, lang, onSettle, autoPrint, onPrintReceipt }) {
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

  const cartList = Object.values(cart);
  const subtotal = cartList.reduce((sum, item) => sum + (Number(item.price) * item.quantity), 0);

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
  let grandTotal = subtotal;

  if (isServiceEnabled) {
    serviceAmount = subtotal * serviceRateDecimal;
    grandTotal += serviceAmount;
  }

  if (isTaxEnabled) {
    if (isInclusive) {
      taxAmount = subtotal - (subtotal / (1 + taxRateDecimal));
    } else {
      taxAmount = subtotal * taxRateDecimal;
      grandTotal += taxAmount;
    }
  }

  const handleRecordOrder = async () => {
    if (cartList.length === 0) {
      alert(lang === 'am' ? 'ቢያንስ አንድ ምግብ ይምረጡ' : 'Please add at least one menu item.');
      return;
    }

    if (orderType === 'dine_in' && !tableNumber.trim()) {
      alert(lang === 'am' ? 'እባክዎ የጠረጴዛ ቁጥር ያስገቡ' : 'Please enter a Table Number for Dine-In.');
      return;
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
        notes: notes.trim() || null,
        subtotal: subtotal,
        tax_amount: taxAmount,
        service_charge: serviceAmount,
        total_amount: grandTotal,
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
      }
    } catch (err) {
      console.error('Direct order submission error:', err);
      alert('Error submitting order: ' + err.message);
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
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 max-w-7xl mx-auto p-4 font-sans pb-24">
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-white p-4 rounded-2xl border border-border-tint shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-gray-400" />
            <input
              type="text"
              placeholder={lang === 'am' ? 'ፈልግ...' : 'Search food & drinks...'}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto w-full sm:w-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                selectedCat === 'all' ? 'bg-brand-primary text-white shadow-sm' : 'bg-gray-50 text-gray-600 border border-gray-200'
              }`}
            >
              {lang === 'am' ? 'ሁሉም' : 'All'}
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  selectedCat === cat.id ? 'bg-brand-primary text-white shadow-sm' : 'bg-gray-50 text-gray-600 border border-gray-200'
                }`}
              >
                {lang === 'am' && cat.name_am ? cat.name_am : cat.name_en}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredItems.map(item => {
            const qty = cart[item.id]?.quantity || 0;
            const itemName = lang === 'am' && item.name_am ? item.name_am : item.name_en;
            return (
              <div key={item.id} className="bg-white p-3.5 rounded-2xl border border-border-tint shadow-sm flex flex-col justify-between hover:border-orange-200 transition">
                <div>
                  <h4 className="font-bold text-xs text-gray-900 line-clamp-1">{itemName}</h4>
                  <p className="font-extrabold text-xs text-brand-primary mt-1">{item.price} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</p>
                </div>
                <div className="mt-4 flex justify-between items-center">
                  <span className="text-[10px] font-bold text-gray-400">{qty > 0 ? `${qty} in cart` : ''}</span>
                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => updateQuantity(item, 1)}
                      className="w-7 h-7 bg-gray-100 hover:bg-brand-primary hover:text-white text-gray-700 rounded-lg flex items-center justify-center transition"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-orange-50 px-1.5 py-0.5 rounded-lg border border-orange-200">
                      <button type="button" onClick={() => updateQuantity(item, -1)} className="text-brand-primary"><Minus className="w-3 h-3" /></button>
                      <span className="text-xs font-black w-4 text-center">{qty}</span>
                      <button type="button" onClick={() => updateQuantity(item, 1)} className="text-brand-primary"><Plus className="w-3 h-3" /></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white p-5 rounded-3xl border border-border-tint shadow-sm space-y-4 h-fit sticky top-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h3 className="font-extrabold text-sm text-gray-900">{lang === 'am' ? 'ቀጥታ ካሽየር ግቤት' : 'Direct Cashier POS'}</h3>
          <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-lg font-bold">{lang === 'am' ? 'ፈጣን ትዕዛዝ' : 'Quick Order'}</span>
        </div>

        {/* Last Settled Order On-Demand Print Action */}
        {lastSettledOrder && (
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-emerald-900 font-bold">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <span>{lang === 'am' ? 'የመጨረሻ ትዕዛዝ' : 'Order Saved'}</span>
                <span className="text-emerald-700 font-semibold ml-1">({Number(lastSettledOrder.total_amount || 0).toFixed(2)} Br)</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPrintReceipt ? onPrintReceipt(lastSettledOrder) : (onSettle && onSettle(lastSettledOrder))}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'am' ? 'ደረሰኝ አትም' : 'Print Receipt'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLastSettledOrder(null)}
                className="w-6 h-6 rounded-full hover:bg-emerald-200/50 flex items-center justify-center text-emerald-700 text-xs font-bold"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* 1. Order Type Toggles */}
        <div>
          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1.5">
            {lang === 'am' ? 'የትዕዛዝ ዓይነት' : 'Order Type'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setOrderType('takeaway');
                setTableNumber('Counter');
              }}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition active:scale-98 ${
                orderType === 'takeaway'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <span>🛍️</span>
              <span>{lang === 'am' ? 'ለመውሰድ / ቆጣሪ' : 'Takeaway / Counter'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderType('dine_in');
                setTableNumber('');
              }}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition active:scale-98 ${
                orderType === 'dine_in'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <span>🍽️</span>
              <span>{lang === 'am' ? 'እዚሁ መመገብ' : 'Dine-In'}</span>
            </button>
          </div>
          {orderType === 'dine_in' && (
            <div className="mt-2.5">
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                {lang === 'am' ? 'የጠረጴዛ ቁጥር' : 'Table Number'}
              </label>
              <input
                type="text"
                value={tableNumber}
                onChange={e => setTableNumber(e.target.value)}
                placeholder={lang === 'am' ? 'ምሳሌ: 4 ወይም T-4' : 'e.g. 4 or Table 1'}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-brand-primary"
              />
            </div>
          )}
        </div>

        {/* 2. Big Payment Status Segmented Buttons */}
        <div>
          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1.5">
            {lang === 'am' ? 'የክፍያ ሁኔታ' : 'Payment Status'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentStatus('paid')}
              className={`py-3 px-2 rounded-2xl font-black text-xs border-2 transition active:scale-98 flex flex-col items-center justify-center gap-0.5 ${
                paymentStatus === 'paid'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-600/30'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 stroke-[3]" />
                <span>{lang === 'am' ? 'ተከፍሏል' : 'PAID'}</span>
              </div>
              <span className={`text-[9px] font-semibold ${paymentStatus === 'paid' ? 'text-emerald-100' : 'text-gray-400'}`}>
                {lang === 'am' ? 'ቀጥታ ክፍያ' : 'Immediate Settlement'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentStatus('unpaid')}
              className={`py-3 px-2 rounded-2xl font-black text-xs border-2 transition active:scale-98 flex flex-col items-center justify-center gap-0.5 ${
                paymentStatus === 'unpaid'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm ring-2 ring-amber-500/30'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 stroke-[3]" />
                <span>{lang === 'am' ? 'ያልተከፈለ' : 'UNPAID'}</span>
              </div>
              <span className={`text-[9px] font-semibold ${paymentStatus === 'unpaid' ? 'text-amber-100' : 'text-gray-400'}`}>
                {lang === 'am' ? 'ክፍት ሂሳብ' : 'Open Tab'}
              </span>
            </button>
          </div>
        </div>

        {/* 3. Dynamic Payment Tender Section (Only when PAID) */}
        {paymentStatus === 'paid' ? (
          <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-200/70 space-y-3">
            <div>
              <label className="text-[10px] font-bold uppercase text-emerald-800 block mb-1.5">
                {lang === 'am' ? 'የክፍያ ዘዴ' : 'Tender / Payment Method'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'cash', label: lang === 'am' ? 'ጥሬ' : 'Cash', icon: '💵' },
                  { id: 'telebirr', label: 'Telebirr', icon: '📱' },
                  { id: 'cbe', label: 'CBE Birr', icon: '🏦' },
                  { id: 'other', label: lang === 'am' ? 'ሌላ' : 'Other', icon: '💳' },
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-extrabold border transition flex flex-col items-center justify-center gap-0.5 ${
                      paymentMethod === m.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <span>{m.icon}</span>
                    <span className="truncate w-full text-center">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {(paymentMethod === 'telebirr' || paymentMethod === 'cbe' || paymentMethod === 'other') && (
              <div className="space-y-2.5 pt-2 border-t border-emerald-200/60">
                <div>
                  <label className="text-[10px] font-bold uppercase text-emerald-800 block mb-1">
                    {lang === 'am' ? 'የግብይት ማጣቀሻ / FT ቁጥር (አስፈላጊ አይደለም)' : 'Transaction Ref / FT # (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={e => setPaymentReference(e.target.value)}
                    placeholder="e.g. FT260908849302"
                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500 uppercase placeholder:normal-case placeholder:font-normal"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-emerald-800 block mb-1">
                    {lang === 'am' ? 'የደረሰኝ ፎቶ (አስፈላጊ ከሆነ)' : 'Receipt Screenshot (Optional)'}
                  </label>
                  {receiptPreview ? (
                    <div className="relative inline-block mt-1">
                      <img src={receiptPreview} alt="Receipt preview" className="w-16 h-16 object-cover rounded-xl border border-emerald-300 shadow-xs" />
                      <button
                        type="button"
                        onClick={() => { setReceiptFile(null); setReceiptPreview(null); }}
                        className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-xs shadow-sm hover:bg-red-600"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-dashed border-emerald-300 rounded-xl text-xs font-bold text-emerald-700 cursor-pointer hover:bg-emerald-50/50 transition">
                      <Upload className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{lang === 'am' ? 'ፎቶ ምረጥ...' : 'Attach Receipt Image...'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => {
                          const f = e.target.files?.[0];
                          if (f) {
                            setReceiptFile(f);
                            setReceiptPreview(URL.createObjectURL(f));
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{lang === 'am' ? 'ይህ ትዕዛዝ ሳይከፈል ወደ ማእድ ቤት ይላካል፤ ክፍያው በኋላ ይፈጸማል።' : 'This order will be sent to the kitchen as an open tab and settled later.'}</span>
          </div>
        )}

        {/* Cart Item Summary */}
        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
          {cartList.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-400 font-medium">{lang === 'am' ? 'ባዶ ነው' : 'Cart is empty.'}</div>
          ) : (
            cartList.map(it => (
              <div key={it.id} className="flex justify-between items-center text-xs">
                <span className="font-medium text-gray-700">
                  <strong className="text-gray-900 mr-1">{it.quantity}x</strong> {it.name_en || it.name_am}
                </span>
                <span className="font-bold text-gray-900">{(it.price * it.quantity).toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
              </div>
            ))
          )}
        </div>

        {/* Kitchen Notes */}
        <div>
          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1 flex items-center gap-1">
            <MessageSquare className="w-3 h-3 text-brand-primary" />
            {lang === 'am' ? 'ለማእድ ቤት ማስታወሻ' : 'Kitchen Note / Instruction'}
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder={lang === 'am' ? 'ምሳሌ: በጣም ጥብስ, ለመውሰድ ሳጥን...' : 'e.g. Extra spicy, takeaway box...'}
            rows={2}
            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none resize-none"
          />
        </div>

        {/* Pricing Breakdown */}
        <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 space-y-1.5 text-xs">
          <div className="flex justify-between text-gray-500">
            <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
            <span className="font-bold">{subtotal.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
          </div>
          {isServiceEnabled && serviceAmount > 0 && (
            <div className="flex justify-between text-gray-500">
              <span>{lang === 'am' ? 'የአገልግሎት ክፍያ' : 'Service Charge'} ({rawServiceRate}%)</span>
              <span className="font-bold">+{serviceAmount.toFixed(2)}</span>
            </div>
          )}
          {isTaxEnabled && taxAmount > 0 && (
            <div className="flex justify-between text-gray-500">
              <span>{lang === 'am' ? 'ታክስ' : 'Tax / VAT'} ({rawTaxRate}%{isInclusive ? ' Incl.' : ''})</span>
              <span className="font-bold">{isInclusive ? '' : '+'}{taxAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-black text-gray-900 pt-2 border-t border-gray-200">
            <span>{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span>
            <span className="text-brand-primary">{grandTotal.toFixed(2)} {restaurant?.currency || (lang === 'am' ? 'ብር' : 'Br')}</span>
          </div>
        </div>

        {/* 4. Single Dynamic Action Button */}
        <div className="pt-1">
          {paymentStatus === 'unpaid' ? (
            <button
              type="button"
              disabled={submitting || cartList.length === 0}
              onClick={handleRecordOrder}
              className="w-full py-4 bg-orange-600 hover:bg-orange-700 text-white font-black text-sm rounded-2xl shadow-md transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Utensils className="w-4 h-4" />
              <span>{submitting ? (lang === 'am' ? 'በመላክ ላይ...' : 'Sending to Kitchen...') : (lang === 'am' ? 'ወደ ማእድ ቤት ላክ (ያልተከፈለ)' : 'Send to Kitchen (Open Tab)')}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || cartList.length === 0}
              onClick={handleRecordOrder}
              className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-2xl shadow-md transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{submitting ? (lang === 'am' ? 'በመመዝገብ ላይ...' : 'Recording Payment...') : (lang === 'am' ? 'ክፍያ መዝግብ እና ወደ ማእድ ቤት ላክ' : 'Record Payment & Send to Kitchen')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}