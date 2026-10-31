import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { copyTextToClipboard } from '../../utils/clipboard';
import { calculateOrderTotals, calculateBatchTotals, formatOrderRef } from '../../utils/billing';

const LuxuryMenu = ({
  restaurant,
  tableNumber,
  lang,
  setLang,
  t,
  activeTab,
  switchTab,
  selectedCategory,
  setSelectedCategory,
  searchQuery,
  setSearchQuery,
  categories = [],
  menuItems = [],
  getFilteredMenuItems,
  cart = [],
  addToCart,
  updateCartLineQuantity,
  orders = [],
  kitchenStatusMap = {},
  confirmAndSendOrder,
  isSubmittingOrder = false,
  payment = { method: null, status: 'unpaid', tip: 0 },
  setPayment,
  selectPayment,
  paymentMethods = [],
  getTotalDue,
  handlePayAndCallWaiter,
  isSubmittingPayment = false,
  waiterPaymentNotified = false,
  setWaiterPaymentNotified,
  showPaymentVerification = false,
  closePaymentVerification,
  handleClearPaymentRejection,
  paymentVerificationType = '',
  showReceiptModal = false,
  receiptOrders = [],
  openReceiptModal,
  closeReceiptModal,
  notifyWaiter,
  waiterCalledSuccess = false,
  toasts = [],
  showToast,
}) => {
  // Layout style from restaurant (default to 'grid')
  const layoutStyle = restaurant?.menu_layout_style || 'grid';

  // Local UI State for Luxury Template
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [activeItem, setActiveItem] = useState(null);
  const [itemQty, setItemQty] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [showCallWaiterModal, setShowCallWaiterModal] = useState(false);
  const [receiptFile, setReceiptFile] = useState(null);
  const [digitalTxRef, setDigitalTxRef] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isSubmittedSuccess, setIsSubmittedSuccess] = useState(false);

  const isPaymentRejected = Boolean(
    payment?.status === 'rejected' ||
    orders?.some(o => o.payment_status === 'rejected' || o.paymentStatus === 'rejected')
  );

  const isDigital = Boolean(payment?.method && payment.method.toLowerCase() !== 'cash');
  const isPendingVerification = Boolean(
    !isPaymentRejected && (
      isSubmittedSuccess || 
      payment?.status === 'pending_verification' || 
      orders?.some(o => o.payment_status === 'pending_verification' || o.paymentStatus === 'pending_verification')
    )
  );

  const pendingVerificationOrder = orders?.find(o => o.payment_status === 'pending_verification' || o.paymentStatus === 'pending_verification');
  const activePaymentMethod = (
    pendingVerificationOrder?.payment_method || 
    pendingVerificationOrder?.paymentMethod || 
    payment?.method || 
    orders?.find(o => o.payment_method || o.paymentMethod)?.payment_method || 
    orders?.find(o => o.payment_method || o.paymentMethod)?.paymentMethod || 
    ''
  ).toLowerCase();

  const hasReceiptUrl = Boolean(
    receiptFile ||
    pendingVerificationOrder?.receipt_url ||
    pendingVerificationOrder?.receiptUrl ||
    orders?.some(o => o.receipt_url || o.receiptUrl) ||
    payment?.receipt_url ||
    payment?.receiptUrl
  );

  const isCashPayment = activePaymentMethod === 'cash' || (!hasReceiptUrl && (!activePaymentMethod || activePaymentMethod === 'cash') && !isDigital);

  const handleDigitalReceiptSubmit = async () => {
    if ((!receiptFile && !digitalTxRef.trim()) || !payment?.method) return;
    setIsUploadingReceipt(true);
    try {
      let publicUrl = null;
      if (receiptFile) {
        const fileExt = receiptFile.name?.split('.').pop() || 'png';
        const cleanFileName = `${restaurant?.id || 'rest'}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;

        let targetBucket = 'receipts';
        let uploadResult = await supabase.storage
          .from('receipts')
          .upload(cleanFileName, receiptFile, { cacheControl: '3600', upsert: false });

        if (uploadResult.error) {
          console.warn('Upload to bucket "receipts" failed, attempting "payment-receipts":', uploadResult.error);
          const fallback = await supabase.storage
            .from('payment-receipts')
            .upload(cleanFileName, receiptFile, { cacheControl: '3600', upsert: false });
          if (fallback.error) {
            throw uploadResult.error;
          }
          targetBucket = 'payment-receipts';
          uploadResult = fallback;
        }

        const { data: publicUrlData } = supabase.storage
          .from(targetBucket)
          .getPublicUrl(cleanFileName);

        publicUrl = publicUrlData?.publicUrl || '';
      }

      const selectedMethod = payment.method;

      const validOrders = (orders || []).filter(o => 
        Array.isArray(o.items) && o.items.length > 0 && Number(o.total || o.total_amount) > 0
      );
      const activeOrderIds = validOrders.length > 0 ? validOrders.map(o => o.id) : (orders || []).map((o) => o.id).filter(Boolean);
      const tipAmount = Number(payment?.tip || 0);

      if (validOrders.length > 0) {
        const firstOrder = validOrders[0];
        const restOrders = validOrders.slice(1);
        const primaryBilling = calculateOrderTotals({
          items: firstOrder.items || [],
          restaurant,
          tipAmount
        });

        const { error: updateErr } = await supabase
          .from('orders')
          .update({
            payment_status: 'pending_verification',
            payment_method: selectedMethod,
            payment_reference: digitalTxRef.trim() || null,
            receipt_url: publicUrl,
            tip_amount: primaryBilling.tip,
            tip: primaryBilling.tip,
            tax_amount: primaryBilling.vat,
            service_charge: primaryBilling.serviceCharge,
            total_amount: primaryBilling.grandTotal,
            updated_at: new Date().toISOString()
          })
          .eq('id', firstOrder.id);

        if (updateErr) throw updateErr;

        if (restOrders.length > 0) {
          const { error: restErr } = await supabase
            .from('orders')
            .update({
              payment_status: 'pending_verification',
              payment_method: selectedMethod,
              payment_reference: digitalTxRef.trim() || null,
              receipt_url: publicUrl,
              tip_amount: 0,
              tip: 0,
              updated_at: new Date().toISOString()
            })
            .in('id', restOrders.map(o => o.id));
          if (restErr) throw restErr;
        }
      } else if (activeOrderIds.length > 0) {
        const { error: updateErr } = await supabase
          .from('orders')
          .update({
            payment_status: 'pending_verification',
            payment_method: selectedMethod,
            payment_reference: digitalTxRef.trim() || null,
            receipt_url: publicUrl,
            tip_amount: tipAmount,
            tip: tipAmount,
            updated_at: new Date().toISOString()
          })
          .in('id', activeOrderIds);

        if (updateErr) {
          console.error('Failed to update orders payment status:', updateErr);
          throw updateErr;
        }
      }

      if (restaurant?.id && tableNumber) {
        try {
          const notesText = digitalTxRef.trim()
            ? `Customer submitted payment via ${selectedMethod} (Ref: ${digitalTxRef.trim()})`
            : `Customer submitted payment receipt via ${selectedMethod}`;
          await supabase.from('table_calls').insert({
            restaurant_id: restaurant.id,
            table_number: String(tableNumber),
            call_type: 'bill',
            type: 'payment_ready',
            status: 'pending',
            notes: notesText,
            created_at: new Date().toISOString(),
          });
        } catch (callErr) {
          console.warn('Could not insert table call:', callErr);
        }
      }

      setIsSubmittedSuccess(true);
      if (typeof setPayment === 'function') {
        setPayment(prev => ({
          ...prev,
          status: 'pending_verification',
          receipt_url: publicUrl,
          reference: digitalTxRef.trim() || prev.reference,
          method: selectedMethod
        }));
      }

      showToast?.(
        lang === 'am' 
          ? 'ክፍያ ተልኳል! ገንዘብ ተቀባዩ እያረጋገጠ ነው...' 
          : 'Payment submitted! Cashier is verifying your payment...',
        'success'
      );
    } catch (err) {
      console.error('Failed to upload receipt:', err);
      showToast?.(err.message || (lang === 'am' ? 'ደረሰኝ መላክ አልተቻለም' : 'Failed to submit receipt'), 'error');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  // Filtered menu items
  const filteredItems = getFilteredMenuItems
    ? getFilteredMenuItems()
    : menuItems.filter((item) => {
        const matchCat =
          selectedCategory === 'all' ||
          selectedCategory === 'All' ||
          item.category === selectedCategory ||
          item.category_id === selectedCategory;
        const query = (searchQuery || '').toLowerCase().trim();
        const matchSearch =
          !query ||
          (item.name || item.nameEn || item.name_en || '').toLowerCase().includes(query) ||
          (item.nameAm || item.name_am || '').toLowerCase().includes(query) ||
          (item.desc || item.description || '').toLowerCase().includes(query);
        return matchCat && matchSearch;
      });

  const getMenuItemById = (id) => menuItems.find((i) => i.id === id);

  const cartItemCount = cart.reduce((t, i) => t + (i.quantity || 1), 0);
  const cartBilling = calculateOrderTotals({ items: cart, restaurant });
  const cartTotal = cartBilling.grandTotal;

  // Item Modal Handlers
  const openItemModal = (item) => {
    setActiveItem(item);
    setItemQty(1);
    setItemNotes('');
    setSelectedAddons([]);
    setIsItemModalOpen(true);
  };
  const handleOpenItemModal = openItemModal;

  const handleCloseItemModal = () => {
    setIsItemModalOpen(false);
    setTimeout(() => {
      setActiveItem(null);
    }, 250);
  };

  const toggleAddonSelection = (addonId) => {
    setSelectedAddons((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const calculateModalTotal = () => {
    if (!activeItem) return '0.00';
    let base = Number(activeItem.price || 0);
    let addonsPrice = 0;
    const availableAddons = activeItem.addOns || activeItem.addons || [];
    selectedAddons.forEach((id) => {
      const a = availableAddons.find((x) => x.id === id);
      if (a) addonsPrice += Number(a.price || 0);
    });
    return ((base + addonsPrice) * itemQty).toFixed(2);
  };

  const handleAddToCartFromModal = () => {
    if (!activeItem) return;
    addToCart(activeItem.id, itemQty, {
      addOns: [...selectedAddons],
      notes: itemNotes.trim(),
    });
    handleCloseItemModal();
  };

  // Aggregated Orders Breakdown
  const uniqueActiveOrders = Array.from(
    new Map((orders || []).filter(Boolean).map((o) => [o.id, o])).values()
  );
  const aggregatedItemsMap = {};
  uniqueActiveOrders.forEach((order) => {
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const key = `${item.id}-${JSON.stringify(item.options || {})}`;
      if (!aggregatedItemsMap[key]) {
        aggregatedItemsMap[key] = { ...item, quantity: 0, lineTotal: 0 };
      }
      const getLinePrice = (item) => {
        const fallbackMenuItem = typeof getMenuItemById === 'function' ? getMenuItemById(item.id || item.itemId) : null;
        const unit = Number(
          item.price ?? 
          item.unit_price ?? 
          item.item_price ?? 
          item.unitPrice ?? 
          item.item?.price ?? 
          item.menu_item?.price ?? 
          fallbackMenuItem?.price ?? 
          0
        );
        const qty = Number(item.quantity ?? item.qty ?? 1);
        const total = Number(
          item.total_price ?? 
          item.lineTotal ?? 
          item.total ?? 
          (unit * qty)
        );
        return total > 0 ? total : (unit > 0 ? unit * qty : 0);
      };
      const qty = Number(item.quantity ?? item.qty ?? 1);
      const lineTotal = getLinePrice(item);
      aggregatedItemsMap[key].quantity += qty;
      aggregatedItemsMap[key].lineTotal += lineTotal;
    });
  });
  const aggregatedItems = Object.values(aggregatedItemsMap);

  const billing = calculateBatchTotals({
    orders: uniqueActiveOrders,
    restaurant,
    tipAmount: Number(payment?.tip || 0)
  });
  const subtotal = billing.subtotal;
  const serviceCharge = billing.serviceCharge;
  const tax = billing.vat;
  const tip = billing.tip;
  const rawServiceRate = Math.round(billing.serviceChargeRate * 100);
  const rawTaxRate = Math.round(billing.taxRate * 100);
  const totalDue = billing.grandTotal;

  // Standard or fallback payment list
  const displayPaymentMethods =
    paymentMethods && paymentMethods.length > 0
      ? paymentMethods
      : [
          { id: 'telebirr', label: 'Telebirr', nameKey: 'telebirr' },
          { id: 'cbe', label: 'CBE Birr', nameKey: 'cbe' },
          { id: 'cash', label: 'Cash', nameKey: 'cash' },
        ];

  return (
    <div className="w-full min-h-[100dvh] bg-black text-white font-sans antialiased flex justify-center selection:bg-[#D4AF37] selection:text-black">
      <div className="w-full max-w-md min-h-[100dvh] bg-[#140508] shadow-2xl relative flex flex-col overflow-hidden pb-16">
        
        {/* ==================== MENU TAB ==================== */}
        {activeTab === 'menu' && (
          <div className="flex-1 flex flex-col h-full overflow-hidden animate-in fade-in duration-300">
            {/* Header */}
            <header className="pt-8 pb-3 px-5 bg-[#23090D]/80 backdrop-blur-md border-b border-white/5 shrink-0 relative z-20">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] overflow-hidden shrink-0">
                    {restaurant?.logo_url ? (
                      <img src={restaurant.logo_url} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <i className="fa-solid fa-fire-flame-curved text-lg"></i>
                    )}
                  </div>
                  <div>
                    <h1 className="font-serif text-lg text-white font-bold tracking-wide leading-tight truncate max-w-[180px]">
                      {restaurant?.name || 'Aura Lounge'}
                    </h1>
                    <p className="text-[11px] text-[#D4AF37] uppercase tracking-widest font-semibold">
                      Table {tableNumber || '04'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Language switch */}
                  <button
                    type="button"
                    onClick={() => setLang?.(lang === 'en' ? 'am' : 'en')}
                    className="px-2.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-bold text-[#D4AF37] hover:bg-white/10 transition-colors"
                  >
                    {lang === 'en' ? 'አማ' : 'EN'}
                  </button>

                  {/* Waiter Call Button */}
                  <button
                    type="button"
                    onClick={() => setShowCallWaiterModal(true)}
                    className="relative w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors text-white/80 hover:text-[#D4AF37]"
                    title="Call Waiter"
                  >
                    <i className="fa-solid fa-bell text-sm"></i>
                  </button>

                  {/* Cart Tray Button */}
                  <button
                    type="button"
                    onClick={() => setIsCartModalOpen(true)}
                    className="relative w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                  >
                    <i className="fa-solid fa-basket-shopping text-white/80"></i>
                    {cartItemCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-[#D4AF37] text-[#0A0203] text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center shadow-sm">
                        {cartItemCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="w-full relative bg-[#0A0203] border border-white/10 rounded-xl px-4 py-2.5 flex items-center focus-within:border-[#D4AF37]/50 transition-colors">
                <i className="fa-solid fa-search text-white/30 text-sm mr-3"></i>
                <input
                  type="text"
                  value={searchQuery || ''}
                  onChange={(e) => setSearchQuery?.(e.target.value)}
                  placeholder={lang === 'am' ? 'ምግቦችን ይፈልጉ...' : 'Search exquisite dishes...'}
                  className="bg-transparent border-none outline-none w-full text-white placeholder-white/40 text-sm"
                />
                {searchQuery && searchQuery.length > 0 && (
                  <button onClick={() => setSearchQuery?.('')} className="text-white/40 hover:text-white ml-2">
                    <i className="fa-solid fa-times-circle"></i>
                  </button>
                )}
              </div>
            </header>

            {/* Pill Categories */}
            <div className="px-5 py-3 shrink-0 bg-[#140508]">
              <div className="flex overflow-x-auto gap-2.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategory?.('all')}
                  className={`whitespace-nowrap px-5 py-1.5 rounded-full text-[13px] font-medium transition-all duration-200 border cursor-pointer ${
                    selectedCategory === 'all' || selectedCategory === 'All'
                      ? 'bg-[#D4AF37] text-[#0A0203] border-[#D4AF37] shadow-sm font-bold'
                      : 'bg-transparent text-white/70 border-white/10 hover:border-[#D4AF37]/50'
                  }`}
                >
                  {lang === 'am' ? 'ሁሉም' : 'All'}
                </button>

                {categories
                  .filter((c) => c.id !== 'all' && c.id !== 'All')
                  .map((cat) => {
                    const isSelected = selectedCategory === cat.id || selectedCategory === cat.name;
                    const catLabel =
                      lang === 'am' && (cat.labelAm || cat.name_am)
                        ? cat.labelAm || cat.name_am
                        : cat.labelEn || cat.name_en || cat.name;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory?.(cat.id)}
                        className={`whitespace-nowrap px-5 py-1.5 rounded-full text-[13px] font-medium transition-all duration-200 border cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4AF37] text-[#0A0203] border-[#D4AF37] shadow-sm font-bold'
                            : 'bg-transparent text-white/70 border-white/10 hover:border-[#D4AF37]/50'
                        }`}
                      >
                        {catLabel}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Menu Grid */}
            <main className="flex-1 overflow-y-auto px-5 pb-28 no-scrollbar bg-[#140508]">
              {filteredItems.length === 0 ? (
                <div className="py-20 text-center text-white/40 text-xs italic">
                  {lang === 'am' ? 'ምንም አይነት ምግብ አልተገኘም' : 'No exquisite dishes found.'}
                </div>
              ) : (
                <div className={layoutStyle === 'grid' ? "grid grid-cols-2 gap-3.5 pb-6" : "flex flex-col gap-3 pb-6"}>
                  {filteredItems.map(item => (
                    <div 
                      key={item.id} 
                      onClick={() => openItemModal(item)}
                      className={`bg-luxury-card border border-luxury-cardBorder rounded-2xl overflow-hidden cursor-pointer active:scale-[0.98] transition-all group ${
                        layoutStyle === 'grid' ? 'flex flex-col' : 'flex items-stretch h-36 p-2.5 gap-3'
                      }`}
                    >
                      {/* Image Section */}
                      <div className={`relative bg-luxury-dark shrink-0 overflow-hidden ${
                        layoutStyle === 'grid' ? 'w-full aspect-[4/3]' : 'w-[38%] h-full rounded-xl'
                      }`}>
                        <img src={item.image_url || item.image || '/placeholder-dish.png'} alt={item.nameEn || item.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" loading="lazy" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60"></div>
                      </div>
                      
                      {/* Details Section */}
                      <div className={`flex-1 flex flex-col justify-between ${layoutStyle === 'grid' ? 'p-3' : 'py-1 pr-1'}`}>
                        <div>
                          <h3 className="font-serif font-bold text-white text-[13px] sm:text-[15px] leading-tight line-clamp-1 mb-1">
                            {lang === 'am' ? (item.nameAm || item.name_am || item.title) : (item.nameEn || item.name_en || item.title)}
                          </h3>
                          {(item.desc || item.description) && (
                            <p className="text-[10px] sm:text-[11px] text-white/50 line-clamp-2 leading-snug font-light mb-2">
                              {lang === 'am' ? (item.description_am || item.desc) : (item.description || item.desc)}
                            </p>
                          )}
                        </div>
                        
                        <div className="flex justify-between items-center mt-auto pt-1">
                          <span className="text-luxury-gold font-bold text-sm tracking-wide">
                            {item.price} <span className="text-[9px] text-white/50 font-sans">Br</span>
                          </span>
                          
                          {/* Add Button */}
                          <button 
                            onClick={(e) => { e.stopPropagation(); openItemModal(item); }} 
                            className="bg-white/5 border border-luxury-gold/30 hover:bg-luxury-gold hover:text-luxury-dark text-luxury-gold w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all shadow-sm"
                          >
                            <i className="fa-solid fa-plus text-[10px] sm:text-xs"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </main>
          </div>
        )}

        {/* ==================== BILL & CHECKOUT TAB ==================== */}
        {activeTab === 'bill' && (
          <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#140508] relative z-10 pb-[90px] animate-in fade-in duration-300">
            <header className="pt-10 pb-4 px-5 border-b border-white/5 shrink-0 bg-[#23090D]/80 backdrop-blur-md flex justify-between items-end">
              <div>
                <h2 className="font-serif text-2xl font-bold text-white leading-tight">
                  {lang === 'am' ? 'የክፍያ ማጠቃለያ' : 'Bill & Payment'}
                </h2>
                <p className="text-[11px] text-[#D4AF37] uppercase tracking-widest font-semibold mt-1">
                  Table {tableNumber || '04'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setLang?.(lang === 'en' ? 'am' : 'en')}
                className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-[#D4AF37]"
              >
                {lang === 'en' ? 'አማርኛ' : 'English'}
              </button>
            </header>

            <main className="flex-1 overflow-y-auto px-5 pt-5 pb-36 no-scrollbar space-y-5">
              {/* Payment Rejected Notification Banner */}
              {isPaymentRejected && (
                <div className="bg-red-950/40 border border-red-500/40 rounded-2xl p-5 text-center shadow-lg relative mt-6 mb-2 animate-in fade-in slide-in-from-top-4">
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 bg-[#140508] text-red-500 rounded-full flex items-center justify-center shadow-sm border border-red-500/40">
                    <i className="fa-solid fa-triangle-exclamation text-xl"></i>
                  </div>
                  <h3 className="font-bold text-red-400 text-base mt-4 font-serif">
                    {lang === 'am' ? 'ክፍያ በካሸር ውድቅ ተደርጓል' : 'Payment Rejected by Cashier'}
                  </h3>
                  <p className="text-[11px] text-white/70 mt-1.5 leading-relaxed font-medium">
                    {payment?.rejectionReason
                      ? (lang === 'am' ? `ምክንያት፡ ${payment.rejectionReason}። እባክዎ እንደገና ይሞክሩ ወይም በጥሬ ገንዘብ ይክፈሉ።` : `Reason: ${payment.rejectionReason}. Please check your transfer details and try again, or pay with cash.`)
                      : (lang === 'am' ? 'ክፍያዎ ሊረጋገጥ አልቻለም። እባክዎ የዝውውር ዝርዝሮችዎን ያረጋግጡ እና እንደገና ይሞክሩ ወይም በጥሬ ገንዘብ ይክፈሉ።' : 'Your payment could not be verified. Please check your transfer details and try again, or pay with cash.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptFile(null);
                      setIsSubmittedSuccess(false);
                      if (handleClearPaymentRejection) {
                        handleClearPaymentRejection();
                      } else {
                        setPayment?.(prev => ({
                          ...prev,
                          status: 'unpaid',
                          reference: '',
                          rejectionReason: '',
                          uploadedReceiptName: null,
                        }));
                        setWaiterPaymentNotified?.(false);
                      }
                      const el = document.getElementById('luxury-payment-selection-section');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="mt-4 bg-red-600 hover:bg-red-700 active:scale-95 text-white px-6 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                  >
                    <i className="fa-solid fa-rotate-right text-xs"></i>
                    <span>{lang === 'am' ? 'እንደገና ይክፈሉ' : 'Try Payment Again'}</span>
                  </button>
                </div>
              )}

              {/* Waiter Notified Notification Badge */}
              {waiterPaymentNotified && (
                <div className="bg-white/[0.05] border border-[#D4AF37]/30 rounded-2xl p-5 text-center shadow-lg relative mt-6 mb-2 animate-in fade-in slide-in-from-top-4">
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 bg-[#140508] text-[#D4AF37] rounded-full flex items-center justify-center shadow-sm border border-[#D4AF37]/30">
                    <i className="fa-solid fa-check text-xl"></i>
                  </div>
                  <h3 className="font-bold text-white text-base mt-4 font-serif">
                    {lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Waiter Notified!'}
                  </h3>
                  <p className="text-[11px] text-white/60 mt-1 leading-relaxed">
                    {lang === 'am'
                      ? 'እባክዎ የማረጋገጫ ስክሪንዎን ለአስተናጋጁ ያሳዩ ወይም ጥሬ ገንዘብ ይክፈሉ።'
                      : 'Please show your payment screen or hand cash to your server.'}
                  </p>
                </div>
              )}

              {/* Receipt Pending Verification Notification Badge */}
              {isPendingVerification && (
                <div className="bg-white/[0.05] border border-emerald-500/30 rounded-2xl p-5 text-center shadow-lg relative mt-6 mb-2 animate-in fade-in slide-in-from-top-4">
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 bg-[#140508] text-emerald-400 rounded-full flex items-center justify-center shadow-sm border border-emerald-500/30">
                    <i className="fa-solid fa-check text-xl"></i>
                  </div>
                  <h3 className="font-bold text-white text-base mt-4 font-serif">
                    {isCashPayment
                      ? (lang === 'am' ? 'ጥሬ ገንዘብ ለአስተናጋጅ ተሰጥቷል' : 'Cash Handed to Waiter')
                      : (lang === 'am' ? 'ደረሰኝ ገብቷል! ካሸሩ ክፍያዎን እያረጋገጠ ነው...' : 'Receipt Submitted! Cashier is verifying your payment...')}
                  </h3>
                  <p className="text-[11px] text-white/60 mt-1 leading-relaxed">
                    {isCashPayment
                      ? (lang === 'am'
                          ? 'አስተናጋጅዎ ክፍያዎን በካሸሩ እያጠናቀቀ ነው...'
                          : 'Your waiter is finalizing your cash payment at the register...')
                      : (lang === 'am'
                          ? 'ደረሰኝዎ ገብቷል! እባክዎ ካሸሩ ክፍያውን እስኪያረጋግጥ ይጠብቁ።'
                          : 'Your receipt has been submitted. The cashier is verifying your payment.')}
                  </p>
                </div>
              )}

              {/* Orders Summary */}
              <div className="bg-white/[0.05] rounded-2xl border border-white/10 p-4">
                <h3 className="text-[11px] font-bold text-white/50 uppercase tracking-wider mb-3">
                  {lang === 'am' ? 'የትዕዛዝ ዝርዝር' : 'Order Summary'}
                </h3>

                {orders.length === 0 ? (
                  <p className="text-xs text-white/40 italic py-6 text-center">
                    {lang === 'am' ? 'ምንም አይነት ትዕዛዝ አልተላለፈም' : 'No orders placed yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5 mb-4">
                    {aggregatedItems.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs font-medium">
                        <div className="flex gap-2">
                          <span className="text-white/40 font-mono">{item.quantity}x</span>
                          <span className="text-white/90">
                            {lang === 'am' ? item.name_am || item.name : item.name_en || item.name}
                          </span>
                        </div>
                        <span className="text-white/90 font-mono">{item.lineTotal.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-dashed border-white/10 pt-3 space-y-1.5">
                  <div className="flex justify-between text-xs text-white/50">
                    <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                    <span className="font-mono">{subtotal.toFixed(2)} Br</span>
                  </div>
                  
                  {tax > 0 && (
                    <div className="flex justify-between text-xs text-white/50">
                      <span>{billing.taxMode === 'inclusive' ? (lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}% የተካተተ)` : `VAT (${rawTaxRate}% Included)`) : (lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}%)` : `VAT (${rawTaxRate}%)`)}</span>
                      <span className="font-mono">{billing.taxMode === 'inclusive' ? '' : '+'}{tax.toFixed(2)} Br</span>
                    </div>
                  )}

                  {serviceCharge > 0 && (
                    <div className="flex justify-between text-xs text-white/50">
                      <span>{lang === 'am' ? `የአገልግሎት ክፍያ (${rawServiceRate}%)` : `Service Charge (${rawServiceRate}%)`}</span>
                      <span className="font-mono">+{serviceCharge.toFixed(2)} Br</span>
                    </div>
                  )}

                  {tip > 0 && (
                    <div className="flex justify-between text-xs text-white/50">
                      <span>{lang === 'am' ? 'ጉርሻ' : 'Tip'}</span>
                      <span className="font-mono">+{tip.toFixed(2)} Br</span>
                    </div>
                  )}
                  <div className="flex justify-between items-end pt-2 border-t border-white/10 mt-2">
                    <span className="text-sm font-bold text-white font-serif">{lang === 'am' ? 'ጠቅላላ ዕዳ' : 'Total Due'}</span>
                    <span className="text-xl font-serif text-[#D4AF37] font-bold">
                      {totalDue.toFixed(2)}{' '}
                      <span className="text-[10px] text-white/50 font-sans">{lang === 'am' ? 'ብር' : 'Br'}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector Grid */}
              {orders.length > 0 && !waiterPaymentNotified && !isPendingVerification && !isPaymentRejected && (
                <div id="luxury-payment-selection-section">
                  <h3 className="text-[11px] font-bold text-white/50 uppercase tracking-wider mb-3">
                    {lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Payment Method'}
                  </h3>
                  <div className="grid grid-cols-3 gap-2.5">
                    {displayPaymentMethods.map((method) => {
                      const isSelected = payment?.method === method.id;
                      const normKey = (method.id || '').toLowerCase();
                      const iconClass = normKey.includes('cash')
                        ? 'fa-money-bill'
                        : normKey.includes('telebirr')
                        ? 'fa-mobile-screen'
                        : 'fa-building-columns';

                      return (
                        <label
                          key={method.id}
                          onClick={() => selectPayment?.(method.id)}
                          className={`relative p-3 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all active:scale-[0.98] ${
                            isSelected
                              ? 'bg-[#D4AF37]/10 border-[#D4AF37] shadow-sm'
                              : 'bg-white/[0.05] border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <input type="radio" className="sr-only" checked={isSelected} readOnly />

                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center mb-2 transition-colors ${
                              isSelected ? 'bg-[#D4AF37] text-[#0A0203]' : 'bg-white/5 text-white/50'
                            }`}
                          >
                            <i className={`fa-solid ${iconClass}`}></i>
                          </div>

                          <span
                            className={`text-[10px] font-bold truncate max-w-full ${
                              isSelected ? 'text-[#D4AF37]' : 'text-white/60'
                            }`}
                          >
                            {method.label || method.nameKey || method.id}
                          </span>

                          {/* Selection Gold Dot */}
                          {isSelected && (
                            <div className="absolute top-2 right-2 w-3 h-3 rounded-full bg-[#D4AF37] shadow-sm flex items-center justify-center">
                              <div className="w-1 h-1 bg-[#0A0203] rounded-full"></div>
                            </div>
                          )}
                        </label>
                      );
                    })}
                  </div>

                  {/* Account Details Box for Digital Methods */}
                  {payment?.method && payment.method !== 'cash' && (
                    <div className="mt-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
                      {(() => {
                        const selected = displayPaymentMethods.find((m) => m.id === payment.method);
                        const creds = restaurant?.payment_credentials || {};
                        const normKey = (payment.method || '').toLowerCase();

                        let accName = selected?.accountName;
                        let accNo = selected?.accountNumber;

                        if (!accNo) {
                          if (normKey.includes('telebirr')) {
                            accNo = creds.telebirr_no || creds.telebirr?.account_number;
                            accName = creds.telebirr_name || accName;
                          } else if (normKey.includes('cbe')) {
                            accNo = creds.cbe_no || creds.cbe?.account_number || creds.cbebirr?.account_number;
                            accName = creds.cbe_name || accName;
                          }
                        }

                        return (
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] uppercase font-bold text-[#D4AF37]">
                                {accName || restaurant?.name || 'Restaurant Account'}
                              </p>
                              <p className="font-mono text-sm font-bold text-white tracking-wide truncate mt-0.5">
                                {accNo || 'Account number available upon request'}
                              </p>
                            </div>
                            {accNo && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await copyTextToClipboard(accNo);
                                  if (ok) showToast?.('Copied to clipboard!', 'success');
                                }}
                                className="px-3 py-1.5 bg-[#D4AF37] text-[#0A0203] rounded-lg text-xs font-bold hover:bg-[#F5CC47] shrink-0"
                              >
                                Copy
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Digital Transaction Reference / Note */}
                  {payment?.method && payment.method.toLowerCase() !== 'cash' && (
                    <div className="my-3 space-y-1.5">
                      <label className="block text-xs font-semibold text-white/80">
                        {lang === 'am' ? 'የማጣቀሻ ቁጥር / የግብይት መለያ (አማራጭ)' : 'Transaction Reference / SMS Code (Optional)'}
                      </label>
                      <input
                        type="text"
                        placeholder={lang === 'am' ? 'ለምሳሌ፡ FT24... ወይም የቴሌብር መለያ' : 'e.g. FT24... or Telebirr Tx ID'}
                        value={digitalTxRef}
                        onChange={(e) => setDigitalTxRef(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/20 bg-white/5 text-white placeholder-white/30 focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  )}

                  {/* Digital Receipt Upload Dropzone */}
                  {payment?.method && payment.method.toLowerCase() !== 'cash' && (
                    <div className="my-3 p-3.5 border-2 border-dashed border-orange-300 rounded-xl bg-orange-50/10 flex flex-col items-center justify-center gap-2">
                      <span className="text-xs font-semibold text-white/80">
                        {lang === 'am' ? 'የክፍያ ደረሰኝ ስክሪንሾት (አማራጭ)' : 'Payment Screenshot / Receipt (Optional)'}
                      </span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                        className="text-xs text-stone-300 file:mr-2 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-orange-500 file:text-white hover:file:bg-orange-600 cursor-pointer"
                      />
                      {receiptFile && (
                        <p className="text-xs text-emerald-400 font-medium">✓ Attached: {receiptFile.name}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </main>

            {/* Fixed Footer Payment Call — only when waiter is NOT yet notified, payment NOT pending, and payment NOT rejected */}
            {!waiterPaymentNotified && !isPendingVerification && !isPaymentRejected && (
              <div className="absolute bottom-[72px] inset-x-0 p-4 bg-gradient-to-t from-[#140508] via-[#140508] to-transparent shrink-0">
                {isDigital ? (
                  <button
                    type="button"
                    onClick={handleDigitalReceiptSubmit}
                    disabled={(!receiptFile && !digitalTxRef.trim()) || isUploadingReceipt}
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm py-3.5 rounded-xl shadow-lg transition-all active:scale-[0.98] flex justify-center items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-serif tracking-wide"
                  >
                    <i className={isUploadingReceipt ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-upload"}></i>{' '}
                    {isUploadingReceipt
                      ? 'Submitting Receipt...'
                      : (receiptFile 
                          ? (lang === 'am' ? 'ደረሰኝ ለክትትል ላክ' : 'Submit Receipt for Verification') 
                          : (digitalTxRef.trim() 
                              ? (lang === 'am' ? 'የክፍያ ማረጋገጫ ላክ' : 'Submit Payment for Verification') 
                              : (lang === 'am' ? 'ደረሰኝ ስቀል ወይም ማጣቀሻ ቁጥር አስገባ' : 'Upload Receipt to Complete')))}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePayAndCallWaiter}
                    disabled={orders.length === 0 || !payment?.method || waiterPaymentNotified || isSubmittingPayment}
                    className="w-full bg-[#D4AF37] text-[#0A0203] font-bold text-sm py-3.5 rounded-xl shadow-[0_4px_15px_rgba(212,175,55,0.2)] hover:bg-[#F5CC47] transition-all active:scale-[0.98] flex justify-center items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-serif tracking-wide"
                  >
                    <i className="fa-solid fa-bell"></i>{' '}
                    {isSubmittingPayment
                      ? 'Alerting Server...'
                      : lang === 'am'
                      ? 'ከፍያለሁ • አስተናጋጅ ጥራ'
                      : "I've Paid • Call Waiter"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== FLOATING BOTTOM SHEET ITEM MODAL ==================== */}
        {isItemModalOpen && activeItem && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end max-w-md mx-auto">
            {/* Backdrop */}
            <div
              onClick={handleCloseItemModal}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
            />

            {/* Bottom Sheet */}
            <div className="relative bg-[#140508] border-t border-white/10 rounded-t-[2rem] flex flex-col max-h-[85dvh] w-full shadow-[0_-10px_40px_rgba(0,0,0,0.7)] animate-in slide-in-from-bottom duration-300">
              {/* Close Button */}
              <button
                type="button"
                onClick={handleCloseItemModal}
                className="absolute -top-14 right-4 w-10 h-10 bg-white/10 backdrop-blur-md text-white rounded-full flex items-center justify-center z-50 hover:bg-white/20 transition-colors border border-white/10 cursor-pointer"
              >
                <i className="fa-solid fa-times"></i>
              </button>

              <div className="flex-1 overflow-y-auto no-scrollbar p-5 pb-2">
                {/* Header Info */}
                <div className="flex gap-4 mb-5">
                  <div className="w-24 h-24 rounded-2xl bg-[#0A0203] shrink-0 overflow-hidden border border-white/5">
                    <img
                      src={activeItem.image_url || activeItem.img || 'https://images.unsplash.com/photo-1544025162-811114bd2a06?w=600'}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="font-serif text-xl font-bold text-white leading-tight mb-1 truncate">
                      {lang === 'am' && activeItem.name_am ? activeItem.name_am : activeItem.name_en || activeItem.name}
                    </h2>
                    <p className="text-[#D4AF37] text-lg font-bold font-sans">
                      {activeItem.price}{' '}
                      <span className="text-[10px] text-white/50">{lang === 'am' ? 'ብር' : 'Br'}</span>
                    </p>
                    {(activeItem.description || activeItem.description_am || activeItem.desc) && (
                      <p className="text-white/50 font-light text-[11px] leading-relaxed mt-2 line-clamp-3">
                        {lang === 'am' ? activeItem.description_am || activeItem.desc : activeItem.description || activeItem.desc}
                      </p>
                    )}
                  </div>
                </div>

                {/* Addons Selection */}
                {(activeItem.addOns || activeItem.addons)?.length > 0 && (
                  <div className="mb-5 border-t border-white/10 pt-4">
                    <h4 className="text-[11px] font-bold text-white/50 mb-3 uppercase tracking-wider font-serif">
                      {lang === 'am' ? 'ማበጀት' : 'Customize'}
                    </h4>
                    <div className="space-y-2">
                      {(activeItem.addOns || activeItem.addons).map((addon) => {
                        const isChecked = selectedAddons.includes(addon.id);
                        return (
                          <label
                            key={addon.id}
                            onClick={() => toggleAddonSelection(addon.id)}
                            className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-[#D4AF37]/10 border-[#D4AF37]'
                                : 'bg-white/[0.05] border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-4 h-4 rounded-sm border flex items-center justify-center transition-colors ${
                                  isChecked ? 'border-[#D4AF37] bg-[#D4AF37]' : 'border-white/30'
                                }`}
                              >
                                {isChecked && <i className="fa-solid fa-check text-[10px] text-[#0A0203]"></i>}
                              </div>
                              <span className="text-xs font-medium text-white/90">{addon.name}</span>
                            </div>
                            <span
                              className={`font-bold text-[11px] ${
                                isChecked ? 'text-[#D4AF37]' : 'text-white/50'
                              }`}
                            >
                              +{Number(addon.price || 0).toFixed(2)} Br
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Special Kitchen Notes */}
                <div className="mb-5 border-t border-white/10 pt-4">
                  <h4 className="text-[11px] font-bold text-white/50 mb-2 uppercase tracking-wider font-serif">
                    {lang === 'am' ? 'ልዩ የኩሽና ማስታወሻ' : 'Kitchen Notes'}
                  </h4>
                  <input
                    type="text"
                    value={itemNotes}
                    onChange={(e) => setItemNotes(e.target.value)}
                    placeholder={lang === 'am' ? 'ለምሳሌ፡ ሽንኩርት አይግባበት...' : 'E.g., No onions, extra spicy...'}
                    className="w-full bg-[#0A0203] border border-white/10 rounded-xl px-4 py-3 text-xs text-white placeholder-white/30 outline-none focus:border-[#D4AF37]/50 transition-colors"
                  />
                </div>

                {/* Stepper */}
                <div className="flex items-center justify-between py-3 border-t border-white/10">
                  <span className="text-[11px] font-bold text-white/50 uppercase tracking-wider font-serif">
                    {lang === 'am' ? 'ብዛት' : 'Quantity'}
                  </span>
                  <div className="flex items-center bg-[#0A0203] rounded-full p-1 border border-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        if (itemQty > 1) setItemQty(itemQty - 1);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 active:scale-95 cursor-pointer"
                    >
                      <i className="fa-solid fa-minus text-xs"></i>
                    </button>
                    <span className="text-sm font-bold w-8 text-center text-white">{itemQty}</span>
                    <button
                      type="button"
                      onClick={() => setItemQty(itemQty + 1)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 active:scale-95 cursor-pointer"
                    >
                      <i className="fa-solid fa-plus text-xs"></i>
                    </button>
                  </div>
                </div>
              </div>

              {/* Action */}
              <div className="p-5 border-t border-white/5 bg-[#140508] shrink-0 rounded-b-[2rem]">
                <button
                  type="button"
                  onClick={handleAddToCartFromModal}
                  className="w-full bg-[#D4AF37] text-[#0A0203] font-bold text-sm py-3.5 rounded-xl shadow-[0_4px_15px_rgba(212,175,55,0.2)] hover:bg-[#F5CC47] transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer font-serif tracking-wide"
                >
                  {lang === 'am' ? 'ወደ ትሪ ጨምር' : 'Add to Order'} • {calculateModalTotal()} Br
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== CART DRAWER ==================== */}
        {isCartModalOpen && (
          <div className="fixed inset-0 z-50 flex justify-end max-w-md mx-auto">
            <div
              onClick={() => setIsCartModalOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            />

            <div className="relative w-[85%] max-w-[360px] h-full bg-[#140508] border-l border-white/10 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#23090D]/50 shrink-0 mt-8">
                <h2 className="font-serif text-xl font-bold text-white">
                  {lang === 'am' ? 'ትሪዎ' : 'Your Tray'}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsCartModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/60 hover:text-white transition-colors cursor-pointer"
                >
                  <i className="fa-solid fa-times"></i>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-5 no-scrollbar space-y-3">
                {cart.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-white/30 pb-20">
                    <i className="fa-solid fa-basket-shopping text-4xl mb-4 text-white/10"></i>
                    <p className="text-xs font-medium">
                      {lang === 'am' ? 'ትሪዎ ባዶ ነው' : 'Your tray is empty.'}
                    </p>
                  </div>
                ) : (
                  cart.map((line) => {
                    const item = getMenuItemById(line.itemId);
                    const title = lang === 'am' && (line.name_am || item?.nameAm)
                      ? line.name_am || item?.nameAm
                      : line.name_en || item?.nameEn || item?.name || 'Dish';
                    const image = line.image_url || line.img || item?.img || item?.image_url;
                    const price = line.unitPrice ?? item?.price ?? 0;
                    const lineTotal = price * (line.quantity || 1);

                    return (
                      <div
                        key={line.key || line.id || line.itemId}
                        className="bg-white/[0.05] border border-white/10 rounded-xl p-3 flex gap-3 relative"
                      >
                        <div className="w-16 h-16 rounded-lg bg-[#0A0203] shrink-0 overflow-hidden">
                          {image ? (
                            <img src={image} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/30 text-xs">🍽️</div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col">
                          <div className="flex justify-between items-start mb-1">
                            <h4 className="font-bold text-[13px] text-white truncate pr-2 font-serif">
                              {title}
                            </h4>
                          </div>

                          <div className="text-[10px] text-white/40 mb-2 leading-tight line-clamp-2">
                            {line.options?.notes && (
                              <div className="italic text-[#D4AF37]/80">Note: {line.options.notes}</div>
                            )}
                          </div>

                          <div className="flex items-center justify-between mt-auto pt-1">
                            <span className="text-[#D4AF37] font-bold text-xs">
                              {lineTotal.toFixed(2)} Br
                            </span>

                            {/* Compact Stepper Capsule */}
                            <div className="flex items-center bg-[#0A0203] rounded-md p-0.5 border border-white/10">
                              <button
                                type="button"
                                onClick={() => updateCartLineQuantity?.(line.key, -1)}
                                className="w-5 h-5 flex items-center justify-center text-white/50 hover:text-white cursor-pointer"
                              >
                                <i
                                  className={`fa-solid ${
                                    line.quantity === 1 ? 'fa-trash-can text-red-400' : 'fa-minus'
                                  }`}
                                ></i>
                              </button>
                              <span className="text-[11px] font-bold w-5 text-center text-white font-mono">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartLineQuantity?.(line.key, 1)}
                                className="w-5 h-5 flex items-center justify-center text-white/50 hover:text-white cursor-pointer"
                              >
                                <i className="fa-solid fa-plus"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Cart Footer */}
              {cart.length > 0 && (
                <div className="p-5 bg-[#140508] border-t border-white/10 shrink-0 space-y-2">
                  <div className="flex justify-between text-xs text-white/50">
                    <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                    <span className="font-medium text-white/90 font-mono">{cartBilling.subtotal.toFixed(2)} Br</span>
                  </div>
                  {cartBilling.serviceCharge > 0 && (
                    <div className="flex justify-between text-xs text-white/50">
                      <span>{lang === 'am' ? `የአገልግሎት ክፍያ (${Math.round(cartBilling.serviceChargeRate * 100)}%)` : `Service Charge (${Math.round(cartBilling.serviceChargeRate * 100)}%)`}</span>
                      <span className="font-medium text-white/90 font-mono">+{cartBilling.serviceCharge.toFixed(2)} Br</span>
                    </div>
                  )}
                  {cartBilling.vat > 0 && (
                    <div className="flex justify-between text-xs text-white/50">
                      <span>{cartBilling.taxMode === 'inclusive' ? (lang === 'am' ? `ተ.እ.ታ (${Math.round(cartBilling.taxRate * 100)}% የተካተተ)` : `VAT (${Math.round(cartBilling.taxRate * 100)}% Included)`) : (lang === 'am' ? `ተ.እ.ታ (${Math.round(cartBilling.taxRate * 100)}%)` : `VAT (${Math.round(cartBilling.taxRate * 100)}%)`)}</span>
                      <span className="font-medium text-white/90 font-mono">{cartBilling.taxMode === 'inclusive' ? '' : '+'}{cartBilling.vat.toFixed(2)} Br</span>
                    </div>
                  )}
                  <div className="flex justify-between items-end pt-2 border-t border-white/5 mb-4">
                    <span className="text-sm font-bold text-white font-serif">{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span>
                    <span className="text-lg font-bold text-[#D4AF37] font-serif">
                      {cartTotal.toFixed(2)}{' '}
                      <span className="text-[10px] text-white/50 font-sans">{lang === 'am' ? 'ብር' : 'Br'}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await confirmAndSendOrder?.();
                      setIsCartModalOpen(false);
                      switchTab?.('bill');
                    }}
                    disabled={isSubmittingOrder}
                    className="w-full bg-[#D4AF37] text-[#0A0203] font-bold text-sm py-3.5 rounded-xl shadow-[0_4px_15px_rgba(212,175,55,0.2)] hover:bg-[#F5CC47] transition-all active:scale-[0.98] cursor-pointer font-serif tracking-wide"
                  >
                    {isSubmittingOrder
                      ? (lang === 'am' ? 'በመላክ ላይ...' : 'Sending...')
                      : (lang === 'am' ? 'ትዕዛዝ ላክ' : 'Send Order')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== CALL WAITER MODAL ==================== */}
        {showCallWaiterModal && (
          <div className="fixed inset-0 z-50 flex items-end justify-center max-w-md mx-auto">
            <div
              onClick={() => setShowCallWaiterModal(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <div className="relative bg-[#140508] border-t border-white/10 rounded-t-[2rem] p-6 w-full shadow-2xl z-10 animate-in slide-in-from-bottom duration-200">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <h3 className="font-serif text-lg font-bold text-white">
                  {lang === 'am' ? 'ምን እንርዳዎት?' : 'How can we help?'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCallWaiterModal(false)}
                  className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/60 hover:text-white"
                >
                  <i className="fa-solid fa-times"></i>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4">
                {[
                  { key: 'service', icon: 'fa-user', en: 'Call Waiter', am: 'አስተናጋጅ' },
                  { key: 'water', icon: 'fa-droplet', en: 'Water Refill', am: 'ውሃ' },
                  { key: 'bill', icon: 'fa-receipt', en: 'Bring Bill', am: 'ሂሳብ' },
                  { key: 'cleaning', icon: 'fa-broom', en: 'Clean Table', am: 'ማጽዳት' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      notifyWaiter?.(item.key);
                      setShowCallWaiterModal(false);
                    }}
                    className="flex flex-col items-center justify-center p-4 rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 transition-all text-center group cursor-pointer"
                  >
                    <i className={`fa-solid ${item.icon} text-xl text-[#D4AF37] mb-2`}></i>
                    <span className="text-xs font-bold text-white group-hover:text-[#D4AF37]">
                      {lang === 'am' ? item.am : item.en}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== BOTTOM NAVIGATION TABS ==================== */}
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#0A0203]/95 backdrop-blur-xl border-t border-white/10 px-8 py-2 pb-6 flex justify-around items-center z-30">
          <button
            type="button"
            onClick={() => switchTab?.('menu')}
            className={`relative flex flex-col items-center gap-1 w-16 transition-colors duration-300 cursor-pointer ${
              activeTab === 'menu' ? 'text-[#D4AF37]' : 'text-white/40'
            }`}
          >
            <i className="fa-solid fa-utensils text-lg"></i>
            <span className="text-[10px] font-bold tracking-wide">
              {lang === 'am' ? 'ምናሌ' : 'Menu'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchTab?.('bill')}
            className={`relative flex flex-col items-center gap-1 w-16 transition-colors duration-300 cursor-pointer ${
              activeTab === 'bill' ? 'text-[#D4AF37]' : 'text-white/40'
            }`}
          >
            <div className="relative">
              <i className="fa-solid fa-receipt text-lg"></i>
              {orders.length > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2 bg-[#D4AF37] rounded-full border border-[#0A0203] animate-pulse"></span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-wide">
              {lang === 'am' ? 'ሒሳብ' : 'Bill'}
            </span>
          </button>
        </nav>

        {/* Global Toast */}
        {toasts && toasts.length > 0 && (
          <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[100] max-w-[90%] pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="bg-[#D4AF37]/95 backdrop-blur-md text-[#0A0203] px-4 py-2.5 rounded-full shadow-[0_10px_30px_rgba(212,175,55,0.4)] flex items-center gap-2.5 mb-2 animate-in fade-in slide-in-from-top-4"
              >
                <i className="fa-solid fa-circle-check"></i>
                <span className="text-xs font-bold">{toast.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Payment Verification Modal */}
        {showPaymentVerification && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 animate-in fade-in duration-200">
            <div className="bg-[#140508] border border-white/10 rounded-[32px] p-8 text-center shadow-2xl mx-4 max-w-sm w-full relative animate-in zoom-in-95 duration-200">
              {paymentVerificationType === 'pending' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-orange-500/10 mx-auto mb-4 flex items-center justify-center border border-orange-500/20">
                    <i className="fa-solid fa-spinner fa-spin text-3xl text-orange-400"></i>
                  </div>
                  <h3 className="text-lg font-black text-orange-400">
                    {lang === 'am' ? 'ክፍያ በመረጋገጥ ላይ ነው...' : (t('verifyingPayment') || 'Verifying Payment...')}
                  </h3>
                  <p className="text-xs text-white/50 font-medium mt-2 leading-relaxed">
                    {lang === 'am' ? 'እባክዎ ገንዘብ ተቀባይ ክፍያዎን እስኪያረጋግጥ ይጠብቁ።' : 'Receipt submitted! Please wait while the cashier verifies your payment.'}
                  </p>
                </>
              )}

              {paymentVerificationType === 'success' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-emerald-500/10 mx-auto mb-4 flex items-center justify-center border border-emerald-500/20">
                    <i className="fa-solid fa-circle-check text-3xl text-emerald-400"></i>
                  </div>
                  <h3 className="text-lg font-black text-emerald-400">{t('paymentConfirmed')}</h3>
                  <p className="text-xs text-white/50 font-medium mt-1">{payment.reference}</p>
                  <button onClick={() => { closePaymentVerification?.(); openReceiptModal?.(); }} className="mt-4 text-[#0A0203] px-6 py-3 rounded-full text-xs font-semibold shadow-sm transition-all cursor-pointer bg-[#D4AF37] hover:bg-[#F5CC47]">
                    {t('viewReceipt')}
                  </button>
                </>
              )}

              {paymentVerificationType === 'rejected' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-rose-500/10 mx-auto mb-4 flex items-center justify-center border border-rose-500/20">
                    <i className="fa-solid fa-circle-exclamation text-3xl text-rose-400"></i>
                  </div>
                  <h3 className="text-lg font-black text-rose-400">
                    {lang === 'am' ? 'ክፍያ ውድቅ ተደርጓል' : (t('paymentRejected') || 'Payment Rejected')}
                  </h3>
                  <p className="text-xs text-white/60 font-medium mt-2 leading-relaxed">
                    {payment.rejectionReason || (lang === 'am' ? 'ክፍያዎ አልተረጋገጠም። እባክዎ ማጣቀሻውን አረጋግጠው እንደገና ይሞክሩ ወይም በጥሬ ገንዘብ ይክፈሉ።' : 'Your payment could not be verified. Please check your transaction details and try again, or call a server to pay cash.')}
                  </p>
                  <div className="mt-6 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (handleClearPaymentRejection) {
                          handleClearPaymentRejection();
                        } else {
                          closePaymentVerification?.();
                          setPayment?.(prev => ({
                            ...prev,
                            status: 'unpaid',
                            reference: '',
                            rejectionReason: '',
                            uploadedReceiptName: null,
                          }));
                          setWaiterPaymentNotified?.(false);
                        }
                        switchTab?.('bill');
                        setTimeout(() => {
                          const el = document.getElementById('luxury-payment-selection-section');
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }, 100);
                      }}
                      className="w-full bg-rose-600 hover:bg-rose-700 active:scale-95 text-white px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>{lang === 'am' ? 'እንደገና ይክፈሉ' : 'Try Payment Again'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Receipt Modal */}
        {showReceiptModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={closeReceiptModal} />
            <div className="relative bg-[#0A0203] border border-[#D4AF37]/30 rounded-3xl p-6 w-full max-w-sm shadow-2xl">
              <div className="text-center pb-4 border-b border-[#D4AF37]/20 mb-4">
                <h2 className="text-xl font-black text-[#D4AF37] uppercase tracking-widest">{restaurant?.name || 'Restaurant'}</h2>
                <p className="text-xs text-white/50 mt-1 uppercase tracking-widest">{t('table')} {tableNumber}</p>
                <div className="text-[10px] text-emerald-400 font-bold mt-2 border border-emerald-500/20 bg-emerald-500/10 inline-block px-3 py-1 rounded-full uppercase tracking-wider">
                  PAID
                </div>
              </div>
              
              <div className="mb-4 max-h-[40vh] overflow-y-auto no-scrollbar">
                {(() => {
                  const aggregatedMap = {};
                  const itemsToRender = (receiptOrders?.length > 0 ? receiptOrders : orders).filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  itemsToRender.forEach(order => {
                    const rawItems = Array.isArray(order.items)
                      ? order.items
                      : (typeof order.items === 'string' ? (() => { try { return JSON.parse(order.items); } catch(e) { return []; } })() : []);
                    rawItems.forEach(item => {
                      const key = `${item.id || item.itemId}-${JSON.stringify(item.options || {})}`;
                      if (!aggregatedMap[key]) {
                        aggregatedMap[key] = { ...item, quantity: 0, lineTotal: 0 };
                      }
                      const getLinePrice = (item) => {
                        const fallbackMenuItem = typeof getMenuItemById === 'function' ? getMenuItemById(item.id || item.itemId) : null;
                        const unit = Number(
                          item.price ?? 
                          item.unit_price ?? 
                          item.item_price ?? 
                          item.unitPrice ?? 
                          item.item?.price ?? 
                          item.menu_item?.price ?? 
                          fallbackMenuItem?.price ?? 
                          0
                        );
                        const qty = Number(item.quantity ?? item.qty ?? 1);
                        const total = Number(
                          item.total_price ?? 
                          item.lineTotal ?? 
                          item.total ?? 
                          (unit * qty)
                        );
                        return total > 0 ? total : (unit > 0 ? unit * qty : 0);
                      };
                      const qty = Number(item.quantity ?? item.qty ?? 1);
                      const lineTotal = getLinePrice(item);
                      aggregatedMap[key].quantity += qty;
                      aggregatedMap[key].lineTotal += lineTotal;
                    });
                  });
                  return Object.values(aggregatedMap).map((oi, idx) => {
                    const name = oi.name ?? (lang === 'en' ? oi.nameEn : oi.nameAm) ?? 'Item';
                    return (
                      <div key={idx} className="flex justify-between items-start text-xs py-2 border-b border-white/5">
                        <div className="flex-1">
                          <span className="font-mono font-bold text-[#D4AF37] mr-2">{oi.quantity}x</span>
                          <span className="font-medium text-white/90">{name}</span>
                        </div>
                        <span className="font-mono font-bold text-white ml-2">{oi.lineTotal.toFixed(2)} Br</span>
                      </div>
                    );
                  });
                })()}

                {(() => {
                  const settledOrders = (receiptOrders?.length > 0 ? receiptOrders : orders).filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const allItems = settledOrders.flatMap(o => Array.isArray(o.items) ? o.items : []);
                  const aggSubtotal = settledOrders.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0) ||
                    allItems.reduce((sum, item) => sum + (Number(item.price || item.unitPrice || 0) * Number(item.quantity || 1)), 0);
                  const aggTax = settledOrders.reduce((sum, o) => sum + Number(o.tax_amount ?? o.tax ?? 0), 0);
                  const aggService = settledOrders.reduce((sum, o) => sum + Number(o.service_charge ?? o.serviceCharge ?? 0), 0);
                  const aggTip = settledOrders.reduce((sum, o) => sum + Number(o.tip_amount ?? o.tip ?? 0), 0) || Number(payment?.tip || 0);
                  const aggTotal = settledOrders.reduce((sum, o) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
                  const finalTotalPaid = aggTotal >= (aggSubtotal + aggTax + aggService + (aggTip > 0 ? (aggTip * 0.95) : 0))
                    ? aggTotal
                    : (aggTotal + aggTip);

                  // Dynamic Tax Rate: read configured rate or deduce from stored record
                  const rawTaxSetting = restaurant?.tax_rate ?? restaurant?.vat_percentage;
                  let dynamicTaxRate = rawTaxSetting !== undefined && rawTaxSetting !== null && rawTaxSetting !== ''
                    ? parseFloat(rawTaxSetting)
                    : null;
                  if (dynamicTaxRate !== null) {
                    dynamicTaxRate = dynamicTaxRate > 1 ? dynamicTaxRate : dynamicTaxRate * 100;
                  } else if (aggSubtotal > 0 && aggTax > 0) {
                    dynamicTaxRate = Math.round((aggTax / aggSubtotal) * 100);
                  } else {
                    dynamicTaxRate = 15;
                  }

                  // Dynamic Service Charge Rate: read configured rate or deduce from stored record
                  const rawServiceSetting = restaurant?.service_charge_rate ?? restaurant?.service_charge;
                  let dynamicServiceRate = rawServiceSetting !== undefined && rawServiceSetting !== null && rawServiceSetting !== ''
                    ? parseFloat(rawServiceSetting)
                    : null;
                  if (dynamicServiceRate !== null) {
                    dynamicServiceRate = dynamicServiceRate > 1 ? dynamicServiceRate : dynamicServiceRate * 100;
                  } else if (aggSubtotal > 0 && aggService > 0) {
                    dynamicServiceRate = Math.round((aggService / aggSubtotal) * 100);
                  } else {
                    dynamicServiceRate = 0;
                  }

                  const taxLabel = lang === 'am' ? `ተ.እ.ታ (${dynamicTaxRate}%)` : `VAT (${dynamicTaxRate}%)`;
                  const serviceLabel = lang === 'am' ? `የአገልግሎት ክፍያ (${dynamicServiceRate}%)` : `Service Charge (${dynamicServiceRate}%)`;

                  return (
                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-xs font-bold text-white/50">
                        <span>{t('subtotal')}</span><span className="font-mono">{aggSubtotal.toFixed(2)} Br</span>
                      </div>
                      {aggTax > 0 && (
                        <div className="flex justify-between text-xs font-bold text-white/50">
                          <span>{taxLabel}</span><span className="font-mono">{aggTax.toFixed(2)} Br</span>
                        </div>
                      )}
                      {aggService > 0 && (
                        <div className="flex justify-between text-xs font-bold text-white/50">
                          <span>{serviceLabel}</span><span className="font-mono">{aggService.toFixed(2)} Br</span>
                        </div>
                      )}
                      {aggTip > 0 && (
                        <div className="flex justify-between text-xs font-bold text-white/50">
                          <span>{lang === 'am' ? 'ጉርሻ' : 'Tip Amount'}</span><span className="font-mono">{aggTip.toFixed(2)} Br</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-black pt-2 mt-2 border-t border-[#D4AF37]/30">
                        <span className="text-[#D4AF37]">{lang === 'am' ? 'የተከፈለ ጠቅላላ ድምር' : 'Total Paid'}</span>
                        <span className="font-mono text-[#D4AF37]">{finalTotalPaid.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="bg-[#D4AF37]/10 border border-[#D4AF37]/20 rounded-2xl p-4 mt-4 text-center">
                <span className="text-[#D4AF37] text-[10px] font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                {(() => {
                  const settledOrders = (receiptOrders?.length > 0 ? receiptOrders : orders).filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const allItems = settledOrders.flatMap(o => Array.isArray(o.items) ? o.items : []);
                  const aggSubtotal = settledOrders.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0) ||
                    allItems.reduce((sum, item) => sum + (Number(item.price || item.unitPrice || 0) * Number(item.quantity || 1)), 0);
                  const aggTax = settledOrders.reduce((sum, o) => sum + Number(o.tax_amount ?? o.tax ?? 0), 0);
                  const aggService = settledOrders.reduce((sum, o) => sum + Number(o.service_charge ?? o.serviceCharge ?? 0), 0);
                  const aggTip = settledOrders.reduce((sum, o) => sum + Number(o.tip_amount ?? o.tip ?? 0), 0) || Number(payment?.tip || 0);
                  const aggTotal = settledOrders.reduce((sum, o) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
                  const finalTotalPaid = aggTotal >= (aggSubtotal + aggTax + aggService + (aggTip > 0 ? (aggTip * 0.95) : 0))
                    ? aggTotal
                    : (aggTotal + aggTip);
                  return <p className="font-mono font-black text-2xl text-white mt-1">{finalTotalPaid.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</p>;
                })()}
                {(() => {
                  const settledOrders = (receiptOrders?.length > 0 ? receiptOrders : orders).filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const method = settledOrders[0]?.payment_method || settledOrders[0]?.paymentMethod || payment?.method || 'Cash';
                  return (
                    <p className="text-[10px] text-white/60 font-medium mt-1 uppercase tracking-wider">
                      {t('paymentMethod')}: {method.toUpperCase()}
                    </p>
                  );
                })()}
                {payment?.reference && (
                  <p className="text-[9px] text-white/40 font-mono mt-1">Ref: {payment.reference}</p>
                )}
              </div>

              <button onClick={closeReceiptModal} className="w-full mt-4 bg-white/10 hover:bg-white/20 active:scale-95 text-white px-6 py-3 rounded-2xl text-xs font-bold transition-all shadow-sm">
                {t('closeReceipt') || 'Close Receipt'}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default LuxuryMenu;
