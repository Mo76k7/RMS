/**
 * ZOM Tech RMS — Hardened Pure Financial Calculation Engine
 * 
 * Monetary rounding standard:
 * Uses half-up 2-decimal precision with Number.EPSILON to avoid floating-point representation drift:
 *   round2(n) = Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100
 *
 * Tax base & VAT standard:
 * VAT is calculated directly on Subtotal (non-compounded on top of service charge):
 *   serviceCharge = round2(subtotal * serviceRate)
 * 
 * When taxMode === 'inclusive' (Price Includes VAT):
 *   vat = round2(subtotal - (subtotal / (1 + taxRate)))
 *   basePayable = round2(subtotal + serviceCharge)   // VAT is NOT added a second time
 * 
 * When taxMode === 'exclusive' (Add at Checkout):
 *   vat = round2(subtotal * taxRate)
 *   basePayable = round2(subtotal + serviceCharge + vat)
 * 
 * Grand Total:
 *   grandTotal = round2(basePayable + tip)
 */

export const formatOrderRef = (id) => '#ORD-' + String(id || '').slice(-4).toUpperCase();

/**
 * Rounds a number to two decimal places using standard half-up rounding with Number.EPSILON.
 * @param {number|string} value
 * @returns {number}
 */
export function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Normalizes percentage rates.
 * Supports both whole percentages (e.g. 5, 15, 26) and decimal fractions (e.g. 0.05, 0.15, 0.26).
 * Negative or non-finite rates return 0.
 * @param {number|string|null|undefined} rate
 * @returns {number} Decimal rate (e.g. 0.15)
 */
export function normalizeRate(rate) {
  if (rate === null || rate === undefined || rate === '') return 0;
  const num = Number(rate);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num > 1 ? num / 100 : num;
}

/**
 * Normalizes item unit price across supported legacy formats:
 * Checks: price, unit_price, item_price, unitPrice, item.price, menu_item.price.
 * Clamps negative or non-finite values to 0.
 * @param {Object} item
 * @returns {number}
 */
export function normalizeItemPrice(item) {
  if (!item || typeof item !== 'object') return 0;
  const rawPrice =
    item.price ??
    item.unit_price ??
    item.item_price ??
    item.unitPrice ??
    item.item?.price ??
    item.menu_item?.price ??
    0;
  const num = Number(rawPrice);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

/**
 * Normalizes item quantity across supported legacy formats:
 * Checks: quantity, qty.
 * Explicitly handles 0 quantity, returning 0.
 * Clamps negative or non-finite quantities to 0.
 * If quantity is omitted/undefined, defaults to 1.
 * @param {Object} item
 * @returns {number}
 */
export function normalizeItemQuantity(item) {
  if (!item || typeof item !== 'object') return 0;
  const rawQty = item.quantity !== undefined ? item.quantity : item.qty;
  if (rawQty === undefined || rawQty === null || rawQty === '') return 1;
  const num = Number(rawQty);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
}

/**
 * Resolves restaurant service charge enablement from supported schema keys.
 * @param {Object} restaurant
 * @returns {boolean}
 */
export function resolveServiceChargeEnabled(restaurant) {
  if (!restaurant || typeof restaurant !== 'object') return false;
  return Boolean(
    restaurant.enable_service_charge ??
    restaurant.service_charge_enabled ??
    restaurant.enable_service ??
    restaurant.settings?.service_charge_enabled ??
    restaurant.dna_config?.service_charge_enabled ??
    false
  );
}

/**
 * Resolves restaurant tax enablement from supported schema keys.
 * @param {Object} restaurant
 * @returns {boolean}
 */
export function resolveTaxEnabled(restaurant) {
  if (!restaurant || typeof restaurant !== 'object') return true;
  if (restaurant.enable_tax !== undefined) return Boolean(restaurant.enable_tax);
  if (restaurant.settings?.enable_tax !== undefined) return Boolean(restaurant.settings.enable_tax);
  return true;
}

/**
 * Resolves restaurant tax rate from supported schema keys without silent defaults.
 * @param {Object} restaurant
 * @returns {number} Decimal rate
 */
export function resolveTaxRate(restaurant) {
  if (!restaurant || typeof restaurant !== 'object') return 0;
  const raw = restaurant.tax_rate ?? restaurant.vat_percentage ?? restaurant.settings?.tax_rate;
  return normalizeRate(raw);
}

/**
 * Resolves restaurant service charge rate from supported schema keys without silent defaults.
 * @param {Object} restaurant
 * @returns {number} Decimal rate
 */
export function resolveServiceRate(restaurant) {
  if (!restaurant || typeof restaurant !== 'object') return 0;
  const raw = restaurant.service_charge_rate ?? restaurant.service_charge ?? restaurant.settings?.service_charge_rate;
  return normalizeRate(raw);
}

/**
 * Resolves tax mode ('inclusive' | 'exclusive') from restaurant settings or explicit override.
 * Supports legacy and UI representations: 'inclusive', 'Price Includes VAT', 'exclusive', 'Add at Checkout'.
 * Defaults to 'inclusive'.
 * @param {Object} [restaurant]
 * @param {string} [taxModeOverride]
 * @returns {'inclusive'|'exclusive'}
 */
export function resolveTaxMode(restaurant, taxModeOverride) {
  if (taxModeOverride !== undefined && taxModeOverride !== null && taxModeOverride !== '') {
    const override = String(taxModeOverride).trim().toLowerCase();
    if (override === 'exclusive' || override === 'add_at_checkout' || override === 'add at checkout') {
      return 'exclusive';
    }
    return 'inclusive';
  }
  const rawMode =
    restaurant?.tax_mode ??
    restaurant?.vat_mode ??
    restaurant?.settings?.tax_mode ??
    restaurant?.dna_config?.tax_mode ??
    'inclusive';
  const mode = String(rawMode).trim().toLowerCase();
  if (mode === 'exclusive' || mode === 'add_at_checkout' || mode === 'add at checkout') {
    return 'exclusive';
  }
  return 'inclusive';
}

/**
 * Pure calculation function for single orders or item sets.
 * Does NOT silently substitute arbitrary tax or service rates.
 * Direct VAT on subtotal (or subtotal + serviceCharge when taxOnServiceCharge is enabled in exclusive mode).
 * 
 * @param {Object} params
 * @param {Array} [params.items=[]] - Line items in any supported format
 * @param {number|string} [params.serviceChargeRate] - Optional rate override (e.g. 0.05 or 5)
 * @param {number|string} [params.taxRate] - Optional tax rate override (e.g. 0.15 or 15)
 * @param {number|string} [params.tipAmount=0] - Tip amount
 * @param {boolean} [params.isServiceEnabled] - Optional toggle for service charge
 * @param {boolean} [params.isTaxEnabled] - Optional toggle for tax
 * @param {string} [params.taxMode] - Optional tax mode override ('inclusive' | 'exclusive')
 * @param {boolean} [params.taxOnServiceCharge] - Optional toggle to calculate tax on (subtotal + serviceCharge)
 * @param {Object} [params.restaurant] - Optional restaurant settings object
 * @returns {Object} { subtotal, serviceCharge, taxableBase, vat, tip, basePayable, grandTotal, taxRate, serviceRate, serviceChargeRate, isTaxEnabled, isServiceEnabled, taxMode, taxOnServiceCharge }
 */
export function calculateOrderTotals({
  items = [],
  serviceChargeRate,
  taxRate,
  tipAmount = 0,
  isServiceEnabled,
  isTaxEnabled,
  taxMode,
  taxOnServiceCharge: taxOnServiceChargeParam,
  restaurant = null
} = {}) {
  // 1. Calculate Subtotal from normalized line items
  const validItems = Array.isArray(items) ? items : [];
  const rawSubtotal = validItems.reduce((acc, item) => {
    const price = normalizeItemPrice(item);
    const qty = normalizeItemQuantity(item);
    return acc + (price * qty);
  }, 0);
  const subtotal = round2(rawSubtotal);

  // 2. Resolve Service Charge (calculated directly on subtotal)
  const serviceActive = isServiceEnabled !== undefined
    ? Boolean(isServiceEnabled)
    : (restaurant ? resolveServiceChargeEnabled(restaurant) : (serviceChargeRate !== undefined && serviceChargeRate !== null));

  const effectiveServiceRate = serviceChargeRate !== undefined && serviceChargeRate !== null
    ? normalizeRate(serviceChargeRate)
    : (restaurant ? resolveServiceRate(restaurant) : 0);

  const serviceCharge = serviceActive ? round2(subtotal * effectiveServiceRate) : 0;

  // 3. Resolve Tax Mode and VAT
  const resolvedTaxMode = resolveTaxMode(restaurant, taxMode);
  const isInclusive = resolvedTaxMode === 'inclusive';

  const taxActive = isTaxEnabled !== undefined
    ? Boolean(isTaxEnabled)
    : (restaurant ? resolveTaxEnabled(restaurant) : (taxRate !== undefined && taxRate !== null));

  const effectiveTaxRate = taxRate !== undefined && taxRate !== null
    ? normalizeRate(taxRate)
    : (restaurant ? resolveTaxRate(restaurant) : 0);

  const rawTaxOnService = taxOnServiceChargeParam !== undefined && taxOnServiceChargeParam !== null
    ? taxOnServiceChargeParam
    : (restaurant?.tax_on_service_charge ??
       restaurant?.settings?.tax_on_service_charge ??
       restaurant?.dna_config?.tax_on_service_charge ??
       false);
  const taxOnServiceCharge = rawTaxOnService === true || rawTaxOnService === 'true';

  let vat = 0;
  let basePayable = 0;
  let taxableBase = subtotal;

  if (taxActive && effectiveTaxRate > 0) {
    if (isInclusive) {
      // VAT is already included in item prices
      vat = round2(subtotal - (subtotal / (1 + effectiveTaxRate)));
      basePayable = round2(subtotal + serviceCharge);
    } else {
      // VAT is added on checkout
      taxableBase = taxOnServiceCharge ? round2(subtotal + serviceCharge) : subtotal;
      vat = round2(taxableBase * effectiveTaxRate);
      basePayable = round2(subtotal + serviceCharge + vat);
    }
  } else {
    vat = 0;
    basePayable = round2(subtotal + serviceCharge);
  }

  // 4. Clean Tip
  const rawTip = Number(tipAmount);
  const tip = Number.isFinite(rawTip) && rawTip > 0 ? round2(rawTip) : 0;

  // 5. Grand Total (Amount due including tip)
  const grandTotal = round2(basePayable + tip);

  return {
    subtotal,
    serviceCharge,
    taxableBase,
    vat,
    tip,
    basePayable,
    grandTotal,
    taxRate: effectiveTaxRate,
    serviceRate: effectiveServiceRate,
    serviceChargeRate: effectiveServiceRate,
    isTaxEnabled: taxActive,
    isServiceEnabled: serviceActive,
    taxMode: resolvedTaxMode,
    taxOnServiceCharge
  };
}

/**
 * Aggregates multiple order rounds for a single table.
 * Filters out cancelled and void orders.
 * Prevents tip double-counting across multi-round sessions.
 * 
 * @param {Object} params
 * @param {Array} [params.orders=[]] - List of order objects
 * @param {number|string} [params.serviceChargeRate]
 * @param {number|string} [params.taxRate]
 * @param {number|string} [params.tipAmount] - Explicit override tip (e.g. from session/payment)
 * @param {boolean} [params.isServiceEnabled]
 * @param {boolean} [params.isTaxEnabled]
 * @param {string} [params.taxMode] - Optional tax mode override ('inclusive' | 'exclusive')
 * @param {boolean} [params.taxOnServiceCharge]
 * @param {Object} [params.restaurant]
 * @returns {Object} Consolidated totals
 */
export function calculateBatchTotals({
  orders = [],
  serviceChargeRate,
  taxRate,
  tipAmount,
  isServiceEnabled,
  isTaxEnabled,
  taxMode,
  taxOnServiceCharge,
  restaurant = null
} = {}) {
  const uniqueMap = new Map();
  (orders || []).forEach((o) => {
    if (o && o.id) {
      uniqueMap.set(o.id, o);
    } else if (o) {
      uniqueMap.set(Symbol(), o);
    }
  });
  const deduplicatedOrders = Array.from(uniqueMap.values());

  const validOrders = deduplicatedOrders.filter(o => 
    o && 
    o.status !== 'cancelled' && 
    o.status !== 'void' &&
    o.rawStatus !== 'cancelled' &&
    o.rawStatus !== 'void'
  );

  const allItems = validOrders.flatMap(o => {
    if (Array.isArray(o.items)) return o.items;
    if (typeof o.items === 'string') {
      try {
        const parsed = JSON.parse(o.items);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // Tip handling: If an explicit tipAmount is passed, use that;
  // otherwise, sum tips recorded across the valid orders.
  let resolvedTip = 0;
  if (tipAmount !== undefined && tipAmount !== null) {
    resolvedTip = Number(tipAmount);
  } else {
    resolvedTip = validOrders.reduce((sum, o) => {
      const t = Number(o.tip_amount ?? o.tip ?? 0);
      return sum + (Number.isFinite(t) && t > 0 ? t : 0);
    }, 0);
  }

  // If items exist, calculate directly from combined line items
  if (allItems.length > 0) {
    return calculateOrderTotals({
      items: allItems,
      serviceChargeRate,
      taxRate,
      tipAmount: resolvedTip,
      isServiceEnabled,
      isTaxEnabled,
      taxMode,
      taxOnServiceCharge,
      restaurant
    });
  }

  // Fallback if orders have no embedded items: aggregate directly from stored orders
  const subtotal = round2(validOrders.reduce((sum, o) => sum + Number(o.subtotal || 0), 0));
  const serviceActive = isServiceEnabled !== undefined
    ? Boolean(isServiceEnabled)
    : (restaurant ? resolveServiceChargeEnabled(restaurant) : (serviceChargeRate !== undefined && serviceChargeRate !== null));
  const effServiceRate = serviceChargeRate !== undefined && serviceChargeRate !== null
    ? normalizeRate(serviceChargeRate)
    : (restaurant ? resolveServiceRate(restaurant) : 0);
  const storedService = round2(validOrders.reduce((sum, o) => sum + Number(o.service_charge || o.serviceCharge || 0), 0));
  const serviceCharge = serviceActive ? (effServiceRate > 0 ? round2(subtotal * effServiceRate) : storedService) : 0;

  const resolvedTaxMode = resolveTaxMode(restaurant, taxMode);
  const isInclusive = resolvedTaxMode === 'inclusive';
  const taxActive = isTaxEnabled !== undefined
    ? Boolean(isTaxEnabled)
    : (restaurant ? resolveTaxEnabled(restaurant) : (taxRate !== undefined && taxRate !== null));
  const effTaxRate = taxRate !== undefined && taxRate !== null
    ? normalizeRate(taxRate)
    : (restaurant ? resolveTaxRate(restaurant) : 0);
  const storedTax = round2(validOrders.reduce((sum, o) => sum + Number(o.tax_amount || o.tax || 0), 0));

  const rawTaxOnService = taxOnServiceCharge !== undefined && taxOnServiceCharge !== null
    ? taxOnServiceCharge
    : (restaurant?.tax_on_service_charge ??
       restaurant?.settings?.tax_on_service_charge ??
       restaurant?.dna_config?.tax_on_service_charge ??
       false);
  const isTaxOnService = rawTaxOnService === true || rawTaxOnService === 'true';

  let vat = 0;
  let basePayable = 0;
  let taxableBase = subtotal;

  if (taxActive && effTaxRate > 0) {
    if (isInclusive) {
      vat = round2(subtotal - (subtotal / (1 + effTaxRate)));
      basePayable = round2(subtotal + serviceCharge);
    } else {
      taxableBase = isTaxOnService ? round2(subtotal + serviceCharge) : subtotal;
      vat = round2(taxableBase * effTaxRate);
      basePayable = round2(subtotal + serviceCharge + vat);
    }
  } else {
    vat = storedTax;
    basePayable = isInclusive ? round2(subtotal + serviceCharge) : round2(subtotal + serviceCharge + vat);
  }

  const tip = round2(Math.max(0, resolvedTip));
  const grandTotal = round2(basePayable + tip);

  return {
    subtotal,
    serviceCharge,
    taxableBase,
    vat,
    tip,
    basePayable,
    grandTotal,
    taxRate: effTaxRate,
    serviceRate: effServiceRate,
    serviceChargeRate: effServiceRate,
    isTaxEnabled: taxActive,
    isServiceEnabled: serviceActive,
    taxMode: resolvedTaxMode,
    taxOnServiceCharge: isTaxOnService
  };
}

/**
 * Convenience helper to extract normalized rates, enablement toggles, and tax mode from a restaurant object.
 * @param {Object} restaurant
 * @returns {{ serviceEnabled: boolean, taxEnabled: boolean, serviceRate: number, taxRate: number, taxMode: 'inclusive'|'exclusive', taxOnServiceCharge: boolean }}
 */
export function extractRestaurantRates(restaurant) {
  const rawTaxOnService =
    restaurant?.tax_on_service_charge ??
    restaurant?.settings?.tax_on_service_charge ??
    restaurant?.dna_config?.tax_on_service_charge ??
    false;
  const taxOnServiceCharge = rawTaxOnService === true || rawTaxOnService === 'true';

  return {
    serviceEnabled: resolveServiceChargeEnabled(restaurant),
    taxEnabled: resolveTaxEnabled(restaurant),
    serviceRate: resolveServiceRate(restaurant),
    taxRate: resolveTaxRate(restaurant),
    taxMode: resolveTaxMode(restaurant),
    taxOnServiceCharge
  };
}

