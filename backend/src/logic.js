// Pure F&B business rules. No database here, so they are easy to unit test.
const ORDER_STATUSES = ["PENDING", "PREPARING", "READY", "COLLECTED", "CANCELLED"];
const MAX_QTY_PER_ITEM = 20;
const MIN_PICKUP_MINUTES = 5;
const MAX_PICKUP_MINUTES = 240;

class OrderError extends Error {
  constructor(code, message, httpStatus = 400) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function validateOrderInput(body) {
  if (!body || typeof body !== "object") {
    throw new OrderError("INVALID_BODY", "Request body must be a JSON object");
  }
  const { customerName, pickupInMinutes, items } = body;
  if (typeof customerName !== "string" || customerName.trim() === "") {
    throw new OrderError("INVALID_NAME", "customerName is required");
  }
  if (
    !Number.isInteger(pickupInMinutes) ||
    pickupInMinutes < MIN_PICKUP_MINUTES ||
    pickupInMinutes > MAX_PICKUP_MINUTES
  ) {
    throw new OrderError(
      "INVALID_PICKUP",
      `pickupInMinutes must be a whole number from ${MIN_PICKUP_MINUTES} to ${MAX_PICKUP_MINUTES}`
    );
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderError("NO_ITEMS", "Order must contain at least one item");
  }
  for (const item of items) {
    if (!item || !Number.isInteger(item.menuItemId) || item.menuItemId <= 0) {
      throw new OrderError("INVALID_ITEM", "Each item needs a valid menuItemId");
    }
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > MAX_QTY_PER_ITEM) {
      throw new OrderError("INVALID_QTY", `qty must be a whole number from 1 to ${MAX_QTY_PER_ITEM}`);
    }
  }
  return { customerName: customerName.trim(), pickupInMinutes, items };
}

// Adds up quantities when the same item appears twice in one order.
function combineItems(items) {
  const qtyById = new Map();
  for (const { menuItemId, qty } of items) {
    qtyById.set(menuItemId, (qtyById.get(menuItemId) || 0) + qty);
  }
  return qtyById;
}

function checkAvailability(menuItem, qty, menuItemId) {
  if (!menuItem) {
    throw new OrderError("ITEM_NOT_FOUND", `Menu item ${menuItemId} does not exist`, 404);
  }
  if (!menuItem.available || menuItem.stock <= 0) {
    throw new OrderError("SOLD_OUT", `${menuItem.name} is sold out`, 409);
  }
  if (menuItem.stock < qty) {
    throw new OrderError("SOLD_OUT", `Only ${menuItem.stock} ${menuItem.name} left`, 409);
  }
}

// Money is kept in sen (cents) to avoid rounding errors.
function calculateTotal(lines) {
  return lines.reduce((sum, line) => sum + line.priceCents * line.qty, 0);
}

function formatRM(cents) {
  return `RM ${(cents / 100).toFixed(2)}`;
}

function validateStatus(status) {
  if (!ORDER_STATUSES.includes(status)) {
    throw new OrderError("INVALID_STATUS", `status must be one of ${ORDER_STATUSES.join(", ")}`);
  }
  return status;
}

function validateAvailabilityUpdate(body) {
  if (!body || typeof body.available !== "boolean") {
    throw new OrderError("INVALID_AVAILABILITY", "available must be true or false");
  }
  if (body.stock !== undefined && body.stock !== null) {
    if (!Number.isInteger(body.stock) || body.stock < 0) {
      throw new OrderError("INVALID_STOCK", "stock must be a whole number, 0 or more");
    }
  }
  return { available: body.available, stock: body.stock ?? null };
}

module.exports = {
  ORDER_STATUSES,
  MAX_QTY_PER_ITEM,
  OrderError,
  validateOrderInput,
  combineItems,
  checkAvailability,
  calculateTotal,
  formatRM,
  validateStatus,
  validateAvailabilityUpdate,
};
