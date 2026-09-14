import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { extractReceiptReference } from '../utils/receiptOcr';
import { copyTextToClipboard } from '../utils/clipboard';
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

    const channel = supabase.channel('table_orders_updates')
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
      const isTaxEnabled = Boolean(restaurant.enable_tax);
      const rawTaxRate = parseFloat(restaurant.tax_rate) || 0;
      // If rate > 1 (e.g. 15), convert to 0.15
      const taxRate = rawTaxRate > 1 ? rawTaxRate / 100 : rawTaxRate;
      
      const rawServiceRate = parseFloat(restaurant.service_charge) || 0;
      const serviceRate = rawServiceRate > 1 ? rawServiceRate / 100 : rawServiceRate;
      const serviceCharge = subtotal * serviceRate;

      let tax = 0;
      let total = subtotal + serviceCharge;
      
      if (isTaxEnabled) {
         if (restaurant.vat_mode === 'inclusive') {
             tax = subtotal - (subtotal / (1 + taxRate));
             total = subtotal + serviceCharge;
         } else {
             tax = subtotal * taxRate;
             total = subtotal + tax + serviceCharge;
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
        subtotal: subtotal,
        tax_amount: tax,
        service_charge: serviceCharge,
        tip: 0,
        total_amount: total,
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
        subtotal,
        tax,
        serviceCharge,
        tip: 0,
        total,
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

  const handleReceiptUpload = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    showToast(
      lang === 'am' ? 'ደረሰኝን በመቃኘት ላይ...' : 'Scanning receipt for Transaction ID...',
      'info',
      4000
    );

    let extractedRef = '';
    try {
      extractedRef = await extractReceiptReference(file);
      showToast(
        lang === 'am' ? `ማጣቀሻ ቁጥር ተገኝቷል: ${extractedRef}` : `Extracted Ref: ${extractedRef}`,
        'success',
        4000
      );
    } catch (ocrErr) {
      console.warn('OCR extraction error:', ocrErr);
      showToast(
        lang === 'am'
          ? 'ትክክለኛ የማጣቀሻ ቁጥር በምስሉ ላይ አልተገኘም። እባክዎ ጥራት ያለው ምስል ይስቀሉ ወይም ቁጥሩን በእጅ ያስገቡ።'
          : 'Invalid receipt: No valid transaction reference ID found in this image. Please upload a clear receipt or enter the reference manually.',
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
  }, [restaurant, tableNumber, showToast, lang]);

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

  const handleCashPayment = useCallback(() => {
    setPaymentVerificationType('cash');
    setShowPaymentVerification(true);
    setTimeout(() => {
      setShowPaymentVerification(false);
      showToast('Waiter notified for cash payment', 'info', 4000);
    }, 1500);
  }, [showToast]);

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
      if (!restaurant) return;
      closeCallWaiterModal();

      try {
        await supabase.from('table_calls').insert({
          restaurant_id: restaurant.id,
          table_number: tableNumber,
          call_type: type,
          status: 'pending'
        });

        const messageMap = {
          help: 'A staff member is coming to help you.',
          water: 'Water is on the way!',
          bill: 'Your bill is being prepared.',
          service: 'A staff member will be with you shortly.',
        };
        showToast(messageMap[type] || t('waiterNotified'), 'success', 3000);
      } catch (err) {
        console.error('Error notifying waiter:', err);
        showToast('Could not notify waiter. Please try again.', 'error');
      }
    },
    [restaurant, tableNumber, showToast, t, closeCallWaiterModal]
  );

  // ============================================================
  // ORDER CONFIRMATION
  // ============================================================
  const closeOrderConfirmation = useCallback(() => {
    setShowOrderConfirmation(false);
    setSelectedOrderForConfirm(null);
  }, []);

  // ============================================================
  // RENDER HELPERS
  // ============================================================
  const getTotalDue = useCallback(() => {
    const ordersTotal = orders.reduce((sum, order) => sum + order.total, 0);
    return ordersTotal + (payment.tip || 0);
  }, [orders, payment.tip]);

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

  // Extract Restaurant DNA Configuration
  const dna = restaurant?.dna_config || {};
  const primaryColor = dna.primaryColor || restaurant?.theme_color || '#E86315';
  const accentColor = dna.accentColor || '#10B981';
  const cardRadius = dna.cardRadius || 'rounded-[26px]';
  const fontClass = dna.fontChoice === 'serif' ? 'font-serif' : dna.fontChoice === 'luxury' ? 'font-serif tracking-wide' : 'font-sans';
  const ctaLabel = dna.ctaText || (lang === 'am' ? 'ጨምር' : 'Add');

  return (
    <div className={`w-full min-h-screen bg-[#FFFBF8] text-[#1A1A1A] flex flex-col items-center ${fontClass}`}>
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
                  : 'bg-[#E86315]'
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
            />
          )}
        </div>

        {/* Floating Action Elements */}
        <div className={`fixed right-4 md:right-8 bottom-24 z-40 flex flex-col items-end gap-2.5 pointer-events-none transition-all ${activeTab === 'bill' ? 'hidden' : ''}`}>
          {cartCount === 0 && hasActiveOrder && (
            <button
              onClick={() => setShowLiveStatusModal(true)}
              style={{ backgroundColor: primaryColor }}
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

        {/* FLOATING CART SUMMARY BAR */}
        {cartCount > 0 && activeTab === 'menu' && (
          <div className="fixed bottom-20 inset-x-0 z-40 px-4 pointer-events-none">
            <div 
              onClick={openCartModal}
              className="max-w-md mx-auto pointer-events-auto bg-[#D36028] text-white rounded-3xl p-3 flex items-center justify-between gap-3 shadow-xl shadow-[#D36028]/25 cursor-pointer active:scale-[0.98] transition-all"
            >
              {/* Cart Icon Box */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-5 h-5 text-white" />
                </div>

                {/* Total Summary Text */}
                <div className="min-w-0">
                  <div className="font-extrabold text-sm tracking-tight leading-tight">
                    {cartCount} {cartCount === 1 ? 'item' : 'items'} - {cartTotal.toLocaleString()} ETB
                  </div>
                  <p className="text-[11px] text-white/80 font-medium truncate mt-0.5">
                    {t('reviewOrder')}
                  </p>
                </div>
              </div>

              {/* Pill "View >" Button */}
              <button 
                type="button"
                className="px-4 py-2 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white text-xs font-black tracking-wide shrink-0 transition-colors inline-flex items-center gap-1"
              >
                <span>View</span>
                <span>&gt;</span>
              </button>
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
              className="w-full max-w-lg bg-[#FFFBF8] rounded-t-[36px] border-t border-[#EFE6DD] shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 1. Header Drag Handle & Title */}
              <div className="pt-3 px-6 pb-4 border-b border-[#EFE6DD] shrink-0 bg-white">
                <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-[#D36028]/10 text-[#D36028] flex items-center justify-center font-bold">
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

              {/* 2. Scrollable Cart Items List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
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
                          <span className="font-bold text-xs text-[#D36028] mt-0.5 block">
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
                            className="w-6 h-6 rounded-lg bg-[#D36028] text-white font-bold flex items-center justify-center hover:bg-[#c05420] transition-colors shadow-2xs"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5" style={{ color: primaryColor }} /> {t('specialInstructions')}
                  </label>
                  <input
                    type="text"
                    value={kitchenNotes}
                    onChange={(e) => setKitchenNotes(e.target.value)}
                    className="w-full bg-[#FFF9F5] border border-[#E8DCD2] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#E86315]"
                  />
                </div>
                <div className="flex justify-between items-center text-sm mb-1">
                  <span className="font-bold text-gray-500 text-xs uppercase tracking-wider">{t('orderTotal')}</span>
                  <span className="font-mono font-black text-xl" style={{ color: primaryColor }}>
                    {cartTotal.toFixed(2)} ETB
                  </span>
                </div>
                <button
                  onClick={confirmAndSendOrder}
                  disabled={isSubmittingOrder || cart.length === 0}
                  style={{ backgroundColor: primaryColor }}
                  className="w-full hover:opacity-90 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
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
                    <p className="text-sm font-bold" style={{ color: primaryColor }}>{lang === 'en' ? foodDetail.item.nameAm : foodDetail.item.nameEn}</p>
                    <p className="text-xs text-gray-500 font-medium mt-1">{foodDetail.item.desc}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="font-mono font-black text-xl" style={{ color: primaryColor }}>{foodDetail.item.price.toFixed(2)} ETB</span>
                      <span className="text-[10px] font-bold text-gray-400 flex items-center gap-0.5"><Clock className="w-3 h-3" /> {foodDetail.item.estimatedTime} min</span>
                    </div>
                  </div>
                  <button onClick={closeFoodDetailModal} className="w-10 h-10 rounded-full bg-[#F8ECE1] flex items-center justify-center text-[#1E1E1E]"><X className="w-4 h-4" /></button>
                </div>

                {foodDetail.item.addOns?.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase mb-2 flex items-center gap-1.5">
                      <PlusCircle className="w-3.5 h-3.5" style={{ color: primaryColor }} /> {t('addOns')}
                    </label>
                    <div className="space-y-2">
                      {foodDetail.item.addOns.map((addOn) => {
                        const isSelected = (foodDetail.options.addOns || []).includes(addOn.id);
                        return (
                          <button key={addOn.id} onClick={() => toggleAddOn(addOn.id)} style={isSelected ? { borderColor: primaryColor, backgroundColor: `${primaryColor}15` } : {}} className={`w-full flex items-center justify-between p-3 rounded-xl border ${isSelected ? '' : 'border-[#EFE6DD]'}`}>
                            <span className="flex items-center gap-2">
                              <div style={isSelected ? { borderColor: primaryColor, backgroundColor: primaryColor } : {}} className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${isSelected ? '' : 'border-[#EFE6DD]'}`}>
                                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                              </div>
                              <span className="text-xs font-bold text-[#1E1E1E]">{addOn.name}</span>
                            </span>
                            <span className="font-mono font-bold text-xs" style={{ color: isSelected ? primaryColor : undefined }}>+{addOn.price.toFixed(2)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mb-4">
                  <label className="block text-[11px] font-extrabold text-[#1E1E1E] uppercase mb-2 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5" style={{ color: primaryColor }} /> {t('itemInstructions')}
                  </label>
                  <input
                    type="text"
                    value={foodDetail.options.notes || ''}
                    onChange={(e) => setFoodDetail((prev) => ({ ...prev, options: { ...prev.options, notes: e.target.value } }))}
                    className="w-full bg-[#FFFBF8] border border-[#EFE6DD] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#E86315]"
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
                <button onClick={addDetailedItemToCart} style={{ backgroundColor: primaryColor }} className="w-full hover:opacity-90 text-white py-4 rounded-2xl font-black text-xs uppercase shadow-lg flex items-center justify-center gap-2">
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
              <p className="text-3xl font-mono font-black text-[#E86315] mb-3">#{selectedOrderForConfirm.orderNumber}</p>
              <p className="text-xs text-gray-500 font-medium mb-4">
                {t('estimatedTime')}: <span className="font-bold text-[#1E1E1E]">{selectedOrderForConfirm.estimatedTime} min</span>
              </p>
              <div className="flex gap-3">
                <button onClick={() => { closeOrderConfirmation(); setShowLiveStatusModal(true); }} className="flex-1 bg-[#FFF5EC] text-[#E86315] py-3 rounded-xl font-bold text-xs uppercase">{t('trackOrder')}</button>
                <button onClick={() => { closeOrderConfirmation(); switchTab('menu'); }} className="flex-1 bg-[#1E1E1E] text-white py-3 rounded-xl font-bold text-xs uppercase">{t('orderMore')}</button>
              </div>
            </div>
          </div>
        )}

        {/* Call Waiter Modal */}
        {showCallWaiterModal && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
            <div className="absolute inset-0 bg-black/60 transition-opacity" onClick={closeCallWaiterModal} />
            <div className="relative bg-white rounded-t-[32px] md:rounded-[32px] p-6 shadow-2xl w-full md:max-w-lg mx-auto">
              <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="text-base font-black text-[#1E1E1E]">{t('callWaiter')}</h3>
                </div>
                <button onClick={closeCallWaiterModal} className="w-11 h-11 rounded-full bg-[#F8ECE1] flex items-center justify-center text-[#1E1E1E]"><X className="w-5 h-5" /></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: 'help', label: 'needHelp', icon: HelpCircle, desc: 'Questions' },
                  { id: 'water', label: 'needWater', icon: Droplets, desc: 'Refill' },
                  { id: 'bill', label: 'needBill', icon: Receipt, desc: 'Receipt' },
                  { id: 'service', label: 'otherRequest', icon: MessageCircle, desc: 'General' },
                ].map((item) => (
                  <button key={item.id} onClick={() => notifyWaiter(item.id)} className="p-4 rounded-2xl border border-[#EFE6DD] bg-white hover:border-[#E86315] hover:bg-[#FFF5EC] text-left">
                    <item.icon className="w-6 h-6 text-[#E86315] mb-2" />
                    <span className="font-extrabold text-xs text-[#1E1E1E] block">{t(item.label)}</span>
                    <span className="text-[10px] text-gray-500 font-medium">{item.desc}</span>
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
                  <div className="w-16 h-16 rounded-full bg-[#FFF5EC] mx-auto mb-4 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-[#E86315] animate-spin" />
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
                  <button onClick={() => { closePaymentVerification(); openReceiptModal(); }} className="mt-4 bg-[#E86315] text-white px-6 py-3 rounded-full text-xs font-extrabold hover:bg-[#d9560e] transition-all">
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
                        <span className="text-[#1E1E1E]">{t('orderTotalLabel')}</span><span className="font-mono text-[#E86315]">{aggTotal.toFixed(2)} ETB</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="bg-[#1E1E1E] rounded-2xl p-4 mt-2 text-center">
                <span className="text-white text-[10px] font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                <p className="font-mono font-black text-2xl text-[#E86315]">{getTotalDue().toFixed(2)} ETB</p>
                <p className="text-[10px] text-gray-400 font-medium mt-1">{t('paymentMethod')}: {payment.method?.toUpperCase()}</p>
              </div>
              <div className="text-center mt-4">
                <button onClick={closeReceiptModal} className="bg-[#E86315] text-white px-6 py-2.5 rounded-full text-xs font-extrabold hover:bg-[#d9560e] transition-all">
                  {t('closeReceipt')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-lg border-t border-[#E8DCD2] z-30 flex justify-center shadow-[0_-10px_30px_rgba(0,0,0,0.03)]">
          <div className="w-full max-w-md md:max-w-xl flex justify-around py-2.5">
            <button onClick={() => switchTab('menu')} className={`flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all ${activeTab === 'menu' ? 'bg-[#FFF5EC] text-[#E86315]' : 'text-gray-400'}`}>
              <LayoutGrid className="w-5 h-5" />
              <span className="text-[11px] font-bold">{t('menu')}</span>
            </button>
            <button onClick={() => switchTab('bill')} className={`relative flex items-center gap-1.5 py-2.5 px-4 rounded-full transition-all ${activeTab === 'bill' ? 'bg-[#FFF5EC] text-[#E86315]' : 'text-gray-400'}`}>
              <Receipt className="w-5 h-5" />
              {hasActiveOrder && <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-[#E86315] animate-pulse" />}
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
const MenuTab = ({ t, lang, setLang, restaurant, tableNumber, selectedCategory, setSelectedCategory, searchQuery, setSearchQuery, getFilteredMenuItems, openFoodDetailModal, decrementAnyCartLine, cart, categories, addToCart, openCallWaiterModal, dna = {} }) => {
  const filteredItems = getFilteredMenuItems();
  const primaryColor = dna.primaryColor || restaurant?.theme_color || '#E86315';

  return (
    <div className="flex flex-col h-full w-full">
      {/* ========================================================================= */}
      {/* CONSOLIDATED HERO BANNER WITH INTEGRATED RESTAURANT IDENTITY               */}
      {/* ========================================================================= */}
      <div className="relative -mx-4 -mt-4 mb-4 h-56 sm:h-64 rounded-b-[36px] overflow-hidden shadow-sm bg-slate-900">
        {/* 1. Background Cover Image */}
        {restaurant?.hero_image_url ? (
          <img 
            src={restaurant.hero_image_url} 
            alt="Hero Cover" 
            className="w-full h-full object-cover" 
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-tr from-slate-900 to-slate-800" />
        )}

        {/* 2. Dark Scrim Gradient (Guarantees High-Contrast Text Legibility) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20 pointer-events-none" />

        {/* 3. Top Action Controls (Back Button, Language Toggle & Waiter Bell) */}
        <div className="absolute top-4 inset-x-4 flex items-center justify-between z-10">
          <button 
            type="button"
            onClick={() => window.history.back()}
            className="w-9 h-9 bg-black/40 hover:bg-black/60 backdrop-blur-md rounded-full flex items-center justify-center text-white border border-white/15 shadow-sm active:scale-90 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <button 
              type="button"
              onClick={() => setLang(lang === 'en' ? 'am' : 'en')} 
              className="bg-black/40 hover:bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold text-white border border-white/15 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              {lang === 'en' ? 'EN | አማ' : 'አማ | EN'}
            </button>

            <button 
              type="button"
              onClick={openCallWaiterModal} 
              className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md flex items-center justify-center text-white border border-white/15 shadow-sm active:scale-90 transition-all cursor-pointer"
            >
              <BellRing className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4. Bottom Integrated Branding (Avatar + Name + Table Badge) */}
        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 z-10">
          <div className="flex items-center gap-3 min-w-0">
            {/* Circular Tenant Logo */}
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white/90 bg-white shadow-lg overflow-hidden shrink-0 flex items-center justify-center">
              {restaurant?.logo_url ? (
                <img 
                  src={restaurant.logo_url} 
                  alt={restaurant?.name} 
                  className="w-full h-full object-cover" 
                />
              ) : (
                <span className="font-black text-xl text-[#E5601F]">
                  {restaurant?.name ? restaurant.name.charAt(0).toUpperCase() : 'R'}
                </span>
              )}
            </div>

            {/* Restaurant Title & Info */}
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-extrabold text-white/70 uppercase tracking-widest leading-none mb-1 drop-shadow-xs">
                WELCOME TO
              </p>
              <h1 className="font-serif font-black text-lg sm:text-xl text-white tracking-tight uppercase leading-tight truncate drop-shadow-sm">
                {restaurant?.name || 'Restaurant'}
              </h1>
              
              {/* Table Badge & Subtitle */}
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/90 text-white backdrop-blur-xs px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  Table {tableNumber || '1'}
                </span>
                {restaurant?.tagline && (
                  <span className="text-[10px] font-medium text-white/75 truncate italic drop-shadow-xs hidden sm:inline">
                    • {restaurant.tagline}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Optional Tagline on Mobile Right */}
          {restaurant?.tagline && (
            <div className="text-right shrink-0 pb-1 hidden min-[420px]:block">
              <p className="font-serif italic text-white/70 text-[10px] leading-tight max-w-[100px] line-clamp-2 drop-shadow-xs">
                {restaurant.tagline}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Search Bar Row */}
      <div className="mb-4 flex items-center gap-2">
        <div className="bg-white rounded-2xl flex items-center px-4 py-3 shadow-xs border border-[#EFE6DD] focus-within:border-[#D36028] flex-1 transition-colors">
          <Search className="text-slate-400 w-4 h-4 shrink-0" />
          <input 
            type="text" 
            placeholder={lang === 'am' ? 'ምግቦችን ይፈልጉ...' : 'Search dishes, categories, ingredients...'} 
            value={searchQuery} 
            onChange={(e) => setSearchQuery(e.target.value)} 
            className="flex-1 bg-transparent outline-none px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-400" 
          />
          {searchQuery && (
            <button 
              type="button" 
              onClick={() => setSearchQuery('')} 
              className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <button 
          type="button" 
          className="w-11 h-11 rounded-2xl bg-white border border-[#EFE6DD] flex items-center justify-center text-slate-800 shadow-xs shrink-0 active:scale-95 transition-all cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-slate-600" />
        </button>
      </div>

      {/* --- DISH LIST (Horizontal Cards) --- */}
      <div className="space-y-3 mb-28">
        {filteredItems.map(item => {
          const dishName = lang === 'am' && item.nameAm ? item.nameAm : (item.nameEn || item.nameAm);
          const dishDesc = lang === 'am' && item.nameAm ? item.desc : item.desc;
          
          return (
            <div 
              key={item.id} 
              className="bg-[#F8EFE7]/85 border border-[#EADCCF] rounded-[28px] p-3 flex items-center gap-3.5 shadow-xs transition-transform active:scale-[0.99]"
            >
              {/* 1. Circular Food Photo (Left) */}
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden shrink-0 bg-white border border-[#E3D2C4] shadow-xs">
                {item.img ? (
                  <img 
                    src={item.img} 
                    alt={dishName} 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-2xl bg-[#F0E4D8]">
                    &#127957;
                  </div>
                )}
              </div>

              {/* 2. Content Info (Middle & Right) */}
              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 leading-snug truncate">
                    {dishName}
                  </h3>
                  <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-relaxed font-normal">
                    {dishDesc || 'Fresh local ingredients, signature house preparation.'}
                  </p>
                </div>

                {/* Price & Add Button */}
                <div className="flex items-center justify-between mt-2 pt-0.5">
                  <span className="font-black text-xs text-slate-900 tracking-tight">
                    ETB {Number(item.price || 0).toLocaleString()}
                  </span>

                  <button
                    type="button"
                    onClick={() => openFoodDetailModal(item.id)}
                    className="w-8 h-8 rounded-full bg-[#E5601F] hover:bg-[#D55314] text-white flex items-center justify-center text-base font-bold shadow-xs active:scale-90 transition-transform cursor-pointer shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {filteredItems.length === 0 && (
          <div className="text-center py-12">
            <Search className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-gray-500">{t('noDishes')}</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================
// FOOD CARD COMPONENT
// ============================================================
const FoodCard = ({ item, t, lang, openFoodDetailModal, decrementAnyCartLine, cart, addToCart, dna = {} }) => {
  const inCartQty = cart.filter((line) => line.itemId === item.id).reduce((sum, l) => sum + l.quantity, 0);
  const primaryColor = dna.primaryColor || '#E86315';
  const accentColor = dna.accentColor || '#10B981';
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
            <OrderCard key={order.id} order={order} kitchenStatusMap={kitchenStatusMap} lang={lang} handleCancelOrder={handleCancelOrder} />
          ))}
        </div>
      )}
    </div>
  );
};

const OrderCard = ({ order, kitchenStatusMap, lang, handleCancelOrder }) => {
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
        <div className="absolute left-8 right-8 top-1/2 -translate-y-2 h-[2px] bg-gray-200 z-0"></div>
        {[0, 1, 2, 3].map((stepIndex) => {
          const isCompleted = activeStep >= stepIndex;
          return (
            <div key={stepIndex} className="flex flex-col items-center z-10 w-16">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm z-10 ${isCompleted ? 'bg-[#E86315] text-white' : 'bg-white border border-gray-300 text-gray-400'}`}>
                {stepIndex + 1}
              </div>
              <span className={`text-[9px] font-bold mt-1 text-center truncate w-full ${isCompleted ? 'text-[#E86315]' : 'text-gray-400'}`}>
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
  if (!orders || orders.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 pt-4 pb-36 space-y-4 w-full">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-[#1A1A1A] rounded-2xl flex items-center justify-center text-[#E86315] shadow-md">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-sm text-[#1A1A1A] leading-tight">{restaurant?.name || 'Restaurant'}</h1>
              <p className="text-[10px] text-gray-500 font-semibold">Scan & Order</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
              className="bg-[#FFF0E6] hover:bg-[#FFE0CC] text-[#1A1A1A] border border-[#E8DCD2] px-3 py-1.5 rounded-full text-xs font-bold transition-all"
            >
              {lang === 'en' ? 'አማ' : 'EN'}
            </button>
            <div className="bg-[#FFF0E6] text-[#E86315] border border-[#E8DCD2] px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>{tableNumber}</span>
            </div>
          </div>
        </div>
        <div className="text-center py-16 bg-white rounded-[24px] border border-[#E8DCD2] shadow-sm p-6">
          <Receipt className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-bold text-base text-[#1A1A1A] mb-1">{t('noBillsYet')}</h3>
          <p className="text-xs text-gray-500">{t('noBillsDesc')}</p>
        </div>
      </div>
    );
  }

  const orderItems = orders.flatMap(o => Array.isArray(o.items) ? o.items : []);
  const subtotal = orders.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0);
  const tax = orders.reduce((sum, o) => sum + Number(o.tax_amount ?? o.tax ?? 0), 0);
  const orderTotal = orders.reduce((sum, o) => sum + Number(o.total_amount ?? o.total ?? 0), 0);

  return (
    <div className="max-w-md mx-auto px-4 pt-4 pb-36 space-y-4 w-full">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#1A1A1A] rounded-2xl flex items-center justify-center text-[#E86315] shadow-md">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-sm text-[#1A1A1A] leading-tight">{restaurant?.name || 'Restaurant'}</h1>
            <p className="text-[10px] text-gray-500 font-semibold">Scan & Order</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="bg-[#FFF0E6] hover:bg-[#FFE0CC] text-[#1A1A1A] border border-[#E8DCD2] px-3 py-1.5 rounded-full text-xs font-bold transition-all"
          >
            {lang === 'en' ? 'አማ' : 'EN'}
          </button>
          <div className="bg-[#FFF0E6] text-[#E86315] border border-[#E8DCD2] px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>{tableNumber}</span>
          </div>
        </div>
      </div>

      <h2 className="text-xl font-bold text-[#1A1A1A] mt-2">{t('bill')}</h2>

      {/* Unified Receipt Card */}
      <div className="bg-white rounded-[28px] border border-[#E8DCD2] p-5 shadow-sm space-y-3">
        {/* Single Clean Receipt Header */}
        <div className="flex justify-between items-center pb-2 border-b border-gray-100">
          <span className="font-bold text-xs text-gray-400 uppercase tracking-wider">Table {tableNumber} Session</span>
          <span className="text-[11px] text-gray-400 font-medium">
            Started {new Date(orders[orders.length - 1]?.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>

        <div className="space-y-2 py-2">
          {(() => {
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
              <div className="space-y-1">
                {aggregatedItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs font-semibold text-gray-700">
                    <span className="truncate flex-1 pr-2">
                      {lang === 'am' ? (item.name_am || item.nameAm || item.name) : (item.name_en || item.nameEn || item.name)} x {item.quantity}
                    </span>
                    <span className="font-mono text-[#1A1A1A]">
                      {item.lineTotal.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {orders.filter(o => o.status === 0).length > 0 && handleCancelOrder && (
          <div className="pt-2 pb-1 space-y-1.5 border-t border-gray-100">
            {orders.filter(o => o.status === 0).map(order => (
              <div key={order.id} className="flex justify-between items-center">
                <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded-md">
                  Order #{order.orderNumber} (Pending)
                </span>
                <button 
                  onClick={() => handleCancelOrder(order.id)} 
                  className="text-[10px] text-gray-400 hover:text-red-500 underline font-medium transition-colors"
                >
                  Cancel this round
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="border-t border-dashed border-gray-200 my-2"></div>
        <div className="flex justify-between text-xs font-bold text-gray-500">
          <span>{lang === 'am' ? 'ንዑስ ድምር' : 'Subtotal'}</span>
          <span>{subtotal.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-xs font-bold text-gray-500">
          <span>{lang === 'am' ? `ተ.እ.ታ (${restaurant?.tax_rate ?? 15}%)` : `${t('vat')} (${restaurant?.tax_rate ?? 15}%)`}</span>
          <span>{tax.toFixed(2)}</span>
        </div>
        {payment.tip > 0 && (
          <div className="flex justify-between text-xs font-bold text-gray-500">
            <span>{lang === 'am' ? 'ጉርሻ' : 'Tip'}</span>
            <span>{payment.tip.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between items-center pt-2 border-t border-gray-100 font-extrabold text-base text-[#1E1E1E]">
          <span>{lang === 'am' ? 'ጠቅላላ ዕዳ' : 'Total Due'}</span>
          <span className="text-xl text-[#E85D04] font-black">{getTotalDue().toFixed(2)} ETB</span>
        </div>
      </div>

      {/* Section 3: Tip Selector Card */}
      <div className="bg-white rounded-[24px] border border-[#E8DCD2] p-4 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#E85D04]" />
            <span className="font-bold text-sm text-[#1A1A1A]">{lang === 'am' ? 'ጉርሻ ይጨምሩ' : 'Add Tip'}</span>
          </div>
          <span className="text-xs text-gray-400 font-semibold">{lang === 'am' ? 'አማራጭ' : 'Optional'}</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[10, 15, 20].map(pct => {
            const amount = Math.round(orderTotal * (pct / 100));
            const isSelected = payment.tip === amount && amount > 0;
            return (
              <button
                key={pct}
                onClick={() => setBillTip(amount)}
                className={`font-bold rounded-xl py-2.5 text-xs transition-all ${isSelected
                  ? 'bg-[#E85D04] text-white'
                  : 'bg-[#FFF0E6] text-[#1A1A1A] hover:bg-[#FFE0CC]'
                  }`}
              >
                {pct}%
              </button>
            );
          })}
          <button
            onClick={() => setBillTip(0)}
            className={`font-bold rounded-xl py-2.5 text-[10px] transition-all leading-tight ${!payment.tip || payment.tip === 0
              ? 'bg-[#333333] text-white'
              : 'bg-[#FFF0E6] text-[#1A1A1A] hover:bg-[#FFE0CC]'
              }`}
          >
            {lang === 'am' ? 'ጉርሻ የለም' : 'No Tip'}
          </button>
        </div>
        <div className="relative mt-2">
          <input
            type="number"
            placeholder="Custom amount..."
            value={payment.tip || ''}
            onChange={(e) => setBillTip(e.target.value)}
            className="w-full bg-[#FFFBF8] border border-[#EFE6DD] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#E85D04]"
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">ETB</span>
        </div>
      </div>

      {/* Section 4: Payment Method Selection */}
      <div className="bg-white rounded-[24px] border border-[#E8DCD2] p-4 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-gray-600 mb-2">{lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'Select Payment Method'}</h3>
        <div className="grid grid-cols-2 gap-3">
          {paymentMethods.map(method => {
            const isSelected = payment.method === method.id;
            const Icon = getPaymentIcon(method.id);
            return (
              <button
                key={method.id}
                onClick={() => selectPayment(method.id)}
                className={`p-3.5 rounded-2xl border flex items-center justify-between font-bold text-xs transition-all ${isSelected
                  ? 'border-[#E85D04] bg-[#FFF0E6] shadow-sm'
                  : 'border-gray-200 bg-white hover:border-[#E8DCD2]'
                  }`}
              >
                <span className={`truncate text-[#1A1A1A] ${isSelected ? 'text-[#E85D04]' : ''}`}>{method.label || t(method.nameKey) || method.nameKey}</span>
                <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#E85D04]' : 'text-gray-400'}`} />
              </button>
            );
          })}
        </div>

        {payment.method && payment.method !== 'cash' && (
          <div className="space-y-3 mt-4 pt-4 border-t border-gray-100">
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

              return (
                <div className="bg-[#FFFBF8] border border-[#E8DCD2] rounded-2xl p-4 flex items-center justify-between shadow-xs mb-3">
                  <div className="space-y-0.5 min-w-0 flex-1 pr-2">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      {lang === 'am' ? 'የመለያ ስም' : 'Account Name'}
                    </p>
                    <p className="font-extrabold text-xs text-[#1E1E1E] truncate uppercase">
                      {accName || restaurant?.name || 'Restaurant Account'}
                    </p>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider pt-1.5">
                      {lang === 'am' ? 'የመለያ ቁጥር' : 'Account Number'}
                    </p>
                    <p className="font-mono font-black text-base text-[#1E1E1E] tracking-tight select-all">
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
                      className="bg-white border border-[#E8DCD2] hover:border-[#E86315] hover:bg-[#FFF5EC] text-[#E86315] px-4 py-2 rounded-xl text-xs font-bold shadow-xs active:scale-90 transition-all shrink-0 flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{lang === 'am' ? 'ቅዳ' : 'Copy'}</span>
                    </button>
                  )}
                </div>
              );
            })()}
            <div>
              <label className="block text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1.5">
                {lang === 'am' ? 'የግብይት ማጣቀሻ' : 'Transaction Reference'}
              </label>
              <input
                type="text"
                placeholder="e.g. FT2938XYZ..."
                value={payment.reference || ''}
                onChange={(e) => setPayment(prev => ({ ...prev, reference: e.target.value }))}
                className="w-full bg-[#FFFBF8] border border-[#EFE6DD] px-4 py-3 rounded-xl text-xs font-bold text-[#1E1E1E] outline-none focus:border-[#E85D04]"
              />
            </div>
            <div className="border-dashed border border-gray-300 py-4 rounded-xl text-center relative overflow-hidden bg-[#FFFBF8] hover:border-[#E86315] transition-colors">
              <input
                type="file"
                accept="image/*"
                onChange={handleReceiptUpload}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <Upload className="w-5 h-5 text-gray-400 mx-auto mb-1" />
              <p className="text-[10px] font-bold text-gray-500">
                {payment.uploadedReceiptName || (lang === 'am' ? 'የደረሰኝ ቅጽ (አማራጭ)' : 'Receipt Screenshot (Optional)')}
              </p>
            </div>
          </div>
        )}

        <button
          onClick={() => payment.method === 'cash' ? handleCashPayment() : handleDigitalPayment()}
          disabled={!payment.method}
          className="w-full bg-[#E85D04] hover:bg-[#d9560e] disabled:bg-gray-300 text-white font-bold py-4 rounded-2xl shadow-lg mt-4 text-xs tracking-wider transition-all"
        >
          {!payment.method
            ? (lang === 'am' ? 'የክፍያ ዘዴ ይምረጡ' : 'SELECT PAYMENT METHOD')
            : (lang === 'am' ? 'ክፍያውን አረጋግጥ' : 'SUBMIT PAYMENT')}
        </button>
      </div>
    </div>
  );
};

export default App;