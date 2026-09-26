const fs = require('fs');

const staffPinAuthPath = 'c:/Users/96653/RMS/src/components/StaffPinAuth.jsx';
let staffContent = fs.readFileSync(staffPinAuthPath, 'utf8');

// Replace .select('id, name, role, pin, restaurant_id') with .select('id, name, role, restaurant_id')
const targetSelect = `.select('id, name, role, pin, restaurant_id')`;
const repSelect = `.select('id, name, role, restaurant_id')`;
staffContent = staffContent.replace(targetSelect, repSelect);

// Replace useEffect to use RPC
const targetUseEffect = `  useEffect(() => {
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

const repUseEffect = `  useEffect(() => {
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

staffContent = staffContent.replace(targetUseEffect, repUseEffect);
fs.writeFileSync(staffPinAuthPath, staffContent, 'utf8');
console.log('Successfully updated StaffPinAuth.jsx for Tier 1 Security (RPC)');

// --- ADMIN LOGIN ---
const adminPath = 'c:/Users/96653/RMS/src/pages/Admin.jsx';
let adminContent = fs.readFileSync(adminPath, 'utf8');

const targetAdminSelect = `.select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('pin', pin.trim())
        .maybeSingle();`;

const repAdminSelect = `.select('id, name, role, restaurant_id, branch')
        .eq('restaurant_id', restaurant.id)
        .eq('pin', pin.trim())
        .maybeSingle();`;

adminContent = adminContent.replace(targetAdminSelect, repAdminSelect);
fs.writeFileSync(adminPath, adminContent, 'utf8');
console.log('Successfully updated Admin.jsx for Tier 1 Security (Exclude cleartext PIN from localStorage)');
