import React, { useState, useEffect } from 'react';
import { useTenant } from '../context/TenantContext';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { ChevronLeft, Delete } from 'lucide-react';

export default function StaffPinAuth({ requiredRole, onAuthenticated, title }) {
  const { restaurant } = useTenant();
  const { lang, setLang } = useLanguage();
  
  const [staffList, setStaffList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);

  const displayTitle = title || restaurant?.name || 'Restaurant Terminal';

  useEffect(() => {
    if (!restaurant?.id) return;
    const fetchStaff = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('staff')
        .select('id, name, role, pin, restaurant_id')
        .eq('restaurant_id', restaurant.id)
        .ilike('role', requiredRole)
        .order('name', { ascending: true });

      if (error) {
        console.error('Error fetching staff from staff table:', error);
      } else if (data) {
        setStaffList(data);
      }
      setLoading(false);
    };
    fetchStaff();
  }, [restaurant, requiredRole]);

  useEffect(() => {
    if (pin.length === 4) {
      if (pin === selectedStaff?.pin) {
        localStorage.setItem(`current_${requiredRole}_staff`, JSON.stringify(selectedStaff));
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
  }, [pin, selectedStaff, onAuthenticated, lang, requiredRole]);

  const handleNumpad = (num) => {
    if (pin.length < 4) setPin(prev => prev + num);
  };

  const handleBackspace = () => {
    setPin(prev => prev.slice(0, -1));
  };

  if (!selectedStaff) {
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
                onClick={() => setSelectedStaff(s)}
                className="w-full py-4 px-5 rounded-2xl bg-[#FFFBF8] hover:bg-[#F7ECE1] border border-[#E8DCD2] text-[#1E1E1E] font-bold text-sm text-center transition-all active:scale-[0.98]"
              >
                {s.name}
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
          onClick={() => { setSelectedStaff(null); setPin(''); }}
          className="flex items-center gap-1 text-[#1E1E1E] font-bold text-sm bg-white px-4 py-2 rounded-full shadow-xs border border-[#E8DCD2] hover:bg-[#F7ECE1] transition-all active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{lang === 'am' ? 'ተመለስ' : 'Back'}</span>
        </button>
      </div>

      {toast && (
        <div className="absolute top-20 bg-red-500 text-white px-4 py-2 rounded-full font-bold text-sm shadow-md animate-in fade-in slide-in-from-top-4">
          {toast}
        </div>
      )}

      <div className="w-full max-w-sm flex flex-col items-center">
        <div className="w-16 h-16 rounded-full bg-[#F7ECE1] mb-3 flex items-center justify-center text-[#E5601F] font-black text-2xl shadow-sm border border-[#E8DCD2]">
          {selectedStaff.name.charAt(0).toUpperCase()}
        </div>
        <h2 className="font-bold text-xl text-[#1E1E1E]">{selectedStaff.name}</h2>
        <p className="text-xs text-gray-400 font-medium mt-0.5 mb-6">{lang === 'am' ? 'ፒን ያስገቡ' : 'Enter PIN'}</p>

        {/* PIN Boxes */}
        <div className={`flex gap-3 mb-8 ${error ? 'animate-[shake_0.4s_ease-in-out]' : ''}`}>
          {[...Array(4)].map((_, i) => {
            const digit = pin[i];
            const isFilled = digit !== undefined;
            return (
              <div
                key={i}
                className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center font-mono text-2xl font-black transition-all ${
                  isFilled ? 'border-[#E5601F] bg-white text-[#1E1E1E] shadow-sm' : 'border-[#E8DCD2] bg-[#FFFBF8]'
                }`}
              >
                {isFilled ? '•' : ''}
              </div>
            );
          })}
        </div>

        {/* Numpad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              onClick={() => handleNumpad(num.toString())}
              className="h-16 rounded-2xl bg-[#FFFBF8] hover:bg-[#F7ECE1] border border-[#E8DCD2] text-xl font-bold text-[#1E1E1E] active:scale-95 transition-transform flex items-center justify-center shadow-xs"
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
