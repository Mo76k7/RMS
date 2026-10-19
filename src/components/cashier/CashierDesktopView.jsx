import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator, ShieldCheck, CheckSquare, Printer, Volume2, VolumeX,
  Lock, Clock, Smartphone, Landmark, Banknote, Check, X, Search,
  Plus, Minus, Trash2, ExternalLink, FileText, ChevronRight,
  Monitor, RefreshCw, AlertCircle, Eye, ShoppingCart, User
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { calculateOrderTotals, calculateBatchTotals } from '../../utils/billing';
import { playAlertSound } from '../../utils/audio';

function formatElapsed(isoString) {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  return `${diffHours}h ${diffMins % 60}m ago`;
}

export default function CashierDesktopView({
  restaurant,
  staff,
  lang = 'en',
  setLang,
  soundEnabled,
  toggleSound,
  autoPrint,
  toggleAutoPrint,
  activeShift,
  onOpenShift,
  onEndShift,
  onShowShiftSummary,
  onLock,
  onSwitchLayout,
  // Data
  tableGroups = [],
  verifyTableGroups = [],
  settledOrders = [],
  currentShiftOrders = [],
  verifiedHistoryGroups = [],
  // Shift metrics
  shiftTotal = 0,
  shiftCashTotal = 0,
  shiftTelebirrTotal = 0,
  shiftCbeTotal = 0,
  customTenderBreakdown = {},
  shiftStartingFloat = 0,
  shiftExpectedCash = 0,
  settledViewMode = 'shift',
  setSettledViewMode,
  // Handlers
  onSettleTable,
  onVerifyTable,
  onPrintReceipt,
  onPrintZReport,
  onVoidOrder,
  onClearHistory,
  lastClosedShift = null
}) {
  // Main view mode: 'pos' (3-column) or 'settled' (ledger & shift)
  const [viewTab, setViewTab] = useState('pos'); // 'pos' | 'settled'

  // Selected table in Column 3
  const [selectedTable, setSelectedTable] = useState(() => {
    return verifyTableGroups[0]?.tableNo || tableGroups[0]?.tableNo || null;
  });

  // Column 3 Drawer Mode: 'table' | 'direct'
  const [activeCheckMode, setActiveCheckMode] = useState('table');

  // Direct POS state (Column 2 & 3)
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [selectedCat, setSelectedCat] = useState('all');
  const [menuSearch, setMenuSearch] = useState('');
  const [directCart, setDirectCart] = useState({});
  const [directOrderType, setDirectOrderType] = useState('takeaway'); // 'takeaway' | 'dine_in'
  const [directTableNum, setDirectTableNum] = useState('Counter');
  const [selectedTender, setSelectedTender] = useState('cash'); // 'cash' | 'telebirr' | 'cbe'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedImage, setExpandedImage] = useState(null);

  // Auto-select first active table if selection is cleared
  useEffect(() => {
    if (!selectedTable) {
      if (verifyTableGroups.length > 0) {
        setSelectedTable(verifyTableGroups[0].tableNo);
      } else if (tableGroups.length > 0) {
        setSelectedTable(tableGroups[0].tableNo);
      }
    }
  }, [verifyTableGroups, tableGroups, selectedTable]);

  // Fetch Menu for Center Direct POS
  useEffect(() => {
    if (!restaurant?.id) return;
    const fetchMenu = async () => {
      const [{ data: cats }, { data: items }] = await Promise.all([
        supabase.from('categories').select('*').eq('restaurant_id', restaurant.id).order('name_en'),
        supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_available', true).order('name_en')
      ]);
      if (cats) setCategories(cats);
      if (items) setMenuItems(items);
    };
    fetchMenu();
  }, [restaurant?.id]);

  // Add item to Direct Cart
  const handleAddToCart = (item) => {
    setDirectCart(prev => {
      const existing = prev[item.id] || { ...item, quantity: 0 };
      return {
        ...prev,
        [item.id]: { ...existing, quantity: existing.quantity + 1 }
      };
    });
    // Auto-focus Direct Cart in Drawer if empty
    if (Object.keys(directCart).length === 0) {
      setActiveCheckMode('direct');
    }
  };

  const handleUpdateDirectQty = (itemId, delta) => {
    setDirectCart(prev => {
      const existing = prev[itemId];
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      const next = { ...prev };
      if (nextQty <= 0) {
        delete next[itemId];
      } else {
        next[itemId] = { ...existing, quantity: nextQty };
      }
      return next;
    });
  };

  // Find currently selected table data
  const selectedVerifyGroup = useMemo(() => {
    return verifyTableGroups.find(g => String(g.tableNo) === String(selectedTable));
  }, [verifyTableGroups, selectedTable]);

  const selectedUnpaidGroup = useMemo(() => {
    return tableGroups.find(g => String(g.tableNo) === String(selectedTable));
  }, [tableGroups, selectedTable]);

  const activeGroup = selectedVerifyGroup || selectedUnpaidGroup;
  const isTable = activeCheckMode === 'table';
  const isPendingVerification = Boolean(isTable && selectedVerifyGroup);

  // Calculate Active Table totals via billing.js
  const activeTableBilling = useMemo(() => {
    if (!activeGroup) return null;
    const ordersList = activeGroup.rows || activeGroup.orders || (activeGroup.syntheticOrder ? [activeGroup.syntheticOrder] : null);
    if (ordersList && ordersList.length > 0) {
      return calculateBatchTotals({
        orders: ordersList,
        restaurant
      });
    }
    if (activeGroup.items && activeGroup.items.length > 0) {
      return calculateOrderTotals({
        items: activeGroup.items,
        restaurant
      });
    }
    return {
      subtotal: Number(activeGroup.subtotal || 0),
      serviceCharge: Number(activeGroup.service_charge || 0),
      vat: Number(activeGroup.tax_amount || 0),
      tip: Number(activeGroup.tip_amount || 0),
      grandTotal: Number(activeGroup.total_amount || 0),
      basePayable: Number(activeGroup.base_payable || activeGroup.total_amount || 0)
    };
  }, [activeGroup, restaurant]);

  // Calculate Direct Cart totals via billing.js
  const directCartList = useMemo(() => Object.values(directCart), [directCart]);
  const directBilling = useMemo(() => {
    return calculateOrderTotals({
      items: directCartList,
      restaurant
    });
  }, [directCartList, restaurant]);

  const currentBilling = useMemo(() => {
    if (isTable) {
      return activeTableBilling || {
        subtotal: 0,
        serviceCharge: 0,
        vat: 0,
        tip: 0,
        grandTotal: 0
      };
    }
    return directBilling;
  }, [isTable, activeTableBilling, directBilling]);

  // Filtered menu items
  const filteredMenuItems = useMemo(() => {
    return menuItems.filter(item => {
      // Filter out test/corrupt items with price > 100,000 ETB
      if (Number(item.price) > 100000) return false;
      const matchesCat = selectedCat === 'all' || item.category_id === selectedCat;
      const q = menuSearch.trim().toLowerCase();
      const matchesSearch = !q ||
        (item.name_en && item.name_en.toLowerCase().includes(q)) ||
        (item.name_am && item.name_am.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCat, menuSearch]);

  // Settle Active Check
  const handleSettleActiveCheck = async () => {
    if (isSubmitting) return;

    if (activeCheckMode === 'table') {
      if (!selectedTable) {
        alert('Please select a table to settle.');
        return;
      }
      setIsSubmitting(true);
      try {
        if (selectedVerifyGroup) {
          await onVerifyTable(selectedTable, true, selectedVerifyGroup.syntheticOrder);
        } else {
          await onSettleTable(selectedTable, selectedTender);
        }
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // Direct POS Counter settlement
      if (directCartList.length === 0) {
        alert('Direct POS cart is empty. Add items from the menu first.');
        return;
      }
      setIsSubmitting(true);
      try {
        const orderPayload = {
          restaurant_id: restaurant.id,
          table_number: directOrderType === 'takeaway' ? 'Counter' : (directTableNum || 'Counter'),
          order_type: directOrderType,
          status: 'completed',
          payment_status: 'paid',
          payment_method: selectedTender,
          cashier_name: staff?.name || 'Cashier',
          shift_id: activeShift?.id || null,
          subtotal: directBilling.subtotal,
          tax_amount: directBilling.vat,
          service_charge: directBilling.serviceCharge,
          total_amount: directBilling.grandTotal,
          total: directBilling.grandTotal,
          tax_mode: directBilling.taxMode,
          items: directCartList.map(i => ({
            id: i.id,
            name: i.name_en || i.name_am,
            name_en: i.name_en,
            name_am: i.name_am,
            price: Number(i.price),
            quantity: i.quantity,
            total: Number(i.price) * i.quantity
          })),
          settled_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        const { data, error } = await supabase.from('orders').insert([orderPayload]).select().single();
        if (error) throw error;

        if (autoPrint && onPrintReceipt && data) {
          onPrintReceipt(data);
        }
        if (soundEnabled) {
          playAlertSound('bill');
        }

        setDirectCart({});
        alert(lang === 'am' ? 'ትዕዛዝ ተከፍሎ ተመዝግቧል!' : 'Direct order settled successfully!');
      } catch (err) {
        console.error('Error settling direct order:', err);
        alert('Failed to settle order: ' + err.message);
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  // Resolve receipt public URL for thumbnail preview
  const activeReceiptUrl = useMemo(() => {
    if (!selectedVerifyGroup?.receipt_url) return null;
    let url = selectedVerifyGroup.receipt_url;
    if (url && !url.startsWith('http')) {
      const { data } = supabase.storage.from('payment-receipts').getPublicUrl(url);
      url = data?.publicUrl || null;
    }
    return url;
  }, [selectedVerifyGroup]);

  const totalPendingCount = verifyTableGroups.length + tableGroups.length;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans select-none">
      {/* ── Top Command Bar ── */}
      <header className="bg-slate-900 border-b border-slate-800 text-white px-5 py-2.5 flex items-center justify-between shrink-0 shadow-md">
        {/* Left: Brand Badge & Info */}
        <div className="flex items-center gap-3.5 min-w-fit shrink-0">
          <div className="w-10 h-10 bg-brand-primary rounded-xl flex items-center justify-center text-white font-black shadow-inner shrink-0">
            <Calculator className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-fit">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight text-white whitespace-nowrap">
                {restaurant?.name || 'RMS POS'}
              </span>
              <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                Desktop POS
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 whitespace-nowrap">
              <span>
                {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-slate-300 font-semibold">
                <User className="w-3.5 h-3.5 text-slate-400" />
                {staff?.name || 'Cashier'}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Workspace Mode Pills */}
        <div className="flex items-center bg-slate-800/80 p-1 rounded-xl border border-slate-700/60 shadow-inner shrink-0">
          <button
            type="button"
            onClick={() => setViewTab('pos')}
            className={`py-1.5 px-3 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              viewTab === 'pos'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{lang === 'am' ? 'ጠረጴዛዎች እና ማረጋገጫ' : 'Tables & Verify'}</span>
            {totalPendingCount > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                viewTab === 'pos' ? 'bg-white/20 text-white' : 'bg-orange-500 text-white'
              }`}>
                {totalPendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewTab('settled')}
            className={`py-1.5 px-3 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              viewTab === 'settled'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{lang === 'am' ? 'የተከፈሉ እና ፈረቃ' : 'Settled & Shift'}</span>
            {settledOrders.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                viewTab === 'settled' ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-300'
              }`}>
                {settledOrders.length}
              </span>
            )}
          </button>
        </div>

        {/* Right: Quick Actions, Shift, Switcher, Lock */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Layout Switcher to Mobile View */}
          <button
            type="button"
            onClick={() => onSwitchLayout('mobile')}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Switch back to standard Mobile Cashier View"
          >
            <Smartphone className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'am' ? 'ሞባይል እይታ' : 'Mobile View'}</span>
          </button>

          {/* Shift Session Toggle */}
          {activeShift ? (
            <button
              type="button"
              onClick={onEndShift}
              className="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="Click to End Active Cashier Shift"
            >
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
              <span>Shift: <strong className="text-amber-200">{activeShift.starting_cash || 0} Br</strong></span>
              <span className="text-[10px] opacity-75">| End</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenShift}
              className="px-3 py-2 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <div className="w-2 h-2 rounded-full bg-rose-400"></div>
              <span>{lang === 'am' ? 'ፈረቃ ክፈት' : 'Open Shift'}</span>
            </button>
          )}

          {/* Auto Print */}
          <button
            type="button"
            onClick={toggleAutoPrint}
            className={`p-2 rounded-xl border text-xs font-bold transition flex items-center justify-center w-9 h-9 cursor-pointer ${
              autoPrint
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
            }`}
            title={autoPrint ? 'Auto-Print: ON' : 'Auto-Print: OFF'}
          >
            <Printer className="w-4 h-4" />
          </button>

          {/* Sound */}
          <button
            type="button"
            onClick={toggleSound}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition flex items-center justify-center w-9 h-9 cursor-pointer"
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
          >
            {lang === 'en' ? 'አማ' : 'EN'}
          </button>

          {/* Staff Lock */}
          <button
            type="button"
            onClick={onLock}
            className="p-2 rounded-xl bg-slate-800 hover:bg-red-500/20 hover:text-red-400 border border-slate-700 text-slate-300 transition flex items-center justify-center w-9 h-9 cursor-pointer"
            title="Lock Cashier Terminal"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ── Main POS Workspace: 3-Column Layout ── */}
      {viewTab === 'pos' && (
        <main className="grid grid-cols-12 gap-4 h-[calc(100vh-61px)] overflow-hidden p-4 bg-slate-100">
          
          {/* ═══════════════════════════════════════════════════════════ */}
          {/* COLUMN 1: LEFT (col-span-3) — Verification & Tables        */}
          {/* ═══════════════════════════════════════════════════════════ */}
          <div className="col-span-3 flex flex-col gap-4 overflow-y-auto pr-1">
            
            {/* 1.1 Pending Verification Section */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col gap-2.5 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <h2 className="font-black text-xs uppercase tracking-wider text-slate-800">
                    {lang === 'am' ? 'ማረጋገጫ ይጠብቃል' : 'Pending Verification'}
                  </h2>
                </div>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  verifyTableGroups.length > 0 ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-400'
                }`}>
                  {verifyTableGroups.length}
                </span>
              </div>

              {verifyTableGroups.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs font-medium">
                  {lang === 'am' ? 'ምንም ማረጋገጫ የለም' : 'No pending receipts'}
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-0.5">
                  {verifyTableGroups.map(group => {
                    const isSelected = activeCheckMode === 'table' && String(selectedTable) === String(group.tableNo);
                    let receiptUrl = group.receipt_url;
                    if (receiptUrl && !receiptUrl.startsWith('http')) {
                      const { data } = supabase.storage.from('payment-receipts').getPublicUrl(receiptUrl);
                      receiptUrl = data?.publicUrl || null;
                    }

                    return (
                      <div
                        key={group.tableNo}
                        onClick={() => {
                          setSelectedTable(group.tableNo);
                          setActiveCheckMode('table');
                        }}
                        className={`p-3 rounded-xl border transition cursor-pointer flex flex-col gap-2 ${
                          isSelected
                            ? 'bg-amber-50/70 border-amber-400 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-amber-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-xs text-slate-900">
                            Table {group.tableNo} • <span className="uppercase text-amber-700 font-black">{group.payment_method}</span>
                          </span>
                          <span className="text-xs font-black text-emerald-700">
                            {Number(group.total_amount).toFixed(2)} Br
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatElapsed(group.latestAt)}
                          </span>
                          {group.payment_reference && (
                            <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                              Ref: {group.payment_reference.slice(-6)}
                            </span>
                          )}
                        </div>

                        {/* Action buttons directly on card */}
                        <div className="flex gap-2 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onVerifyTable(group.tableNo, false, group.syntheticOrder);
                            }}
                            className="flex-1 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] rounded-lg transition active:scale-95 border border-rose-200 cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onVerifyTable(group.tableNo, true, group.syntheticOrder);
                            }}
                            className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition active:scale-95 shadow-2xs cursor-pointer"
                          >
                            Approve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 1.2 Unpaid Active Tables Section */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex-1 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-orange-600" />
                  <h2 className="font-black text-xs uppercase tracking-wider text-slate-800">
                    {lang === 'am' ? 'ክፍት ጠረጴዛዎች' : 'Active Tables'}
                  </h2>
                </div>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  tableGroups.length > 0 ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-400'
                }`}>
                  {tableGroups.length}
                </span>
              </div>

              {tableGroups.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs font-medium my-auto">
                  {lang === 'am' ? 'ምንም ክፍት ሂሳብ የለም' : 'No active unpaid tables'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-0.5 flex-1 content-start">
                  {tableGroups.map(group => {
                    const isSelected = activeCheckMode === 'table' && String(selectedTable) === String(group.tableNo);
                    return (
                      <button
                        key={group.tableNo}
                        type="button"
                        onClick={() => {
                          setSelectedTable(group.tableNo);
                          setActiveCheckMode('table');
                        }}
                        className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-orange-50/70 border-orange-500 shadow-sm ring-1 ring-orange-500'
                            : 'bg-slate-50/60 border-slate-200 hover:border-orange-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                            T-{group.tableNo}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">
                            {group.roundCount} rd
                          </span>
                        </div>

                        <div>
                          <div className="font-black text-xs text-orange-600">
                            {Number(group.total_amount).toFixed(2)} Br
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {formatElapsed(group.latestAt)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          {/* ═══════════════════════════════════════════════════════════ */}
          {/* COLUMN 2: CENTER (col-span-5) — Direct POS Menu            */}
          {/* ═══════════════════════════════════════════════════════════ */}
          <div className="col-span-5 flex flex-col bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs overflow-hidden">
            {/* Header with Search */}
            <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
              <div>
                <h2 className="font-black text-sm text-slate-900">
                  {lang === 'am' ? 'የቀጥታ ሽያጭ ማዘዣ' : 'Direct POS Menu'}
                </h2>
                <p className="text-[11px] text-slate-400">Quick-tap items to add to current order</p>
              </div>

              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder={lang === 'am' ? 'ፈልግ...' : 'Search menu...'}
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-primary"
                />
              </div>
            </div>

            {/* Category Pills Row */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3 shrink-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCat === 'all'
                    ? 'bg-brand-primary text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {lang === 'am' ? 'ሁሉም' : 'All'}
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedCat === cat.id
                      ? 'bg-brand-primary text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {lang === 'am' && cat.name_am ? cat.name_am : cat.name_en}
                </button>
              ))}
            </div>

            {/* Menu Items Grid: 3 columns, high-density, no images */}
            <div className="grid grid-cols-3 gap-2.5 overflow-y-auto pr-1 flex-1 content-start">
              {filteredMenuItems.map(item => {
                const inCartQty = directCart[item.id]?.quantity || 0;
                const displayName = lang === 'am' && item.name_am ? item.name_am : item.name_en;

                return (
                  <div
                    key={item.id}
                    onClick={() => handleAddToCart(item)}
                    className="p-3 bg-slate-50 hover:bg-orange-50/60 border border-slate-200 hover:border-orange-300 rounded-xl transition flex flex-col justify-between gap-2 cursor-pointer shadow-2xs active:scale-[0.98]"
                  >
                    <div>
                      <h4 className="font-bold text-xs text-slate-800 line-clamp-2 leading-snug min-h-[30px]">
                        {displayName}
                      </h4>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <div>
                        <span className="font-black text-xs text-orange-600">
                          {Number(item.price).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 ml-0.5">ETB</span>
                      </div>

                      <div className="flex items-center gap-1">
                        {inCartQty > 0 && (
                          <span className="bg-orange-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-md">
                            {inCartQty}
                          </span>
                        )}
                        <span className="w-6 h-6 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center font-black text-xs hover:bg-orange-600 hover:text-white transition">
                          +
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════ */}
          {/* COLUMN 3: RIGHT (col-span-4) — Active Check & Settlement   */}
          {/* ═══════════════════════════════════════════════════════════ */}
          <div className="col-span-4 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            
            {/* Dark Slate Header (#1e293b) with Mode Toggle */}
            <div className="bg-[#1e293b] text-white p-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-800/90 p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => setActiveCheckMode('table')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                    activeCheckMode === 'table'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Table {selectedTable ? `#${selectedTable}` : 'Check'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCheckMode('direct')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                    activeCheckMode === 'direct'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ShoppingCart className="w-3 h-3" />
                  <span>Direct Cart</span>
                  {directCartList.length > 0 && (
                    <span className="bg-white/20 text-white text-[10px] px-1 rounded-full font-black">
                      {directCartList.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Status Badge */}
              {activeCheckMode === 'table' ? (
                selectedVerifyGroup ? (
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                    Verification
                  </span>
                ) : selectedUnpaidGroup ? (
                  <span className="bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                    Unpaid
                  </span>
                ) : (
                  <span className="text-slate-400 text-xs">No Selection</span>
                )
              ) : (
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                  Counter Order
                </span>
              )}
            </div>

            {/* Bill Overview: Scrollable Itemized List */}
            <div className="flex-1 min-h-[140px] overflow-y-auto p-4 flex flex-col gap-3">
              {activeCheckMode === 'table' ? (
                activeGroup ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100 shrink-0">
                      <span className="font-bold">Table #{activeGroup.tableNo} Check</span>
                      <span>{activeGroup.roundCount || 1} round(s)</span>
                    </div>

                    <div className="flex flex-col gap-1.5 flex-1">
                      {activeGroup.items.map((it, idx) => {
                        const itemQty = Number(it.quantity ?? it.qty ?? 1);
                        const itemPrice = Number(it.price ?? it.unit_price ?? it.item_price ?? 0);
                        const itemTotal = Number(it.total ?? it.total_price ?? (itemPrice * itemQty));
                        return (
                          <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-slate-50">
                            <span className="font-medium text-slate-800 truncate pr-2">
                              <strong className="text-slate-900 mr-1.5">{itemQty}x</strong>
                              {it.name || it.name_en || it.name_am || 'Dish'}
                            </span>
                            <span className="font-bold text-slate-700 shrink-0">
                              {itemTotal.toFixed(2)} Br
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="my-auto text-center text-slate-400 text-xs py-12">
                    Select a table from the left column to view check.
                  </div>
                )
              ) : (
                /* Direct POS Cart */
                directCartList.length === 0 ? (
                  <div className="my-auto text-center text-slate-400 text-xs py-12">
                    Direct cart is empty. Click items in the menu to add.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {/* Order Type Toggle */}
                    <div className="flex bg-slate-100 p-1 rounded-xl mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDirectOrderType('takeaway');
                          setDirectTableNum('Counter');
                        }}
                        className={`flex-1 py-1 text-xs font-bold rounded-lg transition ${
                          directOrderType === 'takeaway' ? 'bg-white shadow-2xs text-orange-600' : 'text-slate-500'
                        }`}
                      >
                        Takeaway
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDirectOrderType('dine_in');
                          setDirectTableNum('1');
                        }}
                        className={`flex-1 py-1 text-xs font-bold rounded-lg transition ${
                          directOrderType === 'dine_in' ? 'bg-white shadow-2xs text-orange-600' : 'text-slate-500'
                        }`}
                      >
                        Dine In
                      </button>
                    </div>

                    {directCartList.map(item => (
                      <div key={item.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                        <div className="min-w-0 pr-2">
                          <p className="font-bold text-slate-800 truncate">{item.name_en || item.name_am}</p>
                          <p className="text-[10px] text-slate-400">{Number(item.price).toLocaleString()} ETB each</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateDirectQty(item.id, -1)}
                            className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
                          >
                            -
                          </button>
                          <span className="font-black text-xs w-4 text-center">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateDirectQty(item.id, 1)}
                            className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
                          >
                            +
                          </button>
                          <span className="font-black text-xs text-slate-800 w-16 text-right">
                            {(Number(item.price) * item.quantity).toFixed(2)} Br
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>

            {/* Financial Breakdown (billing.js powered) & Actions */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex flex-col gap-2 shrink-0">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Subtotal:</span>
                <span className="font-semibold text-slate-700">{currentBilling.subtotal.toFixed(2)} Br</span>
              </div>

              {Number(currentBilling.serviceCharge) > 0 && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Service Charge:</span>
                  <span className="font-semibold text-slate-700">{Number(currentBilling.serviceCharge).toFixed(2)} Br</span>
                </div>
              )}

              {Number(currentBilling.vat) > 0 && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>VAT / Tax:</span>
                  <span className="font-semibold text-slate-700">{Number(currentBilling.vat).toFixed(2)} Br</span>
                </div>
              )}

              {Number(currentBilling.tip) > 0 && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Tip:</span>
                  <span className="font-semibold text-slate-700">{Number(currentBilling.tip).toFixed(2)} Br</span>
                </div>
              )}

              {/* Highlighted Total Due Box */}
              <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl shadow-2xs">
                <div>
                  <span className="text-[10px] uppercase font-black tracking-wider text-slate-400 block">Total Due</span>
                  <span className="text-xl font-black text-brand-primary">{Number(currentBilling.grandTotal).toFixed(2)} Br</span>
                </div>
                {isPendingVerification ? (
                  <span className="text-[11px] font-black text-amber-700 uppercase bg-amber-100/90 px-2.5 py-1 rounded-md border border-amber-300">
                    Submitted via {(selectedVerifyGroup.payment_method || 'DIGITAL').toUpperCase()}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-slate-500 uppercase">
                    {selectedTender}
                  </span>
                )}
              </div>

              {/* PENDING VERIFICATION Inspector Mode */}
              {isPendingVerification ? (
                <>
                  {/* Receipt Proof Attached Card */}
                  <div className="p-3 bg-amber-50/90 rounded-xl border border-amber-200 flex flex-col gap-2 shadow-2xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-amber-950 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        Receipt Proof Attached
                      </span>
                      <span className="text-[10px] font-black text-amber-800 uppercase bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300">
                        {selectedVerifyGroup.payment_method}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {activeReceiptUrl ? (
                        <div
                          onClick={() => setExpandedImage(activeReceiptUrl)}
                          className="w-16 h-16 rounded-xl overflow-hidden border-2 border-amber-400 bg-white cursor-pointer relative group shrink-0 shadow-xs"
                          title="Click to view full receipt"
                        >
                          <img src={activeReceiptUrl} alt="Receipt" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white font-bold text-[10px] gap-1">
                            <Eye className="w-4 h-4" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-amber-100/60 border border-amber-200 flex flex-col items-center justify-center text-amber-600 shrink-0">
                          <FileText className="w-5 h-5 mb-0.5" />
                          <span className="text-[9px] font-bold">No Image</span>
                        </div>
                      )}

                      <div className="min-w-0 flex-1 text-xs space-y-0.5">
                        <p className="font-bold text-slate-900 truncate">
                          Ref: <span className="font-mono text-amber-900 font-black">{selectedVerifyGroup.payment_reference || 'N/A'}</span>
                        </p>
                        {selectedVerifyGroup.collected_by_waiter && (
                          <p className="text-[11px] text-slate-600 truncate">
                            Submitted by: <strong className="text-slate-800">{selectedVerifyGroup.collected_by_waiter}</strong>
                          </p>
                        )}
                        <p className="text-[11px] text-slate-600">
                          Amount: <strong className="text-emerald-700">{Number(currentBilling.grandTotal).toFixed(2)} Br</strong>
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatElapsed(selectedVerifyGroup.latestAt)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Verification Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={async () => {
                        setIsSubmitting(true);
                        try {
                          await onVerifyTable(selectedVerifyGroup.tableNo, false, selectedVerifyGroup.syntheticOrder);
                        } finally {
                          setIsSubmitting(false);
                        }
                      }}
                      className="py-3 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-black text-xs rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <X className="w-4 h-4 stroke-[3]" />
                      <span>Reject Payment</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={async () => {
                        setIsSubmitting(true);
                        try {
                          await onVerifyTable(selectedVerifyGroup.tableNo, true, selectedVerifyGroup.syntheticOrder);
                        } finally {
                          setIsSubmitting(false);
                        }
                      }}
                      className="py-3 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>Approve & Verify ({Number(currentBilling.grandTotal).toFixed(2)} Br)</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                /* UNPAID Settlement Mode */
                <>
                  {/* Tender Selector */}
                  <div className="grid grid-cols-3 gap-1.5 mt-1">
                    {[
                      { id: 'cash', label: 'Cash', icon: Banknote },
                      { id: 'telebirr', label: 'Telebirr', icon: Smartphone },
                      { id: 'cbe', label: 'CBE / Bank', icon: Landmark }
                    ].map(tender => {
                      const Icon = tender.icon;
                      const isChosen = selectedTender === tender.id;
                      return (
                        <button
                          key={tender.id}
                          type="button"
                          onClick={() => setSelectedTender(tender.id)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer border ${
                            isChosen
                              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{tender.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Settlement Primary Button */}
                  <button
                    type="button"
                    onClick={handleSettleActiveCheck}
                    disabled={(isTable ? (!activeGroup || currentBilling.grandTotal <= 0) : (directCartList.length === 0)) || isSubmitting}
                    className="w-full mt-1 py-3 bg-brand-primary hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>Settle Bill ({Number(currentBilling.grandTotal).toFixed(2)} Br)</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

        </main>
      )}

      {/* ── Settled & Shift Mode: Desktop Summary View ── */}
      {viewTab === 'settled' && (
        <main className="h-[calc(100vh-61px)] overflow-y-auto p-6 bg-slate-100 flex flex-col gap-6">
          
          {/* Shift Revenue Breakdown Cards */}
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Total Revenue
              </span>
              <p className="text-2xl font-black text-brand-primary">
                {shiftTotal.toFixed(2)} <span className="text-xs font-bold">Br</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Across all settled orders</p>
            </div>

            <div className="bg-emerald-50/60 p-5 rounded-2xl border border-emerald-200 shadow-2xs">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block mb-1">
                Cash Sales
              </span>
              <p className="text-2xl font-black text-emerald-700">
                {shiftCashTotal.toFixed(2)} <span className="text-xs font-bold">Br</span>
              </p>
              <p className="text-[11px] text-emerald-700/70 mt-1">Expected in register</p>
            </div>

            <div className="bg-sky-50/60 p-5 rounded-2xl border border-sky-200 shadow-2xs">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-800 block mb-1">
                Telebirr
              </span>
              <p className="text-2xl font-black text-sky-700">
                {shiftTelebirrTotal.toFixed(2)} <span className="text-xs font-bold">Br</span>
              </p>
              <p className="text-[11px] text-sky-700/70 mt-1">Digital merchant settlement</p>
            </div>

            <div className="bg-purple-50/60 p-5 rounded-2xl border border-purple-200 shadow-2xs">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-800 block mb-1">
                CBE / Bank
              </span>
              <p className="text-2xl font-black text-purple-700">
                {shiftCbeTotal.toFixed(2)} <span className="text-xs font-bold">Br</span>
              </p>
              <p className="text-[11px] text-purple-700/70 mt-1">Direct account transfers</p>
            </div>
          </div>

          {/* Active Shift Card & Actions */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {activeShift ? 'Active Cashier Shift' : 'No Active Shift Session'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeShift ? (
                    <>
                      Opening Float: <strong>{shiftStartingFloat.toFixed(2)} Br</strong> • Expected Cash: <strong>{shiftExpectedCash.toFixed(2)} Br</strong>
                    </>
                  ) : (
                    'Open a shift to track cash drawer float and generate Z-reports'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {lastClosedShift && (
                <button
                  type="button"
                  onClick={() => onPrintZReport(lastClosedShift)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Last Z-Report</span>
                </button>
              )}

              <button
                type="button"
                onClick={onShowShiftSummary}
                className="px-4 py-2 bg-brand-primary text-white hover:bg-orange-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Shift Summary</span>
              </button>
            </div>
          </div>

          {/* Settled Orders Table & Verified History Tab */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettledViewMode('shift')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settledViewMode === 'shift'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Active Shift ({currentShiftOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSettledViewMode('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settledViewMode === 'all'
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Entire Day ({settledOrders.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Verified History ({verifiedHistoryGroups.length})
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  disabled={verifiedHistoryGroups.length === 0}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Clear History
                </button>
              </div>
            </div>

            {/* List of Orders */}
            {((settledViewMode === 'shift' ? currentShiftOrders : settledOrders).length === 0) ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                No settled orders recorded for this timeframe.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-black tracking-wider">
                      <th className="py-2.5 px-3">Table / Source</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Tender</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Cashier</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(settledViewMode === 'shift' ? currentShiftOrders : settledOrders).map(order => (
                      <tr key={order.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-3 font-bold text-slate-800">
                          Table {order.table_number || 'Direct'}
                        </td>
                        <td className="py-3 px-3 font-extrabold text-brand-primary">
                          {Number(order.total_amount || 0).toFixed(2)} Br
                        </td>
                        <td className="py-3 px-3">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-bold uppercase text-[10px]">
                            {order.payment_method || 'cash'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {new Date(order.settled_at || order.updated_at || order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3 px-3 text-slate-500 font-medium">
                          {order.cashier_name || 'Cashier'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPrintReceipt(order)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                              title="Reprint receipt"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onVoidOrder(order.id)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition"
                              title="Void / Refund"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </main>
      )}

      {/* Expanded Image Modal */}
      {expandedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-[toastIn_0.2s_ease-out]"
          onClick={() => setExpandedImage(null)}
        >
          <div className="relative max-w-2xl max-h-[90vh] bg-white rounded-2xl p-2 shadow-2xl" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setExpandedImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 bg-slate-900 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={expandedImage} alt="Receipt Proof" className="max-w-full max-h-[85vh] rounded-xl object-contain mx-auto" />
          </div>
        </div>
      )}
    </div>
  );
}
