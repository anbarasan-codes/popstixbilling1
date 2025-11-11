(function () {
  const STORAGE_KEYS = {
    INVENTORY: 'icecream.inventory.v1',
    SALES: 'icecream.sales.v1'
  };

  const qs = (sel, el = document) => el.querySelector(sel);
  const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));

  const state = {
    inventory: [],
    cart: new Map(), // key: itemId, value: {id, name, price, qty}
    activeTab: 'Natural',
    lastBill: null
  };

  const formatCurrency = (num) => `${Number(num || 0).toFixed(0)}`;
  const todayStr = (d = new Date()) => d.toISOString().slice(0, 10);

  function loadInventory() {
    const raw = localStorage.getItem(STORAGE_KEYS.INVENTORY);
    if (raw) {
      try { state.inventory = JSON.parse(raw); return; } catch (_) {}
    }
    const seed = [];
    const push = (name, price, category) => seed.push({ id: crypto.randomUUID(), name, price, category, stock: 0 });
    ['mango','jackfruit','tender coconut','blueberry','strawberry','pink guava','fruit bonanza','litchi']
      .forEach(n => push(capitalize(n), 40, 'Natural'));
    [['NBC',50],['brownie',50],['biscoff',50],['nuttelle',55],['redvelvet',50],['ferror rocher',65],['cofee almond',50]]
      .forEach(([n,p]) => push(capitalize(n), p, 'Exotic'));
    [['Gulkand',50],['BASUNTHI',50],['KITKAT',50]].forEach(([n,p]) => push(n, p, 'Special'));
    state.inventory = seed;
    persistInventory();
  }

  function persistInventory() {
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(state.inventory));
  }

  function loadSales() {
    const raw = localStorage.getItem(STORAGE_KEYS.SALES);
    if (!raw) return {};
    try { return JSON.parse(raw); } catch (_) { return {}; }
  }

  function persistSales(sales) {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
  }

  function capitalize(s) {
    return s.replace(/\b([a-z])(\w*)/g, (m, a, b) => a.toUpperCase() + b);
  }

  // UI Rendering
  function renderInventory() {
    const container = qs('#inventory-items');
    container.innerHTML = '';
    const list = state.activeTab === 'All' ? state.inventory : state.inventory.filter(i => i.category === state.activeTab);
    const template = qs('#inventory-item-template');
    list
      .sort((a,b) => a.name.localeCompare(b.name))
      .forEach(item => {
        const el = template.content.firstElementChild.cloneNode(true);
        qs('.name', el).textContent = item.name;
        qs('.category', el).textContent = item.category;
        qs('.price', el).textContent = formatCurrency(item.price);
        qs('.stock', el).textContent = String(item.stock ?? 0);
        qs('.add-btn', el).addEventListener('click', () => addToCart(item.id));
        qs('.stock-dec', el).addEventListener('click', () => adjustStock(item.id, -1));
        qs('.stock-inc', el).addEventListener('click', () => adjustStock(item.id, +1));
        qs('.stock-inc10', el).addEventListener('click', () => adjustStock(item.id, +10));
        qs('.edit', el).addEventListener('click', () => populateForm(item));
        qs('.delete', el).addEventListener('click', () => deleteItem(item.id));
        container.appendChild(el);
      });
  }

  function renderCart() {
    const container = qs('#cart-items');
    container.innerHTML = '';
    const template = qs('#cart-item-template');
    const entries = Array.from(state.cart.values());
    entries.forEach(row => {
      const el = template.content.firstElementChild.cloneNode(true);
      qs('.cart-name', el).textContent = row.name;
      qs('.unit', el).textContent = formatCurrency(row.price);
      qs('.line', el).textContent = formatCurrency(row.price * row.qty);
      const qtyInput = qs('.qty', el);
      qtyInput.value = String(row.qty);
      qs('.qty-dec', el).addEventListener('click', () => updateQty(row.id, row.qty - 1));
      qs('.qty-inc', el).addEventListener('click', () => updateQty(row.id, row.qty + 1));
      qtyInput.addEventListener('change', (e) => updateQty(row.id, parseInt(e.target.value || '1', 10)));
      qs('.remove', el).addEventListener('click', () => removeFromCart(row.id));
      container.appendChild(el);
    });
    updateTotals();
  }

  function updateTotals() {
    const subtotal = Array.from(state.cart.values()).reduce((sum, r) => sum + r.price * r.qty, 0);
    const tax = 0; // no tax for now
    const total = subtotal + tax;
    qs('#subtotal').textContent = formatCurrency(subtotal);
    qs('#tax').textContent = formatCurrency(tax);
    qs('#total').textContent = formatCurrency(total);
  }

  // Inventory CRUD
  function upsertItem({ id, name, price, category, stock }) {
    const trimmedName = name.trim();
    if (!trimmedName) return alert('Name is required');
    const p = Number(price);
    if (!(p >= 0)) return alert('Price must be a number');
    const s = Number(stock);
    const stockQty = Number.isFinite(s) && s >= 0 ? Math.round(s) : 0;
    const cat = category;
    const existingIndex = id ? state.inventory.findIndex(i => i.id === id) : state.inventory.findIndex(i => i.name.toLowerCase() === trimmedName.toLowerCase());
    if (existingIndex >= 0 && !id) {
      return alert('Item name already exists');
    }
    const prev = existingIndex >= 0 ? state.inventory[existingIndex] : undefined;
    const record = { id: id || crypto.randomUUID(), name: capitalize(trimmedName), price: Math.round(p), category: cat, stock: stockQty };
    if (existingIndex >= 0) {
      state.inventory.splice(existingIndex, 1, { ...prev, ...record });
    } else {
      state.inventory.push(record);
    }
    persistInventory();
    clearForm();
    renderInventory();
  }

  function deleteItem(id) {
    if (!confirm('Delete this item?')) return;
    state.inventory = state.inventory.filter(i => i.id !== id);
    persistInventory();
    renderInventory();
  }

  function populateForm(item) {
    qs('#item-name').value = item.name;
    qs('#item-price').value = String(item.price);
    qs('#item-stock').value = String(item.stock ?? 0);
    qs('#item-category').value = item.category;
    qs('#item-form').dataset.editing = item.id;
  }

  function clearForm() {
    qs('#item-name').value = '';
    qs('#item-price').value = '';
    qs('#item-stock').value = '';
    qs('#item-category').value = 'Natural';
    delete qs('#item-form').dataset.editing;
  }

  function adjustStock(itemId, delta) {
    const idx = state.inventory.findIndex(i => i.id === itemId);
    if (idx < 0) return;
    const item = state.inventory[idx];
    const next = Math.max(0, (item.stock ?? 0) + delta);
    state.inventory[idx] = { ...item, stock: next };
    persistInventory();
    renderInventory();
  }

  // Cart ops
  function addToCart(itemId) {
    const item = state.inventory.find(i => i.id === itemId);
    if (!item) return;
    const existing = state.cart.get(itemId);
    const currentQty = existing ? existing.qty : 0;
    const available = (item.stock ?? 0) - currentQty;
    if (available <= 0) {
      return alert('Insufficient stock');
    }
    const qty = currentQty + 1;
    state.cart.set(itemId, { id: itemId, name: item.name, price: item.price, qty });
    renderCart();
  }

  function updateQty(itemId, qty) {
    const clamped = Math.max(1, Number.isFinite(qty) ? Math.round(qty) : 1);
    const row = state.cart.get(itemId);
    if (!row) return;
    const item = state.inventory.find(i => i.id === itemId);
    const maxAllowed = Math.max(1, item ? (item.stock ?? 0) : clamped);
    row.qty = Math.min(clamped, maxAllowed);
    state.cart.set(itemId, row);
    renderCart();
  }

  function removeFromCart(itemId) {
    state.cart.delete(itemId);
    renderCart();
  }

  function clearCart() {
    state.cart.clear();
    renderCart();
  }

  // Billing
  function generateBill() {
    if (state.cart.size === 0) { alert('Cart is empty'); return; }
    const items = Array.from(state.cart.values()).map(r => ({ name: r.name, qty: r.qty, price: r.price, line: r.price * r.qty }));
    const subtotal = items.reduce((s, i) => s + i.line, 0);
    const tax = 0;
    const total = subtotal + tax;
    // Deduct stock
    for (const { id, qty } of state.cart.values()) {
      const inv = state.inventory.find(i => i.id === id);
      if (inv) inv.stock = Math.max(0, (inv.stock ?? 0) - qty);
    }
    persistInventory();
    const sales = loadSales();
    const saleRecord = { id: crypto.randomUUID(), ts: new Date().toISOString(), items, subtotal, tax, total };
    const dateKey = todayStr();
    sales[dateKey] = sales[dateKey] || [];
    sales[dateKey].push(saleRecord);
    persistSales(sales);
    state.lastBill = saleRecord;
    try { localStorage.setItem('icecream.lastBill', JSON.stringify(saleRecord)); } catch (_) {}
    openBillWindow(saleRecord);
    clearCart();
    refreshReport();
  }

  function openBillWindow(sale) {
    const w = window.open('', '_blank');
    if (!w) return alert('Popup blocked. Allow popups to view the bill.');
    const lines = sale.items.map(i => `<tr><td>${escapeHtml(i.name)}</td><td style="text-align:center">${i.qty}</td><td style="text-align:right">₹${formatCurrency(i.price)}</td><td style="text-align:right">₹${formatCurrency(i.line)}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Bill</title>
      <style>
        body{font-family:Segoe UI,Arial;margin:20px}
        h2{margin:0 0 8px}
        table{width:100%;border-collapse:collapse;margin-top:8px}
        th,td{border:1px solid #ddd;padding:6px}
        tfoot td{font-weight:700}
        .meta{color:#444;margin-bottom:8px}
        .actions{margin-top:12px}
        button{padding:8px 12px}
      </style></head><body>
      <h2>POP STIX - Bill</h2>
      <div class="meta">${new Date(sale.ts).toLocaleString()}</div>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>${lines}</tbody>
        <tfoot>
          <tr><td colspan="3" style="text-align:right">Subtotal</td><td style="text-align:right">₹${formatCurrency(sale.subtotal)}</td></tr>
          <tr><td colspan="3" style="text-align:right">Tax</td><td style="text-align:right">₹${formatCurrency(sale.tax)}</td></tr>
          <tr><td colspan="3" style="text-align:right">Total</td><td style="text-align:right">₹${formatCurrency(sale.total)}</td></tr>
        </tfoot>
      </table>
      <div class="actions"><button onclick="window.print()">Print</button></div>
    </body></html>`);
    w.document.close();
  }

  function buildBillHtml(sale) {
    const lines = sale.items.map(i => `<tr><td>${escapeHtml(i.name)}</td><td style="text-align:center">${i.qty}</td><td style="text-align:right">₹${formatCurrency(i.price)}</td><td style="text-align:right">₹${formatCurrency(i.line)}</td></tr>`).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>Bill</title>
      <style>
        body{font-family:Segoe UI,Arial;margin:20px}
        h2{margin:0 0 8px}
        table{width:100%;border-collapse:collapse;margin-top:8px}
        th,td{border:1px solid #ddd;padding:6px}
        tfoot td{font-weight:700}
        .meta{color:#444;margin-bottom:8px}
        .actions{margin-top:12px}
        button{padding:8px 12px}
      </style></head><body>
      <h2>POP STIX - Bill</h2>
      <div class="meta">${new Date(sale.ts).toLocaleString()}</div>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>${lines}</tbody>
        <tfoot>
          <tr><td colspan="3" style="text-align:right">Subtotal</td><td style="text-align:right">₹${formatCurrency(sale.subtotal)}</td></tr>
          <tr><td colspan="3" style="text-align:right">Tax</td><td style="text-align:right">₹${formatCurrency(sale.tax)}</td></tr>
          <tr><td colspan="3" style="text-align:right">Total</td><td style="text-align:right">₹${formatCurrency(sale.total)}</td></tr>
        </tfoot>
      </table>
      <div class="actions"><button onclick="window.print()">Print</button></div>
    </body></html>`;
  }

  function saveBillToFile(sale) {
    const html = buildBillHtml(sale);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = sale.ts?.slice(0,19).replace(/[:T]/g, '-');
    a.href = url;
    a.download = `bill-${stamp || Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
  }

  // Sales report
  function refreshReport() {
    const dateInput = qs('#report-date');
    if (!dateInput.value) dateInput.value = todayStr();
    const key = dateInput.value;
    const sales = loadSales()[key] || [];
    const bills = sales.length;
    const items = sales.reduce((s, rec) => s + rec.items.reduce((x, i) => x + i.qty, 0), 0);
    const total = sales.reduce((s, rec) => s + rec.total, 0);
    qs('#report-bills').textContent = String(bills);
    qs('#report-items').textContent = String(items);
    qs('#report-total').textContent = formatCurrency(total);
    const list = qs('#sales-list');
    list.innerHTML = '';
    sales.slice().reverse().forEach(rec => {
      const card = document.createElement('div');
      card.className = 'sale-card';
      const header = document.createElement('div');
      header.className = 'sale-header';
      header.innerHTML = `<div>#${rec.id.slice(0,6)}</div><div>${new Date(rec.ts).toLocaleTimeString()}</div>`;
      const itemsDiv = document.createElement('div');
      itemsDiv.className = 'sale-items';
      itemsDiv.textContent = rec.items.map(i => `${i.name} x${i.qty}`).join(', ');
      const totalDiv = document.createElement('div');
      totalDiv.className = 'sale-total';
      totalDiv.textContent = `₹${formatCurrency(rec.total)}`;
      card.append(header, itemsDiv, totalDiv);
      list.appendChild(card);
    });
  }

  function clearSalesData() {
    if (!confirm('Clear ALL sales data?')) return;
    localStorage.removeItem(STORAGE_KEYS.SALES);
    refreshReport();
  }

  // Events
  function bindEvents() {
    // Tabs
    qsa('.tab').forEach(btn => {
      btn.addEventListener('click', () => {
        qsa('.tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activeTab = btn.dataset.tab;
        renderInventory();
      });
    });

    // Form submit
    qs('#item-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = e.currentTarget.dataset.editing;
      const name = qs('#item-name').value;
      const price = qs('#item-price').value;
      const stock = qs('#item-stock').value;
      const category = qs('#item-category').value;
      upsertItem({ id, name, price, category, stock });
    });
    qs('#reset-form').addEventListener('click', clearForm);

    // Inventory tools
    qs('#export-inventory').addEventListener('click', () => {
      const header = ['Id','Name','Price','Category','Stock'];
      const lines = [header.join(',')];
      const esc = (v) => {
        const s = String(v ?? '');
        if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      };
      for (const it of state.inventory) {
        lines.push([esc(it.id), esc(it.name), esc(it.price), esc(it.category), esc(it.stock ?? 0)].join(','));
      }
      const csv = '\uFEFF' + lines.join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'inventory.csv';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    });

    qs('#import-inventory').addEventListener('click', () => qs('#import-file').click());
    qs('#import-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      try {
        const lines = text.split(/\r?\n/).filter(Boolean);
        if (lines.length === 0) return alert('Empty file');
        const header = lines.shift().split(',').map(s => s.trim().toLowerCase());
        const idxOf = (k) => header.indexOf(k);
        const idIdx = idxOf('id');
        const nameIdx = idxOf('name');
        const priceIdx = idxOf('price');
        const categoryIdx = idxOf('category');
        const stockIdx = idxOf('stock');
        const out = [];
        for (const line of lines) {
          const cols = parseCsvLine(line);
          const name = (cols[nameIdx] || '').trim();
          if (!name) continue;
          out.push({
            id: cols[idIdx] && cols[idIdx].trim() ? cols[idIdx].trim() : crypto.randomUUID(),
            name: capitalize(name),
            price: Math.round(Number(cols[priceIdx] || 0)) || 0,
            category: (cols[categoryIdx] || 'Natural').trim() || 'Natural',
            stock: Math.max(0, Math.round(Number(cols[stockIdx] || 0)) || 0)
          });
        }
        state.inventory = out;
        persistInventory();
        renderInventory();
        alert('Inventory imported');
      } catch (err) {
        alert('Import failed: ' + err.message);
      } finally {
        e.target.value = '';
      }
    });

    qs('#reset-inventory').addEventListener('click', () => {
      if (!confirm('Reset inventory to default items?')) return;
      localStorage.removeItem(STORAGE_KEYS.INVENTORY);
      loadInventory();
      renderInventory();
    });

    // Cart
    qs('#clear-cart').addEventListener('click', clearCart);
    qs('#generate-bill').addEventListener('click', generateBill);
    const saveBtn = qs('#save-bill');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const raw = state.lastBill || (function(){ try { return JSON.parse(localStorage.getItem('icecream.lastBill') || 'null'); } catch(_) { return null; } })();
        if (!raw) return alert('No bill yet. Generate a bill first.');
        saveBillToFile(raw);
      });
    }

    // Sales
    qs('#refresh-report').addEventListener('click', refreshReport);
    qs('#report-date').addEventListener('change', refreshReport);
    qs('#clear-sales').addEventListener('click', clearSalesData);
    qs('#download-csv').addEventListener('click', () => {
      const date = qs('#report-date').value || todayStr();
      const sales = loadSales()[date] || [];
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
            esc(s.id), esc(s.ts), esc(it.name), esc(it.qty), esc(it.price), esc(it.line), esc(s.subtotal), esc(s.tax), esc(s.total)
          ].join(','));
        }
      }
      const csv = '\uFEFF' + lines.join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sales-${date}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else { inQ = false; }
        } else { cur += ch; }
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { out.push(cur); cur = ''; }
        else { cur += ch; }
      }
    }
    out.push(cur);
    return out;
  }

  function init() {
    loadInventory();
    bindEvents();
    renderInventory();
    renderCart();
    qs('#report-date').value = todayStr();
    refreshReport();
  }

  document.addEventListener('DOMContentLoaded', init);
})();


