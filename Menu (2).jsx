import React, { useState, useEffect } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import {
  Utensils, ChevronLeft, Clock, CheckCircle2,
  BellRing, Smartphone, Building2, Banknote,
  Copy, Check, Upload, Loader2, Plus, Minus, Search, Image as ImageIcon,
  MessageSquare, ShoppingCart, Coffee, Pizza, Croissant, CupSoda, Leaf, Sandwich
} from 'lucide-react';

// Helper to render dynamic icons based on database string
const renderCategoryIcon = (iconName, className) => {
  switch (iconName?.toLowerCase()) {
    case 'coffee': return <Coffee className={className} />;
    case 'pizza': return <Pizza className={className} />;
    case 'drink': return <CupSoda className={className} />;
    case 'dessert': return <Croissant className={className} />;
    case 'vegan': return <Leaf className={className} />;
    case 'sandwich': return <Sandwich className={className} />;
    default: return <Utensils className={className} />;
  }
};

export default function CustomerApp() {
  const { restaurant } = useTenant();
  const { lang } = useLanguage();

  const [currentStep, setCurrentStep] = useState('menu');
  const [currentOrder, setCurrentOrder] = useState(null);
  const [tableNumber, setTableNumber] = useState('1');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tbl = params.get('table');
    if (tbl) setTableNumber(tbl);
  }, []);

  useEffect(() => {
    if (!currentOrder?.id) return;
    const channel = supabase.channel(`order-live-${currentOrder.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${currentOrder.id}` },
        (payload) => {
          if (payload.new) {
            setCurrentOrder(payload.new);
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentOrder?.id]);

  return (
    <div className="min-h-screen bg-[#FFF5EC] text-[#1E1E1E] w-full font-sans pb-28">
      {currentStep === 'menu' && (
        <MenuView
          restaurant={restaurant}
          tableNumber={tableNumber}
          lang={lang}
          onOrderSent={(order) => {
            setCurrentOrder(order);
            setCurrentStep('tracker');
          }}
        />
      )}

      {currentStep === 'tracker' && (
        <LiveTrackerView
          order={currentOrder}
          restaurant={restaurant}
          lang={lang}
          onOrderMore={() => setCurrentStep('menu')}
          onRequestBill={() => setCurrentStep('checkout')}
        />
      )}

      {currentStep === 'checkout' && (
        <CheckoutView
          order={currentOrder}
          restaurant={restaurant}
          lang={lang}
          onBack={() => setCurrentStep('tracker')}
          onPaymentComplete={(updatedOrder) => {
            setCurrentOrder(updatedOrder);
            setCurrentStep('success');
          }}
        />
      )}

      {currentStep === 'success' && (
        <PaymentSuccessView
          order={currentOrder}
          restaurant={restaurant}
          lang={lang}
          onReset={() => {
            setCurrentOrder(null);
            setCurrentStep('menu');
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// STEP 1: Menu & Send to Kitchen (LUNA Redesign)
// =============================================================================
function MenuView({ restaurant, tableNumber, lang, onOrderSent }) {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [selectedCat, setSelectedCat] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState({});
  const [sending, setSending] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!restaurant?.id) return;
    const fetchMenu = async () => {
      const [{ data: cats }, { data: menuData }] = await Promise.all([
        supabase.from('categories').select('*').eq('restaurant_id', restaurant.id).order('display_order', { ascending: true }),
        supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_available', true)
      ]);
      if (cats) setCategories(cats);
      if (menuData) setItems(menuData);
    };
    fetchMenu();
  }, [restaurant]);

  const updateCart = (item, delta) => {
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
  const totalCount = cartList.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cartList.reduce((s, i) => s + (Number(i.price) * i.quantity), 0);

  const handleSendToKitchen = async () => {
    if (cartList.length === 0 || !restaurant?.id) return;
    setSending(true);

    const isTaxEnabled = Boolean(restaurant?.enable_tax);
    const taxRate = isTaxEnabled ? (parseFloat(restaurant?.tax_rate) || 0) : 0;
    const serviceRate = parseFloat(restaurant?.service_charge) || 0;

    const taxAmount = (subtotal * taxRate) / 100;
    const serviceAmount = (subtotal * serviceRate) / 100;
    const grandTotal = subtotal + taxAmount + serviceAmount;

    const orderPayload = {
      restaurant_id: restaurant.id,
      table_number: tableNumber,
      status: 'pending',
      payment_status: 'unpaid',
      order_type: 'dine_in',
      notes: notes.trim() || null,
      subtotal: subtotal,
      tax_amount: taxAmount,
      service_charge: serviceAmount,
      total_amount: grandTotal,
      items: cartList.map(i => ({ id: i.id, name: i.name_en || i.name_am, price: i.price, quantity: i.quantity }))
    };

    const { data, error } = await supabase.from('orders').insert(orderPayload).select().single();
    setSending(false);

    if (error) {
      alert(`Could not place order: ${error.message}`);
    } else {
      onOrderSent(data);
    }
  };

  const filtered = items.filter(it => {
    const matchCat = selectedCat === 'all' || it.category_id === selectedCat;
    const q = search.toLowerCase();
    const matchSearch = (it.name_en?.toLowerCase() || '').includes(q) || (it.name_am?.toLowerCase() || '').includes(q);
    return matchCat && matchSearch;
  });

  const heroFallback = 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80';

  return (
    <div className="pb-10">
      {/* Top Navigation */}
      <div className="px-6 pt-6 flex justify-between items-center">
        <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-sm border border-[#EFE6DD]">
          <Utensils className="w-5 h-5 text-[#1E1E1E]" />
        </div>
        <span className="text-xs font-bold text-[#E86315] bg-[#FFF2E7] px-4 py-1.5 rounded-full border border-[#EFE6DD]">
          Table #{tableNumber}
        </span>
      </div>

      {/* LUNA Hero Split Layout */}
      <div className="pt-6 px-6 flex justify-between items-center gap-4">
        <div className="flex-1">
          <h1 className="font-serif text-3xl font-extrabold text-[#1E1E1E] leading-tight mb-2 whitespace-pre-line">
            {restaurant?.tagline || 'Good Food\nGood Mood'}
          </h1>
          <p className="text-xs text-[#756F68] mb-5 leading-relaxed max-w-[200px]">
            Delicious meals made with fresh ingredients every day.
          </p>
          <button
            onClick={() => document.getElementById('menu-items-section')?.scrollIntoView({ behavior: 'smooth' })}
            className="bg-[#1E1E1E] text-white px-5 py-2.5 rounded-full text-xs font-bold shadow-md hover:bg-[#333] transition active:scale-95"
          >
            View Our Menu
          </button>
        </div>
        <div className="w-36 h-36 rounded-full shadow-[0_10px_25px_rgba(0,0,0,0.1)] border-4 border-white overflow-hidden shrink-0 bg-white">
          <img src={restaurant?.hero_image_url || heroFallback} alt="Hero" className="w-full h-full object-cover" />
        </div>
      </div>

      {/* Search Input */}
      <div className="px-6 mt-8">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-4 top-3.5 text-[#756F68]" />
          <input
            type="text"
            placeholder="Search dishes..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-white border border-[#EFE6DD] rounded-2xl text-xs font-semibold outline-none focus:ring-2 focus:ring-[#E86315] shadow-sm text-[#1E1E1E] placeholder-[#756F68]"
          />
        </div>
      </div>

      {/* Category Icons Navigation */}
      <div className="mt-8">
        <div className="flex justify-between items-end px-6 mb-4">
          <h2 className="text-lg font-extrabold text-[#1E1E1E]">Categories</h2>
          <button className="text-xs text-[#756F68] font-bold hover:text-[#E86315]">View all</button>
        </div>
        <div className="flex gap-4 overflow-x-auto scrollbar-hide px-6 pb-2">
          {/* All Category Pill */}
          <div
            onClick={() => setSelectedCat('all')}
            className="cursor-pointer flex flex-col items-center gap-1.5 min-w-[65px]"
          >
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${selectedCat === 'all' ? 'bg-white shadow-md border border-[#E86315]' : 'bg-transparent border border-transparent hover:bg-white/50'
              }`}>
              <Utensils className={`w-6 h-6 ${selectedCat === 'all' ? 'text-[#E86315]' : 'text-[#756F68]'}`} />
            </div>
            <span className={`text-[11px] font-bold ${selectedCat === 'all' ? 'text-[#1E1E1E]' : 'text-[#756F68]'}`}>All</span>
          </div>

          {/* Dynamic Categories */}
          {categories.map(c => (
            <div
              key={c.id}
              onClick={() => setSelectedCat(c.id)}
              className="cursor-pointer flex flex-col items-center gap-1.5 min-w-[65px]"
            >
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${selectedCat === c.id ? 'bg-white shadow-md border border-[#E86315]' : 'bg-transparent border border-transparent hover:bg-white/50'
                }`}>
                {renderCategoryIcon(c.icon_name, `w-6 h-6 ${selectedCat === c.id ? 'text-[#E86315]' : 'text-[#756F68]'}`)}
              </div>
              <span className={`text-[11px] font-bold whitespace-nowrap ${selectedCat === c.id ? 'text-[#1E1E1E]' : 'text-[#756F68]'}`}>
                {c.name_en || c.name_am}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* LUNA Vertical Dish List */}
      <div id="menu-items-section" className="px-6 mt-8">
        <h2 className="text-lg font-extrabold text-[#1E1E1E] mb-4">Popular Dishes</h2>
        <div className="flex flex-col gap-4">
          {filtered.map(item => {
            const qty = cart[item.id]?.quantity || 0;
            return (
              <div key={item.id} className="bg-white p-3 rounded-[24px] border border-[#EFE6DD] shadow-[0_4px_15px_rgba(0,0,0,0.03)] flex gap-4 items-center transition-all hover:border-[#E86315]/30">
                <div className="w-24 h-24 rounded-[18px] overflow-hidden shrink-0 bg-[#F7EFE8]">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name_en} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#756F68]">
                      <ImageIcon className="w-6 h-6 mb-1" />
                    </div>
                  )}
                </div>

                <div className="flex-1 flex flex-col h-full py-1">
                  <h3 className="text-[#1E1E1E] font-extrabold text-sm leading-tight pr-2">
                    {item.name_en || item.name_am}
                  </h3>
                  <p className="text-[#756F68] text-[11px] mt-1 line-clamp-2 pr-2 leading-relaxed">
                    {item.description || 'Prepared fresh with premium ingredients.'}
                  </p>

                  <div className="flex items-center justify-between mt-auto pt-2">
                    <span className="font-black text-sm text-[#1E1E1E]">
                      {item.price} <span className="text-[10px] text-[#756F68] font-semibold">{restaurant?.currency || 'Br'}</span>
                    </span>

                    {qty === 0 ? (
                      <button
                        onClick={() => updateCart(item, 1)}
                        className="w-8 h-8 rounded-full border-2 border-[#EFE6DD] text-[#1E1E1E] flex items-center justify-center hover:bg-[#E86315] hover:border-[#E86315] hover:text-white transition-all active:scale-90"
                      >
                        <Plus className="w-4 h-4 font-bold" />
                      </button>
                    ) : (
                      <div className="bg-[#FFF2E7] text-[#E86315] rounded-full px-2 py-1 text-xs font-bold flex items-center gap-3">
                        <button onClick={() => updateCart(item, -1)} className="hover:opacity-75 p-0.5">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-extrabold w-2 text-center text-[#1E1E1E]">{qty}</span>
                        <button onClick={() => updateCart(item, 1)} className="hover:opacity-75 p-0.5">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="text-center py-16 text-[#756F68] font-bold text-xs">
              No items available in this category.
            </div>
          )}
        </div>
      </div>

      {/* Floating Kitchen Note & Cart Bar (Dark Charcoal to match Luna styling) */}
      {cartList.length > 0 && (
        <div className="fixed bottom-6 left-6 right-6 z-40 space-y-3">
          <div className="bg-white border border-[#EFE6DD] p-4 rounded-2xl shadow-lg space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold text-[#1E1E1E]">
              <MessageSquare className="w-4 h-4 text-[#E86315]" />
              <span>Special Instructions</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. No spicy pepper..."
              className="w-full p-2.5 bg-[#FFF5EC] border border-[#EFE6DD] rounded-xl text-xs font-semibold text-[#1E1E1E] outline-none focus:ring-2 focus:ring-[#E86315]"
            />
          </div>

          <button
            onClick={handleSendToKitchen}
            disabled={sending}
            className="w-full py-4 bg-[#1E1E1E] hover:bg-[#333] text-white rounded-3xl shadow-[0_10px_30px_rgba(30,30,30,0.3)] flex justify-between items-center px-6 font-black transition active:scale-[0.98] disabled:opacity-50"
          >
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-white" />
              <span className="text-sm tracking-wide">View Cart ({totalCount})</span>
            </div>
            <span className="text-sm bg-white/10 px-3 py-1.5 rounded-xl text-[#E86315]">
              {subtotal.toFixed(2)} {restaurant?.currency || 'Br'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// STEP 2: Live Kitchen Order Tracker (Matched to Brand)
// =============================================================================
function LiveTrackerView({ order, restaurant, onRequestBill, onOrderMore }) {
  const steps = [
    { key: 'pending', title: 'Order Received', desc: 'Order sent & logged by kitchen' },
    { key: 'preparing', title: 'Kitchen Preparing', desc: 'Chefs are cooking your meal' },
    { key: 'ready', title: 'Ready to Serve', desc: 'Hot & fresh, on the way' },
    { key: 'served', title: 'Completed / Served', desc: 'Meal delivered to table' }
  ];

  const getStepIndex = (status) => {
    switch (status) {
      case 'pending': return 0;
      case 'preparing': return 1;
      case 'ready': return 2;
      case 'served': return 3;
      default: return 0;
    }
  };

  const currentIndex = getStepIndex(order?.status);

  return (
    <div className="max-w-md mx-auto p-6 space-y-6 pb-28">
      {/* Header Info */}
      <div className="bg-white p-6 rounded-3xl border border-[#EFE6DD] flex justify-between items-center shadow-sm">
        <div>
          <span className="px-3 py-1 rounded-full bg-[#FFF2E7] text-[#E86315] font-extrabold text-[10px] tracking-widest uppercase">
            Live Tracker
          </span>
          <h2 className="text-2xl font-black text-[#1E1E1E] mt-2">Order #{order?.id?.toString().slice(0, 4)}</h2>
          <p className="text-xs font-bold text-[#756F68]">Table Number #{order?.table_number}</p>
        </div>
        <div className="w-14 h-14 rounded-full bg-[#FFF2E7] text-[#E86315] flex items-center justify-center">
          <BellRing className="w-7 h-7 animate-bounce" />
        </div>
      </div>

      {/* Progress Timeline */}
      <div className="bg-white p-6 rounded-3xl border border-[#EFE6DD] shadow-sm space-y-6">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#756F68]">Live Order Status</h3>
        <div className="space-y-6 relative">
          {steps.map((step, idx) => {
            const isDone = idx <= currentIndex;
            const isCurrent = idx === currentIndex;

            return (
              <div key={step.key} className="flex items-start gap-4 relative">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 z-10 transition ${isCurrent ? 'bg-[#E86315] text-white ring-4 ring-[#FFF2E7] shadow-md font-bold' : isDone ? 'bg-green-500 text-white' : 'bg-[#F5EBE1] text-[#756F68]'
                  }`}>
                  {isDone ? <Check className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className={`text-sm font-black ${isCurrent ? 'text-[#E86315]' : isDone ? 'text-[#1E1E1E]' : 'text-[#756F68]'}`}>
                      {step.title}
                    </h4>
                    {isCurrent && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 bg-[#FFF2E7] text-[#E86315] rounded-md">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#756F68] mt-0.5">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Items Summary Card */}
      <div className="bg-white p-6 rounded-3xl border border-[#EFE6DD] shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-[#EFE6DD] pb-3">
          <span className="text-xs font-black uppercase tracking-wider text-[#756F68]">Order Items</span>
          <span className="text-xs font-bold text-[#E86315]">{order?.items?.length || 0} items</span>
        </div>
        <div className="space-y-3">
          {order?.items?.map((it, idx) => (
            <div key={idx} className="flex justify-between text-xs">
              <span className="text-[#756F68]"><strong className="text-[#1E1E1E] mr-1">{it.quantity}x</strong> {it.name}</span>
              <span className="font-extrabold text-[#1E1E1E]">{(it.price * it.quantity).toFixed(2)} {restaurant?.currency || 'Br'}</span>
            </div>
          ))}
        </div>
        <button
          onClick={onOrderMore}
          className="w-full py-3 bg-[#FFF5EC] hover:bg-[#F5EBE1] text-[#1E1E1E] font-bold text-xs rounded-xl transition flex items-center justify-center gap-1 mt-2 border border-[#EFE6DD]"
        >
          <Plus className="w-4 h-4" /> Order More Items
        </button>
      </div>

      {/* Request Bill Sticky Action */}
      <div className="fixed bottom-6 left-6 right-6 z-20 max-w-md mx-auto">
        <button
          onClick={onRequestBill}
          className="w-full py-4 bg-[#E86315] hover:bg-[#d9560e] text-white rounded-3xl shadow-xl flex justify-between items-center px-6 font-black transition active:scale-[0.99]"
        >
          <div className="text-left">
            <span className="text-[10px] block opacity-85 uppercase">Subtotal</span>
            <span className="text-base font-black">{Number(order?.total_amount || 0).toFixed(2)} {restaurant?.currency || 'Br'}</span>
          </div>
          <span className="text-sm bg-white/20 px-4 py-2 rounded-full">Request Bill & Pay</span>
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// STEP 3: Dedicated Fullscreen Checkout View
// =============================================================================
function CheckoutView({ order, restaurant, onBack, onPaymentComplete }) {
  const [selectedMethod, setSelectedMethod] = useState('');
  const [txnId, setTxnId] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);

  const toggles = restaurant?.payment_methods || {};
  const creds = restaurant?.payment_credentials || {};
  const currency = restaurant?.currency || 'Br';

  const copyNumber = (num) => {
    navigator.clipboard.writeText(num);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setReceiptFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSubmitPayment = async () => {
    if (!selectedMethod) return;
    setUploading(true);
    let receiptUrl = null;

    if (receiptFile) {
      const fileExt = receiptFile.name.split('.').pop();
      const path = `receipts/${order.id}_${Date.now()}.${fileExt}`;
      const { error: upErr } = await supabase.storage.from('payment-receipts').upload(path, receiptFile);
      if (!upErr) {
        const { data: publicData } = supabase.storage.from('payment-receipts').getPublicUrl(path);
        receiptUrl = publicData.publicUrl;
      }
    }

    const updatePayload = {
      payment_method: selectedMethod,
      transaction_id: txnId.trim() || null,
      receipt_url: receiptUrl,
      payment_status: selectedMethod === 'cash' ? 'requested' : 'verifying',
      verification_status: 'pending'
    };

    const { data, error } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('id', order.id)
      .select()
      .single();

    setUploading(false);

    if (error) {
      alert(`Error submitting payment: ${error.message}`);
    } else {
      onPaymentComplete(data);
    }
  };

  const canSubmit = selectedMethod === 'cash' || txnId.trim().length > 0 || receiptFile !== null;

  return (
    <div className="max-w-md mx-auto p-6 space-y-6 pb-28">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2.5 bg-white border border-[#EFE6DD] rounded-xl hover:bg-[#F5EBE1] transition shadow-sm">
          <ChevronLeft className="w-5 h-5 text-[#1E1E1E]" />
        </button>
        <h1 className="text-xl font-black text-[#1E1E1E]">Checkout</h1>
      </div>

      {/* Dark Order Summary Box */}
      <div className="bg-[#1E1E1E] text-white p-6 rounded-3xl shadow-xl space-y-4">
        <div>
          <span className="text-[10px] font-bold tracking-widest text-gray-400 uppercase">
            Order Summary • Table #{order?.table_number}
          </span>
          <div className="text-3xl font-black text-[#E86315] mt-1">
            {Number(order?.total_amount || 0).toFixed(2)} <span className="text-base font-bold text-white ml-1">{currency}</span>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-gray-800 text-xs text-gray-300">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-bold text-white">{Number(order?.subtotal || 0).toFixed(2)} {currency}</span>
          </div>
          {Number(order?.service_charge) > 0 && (
            <div className="flex justify-between">
              <span>Service Charge ({restaurant?.service_charge}%)</span>
              <span className="font-bold text-white">+{Number(order?.service_charge).toFixed(2)} {currency}</span>
            </div>
          )}
          {Boolean(restaurant?.enable_tax) && Number(order?.tax_amount) > 0 && (
            <div className="flex justify-between">
              <span>VAT / Tax ({restaurant?.tax_rate}%)</span>
              <span className="font-bold text-white">+{Number(order?.tax_amount).toFixed(2)} {currency}</span>
            </div>
          )}
        </div>
      </div>

      {/* Payment Method Selector */}
      <div className="space-y-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#756F68] px-1">Select Payment Method</h3>

        {/* Telebirr */}
        {toggles.telebirr && (
          <div
            onClick={() => setSelectedMethod('telebirr')}
            className={`p-4 bg-white rounded-2xl border-2 transition cursor-pointer shadow-sm ${selectedMethod === 'telebirr' ? 'border-[#00A3E0] bg-[#00A3E0]/5' : 'border-[#EFE6DD]'
              }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#00A3E0]/10 text-[#00A3E0] flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-sm text-[#1E1E1E]">telebirr</span>
              </div>
              {selectedMethod === 'telebirr' && <CheckCircle2 className="w-6 h-6 text-[#00A3E0]" />}
            </div>

            {selectedMethod === 'telebirr' && creds.telebirr_no && (
              <div className="mt-4 pt-3 border-t border-[#EFE6DD] p-3 bg-[#FFF5EC] rounded-xl space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#756F68] font-bold">Account: {creds.telebirr_name}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); copyNumber(creds.telebirr_no); }}
                    className="flex items-center gap-1 font-extrabold text-[#00A3E0]"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {creds.telebirr_no}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CBE Birr */}
        {toggles.cbebirr && (
          <div
            onClick={() => setSelectedMethod('cbebirr')}
            className={`p-4 bg-white rounded-2xl border-2 transition cursor-pointer shadow-sm ${selectedMethod === 'cbebirr' ? 'border-purple-600 bg-purple-50' : 'border-[#EFE6DD]'
              }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
                  <Building2 className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-sm text-[#1E1E1E]">CBE Birr</span>
              </div>
              {selectedMethod === 'cbebirr' && <CheckCircle2 className="w-6 h-6 text-purple-600" />}
            </div>

            {selectedMethod === 'cbebirr' && creds.cbe_no && (
              <div className="mt-4 pt-3 border-t border-[#EFE6DD] p-3 bg-[#FFF5EC] rounded-xl space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#756F68] font-bold">Account: {creds.cbe_name}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); copyNumber(creds.cbe_no); }}
                    className="flex items-center gap-1 font-extrabold text-purple-600"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {creds.cbe_no}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cash to Waiter */}
        {toggles.cash && (
          <div
            onClick={() => setSelectedMethod('cash')}
            className={`p-4 bg-white rounded-2xl border-2 transition cursor-pointer shadow-sm ${selectedMethod === 'cash' ? 'border-[#E86315] bg-[#FFF2E7]' : 'border-[#EFE6DD]'
              }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#FFF2E7] text-[#E86315] flex items-center justify-center">
                  <Banknote className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-sm text-[#1E1E1E]">Cash (Pay Waiter)</span>
              </div>
              {selectedMethod === 'cash' && <CheckCircle2 className="w-6 h-6 text-[#E86315]" />}
            </div>
          </div>
        )}
      </div>

      {/* Payment Verification Box */}
      {selectedMethod && selectedMethod !== 'cash' && (
        <div className="bg-white p-6 rounded-3xl border border-[#EFE6DD] space-y-5 shadow-sm mt-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-[#1E1E1E]">Payment Verification</h3>
          <div>
            <label className="block text-[11px] font-bold text-[#756F68] mb-1.5 uppercase">Transaction ID / Reference Number</label>
            <input
              type="text"
              placeholder="e.g. FT261829..."
              value={txnId}
              onChange={e => setTxnId(e.target.value)}
              className="w-full px-4 py-3.5 bg-[#FFF5EC] border border-[#EFE6DD] rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:ring-2 focus:ring-[#E86315]"
            />
          </div>
          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#EFE6DD] w-full"></div>
            <span className="bg-white px-3 text-[10px] font-bold text-[#756F68] uppercase tracking-widest absolute">OR</span>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#756F68] mb-1.5 uppercase">Upload Receipt Screenshot</label>
            <label className="border-2 border-dashed border-[#EFE6DD] hover:border-[#E86315] rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition bg-[#FFF5EC]">
              {previewUrl ? (
                <div className="flex items-center gap-3">
                  <img src={previewUrl} alt="Receipt" className="w-16 h-16 object-cover rounded-xl border border-[#EFE6DD] shadow-sm" />
                  <span className="text-xs font-bold text-green-600">Receipt attached!</span>
                </div>
              ) : (
                <>
                  <Upload className="w-7 h-7 text-[#756F68] mb-2" />
                  <span className="text-xs font-bold text-[#1E1E1E]">Tap to select image</span>
                </>
              )}
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
          </div>
        </div>
      )}

      {/* Submit Action Button */}
      <div className="fixed bottom-6 left-6 right-6 z-20 max-w-md mx-auto">
        <button
          onClick={handleSubmitPayment}
          disabled={!canSubmit || uploading}
          className="w-full py-4 bg-[#E86315] hover:bg-[#d9560e] text-white rounded-3xl shadow-xl font-black text-sm transition disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : selectedMethod === 'cash' ? 'Call Waiter to Pay' : 'Submit for Cashier Verification'}
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// STEP 4: Success / Waiter Dispatched Confirmation Screen
// =============================================================================
function PaymentSuccessView({ order, restaurant, onReset }) {
  const isCash = order?.payment_method === 'cash';

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center max-w-sm mx-auto bg-[#FFF5EC]">
      <div className="w-24 h-24 rounded-full bg-white border-4 border-[#FFF2E7] flex items-center justify-center text-[#E86315] mb-6 shadow-lg">
        {isCash ? <Banknote className="w-12 h-12" /> : <CheckCircle2 className="w-12 h-12 text-green-500" />}
      </div>

      <h1 className="text-2xl font-black text-[#1E1E1E] mb-2">
        {isCash ? 'Waiter Called' : 'Verification Pending'}
      </h1>

      <p className="text-xs font-semibold text-[#756F68] mb-8 leading-relaxed max-w-[260px]">
        {isCash
          ? 'Your waiter is on the way to collect the cash payment at your table.'
          : 'Your transaction receipt has been sent to the cashier. Your payment will be verified shortly.'}
      </p>

      {/* Order Summary Receipt Box */}
      <div className="bg-white border border-[#EFE6DD] p-6 rounded-3xl shadow-sm w-full text-left space-y-4 mb-8">
        <span className="text-[10px] font-black uppercase text-[#756F68] tracking-widest">Order Summary</span>
        <div className="flex justify-between text-sm font-bold border-b border-[#EFE6DD] pb-3">
          <span className="text-[#1E1E1E]">Table</span>
          <span className="text-[#E86315]">#{order?.table_number}</span>
        </div>
        <div className="flex justify-between text-sm font-bold border-b border-[#EFE6DD] pb-3">
          <span className="text-[#1E1E1E]">Method</span>
          <span className="uppercase text-[#756F68]">{order?.payment_method || 'Cash'}</span>
        </div>
        <div className="pt-2 flex justify-between text-lg font-black">
          <span className="text-[#1E1E1E]">Total</span>
          <span className="text-[#E86315]">{Number(order?.total_amount || 0).toFixed(2)} {restaurant?.currency || 'Br'}</span>
        </div>
      </div>

      <button
        onClick={onReset}
        className="w-full py-4 bg-[#1E1E1E] hover:bg-[#333] text-white rounded-full shadow-xl font-black text-sm transition active:scale-95"
      >
        Start New Session
      </button>
    </div>
  );
}