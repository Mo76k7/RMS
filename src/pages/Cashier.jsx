import React, { useState, useEffect } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { 
  Calculator, ShieldCheck, Printer, Search, Clock, 
  Image as ImageIcon, X, ChevronRight, CheckSquare, 
  Landmark, Lock, Receipt, Smartphone, Check, 
  Plus, Minus, MessageSquare, PlusCircle, ZoomIn, Copy
} from 'lucide-react';
import StaffPinAuth from '../components/StaffPinAuth';

function timeAgo(dateString, lang) {
  if (!dateString) return '';
  const diffMs = new Date() - new Date(dateString);
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return lang === 'am' ? 'አሁን' : 'just now';
  if (diffMins < 60) return lang === 'am' ? `${diffMins} ደቂቃ በፊት` : `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return lang === 'am' ? `${diffHrs} ሰዓት በፊት` : `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  return lang === 'am' ? `${diffDays} ቀን በፊት` : `${diffDays}d ago`;
}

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

export default function Cashier() {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [staff, setStaff] = useState(null);
  const [activeTab, setActiveTab] = useState('orders');
  
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [verifyOrders, setVerifyOrders] = useState([]);
  const [settledOrders, setSettledOrders] = useState([]);
  
  const [searchQuery, setSearchQuery] = useState('');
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

  const toggleAutoPrint = () => {
    setAutoPrint(prev => {
      const next = !prev;
      localStorage.setItem('cashier_auto_print', String(next));
      return next;
    });
  };

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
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
        
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        setSettledOrders(data.filter(o => o.payment_status === 'paid' && new Date(o.created_at) >= today));
      }
    };
    
    fetchOrders();

    const channelId = `cashier-orders-${restaurant.id}-${crypto.randomUUID()}`;
    const channel = supabase
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const rid = payload.new?.restaurant_id ?? payload.old?.restaurant_id;
        if (rid && String(rid) !== String(restaurant.id)) return;
        fetchOrders();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchOrders();
        }
      });

    return () => supabase.removeChannel(channel);
  }, [restaurant, staff]);

  if (!staff) {
    return <StaffPinAuth onAuthenticated={(staff) => setStaff(staff)} requiredRole="cashier" />;
  }

  // ── Table-wide settlement (clears all unpaid/requested rounds for a table) ──
  const handleSettleTable = async (tableNo, method) => {
    const updatePayload = {
      payment_status: 'paid',
      payment_method: method,
      cashier_name: staff.name,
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
    setShowDigitalModal(null);
  };

  // ── Verify tab: approve or reject ──
  const handleVerifyTable = async (tableNo, approved, sampleOrder = null) => {
    const updatePayload = approved
      ? {
          payment_status: 'paid',
          cashier_name: staff.name,
        }
      : {
          payment_status: 'unpaid',
          payment_method: null,
          payment_reference: null,
          receipt_url: null,
          collected_by_waiter: null
        };

    const { error } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('restaurant_id', restaurant.id)
      .eq('table_number', tableNo)
      .in('payment_status', ['pending_verification', 'verifying']);

    if (!error) {
      setVerifyOrders(prev => prev.filter(o => String(o.table_number) !== String(tableNo)));
      // Auto-print ONLY if autoPrint is enabled
      if (approved && sampleOrder && autoPrint) {
        handlePrint(sampleOrder);
      } else if (!approved) {
        alert(lang === 'am' ? `ክፍያ ውድቅ ተደርጓል (ጠረጴዛ ${tableNo})` : `Payment rejected for Table ${tableNo}`);
      }
    } else {
      alert(`Verification action failed: ${error.message}`);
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
  const shiftTotal = settledOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const shiftCash  = settledOrders.filter(o => o.payment_method === 'cash').reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const shiftTelebirr = settledOrders.filter(o => o.payment_method === 'telebirr').reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const shiftBank  = settledOrders.filter(o => o.payment_method === 'cbe' || o.payment_method === 'bank').reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const getEmptyState = (message, Icon) => (
    <div className="flex flex-col items-center justify-center py-20 text-text-muted">
      <Icon className="w-12 h-12 mb-4 opacity-20" />
      <p className="font-bold">{message}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-24">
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
          <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-3 h-10 bg-white border border-border-tint text-text-dark hover:bg-gray-50 rounded-xl font-bold text-sm transition shadow-sm flex items-center justify-center">
            {lang === 'en' ? 'አማ' : 'EN'}
          </button>
          <button onClick={() => setStaff(null)} className="w-10 h-10 bg-white border border-border-tint text-text-dark hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-xl transition shadow-sm flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </button>
        </div>
        </div>
      </header>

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
                      <button onClick={() => handleSettleTable(group.tableNo, 'cash')} className="py-3.5 bg-gray-900 text-white font-bold rounded-[16px] shadow-md hover:bg-black transition active:scale-95 text-sm">
                        {lang === 'am' ? 'በጥሬ ገንዘብ' : 'Settle Cash'}
                      </button>
                      <button onClick={() => setShowDigitalModal(group.tableNo)} className="py-3.5 bg-brand-primary text-white font-bold rounded-[16px] shadow-md hover:bg-orange-700 transition active:scale-95 text-sm flex items-center justify-center gap-2">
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
                { label: lang === 'am' ? 'ጥሬ ገንዘብ' : 'Cash', value: shiftCash, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
                { label: 'Telebirr', value: shiftTelebirr, color: 'text-[#00B4D8]', bg: 'bg-[#00B4D8]/5 border-[#00B4D8]/20' },
                { label: lang === 'am' ? 'ባንክ / CBE' : 'CBE / Bank', value: shiftBank, color: 'text-[#6B21A8]', bg: 'bg-[#6B21A8]/5 border-[#6B21A8]/20' },
              ].map((m, i) => (
                <div key={i} className={`rounded-[18px] border p-4 ${m.bg}`}>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 mb-1">{m.label}</p>
                  <p className={`text-xl font-black ${m.color}`}>{m.value.toFixed(2)} <span className="text-xs font-bold">Br</span></p>
                </div>
              ))}
            </div>

            <h2 className="text-sm font-bold text-text-muted uppercase tracking-wider px-1">{lang === 'am' ? 'የዛሬ ሽያጭ' : 'Today\'s Sales'} ({settledOrders.length})</h2>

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
              onSettle={(order) => {
                setReceiptOrder(order);
                setTimeout(() => window.print(), 150);
              }}
            />
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-border-tint pb-safe z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="flex justify-around items-center p-2 w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          <DockButton id="orders" icon={Calculator} label={lang==='am'?'ትዕዛዞች':'Orders'} active={activeTab === 'orders'} onClick={() => setActiveTab('orders')} badge={unpaidOrders.length} badgeColor="bg-brand-primary" />
          <DockButton id="verify" icon={ShieldCheck} label={lang==='am'?'አረጋግጥ':'Verify'} active={activeTab === 'verify'} onClick={() => setActiveTab('verify')} badge={verifyOrders.length} badgeColor="bg-amber-500" />
          <DockButton id="direct" icon={PlusCircle} label={lang==='am'?'ቀጥታ':'Direct'} active={activeTab === 'direct'} onClick={() => setActiveTab('direct')} />
          <DockButton id="settled" icon={CheckSquare} label={lang==='am'?'የተከፈሉ':'Settled'} active={activeTab === 'settled'} onClick={() => setActiveTab('settled')} />
        </div>
      </nav>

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


function CashierDirectOrder({ restaurant, cashierStaff, lang, onSettle }) {
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [selectedCat, setSelectedCat] = useState('all');
  const [search, setSearch] = useState('');
  
  const [cart, setCart] = useState({});
  const [orderType, setOrderType] = useState('takeaway');
  const [tableNumber, setTableNumber] = useState('Counter');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Auto-clear / restore table number when order type changes
  useEffect(() => {
    if (orderType === 'dine_in') {
      // Clear "Counter" so cashier can type a table number immediately
      setTableNumber(prev => prev === 'Counter' ? '' : prev);
    } else {
      // Restore sensible default when switching away from dine_in
      setTableNumber(prev => prev.trim() === '' ? 'Counter' : prev);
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
  
  const isTaxEnabled = Boolean(restaurant?.enable_tax);
  const taxRate = isTaxEnabled ? (parseFloat(restaurant?.tax_rate) || 0) : 0;
  const serviceRate = parseFloat(restaurant?.service_charge) || 0;

  const taxAmount = (subtotal * taxRate) / 100;
  const serviceAmount = (subtotal * serviceRate) / 100;
  const grandTotal = subtotal + taxAmount + serviceAmount;

  const handleRecordOrder = async (sendToKitchen = false) => {
    if (cartList.length === 0) {
      alert(lang === 'am' ? 'ቢያንስ አንድ ምግብ ይምረጡ' : 'Please add at least one menu item.');
      return;
    }
    setSubmitting(true);

    const payload = {
      restaurant_id: restaurant.id,
      table_number: tableNumber.trim() || 'Counter',
      status: sendToKitchen ? 'pending' : 'served',
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      order_type: orderType,
      waiter_name: cashierStaff?.name ? `Cashier (${cashierStaff.name})` : 'Direct Cashier',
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

    const { data: insertedRows, error } = await supabase.from('orders').insert(payload).select('*').single();
    setSubmitting(false);

    if (error) {
      alert(`Failed to save manual order: ${error.message}`);
    } else {
      // Trigger thermal receipt print for Record & Settle (non-kitchen) orders
      if (!sendToKitchen && insertedRows && onSettle) {
        onSettle(insertedRows);
      } else {
        alert(lang === 'am' ? 'ትዕዛዙ ተመዝግቧል!' : 'Order successfully recorded!');
      }
      setCart({});
      setNotes('');
      setTableNumber(orderType === 'dine_in' ? '' : 'Counter');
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
                  <p className="font-extrabold text-xs text-brand-primary mt-1">{item.price} {restaurant?.currency || 'Br'}</p>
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
          <h3 className="font-extrabold text-sm text-gray-900">{lang === 'am' ? 'ቀጥታ ካሽየር ግቤት' : 'Direct Cashier Entry'}</h3>
          <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-lg font-bold">{lang === 'am' ? 'በእጅ መዝገብ' : 'Manual Record'}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">{lang === 'am' ? 'የትዕዛዝ ዓይነት' : 'Order Type'}</label>
            <select value={orderType} onChange={e => setOrderType(e.target.value)} className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none">
              <option value="takeaway">{lang === 'am' ? 'ለመውሰድ' : 'Takeaway'}</option>
              <option value="dine_in">{lang === 'am' ? 'እዚሁ' : 'Dine-in'}</option>
              <option value="manual_cashier">{lang === 'am' ? 'ቆጣሪ' : 'Counter / Walk-in'}</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">{lang === 'am' ? 'ጠረጴዛ / ማጣቀሻ' : 'Table / Ref #'}</label>
            <input type="text" value={tableNumber} onChange={e => setTableNumber(e.target.value)} placeholder="Counter / T1" className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none" />
          </div>
        </div>

        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {cartList.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-400 font-medium">{lang === 'am' ? 'ባዶ ነው' : 'Cart is empty.'}</div>
          ) : (
            cartList.map(it => (
              <div key={it.id} className="flex justify-between items-center text-xs">
                <span className="font-medium text-gray-700">
                  <strong className="text-gray-900 mr-1">{it.quantity}x</strong> {it.name_en || it.name_am}
                </span>
                <span className="font-bold text-gray-900">{(it.price * it.quantity).toFixed(2)} {restaurant?.currency || 'Br'}</span>
              </div>
            ))
          )}
        </div>

        <div>
          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1 flex items-center gap-1">
            <MessageSquare className="w-3 h-3 text-brand-primary" />
            {lang === 'am' ? 'ለማእድ ቤት ማስታወሻ' : 'Kitchen Note / Customer Instruction'}
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder={lang === 'am' ? 'ምሳሌ: በጣም ጥብስ, ለመውሰድ ሳጥን...' : 'e.g. Extra spicy, takeaway box...'}
            rows={2}
            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">{lang === 'am' ? 'የክፍያ ዘዴ' : 'Payment Method'}</label>
            <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none">
              <option value="cash">{lang === 'am' ? 'ጥሬ ገንዘብ' : 'Cash'}</option>
              <option value="telebirr">Telebirr</option>
              <option value="cbebirr">CBE Birr</option>
              <option value="chapa">Chapa</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">{lang === 'am' ? 'የክፍያ ሁኔታ' : 'Payment Status'}</label>
            <select value={paymentStatus} onChange={e => setPaymentStatus(e.target.value)} className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none">
              <option value="paid">{lang === 'am' ? 'ተከፍሏል' : 'Paid (Settled)'}</option>
              <option value="unpaid">{lang === 'am' ? 'ያልተከፈለ' : 'Unpaid'}</option>
            </select>
          </div>
        </div>

        <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 space-y-1.5 text-xs">
          <div className="flex justify-between text-gray-500">
            <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
            <span className="font-bold">{subtotal.toFixed(2)} {restaurant?.currency || 'Br'}</span>
          </div>
          {serviceAmount > 0 && (
            <div className="flex justify-between text-gray-500">
              <span>{lang === 'am' ? 'የአገልግሎት ክፍያ' : 'Service Charge'} ({serviceRate}%)</span>
              <span className="font-bold">+{serviceAmount.toFixed(2)}</span>
            </div>
          )}
          {isTaxEnabled && taxAmount > 0 && (
            <div className="flex justify-between text-gray-500">
              <span>{lang === 'am' ? 'ታክስ' : 'Tax / VAT'} ({taxRate}%)</span>
              <span className="font-bold">+{taxAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-black text-gray-900 pt-2 border-t border-gray-200">
            <span>{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span>
            <span className="text-brand-primary">{grandTotal.toFixed(2)} {restaurant?.currency || 'Br'}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            disabled={submitting || cartList.length === 0}
            onClick={() => handleRecordOrder(true)}
            className="py-3 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black transition disabled:opacity-50"
          >
            {lang === 'am' ? 'ወደ ማእድ ቤት ላክ' : 'Send to Kitchen'}
          </button>
          <button
            type="button"
            disabled={submitting || cartList.length === 0}
            onClick={() => handleRecordOrder(false)}
            className="py-3 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-[#d9560e] shadow-md transition disabled:opacity-50"
          >
            {submitting ? (lang === 'am' ? 'በማስቀመጥ...' : 'Saving...') : (lang === 'am' ? 'መዝግብ እና ክፈል' : 'Record & Settle')}
          </button>
        </div>
      </div>
    </div>
  );
}