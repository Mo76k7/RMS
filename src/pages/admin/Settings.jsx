import React from 'react';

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

function formatAuditDiff(oldVal, newVal) {
  if (!newVal || typeof newVal !== 'object') return null;
  const keys = Object.keys(newVal);
  if (keys.length === 0) return null;

  return keys.map(key => {
    const fromVal = oldVal ? oldVal[key] : undefined;
    const toVal = newVal[key];
    
    const labelMap = {
      tax_rate: 'Tax Rate',
      enable_tax: 'Tax Status',
      tax_mode: 'Tax Mode',
      tax_on_service_charge: 'VAT on Service Charge',
      service_charge_enabled: 'Service Charge',
      enable_service_charge: 'Service Charge',
      service_charge_rate: 'Service Rate',
      business_day_start_time: 'Business Day Cutoff',
      customer_payment_verification: 'Customer Verification',
      waiter_payment_verification: 'Waiter Verification',
      currency: 'Currency',
      name: 'Restaurant Name',
      phone: 'Phone Number'
    };
    const label = labelMap[key] || key.replace(/_/g, ' ');

    const formatVal = (v) => {
      if (v === true) return 'Enabled';
      if (v === false) return 'Disabled';
      if (v === null || v === undefined) return 'None';
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    };

    return {
      key,
      label,
      from: fromVal !== undefined ? formatVal(fromVal) : null,
      to: formatVal(toVal)
    };
  });
}

export function AuditLogViewer({ auditLogs = [], loading = false, onRefresh, lang = 'en' }) {
  return (
    <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-black text-gray-900">
              {lang === 'am' ? 'የቅርብ ጊዜ እንቅስቃሴዎች (ኦዲት)' : 'Recent Activity / Audit Log'}
            </h3>
            <p className="text-[11px] text-gray-500">
              {lang === 'am' ? 'በቅንብሮች ላይ የተደረጉ የመጨረሻ 10 ለውጦች' : 'Last 10 recorded configuration changes'}
            </p>
          </div>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-xl transition disabled:opacity-50"
            title={lang === 'am' ? 'አድስ' : 'Refresh'}
          >
            <svg className={`w-4 h-4 ${loading ? 'animate-spin text-orange-500' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        )}
      </div>

      {loading && auditLogs.length === 0 ? (
        <div className="py-8 flex flex-col items-center justify-center text-gray-400 gap-2">
          <svg className="w-5 h-5 animate-spin text-orange-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-xs font-semibold">
            {lang === 'am' ? 'ኦዲት መረጃ በመጫን ላይ...' : 'Loading audit entries...'}
          </span>
        </div>
      ) : auditLogs.length === 0 ? (
        <div className="py-6 px-4 bg-gray-50/60 border border-dashed border-gray-200 rounded-2xl text-center">
          <p className="text-xs font-bold text-gray-500">
            {lang === 'am' ? 'ምንም የቅርብ ጊዜ እንቅስቃሴ አልተመዘገበም' : 'No settings modifications recorded yet.'}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {lang === 'am' ? 'ለውጦች ሲደረጉ እዚህ ይመዘገባሉ' : 'Any tax, service charge, cutoff or verification adjustments will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 divide-y divide-gray-50">
          {auditLogs.slice(0, 10).map((log, idx) => {
            const diffs = formatAuditDiff(log.old_value, log.new_value);
            const dateStr = log.created_at ? new Date(log.created_at).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            }) : 'Recent';

            return (
              <div key={log.id || idx} className={`${idx > 0 ? 'pt-2.5' : ''} flex flex-col gap-1.5`}>
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900">
                      {log.action === 'UPDATE_SETTINGS' ? (lang === 'am' ? 'ቅንብር ተቀይሯል' : 'Settings Updated') : log.action}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700">
                      👤 {log.user_name || 'Admin'}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-400 flex items-center gap-1 font-medium">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {dateStr}
                  </span>
                </div>

                {/* Diff Chips */}
                {diffs && diffs.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {diffs.map((d, dIdx) => (
                      <div 
                        key={dIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50/70 border border-orange-100/80 rounded-lg text-[10px] text-orange-950 font-medium"
                      >
                        <span className="font-bold text-orange-800">{d.label}:</span>
                        {d.from !== null && (
                          <>
                            <span className="text-gray-400 line-through">{d.from}</span>
                            <span className="text-gray-400">→</span>
                          </>
                        )}
                        <span className="font-bold text-orange-700">{d.to}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 italic">
                    {lang === 'am' ? 'አጠቃላይ ቅንብሮች ተቀምጠዋል' : 'Configuration profile updated'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Safely inserts an audit log entry for settings changes into Supabase audit_logs.
 * Ensures restaurant_id is guaranteed before the request fires, aborting if undefined.
 */
export async function logSettingsAudit(supabaseClient, restaurant, { oldValue, newValue, userName = 'Admin', action = 'UPDATE_SETTINGS', entity = 'restaurant_settings' } = {}) {
  const restaurantId = restaurant?.id || (typeof restaurant === 'string' ? restaurant : null);
  if (!restaurantId || !supabaseClient) {
    console.warn('Aborting audit log: restaurant_id or supabase client is undefined');
    return false;
  }

  try {
    const { error } = await supabaseClient.from('audit_logs').insert({
      restaurant_id: restaurantId,
      user_name: userName,
      action,
      entity,
      old_value: oldValue,
      new_value: newValue
    });
    if (error) {
      console.warn('Supabase audit_logs insert note:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Failed to write audit log:', err);
    return false;
  }
}

export { PaymentVerificationSettings as default };


