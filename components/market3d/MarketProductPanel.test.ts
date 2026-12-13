import { describe, expect, it, vi } from "vitest";
import Panel from "./MarketProductPanel.vue";
import { quantityLimits } from "./data/quantity";

vi.mock("@selldone/components-vue/mixin/currency/CurrencyMixin.ts", () => ({ default: {} }));
vi.mock("@selldone/components-vue/mixin/product/ProductMixin.ts", () => ({ default: {} }));
vi.mock("@selldone/components-vue/mixin/auth/AuthMixin.ts", () => ({ default: {} }));
vi.mock("@selldone/core-js/helper/shop/ShopOptionsHelper", () => ({
  ShopOptionsHelper: { HasGuestCheckout: () => true },
}));
const details = vi.hoisted(() => vi.fn());
vi.mock("./data/marketCatalog", () => ({ loadProductDetails: details }));

// Use the panel's own computed getters and methods without mounting a storefront.
async function panel(options = {}, items: object[] = []) {
  const component = Panel as any;
  const ctx = {
    ...component.data(), ...component.methods,
    $shop: { name: "test-shop" }, product: { id: 8 },
    getBasket: () => ({ items }), USER: () => null, getShop: () => ({}),
    AddToBasket: vi.fn(), $emit: vi.fn(),
  };
  for (const [name, get] of Object.entries(component.computed)) {
    Object.defineProperty(ctx, name, { get: get as () => unknown });
  }
  details.mockResolvedValueOnce({ id: 8, type: "PHYSICAL", quantity: 5, ...options });
  await ctx.fetch();
  return ctx;
}

describe("market basket confirmation", () => {
  it("announces a new item once the basket confirms the request, ignoring repeat clicks", async () => {
    const ctx = await panel();
    ctx.count = 2;
    ctx.add();
    ctx.add();
    expect(ctx.AddToBasket).toHaveBeenCalledTimes(1);
    expect(ctx.AddToBasket.mock.calls[0].slice(0, 4)).toEqual(["test-shop", ctx.full, null, 2]);
    expect(ctx.$emit).not.toHaveBeenCalled();
    ctx.AddToBasket.mock.calls[0][5]({ items: [{ product_id: 8, count: 2 }] });
    await Promise.resolve();
    expect(ctx.busy).toBe(false);
    expect(ctx.$emit).toHaveBeenCalledExactlyOnceWith("added", { product: ctx.full, count: 2, updated: false });
  });

  it("suppresses confirmation when a corrected basket is followed by the backend error", async () => {
    const ctx = await panel();
    ctx.add();
    const [, , , count, fail, success] = ctx.AddToBasket.mock.calls[0];
    // StorefrontMixin returns the basket before reporting an error from the same response.
    success({ items: [{ product_id: 8, count }] });
    fail("Stock changed");
    await Promise.resolve();
    expect(ctx.busy).toBe(false);
    expect(ctx.$emit).not.toHaveBeenCalled();
  });

  it("does not confirm a different count or another variant in the returned basket", async () => {
    const ctx = await panel();
    ctx.count = 2;
    ctx.add();
    ctx.AddToBasket.mock.calls[0][5]({ items: [
      { product_id: 8, count: 1 },
      { product_id: 8, variant_id: 4, count: 2 },
    ] });
    await Promise.resolve();
    expect(ctx.busy).toBe(false);
    expect(ctx.$emit).not.toHaveBeenCalled();
  });

  it("skips unavailable variants and restores only the matching basket line", async () => {
    const variant = { id: 4, quantity: 3 };
    const existing = { product_id: 8, variant_id: 4, count: 2, preferences: { note: "firm" } };
    const ctx = await panel({
      product_variants: [{ id: 2, quantity: 3, enable: false }, { id: 3, quantity: 0 }, variant],
    }, [{ product_id: 8, variant_id: 3, count: 1 }, existing]);
    expect(ctx.variant).toEqual(variant);
    expect(ctx.count).toBe(2);
    ctx.count = 3;
    ctx.add();
    const [, , selected, , , confirm, preferences] = ctx.AddToBasket.mock.calls[0];
    expect(selected).toEqual(variant);
    expect(preferences).toEqual(existing.preferences);
    confirm({ items: [{ ...existing, count: 3 }] });
    await Promise.resolve();
    expect(ctx.$emit).toHaveBeenCalledExactlyOnceWith("added", { product: ctx.full, count: 3, updated: true });
  });

  it.each([0, -1, 1.5, 6, NaN])("blocks invalid item count %s", async count => {
    const ctx = await panel();
    ctx.count = count;
    ctx.add();
    expect(ctx.AddToBasket).not.toHaveBeenCalled();
  });
});

it("allows thousandths for weight and clamps quarter-kilo changes to order limits and stock", () => {
  const product = { unit: "kg", unit_float: true, limit_min: 0.125, limit_max: 2, quantity: 10 };
  const limits = quantityLimits(product, { quantity: 1.4 });
  expect(limits.valid(0.375)).toBe(true);
  expect(limits.valid(0.3751)).toBe(false);
  expect(limits.move(0.2, -1)).toBe(0.125);
  expect(limits.move(1, 1)).toBe(1.25);
  expect(limits.move(1.25, 1)).toBe(1.4);
  expect(quantityLimits(product).valid(2.001)).toBe(false);
});

it("keeps a quarter kilo on the last tap while accepting smaller typed weights", () => {
  const limits = quantityLimits({ unit: "kg", unit_float: true, quantity: 3 });
  expect(limits.move(0.25, -1)).toBe(0.25);
  expect(limits.valid(0.125)).toBe(true);
  expect(limits.move(0.125, -1)).toBe(0.125);
});
