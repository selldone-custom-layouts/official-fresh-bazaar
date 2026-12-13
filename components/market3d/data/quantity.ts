/** Constraints for the market steppers. The storefront validates the final request and bill. */
interface Stock {
  quantity?: number | null;
}

interface Product extends Stock {
  unit?: string;
  limit_min?: number;
  limit_max?: number;
  unit_float?: boolean;
}

export function quantityLimits(product: Product, variant?: Stock | null) {
  const fractional = !!product.unit_float;
  const stock = variant ? variant.quantity : product.quantity;
  const floor = fractional ? 0.001 : 1;
  const min = Math.max(floor, Number(product.limit_min) || 0);
  const cap = Number(product.limit_max) > 0 ? Number(product.limit_max) : Infinity;
  const max = Math.min(cap, stock == null ? Infinity : Math.max(0, Number(stock)));
  const step = fractional && /^(kg|lb|کیلوگرم|کیلو)$/i.test(product.unit?.trim() || "") ? 0.25 : 1;
  // Keep the last tap at a useful portion. A smaller amount can still be typed.
  const stepMin = fractional && !(Number(product.limit_min) > 0) ? Math.min(max, step) : min;
  const valid = (count: number) => Number.isFinite(count) && count >= min && count <= max &&
    (fractional ? Number(count.toFixed(3)) === count : Number.isInteger(count));
  const clamp = (n: number) => Math.min(max, Math.max(min, fractional ? Number(n.toFixed(3)) : Math.round(n)));
  const move = (count: number, direction: 1 | -1) => {
    const next = clamp(Number(count) + direction * step);
    return direction === -1 ? Math.max(Math.min(count, stepMin), next) : next;
  };
  return { min, stepMin, max, fractional, valid, move, initial: clamp(1) };
}
