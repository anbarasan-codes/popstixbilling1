const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');

const PORT = process.env.PORT || 8080;
const DB_PATH = path.join(__dirname, 'store.db');

const app = express();
app.use(cors());
app.use(express.json());

// DB init
const db = new Database(DB_PATH);

function run(sql, params = []) {
  const stmt = db.prepare(sql);
  const info = stmt.run(params);
  return Promise.resolve(info);
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = stmt.all(params);
  return Promise.resolve(rows);
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  const row = stmt.get(params);
  return Promise.resolve(row);
}

async function ensureSchema() {
  await run(`CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    price INTEGER NOT NULL,
    category TEXT NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    ts TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    tax INTEGER NOT NULL,
    total INTEGER NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS sale_items (
    sale_id TEXT NOT NULL,
    name TEXT NOT NULL,
    qty INTEGER NOT NULL,
    price INTEGER NOT NULL,
    line INTEGER NOT NULL,
    FOREIGN KEY (sale_id) REFERENCES sales(id)
  )`);
}

async function seedIfEmpty() {
  const row = await get('SELECT COUNT(*) as c FROM items');
  if (row && row.c > 0) return;
  const { randomUUID } = require('crypto');
  const seed = [];
  const push = (name, price, category) => seed.push({ id: randomUUID(), name, price, category });
  ['mango','jackfruit','tender coconut','blueberry','strawberry','pink guava','fruit bonanza','litchi']
    .forEach(n => push(capitalize(n), 40, 'Natural'));
  [['NBC',50],['brownie',50],['biscoff',50],['nuttelle',55],['redvelvet',50],['ferror rocher',65],['cofee almond',50]]
    .forEach(([n,p]) => push(capitalize(n), p, 'Exotic'));
  [['Gulkand',50],['BASUNTHI',50],['KITKAT',50]].forEach(([n,p]) => push(n, p, 'Special'));
  const stmt = db.prepare('INSERT INTO items (id, name, price, category) VALUES (?, ?, ?, ?)');
  const insertMany = db.transaction((rows) => {
    for (const it of rows) stmt.run(it.id, it.name, it.price, it.category);
  });
  insertMany(seed);
}

function capitalize(s) {
  return s.replace(/\b([a-z])(\w*)/g, (m, a, b) => a.toUpperCase() + b);
}

// Routes
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Items CRUD
app.get('/api/items', async (req, res) => {
  try {
    const items = await all('SELECT * FROM items ORDER BY name');
    res.json(items);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/items', async (req, res) => {
  const { id, name, price, category } = req.body || {};
  if (!name || price == null || !category) return res.status(400).json({ error: 'name, price, category required' });
  const useId = id || require('crypto').randomUUID();
  try {
    await run('INSERT INTO items (id, name, price, category) VALUES (?, ?, ?, ?)', [useId, name.trim(), Math.round(price), category]);
    const item = await get('SELECT * FROM items WHERE id = ?', [useId]);
    res.status(201).json(item);
  } catch (e) {
    if ((e && e.message && /UNIQUE/i.test(e.message)) || e.code === 'SQLITE_CONSTRAINT') {
      return res.status(409).json({ error: 'Item name already exists' });
    }
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/items/:id', async (req, res) => {
  const { name, price, category } = req.body || {};
  const id = req.params.id;
  if (!name || price == null || !category) return res.status(400).json({ error: 'name, price, category required' });
  try {
    await run('UPDATE items SET name = ?, price = ?, category = ? WHERE id = ?', [name.trim(), Math.round(price), category, id]);
    const item = await get('SELECT * FROM items WHERE id = ?', [id]);
    res.json(item);
  } catch (e) {
    if ((e && e.message && /UNIQUE/i.test(e.message)) || e.code === 'SQLITE_CONSTRAINT') {
      return res.status(409).json({ error: 'Item name already exists' });
    }
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  const id = req.params.id;
  try {
    await run('DELETE FROM items WHERE id = ?', [id]);
    res.status(204).end();
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Sales
app.post('/api/sales', async (req, res) => {
  const sale = req.body || {};
  if (!Array.isArray(sale.items) || sale.items.length === 0) return res.status(400).json({ error: 'items required' });
  const { randomUUID } = require('crypto');
  const id = randomUUID();
  const ts = new Date().toISOString();
  const subtotal = sale.items.reduce((s, i) => s + (i.price * i.qty), 0);
  const tax = Number(sale.tax || 0);
  const total = subtotal + tax;
  try {
    await run('INSERT INTO sales (id, ts, subtotal, tax, total) VALUES (?, ?, ?, ?, ?)', [id, ts, subtotal, tax, total]);
    const stmt = db.prepare('INSERT INTO sale_items (sale_id, name, qty, price, line) VALUES (?, ?, ?, ?, ?)');
    const insertItems = db.transaction((items) => {
      for (const i of items) {
        const line = i.price * i.qty;
        stmt.run(id, i.name, i.qty, i.price, line);
      }
    });
    insertItems(sale.items);
    const created = await get('SELECT * FROM sales WHERE id = ?', [id]);
    const items = await all('SELECT name, qty, price, line FROM sale_items WHERE sale_id = ?', [id]);
    res.status(201).json({ ...created, items });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/sales', async (req, res) => {
  const date = req.query.date; // YYYY-MM-DD
  try {
    let rows;
    if (date) {
      rows = await all('SELECT * FROM sales WHERE substr(ts,1,10)=? ORDER BY ts DESC', [date]);
    } else {
      rows = await all('SELECT * FROM sales ORDER BY ts DESC LIMIT 100');
    }
    const ids = rows.map(r => r.id);
    const items = await all(`SELECT sale_id, name, qty, price, line FROM sale_items WHERE sale_id IN (${ids.map(()=>'?').join(',') || "''"})`, ids);
    const grouped = Object.fromEntries(rows.map(r => [r.id, { ...r, items: [] }]));
    for (const it of items) { grouped[it.sale_id]?.items.push({ name: it.name, qty: it.qty, price: it.price, line: it.line }); }
    res.json(Object.values(grouped));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// CSV export for a given date
app.get('/api/sales.csv', async (req, res) => {
  const date = req.query.date; // YYYY-MM-DD
  if (!date) return res.status(400).send('date=YYYY-MM-DD is required');
  try {
    const rows = await all('SELECT * FROM sales WHERE substr(ts,1,10)=? ORDER BY ts ASC', [date]);
    const ids = rows.map(r => r.id);
    const items = await all(`SELECT sale_id, name, qty, price, line FROM sale_items WHERE sale_id IN (${ids.map(()=>'?').join(',') || "''"})`, ids);
    const grouped = Object.fromEntries(rows.map(r => [r.id, { ...r, items: [] }]));
    for (const it of items) { grouped[it.sale_id]?.items.push({ name: it.name, qty: it.qty, price: it.price, line: it.line }); }
    const sales = Object.values(grouped);
    const header = ['SaleId','DateTime','Item','Qty','Price','Line','Subtotal','Tax','Total'];
    const lines = [header.join(',')];
    const esc = (v) => {
      const s = String(v ?? '');
      if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    for (const s of sales) {
      for (const it of s.items) {
        lines.push([
          esc(s.id),
          esc(s.ts),
          esc(it.name),
          esc(it.qty),
          esc(it.price),
          esc(it.line),
          esc(s.subtotal),
          esc(s.tax),
          esc(s.total)
        ].join(','));
      }
    }
    const csv = lines.join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sales-${date}.csv"`);
    res.send('\uFEFF' + csv); // BOM for Excel
  } catch (e) { res.status(500).send(e.message); }
});

app.delete('/api/sales', async (req, res) => {
  try {
    await run('DELETE FROM sale_items');
    await run('DELETE FROM sales');
    res.status(204).end();
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Serve frontend (optional): allow opening index.html directly via file://; or host here
app.use('/', express.static(path.join(__dirname, '..')));

(async function start() {
  await ensureSchema();
  await seedIfEmpty();
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
})();


