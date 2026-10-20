import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calculator, ShieldCheck, CheckSquare, Printer, Volume2, VolumeX,
  Lock, Clock, Smartphone, Landmark, Banknote, Check, X, Search,
  Plus, Minus, Trash2, ExternalLink, FileText, ChevronRight,
  Monitor, RefreshCw, AlertCircle, Eye, ShoppingCart, User, Utensils,
  Menu, ArrowLeft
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
  directTableNumber,
  setDirectTableNumber,
  // Proof Props
  requireCashierProof = false,
  setRequireCashierProof,
  cashierProofFile = null,
  setCashierProofFile,
  cashierProofRef = '',
  setCashierProofRef,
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
  const [localDirectTableNum, setLocalDirectTableNum] = useState('Counter');
  const directTableNum = directTableNumber !== undefined ? directTableNumber : localDirectTableNum;
  const setDirectTableNum = setDirectTableNumber || setLocalDirectTableNum;
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [selectedTender, setSelectedTender] = useState('cash'); // 'cash' | 'telebirr' | 'cbe'
  const [desktopTip, setDesktopTip] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedImage, setExpandedImage] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);

  // Reset desktop tip whenever selectedTable changes or check mode changes
  useEffect(() => {
    setDesktopTip('');
    if (setCashierProofFile) setCashierProofFile(null);
    if (setCashierProofRef) setCashierProofRef('');
  }, [selectedTable, activeCheckMode, setCashierProofFile, setCashierProofRef]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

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
    // If in dine_in mode and no table number is entered yet, default to selectedTable
    if (directOrderType === 'dine_in') {
      const isInvalid = !directTableNum || directTableNum === 'Counter' || directTableNum === 'Takeaway' || directTableNum === '0';
      if (isInvalid && selectedTable) {
        setDirectTableNum(String(selectedTable));
      }
    }
    setDirectCart(prev => {
      const existing = prev[item.id] || { ...item, quantity: 0 };
      return {
        ...prev,
        [item.id]: { ...existing, quantity: existing.quantity + 1 }
      };
    });
    // Auto-focus Direct Cart in Right Panel
    setActiveCheckMode('direct');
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

  // Filtered active tables based on quick table number search
  const filteredTableGroups = useMemo(() => {
    if (!tableSearchQuery.trim()) return tableGroups;
    const q = tableSearchQuery.trim().toLowerCase();
    return tableGroups.filter(g => String(g.tableNo).toLowerCase().includes(q));
  }, [tableGroups, tableSearchQuery]);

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
    const resolvedTipAmount = !isPendingVerification ? (Number(desktopTip) || 0) : undefined;
    if (ordersList && ordersList.length > 0) {
      return calculateBatchTotals({
        orders: ordersList,
        restaurant,
        tipAmount: resolvedTipAmount
      });
    }
    if (activeGroup.items && activeGroup.items.length > 0) {
      return calculateOrderTotals({
        items: activeGroup.items,
        restaurant,
        tipAmount: resolvedTipAmount !== undefined ? resolvedTipAmount : Number(activeGroup.tip_amount || 0)
      });
    }
    const tipVal = resolvedTipAmount !== undefined ? resolvedTipAmount : Number(activeGroup.tip_amount || 0);
    const base = Number(activeGroup.base_payable || activeGroup.total_amount || 0);
    return {
      subtotal: Number(activeGroup.subtotal || 0),
      serviceCharge: Number(activeGroup.service_charge || 0),
      vat: Number(activeGroup.tax_amount || 0),
      tip: tipVal,
      grandTotal: base + tipVal,
      basePayable: base
    };
  }, [activeGroup, restaurant, desktopTip, isPendingVerification]);

  // Calculate Direct Cart totals via billing.js
  const directCartList = useMemo(() => Object.values(directCart), [directCart]);
  const directBilling = useMemo(() => {
    return calculateOrderTotals({
      items: directCartList,
      restaurant,
      tipAmount: Number(desktopTip) || 0
    });
  }, [directCartList, restaurant, desktopTip]);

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

  // Send Direct Order to Kitchen as Open Tab (Unpaid)
  const handleSendToKitchen = async () => {
    if (isSubmitting) return;
    if (directCartList.length === 0) {
      alert(lang === 'am' ? 'ቢያንስ አንድ ምግብ ይምረጡ' : 'Direct POS cart is empty. Add items from the menu first.');
      return;
    }

    if (directOrderType === 'dine_in') {
      const cleanTable = String(directTableNum || '').trim();
      if (!cleanTable || cleanTable === '0' || cleanTable.toLowerCase() === 'counter' || cleanTable.toLowerCase() === 'takeaway') {
        alert(lang === 'am' ? 'እባክዎ ትክክለኛ የጠረጴዛ ቁጥር ያስገቡ' : 'Please enter a valid Table Number for Dine-In.');
        return;
      }
    }

    const finalTableNo = directOrderType === 'takeaway'
      ? 'Takeaway'
      : (String(directTableNum || '').trim() || '1');

    setIsSubmitting(true);
    try {
      const orderPayload = {
        restaurant_id: restaurant.id,
        table_number: finalTableNo,
        order_type: directOrderType === 'takeaway' ? 'takeaway' : 'dine_in',
        status: 'pending', // Sent to kitchen KDS
        payment_status: 'unpaid',
        payment_method: null,
        waiter_name: staff?.name ? `Cashier (${staff.name})` : 'Direct Cashier',
        cashier_name: null,
        shift_id: null,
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
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase.from('orders').insert([orderPayload]).select().single();
      if (error) throw error;

      if (soundEnabled) {
        playAlertSound('order');
      }

      setDirectCart({});
      setDesktopTip('');
      setSelectedTable(finalTableNo);
      setActiveCheckMode('table');
      alert(lang === 'am' ? `ትዕዛዝ ወደ ማእድ ቤት ተልኳል (ጠረጴዛ #${finalTableNo})!` : `Order sent to kitchen (Table #${finalTableNo} - Open Tab)!`);
    } catch (err) {
      console.error('Error sending order to kitchen:', err);
      alert('Failed to send order to kitchen: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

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
          const tipNum = Number(desktopTip) || 0;
          await onSettleTable(selectedTable, selectedTender, null, tipNum);
          setDesktopTip('');
        }
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // Direct POS Counter settlement
      if (directCartList.length === 0) {
        alert(lang === 'am' ? 'ቢያንስ አንድ ምግብ ይምረጡ' : 'Direct POS cart is empty. Add items from the menu first.');
        return;
      }

      if (directOrderType === 'dine_in') {
        const cleanTable = String(directTableNum || '').trim();
        if (!cleanTable || cleanTable === '0' || cleanTable.toLowerCase() === 'counter' || cleanTable.toLowerCase() === 'takeaway') {
          alert(lang === 'am' ? 'እባክዎ ትክክለኛ የጠረጴዛ ቁጥር ያስገቡ' : 'Please enter a valid Table Number for Dine-In.');
          return;
        }
      }

      const finalTableNo = directOrderType === 'takeaway'
        ? 'Takeaway'
        : (String(directTableNum || '').trim() || '1');

      const tipNum = Number(desktopTip) || 0;

      setIsSubmitting(true);
      try {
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
              console.warn('Direct order proof upload error:', uploadError);
            }
          } catch (uploadErr) {
            console.error('Failed to upload direct cashier proof:', uploadErr);
          }
        }

        const effectiveTxRef = (cashierProofRef && cashierProofRef.trim()) || null;

        const orderPayload = {
          restaurant_id: restaurant.id,
          table_number: finalTableNo,
          order_type: directOrderType === 'takeaway' ? 'takeaway' : 'dine_in',
          status: 'pending', // Always notify kitchen of new paid order
          payment_status: 'paid',
          payment_method: selectedTender,
          payment_reference: effectiveTxRef,
          transaction_ref: effectiveTxRef,
          receipt_url: uploadedUrl || null,
          waiter_name: staff?.name ? `Cashier (${staff.name})` : 'Direct Cashier',
          cashier_name: staff?.name || 'Cashier',
          shift_id: activeShift?.id || null,
          tip: tipNum,
          tip_amount: tipNum,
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
        setDesktopTip('');
        if (setCashierProofFile) setCashierProofFile(null);
        if (setCashierProofRef) setCashierProofRef('');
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
    <div className="h-screen bg-slate-100 flex flex-col font-sans select-none overflow-hidden">
      {/* ── Top Command Bar (Clean Minimal h-11 Light Header) ── */}
      <header className="h-11 px-4 bg-slate-100 border-b border-slate-200/80 flex items-center justify-between shrink-0 relative z-30">
        {/* Left: Compact orange icon + Brand & Staff + Active View Pill */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-7 h-7 bg-brand-primary rounded-lg flex items-center justify-center text-white font-black shadow-2xs shrink-0">
            <Calculator className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-sm text-slate-800 truncate max-w-xs">
            {restaurant?.name || 'Bole'} • {staff?.name || 'Cashier'}
          </span>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 text-slate-600 border border-slate-300/60">
            {viewTab === 'pos'
              ? (lang === 'am' ? 'ጠረጴዛዎች እና ማረጋገጫ' : 'Tables & Verify')
              : (lang === 'am' ? 'የተከፈሉ እና ፈረቃ' : 'Settled & Shift')}
          </span>
        </div>

        {/* Right: Back to POS (if in settled view), Shift status, Lock, and 3-Line Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 1. Quick Back to POS button if viewing Settled & Shift */}
          {viewTab === 'settled' && (
            <button
              type="button"
              onClick={() => setViewTab('pos')}
              className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-900 transition flex items-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
              title="Back to POS"
            >
              <ArrowLeft size={13} className="text-slate-500" />
              <span>{lang === 'am' ? 'ወደ POS ተመለስ' : 'Back to POS'}</span>
            </button>
          )}

          {/* 2. Compact Shift status badge (🟢 500 Br) */}
          {activeShift ? (
            <button
              type="button"
              onClick={() => {
                if (onShowShiftSummary) onShowShiftSummary();
                else if (onEndShift) onEndShift();
              }}
              className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-emerald-200/80 text-emerald-800 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
              title="Active Shift — Click for Summary / End"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span>{activeShift.starting_cash || 0} Br</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenShift}
              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
              title="Open Shift"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-rose-400"></div>
              <span>{lang === 'am' ? 'ክፈት' : 'Open Shift'}</span>
            </button>
          )}

          {/* 3. Quick Lock button (🔒) */}
          <button
            type="button"
            onClick={onLock}
            className="w-8 h-8 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 transition flex items-center justify-center cursor-pointer shadow-2xs shrink-0"
            title="Lock Cashier Terminal"
          >
            <Lock size={15} />
          </button>

          {/* 4. Sleek 3-Line Menu Button (☰ / <Menu size={18} />) with notification dot */}
          <div className="relative">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen(prev => !prev)}
              className={`relative w-8 h-8 rounded-lg border transition flex items-center justify-center cursor-pointer shadow-2xs shrink-0 ${
                menuOpen
                  ? 'bg-slate-200 border-slate-300 text-slate-900'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
              title="Terminal Menu"
            >
              <Menu size={18} />
              {verifyTableGroups.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white ring-1 ring-amber-400"></span>
              )}
            </button>

            {/* The 3-Line (☰) Clean Dropdown Menu */}
            {menuOpen && (
              <div
                ref={menuRef}
                className="absolute right-0 top-10 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 flex flex-col gap-2 animate-in fade-in zoom-in-95 duration-100"
              >
                {/* Section 1 — Workspace Switcher */}
                <div className="flex flex-col gap-1 pb-2 border-b border-slate-100">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 py-0.5">
                    {lang === 'am' ? 'የስራ ቦታ' : 'Workspace'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setViewTab('pos');
                      setMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                      viewTab === 'pos'
                        ? 'bg-orange-50 text-orange-600 border border-orange-200'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Calculator size={15} className={viewTab === 'pos' ? 'text-orange-600' : 'text-slate-500'} />
                      <span>{lang === 'am' ? 'ጠረጴዛዎች እና ማረጋገጫ' : 'Tables & Verify POS'}</span>
                    </div>
                    {totalPendingCount > 0 && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full font-black bg-orange-600 text-white">
                        {totalPendingCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewTab('settled');
                      setMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                      viewTab === 'settled'
                        ? 'bg-orange-50 text-orange-600 border border-orange-200'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <CheckSquare size={15} className={viewTab === 'settled' ? 'text-orange-600' : 'text-slate-500'} />
                      <span>{lang === 'am' ? 'የተከፈሉ እና ፈረቃ' : 'Settled & Shift Ledger'}</span>
                    </div>
                    {settledOrders.length > 0 && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full font-black bg-emerald-100 text-emerald-800">
                        {settledOrders.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSwitchLayout('mobile');
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition flex items-center gap-2 cursor-pointer"
                  >
                    <Smartphone size={15} className="text-amber-500" />
                    <span>{lang === 'am' ? 'ወደ ሞባይል ዕይታ ቀይር' : 'Switch to Mobile View'}</span>
                  </button>
                </div>

                {/* Section 2 — Terminal Controls (Interactive toggles) */}
                <div className="flex flex-col gap-1 pb-2 border-b border-slate-100">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 py-0.5">
                    {lang === 'am' ? 'የተርሚናል መቆጣጠሪያ' : 'Terminal Controls'}
                  </div>

                  {/* Auto-Print Receipts */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 text-xs font-bold text-slate-700">
                    <div className="flex items-center gap-2">
                      <Printer size={15} className="text-slate-500" />
                      <span>{lang === 'am' ? 'ራስ-ሰር ደረሰኝ ማተሚያ' : 'Auto-Print Receipts'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleAutoPrint}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        autoPrint ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                          autoPrint ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Sound Alerts */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 text-xs font-bold text-slate-700">
                    <div className="flex items-center gap-2">
                      {soundEnabled ? <Volume2 size={15} className="text-emerald-600" /> : <VolumeX size={15} className="text-slate-400" />}
                      <span>{lang === 'am' ? 'የድምፅ ማንቂያ' : 'Sound Alerts'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleSound}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        soundEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                          soundEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Language Toggle */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 text-xs font-bold text-slate-700">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-500">文A</span>
                      <span>Language / ቋንቋ</span>
                    </div>
                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setLang('en')}
                        className={`px-2 py-0.5 text-[11px] font-black rounded cursor-pointer transition ${
                          lang === 'en' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang('am')}
                        className={`px-2 py-0.5 text-[11px] font-black rounded cursor-pointer transition ${
                          lang === 'am' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        አማ
                      </button>
                    </div>
                  </div>
                </div>

                {/* Section 3 — Shift & Security */}
                <div className="flex flex-col gap-1 pt-0.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 py-0.5">
                    {lang === 'am' ? 'ፈረቃ እና ደህንነት' : 'Shift & Security'}
                  </div>

                  {activeShift ? (
                    <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></div>
                        <span className="text-xs font-bold text-slate-800 truncate">
                          Active Shift ({activeShift.starting_cash || 0} Br)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onEndShift();
                        }}
                        className="ml-2 px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-black transition cursor-pointer shrink-0"
                      >
                        {lang === 'am' ? 'ፈረቃ ዝጋ' : 'End Shift'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenShift();
                      }}
                      className="w-full px-2.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Clock size={14} />
                      <span>{lang === 'am' ? 'አዲስ ፈረቃ ክፈት' : 'Open Shift'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLock();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition flex items-center gap-2 cursor-pointer mt-0.5"
                  >
                    <Lock size={15} className="text-rose-500" />
                    <span>{lang === 'am' ? 'ተርሚናል ቆልፍ' : 'Lock Terminal'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Main POS Workspace: 3-Column Layout ── */}
      {viewTab === 'pos' && (
        <main className="grid grid-cols-12 gap-4 h-[calc(100vh-44px)] overflow-hidden p-3.5 bg-slate-100">
          
          {/* ═══════════════════════════════════════════════════════════ */}
          {/* COLUMN 1: LEFT (col-span-3) — Verification & Tables        */}
          {/* ═══════════════════════════════════════════════════════════ */}
          <div className="col-span-3 h-full overflow-y-auto flex flex-col gap-3 pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
            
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
                <div className="flex flex-col gap-2">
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
                        <div className="flex items-center justify-between whitespace-nowrap">
                          <span className="font-extrabold text-xs text-slate-900 truncate mr-2">
                            T{group.tableNo} • <span className="uppercase text-amber-700 font-black">{group.payment_method}</span>
                          </span>
                          <span className="text-xs font-black text-emerald-700 shrink-0">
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
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col gap-2.5 shrink-0">
              <div className="flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-orange-600" />
                  <h2 className="font-black text-xs uppercase tracking-wider text-slate-800">
                    {lang === 'am' ? 'ክፍት ጠረጴዛዎች' : 'Active Tables'}
                  </h2>
                </div>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  filteredTableGroups.length > 0 ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-400'
                }`}>
                  {filteredTableGroups.length}
                </span>
              </div>

              {/* Quick Table Search & Jump Input */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder={lang === 'am' ? 'ጠረጴዛ ፈልግ ወይም ዝለል...' : 'Filter or Jump to T#...'}
                    value={tableSearchQuery}
                    onChange={(e) => setTableSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-primary placeholder:text-slate-400"
                  />
                  {tableSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTableSearchQuery('')}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      title="Clear table filter"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Quick Open Table Action Pill when cashier types a table number */}
                {tableSearchQuery.trim() && (
                  <div className="flex items-center justify-between bg-orange-50 border border-orange-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] font-bold text-orange-950">
                      T{tableSearchQuery.trim()}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const cleanT = tableSearchQuery.trim();
                        setDirectOrderType('dine_in');
                        setDirectTableNum(cleanT);
                        setSelectedTable(cleanT);
                        setActiveCheckMode('direct');
                      }}
                      className="px-2 py-0.5 bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-black rounded-md transition shadow-2xs cursor-pointer flex items-center gap-1 active:scale-95"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" />
                      <span>Open T{tableSearchQuery.trim()}</span>
                    </button>
                  </div>
                )}
              </div>

              {filteredTableGroups.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs font-medium my-auto flex flex-col items-center gap-2.5">
                  <p>
                    {tableSearchQuery.trim()
                      ? `No active check for T${tableSearchQuery.trim()}`
                      : (lang === 'am' ? 'ምንም ክፍት ሂሳብ የለም' : 'No active unpaid tables')}
                  </p>
                  {tableSearchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const cleanT = tableSearchQuery.trim();
                        setDirectOrderType('dine_in');
                        setDirectTableNum(cleanT);
                        setSelectedTable(cleanT);
                        setActiveCheckMode('direct');
                      }}
                      className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-black rounded-xl transition shadow-2xs cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Start Order for T{tableSearchQuery.trim()}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 content-start">
                  {filteredTableGroups.map(group => {
                    const isSelected = activeCheckMode === 'table' && String(selectedTable) === String(group.tableNo);
                    return (
                      <button
                        key={group.tableNo}
                        type="button"
                        onClick={() => {
                          setSelectedTable(group.tableNo);
                          setActiveCheckMode('table');
                          if (directOrderType === 'dine_in') {
                            setDirectTableNum(String(group.tableNo));
                          }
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
                            T{group.tableNo}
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
          <div className="col-span-5 h-full flex flex-col bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs overflow-hidden">
            {/* Header with Search: Single compact row */}
            <div className="flex items-center justify-between gap-3 mb-2.5 shrink-0">
              <h2 className="font-black text-sm text-slate-900 whitespace-nowrap">
                {lang === 'am' ? 'የቀጥታ ሽያጭ ማዘዣ' : 'Direct POS Menu'}
              </h2>

              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder={lang === 'am' ? 'ፈልግ...' : 'Search menu...'}
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-primary placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Category Pills Row */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2.5 shrink-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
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

            {/* Menu Items Grid: 3 columns, high-density, smooth scroll */}
            <div className="grid grid-cols-3 gap-2.5 overflow-y-auto pr-1 pt-1 pb-4 flex-1 content-start [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
              {filteredMenuItems.map(item => {
                const inCartQty = directCart[item.id]?.quantity || 0;
                const displayName = lang === 'am' && item.name_am ? item.name_am : item.name_en;

                return (
                  <div
                    key={item.id}
                    onClick={() => handleAddToCart(item)}
                    className="p-3 bg-slate-50 hover:bg-orange-50/60 border border-slate-200 hover:border-orange-300 rounded-xl transition flex flex-col justify-between gap-2 cursor-pointer shadow-2xs active:scale-[0.98] relative"
                  >
                    {/* Top row: Dish Name on left, Quantity Badge on top-right */}
                    <div className="flex items-start justify-between gap-1.5">
                      <h4 className="font-bold text-xs text-slate-800 line-clamp-2 leading-snug min-h-[30px] flex-1">
                        {displayName}
                      </h4>
                      {inCartQty > 0 && (
                        <span className="bg-orange-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-md shrink-0 shadow-2xs">
                          {inCartQty}
                        </span>
                      )}
                    </div>

                    {/* Bottom row strictly for Price on left and + button on right */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <div>
                        <span className="font-black text-xs text-orange-600">
                          {Number(item.price).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 ml-0.5">ETB</span>
                      </div>

                      <span className="w-6 h-6 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center font-black text-xs hover:bg-orange-600 hover:text-white transition">
                        +
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════ */}
          {/* COLUMN 3: RIGHT (col-span-4) — Active Check & Settlement   */}
          {/* ═══════════════════════════════════════════════════════════ */}
          <div className="col-span-4 h-full flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            
            {/* Dark Slate Header (#1e293b) with Mode Toggle */}
            <div className="bg-[#1e293b] text-white p-3 flex items-center justify-between shrink-0">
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
                  {selectedTable ? `T${selectedTable}` : 'Check'}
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
                    <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                      {directCartList.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Status Badge (no duplicate badge in direct mode) */}
              {activeCheckMode === 'table' && (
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
              )}
            </div>

            {/* Condensed Direct Cart Target Selector */}
            {activeCheckMode === 'direct' && (
              <div className="bg-slate-50 border-b border-slate-100 p-2.5 flex flex-col gap-2 shrink-0">
                {/* Row 1: Compact segmented toggle + inline T# input */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex bg-slate-200/80 p-0.5 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setDirectOrderType('dine_in');
                        if (!directTableNum || directTableNum === 'Counter' || directTableNum === 'Takeaway' || directTableNum === '0') {
                          setDirectTableNum(selectedTable ? String(selectedTable) : '1');
                        }
                      }}
                      className={`py-1 px-2.5 text-xs font-bold rounded-md transition flex items-center gap-1 cursor-pointer ${
                        directOrderType === 'dine_in'
                          ? 'bg-white shadow-2xs text-orange-600'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🍽️ Dine-In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectOrderType('takeaway');
                        setDirectTableNum('Takeaway');
                      }}
                      className={`py-1 px-2.5 text-xs font-bold rounded-md transition flex items-center gap-1 cursor-pointer ${
                        directOrderType === 'takeaway'
                          ? 'bg-white shadow-2xs text-orange-600'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🛍️ Takeaway</span>
                    </button>
                  </div>

                  {directOrderType === 'dine_in' ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="text-xs font-black text-slate-500 uppercase tracking-tight">T#:</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="5"
                        value={directTableNum === 'Takeaway' || directTableNum === 'Counter' || directTableNum === '0' ? '' : directTableNum}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDirectTableNum(val);
                          if (val) setSelectedTable(val);
                        }}
                        className="w-16 text-center font-bold px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-primary"
                      />
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-slate-500 bg-slate-200/60 px-2 py-1 rounded-md">
                      Counter
                    </span>
                  )}
                </div>

                {/* Row 2 (only when Dine-In is active): Single-line horizontal scrollable quick-select pills 1 to 12 */}
                {directOrderType === 'dine_in' && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap mr-0.5">Quick:</span>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => {
                      const isSelected = String(directTableNum) === String(num);
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            setDirectTableNum(String(num));
                            setSelectedTable(String(num));
                          }}
                          className={`h-6 px-2 text-xs font-bold rounded-md shrink-0 transition cursor-pointer flex items-center justify-center ${
                            isSelected
                              ? 'bg-orange-600 text-white shadow-2xs'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-orange-50 hover:border-orange-300'
                          }`}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Single Full-Height Smooth Scrolling Container for Check Body & Settlement Actions */}
            <div className="flex-1 overflow-y-auto flex flex-col justify-between [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
              
              {/* Itemized List */}
              <div className="p-4 flex flex-col gap-3 flex-1">
                {activeCheckMode === 'table' ? (
                  activeGroup ? (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100 shrink-0">
                        <span className="font-bold">T{activeGroup.tableNo} Check</span>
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
                    <div className="my-auto text-center text-slate-400 text-xs py-12 flex flex-col items-center gap-2">
                      <ShoppingCart className="w-8 h-8 text-slate-300" />
                      <p className="font-bold text-slate-600">Direct cart is empty</p>
                      <p className="text-[11px] text-slate-400">
                        Tap menu items in Center to add to {directOrderType === 'dine_in' ? `T${directTableNum || '?'}` : 'Counter'}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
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
                    <span className="font-semibold text-slate-700">+{Number(currentBilling.tip).toFixed(2)} Br</span>
                  </div>
                )}

                {/* Compact Tip Selector Row (Only when !isPendingVerification) */}
                {!isPendingVerification && (
                  <div className="flex items-center justify-between gap-1.5 py-1">
                    <span className="text-xs font-bold text-slate-600 shrink-0">Add Tip:</span>
                    <div className="flex items-center gap-1 min-w-0">
                      {[0, 20, 50, 100].map((amt) => {
                        const activeVal = Number(desktopTip) || 0;
                        const isSelected = amt === 0
                          ? activeVal === 0
                          : activeVal === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setDesktopTip(amt === 0 ? '' : String(amt))}
                            className={`px-2 py-1 text-xs font-bold rounded-lg transition cursor-pointer border ${
                              isSelected
                                ? 'bg-brand-primary text-white border-brand-primary shadow-2xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {amt === 0 ? '0' : `+${amt}`}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Custom Br"
                        value={Number(desktopTip) || 0 ? desktopTip : ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            setDesktopTip('');
                          } else {
                            const num = parseFloat(val);
                            if (!isNaN(num) && num >= 0) {
                              setDesktopTip(val);
                            }
                          }
                        }}
                        className="w-20 px-2 py-1 text-xs font-bold text-right border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-brand-primary"
                      />
                    </div>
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
                    {/* If Cash Handover vs Digital Proof */}
                    {String(selectedVerifyGroup.payment_method || '').toLowerCase().includes('cash') ? (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200/80 rounded-xl text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-2xs">
                        <span className="text-base shrink-0">💵</span>
                        <span className="leading-tight">Cash Handover — Verify physical cash received from waiter before approving.</span>
                      </div>
                    ) : (
                      /* Receipt Proof Attached Card */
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
                    )}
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
                  </>
                )}
              </div>
            </div>

            {/* Pinned Sticky Bottom Footer of Right Column */}
            <div className="shrink-0 pt-2 p-3 border-t border-slate-100 bg-white">
              {/* Merchant Phone Presence Toggle & Proof Upload (When !isPendingVerification and selectedTender is NOT 'cash') */}
              {!isPendingVerification && selectedTender !== 'cash' && (
                <div className="mb-2.5 p-2 bg-slate-50 border border-slate-200 rounded-xl flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>Merchant Verification Mode</span>
                    {requireCashierProof && cashierProofFile && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <Check className="w-3 h-3" /> Photo Attached
                      </span>
                    )}
                  </div>

                  {/* Toggle Options */}
                  <div className="grid grid-cols-2 gap-1 bg-slate-200/80 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        if (setRequireCashierProof) setRequireCashierProof(false);
                        if (setCashierProofFile) setCashierProofFile(null);
                      }}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-md transition cursor-pointer flex items-center justify-center gap-1 text-center leading-tight ${
                        !requireCashierProof
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>📱 SMS Phone at Register (Direct)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (setRequireCashierProof) setRequireCashierProof(true);
                      }}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-md transition cursor-pointer flex items-center justify-center gap-1 text-center leading-tight ${
                        requireCashierProof
                          ? 'bg-white text-orange-600 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>📸 Capture Customer Screen</span>
                    </button>
                  </div>

                  {/* Inline Upload Zone if requireCashierProof === true */}
                  {requireCashierProof && (
                    <div className="flex flex-col gap-1.5 pt-0.5">
                      <div className="flex items-center gap-2">
                        <label className="flex-1 py-2 px-3 bg-white border border-dashed border-orange-300 hover:border-orange-500 rounded-lg text-xs font-bold text-orange-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition active:scale-95 truncate">
                          <span>📷</span>
                          <span className="truncate">
                            {cashierProofFile ? cashierProofFile.name : 'Click to snap photo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              if (setCashierProofFile) {
                                setCashierProofFile(e.target.files?.[0] || null);
                              }
                            }}
                          />
                        </label>
                        {cashierProofFile && (
                          <button
                            type="button"
                            onClick={() => {
                              if (setCashierProofFile) setCashierProofFile(null);
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                            title="Remove attached photo"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        placeholder="Ref # (Optional)"
                        value={cashierProofRef || ''}
                        onChange={(e) => {
                          if (setCashierProofRef) {
                            setCashierProofRef(e.target.value);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary"
                      />
                    </div>
                  )}
                </div>
              )}

              {isPendingVerification ? (
                <div className="grid grid-cols-2 gap-2">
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
              ) : activeCheckMode === 'direct' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSendToKitchen}
                    disabled={directCartList.length === 0 || isSubmitting}
                    className="py-3 px-3 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-800 font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 border border-slate-300"
                    title="Send order to kitchen without immediate payment (Open Tab)"
                  >
                    <Utensils className="w-3.5 h-3.5 text-orange-600" />
                    <span>Send to Kitchen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSettleActiveCheck}
                    disabled={directCartList.length === 0 || isSubmitting}
                    className="py-3 px-3 bg-brand-primary hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs rounded-xl transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>Settle & Pay ({Number(currentBilling.grandTotal).toFixed(2)} Br)</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSettleActiveCheck}
                  disabled={(!activeGroup || currentBilling.grandTotal <= 0) || isSubmitting}
                  className="w-full py-3 bg-brand-primary hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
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
              )}
            </div>
          </div>

        </main>
      )}

      {/* ── Settled & Shift Mode: Desktop Summary View ── */}
      {viewTab === 'settled' && (
        <main className="h-[calc(100vh-44px)] overflow-y-auto p-6 bg-slate-100 flex flex-col gap-6 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
          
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
