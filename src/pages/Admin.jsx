import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { compressImage } from '../utils/imageCompressor';
import { QRCodeSVG } from 'qrcode.react';
import { useParams } from 'react-router-dom';
import Cashier from './Cashier';
import PaymentVerificationSettings, { AuditLogViewer } from './admin/Settings';
import { toEthiopianDate } from '../utils/ethiopianDate';
import { getBusinessDayRange } from '../utils/businessDay';
import { 
  BarChart3, PieChart, Menu, Utensils, Boxes, Package, Users, Coins, 
  Wallet, DollarSign, Settings, Plus, Trash2, LogOut, Edit2, Shield, 
  Lock, Image as ImageIcon, ChevronRight, Check, BellRing, KeyRound, 
  Download, AlertCircle, CheckCircle2, Edit3, X, Store, Smartphone, 
  Building2, CreditCard, Banknote, Upload, AlertTriangle, Loader2, 
  Globe, ArrowUpRight, ArrowDownLeft, Eye, EyeOff, Sliders, Calendar, 
  Printer, Wand2, RefreshCw, TrendingUp, Receipt, Clock, Sparkles, 
  Filter, ChevronDown, CheckSquare, Square, FolderPlus, ShoppingCart, ShoppingBag,
  Layers, UserPlus, FileText, ArrowRightLeft, Flame, Coffee, Percent, Search
} from 'lucide-react';

// =============================================================================
// ROOT ADMIN COMPONENT
// =============================================================================
export default function Admin() {
  const { restaurant, refreshRestaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [adminStaff, setAdminStaff] = useState(null);
  const [activeTab, setActiveTab] = useState('tabDashboard');
  const [adminView, setAdminView] = useState('dashboard'); // 'dashboard' | 'ledger'
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  
  // Core Data States
  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [waiterCalls, setWaiterCalls] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2600);
  };

  useEffect(() => {
    if (!restaurant || !adminStaff) return;
    fetchData();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchData();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [restaurant, adminStaff]);

  // Real-time listener for orders: strictly updates raw orders without touching timeframe/filter state
  useEffect(() => {
    if (!restaurant?.id || !adminStaff) return;

    const channel = supabase
      .channel(`admin-orders-live-${restaurant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurant.id}`
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newOrder = payload.new;
            if (newOrder && Array.isArray(newOrder.items) && newOrder.items.length > 0 && Number(newOrder.total_amount) > 0) {
              setOrders(prev => [newOrder, ...prev.filter(o => o.id !== newOrder.id)]);
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new;
            setOrders(prev => prev.map(o => o.id === updated.id ? { ...o, ...updated } : o));
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.id;
            if (deletedId) {
              setOrders(prev => prev.filter(o => o.id !== deletedId));
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id, adminStaff]);

  const fetchData = async () => {
    if (!restaurant?.id) return;
    setLoadingData(true);
    try {
      const cutoff = restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || "04:00";
      const { startIso } = getBusinessDayRange(cutoff);

      const [
        { data: ordersData },
        { data: catsData },
        { data: itemsData },
        { data: staffData },
        { data: expData },
        { data: invData },
        { data: callsData }
      ] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('restaurant_id', restaurant.id)
          .order('created_at', { ascending: false })
          .limit(1000),
        supabase.from('categories').select('*').eq('restaurant_id', restaurant.id).order('display_order', { ascending: true }),
        supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id),
        supabase.from('staff').select('*').eq('restaurant_id', restaurant.id),
        supabase.from('expenses').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }),
        supabase.from('inventory_items').select('*').eq('restaurant_id', restaurant.id),
        supabase.from('table_calls').select('*').eq('restaurant_id', restaurant.id).gte('created_at', startIso).eq('status', 'pending')
      ]);
      
      if (ordersData) {
        const validOrders = ordersData.filter(o => 
          Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
        );
        setOrders(validOrders);
      }
      if (catsData) setCategories(catsData);
      if (itemsData) setMenuItems(itemsData);
      if (staffData) {
        const enriched = staffData.map(s => ({
          ...s,
          has_pin: s.has_pin !== undefined ? s.has_pin : Boolean(s.pin && String(s.pin).trim() !== '')
        }));
        setStaffList(enriched);
      }
      if (expData) setExpenses(expData);
      if (invData) setInventory(invData);
      if (callsData) setWaiterCalls(callsData);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoadingData(false);
    }
  };

  if (!adminStaff) {
    return <AdminLogin restaurant={restaurant} onLogin={setAdminStaff} lang={lang} setLang={setLang} />;
  }

  const navItems = [
    { id: 'tabDashboard', en: 'Dashboard', amh: 'ዳሽቦርድ', icon: PieChart },
    { id: 'orders', en: 'Live Orders / POS', amh: 'ቀጥታ ትዕዛዞች / POS', icon: ShoppingBag },
    { id: 'tabMenu', en: 'Menu & QR Studio', amh: 'ምግብ እና QR', icon: Utensils },
    { id: 'tabInventory', en: 'Inventory', amh: 'ክምችት', icon: Boxes },
    { id: 'tabStaff', en: 'Staff & Team', amh: 'ሰራተኞች', icon: Users },
    { id: 'tabFinances', en: 'Finances & Ledger', amh: 'ፋይናንስ', icon: Coins },
    { id: 'tabSettings', en: 'Settings', amh: 'ቅንብሮች', icon: Settings },
  ];

  const currentNav = navItems.find(t => t.id === activeTab) || navItems[0];
  const pageTitle = lang === 'am' ? currentNav.amh : currentNav.en;

  return (
    <div className="w-full max-w-full overflow-x-hidden min-h-screen bg-[#F9FAFB] text-[#111827] font-sans antialiased flex flex-col selection:bg-orange-500 selection:text-white">
      
      {/* SIDEBAR OVERLAY (Mobile Backdrop) */}
      <div 
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-250 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* SLIDE-OUT NAVIGATION DRAWER */}
      <aside 
        className={`fixed top-0 bottom-0 left-0 w-[280px] bg-[#111827] text-white z-50 p-5 flex flex-col shadow-2xl transition-transform duration-300 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between pb-5 border-b border-white/10 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center text-white shadow-md shadow-orange-600/30">
              <Utensils className="w-5 h-5" />
            </div>
            <div className="overflow-hidden">
              <h2 className="font-extrabold text-base tracking-tight truncate text-white">{restaurant?.name || 'Zom Kitchen'}</h2>
              <span className="text-[10px] font-bold text-orange-500 tracking-wider uppercase block">
                {lang === 'am' ? 'አስተዳዳሪ ማዕከል' : 'Command Center'}
              </span>
            </div>
          </div>
          <button 
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 space-y-1 overflow-y-auto no-scrollbar py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl font-bold text-sm transition-all duration-150 text-left ${
                  isActive 
                    ? 'bg-orange-500/20 text-orange-500 shadow-xs' 
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-orange-500' : 'text-gray-400'}`} />
                <span>{lang === 'am' ? item.amh : item.en}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-white/10 space-y-2 mt-auto">
          <button
            onClick={() => {
              setLang(lang === 'en' ? 'am' : 'en');
              showToast(lang === 'en' ? 'ቋንቋ ወደ አማርኛ ተቀይሯል' : 'Language switched to English');
            }}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 font-semibold text-xs transition"
          >
            <div className="flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-orange-500" />
              <span>{lang === 'am' ? 'ቋንቋ ቀይር' : 'Change Language'}</span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-400 font-extrabold text-[11px]">
              {lang === 'en' ? 'አማ' : 'EN'}
            </span>
          </button>

          <button
            onClick={() => setAdminStaff(null)}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 font-semibold text-xs transition"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'am' ? 'ውጣ' : 'Logout Staff'}</span>
          </button>
        </div>
      </aside>

      {/* TOP BAR */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs max-w-full overflow-hidden">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button 
            onClick={() => setSidebarOpen(true)}
            className="w-10 h-10 rounded-xl border border-gray-200 bg-white flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-95 transition shadow-2xs shrink-0"
            aria-label="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          {activeTab === 'tabDashboard' ? (
            <div className="flex bg-slate-100 p-1 rounded-lg shrink-0 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none]">
              <button onClick={() => setAdminView('dashboard')} className={`px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-bold rounded-md whitespace-nowrap transition-all ${adminView === 'dashboard' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>Dashboard</button>
              <button onClick={() => setAdminView('ledger')} className={`px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-bold rounded-md whitespace-nowrap transition-all ${adminView === 'ledger' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>Ledger</button>
            </div>
          ) : (
            <div className="truncate">
              <h1 className="text-base font-extrabold text-gray-900 leading-tight truncate">{pageTitle}</h1>
              <p className="text-[11px] font-semibold text-gray-400 hidden sm:block truncate">
                {restaurant?.name} • 📅 {toEthiopianDate().formatted(lang)}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Active Staff Pill */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold">
            <Shield className="w-3.5 h-3.5 text-orange-600" />
            <span>{adminStaff.name}</span>
          </div>

          {/* Language Toggle Pill */}
          <button 
            onClick={() => {
              setLang(lang === 'en' ? 'am' : 'en');
              showToast(lang === 'en' ? 'ቋንቋ ወደ አማርኛ ተቀይሯል' : 'Language switched to English');
            }}
            className="bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 text-xs font-bold px-3 py-1.5 rounded-full transition flex items-center gap-1.5 active:scale-95 shadow-2xs"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'አማ' : 'EN'}</span>
          </button>

          {/* Quick Logout Button */}
          <button 
            onClick={() => setAdminStaff(null)}
            className="w-9 h-9 rounded-full border border-gray-200 bg-white hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-gray-600 flex items-center justify-center transition active:scale-95 shadow-2xs"
            title={lang === 'am' ? 'ውጣ' : 'Logout'}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER */}
      <main className={`flex-1 w-full max-w-full min-w-0 mx-auto p-4 pb-20 sm:pb-12 animate-in fade-in duration-200 ${
        activeTab === 'orders' || (activeTab === 'tabDashboard' && adminView === 'ledger') ? 'max-w-7xl' : 'max-w-[580px]'
      }`}>
        {activeTab === 'tabDashboard' && (
          <DashboardView 
            restaurant={restaurant}
            orders={orders} 
            setOrders={setOrders}
            expenses={expenses} 
            setExpenses={setExpenses}
            inventory={inventory} 
            waiterCalls={waiterCalls} 
            setWaiterCalls={setWaiterCalls}
            onUpdate={fetchData}
            lang={lang} 
            showToast={showToast} 
            adminView={adminView}
            setAdminView={setAdminView}
          />
        )}

        {activeTab === 'orders' && (
          <Cashier initialStaff={adminStaff} embedded={true} />
        )}
        
        {activeTab === 'tabMenu' && (
          <MenuQRStudio 
            restaurant={restaurant} 
            categories={categories} 
            menuItems={menuItems} 
            onUpdate={fetchData} 
            lang={lang} 
            showToast={showToast} 
          />
        )}

        {activeTab === 'tabInventory' && (
          <InventorySection 
            restaurant={restaurant} 
            inventory={inventory} 
            onUpdate={fetchData} 
            lang={lang} 
            showToast={showToast} 
          />
        )}

        {activeTab === 'tabStaff' && (
          <StaffSection 
            restaurant={restaurant} 
            staffList={staffList} 
            onUpdate={fetchData} 
            lang={lang} 
            showToast={showToast} 
          />
        )}

        {activeTab === 'tabFinances' && (
          <FinancesSection 
            restaurant={restaurant} 
            orders={orders} 
            expenses={expenses} 
            onUpdate={fetchData} 
            lang={lang} 
            showToast={showToast} 
          />
        )}

        {activeTab === 'tabSettings' && (
          <SettingsSection 
            restaurant={restaurant} 
            lang={lang} 
            showToast={showToast} 
            refreshRestaurant={refreshRestaurant}
            adminStaff={adminStaff}
          />
        )}
      </main>

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#111827] text-white px-5 py-2.5 rounded-full text-xs font-bold shadow-2xl flex items-center gap-2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// ADMIN LOGIN COMPONENT
// =============================================================================
function AdminLogin({ restaurant, onLogin, lang, setLang }) {
  const { slug } = useParams();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    const lockKey = `pin_lockout_admin_${restaurant?.slug || 'default'}`;
    const storedUnlock = localStorage.getItem(lockKey);
    if (storedUnlock) {
      const diff = Math.ceil((parseInt(storedUnlock, 10) - Date.now()) / 1000);
      if (diff > 0) {
        setLockoutSeconds(diff);
      } else {
        localStorage.removeItem(lockKey);
      }
    }
  }, [restaurant?.slug]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (lockoutSeconds > 0) return;

    if (!restaurant?.id) {
      setError(lang === 'am' ? 'የምግብ ቤቱ መረጃ አልተገኘም' : 'Restaurant context missing.');
      return;
    }

    setLoading(true);
    let isValid = false;
    let loggedInUser = null;
    const entered = String(pin).trim();
    const lockKey = `pin_lockout_admin_${restaurant?.slug || 'default'}`;

    // 1. Direct Fallbacks
    if (restaurant?.admin_pin && String(restaurant.admin_pin).trim() === entered) {
      isValid = true;
      loggedInUser = { id: `admin-${restaurant.id}`, name: `${restaurant.name} Admin`, role: 'admin' };
    }

    if (!isValid && Array.isArray(restaurant?.branches)) {
      const branchMatch = restaurant.branches.find(b => String(b.pin).trim() === entered);
      if (branchMatch) {
        isValid = true;
        loggedInUser = {
          id: branchMatch.id || `branch-${Date.now()}`,
          name: `${branchMatch.name || 'Branch'} Manager`,
          role: 'manager',
          branch: branchMatch.name
        };
      }
    }

    // 2. Try RPC
    if (!isValid) {
      try {
        const tenantSlug = slug || restaurant?.slug || window.location.pathname.split('/')[1] || null;
        
        const { data: rpcValid, error } = await supabase.rpc('verify_staff_pin', {
          p_restaurant_id: restaurant?.id || null,
          p_role: 'admin',
          p_pin: entered,
          p_slug: tenantSlug
        });

        if (error) {
          console.error("RPC error:", error);
        }

        if (rpcValid) {
          isValid = true;
          loggedInUser = { id: `admin-${restaurant?.id || 'unknown'}`, name: `${restaurant?.name || 'Restaurant'} Admin`, role: 'admin' };
        }
      } catch (e) {
        console.error("RPC failed", e);
      }
    }

    // 3. Check staff table records fallback
    if (!isValid && restaurant?.staff) {
      const localMatch = restaurant.staff.find(
        s => String(s.pin).trim() === entered && (s.role.toLowerCase() === 'admin' || s.role.toLowerCase() === 'manager')
      );
      if (localMatch) {
        isValid = true;
        loggedInUser = localMatch;
      }
    }

    setLoading(false);

    if (isValid && loggedInUser) {
      setFailedAttempts(0);
      localStorage.removeItem(lockKey);
      setLockoutSeconds(0);
      onLogin({ ...loggedInUser, sessionPin: entered });
    } else {
      setFailedAttempts(prev => {
        const newCount = prev + 1;
        
        if (newCount >= 5) {
          const unlockAt = Date.now() + 60 * 1000;
          localStorage.setItem(lockKey, unlockAt.toString());
          setLockoutSeconds(60);
          setError(lang === 'am' ? 'ብዙ ሙከራዎች. ለ 60 ሰከንድ ታግዷል.' : 'Too many attempts. Locked for 60s.');
          return 0;
        } else {
          setLockoutSeconds(0);
          setError(lang === 'am' ? `የተሳሳተ ፒን! ${5 - newCount} ሙከራዎች ቀርተዋል።` : `Incorrect PIN. ${5 - newCount} attempts remaining.`);
          return newCount;
        }
      });
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex flex-col justify-center items-center p-4 selection:bg-orange-500 selection:text-white">
      <div className="w-full max-w-sm bg-white border border-gray-200/80 rounded-3xl p-7 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 bg-orange-50 border border-orange-200 rounded-2xl mx-auto flex items-center justify-center text-orange-600 shadow-sm">
            <Shield className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-black text-gray-900 tracking-tight">{restaurant?.name || 'ZOM Kitchen'}</h1>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
            {lang === 'am' ? 'የአስተዳዳሪ መግቢያ' : 'Admin Console Access'}
          </p>
        </div>

        {error && !lockoutSeconds && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-red-600 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {lockoutSeconds > 0 && (
          <div className="p-3 bg-red-100 border border-red-300 rounded-2xl flex items-center justify-center gap-2.5 text-sm font-bold text-red-700 animate-pulse w-full text-center">
            {lang === 'am' ? `ታግዷል። በ ${lockoutSeconds} ሰከንዶች ውስጥ እንደገና ይሞክሩ` : `Locked out. Try again in ${lockoutSeconds}s`}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5 text-center">
              {lang === 'am' ? 'ባለ 4-አሃዝ ፒን (PIN) ያስገቡ' : 'Enter 4-Digit Admin PIN'}
            </label>
            <input
              type="password"
              maxLength={4}
              pattern="[0-9]{4}"
              inputMode="numeric"
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              disabled={lockoutSeconds > 0}
              className={`w-full py-3.5 border rounded-2xl text-center text-2xl font-black tracking-widest transition focus:outline-none ${lockoutSeconds > 0 ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-orange-500 focus:bg-white'}`}
            />
          </div>

          <button
            type="submit"
            disabled={loading || pin.length < 4 || lockoutSeconds > 0}
            className="w-full py-3.5 bg-[#111827] hover:bg-black text-white font-bold rounded-2xl text-sm transition active:scale-[0.98] shadow-md disabled:opacity-50 flex items-center justify-center gap-2 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            <span>{lang === 'am' ? 'ግባ' : 'Authorize & Enter'}</span>
          </button>
        </form>

        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700 transition"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'ወደ አማርኛ ቀይር' : 'Switch to English'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// SECTION 1.5: TRANSACTION LEDGER
// =============================================================================
function TransactionLedger({ orders = [] }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orders;
    const term = searchTerm.toLowerCase().trim();
    return orders.filter(o => {
      const orderId = String(o.id || '').toLowerCase();
      const tableNum = String(o.table_number || '').toLowerCase();
      const method = String(o.payment_method || '').toLowerCase();
      const status = String(o.status || '').toLowerCase();
      return orderId.includes(term) || tableNum.includes(term) || method.includes(term) || status.includes(term);
    });
  }, [orders, searchTerm]);

  return (
    <div className="w-full max-w-full min-w-0 bg-white border border-gray-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-4">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <h2 className="text-base font-extrabold text-gray-900 leading-tight">Transaction Ledger</h2>
          <p className="text-xs text-gray-400 font-semibold mt-0.5">
            Complete transaction record of all restaurant orders
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search Order ID..."
            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-none focus:border-orange-500 transition-all text-gray-900 placeholder:text-gray-400"
          />
        </div>
      </div>

      {/* Overflow container for mobile/tablet horizontal scroll safety */}
      <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-gray-100">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="bg-gray-50 text-gray-400 font-bold uppercase tracking-wider text-[10px] border-b border-gray-100">
            <tr>
              <th className="py-3 px-4">Order ID</th>
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Table/Type</th>
              <th className="py-3 px-4">Payment</th>
              <th className="py-3 px-4 text-right">Total</th>
              <th className="py-3 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 font-semibold text-gray-700">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-gray-400 font-semibold text-xs">
                  {searchTerm ? 'No orders match your search' : 'No orders recorded yet'}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => {
                const orderIdStr = String(order.id || '');
                const displayId = orderIdStr.length > 8 ? `#${orderIdStr.slice(-6).toUpperCase()}` : `#${orderIdStr}`;
                const createdDate = order.created_at ? new Date(order.created_at) : null;
                const formattedTime = createdDate 
                  ? createdDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '—';
                const formattedDate = createdDate
                  ? createdDate.toLocaleDateString([], { month: 'short', day: 'numeric' })
                  : '';

                const orderTypeLabel = order.table_number 
                  ? `Table ${order.table_number}` 
                  : (order.order_type === 'takeaway' || order.order_type === 'pickup' ? 'Takeaway' : 'Dine-In');

                const paymentMethod = order.payment_method || 'Cash';
                const totalAmount = Number(order.total_amount) || 0;

                const isPaid = order.payment_status === 'paid' || order.status === 'completed' || order.status === 'paid';
                const isPending = ['pending', 'preparing', 'cooking', 'in_prep', 'ready'].includes(order.status);
                const isCancelled = order.status === 'cancelled' || order.status === 'void';

                return (
                  <tr key={order.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-gray-900" title={orderIdStr}>
                      {displayId}
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      <span>{formattedTime}</span>
                      {formattedDate && <span className="text-[10px] text-gray-400 ml-1.5 font-normal">({formattedDate})</span>}
                    </td>
                    <td className="py-3 px-4 text-gray-800">
                      <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-700 text-[11px] font-bold">
                        {orderTypeLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="capitalize text-gray-700 text-xs">
                        {paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-gray-950">
                      {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isPaid ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Paid
                        </span>
                      ) : isPending ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          {order.status || 'Active'}
                        </span>
                      ) : isCancelled ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          Cancelled
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                          {order.status || 'Pending'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =============================================================================
// SECTION 1: DASHBOARD VIEW
// =============================================================================
function DashboardView({ restaurant, orders = [], setOrders, expenses = [], setExpenses, inventory = [], waiterCalls = [], setWaiterCalls, onUpdate, lang, showToast, adminView = 'dashboard' }) {
  const tenantContext = useTenant();
  const currentRestaurant = restaurant || tenantContext?.restaurant;

  const [timeFilter, setTimeFilter] = useState('today'); // 'today' | 'week' | 'month' | 'all' | 'custom'
  const timeframe = timeFilter;
  const setTimeframe = setTimeFilter;
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [dishSortOrder, setDishSortOrder] = useState('top'); // 'top' | 'least'
  const [loading, setLoading] = useState(false);

  // 1. Robust Derived filteredOrders Array based on timeFilter
  const filteredOrders = useMemo(() => {
    if (!Array.isArray(orders)) return [];

    const valid = orders.filter(o => 
      o && Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
    );

    if (timeFilter === 'all') return valid;

    const now = new Date();

    if (timeFilter === 'today') {
      const cutoff = currentRestaurant?.settings?.business_day_start_time || currentRestaurant?.dna_config?.business_day_start_time || "04:00";
      const { startIso, endIso } = getBusinessDayRange(cutoff);
      const bStart = new Date(startIso);
      const bEnd = new Date(endIso);
      const calStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const calEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      return valid.filter(o => {
        if (!o.created_at) return true;
        const d = new Date(o.created_at);
        return (d >= bStart && d <= bEnd) || (d >= calStart && d <= calEnd);
      });
    }

    if (timeFilter === 'week') {
      const day = now.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);

      return valid.filter(o => {
        if (!o.created_at) return false;
        const d = new Date(o.created_at);
        return d >= startOfWeek && d <= now;
      });
    }

    if (timeFilter === 'month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

      return valid.filter(o => {
        if (!o.created_at) return false;
        const d = new Date(o.created_at);
        return d >= startOfMonth && d <= now;
      });
    }

    if (timeFilter === 'custom') {
      if (!customRange.start) return valid;
      const start = new Date(customRange.start);
      start.setHours(0, 0, 0, 0);
      const end = new Date(customRange.end || customRange.start);
      end.setHours(23, 59, 59, 999);

      return valid.filter(o => {
        if (!o.created_at) return false;
        const d = new Date(o.created_at);
        return d >= start && d <= end;
      });
    }

    return valid;
  }, [orders, timeFilter, customRange, currentRestaurant]);

  // Non-destructive historical fetch for custom date ranges if needed
  useEffect(() => {
    if (!currentRestaurant?.id) return;
    if (timeFilter === 'custom' && customRange.start && customRange.end) {
      const start = new Date(customRange.start).toISOString();
      const end = new Date(customRange.end);
      end.setHours(23, 59, 59, 999);

      supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', currentRestaurant.id)
        .gte('created_at', start)
        .lte('created_at', end.toISOString())
        .order('created_at', { ascending: false })
        .then(({ data }) => {
          if (data && data.length > 0 && typeof setOrders === 'function') {
            setOrders(prev => {
              const existingIds = new Set(prev.map(o => o.id));
              const newOrders = data.filter(d => !existingIds.has(d.id) && Array.isArray(d.items) && d.items.length > 0 && Number(d.total_amount) > 0);
              return newOrders.length > 0 ? [...prev, ...newOrders] : prev;
            });
          }
        });
    }
  }, [currentRestaurant?.id, timeFilter, customRange.start, customRange.end, setOrders]);

  // Paid orders calculated strictly from filteredOrders
  const paidOrders = useMemo(() => {
    return filteredOrders.filter(o => 
      Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0 &&
      (o.payment_status === 'paid' || o.status === 'completed' || o.status === 'paid')
    );
  }, [filteredOrders]);

  // 1. KPI: Total Revenue calculated purely from filteredOrders
  const totalRevenue = useMemo(() => {
    return paidOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  }, [paidOrders]);
  const displayRevenue = totalRevenue;

  // 2. KPI: Active Orders calculated purely from filteredOrders
  const activeOpenOrders = useMemo(() => {
    return filteredOrders.filter(o => ['pending', 'preparing', 'in_prep', 'cooking', 'confirmed', 'ready'].includes(o.status)).length;
  }, [filteredOrders]);

  // 3. KPI: Completed Orders count calculated purely from filteredOrders
  const completedOrdersCount = useMemo(() => {
    return paidOrders.length;
  }, [paidOrders]);

  // 4. KPI: Average Order Value (AOV = Revenue / Completed Orders) calculated purely from filteredOrders
  const displayAov = useMemo(() => {
    return completedOrdersCount > 0 ? (displayRevenue / completedOrdersCount) : 0;
  }, [displayRevenue, completedOrdersCount]);

  // Expenses filtered to the matching timeframe
  const filteredExpenses = useMemo(() => {
    if (timeFilter === 'all') return expenses;
    const now = new Date();
    let startDate = null;
    let endDate = null;

    if (timeFilter === 'today') {
      const cutoff = currentRestaurant?.settings?.business_day_start_time || currentRestaurant?.dna_config?.business_day_start_time || "04:00";
      const { startIso, endIso } = getBusinessDayRange(cutoff);
      startDate = new Date(startIso);
      endDate = new Date(endIso);
    } else if (timeFilter === 'week') {
      const day = now.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);
    } else if (timeFilter === 'month') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (timeFilter === 'custom' && customRange.start && customRange.end) {
      startDate = new Date(customRange.start);
      endDate = new Date(customRange.end);
      endDate.setHours(23, 59, 59, 999);
    }

    if (!startDate) return expenses;

    return expenses.filter(exp => {
      if (!exp?.created_at && !exp?.date) return true;
      const d = new Date(exp.created_at || exp.date);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [expenses, timeFilter, customRange, currentRestaurant]);

  const totalExpensesAmount = useMemo(() => {
    return filteredExpenses.reduce((sum, exp) => sum + (Number(exp?.amount) || 0), 0);
  }, [filteredExpenses]);

  const netProfit = totalRevenue - totalExpensesAmount;
  const isLoss = netProfit < 0;
  const profitMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : '0.0';

  // Payment Tender Breakdown calculated purely from filteredOrders
  const tenders = useMemo(() => {
    let telebirr = 0;
    let cbe = 0;
    let cash = 0;

    paidOrders.forEach(o => {
      const amt = Number(o.total_amount) || 0;
      const meth = (o.payment_method || '').toLowerCase().trim();
      if (meth.includes('telebirr')) {
        telebirr += amt;
      } else if (meth.includes('cbe') || meth.includes('bank')) {
        cbe += amt;
      } else {
        cash += amt;
      }
    });

    return { telebirr, cbe, cash };
  }, [paidOrders]);

  const totalTender = (tenders.telebirr + tenders.cbe + tenders.cash) || 1;
  const telebirrPct = Math.round((tenders.telebirr / totalTender) * 100);
  const cbePct = Math.round((tenders.cbe / totalTender) * 100);
  const cashPct = Math.max(0, 100 - telebirrPct - cbePct);

  const [showAllDishes, setShowAllDishes] = useState(false);

  // Top and Least Selling Dishes computed purely from filteredOrders
  const sortedDishes = useMemo(() => {
    const map = {};
    filteredOrders.forEach(o => {
      o?.items?.forEach(it => {
        const key = it.name_en || it.title || it.name || 'Dish';
        if (!map[key]) {
          map[key] = { name: key, count: 0, revenue: 0 };
        }
        const qty = Number(it.quantity) || 1;
        const pr = Number(it.price) || 0;
        map[key].count += qty;
        map[key].revenue += pr * qty;
      });
    });
    const list = Object.values(map);
    if (dishSortOrder === 'top') {
      return list.sort((a, b) => b.count - a.count);
    } else {
      return list.sort((a, b) => a.count - b.count);
    }
  }, [filteredOrders, dishSortOrder]);

  const visibleDishes = showAllDishes ? sortedDishes : sortedDishes.slice(0, 5);

  // Active Alerts
  const lowStockAlerts = useMemo(() => {
    return inventory.filter(i => Number(i.current_stock) <= Number(i.min_threshold));
  }, [inventory]);

  // Sales & Revenue Flow Chart: Hourly for 'today', Daily for 'week'/'month'
  const { chartData, peakWindow } = useMemo(() => {
    if (timeFilter === 'week') {
      const days = [
        { label: 'Mon', dayIdx: 1, revenue: 0, count: 0, name: 'Monday' },
        { label: 'Tue', dayIdx: 2, revenue: 0, count: 0, name: 'Tuesday' },
        { label: 'Wed', dayIdx: 3, revenue: 0, count: 0, name: 'Wednesday' },
        { label: 'Thu', dayIdx: 4, revenue: 0, count: 0, name: 'Thursday' },
        { label: 'Fri', dayIdx: 5, revenue: 0, count: 0, name: 'Friday' },
        { label: 'Sat', dayIdx: 6, revenue: 0, count: 0, name: 'Saturday' },
        { label: 'Sun', dayIdx: 0, revenue: 0, count: 0, name: 'Sunday' }
      ];

      let totalCount = 0;
      paidOrders.forEach(o => {
        if (!o.created_at) return;
        const d = new Date(o.created_at);
        const dayIdx = d.getDay();
        const amt = Number(o.total_amount) || 0;
        const target = days.find(b => b.dayIdx === dayIdx);
        if (target) {
          target.revenue += amt;
          target.count += 1;
          totalCount += 1;
        }
      });

      const maxRev = Math.max(...days.map(b => b.revenue), 1);
      const mappedChartData = days.map(b => ({
        label: b.label,
        val: Math.round((b.revenue / maxRev) * 100) || 0,
        rawRevenue: b.revenue
      }));

      let peak = days[0];
      for (let b of days) {
        if (b.count > peak.count) peak = b;
      }
      const peakPct = totalCount > 0 ? Math.round((peak.count / totalCount) * 100) : 0;
      const peakWindowText = totalCount > 0 ? `${peak.name} (Peak Day)` : 'Not enough data';

      return {
        chartData: mappedChartData,
        peakWindow: { text: peakWindowText, percentage: peakPct }
      };
    } else if (timeFilter === 'month') {
      const intervals = [
        { label: '1-4', start: 1, end: 4, revenue: 0, count: 0, name: 'Days 1-4' },
        { label: '5-8', start: 5, end: 8, revenue: 0, count: 0, name: 'Days 5-8' },
        { label: '9-13', start: 9, end: 13, revenue: 0, count: 0, name: 'Days 9-13' },
        { label: '14-18', start: 14, end: 18, revenue: 0, count: 0, name: 'Days 14-18' },
        { label: '19-22', start: 19, end: 22, revenue: 0, count: 0, name: 'Days 19-22' },
        { label: '23-26', start: 23, end: 26, revenue: 0, count: 0, name: 'Days 23-26' },
        { label: '27-31', start: 27, end: 31, revenue: 0, count: 0, name: 'Days 27-31' }
      ];

      let totalCount = 0;
      paidOrders.forEach(o => {
        if (!o.created_at) return;
        const dateNum = new Date(o.created_at).getDate();
        const amt = Number(o.total_amount) || 0;
        for (const itv of intervals) {
          if (dateNum >= itv.start && dateNum <= itv.end) {
            itv.revenue += amt;
            itv.count += 1;
            totalCount += 1;
            break;
          }
        }
      });

      const maxRev = Math.max(...intervals.map(b => b.revenue), 1);
      const mappedChartData = intervals.map(b => ({
        label: b.label,
        val: Math.round((b.revenue / maxRev) * 100) || 0,
        rawRevenue: b.revenue
      }));

      let peak = intervals[0];
      for (let b of intervals) {
        if (b.count > peak.count) peak = b;
      }
      const peakPct = totalCount > 0 ? Math.round((peak.count / totalCount) * 100) : 0;
      const peakWindowText = totalCount > 0 ? `${peak.name} (Peak Period)` : 'Not enough data';

      return {
        chartData: mappedChartData,
        peakWindow: { text: peakWindowText, percentage: peakPct }
      };
    } else {
      // Today (or All / Custom): 2-hour time buckets
      const buckets = [
        { label: '9 AM', start: 8, end: 10, revenue: 0, count: 0, name: 'Morning' },
        { label: '11 AM', start: 10, end: 12, revenue: 0, count: 0, name: 'Late Morning' },
        { label: '1 PM', start: 12, end: 14, revenue: 0, count: 0, name: 'Lunch' },
        { label: '3 PM', start: 14, end: 16, revenue: 0, count: 0, name: 'Afternoon' },
        { label: '5 PM', start: 16, end: 18, revenue: 0, count: 0, name: 'Late Afternoon' },
        { label: '7 PM', start: 18, end: 20, revenue: 0, count: 0, name: 'Dinner' },
        { label: '9 PM', start: 20, end: 24, revenue: 0, count: 0, name: 'Night' }
      ];

      let totalCount = 0;
      paidOrders.forEach(o => {
        if (!o.created_at) return;
        const hour = new Date(o.created_at).getHours();
        const amount = Number(o.total_amount) || 0;
        for (let b of buckets) {
          if (hour >= b.start && hour < b.end) {
            b.revenue += amount;
            b.count += 1;
            totalCount += 1;
            break;
          }
        }
      });

      const maxRev = Math.max(...buckets.map(b => b.revenue), 1);
      const mappedChartData = buckets.map(b => ({
        label: b.label,
        val: Math.round((b.revenue / maxRev) * 100) || 0,
        rawRevenue: b.revenue
      }));

      let peak = buckets[0];
      for (let b of buckets) {
        if (b.count > peak.count) peak = b;
      }

      const peakPct = totalCount > 0 ? Math.round((peak.count / totalCount) * 100) : 0;
      const formatTime = (h) => {
        if (h === 24) return '12:00 AM';
        if (h === 12) return '12:00 PM';
        return h > 12 ? `${h - 12}:00 PM` : `${h}:00 AM`;
      };

      const peakWindowText = totalCount > 0 
        ? `${formatTime(peak.start)} – ${formatTime(peak.end)} (${peak.name})`
        : 'Not enough data';

      return {
        chartData: mappedChartData,
        peakWindow: {
          text: peakWindowText,
          percentage: peakPct
        }
      };
    }
  }, [paidOrders, timeFilter]);

  // Executive Health Summary dynamic labels & text referencing timeFilter
  const timeframeLabel = useMemo(() => {
    if (timeFilter === 'week') return { en: 'this week', am: 'የዚህ ሳምንት' };
    if (timeFilter === 'month') return { en: 'this month', am: 'የዚህ ወር' };
    if (timeFilter === 'all') return { en: 'overall', am: 'አጠቃላይ' };
    if (timeFilter === 'custom') return { en: 'for the selected period', am: 'የተመረጠው ጊዜ' };
    return { en: 'today', am: 'የዛሬ' };
  }, [timeFilter]);

  const executiveSummaryText = useMemo(() => {
    const leader = tenders.telebirr >= tenders.cbe ? 'Telebirr' : 'CBE Birr';
    const leaderAm = tenders.telebirr >= tenders.cbe ? 'ቴሌብር' : 'ሲቢኢ ብር';

    if (lang === 'am') {
      return `${timeframeLabel.am} የስራ እንቅስቃሴ በጥሩ ሁኔታ ላይ ነው። የተጣራ ትርፍ መጠን ${profitMargin}% ሲሆን ${leaderAm} እና ዲጂታል ክፍያዎች ከፍተኛውን ድርሻ ይዘዋል።`;
    }
    return `Operations ${timeframeLabel.en} are running strong. Profit margin is steady at ${profitMargin}% with ${leader} and digital collections leading settlements.`;
  }, [lang, timeframeLabel, profitMargin, tenders]);

  const handleResetTestData = async () => {
    if (!window.confirm("Are you sure you want to reset all test data? All orders, revenue, and metrics for this branch will be permanently reset to zero.")) {
      return;
    }

    try {
      setLoading(true);
      const targetId = currentRestaurant?.id || restaurant?.id;

      // 1. Execute the secure database wipe RPC if configured
      try {
        const { error: rpcError } = await supabase.rpc('reset_restaurant_test_data', {
          p_restaurant_id: targetId
        });
        if (rpcError) {
          console.warn('Reset RPC warning (falling back to direct deletion):', rpcError);
        }
      } catch (rpcEx) {
        console.warn('Reset RPC invocation exception:', rpcEx);
      }

      // 2. Direct unconditional deletion on orders without date restrictions
      const { error: delErr } = await supabase
        .from('orders')
        .delete()
        .eq('restaurant_id', targetId);

      if (delErr) {
        console.warn('Direct delete on orders warning:', delErr);
      }

      // Wipe auxiliary test tables if they exist for this restaurant
      try { await supabase.from('expenses').delete().eq('restaurant_id', targetId); } catch (_) {}
      try { await supabase.from('table_calls').delete().eq('restaurant_id', targetId); } catch (_) {}
      try { await supabase.from('shift_sessions').delete().eq('restaurant_id', targetId); } catch (_) {}
      try { await supabase.from('order_items').delete().eq('restaurant_id', targetId); } catch (_) {}
      try { await supabase.from('table_sessions').delete().eq('restaurant_id', targetId); } catch (_) {}
      try { await supabase.from('cashier_shifts').delete().eq('restaurant_id', targetId); } catch (_) {}

      // 3. Reset local component states to zero immediately
      if (typeof setOrders === 'function') setOrders([]);
      if (typeof setExpenses === 'function') setExpenses([]);
      if (typeof setWaiterCalls === 'function') setWaiterCalls([]);

      // Clear cashier local storage cache for this restaurant if reset
      if (typeof window !== 'undefined' && targetId) {
        try {
          localStorage.removeItem(`cashier_cleared_history_before_${targetId}`);
          localStorage.removeItem(`active_shift_${targetId}`);
          localStorage.removeItem(`cashier_verified_history_${targetId}`);
          localStorage.removeItem(`verified_history_${targetId}`);
        } catch (_) {}
      }

      if (typeof onUpdate === 'function') {
        await onUpdate();
      }

      alert("Restaurant test data has been successfully reset to zero.");
    } catch (err) {
      console.error("Failed to reset test data:", err);
      alert("Error resetting test data: " + (err.message || "Permission denied"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {adminView === 'ledger' ? (
        <TransactionLedger orders={orders} />
      ) : (
        <>
          {/* Top Timeframe Bar with Reset Button */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <div className="flex items-center space-x-1.5 bg-gray-100 p-1 rounded-xl text-xs font-bold overflow-x-auto no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <button 
            type="button"
            onClick={() => setTimeframe('all')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              timeframe === 'all' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'ሁሉንም' : 'All'}
          </button>
          <button 
            type="button"
            onClick={() => setTimeframe('today')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              timeframe === 'today' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'ዛሬ' : 'Today'}
          </button>
          <button 
            type="button"
            onClick={() => setTimeframe('week')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              timeframe === 'week' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'በዚህ ሳምንት' : 'This Week'}
          </button>
          <button 
            type="button"
            onClick={() => setTimeframe('month')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              timeframe === 'month' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'በዚህ ወር' : 'This Month'}
          </button>
          <button 
            type="button"
            onClick={() => setShowCustomModal(true)}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
              timeframe === 'custom' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            <Calendar className="w-3 h-3" />
            <span>{lang === 'am' ? 'ብጁ' : 'Custom'}</span>
          </button>
        </div>

        {/* Reset Data Button */}
        <button
          type="button"
          onClick={handleResetTestData}
          disabled={loading}
          className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          title="Clear all orders and expenses for this restaurant"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          <span>{lang === 'am' ? 'የሙከራ መረጃ አጽዳ' : 'Reset Test Data'}</span>
        </button>
      </div>

      {/* KPI METRIC CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {/* 1. Today's Revenue (Br) */}
        <div className="bg-white border border-gray-100 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 truncate pr-1">
              {timeFilter === 'today'
                ? (lang === 'am' ? 'የዛሬ ገቢ' : "Today's Revenue")
                : timeFilter === 'week'
                ? (lang === 'am' ? 'የሳምንቱ ገቢ' : "This Week's Revenue")
                : timeFilter === 'month'
                ? (lang === 'am' ? 'የወሩ ገቢ' : "This Month's Revenue")
                : (lang === 'am' ? 'ጠቅላላ ገቢ' : 'Total Revenue')}
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black font-mono text-gray-950 tracking-tight truncate">
              {displayRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
            </h3>
            <p className="text-[10px] font-medium text-gray-400 mt-1 truncate">
              {lang === 'am' ? 'የተከፈለ ገቢ' : 'Paid settlements'}
            </p>
          </div>
        </div>

        {/* 2. Active Orders (Count currently preparing/pending) */}
        <div className="bg-white border border-gray-100 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 truncate pr-1">
              {lang === 'am' ? 'ንቁ ትዕዛዞች' : 'Active Orders'}
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black font-mono text-amber-600 tracking-tight">
              {activeOpenOrders}
            </h3>
            <p className="text-[10px] font-medium text-gray-400 mt-1 truncate">
              {lang === 'am' ? 'በዝግጅት / በመጠባበቅ ላይ' : 'Preparing & pending'}
            </p>
          </div>
        </div>

        {/* 3. Completed Orders (Count) */}
        <div className="bg-white border border-gray-100 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 truncate pr-1">
              {timeFilter === 'today'
                ? (lang === 'am' ? 'የተጠናቀቁ (ዛሬ)' : 'Completed Orders')
                : timeFilter === 'week'
                ? (lang === 'am' ? 'የተጠናቀቁ (ሳምንት)' : 'Completed Orders (Week)')
                : timeFilter === 'month'
                ? (lang === 'am' ? 'የተጠናቀቁ (ወር)' : 'Completed Orders (Month)')
                : (lang === 'am' ? 'የተጠናቀቁ ትዕዛዞች' : 'Completed Orders')}
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black font-mono text-gray-950 tracking-tight">
              {completedOrdersCount}
            </h3>
            <p className="text-[10px] font-medium text-gray-400 mt-1 truncate">
              {lang === 'am' ? 'የተጠናቀቁ እና የተከፈሉ' : 'Delivered & settled'}
            </p>
          </div>
        </div>

        {/* 4. Average Order Value (AOV = Revenue / Completed Orders) */}
        <div className="bg-white border border-gray-100 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 truncate pr-1">
              {lang === 'am' ? 'አማካይ የትዕዛዝ ዋጋ' : 'Avg Order Value'}
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Coins className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black font-mono text-gray-950 tracking-tight truncate">
              {displayAov.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
            </h3>
            <p className="text-[10px] font-medium text-gray-400 mt-1 truncate">
              {lang === 'am' ? 'በአንድ ትዕዛዝ አማካይ' : 'AOV (Rev / Completed)'}
            </p>
          </div>
        </div>
      </div>

      {/* SALES & REVENUE FLOW CARD */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-extrabold text-gray-900">
              {lang === 'am' ? 'የሽያጭ እና ገቢ ፍሰት' : 'Sales & Revenue Flow'}
            </h2>
            <p className="text-[11px] text-gray-400 font-semibold">
              {timeFilter === 'today'
                ? (lang === 'am' ? 'የዕለቱ የሰዓታት የገቢ ሁኔታ' : 'Hourly breakdown of current inflow')
                : (lang === 'am' ? 'የተመረጠው ጊዜ የቀናት የገቢ ሁኔታ' : 'Daily breakdown of revenue inflow')}
            </p>
          </div>
          <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-lg text-[10px] font-black uppercase">
            ETB
          </span>
        </div>

        {/* Peak Rush Window Banner */}
        <div className="mb-3 p-2.5 bg-orange-50/80 border border-orange-100 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center text-xs">
              <Flame className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-orange-700 uppercase tracking-wider block">
                {timeFilter === 'today'
                  ? (lang === 'am' ? 'የስራ ጫና ሰዓት' : 'Peak Rush Window')
                  : (lang === 'am' ? 'ከፍተኛ የሽያጭ ወቅት' : 'Peak Sales Window')}
              </span>
              <span className="text-xs font-black text-gray-900">{peakWindow.text}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-semibold text-gray-400 block">
              {lang === 'am' ? 'ከፍተኛ ትራፊክ' : 'Peak Traffic'}
            </span>
            <span className="text-xs font-bold text-slate-800">{peakWindow.percentage}% of orders</span>
          </div>
        </div>

        {/* Visual Revenue Bars */}
        <div className="pt-2 pb-1">
          <div className="grid grid-cols-7 gap-2 items-end h-28 px-1">
            {chartData.map((bar, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end group relative">
                <div className="w-full bg-orange-50 rounded-t-lg relative flex items-end h-full overflow-hidden">
                  <div 
                    className="w-full bg-orange-500 group-hover:bg-orange-600 transition-all rounded-t-lg"
                    style={{ height: `${bar.val}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold text-gray-400">{bar.label}</span>
                
                {/* Tooltip on hover showing actual ETB */}
                <div className="absolute -top-6 bg-gray-900 text-white text-[9px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
                  {bar.rawRevenue.toLocaleString()} Br
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TOP-SELLING DISHES CARD */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-4 shadow-2xs">
        <div 
          onClick={() => setDishSortOrder(s => s === 'top' ? 'least' : 'top')}
          className="flex items-center justify-between mb-3 cursor-pointer group select-none"
        >
          <div className="flex items-center gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-extrabold text-gray-900 group-hover:text-orange-600 transition">
                  {dishSortOrder === 'top' 
                    ? (lang === 'am' ? 'በብዛት የተሸጡ ምግቦች' : 'Top-Selling Dishes')
                    : (lang === 'am' ? 'አነስተኛ ሽያጭ ያላቸው' : 'Least-Selling Dishes')
                  }
                </h2>
                <ArrowRightLeft className="w-3 h-3 text-orange-500 group-hover:scale-110 transition-transform" />
              </div>
              <p className="text-[11px] text-gray-400 font-semibold">
                {lang === 'am' ? 'ቅደም ተከተሉን ለመቀየር እዚህ ይጫኑ' : 'Tap here to switch top / least selling'}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg bg-orange-100 text-orange-800 border border-orange-200/60">
            {dishSortOrder === 'top' ? 'TOP' : 'LEAST'} {showAllDishes ? sortedDishes.length : Math.min(5, sortedDishes.length)}
          </span>
        </div>

        <div className={`space-y-2.5 ${showAllDishes ? 'max-h-96 overflow-y-auto pr-1' : ''}`}>
          {sortedDishes.length === 0 ? (
            <p className="text-xs font-semibold text-gray-400 text-center py-4">
              {lang === 'am' ? 'ምንም የሽያጭ መረጃ አልተገኘም' : 'No dish sales recorded yet'}
            </p>
          ) : (
            visibleDishes.map((dish, i) => (
              <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-gray-50/70 border border-gray-100">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-lg bg-orange-100 text-orange-800 text-[10px] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">{dish.name}</h4>
                    <span className="text-[10px] text-gray-400 font-semibold">{dish.count} orders</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-gray-900">{dish.revenue.toLocaleString()} Br</span>
                </div>
              </div>
            ))
          )}
        </div>

        {sortedDishes.length > 5 && (
          <div className="pt-2 mt-2 text-center border-t border-stone-100">
            <button
              type="button"
              onClick={() => setShowAllDishes(prev => !prev)}
              className="text-xs font-semibold text-orange-600 hover:text-orange-700 py-1.5 px-3 rounded-lg hover:bg-orange-50 transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{showAllDishes ? (lang === 'am' ? 'ያነሰ አሳይ (ምርጥ 5)' : 'Show Less (Top 5)') : (lang === 'am' ? `ተጨማሪ አሳይ (${sortedDishes.length - 5} ተጨማሪ)` : `Show More (${sortedDishes.length - 5} more)`)}</span>
              <span>{showAllDishes ? '↑' : '↓'}</span>
            </button>
          </div>
        )}
      </div>

      {/* ACTIVE ALERTS SECTION */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <h2 className="text-sm font-extrabold text-gray-900">
              {lang === 'am' ? 'አስቸኳይ ማሳሰቢያዎች' : 'Active Kitchen & Stock Alerts'}
            </h2>
          </div>
          <span className="text-[11px] font-bold text-gray-400">
            {lowStockAlerts.length + waiterCalls.length} {lang === 'am' ? 'ንቁ' : 'active'}
          </span>
        </div>

        <div className="space-y-2">
          {lowStockAlerts.map(item => (
            <div key={item.id} className="p-3 bg-red-50/70 border border-red-200/80 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-red-900">{item.item_name}</h4>
                  <span className="text-[10px] text-red-700 font-semibold">
                    {lang === 'am' ? `ቀሪ ክምችት: ${item.current_stock} ${item.unit_type}` : `Low stock: ${item.current_stock} ${item.unit_type} remaining`}
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-extrabold bg-red-100 text-red-700 px-2 py-0.5 rounded-md uppercase">
                {lang === 'am' ? 'አስቸኳይ' : 'CRITICAL'}
              </span>
            </div>
          ))}

          {waiterCalls.map(call => (
            <div key={call.id} className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-amber-900">
                    {lang === 'am' ? `ጠረጴዛ ${call.table_number}` : `Table ${call.table_number}`}
                  </h4>
                  <span className="text-[10px] text-amber-700 font-semibold">
                    {lang === 'am' ? 'አስተናጋጅ በመጠበቅ ላይ' : 'Customer requesting assistance'}
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-extrabold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-md uppercase">
                {lang === 'am' ? 'ጥሪ' : 'CALL'}
              </span>
            </div>
          ))}

          {lowStockAlerts.length === 0 && waiterCalls.length === 0 && (
            <p className="text-xs font-semibold text-gray-400 text-center py-2">
              {lang === 'am' ? 'ምንም አይነት አስቸኳይ ማሳሰቢያ የለም' : 'All stock and kitchen services are running smoothly'}
            </p>
          )}
        </div>
      </div>

      {/* SETTLEMENT BY PAYMENT TENDER */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-4 shadow-2xs">
        <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
          {lang === 'am' ? 'የክፍያ ዘዴዎች ድምር' : 'Settlement by Payment Tender'}
        </h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] font-bold text-gray-400 block uppercase">Telebirr</span>
            <h4 className="text-xs font-extrabold text-gray-900 mt-0.5">{tenders.telebirr.toLocaleString()} Br</h4>
            <span className="text-[10px] text-emerald-600 font-bold">{telebirrPct}%</span>
          </div>
          <div className="p-2.5 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] font-bold text-gray-400 block uppercase">CBE Birr</span>
            <h4 className="text-xs font-extrabold text-gray-900 mt-0.5">{tenders.cbe.toLocaleString()} Br</h4>
            <span className="text-[10px] text-emerald-600 font-bold">{cbePct}%</span>
          </div>
          <div className="p-2.5 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] font-bold text-gray-400 block uppercase">Cash</span>
            <h4 className="text-xs font-extrabold text-gray-900 mt-0.5">{tenders.cash.toLocaleString()} Br</h4>
            <span className="text-[10px] text-emerald-600 font-bold">{cashPct}%</span>
          </div>
        </div>
      </div>

      {/* EXECUTIVE HEALTH SUMMARY */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-4 shadow-2xs flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm shrink-0 mt-0.5">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <h3 className="text-xs font-extrabold text-gray-900">
            {lang === 'am' ? 'አጠቃላይ የአሰራር ማጠቃለያ' : 'Executive Health Summary'}
          </h3>
          <p className="text-[11px] text-gray-500 font-medium leading-relaxed mt-0.5">
            {executiveSummaryText}
          </p>
        </div>
      </div>

      {/* CUSTOM DATE FILTER MODAL */}
      {showCustomModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-150">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'ብጁ የቀን ክልል መምረጫ' : 'Custom Date Filter'}
              </h3>
              <button onClick={() => setShowCustomModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'ከቀን' : 'From Date'}
                </label>
                <input 
                  type="date" 
                  value={customRange.start} 
                  onChange={e => setCustomRange(c => ({ ...c, start: e.target.value }))}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'እስከ ቀን' : 'To Date'}
                </label>
                <input 
                  type="date" 
                  value={customRange.end} 
                  onChange={e => setCustomRange(c => ({ ...c, end: e.target.value }))}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setTimeframe('custom');
                    setShowCustomModal(false);
                    showToast(lang === 'am' ? 'ቀን ተመርጧል' : 'Custom date applied');
                  }}
                  className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-95"
                >
                  {lang === 'am' ? 'ተግብር' : 'Apply Filter'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

// =============================================================================
// SECTION 2: MENU & QR STUDIO (UNIFIED TAB)
// =============================================================================
function MenuQRStudio({ restaurant, categories = [], menuItems = [], onUpdate, lang, showToast }) {
  const [subTab, setSubTab] = useState('menu'); // 'menu' | 'tables'
  const [activeCategory, setActiveCategory] = useState('all');

  // Dish modal state
  const [isDishModalOpen, setIsDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [dishTitleEn, setDishTitleEn] = useState('');
  const [dishTitleAmh, setDishTitleAmh] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCategory, setDishCategory] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishStatus, setDishStatus] = useState('IN STOCK');
  const [dishDesc, setDishDesc] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Category modal state
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameAmh, setCatNameAmh] = useState('');
  const [catOrder, setCatOrder] = useState(1);
  const [isManageCatsModalOpen, setIsManageCatsModalOpen] = useState(false);

  // QR Studio states
  const [tableCount, setTableCount] = useState(10);
  const [tablesList, setTablesList] = useState([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [isQrCustomizerOpen, setIsQrCustomizerOpen] = useState(false);
  const [qrConfig, setQrConfig] = useState({
    fgColor: '#111827',
    accentColor: '#ea580c',
    restaurantName: restaurant?.name || 'ZOM KITCHEN',
    taglineEn: 'Scan to View Menu & Order',
    taglineAmh: 'ስካን አድርገው ይዘዙ',
    centerIcon: 'utensils',
    baseUrl: typeof window !== 'undefined' ? window.location.origin : 'https://menu.zomkitchen.com'
  });

  // Filtered dishes
  const filteredDishes = useMemo(() => {
    if (activeCategory === 'all') return menuItems;
    return menuItems.filter(item => item.category_id === activeCategory);
  }, [menuItems, activeCategory]);

  // Open Dish Modal
  const openDishModal = (dish = null) => {
    if (dish) {
      setEditingDish(dish);
      setDishTitleEn(dish.name_en || '');
      setDishTitleAmh(dish.name_am || '');
      setDishPrice(dish.price?.toString() || '');
      setDishCategory(dish.category_id || categories[0]?.id || '');
      setDishImageUrl(dish.image_url || '');
      setDishStatus(dish.is_available ? 'IN STOCK' : '86ED');
      setDishDesc(dish.description_en || '');
    } else {
      setEditingDish(null);
      setDishTitleEn('');
      setDishTitleAmh('');
      setDishPrice('');
      setDishCategory(categories[0]?.id || '');
      setDishImageUrl('');
      setDishStatus('IN STOCK');
      setDishDesc('');
    }
    setIsDishModalOpen(true);
  };

  // Image Upload to Supabase Storage with Client Compression (WebP 1000x1000, 0.8 quality)
  const handleImageFileChange = async (e, targetFolder = 'dishes') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5 MB

    if (!allowedTypes.includes(file.type)) {
      alert('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }

    if (file.size > maxSize) {
      alert('File size exceeds 5 MB. Please choose a smaller photo.');
      return;
    }

    setUploadingImage(true);
    try {
      // 1. Compress file client-side using canvas (WebP 1000x1000 max, 0.8 quality)
      const compressedFile = await compressImage(file, { maxWidth: 1000, maxHeight: 1000, quality: 0.8 });

      const restaurantSubDir = restaurant?.id || 'common';
      const fileName = `${restaurantSubDir}/${targetFolder}/${Date.now()}.webp`;

      const { error: uploadError } = await supabase.storage
        .from('menu-images')
        .upload(fileName, compressedFile, { contentType: 'image/webp', upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('menu-images').getPublicUrl(fileName);

      if (targetFolder === 'dishes') {
        setDishImageUrl(publicUrl);
      }
      showToast(lang === 'am' ? 'ምስል ተጨምቆ ተጭኗል' : 'Image compressed & uploaded');
      return publicUrl;
    } catch (err) {
      console.error('Image processing failed:', err);
      alert(err.message || 'Error uploading image');
    } finally {
      setUploadingImage(false);
    }
  };

  // Save Dish
  const handleSaveDish = async (e) => {
    e.preventDefault();
    if (!dishTitleEn.trim() || !dishPrice) return;

    const payload = {
      restaurant_id: restaurant.id,
      category_id: dishCategory || categories[0]?.id,
      name_en: dishTitleEn.trim(),
      name_am: dishTitleAmh.trim(),
      price: parseFloat(dishPrice) || 0,
      description_en: dishDesc.trim(),
      image_url: dishImageUrl && dishImageUrl.trim() ? dishImageUrl.trim() : null,
      is_available: dishStatus === 'IN STOCK'
    };

    if (editingDish) {
      await supabase.from('menu_items').update(payload).eq('id', editingDish.id);
      showToast(lang === 'am' ? 'ምግብ ተስተካክሏል' : 'Dish updated');
    } else {
      await supabase.from('menu_items').insert(payload);
      showToast(lang === 'am' ? 'አዲስ ምግብ ተጨምሯል' : 'New dish added');
    }

    setIsDishModalOpen(false);
    onUpdate();
  };

  // Delete Dish
  const handleDeleteDish = async (id) => {
    if (!window.confirm(lang === 'am' ? 'እርግጠኛ ነዎት ይህን ምግብ መሰረዝ ይፈልጋሉ?' : 'Are you sure you want to delete this dish?')) return;
    await supabase.from('menu_items').delete().eq('id', id).eq('restaurant_id', restaurant.id);
    setIsDishModalOpen(false);
    showToast(lang === 'am' ? 'ምግብ ተሰርዟል' : 'Dish deleted');
    onUpdate();
  };

  // Toggle Dish Availability Inline
  const toggleStockStatus = async (dish) => {
    const nextStatus = !dish.is_available;
    await supabase.from('menu_items').update({ is_available: nextStatus }).eq('id', dish.id);
    showToast(nextStatus ? (lang === 'am' ? 'ምግብ አለ ተብሏል' : 'Marked In Stock') : (lang === 'am' ? 'ምግብ አልቋል (86ed)' : 'Marked 86ed'));
    onUpdate();
  };

  // Category Modal Handlers
  const openCategoryModal = (cat = null) => {
    if (cat) {
      setEditingCat(cat);
      setCatNameEn(cat.name_en || '');
      setCatNameAmh(cat.name_am || '');
      setCatOrder(cat.display_order || categories.length);
    } else {
      setEditingCat(null);
      setCatNameEn('');
      setCatNameAmh('');
      setCatOrder(categories.length + 1);
    }
    setIsCatModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catNameEn.trim()) return;

    const payload = {
      restaurant_id: restaurant.id,
      name_en: catNameEn.trim(),
      name_am: catNameAmh.trim(),
      display_order: parseInt(catOrder, 10) || 1
    };

    if (editingCat) {
      await supabase.from('categories').update(payload).eq('id', editingCat.id);
      showToast(lang === 'am' ? 'ምድብ ተስተካክሏል' : 'Category updated');
    } else {
      await supabase.from('categories').insert(payload);
      showToast(lang === 'am' ? 'አዲስ ምድብ ተፈጥሯል' : 'Category created');
    }

    setIsCatModalOpen(false);
    onUpdate();
  };

  const handleDeleteCategory = async (catId) => {
    if (!window.confirm(lang === 'am' ? 'ይህንን ምድብ መሰረዝ ይፈልጋሉ?' : 'Delete this category?')) return;
    const { error } = await supabase.from('categories').delete().eq('id', catId).eq('restaurant_id', restaurant.id);
    if (error) {
      alert(lang === 'am' ? 'ምድቡን መሰረዝ አልተቻለም (ንቁ ምግቦች ይዟል)' : 'Cannot delete category with active dishes');
    } else {
      showToast(lang === 'am' ? 'ምድብ ተሰርዟል' : 'Category deleted');
      onUpdate();
    }
  };

  // QR Stand PNG Downloader
  const downloadSingleQR = (tableNo) => {
    const svg = document.getElementById(`qr-code-svg-${tableNo}`);
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    
    img.onload = () => {
      canvas.width = 400;
      canvas.height = 400;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 20, 20, 360, 360);
      const pngFile = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${restaurant?.name || 'ZOM'}-Table-${tableNo}-QR.png`;
      link.href = pngFile;
      link.click();
    };
    const safeBtoa = (str) => {
      return window.btoa(
        encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => {
          return String.fromCharCode(parseInt(p1, 16));
        })
      );
    };
    img.src = 'data:image/svg+xml;base64,' + safeBtoa(svgData);
  };

  return (
    <div className="space-y-4">
      {/* SUB-TAB SWITCHER */}
      <div className="p-1 bg-gray-200/80 rounded-2xl flex items-center gap-1 no-print">
        <button
          onClick={() => setSubTab('menu')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 ${
            subTab === 'menu' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          <span>{lang === 'am' ? 'የምግብ ዝርዝር' : 'Menu & Items'}</span>
        </button>
        <button
          onClick={() => setSubTab('tables')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 ${
            subTab === 'tables' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <QRCodeSVG value="preview" className="w-3.5 h-3.5" />
          <span>{lang === 'am' ? 'የጠረጴዛ QR ማመንጫ' : 'Table QRs Studio'}</span>
        </button>
      </div>

      {/* SUB-SECTION 1: MENU MANAGEMENT */}
      {subTab === 'menu' && (
        <div className="space-y-4">
          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => openCategoryModal()}
              className="bg-[#fff6f2] hover:bg-[#ffece4] text-[#ea580c] font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 transition border border-orange-200/60 active:scale-[0.98]"
            >
              <FolderPlus className="w-4 h-4" />
              <span>{lang === 'am' ? 'አዲስ ምድብ' : 'New Category'}</span>
            </button>
            <button
              onClick={() => openDishModal()}
              className="bg-[#ea580c] hover:bg-[#d94806] text-white font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm shadow-orange-500/20 transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'am' ? 'ምግብ ጨምር' : 'Add Dish'}</span>
            </button>
          </div>

          {/* Total Menu Items Secondary Summary Badge */}
          <div className="bg-white border border-gray-200/80 rounded-2xl px-4 py-2.5 flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-orange-500" />
              <span className="text-xs font-bold text-gray-700">
                {lang === 'am' 
                  ? `ጠቅላላ ምግቦች፡ ${menuItems.length} በ ${categories.length} ምድቦች ውስጥ` 
                  : `Total Items: ${menuItems.length} across ${categories.length} categories`}
              </span>
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
              {menuItems.length} {lang === 'am' ? 'ምግቦች' : 'Items'}
            </span>
          </div>

          {/* Categories Filter Bar */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsManageCatsModalOpen(true)}
              title={lang === 'am' ? 'ምድቦችን አስተዳድር' : 'Manage Categories'}
              className="shrink-0 bg-white border border-gray-200 hover:border-gray-400 text-gray-600 p-2.5 rounded-xl transition active:scale-95 shadow-2xs flex items-center justify-center"
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 flex-1">
              <button
                onClick={() => setActiveCategory('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                  activeCategory === 'all' 
                    ? 'bg-gray-900 text-white shadow-xs' 
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                {lang === 'am' ? 'ሁሉም' : 'All'}
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                    activeCategory === cat.id 
                      ? 'bg-gray-900 text-white shadow-xs' 
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {cat.name_en} {cat.name_am ? `(${cat.name_am})` : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Meta header */}
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
              {lang === 'am' ? 'ሁኔታውን ለመቀየር ባጁን ይጫኑ' : 'Tap badge to toggle stock'}
            </span>
            <span className="text-xs font-bold text-gray-500">
              {filteredDishes.length} {lang === 'am' ? 'ምግቦች' : 'dishes'}
            </span>
          </div>

          {/* Dishes List */}
          <div className="space-y-2.5">
            {filteredDishes.map(dish => (
              <div 
                key={dish.id} 
                className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs flex items-center justify-between gap-3 hover:border-orange-200 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                    {dish.image_url ? (
                      <img src={dish.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Utensils className="w-5 h-5 text-gray-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold text-gray-900 truncate">
                      {dish.name_en} {dish.name_am ? <span className="text-gray-400 font-semibold text-xs ml-1">({dish.name_am})</span> : null}
                    </h4>
                    <span className="text-xs font-black text-orange-600 block mt-0.5">
                      {dish.price} Br
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => toggleStockStatus(dish)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition active:scale-95 ${
                      dish.is_available 
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100' 
                        : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                    }`}
                  >
                    {dish.is_available ? 'IN STOCK' : '86ED'}
                  </button>
                  <button
                    onClick={() => openDishModal(dish)}
                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {filteredDishes.length === 0 && (
              <div className="text-center py-8 bg-white rounded-2xl border border-gray-200 p-6 space-y-2">
                <Utensils className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-xs font-bold text-gray-400">
                  {lang === 'am' ? 'በዚህ ምድብ ምንም ምግብ አልተገኘም' : 'No menu dishes found in this category'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-SECTION 2: TABLE QR STUDIO */}
      {subTab === 'tables' && (
        <div className="space-y-4">
          {/* Studio Header Card */}
          <div className="bg-white border border-gray-200/80 rounded-2xl p-4 shadow-2xs space-y-3 no-print">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  {lang === 'am' ? 'የጠረጴዛ QR ማመንጫ እና ዲዛይን' : 'Table QR Generator & Studio'}
                </h3>
                <p className="text-xs text-gray-400">
                  {lang === 'am' ? 'የተሟላ የብራንድ ዲዛይን ያላቸው ኮዶች' : 'Branded, scannable acrylic stands'}
                </p>
              </div>
              <button
                onClick={() => {
                  const nextNo = tablesList.length + 1;
                  setTablesList(prev => [...prev, nextNo]);
                  showToast(lang === 'am' ? `ጠረጴዛ ${nextNo} ተጨምሯል` : `Table ${nextNo} added`);
                }}
                className="bg-[#ea580c] hover:bg-[#d94806] text-white font-bold text-xs px-3 py-2 rounded-xl transition active:scale-95 flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'am' ? 'ጨምር' : 'Add'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setIsQrCustomizerOpen(true)}
                className="bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 text-xs font-bold py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Wand2 className="w-3.5 h-3.5 text-orange-600" />
                <span>{lang === 'am' ? 'QR ዲዛይን ቀይር' : 'Design QR Styles'}</span>
              </button>
              <button
                onClick={() => window.print()}
                className="bg-gray-900 hover:bg-black text-white font-bold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'am' ? 'ሁሉንም አትም' : 'Print All QRs'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 text-gray-500 font-semibold px-1">
              <button
                onClick={() => {
                  const input = prompt(lang === 'am' ? 'የጠረጴዛዎች ብዛት ያስገቡ (ለምሳሌ፡ 20):' : 'Enter total tables count (e.g. 20):', '15');
                  const count = parseInt(input, 10);
                  if (!isNaN(count) && count > 0) {
                    setTablesList(Array.from({ length: count }, (_, i) => i + 1));
                    showToast(lang === 'am' ? `${count} ጠረጴዛዎች ተዘጋጅተዋል` : `${count} tables configured`);
                  }
                }}
                className="hover:text-orange-600 flex items-center gap-1 transition"
              >
                <Sparkles className="w-3 h-3 text-orange-500" />
                <span>{lang === 'am' ? 'የጅምላ ጠረጴዛዎች ማመንጫ (1-N)' : 'Quick Bulk Setup (1-N)'}</span>
              </button>
              <span className="text-gray-400">{tablesList.length} tables</span>
            </div>
          </div>

          {/* BRANDED QR CARDS GRID (Acrylic Stand Style) */}
          <div id="printableQrArea" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tablesList.map(tableNo => {
              const tableUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/${restaurant?.slug || ''}/menu?table=${tableNo}`;
              return (
                <div 
                  key={tableNo} 
                  className="bg-white border-2 border-gray-200/90 rounded-3xl p-5 shadow-xs flex flex-col items-center text-center relative overflow-hidden qr-print-card group hover:border-orange-500 transition-colors"
                >
                  {/* Decorative top accent line */}
                  <div 
                    className="absolute top-0 left-0 right-0 h-2" 
                    style={{ backgroundColor: qrConfig.accentColor }} 
                  />

                  <div className="pt-1 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 block">
                      {qrConfig.restaurantName}
                    </span>
                    <h3 className="text-lg font-black text-gray-900 tracking-tight mt-0.5">
                      TABLE {tableNo < 10 ? `0${tableNo}` : tableNo}
                    </h3>
                  </div>

                  {/* QR Box */}
                  <div className="p-3 bg-white rounded-2xl border border-gray-100 shadow-xs mb-2 flex items-center justify-center">
                    <QRCodeSVG
                      id={`qr-code-svg-${tableNo}`}
                      value={tableUrl}
                      size={180}
                      fgColor={qrConfig.fgColor}
                      level="H"
                      includeMargin={false}
                    />
                  </div>

                  {/* Dynamic Table URL Display */}
                  <div className="w-full mb-3 px-2">
                    <a
                      href={tableUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] font-mono text-gray-500 hover:text-orange-600 transition break-all line-clamp-1 block underline decoration-gray-300"
                      title={tableUrl}
                    >
                      {tableUrl}
                    </a>
                  </div>

                  {/* Tagline */}
                  <div className="space-y-0.5 mb-3">
                    <p className="text-[11px] font-extrabold text-gray-800 leading-tight">
                      {qrConfig.taglineEn}
                    </p>
                    <p className="text-[10px] font-bold text-orange-600">
                      {qrConfig.taglineAmh}
                    </p>
                  </div>

                  {/* Single Download / Print Actions */}
                  <div className="w-full flex items-center gap-2 pt-2 border-t border-gray-100 no-print">
                    <button
                      onClick={() => downloadSingleQR(tableNo)}
                      className="flex-1 py-1.5 px-2 bg-gray-50 hover:bg-orange-50 hover:text-orange-600 text-gray-700 rounded-xl text-[11px] font-bold border border-gray-200 transition flex items-center justify-center gap-1 active:scale-95"
                    >
                      <Download className="w-3 h-3" />
                      <span>PNG</span>
                    </button>
                    <button
                      onClick={() => window.print()}
                      className="flex-1 py-1.5 px-2 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-[11px] font-bold border border-gray-200 transition flex items-center justify-center gap-1 active:scale-95"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DISH MODAL */}
      {isDishModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {editingDish ? (lang === 'am' ? 'ምግብ አዘምን' : 'Edit Menu Item') : (lang === 'am' ? 'ምግብ ጨምር' : 'Add Menu Item')}
              </h3>
              <button onClick={() => setIsDishModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form id="dishForm" onSubmit={handleSaveDish} className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ስም (እንግሊዝኛ)' : 'Title (EN)'}
                  </label>
                  <input 
                    type="text" 
                    required 
                    value={dishTitleEn} 
                    onChange={e => setDishTitleEn(e.target.value)} 
                    placeholder="e.g. Doro Wat" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ስም (አማርኛ)' : 'Title (AMH)'}
                  </label>
                  <input 
                    type="text" 
                    value={dishTitleAmh} 
                    onChange={e => setDishTitleAmh(e.target.value)} 
                    placeholder="ለምሳሌ፡ ዶሮ ወጥ" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ዋጋ (ብር)' : 'Price (ETB)'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="0" 
                    required 
                    value={dishPrice} 
                    onChange={e => setDishPrice(e.target.value)} 
                    placeholder="0.00" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ምድብ' : 'Category'}
                  </label>
                  <select 
                    value={dishCategory} 
                    onChange={e => setDishCategory(e.target.value)} 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name_en} {c.name_am ? `(${c.name_am})` : ''}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Image Upload Box */}
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የምስል አድራሻ እና ጭነት' : 'Image & Photo Upload'}
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center overflow-hidden relative group">
                    {dishImageUrl ? (
                      <>
                        <img src={dishImageUrl} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setDishImageUrl('')}
                          className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition text-xs font-bold"
                          title={lang === 'am' ? 'ምስል አስወግድ' : 'Remove Image'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <ImageIcon className="w-5 h-5 text-gray-400" />
                    )}
                  </div>
                  <input 
                    type="text" 
                    value={dishImageUrl} 
                    onChange={e => setDishImageUrl(e.target.value)} 
                    placeholder={lang === 'am' ? 'የምስል ኤችቲቲፒኤስ አድራሻ (አማራጭ)...' : 'Optional image URL (https://...)'} 
                    className="flex-1 bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-orange-500"
                  />
                  <label className="px-3.5 py-2.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl text-xs font-bold cursor-pointer text-[#ea580c] flex items-center gap-1.5 shrink-0 transition active:scale-95">
                    {uploadingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ea580c]" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingImage ? (lang === 'am' ? 'እየተጫነ...' : 'Uploading...') : (lang === 'am' ? '📷 ፎቶ ጫን' : '📷 Upload Photo')}</span>
                    <input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, 'dishes')} disabled={uploadingImage} className="hidden" />
                  </label>
                </div>
                {uploadingImage && (
                  <p className="text-[11px] font-bold text-orange-600 mt-1.5 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {lang === 'am' ? 'ምስል እየተቀነሰ እና እየተጫነ ነው...' : 'Compressing & Uploading image...'}
                  </p>
                )}
                {dishImageUrl && !uploadingImage && (
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      {lang === 'am' ? 'ምስል ተያይዟል' : 'Image attached'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDishImageUrl('')}
                      className="text-[10px] font-bold text-red-500 hover:underline flex items-center gap-0.5"
                    >
                      <X className="w-3 h-3" />
                      {lang === 'am' ? 'አስወግድ' : 'Remove'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የእቃ ሁኔታ' : 'Stock Status'}
                </label>
                <select 
                  value={dishStatus} 
                  onChange={e => setDishStatus(e.target.value)} 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                >
                  <option value="IN STOCK">IN STOCK (አለ / ይገኛል)</option>
                  <option value="86ED">86ED (አልቋል / Out of stock)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'መግለጫ (አማራጭ)' : 'Description (Optional)'}
                </label>
                <textarea 
                  rows={2} 
                  value={dishDesc} 
                  onChange={e => setDishDesc(e.target.value)} 
                  placeholder="..." 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
            </form>

            <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-100 flex items-center gap-2 shrink-0">
              <button 
                type="submit" 
                form="dishForm" 
                className="flex-1 bg-[#ea580c] hover:bg-[#d94806] active:scale-[0.98] text-white font-bold py-2.5 rounded-xl transition shadow-xs text-sm"
              >
                {lang === 'am' ? 'ምግብ አስቀምጥ' : 'Save Dish'}
              </button>
              {editingDish && (
                <button 
                  type="button" 
                  onClick={() => handleDeleteDish(editingDish.id)} 
                  className="bg-red-100 hover:bg-red-200 text-red-700 font-bold px-4 py-2.5 rounded-xl transition text-sm active:scale-95"
                >
                  {lang === 'am' ? 'ሰርዝ' : 'Delete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY MODAL */}
      {isCatModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {editingCat ? (lang === 'am' ? 'ምድብ አዘምን' : 'Edit Category') : (lang === 'am' ? 'አዲስ ምድብ' : 'Add Category')}
              </h3>
              <button onClick={() => setIsCatModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'ስም (እንግሊዝኛ)' : 'Name (EN)'}
                </label>
                <input 
                  type="text" 
                  required 
                  value={catNameEn} 
                  onChange={e => setCatNameEn(e.target.value)} 
                  placeholder="e.g. Hot Drinks" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'ስም (አማርኛ)' : 'Name (AMH)'}
                </label>
                <input 
                  type="text" 
                  value={catNameAmh} 
                  onChange={e => setCatNameAmh(e.target.value)} 
                  placeholder="ለምሳሌ፡ ትኩስ መጠጦች" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'ቅደም ተከተል' : 'Display Order'}
                </label>
                <input 
                  type="number" 
                  min="1" 
                  value={catOrder} 
                  onChange={e => setCatOrder(e.target.value)} 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-gray-900 hover:bg-black text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'አስቀምጥ' : 'Save'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setIsCatModalOpen(false)} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE CATEGORIES MODAL */}
      {isManageCatsModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'ምድቦችን አስተዳድር' : 'Manage Categories'}
              </h3>
              <button onClick={() => setIsManageCatsModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {categories.map(cat => (
                <div key={cat.id} className="p-3 bg-gray-50 rounded-2xl border border-gray-100 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">{cat.name_en}</h4>
                    <span className="text-xs text-gray-400">{cat.name_am || 'No Amharic label'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => {
                        setIsManageCatsModalOpen(false);
                        openCategoryModal(cat);
                      }}
                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 shrink-0">
              <button 
                onClick={() => {
                  setIsManageCatsModalOpen(false);
                  openCategoryModal();
                }}
                className="w-full bg-orange-600 text-white font-bold py-2.5 rounded-xl text-sm hover:bg-orange-700 transition"
              >
                {lang === 'am' ? '+ አዲስ ምድብ ጨምር' : '+ Add New Category'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR CUSTOMIZER MODAL */}
      {isQrCustomizerOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-orange-500" />
                <h3 className="text-base font-bold text-gray-900">
                  {lang === 'am' ? 'የQR ዲዛይን እና ቀለማት' : 'QR Branding & Colors'}
                </h3>
              </div>
              <button onClick={() => setIsQrCustomizerOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Color themes presets */}
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-2 uppercase tracking-wider">
                  {lang === 'am' ? 'የቀለም ገጽታዎች' : 'Color Themes'}
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { fg: '#111827', accent: '#ea580c' },
                    { fg: '#ea580c', accent: '#ea580c' },
                    { fg: '#047857', accent: '#059669' },
                    { fg: '#1e3a8a', accent: '#2563eb' },
                    { fg: '#831843', accent: '#db2777' },
                  ].map((thm, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setQrConfig(c => ({ ...c, fgColor: thm.fg, accentColor: thm.accent }))}
                      className="h-9 rounded-xl border border-gray-200 flex items-center justify-center bg-white hover:border-gray-400 transition"
                    >
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: thm.fg }} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የQR ኮድ ቀለም' : 'QR Code Color'}
                  </label>
                  <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5">
                    <input 
                      type="color" 
                      value={qrConfig.fgColor} 
                      onChange={e => setQrConfig(c => ({ ...c, fgColor: e.target.value }))}
                      className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                    />
                    <span className="text-xs font-mono font-bold text-gray-700">{qrConfig.fgColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የካርድ ድምቀት ቀለም' : 'Card Accent'}
                  </label>
                  <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5">
                    <input 
                      type="color" 
                      value={qrConfig.accentColor} 
                      onChange={e => setQrConfig(c => ({ ...c, accentColor: e.target.value }))}
                      className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                    />
                    <span className="text-xs font-mono font-bold text-gray-700">{qrConfig.accentColor}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የምግብ ቤቱ ስም (ራስጌ)' : 'Restaurant Name (Header)'}
                </label>
                <input 
                  type="text" 
                  value={qrConfig.restaurantName} 
                  onChange={e => setQrConfig(c => ({ ...c, restaurantName: e.target.value }))}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'መሪ ቃል (እንግሊዝኛ)' : 'Tagline (EN)'}
                  </label>
                  <input 
                    type="text" 
                    value={qrConfig.taglineEn} 
                    onChange={e => setQrConfig(c => ({ ...c, taglineEn: e.target.value }))}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'መሪ ቃል (አማርኛ)' : 'Tagline (AMH)'}
                  </label>
                  <input 
                    type="text" 
                    value={qrConfig.taglineAmh} 
                    onChange={e => setQrConfig(c => ({ ...c, taglineAmh: e.target.value }))}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 shrink-0">
              <button 
                type="button" 
                onClick={() => {
                  setIsQrCustomizerOpen(false);
                  showToast(lang === 'am' ? 'ዲዛይን ተቀምጧል' : 'QR styles updated');
                }}
                className="w-full bg-gray-900 hover:bg-black text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-98"
              >
                {lang === 'am' ? 'ተግብር እና ዝጋ' : 'Apply & Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// SECTION 3: INVENTORY (RAW INGREDIENTS & PURCHASES)
// =============================================================================
function InventorySection({ restaurant, inventory = [], onUpdate, lang, showToast }) {
  const [activeCategory, setActiveCategory] = useState('All');
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isRestockModalOpen, setIsRestockModalOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustTargetItem, setAdjustTargetItem] = useState(null);

  // Form states
  const [ingNameEn, setIngNameEn] = useState('');
  const [ingNameAmh, setIngNameAmh] = useState('');
  const [ingCategory, setIngCategory] = useState('Grains & Spices');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingCurrentStock, setIngCurrentStock] = useState('');
  const [ingMinAlert, setIngMinAlert] = useState('');
  const [ingUnitPrice, setIngUnitPrice] = useState('');

  // Restock form
  const [restockItem, setRestockItem] = useState(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockCost, setRestockCost] = useState('');
  const [restockSupplier, setRestockSupplier] = useState('');
  const [restockTender, setRestockTender] = useState('Cash');

  // Adjust form
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('Daily Kitchen Prep');

  const stockCategories = ['Grains & Spices', 'Meat & Poultry', 'Dairy & Liquids', 'Produce & Vegetables', 'Packaging'];

  // Metrics
  const totalAssetValue = useMemo(() => {
    return inventory.reduce((sum, item) => sum + ((Number(item.current_stock) || 0) * (Number(item.unit_cost) || 0)), 0);
  }, [inventory]);

  const lowStockCount = useMemo(() => {
    return inventory.filter(i => Number(i.current_stock) <= Number(i.min_threshold)).length;
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    if (activeCategory === 'All') return inventory;
    if (activeCategory === 'LOW') return inventory.filter(i => Number(i.current_stock) <= Number(i.min_threshold));
    return inventory.filter(i => i.category === activeCategory);
  }, [inventory, activeCategory]);

  const openItemModal = (item = null) => {
    if (item) {
      setEditingItem(item);
      setIngNameEn(item.item_name || '');
      setIngNameAmh(item.name_am || '');
      setIngCategory(item.category || 'Grains & Spices');
      setIngUnit(item.unit_type || 'kg');
      setIngCurrentStock(item.current_stock?.toString() || '0');
      setIngMinAlert(item.min_threshold?.toString() || '5');
      setIngUnitPrice(item.unit_cost?.toString() || '0');
    } else {
      setEditingItem(null);
      setIngNameEn('');
      setIngNameAmh('');
      setIngCategory('Grains & Spices');
      setIngUnit('kg');
      setIngCurrentStock('');
      setIngMinAlert('5');
      setIngUnitPrice('');
    }
    setIsItemModalOpen(true);
  };

  const handleSaveIngredient = async (e) => {
    e.preventDefault();
    if (!ingNameEn.trim()) return;

    const payload = {
      restaurant_id: restaurant.id,
      item_name: ingNameEn.trim(),
      category: ingCategory,
      unit_type: ingUnit,
      current_stock: parseFloat(ingCurrentStock) || 0,
      min_threshold: parseFloat(ingMinAlert) || 0,
      unit_cost: parseFloat(ingUnitPrice) || 0
    };

    if (editingItem) {
      await supabase.from('inventory_items').update(payload).eq('id', editingItem.id);
      showToast(lang === 'am' ? 'ጥሬ እቃ ተስተካክሏል' : 'Ingredient updated');
    } else {
      await supabase.from('inventory_items').insert(payload);
      showToast(lang === 'am' ? 'አዲስ ጥሬ እቃ ተመዝግቧል' : 'Ingredient added');
    }

    setIsItemModalOpen(false);
    onUpdate();
  };

  const handleDeleteIngredient = async (id) => {
    if (!window.confirm(lang === 'am' ? 'እርግጠኛ ነዎት ይህን ጥሬ እቃ መሰረዝ ይፈልጋሉ?' : 'Delete this inventory item?')) return;
    await supabase.from('inventory_items').delete().eq('id', id).eq('restaurant_id', restaurant.id);
    setIsItemModalOpen(false);
    showToast(lang === 'am' ? 'ጥሬ እቃ ተሰርዟል' : 'Item deleted');
    onUpdate();
  };

  // 1. Restock purchase execution (Atomic mutation + expense logging)
  const handleConfirmRestock = async (e) => {
    e.preventDefault();
    if (!restockItem || !restockQty || !restockCost) return;

    const qty = parseFloat(restockQty) || 0;
    const costPerUnit = parseFloat(restockCost) || 0;

    const { data, error } = await supabase.rpc('adjust_inventory_stock', {
      p_item_id: restockItem.id,
      p_restaurant_id: restaurant.id,
      p_delta: qty, // Positive delta adds to stock
      p_unit_cost: costPerUnit,
      p_log_expense: true,
      p_expense_title: `Restock: ${restockItem.item_name} (${qty} ${restockItem.unit_type})`,
      p_payment_method: restockTender || 'Cash'
    });

    if (error) {
      alert(`Restock failed: ${error.message}`);
      return;
    }

    showToast(lang === 'am' ? `ግዢ ተመዝግቧል (+${qty} ${restockItem.unit_type})` : `Restock purchase saved (+${qty} ${restockItem.unit_type})`);
    setIsRestockModalOpen(false);
    setRestockItem(null);
    setRestockQty('');
    setRestockCost('');
    onUpdate();
  };

  // 2. Adjust stock handler (Absolute adjustment converted to atomic delta)
  const handleSaveStockAdjustment = async (e) => {
    e.preventDefault();
    if (!adjustTargetItem || adjustQty === '') return;

    const targetQty = parseFloat(adjustQty) || 0;
    const currentStock = Number(adjustTargetItem.current_stock) || 0;
    const delta = targetQty - currentStock;

    const { error } = await supabase.rpc('adjust_inventory_stock', {
      p_item_id: adjustTargetItem.id,
      p_restaurant_id: restaurant.id,
      p_delta: delta,
      p_log_expense: false,
      p_reason: adjustReason,
      p_logged_by: (typeof currentStaff !== 'undefined' ? currentStaff?.name : null) || 'Admin'
    });

    if (error) {
      alert(`Adjustment failed: ${error.message}`);
      return;
    }

    showToast(lang === 'am' ? 'የክምችት መጠን ተስተካክሏል' : 'Stock level updated');
    setIsAdjustModalOpen(false);
    setAdjustTargetItem(null);
    onUpdate();
  };

  return (
    <div className="space-y-4">
      {/* Top Actions */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => {
            if (inventory.length === 0) return alert('Add ingredients first');
            setRestockItem(inventory[0]);
            setRestockCost(inventory[0].unit_cost?.toString() || '');
            setIsRestockModalOpen(true);
          }}
          className="bg-[#ea580c] hover:bg-[#d94806] text-white font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm shadow-orange-500/20 transition active:scale-[0.98]"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>{lang === 'am' ? '+ ግዢ መዝግብ' : '+ Record Purchase'}</span>
        </button>
        <button
          onClick={() => openItemModal()}
          className="bg-[#fff6f2] hover:bg-[#ffece4] text-[#ea580c] font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 transition border border-orange-200/60 active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'am' ? 'አዲስ ጥሬ እቃ' : 'New Ingredient'}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            {lang === 'am' ? 'አጠቃላይ ዋጋ' : 'Total Value'}
          </span>
          <h4 className="text-sm font-extrabold text-gray-900 mt-0.5">{totalAssetValue.toLocaleString()} Br</h4>
        </div>
        <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            {lang === 'am' ? 'ጥሬ እቃዎች' : 'Tracked Items'}
          </span>
          <h4 className="text-sm font-extrabold text-gray-900 mt-0.5">{inventory.length} items</h4>
        </div>
        <div 
          onClick={() => setActiveCategory(s => s === 'LOW' ? 'All' : 'LOW')}
          className={`border rounded-2xl p-3 text-center cursor-pointer active:scale-95 transition ${
            activeCategory === 'LOW' ? 'bg-red-600 text-white border-red-600' : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase tracking-wider block ${activeCategory === 'LOW' ? 'text-white' : 'text-red-600'}`}>
            {lang === 'am' ? 'ያለቁ / አነስተኛ' : 'Low Alerts'}
          </span>
          <h4 className="text-sm font-extrabold mt-0.5">{lowStockCount} items</h4>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          onClick={() => setActiveCategory('All')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap active:scale-95 ${
            activeCategory === 'All' ? 'bg-gray-900 text-white shadow-xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
          }`}
        >
          {lang === 'am' ? 'ሁሉም' : 'All'}
        </button>
        {stockCategories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap active:scale-95 ${
              activeCategory === cat ? 'bg-gray-900 text-white shadow-xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Inventory Items List */}
      <div className="space-y-2.5">
        {filteredInventory.map(item => {
          const isLow = Number(item.current_stock) <= Number(item.min_threshold);
          return (
            <div 
              key={item.id} 
              className="bg-white border border-gray-200/80 rounded-2xl p-3.5 shadow-2xs space-y-2.5 hover:border-orange-200 transition"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-extrabold text-gray-900">{item.item_name}</h4>
                  <span className="text-[11px] text-gray-400 font-semibold">{item.category} • {item.unit_cost} Br/{item.unit_type}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                  isLow ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {isLow ? 'LOW STOCK' : 'HEALTHY'}
                </span>
              </div>

              {/* Stock Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-gray-700">{item.current_stock} {item.unit_type}</span>
                  <span className="text-gray-400 text-[10px]">Min Alert: {item.min_threshold} {item.unit_type}</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full transition-all duration-300 ${isLow ? 'bg-red-500' : 'bg-emerald-500'}`} 
                    style={{ width: `${Math.min(100, Math.max(8, (Number(item.current_stock) / (Number(item.min_threshold) * 2 || 1)) * 100))}%` }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                <button
                  onClick={() => {
                    setAdjustTargetItem(item);
                    setAdjustQty(item.current_stock?.toString() || '0');
                    setIsAdjustModalOpen(true);
                  }}
                  className="flex-1 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 active:scale-95"
                >
                  <Sliders className="w-3 h-3" />
                  <span>{lang === 'am' ? 'አስተካክል' : 'Adjust'}</span>
                </button>
                <button
                  onClick={() => {
                    setRestockItem(item);
                    setRestockCost(item.unit_cost?.toString() || '');
                    setIsRestockModalOpen(true);
                  }}
                  className="flex-1 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 active:scale-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>{lang === 'am' ? 'ግዢ ጨምር' : 'Restock'}</span>
                </button>
                <button
                  onClick={() => openItemModal(item)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {filteredInventory.length === 0 && (
          <div className="text-center py-8 bg-white rounded-2xl border border-gray-200 p-6 space-y-2">
            <Boxes className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-xs font-bold text-gray-400">
              {lang === 'am' ? 'ምንም ጥሬ እቃ አልተገኘም' : 'No inventory items in this filter'}
            </p>
          </div>
        )}
      </div>

      {/* RESTOCK MODAL */}
      {isRestockModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'አዲስ ግዢ መዝግብ' : 'Record New Purchase'}
              </h3>
              <button onClick={() => setIsRestockModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleConfirmRestock} className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የሚገዛውን ጥሬ እቃ ይምረጡ' : 'Select Ingredient'}
                </label>
                <select
                  value={restockItem?.id || ''}
                  onChange={e => {
                    const sel = inventory.find(i => i.id === e.target.value);
                    if (sel) {
                      setRestockItem(sel);
                      setRestockCost(sel.unit_cost?.toString() || '');
                    }
                  }}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                >
                  {inventory.map(i => (
                    <option key={i.id} value={i.id}>{i.item_name} ({i.unit_type})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የተገዛው መጠን' : 'Quantity Purchased'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input 
                      type="number" 
                      step="any" 
                      min="0.1" 
                      required 
                      value={restockQty} 
                      onChange={e => setRestockQty(e.target.value)}
                      placeholder="0" 
                      className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                    />
                    <span className="text-xs font-bold text-gray-500">{restockItem?.unit_type || 'kg'}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የአንዱ ዋጋ (ብር)' : 'Cost / Unit (ETB)'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="0" 
                    required 
                    value={restockCost} 
                    onChange={e => setRestockCost(e.target.value)}
                    placeholder="0.00" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                  />
                </div>
              </div>

              {/* Calculated Total Cost Display */}
              <div className="p-3 bg-orange-50/70 border border-orange-100 rounded-xl flex items-center justify-between">
                <span className="text-xs font-bold text-orange-800">
                  {lang === 'am' ? 'ጠቅላላ የወጣው ወጪ:' : 'Total Purchasing Cost:'}
                </span>
                <span className="text-sm font-extrabold text-orange-600">
                  {((parseFloat(restockQty) || 0) * (parseFloat(restockCost) || 0)).toFixed(2)} Br
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የዕቃ አቅራቢ / ገበያ' : 'Supplier / Vendor'}
                </label>
                <input 
                  type="text" 
                  value={restockSupplier} 
                  onChange={e => setRestockSupplier(e.target.value)}
                  placeholder="e.g. Merkato Spice Market" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የተከፈለበት መንገድ' : 'Paid With Tender'}
                </label>
                <select 
                  value={restockTender} 
                  onChange={e => setRestockTender(e.target.value)}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                >
                  <option value="Cash">Cash Register (ጥሬ ገንዘብ)</option>
                  <option value="Telebirr">Telebirr Business</option>
                  <option value="CBE">Commercial Bank of Ethiopia (CBE)</option>
                </select>
              </div>

              <div className="pt-2">
                <button 
                  type="submit" 
                  className="w-full bg-[#ea580c] hover:bg-[#d94806] active:scale-[0.98] text-white font-bold py-2.5 rounded-xl transition shadow-xs text-sm"
                >
                  {lang === 'am' ? 'ግዢውን አረጋግጥ እና ስቶክ ጨምር' : 'Confirm & Add to Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST MODAL */}
      {isAdjustModalOpen && adjustTargetItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'የክምችት መጠን ማስተካከያ' : 'Adjust Stock Level'}
              </h3>
              <button onClick={() => setIsAdjustModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStockAdjustment} className="space-y-3">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between">
                <div>
                  <span className="text-sm font-bold text-gray-900 block">{adjustTargetItem.item_name}</span>
                  <span className="text-xs text-gray-400">Current: {adjustTargetItem.current_stock} {adjustTargetItem.unit_type}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'አዲሱ ትክክለኛ መጠን' : 'New Absolute Quantity'}
                </label>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    step="any" 
                    min="0" 
                    required 
                    value={adjustQty} 
                    onChange={e => setAdjustQty(e.target.value)}
                    className="flex-1 bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                  />
                  <span className="text-sm font-semibold text-gray-600">{adjustTargetItem.unit_type}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የማስተካከያው ምክንያት' : 'Reason for Adjustment'}
                </label>
                <select 
                  value={adjustReason} 
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                >
                  <option value="Daily Kitchen Prep">{lang === 'am' ? 'የዕለት ወጥ ዝግጅት' : 'Daily Kitchen Prep'}</option>
                  <option value="Waste / Spoilage">{lang === 'am' ? 'ብክነት / የተበላሸ' : 'Waste / Spoilage'}</option>
                  <option value="Stock Audit Count">{lang === 'am' ? 'የእቃ ቆጠራ ማስተካከያ' : 'Stock Audit Count'}</option>
                  <option value="Returned Ingredient">{lang === 'am' ? 'የተመለሰ እቃ' : 'Returned Ingredient'}</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-gray-900 hover:bg-black text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'መጠኑን አዘምን' : 'Update Quantity'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setIsAdjustModalOpen(false)} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW INGREDIENT MODAL */}
      {isItemModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {editingItem ? (lang === 'am' ? 'ጥሬ እቃ አዘምን' : 'Edit Ingredient') : (lang === 'am' ? 'አዲስ ጥሬ እቃ መዝግብ' : 'New Ingredient')}
              </h3>
              <button onClick={() => setIsItemModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSaveIngredient} className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ስም (እንግሊዝኛ)' : 'Name (EN)'}
                  </label>
                  <input 
                    type="text" 
                    required 
                    value={ingNameEn} 
                    onChange={e => setIngNameEn(e.target.value)}
                    placeholder="e.g. Red Teff" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ስም (አማርኛ)' : 'Name (AMH)'}
                  </label>
                  <input 
                    type="text" 
                    value={ingNameAmh} 
                    onChange={e => setIngNameAmh(e.target.value)}
                    placeholder="ለምሳሌ፡ ቀይ ጤፍ" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ምድብ' : 'Category'}
                  </label>
                  <select 
                    value={ingCategory} 
                    onChange={e => setIngCategory(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  >
                    {stockCategories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'መለኪያ' : 'Unit'}
                  </label>
                  <select 
                    value={ingUnit} 
                    onChange={e => setIngUnit(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  >
                    <option value="kg">kg (ኪሎግራም)</option>
                    <option value="L">L (ሊትር)</option>
                    <option value="pcs">pcs (ቁራጭ / ፍሬ)</option>
                    <option value="box">box (ሳጥን)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የአሁኑ መጠን' : 'Initial Stock'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="0" 
                    required 
                    value={ingCurrentStock} 
                    onChange={e => setIngCurrentStock(e.target.value)}
                    placeholder="0" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ማስጠንቀቂያ መጠን' : 'Alert Level'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="1" 
                    required 
                    value={ingMinAlert} 
                    onChange={e => setIngMinAlert(e.target.value)}
                    placeholder="5" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የግዢ ዋጋ / መለኪያ (ብር)' : 'Standard Purchase Price (ETB)'}
                </label>
                <input 
                  type="number" 
                  step="any" 
                  min="0" 
                  required 
                  value={ingUnitPrice} 
                  onChange={e => setIngUnitPrice(e.target.value)}
                  placeholder="120.00" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-bold"
                />
              </div>

              <div className="px-1 py-3 border-t border-gray-100 flex items-center gap-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-[#ea580c] hover:bg-[#d94806] active:scale-[0.98] text-white font-bold py-2.5 rounded-xl transition shadow-xs text-sm"
                >
                  {lang === 'am' ? 'ጥሬ እቃ አስቀምጥ' : 'Save Ingredient'}
                </button>
                {editingItem && (
                  <button 
                    type="button" 
                    onClick={() => handleDeleteIngredient(editingItem.id)} 
                    className="bg-red-100 hover:bg-red-200 text-red-700 font-bold px-4 py-2.5 rounded-xl transition text-sm active:scale-95"
                  >
                    {lang === 'am' ? 'ሰርዝ' : 'Delete'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// SECTION 4: STAFF (ROSTER, 4-DIGIT PIN & PERMISSIONS)
// =============================================================================
function StaffSection({ restaurant, staffList = [], onUpdate, lang, showToast }) {
  const [roleFilter, setRoleFilter] = useState('All');
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);

  // Tracks visible staff PINs by staff ID
  const [visiblePins, setVisiblePins] = useState({});

  const togglePinVisibility = (staffId) => {
    setVisiblePins(prev => ({
      ...prev,
      [staffId]: !prev[staffId]
    }));
  };

  // Form states
  const [staffFirstName, setStaffFirstName] = useState('');
  const [staffLastName, setStaffLastName] = useState('');
  const [staffNameAmh, setStaffNameAmh] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState('waiter');
  const [staffPin, setStaffPin] = useState('');
  const [noPin, setNoPin] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredStaff = useMemo(() => {
    if (roleFilter === 'All') return staffList;
    return staffList.filter(s => s.role?.toLowerCase() === roleFilter.toLowerCase());
  }, [staffList, roleFilter]);

  const activeStaffCount = staffList.length;

  const openStaffModal = (member = null) => {
    if (member) {
      setEditingStaff(member);
      const parts = (member.name || '').trim().split(' ');
      setStaffFirstName(parts[0] || '');
      setStaffLastName(parts.slice(1).join(' ') || '');
      setStaffNameAmh(member.name_am || '');
      setStaffPhone(member.phone || '');
      setStaffRole(member.role || 'waiter');
      setStaffPin(member.pin || '');
      setNoPin(member.has_pin === false || !member.pin || String(member.pin).trim() === '');
    } else {
      setEditingStaff(null);
      setStaffFirstName('');
      setStaffLastName('');
      setStaffNameAmh('');
      setStaffPhone('');
      setStaffRole('waiter');
      setStaffPin('');
      setNoPin(false);
    }
    setShowPin(false);
    setIsStaffModalOpen(true);
  };

  const handleGeneratePin = () => {
    const randomPin = Math.floor(1000 + Math.random() * 9000).toString();
    setStaffPin(randomPin);
    setShowPin(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();

    if (!staffFirstName.trim() || !staffLastName.trim()) {
      alert(lang === 'am' ? 'እባክዎ የመጀመሪያ እና የአባት ስም ያስገቡ' : 'Please enter both first and last name.');
      return;
    }

    let pinValue = null;

    if (!noPin) {
      const trimmedPin = staffPin.trim();
      if (!trimmedPin || trimmedPin.length !== 4) {
        alert(lang === 'am' ? 'እባክዎ ባለ 4-አሃዝ ፒን ያስገቡ' : 'Please enter a 4-digit PIN.');
        return;
      }

      // 1. Client-Side Pre-Check (Prevent request if PIN is already taken in this venue)
      const isPinTaken = staffList.some(s => 
        s.pin && String(s.pin).trim() === trimmedPin && (!editingStaff || s.id !== editingStaff.id)
      );
      const matchesAdminPin = String(restaurant?.admin_pin).trim() === trimmedPin;

      if (isPinTaken || matchesAdminPin) {
        alert(
          lang === 'am'
            ? 'ይህ ፒን (PIN) አስቀድሞ በሌላ ሰራተኛ ተይዟል! እባክዎ ሌላ 4-አሃዝ ፒን ይምረጡ።'
            : 'This PIN is already assigned to another staff member. Please choose a different 4-digit PIN.'
        );
        return;
      }

      pinValue = trimmedPin;
    } else {
      pinValue = null;
    }

    setIsSubmitting(true);
    const fullNameEn = `${staffFirstName.trim()} ${staffLastName.trim()}`;

    const payload = {
      restaurant_id: restaurant.id,
      name: fullNameEn,
      name_am: staffNameAmh.trim() || null,
      phone: staffPhone.trim() || null,
      role: staffRole,
      pin: pinValue,
      permissions: editingStaff?.permissions || {
        discount: false,
        void: false,
        financials: false,
        stock: false
      }
    };

    try {
      if (editingStaff) {
        const { error } = await supabase
          .from('staff')
          .update(payload)
          .eq('id', editingStaff.id);

        if (error) throw error;
        showToast(lang === 'am' ? 'ሰራተኛ ተስተካክሏል' : 'Staff member updated', 'success');
      } else {
        const { error } = await supabase
          .from('staff')
          .insert(payload);

        if (error) throw error;
        showToast(lang === 'am' ? 'አዲስ ሰራተኛ ተመዝግቧል' : 'Staff member registered', 'success');
      }

      setIsStaffModalOpen(false);
      onUpdate();
    } catch (err) {
      console.error('Save staff error:', err);
      alert(err.message || 'Failed to save staff member');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteStaff = async (id) => {
    if (!window.confirm(lang === 'am' ? 'እርግጠኛ ነዎት ይህን ሰራተኛ መሰረዝ ይፈልጋሉ?' : 'Delete this staff member?')) return;
    await supabase.from('staff').delete().eq('id', id).eq('restaurant_id', restaurant.id);
    setIsStaffModalOpen(false);
    showToast(lang === 'am' ? 'ሰራተኛ ተሰርዟል' : 'Staff deleted');
    onUpdate();
  };

  const getRoleBadge = (roleName) => {
    switch (roleName?.toLowerCase()) {
      case 'admin':
      case 'manager':
        return { label: 'Manager', color: 'bg-purple-100 text-purple-800' };
      case 'cashier':
        return { label: 'Cashier', color: 'bg-emerald-100 text-emerald-800' };
      case 'kitchen':
        return { label: 'Kitchen', color: 'bg-amber-100 text-amber-800' };
      default:
        return { label: 'Waiter', color: 'bg-blue-100 text-blue-800' };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action */}
      <button
        onClick={() => openStaffModal()}
        className="w-full bg-[#ea580c] hover:bg-[#d94806] text-white font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm shadow-orange-500/20 transition active:scale-[0.98]"
      >
        <UserPlus className="w-4 h-4" />
        <span>{lang === 'am' ? '+ አዲስ ሰራተኛ ጨምር' : '+ Add Team Member'}</span>
      </button>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            {lang === 'am' ? 'ጠቅላላ ሰራተኞች' : 'Total Staff'}
          </span>
          <h4 className="text-sm font-extrabold text-gray-900 mt-0.5">{staffList.length}</h4>
        </div>
        <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
            {lang === 'am' ? 'በስራ ላይ ያሉ' : 'Active on Duty'}
          </span>
          <h4 className="text-sm font-extrabold text-emerald-700 mt-0.5">{activeStaffCount}</h4>
        </div>
        <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            {lang === 'am' ? 'የስራ መደቦች' : 'Roles'}
          </span>
          <h4 className="text-sm font-extrabold text-gray-900 mt-0.5">4 Types</h4>
        </div>
      </div>

      {/* Role Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {['All', 'Waiter', 'Cashier', 'Kitchen', 'Manager'].map(r => (
          <button
            key={r}
            onClick={() => setRoleFilter(r)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap active:scale-95 ${
              roleFilter === r ? 'bg-gray-900 text-white shadow-xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Staff Roster List */}
      <div className="space-y-2.5">
        {filteredStaff.map(member => {
          const badge = getRoleBadge(member.role);
          return (
            <div 
              key={member.id} 
              className="bg-white border border-gray-200/80 rounded-2xl p-3.5 shadow-2xs space-y-2 hover:border-orange-200 transition"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 font-black text-sm flex items-center justify-center border border-orange-100">
                    {member.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-gray-900 leading-tight">
                      {member.name} {member.name_am ? <span className="text-gray-400 text-xs font-semibold ml-1">({member.name_am})</span> : null}
                    </h4>
                    <span className="text-[11px] text-gray-400 font-semibold block">
                      {member.phone || 'No phone set'}
                    </span>
                  </div>
                </div>

                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${badge.color}`}>
                  {badge.label}
                </span>
              </div>

              {/* PIN glance & Action row */}
              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                {(member.has_pin === false || !member.pin || String(member.pin).trim() === '') ? (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 font-medium">
                    {lang === 'am' ? 'ፒን የለም' : 'No PIN'}
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200/80 px-2 py-0.5 rounded-lg">
                    <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-xs font-mono font-bold text-gray-700 tracking-wider">
                      PIN: {visiblePins[member.id] ? member.pin : '••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePinVisibility(member.id)}
                      className="text-gray-400 hover:text-gray-600 p-0.5 ml-0.5 rounded active:scale-95 transition-transform"
                      aria-label={visiblePins[member.id] ? "Hide PIN" : "Show PIN"}
                    >
                      {visiblePins[member.id] ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openStaffModal(member)}
                    className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteStaff(member.id)}
                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredStaff.length === 0 && (
          <div className="text-center py-8 bg-white rounded-2xl border border-gray-200 p-6 space-y-2">
            <Users className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-xs font-bold text-gray-400">
              {lang === 'am' ? 'በዚህ የስራ መደብ ምንም ሰራተኛ አልተገኘም' : 'No staff members under this role'}
            </p>
          </div>
        )}
      </div>

      {/* ADD/EDIT STAFF MODAL */}
      {isStaffModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900">
                {editingStaff ? (lang === 'am' ? 'ሰራተኛ አዘምን' : 'Edit Team Member') : (lang === 'am' ? 'አዲስ ሰራተኛ መዝግብ' : 'Add Team Member')}
              </h3>
              <button onClick={() => setIsStaffModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3">
              {/* First and Last Name Inputs */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የመጀመሪያ ስም *' : 'First Name *'}
                  </label>
                  <input 
                    type="text" 
                    required 
                    value={staffFirstName} 
                    onChange={e => setStaffFirstName(e.target.value)}
                    placeholder="e.g. Almaz" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የአባት ስም *' : 'Last Name *'}
                  </label>
                  <input 
                    type="text" 
                    required 
                    value={staffLastName} 
                    onChange={e => setStaffLastName(e.target.value)}
                    placeholder="e.g. Bekele" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'ሙሉ ስም (አማርኛ)' : 'Full Name (Amharic - Optional)'}
                </label>
                <input 
                  type="text" 
                  value={staffNameAmh} 
                  onChange={e => setStaffNameAmh(e.target.value)}
                  placeholder="ለምሳሌ፡ አልማዝ በቀለ" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ስልክ ቁጥር' : 'Phone Number'}
                  </label>
                  <input 
                    type="tel" 
                    value={staffPhone} 
                    onChange={e => setStaffPhone(e.target.value)}
                    placeholder="0911223344" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የስራ መደብ' : 'Role'}
                  </label>
                  <select 
                    value={staffRole} 
                    onChange={e => setStaffRole(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                  >
                    <option value="waiter">Waiter (Floor)</option>
                    <option value="cashier">Cashier (POS)</option>
                    <option value="kitchen">Kitchen / Cook</option>
                    <option value="manager">Floor Manager</option>
                  </select>
                </div>
              </div>

              {/* 4-Digit PIN */}
              <div>
                <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold mb-2.5 p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                  <input 
                    type="checkbox" 
                    checked={noPin} 
                    onChange={(e) => {
                      setNoPin(e.target.checked);
                      if (e.target.checked) setStaffPin('');
                    }}
                    className="w-4 h-4 rounded text-orange-500 focus:ring-orange-400"
                  />
                  <span className="text-xs font-bold text-gray-700">
                    {lang === 'am' ? 'ፒን አያስፈልግም' : 'No PIN Required'}
                  </span>
                </label>

                {!noPin && (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                        {lang === 'am' ? 'ባለ 4-አሃዝ የሲስተም ፒን (PIN)' : '4-Digit Terminal PIN'}
                      </label>
                      <button 
                        type="button" 
                        onClick={handleGeneratePin} 
                        className="text-[11px] font-bold text-orange-600 hover:text-orange-700"
                      >
                        {lang === 'am' ? 'አዲስ ፒን ፍጠር' : 'Generate PIN'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input 
                        type={showPin ? "text" : "password"} 
                        maxLength={4} 
                        pattern="[0-9]{4}" 
                        required={!noPin} 
                        value={staffPin} 
                        onChange={e => setStaffPin(e.target.value)}
                        placeholder="••••" 
                        className="flex-1 bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-center text-lg font-black tracking-widest focus:outline-none focus:border-orange-500"
                      />
                      <button 
                        type="button" 
                        onClick={() => setShowPin(!showPin)} 
                        className="p-2.5 border border-gray-200 rounded-xl text-gray-500 hover:text-gray-800 transition"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">
                      {lang === 'am' ? 'በታብሌት ወይም በካሳ ላይ ትዕዛዝ ለማስገባት የሚያገልግል' : 'Used to unlock POS tablets and place orders'}
                    </p>
                  </>
                )}

                {noPin && (
                  <p className="text-[10px] text-amber-600 font-medium mt-0.5">
                    {lang === 'am' 
                      ? 'ይህ ሰራተኛ ስሙን ብቻ በመጫን ወደ ተርሚናል ይገባል — ፒን አያስፈልግም።' 
                      : 'This staff member will log in by tapping their name — no PIN entry needed.'}
                  </p>
                )}
              </div>

              <div className="px-1 py-3 border-t border-gray-100 flex items-center gap-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-[#ea580c] hover:bg-[#d94806] active:scale-[0.98] text-white font-bold py-2.5 rounded-xl transition shadow-xs text-sm"
                >
                  {lang === 'am' ? 'ሰራተኛ አስቀምጥ' : 'Save Team Member'}
                </button>
                {editingStaff && (
                  <button 
                    type="button" 
                    onClick={() => handleDeleteStaff(editingStaff.id)} 
                    className="bg-red-100 hover:bg-red-200 text-red-700 font-bold px-4 py-2.5 rounded-xl transition text-sm active:scale-95"
                  >
                    {lang === 'am' ? 'ሰርዝ' : 'Delete'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// SECTION 5: FINANCES (CASH FLOW LEDGER & RECONCILIATION)
// =============================================================================
function FinancesSection({ restaurant, orders = [], expenses = [], onUpdate, lang, showToast }) {
  const [timeFilter, setTimeFilter] = useState('today'); // 'today' | 'week' | 'month' | 'custom'
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);

  const [scopedOrders, setScopedOrders] = useState(null);
  const [scopedExpenses, setScopedExpenses] = useState(null);
  const [loadingScoped, setLoadingScoped] = useState(false);

  const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'expense' | 'income'
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isInflowModalOpen, setIsInflowModalOpen] = useState(false);
  const [isCashAuditModalOpen, setIsCashAuditModalOpen] = useState(false);
  const [isTenderEditModalOpen, setIsTenderEditModalOpen] = useState(false);
  const [selectedTenderKey, setSelectedTenderKey] = useState('telebirr');

  // Expense Form State
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('Raw Food / Market');
  const [expSource, setExpSource] = useState('Cash Register');
  const [expReceipt, setExpReceipt] = useState('');

  // Inflow Form State
  const [inflowDesc, setInflowDesc] = useState('');
  const [inflowAmount, setInflowAmount] = useState('');
  const [inflowDest, setInflowDest] = useState('Cash Register');

  // Cash drawer audit states
  const [countedCash, setCountedCash] = useState('');

  // Calculate active time range boundaries
  const { rangeStartISO, rangeEndISO, startBound, endBound } = useMemo(() => {
    const now = new Date();
    let start = new Date(now);
    let end = new Date(now);

    if (timeFilter === 'today') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (timeFilter === 'week') {
      const day = now.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);
      end = new Date();
    } else if (timeFilter === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = new Date();
    } else if (timeFilter === 'custom') {
      if (startDate) {
        const [sy, sm, sd] = startDate.split('-').map(Number);
        start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
      } else {
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      }
      if (endDate) {
        const [ey, em, ed] = endDate.split('-').map(Number);
        end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
      } else {
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      }
    }

    return {
      rangeStartISO: start.toISOString(),
      rangeEndISO: end.toISOString(),
      startBound: start,
      endBound: end
    };
  }, [timeFilter, startDate, endDate]);

  // Dynamically query orders and expenses/ledger entries within range
  const fetchScopedFinances = useCallback(async () => {
    if (!restaurant?.id) return;
    setLoadingScoped(true);
    try {
      let ordersQuery = supabase
        .from('orders')
        .select('id, total_amount, tip_amount, tip, tax_amount, service_charge, payment_status, payment_method, status, items, created_at, settled_at')
        .eq('restaurant_id', restaurant.id)
        .in('payment_status', ['paid', 'completed'])
        .gte('settled_at', rangeStartISO)
        .lte('settled_at', rangeEndISO);

      const { data: settledOrdersData, error: settledErr } = await ordersQuery;

      let finalOrders = settledOrdersData;
      // Fallback if settled_at column doesn't exist or orders don't populate settled_at
      if (settledErr || !settledOrdersData || settledOrdersData.length === 0) {
        const { data: fallbackOrders } = await supabase
          .from('orders')
          .select('*')
          .eq('restaurant_id', restaurant.id)
          .gte('created_at', rangeStartISO)
          .lte('created_at', rangeEndISO);

        if (fallbackOrders) {
          finalOrders = fallbackOrders.filter(
            o => o.payment_status === 'paid' || o.payment_status === 'completed' || o.status === 'paid' || o.status === 'completed'
          );
        }
      }

      const { data: expData } = await supabase
        .from('expenses')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .gte('created_at', rangeStartISO)
        .lte('created_at', rangeEndISO)
        .order('created_at', { ascending: false });

      if (finalOrders) {
        const validOrders = finalOrders.filter(o => 
          Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
        );
        setScopedOrders(validOrders);
      }
      if (expData) setScopedExpenses(expData);
    } catch (err) {
      console.warn('Error fetching scoped finance data:', err);
    } finally {
      setLoadingScoped(false);
    }
  }, [restaurant?.id, rangeStartISO, rangeEndISO]);

  useEffect(() => {
    fetchScopedFinances();
  }, [fetchScopedFinances, orders, expenses]);

  // Collections calculation from orders within active range
  const paidOrders = useMemo(() => {
    if (scopedOrders !== null) return scopedOrders;
    return orders.filter(o => {
      const isPaid = o.payment_status === 'paid' || o.payment_status === 'completed' || o.status === 'paid' || o.status === 'completed';
      if (!isPaid) return false;
      const ts = o.settled_at || o.created_at;
      if (!ts) return true;
      const d = new Date(ts);
      return d >= startBound && d <= endBound;
    });
  }, [scopedOrders, orders, startBound, endBound]);

  const totalCollections = useMemo(() => {
    return paidOrders.reduce((sum, o) => {
      const itemsSum = o?.items?.reduce((s, i) => s + (Number(i?.price) * Number(i?.quantity) || 0), 0) || 0;
      return sum + (Number(o?.total_amount) || itemsSum || 0);
    }, 0);
  }, [paidOrders]);

  const businessDayExpenses = useMemo(() => {
    if (scopedExpenses !== null) return scopedExpenses;
    return expenses.filter(e => {
      if (!e.created_at && !e.date) return true;
      const d = new Date(e.created_at || e.date);
      return d >= startBound && d <= endBound;
    });
  }, [scopedExpenses, expenses, startBound, endBound]);

  // Expenses & Inflows separated
  const { totalExpenses, totalInflows } = useMemo(() => {
    let exp = 0;
    let inf = 0;
    businessDayExpenses.forEach(item => {
      const amt = Number(item.amount) || 0;
      if (item.category === 'Inflow / Float' || item.category === 'Capital Inflow') {
        inf += amt;
      } else {
        exp += amt;
      }
    });
    return { totalExpenses: exp, totalInflows: inf };
  }, [businessDayExpenses]);

  const netOperatingCash = (totalCollections + totalInflows) - totalExpenses;
  const totalRevenue = totalCollections;
  const netProfit = totalRevenue - totalExpenses;

  const totalTips = useMemo(() => {
    return (paidOrders || []).reduce((sum, order) => {
      const tip = Number(order.tip_amount ?? order.tip ?? 0);
      return sum + (isNaN(tip) ? 0 : tip);
    }, 0);
  }, [paidOrders]);

  // Tender breakdowns
  const tenders = useMemo(() => {
    const result = {
      telebirr: { amount: 0, count: 0 },
      cbe: { amount: 0, count: 0 },
      cash: { amount: 0, count: 0 }
    };

    paidOrders.forEach(o => {
      const meth = (o.payment_method || 'cash').toLowerCase();
      const amount = Number(o.total_amount) || o?.items?.reduce((s, i) => s + (Number(i?.price) * Number(i?.quantity) || 0), 0) || 0;
      if (meth.includes('telebirr')) {
        result.telebirr.amount += amount;
        result.telebirr.count += 1;
      } else if (meth.includes('cbe') || meth.includes('bank')) {
        result.cbe.amount += amount;
        result.cbe.count += 1;
      } else {
        result.cash.amount += amount;
        result.cash.count += 1;
      }
    });

    return result;
  }, [paidOrders]);

  // Cash Drawer Expected Cash
  // Gross Cash Sales + Cash Inflows - Cash Expenses
  const systemExpectedCash = useMemo(() => {
    let cashPaidExpenses = 0;
    let cashInflows = 0;
    businessDayExpenses.forEach(item => {
      const meth = (item.payment_method || '').toLowerCase();
      if (meth.includes('cash')) {
        if (item.category === 'Inflow / Float' || item.category === 'Capital Inflow') {
          cashInflows += Number(item.amount) || 0;
        } else {
          cashPaidExpenses += Number(item.amount) || 0;
        }
      }
    });
    return Math.max(0, (tenders.cash.amount + cashInflows) - cashPaidExpenses);
  }, [tenders.cash.amount, businessDayExpenses]);

  const cashDiscrepancy = (parseFloat(countedCash) || 0) - systemExpectedCash;

  // Save Expense
  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;

    await supabase.from('expenses').insert({
      restaurant_id: restaurant.id,
      title: expTitle.trim(),
      category: expCategory,
      amount: parseFloat(expAmount) || 0,
      payment_method: expSource
    });

    showToast(lang === 'am' ? 'ወጪ ተመዝግቧል' : 'Expense recorded');
    setExpTitle('');
    setExpAmount('');
    setExpReceipt('');
    setIsExpenseModalOpen(false);
    onUpdate();
    fetchScopedFinances();
  };

  // Save Inflow (Recorded into expenses table with category 'Inflow / Float')
  const handleSaveInflow = async (e) => {
    e.preventDefault();
    if (!inflowDesc.trim() || !inflowAmount) return;

    await supabase.from('expenses').insert({
      restaurant_id: restaurant.id,
      title: `Inflow: ${inflowDesc.trim()}`,
      category: 'Inflow / Float',
      amount: parseFloat(inflowAmount) || 0,
      payment_method: inflowDest
    });

    showToast(lang === 'am' ? 'ገቢ ጸድቋል' : 'Inflow float recorded');
    setInflowDesc('');
    setInflowAmount('');
    setIsInflowModalOpen(false);
    onUpdate();
    fetchScopedFinances();
  };

  const handleDeleteLedgerItem = async (id) => {
    if (!window.confirm(lang === 'am' ? 'ይህንን መዝገብ መሰረዝ ይፈልጋሉ?' : 'Delete this ledger record?')) return;
    await supabase.from('expenses').delete().eq('id', id).eq('restaurant_id', restaurant.id);
    showToast(lang === 'am' ? 'መዝገብ ተሰርዟል' : 'Record deleted');
    onUpdate();
    fetchScopedFinances();
  };

  // Filter ledger records
  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'all') return businessDayExpenses;
    if (ledgerFilter === 'income') {
      return businessDayExpenses.filter(e => e.category === 'Inflow / Float' || e.category === 'Capital Inflow');
    }
    return businessDayExpenses.filter(e => e.category !== 'Inflow / Float' && e.category !== 'Capital Inflow');
  }, [businessDayExpenses, ledgerFilter]);

  return (
    <div className="space-y-4">
      {/* TIME RANGE FILTER SELECTOR UI */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center space-x-1.5 bg-gray-100 p-1 rounded-2xl text-xs font-bold overflow-x-auto no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setTimeFilter('today')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                timeFilter === 'today' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {lang === 'am' ? 'ዛሬ' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('week')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                timeFilter === 'week' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {lang === 'am' ? 'በዚህ ሳምንት' : 'This Week'}
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('month')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                timeFilter === 'month' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {lang === 'am' ? 'በዚህ ወር' : 'This Month'}
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('custom')}
              className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                timeFilter === 'custom' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{lang === 'am' ? 'ብጁ' : 'Custom'}</span>
            </button>
          </div>
          {loadingScoped && (
            <Loader2 className="w-4 h-4 text-orange-500 animate-spin shrink-0" />
          )}
        </div>

        {/* Custom Date Range Picker */}
        {timeFilter === 'custom' && (
          <div className="bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xs grid grid-cols-2 gap-3 animate-in fade-in duration-150">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {lang === 'am' ? 'መጀመሪያ ቀን' : 'Start Date'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {lang === 'am' ? 'መጨረሻ ቀን' : 'End Date'}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-gray-900 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* NET OPERATING CASH FLOW HERO CARD */}
      <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              {lang === 'am' ? 'የዕለቱ የተጣራ ጥሬ ገንዘብ ፍሰት' : 'Net Operating Cash Flow'}
            </p>
            <h2 className="text-3xl font-black font-mono tracking-tight text-gray-900 mt-1">
              {netOperatingCash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
            </h2>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-base font-bold shadow-2xs">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        {/* Sub-grid for Inflow vs. Outflow */}
        <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-gray-100">
          <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3">
            <span className="text-[10px] font-bold text-emerald-700 uppercase">
              {lang === 'am' ? 'ጠቅላላ ገቢ (In)' : 'Collections (In)'}
            </span>
            <p className="text-base font-black text-emerald-900 font-mono mt-0.5">
              +{(totalCollections + totalInflows).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
            </p>
          </div>
          <div className="bg-rose-50/60 border border-rose-100 rounded-2xl p-3">
            <span className="text-[10px] font-bold text-rose-700 uppercase">
              {lang === 'am' ? 'ጠቅላላ ወጪ (Out)' : 'Expenses (Out)'}
            </span>
            <p className="text-base font-black text-rose-900 font-mono mt-0.5">
              -{totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Br
            </p>
          </div>
        </div>
      </div>

      {/* PROFITABILITY & MARGINS (FINANCIAL SUMMARY) */}
      <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-4 mb-4">
        <h3 className="text-xs font-black uppercase tracking-wider text-gray-500">
          {lang === 'am' ? 'የፋይናንስ ማጠቃለያ' : 'Financial Summary'}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {/* Net Operating Profit */}
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold text-slate-500 uppercase">
              {lang === 'am' ? 'የተጣራ ትርፍ (ግምት)' : 'Estimated Net Profit'}
            </span>
            <p className="text-lg font-black text-slate-900 font-mono mt-0.5">
              {netProfit.toFixed(2)} Br
            </p>
          </div>

          {/* Staff Tips Accrued / Tip Pool */}
          <div className="bg-amber-50/70 border border-amber-100 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold text-amber-800 uppercase">
              {lang === 'am' ? 'የአስተናጋጆች ጉርሻ (ቲፕ)' : 'Tip Pool'}
            </span>
            <p className="text-lg font-black text-amber-900 font-mono mt-0.5">
              {Number(totalTips || 0).toFixed(2)} Br
            </p>
            <p className="text-[9px] text-amber-700/80 mt-1 font-medium">
              {lang === 'am' ? 'ለሰራተኞች የሚከፋፈል' : 'To distribute to waitstaff'}
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-3 mt-3">
        <button 
          onClick={() => setIsInflowModalOpen(true)} 
          className="w-full py-3 bg-[#144734] text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all"
        >
          {lang === 'am' ? '+ ተጨማሪ ገቢ' : '+ Add Inflow'}
        </button>
        <button 
          onClick={() => setIsExpenseModalOpen(true)} 
          className="w-full py-3 bg-white border border-gray-200 text-gray-800 text-xs font-bold rounded-xl hover:bg-gray-50 active:scale-95 transition-all"
        >
          {lang === 'am' ? '- ወጪ መዝግብ' : '- Record Expense'}
        </button>
      </div>

      {/* DAILY TENDER SETTLEMENT CARDS */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              {lang === 'am' ? 'የክፍያ ዘዴዎች ማጠቃለያ' : 'Daily Tender Settlement'}
            </h3>
            <p className="text-[11px] text-gray-400 font-semibold">
              {lang === 'am' ? 'መጠኑን ወይም ብዛቱን ለማየት ይጫኑ' : 'Realtime digital & physical reconciliation'}
            </p>
          </div>
          <span className="text-[10px] font-bold text-gray-400 uppercase bg-gray-100 px-2 py-1 rounded-lg">ETB</span>
        </div>

        <div className="space-y-2">
          {/* Telebirr */}
          <div 
            onClick={() => { setSelectedTenderKey('telebirr'); setIsTenderEditModalOpen(true); }}
            className="p-3 bg-[#fcfaf8] border border-orange-100 rounded-2xl flex items-center justify-between cursor-pointer hover:border-orange-300 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-gray-900">Telebirr Business</h4>
                  <Edit3 className="w-2.5 h-2.5 text-gray-400" />
                </div>
                <span className="text-[10px] text-gray-400 font-semibold">{tenders.telebirr.count} transactions</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-black text-gray-900 block">{tenders.telebirr.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} Br</span>
              <span className="text-[10px] font-bold text-emerald-600">Reconciled ✓</span>
            </div>
          </div>

          {/* CBE Birr */}
          <div 
            onClick={() => { setSelectedTenderKey('cbe'); setIsTenderEditModalOpen(true); }}
            className="p-3 bg-[#fcfaf8] border border-purple-100 rounded-2xl flex items-center justify-between cursor-pointer hover:border-purple-300 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-700 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-gray-900">CBE Birr / Transfer</h4>
                  <Edit3 className="w-2.5 h-2.5 text-gray-400" />
                </div>
                <span className="text-[10px] text-gray-400 font-semibold">{tenders.cbe.count} transactions</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-black text-gray-900 block">{tenders.cbe.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} Br</span>
              <span className="text-[10px] font-bold text-emerald-600">Reconciled ✓</span>
            </div>
          </div>

          {/* Cash Drawer & Audit */}
          <div 
            onClick={() => setIsCashAuditModalOpen(true)}
            className="p-3 bg-[#fcfaf8] border border-emerald-100 rounded-2xl flex items-center justify-between cursor-pointer hover:border-emerald-300 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                <Banknote className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-gray-900">Physical Cash Drawer</h4>
                  <Edit3 className="w-2.5 h-2.5 text-gray-400" />
                </div>
                <span className="text-[10px] text-gray-400 font-semibold">{tenders.cash.count} transactions</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-black text-gray-900 block">{tenders.cash.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} Br</span>
              <span className="text-[10px] font-bold text-orange-600 underline">
                {lang === 'am' ? 'ቆጠራ / አረጋግጥ' : 'Calibrate / Audit'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* DAILY LEDGER & VOUCHERS LIST */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              {lang === 'am' ? 'የዕለት የወጪ እና ገቢ ዝርዝር' : 'Daily Ledger & Vouchers'}
            </h3>
            <p className="text-[11px] text-gray-400 font-semibold">
              {lang === 'am' ? 'ማንኛውንም መዝገብ ለማስተካከል ይጫኑ' : 'Tap any record to inspect or delete'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsExpenseModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-semibold hover:bg-red-100 transition active:scale-95"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>{lang === 'am' ? '- ወጪ መዝግብ' : '- Record Expense'}</span>
            </button>
            <span className="text-[11px] font-bold text-gray-400">{filteredLedger.length} records</span>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 p-1 bg-gray-100 rounded-2xl">
          <button
            onClick={() => setLedgerFilter('all')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition text-center ${
              ledgerFilter === 'all' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'ሁሉም' : 'All'}
          </button>
          <button
            onClick={() => setLedgerFilter('expense')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition text-center ${
              ledgerFilter === 'expense' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'ወጪዎች' : 'Expenses'}
          </button>
          <button
            onClick={() => setLedgerFilter('income')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition text-center ${
              ledgerFilter === 'income' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {lang === 'am' ? 'ገቢዎች' : 'Inflows'}
          </button>
        </div>

        {/* Ledger Rows */}
        <div className="space-y-2">
          {filteredLedger.map(item => {
            const isInflow = item.category === 'Inflow / Float' || item.category === 'Capital Inflow';
            return (
              <div 
                key={item.id} 
                className="p-3 bg-gray-50/70 border border-gray-100 rounded-2xl flex items-center justify-between hover:border-gray-300 transition"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isInflow ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {isInflow ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold text-gray-900 leading-tight">{item.title}</h4>
                    <span className="text-[10px] text-gray-400 font-semibold block">
                      {item.category} • {item.payment_method || 'Cash'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-sm font-black ${isInflow ? 'text-emerald-700' : 'text-red-700'}`}>
                    {isInflow ? '+' : '-'}{Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} Br
                  </span>
                  <button 
                    onClick={() => handleDeleteLedgerItem(item.id)}
                    className="p-1 text-gray-400 hover:text-red-600 rounded-lg transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredLedger.length === 0 && (
            <p className="text-xs font-semibold text-gray-400 text-center py-4">
              {lang === 'am' ? 'ምንም የወጪ ወይም ገቢ መዝገብ የለም' : 'No ledger records match this filter'}
            </p>
          )}
        </div>
      </div>

      {/* CASH DRAWER COUNT AUDIT MODAL */}
      {isCashAuditModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-3 animate-in fade-in slide-in-from-bottom duration-150">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold">
                  <Coins className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-gray-900">
                  {lang === 'am' ? 'የካዝና ጥሬ ገንዘብ ቆጠራ' : 'Cash Drawer Count Audit'}
                </h3>
              </div>
              <button onClick={() => setIsCashAuditModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    {lang === 'am' ? 'በሲስተሙ መገኘት ያለበት' : 'System Expected Cash'}
                  </span>
                  <span className="text-xs text-gray-500 font-semibold">
                    {lang === 'am' ? 'ከጥሬ ገንዘብ ወጪ በኋላ' : 'Gross Sales - Cash Expenses'}
                  </span>
                </div>
                <span className="text-base font-extrabold text-gray-900">
                  {systemExpectedCash.toLocaleString(undefined, { minimumFractionDigits: 2 })} Br
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'በእጅ የተቆጠረ ጥሬ ገንዘብ' : 'Physical Cash Counted'}
                </label>
                <input 
                  type="number" 
                  step="any" 
                  value={countedCash} 
                  onChange={e => setCountedCash(e.target.value)}
                  placeholder="Enter counted cash in till" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500 font-black text-lg"
                />
              </div>

              {/* Discrepancy Box */}
              <div className={`p-3 rounded-xl border flex items-center justify-between ${
                cashDiscrepancy === 0 ? 'bg-gray-50 border-gray-200' : cashDiscrepancy > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                <span className="text-xs font-bold">
                  {lang === 'am' ? 'ልዩነት (ትርፍ/ጉድለት):' : 'Discrepancy (Over/Short):'}
                </span>
                <span className="text-xs font-black">
                  {cashDiscrepancy >= 0 ? `+${cashDiscrepancy.toFixed(2)}` : cashDiscrepancy.toFixed(2)} Br
                </span>
              </div>

              <div className="pt-2 flex gap-2">
                <button 
                  onClick={async () => {
                    const { error } = await supabase.from('cash_audits').insert({
                      restaurant_id: restaurant.id,
                      audited_by: 'Admin',
                      expected_cash: systemExpectedCash,
                      counted_cash: Number(countedCash || 0),
                      discrepancy: Number(countedCash || 0) - systemExpectedCash,
                      notes: ''
                    });
                    if (!error) {
                      showToast(lang === 'am' ? 'ቆጠራው ጸድቋል' : 'Cash reconciliation locked & saved');
                      setIsCashAuditModalOpen(false);
                    } else {
                      alert('Failed to save audit: ' + error.message);
                    }
                  }}
                  className="flex-1 bg-gray-900 hover:bg-black text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'ቆጠራውን አጽድቅ' : 'Lock & Reconcile'}
                </button>
                <button 
                  onClick={() => setIsCashAuditModalOpen(false)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPENSE MODAL */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'የስራ ማስኬጃ ወጪ መዝግብ' : 'Record Operating Expense'}
              </h3>
              <button onClick={() => setIsExpenseModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSaveExpense} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የወጪው ምክንያት / ርዕስ' : 'Expense Reason / Title'}
                </label>
                <input 
                  type="text" 
                  required 
                  value={expTitle} 
                  onChange={e => setExpTitle(e.target.value)}
                  placeholder="e.g. Generator Fuel, Vegetables" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-red-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'መጠን (ብር)' : 'Amount (ETB)'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="1" 
                    required 
                    value={expAmount} 
                    onChange={e => setExpAmount(e.target.value)}
                    placeholder="0.00" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-red-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'ምድብ' : 'Category'}
                  </label>
                  <select 
                    value={expCategory} 
                    onChange={e => setExpCategory(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-red-500 font-semibold"
                  >
                    <option value="Raw Food / Market">Raw Food / Market</option>
                    <option value="Utilities & Fuel">Utilities & Fuel</option>
                    <option value="Staff Wages / Daily">Staff Wages / Daily</option>
                    <option value="Repairs / Supplies">Repairs / Supplies</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የተከፈለበት' : 'Paid From'}
                  </label>
                  <select 
                    value={expSource} 
                    onChange={e => setExpSource(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-red-500 font-semibold"
                  >
                    <option value="Cash Register">Cash Register</option>
                    <option value="Telebirr">Telebirr Business</option>
                    <option value="CBE">CBE Account</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የደረሰኝ ቁጥር' : 'Receipt #'}
                  </label>
                  <input 
                    type="text" 
                    value={expReceipt} 
                    onChange={e => setExpReceipt(e.target.value)}
                    placeholder="REC-102" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-red-500 font-semibold"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'ወጪውን መዝግብ' : 'Save Expense'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setIsExpenseModalOpen(false)} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INFLOW MODAL */}
      {isInflowModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'ተጨማሪ ገቢ / ካፒታል መዝግብ' : 'Add Outside Inflow / Float'}
              </h3>
              <button onClick={() => setIsInflowModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInflow} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የገቢው ምክንያት' : 'Description / Source'}
                </label>
                <input 
                  type="text" 
                  required 
                  value={inflowDesc} 
                  onChange={e => setInflowDesc(e.target.value)}
                  placeholder="e.g. Opening Float, Owner Deposit" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'መጠን (ብር)' : 'Amount (ETB)'}
                  </label>
                  <input 
                    type="number" 
                    step="any" 
                    min="1" 
                    required 
                    value={inflowAmount} 
                    onChange={e => setInflowAmount(e.target.value)}
                    placeholder="0.00" 
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                    {lang === 'am' ? 'የገባበት' : 'Destination'}
                  </label>
                  <select 
                    value={inflowDest} 
                    onChange={e => setInflowDest(e.target.value)}
                    className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 font-semibold"
                  >
                    <option value="Cash Register">Cash Register</option>
                    <option value="Telebirr">Telebirr Account</option>
                    <option value="CBE">CBE Account</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'ገቢውን አጽድቅ' : 'Save Inflow'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setIsInflowModalOpen(false)} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TENDER CALIBRATION MODAL */}
      {isTenderEditModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'የክፍያ ዘዴ ማጠቃለያ' : 'Tender Settlement Details'}
              </h3>
              <button onClick={() => setIsTenderEditModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 py-2">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-xs font-bold text-gray-500 uppercase block">Selected Channel</span>
                <h4 className="text-sm font-black text-gray-900 mt-0.5 uppercase">{selectedTenderKey}</h4>
              </div>

              <div className="p-3 bg-orange-50/70 border border-orange-100 rounded-xl">
                <span className="text-xs font-bold text-orange-800 uppercase block">Total System Settlement</span>
                <h4 className="text-lg font-black text-orange-600 mt-0.5">
                  {(tenders[selectedTenderKey]?.amount || 0).toLocaleString()} Br
                </h4>
                <span className="text-[11px] font-semibold text-gray-500">
                  {tenders[selectedTenderKey]?.count || 0} processed tickets
                </span>
              </div>

              <button 
                type="button" 
                onClick={() => setIsTenderEditModalOpen(false)} 
                className="w-full bg-gray-900 text-white font-bold py-2.5 rounded-xl text-sm"
              >
                {lang === 'am' ? 'ተመለስ' : 'Close Details'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// SECTION 6: SETTINGS SECTION (BRANDING, TAX & TENDERS)
// =============================================================================
function SettingsSection({ restaurant, lang, showToast, refreshRestaurant, adminStaff }) {
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);

  // Operational state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [tagline, setTagline] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [enableTax, setEnableTax] = useState(false);
  const [taxRate, setTaxRate] = useState('15');
  const [taxMode, setTaxMode] = useState('inclusive'); // 'inclusive' | 'exclusive'
  const [enableService, setEnableService] = useState(false);
  const [serviceCharge, setServiceCharge] = useState('5');
  const [taxOnServiceCharge, setTaxOnServiceCharge] = useState(false);
  const [currency, setCurrency] = useState('ETB');
  const [businessDayStart, setBusinessDayStart] = useState('04:00');
  const [customerPaymentVerification, setCustomerPaymentVerification] = useState('call_only');
  const [waiterPaymentVerification, setWaiterPaymentVerification] = useState('quick_settle');

  // Audit Logs State
  const adminName = adminStaff?.name || adminStaff?.full_name || 'Admin';
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  const fetchAuditLogs = async () => {
    if (!restaurant?.id) return;
    setLoadingAuditLogs(true);
    try {
      const storageKey = `audit_logs_${restaurant.id}`;
      let localLogs = [];
      try {
        localLogs = JSON.parse(localStorage.getItem(storageKey) || '[]');
      } catch (e) {
        localLogs = [];
      }

      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (!error && Array.isArray(data) && data.length > 0) {
        const combined = [...data];
        localLogs.forEach(item => {
          if (!combined.some(c => c.id === item.id || (c.created_at === item.created_at && c.action === item.action))) {
            combined.push(item);
          }
        });
        combined.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setAuditLogs(combined.slice(0, 10));
      } else {
        setAuditLogs(localLogs.slice(0, 10));
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
  }, [restaurant?.id]);

  const logSettingsChange = async (oldSettings, newSettings, staffName = adminName) => {
    if (!restaurant?.id) {
      console.warn('Aborting audit log: restaurant_id is undefined');
      return;
    }

    const newLogEntry = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      restaurant_id: restaurant.id,
      user_name: staffName,
      action: 'UPDATE_SETTINGS',
      entity: 'restaurant_settings',
      old_value: oldSettings,
      new_value: newSettings,
      created_at: new Date().toISOString()
    };

    // Optimistically update state & local storage cache
    setAuditLogs(prev => [newLogEntry, ...prev.slice(0, 9)]);
    try {
      const storageKey = `audit_logs_${restaurant.id}`;
      const cached = JSON.parse(localStorage.getItem(storageKey) || '[]');
      localStorage.setItem(storageKey, JSON.stringify([newLogEntry, ...cached].slice(0, 50)));
    } catch (e) {
      console.warn('LocalStorage audit cache write notice:', e);
    }

    // Persist to Supabase audit_logs with guaranteed restaurant_id
    try {
      if (!restaurant?.id) {
        console.warn('Aborting Supabase audit_logs insert: restaurant_id is undefined');
        return;
      }
      const { error } = await supabase.from('audit_logs').insert({
        restaurant_id: restaurant.id,
        user_name: staffName,
        action: 'UPDATE_SETTINGS',
        entity: 'restaurant_settings',
        old_value: oldSettings,
        new_value: newSettings
      });
      if (error) {
        console.warn('Supabase audit_logs insert note:', error.message);
      }
    } catch (err) {
      console.error('Failed to write audit log:', err);
    }
  };

  // Payment tenders & credentials
  const [paymentMethods, setPaymentMethods] = useState({
    telebirr: true,
    cbebirr: true,
    chapa: false,
    cash: true
  });

  const [credentials, setCredentials] = useState({
    telebirr_no: '',
    telebirr_name: '',
    telebirr_title: 'Telebirr Business',
    telebirr_hidden: false,
    cbe_no: '',
    cbe_name: '',
    cbe_title: 'CBE Birr / Transfer',
    cbe_hidden: false,
    chapa_key: '',
    chapa_name: ''
  });

  const [customMethods, setCustomMethods] = useState([]);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [newMethodName, setNewMethodName] = useState('');
  const [newMethodAccNo, setNewMethodAccNo] = useState('');
  const [newMethodAccName, setNewMethodAccName] = useState('');
  const [requireDigitalProof, setRequireDigitalProof] = useState(Boolean(restaurant?.require_digital_proof));

  // Load from restaurant context
  useEffect(() => {
    if (!restaurant) return;
    setName(restaurant.name || '');
    setPhone(restaurant.phone || '');
    setLogoUrl(restaurant.logo_url || '');
    setTagline(restaurant.tagline || '');
    setHeroImageUrl(restaurant.hero_image_url || '');
    setEnableTax(Boolean(restaurant.enable_tax));
    setTaxRate(restaurant.tax_rate?.toString() || '15');
    setTaxMode(restaurant.tax_mode || 'inclusive');
    const isServiceChargeOn = Boolean(
      restaurant?.settings?.service_charge_enabled ?? 
      restaurant?.service_charge_enabled ?? 
      restaurant?.enable_service_charge ??
      restaurant?.enable_service ??
      restaurant?.dna_config?.service_charge_enabled ??
      false
    );
    setEnableService(isServiceChargeOn);
    setServiceCharge((restaurant.service_charge_rate ?? restaurant.service_charge ?? restaurant?.settings?.service_charge_rate ?? '5').toString());
    const isTaxOnService = Boolean(
      restaurant?.tax_on_service_charge ??
      restaurant?.settings?.tax_on_service_charge ??
      restaurant?.dna_config?.tax_on_service_charge ??
      false
    );
    setTaxOnServiceCharge(isTaxOnService);
    setCurrency(restaurant.currency || 'ETB');
    setBusinessDayStart(restaurant?.settings?.business_day_start_time || restaurant?.dna_config?.business_day_start_time || restaurant?.business_day_start_time || '04:00');
    setCustomerPaymentVerification(restaurant?.settings?.customer_payment_verification || restaurant?.dna_config?.customer_payment_verification || 'call_only');
    setWaiterPaymentVerification(restaurant?.settings?.waiter_payment_verification || restaurant?.dna_config?.waiter_payment_verification || 'quick_settle');

    if (restaurant.payment_methods) setPaymentMethods(restaurant.payment_methods);
    if (restaurant.payment_credentials) {
      setCredentials(prev => ({
        ...prev,
        ...restaurant.payment_credentials,
        telebirr_title: restaurant.payment_credentials.telebirr_title || 'Telebirr Business',
        cbe_title: restaurant.payment_credentials.cbe_title || 'CBE Birr / Transfer',
        telebirr_hidden: Boolean(restaurant.payment_credentials.telebirr_hidden),
        cbe_hidden: Boolean(restaurant.payment_credentials.cbe_hidden)
      }));
    }
    if (Array.isArray(restaurant.custom_payment_methods)) setCustomMethods(restaurant.custom_payment_methods);
    setRequireDigitalProof(Boolean(restaurant.require_digital_proof));
  }, [restaurant]);

  const toggleDigitalProof = async (currentValue) => {
    const newValue = !currentValue;
    setRequireDigitalProof(newValue);
    const { error } = await supabase
      .from('restaurants')
      .update({ require_digital_proof: newValue })
      .eq('id', restaurant.id);
    if (!error) {
      if (refreshRestaurant) await refreshRestaurant();
      if (showToast) {
        showToast(
          lang === 'am'
            ? `የዲጂታል ደረሰኝ ማረጋገጫ ${newValue ? 'ነቅቷል' : 'ተዘግቷል'}`
            : `Strict Audit: Digital Proof Upload ${newValue ? 'Enabled' : 'Disabled'}`
        );
      }
    } else {
      setRequireDigitalProof(currentValue);
      console.error('Error updating require_digital_proof:', error);
      alert('Failed to update digital proof setting: ' + error.message);
    }
  };

  const settings = {
    ...(restaurant?.dna_config || {}),
    ...(restaurant?.settings || {}),
    business_day_start_time: businessDayStart,
    customer_payment_verification: customerPaymentVerification,
    waiter_payment_verification: waiterPaymentVerification,
    service_charge_enabled: enableService,
    enable_service_charge: enableService,
    service_charge_rate: parseFloat(serviceCharge) || 5,
    tax_on_service_charge: taxOnServiceCharge
  };

  const handleToggleServiceCharge = async (newVal) => {
    // 1. Optimistic UI update
    setEnableService(newVal);

    // 2. Persist to Supabase immediately
    try {
      if (!restaurant?.id) return;
      const rateVal = parseFloat(serviceCharge) || parseFloat(restaurant.service_charge) || 5;
      const updatedDna = {
        ...(restaurant.dna_config || {}),
        service_charge_enabled: newVal,
        service_charge_rate: rateVal,
        enable_service_charge: newVal
      };

      if (enableService !== newVal) {
              }

      const { error } = await supabase
        .from('restaurants')
        .update({
          enable_service_charge: newVal,
          service_charge_enabled: newVal,
          enable_service: newVal,
          service_charge: rateVal,
          service_charge_rate: rateVal,
          dna_config: updatedDna,
          updated_at: new Date().toISOString()
        })
        .eq('id', restaurant.id);

      if (error) throw error;
      if (refreshRestaurant) await refreshRestaurant();
      if (showToast) showToast(lang === 'am' ? 'የአገልግሎት ክፍያ ተቀይሯል' : 'Service charge updated');
    } catch (err) {
      console.error("Failed to update service charge setting:", err);
      // Revert on error
      setEnableService(!newVal);
      if (showToast) showToast(lang === 'am' ? 'ማስተካከል አልተቻለም' : 'Failed to update service charge');
    }
  };

  const updateSetting = async (key, val) => {
    if (key === 'business_day_start_time') {
      setBusinessDayStart(val);
    }
    if (key === 'customer_payment_verification') {
      setCustomerPaymentVerification(val);
    }
    if (key === 'waiter_payment_verification') {
      setWaiterPaymentVerification(val);
    }
    if (key === 'tax_on_service_charge') {
      setTaxOnServiceCharge(Boolean(val));
    }
    if (key === 'service_charge_enabled' || key === 'enable_service_charge') {
      return handleToggleServiceCharge(Boolean(val));
    }
    if (restaurant?.id) {
      const oldVal = settings[key];
      if (oldVal !== val) {
              }

      const updatedDna = {
        ...(restaurant.dna_config || {}),
        [key]: val
      };
      const { error } = await supabase
        .from('restaurants')
        .update({ dna_config: updatedDna, updated_at: new Date().toISOString() })
        .eq('id', restaurant.id);
      if (!error) {
        if (refreshRestaurant) await refreshRestaurant();
        if (showToast) showToast(lang === 'am' ? 'ቅንብር ተቀምጧል' : 'Setting updated successfully');
      }
    }
  };

  // Handle Logo Upload
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !restaurant?.id) return;
    
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5 MB

    if (!allowedTypes.includes(file.type)) {
      alert('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }

    if (file.size > maxSize) {
      alert('File size exceeds 5 MB. Please choose a smaller photo.');
      return;
    }

    setUploadingLogo(true);
    try {
      // Compress logo client-side to max 500x500 px, webp 0.8 quality
      const compressedFile = await compressImage(file, { maxWidth: 500, maxHeight: 500, quality: 0.8 });
      
      const filePath = `${restaurant.id}/logo-${Date.now()}.webp`;
      const { error: uploadError } = await supabase.storage
        .from('tenant-assets')
        .upload(filePath, compressedFile, { contentType: 'image/webp', upsert: true });

      if (uploadError) throw uploadError;
      
      const { data } = supabase.storage.from('tenant-assets').getPublicUrl(filePath);
      setLogoUrl(data.publicUrl);
      showToast(lang === 'am' ? 'ሎጎ በሚገባ ተጭኗል' : 'Logo uploaded successfully');
    } catch (err) {
      console.error('Logo upload error:', err);
      alert(err.message || 'Error uploading logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  // Handle Hero Image Upload
  const handleHeroUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !restaurant?.id) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5 MB

    if (!allowedTypes.includes(file.type)) {
      alert('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }

    if (file.size > maxSize) {
      alert('File size exceeds 5 MB. Please choose a smaller photo.');
      return;
    }

    setUploadingHero(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `hero-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('menu-images').upload(fileName, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('menu-images').getPublicUrl(fileName);
      setHeroImageUrl(publicUrl);
      showToast(lang === 'am' ? 'የጀርባ ምስል ተጭኗል' : 'Hero image uploaded');
    } catch (err) {
      alert(err.message || 'Error uploading hero image');
    } finally {
      setUploadingHero(false);
    }
  };

  // Add Custom Payment Method (persists immediately to Supabase)
  const handleAddCustomMethod = async (e) => {
    e.preventDefault();
    if (!newMethodName.trim()) return;

    const newItem = {
      id: `custom_${Date.now()}`,
      name: newMethodName.trim(),
      account_no: newMethodAccNo.trim(),
      account_name: newMethodAccName.trim(),
      active: true
    };

    const updatedList = [...customMethods, newItem];
    setCustomMethods(updatedList);

    // Save immediately to Supabase
    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({ custom_payment_methods: updatedList, updated_at: new Date().toISOString() })
        .eq('id', restaurant.id);
    }

    setNewMethodName('');
    setNewMethodAccNo('');
    setNewMethodAccName('');
    setShowCustomModal(false);
    showToast(lang === 'am' ? 'አዲስ የክፍያ አማራጭ ተቀምጧል' : 'Custom tender added & saved');
  };

  // Delete Custom Payment Method (persists immediately to Supabase)
  const handleDeleteCustomMethod = async (itemId) => {
    const updatedList = customMethods.filter(c => c.id !== itemId);
    setCustomMethods(updatedList);

    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({ custom_payment_methods: updatedList, updated_at: new Date().toISOString() })
        .eq('id', restaurant.id);
    }

    showToast(lang === 'am' ? 'የክፍያ አማራጭ ተሰርዟል' : 'Custom tender deleted & saved');
  };

  // Delete / Hide Telebirr Default Tender
  const handleDeleteTelebirr = async () => {
    const updatedMethods = { ...paymentMethods, telebirr: false };
    const updatedCreds = {
      ...credentials,
      telebirr_no: '',
      telebirr_name: '',
      telebirr_hidden: true
    };
    setPaymentMethods(updatedMethods);
    setCredentials(updatedCreds);
    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({
          payment_methods: updatedMethods,
          payment_credentials: updatedCreds,
          updated_at: new Date().toISOString()
        })
        .eq('id', restaurant.id);
    }
    showToast(lang === 'am' ? 'ቴሌብር ተሰርዟል' : 'Telebirr removed from tenders');
  };

  // Restore Telebirr Default Tender
  const handleRestoreTelebirr = async () => {
    const updatedMethods = { ...paymentMethods, telebirr: true };
    const updatedCreds = { ...credentials, telebirr_hidden: false };
    setPaymentMethods(updatedMethods);
    setCredentials(updatedCreds);
    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({
          payment_methods: updatedMethods,
          payment_credentials: updatedCreds,
          updated_at: new Date().toISOString()
        })
        .eq('id', restaurant.id);
    }
    showToast(lang === 'am' ? 'ቴሌብር ተመልሷል' : 'Telebirr restored');
  };

  // Delete / Hide CBE Birr Default Tender
  const handleDeleteCbe = async () => {
    const updatedMethods = { ...paymentMethods, cbebirr: false };
    const updatedCreds = {
      ...credentials,
      cbe_no: '',
      cbe_name: '',
      cbe_hidden: true
    };
    setPaymentMethods(updatedMethods);
    setCredentials(updatedCreds);
    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({
          payment_methods: updatedMethods,
          payment_credentials: updatedCreds,
          updated_at: new Date().toISOString()
        })
        .eq('id', restaurant.id);
    }
    showToast(lang === 'am' ? 'ሲቢኢ ብር ተሰርዟል' : 'CBE Birr removed from tenders');
  };

  // Restore CBE Birr Default Tender
  const handleRestoreCbe = async () => {
    const updatedMethods = { ...paymentMethods, cbebirr: true };
    const updatedCreds = { ...credentials, cbe_hidden: false };
    setPaymentMethods(updatedMethods);
    setCredentials(updatedCreds);
    if (restaurant?.id) {
      await supabase
        .from('restaurants')
        .update({
          payment_methods: updatedMethods,
          payment_credentials: updatedCreds,
          updated_at: new Date().toISOString()
        })
        .eq('id', restaurant.id);
    }
    showToast(lang === 'am' ? 'ሲቢኢ ብር ተመልሷል' : 'CBE Birr restored');
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!restaurant?.id) {
      alert("No active restaurant selected.");
      return;
    }

    setLoading(true);
    setSaveSuccess(false);

    // Old settings snapshot for audit comparison
    const oldSettings = {
      name: restaurant.name || '',
      phone: restaurant.phone || '',
      enable_tax: Boolean(restaurant.enable_tax),
      tax_rate: parseFloat(restaurant.tax_rate) || 0,
      tax_mode: restaurant.tax_mode || 'inclusive',
      tax_on_service_charge: Boolean(
        restaurant?.tax_on_service_charge ??
        restaurant?.settings?.tax_on_service_charge ??
        restaurant?.dna_config?.tax_on_service_charge
      ),
      service_charge_enabled: Boolean(
        restaurant?.settings?.service_charge_enabled ?? 
        restaurant?.service_charge_enabled ?? 
        restaurant?.enable_service_charge ??
        restaurant?.dna_config?.service_charge_enabled
      ),
      service_charge_rate: parseFloat(restaurant.service_charge_rate ?? restaurant.service_charge) || 0,
      currency: restaurant.currency || 'ETB',
      business_day_start_time: restaurant?.dna_config?.business_day_start_time || restaurant?.settings?.business_day_start_time || '04:00',
      customer_payment_verification: restaurant?.dna_config?.customer_payment_verification || restaurant?.settings?.customer_payment_verification || 'call_only',
      waiter_payment_verification: restaurant?.dna_config?.waiter_payment_verification || restaurant?.settings?.waiter_payment_verification || 'quick_settle'
    };

    const newTaxRate = parseFloat(taxRate) || 0;
    const newServiceRate = parseFloat(serviceCharge) || 0;

    const newSettings = {
      name: name.trim(),
      phone: phone.trim() || '',
      enable_tax: Boolean(enableTax),
      tax_rate: newTaxRate,
      tax_mode: taxMode || 'inclusive',
      tax_on_service_charge: Boolean(taxOnServiceCharge),
      service_charge_enabled: Boolean(enableService),
      service_charge_rate: newServiceRate,
      currency: currency.trim() || 'Br',
      business_day_start_time: businessDayStart,
      customer_payment_verification: customerPaymentVerification,
      waiter_payment_verification: waiterPaymentVerification,
      require_digital_proof: Boolean(requireDigitalProof)
    };

    // Calculate diff for audit log
    const diffOld = {};
    const diffNew = {};
    Object.keys(newSettings).forEach(k => {
      if (JSON.stringify(oldSettings[k]) !== JSON.stringify(newSettings[k])) {
        diffOld[k] = oldSettings[k];
        diffNew[k] = newSettings[k];
      }
    });

    if (Object.keys(diffNew).length > 0) {
          }

    const payload = {
      name: name.trim(),
      phone: phone.trim() || null,
      logo_url: logoUrl || null,
      tagline: tagline.trim() || null,
      hero_image_url: heroImageUrl ? heroImageUrl.trim() : null,
      enable_tax: Boolean(enableTax),
      tax_rate: parseFloat(taxRate) || 0,
      tax_mode: taxMode || 'inclusive',
      tax_on_service_charge: Boolean(taxOnServiceCharge),
      enable_service_charge: Boolean(enableService),
      service_charge_enabled: Boolean(enableService),
      enable_service: Boolean(enableService),
      service_charge: parseFloat(serviceCharge) || 0,
      service_charge_rate: parseFloat(serviceCharge) || 0,
      currency: currency.trim() || 'Br',
      payment_methods: paymentMethods || {},
      payment_credentials: credentials || {},
      custom_payment_methods: customMethods || [],
      require_digital_proof: Boolean(requireDigitalProof),
      dna_config: {
        ...(restaurant.dna_config || {}),
        business_day_start_time: businessDayStart,
        customer_payment_verification: customerPaymentVerification,
        waiter_payment_verification: waiterPaymentVerification,
        service_charge_enabled: Boolean(enableService),
        service_charge_rate: parseFloat(serviceCharge) || 0,
        enable_service_charge: Boolean(enableService)
      },
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('restaurants')
      .update(payload)
      .eq('id', restaurant.id);

    if (!error && refreshRestaurant) {
      await refreshRestaurant();
    }

    setLoading(false);

    if (error) {
      console.error("Save Error:", error);
      alert(`Save failed: ${error.message}`);
    } else {
      setSaveSuccess(true);
      if (showToast) showToast(lang === 'am' ? 'ቅንብሮች በሚገባ ተቀምጠዋል!' : 'All Settings Saved Successfully!');
      setTimeout(() => setSaveSuccess(false), 3000);
    }
  };

  // Clear Test Orders and Calls
  const handleClearTestData = async () => {
    alert("Direct data wipes are disabled in production for security and compliance.");
    setShowResetModal(false);
  };

  return (
    <div className="space-y-4">
      {/* 1. BUSINESS IDENTITY */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-5 shadow-2xs space-y-3">
        <h2 className="text-xs font-bold text-gray-400 tracking-wider uppercase">
          {lang === 'am' ? 'የንግድ መረጃ እና ብራንድ' : 'Business Identity & Branding'}
        </h2>
        
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
              {lang === 'am' ? 'የምግብ ቤቱ ስም' : 'Restaurant Name'}
            </label>
            <input 
              type="text" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              placeholder="e.g. ZOM Kitchen" 
              className="w-full bg-[#fdfcfb] border border-gray-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-gray-800 focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
              {lang === 'am' ? 'ስልክ ቁጥር' : 'Phone Number'}
            </label>
            <input 
              type="tel" 
              value={phone} 
              onChange={e => setPhone(e.target.value)} 
              placeholder="+251 91 123 4567" 
              className="w-full bg-[#fdfcfb] border border-gray-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-gray-800 focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
              {lang === 'am' ? 'መሪ ቃል (Tagline)' : 'Brand Tagline'}
            </label>
            <input 
              type="text" 
              value={tagline} 
              onChange={e => setTagline(e.target.value)} 
              placeholder="e.g. Authentic Taste, Modern Hospitality" 
              className="w-full bg-[#fdfcfb] border border-gray-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-gray-800 focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          {/* Logo & Hero Upload Row */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                {lang === 'am' ? 'ሎጎ' : 'Brand Logo'}
              </label>
              <div className="flex items-center gap-2">
                <div className="w-11 h-11 rounded-xl bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center overflow-hidden">
                  {logoUrl ? <img src={logoUrl} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-gray-400" />}
                </div>
                <label className="flex-1 px-3 py-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 cursor-pointer flex items-center justify-center gap-1.5 transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingLogo ? '...' : (lang === 'am' ? 'ቀይር' : 'Upload')}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                {lang === 'am' ? 'የጀርባ ምስል' : 'Hero Banner'}
              </label>
              <div className="flex items-center gap-2">
                <div className="w-11 h-11 rounded-xl bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center overflow-hidden">
                  {heroImageUrl ? <img src={heroImageUrl} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-5 h-5 text-gray-400" />}
                </div>
                <label className="flex-1 px-3 py-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 cursor-pointer flex items-center justify-center gap-1.5 transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingHero ? '...' : (lang === 'am' ? 'ቀይር' : 'Upload')}</span>
                  <input type="file" accept="image/*" onChange={handleHeroUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. OPERATIONAL & BUSINESS DAY SETTINGS */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
        <label className="block text-xs font-bold text-gray-900 mb-1">
          {lang === 'am' ? 'የስራ ቀን መጀመሪያ / ዳግም ማስጀመሪያ ሰዓት' : 'Daily Business Day Reset Time'}
        </label>
        <p className="text-[11px] text-gray-500 mb-3">
          {lang === 'am'
            ? 'የትናንት ትዕዛዞች እና የገንዘብ ሪፖርቶች ወደ አዲስ የስራ ቀን የሚቀየሩበትን ሰዓት ይወስናል::'
            : "Determines when yesterday's orders and financial metrics roll over into the new day."}
        </p>
        <select
          value={settings?.business_day_start_time || businessDayStart || "04:00"}
          onChange={(e) => updateSetting('business_day_start_time', e.target.value)}
          className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-[#144734]"
        >
          <option value="00:00">12:00 AM (Midnight)</option>
          <option value="02:00">02:00 AM</option>
          <option value="04:00">04:00 AM (Recommended for Night/Late Lounges)</option>
          <option value="06:00">06:00 AM (Early Breakfast/Cafe)</option>
          {!['00:00', '02:00', '04:00', '06:00'].includes(settings?.business_day_start_time || businessDayStart) && (
            <option value={settings?.business_day_start_time || businessDayStart}>
              {settings?.business_day_start_time || businessDayStart}
            </option>
          )}
        </select>
      </div>

      {/* 3. FINANCIAL & RATES */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-5 shadow-2xs space-y-4">
        <h2 className="text-xs font-bold text-gray-400 tracking-wider uppercase">
          {lang === 'am' ? 'የፋይናንስ እና ታክስ ቅንብሮች' : 'Financial & Rates'}
        </h2>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">
              {lang === 'am' ? 'የገንዘብ አይነት (ምንዛሬ)' : 'Currency'}
            </label>
            <select 
              value={currency} 
              onChange={e => setCurrency(e.target.value)} 
              className="w-full bg-[#fdfcfb] border border-gray-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-gray-800 focus:outline-none focus:border-orange-500 focus:bg-white transition"
            >
              <option value="ETB">ETB - Ethiopian Birr (ብር)</option>
              <option value="USD">USD - US Dollar ($)</option>
              <option value="EUR">EUR - Euro (€)</option>
              <option value="GBP">GBP - British Pound (£)</option>
              <option value="AED">AED - UAE Dirham</option>
            </select>
          </div>

          {/* VAT Toggle & Mode */}
          <div className="p-3.5 bg-[#fcfaf8] border border-gray-100 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="pr-2 flex-1">
                <span className="text-sm font-bold text-gray-900 block">
                  {lang === 'am' ? 'የተጨማሪ እሴት ታክስ (VAT)' : 'Value Added Tax (VAT)'}
                </span>
                {enableTax && (
                  <div className="flex items-center gap-2 mt-1.5">
                    <input 
                      type="number" 
                      min="0" 
                      max="100" 
                      value={taxRate} 
                      onChange={e => setTaxRate(e.target.value)} 
                      className="w-16 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-800 focus:outline-none focus:border-orange-500"
                    />
                    <span className="text-xs font-semibold text-gray-500">%</span>
                  </div>
                )}
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={enableTax} 
                  onChange={e => setEnableTax(e.target.checked)} 
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#ea580c]" />
              </label>
            </div>

            {enableTax && (
              <div className="pt-2 border-t border-gray-200/60">
                <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                  {lang === 'am' ? 'የታክስ ስሌት አሰራር' : 'Tax Calculation Method'}
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100/80 rounded-xl">
                  <button 
                    type="button" 
                    onClick={() => setTaxMode('inclusive')}
                    className={`py-1.5 text-xs font-bold rounded-lg transition text-center shadow-xs ${
                      taxMode === 'inclusive' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    {lang === 'am' ? 'ቫት የተካተተበት' : 'Price Includes VAT'}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setTaxMode('exclusive')}
                    className={`py-1.5 text-xs font-bold rounded-lg transition text-center ${
                      taxMode === 'exclusive' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    {lang === 'am' ? 'ተጨማሪ ቫት' : 'Add at Checkout'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Service Charge Toggle & Rate */}
          <div className="p-3.5 bg-[#fcfaf8] border border-gray-100 rounded-2xl flex items-center justify-between">
            <div className="pr-2 flex-1">
              <span className="text-sm font-bold text-gray-900 block">
                {lang === 'am' ? 'የአገልግሎት ክፍያ (Service Charge)' : 'Service Charge'}
              </span>
              {enableService && (
                <div className="flex items-center gap-2 mt-1.5">
                  <input 
                    type="number" 
                    min="0" 
                    max="100" 
                    value={serviceCharge} 
                    onChange={e => setServiceCharge(e.target.value)} 
                    className="w-16 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-800 focus:outline-none focus:border-orange-500"
                  />
                  <span className="text-xs font-semibold text-gray-500">%</span>
                </div>
              )}
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={enableService} 
                onChange={e => handleToggleServiceCharge(e.target.checked)} 
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#ea580c]" />
            </label>
          </div>

          {/* Tax on Service Charge Toggle (Visible when both VAT and Service Charge are active) */}
          {enableTax && enableService && (
            <div className="p-3.5 bg-[#fcfaf8] border border-gray-100 rounded-2xl flex items-center justify-between transition-all">
              <div className="pr-2 flex-1">
                <span className="text-sm font-bold text-gray-900 block">
                  {lang === 'am' ? 'በአገልግሎት ክፍያ ላይ ቫት ማስላት' : 'Apply VAT on Service Charge (Compounded)'}
                </span>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {lang === 'am'
                    ? 'በፊስካል ፕሪንተር ስታንዳርድ መሰረት ቫትን ከ (ድምር + የአገልግሎት ክፍያ) ላይ ያሰላል'
                    : 'Calculate VAT on (Subtotal + Service Charge) per fiscal printer standard'}
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={taxOnServiceCharge} 
                  onChange={e => setTaxOnServiceCharge(e.target.checked)} 
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#ea580c]" />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* 3. PAYMENT TENDERS & CREDENTIALS */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold text-gray-400 tracking-wider uppercase">
              {lang === 'am' ? 'የክፍያ አማራጮች እና መለያዎች' : 'Payment Tenders & Credentials'}
            </h2>
            <span className="text-[11px] text-gray-400">
              {lang === 'am' ? 'ለደንበኞች የሚታዩ የክፍያ አማራጮች' : 'Customer digital payment accounts'}
            </span>
          </div>
          <button 
            type="button" 
            onClick={() => setShowCustomModal(true)}
            className="bg-[#fff3ee] hover:bg-[#ffe7dd] text-[#ea580c] text-xs font-extrabold px-3 py-1.5 rounded-full transition flex items-center gap-1 active:scale-95 border border-orange-200/60"
          >
            <Plus className="w-3 h-3" />
            <span>{lang === 'am' ? 'አዲስ ጨምር' : 'Add Custom'}</span>
          </button>
        </div>

        {/* Restore Options for Hidden Default Tenders */}
        {(credentials.telebirr_hidden || credentials.cbe_hidden) && (
          <div className="flex flex-wrap items-center gap-2 p-2.5 bg-gray-50 border border-gray-100 rounded-2xl text-xs">
            <span className="text-[11px] font-bold text-gray-500">
              {lang === 'am' ? 'የተሰረዙ ነባር አማራጮች:' : 'Hidden default tenders:'}
            </span>
            {credentials.telebirr_hidden && (
              <button
                type="button"
                onClick={handleRestoreTelebirr}
                className="text-[11px] font-bold text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg border border-orange-200/80 transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{lang === 'am' ? 'ቴሌብር መልስ' : 'Restore Telebirr'}</span>
              </button>
            )}
            {credentials.cbe_hidden && (
              <button
                type="button"
                onClick={handleRestoreCbe}
                className="text-[11px] font-bold text-purple-600 hover:text-purple-700 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded-lg border border-purple-200/80 transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{lang === 'am' ? 'ሲቢኢ ብር መልስ' : 'Restore CBE Birr'}</span>
              </button>
            )}
          </div>
        )}

        {/* Telebirr Box */}
        {!credentials.telebirr_hidden && (
          <div className="p-4 rounded-2xl border border-orange-200 bg-orange-50/20 space-y-3 transition-all">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1">
                <Smartphone className="w-4 h-4 text-orange-600 shrink-0" />
                <input
                  type="text"
                  value={credentials.telebirr_title || 'Telebirr Business'}
                  onChange={e => setCredentials(c => ({ ...c, telebirr_title: e.target.value }))}
                  placeholder="Telebirr Business"
                  className="bg-transparent font-extrabold text-xs text-orange-950 outline-none border-b border-transparent focus:border-orange-500 w-full max-w-[220px]"
                />
              </div>

              <div className="flex items-center gap-3">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={paymentMethods.telebirr} 
                    onChange={e => setPaymentMethods(p => ({ ...p, telebirr: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#ea580c]" />
                </label>

                <button
                  type="button"
                  onClick={handleDeleteTelebirr}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                  title="Delete Telebirr tender"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase">Merchant Number</label>
                <input 
                  type="text" 
                  value={credentials.telebirr_no} 
                  onChange={e => setCredentials(c => ({ ...c, telebirr_no: e.target.value }))}
                  placeholder="0911234567" 
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase">Account Holder</label>
                <input 
                  type="text" 
                  value={credentials.telebirr_name} 
                  onChange={e => setCredentials(c => ({ ...c, telebirr_name: e.target.value }))}
                  placeholder="ZOM Kitchen" 
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* CBE Birr Box */}
        {!credentials.cbe_hidden && (
          <div className="p-4 rounded-2xl border border-purple-200 bg-purple-50/20 space-y-3 transition-all">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1">
                <Building2 className="w-4 h-4 text-purple-700 shrink-0" />
                <input
                  type="text"
                  value={credentials.cbe_title || 'CBE Birr / Transfer'}
                  onChange={e => setCredentials(c => ({ ...c, cbe_title: e.target.value }))}
                  placeholder="CBE Birr / Transfer"
                  className="bg-transparent font-extrabold text-xs text-purple-950 outline-none border-b border-transparent focus:border-purple-500 w-full max-w-[220px]"
                />
              </div>

              <div className="flex items-center gap-3">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={paymentMethods.cbebirr} 
                    onChange={e => setPaymentMethods(p => ({ ...p, cbebirr: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#ea580c]" />
                </label>

                <button
                  type="button"
                  onClick={handleDeleteCbe}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                  title="Delete CBE Birr tender"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase">Account Number</label>
                <input 
                  type="text" 
                  value={credentials.cbe_no} 
                  onChange={e => setCredentials(c => ({ ...c, cbe_no: e.target.value }))}
                  placeholder="100019283746" 
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase">Account Name</label>
                <input 
                  type="text" 
                  value={credentials.cbe_name} 
                  onChange={e => setCredentials(c => ({ ...c, cbe_name: e.target.value }))}
                  placeholder="ZOM Kitchen PLC" 
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Physical Cash Drawer Toggle */}
        <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-bold text-gray-800">
              {lang === 'am' ? 'ጥሬ ገንዘብ (Physical Cash)' : 'Accept Physical Cash'}
            </span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              checked={paymentMethods.cash} 
              onChange={e => setPaymentMethods(p => ({ ...p, cash: e.target.checked }))}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#ea580c]" />
          </label>
        </div>

        {/* Custom Added Payment Gateways (Full Card Design like CBE) */}
        {customMethods.map((item) => (
          <div
            key={item.id}
            className="p-4 rounded-2xl border border-blue-200 bg-blue-50/20 space-y-3 transition-all"
          >
            {/* Header: Name, Active Toggle & Delete */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1">
                <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomMethods((prev) =>
                      prev.map((c) => (c.id === item.id ? { ...c, name: val } : c))
                    );
                  }}
                  placeholder="Method Name (e.g. Awash Bank)"
                  className="bg-transparent font-extrabold text-xs text-blue-900 outline-none border-b border-transparent focus:border-blue-500 w-full max-w-[200px]"
                />
              </div>

              <div className="flex items-center gap-3">
                {/* Toggle On/Off Switch */}
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.active !== false}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setCustomMethods((prev) =>
                        prev.map((c) => (c.id === item.id ? { ...c, active: val } : c))
                      );
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#ea580c]" />
                </label>

                {/* Delete Button */}
                <button
                  type="button"
                  onClick={() => handleDeleteCustomMethod(item.id)}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                  title="Delete payment method"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Input Fields: Account Number & Account Name */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  ACCOUNT NUMBER
                </label>
                <input
                  type="text"
                  value={item.account_no || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomMethods((prev) =>
                      prev.map((c) => (c.id === item.id ? { ...c, account_no: val } : c))
                    );
                  }}
                  placeholder="e.g. 0132049..."
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  ACCOUNT NAME
                </label>
                <input
                  type="text"
                  value={item.account_name || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomMethods((prev) =>
                      prev.map((c) => (c.id === item.id ? { ...c, account_name: val } : c))
                    );
                  }}
                  placeholder="e.g. Restaurant PLC"
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* PAYMENT & CHECKOUT VERIFICATION */}
      <PaymentVerificationSettings settings={settings} updateSetting={updateSetting} />

      {/* SECURITY & PAYMENT */}
      <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-black text-gray-900">
            {lang === 'am' ? 'ደህንነት እና ክፍያ (Security & Payment)' : 'Security & Payment'}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {lang === 'am'
              ? 'የገንዘብ ተቀባይ የክፍያ ማረጋገጫ ጥብቅ መመሪያ'
              : 'Enforce strict restaurant-level security policy for cashier digital settlements.'}
          </p>
        </div>

        <div className="flex items-center justify-between p-4 bg-orange-50/50 border border-orange-100 rounded-2xl gap-3">
          <div className="pr-2 flex-1">
            <span className="text-xs font-bold text-gray-900 block">
              {lang === 'am'
                ? 'ጥብቅ ቁጥጥር፡ ካሳሪዎች ዲጂታል ደረሰኝ እንዲሰቅሉ አስገድድ'
                : 'Strict Audit: Force Cashiers to Upload Digital Proof'}
            </span>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {lang === 'am'
                ? 'ሲነቃ ካሳሪዎች ለቴሌብር እና ሲቢኢ ክፍያዎች ደረሰኝ ሳይሰቅሉ ሂሳብ መዝጋት አይችሉም።'
                : 'When enabled, cashiers must upload customer screen or receipt before settling digital bills.'}
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input 
              type="checkbox" 
              checked={requireDigitalProof} 
              onChange={() => toggleDigitalProof(requireDigitalProof)} 
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#ea580c]" />
          </label>
        </div>
      </div>

      {/* 4. MAINTENANCE & TEST DATA */}
      <div className="flex items-center justify-between p-4 bg-red-50/50 border border-red-100 rounded-3xl">
        <div>
          <h4 className="text-xs font-bold text-red-900">
            {lang === 'am' ? 'የሙከራ ትዕዛዞችን ማጽጃ' : 'Reset Active Test Orders & Calls'}
          </h4>
          <p className="text-[10px] text-red-600">
            {lang === 'am' ? 'የምግብ ዝርዝር እና ቅንብሮች አይነኩም' : 'Preserves menu items, inventory, and settings.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowResetModal(true)}
          disabled={clearingData}
          className="px-3.5 py-2 bg-white text-red-600 border border-red-200 font-bold text-xs rounded-xl hover:bg-red-50 transition shadow-2xs flex items-center gap-1.5 shrink-0"
        >
          {clearingData ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          <span>{lang === 'am' ? 'አጽዳ' : 'Clear Data'}</span>
        </button>
      </div>

      {/* AUDIT LOG / RECENT ACTIVITY */}
      <AuditLogViewer 
        auditLogs={auditLogs} 
        loading={loadingAuditLogs} 
        onRefresh={fetchAuditLogs} 
        lang={lang} 
      />

      {/* PRIMARY SAVE BUTTON */}
      <div className="pt-2 sticky bottom-4 z-20">
        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={loading}
          className="w-full bg-[#ea580c] hover:bg-[#d94806] text-white font-bold py-3.5 rounded-2xl transition shadow-lg shadow-orange-500/25 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saveSuccess ? (
            <>
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{lang === 'am' ? 'ቅንብሮች ተቀምጠዋል!' : 'Settings Saved Successfully!'}</span>
            </>
          ) : (
            <>
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{lang === 'am' ? 'ቅንብሮችን አስቀምጥ' : 'Save All Changes'}</span>
            </>
          )}
        </button>
      </div>

      {/* CUSTOM PAYMENT GATEWAY MODAL */}
      {showCustomModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-in fade-in slide-in-from-bottom duration-150 space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {lang === 'am' ? 'አዲስ የክፍያ ዘዴ ጨምር' : 'Add Custom Gateway'}
              </h3>
              <button onClick={() => setShowCustomModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomMethod} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የክፍያ ዘዴ ስም' : 'Method Name'}
                </label>
                <input 
                  type="text" 
                  required 
                  value={newMethodName} 
                  onChange={e => setNewMethodName(e.target.value)}
                  placeholder="e.g. Awash Birr, BOA" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የሂሳብ ቁጥር' : 'Account Number'}
                </label>
                <input 
                  type="text" 
                  value={newMethodAccNo} 
                  onChange={e => setNewMethodAccNo(e.target.value)}
                  placeholder="0132049..." 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
                  {lang === 'am' ? 'የሂሳብ ባለቤት ስም' : 'Account Holder Name'}
                </label>
                <input 
                  type="text" 
                  value={newMethodAccName} 
                  onChange={e => setNewMethodAccName(e.target.value)}
                  placeholder="ZOM Restaurant" 
                  className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 font-semibold"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button 
                  type="submit" 
                  className="flex-1 bg-[#ea580c] hover:bg-[#d94806] text-white font-bold py-2.5 rounded-xl transition text-sm active:scale-[0.98]"
                >
                  {lang === 'am' ? 'ጨምር' : 'Add Gateway'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setShowCustomModal(false)} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-4 py-2.5 rounded-xl transition text-sm"
                >
                  {lang === 'am' ? 'ተመለስ' : 'Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET TEST DATA CONFIRMATION MODAL */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-extrabold text-gray-900">
                {lang === 'am' ? 'ትዕዛዞችን ማጽዳት እርግጠኛ ኖት?' : 'Clear Active Orders & Calls?'}
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                {lang === 'am'
                  ? 'እርግጠኛ ነዎት ንቁ የሙከራ ትዕዛዞችን እና የጠረጴዛ ጥሪዎችን ማጽዳት ይፈልጋሉ? የምግብ ዝርዝር፣ ክምችት እና ቅንብሮች አይነኩም።'
                  : 'Are you sure you want to clear active test orders and waiter calls? Menu items, inventory, and settings will remain safe.'}
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={clearingData}
                onClick={() => setShowResetModal(false)}
                className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs transition"
              >
                {lang === 'am' ? 'ተመለስ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={clearingData}
                onClick={handleClearTestData}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs transition shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {clearingData ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{lang === 'am' ? 'አዎ፣ አጽዳ' : 'Yes, Clear'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
