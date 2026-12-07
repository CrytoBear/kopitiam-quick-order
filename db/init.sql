-- Runs ONLY the first time the database volume is created.
CREATE TABLE IF NOT EXISTS menu_items (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),  -- database refuses negative stock
  available   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
  id            SERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  pickup_time   TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING', 'PREPARING', 'READY', 'COLLECTED', 'CANCELLED')),
  total_cents   INTEGER NOT NULL CHECK (total_cents >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id           SERIAL PRIMARY KEY,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  qty          INTEGER NOT NULL CHECK (qty > 0),
  price_cents  INTEGER NOT NULL
);

INSERT INTO menu_items (name, price_cents, stock) VALUES
  ('Nasi Lemak Biasa', 350, 20),
  ('Nasi Lemak Ayam',  750, 10),
  ('Roti Canai',       150, 30),
  ('Teh Tarik',        250, 50),
  ('Kopi O',           200, 50),
  ('Kuih Lapis',       100, 15)
ON CONFLICT (name) DO NOTHING;
