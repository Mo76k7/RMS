const fs = require('fs');

// ==========================================
// 1. Update StaffPinAuth.jsx
// ==========================================
const staffPath = 'c:/Users/96653/RMS/src/components/StaffPinAuth.jsx';
let staffContent = fs.readFileSync(staffPath, 'utf8');

// Replace state and lockout logic
const targetStaffState = `  const [loading, setLoading] = useState(false);

  const displayTitle = title || restaurant?.name || 'Restaurant Terminal';`;
const repStaffState = `  const [loading, setLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const displayTitle = title || restaurant?.name || 'Restaurant Terminal';`;
staffContent = staffContent.replace(targetStaffState, repStaffState);

const targetStaffLockout = `  const PIN_LOCK_KEY = \`pin_attempts_\${restaurant?.id || 'default'}\`;

  const checkPinLockout = () => {
    const data = JSON.parse(localStorage.getItem(PIN_LOCK_KEY) || '{}');
    const now = Date.now();
    if (data.lockedUntil && now < data.lockedUntil) {
      const minutesLeft = Math.ceil((data.lockedUntil - now) / 60000);
      return { locked: true, minutesLeft };
    }
    return { locked: false, attempts: data.attempts || 0 };
  };

  const recordFailedAttempt = () => {
    const data = JSON.parse(localStorage.getItem(PIN_LOCK_KEY) || '{}');
    const attempts = (data.attempts || 0) + 1;
    if (attempts >= 5) {
      const lockedUntil = Date.now() + 5 * 60 * 1000;
      localStorage.setItem(PIN_LOCK_KEY, JSON.stringify({ attempts: 0, lockedUntil }));
      return { locked: true, minutesLeft: 5 };
    }
    localStorage.setItem(PIN_LOCK_KEY, JSON.stringify({ attempts, lockedUntil: null }));
    return { locked: false, remaining: 5 - attempts };
  };

  const clearPinAttempts = () => {
    localStorage.removeItem(PIN_LOCK_KEY);
  };

  useEffect(() => {
    const verifyPin = async () => {
      if (pin.length === 4) {
        const lockoutStatus = checkPinLockout();
        if (lockoutStatus.locked) {
          setError(true);
          setToast(lang === 'am' ? \`ለ \${lockoutStatus.minutesLeft} ደቂቃዎች ታግዷል\` : \`Locked for \${lockoutStatus.minutesLeft} mins\`);
          setTimeout(() => {
            setError(false);
            setPin('');
            setToast('');
          }, 1500);
          return;
        }

        setLoading(true);
        const { data: isValid, error: rpcErr } = await supabase.rpc('verify_staff_pin', {
          p_restaurant_id: restaurant.id,
          p_role: requiredRole,
          p_pin: pin
        });
        setLoading(false);

        if (isValid) {
          clearPinAttempts();
          localStorage.setItem(\`current_\${requiredRole}_staff\`, JSON.stringify(selectedStaff));
          onAuthenticated(selectedStaff);
        } else {
          const result = recordFailedAttempt();
          setError(true);
          if (result.locked) {
              setToast(lang === 'am' ? \`ብዙ ሙከራዎች! ለ \${result.minutesLeft} ደቂቃዎች ታግዷል\` : \`Locked for \${result.minutesLeft} mins\`);
          } else {
              setToast(lang === 'am' ? 'የተሳሳተ ፒን' : 'Incorrect PIN');
          }
          setTimeout(() => {
            setError(false);
            setPin('');
            setToast('');
          }, 1500);
        }
      }
    };
    verifyPin();
  }, [pin, selectedStaff, onAuthenticated, lang, requiredRole, restaurant?.id]);`;

const repStaffLockout = `  const lockoutKey = 'pin_lockout_' + requiredRole;

  useEffect(() => {
    const unlockTimeStr = localStorage.getItem(lockoutKey);
    if (unlockTimeStr) {
      const unlockTime = parseInt(unlockTimeStr, 10);
      if (unlockTime > Date.now()) {
        setLockoutSeconds(Math.ceil((unlockTime - Date.now()) / 1000));
      } else {
        localStorage.removeItem(lockoutKey);
      }
    }
  }, [lockoutKey]);

  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setInterval(() => {
        setLockoutSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [lockoutSeconds]);

  useEffect(() => {
    const verifyPin = async () => {
      if (pin.length === 4) {
        if (lockoutSeconds > 0) return;

        setLoading(true);
        let isValid = false;

        try {
          const { data: rpcValid } = await supabase.rpc('verify_staff_pin', {
            p_restaurant_id: restaurant.id,
            p_role: requiredRole,
            p_pin: String(pin).trim()
          });
          if (rpcValid) isValid = true;
        } catch (e) {
          console.error("RPC failed", e);
        }

        const trimmedEnteredPin = String(pin).trim();

        if (!isValid && restaurant?.admin_pin && String(restaurant.admin_pin).trim() === trimmedEnteredPin) {
          isValid = true;
        }

        if (!isValid && restaurant?.staff) {
          const localMatch = restaurant.staff.find(
            s => String(s.pin).trim() === trimmedEnteredPin && s.role.toLowerCase() === requiredRole.toLowerCase()
          );
          if (localMatch) isValid = true;
        }
        
        setLoading(false);

        if (isValid) {
          setFailedAttempts(0);
          localStorage.removeItem(lockoutKey);
          localStorage.setItem(\`current_\${requiredRole}_staff\`, JSON.stringify(selectedStaff));
          onAuthenticated(selectedStaff);
        } else {
          const newFailed = failedAttempts + 1;
          setFailedAttempts(newFailed);
          setError(true);
          
          if (newFailed >= 5) {
            const unlockTime = Date.now() + 60 * 1000;
            localStorage.setItem(lockoutKey, unlockTime.toString());
            setLockoutSeconds(60);
            setFailedAttempts(0);
            setToast(lang === 'am' ? 'ብዙ ሙከራዎች. ለ 60 ሰከንድ ታግዷል.' : 'Too many attempts. Locked for 60s.');
          } else {
            setToast(lang === 'am' ? 'የተሳሳተ ፒን' : 'Incorrect PIN');
          }
          
          setTimeout(() => {
            setError(false);
            setPin('');
            setToast('');
          }, 1500);
        }
      }
    };
    verifyPin();
  }, [pin, selectedStaff, onAuthenticated, lang, requiredRole, restaurant, failedAttempts, lockoutSeconds, lockoutKey]);`;
staffContent = staffContent.replace(targetStaffLockout, repStaffLockout);

const targetStaffNumpad = `  const handleNumpad = (num) => {
    if (pin.length < 4) setPin(prev => prev + num);
  };

  const handleBackspace = () => {
    setPin(prev => prev.slice(0, -1));
  };`;
const repStaffNumpad = `  const handleNumpad = (num) => {
    if (lockoutSeconds > 0) return;
    if (pin.length < 4) setPin(prev => prev + num);
  };

  const handleBackspace = () => {
    if (lockoutSeconds > 0) return;
    setPin(prev => prev.slice(0, -1));
  };`;
staffContent = staffContent.replace(targetStaffNumpad, repStaffNumpad);

const targetStaffRender1 = `        <p className="text-xs text-gray-400 font-medium mt-0.5 mb-6">{lang === 'am' ? 'ፒን ያስገቡ' : 'Enter PIN'}</p>

        {/* PIN Boxes */}
        <div className={\`flex gap-3 mb-8 \${error ? 'animate-[shake_0.4s_ease-in-out]' : ''}\`}>`;
const repStaffRender1 = `        <p className="text-xs text-gray-400 font-medium mt-0.5 mb-6">{lang === 'am' ? 'ፒን ያስገቡ' : 'Enter PIN'}</p>

        {lockoutSeconds > 0 && (
          <div className="mb-4 bg-red-100 text-red-700 px-4 py-2 rounded-xl text-sm font-bold animate-pulse text-center w-full">
            {lang === 'am' ? \`ታግዷል። በ \${lockoutSeconds} ሰከንዶች ውስጥ እንደገና ይሞክሩ\` : \`Locked out. Try again in \${lockoutSeconds}s\`}
          </div>
        )}

        {/* PIN Boxes */}
        <div className={\`flex gap-3 mb-8 \${error ? 'animate-[shake_0.4s_ease-in-out]' : ''}\`}>`;
staffContent = staffContent.replace(targetStaffRender1, repStaffRender1);

const targetStaffRender2 = `              className="h-16 rounded-2xl bg-[#FFFBF8] hover:bg-[#F7ECE1] border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] active:scale-95 transition-transform flex items-center justify-center shadow-xs"
            >
              {num}
            </button>
          ))}
          <div className="bg-transparent border-transparent"></div>
          <button
            onClick={() => handleNumpad('0')}
            className="h-16 rounded-2xl bg-[#FFFBF8] hover:bg-[#F7ECE1] border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] active:scale-95 transition-transform flex items-center justify-center shadow-xs"
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            className="h-16 rounded-2xl bg-[#E5601F] hover:bg-[#d9560e] text-white flex items-center justify-center active:scale-95 transition-transform shadow-xs"
          >`;
const repStaffRender2 = `              className={\`h-16 rounded-2xl border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] transition-transform flex items-center justify-center shadow-xs \${lockoutSeconds > 0 ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-[#FFFBF8] hover:bg-[#F7ECE1] active:scale-95'}\`}
              disabled={lockoutSeconds > 0}
            >
              {num}
            </button>
          ))}
          <div className="bg-transparent border-transparent"></div>
          <button
            onClick={() => handleNumpad('0')}
            className={\`h-16 rounded-2xl border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] transition-transform flex items-center justify-center shadow-xs \${lockoutSeconds > 0 ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-[#FFFBF8] hover:bg-[#F7ECE1] active:scale-95'}\`}
            disabled={lockoutSeconds > 0}
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            className={\`h-16 rounded-2xl text-white flex items-center justify-center transition-transform shadow-xs \${lockoutSeconds > 0 ? 'bg-gray-300 opacity-50 cursor-not-allowed' : 'bg-[#E5601F] hover:bg-[#d9560e] active:scale-95'}\`}
            disabled={lockoutSeconds > 0}
          >`;
staffContent = staffContent.replace(targetStaffRender2, repStaffRender2);

fs.writeFileSync(staffPath, staffContent, 'utf8');
console.log('Successfully updated StaffPinAuth.jsx');

// ==========================================
// 2. Update Admin.jsx
// ==========================================
const adminPath = 'c:/Users/96653/RMS/src/pages/Admin.jsx';
let adminContent = fs.readFileSync(adminPath, 'utf8');

const targetAdminState = `  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const PIN_LOCK_KEY = \`pin_attempts_\${restaurant?.id || 'default'}\`;

  const checkPinLockout = () => {
    const data = JSON.parse(localStorage.getItem(PIN_LOCK_KEY) || '{}');
    const now = Date.now();
    if (data.lockedUntil && now < data.lockedUntil) {
      const minutesLeft = Math.ceil((data.lockedUntil - now) / 60000);
      return { locked: true, minutesLeft };
    }
    return { locked: false, attempts: data.attempts || 0 };
  };

  const recordFailedAttempt = () => {
    const data = JSON.parse(localStorage.getItem(PIN_LOCK_KEY) || '{}');
    const attempts = (data.attempts || 0) + 1;
    if (attempts >= 5) {
      const lockedUntil = Date.now() + 5 * 60 * 1000;
      localStorage.setItem(PIN_LOCK_KEY, JSON.stringify({ attempts: 0, lockedUntil }));
      return { locked: true, minutesLeft: 5 };
    }
    localStorage.setItem(PIN_LOCK_KEY, JSON.stringify({ attempts, lockedUntil: null }));
    return { locked: false, remaining: 5 - attempts };
  };

  const clearPinAttempts = () => {
    localStorage.removeItem(PIN_LOCK_KEY);
  };`;
const repAdminState = `  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  
  const lockoutKey = 'pin_lockout_admin';

  useEffect(() => {
    const unlockTimeStr = localStorage.getItem(lockoutKey);
    if (unlockTimeStr) {
      const unlockTime = parseInt(unlockTimeStr, 10);
      if (unlockTime > Date.now()) {
        setLockoutSeconds(Math.ceil((unlockTime - Date.now()) / 1000));
      } else {
        localStorage.removeItem(lockoutKey);
      }
    }
  }, [lockoutKey]);

  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setInterval(() => {
        setLockoutSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [lockoutSeconds]);`;
adminContent = adminContent.replace(targetAdminState, repAdminState);

const targetAdminLogin = `  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!restaurant?.id) {
      setError(lang === 'am' ? 'የምግብ ቤቱ መረጃ አልተገኘም' : 'Restaurant context missing.');
      return;
    }

    const lockoutStatus = checkPinLockout();
    if (lockoutStatus.locked) {
      setError(lang === 'am' ? \`ለ \${lockoutStatus.minutesLeft} ደቂቃዎች ታግዷል\` : \`Locked for \${lockoutStatus.minutesLeft} mins\`);
      setPin('');
      return;
    }

    setLoading(true);
    try {
      // 1. Check if PIN matches main restaurant admin_pin
      if (restaurant?.admin_pin && String(restaurant.admin_pin).trim() === pin.trim()) {
        clearPinAttempts();
        onLogin({ id: \`admin-\${restaurant.id}\`, name: \`\${restaurant.name} Admin\`, role: 'admin' });
        return;
      }

      // 2. Check if PIN matches any Branch PIN (for multi-branch setups)
      if (Array.isArray(restaurant.branches)) {
        const branchMatch = restaurant.branches.find(
          b => String(b.pin).trim() === pin.trim()
        );
        if (branchMatch) {
          clearPinAttempts();
          onLogin({
            id: branchMatch.id || \`branch-\${Date.now()}\`,
            name: \`\${branchMatch.name || 'Branch'} Manager\`,
            role: 'manager',
            branch: branchMatch.name
          });
          return;
        }
      }

      // 3. Check staff table records
      const { data, error: dbErr } = await supabase
        .from('staff')
        .select('id, name, role, restaurant_id, branch')
        .eq('restaurant_id', restaurant.id)
        .eq('pin', pin.trim())
        .maybeSingle();

      if (dbErr || !data) {
        const result = recordFailedAttempt();
        if (result.locked) {
           setError(lang === 'am' ? \`ለ \${result.minutesLeft} ደቂቃዎች ታግዷል\` : \`Locked for \${result.minutesLeft} mins\`);
        } else {
           setError(lang === 'am' ? 'የተሳሳተ ፒን ቁጥር! እባክዎ እንደገና ይሞክሩ።' : 'Invalid PIN! Please check and retry.');
        }
        setPin('');
      } else if (data.role !== 'manager' && data.role !== 'admin') {
        const result = recordFailedAttempt();
        if (result.locked) {
           setError(lang === 'am' ? \`ለ \${result.minutesLeft} ደቂቃዎች ታግዷል\` : \`Locked for \${result.minutesLeft} mins\`);
        } else {
           setError(lang === 'am' ? 'ይህ ፒን የአስተዳዳሪ ፈቃድ የለውም።' : 'Access denied: Admin/Manager role required.');
        }
        setPin('');
      } else {
        clearPinAttempts();
        onLogin(data);
      }
    } catch (err) {
      console.error(err);
      setError(lang === 'am' ? 'ስህተት ተከስቷል።' : 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };`;

const repAdminLogin = `  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (lockoutSeconds > 0) return;

    if (!restaurant?.id) {
      setError(lang === 'am' ? 'የምግብ ቤቱ መረጃ አልተገኘም' : 'Restaurant context missing.');
      return;
    }

    setLoading(true);
    let isValid = false;
    let loggedInUser = null;
    const trimmedEnteredPin = String(pin).trim();

    try {
      // 1. Try RPC First
      const { data: rpcValid } = await supabase.rpc('verify_staff_pin', {
        p_restaurant_id: restaurant.id,
        p_role: 'admin',
        p_pin: trimmedEnteredPin
      });

      if (rpcValid) {
        isValid = true;
        loggedInUser = { id: \`admin-\${restaurant.id}\`, name: \`\${restaurant.name} Admin\`, role: 'admin' };
      }
    } catch (e) {
      console.error("RPC failed", e);
    }

    // 2. Direct Fallbacks
    if (!isValid && restaurant?.admin_pin && String(restaurant.admin_pin).trim() === trimmedEnteredPin) {
      isValid = true;
      loggedInUser = { id: \`admin-\${restaurant.id}\`, name: \`\${restaurant.name} Admin\`, role: 'admin' };
    }

    if (!isValid && Array.isArray(restaurant?.branches)) {
      const branchMatch = restaurant.branches.find(b => String(b.pin).trim() === trimmedEnteredPin);
      if (branchMatch) {
        isValid = true;
        loggedInUser = {
          id: branchMatch.id || \`branch-\${Date.now()}\`,
          name: \`\${branchMatch.name || 'Branch'} Manager\`,
          role: 'manager',
          branch: branchMatch.name
        };
      }
    }

    if (!isValid && restaurant?.staff) {
      const localMatch = restaurant.staff.find(
        s => String(s.pin).trim() === trimmedEnteredPin && (s.role.toLowerCase() === 'admin' || s.role.toLowerCase() === 'manager')
      );
      if (localMatch) {
        isValid = true;
        loggedInUser = localMatch;
      }
    }

    setLoading(false);

    if (isValid && loggedInUser) {
      setFailedAttempts(0);
      localStorage.removeItem(lockoutKey);
      onLogin(loggedInUser);
    } else {
      const newFailed = failedAttempts + 1;
      setFailedAttempts(newFailed);
      
      if (newFailed >= 5) {
        const unlockTime = Date.now() + 60 * 1000;
        localStorage.setItem(lockoutKey, unlockTime.toString());
        setLockoutSeconds(60);
        setFailedAttempts(0);
        setError(lang === 'am' ? 'ብዙ ሙከራዎች. ለ 60 ሰከንድ ታግዷል.' : 'Too many attempts. Locked for 60s.');
      } else {
        setError(lang === 'am' ? 'የተሳሳተ ፒን ቁጥር! እባክዎ እንደገና ይሞክሩ።' : 'Invalid PIN! Please check and retry.');
      }
      setPin('');
    }
  };`;
adminContent = adminContent.replace(targetAdminLogin, repAdminLogin);

const targetAdminRender1 = `        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-red-600 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">`;
const repAdminRender1 = `        {error && !lockoutSeconds && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-red-600 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {lockoutSeconds > 0 && (
          <div className="p-3 bg-red-100 border border-red-300 rounded-2xl flex items-center justify-center gap-2.5 text-sm font-bold text-red-700 animate-pulse w-full text-center">
            {lang === 'am' ? \`ታግዷል። በ \${lockoutSeconds} ሰከንዶች ውስጥ እንደገና ይሞክሩ\` : \`Locked out. Try again in \${lockoutSeconds}s\`}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">`;
adminContent = adminContent.replace(targetAdminRender1, repAdminRender1);

const targetAdminRender2 = `              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-center text-2xl font-black tracking-widest text-gray-900 focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading || pin.length < 4}
            className="w-full py-3.5 bg-[#111827] hover:bg-black text-white font-bold rounded-2xl text-sm transition active:scale-[0.98] shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
          >`;
const repAdminRender2 = `              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              disabled={lockoutSeconds > 0}
              className={\`w-full py-3.5 border rounded-2xl text-center text-2xl font-black tracking-widest transition focus:outline-none \${lockoutSeconds > 0 ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-orange-500 focus:bg-white'}\`}
            />
          </div>

          <button
            type="submit"
            disabled={loading || pin.length < 4 || lockoutSeconds > 0}
            className="w-full py-3.5 bg-[#111827] hover:bg-black text-white font-bold rounded-2xl text-sm transition active:scale-[0.98] shadow-md disabled:opacity-50 flex items-center justify-center gap-2 disabled:cursor-not-allowed"
          >`;
adminContent = adminContent.replace(targetAdminRender2, repAdminRender2);

fs.writeFileSync(adminPath, adminContent, 'utf8');
console.log('Successfully updated Admin.jsx');
