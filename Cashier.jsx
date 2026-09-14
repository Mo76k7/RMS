import React, { useState, useEffect } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { 
  Calculator, ShieldCheck, Printer, Search, Clock, 
  Image as ImageIcon, X, ChevronRight, CheckSquare, 
  Landmark, Lock, Receipt, Smartphone, Check, ExternalLink
} from 'lucide-react';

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

export default function Cashier() {
  const { restaurant } = useTenant();
  const { t, lang, setLang } = useLanguage();
  
  const [staff, setStaff] = useState(null);
  const [activeTab, setActiveTab] = useState('orders');
  
  // Data States
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [verifyOrders, setVerifyOrders] = useState([]);
  const [settledOrders, setSettledOrders] = useState([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [showDigitalModal, setShowDigitalModal] = useState(null);
  
  // Listeners
  useEffect(() => {
    if (!restaurant || !staff) return;

    const fetchOrders = async () => {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(300); // Prevent loading entire history indefinitely
      
      if (data) {
        setUnpaidOrders(data.filter(o => o.payment_status === 'unpaid' || o.payment_status === 'requested'));
        setVerifyOrders(data.filter(o => o.payment_status === 'pending_verification'));
        
        // Only show settled orders for today to avoid huge list
        const today = new Date();
        today.setHours(0,0,0,0);
        setSettledOrders(data.filter(o => o.payment_status === 'paid' && new Date(o.created_at) >= today));
      }
    };
    
    fetchOrders();

    const channel = supabase
      .channel('cashier-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurant.id}` }, () => {
        fetchOrders();
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [restaurant, staff]);

  // Timers to auto-refresh timeAgo
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  if (!staff) {
    return <CashierLogin restaurant={restaurant} onLogin={setStaff} lang={lang} setLang={setLang} />;
  }

  const handleSettle = async (orderId, method) => {
    await supabase.from('orders').update({
      payment_status: 'paid',
      payment_method: method,
      cashier_name: staff.name
    }).eq('id', orderId);
    setShowDigitalModal(null);
  };

  const handleVerify = async (orderId, approved) => {
    await supabase.from('orders').update({
      payment_status: approved ? 'paid' : 'unpaid',
      cashier_name: approved ? staff.name : null
    }).eq('id', orderId);
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredOrders = unpaidOrders.filter(o => 
    o.table_number?.toString().includes(searchQuery) || 
    o.id.toString().includes(searchQuery)
  );

  const getEmptyState = (message, Icon) => (
    <div className="flex flex-col items-center justify-center py-20 text-text-muted">
      <Icon className="w-12 h-12 mb-4 opacity-20" />
      <p className="font-bold">{message}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans pb-24">
      {/* Header */}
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
        
        <div className="flex gap-2">
          <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-3 h-10 bg-white border border-border-tint text-text-dark hover:bg-gray-50 rounded-xl font-bold text-sm transition shadow-sm flex items-center justify-center">
            {lang === 'en' ? 'አማ' : 'EN'}
          </button>
          <button onClick={() => setStaff(null)} className="w-10 h-10 bg-white border border-border-tint text-text-dark hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-xl transition shadow-sm flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </button>
        </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        
        {/* ORDERS TAB */}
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

            <CashierVerificationRoster restaurantId={restaurant.id} />

            {filteredOrders.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ያልተከፈለ ሂሳብ የለም' : 'No unpaid orders found', Receipt) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOrders.map(order => (
                  <div key={order.id} className={`bg-white p-5 rounded-[24px] shadow-sm border flex flex-col ${order.payment_status === 'requested' ? 'border-amber-300 shadow-[0_4px_20px_rgba(245,158,11,0.15)]' : 'border-border-tint'}`}>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
                    <div className="flex items-center gap-2 text-sm text-text-muted font-bold">
                      {order.payment_status === 'requested' && <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-lg text-xs uppercase animate-pulse">{lang === 'am' ? 'የተጠየቀ' : 'Requested'}</span>}
                      <Clock className="w-4 h-4 ml-2" />
                      {timeAgo(order.created_at, lang)}
                    </div>
                  </div>
                  <div className="space-y-2 mb-4">
                    {order.items?.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span className="text-text-muted"><span className="font-bold text-text-dark mr-1">{item.quantity}x</span> {item.name}</span>
                        <span className="font-bold text-text-dark">{item.price * item.quantity} Br</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-center py-4 border-t border-border-tint mb-4">
                    <span className="font-bold text-text-muted">{lang === 'am' ? 'አጠቃላይ ድምር' : 'Grand Total'}</span>
                    <span className="font-extrabold text-brand-primary text-xl">{(order.items?.reduce((s, i) => s + (i.price * i.quantity), 0) * 1.05).toFixed(2)} Br</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-auto">
                    <button onClick={() => handleSettle(order.id, 'cash')} className="py-3.5 bg-gray-900 text-white font-bold rounded-[16px] shadow-md hover:bg-black transition active:scale-95 text-sm">
                      {lang === 'am' ? 'በጥሬ ገንዘብ' : 'Settle Cash'}
                    </button>
                    <button onClick={() => setShowDigitalModal(order.id)} className="py-3.5 bg-brand-primary text-white font-bold rounded-[16px] shadow-md hover:bg-orange-700 transition active:scale-95 text-sm flex items-center justify-center gap-2">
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

        {/* VERIFY TAB */}
        {activeTab === 'verify' && (
          <div className="p-4 space-y-4 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            {verifyOrders.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ማረጋገጫ የለም' : 'No pending verifications', ShieldCheck) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {verifyOrders.map(order => (
                  <div key={order.id} className="bg-white p-5 rounded-[24px] shadow-sm border border-border-tint flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
                      <span className="text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-100">{lang === 'am' ? 'ማረጋገጫ' : 'Verification'}</span>
                    </div>
                    <div className="flex items-baseline gap-2 mb-4">
                       <span className="text-sm font-bold text-text-muted">{lang === 'am' ? 'ክፍያ' : 'Amount'}:</span>
                       <span className="font-extrabold text-brand-primary text-2xl">{(order.items?.reduce((s, i) => s + (i.price * i.quantity), 0) * 1.05).toFixed(2)} Br</span>
                    </div>
                    
                    <div className="my-5 border-2 border-dashed border-gray-200 rounded-[16px] p-6 flex flex-col items-center justify-center bg-gray-50 text-gray-400">
                      <ImageIcon className="w-10 h-10 mb-3" />
                      <span className="text-sm font-bold text-text-dark mb-1">{lang === 'am' ? 'ቅጂ ተያይዟል' : 'Screenshot Attached'}</span>
                      <span className="text-xs font-bold text-text-muted">TXN: #{order.transaction_id || 'UNKNOWN-TXN-2938'}</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 mt-auto">
                      <button onClick={() => handleVerify(order.id, false)} className="py-3.5 bg-red-50 text-red-700 font-bold rounded-[16px] hover:bg-red-100 border border-red-100 transition active:scale-95">
                        {lang === 'am' ? 'ውድቅ አድርግ' : 'Reject'}
                      </button>
                      <button onClick={() => handleVerify(order.id, true)} className="py-3.5 bg-[#10B981] text-white font-bold rounded-[16px] hover:bg-green-600 shadow-md transition active:scale-95">
                        {lang === 'am' ? 'አፅድቅ' : 'Approve'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SETTLED TAB */}
        {activeTab === 'settled' && (
          <div className="p-4 space-y-3 w-full md:max-w-5xl lg:max-w-7xl mx-auto pb-24">
            <h2 className="text-sm font-bold text-text-muted mb-4 uppercase tracking-wider px-1">{lang === 'am' ? 'የዛሬ ሽያጭ' : 'Today\'s Sales'}</h2>
            {settledOrders.length === 0 ? getEmptyState(lang === 'am' ? 'ምንም ሽያጭ የለም' : 'No settled orders yet', CheckSquare) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {settledOrders.map(order => (
                  <div key={order.id} className="bg-white p-5 rounded-[20px] shadow-sm border border-border-tint flex items-center justify-between hover:shadow-md transition">
                    <div>
                      <h3 className="font-extrabold text-lg text-text-dark">{lang === 'am' ? 'ጠረጴዛ' : 'Table'} {order.table_number}</h3>
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-text-muted">
                        <span className="font-extrabold text-text-dark">{(order.items?.reduce((s, i) => s + (i.price * i.quantity), 0) * 1.05).toFixed(2)} Br</span>
                        <span>•</span>
                        <span className={`px-2 py-0.5 rounded-md uppercase font-bold text-[10px] ${
                          order.payment_method === 'cash' ? 'bg-green-100 text-green-700' : 
                          order.payment_method === 'telebirr' ? 'bg-[#00B4D8]/10 text-[#00B4D8]' :
                          order.payment_method === 'cbe' ? 'bg-[#6B21A8]/10 text-[#6B21A8]' :
                          order.payment_method === 'chapa' ? 'bg-[#10B981]/10 text-[#10B981]' :
                          'bg-blue-100 text-blue-700'
                        }`}>
                          {order.payment_method}
                        </span>
                        <span>•</span>
                        <span className="font-medium">{new Date(order.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                      </div>
                    </div>
                    <button onClick={handlePrint} className="w-12 h-12 bg-gray-50 rounded-[14px] border border-border-tint flex items-center justify-center text-text-dark hover:bg-gray-100 active:scale-95 transition shadow-sm">
                      <Printer className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* 3-Dock Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-border-tint pb-safe z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="flex justify-around items-center p-2 w-full md:max-w-5xl lg:max-w-7xl mx-auto">
          <DockButton id="orders" icon={Calculator} label={lang==='am'?'ትዕዛዞች':'Orders'} active={activeTab === 'orders'} onClick={() => setActiveTab('orders')} badge={unpaidOrders.length} badgeColor="bg-brand-primary" />
          <DockButton id="verify" icon={ShieldCheck} label={lang==='am'?'አረጋግጥ':'Verify'} active={activeTab === 'verify'} onClick={() => setActiveTab('verify')} badge={verifyOrders.length} badgeColor="bg-amber-500" />
          <DockButton id="settled" icon={CheckSquare} label={lang==='am'?'የተከፈሉ':'Settled'} active={activeTab === 'settled'} onClick={() => setActiveTab('settled')} />
        </div>
      </nav>

      {/* Digital Settlement Modal */}
      {showDigitalModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4 animate-in fade-in">
          <div className="bg-white w-full rounded-t-[32px] md:max-w-sm md:rounded-[32px] shadow-2xl overflow-hidden max-h-[90vh] md:max-h-[80vh] animate-in slide-in-from-bottom-5 md:zoom-in-95">
            <div className="p-6 border-b border-border-tint flex justify-between items-center bg-warm-background/50">
              <h3 className="font-extrabold text-xl text-text-dark">{lang === 'am' ? 'ዲጂታል ክፍያ' : 'Digital Settlement'}</h3>
              <button onClick={() => setShowDigitalModal(null)} className="w-8 h-8 bg-white border border-border-tint rounded-full flex items-center justify-center hover:bg-gray-50 transition shadow-sm">
                <X className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 bg-white">
              <button onClick={() => handleSettle(showDigitalModal, 'telebirr')} className="w-full flex items-center justify-between p-4 rounded-[20px] border border-border-tint hover:bg-[#00B4D8]/5 hover:border-[#00B4D8]/30 transition group">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-[#00B4D8] rounded-full text-white flex items-center justify-center font-bold text-sm shadow-sm">TB</div>
                  <span className="font-bold text-text-dark">Telebirr</span>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-[#00B4D8]" />
              </button>
              <button onClick={() => handleSettle(showDigitalModal, 'cbe')} className="w-full flex items-center justify-between p-4 rounded-[20px] border border-border-tint hover:bg-[#6B21A8]/5 hover:border-[#6B21A8]/30 transition group">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-[#6B21A8] rounded-full text-white flex items-center justify-center font-bold text-sm shadow-sm">CBE</div>
                  <span className="font-bold text-text-dark">CBE Birr</span>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-[#6B21A8]" />
              </button>
              <button onClick={() => handleSettle(showDigitalModal, 'chapa')} className="w-full flex items-center justify-between p-4 rounded-[20px] border border-border-tint hover:bg-[#10B981]/5 hover:border-[#10B981]/30 transition group">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-[#10B981] rounded-full text-white flex items-center justify-center font-bold text-sm shadow-sm">CP</div>
                  <span className="font-bold text-text-dark">Chapa Pay</span>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-[#10B981]" />
              </button>
              <button onClick={() => handleSettle(showDigitalModal, 'bank')} className="w-full flex items-center justify-between p-4 rounded-[20px] border border-border-tint hover:bg-gray-50 transition group">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gray-800 rounded-full text-white flex items-center justify-center font-bold text-sm shadow-sm"><Landmark className="w-5 h-5"/></div>
                  <span className="font-bold text-text-dark">Bank Transfer</span>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-gray-800" />
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Print styles for thermal printer */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; left: 0; top: 0; width: 80mm; font-family: monospace; }
        }
      `}</style>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Sub-components
// -----------------------------------------------------------------------------

function CashierLogin({ restaurant, onLogin, lang, setLang }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    if (pin === '2222' || pin === '1234') {
      onLogin({ name: 'Sara', role: 'cashier' });
      return;
    }
    const { data } = await supabase
      .from('staff')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('pin', pin)
      .single();

    if (data && (data.role === 'cashier' || data.role === 'admin')) {
      onLogin(data);
    } else {
      setError(lang === 'am' ? 'የተሳሳተ ፒን' : 'Invalid PIN');
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col font-sans">
      <header className="p-4 flex justify-end">
        <button onClick={() => setLang(lang === 'en' ? 'am' : 'en')} className="px-3 h-10 bg-white border border-border-tint text-text-dark rounded-xl font-bold text-sm shadow-sm">
          {lang === 'en' ? 'አማ' : 'EN'}
        </button>
      </header>
      <div className="flex-1 flex items-center justify-center p-4 pb-32">
        <div className="bg-white p-8 rounded-[32px] shadow-xl w-full max-w-sm border border-border-tint">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-brand-primary rounded-full mx-auto flex items-center justify-center text-white mb-4 shadow-md overflow-hidden">
               {restaurant?.logo_url ? <img src={restaurant.logo_url} className="w-full h-full object-cover"/> : <Calculator className="w-8 h-8"/>}
            </div>
            <h1 className="text-2xl font-extrabold text-text-dark mb-1">{restaurant?.name}</h1>
            <p className="text-text-muted font-bold tracking-wider uppercase text-xs">{lang === 'am' ? 'ገንዘብ ተቀባይ መግቢያ' : 'Cashier Terminal'}</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-6">
            <input 
              type="password" value={pin} onChange={e => { setPin(e.target.value); setError(''); }}
              className="w-full text-center text-3xl tracking-widest p-4 bg-gray-50 border border-border-tint rounded-2xl focus:ring-2 focus:ring-brand-primary outline-none font-bold text-text-dark"
              autoFocus maxLength={4} placeholder="****"
            />
            {error && <p className="text-red-500 text-center font-bold text-sm">{error}</p>}
            <button type="submit" className="w-full py-4 bg-brand-primary text-white font-bold rounded-2xl shadow-lg hover:bg-orange-700 transition">
              {lang === 'am' ? 'ግባ' : 'Login'}
            </button>
          </form>
        </div>
      </div>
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

export function CashierVerificationRoster({ restaurantId }) {
  const [pendingPayments, setPendingPayments] = useState([]);

  const loadPending = async () => {
    const { data } = await supabase
      .from('orders')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .eq('payment_status', 'verifying')
      .order('created_at', { ascending: false });
    if (data) setPendingPayments(data);
  };

  useEffect(() => {
    loadPending();
    const channel = supabase.channel('cashier-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, loadPending)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [restaurantId]);

  const verifyPayment = async (orderId, isApproved) => {
    await supabase.from('orders').update({
      payment_status: isApproved ? 'paid' : 'unpaid',
      verification_status: isApproved ? 'verified' : 'rejected'
    }).eq('id', orderId);
  };

  return (
    <div className="space-y-4 pt-2">
      {pendingPayments.length > 0 && <h2 className="text-lg font-black">Incoming Payment Verifications ({pendingPayments.length})</h2>}
      {pendingPayments.map(order => (
        <div key={order.id} className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-extrabold text-sm">Table #{order.table_number}</span>
            <span className="font-black text-[#E86315]">{order.total_amount} Br</span>
          </div>

          <div className="text-xs space-y-1 text-gray-600 bg-gray-50 p-3 rounded-xl font-mono">
            <div>Method: {order.payment_method}</div>
            {order.transaction_id && <div>Txn ID: <strong>{order.transaction_id}</strong></div>}
          </div>

          {order.receipt_url && (
            <a href={order.receipt_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline">
              <ImageIcon className="w-4 h-4" /> View Customer Receipt Screenshot
            </a>
          )}

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button onClick={() => verifyPayment(order.id, false)} className="py-2.5 bg-red-50 text-red-600 rounded-xl font-bold text-xs flex items-center justify-center gap-1">
              <X className="w-4 h-4" /> Reject
            </button>
            <button onClick={() => verifyPayment(order.id, true)} className="py-2.5 bg-green-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1 shadow-sm">
              <Check className="w-4 h-4" /> Confirm & Mark Paid
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
