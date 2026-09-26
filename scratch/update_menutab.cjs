const fs = require('fs');
const path = require('path');
const menuPath = path.resolve('src/pages/Menu.jsx');
let content = fs.readFileSync(menuPath, 'utf8');

function replace(target, replacement) {
  if (content.includes(target)) {
    content = content.replace(target, replacement);
  } else {
    console.error('Failed to find target:', target.substring(0, 50));
  }
}

// 1. MenuTab signature to include showToast
const target1 = `  addToCart,
  openCallWaiterModal,
  dna = {},
  openCartModal,
  setIsCartOpen,
  brand: propBrand
}) => {`;
const rep1 = `  addToCart,
  openCallWaiterModal,
  dna = {},
  openCartModal,
  setIsCartOpen,
  brand: propBrand,
  showToast
}) => {`;
replace(target1, rep1);

// 1.5 Update MenuTab invocation in Menu component
const target1_5 = `              openCartModal={openCartModal}
              setIsCartOpen={setShowCartModal}
            />`;
const rep1_5 = `              openCartModal={openCartModal}
              setIsCartOpen={setShowCartModal}
              showToast={showToast}
            />`;
replace(target1_5, rep1_5);

// 2. MenuTab handleCallWaiter replacement
const target2 = `  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [waiterCalledSuccess, setWaiterCalledSuccess] = useState(false);

  const handleCallWaiter = async () => {
    if (isCallingWaiter || waiterCalledSuccess) return;

    if (!restaurant?.id) {
      alert(lang === 'am' ? 'የሬስቶራንት መረጃ አልተገኘም' : 'Restaurant information missing');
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
      alert(lang === 'am' ? 'አስተናጋጅ ተጠርቷል!' : 'Server notified for your table!');

      setTimeout(() => {
        setWaiterCalledSuccess(false);
      }, 30000);

    } catch (err) {
      console.error('Call waiter error:', err);
      alert(lang === 'am' ? 'አስተናጋጅ መጥራት አልተቻለም' : 'Failed to alert server.');
    } finally {
      setIsCallingWaiter(false);
    }
  };`;
const rep2 = `  // 1. Add state for the options sheet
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
        lang === 'am' ? \`አስተናጋጅ ተጠርቷል: \${reasonLabel.am}\` : \`Server alerted: \${reasonLabel.en}\`,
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
  };`;
replace(target2, rep2);

// 3. MenuTab Bell Button
const target3 = `          {/* Call Waiter Bell Button */}
          <button
            type="button"
            onClick={handleCallWaiter}
            disabled={isCallingWaiter || waiterCalledSuccess}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-2xs"
            style={
              waiterCalledSuccess
                ? { backgroundColor: '#22c55e', color: '#FFFFFF', borderColor: '#16a34a' }
                : { backgroundColor: brand.accent || '#F8FAFC', color: brand.accent_text || '#334155', borderColor: 'transparent' }
            }
            title="Call Staff"
          >
            {waiterCalledSuccess ? (
              <Check className="w-4 h-4" />
            ) : (
              <Bell className={\`w-4 h-4 \${isCallingWaiter ? 'animate-bounce' : ''}\`} />
            )}
          </button>`;
const rep3 = `          {/* Call Waiter Bell Button */}
          <button
            type="button"
            onClick={handleBellClick}
            disabled={waiterCalledSuccess}
            className={\`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer \${
              waiterCalledSuccess
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-800'
            }\`}
            title="Call Staff"
          >
            {waiterCalledSuccess ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </button>`;
replace(target3, rep3);

// 4. Options Bottom Sheet
const target4 = `        )}
      </div>
    </div>
  );
};`;
const rep4 = `        )}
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
                  {lang === 'am' ? \`ጠረጴዛ \${tableNumber || 1}\` : \`Table \${tableNumber || 1}\`}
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
};`;
replace(target4, rep4);

fs.writeFileSync(menuPath, content, 'utf8');
console.log('Successfully updated MenuTab Call staff sheet.');
