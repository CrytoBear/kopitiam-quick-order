// End-to-end check against the LIVE API + database.
// Run inside the api container:  docker compose exec -T api node scripts/e2e.js
const BASE = process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

let failed = false;
function check(condition, message) {
  console.log(`${condition ? "PASS" : "FAIL"}  ${message}`);
  if (!condition) failed = true;
}

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  console.log(`  ${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  return { status: res.status, data };
}

async function main() {
  console.log(`== E2E against ${BASE} ==`);

  const health = await call("GET", "/health");
  check(health.status === 200 && health.data.db === "up", "/health is 200 and database is up");

  const menu = await call("GET", "/menu");
  check(menu.status === 200 && menu.data.length > 0, "menu loads from database");
  const tehTarik = menu.data.find((m) => m.name === "Teh Tarik");
  const nasiLemak = menu.data.find((m) => m.name === "Nasi Lemak Biasa");

  console.log("\n-- Order flow --");
  await call("PUT", `/menu/${tehTarik.id}/availability`, { available: true, stock: 50 });
  const order = await call("POST", "/orders", {
    customerName: "E2E Test",
    pickupInMinutes: 15,
    items: [{ menuItemId: tehTarik.id, qty: 2 }],
  });
  check(order.status === 201, "order accepted (201)");
  check(order.data.totalCents === tehTarik.priceCents * 2, "order total = price x qty");
  const status = await call("PUT", `/orders/${order.data.id}/status`, { status: "READY" });
  check(status.status === 200 && status.data.status === "READY", "order status updated to READY");

  console.log("\n-- Invalid input --");
  const badQty = await call("POST", "/orders", {
    customerName: "E2E Test",
    pickupInMinutes: 15,
    items: [{ menuItemId: tehTarik.id, qty: 0 }],
  });
  check(badQty.status === 400 && badQty.data.error === "INVALID_QTY", "qty 0 rejected with 400 INVALID_QTY");

  console.log("\n-- Sold-out race: two orders for the LAST nasi lemak --");
  await call("PUT", `/menu/${nasiLemak.id}/availability`, { available: true, stock: 1 });
  const orderFor = (name) => ({ customerName: name, pickupInMinutes: 10, items: [{ menuItemId: nasiLemak.id, qty: 1 }] });
  const [a, b] = await Promise.all([call("POST", "/orders", orderFor("Customer A")), call("POST", "/orders", orderFor("Customer B"))]);
  const codes = [a.status, b.status].sort();
  check(codes[0] === 201 && codes[1] === 409, `one order accepted (201), the other rejected (409) -> got ${codes.join(", ")}`);
  const after = await call("GET", "/menu");
  const stockAfter = after.data.find((m) => m.id === nasiLemak.id).stock;
  check(stockAfter === 0, `nasi lemak stock is 0, not negative -> got ${stockAfter}`);

  // Put stock back so the demo menu is usable again.
  await call("PUT", `/menu/${nasiLemak.id}/availability`, { available: true, stock: 20 });

  console.log(failed ? "\nE2E RESULT: FAILED" : "\nE2E RESULT: ALL PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(`E2E crashed: ${err.message}`);
  process.exit(1);
});
