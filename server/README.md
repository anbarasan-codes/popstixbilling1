# POP STIX Server

Setup
- Install Node.js LTS.
- In this `server` folder, run:
  - `npm install`
  - `npm start`

APIs
- GET `/api/items`
- POST `/api/items` { name, price, category }
- PUT `/api/items/:id` { name, price, category }
- DELETE `/api/items/:id`
- GET `/api/sales?date=YYYY-MM-DD`
- POST `/api/sales` { items:[{name,qty,price}], tax }
- DELETE `/api/sales`


