const express = require("express");
const {
  OrderError,
  validateOrderInput,
  combineItems,
  checkAvailability,
  calculateTotal,
  formatRM,
  validateStatus,
  validateAvailabilityUpdate,
} = require("./logic");

const MENU_COLUMNS = "id, name, price_cents, stock, available";
const ORDER_COLUMNS = "id, customer_name, pickup_time, status, total_cents, created_at";

function toMenuDto(row) {
  return {
    id: row.id,
    name: row.name,
    priceCents: row.price_cents,
    price: formatRM(row.price_cents),
    stock: row.stock,
    available: row.available,
    soldOut: !row.available || row.stock <= 0,
  };
}

function toOrderDto(row) {
  return {
    id: row.id,
    customerName: row.customer_name,
    pickupTime: row.pickup_time,
    status: row.status,
    totalCents: row.total_cents,
    total: formatRM(row.total_cents),
    createdAt: row.created_at,
  };
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new OrderError("INVALID_ID", "id must be a positive whole number");
  return id;
}

function createApp(pool) {
  const app = express();
  app.use(express.json());

  app.get("/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", db: "up" });
    } catch (err) {
      console.error(`[health] database check failed: ${err.message}`);
      res.status(503).json({ status: "error", db: "down", message: err.message });
    }
  });

  app.get("/menu", async (_req, res, next) => {
    try {
      const { rows } = await pool.query(`SELECT ${MENU_COLUMNS} FROM menu_items ORDER BY id`);
      res.json(rows.map(toMenuDto));
    } catch (err) {
      next(err);
    }
  });

  // Staff toggles availability, e.g. nasi lemak sold out at 10:30 AM.
  app.put("/menu/:id/availability", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const { available, stock } = validateAvailabilityUpdate(req.body);
      const { rows } = await pool.query(
        `UPDATE menu_items SET available = $2, stock = COALESCE($3::int, stock) WHERE id = $1 RETURNING ${MENU_COLUMNS}`,
        [id, available, stock]
      );
      if (rows.length === 0) throw new OrderError("ITEM_NOT_FOUND", `Menu item ${id} does not exist`, 404);
      console.log(`[menu] item ${id} (${rows[0].name}) available=${rows[0].available} stock=${rows[0].stock}`);
      res.json(toMenuDto(rows[0]));
    } catch (err) {
      next(err);
    }
  });

  app.post("/orders", async (req, res, next) => {
    let client;
    try {
      const input = validateOrderInput(req.body);
      const qtyById = combineItems(input.items);
      const ids = [...qtyById.keys()].sort((a, b) => a - b);

      client = await pool.connect();
      await client.query("BEGIN");
      // FOR UPDATE locks these rows, so two orders for the last portion are handled one at a time.
      const { rows } = await client.query(
        `SELECT ${MENU_COLUMNS} FROM menu_items WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
        [ids]
      );
      const byId = new Map(rows.map((row) => [row.id, row]));

      const lines = ids.map((id) => {
        const item = byId.get(id);
        const qty = qtyById.get(id);
        checkAvailability(item, qty, id);
        return { menuItemId: id, name: item.name, priceCents: item.price_cents, qty };
      });
      const totalCents = calculateTotal(lines);

      for (const line of lines) {
        await client.query("UPDATE menu_items SET stock = stock - $2 WHERE id = $1", [line.menuItemId, line.qty]);
      }
      const {
        rows: [order],
      } = await client.query(
        `INSERT INTO orders (customer_name, pickup_time, status, total_cents)
         VALUES ($1, NOW() + make_interval(mins => $2::int), 'PENDING', $3)
         RETURNING ${ORDER_COLUMNS}`,
        [input.customerName, input.pickupInMinutes, totalCents]
      );
      for (const line of lines) {
        await client.query(
          "INSERT INTO order_items (order_id, menu_item_id, qty, price_cents) VALUES ($1, $2, $3, $4)",
          [order.id, line.menuItemId, line.qty, line.priceCents]
        );
      }
      await client.query("COMMIT");

      const summary = lines.map((l) => `${l.qty}x ${l.name}`).join(", ");
      console.log(`[order] ACCEPTED #${order.id} for ${order.customer_name}: ${summary} = ${formatRM(totalCents)}`);
      res.status(201).json({ ...toOrderDto(order), items: lines });
    } catch (err) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (err instanceof OrderError) console.warn(`[order] REJECTED ${err.code}: ${err.message}`);
      next(err);
    } finally {
      if (client) client.release();
    }
  });

  app.get("/orders", async (_req, res, next) => {
    try {
      const { rows } = await pool.query(`SELECT ${ORDER_COLUMNS} FROM orders ORDER BY id DESC LIMIT 50`);
      res.json(rows.map(toOrderDto));
    } catch (err) {
      next(err);
    }
  });

  app.get("/orders/:id", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const { rows } = await pool.query(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1`, [id]);
      if (rows.length === 0) throw new OrderError("ORDER_NOT_FOUND", `Order ${id} does not exist`, 404);
      const { rows: items } = await pool.query(
        `SELECT oi.menu_item_id, m.name, oi.qty, oi.price_cents
         FROM order_items oi JOIN menu_items m ON m.id = oi.menu_item_id
         WHERE oi.order_id = $1 ORDER BY oi.id`,
        [id]
      );
      res.json({
        ...toOrderDto(rows[0]),
        items: items.map((i) => ({ menuItemId: i.menu_item_id, name: i.name, qty: i.qty, priceCents: i.price_cents })),
      });
    } catch (err) {
      next(err);
    }
  });

  app.put("/orders/:id/status", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const status = validateStatus(req.body && req.body.status);
      const { rows } = await pool.query(`UPDATE orders SET status = $2 WHERE id = $1 RETURNING ${ORDER_COLUMNS}`, [
        id,
        status,
      ]);
      if (rows.length === 0) throw new OrderError("ORDER_NOT_FOUND", `Order ${id} does not exist`, 404);
      console.log(`[order] #${id} status -> ${status}`);
      res.json(toOrderDto(rows[0]));
    } catch (err) {
      next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof OrderError) {
      return res.status(err.httpStatus).json({ error: err.code, message: err.message });
    }
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "INVALID_JSON", message: "Request body is not valid JSON" });
    }
    console.error(`[error] ${err.message}`);
    return res.status(500).json({ error: "INTERNAL", message: "Something went wrong, please try again" });
  });

  return app;
}

module.exports = { createApp };
