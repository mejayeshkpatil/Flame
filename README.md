# Flame — Restaurant Ordering, Cashier POS, Table Management & Kitchen Display

A full-stack restaurant web application for **Flame**, built on top of the MIT-licensed [`HProjectRs/RestaurantOS`](https://github.com/HProjectRs/RestaurantOS) open-source foundation.

## Core Modules

1. **Customer Website & QR Ordering (`/`, `/menu`, `/cart`, `/order/:orderNumber`)**
   - Restaurant landing page, category menu browsing with item modifiers, cart checkout, and live order tracking.
   - Supports table-specific QR menu links (`/menu?businessId=...&tableId=...&table=...`).
2. **Cashier POS & Table Management (`/admin/pos`, `/admin/tables`, `/admin/orders`)**
   - Dine-In, Takeaway, and Delivery order modes.
   - Visual table floor plan with status tracking (`AVAILABLE`, `OCCUPIED`, `RESERVED`, `MAINTENANCE`), direct **Take Order (POS)** jump, and active table tabs.
   - Cash tendered & automatic change-due calculation, Card/Wallet checkout, open table tabs, and printable receipts.
3. **Kitchen Display System (`/kitchen`)**
   - Real-time Socket.io order board with sound notifications, item-level prep status updates, and `PENDING → PREPARING → READY → DELIVERED` workflow.
4. **Student Membership QR Program (`/student-pass`, `/admin/students`)**
   - Students register at `/student-pass` to receive a digital **Flame Student QR Pass** (`FLAME-STU-...`).
   - Scanning or entering the QR code in the Customer Cart (`/cart`) or Cashier POS (`/admin/pos`) automatically verifies the student pass and applies the configured student discount (default **15%**).
   - Staff manage student passes, view usage/savings stats, and print QR cards at `/admin/students`.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Zustand, Socket.io Client, `qrcode.react`
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, SQLite (dev) / PostgreSQL (prod), Socket.io, JWT Auth

## Quick Start

### 1. Server Setup
```bash
cd server
cp .env.example .env
# Set DATABASE_URL="file:./flame.db" and strong JWT_SECRET / REFRESH_SECRET
npm install
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

### 2. Client Setup
```bash
cd client
npm install
npm run dev
```

Or run both from the repository root with `npm run dev`.

## Demo Credentials & Student QR Passes

| Role | Email | Password | PIN |
|---|---|---|---|
| Owner / Admin | `admin@flame.rest` | `admin123` | `1001` |
| Cashier | `cashier@flame.rest` | `cashier123` | `2002` |
| Chef (Kitchen) | `chef@flame.rest` | `chef123` | `3003` |

- **Demo Student QR Passes:** `FLAME-STU-DEMO1`, `FLAME-STU-DEMO2` (15% student discount)

## License

MIT — see [LICENSE](./LICENSE). Based on `HProjectRs/RestaurantOS` (MIT).
