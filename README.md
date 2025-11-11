# POP STIX - Ice Cream Billing (Local App)

How to run
- Open the `index.html` file in your browser (Chrome/Edge).
- All data is stored locally in your browser (localStorage).

Backend server (optional, for database)
- Open terminal in `server` folder and run:
  - `npm install`
  - `npm start`
- The app will use `http://localhost:8080` APIs for items and sales.

Features
- Preloaded items:
  - Natural: mango, jackfruit, tender coconut, blueberry, strawberry, pink guava, fruit bonanza, litchi (₹40)
  - Exotic: NBC-50, brownie-50, biscoff-50, nuttelle-55, redvelvet-50, ferror rocher-65, cofee almond-50
  - Special: Gulkand-50, BASUNTHI-50, KITKAT-50
- Inventory CRUD: add, edit, delete items with name, price, category.
- Stock management: per-item stock qty; limit cart by stock; auto-deduct on bill.
- Click item to add to cart; adjust quantity or remove.
- Clear Cart and Generate Bill. Bill opens in a new tab for print.
- Daily Sales Report: per-day totals and bill history, stored in localStorage.
- Download CSV for a selected date (openable in Excel).

Notes
- Prices are integers (₹). Tax is set to 0% but can be updated in `app.js`.
- Use the Clear Sales Data button to reset sales history.

Export one day to Excel
- In the app, pick a date in Daily Sales Report and click "Download CSV".
- A file like `sales-YYYY-MM-DD.csv` will download and open in Excel.


