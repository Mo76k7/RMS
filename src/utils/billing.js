/**
 * ZOM Tech RMS — Hardened Pure Financial Calculation Engine
 * 
 * Monetary rounding standard:
 * Uses half-up 2-decimal precision with Number.EPSILON to avoid floating-point representation drift:
 *   round2(n) = Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100
 *
 * Tax base standard:
 * Exclusive VAT applied to compounded taxable base:
 *   taxableBase = Subtotal + Service Charge
 *   VAT = round2(taxableBase * taxRateDecimal)
 */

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
 * Pure calculation function for single orders or item sets.
 * Does NOT silently substitute arbitrary tax or service rates.
 * 
 * @param {Object} params
 * @param {Array} [params.items=[]] - Line items in any supported format
 * @param {number|string} [params.serviceChargeRate] - Optional rate override (e.g. 0.05 or 5)
 * @param {number|string} [params.taxRate] - Optional tax rate override (e.g. 0.15 or 15)
 * @param {number|string} [params.tipAmount=0] - Tip amount
 * @param {boolean} [params.isServiceEnabled] - Optional toggle for service charge
 * @param {boolean} [params.isTaxEnabled] - Optional toggle for tax
 * @param {Object} [params.restaurant] - Optional restaurant settings object
 * @returns {Object} { subtotal, serviceCharge, taxableBase, vat, tip, basePayable, grandTotal }
 */
export function calculateOrderTotals({
  items = [],
  serviceChargeRate,
  taxRate,
  tipAmount = 0,
  isServiceEnabled,
  isTaxEnabled,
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

  // 2. Resolve Service Charge
  const serviceActive = isServiceEnabled !== undefined
    ? Boolean(isServiceEnabled)
    : (restaurant ? resolveServiceChargeEnabled(restaurant) : (serviceChargeRate !== undefined && serviceChargeRate !== null));

  const effectiveServiceRate = serviceChargeRate !== undefined && serviceChargeRate !== null
    ? normalizeRate(serviceChargeRate)
    : (restaurant ? resolveServiceRate(restaurant) : 0);

  const serviceCharge = serviceActive ? round2(subtotal * effectiveServiceRate) : 0;

  // 3. Taxable Base (Subtotal + Service Charge)
  const taxableBase = round2(subtotal + serviceCharge);

  // 4. Resolve VAT
  const taxActive = isTaxEnabled !== undefined
    ? Boolean(isTaxEnabled)
    : (restaurant ? resolveTaxEnabled(restaurant) : (taxRate !== undefined && taxRate !== null));

  const effectiveTaxRate = taxRate !== undefined && taxRate !== null
    ? normalizeRate(taxRate)
    : (restaurant ? resolveTaxRate(restaurant) : 0);

  const vat = taxActive ? round2(taxableBase * effectiveTaxRate) : 0;

  // 5. Clean Tip
  const rawTip = Number(tipAmount);
  const tip = Number.isFinite(rawTip) && rawTip > 0 ? round2(rawTip) : 0;

  // 6. Base Payable (Amount due before tip)
  const basePayable = round2(subtotal + serviceCharge + vat);

  // 7. Grand Total (Amount due including tip)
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
    isServiceEnabled: serviceActive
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
  restaurant = null
} = {}) {
  const validOrders = (Array.isArray(orders) ? orders : []).filter(o => 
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

  // If items exist, calculate from items
  if (allItems.length > 0) {
    return calculateOrderTotals({
      items: allItems,
      serviceChargeRate,
      taxRate,
      tipAmount: resolvedTip,
      isServiceEnabled,
      isTaxEnabled,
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

  const taxableBase = round2(subtotal + serviceCharge);
  const taxActive = isTaxEnabled !== undefined
    ? Boolean(isTaxEnabled)
    : (restaurant ? resolveTaxEnabled(restaurant) : (taxRate !== undefined && taxRate !== null));
  const effTaxRate = taxRate !== undefined && taxRate !== null
    ? normalizeRate(taxRate)
    : (restaurant ? resolveTaxRate(restaurant) : 0);
  const storedTax = round2(validOrders.reduce((sum, o) => sum + Number(o.tax_amount || o.tax || 0), 0));
  const vat = taxActive ? (effTaxRate > 0 ? round2(taxableBase * effTaxRate) : storedTax) : 0;

  const tip = round2(Math.max(0, resolvedTip));
  const basePayable = round2(subtotal + serviceCharge + vat);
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
    isServiceEnabled: serviceActive
  };
}
