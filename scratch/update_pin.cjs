const fs = require('fs');

// --- STAFF PIN AUTH ---
const staffPinAuthPath = 'c:/Users/96653/RMS/src/components/StaffPinAuth.jsx';
let staffContent = fs.readFileSync(staffPinAuthPath, 'utf8');

const targetStaff = `  useEffect(() => {
    if (pin.length === 4) {
      if (pin === selectedStaff?.pin) {
        localStorage.setItem(\`current_\${requiredRole}_staff\`, JSON.stringify(selectedStaff));
        onAuthenticated(selectedStaff);
      } else {
        setError(true);
        setToast(lang === 'am' ? 'የተሳሳተ ፒን' : 'Incorrect PIN');
        setTimeout(() => {
          setError(false);
          setPin('');
          setToast('');
        }, 800);
      }
    }
  }, [pin, selectedStaff, onAuthenticated, lang, requiredRole]);`;

const replacementStaff = `  const PIN_LOCK_KEY = \`pin_attempts_\${restaurant?.id || 'default'}\`;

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

      if (pin === selectedStaff?.pin) {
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
  }, [pin, selectedStaff, onAuthenticated, lang, requiredRole, restaurant?.id]);`;

staffContent = staffContent.replace(targetStaff, replacementStaff);
fs.writeFileSync(staffPinAuthPath, staffContent, 'utf8');
console.log('Successfully updated StaffPinAuth.jsx');

// --- ADMIN LOGIN ---
const adminPath = 'c:/Users/96653/RMS/src/pages/Admin.jsx';
let adminContent = fs.readFileSync(adminPath, 'utf8');

const targetAdmin = `  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!restaurant?.id) {
      setError(lang === 'am' ? 'የምግብ ቤቱ መረጃ አልተገኘም' : 'Restaurant context missing.');
      return;
    }

    setLoading(true);
    try {
      // 1. Check if PIN matches main restaurant admin_pin
      if (restaurant?.admin_pin && String(restaurant.admin_pin).trim() === pin.trim()) {
        onLogin({ id: \`admin-\${restaurant.id}\`, name: \`\${restaurant.name} Admin\`, role: 'admin' });
        return;
      }

      // 2. Check if PIN matches any Branch PIN (for multi-branch setups)
      if (Array.isArray(restaurant.branches)) {
        const branchMatch = restaurant.branches.find(
          b => String(b.pin).trim() === pin.trim()
        );
        if (branchMatch) {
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
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('pin', pin.trim())
        .maybeSingle();

      if (dbErr || !data) {
        setError(lang === 'am' ? 'የተሳሳተ ፒን ቁጥር! እባክዎ እንደገና ይሞክሩ።' : 'Invalid PIN! Please check and retry.');
        setPin('');
      } else if (data.role !== 'manager' && data.role !== 'admin') {
        setError(lang === 'am' ? 'ይህ ፒን የአስተዳዳሪ ፈቃድ የለውም።' : 'Access denied: Admin/Manager role required.');
        setPin('');
      } else {
        onLogin(data);
      }
    } catch (err) {
      console.error(err);
      setError(lang === 'am' ? 'ስህተት ተከስቷል።' : 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };`;

const replacementAdmin = `  const PIN_LOCK_KEY = \`pin_attempts_\${restaurant?.id || 'default'}\`;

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

  const handleLogin = async (e) => {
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
        .select('*')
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

adminContent = adminContent.replace(targetAdmin, replacementAdmin);
fs.writeFileSync(adminPath, adminContent, 'utf8');
console.log('Successfully updated Admin.jsx');
