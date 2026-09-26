import React, { createContext, useState, useContext } from 'react';

const LanguageContext = createContext();

const dictionary = {
  en: {
    menu: "Menu",
    bill: "Bill",
    ready: "Ready",
    calls: "Calls",
    order: "Order",
    cash: "Cash",
    outOfStock: "Out of Stock",
    openShift: "Open Shift",
    closeShift: "Close Shift (Z-Report)",
    total: "Total",
    notFound: "Restaurant Not Found",
    startPreparing: "Start Preparing",
    markReady: "Mark Ready",
    kitchen: "Kitchen Display",
    cashier: "Cashier Terminal",
    verify: "Verify",
    settled: "Settled",
    refunds: "Refunds",
    shift: "Shift",
    printReceipt: "Print Receipt",
    openNewShift: "Open New Shift",
    cashFloat: "Opening Cash Float",
    settleCash: "Settle Cash",
    settleDigital: "Digital Payment",
    approve: "Approve",
    reject: "Reject",
    expectedCash: "Expected Cash",
    digitalTotals: "Digital Totals",
    totalSales: "Total Sales",
    pinLogin: "Enter PIN",
    login: "Login",
    ordersTab: "Orders",
    activeTickets: "Active Tickets",
    ago: "ago",
    adminDashboard: "Admin Dashboard",
    analytics: "Analytics",
    menuManagement: "Menu Management",
    qrGenerator: "QR & Tables",
    staffManagement: "Staff",
    shiftAudits: "Shift Audits",
    inventoryExpenses: "Expenses",
    settings: "Settings",
    superAdmin: "Global Platform Admin",
    addRestaurant: "Add New Restaurant",
    grossRevenue: "Gross Revenue",
    totalOrders: "Total Orders",
    avgOrderValue: "Avg Order Value",
    addItem: "Add Item",
    delete: "Delete",
    save: "Save",
    name: "Name",
    role: "Role",
    amount: "Amount",
    description: "Description",
    addToCart: "Add to Cart",
    yourCart: "Your Cart",
    items: "items",
    callWaiter: "Call Waiter",
    table: "Table",
    submitOrder: "Submit Order",
    markServed: "Mark Served",
    acknowledge: "Acknowledge",
    activeBills: "Active Bills",
    readyToServe: "Ready to Serve",
    all: "All",
    search: "Search menu...",
    waiterCalled: "Waiter Called!",
    subtotal: "Subtotal",
    taxAndService: "Tax & Service Charge (5%)",
    grandTotal: "Grand Total",
    splitBill: "Split Bill",
    howManyPeople: "How many people?",
    perPerson: "per person",
    paymentMethod: "Payment Method",
    transactionId: "Transaction ID",
    verifyPayment: "Verify Payment",
    orderReceived: "Order Received",
    kitchenPreparing: "Kitchen Preparing",
    readyToServeCust: "Ready to Serve",
    completed: "Completed / Paid",
    requestBill: "Request Bill & Pay",
  },
  am: {
    menu: "ሜኑ",
    bill: "ሂሳብ",
    ready: "ዝግጁ",
    calls: "ጥሪዎች",
    order: "ትዕዛዝ",
    cash: "ጥሬ ገንዘብ",
    outOfStock: "አልቋል",
    openShift: "ስራ ጀምር",
    closeShift: "ስራ ዝጋ (Z-Report)",
    total: "ድምር",
    notFound: "ምግብ ቤት አልተገኘም",
    startPreparing: "ማዘጋጀት ጀምር",
    markReady: "ዝግጁ አድርግ",
    kitchen: "የማብሰያ ክፍል",
    cashier: "ገንዘብ ተቀባይ",
    verify: "አረጋግጥ",
    settled: "የተከፈሉ",
    refunds: "የተሰረዙ",
    shift: "ፈረቃ",
    printReceipt: "ደረሰኝ አትም",
    openNewShift: "አዲስ ፈረቃ ጀምር",
    cashFloat: "መጀመሪያ ጥሬ ገንዘብ",
    settleCash: "በጥሬ ገንዘብ ክፈል",
    settleDigital: "በዲጂታል ክፈል",
    approve: "አጽድቅ",
    reject: "ውድቅ አድርግ",
    expectedCash: "የሚጠበቅ ጥሬ ገንዘብ",
    digitalTotals: "የዲጂታል ድምር",
    totalSales: "አጠቃላይ ሽያጭ",
    pinLogin: "ፒን አስገባ",
    login: "ግባ",
    ordersTab: "ትዕዛዞች",
    activeTickets: "ያሉ ትዕዛዞች",
    ago: "በፊት",
    adminDashboard: "የአስተዳዳሪ ማረፊያ",
    analytics: "ትንታኔዎች",
    menuManagement: "ሜኑ አስተዳደር",
    qrGenerator: "QR እና ጠረጴዛዎች",
    staffManagement: "ሰራተኞች",
    shiftAudits: "የፈረቃ ክትትል",
    inventoryExpenses: "ወጪዎች",
    settings: "ማስተካከያዎች",
    superAdmin: "አጠቃላይ ስርዓት አስተዳዳሪ",
    addRestaurant: "አዲስ ምግብ ቤት አክል",
    grossRevenue: "አጠቃላይ ገቢ",
    totalOrders: "አጠቃላይ ትዕዛዞች",
    avgOrderValue: "አማካይ ትዕዛዝ",
    addItem: "አዲስ አክል",
    delete: "ሰርዝ",
    save: "አስቀምጥ",
    name: "ስም",
    role: "ኃላፊነት",
    amount: "መጠን",
    description: "መግለጫ",
    addToCart: "ወደ ቅርጫት አክል",
    yourCart: "የመረጧቸው ምግቦች",
    items: "እቃዎች",
    callWaiter: "አስተናጋጅ ጥራ",
    table: "ጠረጴዛ",
    submitOrder: "ትዕዛዝ ላክ",
    markServed: "የቀረበ",
    acknowledge: "እሺ",
    activeBills: "ያሉ ሂሳቦች",
    readyToServe: "ለማቅረብ ዝግጁ",
    all: "ሁሉም",
    search: "ፈልግ...",
    waiterCalled: "አስተናጋጅ ተጠርቷል!",
    subtotal: "ንዑስ ድምር",
    taxAndService: "ታክስ እና አገልግሎት (5%)",
    grandTotal: "አጠቃላይ ድምር",
    splitBill: "ሂሳብ ክፈል (መከፋፈል)",
    howManyPeople: "ለስንት ሰው?",
    perPerson: "ለአንድ ሰው",
    paymentMethod: "የክፍያ ዘዴ",
    transactionId: "የማስተላለፊያ ኮድ (Transaction ID)",
    verifyPayment: "ክፍያ አረጋግጥ",
    orderReceived: "ትዕዛዙ ደርሷል",
    kitchenPreparing: "እየተዘጋጀ ነው",
    readyToServeCust: "ለማቅረብ ዝግጁ",
    completed: "ተጠናቋል / ተከፍሏል",
    requestBill: "ሂሳብ ጠይቅ",
  }
};

export const LanguageProvider = ({ children }) => {
  const [lang, setLangState] = useState(() => {
    try {
      return localStorage.getItem('rms_lang') || 'en';
    } catch (e) {
      return 'en';
    }
  });

  const setLang = (newLang) => {
    setLangState((prev) => {
      const nextLang = typeof newLang === 'function' ? newLang(prev) : newLang;
      try {
        localStorage.setItem('rms_lang', nextLang);
      } catch (e) {}
      return nextLang;
    });
  };

  const t = (key) => {
    return dictionary[lang]?.[key] || dictionary.en?.[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
