import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { extractReceiptReference, extractReceiptText } from '../utils/receiptOcr';
import { copyTextToClipboard } from '../utils/clipboard';
import { CURATED_TEMPLATES } from '../constants/templates';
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
} from 'lucide-react';

// ============================================================
// CONSTANTS & DATA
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
    vat: 'VAT (15%)',
    serviceCharge: 'Service Charge',
    tax: 'Tax',
    orderTotalLabel: 'Order Total',
    totalDue: 'Total Due',
    grandTotal: 'Grand Total',
    selectPayment: 'Select Payment Method',
    cbe: 'CBE Birr',
    telebirr: 'Telebirr',
    abyssinia: 'Abyssinia',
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
    vat: 'ተ.እ.ታ (15%)',
    serviceCharge: 'የአገልግሎት ክፍያ',
    tax: 'ግብር',
    orderTotalLabel: 'የትዕዛዝ ጠቅላላ',
    totalDue: 'ጠቅላላ ዕዳ',
    grandTotal: 'አጠቃላይ ድምር',
    selectPayment: 'የክፍያ ዘዴ ይምረጡ',
    cbe: 'ሲቢኢ ብር',
    telebirr: 'ቴሌብር',
    abyssinia: 'አቢሲኒያ',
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

// ============================================================
// ICON MAPPING HELPER
// ============================================================
const getCategoryIcon = (iconName) => {
  const map = {
    'Pizza': Pizza,
    'Hamburger': Utensils,
    'ForkKnife': UtensilsCrossed,
    'Cup': Coffee,
    'Cake': Cake,
    'Star': Star,
    'Leaf': Leaf,
    'CookingPot': ChefHat,
    'SquaresFour': LayoutGrid
  };
  return map[iconName] || LayoutGrid;
};

const getPaymentIcon = (id) => {
  if (id === 'telebirr') return Smartphone;
  if (id === 'cbe') return Landmark;
  if (id === 'abyssinia') return CreditCard;
  return Banknote;
};

// ============================================================
// HELPER FUNCTIONS
// ============================================================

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

// 4-Point Strict Ethiopian Receipt Validation Engine
const validateReceiptData = (extractedText, orderTotal, restaurant) => {
  const text = (extractedText || '').toUpperCase();
  
  // 1. Reference check (Telebirr & CBE patterns)
  const cbeMatch = text.match(/\bFT[A-Z0-9]{8,14}\b/i);
  const telebirrMatch = text.match(/\b(TF|PB|CLM)?[A-Z0-9]{10,14}\b/i);
  const ref = cbeMatch ? cbeMatch[0] : (telebirrMatch ? telebirrMatch[0] : null);
  
  if (!ref || ref.length < 8) {
    return { valid: false, error: 'Reference number not found. Please upload a clear receipt or enter the reference manually.' };
  }

  // 2. Amount Check
  // Extract all decimal/integer money figures
  const amounts = (text.match(/[\d,]+\.?\d*/g) || [])
    .map(a => parseFloat(a.replace(/,/g, '')))
    .filter(n => !isNaN(n));
  
  const expectedAmount = Number(orderTotal);
  const hasMatchingAmount = amounts.some(a => Math.abs(a - expectedAmount) <= 1.0);
  if (!hasMatchingAmount && amounts.length > 0) {
    return { valid: false, error: `Amount mismatch: Receipt does not show ${expectedAmount} ETB.` };
  }

  // 3. Name Check (if configured by restaurant admin)
  const creds = restaurant?.payment_credentials || {};
  const targetName = (
    creds?.telebirr_name ||
    creds?.cbe_name ||
    restaurant?.telebirr_name ||
    restaurant?.cbe_name ||
    restaurant?.name ||
    ''
  ).toUpperCase();
  if (targetName && targetName.length > 2 && !text.includes(targetName)) {
    return { valid: false, error: `Account name mismatch: Receipt must be paid to ${targetName}.` };
  }

  // 4. Date Check (Current Year/Day)
  const currentYear = new Date().getFullYear().toString();
  if (!text.includes(currentYear)) {
    return { valid: false, error: 'Invalid receipt date: Receipt does not match today.' };
  }

  return { valid: true, ref };
};

// ============================================================
// MAIN APP COMPONENT
// ============================================================
const App = () => {
  // ============================================================
  // CONTEXTS
  // ============================================================
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  const tableNumber = new URLSearchParams(window.location.search).get('table') || '1';

  // Safely extract brand colors with complete fallbacks
  const brandColors = restaurant?.brand_colors || CURATED_TEMPLATES[0].colors;
  const primaryColor = brandColors.primary || CURATED_TEMPLATES[0].colors.primary;
  const surfaceColor = brandColors.surface || CURATED_TEMPLATES[0].colors.surface;
  const accentColor = brandColors.accent || CURATED_TEMPLATES[0].colors.accent;
  const accentTextColor = brandColors.accent_text || CURATED_TEMPLATES[0].colors.accent_text;

  // ============================================================
  // STATE
  // ============================================================
  const [activeTab, setActiveTab] = useState('menu');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Dynamic Data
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
  const [showPaymentAccountModal, setShowPaymentAccountModal] = useState(false);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState(null);
  const [showPaymentVerification, setShowPaymentVerification] = useState(false);
  const [paymentVerificationType, setPaymentVerificationType] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showLiveStatusModal, setShowLiveStatusModal] = useState(false);

  // ============================================================
  // TRANSLATION HELPER
  // ============================================================
  const t = useCallback(
    (key) => translations[lang]?.[key] || translations.en[key] || key,
    [lang]
  );

  const getMenuItemById = useCallback((id) => menuItems.find((item) => item.id === id), [menuItems]);

  // ============================================================
  // TOAST SYSTEM
  // ============================================================
  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  // ============================================================
  // DYNAMIC DATA FETCHING
  // ============================================================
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
          const itemIds = itemRes.data.map(i => i.id);
          addonRes = await supabase.from('menu_addons').select('*').in('menu_item_id', itemIds);
        }

        if (catRes.data) {
          const dynamicCats = catRes.data.map(c => ({
            id: c.id,
            labelEn: c.name_en,
            labelAm: c.name_am,
            iconName: c.icon_name || 'LayoutGrid'
          }));
          setCategories([{ id: 'all', labelEn: 'All', labelAm: 'ሁሉም', iconName: 'SquaresFour' }, ...dynamicCats]);
        }

        if (itemRes.data) {
          const addonsByItem = (addonRes.data || []).reduce((acc, addon) => {
            if (!acc[addon.menu_item_id]) acc[addon.menu_item_id] = [];
            acc[addon.menu_item_id].push(addon);
            return acc;
          }, {});

          const mappedItems = itemRes.data.map(item => ({
            id: item.id,
            nameEn: item.name_en,
            nameAm: item.name_am || item.name_en,
            price: parseFloat(item.price),
            desc: item.description,
            img: item.image_url || null,
            category: item.category_id,
            isPopular: item.is_popular,
            isAvailable: item.is_available,
            estimatedTime: item.estimated_prep_time || 15,
            addOns: (addonsByItem[item.id] || []).map(a => ({
              id: a.id,
              name: a.name_en,
              price: parseFloat(a.price)
            }))
          }));
          setMenuItems(mappedItems);
        }

        const customList = Array.isArray(restaurant.custom_payment_methods)
          ? restaurant.custom_payment_methods.filter(c => c.active !== false)
          : [];

        const rawMethods = restaurant.payment_methods || {};
        const standardKeys = Array.isArray(rawMethods)
          ? rawMethods
          : Object.keys(rawMethods).filter(k => Boolean(rawMethods[k]));

        const standardMethods = standardKeys.map(pm => {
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
            label: pm === 'cbebirr' ? 'CBE Birr' : pm.charAt(0).toUpperCase() + pm.slice(1),
            accountName: accName,
            accountNumber: accNo,
            isCustom: false
          };
        });

        const customFormatted = customList.map(c => ({
          id: c.id || c.name.toLowerCase().replace(/\s+/g, '_'),
          nameKey: c.name,
          label: c.name,
          accountName: c.account_name || restaurant.name,
          accountNumber: c.account_no || '',
          isCustom: true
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

  // ============================================================
  // SUPABASE REAL-TIME ORDERS
  // ============================================================
  useEffect(() => {
    if (!restaurant) return;

    const fetchActiveOrders = async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('table_number', tableNumber)
        .not('status', 'in', '("cancelled","completed")')
        .eq('payment_status', 'unpaid')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching active orders:', error);
        return;
      }

      if (data) {
        const statusMap = { pending: 0, preparing: 1, ready: 2, served: 3 };

        const mappedOrders = data.map(o => ({
          id: o.id,
          orderNumber: o.order_number || o.id.substring(0, 5).toUpperCase(),
          items: o.items || [],
          subtotal: parseFloat(o.subtotal) || 0,
          tax: parseFloat(o.tax_amount) || 0,
          serviceCharge: parseFloat(o.service_charge) || 0,
          tip: parseFloat(o.tip) || 0,
          total: parseFloat(o.total_amount) || 0,
          status: statusMap[o.status] ?? 0,
          rawStatus: o.status,
          paymentStatus: o.payment_status,
          notes: o.notes,
          timestamp: o.created_at,
          estimatedTime: 15
        }));

        setOrders(mappedOrders);

        const initialStatusMap = {};
        mappedOrders.forEach(o => {
          initialStatusMap[o.id] = o.status;
        });
        setKitchenStatusMap(initialStatusMap);
      }
    };

    fetchActiveOrders();

    const channelName = `orders_${restaurant.id}_table_${tableNumber || 1}_${crypto?.randomUUID?.() || Date.now()}`;
    const channel = supabase.channel(channelName)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `restaurant_id=eq.${restaurant.id}`
      }, (payload) => {
        const updated = payload.new;
        if (updated.table_number === tableNumber) {
          if (updated.payment_status === 'paid') {
            setPayment((prev) => ({ ...prev, status: 'paid' }));
            setPaymentVerificationType('success');
            setShowPaymentVerification(true);
            showToast(lang === 'am' ? 'ክፍያዎ በካሸሩ ተረጋግጧል! እናመሰግናለን።' : 'Payment confirmed by cashier! Thank you.', 'success', 5000);
          }

          // If cancelled, completed, or paid, remove it from view
          if (updated.status === 'cancelled' || updated.status === 'completed' || updated.payment_status === 'paid') {
            setOrders(prev => prev.filter(o => o.id !== updated.id));
            setKitchenStatusMap(prev => {
              const copy = { ...prev };
              delete copy[updated.id];
              return copy;
            });
            return;
          }

          const statusMap = { pending: 0, preparing: 1, ready: 2, served: 3 };
          setKitchenStatusMap(prev => ({
            ...prev,
            [updated.id]: statusMap[updated.status] ?? 0
          }));

          if (updated.status === 'ready') {
            showToast('Order is ready to be served!', 'success');
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant, tableNumber, showToast, lang]);

  // ============================================================
  // FILTERING
  // ============================================================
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
          (i.nameEn || '').toLowerCase().includes(query) ||
          (i.nameAm || '').includes(query) ||
          (i.desc || '').toLowerCase().includes(query)
      );
    }
    return items;
  }, [selectedCategory, searchQuery, menuItems]);

  // ============================================================
  // CART UTILITIES
  // ============================================================
  const findCartLineIndex = useCallback(
    (key) => cart.findIndex((line) => line.key === key),
    [cart]
  );

  const addToCart = useCallback(
    (itemId, quantity, options = {}) => {
      const item = getMenuItemById(itemId);
      if (!item || !item.isAvailable) {
        showToast(t('itemUnavailable'), 'error');
        return;
      }
      const key = generateCartLineKey(itemId, options);
      const existingIndex = findCartLineIndex(key);
      if (existingIndex >= 0) {
        const newCart = [...cart];
        newCart[existingIndex].quantity += quantity;
        setCart(newCart);
      } else {
        setCart([
          ...cart,
          {
            key,
            itemId,
            quantity,
            options: { ...options, addOns: options.addOns ? [...options.addOns] : [] },
            unitPrice: calculateUnitPrice(item, options),
          },
        ]);
      }
      const itemName = lang === 'en' ? item.nameEn : item.nameAm;
      showToast(`${itemName} ${t('itemAdded')} (${quantity}x)`, 'success');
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

  // ============================================================
  // FOOD DETAIL MODAL
  // ============================================================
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

  const toggleAddOn = useCallback(
    (addOnId) => {
      setFoodDetail((prev) => {
        const addOns = prev.options.addOns || [];
        const idx = addOns.indexOf(addOnId);
        const newAddOns = idx >= 0 ? addOns.filter((a) => a !== addOnId) : [...addOns, addOnId];
        return { ...prev, options: { ...prev.options, addOns: newAddOns } };
      });
    },
    []
  );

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

  // ============================================================
  // CART MODAL
  // ============================================================
  const openCartModal = useCallback(() => setShowCartModal(true), []);
  const closeCartModal = useCallback(() => setShowCartModal(false), []);

  // ============================================================
  // ORDER SUBMISSION
  // ============================================================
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

      const subtotal = orderItems.reduce((sum, oi) => sum + Number(oi.lineTotal || 0), 0);

      const taxRate = parseFloat(restaurant?.tax_rate) || 0;
      const taxRateDecimal = taxRate > 1 ? taxRate / 100 : taxRate;

      const rawServiceRate = parseFloat(restaurant?.service_charge) || 0;
      const serviceRate = rawServiceRate > 1 ? rawServiceRate / 100 : rawServiceRate;
      const serviceAmount = subtotal * serviceRate;

      // Determine tax mode with fallback
      const taxMode = (restaurant?.tax_mode || restaurant?.vat_mode || 'inclusive').toLowerCase();
      const isTaxInclusive = taxMode === 'inclusive';

      let taxAmount = 0;
      let finalTotal = subtotal + serviceAmount;

      if (restaurant?.enable_tax) {
        if (isTaxInclusive) {
          // Tax is already built into the subtotal
          taxAmount = subtotal - (subtotal / (1 + taxRateDecimal));
        } else {
          // Tax must be added on top
          taxAmount = subtotal * taxRateDecimal;
          finalTotal += taxAmount;
        }
      }

      const notes = kitchenNotes.trim() || null;

      const orderPayload = {
        restaurant_id: restaurant.id,
        table_number: tableNumber,
        status: 'pending',
        payment_status: 'unpaid',
        order_type: 'dine_in',
        notes: notes,
        subtotal: Number(subtotal.toFixed(2)),
        tax_amount: Number(taxAmount.toFixed(2)),
        service_charge: Number(serviceAmount.toFixed(2)),
        tip: 0,
        total_amount: Number(finalTotal.toFixed(2)),
        tax_mode: taxMode,
        items: orderItems.map(line => ({
          id: line.itemId,
          name: line.nameEn,
          name_en: line.nameEn,
          name_am: line.nameAm || line.nameEn,
          quantity: Number(line.qty),
          price: Number(line.unitPrice),
          options: line.options || {},
          img: line.img || null
        }))
      };

      const { data, error } = await supabase.from('orders').insert(orderPayload).select().single();

      if (error) throw error;

      const newOrder = {
        id: data.id,
        orderNumber: data.order_number || data.id.substring(0, 5).toUpperCase(),
        items: orderItems,
        subtotal: Number(subtotal.toFixed(2)),
        tax: Number(taxAmount.toFixed(2)),
        serviceCharge: Number(serviceAmount.toFixed(2)),
        tip: 0,
        total: Number(finalTotal.toFixed(2)),
        status: 0,
        notes,
        timestamp: data.created_at || new Date(),
        estimatedTime: Math.max(...orderItems.map((oi) => getMenuItemById(oi.itemId)?.estimatedTime || 15))
      };

      setOrders((prev) => [newOrder, ...prev]);
      setKitchenStatusMap((prev) => ({ ...prev, [data.id]: 0 }));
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
    getMenuItemById
  ]);

  // ============================================================
  // TAB SWITCHING
  // ============================================================
  const handleCancelOrder = useCallback(async (orderId) => {
    if (!window.confirm(lang === 'am' ? 'ትዕዛዙን መሰረዝ ይፈልጋሉ?' : 'Are you sure you want to cancel this order?')) return;

    const { error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
      .eq('status', 'pending');

    if (error) {
      alert('Could not cancel order: ' + error.message);
    } else {
      setOrders(prev => prev.filter(o => o.id !== orderId));
      setKitchenStatusMap(prev => {
        const copy = { ...prev };
        delete copy[orderId];
        return copy;
      });
      showToast(lang === 'am' ? 'ትዕዛዙ ተሰርዟል' : 'Order cancelled', 'info');
    }
  }, [lang, showToast]);
  const switchTab = useCallback(
    (tab) => {
      setActiveTab(tab);
    },
    []
  );

  // ============================================================
  // PAYMENT
  // ============================================================
  const selectPayment = useCallback(
    (method) => {
      setPayment((prev) => ({ ...prev, method, status: 'unpaid' }));
      if (method !== 'cash') {
        setSelectedPaymentMethodId(method);
      } else {
        setSelectedPaymentMethodId(null);
      }
    },
    []
  );

  const closePaymentAccountModal = useCallback(() => {
    setShowPaymentAccountModal(false);
    setSelectedPaymentMethodId(null);
  }, []);

  const copyAccountNumber = useCallback(async (number) => {
    const success = await copyTextToClipboard(number);
    if (success) {
      showToast(t('copied'), 'success');
      setTimeout(() => closePaymentAccountModal(), 1000);
    } else {
      showToast(t('couldNotCopy'), 'error');
    }
  }, [showToast, t, closePaymentAccountModal]);

  const getTotalDue = useCallback(() => {
    const ordersTotal = orders.reduce((sum, order) => sum + (order.total || 0), 0);
    return ordersTotal + (payment.tip || 0);
  }, [orders, payment.tip]);

  const handleReceiptUpload = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    showToast(
      lang === 'am' ? 'ደረሰኝን በመመርመር ላይ...' : 'Scanning & validating receipt...',
      'info',
      4000
    );

    let extractedRef = '';
    try {
      const rawText = await extractReceiptText(file);
      const totalDue = getTotalDue();
      const validation = validateReceiptData(rawText, totalDue, restaurant);

      if (!validation.valid) {
        showToast(validation.error, 'error', 6000);
        e.target.value = '';
        return;
      }

      extractedRef = validation.ref;
      showToast(
        lang === 'am' ? `ደረሰኝ ተረጋግጧል! ማጣቀሻ: ${extractedRef}` : `Receipt Validated! Ref: ${extractedRef}`,
        'success',
        4000
      );
    } catch (ocrErr) {
      console.warn('OCR extraction error:', ocrErr);
      showToast(
        lang === 'am'
          ? 'ደረሰኙን ማንበብ አልተቻለም። እባክዎ ጥራት ያለው ምስል ይስቀሉ ወይም ቁጥሩን በእጅ ያስገቡ።'
          : 'Could not parse receipt image. Please upload a clear receipt or enter the reference manually.',
        'error',
        6000
      );
      e.target.value = '';
      return;
    }

    const fileExt = file.name.split('.').pop();
    const fileName = `${restaurant?.id || 'unknown'}/${tableNumber}_${Date.now()}.${fileExt}`;
    const { data, error } = await supabase.storage.from('payment-receipts').upload(fileName, file);
    if (!error) {
      const { data: urlData } = supabase.storage.from('payment-receipts').getPublicUrl(fileName);
      setPayment(prev => ({
        ...prev,
        reference: extractedRef || prev.reference || '',
        uploadedReceiptUrl: urlData.publicUrl,
        uploadedReceiptName: file.name
      }));
    } else {
      showToast('Upload failed: ' + error.message, 'error');
    }
  }, [restaurant, tableNumber, showToast, lang, getTotalDue]);

  const handleDigitalPayment = useCallback(async () => {
    if (!payment.method || payment.method === 'cash') {
      showToast('Select a payment method', 'warning');
      return;
    }
    if (!payment.reference.trim() && !payment.uploadedReceiptUrl) {
      showToast(
        lang === 'am'
          ? 'እባክዎ የግብይት ማጣቀሻ ያስገቡ ወይም ደረሰኝ ያይዙ'
          : 'Please enter transaction reference or attach a receipt screenshot',
        'warning'
      );
      return;
    }

    setPayment((prev) => ({ ...prev, status: 'pending' }));
    setPaymentVerificationType('verifying');
    setShowPaymentVerification(true);

    try {
      const orderIds = orders.map(o => o.id);
      if (orderIds.length > 0) {
        // Submit for cashier verification instead of marking 'paid' directly
        const { error } = await supabase
          .from('orders')
          .update({
            payment_status: 'pending_verification',
            payment_method: payment.method,
            payment_reference: payment.reference.trim(),
            receipt_url: payment.uploadedReceiptUrl || null
          })
          .in('id', orderIds);

        if (error) throw error;
      }

      // Keep UI in pending status awaiting cashier confirmation
      setPayment((prev) => ({ ...prev, status: 'pending' }));
      showToast(
        lang === 'am'
          ? 'ክፍያዎ ተልኳል! ገንዘብ ተቀባዩ እስኪያረጋግጥ ድረስ እባክዎ ይጠብቁ።'
          : 'Payment submitted! Please wait while the cashier verifies.',
        'info',
        5000
      );
    } catch (err) {
      console.error('Payment submission failed:', err);
      showToast(lang === 'am' ? 'ክፍያ ማስገባት አልተቻለም' : 'Payment submission failed', 'error');
      setShowPaymentVerification(false);
    }
  }, [payment, orders, showToast, lang]);

  const handleCashPayment = useCallback(async () => {
    if (!restaurant?.id || !tableNumber) {
      showToast?.(lang === 'am' ? 'የጠረጴዛ መረጃ አልተገኘም' : 'Table information missing', 'error');
      return;
    }

    try {
      // 1. Insert genuine notification for the waiter
      const { error } = await supabase
        .from('table_calls')
        .insert({
          restaurant_id: restaurant.id,
          table_number: String(tableNumber),
          call_type: 'bill',
          status: 'pending',
          created_at: new Date().toISOString()
        });

      if (error) throw error;

      // 2. Provide feedback to the customer
      setPaymentVerificationType?.('cash');
      setShowPaymentVerification?.(true);
      
      setTimeout(() => {
        setShowPaymentVerification?.(false);
        showToast?.(
          lang === 'am' 
            ? 'አስተናጋጅ ተጠርቷል! በጥሬ ገንዘብ ክፍያዎን ይቀበላሉ።' 
            : 'Server has been notified to collect cash at your table.',
          'success'
        );
      }, 1200);

    } catch (err) {
      console.error('Failed to notify waiter:', err);
      showToast?.(
        lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም' : 'Failed to alert server. Please call directly.',
        'error'
      );
    }
  }, [restaurant?.id, tableNumber, lang, showToast]);

  const closePaymentVerification = useCallback(() => {
    setShowPaymentVerification(false);
    setPaymentVerificationType('');
  }, []);

  const openReceiptModal = useCallback(() => {
    if (payment.status !== 'paid') {
      showToast('Payment not confirmed yet', 'warning');
      return;
    }
    setShowReceiptModal(true);
  }, [payment.status, showToast]);

  const closeReceiptModal = useCallback(() => {
    setShowReceiptModal(false);
  }, []);

  const setBillTip = useCallback(
    (amount) => {
      setPayment((prev) => ({ ...prev, tip: parseFloat(amount) || 0 }));
    },
    []
  );

  // ============================================================
  // CALL WAITER
  // ============================================================
  const openCallWaiterModal = useCallback(() => setShowCallWaiterModal(true), []);
  const closeCallWaiterModal = useCallback(() => setShowCallWaiterModal(false), []);

  const notifyWaiter = useCallback(
    async (type) => {
      if (!restaurant?.id || !tableNumber) return;
      closeCallWaiterModal();

      try {
        const { error } = await supabase.from('table_calls').insert({
          restaurant_id: restaurant.id,
          table_number: String(tableNumber),
          call_type: type,
          status: 'pending',
          created_at: new Date().toISOString()
        });

        if (error) throw error;

        const reasonMap = {
          water: lang === 'am' ? 'ውሃ' : 'Water / Refill',
          bill: lang === 'am' ? 'ሂሳብ' : 'Bring Bill',
          service: lang === 'am' ? 'አስተናጋጅ' : 'Call Waiter',
          cleaning: lang === 'am' ? 'ማጽዳት' : 'Clean Table',
        };
        const reasonStr = reasonMap[type] || 'Server';
        showToast(`Server notified: ${reasonStr}`, 'success', 3000);
        
        setWaiterCalledSuccess(true);
        setTimeout(() => setWaiterCalledSuccess(false), 30000);
      } catch (err) {
        console.error('Error notifying waiter:', err);
        showToast(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም::' : 'Could not notify waiter. Please try again.', 'error');
      }
    },
    [restaurant?.id, tableNumber, showToast, lang, t, closeCallWaiterModal]
  );

  const handleCallWaiter = useCallback(async () => {
    if (isCallingWaiter || waiterCalledSuccess) return;

    if (!restaurant?.id) {
      showToast?.(lang === 'am' ? 'የሬስቶራንቱ መረጃ አልተገኘም' : 'Restaurant information missing', 'error');
      return;
    }

    const currentTable = String(tableNumber || '1');

    try {
      setIsCallingWaiter(true);

      const { error } = await supabase
        .from('table_calls')
        .insert({
          restaurant_id: restaurant.id,
          table_number: currentTable,
          call_type: 'service',
          status: 'pending',
          created_at: new Date().toISOString()
        });

      if (error) throw error;

      setWaiterCalledSuccess(true);
      showToast?.(lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Server notified for your table!', 'success');

      // 30-second cooldown before customer can ring again
      setTimeout(() => {
        setWaiterCalledSuccess(false);
      }, 30000);

    } catch (err) {
      console.error('Call waiter error:', err);
      showToast?.(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም' : 'Failed to alert server. Please call directly.', 'error');
    } finally {
      setIsCallingWaiter(false);
    }
  }, [isCallingWaiter, waiterCalledSuccess, restaurant?.id, tableNumber, lang, showToast]);

  // ============================================================
  // ORDER CONFIRMATION
  // ============================================================
  const closeOrderConfirmation = useCallback(() => {
    setShowOrderConfirmation(false);
    setSelectedOrderForConfirm(null);
  }, []);

  // ============================================================
  // EFFECTS
  // ============================================================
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

  // ============================================================
  // RENDER
  // ============================================================
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const isCartOpen = showCartModal;
  const setIsCartOpen = setShowCartModal;
  const cartItemCount = cartCount;

  const handleUpdateQuantity = (id, delta) => {
    const line = cart.find((l) => l.key === id || l.itemId === id || l.id === id);
    if (line) {
      updateCartLineQuantity(line.key, delta);
    }
  };

  const handleSubmitCustomerOrder = confirmAndSendOrder;

  const hasActiveOrder = orders.some(
    (o) => kitchenStatusMap[o.id] !== undefined && kitchenStatusMap[o.id] < 3
  );

  // Extract brand colors with safe defaults (Nordic Oat default)
  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'nordic_oat';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES[0];
  const brand = restaurant?.brand_colors || defaultTemplate.colors;

  const dna = restaurant?.dna_config || {};
  const fontClass = dna.fontChoice === 'serif' ? 'font-serif' : dna.fontChoice === 'luxury' ? 'font-serif tracking-wide' : 'font-sans';
  const ctaLabel = dna.ctaText || (lang === 'am' ? 'ጨምር' : 'Add');

  return (
    <div
      className={`w-full min-h-screen flex flex-col items-center transition-colors duration-200 ${fontClass}`}
      style={{
        backgroundColor: brand.surface || '#F8FAF7',
        color: brand.text || '#111827'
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
                  : 'bg-[#143d2b]'
              } text-white animate-fade-in`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'error' && <X className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'warning' && <AlertCircle className="w-5 h-5 flex-shrink-0" />}
            {toast.type === 'info' && <Info className="w-5 h-5 flex-shrink-0" />}
            <span className="text-xs font-bold flex-1">{toast.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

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
              handleDigitalPayment={handleDigitalPayment}
              handleCashPayment={handleCashPayment}
              openReceiptModal={openReceiptModal}
              setBillTip={setBillTip}
              getTotalDue={getTotalDue}
              paymentMethods={paymentMethods}
              handleReceiptUpload={handleReceiptUpload}
              handleCancelOrder={handleCancelOrder}
              showToast={showToast}
              brand={brandColors}
            />
          )}
        </div>

        {/* Floating Action Elements */}
        <div className={`fixed right-4 md:right-8 bottom-24 z-40 flex flex-col items-end gap-2.5 pointer-events-none transition-all ${activeTab === 'bill' ? 'hidden' : ''}`}>
          {cartCount === 0 && hasActiveOrder && (
            <button
              onClick={() => setShowLiveStatusModal(true)}
              style={{ backgroundColor: brand.primary || '#143D2B' }}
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
              style={{ backgroundColor: brand.primary || '#143D2B', color: '#FFFFFF' }}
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
                    ETB {cartTotal.toFixed(2)}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-1.5 text-xs font-semibold bg-white/10 px-3 py-1.5 rounded-xl">
                <span>{lang === 'am' ? 'ወደ ክፍያ ሂድ' : 'Proceed to Pay'}</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        )}


        {/* Live Status Modal */}
        {showLiveStatusModal && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={() => setShowLiveStatusModal(false)} />
            <div className="relative bg-[#FFF5EC] rounded-t-[32px] md:rounded-[32px] shadow-2xl max-h-[90vh] flex flex-col w-full md:max-w-lg mx-auto overflow-hidden">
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
              className="w-full max-w-lg bg-[#FFFBF8] rounded-t-[28px] border-t border-[#EFE6DD] shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 1. Header Drag Handle & Title */}
              <div className="pt-3 px-6 pb-4 border-b border-[#EFE6DD] shrink-0 bg-white">
                <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-[#143d2b]/10 text-[#143d2b] flex items-center justify-center font-bold">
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
                        className="bg-[#FFFFFF] border border-[#EADCCF] rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                      >
                        {/* Circular Dish Image */}
                        <div className="w-14 h-14 rounded-full overflow-hidden shrink-0 bg-[#F8EFE7] border border-[#EADCCF]">
                          {item.image_url ? (
                            <img src={item.image_url} alt={title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-lg">🍽️</div>
                          )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-extrabold text-xs text-slate-900 truncate leading-tight">{title}</h4>
                          <span className="font-bold text-xs text-[#143d2b] mt-0.5 block">
                            {itemTotal.toLocaleString()} ETB
                          </span>
                          {item.notes && (
                            <p className="text-[10px] text-amber-700 italic truncate mt-0.5">Note: {item.notes}</p>
                          )}
                        </div>

                        {/* Stepper Controls */}
                        <div className="flex items-center gap-2 bg-[#F8EFE7] border border-[#EADCCF] rounded-xl px-2 py-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.id, -1)}
                            className="w-6 h-6 rounded-lg bg-white text-slate-700 font-bold flex items-center justify-center hover:bg-slate-50 transition-colors shadow-2xs"
                          >
                            {item.quantity === 1 ? <Trash2 className="w-3 h-3 text-rose-500" /> : <Minus className="w-3 h-3" />}
                          </button>
                          <span className="font-black text-xs text-slate-900 w-4 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.id, 1)}
                            className="w-6 h-6 rounded-lg bg-[#143d2b] text-white font-bold flex items-center justify-center hover:bg-[#0e2c1f] transition-colors shadow-2xs"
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
                    <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Edit3 className="w-3.5 h-3.5 text-[#143d2b]" /> {t('specialInstructions')}
                    </label>
                    <input
                      type="text"
                      value={kitchenNotes}
                      onChange={(e) => setKitchenNotes(e.target.value)}
                      className="w-full bg-[#FFF9F5] border border-[#E8DCD2] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#143d2b]"
                    />
                  </div>
                )}
              </div>

              {/* 3. Footer */}
              <div className="p-5 bg-white border-t border-gray-100 pb-8 sm:pb-5">
                <div className="flex justify-between items-center text-sm mb-3">
                  <span className="font-bold text-gray-500 text-xs uppercase tracking-wider">{t('orderTotal')}</span>
                  <span className="font-mono font-black text-xl text-[#143d2b]">
                    {cartTotal.toFixed(2)} ETB
                  </span>
                </div>
                <button
                  onClick={confirmAndSendOrder}
                  disabled={isSubmittingOrder || cart.length === 0}
                  className="w-full bg-[#143d2b] hover:bg-[#0e2c1f] text-white py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 transition-all"
                >
                  {isSubmittingOrder ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending...</> : <><ChefHat className="w-4 h-4" /> {t('confirmSend')}</>}
                </button>
                <button
                  onClick={closeCartModal}
                  className="w-full mt-2 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs uppercase tracking-wider transition-all"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          </div>
        )}

                {/* Food Detail Modal */}
        {showFoodDetailModal && foodDetail.item && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={closeFoodDetailModal} />
            <div className="relative bg-white rounded-t-[32px] md:rounded-[32px] shadow-2xl flex flex-col max-h-[85vh] w-full md:max-w-lg mx-auto">
              <div className="flex-1 overflow-y-auto p-6 pb-2">
                <div className="flex items-start gap-4 mb-4">
                  {foodDetail.item.img && (
                    <div className="w-24 h-24 rounded-2xl overflow-hidden shrink-0 shadow-md">
                      <img src={foodDetail.item.img} className="w-full h-full object-cover" alt="" />
                    </div>
                  )}
                  <div className="flex-1">
                    <h2 className="text-lg font-black text-[#1E1E1E] leading-tight">{lang === 'en' ? foodDetail.item.nameEn : foodDetail.item.nameAm}</h2>
                    <p className="text-sm font-bold text-[#143d2b]">{lang === 'en' ? foodDetail.item.nameAm : foodDetail.item.nameEn}</p>
                    <p className="text-xs text-gray-500 font-medium mt-1">{foodDetail.item.desc}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="font-mono font-black text-xl text-[#143d2b]">{foodDetail.item.price.toFixed(2)} ETB</span>
                      <span className="text-[10px] font-bold text-gray-400 flex items-center gap-0.5"><Clock className="w-3 h-3" /> {foodDetail.item.estimatedTime} min</span>
                    </div>
                  </div>
                  <button onClick={closeFoodDetailModal} className="w-10 h-10 rounded-full bg-[#F8ECE1] flex items-center justify-center text-[#1E1E1E]"><X className="w-4 h-4" /></button>
                </div>

                {foodDetail.item.addOns?.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase mb-2 flex items-center gap-1.5">
                      <PlusCircle className="w-3.5 h-3.5 text-[#143d2b]" /> {t('addOns')}
                    </label>
                    <div className="space-y-2">
                      {foodDetail.item.addOns.map((addOn) => {
                        const isSelected = (foodDetail.options.addOns || []).includes(addOn.id);
                        return (
                          <button key={addOn.id} onClick={() => toggleAddOn(addOn.id)} className={`w-full flex items-center justify-between p-3 rounded-xl border ${isSelected ? 'border-[#143d2b] bg-[#143d2b]/10' : 'border-[#EFE6DD]'}`}>
                            <span className="flex items-center gap-2">
                              <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${isSelected ? 'border-[#143d2b] bg-[#143d2b]' : 'border-[#EFE6DD]'}`}>
                                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                              </div>
                              <span className="text-xs font-bold text-[#1E1E1E]">{addOn.name}</span>
                            </span>
                            <span className={`font-mono font-bold text-xs ${isSelected ? 'text-[#143d2b]' : ''}`}>+{addOn.price.toFixed(2)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mb-4">
                  <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase mb-2 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5 text-[#143d2b]" /> {t('itemInstructions')}
                  </label>
                  <input
                    type="text"
                    value={foodDetail.options.notes || ''}
                    onChange={(e) => setFoodDetail((prev) => ({ ...prev, options: { ...prev.options, notes: e.target.value } }))}
                    className="w-full bg-[#FFFBF8] border border-[#EFE6DD] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#143d2b]"
                  />
                </div>

                <div className="flex items-center justify-between py-3 border-t border-[#EFE6DD]">
                  <span className="text-xs font-extrabold text-gray-500 uppercase">{t('quantity')}</span>
                  <div className="flex items-center gap-3 bg-[#F8ECE1] rounded-full p-1.5">
                    <button onClick={() => updateFoodDetailQty(-1)} className="w-9 h-9 rounded-full bg-white text-[#1E1E1E] flex items-center justify-center shadow-sm"><Minus className="w-4 h-4" /></button>
                    <span className="font-mono font-black text-lg text-[#1E1E1E] w-8 text-center">{foodDetail.quantity}</span>
                    <button onClick={() => updateFoodDetailQty(1)} className="w-9 h-9 rounded-full bg-white text-[#1E1E1E] flex items-center justify-center shadow-sm"><Plus className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
              <div className="p-4 border-t border-[#EFE6DD] bg-white rounded-b-[32px]">
                <button onClick={addDetailedItemToCart} className="w-full bg-[#143d2b] hover:bg-[#0e2c1f] text-white py-3.5 rounded-xl font-bold text-xs uppercase shadow-lg flex items-center justify-center gap-2 transition-all">
                  <PlusCircle className="w-4 h-4" /> {ctaLabel} · {(calculateUnitPrice(foodDetail.item, foodDetail.options) * foodDetail.quantity).toFixed(2)} ETB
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
              <p className="text-3xl font-mono font-black text-[#143d2b] mb-3">#{selectedOrderForConfirm.orderNumber}</p>
              <p className="text-xs text-gray-500 font-medium mb-4">
                {t('estimatedTime')}: <span className="font-bold text-[#1E1E1E]">{selectedOrderForConfirm.estimatedTime} min</span>
              </p>
              <div className="flex gap-3">
                <button onClick={() => { closeOrderConfirmation(); setShowLiveStatusModal(true); }} className="flex-1 bg-[#143d2b]/10 text-[#143d2b] py-3 rounded-xl font-bold text-xs uppercase">{t('trackOrder')}</button>
                <button onClick={() => { closeOrderConfirmation(); switchTab('menu'); }} className="flex-1 bg-[#1E1E1E] text-white py-3 rounded-xl font-bold text-xs uppercase">{t('orderMore')}</button>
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
                    onClick={() => notifyWaiter(item.id)} 
                    className="p-4 rounded-2xl border border-slate-100 bg-white hover:border-slate-300 hover:bg-slate-50 text-left transition-all active:scale-[0.98] flex flex-col items-start gap-2.5 shadow-xs"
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
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70">
            <div className="bg-white rounded-[32px] p-8 text-center shadow-2xl mx-4 max-w-sm w-full relative">
              {paymentVerificationType === 'verifying' && (
                <>
                  <div className="w-16 h-16 rounded-full bg-[#143d2b]/10 mx-auto mb-4 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-[#143d2b] animate-spin" />
                  </div>
                  <h3 className="text-lg font-black text-[#1E1E1E]">{t('verifyingPayment')}</h3>
                  <p className="text-xs text-gray-500 font-medium mt-2">{t('verifyingPaymentDesc')}</p>
                </>
              )}
              {paymentVerificationType === 'success' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-emerald-50 mx-auto mb-4 flex items-center justify-center">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                  </div>
                  <h3 className="text-lg font-black text-emerald-700">{t('paymentConfirmed')}</h3>
                  <p className="text-xs text-gray-500 font-medium mt-1">{payment.reference}</p>
                  <button onClick={() => { closePaymentVerification(); openReceiptModal(); }} className="mt-4 bg-[#143d2b] text-white px-6 py-3 rounded-full text-xs font-extrabold hover:bg-[#0e2c1f] transition-all">
                    {t('viewReceipt')}
                  </button>
                </>
              )}
              {paymentVerificationType === 'cash' && (
                <>
                  <div className="w-20 h-20 rounded-full bg-amber-50 mx-auto mb-4 flex items-center justify-center">
                    <Banknote className="w-10 h-10 text-amber-500" />
                  </div>
                  <h3 className="text-lg font-black text-[#1E1E1E]">{t('callWaiterForCash')}</h3>
                  <p className="text-xs text-gray-500 font-medium mt-1">A staff member will bring your bill shortly.</p>
                  <button onClick={closePaymentVerification} className="mt-4 bg-[#1E1E1E] text-white px-6 py-3 rounded-full text-xs font-extrabold hover:bg-stone-800 transition-all">
                    {t('cancel')}
                  </button>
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
              <div className="text-center pb-4 border-b border-[#EFE6DD] mb-4">
                <h2 className="text-lg font-black uppercase tracking-tight text-[#1E1E1E]">{restaurant.name}</h2>
                <p className="text-[10px] font-bold text-gray-500 mt-1 uppercase tracking-widest">{t('table')} {tableNumber}</p>
              </div>
              <div className="mb-4">
                {(() => {
                  const aggregatedMap = {};
                  orders.forEach(order => {
                    (Array.isArray(order.items) ? order.items : []).forEach(item => {
                      const key = `${item.id}-${JSON.stringify(item.options || {})}`;
                      if (!aggregatedMap[key]) {
                        aggregatedMap[key] = { ...item, quantity: 0, lineTotal: 0 };
                      }
                      const qty = Number(item.quantity ?? item.qty ?? 1);
                      const price = Number(item.price ?? item.unitPrice ?? 0);
                      aggregatedMap[key].quantity += qty;
                      aggregatedMap[key].lineTotal += Number(item.lineTotal ?? (price * qty));
                    });
                  });
                  return Object.values(aggregatedMap).map((oi, idx) => {
                    const name = oi.name ?? (lang === 'en' ? oi.nameEn : oi.nameAm) ?? 'Item';
                    return (
                      <div key={idx} className="flex justify-between items-start text-xs py-1.5 border-b border-dashed border-[#EFE6DD]">
                        <div>
                          <span className="font-mono font-bold text-gray-500">{oi.quantity}x</span>
                          <span className="font-extrabold text-[#1E1E1E] ml-1">{name}</span>
                        </div>
                        <span className="font-mono font-bold text-[#1E1E1E]">{oi.lineTotal.toFixed(2)}</span>
                      </div>
                    );
                  });
                })()}

                {(() => {
                  const aggSubtotal = orders.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0);
                  const aggTax = orders.reduce((sum, o) => sum + Number(o.tax_amount ?? o.tax ?? 0), 0);
                  const aggTotal = orders.reduce((sum, o) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
                  return (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between text-xs font-bold text-gray-500">
                        <span>{t('subtotal')}</span><span className="font-mono">{aggSubtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-xs font-bold text-gray-500">
                        <span>{t('vat')}</span><span className="font-mono">{aggTax.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-black pt-1 mt-1 border-t border-[#EFE6DD]">
                        <span className="text-[#1E1E1E]">{t('orderTotalLabel')}</span><span className="font-mono text-[#143d2b]">{aggTotal.toFixed(2)} ETB</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="bg-[#1E1E1E] rounded-2xl p-4 mt-2 text-center">
                <span className="text-white text-[10px] font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                <p className="font-mono font-black text-2xl text-[#143d2b]">{getTotalDue().toFixed(2)} ETB</p>
                <p className="text-[10px] text-gray-400 font-medium mt-1">{t('paymentMethod')}: {payment.method?.toUpperCase()}</p>
              </div>
              <div className="text-center mt-4">
                <button onClick={closeReceiptModal} className="bg-[#143d2b] text-white px-6 py-2.5 rounded-full text-xs font-extrabold hover:bg-[#0e2c1f] transition-all">
                  {t('closeReceipt')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-lg border-t border-[#E8DCD2] z-30 flex justify-center shadow-[0_-10px_30px_rgba(0,0,0,0.03)]">
          <div className="w-full max-w-md md:max-w-xl flex justify-around py-2.5">
            <button
              onClick={() => switchTab('menu')}
              className={`flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all ${activeTab === 'menu' ? 'font-black shadow-2xs' : 'text-gray-400'}`}
              style={activeTab === 'menu' ? { color: brand.primary || '#143D2B', backgroundColor: `${brand.primary || '#143D2B'}15` } : {}}
            >
              <LayoutGrid className="w-5 h-5" />
              <span className="text-[11px] font-bold">{t('menu')}</span>
            </button>
            <button
              onClick={() => switchTab('bill')}
              className={`relative flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all ${activeTab === 'bill' ? 'font-black shadow-2xs' : 'text-gray-400'}`}
              style={activeTab === 'bill' ? { color: brand.primary || '#143D2B', backgroundColor: `${brand.primary || '#143D2B'}15` } : {}}
            >
              <Receipt className="w-5 h-5" />
              {hasActiveOrder && <span className="absolute top-1 right-2 w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: brand.primary || '#143D2B' }} />}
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
  const templateId = restaurant?.template_id || restaurant?.dna_config?.template || 'nordic_oat';
  const defaultTemplate = CURATED_TEMPLATES.find(t => t.id === templateId) || CURATED_TEMPLATES[0];
  const brand = restaurant?.brand_colors || propBrand || defaultTemplate.colors;

  const filteredItems = getFilteredMenuItems();
  const cartItemCount = cart.reduce((sum, line) => sum + (line.quantity || 1), 0);
  const handleOpenCart = openCartModal || (() => setIsCartOpen?.(true));

  // 1. Add state for the options sheet
  const [showCallModal, setShowCallModal] = useState(false);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [waiterCalledSuccess, setWaiterCalledSuccess] = useState(false);

  // 2. Click handler for the header bell button
  const handleBellClick = () => {
    if (waiterCalledSuccess) return; // In cooldown
    setShowCallModal(true);          // Opens the reasons sheet
  };

  // 3. Action handler when user picks a specific reason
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
          call_type: reasonKey, // 'water', 'bill', 'service', 'cleaning'
          status: 'pending',
          created_at: new Date().toISOString()
        });

      if (error) throw error;

      setWaiterCalledSuccess(true);
      showToast?.(
        lang === 'am' ? `አስተናጋጅ ተጠርቷል: ${reasonLabel.am}` : `Server alerted: ${reasonLabel.en}`,
        'success'
      );

      // 30s cooldown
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
      {/* ========================================================================= */}
      {/* 1. CLEAN & MINIMAL STICKY HEADER                                          */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 pt-3.5 pb-2.5 flex items-center justify-between border-b border-gray-100 -mx-4 -mt-4 mb-3">
        {/* Brand Identity */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 overflow-hidden flex items-center justify-center shrink-0">
            {restaurant?.logo_url ? (
              <img src={restaurant.logo_url} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <span className="font-black text-sm" style={{ color: brand.primary || '#143D2B' }}>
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
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0"
                style={{ backgroundColor: `${brand.primary || '#143D2B'}15`, color: brand.primary || '#143D2B' }}
              >
                Table {tableNumber || '01'}
              </span>
            </div>
            <p className="text-[11px] font-medium text-gray-400 -mt-0.5 tracking-tight truncate">
              {restaurant?.tagline || (lang === 'am' ? 'ትኩስ • የሀገር ቤት • እውነተኛ' : 'Fresh • Local • Authentic')}
            </p>
          </div>
        </div>

        {/* Top Right Actions: Call Staff, Cart Badge & Bilingual Toggle */}
        <div className="flex items-center space-x-2 shrink-0">
          {/* Call Waiter Bell Button */}
          <button
            type="button"
            onClick={handleBellClick}
            disabled={waiterCalledSuccess}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              waiterCalledSuccess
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

          {/* Cart Icon Button with dynamic badge */}
          <button
            type="button"
            onClick={handleOpenCart}
            className="relative p-2 text-gray-800 rounded-full active:scale-90 transition-transform"
            aria-label="View Cart"
          >
            <svg className="w-6 h-6 stroke-[2.2] stroke-current fill-none" viewBox="0 0 24 24">
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
            {cartItemCount > 0 && (
              <span
                className="absolute top-0.5 right-0.5 w-[18px] h-[18px] text-white font-bold text-[10.5px] rounded-full flex items-center justify-center shadow-xs"
                style={{ backgroundColor: brand.primary || '#143D2B' }}
              >
                {cartItemCount}
              </span>
            )}
          </button>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="flex items-center bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-full px-2.5 py-1 text-xs font-bold text-gray-800 transition-colors active:scale-95"
          >
            <span className={lang === 'en' ? 'font-black' : 'text-gray-400 font-semibold'} style={lang === 'en' ? { color: brand.primary || '#143D2B' } : {}}>EN</span>
            <span className="mx-1 text-gray-300 font-normal">|</span>
            <span className={lang === 'am' ? 'font-black' : 'text-gray-400 font-semibold'} style={lang === 'am' ? { color: brand.primary || '#143D2B' } : {}}>አማ</span>
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. MENU SECTION TITLE & CATEGORY PILLS                                    */}
      {/* ========================================================================= */}
      <div className="mb-3">
        <h2 className="text-[24px] font-extrabold tracking-tight text-gray-950 mb-2.5">
          {lang === 'am' ? 'ምግባችን' : 'Our Menu'}
        </h2>

        {/* Category Filter Pills (Horizontal Scroll) */}
        <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className="px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-all active:scale-95 shadow-xs"
            style={(selectedCategory === 'All' || selectedCategory === 'all') ? { backgroundColor: brand.primary || '#143D2B', color: '#FFFFFF' } : { backgroundColor: brand.card || '#FFFFFF', color: brand.muted_text || '#6B7280' }}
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
                className="px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-all active:scale-95 shadow-xs"
                style={isSelected ? { backgroundColor: brand.primary || '#143D2B', color: '#FFFFFF' } : { backgroundColor: brand.card || '#FFFFFF', color: brand.muted_text || '#6B7280' }}
              >
                {catName}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MINIMAL DISH LIST CARDS                                                */}
      {/* ========================================================================= */}
      <div className="space-y-3 mb-28">
        {filteredItems.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-xs">
            {lang === 'am' ? 'በዚህ ክፍል ውስጥ ምንም ምግብ አልተገኘም።' : 'No dishes available in this section.'}
          </div>
        ) : (
          filteredItems.map((item) => {
            const title = lang === 'am' && (item.name_am || item.nameAm) ? (item.name_am || item.nameAm) : (item.name_en || item.nameEn || item.name || item.nameAm);
            const desc = lang === 'am' && (item.description_am || item.desc) ? (item.description_am || item.desc) : (item.description_en || item.desc || item.description);
            const imageUrl = item.image_url || item.img;

            const handleAddToCart = (targetItem) => {
              if (!targetItem) return;
              const itemId = typeof targetItem === 'object' ? targetItem.id : targetItem;
              const dishObj = typeof targetItem === 'object' ? targetItem : (item || {});
              if (dishObj.addOns && dishObj.addOns.length > 0) {
                openFoodDetailModal(itemId);
              } else {
                addToCart(itemId, 1, { addOns: [], notes: '' });
              }
            };

            return (
              <div
                key={item.id}
                onClick={() => openFoodDetailModal(item.id)}
                className="bg-white rounded-2xl p-2.5 shadow-xs border border-[#e7eaee] flex items-center justify-between cursor-pointer active:scale-[0.98] transition-all"
              >
                {/* Left: 92px Rounded Food Thumbnail */}
                <div className="w-[92px] h-[92px] rounded-xl overflow-hidden shrink-0 bg-gray-100">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300 text-xl font-bold bg-gray-50">
                      🍽️
                    </div>
                  )}
                </div>

                {/* Middle: Dish Text & Price */}
                <div className="flex-1 min-w-0 px-3 py-0.5">
                  <h3 className="font-extrabold text-[14px] leading-snug text-gray-950 truncate">
                    {title}
                  </h3>
                  <p className="text-[11.5px] text-gray-400 font-normal leading-tight mt-0.5 line-clamp-2">
                    {desc || (lang === 'am' ? 'ትኩስ የተዘጋጀ' : 'Freshly prepared daily.')}
                  </p>
                  <div className="mt-2">
                    <span className="text-[13px] font-extrabold tracking-tight" style={{ color: brand.primary || '#143D2B' }}>
                      ETB {Number(item.price || 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Right: Circular '+' Add Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToCart(item);
                  }}
                  aria-label={`Add ${title}`}
                  className="w-8 h-8 rounded-full text-white flex items-center justify-center shrink-0 shadow-xs active:scale-90 transition-transform mr-1 cursor-pointer border-0"
                  style={{ backgroundColor: brand.primary || '#143D2B', color: '#FFFFFF' }}
                >
                  <Plus className="w-4 h-4 stroke-[2.6]" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* 3. The Options Bottom Sheet JSX */}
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
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full bg-gray-100"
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
                  className="flex flex-col items-center justify-center p-4 rounded-xl border border-gray-200 hover:border-emerald-600 hover:bg-emerald-50/50 transition-all active:scale-95 text-center group"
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
// FOOD CARD COMPONENT
// ============================================================
const FoodCard = ({ item, t, lang, openFoodDetailModal, decrementAnyCartLine, cart, addToCart, dna = {} }) => {
  const inCartQty = cart.filter((line) => line.itemId === item.id).reduce((sum, l) => sum + l.quantity, 0);
  const primaryColor = dna.primaryColor || '#143D2B';
  const accentColor = dna.accentColor || '#E8F0EA';
  const ctaLabel = dna.ctaText || (lang === 'am' ? 'ጨምር' : 'Add');

  const handleQuickAdd = (e, item) => {
    e.stopPropagation();
    if (item.addOns && item.addOns.length > 0) {
      openFoodDetailModal(item.id);
    } else {
      addToCart(item.id, 1, { addOns: [], notes: '' });
    }
  };

  return (
    <div
      className="bg-white rounded-xl overflow-hidden flex flex-col justify-between border border-[#EFE6DD] shadow-2xs hover:shadow-md transition-all active:scale-[0.98] cursor-pointer group"
      onClick={() => openFoodDetailModal(item.id)}
    >
      {/* Top Image */}
      <div className="relative w-full aspect-[4/3] overflow-hidden rounded-t-xl bg-[#F7ECE1]/60 shrink-0">
        {item.img ? (
          <img
            src={item.img}
            alt={lang === 'en' ? item.nameEn : item.nameAm}
            className="w-full aspect-[4/3] object-cover rounded-t-xl transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#F7ECE1] text-gray-400">
            <Utensils className="w-8 h-8 opacity-30" />
          </div>
        )}
        {(item.isPopular || item.tag) && (
          <span
            style={{ backgroundColor: `${accentColor}E6`, color: '#FFFFFF' }}
            className="absolute top-2 left-2 text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-sm backdrop-blur-xs"
          >
            {item.tag || (lang === 'am' ? 'ተወዳጅ' : 'Popular')}
          </span>
        )}
      </div>

      {/* Card Content */}
      <div className="p-3 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-sm text-[#1E1E1E] leading-tight line-clamp-1 mb-1 group-hover:text-[#E86315] transition-colors">
            {lang === 'en' ? item.nameEn : item.nameAm}
          </h3>
          <p className="text-[11px] text-[#5C554F] line-clamp-2 leading-relaxed font-normal mb-2">
            {item.desc}
          </p>
        </div>

        {/* Bottom Row: Price & Circular Orange + Button */}
        <div className="flex items-center justify-between pt-1 mt-auto">
          <span className="font-extrabold text-xs sm:text-sm font-mono text-[#E86315]" style={{ color: primaryColor }}>
            {Number(item.price || 0).toFixed(0)} <span className="text-[10px] font-bold text-gray-500">ETB</span>
          </span>

          {inCartQty === 0 ? (
            <button
              onClick={(e) => handleQuickAdd(e, item)}
              style={{ backgroundColor: primaryColor }}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full hover:opacity-90 text-white flex items-center justify-center shadow-xs active:scale-90 transition-transform shrink-0"
              title={ctaLabel}
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          ) : (
            <div className="bg-white rounded-full p-0.5 px-1 flex items-center gap-1 shadow-xs border border-[#E8DCD2]">
              <button
                onClick={(e) => { e.stopPropagation(); decrementAnyCartLine(item.id); }}
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full text-gray-400 hover:text-[#1E1E1E] flex items-center justify-center hover:bg-gray-50 transition-colors"
              >
                <Minus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              </button>
              <span className="text-[#1E1E1E] font-bold text-xs sm:text-sm w-3.5 sm:w-4 text-center">
                {inCartQty}
              </span>
              <button
                onClick={(e) => handleQuickAdd(e, item)}
                style={{ backgroundColor: primaryColor }}
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full hover:opacity-90 text-white flex items-center justify-center shadow-xs transition-transform active:scale-90"
              >
                <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================
// ORDERS & BILL TABS
// ============================================================
const OrdersTab = ({ t, lang, restaurant, tableNumber, orders, kitchenStatusMap, switchTab, handleCancelOrder }) => {
  return (
    <div className="max-w-md mx-auto px-4 pb-8 space-y-4 w-full">
      {orders.length === 0 ? (
        <div className="text-center py-10 bg-white rounded-[28px] border border-[#E8DCD2] shadow-sm">
          <ChefHat className="w-12 h-12 text-gray-300 mx-auto mb-2" />
          <p className="text-xs font-bold text-gray-500">{t('noActiveOrders')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map(order => (
            <OrderCard key={order.id} order={order} kitchenStatusMap={kitchenStatusMap} lang={lang} handleCancelOrder={handleCancelOrder} restaurant={restaurant} />
          ))}
        </div>
      )}
    </div>
  );
};

const OrderCard = ({ order, kitchenStatusMap, lang, handleCancelOrder, restaurant }) => {
  const primaryColor = restaurant?.brand_colors?.primary || '#143D2B';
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
            <span className="font-extrabold text-base text-[#1A1A1A]">#{order.orderNumber}</span>
            <span className="bg-blue-50 text-blue-600 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
              {statusLabels[lang]?.[activeStep] || statusLabels.en[activeStep]}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 font-medium">
            {time} • {itemCount} items • {totalAmount} ETB
          </p>
        </div>
        <div className="text-right flex flex-col items-end gap-1">
          <div>
            <p className="text-[10px] text-gray-400 font-bold uppercase">Estimated Time</p>
            <p className="font-extrabold text-sm text-[#E86315]">{estimatedTime} min</p>
          </div>
          {currentStatusIndex === 0 && handleCancelOrder ? (
            <button onClick={() => handleCancelOrder(order.id)} className="mt-2 text-[11px] font-bold text-red-600 border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl transition-all">Cancel Order</button>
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

const BillTab = ({
  brand,
  t,
  lang,
  restaurant,
  tableNumber,
  orders,
  kitchenStatusMap,
  payment,
  setPayment,
  selectPayment,
  handleDigitalPayment,
  handleCashPayment,
  openReceiptModal,
  setBillTip,
  getTotalDue,
  paymentMethods,
  handleReceiptUpload,
  handleCancelOrder,
  showToast
}) => {
  const brandColors = brand || restaurant?.brand_colors || CURATED_TEMPLATES[0].colors;
  const primaryColor = brandColors.primary || '#143D2B';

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
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all"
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

  const subtotal = orders.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0);
  const serviceCharge = orders.reduce((sum, o) => sum + Number(o.service_charge ?? 0), 0);
  const tax = orders.reduce((sum, o) => sum + Number(o.tax_amount ?? o.tax ?? 0), 0);
  const orderTotal = orders.reduce((sum, o) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
  const tip = Number(payment.tip || 0);
  const totalDue = getTotalDue();

  const taxRate = parseFloat(restaurant?.tax_rate) || 15;
  const rawTaxRate = taxRate > 1 ? taxRate : taxRate * 100;

  const serviceRate = parseFloat(restaurant?.service_charge) || 0;
  const rawServiceRate = serviceRate > 1 ? serviceRate : serviceRate * 100;

  const aggregatedItemsMap = {};
  orders.forEach(order => {
    (Array.isArray(order.items) ? order.items : []).forEach(item => {
      const key = `${item.id}-${JSON.stringify(item.options || {})}`;
      if (!aggregatedItemsMap[key]) {
        aggregatedItemsMap[key] = { ...item, quantity: 0, lineTotal: 0 };
      }
      const qty = Number(item.quantity ?? item.qty ?? 1);
      const price = Number(item.price ?? item.unitPrice ?? 0);
      aggregatedItemsMap[key].quantity += qty;
      aggregatedItemsMap[key].lineTotal += Number(item.lineTotal ?? (price * qty));
    });
  });
  const aggregatedItems = Object.values(aggregatedItemsMap);

  return (
    <div className="w-full bg-[#F4F7F5] min-h-screen animate-in fade-in duration-200 pb-[140px]">
      {/* Header (Top App Header) */}
      <div 
        className="w-full px-4 pt-6 pb-8 shadow-sm"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="flex justify-between items-center max-w-md mx-auto">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => { /* back action */ }}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            </button>
            <div>
              <h1 className="font-bold text-lg text-white leading-tight">Bill</h1>
              <p className="text-[11px] text-white/70 font-medium">{lang === 'am' ? 'ትዕዛዝዎን ይገምግሙ እና ክፍያዎን ያጠናቅቁ' : 'Review your order and complete payment'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1.5 bg-white/10 text-white border border-white/20">
              <Users className="w-3.5 h-3.5" />
              <span>{t('table')} {tableNumber}</span>
              <span className="opacity-50 ml-1">|</span>
              <span className="font-mono">{aggregatedItems.length}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 -mt-4 space-y-4 w-full relative z-10">
        {/* 1. RECEIPT CARD CONTAINER */}
        <div className="bg-white rounded-t-[32px] sm:rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
          {/* Receipt Header */}
          <div className="flex justify-between items-center pb-3 border-b border-gray-100">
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

          {/* Item List */}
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
                  {item.lineTotal.toFixed(2)} <span className="text-[10px] text-slate-400 font-medium">ETB</span>
                </span>
              </div>
            ))}
          </div>

          {/* Pending round cancel buttons if any */}
          {orders.filter(o => o.status === 0).length > 0 && handleCancelOrder && (
            <div className="pt-2 pb-1 space-y-1.5 border-t border-gray-100">
              {orders.filter(o => o.status === 0).map(order => (
                <div key={order.id} className="flex justify-between items-center">
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-md">
                    Order #{order.orderNumber} (Pending)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCancelOrder(order.id)}
                    className="text-[10px] text-slate-400 hover:text-red-600 underline font-semibold transition-colors"
                  >
                    Cancel round
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Dashed divider line above totals */}
          <div className="border-t border-dashed border-slate-300 pt-4 space-y-2.5">
            <div className="flex justify-between text-xs font-medium text-slate-500">
              <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
              <span className="font-mono font-medium text-slate-800">{subtotal.toFixed(2)} ETB</span>
            </div>

            {serviceCharge > 0 && (
              <div className="flex justify-between text-xs font-medium text-slate-500">
                <span>{lang === 'am' ? `የአገልግሎት ክፍያ (${rawServiceRate}%)` : `Service (${rawServiceRate}%)`}</span>
                <span className="font-mono font-medium text-slate-800">+{serviceCharge.toFixed(2)} ETB</span>
              </div>
            )}

            <div className="flex justify-between text-xs font-medium text-slate-500">
              <span>{lang === 'am' ? `ተ.እ.ታ (${rawTaxRate}%)` : `VAT (${rawTaxRate}%)`}</span>
              <span className="font-mono font-medium text-slate-800">+{tax.toFixed(2)} ETB</span>
            </div>

            {tip > 0 && (
              <div className="flex justify-between text-xs font-medium text-slate-500">
                <span>{lang === 'am' ? 'ጉርሻ' : 'Tip'}</span>
                <span className="font-mono font-medium text-slate-800">+{tip.toFixed(2)} ETB</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-3 border-t border-gray-100">
              <span className="font-bold text-sm text-slate-900">{lang === 'am' ? 'ጠቅላላ ዕዳ' : 'Total Due'}</span>
              <span className="font-black text-2xl tracking-tight" style={{ color: primaryColor }}>
                {totalDue.toFixed(2)} <span className="text-xs font-bold text-slate-500">ETB</span>
              </span>
            </div>
          </div>
        </div>

        {/* 2. COMPACT & SUBTLE TIPPING SECTION */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm space-y-3">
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
            {[20, 50, 100].map(amount => {
              const isSelected = payment.tip === amount;
              return (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setBillTip(amount)}
                  className="font-bold rounded-xl py-2 text-[11px] transition-all border active:scale-95"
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
              onClick={() => setBillTip(0)}
              className="font-bold rounded-xl py-2 text-[11px] transition-all border active:scale-95"
              style={(!payment.tip || payment.tip === 0) ? {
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
          <div className="mt-3 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">ETB</span>
            <input
              type="number"
              min="0"
              placeholder={lang === 'am' ? "የጉርሻ መጠን (ETB)" : "Custom Tip (ETB)"}
              value={![0, 20, 50, 100].includes(payment.tip) && payment.tip ? payment.tip : ''}
              onChange={(e) => setBillTip(e.target.value ? Number(e.target.value) : 0)}
              className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:bg-white focus:border-slate-400 transition-colors placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* 3. BRANDED PAYMENT METHOD & ACCOUNT DETAILS */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm space-y-4">
          <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Payment Method'}
          </h3>

          {/* Branded Payment Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {paymentMethods.map(method => {
              const isSelected = payment.method === method.id;
              const Icon = getPaymentIcon(method.id);

              return (
                <label
                  key={method.id}
                  className={`relative p-3 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all active:scale-[0.99] ${
                    isSelected ? 'shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                  style={isSelected ? {
                    borderColor: primaryColor,
                    backgroundColor: `${primaryColor}05`
                  } : {}}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    className="sr-only"
                    checked={isSelected}
                    onChange={() => selectPayment(method.id)}
                  />
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center mb-2 transition-colors"
                    style={isSelected ? {
                      backgroundColor: primaryColor,
                      color: '#FFFFFF'
                    } : {
                      backgroundColor: '#F1F5F9',
                      color: '#64748B'
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`font-bold text-xs ${isSelected ? 'text-slate-900' : 'text-slate-600'}`}>
                    {method.label || t(method.nameKey) || method.nameKey}
                  </span>
                  
                  {/* Active Indicator (Top Right Corner) */}
                  {isSelected && (
                    <div className="absolute top-2 right-2 w-3.5 h-3.5 rounded-full flex items-center justify-center bg-white shadow-sm">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: primaryColor }} />
                    </div>
                  )}
                </label>
              );
            })}
          </div>

          {/* Branded Account Details Card */}
          {payment.method && payment.method !== 'cash' && (
            <div className="space-y-4 pt-3 mt-1 border-t border-gray-100">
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

                return (
                  <div
                    className="rounded-xl p-4 border flex items-center justify-between shadow-sm relative overflow-hidden"
                    style={isTelebirr ? {
                      backgroundColor: '#00B4D80A',
                      borderColor: '#00B4D830'
                    } : {
                      backgroundColor: `${primaryColor}08`,
                      borderColor: `${primaryColor}20`
                    }}
                  >
                    <div className="space-y-1 min-w-0 flex-1 pr-3">
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isTelebirr ? '#00B4D8' : primaryColor }} />
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {isTelebirr ? 'Telebirr Account Details' : (lang === 'am' ? 'የመለያ መረጃ' : 'Account Details')}
                        </p>
                      </div>
                      
                      <p className="font-bold text-xs text-slate-900 truncate uppercase">
                        {accName || restaurant?.name || 'Restaurant Account'}
                      </p>
                      
                      <p className="font-mono font-bold text-base text-slate-900 tracking-tight select-all">
                        {accNo || 'Not Configured'}
                      </p>
                    </div>

                    {accNo && (
                      <button
                        type="button"
                        onClick={async () => {
                          const success = await copyTextToClipboard(accNo);
                          if (success) {
                            showToast(lang === 'am' ? 'ተቀድቷል!' : 'Copied!', 'success', 2000);
                          } else {
                            showToast(lang === 'am' ? 'መቅዳት አልተቻለም' : 'Could not copy', 'error');
                          }
                        }}
                        className="px-3 py-2 rounded-lg text-[11px] font-bold border shadow-sm active:scale-95 transition-all shrink-0 flex items-center gap-1.5"
                        style={isTelebirr ? {
                          backgroundColor: '#00B4D8',
                          color: '#FFFFFF',
                          borderColor: '#00B4D8'
                        } : {
                          backgroundColor: primaryColor,
                          color: '#FFFFFF',
                          borderColor: primaryColor
                        }}
                      >
                        <Copy className="w-3 h-3" />
                        <span>{lang === 'am' ? 'ቅዳ' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                );
              })()}
              
              {/* Transaction Reference Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  {lang === 'am' ? 'የግብይት ማጣቀሻ (አማራጭ)' : 'Transaction Reference (Optional)'}
                </label>
                <input
                  type="text"
                  placeholder={lang === 'am' ? 'ምሳሌ: FT2938XYZ...' : 'e.g. FT2938XYZ...'}
                  value={payment.reference || ''}
                  onChange={(e) => setPayment(prev => ({ ...prev, reference: e.target.value }))}
                  className="w-full bg-[#F8FAFC] border border-gray-200 px-4 py-3 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-slate-300 transition"
                />
              </div>

              {/* Receipt Upload Zone */}
              <div className="border-2 border-dashed border-gray-300 hover:border-gray-400 py-6 px-4 rounded-xl text-center relative overflow-hidden bg-[#F8FAFC] transition-colors cursor-pointer group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                />
                <Upload className="w-6 h-6 text-slate-400 group-hover:text-slate-600 mx-auto mb-2 transition-colors" />
                <p className="text-sm font-bold text-slate-700">
                  {payment.uploadedReceiptName || (lang === 'am' ? 'የደረሰኝ ቅጽ ያያይዙ' : 'Upload Receipt Screenshot')}
                </p>
                <p className="text-[11px] text-slate-500 font-medium mt-1">
                  {lang === 'am' ? 'PNG ወይም JPG እስከ 5MB (አማራጭ)' : 'PNG or JPG up to 5MB (Optional)'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Sticky Footer Actions */}
      <div className="fixed bottom-0 left-0 right-0 md:bottom-4 md:left-1/2 md:-translate-x-1/2 w-full md:max-w-md bg-white border-t border-gray-100 p-4 drop-shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20 rounded-t-3xl md:rounded-2xl">
        <button
          type="button"
          onClick={() => payment.method === 'cash' ? handleCashPayment() : handleDigitalPayment()}
          disabled={!payment.method || (payment.method !== 'cash' && !payment.uploadedReceiptName)}
          className="w-full py-3.5 rounded-xl font-bold text-[13px] uppercase tracking-wider text-white shadow-md active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          style={{ backgroundColor: payment.method && (payment.method === 'cash' || payment.uploadedReceiptName) ? primaryColor : '#CBD5E1' }}
        >
          {!payment.method
            ? (lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Payment Method')
            : payment.method === 'cash'
              ? (lang === 'am' ? 'በጥሬ ገንዘብ ክፈሉ' : 'Settle with Cash')
              : payment.uploadedReceiptName
                ? (lang === 'am' ? 'ከፍያለሁ & ደረሰኝ አያይዣለሁ' : "I've Paid & Uploaded")
                : (lang === 'am' ? 'ለማስቀጠል ደረሰኝ አያይዙ' : 'Attach Receipt to Continue')}
        </button>
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
          className="w-full mt-3 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
        >
          {lang === 'am' ? 'ተመለስ' : 'Cancel & Return to Menu'}
        </button>
      </div>
    </div>
  );

};

export default App;