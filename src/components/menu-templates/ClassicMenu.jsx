import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { copyTextToClipboard } from '../../utils/clipboard';
import { CURATED_TEMPLATES } from '../../constants/templates';
import { calculateOrderTotals, calculateBatchTotals, round2, formatOrderRef } from '../../utils/billing';
import {
  LayoutGrid,
  ChefHat,
  Receipt,
  BellRing,
  Languages,
  ArrowRight,
  X,
  Edit3,
  Coins,
  PlusCircle,
  CheckCircle2,
  Bell,
  HelpCircle,
  Droplets,
  MessageCircle,
  Banknote,
  Landmark,
  Smartphone,
  CreditCard,
  Search,
  Star,
  Leaf,
  Pizza,
  Utensils,
  UtensilsCrossed,
  Coffee,
  Cake,
  Users,
  ShoppingCart,
  Plus,
  Minus,
  Pencil,
  Trash2,
  Clock,
  Copy,
  Check,
  Upload,
  Info,
  Loader2,
  SlidersHorizontal,
  Flame,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

const getPaymentIcon = (id) => {
  if (id === 'telebirr') return Smartphone;
  if (id === 'cbe') return Landmark;
  if (id === 'abyssinia') return CreditCard;
  return Banknote;
};

const ClassicMenu = (props) => {
  const {
    restaurant,
    brand: propBrand,
    brandColors: propBrandColors,
    lang,
    setLang,
    tableNumber,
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
    decrementAnyCartLine,
    openFoodDetailModal,
    closeFoodDetailModal,
    foodDetail = { item: null, quantity: 1, options: { addOns: [], notes: '' }, editCartLineKey: null },
    setFoodDetail,
    toggleAddOn,
    updateFoodDetailQty,
    addDetailedItemToCart,
    showCartModal,
    setShowCartModal,
    openCartModal,
    closeCartModal,
    orders = [],
    kitchenStatusMap = {},
    kitchenNotes = '',
    setKitchenNotes,
    confirmAndSendOrder,
    isSubmittingOrder = false,
    handleCancelOrder,
    payment = { method: null, status: 'unpaid', reference: '', tip: 0 },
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
    lastSettledOrders = [],
    openReceiptModal,
    closeReceiptModal,
    setBillTip,
    showCallWaiterModal = false,
    openCallWaiterModal,
    closeCallWaiterModal,
    notifyWaiter,
    waiterCalledSuccess = false,
    setWaiterCalledSuccess,
    showOrderConfirmation = false,
    closeOrderConfirmation,
    selectedOrderForConfirm = null,
    showLiveStatusModal = false,
    setShowLiveStatusModal,
    toasts = [],
    setToasts,
    showToast,
    dna = restaurant?.dna_config || {},
  } = props;

  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'forest_green';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES.find(t => t.id === 'forest_green') || CURATED_TEMPLATES[0];
  const brand = {
    ...defaultTemplate.colors,
    ...(propBrand || {}),
    ...(propBrandColors || {}),
    ...(restaurant?.brand_colors || {}),
  };
  const brandColors = brand;

  const getMenuItemById = (id) => menuItems?.find((item) => item.id === id);

  const cartCount = cart.reduce((sum, line) => sum + Number(line.quantity || 0), 0);
  const cartBilling = calculateOrderTotals({ items: cart, restaurant });
  const cartTotal = cartBilling.grandTotal;
  const isCartOpen = showCartModal;
  const setIsCartOpen = setShowCartModal;
  const cartItemCount = cartCount;

  const handleUpdateQuantity = (id, delta) => {
    const line = cart.find((l) => l.key === id || l.itemId === id || l.id === id);
    if (line && updateCartLineQuantity) {
      updateCartLineQuantity(line.key, delta);
    }
  };

  const hasActiveOrder = orders.some(
    (o) => kitchenStatusMap[o.id] !== undefined && kitchenStatusMap[o.id] < 3
  );

  const fontClass = dna.fontChoice === 'serif' ? 'font-serif' : dna.fontChoice === 'luxury' ? 'font-serif tracking-wide' : 'font-sans';
  const ctaLabel = dna.ctaText || (lang === 'am' ? 'ጨምር' : 'Add');

  return (
    <div
      className={`w-full min-h-screen flex flex-col items-center transition-colors duration-200 ${fontClass}`}
      style={{
        backgroundColor: brand.surface || '#FFFBF8',
        color: brand.text || '#1E1E1E'
      }}
    >
      {/* Toast Container */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2 items-center w-[calc(100%-32px)] max-w-md pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto px-5 py-3.5 rounded-2xl flex items-center gap-3 shadow-lg w-full ${toast.type === 'success'
              ? 'bg-emerald-500'
              : toast.type === 'error'
                ? 'bg-red-500'
                : toast.type === 'warning'
                  ? 'bg-amber-500'
                  : ''
              } text-white animate-fade-in`}
            style={(!['success', 'error', 'warning'].includes(toast.type)) ? { backgroundColor: brand.primary } : {}}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'error' && <X className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'warning' && <AlertCircle className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'info' && <Info className="w-5 h-5 flex-shrink-0" />}
            <span className="text-xs font-bold flex-1">{toast.message}</span>
            <button
              onClick={() => setToasts?.((prev) => prev.filter((t) => t.id !== toast.id))}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Waiter Notified Top Banner */}
      {waiterCalledSuccess && (
        <div className="fixed top-4 left-4 right-4 z-50 p-4 bg-emerald-600 text-white rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            ✓
          </div>
          <div className="flex-1 text-xs">
            <p className="font-bold text-sm">
              {lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Waiter Notified!'}
            </p>
            <p className="text-emerald-100">
              {lang === 'am'
                ? 'እባክዎ የማረጋገጫ ስክሪንዎን ለአስተናጋጁ ያሳዩ ወይም ጥሬ ገንዘብ ይክፈሉ።'
                : 'Please show your payment screen or hand cash to your server.'}
            </p>
          </div>
          <button 
            onClick={() => setWaiterCalledSuccess?.(false)} 
            className="text-white/80 hover:text-white text-lg font-bold px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Responsive Wrapper */}
      <div className="w-full max-w-md md:max-w-3xl lg:max-w-5xl px-4 md:px-6 lg:px-8 pt-4 md:pt-6 pb-36 space-y-4 flex flex-col flex-1 relative">

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col w-full">
          {activeTab === 'menu' && (
            <MenuTab
              t={t}
              lang={lang}
              setLang={setLang}
              restaurant={restaurant}
              tableNumber={tableNumber}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              getFilteredMenuItems={getFilteredMenuItems}
              openFoodDetailModal={openFoodDetailModal}
              decrementAnyCartLine={decrementAnyCartLine}
              cart={cart}
              categories={categories}
              addToCart={addToCart}
              openCallWaiterModal={openCallWaiterModal}
              dna={dna}
              openCartModal={openCartModal}
              setIsCartOpen={setShowCartModal}
              showToast={showToast}
              brand={brand}
            />
          )}

          {activeTab === 'bill' && (
            <BillTab
              t={t}
              lang={lang}
              setLang={setLang}
              restaurant={restaurant}
              tableNumber={tableNumber}
              orders={orders}
              kitchenStatusMap={kitchenStatusMap}
              payment={payment}
              setPayment={setPayment}
              selectPayment={selectPayment}
              handlePayAndCallWaiter={handlePayAndCallWaiter}
              isSubmittingPayment={isSubmittingPayment}
              waiterPaymentNotified={waiterPaymentNotified}
              openReceiptModal={openReceiptModal}
              setBillTip={setBillTip}
              getTotalDue={getTotalDue}
              paymentMethods={paymentMethods}
              handleCancelOrder={handleCancelOrder}
              showToast={showToast}
              brand={brandColors}
              handleClearPaymentRejection={handleClearPaymentRejection}
            />
          )}
        </div>

        {/* Floating Action Elements */}
        <div className={`fixed right-4 md:right-8 bottom-24 z-40 flex flex-col items-end gap-2.5 pointer-events-none transition-all ${activeTab === 'bill' ? 'hidden' : ''}`}>
          {cartCount === 0 && hasActiveOrder && (
            <button
              onClick={() => setShowLiveStatusModal(true)}
              style={{ backgroundColor: brand.primary }}
              className="pointer-events-auto flex items-center gap-2 hover:opacity-90 text-white px-4 py-2.5 rounded-full shadow-xl font-bold text-xs active:scale-95 transition-all whitespace-nowrap"
            >
              <span>🍳</span>
              <span>
                {(() => {
                  const activeOrdersList = orders.filter(o => kitchenStatusMap[o.id] !== undefined && kitchenStatusMap[o.id] < 3);
                  const minStatus = activeOrdersList.length > 0
                    ? Math.min(...activeOrdersList.map(o => kitchenStatusMap[o.id] ?? 0))
                    : 0;
                  const statusLabels = {
                    en: ['Received', 'In Prep', 'Ready'],
                    am: ['ተቀብሏል', 'በመዘጋጀት ላይ', 'ዝግጁ']
                  };
                  const statusText = statusLabels[lang]?.[minStatus] || statusLabels.en[minStatus];
                  const viewOrderText = lang === 'am' ? 'ትዕዛዝ ይመልከቱ' : 'View Order';
                  return `${statusText} • ${viewOrderText}`;
                })()}
              </span>
            </button>
          )}
        </div>

        {/* FLOATING VIEW BASKET BAR (Visible on Menu tab when cart has items) */}
        {activeTab === 'menu' && cartItemCount > 0 && (
          <div className="fixed bottom-[72px] inset-x-0 z-30 pointer-events-none px-4 max-w-md mx-auto">
            <div
              onClick={openCartModal}
              style={{ backgroundColor: brand.primary, color: '#FFFFFF' }}
              className="pointer-events-auto w-full p-3 rounded-2xl shadow-xl flex items-center justify-between cursor-pointer active:scale-[0.98] transition-all"
            >
              <div className="flex items-center space-x-2.5">
                <span className="w-6 h-6 rounded-full bg-white/20 text-white font-bold text-xs flex items-center justify-center">
                  {cartItemCount}
                </span>
                <div>
                  <p className="text-xs font-bold leading-tight">
                    {lang === 'am' ? 'ቅርጫት እይ' : 'View Basket'}
                  </p>
                  <p className="text-[11px] text-white/80 font-medium">
                    {cartTotal.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-1.5 text-xs font-semibold bg-white/10 px-3 py-1.5 rounded-xl">
                <span>{lang === 'am' ? 'ትዕዛዝ ላክ' : 'Send Order'}</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        )}

        {/* Live Status Modal */}
        {showLiveStatusModal && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={() => setShowLiveStatusModal(false)} />
            <div 
              className="relative rounded-t-[32px] md:rounded-[32px] shadow-2xl max-h-[90vh] flex flex-col w-full md:max-w-lg mx-auto overflow-hidden"
              style={{ backgroundColor: brand.surface || '#FFFFFF' }}
            >
              <div className="flex justify-between items-center p-6 pb-2">
                <h3 className="text-base font-black text-[#1E1E1E]">{t('activeOrders')}</h3>
                <button onClick={() => setShowLiveStatusModal(false)} className="w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#1E1E1E] shadow-sm">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-0">
                <OrdersTab
                  t={t}
                  lang={lang}
                  restaurant={restaurant}
                  tableNumber={tableNumber}
                  orders={orders}
                  kitchenStatusMap={kitchenStatusMap}
                  switchTab={(tab) => { setShowLiveStatusModal(false); switchTab(tab); }}
                  handleCancelOrder={handleCancelOrder}
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TERRACOTTA CART SUMMARY DRAWER                                            */}
        {/* ========================================================================= */}
        {isCartOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs transition-opacity duration-200"
            onClick={() => setIsCartOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-t-[28px] border-t shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              style={{
                backgroundColor: brand.surface || '#FFFFFF',
                borderColor: brand.border || '#E5E7EB'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* 1. Header Drag Handle & Title */}
              <div className="pt-3 px-6 pb-4 border-b shrink-0 bg-white" style={{ borderColor: brand.border || '#E5E7EB' }}>
                <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div 
                      className="w-9 h-9 rounded-2xl flex items-center justify-center font-bold"
                      style={{
                        backgroundColor: brand.accent || `${brand.primary}15`,
                        color: brand.accent_text || brand.primary
                      }}
                    >
                      <ShoppingCart className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 leading-tight">
                        {lang === 'am' ? 'የትዕዛዝ ማጠቃለያ' : 'Order Summary'}
                      </h2>
                      <p className="text-[11px] text-slate-500 font-semibold">
                        Table {tableNumber || '1'} • {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 2. Scrollable Cart Items List & Notes */}
              <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-3 space-y-3">
                {cart.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">
                    <ShoppingCart className="w-10 h-10 mx-auto stroke-[1.5] mb-2 text-slate-300" />
                    <p className="text-xs font-bold">{lang === 'am' ? 'ትሪዎ ባዶ ነው' : 'Your tray is empty'}</p>
                  </div>
                ) : (
                  cart.map((rawItem) => {
                    const menuItem = getMenuItemById(rawItem.itemId);
                    const item = {
                      ...rawItem,
                      id: rawItem.key || rawItem.id || rawItem.itemId,
                      price: rawItem.price ?? rawItem.unitPrice ?? menuItem?.price ?? 0,
                      quantity: rawItem.quantity || 1,
                      name_am: rawItem.name_am || menuItem?.nameAm || rawItem.nameAm,
                      name_en: rawItem.name_en || menuItem?.nameEn || rawItem.nameEn,
                      name: rawItem.name || menuItem?.nameEn || menuItem?.nameAm,
                      image_url: rawItem.image_url || menuItem?.img || menuItem?.image_url,
                      notes: rawItem.notes || rawItem.options?.notes,
                    };

                    const itemTotal = Number(item.price || 0) * Number(item.quantity || 1);
                    const title = lang === 'am' && item.name_am ? item.name_am : (item.name_en || item.name || 'Dish');

                    return (
                      <div
                        key={item.id}
                        className="bg-[#FFFFFF] border rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                        style={{ borderColor: brand.border || '#E5E7EB' }}
                      >
                        {/* Circular Dish Image */}
                        <div 
                          className="w-14 h-14 rounded-full overflow-hidden shrink-0 border"
                          style={{
                            backgroundColor: brand.surface || '#F9FAFB',
                            borderColor: brand.border || '#E5E7EB'
                          }}
                        >
                          {item.image_url ? (
                            <img src={item.image_url} alt={title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-lg">🍽️</div>
                          )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-extrabold text-xs text-slate-900 truncate leading-tight">{title}</h4>
                          <span 
                            className="font-bold text-xs mt-0.5 block"
                            style={{ color: brand.primary }}
                          >
                            {itemTotal.toLocaleString()} {lang === 'am' ? 'ብር' : 'Br'}
                          </span>
                          {item.notes && (
                            <p className="text-[10px] text-amber-700 italic truncate mt-0.5">Note: {item.notes}</p>
                          )}
                        </div>

                        {/* Stepper Controls */}
                        <div 
                          className="flex items-center gap-2 rounded-xl px-2 py-1 shrink-0 border"
                          style={{
                            backgroundColor: brand.accent || `${brand.primary}10`,
                            borderColor: brand.border || '#E5E7EB'
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.id, -1)}
                            className="w-6 h-6 rounded-lg bg-white text-slate-700 font-bold flex items-center justify-center hover:bg-slate-50 transition-colors shadow-2xs border"
                            style={{ borderColor: brand.border || '#E5E7EB' }}
                          >
                            {item.quantity === 1 ? <Trash2 className="w-3 h-3 text-rose-500" /> : <Minus className="w-3 h-3" />}
                          </button>
                          <span className="font-black text-xs w-4 text-center" style={{ color: brand.text || '#1E1E1E' }}>
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.id, 1)}
                            className="w-6 h-6 rounded-lg text-white font-bold flex items-center justify-center transition-colors shadow-2xs"
                            style={{ backgroundColor: brand.primary }}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Kitchen Notes */}
                {cart.length > 0 && (
                  <div className="pt-2 pb-2">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5 flex items-center gap-1.5" style={{ color: brand.text || '#1E1E1E' }}>
                      <Edit3 className="w-3.5 h-3.5" style={{ color: brand.primary }} /> {t('specialInstructions')}
                    </label>
                    <input
                      type="text"
                      value={kitchenNotes}
                      onChange={(e) => setKitchenNotes?.(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl text-xs font-bold outline-none border transition-colors"
                      style={{
                        backgroundColor: brand.surface || '#FFFFFF',
                        borderColor: brand.border || '#E5E7EB',
                        color: brand.text || '#1E1E1E'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* 3. Footer */}
              <div className="p-5 bg-white border-t pb-8 sm:pb-5" style={{ borderColor: brand.border || '#E5E7EB' }}>
                {cartBilling.serviceCharge > 0 && (
                  <div className="flex justify-between items-center text-xs font-semibold text-gray-500 mb-1">
                    <span>{lang === 'am' ? `የአገልግሎት ክፍያ (${Math.round(cartBilling.serviceChargeRate * 100)}%)` : `Service Charge (${Math.round(cartBilling.serviceChargeRate * 100)}%)`}</span>
                    <span className="font-mono">+{cartBilling.serviceCharge.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
                  </div>
                )}
                {cartBilling.vat > 0 && (
                  <div className="flex justify-between items-center text-xs font-semibold text-gray-500 mb-1.5">
                    <span>{cartBilling.taxMode === 'inclusive' ? (lang === 'am' ? `ተ.እ.ታ (${Math.round(cartBilling.taxRate * 100)}% የተካተተ)` : `VAT (${Math.round(cartBilling.taxRate * 100)}% Included)`) : (lang === 'am' ? `ተ.እ.ታ (${Math.round(cartBilling.taxRate * 100)}%)` : `VAT (${Math.round(cartBilling.taxRate * 100)}%)`)}</span>
                    <span className="font-mono">{cartBilling.taxMode === 'inclusive' ? '' : '+'}{cartBilling.vat.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-sm mb-3">
                  <span className="font-bold text-gray-500 text-xs uppercase tracking-wider">{t('orderTotal')}</span>
                  <span className="font-mono font-black text-xl" style={{ color: brand.primary }}>
                    {cartTotal.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}
                  </span>
                </div>
                <button
                  onClick={confirmAndSendOrder}
                  disabled={isSubmittingOrder || cart.length === 0}
                  className="w-full text-white py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 transition-all cursor-pointer"
                  style={{ backgroundColor: brand.primary }}
                >
                  {isSubmittingOrder ? <><Loader2 className="w-4 h-4 animate-spin" /> {lang === 'am' ? 'በመላክ ላይ...' : 'Sending...'}</> : <><ChefHat className="w-4 h-4" /> {lang === 'am' ? 'ትዕዛዝ ላክ' : 'Send Order'}</>}
                </button>
                <button
                  onClick={closeCartModal}
                  className="w-full mt-2 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Food Detail Modal */}
        {foodDetail?.item && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={closeFoodDetailModal} />
            <div className="relative bg-white rounded-t-[32px] md:rounded-[32px] shadow-2xl flex flex-col max-h-[85vh] w-full md:max-w-lg mx-auto overflow-hidden animate-in slide-in-from-bottom duration-200">
              
              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 pb-2">
                <div className="flex items-start gap-4 mb-4">
                  {foodDetail.item.img && (
                    <div className="w-24 h-24 rounded-2xl overflow-hidden shrink-0 shadow-sm bg-gray-50 border border-gray-100">
                      <img src={foodDetail.item.img} className="w-full h-full object-cover" alt="" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-black text-gray-900 leading-tight truncate">
                      {lang === 'en' ? foodDetail.item.nameEn : foodDetail.item.nameAm}
                    </h2>
                    <p className="text-sm font-bold" style={{ color: brand.primary }}>
                      {lang === 'en' ? foodDetail.item.nameAm : foodDetail.item.nameEn}
                    </p>
                    {(foodDetail.item.description || foodDetail.item.description_am || foodDetail.item.desc) && (
                      <p className="text-xs text-gray-500 font-medium mt-1 line-clamp-3">
                        {lang === 'am'
                          ? (foodDetail.item.description_am || foodDetail.item.description || foodDetail.item.desc)
                          : (foodDetail.item.description || foodDetail.item.description_am || foodDetail.item.desc)}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="font-mono font-black text-xl" style={{ color: brand.primary }}>
                        {foodDetail.item.price.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}
                      </span>
                      <span className="text-[10px] font-bold text-gray-400 flex items-center gap-0.5">
                        <Clock className="w-3 h-3" /> {foodDetail.item.estimatedTime || 15} min
                      </span>
                    </div>
                  </div>
                  <button 
                    onClick={closeFoodDetailModal} 
                    className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Addons Section */}
                {foodDetail.item.addOns?.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-[11px] font-extrabold text-gray-900 uppercase mb-2 flex items-center gap-1.5">
                      <PlusCircle className="w-3.5 h-3.5" style={{ color: brand.primary }} /> {t('addOns')}
                    </label>
                    <div className="space-y-2">
                      {foodDetail.item.addOns.map((addOn) => {
                        const isSelected = (foodDetail.options?.addOns || []).includes(addOn.id);
                        return (
                          <button 
                            key={addOn.id} 
                            type="button"
                            onClick={() => toggleAddOn(addOn.id)} 
                            className="w-full flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer"
                            style={isSelected ? {
                              borderColor: brand.primary,
                              backgroundColor: brand.accent || `${brand.primary}10`
                            } : {
                              borderColor: brand.border || '#E5E7EB',
                              backgroundColor: '#FFFFFF'
                            }}
                          >
                            <span className="flex items-center gap-2">
                              <div 
                                className="w-5 h-5 rounded-md border-2 flex items-center justify-center"
                                style={isSelected ? {
                                  borderColor: brand.primary,
                                  backgroundColor: brand.primary
                                } : {
                                  borderColor: brand.border || '#D1D5DB'
                                }}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                              </div>
                              <span className="text-xs font-bold text-gray-900">{addOn.name}</span>
                            </span>
                            <span 
                              className="font-mono font-bold text-xs"
                              style={{ color: isSelected ? brand.primary : '#6B7280' }}
                            >
                              +{addOn.price.toFixed(2)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Special Instructions */}
                <div className="mb-4">
                  <label className="block text-[11px] font-extrabold text-gray-900 uppercase mb-2 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5" style={{ color: brand.primary }} /> {t('itemInstructions')}
                  </label>
                  <input
                    type="text"
                    placeholder={lang === 'am' ? 'ለምሳሌ፡ ሽንኩርት አይግባበት...' : 'E.g., No onions, extra chili...'}
                    value={foodDetail.options?.notes || ''}
                    onChange={(e) => setFoodDetail?.((prev) => ({ ...prev, options: { ...prev.options, notes: e.target.value } }))}
                    className="w-full bg-gray-50 border px-4 py-3 rounded-xl text-xs font-bold text-gray-900 outline-none"
                    style={{ borderColor: brand.border || '#E5E7EB' }}
                  />
                </div>

                {/* Quantity Stepper */}
                <div className="flex items-center justify-between py-3 border-t" style={{ borderColor: brand.border || '#E5E7EB' }}>
                  <span className="text-xs font-extrabold text-gray-500 uppercase">{t('quantity')}</span>
                  <div 
                    className="flex items-center gap-2 rounded-full p-1 border"
                    style={{
                      backgroundColor: brand.accent || `${brand.primary}10`,
                      borderColor: brand.border || '#E5E7EB'
                    }}
                  >
                    <button 
                      type="button"
                      onClick={() => updateFoodDetailQty?.(-1)} 
                      className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-xs active:scale-95 border cursor-pointer"
                      style={{
                        color: brand.text || '#1E1E1E',
                        borderColor: brand.border || '#E5E7EB'
                      }}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-black text-base w-8 text-center" style={{ color: brand.text || '#1E1E1E' }}>
                      {foodDetail.quantity}
                    </span>
                    <button 
                      type="button"
                      onClick={() => updateFoodDetailQty?.(1)} 
                      className="w-8 h-8 rounded-full text-white flex items-center justify-center shadow-xs active:scale-95 cursor-pointer"
                      style={{ backgroundColor: brand.primary }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer Add Button */}
              <div className="p-4 border-t bg-white" style={{ borderColor: brand.border || '#E5E7EB' }}>
                <button 
                  type="button"
                  onClick={addDetailedItemToCart} 
                  className="w-full text-white py-3.5 rounded-xl font-bold text-xs uppercase shadow-sm flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                  style={{ backgroundColor: brand.primary }}
                >
                  <PlusCircle className="w-4 h-4" /> 
                  {ctaLabel} · {(() => {
                    let price = foodDetail.item.price;
                    if (foodDetail.options?.addOns?.length > 0) {
                      foodDetail.options.addOns.forEach((addOnId) => {
                        const addOn = foodDetail.item.addOns?.find((a) => a.id === addOnId);
                        if (addOn) price += addOn.price;
                      });
                    }
                    return (price * foodDetail.quantity).toFixed(2);
                  })()} {lang === 'am' ? 'ብር' : 'Br'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Order Confirmation Overlay */}
        {showOrderConfirmation && selectedOrderForConfirm && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70">
            <div className="bg-white rounded-[32px] p-8 text-center shadow-2xl mx-4 max-w-sm w-full relative">
              <div className="w-20 h-20 rounded-full bg-emerald-50 mx-auto mb-4 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-500" />
              </div>
              <h2 className="text-xl font-black text-[#1E1E1E] mb-1">{t('orderSent')} ✓</h2>
              <p className="text-3xl font-mono font-black mb-3" style={{ color: brand.primary }}>{formatOrderRef(selectedOrderForConfirm.id || selectedOrderForConfirm.orderNumber)}</p>
              <p className="text-xs text-gray-500 font-medium mb-4">
                {t('estimatedTime')}: <span className="font-bold text-[#1E1E1E]">{selectedOrderForConfirm.estimatedTime} min</span>
              </p>
              <div className="flex gap-3">
                <button onClick={() => { closeOrderConfirmation?.(); setShowLiveStatusModal?.(true); }} className="flex-1 py-3 rounded-xl font-bold text-xs uppercase cursor-pointer" style={{ backgroundColor: `${brand.primary}15`, color: brand.primary }}>{t('trackOrder')}</button>
                <button onClick={() => { closeOrderConfirmation?.(); switchTab('menu'); }} className="flex-1 bg-[#1E1E1E] text-white py-3 rounded-xl font-bold text-xs uppercase cursor-pointer">{t('orderMore')}</button>
              </div>
            </div>
          </div>
        )}

        {/* Call Waiter Action Sheet */}
        {showCallWaiterModal && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={closeCallWaiterModal} />
            <div className="relative bg-white rounded-t-[32px] sm:rounded-[32px] p-6 shadow-2xl w-full sm:max-w-sm mx-auto animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:fade-in duration-200">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-[17px] font-black text-slate-900 tracking-tight">
                  {lang === 'am' ? 'ምን እንርዳዎት?' : 'How can we help?'}
                </h3>
                <button onClick={closeCallWaiterModal} className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'water', en: 'Water / Refill', am: 'ውሃ', icon: '💧' },
                  { id: 'bill', en: 'Bring Bill', am: 'ሂሳብ', icon: '🧾' },
                  { id: 'service', en: 'Call Waiter', am: 'አስተናጋጅ', icon: '🙋' },
                  { id: 'cleaning', en: 'Clean Table', am: 'ጠረጴዛ ማጽዳት', icon: '🧹' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => notifyWaiter?.(item.id)}
                    className="p-4 rounded-2xl border border-slate-100 bg-white hover:border-slate-300 hover:bg-slate-50 text-left transition-all active:scale-[0.98] flex flex-col items-start gap-2.5 shadow-xs cursor-pointer"
                  >
                    <span className="text-2xl leading-none">{item.icon}</span>
                    <span className="font-bold text-[13px] text-slate-900 leading-tight">
                      {lang === 'am' ? item.am : item.en}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Payment Verification Modal */}
        {showPaymentVerification && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 animate-in fade-in duration-200">
            <div className="bg-white rounded-[32px] p-8 text-center shadow-2xl mx-4 max-w-sm w-full relative animate-in zoom-in-95 duration-200">
              {paymentVerificationType === 'pending' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-orange-50 mx-auto mb-4 flex items-center justify-center border border-orange-100">
                    <Loader2 className="w-10 h-10 text-orange-500 animate-spin" />
                  </div>
                  <h3 className="text-lg font-black text-orange-700">
                    {lang === 'am' ? 'ክፍያ በመረጋገጥ ላይ ነው...' : (t('verifyingPayment') || 'Verifying Payment...')}
                  </h3>
                  <p className="text-xs text-gray-600 font-medium mt-2 leading-relaxed">
                    {lang === 'am' ? 'እባክዎ ገንዘብ ተቀባይ ክፍያዎን እስኪያረጋግጥ ይጠብቁ።' : 'Receipt submitted! Please wait while the cashier verifies your payment.'}
                  </p>
                </>
              )}

              {paymentVerificationType === 'success' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-emerald-50 mx-auto mb-4 flex items-center justify-center border border-emerald-100">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                  </div>
                  <h3 className="text-lg font-black text-emerald-700">{t('paymentConfirmed')}</h3>
                  <p className="text-xs text-gray-500 font-medium mt-1">{payment.reference}</p>
                  <button onClick={() => { closePaymentVerification?.(); openReceiptModal?.(); }} className="mt-4 text-white px-6 py-3 rounded-full text-xs font-semibold shadow-sm transition-all cursor-pointer" style={{ backgroundColor: brand.primary }}>
                    {t('viewReceipt')}
                  </button>
                </>
              )}

              {paymentVerificationType === 'rejected' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-rose-50 mx-auto mb-4 flex items-center justify-center border border-rose-100">
                    <AlertCircle className="w-10 h-10 text-rose-500" />
                  </div>
                  <h3 className="text-lg font-black text-rose-700">
                    {lang === 'am' ? 'ክፍያ ውድቅ ተደርጓል' : (t('paymentRejected') || 'Payment Rejected')}
                  </h3>
                  <p className="text-xs text-gray-600 font-medium mt-2 leading-relaxed">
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
                          const el = document.getElementById('payment-selection-section');
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }, 100);
                      }}
                      className="w-full bg-rose-600 hover:bg-rose-700 active:scale-95 text-white px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{lang === 'am' ? 'እንደገና ይክፈሉ' : 'Try Payment Again'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Receipt Modal */}
        {showReceiptModal && payment.status === 'paid' && (
          <div className="fixed inset-0 z-[55] flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={closeReceiptModal} />
            <div className="relative bg-white rounded-t-[32px] md:rounded-[32px] p-6 shadow-2xl w-full md:max-w-lg mx-auto max-h-[85vh] overflow-y-auto no-scrollbar">
              <div className="text-center pb-4 border-b mb-4" style={{ borderColor: brand.border || '#E5E7EB' }}>
                <h2 className="text-lg font-black uppercase tracking-tight text-[#1E1E1E]">{restaurant?.name}</h2>
                <p className="text-[10px] font-bold text-gray-500 mt-1 uppercase tracking-widest">{t('table')} {tableNumber}</p>
              </div>
              <div className="mb-4">
                {(() => {
                  const aggregatedMap = {};
                  const targetReceiptOrders = receiptOrders?.length > 0 ? receiptOrders : (lastSettledOrders?.length > 0 ? lastSettledOrders : []);
                  const itemsToRender = targetReceiptOrders.filter(o => 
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
                      <div key={idx} className="flex justify-between items-start text-xs py-1.5 border-b border-dashed" style={{ borderColor: brand.border || '#E5E7EB' }}>
                        <div>
                          <span className="font-mono font-bold text-gray-500">{oi.quantity}x</span>
                          <span className="font-extrabold text-[#1E1E1E] ml-1">{name}</span>
                        </div>
                        <span className="font-mono font-bold text-[#1E1E1E]">{oi.lineTotal.toFixed(2)} Br</span>
                      </div>
                    );
                  });
                })()}

                {(() => {
                  const targetReceiptOrders = receiptOrders?.length > 0 ? receiptOrders : (lastSettledOrders?.length > 0 ? lastSettledOrders : []);
                  const settledOrders = targetReceiptOrders.filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const uniqueSettled = Array.from(
                    new Map((settledOrders || []).map((o) => [o.id, o])).values()
                  );
                  const billing = calculateBatchTotals({
                    orders: uniqueSettled,
                    restaurant,
                    tipAmount: Number(payment?.tip || 0)
                  });

                  const dynamicTaxRate = Math.round(billing.taxRate * 100);
                  const dynamicServiceRate = Math.round(billing.serviceChargeRate * 100);

                  const taxLabel = lang === 'am' ? `ተ.እ.ታ (${dynamicTaxRate}%)` : `VAT (${dynamicTaxRate}%)`;
                  const serviceLabel = lang === 'am' ? `የአገልግሎት ክፍያ (${dynamicServiceRate}%)` : `Service Charge (${dynamicServiceRate}%)`;

                  return (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between text-xs font-bold text-gray-500">
                        <span>{t('subtotal')}</span><span className="font-mono">{billing.subtotal.toFixed(2)} Br</span>
                      </div>
                      {billing.vat > 0 && (
                        <div className="flex justify-between text-xs font-bold text-gray-500">
                          <span>{taxLabel}</span><span className="font-mono">{billing.vat.toFixed(2)} Br</span>
                        </div>
                      )}
                      {billing.serviceCharge > 0 && (
                        <div className="flex justify-between text-xs font-bold text-gray-500">
                          <span>{serviceLabel}</span><span className="font-mono">{billing.serviceCharge.toFixed(2)} Br</span>
                        </div>
                      )}
                      {billing.tip > 0 && (
                        <div className="flex justify-between text-xs font-bold text-gray-500">
                          <span>{lang === 'am' ? 'ጉርሻ' : 'Tip Amount'}</span><span className="font-mono">{billing.tip.toFixed(2)} Br</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-black pt-1 mt-1 border-t" style={{ borderColor: brand.border || '#E5E7EB' }}>
                        <span className="text-[#1E1E1E]">{lang === 'am' ? 'የተከፈለ ጠቅላላ ድምር' : 'Total Paid'}</span>
                        <span className="font-mono" style={{ color: brand.primary }}>{billing.grandTotal.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="bg-[#1E1E1E] rounded-2xl p-4 mt-2 text-center">
                <span className="text-white text-[10px] font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                {(() => {
                  const targetReceiptOrders = receiptOrders?.length > 0 ? receiptOrders : (lastSettledOrders?.length > 0 ? lastSettledOrders : []);
                  const settledOrders = targetReceiptOrders.filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const uniqueSettled = Array.from(
                    new Map((settledOrders || []).map((o) => [o.id, o])).values()
                  );
                  const billing = calculateBatchTotals({
                    orders: uniqueSettled,
                    restaurant,
                    tipAmount: Number(payment?.tip || 0)
                  });
                  return <p className="font-mono font-black text-2xl" style={{ color: brand.primary }}>{billing.grandTotal.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</p>;
                })()}
                {(() => {
                  const targetReceiptOrders = receiptOrders?.length > 0 ? receiptOrders : (lastSettledOrders?.length > 0 ? lastSettledOrders : []);
                  const settledOrders = targetReceiptOrders.filter(o => 
                    Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount || o.total) > 0
                  );
                  const method = settledOrders[0]?.payment_method || settledOrders[0]?.paymentMethod || payment?.method || 'Cash';
                  return <p className="text-[10px] text-gray-400 font-medium mt-1">{t('paymentMethod')}: {method.toUpperCase()}</p>;
                })()}
              </div>
              <div className="text-center mt-4">
                <button onClick={closeReceiptModal} className="text-white px-6 py-2.5 rounded-full text-xs font-extrabold transition-all cursor-pointer" style={{ backgroundColor: brand.primary }}>
                  {t('closeReceipt')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav 
          className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-lg border-t z-30 flex justify-center shadow-[0_-10px_30px_rgba(0,0,0,0.03)]"
          style={{ borderColor: brand.border || '#E5E7EB' }}
        >
          <div className="w-full max-w-md md:max-w-xl flex justify-around py-2.5">
            <button
              onClick={() => switchTab('menu')}
              className={`flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all cursor-pointer ${activeTab === 'menu' ? 'font-black shadow-2xs' : 'text-gray-400'}`}
              style={activeTab === 'menu' ? { color: brand.primary, backgroundColor: brand.accent || `${brand.primary}15` } : {}}
            >
              <LayoutGrid className="w-5 h-5" />
              <span className="text-[11px] font-bold">{t('menu')}</span>
            </button>
            <button
              onClick={() => switchTab('bill')}
              className={`relative flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all cursor-pointer ${activeTab === 'bill' ? 'font-black shadow-2xs' : 'text-gray-400'}`}
              style={activeTab === 'bill' ? { color: brand.primary, backgroundColor: brand.accent || `${brand.primary}15` } : {}}
            >
              <Receipt className="w-5 h-5" />
              {hasActiveOrder && <span className="absolute top-1 right-2 w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: brand.primary }} />}
              <span className="text-[11px] font-bold">{t('bill')}</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
};

// ============================================================
// MENU TAB COMPONENT
// ============================================================
const MenuTab = ({
  t,
  lang,
  setLang,
  restaurant,
  tableNumber,
  selectedCategory,
  setSelectedCategory,
  searchQuery,
  setSearchQuery,
  getFilteredMenuItems,
  openFoodDetailModal,
  decrementAnyCartLine,
  cart = [],
  categories = [],
  addToCart,
  openCallWaiterModal,
  dna = {},
  openCartModal,
  setIsCartOpen,
  brand: propBrand,
  showToast
}) => {
  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'forest_green';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES.find(t => t.id === 'forest_green') || CURATED_TEMPLATES[0];
  const brand = {
    ...defaultTemplate.colors,
    ...(restaurant?.brand_colors || {}),
    ...(propBrand || {})
  };
  const layoutStyle = restaurant?.menu_layout_style || 'row';

  const filteredItems = getFilteredMenuItems();
  const cartItemCount = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const handleOpenCart = openCartModal || (() => setIsCartOpen?.(true));

  const isThemeDescription = (text) => {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase().trim();
    return CURATED_TEMPLATES.some(
      (t) => (t.description && t.description.toLowerCase().trim() === lower) ||
             (t.tagline && t.tagline.toLowerCase().trim() === lower)
    ) || lower.includes('surfaces with') || lower.includes('tones') || lower.includes('highlights') || lower.includes('accents');
  };

  const customerSubtitle = (() => {
    if (restaurant?.description && !isThemeDescription(restaurant.description)) {
      return restaurant.description;
    }
    if (restaurant?.address && !isThemeDescription(restaurant.address)) {
      return restaurant.address;
    }
    if (restaurant?.tagline && !isThemeDescription(restaurant.tagline)) {
      return restaurant.tagline;
    }
    return null;
  })();

  const [showCallModal, setShowCallModal] = useState(false);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [waiterCalledSuccess, setWaiterCalledSuccess] = useState(false);

  const handleBellClick = () => {
    if (waiterCalledSuccess) return;
    setShowCallModal(true);
  };

  const handleSelectCallReason = async (reasonKey, reasonLabel) => {
    if (!restaurant?.id) return;

    try {
      setIsCallingWaiter(true);
      setShowCallModal(false);

      const { error } = await supabase
        .from('table_calls')
        .insert({
          restaurant_id: restaurant.id,
          table_number: String(tableNumber || '1'),
          call_type: reasonKey,
          status: 'pending',
          created_at: new Date().toISOString()
        });

      if (error) throw error;

      setWaiterCalledSuccess(true);
      showToast?.(
        lang === 'am' ? `አስተናጋጅ ተጠርቷል: ${reasonLabel.am}` : `Server alerted: ${reasonLabel.en}`,
        'success'
      );

      setTimeout(() => {
        setWaiterCalledSuccess(false);
      }, 30000);

    } catch (err) {
      console.error('Call waiter error:', err);
      alert('Failed to alert server.');
    } finally {
      setIsCallingWaiter(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full">
      {/* 1. STICKY HEADER */}
      <header 
        className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 pt-3.5 pb-2.5 flex items-center justify-between border-b -mx-4 -mt-4 mb-3"
        style={{ borderColor: brand.border || '#E5E7EB' }}
      >
        {/* Brand Identity */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gray-50 border overflow-hidden flex items-center justify-center shrink-0" style={{ borderColor: brand.border || '#E5E7EB' }}>
            {restaurant?.logo_url ? (
              <img src={restaurant.logo_url} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <span className="font-black text-sm" style={{ color: brand.primary }}>
                {restaurant?.name?.charAt(0).toUpperCase() || 'R'}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5">
              <h1 className="text-[17px] font-extrabold tracking-tight text-gray-950 leading-tight truncate">
                {restaurant?.name || 'Addis Bites'}
              </h1>
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 border"
                style={{ 
                  backgroundColor: brand.accent || `${brand.primary}10`, 
                  color: brand.accent_text || brand.primary,
                  borderColor: brand.border || '#E5E7EB'
                }}
              >
                Table {tableNumber || '01'}
              </span>
            </div>
            {customerSubtitle && (
              <p className="text-[11px] font-medium text-gray-400 -mt-0.5 tracking-tight truncate">
                {customerSubtitle}
              </p>
            )}
          </div>
        </div>

        {/* Top Right Actions */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={handleBellClick}
            disabled={waiterCalledSuccess}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${waiterCalledSuccess
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-800'
              }`}
            title="Call Staff"
          >
            {waiterCalledSuccess ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenCart}
            className="relative p-2 text-gray-800 rounded-full active:scale-90 transition-transform cursor-pointer"
            aria-label="View Cart"
          >
            <svg className="w-6 h-6 stroke-[2.2] stroke-current fill-none" viewBox="0 0 24 24">
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
            {cartItemCount > 0 && (
              <span
                className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 text-white font-bold text-[10.5px] rounded-full flex items-center justify-center shadow-xs"
                style={{ backgroundColor: brand.primary }}
              >
                {cartItemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="flex items-center bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-full px-2.5 py-1 text-xs font-bold text-gray-800 transition-colors active:scale-95 cursor-pointer"
          >
            <span className={lang === 'en' ? 'font-black' : 'text-gray-400 font-semibold'} style={lang === 'en' ? { color: brand.primary } : {}}>EN</span>
            <span className="mx-1 text-gray-300 font-normal">|</span>
            <span className={lang === 'am' ? 'font-black' : 'text-gray-400 font-semibold'} style={lang === 'am' ? { color: brand.primary } : {}}>አማ</span>
          </button>
        </div>
      </header>

      {/* 2. CATEGORY SELECTOR PILLS */}
      <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-2 pb-3 -mx-4 px-4">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className="px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-all active:scale-95 shadow-xs border cursor-pointer"
          style={(selectedCategory === 'All' || selectedCategory === 'all') 
            ? { backgroundColor: brand.primary, color: '#FFFFFF', borderColor: brand.primary } 
            : { backgroundColor: brand.accent || `${brand.primary}10`, color: brand.text || '#1E1E1E', borderColor: brand.border || '#E5E7EB' }}
        >
          {lang === 'am' ? 'ሁሉም' : 'All'}
        </button>

        {categories.filter(cat => cat.id !== 'all' && cat.id !== 'All').map((cat) => {
          const catName = lang === 'am' && (cat.name_am || cat.labelAm) ? (cat.name_am || cat.labelAm) : (cat.name || cat.labelEn || cat.name_en);
          const isSelected = selectedCategory === cat.id || selectedCategory === cat.name;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className="px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-all active:scale-95 shadow-xs border cursor-pointer"
              style={isSelected 
                ? { backgroundColor: brand.primary, color: '#FFFFFF', borderColor: brand.primary } 
                : { backgroundColor: brand.accent || `${brand.primary}10`, color: brand.text || '#1E1E1E', borderColor: brand.border || '#E5E7EB' }}
            >
              {catName}
            </button>
          );
        })}
      </div>

      {/* 3. DISH ITEMS CONTAINER */}
      <div className="pb-36">
        {filteredItems.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-xs">
            {lang === 'am' ? 'በዚህ ክፍል ውስጥ ምንም ምግብ አልተገኘም።' : 'No dishes available in this section.'}
          </div>
        ) : (
          <div className={layoutStyle === 'grid' ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-3"}>
            {filteredItems.map((item) => {
              const cartItem = cart.find(c => c.id === item.id || c.itemId === item.id);

              const updateQuantity = (itemId, delta) => {
                if (delta > 0) {
                  addToCart(item);
                } else {
                  decrementAnyCartLine(itemId);
                }
              };

              if (layoutStyle === 'grid') {
                return (
                  <div 
                    key={item.id}
                    onClick={() => openFoodDetailModal(item.id)}
                    className="bg-white rounded-2xl shadow-xs overflow-hidden flex flex-col justify-between cursor-pointer border"
                    style={{ borderColor: brand.border || '#E5E7EB' }}
                  >
                    <div className="relative w-full aspect-square bg-gray-50 overflow-hidden">
                      <img 
                        src={item.image_url || '/placeholder-dish.png'} 
                        alt={item.name} 
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    <div className="p-2.5 flex flex-col justify-between flex-1">
                      <div>
                        <h3 className="font-bold text-gray-900 text-xs sm:text-sm line-clamp-1 leading-tight">
                          {lang === 'am' ? (item.name_am || item.name) : (item.name || item.name_am)}
                        </h3>
                        {(item.description || item.description_am) && (
                          <p className="text-[10px] text-gray-500 line-clamp-1 mt-0.5 leading-snug">
                            {lang === 'am' ? (item.description_am || item.description) : (item.description || item.description_am)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 mt-auto">
                        <span className="text-xs sm:text-sm font-black text-gray-900">
                          {item.price} <span className="text-[10px] font-normal text-gray-500">Br</span>
                        </span>

                        {cartItem ? (
                          <div 
                            className="inline-flex items-center gap-1 rounded-lg p-0.5 border"
                            style={{
                              backgroundColor: brand.accent || `${brand.primary}10`,
                              borderColor: brand.border || '#E5E7EB'
                            }}
                          >
                            <button 
                              type="button"
                              onClick={(e) => { e.stopPropagation(); updateQuantity(item.id, -1); }}
                              className="w-5 h-5 rounded bg-white flex items-center justify-center font-bold text-xs shadow-xs border cursor-pointer"
                              style={{
                                color: brand.text || '#1E1E1E',
                                borderColor: brand.border || '#E5E7EB'
                              }}
                            >
                              -
                            </button>
                            <span 
                              className="text-[11px] font-black px-1"
                              style={{ color: brand.text || '#1E1E1E' }}
                            >
                              {cartItem.quantity}
                            </span>
                            <button 
                              type="button"
                              onClick={(e) => { e.stopPropagation(); updateQuantity(item.id, 1); }}
                              className="w-5 h-5 rounded text-white flex items-center justify-center font-bold text-xs shadow-xs cursor-pointer"
                              style={{ backgroundColor: brand.primary }}
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); addToCart(item); }}
                            className="w-7 h-7 rounded-lg text-white font-bold flex items-center justify-center text-sm shadow-xs transition-transform active:scale-95 cursor-pointer"
                            style={{ backgroundColor: brand.primary }}
                          >
                            +
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div 
                  key={item.id}
                  onClick={() => openFoodDetailModal(item.id)}
                  className="bg-white rounded-2xl shadow-sm overflow-hidden flex items-stretch h-36 w-full cursor-pointer border"
                  style={{ borderColor: brand.border || '#E5E7EB' }}
                >
                  <div className="w-[38%] shrink-0 h-full relative bg-gray-50 overflow-hidden">
                    <img 
                      src={item.image_url || '/placeholder-dish.png'} 
                      alt={item.name} 
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>

                  <div className="flex-1 min-w-0 p-3 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm leading-tight truncate">
                        {lang === 'am' ? (item.name_am || item.name) : (item.name || item.name_am)}
                      </h3>
                      
                      {(item.description || item.description_am) && (
                        <p className="text-[11px] text-gray-500 line-clamp-2 mt-1 leading-snug">
                          {lang === 'am' ? (item.description_am || item.description) : (item.description || item.description_am)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="text-sm font-black text-gray-900">
                        {item.price} <span className="text-[11px] font-normal text-gray-500">Br</span>
                      </div>

                      {cartItem ? (
                        <div 
                          className="inline-flex items-center gap-2 rounded-xl px-2 py-1 border"
                          style={{
                            backgroundColor: brand.accent || `${brand.primary}10`,
                            borderColor: brand.border || '#E5E7EB'
                          }}
                        >
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); updateQuantity(item.id, -1); }}
                            className="w-6 h-6 rounded-lg bg-white flex items-center justify-center font-bold text-xs shadow-xs active:scale-95 border cursor-pointer"
                            style={{
                              color: brand.text || '#1E1E1E',
                              borderColor: brand.border || '#E5E7EB'
                            }}
                          >
                            -
                          </button>
                          <span 
                            className="text-xs font-black min-w-3 text-center"
                            style={{ color: brand.text || '#1E1E1E' }}
                          >
                            {cartItem.quantity}
                          </span>
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); updateQuantity(item.id, 1); }}
                            className="w-6 h-6 rounded-lg text-white flex items-center justify-center font-bold text-xs shadow-xs active:scale-95 cursor-pointer"
                            style={{ backgroundColor: brand.primary }}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button 
                          type="button"
                          onClick={(e) => { e.stopPropagation(); addToCart(item); }}
                          className="px-3.5 py-1.5 text-white text-xs font-bold rounded-xl shadow-xs active:scale-95 transition-all cursor-pointer"
                          style={{ backgroundColor: brand.primary }}
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Options Bottom Sheet */}
      {showCallModal && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {lang === 'am' ? 'ምን እንርዳዎት?' : 'How can we help?'}
                </h3>
                <p className="text-xs text-gray-500">
                  {lang === 'am' ? `ጠረጴዛ ${tableNumber || 1}` : `Table ${tableNumber || 1}`}
                </p>
              </div>
              <button
                onClick={() => setShowCallModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              {[
                { key: 'service', icon: '🙋', en: 'Call Waiter', am: 'አስተናጋጅ' },
                { key: 'water', icon: '💧', en: 'Water Refill', am: 'ውሃ' },
                { key: 'bill', icon: '🧾', en: 'Bring Bill', am: 'ሂሳብ' },
                { key: 'cleaning', icon: '🧹', en: 'Clean Table', am: 'ማጽዳት' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectCallReason(item.key, { en: item.en, am: item.am })}
                  className="flex flex-col items-center justify-center p-4 rounded-xl border border-gray-200 hover:border-emerald-600 hover:bg-emerald-50/50 transition-all active:scale-95 text-center group cursor-pointer"
                >
                  <span className="text-2xl mb-1.5">{item.icon}</span>
                  <span className="text-xs font-bold text-gray-800 group-hover:text-emerald-900">
                    {lang === 'am' ? item.am : item.en}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// ORDERS TAB COMPONENT
// ============================================================
const OrdersTab = ({ t, lang, restaurant, tableNumber, orders, kitchenStatusMap, switchTab, handleCancelOrder }) => {
  const uniqueOrders = Array.from(
    new Map((orders || []).filter(Boolean).map((o) => [o.id, o])).values()
  );
  return (
    <div className="max-w-md mx-auto px-4 pb-8 space-y-4 w-full">
      {uniqueOrders.length === 0 ? (
        <div className="text-center py-10 bg-white rounded-[28px] border border-[#E8DCD2] shadow-sm">
          <ChefHat className="w-12 h-12 text-gray-300 mx-auto mb-2" />
          <p className="text-xs font-bold text-gray-500">{t('noActiveOrders')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {uniqueOrders.map(order => (
            <OrderCard key={order.id} order={order} kitchenStatusMap={kitchenStatusMap} lang={lang} handleCancelOrder={handleCancelOrder} restaurant={restaurant} />
          ))}
        </div>
      )}
    </div>
  );
};

const OrderCard = ({ order, kitchenStatusMap, lang, handleCancelOrder, restaurant }) => {
  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'forest_green';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES.find(t => t.id === 'forest_green') || CURATED_TEMPLATES[0];
  const primaryColor = restaurant?.brand_colors?.primary || defaultTemplate.colors.primary || '#144734';
  const statusLabels = {
    en: ['Received', 'In Prep', 'Ready', 'Served'],
    am: ['ተቀብሏል', 'በመዘጋጀት ላይ', 'ዝግጁ', 'ቀርቧል']
  };

  const currentStatusIndex = kitchenStatusMap[order.id] ?? order.status ?? 0;
  const activeStep = Math.min(Math.max(currentStatusIndex, 0), 3);

  const time = new Date(order.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const safeItems = Array.isArray(order.items) ? order.items : [];
  const itemCount = safeItems.reduce((sum, i) => sum + Number(i.quantity ?? i.qty ?? 1), 0);
  const totalAmount = Number(order.total_amount ?? order.total ?? 0).toFixed(2);
  const estimatedTime = order.estimatedTime ?? 15;

  return (
    <div className="bg-white rounded-[28px] border border-[#E8DCD2] shadow-sm p-4 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-extrabold text-base text-[#1A1A1A]">{formatOrderRef(order.id || order.orderNumber)}</span>
            <span className="bg-blue-50 text-blue-600 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
              {statusLabels[lang]?.[activeStep] || statusLabels.en[activeStep]}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 font-medium">
            {time} • {itemCount} {lang === 'am' ? 'እቃዎች' : 'items'} • {totalAmount} {lang === 'am' ? 'ብር' : 'Br'}
          </p>
        </div>
        <div className="text-right flex flex-col items-end gap-1">
          <div>
            <p className="text-[10px] text-gray-400 font-bold uppercase">Estimated Time</p>
            <p className="font-extrabold text-sm" style={{ color: primaryColor }}>{estimatedTime} min</p>
          </div>
          {currentStatusIndex === 0 && handleCancelOrder && order.payment_status !== 'pending_verification' && order.payment_status !== 'paid' && order.paymentStatus !== 'pending_verification' && order.paymentStatus !== 'paid' ? (
            <button onClick={() => handleCancelOrder(order.id)} className="mt-2 text-[11px] font-bold text-red-600 border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl transition-all cursor-pointer">Cancel Order</button>
          ) : (
            <p className="mt-2 text-[9px] text-gray-400 max-w-[100px] leading-tight font-medium text-right">Cooking in progress — contact your waiter to modify</p>
          )}
        </div>
      </div>

      <div className="border-t border-gray-100 my-1"></div>

      <div className="relative flex justify-between items-center px-4 py-2">
        <div className="absolute left-8 right-8 top-1/2 -translate-y-2 h-[2px] bg-gray-200 z-0">
          <div className="h-full transition-all duration-300" style={{ width: `${(activeStep / 3) * 100}%`, backgroundColor: primaryColor }} />
        </div>
        {[0, 1, 2, 3].map((stepIndex) => {
          const isCompleted = activeStep >= stepIndex;
          return (
            <div key={stepIndex} className="flex flex-col items-center z-10 w-16">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm z-10 ${!isCompleted ? 'bg-white border border-gray-300 text-gray-400' : 'text-white'}`}
                style={isCompleted ? { backgroundColor: primaryColor } : {}}
              >
                {stepIndex + 1}
              </div>
              <span
                className={`text-[9px] font-bold mt-1 text-center truncate w-full ${!isCompleted ? 'text-gray-400' : ''}`}
                style={isCompleted ? { color: primaryColor } : {}}
              >
                {statusLabels[lang]?.[stepIndex] || statusLabels.en[stepIndex]}
              </span>
            </div>
          );
        })}
      </div>

      <div className="space-y-2 mt-2">
        {safeItems.map((oi, idx) => {
          const qty = oi.quantity ?? oi.qty ?? 1;
          const name = oi.name ?? (lang === 'en' ? oi.nameEn : oi.nameAm) ?? 'Item';
          const lineTotal = Number(oi.lineTotal ?? (Number(oi.price || 0) * qty) ?? 0).toFixed(2);
          return (
            <div key={oi.id || oi.itemId || idx} className="flex items-center gap-3">
              {oi.img && (
                <div className="w-10 h-10 rounded-xl object-cover bg-gray-100 shrink-0 overflow-hidden">
                  <img src={oi.img} alt="" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="font-bold text-xs text-[#1A1A1A] flex-1 truncate">
                {name}
              </div>
              <div className="text-xs font-semibold text-gray-600">
                {qty}x • {lineTotal}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================
// BILL TAB COMPONENT
// ============================================================
const BillTab = ({
  brand,
  t,
  lang,
  setLang,
  restaurant,
  tableNumber,
  orders,
  kitchenStatusMap,
  payment,
  setPayment,
  selectPayment,
  handlePayAndCallWaiter,
  isSubmittingPayment,
  waiterPaymentNotified,
  openReceiptModal,
  setBillTip,
  getTotalDue,
  paymentMethods,
  handleCancelOrder,
  showToast,
  handleClearPaymentRejection
}) => {
  const [receiptFile, setReceiptFile] = useState(null);
  const [digitalTxRef, setDigitalTxRef] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isSubmittedSuccess, setIsSubmittedSuccess] = useState(false);
  const [showCustomTipInput, setShowCustomTipInput] = useState(false);
  const [customTipValue, setCustomTipValue] = useState('');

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

      const updatePayload = {
        payment_status: 'pending_verification',
        payment_method: selectedMethod,
        payment_reference: digitalTxRef.trim() || null,
        receipt_url: publicUrl,
        tip_amount: tipAmount,
        tip: tipAmount,
        updated_at: new Date().toISOString()
      };

      if (validOrders.length > 0) {
        const firstOrder = validOrders[0];
        const restOrders = validOrders.slice(1);
        const firstSub = Number(firstOrder.subtotal || 0);
        const firstServ = Number(firstOrder.service_charge || firstOrder.serviceCharge || 0);
        const firstTax = Number(firstOrder.tax_amount || firstOrder.tax || 0);
        const prevTip = Number(firstOrder.tip_amount ?? firstOrder.tip ?? 0);
        const rawTot = Number(firstOrder.total_amount || firstOrder.total || 0);
        const firstBase = (firstSub + firstServ + firstTax) > 0 ? (firstSub + firstServ + firstTax) : (rawTot > prevTip ? rawTot - prevTip : rawTot);

        const { error: updateErr } = await supabase
          .from('orders')
          .update({
            ...updatePayload,
            total_amount: firstBase + tipAmount,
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
          .update(updatePayload)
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
      console.error('Failed to submit receipt:', err);
      showToast?.(err.message || (lang === 'am' ? 'ክፍያ መላክ አልተቻለም' : 'Failed to submit payment'), 'error');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'forest_green';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES.find(t => t.id === 'forest_green') || CURATED_TEMPLATES[0];
  const brandColors = {
    ...defaultTemplate.colors,
    ...(restaurant?.brand_colors || {}),
    ...(brand || {}),
  };
  const primaryColor = brandColors.primary;

  if (!orders || orders.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 pt-4 pb-36 space-y-4 w-full">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: primaryColor }}
            >
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-black text-sm text-slate-900 leading-tight">{restaurant?.name || 'Restaurant'}</h1>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{lang === 'am' ? 'ዲጂታል ደረሰኝ' : 'Digital Guest Check'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer"
            >
              {lang === 'en' ? 'አማ' : 'EN'}
            </button>
            <div
              className="px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 border"
              style={{
                backgroundColor: `${primaryColor}12`,
                color: primaryColor,
                borderColor: `${primaryColor}30`
              }}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{tableNumber}</span>
            </div>
          </div>
        </div>

        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-6">
          <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="font-extrabold text-base text-slate-900 mb-1">{t('noBillsYet')}</h3>
          <p className="text-xs text-slate-500 font-medium">{t('noBillsDesc')}</p>
        </div>
      </div>
    );
  }

  const uniqueActiveOrders = Array.from(
    new Map((orders || []).filter(Boolean).map((o) => [o.id, o])).values()
  );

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
  const tipSuggestions = (billing.basePayable >= 1000) ? [50, 100, 200] : [20, 50, 100];

  const aggregatedItemsMap = {};
  uniqueActiveOrders.forEach(order => {
    (Array.isArray(order.items) ? order.items : []).forEach(item => {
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

  return (
    <div 
      className="w-full min-h-screen animate-in fade-in duration-200 pb-[160px]"
      style={{ backgroundColor: brandColors.surface || '#F9FAFB' }}
    >
      {/* Header */}
      <div
        className="w-full px-4 pt-6 pb-8 shadow-sm"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="flex justify-between items-center max-w-md mx-auto">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="font-bold text-lg text-white leading-tight">
                {lang === 'am' ? 'የክፍያ ማጠቃለያ' : 'Bill & Payment'}
              </h1>
              <p className="text-[11px] text-white/70 font-medium">
                {lang === 'am' ? 'ትዕዛዝዎን ይገምግሙ እና ክፍያዎን ያጠናቅቁ' : 'Review your order and complete payment'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1.5 bg-white/10 text-white border border-white/20">
              <Users className="w-3.5 h-3.5" />
              <span>{t('table')} {tableNumber}</span>
              <span className="opacity-50 ml-1">|</span>
              <span className="font-mono">{aggregatedItems.length} items</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 -mt-4 space-y-4 w-full relative z-10">
        {/* Rejection Alert Banner if Payment Rejected */}
        {isPaymentRejected && (
          <div className="bg-red-50 rounded-3xl p-6 shadow-sm border border-red-200 flex flex-col items-center text-center my-4 animate-in fade-in duration-200">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center text-red-600 mb-3 shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-red-700">
              {lang === 'am' ? 'ክፍያ በካሸር ውድቅ ተደርጓል' : 'Payment Rejected by Cashier'}
            </h3>
            <p className="text-xs text-red-600/90 mt-1.5 max-w-[280px] leading-relaxed font-medium">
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
                const el = document.getElementById('payment-selection-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="mt-4 bg-red-600 hover:bg-red-700 active:scale-95 text-white px-6 py-3 rounded-full text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{lang === 'am' ? 'እንደገና ይክፈሉ' : 'Try Payment Again'}</span>
            </button>
          </div>
        )}

        {/* Instant Success Banner if Waiter Notified */}
        {waiterPaymentNotified && (
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-100 flex flex-col items-center text-center my-4 animate-in fade-in duration-200">
            <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mb-3 shadow-xs">
              <CheckCircle2 className="w-6 h-6"/>
            </div>
            <h3 className="text-base font-black text-gray-900">
              {lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Waiter has been notified!'}
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-[240px] leading-relaxed">
              {lang === 'am'
                ? 'እባክዎ የማረጋገጫ ስክሪንዎን ለአስተናጋጁ ያሳዩ ወይም ጥሬ ገንዘብ ይስጡ።'
                : 'Please show your confirmation screen or hand cash to your server.'}
            </p>
          </div>
        )}

        {/* Success Banner if Cash Handed or Digital Receipt Submitted */}
        {isPendingVerification && (
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-100 flex flex-col items-center text-center my-4 animate-in fade-in duration-200">
            <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mb-3 shadow-xs">
              <CheckCircle2 className="w-6 h-6"/>
            </div>
            <h3 className="text-base font-black text-gray-900">
              {isCashPayment
                ? (lang === 'am' ? 'ጥሬ ገንዘብ ለአስተናጋጅ ተሰጥቷል' : 'Cash Handed to Waiter')
                : (lang === 'am' ? 'ደረሰኝ ገብቷል! ካሸሩ ክፍያዎን እያረጋገጠ ነው...' : 'Receipt Submitted! Cashier is verifying your payment...')}
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-[280px] leading-relaxed">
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

        {/* 1. RECEIPT / BILL BREAKDOWN CARD */}
        <div 
          className="bg-white rounded-t-[32px] sm:rounded-2xl border p-5 shadow-sm space-y-4"
          style={{ borderColor: brandColors.border || '#E5E7EB' }}
        >
          <div className="flex justify-between items-center pb-3 border-b" style={{ borderColor: brandColors.border || '#E5E7EB' }}>
            <div>
              <h3 className="font-bold text-sm text-slate-900">{restaurant?.name || 'Guest Check'}</h3>
              <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                {lang === 'am' ? 'ክፍለ ጊዜ የተጀመረበት:' : 'Started'} {new Date(orders[orders.length - 1]?.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <div
              className="px-3 py-1 rounded-full text-[10px] font-bold border"
              style={{
                backgroundColor: `${primaryColor}10`,
                color: primaryColor,
                borderColor: `${primaryColor}25`
              }}
            >
              {t('table')} {tableNumber}
            </div>
          </div>

          <div className="space-y-3 py-1">
            {aggregatedItems.map((item, idx) => (
              <div key={idx} className="flex items-start justify-between text-xs font-semibold text-slate-800 py-0.5">
                <div className="flex items-start gap-3 truncate pr-2">
                  <span className="font-bold text-slate-900 bg-slate-50 w-6 h-6 flex items-center justify-center rounded-md text-[11px] shrink-0">{item.quantity}x</span>
                  <span className="truncate leading-tight mt-1">
                    {lang === 'am' ? (item.name_am || item.nameAm || item.name) : (item.name_en || item.nameEn || item.name)}
                  </span>
                </div>
                <span className="font-bold font-mono text-slate-900 shrink-0 mt-1">
                  {item.lineTotal.toFixed(2)} <span className="text-[10px] text-slate-400 font-medium">{lang === 'am' ? 'ብር' : 'Br'}</span>
                </span>
              </div>
            ))}
          </div>

          {!isPendingVerification && uniqueActiveOrders.filter(o => 
            o.status === 0 && 
            o.payment_status !== 'pending_verification' && 
            o.payment_status !== 'paid' && 
            o.paymentStatus !== 'pending_verification' && 
            o.paymentStatus !== 'paid'
          ).length > 0 && handleCancelOrder && (
            <div className="pt-2 pb-1 space-y-1.5 border-t border-gray-100">
              {uniqueActiveOrders
                .filter(o => 
                  o.status === 0 && 
                  o.payment_status !== 'pending_verification' && 
                  o.payment_status !== 'paid' && 
                  o.paymentStatus !== 'pending_verification' && 
                  o.paymentStatus !== 'paid'
                )
                .map(order => (
                  <div key={order.id} className="flex justify-between items-center">
                    <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                      Order {formatOrderRef(order.id || order.orderNumber)} (Pending)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(order.id)}
                      className="text-[10px] text-slate-400 hover:text-red-600 underline font-semibold transition-colors cursor-pointer"
                    >
                      Cancel round
                    </button>
                  </div>
                ))}
            </div>
          )}

          <div className="border-t border-dashed border-slate-300 pt-4 space-y-2.5">
            <div className="flex justify-between text-xs font-medium text-slate-500">
              <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
              <span className="font-mono font-medium text-slate-800">{subtotal.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
            </div>

            {tax > 0 && (
              <div className="flex justify-between text-xs font-medium text-slate-500 py-0.5">
                <span>{billing.taxMode === 'inclusive' ? (lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}% የተካተተ)` : `VAT (${rawTaxRate}% Included)`) : (lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}%)` : `VAT (${rawTaxRate}%)`)}</span>
                <span className="font-mono font-medium text-slate-800">{billing.taxMode === 'inclusive' ? '' : '+'}{tax.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
              </div>
            )}

            {serviceCharge > 0 && (
              <div className="flex justify-between text-xs font-medium text-slate-500">
                <span>{lang === 'am' ? `የአገልግሎት ክፍያ (${rawServiceRate}%)` : `Service Charge (${rawServiceRate}%)`}</span>
                <span className="font-mono font-medium text-slate-800">+{serviceCharge.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
              </div>
            )}

            {tip > 0 && (
              <div className="flex justify-between text-xs font-medium text-slate-500">
                <span>{lang === 'am' ? 'ጉርሻ' : 'Tip'}</span>
                <span className="font-mono font-medium text-slate-800">+{tip.toFixed(2)} {lang === 'am' ? 'ብር' : 'Br'}</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-3 border-t border-gray-100">
              <span className="font-bold text-sm text-slate-900">{lang === 'am' ? 'ጠቅላላ ዕዳ' : 'Total Due'}</span>
              <span className="font-black text-2xl tracking-tight" style={{ color: primaryColor }}>
                {totalDue.toFixed(2)} <span className="text-xs font-bold text-slate-500">{lang === 'am' ? 'ብር' : 'Br'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* 2. OPTIONAL TIPPING & PAYMENT METHODS — only when waiter is NOT yet notified, payment NOT pending, and payment NOT rejected */}
        {!waiterPaymentNotified && !isPendingVerification && !isPaymentRejected && (
          <>
            {/* 2. OPTIONAL TIPPING SECTION */}
            <div 
              className="bg-white rounded-2xl border p-4 shadow-sm space-y-3"
              style={{ borderColor: brandColors.border || '#E5E7EB' }}
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4" style={{ color: primaryColor }} />
                  <span className="font-bold text-xs text-slate-900">
                    {lang === 'am' ? 'ጉርሻ ይጨምሩ' : 'Add Tip'}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-medium bg-slate-50 px-2 py-0.5 rounded-full">{lang === 'am' ? 'አማራጭ' : 'Optional'}</span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {tipSuggestions.map(amount => {
                  const isSelected = payment.tip === amount && !showCustomTipInput;
                  return (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => {
                        setShowCustomTipInput(false);
                        setCustomTipValue('');
                        setBillTip?.(amount);
                      }}
                      className="font-bold rounded-xl py-2 text-[11px] transition-all border active:scale-95 cursor-pointer"
                      style={isSelected ? {
                        backgroundColor: primaryColor,
                        color: '#FFFFFF',
                        borderColor: primaryColor
                      } : {
                        backgroundColor: '#F8FAFC',
                        color: '#334155',
                        borderColor: '#E2E8F0'
                      }}
                    >
                      +{amount}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomTipInput(false);
                    setCustomTipValue('');
                    setBillTip?.(0);
                  }}
                  className="font-bold rounded-xl py-2 text-[11px] transition-all border active:scale-95 cursor-pointer"
                  style={((!payment.tip || payment.tip === 0) && !showCustomTipInput) ? {
                    backgroundColor: primaryColor,
                    color: '#FFFFFF',
                    borderColor: primaryColor
                  } : {
                    backgroundColor: '#F8FAFC',
                    color: '#334155',
                    borderColor: '#E2E8F0'
                  }}
                >
                  {lang === 'am' ? 'ጉርሻ የለም' : 'No Tip'}
                </button>
              </div>

              {/* Custom Tip Input */}
              <div className="pt-1">
                {!showCustomTipInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomTipInput(true);
                      setCustomTipValue(payment.tip && !tipSuggestions.includes(payment.tip) ? String(payment.tip) : '');
                    }}
                    className="w-full text-center py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    {lang === 'am' ? '+ የተለየ የጉርሻ መጠን አስገባ' : '+ Custom Tip Amount'}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder={lang === 'am' ? 'የጉርሻ መጠን በብር...' : 'Tip amount in Birr...'}
                        value={customTipValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomTipValue(val);
                          const parsed = parseFloat(val);
                          setBillTip?.(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
                        }}
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                        autoFocus
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">Br</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCustomTipInput(false);
                        setCustomTipValue('');
                        setBillTip?.(0);
                      }}
                      className="px-2.5 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {lang === 'am' ? 'ሰርዝ' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-gray-500 text-center mt-1">
                {lang === 'am' ? 'ጉርሻው ሙሉ በሙሉ ለአስተናጋጆች ይደርሳል' : '100% of tips go directly to the service team'}
              </p>
            </div>

            {/* 3. PAYMENT METHODS BREAKDOWN */}
            <div 
              id="payment-selection-section"
              className="bg-white rounded-2xl border p-4 shadow-sm space-y-4"
              style={{ borderColor: brandColors.border || '#E5E7EB' }}
            >
              <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Payment Method'}
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {paymentMethods.map(method => {
                  const isSelected = payment.method === method.id;
                  const Icon = getPaymentIcon(method.id);

                  return (
                    <label
                      key={method.id}
                      className={`relative p-4 rounded-2xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all active:scale-[0.98] ${
                        isSelected 
                          ? 'shadow-md bg-white' 
                          : 'border-gray-200 bg-gray-50/50 hover:bg-gray-100'
                      }`}
                      style={isSelected ? { borderColor: primaryColor } : {}}
                    >
                      <input type="radio" className="sr-only" checked={isSelected} onChange={() => selectPayment(method.id)} />
                      
                      <div 
                        className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 transition-colors ${
                          isSelected ? '' : 'bg-white text-gray-400 shadow-sm'
                        }`}
                        style={isSelected ? { backgroundColor: brandColors.accent || `${primaryColor}15`, color: primaryColor } : {}}
                      >
                        <Icon className="w-5 h-5"/>
                      </div>
                      
                      <span className={`font-bold text-xs ${isSelected ? 'text-gray-900 font-extrabold' : 'text-gray-500'}`}>
                        {method.label || t(method.nameKey) || method.nameKey}
                      </span>

                      {isSelected && (
                        <div 
                          className="absolute top-3 right-3 w-4 h-4 rounded-full flex items-center justify-center text-white shadow-sm"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <div className="w-1.5 h-1.5 rounded-full bg-white" />
                        </div>
                      )}
                    </label>
                  );
                })}
              </div>

              {payment.method === 'cash' && (
                <div className="p-4 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs font-semibold text-amber-900 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" />
                  </div>
                  <p className="leading-relaxed">
                    {lang === 'am'
                      ? 'እባክዎ በጥሬ ገንዘብ ለአስተናጋጅዎ በቀጥታ ይክፈሉ።'
                      : 'Please pay cash directly to your waiter.'}
                  </p>
                </div>
              )}

              {payment.method && payment.method !== 'cash' && (
                <div className="pt-2">
                  {(() => {
                    const selected = paymentMethods.find(m => m.id === payment.method);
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

                    const isTelebirr = normKey.includes('telebirr');
                    const isCbe = normKey.includes('cbe');

                    return (
                      <div
                        className="rounded-2xl p-4 border flex items-center justify-between shadow-xs relative overflow-hidden"
                        style={isTelebirr ? {
                          backgroundColor: '#00B4D80A',
                          borderColor: '#00B4D830'
                        } : isCbe ? {
                          backgroundColor: '#7C3AED0A',
                          borderColor: '#7C3AED30'
                        } : {
                          backgroundColor: `${primaryColor}08`,
                          borderColor: `${primaryColor}20`
                        }}
                      >
                        <div className="space-y-1 min-w-0 flex-1 pr-3">
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: isTelebirr ? '#00B4D8' : isCbe ? '#7C3AED' : primaryColor }}
                            />
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {isTelebirr ? 'Telebirr Phone / Account' : isCbe ? 'CBE Birr / Bank Account' : 'Account Details'}
                            </p>
                          </div>

                          <p className="font-extrabold text-xs text-slate-900 truncate uppercase">
                            {accName || restaurant?.name || 'Restaurant Account'}
                          </p>

                          <p className="font-mono font-black text-base sm:text-lg text-slate-900 tracking-tight select-all">
                            {accNo || 'Not Configured'}
                          </p>
                        </div>

                        {accNo && (
                          <button
                            type="button"
                            onClick={async () => {
                              const success = await copyTextToClipboard(accNo);
                              if (success) {
                                showToast?.(lang === 'am' ? 'ተቀድቷል!' : 'Copied!', 'success', 2000);
                              } else {
                                showToast?.(lang === 'am' ? 'መቅዳት አልተቻለም' : 'Could not copy', 'error');
                              }
                            }}
                            className="px-3.5 py-2.5 rounded-xl text-xs font-bold border shadow-xs active:scale-95 transition-all shrink-0 flex items-center gap-1.5 cursor-pointer"
                            style={isTelebirr ? {
                              backgroundColor: '#00B4D8',
                              color: '#FFFFFF',
                              borderColor: '#00B4D8'
                            } : isCbe ? {
                              backgroundColor: '#7C3AED',
                              color: '#FFFFFF',
                              borderColor: '#7C3AED'
                            } : {
                              backgroundColor: primaryColor,
                              color: '#FFFFFF',
                              borderColor: primaryColor
                            }}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{lang === 'am' ? 'ቅዳ' : 'Copy'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Digital Transaction Reference / Note */}
                  <div className="my-3 space-y-1.5">
                    <label className="block text-xs font-semibold text-stone-700">
                      {lang === 'am' ? 'የማጣቀሻ ቁጥር / የግብይት መለያ (አማራጭ)' : 'Transaction Reference / SMS Code (Optional)'}
                    </label>
                    <input
                      type="text"
                      placeholder={lang === 'am' ? 'ለምሳሌ፡ FT24... ወይም የቴሌብር መለያ' : 'e.g. FT24... or Telebirr Tx ID'}
                      value={digitalTxRef}
                      onChange={(e) => setDigitalTxRef(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                    />
                  </div>

                  {/* Digital Receipt Upload Dropzone */}
                  <div className="my-3 p-3.5 border-2 border-dashed border-orange-300 rounded-xl bg-orange-50/50 flex flex-col items-center justify-center gap-2">
                    <span className="text-xs font-semibold text-stone-700">
                      {lang === 'am' ? 'የክፍያ ደረሰኝ ስክሪንሾት (አማራጭ)' : 'Payment Screenshot / Receipt (Optional)'}
                    </span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      className="text-xs text-stone-500 file:mr-2 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-orange-500 file:text-white hover:file:bg-orange-600 cursor-pointer"
                    />
                    {receiptFile && (
                      <p className="text-xs text-emerald-600 font-medium">✓ Attached: {receiptFile.name}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* 4. Sticky Footer Action — only when waiter is NOT yet notified, payment NOT pending, and payment NOT rejected */}
      {!waiterPaymentNotified && !isPendingVerification && !isPaymentRejected && (
        <div 
          className="fixed bottom-0 left-0 right-0 md:bottom-4 md:left-1/2 md:-translate-x-1/2 w-full md:max-w-md bg-white border-t p-4 drop-shadow-[0_-4px_10px_rgba(0,0,0,0.06)] z-20 rounded-t-3xl md:rounded-2xl"
          style={{ borderColor: brandColors.border || '#E5E7EB' }}
        >
          {isDigital ? (
            <button
              type="button"
              onClick={handleDigitalReceiptSubmit}
              disabled={(!receiptFile && !digitalTxRef.trim()) || isUploadingReceipt}
              className="w-full py-4 text-white font-semibold text-base rounded-2xl shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer bg-orange-500 hover:bg-orange-600"
            >
              {isUploadingReceipt ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Submitting Receipt...</span>
                </>
              ) : (
                <>
                  <Upload className="w-5 h-5" />
                  <span>
                    {receiptFile 
                      ? (lang === 'am' ? 'ደረሰኝ ለክትትል ላክ' : 'Submit Receipt for Verification') 
                      : (digitalTxRef.trim() 
                          ? (lang === 'am' ? 'የክፍያ ማረጋገጫ ላክ' : 'Submit Payment for Verification') 
                          : (lang === 'am' ? 'ደረሰኝ ስቀል ወይም ማጣቀሻ ቁጥር አስገባ' : 'Upload Receipt to Complete'))}
                  </span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePayAndCallWaiter}
              disabled={!payment.method || isSubmittingPayment}
              className="w-full py-4 text-white font-semibold text-base rounded-2xl shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <Bell className="w-5 h-5 animate-bounce" />
              <span>
                {lang === 'am' ? 'ክፍያ ለመክፈል አስተናጋጅ ጥራ' : "I've Paid · Call Waiter"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="w-full mt-2.5 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors text-center cursor-pointer"
          >
            {lang === 'am' ? 'ቋንቋ ቀይር (English)' : 'Switch Language (አማርኛ)'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ClassicMenu;
