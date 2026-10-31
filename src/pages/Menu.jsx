import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { copyTextToClipboard } from '../utils/clipboard';
import { CURATED_TEMPLATES } from '../constants/templates';
import { Loader2, X, Camera, CheckCircle2, AlertCircle } from 'lucide-react';
import ClassicMenu from '../components/menu-templates/ClassicMenu';
import LuxuryMenu from '../components/menu-templates/LuxuryMenu';
import { calculateOrderTotals, calculateBatchTotals, round2, formatOrderRef } from '../utils/billing';

// ============================================================
// CONSTANTS & TRANSLATIONS
// ============================================================
const translations = {
  en: {
    menu: 'Menu',
    orders: 'Cart',
    bill: 'Bill',
    searchPlaceholder: 'Search dishes, Amharic, ingredients...',
    all: 'All',
    popular: 'Popular Picks',
    noDishes: 'No Dishes Found',
    noDishesDesc: 'Try a different search term or category.',
    browseAll: 'Browse All Dishes',
    allDishes: 'All Dishes',
    popularToday: 'Popular Picks',
    items: 'items',
    customize: 'Customizable',
    soldOut: 'Sold Out',
    add: 'Add',
    addedToCart: 'added to cart',
    cart: 'Cart',
    totalInCart: 'Total in Cart',
    reviewOrder: 'Place Order',
    specialInstructions: 'Special Kitchen Instructions',
    orderTotal: 'Order Total',
    confirmSend: 'Send to Kitchen',
    addOns: 'Add-ons',
    itemInstructions: 'Item Instructions',
    quantity: 'Quantity',
    addToOrder: 'Add to Order',
    orderSent: 'Order Sent',
    orderSentDesc: 'Your order has been sent to the kitchen.',
    estimatedTime: 'Estimated time',
    trackOrder: 'Track Order',
    orderMore: 'Order More',
    callWaiter: 'Call Waiter',
    needHelp: 'Need Help',
    needWater: 'Need Water',
    needBill: 'Need the Bill',
    otherRequest: 'Other Request',
    helpDesc: 'Questions about menu',
    waterDesc: 'Refill or glass',
    billDesc: 'Request physical receipt',
    serviceDesc: 'General assistance',
    cancel: 'Cancel',
    yourOrders: 'Your Orders',
    noActiveOrders: 'No Active Orders',
    noActiveOrdersDesc: 'Add items to your cart and send them to the kitchen to track progress here.',
    received: 'Received',
    preparing: 'Preparing',
    ready: 'Ready',
    served: 'Served',
    delivered: 'Served',
    eta: 'ETA',
    readyStatus: 'Ready!',
    activeOrders: 'Active Orders',
    pastOrders: 'Past Orders',
    orderNumber: 'Order #',
    subtotal: 'Subtotal',
    vat: 'VAT',
    serviceCharge: 'Service Charge',
    tax: 'Tax',
    orderTotalLabel: 'Order Total',
    totalDue: 'Total Due',
    grandTotal: 'Grand Total',
    selectPayment: 'Select Payment Method',
    cbe: 'CBE Birr',
    telebirr: 'Telebirr',
    abyssinia: 'Bank of Abyssinia (BoA Mobile)',
    cash: 'Cash',
    transactionRef: 'Transaction Reference',
    uploadReceipt: 'Receipt Screenshot (Optional)',
    submitPayment: 'Submit Payment',
    callWaiterForCash: 'Call Waiter for Cash',
    verifyingPayment: 'Verifying Payment...',
    verifyingPaymentDesc: 'Checking your transaction reference',
    paymentConfirmed: 'Payment Confirmed ✓',
    paymentConfirmedDesc: 'Thank you for dining with us!',
    viewReceipt: 'View Receipt',
    receipt: 'Receipt',
    totalPaid: 'Total Paid',
    paymentMethod: 'Payment Method',
    closeReceipt: 'Close Receipt',
    waiterNotified: 'Waiter notified!',
    sessionComplete: 'Your table session is complete.',
    thankYou: 'Thank you!',
    noBillsYet: 'No Bills Yet',
    noBillsDesc: 'Once you place an order, your bill will appear here.',
    sessionClosed: 'Session Closed',
    cannotOrder: 'You cannot place orders in a closed session.',
    noInternet: 'No internet connection',
    orderFailed: 'Couldn\'t send your order. Your cart is still saved.',
    tryAgain: 'Try Again',
    itemUnavailable: 'This item is no longer available.',
    removeItem: 'Remove Item',
    clearSearch: 'Clear search',
    edit: 'Edit',
    remove: 'Remove',
    increase: 'Increase quantity',
    decrease: 'Decrease quantity',
    itemAdded: 'added to cart',
    requestSent: 'Request sent',
    requestActive: 'Request is active',
    billRequested: 'Bring the bill',
    sessionActive: 'Active Session',
    table: 'Table',
    branch: 'Branch',
    restaurant: 'Restaurant',
    session: 'Session',
    orderHistory: 'Order History',
    paymentPending: 'Payment Pending Verification',
    paymentRejected: 'Payment Rejected',
    paymentPaid: 'Payment Paid',
    paymentStateUnpaid: 'Unpaid',
    paymentStatePending: 'Pending',
    paymentStatePaid: 'Paid',
    paymentStateRejected: 'Rejected',
    paymentStateRefunded: 'Refunded',
    orderStateReceived: 'Received',
    orderStatePreparing: 'Preparing',
    orderStateReady: 'Ready',
    orderStateServed: 'Served',
    accountName: 'Account Name',
    accountNumber: 'Account Number',
    copyAccountNumber: 'Copy Account Number',
    copied: 'Copied',
    couldNotCopy: 'Couldn’t copy. Please copy the number manually.',
    addTip: 'Add a Tip',
    optional: 'Optional',
    noTip: 'No Tip',
    customAmount: 'Enter custom amount...',
    billTip: 'Bill Tip',
    loading: 'Loading menu...',
  },
  am: {
    menu: 'ምናሌ',
    orders: 'ጋሪ',
    bill: 'ሒሳብ',
    searchPlaceholder: 'ምግቦችን፣ አማርኛን፣ ንጥረ ነገሮችን ይፈልጉ...',
    all: 'ሁሉም',
    popular: 'ተወዳጅ',
    noDishes: 'ምንም ምግብ አልተገኘም',
    noDishesDesc: 'ሌላ የፍለጋ ቃል ወይም ምድብ ይሞክሩ።',
    browseAll: 'ሁሉንም ምግቦች ይመልከቱ',
    allDishes: 'ሁሉም ምግቦች',
    popularToday: 'ተወዳጅ',
    items: 'እቃዎች',
    customize: 'ማበጀት',
    soldOut: 'ተሸጧል',
    add: 'ጨምር',
    addedToCart: 'ወደ ጋሪ ተጨምሯል',
    cart: 'ጋሪ',
    totalInCart: 'በጋሪ ውስጥ ጠቅላላ',
    reviewOrder: 'ትዕዛዝ ይገምግሙ',
    specialInstructions: 'ልዩ የኩሽና መመሪያዎች',
    orderTotal: 'የትዕዛዝ ጠቅላላ',
    confirmSend: 'አረጋግጥ እና ወደ ኩሽና ላክ',
    addOns: 'ተጨማሪዎች',
    itemInstructions: 'የእቃ መመሪያዎች',
    quantity: 'ብዛት',
    addToOrder: 'ወደ ትዕዛዝ ጨምር',
    orderSent: 'ትዕዛዝ ተልኳል',
    orderSentDesc: 'ትዕዛዝዎ ወደ ኩሽና ተልኳል።',
    estimatedTime: 'የሚገመት ጊዜ',
    trackOrder: 'ትዕዛዝ ይከታተሉ',
    orderMore: 'ተጨማሪ ያዝዙ',
    callWaiter: 'አስተናጋጅ ጥራ',
    needHelp: 'እርዳታ ያስፈልገኛል',
    needWater: 'ውሃ ያስፈልገኛል',
    needBill: 'ሂሳቡን አምጡልኝ',
    otherRequest: 'ሌላ ጥያቄ',
    helpDesc: 'ስለ ምናሌ ጥያቄዎች',
    waterDesc: 'መሙላት ወይም ብርጭቆ',
    billDesc: 'አካላዊ ደረሰኝ ይጠይቁ',
    serviceDesc: 'አጠቃላይ እርዳታ',
    cancel: 'ሰርዝ',
    yourOrders: 'የእርስዎ ትዕዛዞች',
    noActiveOrders: 'ምንም ንቁ ትዕዛዞች የሉም',
    noActiveOrdersDesc: 'እቃዎችን ወደ ጋሪዎ ይጨምሩ እና እድገትን ለመከታተል ወደ ኩሽና ይላኩ።',
    received: 'ተቀብሏል',
    preparing: 'በመዘጋጀት ላይ',
    ready: 'ዝግጁ',
    served: 'ቀርቧል',
    delivered: 'ቀርቧል',
    eta: 'ግምታዊ ጊዜ',
    readyStatus: 'ዝግጁ!',
    activeOrders: 'ንቁ ትዕዛዞች',
    pastOrders: 'ያለፉ ትዕዛዞች',
    orderNumber: 'ትዕዛዝ #',
    subtotal: 'ንዑስ ድምር',
    vat: 'ተ.እ.ታ',
    serviceCharge: 'የአገልግሎት ክፍያ',
    tax: 'ግብር',
    orderTotalLabel: 'የትዕዛዝ ጠቅላላ',
    totalDue: 'ጠቅላላ ዕዳ',
    grandTotal: 'አጠቃላይ ድምር',
    selectPayment: 'የክፍያ ዘዴ ይምረጡ',
    cbe: 'ሲቢኢ ብር',
    telebirr: 'ቴሌብር',
    abyssinia: 'ባንክ ኦፍ አቢሲኒያ (BoA ሞባይል)',
    cash: 'በጥሬ ገንዘብ',
    transactionRef: 'የግብይት ማጣቀሻ',
    uploadReceipt: 'የደረሰኝ ቅጽ (አማራጭ)',
    submitPayment: 'ክፍያ ያስገቡ',
    callWaiterForCash: 'በጥሬ ገንዘብ አስተናጋጅ ይደውሉ',
    verifyingPayment: 'ክፍያን በማረጋገጥ ላይ...',
    verifyingPaymentDesc: 'የግብይት ማጣቀሻዎን በመፈተሽ ላይ',
    paymentConfirmed: 'ክፍያ ተረጋግጧል ✓',
    paymentConfirmedDesc: 'ከእኛ ጋር ስለመመገብ እናመሰግናለን!',
    viewReceipt: 'ደረሰኝ ይመልከቱ',
    receipt: 'ደረሰኝ',
    totalPaid: 'ጠቅላላ የተከፈለ',
    paymentMethod: 'የክፍያ ዘዴ',
    closeReceipt: 'ደረሰኝ ዝጋ',
    waiterNotified: 'አስተናጋጅ ተጠቁሟል!',
    sessionComplete: 'የጠረጴዛዎ ክፍለ ጊዜ ተጠናቋል።',
    thankYou: 'እናመሰግናለን!',
    noBillsYet: 'እስካሁን ምንም ሂሳብ የለም',
    noBillsDesc: 'ትዕዛዝ ካስገቡ በኋላ ሂሳብዎ እዚህ ይታያል።',
    sessionClosed: 'ክፍለ ጊዜ ተዘግቷል',
    cannotOrder: 'በተዘጋ ክፍለ ጊዜ ውስጥ ትዕዛዝ ማስገባት አይችሉም።',
    noInternet: 'የበይነመረብ ግንኙነት የለም',
    orderFailed: 'ትዕዛዝዎን መላክ አልተቻለም። ጋሪዎ አሁንም ተቀምጧል።',
    tryAgain: 'እንደገና ይሞክሩ',
    itemUnavailable: 'ይህ እቃ ከአሁን በኋላ አይገኝም።',
    removeItem: 'እቃ ያስወግዱ',
    clearSearch: 'ፍለጋን አጽዳ',
    edit: 'አርትዕ',
    remove: 'አስወግድ',
    increase: 'ብዛት ጨምር',
    decrease: 'ብዛት ቀንስ',
    itemAdded: 'ወደ ጋሪ ተጨምሯል',
    requestSent: 'ጥያቄ ተልኳል',
    requestActive: 'ጥያቄ ንቁ ነው',
    billRequested: 'ሂሳቡን አምጡልኝ',
    sessionActive: 'ንቁ ክፍለ ጊዜ',
    table: 'ጠረጴዛ',
    branch: 'ቅርንጫፍ',
    restaurant: 'ምግብ ቤት',
    session: 'ክፍለ ጊዜ',
    orderHistory: 'የትዕዛዝ ታሪክ',
    paymentPending: 'ክፍያ በማረጋገጥ ላይ',
    paymentRejected: 'ክፍያ ውድቅ ተደርጓል',
    paymentPaid: 'ክፍያ ተከፍሏል',
    paymentStateUnpaid: 'ያልተከፈለ',
    paymentStatePending: 'በመጠባበቅ ላይ',
    paymentStatePaid: 'ተከፍሏል',
    paymentStateRejected: 'ውድቅ ተደርጓል',
    paymentStateRefunded: 'ተመላሽ ተደርጓል',
    orderStateReceived: 'ተቀብሏል',
    orderStatePreparing: 'በመዘጋጀት ላይ',
    orderStateReady: 'ዝግጁ',
    orderStateServed: 'ቀርቧል',
    accountName: 'የመለያ ስም',
    accountNumber: 'የመለያ ቁጥር',
    copyAccountNumber: 'የመለያ ቁጥር ቅዳ',
    copied: 'ተቀድቷል',
    couldNotCopy: 'መቅዳት አልተቻለም። እባክዎ ቁጥሩን በእጅ ይቅዱ።',
    addTip: 'ጉርሻ ይጨምሩ',
    optional: 'አማራጭ',
    noTip: 'ጉርሻ የለም',
    customAmount: 'የጉርሻ መጠን ያስገቡ...',
    billTip: 'የሂሳብ ጉርሻ',
    loading: 'ምናሌን በመጫን ላይ...',
  },
};

const generateCartLineKey = (itemId, options) => {
  const addOnsSorted = options.addOns ? [...options.addOns].sort() : [];
  return `${itemId}|${addOnsSorted.join(',')}|${options.notes || ''}`;
};

const calculateUnitPrice = (item, options) => {
  let price = item.price;
  if (options.addOns && options.addOns.length > 0) {
    options.addOns.forEach((addOnId) => {
      const addOn = item.addOns?.find((a) => a.id === addOnId);
      if (addOn) price += addOn.price;
    });
  }
  return price;
};

const getValidatedTableNumber = (restaurantId) => {
  if (typeof window === 'undefined') return '1';
  const urlParams = new URLSearchParams(window.location.search);
  const urlTable = urlParams.get('table');
  if (!restaurantId) return urlTable || '1';

  const sessionKey = `rms_table_${restaurantId}`;
  const storedTable = sessionStorage.getItem(sessionKey);

  // 1. If no active table in session, lock to the scanned URL table (fallback '1')
  if (!storedTable && urlTable) {
    sessionStorage.setItem(sessionKey, urlTable);
    return urlTable;
  }

  // 2. If stored table exists, ensure user cannot hijack another table just by changing URL
  if (storedTable && urlTable && storedTable !== urlTable) {
    console.warn(`Attempted table mismatch: active table is ${storedTable}, attempted ${urlTable}`);
    // Maintain the verified session table to protect against URL tampering
    return storedTable;
  }

  return storedTable || urlTable || '1';
};

// ============================================================
// MAIN SMART CONTAINER COMPONENT
// ============================================================
const App = () => {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  const [tableNumber, setTableNumber] = useState(() => getValidatedTableNumber(restaurant?.id));
  const [switchTablePrompt, setSwitchTablePrompt] = useState(null);

  // Extract brand colors
  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'nordic_oat';
  const defaultTemplate = CURATED_TEMPLATES.find((t) => t.id === templateId) || CURATED_TEMPLATES[0];
  const brandColors = restaurant?.brand_colors || defaultTemplate.colors;
  const primaryColor = brandColors.primary || defaultTemplate.colors.primary;
  const surfaceColor = brandColors.surface || defaultTemplate.colors.surface;
  const accentColor = brandColors.accent || defaultTemplate.colors.accent;
  const accentTextColor = brandColors.accent_text || defaultTemplate.colors.accent_text;

  // State
  const [activeTab, setActiveTab] = useState('menu');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([{ id: 'all', labelEn: 'All', labelAm: 'ሁሉም', iconName: 'SquaresFour' }]);
  const [menuItems, setMenuItems] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);

  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [kitchenStatusMap, setKitchenStatusMap] = useState({});
  const [kitchenNotes, setKitchenNotes] = useState('');
  const [payment, setPayment] = useState({
    method: null,
    status: 'unpaid',
    reference: '',
    uploadedReceiptName: null,
    verificationAttempts: 0,
    tip: 0,
  });
  const [foodDetail, setFoodDetail] = useState({
    item: null,
    quantity: 1,
    options: { addOns: [], notes: '' },
    editCartLineKey: null,
  });
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [showCartModal, setShowCartModal] = useState(false);
  const [showFoodDetailModal, setShowFoodDetailModal] = useState(false);
  const [showOrderConfirmation, setShowOrderConfirmation] = useState(false);
  const [selectedOrderForConfirm, setSelectedOrderForConfirm] = useState(null);
  const [showCallWaiterModal, setShowCallWaiterModal] = useState(false);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [waiterCalledSuccess, setWaiterCalledSuccess] = useState(false);
  const [waiterPaymentNotified, setWaiterPaymentNotified] = useState(false);
  const [billCallSent, setBillCallSent] = useState(false);
  const [hasActiveBillCall, setHasActiveBillCall] = useState(false);
  const [lastCallTime, setLastCallTime] = useState(0);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [showPaymentAccountModal, setShowPaymentAccountModal] = useState(false);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState(null);
  const [showPaymentVerification, setShowPaymentVerification] = useState(false);
  const [paymentVerificationType, setPaymentVerificationType] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptOrders, setReceiptOrders] = useState([]);
  const [lastSettledOrders, setLastSettledOrders] = useState([]);
  const [showLiveStatusModal, setShowLiveStatusModal] = useState(false);

  // Current Table Session Order Tracking
  const sessionOrderIdsRef = useRef(new Set());
  const lastSettledBatchTimeRef = useRef(null);
  const lastSettledOrdersRef = useRef([]);

  useEffect(() => {
    if (!restaurant?.id || !tableNumber) return;
    try {
      const stored = sessionStorage.getItem(`rms_session_orders_${restaurant.id}_${tableNumber}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => sessionOrderIdsRef.current.add(id));
        }
      }
    } catch (e) {
      console.warn('Could not restore session order IDs:', e);
    }
  }, [restaurant?.id, tableNumber]);

  const recordSessionOrderIds = useCallback((ids) => {
    if (!restaurant?.id || !tableNumber || !ids) return;
    const list = Array.isArray(ids) ? ids : [ids];
    let changed = false;
    list.filter(Boolean).forEach((id) => {
      if (!sessionOrderIdsRef.current.has(id)) {
        sessionOrderIdsRef.current.add(id);
        changed = true;
      }
    });

    const startKey = `rms_session_start_${restaurant.id}_${tableNumber}`;
    if (!sessionStorage.getItem(startKey)) {
      sessionStorage.setItem(startKey, new Date().toISOString());
    }

    if (changed) {
      try {
        sessionStorage.setItem(
          `rms_session_orders_${restaurant.id}_${tableNumber}`,
          JSON.stringify(Array.from(sessionOrderIdsRef.current))
        );
      } catch (e) {
        console.warn('Could not persist session order IDs:', e);
      }
    }
  }, [restaurant?.id, tableNumber]);

  // Modular Receipt Proof State
  const [showReceiptProofDrawer, setShowReceiptProofDrawer] = useState(false);
  const [proofRefCode, setProofRefCode] = useState('');
  const [proofReceiptFile, setProofReceiptFile] = useState(null);
  const [proofReceiptPreview, setProofReceiptPreview] = useState(null);
  const [isSubmittingProof, setIsSubmittingProof] = useState(false);

  const customerPaymentVerification =
    restaurant?.settings?.customer_payment_verification ||
    restaurant?.dna_config?.customer_payment_verification ||
    'call_only';

  // Translation helper
  const t = useCallback(
    (key) => translations[lang]?.[key] || translations.en[key] || key,
    [lang]
  );

  const getMenuItemById = useCallback((id) => menuItems.find((item) => item.id === id), [menuItems]);

  // Toast System
  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  // Handle URL Table vs Session Table Mismatch & Confirmation
  useEffect(() => {
    if (!restaurant?.id) return;
    const urlParams = new URLSearchParams(window.location.search);
    const urlTable = urlParams.get('table');
    const sessionKey = `rms_table_${restaurant.id}`;
    const storedTable = sessionStorage.getItem(sessionKey);

    if (storedTable && urlTable && storedTable !== urlTable) {
      // Check if user has active orders at current storedTable
      const hasActiveUnpaidOrders = orders.some(
        (o) => o.payment_status === 'unpaid' || o.payment_status === 'requested' || o.payment_status === 'pending_verification' || o.payment_status === 'rejected'
      );
      if (hasActiveUnpaidOrders) {
        setSwitchTablePrompt({ currentTable: storedTable, attemptedTable: urlTable });
      } else {
        // Safe to switch without modal since no order is active
        sessionStorage.setItem(sessionKey, urlTable);
        setTableNumber(urlTable);
      }
    } else if (!storedTable && urlTable) {
      sessionStorage.setItem(sessionKey, urlTable);
      setTableNumber(urlTable);
    }
  }, [restaurant?.id, orders]);

  const handleConfirmSwitchTable = useCallback((newTable) => {
    if (restaurant?.id) {
      sessionStorage.setItem(`rms_table_${restaurant.id}`, newTable);
    }
    setTableNumber(newTable);
    const url = new URL(window.location.href);
    url.searchParams.set('table', newTable);
    window.history.replaceState({}, '', url.toString());
    setSwitchTablePrompt(null);
    showToast(lang === 'am' ? `ወደ ጠረጴዛ ${newTable} ተቀይሯል` : `Switched to Table ${newTable}`, 'info');
  }, [restaurant?.id, lang, showToast]);

  const handleCancelSwitchTable = useCallback((stayTable) => {
    const url = new URL(window.location.href);
    url.searchParams.set('table', stayTable);
    window.history.replaceState({}, '', url.toString());
    setSwitchTablePrompt(null);
  }, []);

  // Fetch Menu Data
  useEffect(() => {
    if (!restaurant) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const [catRes, itemRes] = await Promise.all([
          supabase.from('categories').select('*').eq('restaurant_id', restaurant.id).order('display_order', { ascending: true }),
          supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_available', true)
        ]);
        let addonRes = { data: [] };
        if (itemRes.data && itemRes.data.length > 0) {
          const itemIds = itemRes.data.map((i) => i.id);
          addonRes = await supabase.from('menu_addons').select('*').in('menu_item_id', itemIds);
        }

        if (catRes.data) {
          const dynamicCats = catRes.data.map((c) => ({
            id: c.id,
            labelEn: c.name_en,
            labelAm: c.name_am,
            iconName: c.icon_name || 'LayoutGrid',
          }));
          setCategories([{ id: 'all', labelEn: 'All', labelAm: 'ሁሉም', iconName: 'SquaresFour' }, ...dynamicCats]);
        }

        if (itemRes.data) {
          const addonsByItem = (addonRes.data || []).reduce((acc, addon) => {
            if (!acc[addon.menu_item_id]) acc[addon.menu_item_id] = [];
            acc[addon.menu_item_id].push(addon);
            return acc;
          }, {});

          const mappedItems = itemRes.data.map((item) => {
            const desc = item.description || item.description_en || item.desc || '';
            const descAm = item.description_am || item.desc_am || '';
            const nameEn = item.name_en || item.name || '';
            const nameAm = item.name_am || item.nameAm || nameEn;

            return {
              ...item,
              id: item.id,
              name: nameEn,
              nameEn: nameEn,
              nameAm: nameAm,
              name_en: nameEn,
              name_am: nameAm,
              price: parseFloat(item.price) || 0,
              desc: desc,
              description: desc,
              description_en: item.description_en || desc,
              description_am: descAm,
              img: item.image_url || item.img || null,
              image_url: item.image_url || item.img || null,
              category: item.category_id,
              isPopular: item.is_popular,
              isAvailable: item.is_available,
              estimatedTime: item.estimated_prep_time || 15,
              addOns: (addonsByItem[item.id] || []).map((a) => ({
                id: a.id,
                name: a.name_en || a.name,
                price: parseFloat(a.price) || 0,
              })),
            };
          });
          setMenuItems(mappedItems);
        }

        const customList = Array.isArray(restaurant.custom_payment_methods)
          ? restaurant.custom_payment_methods.filter((c) => c.active !== false)
          : [];

        const rawMethods = restaurant.payment_methods || {};
        const standardKeys = Array.isArray(rawMethods)
          ? rawMethods
          : Object.keys(rawMethods).filter((k) => Boolean(rawMethods[k]));

        const standardMethods = standardKeys.map((pm) => {
          const normKey = pm.toLowerCase();
          const creds = restaurant.payment_credentials || {};

          let accNo = '';
          let accName = creds[normKey]?.account_name || creds[normKey]?.name || restaurant.name;

          if (normKey.includes('telebirr')) {
            accNo = creds.telebirr_no || creds.telebirr?.account_number || creds.telebirr?.account || '';
            accName = creds.telebirr_name || accName;
          } else if (normKey.includes('cbe')) {
            accNo = creds.cbe_no || creds.cbe?.account_number || creds.cbebirr?.account_number || '';
            accName = creds.cbe_name || accName;
          }

          return {
            id: pm,
            nameKey: pm,
            label: (normKey.includes('telebirr') && creds.telebirr_title) 
              ? creds.telebirr_title 
              : (normKey.includes('cbe') && creds.cbe_title) 
                ? creds.cbe_title 
                : (pm === 'cbebirr' ? 'CBE Birr' : pm.charAt(0).toUpperCase() + pm.slice(1)),
            accountName: accName,
            accountNumber: accNo,
            isCustom: false,
          };
        });

        const customFormatted = customList.map((c) => ({
          id: c.id || c.name.toLowerCase().replace(/\s+/g, '_'),
          nameKey: c.name,
          label: c.name,
          accountName: c.account_name || restaurant.name,
          accountNumber: c.account_no || '',
          isCustom: true,
        }));

        setPaymentMethods([...standardMethods, ...customFormatted]);
      } catch (err) {
        console.error('Error fetching menu data:', err);
        showToast('Error loading menu', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [restaurant, showToast]);

  const isWithin24Hours = (createdAt) => (Date.now() - new Date(createdAt).getTime()) <= 24 * 60 * 60 * 1000;

  // Fetch Active Orders for Table
  const fetchActiveOrders = useCallback(async () => {
    if (!restaurant?.id) return;

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('table_number', String(tableNumber))
      .not('status', 'in', '("cancelled","completed")')
      .in('payment_status', ['unpaid', 'requested', 'rejected', 'pending_verification'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching active orders:', error);
      return;
    }

    if (data) {
      const validData = data.filter(o => 
        isWithin24Hours(o.created_at) &&
        Array.isArray(o.items) && o.items.length > 0 && Number(o.total_amount) > 0
      );
      if (validData.length > 0) {
        recordSessionOrderIds(validData.map((o) => o.id));
        if (restaurant?.id && tableNumber) {
          const startKey = `rms_session_start_${restaurant.id}_${tableNumber}`;
          if (!sessionStorage.getItem(startKey)) {
            const sorted = [...validData].sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
            sessionStorage.setItem(startKey, sorted[0].created_at || new Date().toISOString());
          }
        }
      } else if (payment.status !== 'paid' && payment.status !== 'pending_verification') {
        sessionOrderIdsRef.current.clear();
        if (restaurant?.id && tableNumber) {
          sessionStorage.removeItem(`rms_session_orders_${restaurant.id}_${tableNumber}`);
          sessionStorage.removeItem(`rms_session_start_${restaurant.id}_${tableNumber}`);
        }
      }

      const getStepNumber = (status) => {
        if (['pending', 'received'].includes(status)) return 0;
        if (['preparing', 'in_prep'].includes(status)) return 1;
        if (status === 'ready') return 2;
        if (['served', 'completed'].includes(status)) return 3;
        return 0;
      };

      const mappedOrders = validData.map((o) => {
        const orderBilling = calculateOrderTotals({
          items: o.items || [],
          restaurant,
          tipAmount: Number(o.tip_amount ?? o.tip ?? 0)
        });
        const sub = Number(o.subtotal) > 0 ? Number(o.subtotal) : orderBilling.subtotal;
        const serv = Number(o.service_charge) > 0 ? Number(o.service_charge) : orderBilling.serviceCharge;
        const tx = Number(o.tax_amount) > 0 ? Number(o.tax_amount) : orderBilling.vat;
        const tipVal = Number(o.tip_amount ?? o.tip ?? 0);
        const finalAmount = orderBilling.grandTotal > 0 ? orderBilling.grandTotal : (parseFloat(o.total_amount) || 0);
        return {
          ...o,
          id: o.id,
          orderNumber: o.order_number || formatOrderRef(o.id),
          items: o.items || [],
          subtotal: sub,
          tax: tx,
          tax_amount: tx,
          serviceCharge: serv,
          service_charge: serv,
          tip: tipVal,
          tip_amount: tipVal,
          total: finalAmount,
          total_amount: finalAmount,
          status: typeof o.status === 'number' ? o.status : getStepNumber(o.status),
          rawStatus: o.status,
          paymentStatus: o.payment_status,
          payment_status: o.payment_status,
          payment_method: o.payment_method,
          paymentMethod: o.payment_method,
          receipt_url: o.receipt_url,
          receiptUrl: o.receipt_url,
          notes: o.notes,
          timestamp: o.created_at,
          estimatedTime: 15,
        };
      });

      setOrders((prev) => {
        const combined = [...(prev || []), ...mappedOrders];
        const uniqueMap = new Map();
        combined.forEach((o) => {
          if (o && o.id) uniqueMap.set(o.id, o);
        });
        return Array.from(uniqueMap.values());
      });

      const initialStatusMap = {};
      mappedOrders.forEach((o) => {
        initialStatusMap[o.id] = o.status;
      });
      setKitchenStatusMap(initialStatusMap);

      const rejectedOrder = validData.find(o => o.payment_status === 'rejected');
      if (rejectedOrder) {
        setPayment(prev => ({
          ...prev,
          status: 'rejected',
          rejectionReason: rejectedOrder.rejection_reason || ''
        }));
      }
    }

    // Check for pending bill call within the last 15 minutes (ignoring stale historical calls)
    try {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: callData } = await supabase
        .from('table_calls')
        .select('id, status, created_at, call_type, type')
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNumber))
        .in('call_type', ['bill', 'payment_ready'])
        .eq('status', 'pending')
        .gte('created_at', fifteenMinutesAgo)
        .order('created_at', { ascending: false })
        .limit(1);

      const hasRecentPendingBillCall = Boolean(callData && callData.length > 0);
      setHasActiveBillCall(hasRecentPendingBillCall);

      if (!data || data.length === 0 || data.every(o => o.payment_status === 'paid')) {
        setBillCallSent(false);
        setHasActiveBillCall(false);
        setWaiterPaymentNotified(false);
        if (data && data.length > 0 && data.every(o => o.payment_status === 'paid') && restaurant?.id) {
          sessionStorage.removeItem(`rms_table_${restaurant.id}`);
        }
      }
    } catch (callErr) {
      console.warn('Error checking recent pending bill call:', callErr);
    }
  }, [restaurant?.id, tableNumber]);

  // Visibility and Reconnection Sync (phone wake-up / Wi-Fi reconnection)
  useEffect(() => {
    const handleSyncOnWake = () => {
      if (document.visibilityState === 'visible' && restaurant?.id && tableNumber) {
        fetchActiveOrders();
      }
    };

    document.addEventListener('visibilitychange', handleSyncOnWake);
    window.addEventListener('online', handleSyncOnWake);

    return () => {
      document.removeEventListener('visibilitychange', handleSyncOnWake);
      window.removeEventListener('online', handleSyncOnWake);
    };
  }, [restaurant?.id, tableNumber, fetchActiveOrders]);

  // Realtime Orders
  useEffect(() => {
    if (!restaurant) return;

    fetchActiveOrders();

    const channelName = `public:orders:table_${tableNumber}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `table_number=eq.${tableNumber}`,
        },
        (payload) => {
          const row = payload.new || payload.old;
          if (String(row?.table_number) !== String(tableNumber)) return;
          if (row?.restaurant_id && String(row.restaurant_id) !== String(restaurant.id)) return;
          
          const getStepNumber = (status) => {
            if (['pending', 'received'].includes(status)) return 0;
            if (['preparing', 'in_prep'].includes(status)) return 1;
            if (status === 'ready') return 2;
            if (['served', 'completed'].includes(status)) return 3;
            return 0;
          };

          const formatOrder = (o) => {
            const sub = parseFloat(o.subtotal) || 0;
            let tx = parseFloat(o.tax_amount) || 0;
            const serv = parseFloat(o.service_charge) || 0;
            const tipVal = parseFloat(o.tip_amount ?? o.tip ?? 0);
            const rawTot = parseFloat(o.total_amount) || parseFloat(o.total) || 0;

            if (tx === 0 && sub > 0) {
              if (rawTot > (sub + serv + tipVal)) {
                tx = Math.round((rawTot - (sub + serv + tipVal) + Number.EPSILON) * 100) / 100;
              } else if (restaurant?.enable_tax !== false) {
                const rawTaxSetting = restaurant?.tax_rate ?? restaurant?.vat_percentage;
                const parsedTax = rawTaxSetting !== undefined && rawTaxSetting !== null && rawTaxSetting !== '' ? parseFloat(rawTaxSetting) : 26;
                const taxRateDecimal = parsedTax > 1 ? parsedTax / 100 : parsedTax;
                if (taxRateDecimal > 0) {
                  tx = Math.round(((sub + serv) * taxRateDecimal + Number.EPSILON) * 100) / 100;
                }
              }
            }

            const baseTot = (sub + tx + serv) > 0 ? (sub + tx + serv) : rawTot;
            const finalTot = baseTot + tipVal;
            const finalAmount = rawTot >= (baseTot + (tipVal > 0 ? tipVal * 0.95 : 0)) ? rawTot : finalTot;
            return {
              ...o,
              id: o.id,
              orderNumber: o.order_number || formatOrderRef(o.id),
              items: o.items || [],
              subtotal: sub,
              tax: tx,
              tax_amount: tx,
              serviceCharge: serv,
              service_charge: serv,
              tip: tipVal,
              tip_amount: tipVal,
              total: finalAmount,
              total_amount: finalAmount,
              status: typeof o.status === 'number' ? o.status : getStepNumber(o.status),
              rawStatus: o.status,
              paymentStatus: o.payment_status,
              payment_status: o.payment_status,
              payment_method: o.payment_method,
              paymentMethod: o.payment_method,
              receipt_url: o.receipt_url,
              receiptUrl: o.receipt_url,
              notes: o.notes,
              timestamp: o.created_at || new Date(),
              estimatedTime: 15,
            };
          };

          if (payload.eventType === 'INSERT') {
            const newOrder = payload.new;
            const isValid = Array.isArray(newOrder?.items) && newOrder.items.length > 0 && Number(newOrder.total_amount) > 0;
            if (!isValid || (newOrder?.created_at && !isWithin24Hours(newOrder.created_at))) return;
            if (newOrder?.id) {
              recordSessionOrderIds(newOrder.id);
            }
            if (newOrder?.status !== 'cancelled' && newOrder?.status !== 'completed' && newOrder?.payment_status !== 'paid') {
              const formatted = formatOrder(newOrder);
              setOrders((prev) => {
                const targetId = payload.new?.id || formatted.id;
                const exists = prev.some((o) => o.id === targetId);
                if (exists) {
                  return prev.map((o) => (o.id === targetId ? formatted : o));
                }
                return [...prev, formatted];
              });
              setKitchenStatusMap((prev) => ({
                ...prev,
                [newOrder.id]: formatted.status,
              }));
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new;
            if (updated?.payment_status === 'paid' || updated?.status === 'completed') {
              if (updated?.id) {
                recordSessionOrderIds(updated.id);
              }
              if (updated?.settled_at) {
                lastSettledBatchTimeRef.current = updated.settled_at;
              }
              if (restaurant?.id) {
                sessionStorage.removeItem(`rms_table_${restaurant.id}`);
              }
              setPayment((prev) => ({ ...prev, status: 'paid' }));
              setPaymentVerificationType('success');
              setShowPaymentVerification(true);
              setBillCallSent(false);
              setHasActiveBillCall(false);
              setWaiterPaymentNotified(false);
              showToast(
                lang === 'am' ? 'ክፍያዎ በካሸሩ ተረጋግጧል! እናመሰግናለን።' : 'Payment confirmed by cashier! Thank you.',
                'success',
                5000
              );

              // Immediately isolate current session orders before removing them
              setOrders((currentOrders) => {
                const sessionIds = Array.from(sessionOrderIdsRef.current || []);
                const matching = currentOrders.filter(
                  (o) => sessionIds.includes(o.id) || o.id === updated.id
                );
                const settledBatch = (matching.length > 0 ? matching : [updated]).map((o) =>
                  o.id === updated.id ? { ...o, ...updated, payment_status: 'paid' } : { ...o, payment_status: 'paid' }
                );
                setReceiptOrders(settledBatch);
                setLastSettledOrders(settledBatch);
                lastSettledOrdersRef.current = settledBatch;
                return currentOrders.filter((o) => o.id !== updated.id);
              });
              setKitchenStatusMap((prev) => {
                const copy = { ...prev };
                delete copy[updated.id];
                return copy;
              });
              return;
            } else if (updated?.payment_status === 'rejected') {
              setPayment((prev) => ({
                ...prev,
                status: 'rejected',
                rejectionReason: updated.rejection_reason || ''
              }));
              setPaymentVerificationType('rejected');
              setShowPaymentVerification(true);
              setBillCallSent(false);
              setHasActiveBillCall(false);
              setWaiterPaymentNotified(false);
              showToast(
                lang === 'am'
                  ? `ክፍያ ውድቅ ተደርጓል: ${updated.rejection_reason || 'እባክዎ እንደገና ይሞክሩ'}`
                  : `Payment rejected: ${updated.rejection_reason || 'Please try again'}`,
                'error',
                6000
              );
            }

            const isValid = Array.isArray(updated?.items) && updated.items.length > 0 && Number(updated.total_amount) > 0;
            if (updated?.status === 'cancelled' || updated?.status === 'completed' || updated?.payment_status === 'paid' || !isValid) {
              setOrders((prev) => prev.filter((o) => o.id !== updated.id));
              setKitchenStatusMap((prev) => {
                const copy = { ...prev };
                delete copy[updated.id];
                return copy;
              });
              return;
            }

            const formatted = formatOrder(updated);
            setOrders((prev) => {
              const targetId = payload.new?.id || formatted.id;
              const exists = prev.some((o) => o.id === targetId);
              if (exists) {
                return prev.map((o) => (o.id === targetId ? formatted : o));
              }
              return [...prev, formatted];
            });

            setKitchenStatusMap((prev) => ({
              ...prev,
              [updated.id]: typeof updated.status === 'number' ? updated.status : getStepNumber(updated.status),
            }));

            if (updated?.status === 'ready') {
              showToast('Order is ready to be served!', 'success');
            }
          } else if (payload.eventType === 'DELETE') {
            if (payload.old?.id) {
              setOrders((prev) => prev.filter((o) => o.id !== payload.old.id));
              setKitchenStatusMap((prev) => {
                const copy = { ...prev };
                delete copy[payload.old.id];
                return copy;
              });
            }
          }
        }
      )
      .subscribe();

    const callsChannelName = `table_calls_${restaurant.id}_table_${tableNumber || 1}_${crypto?.randomUUID?.() || Date.now()}`;
    const callsChannel = supabase
      .channel(callsChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'table_calls',
          filter: `restaurant_id=eq.${restaurant.id}&table_number=eq.${tableNumber}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            if (payload.new?.status === 'pending' && (payload.new?.call_type === 'bill' || payload.new?.type === 'payment_ready')) {
              setHasActiveBillCall(true);
            }
          } else if (payload.eventType === 'UPDATE') {
            if (payload.new?.status === 'resolved' || payload.new?.status === 'completed') {
              setHasActiveBillCall(false);
              setBillCallSent(false);
              setWaiterPaymentNotified(false);
            }
          } else if (payload.eventType === 'DELETE') {
            setHasActiveBillCall(false);
            setBillCallSent(false);
            setWaiterPaymentNotified(false);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(callsChannel);
    };
  }, [restaurant, tableNumber, showToast, lang, fetchActiveOrders]);

  // Filtering
  const getFilteredMenuItems = useCallback(() => {
    let items = [...menuItems];
    if (selectedCategory === 'popular') {
      items = items.filter((i) => i.isPopular);
    } else if (selectedCategory !== 'all') {
      items = items.filter((i) => i.category === selectedCategory);
    }
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      items = items.filter(
        (i) =>
          (i.nameEn || i.name || '').toLowerCase().includes(query) ||
          (i.nameAm || i.name_am || '').includes(query) ||
          (i.description || i.desc || '').toLowerCase().includes(query) ||
          (i.description_am || '').includes(query)
      );
    }
    return items;
  }, [selectedCategory, searchQuery, menuItems]);

  // Cart Management
  const findCartLineIndex = useCallback(
    (key) => cart.findIndex((line) => line.key === key),
    [cart]
  );

  const addToCart = useCallback(
    (target, quantity = 1, options = {}) => {
      const itemId = typeof target === 'object' && target !== null ? target.id : target;
      const item = getMenuItemById(itemId);
      if (!item || !item.isAvailable) {
        showToast(t('itemUnavailable'), 'error');
        return;
      }
      const actualQty = typeof quantity === 'number' && quantity > 0 ? quantity : 1;
      const actualOptions = typeof options === 'object' && options !== null ? options : {};
      const key = generateCartLineKey(itemId, actualOptions);
      const existingIndex = findCartLineIndex(key);
      if (existingIndex >= 0) {
        const newCart = [...cart];
        newCart[existingIndex].quantity += actualQty;
        setCart(newCart);
      } else {
        setCart([
          ...cart,
          {
            key,
            itemId,
            quantity: actualQty,
            options: { ...actualOptions, addOns: actualOptions.addOns ? [...actualOptions.addOns] : [] },
            unitPrice: calculateUnitPrice(item, actualOptions),
          },
        ]);
      }
      const itemName = lang === 'en' ? item.nameEn : item.nameAm;
      showToast(`${itemName} ${t('itemAdded')} (${actualQty}x)`, 'success');
    },
    [cart, findCartLineIndex, lang, showToast, t, getMenuItemById]
  );

  const updateCartLineQuantity = useCallback(
    (key, delta) => {
      const index = findCartLineIndex(key);
      if (index === -1) return;
      const newCart = [...cart];
      const newQty = newCart[index].quantity + delta;
      if (newQty <= 0) {
        newCart.splice(index, 1);
      } else {
        newCart[index].quantity = newQty;
      }
      setCart(newCart);
    },
    [cart, findCartLineIndex]
  );

  const removeCartLine = useCallback(
    (key) => {
      setCart(cart.filter((line) => line.key !== key));
    },
    [cart]
  );

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const editCartLine = useCallback(
    (key) => {
      const line = cart.find((l) => l.key === key);
      if (!line) return;
      const item = getMenuItemById(line.itemId);
      if (!item) return;
      setFoodDetail({
        item,
        quantity: line.quantity,
        options: {
          addOns: line.options.addOns ? [...line.options.addOns] : [],
          notes: line.options.notes || '',
        },
        editCartLineKey: key,
      });
      setCart(cart.filter((l) => l.key !== key));
      setShowFoodDetailModal(true);
    },
    [cart, getMenuItemById]
  );

  const decrementAnyCartLine = useCallback(
    (itemId) => {
      const line = cart.find((l) => l.itemId === itemId);
      if (line) {
        updateCartLineQuantity(line.key, -1);
      }
    },
    [cart, updateCartLineQuantity]
  );

  // Food detail modal actions
  const openFoodDetailModal = useCallback(
    (itemId, editCartLineKey = null) => {
      const item = getMenuItemById(itemId);
      if (!item || !item.isAvailable) {
        showToast(t('itemUnavailable'), 'error');
        return;
      }
      setFoodDetail({
        item,
        quantity: 1,
        options: { addOns: [], notes: '' },
        editCartLineKey,
      });
      setShowFoodDetailModal(true);
    },
    [showToast, t, getMenuItemById]
  );

  const closeFoodDetailModal = useCallback(() => {
    setShowFoodDetailModal(false);
    setFoodDetail({ item: null, quantity: 1, options: { addOns: [], notes: '' }, editCartLineKey: null });
  }, []);

  const toggleAddOn = useCallback((addOnId) => {
    setFoodDetail((prev) => {
      const addOns = prev.options.addOns || [];
      const idx = addOns.indexOf(addOnId);
      const newAddOns = idx >= 0 ? addOns.filter((a) => a !== addOnId) : [...addOns, addOnId];
      return { ...prev, options: { ...prev.options, addOns: newAddOns } };
    });
  }, []);

  const updateFoodDetailQty = useCallback((delta) => {
    setFoodDetail((prev) => {
      const next = prev.quantity + delta;
      if (next >= 1 && next <= 20) {
        return { ...prev, quantity: next };
      }
      return prev;
    });
  }, []);

  const addDetailedItemToCart = useCallback(() => {
    const item = foodDetail.item;
    if (!item) return;
    const qty = foodDetail.quantity;
    const options = {
      addOns: foodDetail.options.addOns || [],
      notes: foodDetail.options.notes || '',
    };
    addToCart(item.id, qty, options);
    closeFoodDetailModal();
  }, [foodDetail, addToCart, closeFoodDetailModal]);

  // Cart Modal
  const openCartModal = useCallback(() => setShowCartModal(true), []);
  const closeCartModal = useCallback(() => setShowCartModal(false), []);

  // Order Submission
  const confirmAndSendOrder = useCallback(async () => {
    if (isSubmittingOrder) return;
    if (cart.length === 0) {
      showToast('Your cart is empty', 'warning');
      return;
    }
    if (!restaurant) return;

    setIsSubmittingOrder(true);

    try {
      const orderItems = cart.map((line) => {
        const item = getMenuItemById(line.itemId);
        return {
          itemId: item.id,
          nameEn: item.nameEn,
          nameAm: item.nameAm,
          qty: line.quantity,
          unitPrice: line.unitPrice,
          lineTotal: line.unitPrice * line.quantity,
          options: { ...line.options },
          img: item.img,
        };
      });

      const orderBilling = calculateOrderTotals({
        items: orderItems,
        restaurant
      });
      const subtotal = orderBilling.subtotal;
      const calculatedService = orderBilling.serviceCharge;
      const calculatedTax = orderBilling.vat;
      const calculatedTotal = orderBilling.grandTotal;

      const notes = kitchenNotes.trim() || null;

      const orderSource = 'customer';
      const idempotencyKey = `${orderSource}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const formattedItems = cart.map((line) => {
        const item = getMenuItemById(line.itemId);
        return {
          id: line.itemId,
          name: item?.nameEn || item?.name || 'Item',
          price: Number(line.unitPrice || item?.price || 0),
          quantity: Number(line.quantity),
          options: line.options || {},
          specialInstructions: line.options?.notes || kitchenNotes.trim() || '',
          selectedAddonIds: line.options?.addOns || []
        };
      });

      const diningSessionObj = typeof diningSession !== 'undefined' ? diningSession : null;

      const { data, error } = await supabase.rpc('create_verified_order', {
        p_restaurant_id: restaurant.id,
        p_table_number: String(tableNumber),
        p_session_id: diningSessionObj?.session_id || null,
        p_items: formattedItems,
        p_order_source: orderSource,
        p_idempotency_key: idempotencyKey
      });

      if (error) {
        console.error('Failed to create verified order:', error);
        alert('Order submission failed: ' + error.message);
        setIsSubmittingOrder(false);
        return;
      }

      const createdOrder = (Array.isArray(data) ? data[0] : data) || {};
      const createdId = createdOrder.id || (typeof data === 'string' ? data : `ord_${Date.now()}`);

      const dbSubtotal = orderBilling.subtotal;
      const dbService = orderBilling.serviceCharge;
      const dbTax = orderBilling.vat;
      const dbTotal = orderBilling.grandTotal;

      try {
        await supabase
          .from('orders')
          .update({
            subtotal: dbSubtotal,
            service_charge: dbService,
            tax_amount: dbTax,
            total_amount: dbTotal,
            total: dbTotal,
            tax_mode: orderBilling.taxMode
          })
          .eq('id', createdId);
      } catch (syncErr) {
        console.warn('Could not sync exact unified totals to order:', syncErr);
      }

      const newOrder = {
        id: createdId,
        orderNumber: createdOrder.order_number || formatOrderRef(createdId),
        items: orderItems,
        subtotal: dbSubtotal,
        tax: dbTax,
        tax_amount: dbTax,
        serviceCharge: dbService,
        service_charge: dbService,
        tip: 0,
        tip_amount: 0,
        total: dbTotal,
        total_amount: dbTotal,
        status: 0,
        payment_status: 'unpaid',
        paymentStatus: 'unpaid',
        notes,
        timestamp: createdOrder.created_at || new Date(),
        estimatedTime: Math.max(...orderItems.map((oi) => getMenuItemById(oi.itemId)?.estimatedTime || 15)),
      };

      recordSessionOrderIds(createdId);

      setOrders((prev) => {
        const combined = [newOrder, ...prev];
        const uniqueMap = new Map();
        combined.forEach((o) => {
          if (o && o.id) uniqueMap.set(o.id, o);
        });
        return Array.from(uniqueMap.values());
      });
      setKitchenStatusMap((prev) => ({ ...prev, [createdId]: 0 }));
      setCart([]);
      setIsSubmittingOrder(false);
      closeCartModal();

      showToast(`Order sent to kitchen!`, 'success', 4000);
    } catch (err) {
      console.error('Error submitting order:', err);
      showToast(t('orderFailed'), 'error');
      setIsSubmittingOrder(false);
    }
  }, [
    cart,
    isSubmittingOrder,
    restaurant,
    tableNumber,
    t,
    kitchenNotes,
    closeCartModal,
    showToast,
    getMenuItemById,
  ]);

  // Order cancellation
  const handleCancelOrder = useCallback(
    async (orderId) => {
      const targetOrder = orders.find(o => o.id === orderId);
      if (
        targetOrder && 
        (targetOrder.payment_status === 'pending_verification' || 
         targetOrder.payment_status === 'paid' || 
         targetOrder.paymentStatus === 'pending_verification' || 
         targetOrder.paymentStatus === 'paid')
      ) {
        alert(lang === 'am' ? 'ይህ ትዕዛዝ በክፍያ ሂደት ላይ ስለሆነ ሊሰረዝ አይችልም።' : 'This order cannot be cancelled as payment is already in progress or completed.');
        return;
      }
      if (targetOrder && targetOrder.status !== 0 && targetOrder.rawStatus !== 'pending') {
        alert(lang === 'am' ? 'ይህ ትዕዛዝ አስቀድሞ በኩሽና ውስጥ እየተዘጋጀ ነው። እባክዎ እንዲሰረዝ አስተናጋጅዎን ይጠይቁ።' : 'This order is already being prepared in the kitchen. Please ask your waiter to cancel it.');
        return;
      }

      if (!window.confirm(lang === 'am' ? 'ትዕዛዙን መሰረዝ ይፈልጋሉ?' : 'Are you sure you want to cancel this order?'))
        return;

      let { error } = await supabase
        .from('orders')
        .update({ 
          status: 'cancelled',
          payment_status: 'cancelled',
          cancelled_at: new Date().toISOString() 
        })
        .eq('id', orderId)
        .in('status', ['pending', 'received']);

      if (error) {
        // Fallback for check constraint issues on payment_status
        const fallbackRes = await supabase
          .from('orders')
          .update({ 
            status: 'cancelled',
            cancelled_at: new Date().toISOString() 
          })
          .eq('id', orderId)
          .in('status', ['pending', 'received']);
        error = fallbackRes.error;
      }

      if (error) {
        alert('Could not cancel order: ' + error.message);
      } else {
        setOrders((prev) => prev.filter((o) => o.id !== orderId));
        setKitchenStatusMap((prev) => {
          const copy = { ...prev };
          delete copy[orderId];
          return copy;
        });
        showToast(lang === 'am' ? 'ትዕዛዙ ተሰርዟል' : 'Order cancelled', 'info');
      }
    },
    [lang, showToast, orders]
  );

  const switchTab = useCallback((tab) => {
    setActiveTab(tab);
  }, []);

  // Payments
  const selectPayment = useCallback((method) => {
    setPayment((prev) => ({ ...prev, method, status: 'unpaid' }));
    if (method !== 'cash') {
      setSelectedPaymentMethodId(method);
    } else {
      setSelectedPaymentMethodId(null);
    }
  }, []);

  const closePaymentAccountModal = useCallback(() => {
    setShowPaymentAccountModal(false);
    setSelectedPaymentMethodId(null);
  }, []);

  const copyAccountNumber = useCallback(
    async (number) => {
      const success = await copyTextToClipboard(number);
      if (success) {
        showToast(t('copied'), 'success');
        setTimeout(() => closePaymentAccountModal(), 1000);
      } else {
        showToast(t('couldNotCopy'), 'error');
      }
    },
    [showToast, t, closePaymentAccountModal]
  );

  const getTotalDue = useCallback(() => {
    const uniqueOrders = Array.from(
      new Map((orders || []).filter(Boolean).map((o) => [o.id, o])).values()
    );
    const billing = calculateBatchTotals({
      orders: uniqueOrders,
      restaurant,
      tipAmount: Number(payment.tip || 0)
    });
    return billing.grandTotal;
  }, [orders, payment.tip, restaurant]);

  const submitCallOnlyPayment = useCallback(async () => {
    if (!restaurant?.id || !tableNumber) return;
    setIsSubmittingPayment(true);
    const selectedMethod = payment.method;

    try {
      const tipAmount = Number(payment.tip || 0);
      const validOrders = orders.filter(o => 
        Array.isArray(o.items) && o.items.length > 0 && Number(o.total || o.total_amount) > 0
      );
      const orderIds = validOrders.map((o) => o.id);
      recordSessionOrderIds(orderIds);

      let effectiveTax = 0;
      let updatedTotal = 0;

      if (validOrders.length > 0) {
        // Attach the tip to the primary/first active order of the session
        const firstOrder = validOrders[0];
        const restOrders = validOrders.slice(1);

        const primaryBilling = calculateOrderTotals({
          items: Array.isArray(firstOrder.items) && firstOrder.items.length > 0
            ? firstOrder.items
            : [{ price: Number(firstOrder.subtotal || 0), quantity: 1 }],
          restaurant,
          tipAmount
        });

        await supabase
          .from('orders')
          .update({
            payment_status: 'requested',
            payment_method: selectedMethod,
            tip_amount: primaryBilling.tip,
            tip: primaryBilling.tip,
            tax_amount: primaryBilling.vat,
            service_charge: primaryBilling.serviceCharge,
            total_amount: primaryBilling.grandTotal,
            total: primaryBilling.grandTotal,
            tax_mode: primaryBilling.taxMode,
            updated_at: new Date().toISOString()
          })
          .eq('id', firstOrder.id)
          .eq('restaurant_id', restaurant.id);

        if (restOrders.length > 0) {
          await supabase
            .from('orders')
            .update({
              payment_status: 'requested',
              payment_method: selectedMethod,
              tip_amount: 0,
              tip: 0,
              updated_at: new Date().toISOString()
            })
            .in('id', restOrders.map(o => o.id))
            .eq('restaurant_id', restaurant.id);
        }

        setOrders((prev) => prev.map((o, idx) => {
          if (idx === 0) {
            return {
              ...o,
              paymentStatus: 'requested',
              payment_status: 'requested',
              tax: primaryBilling.vat,
              tax_amount: primaryBilling.vat,
              serviceCharge: primaryBilling.serviceCharge,
              service_charge: primaryBilling.serviceCharge,
              tip: primaryBilling.tip,
              tip_amount: primaryBilling.tip,
              total: primaryBilling.grandTotal,
              total_amount: primaryBilling.grandTotal
            };
          }
          return {
            ...o,
            paymentStatus: 'requested',
            payment_status: 'requested',
            tip: 0,
            tip_amount: 0
          };
        }));
      }

      await supabase.from('table_calls').insert({
        restaurant_id: restaurant.id,
        table_number: String(tableNumber),
        call_type: 'bill',
        type: 'payment_ready',
        status: 'pending',
        notes: `Customer ready to pay via ${selectedMethod}`,
        created_at: new Date().toISOString(),
      });

      setBillCallSent(true);
      setHasActiveBillCall(true);
      setWaiterPaymentNotified(true);
      setWaiterCalledSuccess(true);
      setTimeout(() => setWaiterCalledSuccess(false), 6000);
      showToast?.(
        lang === 'am'
          ? 'አስተናጋጅ ተጠርቷል! እባክዎ የማረጋገጫ ስክሪንዎን ለአስተናጋጁ ያሳዩ ወይም ጥሬ ገንዘብ ይስጡ።'
          : 'Waiter has been notified! Please show your confirmation screen or hand cash to your server.',
        'success',
        6000
      );
    } catch (err) {
      console.error('Payment request error:', err);
      showToast?.(
        lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም::' : 'Could not alert server. Please try again.',
        'error'
      );
    } finally {
      setIsSubmittingPayment(false);
    }
  }, [restaurant?.id, tableNumber, payment.method, payment.tip, orders, lang, showToast]);

  const handlePayAndCallWaiter = useCallback(async () => {
    if (!restaurant?.id || !tableNumber) {
      showToast?.(lang === 'am' ? 'የጠረጴዛ መረጃ አልተገኘም' : 'Table information missing', 'error');
      return;
    }
    if (!payment.method) {
      showToast?.(lang === 'am' ? 'እባክዎ የክፍያ ዘዴ ይምረጡ' : 'Please select a payment method', 'warning');
      return;
    }

    // Conditional: If restaurant requires receipt proof for digital payments, open drawer
    if (customerPaymentVerification === 'receipt_proof' && payment.method !== 'cash') {
      setShowReceiptProofDrawer(true);
      return;
    }

    // Otherwise streamlined call_only flow
    await submitCallOnlyPayment();
  }, [restaurant?.id, tableNumber, payment.method, customerPaymentVerification, submitCallOnlyPayment, lang, showToast]);

  const handleReceiptUpload = async (file) => {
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

    // Generate non-colliding file path scoped by restaurant and timestamp
    const fileExt = file.name.split('.').pop();
    const filePath = `${restaurant.id}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { data, error } = await supabase.storage
      .from('payment-receipts')
      .upload(filePath, file);

    if (error) {
      console.error('Failed to upload receipt:', error);
      alert('Upload failed: ' + error.message);
      return;
    }

    return data.path;
  };

  const handleSubmitReceiptProof = useCallback(async () => {
    if (!restaurant?.id || !tableNumber) return;
    if (!payment.method) {
      showToast?.(lang === 'am' ? 'እባክዎ የክፍያ ዘዴ ይምረጡ' : 'Please select a payment method', 'warning');
      return;
    }

    if (!proofReceiptFile && !proofRefCode.trim()) {
      showToast?.(
        lang === 'am'
          ? 'እባክዎ የማጣቀሻ ቁጥር ያስገቡ ወይም ደረሰኝ ይስቀሉ'
          : 'Please enter transaction reference or upload receipt screenshot',
        'warning'
      );
      return;
    }

    setIsSubmittingProof(true);
    const selectedMethod = payment.method;

    try {
      let receiptUrl = null;
      if (proofReceiptFile) {
        const uploadedPath = await handleReceiptUpload(proofReceiptFile);
        if (!uploadedPath) {
          setIsSubmittingProof(false);
          return;
        }
        const { data: publicData } = supabase.storage
          .from('payment-receipts')
          .getPublicUrl(uploadedPath);
        receiptUrl = publicData?.publicUrl || uploadedPath;
      }

      const tipAmount = Number(payment.tip || 0);
      const validOrders = orders.filter(o => 
        Array.isArray(o.items) && o.items.length > 0 && Number(o.total || o.total_amount) > 0
      );
      const orderIds = validOrders.map((o) => o.id);
      recordSessionOrderIds(orderIds);

      const updatePayload = {
        payment_status: 'pending_verification',
        payment_method: selectedMethod,
        payment_reference: proofRefCode.trim() || null,
        receipt_url: receiptUrl,
        collected_by_waiter: null,
        updated_at: new Date().toISOString()
      };

      let effectiveTax = 0;
      let updatedTotal = 0;

      if (validOrders.length > 0) {
        const firstOrder = validOrders[0];
        const restOrders = validOrders.slice(1);

        const primaryBilling = calculateOrderTotals({
          items: Array.isArray(firstOrder.items) && firstOrder.items.length > 0
            ? firstOrder.items
            : [{ price: Number(firstOrder.subtotal || 0), quantity: 1 }],
          restaurant,
          tipAmount
        });

        await supabase
          .from('orders')
          .update({
            ...updatePayload,
            tip_amount: primaryBilling.tip,
            tip: primaryBilling.tip,
            tax_amount: primaryBilling.vat,
            service_charge: primaryBilling.serviceCharge,
            total_amount: primaryBilling.grandTotal,
            total: primaryBilling.grandTotal,
            tax_mode: primaryBilling.taxMode
          })
          .eq('id', firstOrder.id)
          .eq('restaurant_id', restaurant.id);

        if (restOrders.length > 0) {
          await supabase
            .from('orders')
            .update({
              ...updatePayload,
              tip_amount: 0,
              tip: 0
            })
            .in('id', restOrders.map(o => o.id))
            .eq('restaurant_id', restaurant.id);
        }
      }

      await supabase.from('table_calls').insert({
        restaurant_id: restaurant.id,
        table_number: String(tableNumber),
        call_type: 'bill',
        type: 'payment_ready',
        status: 'pending',
        notes: `Customer submitted payment proof via ${selectedMethod}${proofRefCode.trim() ? ` (Ref: ${proofRefCode.trim()})` : ''}`,
        created_at: new Date().toISOString(),
      });

      setPayment((prev) => ({
        ...prev,
        reference: proofRefCode.trim(),
        uploadedReceiptName: proofReceiptFile?.name || null
      }));

      setShowReceiptProofDrawer(false);
      setBillCallSent(true);
      setHasActiveBillCall(true);
      setWaiterPaymentNotified(true);
      setOrders((prev) => prev.map((o, idx) => {
        if (idx === 0) {
          return {
            ...o,
            paymentStatus: 'pending_verification',
            payment_status: 'pending_verification',
            tax: effectiveTax || Number(o.tax_amount || o.tax || 0),
            tax_amount: effectiveTax || Number(o.tax_amount || o.tax || 0),
            tip: tipAmount,
            tip_amount: tipAmount,
            total: updatedTotal || (Number(o.total_amount || 0) + tipAmount),
            total_amount: updatedTotal || (Number(o.total_amount || 0) + tipAmount)
          };
        }
        return {
          ...o,
          paymentStatus: 'pending_verification',
          payment_status: 'pending_verification',
          tip: 0,
          tip_amount: 0
        };
      }));
      setWaiterCalledSuccess(true);
      setTimeout(() => setWaiterCalledSuccess(false), 6000);
      setPaymentVerificationType('pending');
      setShowPaymentVerification(true);
      showToast?.(
        lang === 'am'
          ? 'የክፍያ ማረጋገጫ ተልኳል! አስተናጋጅ እና ገንዘብ ተቀባይ እንዲያረጋግጡ ተጠርተዋል::'
          : 'Payment proof submitted! Your server and cashier have been alerted to verify.',
        'success',
        6000
      );
    } catch (err) {
      console.error('Error submitting payment proof:', err);
      showToast?.(
        lang === 'am' ? 'ክፍያ ማረጋገጥ አልተቻለም:: እባክዎ እንደገና ይሞክሩ::' : 'Could not submit payment proof. Please try again.',
        'error'
      );
    } finally {
      setIsSubmittingProof(false);
    }
  }, [restaurant?.id, tableNumber, payment.method, payment.tip, proofRefCode, proofReceiptFile, orders, lang, showToast]);

  const closePaymentVerification = useCallback(() => {
    setShowPaymentVerification(false);
    setPaymentVerificationType('');
  }, []);

  const handleClearPaymentRejection = useCallback(async () => {
    setPayment((prev) => ({
      ...prev,
      status: 'unpaid',
      reference: '',
      rejectionReason: '',
      uploadedReceiptName: null,
    }));
    setShowPaymentVerification(false);
    setPaymentVerificationType('');
    setBillCallSent(false);
    setHasActiveBillCall(false);
    setWaiterPaymentNotified(false);

    setOrders((prev) =>
      prev.map((o) =>
        (o.payment_status === 'rejected' || o.paymentStatus === 'rejected')
          ? { ...o, payment_status: 'unpaid', paymentStatus: 'unpaid', rejection_reason: null }
          : o
      )
    );

    if (restaurant?.id && tableNumber) {
      try {
        await supabase
          .from('orders')
          .update({
            payment_status: 'unpaid',
            receipt_url: null,
            rejection_reason: null,
            updated_at: new Date().toISOString()
          })
          .eq('restaurant_id', restaurant.id)
          .eq('table_number', String(tableNumber))
          .eq('payment_status', 'rejected');
      } catch (err) {
        console.warn('Error resetting rejected orders in DB:', err);
      }
    }

    setActiveTab('bill');
  }, [restaurant?.id, tableNumber]);

  const resolveFinalPaidReceiptOrders = useCallback(async (targetOrderId = null, targetSettledTime = null) => {
    if (!restaurant?.id || !tableNumber) return [];

    const storedIdsStr = sessionStorage.getItem(`rms_session_orders_${restaurant.id}_${tableNumber}`);
    let storedIds = [];
    try {
      storedIds = storedIdsStr ? JSON.parse(storedIdsStr) : [];
    } catch (e) {
      storedIds = [];
    }

    const currentSessionIds = Array.from(new Set([
      ...Array.from(sessionOrderIdsRef.current || []),
      ...(Array.isArray(storedIds) ? storedIds : []),
      ...(targetOrderId ? [targetOrderId] : [])
    ])).filter(Boolean);

    let finalOrders = [];

    // 1. Primary strategy: Query strictly for the active session order IDs tracked in this dining session
    if (currentSessionIds.length > 0) {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNumber))
        .in('id', currentSessionIds)
        .order('created_at', { ascending: true });

      if (!error && data && data.length > 0) {
        const paidOrders = data.filter(
          (o) =>
            (o.payment_status === 'paid' || o.status === 'completed') &&
            Array.isArray(o.items) &&
            o.items.length > 0 &&
            Number(o.total_amount || o.total) > 0
        );
        if (paidOrders.length > 0) {
          finalOrders = paidOrders;
        }
      }
    }

    // 2. Secondary strategy: If sessionOrderIds is empty or yields no match, take ONLY the single most recently settled order/batch settled within the last 2 minutes
    if (finalOrders.length === 0) {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', String(tableNumber))
        .eq('payment_status', 'paid')
        .order('settled_at', { ascending: false, nullsFirst: false })
        .order('updated_at', { ascending: false })
        .limit(10);

      if (!error && data && data.length > 0) {
        const now = Date.now();
        const twoMinutesAgo = now - 2 * 60 * 1000;
        // Strictly filter for orders settled within the last 2 minutes
        const recentOrders = data.filter((o) => {
          const time = new Date(o.settled_at || o.updated_at || o.created_at || 0).getTime();
          return (
            time >= twoMinutesAgo &&
            Array.isArray(o.items) &&
            o.items.length > 0 &&
            Number(o.total_amount || o.total) > 0
          );
        });

        if (recentOrders.length > 0) {
          const refTime = targetSettledTime
            ? new Date(targetSettledTime).getTime()
            : new Date(recentOrders[0].settled_at || recentOrders[0].updated_at).getTime();

          const batch = recentOrders.filter((o) => {
            const t = new Date(o.settled_at || o.updated_at).getTime();
            return Math.abs(t - refTime) <= 5000;
          });

          finalOrders = batch.length > 0 ? batch : [recentOrders[0]];
        }
      }
    }

    // 3. Fallback: Check in-memory orders for the matching session order
    if (finalOrders.length === 0 && orders.length > 0) {
      const matching = orders.filter(
        (o) =>
          (currentSessionIds.length === 0 || currentSessionIds.includes(o.id) || o.id === targetOrderId) &&
          Array.isArray(o.items) &&
          o.items.length > 0 &&
          Number(o.total_amount || o.total) > 0
      );
      if (matching.length > 0) {
        finalOrders = matching.map((o) => ({ ...o, payment_status: 'paid' }));
      }
    }

    if (finalOrders.length > 0) {
      setReceiptOrders(finalOrders);
      setLastSettledOrders(finalOrders);
      lastSettledOrdersRef.current = finalOrders;
    }

    return finalOrders;
  }, [restaurant?.id, tableNumber, orders]);

  const openReceiptModal = useCallback(async () => {
    if (payment.status !== 'paid') {
      showToast('Payment not confirmed yet', 'warning');
      return;
    }

    if (!restaurant?.id || !tableNumber) return;

    if (receiptOrders && receiptOrders.length > 0) {
      setShowReceiptModal(true);
      return;
    }

    if (lastSettledOrdersRef.current && lastSettledOrdersRef.current.length > 0) {
      setReceiptOrders(lastSettledOrdersRef.current);
      setShowReceiptModal(true);
      return;
    }

    const isolatedOrders = await resolveFinalPaidReceiptOrders(null, lastSettledBatchTimeRef.current);
    if (isolatedOrders && isolatedOrders.length > 0) {
      setReceiptOrders(isolatedOrders);
      setLastSettledOrders(isolatedOrders);
      lastSettledOrdersRef.current = isolatedOrders;
    }
    setShowReceiptModal(true);
  }, [payment.status, showToast, restaurant?.id, tableNumber, receiptOrders, resolveFinalPaidReceiptOrders]);

  const closeReceiptModal = useCallback(() => {
    setShowReceiptModal(false);
    sessionOrderIdsRef.current.clear();
    lastSettledBatchTimeRef.current = null;
    lastSettledOrdersRef.current = [];
    setReceiptOrders([]);
    setLastSettledOrders([]);
    setOrders([]);
    setPayment({ method: null, status: 'unpaid', tip: 0 });
    setBillCallSent(false);
    setHasActiveBillCall(false);
    setWaiterPaymentNotified(false);
    setShowPaymentVerification(false);
    setPaymentVerificationType('');

    if (restaurant?.id) {
      sessionStorage.removeItem(`rms_table_${restaurant.id}`);
      if (tableNumber) {
        sessionStorage.removeItem(`rms_session_orders_${restaurant.id}_${tableNumber}`);
        sessionStorage.removeItem(`rms_session_start_${restaurant.id}_${tableNumber}`);
      }
    }
  }, [restaurant?.id, tableNumber]);

  const setBillTip = useCallback((amount) => {
    setPayment((prev) => ({ ...prev, tip: parseFloat(amount) || 0 }));
  }, []);

  // Call Waiter
  const openCallWaiterModal = useCallback(() => setShowCallWaiterModal(true), []);
  const closeCallWaiterModal = useCallback(() => setShowCallWaiterModal(false), []);

  const notifyWaiter = useCallback(
    async (type) => {
      const now = Date.now();
      if (now - lastCallTime < 45000) {
        const remainingSeconds = Math.ceil((45000 - (now - lastCallTime)) / 1000);
        alert(`Please wait ${remainingSeconds}s before sending another request.`);
        return;
      }

      if (!restaurant?.id || !tableNumber) return;
      closeCallWaiterModal();

      const payload = {
        restaurant_id: restaurant.id,
        table_number: String(tableNumber),
        call_type: type,
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      try {
        const { error } = await supabase.from('table_calls').insert(payload);

        if (error) throw error;

        setLastCallTime(now);

        const reasonMap = {
          water: lang === 'am' ? 'ውሃ' : 'Water / Refill',
          bill: lang === 'am' ? 'ሂሳብ' : 'Bring Bill',
          service: lang === 'am' ? 'አስተናጋጅ' : 'Call Waiter',
          cleaning: lang === 'am' ? 'ማጽዳት' : 'Clean Table',
        };
        const reasonStr = reasonMap[type] || 'Server';
        showToast(`Server notified: ${reasonStr}`, 'success', 3000);

        setWaiterCalledSuccess(true);
        setTimeout(() => setWaiterCalledSuccess(false), 6000);
      } catch (err) {
        console.error('Error notifying waiter:', err);
        showToast(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም::' : 'Could not notify waiter. Please try again.', 'error');
      }
    },
    [lastCallTime, restaurant?.id, tableNumber, showToast, lang, closeCallWaiterModal]
  );

  const handleCallWaiter = useCallback(
    async (callType = 'service') => {
      const now = Date.now();
      if (now - lastCallTime < 45000) {
        const remainingSeconds = Math.ceil((45000 - (now - lastCallTime)) / 1000);
        alert(`Please wait ${remainingSeconds}s before sending another request.`);
        return;
      }

      if (isCallingWaiter) return;

      if (!restaurant?.id) {
        showToast?.(lang === 'am' ? 'የሬስቶራንቱ መረጃ አልተገኘም' : 'Restaurant information missing', 'error');
        return;
      }

      const currentTable = String(tableNumber || '1');
      const payload = {
        restaurant_id: restaurant.id,
        table_number: currentTable,
        call_type: callType,
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      try {
        setIsCallingWaiter(true);

        const { error } = await supabase.rpc('request_table_call', {
          p_restaurant_id: restaurant.id,
          p_table_number: currentTable,
          p_call_type: callType
        });

        if (error) throw error;

        setLastCallTime(now);
        setWaiterCalledSuccess(true);
        showToast?.(lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Server notified for your table!', 'success');

        setTimeout(() => {
          setWaiterCalledSuccess(false);
        }, 6000);
      } catch (err) {
        console.error('Call waiter error:', err);
        showToast?.(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም' : 'Failed to alert server. Please call directly.', 'error');
      } finally {
        setIsCallingWaiter(false);
      }
    },
    [lastCallTime, isCallingWaiter, restaurant?.id, tableNumber, lang, showToast]
  );

  const closeOrderConfirmation = useCallback(() => {
    setShowOrderConfirmation(false);
    setSelectedOrderForConfirm(null);
  }, []);

  // Keyboard accessibility
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        closeCartModal();
        closeFoodDetailModal();
        closeCallWaiterModal();
        closeOrderConfirmation();
        closePaymentVerification();
        closeReceiptModal();
        closePaymentAccountModal();
        setShowLiveStatusModal(false);
      }
      if (e.key === '1') switchTab('menu');
      if (e.key === '2') switchTab('bill');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    closeCartModal,
    closeFoodDetailModal,
    closeCallWaiterModal,
    closeOrderConfirmation,
    closePaymentVerification,
    closeReceiptModal,
    closePaymentAccountModal,
    switchTab,
  ]);

  if (loading || !restaurant) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-[#FFFBF8]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-[#E86315]" />
          <p className="text-sm font-bold text-gray-500">{t('loading')}</p>
        </div>
      </div>
    );
  }

  // Determine active template
  const uiTemplate = restaurant?.dna_config?.ui_template || 'classic';

  const isWaiterNotified = Boolean(
    orders.length > 0 && (
      billCallSent || (
        hasActiveBillCall && orders.some(o => (o.paymentStatus || o.payment_status) === 'requested' || (o.paymentStatus || o.payment_status) === 'pending_verification')
      )
    )
  );

  const allProps = {
    restaurant,
    brand: brandColors,
    brandColors,
    primaryColor,
    surfaceColor,
    accentColor,
    accentTextColor,
    lang,
    setLang,
    tableNumber,
    t,
    activeTab,
    setActiveTab,
    switchTab,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    categories,
    menuItems,
    getFilteredMenuItems,
    cart,
    setCart,
    addToCart,
    updateCartLineQuantity,
    removeCartLine,
    handleClearCart,
    editCartLine,
    decrementAnyCartLine,
    openFoodDetailModal,
    closeFoodDetailModal,
    foodDetail,
    setFoodDetail,
    toggleAddOn,
    updateFoodDetailQty,
    addDetailedItemToCart,
    showCartModal,
    setShowCartModal,
    openCartModal,
    closeCartModal,
    orders,
    setOrders,
    kitchenStatusMap,
    setKitchenStatusMap,
    kitchenNotes,
    setKitchenNotes,
    confirmAndSendOrder,
    isSubmittingOrder,
    handleCancelOrder,
    payment,
    setPayment,
    selectPayment,
    paymentMethods,
    showPaymentAccountModal,
    setShowPaymentAccountModal,
    closePaymentAccountModal,
    selectedPaymentMethodId,
    setSelectedPaymentMethodId,
    copyAccountNumber,
    getTotalDue,
    handlePayAndCallWaiter,
    isSubmittingPayment,
    billCallSent,
    setBillCallSent,
    hasActiveBillCall,
    setHasActiveBillCall,
    waiterPaymentNotified: isWaiterNotified,
    setWaiterPaymentNotified,
    isWaiterNotified,
    showPaymentVerification,
    setShowPaymentVerification,
    closePaymentVerification,
    handleClearPaymentRejection,
    onRetryPayment: handleClearPaymentRejection,
    paymentVerificationType,
    showReceiptModal,
    setShowReceiptModal,
    receiptOrders,
    lastSettledOrders,
    openReceiptModal,
    closeReceiptModal,
    setBillTip,
    showCallWaiterModal,
    setShowCallWaiterModal,
    openCallWaiterModal,
    closeCallWaiterModal,
    notifyWaiter,
    handleCallWaiter,
    lastCallTime,
    setLastCallTime,
    isCallingWaiter,
    waiterCalledSuccess,
    setWaiterCalledSuccess,
    showOrderConfirmation,
    setShowOrderConfirmation,
    closeOrderConfirmation,
    selectedOrderForConfirm,
    setSelectedOrderForConfirm,
    showLiveStatusModal,
    setShowLiveStatusModal,
    customerPaymentVerification,
    showReceiptProofDrawer,
    setShowReceiptProofDrawer,
    proofRefCode,
    setProofRefCode,
    proofReceiptFile,
    setProofReceiptFile,
    handleSubmitReceiptProof,
    toasts,
    setToasts,
    showToast,
    dna: restaurant?.dna_config || {},
    uiTemplate,
  };

  return (
    <>
      {uiTemplate === 'luxury' ? (
        <LuxuryMenu {...allProps} />
      ) : (
        <ClassicMenu {...allProps} />
      )}

      {/* Switch Table Confirmation Modal */}
      {switchTablePrompt && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 no-print animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-100 flex flex-col items-center text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900">
                {lang === 'am' ? 'ጠረጴዛ መቀየር ይፈልጋሉ?' : 'Switch Table?'}
              </h3>
              <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                {lang === 'am'
                  ? `በጠረጴዛ ${switchTablePrompt.currentTable} ላይ ንቁ ትዕዛዝ አለዎት። ወደ ጠረጴዛ ${switchTablePrompt.attemptedTable} መቀየር ይፈልጋሉ?`
                  : `You have an active session at Table ${switchTablePrompt.currentTable}. Do you want to switch to Table ${switchTablePrompt.attemptedTable}? Any unpaid orders will remain at Table ${switchTablePrompt.currentTable}.`}
              </p>
            </div>
            <div className="w-full flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleConfirmSwitchTable(switchTablePrompt.attemptedTable)}
                className="w-full py-3 bg-[#E05326] hover:bg-[#c9451d] text-white font-bold rounded-2xl text-xs uppercase tracking-wider transition shadow-sm active:scale-98"
              >
                {lang === 'am' ? `ወደ ጠረጴዛ ${switchTablePrompt.attemptedTable} ቀይር` : `Switch to Table ${switchTablePrompt.attemptedTable}`}
              </button>
              <button
                type="button"
                onClick={() => handleCancelSwitchTable(switchTablePrompt.currentTable)}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-2xl text-xs uppercase tracking-wider transition"
              >
                {lang === 'am' ? `በጠረጴዛ ${switchTablePrompt.currentTable} ቆይ` : `Stay at Table ${switchTablePrompt.currentTable}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Receipt Proof Drawer */}
      {showReceiptProofDrawer && (
        <ReceiptProofDrawer
          lang={lang}
          restaurant={restaurant}
          tableNumber={tableNumber}
          totalDue={getTotalDue()}
          paymentMethod={payment.method}
          paymentMethods={paymentMethods}
          proofRefCode={proofRefCode}
          setProofRefCode={setProofRefCode}
          proofReceiptFile={proofReceiptFile}
          setProofReceiptFile={setProofReceiptFile}
          proofReceiptPreview={proofReceiptPreview}
          setProofReceiptPreview={setProofReceiptPreview}
          isSubmitting={isSubmittingProof}
          onSubmit={handleSubmitReceiptProof}
          onClose={() => setShowReceiptProofDrawer(false)}
        />
      )}
    </>
  );
};

// ============================================================
// RECEIPT PROOF DRAWER COMPONENT
// ============================================================
function ReceiptProofDrawer({
  lang,
  restaurant,
  tableNumber,
  totalDue,
  paymentMethod,
  paymentMethods,
  proofRefCode,
  setProofRefCode,
  proofReceiptFile,
  setProofReceiptFile,
  proofReceiptPreview,
  setProofReceiptPreview,
  isSubmitting,
  onSubmit,
  onClose
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      const maxSize = 5 * 1024 * 1024; // 5 MB

      if (!allowedTypes.includes(file.type)) {
        alert('Please upload a valid image file (JPG, PNG, or WebP).');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      if (file.size > maxSize) {
        alert('File size exceeds 5 MB. Please choose a smaller photo.');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      setProofReceiptFile(file);
      const previewUrl = URL.createObjectURL(file);
      setProofReceiptPreview(previewUrl);
    }
  };

  const handleRemoveFile = () => {
    setProofReceiptFile(null);
    if (proofReceiptPreview) {
      URL.revokeObjectURL(proofReceiptPreview);
      setProofReceiptPreview(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const currency = restaurant?.currency || (lang === 'am' ? 'ብር' : 'ETB');

  const methodLabel = paymentMethod === 'telebirr'
    ? 'Telebirr'
    : (paymentMethod === 'cbe' || paymentMethod === 'cbebirr')
    ? 'CBE Birr / Transfer'
    : paymentMethod || 'Digital Payment';

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 shadow-2xl space-y-5 animate-in slide-in-from-bottom duration-300 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-black text-gray-900 tracking-tight">
              {lang === 'am' ? 'የክፍያ ማረጋገጫ ማስገቢያ' : 'Submit Payment Proof'}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {lang === 'am' ? 'ክፍያዎን ለማጠናቀቅ ማጣቀሻ ቁጥር ወይም ደረሰኝ ያያይዙ' : 'Attach reference code or receipt screenshot'}
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Amount & Method Banner */}
        <div className="p-3.5 bg-gray-50 border border-gray-200/80 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              {lang === 'am' ? 'የጠረጴዛ ሂሳብ' : 'Table Bill'} · T{tableNumber}
            </span>
            <span className="text-lg font-black text-gray-900">
              {Number(totalDue).toFixed(2)} {currency}
            </span>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-[#144734]/10 text-[#144734] border border-[#144734]/20">
            {methodLabel}
          </span>
        </div>

        {/* Account Details */}
        {(() => {
          const selectedMethodObj = paymentMethods?.find(m => m.id === paymentMethod);
          if (selectedMethodObj && (selectedMethodObj.accountName || selectedMethodObj.accountNumber)) {
            return (
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                <h4 className="text-[11px] font-black uppercase text-emerald-800 mb-2">
                  {lang === 'am' ? 'የክፍያ ሂሳብ ዝርዝር' : 'Transfer Details'}
                </h4>
                <div className="space-y-2">
                  {selectedMethodObj.accountName && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-emerald-700 font-medium">{lang === 'am' ? 'ስም' : 'Name'}</span>
                      <span className="font-bold text-emerald-900">{selectedMethodObj.accountName}</span>
                    </div>
                  )}
                  {selectedMethodObj.accountNumber && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-emerald-700 font-medium">{lang === 'am' ? 'ቁጥር' : 'Number'}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-emerald-900 font-mono tracking-tight">{selectedMethodObj.accountNumber}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(selectedMethodObj.accountNumber);
                            alert(lang === 'am' ? 'ተቀድቷል!' : 'Copied!');
                          }}
                          className="bg-emerald-200/50 hover:bg-emerald-200 text-emerald-700 p-1.5 rounded-md transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          }
          return null;
        })()}

        {/* Reference Code Input */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-gray-800">
            {lang === 'am' ? 'የግብይት ማጣቀሻ ቁጥር (አማራጭ)' : 'Transaction Ref / ID (Optional)'}
          </label>
          <input
            type="text"
            value={proofRefCode}
            onChange={(e) => setProofRefCode(e.target.value)}
            placeholder={lang === 'am' ? 'ምሳሌ፡ 928374 ወይም CBE...' : 'e.g. TXN-928374 or last 4 digits'}
            className="w-full bg-[#fdfcfb] border border-gray-200 rounded-xl px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:border-[#144734] focus:bg-white transition placeholder:text-gray-400"
          />
          <p className="text-[11px] text-gray-400">
            {lang === 'am' ? 'ከባንክ ወይም ከቴሌብር የደረሰዎትን የማጣቀሻ ቁጥር ያስገቡ' : 'Enter the confirmation reference from your bank/Telebirr SMS'}
          </p>
        </div>

        {/* Receipt Screenshot Upload */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-gray-800">
            {lang === 'am' ? 'የደረሰኝ ስክሪንሾት (አማራጭ)' : 'Upload Screenshot / Payment Receipt (Optional)'}
          </label>
          
          {proofReceiptPreview ? (
            <div className="relative rounded-2xl border border-gray-200 overflow-hidden bg-gray-50 p-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img 
                  src={proofReceiptPreview} 
                  alt="Receipt Preview" 
                  className="w-14 h-14 object-cover rounded-xl border border-gray-200 shrink-0" 
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 truncate">
                    {proofReceiptFile?.name || 'receipt.jpg'}
                  </p>
                  <p className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{lang === 'am' ? 'ምስል ተመርጧል' : 'Ready to upload'}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRemoveFile}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition"
                title="Remove image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="border-2 border-dashed border-gray-200 hover:border-[#144734] rounded-2xl p-4 text-center cursor-pointer transition-colors bg-gray-50/60 hover:bg-gray-50 flex flex-col items-center justify-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 shadow-2xs">
                <Camera className="w-5 h-5 text-gray-600" />
              </div>
              <p className="text-xs font-bold text-gray-700">
                {lang === 'am' ? 'የደረሰኝ ምስል ይስቀሉ ወይም ፎቶ ያንሱ' : 'Tap to upload screenshot or take photo'}
              </p>
              <p className="text-[10px] text-gray-400 font-medium">PNG, JPG, WebP up to 10MB</p>
            </label>
          )}
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-2xl text-xs uppercase tracking-wider transition"
          >
            {lang === 'am' ? 'ተመለስ' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting || (!proofReceiptFile && !proofRefCode.trim())}
            className="flex-1 py-3.5 bg-[#144734] hover:bg-[#0f3728] disabled:opacity-60 text-white font-bold rounded-2xl text-xs uppercase tracking-wider shadow-md active:scale-95 transition flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <span>{lang === 'am' ? 'ማረጋገጫ ላክ' : 'Submit Receipt for Verification'}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;