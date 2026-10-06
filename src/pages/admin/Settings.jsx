import React from 'react';

export function BusinessDayCutoffSettings({ settings = {}, updateSetting }) {
  return (
    <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h4 className="text-sm font-black text-gray-900">Daily Business Day Cutoff Time</h4>
          <p className="text-xs text-gray-500 mt-0.5">
            Select the exact time of day when active shift orders, KDS tickets, and daily revenue roll over into the new day.
          </p>
        </div>
        
        {/* Native Time Input with Modern Styling */}
        <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2 shrink-0 focus-within:border-[#144734] focus-within:ring-1 focus-within:ring-[#144734]">
          <input
            type="time"
            value={settings?.business_day_start_time || "04:00"}
            onChange={(e) => updateSetting('business_day_start_time', e.target.value)}
            className="bg-transparent text-sm font-bold text-gray-900 outline-none cursor-pointer"
          />
        </div>
      </div>

      {/* Quick Preset Buttons for Convenience */}
      <div className="flex items-center gap-2 pt-1 flex-wrap">
        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mr-1">Quick Presets:</span>
        {[
          { label: "12:00 AM (Midnight)", value: "00:00" },
          { label: "02:00 AM", value: "02:00" },
          { label: "04:00 AM (Late Lounge)", value: "04:00" },
          { label: "06:00 AM (Early Cafe)", value: "06:00" }
        ].map(preset => (
          <button
            key={preset.value}
            type="button"
            onClick={() => updateSetting('business_day_start_time', preset.value)}
            className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all ${
              (settings?.business_day_start_time || "04:00") === preset.value
                ? "bg-[#144734] text-white shadow-sm"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PaymentVerificationSettings({ settings = {}, updateSetting }) {
  return (
    <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-5">
      <div>
        <h3 className="text-sm font-black text-gray-900">Payment Verification Flow</h3>
        <p className="text-xs text-gray-500 mt-0.5">Control how digital payments (Telebirr, CBE) are verified.</p>
      </div>

      {/* Customer Menu Flow */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-gray-50/70 border border-gray-100 rounded-2xl">
        <div>
          <p className="text-xs font-bold text-gray-900">Customer Menu Verification</p>
          <p className="text-[11px] text-gray-500">How diners signal they have finished paying.</p>
        </div>
        <select
          value={settings.customer_payment_verification || 'call_only'}
          onChange={(e) => updateSetting('customer_payment_verification', e.target.value)}
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:border-[#144734]"
        >
          <option value="call_only">Tap "I've Paid · Call Waiter" (Quick)</option>
          <option value="receipt_proof">Require Reference Number / Screenshot Upload</option>
        </select>
      </div>

      {/* Waiter Settle Flow */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-gray-50/70 border border-gray-100 rounded-2xl">
        <div>
          <p className="text-xs font-bold text-gray-900">Waiter Settlement Verification</p>
          <p className="text-[11px] text-gray-500">What the waiter must provide before settling a digital bill.</p>
        </div>
        <select
          value={settings.waiter_payment_verification || 'quick_settle'}
          onChange={(e) => updateSetting('waiter_payment_verification', e.target.value)}
          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:border-[#144734]"
        >
          <option value="quick_settle">1-Tap Settle / Reconcile (Instant)</option>
          <option value="receipt_proof">Require Input of Bank Ref / Upload</option>
        </select>
      </div>
    </div>
  );
}

export function ServiceChargeSettings({
  enabled = false,
  rate = '5',
  onToggle,
  onRateChange,
  lang = 'en'
}) {
  return (
    <div className="p-3.5 bg-[#fcfaf8] border border-gray-100 rounded-2xl flex items-center justify-between">
      <div className="pr-2 flex-1">
        <span className="text-sm font-bold text-gray-900 block">
          {lang === 'am' ? 'የአገልግሎት ክፍያ (Service Charge)' : 'Service Charge'}
        </span>
        {enabled && (
          <div className="flex items-center gap-2 mt-1.5">
            <input 
              type="number" 
              min="0" 
              max="100" 
              value={rate} 
              onChange={e => onRateChange && onRateChange(e.target.value)} 
              className="w-16 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-800 focus:outline-none focus:border-orange-500"
            />
            <span className="text-xs font-semibold text-gray-500">%</span>
          </div>
        )}
      </div>

      <label className="relative inline-flex items-center cursor-pointer">
        <input 
          type="checkbox" 
          checked={enabled} 
          onChange={e => onToggle && onToggle(e.target.checked)} 
          className="sr-only peer"
        />
        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#ea580c]" />
      </label>
    </div>
  );
}

export { BusinessDayCutoffSettings as default };

