import React, { useState, useEffect } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { ChevronLeft, Delete } from 'lucide-react';
import { useParams } from 'react-router-dom';

export default function StaffPinAuth({ role: propRole, requiredRole, onAuthenticated, onSuccess: propOnSuccess, title, preSelectedStaff }) {
  const role = propRole || requiredRole;
  const onSuccess = propOnSuccess || onAuthenticated;
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  const { slug } = useParams();
  const tenantSlug = slug || restaurant?.slug || window.location.pathname.split('/').filter(Boolean)[0] || null;
  
  const [staffList, setStaffList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(preSelectedStaff || null);
  const [showPinPad, setShowPinPad] = useState(!!preSelectedStaff);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const displayTitle = title || restaurant?.name || 'Restaurant Terminal';

  useEffect(() => {
    if (!restaurant?.id) return;
    const fetchStaff = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('staff_directory')
        .select('id, name, role, restaurant_id, has_pin')
        .eq('restaurant_id', restaurant.id)
        .ilike('role', role);

      if (error) {
        console.error('Error fetching staff from staff_directory:', error);
      } else if (data) {
        setStaffList(data);
      }
      setLoading(false);
    };
    fetchStaff();
  }, [restaurant, role]);

  const lockoutKey = 'pin_lockout_' + (role || 'default');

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


  const handleSelectStaff = async (member) => {
    setSelectedStaff(member);
    setPin('');
    setError('');

    setLoading(true);
    try {
      // Test direct login in case staff has no PIN configured
      const { data, error } = await supabase.rpc('verify_staff_pin', {
        p_restaurant_id: restaurant.id,
        p_staff_id: member.id,
        p_pin: null
      });

      if (error) {
        console.error('RPC check for no-pin direct login:', error);
      }

      if (data?.success || data === true) {
        const staffPayload = (data && typeof data === 'object' && data.staff) ? data.staff : member;
        setFailedAttempts(0);
        localStorage.removeItem(lockoutKey);
        sessionStorage.setItem(`current_${role || requiredRole}_staff`, JSON.stringify(staffPayload));
        if (onSuccess) {
          onSuccess(staffPayload);
        }
        return;
      }

      // If PIN is required, open PIN input modal/keypad
      setShowPinPad(true);
    } catch (err) {
      console.error('Direct login check failed:', err);
      // Fallback: If staff has no PIN configured locally, direct login
      if (!(member.has_pin ?? Boolean(member.pin))) {
        const staffPayload = member;
        localStorage.removeItem(lockoutKey);
        sessionStorage.setItem(`current_${role || requiredRole}_staff`, JSON.stringify(staffPayload));
        if (onSuccess) {
          onSuccess(staffPayload);
        }
        return;
      }
      setShowPinPad(true);
    } finally {
      setLoading(false);
    }
  };

  const getDeviceId = () => {
    let devId = localStorage.getItem('rms_device_id');
    if (!devId) {
      devId = 'dev_' + Math.random().toString(36).substring(2, 12) + '_' + Date.now();
      localStorage.setItem('rms_device_id', devId);
    }
    return devId;
  };

  const verifyPin = async (pinToTest) => {
    if (lockoutSeconds > 0) return;
    if (!selectedStaff || !restaurant?.id) return;

    setLoading(true);
    const enteredPin = String(pinToTest).trim();

    try {
      const { data, error } = await supabase.rpc('verify_staff_credentials', {
        p_restaurant_id: restaurant.id,
        p_staff_id: selectedStaff.id,
        p_pin: enteredPin,
        p_client_device_id: getDeviceId()
      });

      if (data?.error === 'LOCKED') {
        setError(`Too many failed attempts. Try again in ${data.retry_after_seconds || 60} seconds.`);
        setPin('');
        return;
      }

      if (error) {
        setError('Authentication service error');
        return;
      }

      if (!data?.success) {
        setError(`Incorrect PIN. ${data?.remaining_attempts ?? 0} attempts remaining.`);
        setPin('');
        return;
      }

      // On success, store local session profile and pass secure in-memory sessionPin
      const staffPayload = (data && typeof data === 'object' && data.staff) ? data.staff : selectedStaff;
      const authenticatedStaff = { ...selectedStaff, ...staffPayload, sessionPin: enteredPin };
      sessionStorage.setItem(`current_${role || requiredRole}_staff`, JSON.stringify(staffPayload));
      localStorage.removeItem(lockoutKey);
      setFailedAttempts(0);
      if (onAuthenticated) {
        onAuthenticated(authenticatedStaff);
      } else if (onSuccess) {
        onSuccess(authenticatedStaff);
      }
    } catch (err) {
      console.error('RPC error:', err);
      setError('Authentication service error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPin = verifyPin;

  const handleNumpad = (num) => {
    if (lockoutSeconds > 0 || pin.length >= 4) return;
    if (error) setError('');
    const fullPin = pin + String(num);
    setPin(fullPin);
    if (fullPin.length === 4) {
      handleVerifyPin(fullPin); // Ensure the full 4 digits are passed directly
    }
  };

  const handleBackspace = () => {
    if (lockoutSeconds > 0) return;
    if (error) setError('');
    setPin(prev => prev.slice(0, -1));
  };

  if (!restaurant?.id || !tenantSlug) {
    return (
      <div className="min-h-screen bg-[#FFFBF8] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 bg-amber-100 text-[#E5601F] rounded-2xl flex items-center justify-center text-2xl font-black mb-4">
          !
        </div>
        <h2 className="text-xl font-bold text-stone-900 mb-2">
          {lang === 'am' ? 'ምግብ ቤቱ አልተገኘም' : 'Restaurant Not Found'}
        </h2>
        <p className="text-sm text-stone-500 max-w-sm">
          {lang === 'am'
            ? "ምግብ ቤቱ አልተገኘም። እባክዎ የምግብ ቤትዎን ልዩ አድራሻ ተጠቅመው ይግቡ።"
            : "Restaurant not found. Please access using your restaurant's unique URL."}
        </p>
      </div>
    );
  }

  if (!selectedStaff || !showPinPad) {
    return (
      <div className="min-h-screen bg-[#FFFBF8] flex flex-col items-center justify-center p-4 relative font-sans">
        <div className="absolute top-4 right-4 z-10">
          <button
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            className="bg-white hover:bg-[#F7ECE1] text-[#1E1E1E] border border-[#E8DCD2] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-xs"
          >
            {lang === 'en' ? 'EN | አማ' : 'አማ | EN'}
          </button>
        </div>
        
        {toast && (
          <div className="absolute top-20 bg-red-500 text-white px-4 py-2 rounded-full font-bold text-sm shadow-md animate-in fade-in slide-in-from-top-4">
            {toast}
          </div>
        )}

        <div className="w-full max-w-sm bg-white rounded-[36px] p-8 shadow-sm border border-[#E8DCD2] flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-[#E5601F] mb-4 flex items-center justify-center text-white font-black text-2xl shadow-sm">
            {displayTitle.charAt(0).toUpperCase()}
          </div>
          <h1 className="font-bold text-xl text-[#1E1E1E] text-center">{displayTitle}</h1>
          <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mt-1 mb-6">
            {lang === 'am' ? 'ሰራተኛ ይምረጡ' : 'SELECT STAFF'}
          </p>

          <div className="w-full max-h-[40vh] overflow-y-auto no-scrollbar space-y-3">
            {staffList.map(s => (
              <button
                key={s.id}
                onClick={() => handleSelectStaff(s)}
                disabled={loading}
                className="w-full py-4 px-5 rounded-2xl bg-[#FFFBF8] hover:bg-[#F7ECE1] border border-[#E8DCD2] text-[#1E1E1E] font-bold text-sm text-center transition-all active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <span>{s.name}</span>
                {s.has_pin ?? Boolean(s.pin) ? (
                  <span className="text-xs text-amber-600 font-medium px-1.5 py-0.5 rounded-full bg-amber-50">
                    PIN
                  </span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 font-medium">
                    {lang === 'am' ? 'ፒን የለም' : 'No PIN'}
                  </span>
                )}
              </button>
            ))}
            {staffList.length === 0 && (
              <p className="text-center text-sm font-bold text-gray-400 py-4">No staff found.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFBF8] flex flex-col items-center justify-center p-4 relative font-sans">
      {/* Back Button */}
      <div className="absolute top-4 left-4 z-10">
        <button
          onClick={() => { setSelectedStaff(null); setShowPinPad(false); setPin(''); setError(''); }}
          className="flex items-center gap-1 text-[#1E1E1E] font-bold text-sm bg-white px-4 py-2 rounded-full shadow-xs border border-[#E8DCD2] hover:bg-[#F7ECE1] transition-all active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{lang === 'am' ? 'ተመለስ' : 'Back'}</span>
        </button>
      </div>

      {(error || toast) && (
        <div className="absolute top-20 bg-red-500 text-white px-5 py-2.5 rounded-full font-bold text-sm shadow-md animate-in fade-in slide-in-from-top-4 z-20 text-center max-w-sm">
          {error || toast}
        </div>
      )}

      <div className="w-full max-w-sm flex flex-col items-center">
        <div className="w-16 h-16 rounded-full bg-[#F7ECE1] mb-3 flex items-center justify-center text-[#E5601F] font-black text-2xl shadow-sm border border-[#E8DCD2]">
          {selectedStaff.name.charAt(0).toUpperCase()}
        </div>
        <h2 className="font-bold text-xl text-[#1E1E1E]">{selectedStaff.name}</h2>
        <p className="text-xs text-gray-400 font-medium mt-0.5 mb-6">{lang === 'am' ? 'ፒን ያስገቡ' : 'Enter PIN'}</p>

        {lockoutSeconds > 0 && (
          <div className="mb-4 bg-red-100 text-red-700 px-4 py-2 rounded-xl text-sm font-bold animate-pulse text-center w-full">
            {lang === 'am' ? `ታግዷል። በ ${lockoutSeconds} ሰከንዶች ውስጥ እንደገና ይሞክሩ` : `Locked out. Try again in ${lockoutSeconds}s`}
          </div>
        )}

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-600 px-4 py-2.5 rounded-xl text-xs font-bold text-center w-full animate-in fade-in">
            {error}
          </div>
        )}

        {/* Single Direct PIN Input */}
        <div className={`w-full max-w-xs mx-auto mb-5 ${error ? 'animate-[shake_0.4s_ease-in-out]' : ''}`}>
          <input
            type="password"
            maxLength={4}
            pattern="[0-9]*"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => {
              if (lockoutSeconds > 0) return;
              if (error) setError('');
              const val = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(val);
              if (val.length === 4) {
                handleVerifyPin(val);
              }
            }}
            placeholder="••••"
            disabled={lockoutSeconds > 0}
            className="w-full py-3.5 border-2 border-orange-500 rounded-2xl text-center text-3xl font-black tracking-widest bg-white text-gray-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-orange-500 transition-all placeholder:text-gray-300"
          />
        </div>

        {/* Numpad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              onClick={() => handleNumpad(num.toString())}
              className={`h-16 rounded-2xl border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] transition-transform flex items-center justify-center shadow-xs ${lockoutSeconds > 0 ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-[#FFFBF8] hover:bg-[#F7ECE1] active:scale-95'}`}
              disabled={lockoutSeconds > 0}
            >
              {num}
            </button>
          ))}
          <div className="bg-transparent border-transparent"></div>
          <button
            onClick={() => handleNumpad('0')}
            className={`h-16 rounded-2xl border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] transition-transform flex items-center justify-center shadow-xs ${lockoutSeconds > 0 ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-[#FFFBF8] hover:bg-[#F7ECE1] active:scale-95'}`}
            disabled={lockoutSeconds > 0}
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            className={`h-16 rounded-2xl text-white flex items-center justify-center transition-transform shadow-xs ${lockoutSeconds > 0 ? 'bg-gray-300 opacity-50 cursor-not-allowed' : 'bg-[#E5601F] hover:bg-[#d9560e] active:scale-95'}`}
            disabled={lockoutSeconds > 0}
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          50% { transform: translateX(5px); }
          75% { transform: translateX(-5px); }
        }
      `}</style>
    </div>
  );
}
