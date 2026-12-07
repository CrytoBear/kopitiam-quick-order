const test = require("node:test");
const assert = require("node:assert/strict");
const {
  OrderError,
  calculateTotal,
  checkAvailability,
  combineItems,
  validateOrderInput,
  validateStatus,
  validateAvailabilityUpdate,
} = require("../src/logic");

const validOrder = () => ({ customerName: "Aisyah", pickupInMinutes: 15, items: [{ menuItemId: 1, qty: 2 }] });
const isCode = (code) => (err) => err instanceof OrderError && err.code === code;

test("order total: price x qty added up in sen", () => {
  const lines = [
    { priceCents: 350, qty: 2 }, // 2 x Nasi Lemak RM3.50
    { priceCents: 250, qty: 1 }, // 1 x Teh Tarik RM2.50
  ];
  assert.equal(calculateTotal(lines), 950);
});

test("order total: empty order is 0", () => {
  assert.equal(calculateTotal([]), 0);
});

test("sold-out: rejects item with stock 0 (409)", () => {
  const nasiLemak = { id: 1, name: "Nasi Lemak", stock: 0, available: true };
  assert.throws(() => checkAvailability(nasiLemak, 1, 1), (err) => isCode("SOLD_OUT")(err) && err.httpStatus === 409);
});

test("sold-out: rejects item that staff marked unavailable", () => {
  const nasiLemak = { id: 1, name: "Nasi Lemak", stock: 10, available: false };
  assert.throws(() => checkAvailability(nasiLemak, 1, 1), isCode("SOLD_OUT"));
});

test("sold-out: rejects qty larger than remaining stock", () => {
  const nasiLemak = { id: 1, name: "Nasi Lemak", stock: 1, available: true };
  assert.throws(() => checkAvailability(nasiLemak, 2, 1), isCode("SOLD_OUT"));
});

test("sold-out: accepts the last portion", () => {
  const nasiLemak = { id: 1, name: "Nasi Lemak", stock: 1, available: true };
  assert.doesNotThrow(() => checkAvailability(nasiLemak, 1, 1));
});

test("unknown menu item gives 404", () => {
  assert.throws(() => checkAvailability(undefined, 1, 99), (err) => isCode("ITEM_NOT_FOUND")(err) && err.httpStatus === 404);
});

test("invalid quantity: 0, negative, decimal, text and too many are rejected", () => {
  for (const qty of [0, -1, 1.5, "2", 21]) {
    const order = validOrder();
    order.items[0].qty = qty;
    assert.throws(() => validateOrderInput(order), isCode("INVALID_QTY"), `qty ${qty} should be rejected`);
  }
});

test("invalid pickup: too soon, too late, missing or text is rejected", () => {
  for (const pickupInMinutes of [0, 2, 241, undefined, "15"]) {
    const order = { ...validOrder(), pickupInMinutes };
    assert.throws(() => validateOrderInput(order), isCode("INVALID_PICKUP"), `pickup ${pickupInMinutes}`);
  }
});

test("missing customer name is rejected", () => {
  assert.throws(() => validateOrderInput({ ...validOrder(), customerName: "  " }), isCode("INVALID_NAME"));
});

test("order with no items is rejected", () => {
  assert.throws(() => validateOrderInput({ ...validOrder(), items: [] }), isCode("NO_ITEMS"));
});

test("valid order is accepted and name is trimmed", () => {
  const result = validateOrderInput({ ...validOrder(), customerName: " Aisyah " });
  assert.equal(result.customerName, "Aisyah");
});

test("same item twice in one order is combined", () => {
  const combined = combineItems([
    { menuItemId: 1, qty: 1 },
    { menuItemId: 1, qty: 2 },
  ]);
  assert.equal(combined.get(1), 3);
});

test("order status must be a known value", () => {
  assert.equal(validateStatus("READY"), "READY");
  assert.throws(() => validateStatus("EATEN"), isCode("INVALID_STATUS"));
});

test("availability update needs true/false and stock 0 or more", () => {
  assert.deepEqual(validateAvailabilityUpdate({ available: false }), { available: false, stock: null });
  assert.throws(() => validateAvailabilityUpdate({ available: "no" }), isCode("INVALID_AVAILABILITY"));
  assert.throws(() => validateAvailabilityUpdate({ available: true, stock: -1 }), isCode("INVALID_STOCK"));
});
