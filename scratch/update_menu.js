const fs = require('fs');
const menuPath = 'c:/Users/96653/RMS/src/pages/Menu.jsx';
let content = fs.readFileSync(menuPath, 'utf8');

function replace(target, replacement) {
  if (content.includes(target)) {
    content = content.replace(target, replacement);
  } else {
    console.error('Failed to find target:', target.substring(0, 50));
  }
}

// 1. notifyWaiter
const target1 = `  const notifyWaiter = useCallback(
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

        const messageMap = {
          help: lang === 'am' ? 'አስተናጋጅ እየመጣ ነው!' : 'A staff member is coming to help you.',
          water: lang === 'am' ? 'ውሃ በቅርቡ ይደርሳል!' : 'Water is on the way!',
          bill: lang === 'am' ? 'ሂሳብዎ እየተዘጋጀ ነው!' : 'Your bill is being prepared.',
          service: lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'A staff member will be with you shortly.',
        };
        showToast(messageMap[type] || (lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : t('waiterNotified')), 'success', 3000);
      } catch (err) {
        console.error('Error notifying waiter:', err);
        showToast(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም::' : 'Could not notify waiter. Please try again.', 'error');
      }
    },
    [restaurant?.id, tableNumber, showToast, lang, t, closeCallWaiterModal]
  );`;

const rep1 = `  const notifyWaiter = useCallback(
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
        showToast(\`Server notified: \${reasonStr}\`, 'success', 3000);
        
        setWaiterCalledSuccess(true);
        setTimeout(() => setWaiterCalledSuccess(false), 30000);
      } catch (err) {
        console.error('Error notifying waiter:', err);
        showToast(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም::' : 'Could not notify waiter. Please try again.', 'error');
      }
    },
    [restaurant?.id, tableNumber, showToast, lang, t, closeCallWaiterModal]
  );`;
replace(target1, rep1);

// 2. Floating View Order Pill
const target2 = `            <button
              onClick={() => setShowLiveStatusModal(true)}
              style={{ backgroundColor: primaryColor }}
              className="pointer-events-auto flex items-center gap-2 hover:opacity-90 text-white px-4 py-2.5 rounded-full shadow-xl font-bold text-xs active:scale-95 transition-all whitespace-nowrap"
            >`;
const rep2 = `            <button
              onClick={() => setShowLiveStatusModal(true)}
              style={{ backgroundColor: brand.primary || '#143D2B' }}
              className="pointer-events-auto flex items-center gap-2 hover:opacity-90 text-white px-4 py-2.5 rounded-full shadow-xl font-bold text-xs active:scale-95 transition-all whitespace-nowrap"
            >`;
replace(target2, rep2);

// 3. CartModal Layout - Header Container
const target3 = `            <div
              className="w-full max-w-lg bg-[#FFFBF8] rounded-t-[36px] border-t border-[#EFE6DD] shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              onClick={(e) => e.stopPropagation()}
            >`;
const rep3 = `            <div
              className="w-full max-w-lg bg-[#FFFBF8] rounded-t-[28px] border-t border-[#EFE6DD] shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              onClick={(e) => e.stopPropagation()}
            >`;
replace(target3, rep3);

// 4. CartModal Layout - Middle & Footer
const target4 = `              {/* 2. Scrollable Cart Items List */}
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
              </div>

              <div className="space-y-3">
                <div>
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
                <div className="flex justify-between items-center text-sm mb-1">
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
              </div>`;
              
const rep4 = `              {/* 2. Scrollable Cart Items List & Notes */}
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
              </div>`;
replace(target4, rep4);

// 5. Call Waiter Action Sheet UI
const target5 = `        {/* Call Waiter Modal */}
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
                  <button key={item.id} onClick={() => notifyWaiter(item.id)} className="p-4 rounded-2xl border border-[#EFE6DD] bg-white hover:border-[#143d2b] hover:bg-[#143d2b]/5 text-left transition-all">
                    <item.icon className="w-6 h-6 text-[#143d2b] mb-2" />
                    <span className="font-extrabold text-xs text-[#1E1E1E] block">{t(item.label)}</span>
                    <span className="text-[10px] text-gray-500 font-medium">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}`;
const rep5 = `        {/* Call Waiter Action Sheet */}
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
        )}`;
replace(target5, rep5);

// 6. OrdersTab pass restaurant to OrderCard
const target6 = `            <OrderCard key={order.id} order={order} kitchenStatusMap={kitchenStatusMap} lang={lang} handleCancelOrder={handleCancelOrder} />`;
const rep6 = `            <OrderCard key={order.id} order={order} kitchenStatusMap={kitchenStatusMap} lang={lang} handleCancelOrder={handleCancelOrder} restaurant={restaurant} />`;
replace(target6, rep6);

// 7. OrderCard signature
const target7 = `const OrderCard = ({ order, kitchenStatusMap, lang, handleCancelOrder }) => {
  const statusLabels = {`;
const rep7 = `const OrderCard = ({ order, kitchenStatusMap, lang, handleCancelOrder, restaurant }) => {
  const primaryColor = restaurant?.brand_colors?.primary || '#143D2B';
  const statusLabels = {`;
replace(target7, rep7);

// 8. OrderCard stepper UI
const target8 = `      <div className="relative flex justify-between items-center px-4 py-2">
        <div className="absolute left-8 right-8 top-1/2 -translate-y-2 h-[2px] bg-gray-200 z-0"></div>
        {[0, 1, 2, 3].map((stepIndex) => {
          const isCompleted = activeStep >= stepIndex;
          return (
            <div key={stepIndex} className="flex flex-col items-center z-10 w-16">
              <div className={\`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm z-10 \${isCompleted ? 'bg-[#E86315] text-white' : 'bg-white border border-gray-300 text-gray-400'}\`}>
                {stepIndex + 1}
              </div>
              <span className={\`text-[9px] font-bold mt-1 text-center truncate w-full \${isCompleted ? 'text-[#E86315]' : 'text-gray-400'}\`}>
                {statusLabels[lang]?.[stepIndex] || statusLabels.en[stepIndex]}
              </span>
            </div>
          );
        })}
      </div>`;
const rep8 = `      <div className="relative flex justify-between items-center px-4 py-2">
        <div className="absolute left-8 right-8 top-1/2 -translate-y-2 h-[2px] bg-gray-200 z-0">
          <div className="h-full transition-all duration-300" style={{ width: \`\${(activeStep / 3) * 100}%\`, backgroundColor: primaryColor }} />
        </div>
        {[0, 1, 2, 3].map((stepIndex) => {
          const isCompleted = activeStep >= stepIndex;
          return (
            <div key={stepIndex} className="flex flex-col items-center z-10 w-16">
              <div 
                className={\`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm z-10 \${!isCompleted ? 'bg-white border border-gray-300 text-gray-400' : 'text-white'}\`}
                style={isCompleted ? { backgroundColor: primaryColor } : {}}
              >
                {stepIndex + 1}
              </div>
              <span 
                className={\`text-[9px] font-bold mt-1 text-center truncate w-full \${!isCompleted ? 'text-gray-400' : ''}\`}
                style={isCompleted ? { color: primaryColor } : {}}
              >
                {statusLabels[lang]?.[stepIndex] || statusLabels.en[stepIndex]}
              </span>
            </div>
          );
        })}
      </div>`;
replace(target8, rep8);

// 9. BillTab custom tip input
const target9 = `            <button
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
          </div>`;
const rep9 = `            <button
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
          </div>`;
replace(target9, rep9);


fs.writeFileSync(menuPath, content, 'utf8');
console.log('Successfully applied all UI refinements.');
