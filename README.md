# Campus Eats

Campus Eats is a full-stack campus food ordering system built for real operations, not just CRUD demos.
It supports student ordering, vendor/chef workflows, role-based security, and production-ready deployment patterns.

## Highlights
- Multi-role architecture: `student`, `vendor` (manager), `chef`, `admin`
- JWT auth with role-aware routing and API protection
- Order lifecycle state machine:
  - `PLACED -> ACCEPTED -> PREPARING -> READY -> COMPLETED`
  - Rejection path: `PLACED -> REJECTED`
- Atomic order status updates for concurrency safety
- Closed-shop restrictions enforced in backend and frontend checkout flow
- SSE-based live updates for vendor manager and kitchen views
- Vendor-only shop poster upload (local file upload)
- Deployment assets for clustered backend + Nginx reverse proxy

## Tech Stack
- Frontend: React (Vite), Tailwind CSS, Axios, Framer Motion
- Backend: Node.js, Express, MongoDB (Mongoose), JWT, Multer
- Realtime: Server-Sent Events (SSE)
- Deployment: Docker, Nginx, PM2

## Repository Structure
```text
backend/     API, models, controllers, middleware, load tests
frontend/    React app (student/admin/vendor/chef UIs)
deploy/      Nginx config and compose file for clustered deployment
```

## Core Functional Modules
- Auth & Roles
  - Student self-registration
  - Admin creates manager (`vendor`) accounts and assigns them to shops
  - Managers create chef accounts for their own shop
  - Login role validation
- Student Portal
  - Shop browsing, cart isolation per shop, payment simulation, order tracking
- Vendor Manager
  - Live order board, accept/reject, mark pickup, shop status controls
  - Chef account management and poster image upload
- Chef Kitchen View
  - Controlled status transitions only (`ACCEPTED -> PREPARING -> READY`)
- Admin
  - Shop/vendor assignment and platform-level oversight

## Local Setup

### 1) Install dependencies
```bash
# root (optional)
npm install

# backend
cd backend
npm install

# frontend
cd ../frontend
npm install
```

### 2) Configure environment files
```bash
# backend
copy backend/.env.example backend/.env

# frontend
copy frontend/.env.example frontend/.env
```

Update `backend/.env` with real values:
- `MONGO_URI`
- `JWT_SECRET`
- `PORT` (default `5000`)
- `MONGOOSE_AUTO_INDEX` (`true` for local dev, `false` for production)

If MongoDB reports `querySrv ENOTFOUND`, the hostname in `MONGO_URI` cannot be resolved. Copy the current connection string from your MongoDB Atlas cluster's **Connect → Drivers** page and replace the value in `backend/.env`. For a local MongoDB instance, use a URI such as `mongodb://127.0.0.1:27017/campus-eats`.

### 3) Add sample restaurants and menus
With `MONGO_URI` configured, run from the backend directory:
```bash
npm run seed:sample
```
This creates four campus restaurants and 20 food items (prices in INR). It is safe to rerun; existing shops and matching menu items are reused without overwriting them.

The seed also creates one manager (`vendor`) and one chef for each sample restaurant, plus one admin. Demo logins use `CampusDemo@123` for managers and chefs, and `CampusAdmin@123` for the admin by default. The default emails are `manager.<restaurant-name>@campus-eats.local`, `chef.<restaurant-name>@campus-eats.local` (lowercase, spaces replaced with dots), and `admin@campus-eats.local`. The script prints the exact login emails when it runs and resets the seeded admin password, so you can use it to restore admin access. To create or reset just the single admin account, run `npm run create:admin` from `backend`; it refuses to create a second admin. Set `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `SAMPLE_ACCOUNT_PASSWORD`, `SAMPLE_ADMIN_EMAIL`, or `SAMPLE_ADMIN_PASSWORD` in `backend/.env` to customize credentials. The full sample seed refuses to run if the database has multiple admin accounts.

Sample manager and chef logins:

| Restaurant | Manager email | Chef email |
| --- | --- | --- |
| The Campus Cafe | `manager.the.campus.cafe@campus-eats.local` | `chef.the.campus.cafe@campus-eats.local` |
| Tiffin Express | `manager.tiffin.express@campus-eats.local` | `chef.tiffin.express@campus-eats.local` |
| Green Bowl | `manager.green.bowl@campus-eats.local` | `chef.green.bowl@campus-eats.local` |
| Campus Pizza Corner | `manager.campus.pizza.corner@campus-eats.local` | `chef.campus.pizza.corner@campus-eats.local` |

All sample managers and chefs use `CampusDemo@123` by default. The admin email is `admin@campus-eats.local`, with `CampusAdmin@123` by default. If the corresponding password variable is set in `backend/.env`, use that value instead. Login requires selecting the matching role.

In the app, only students can self-register. Admins create manager accounts and assign them to shops in **Manage Shops**. Managers create chef accounts from their manager dashboard. Shop creation and manager assignment are admin-only.

### 4) Run development servers
```bash
# terminal 1
cd backend
npm run dev

# terminal 2
cd frontend
npm run dev
```

Frontend default: `http://localhost:5173`  
Backend default: `http://localhost:5000`

## Troubleshooting

- If backend startup reports `Could not connect to any servers in your MongoDB Atlas cluster`, confirm the cluster is running and add the public IP of the machine running the backend to the Atlas project's **Security → Network Access → IP Access List**. Restart the backend after the entry is active. Atlas only accepts connections from allowed IP addresses; avoid allowing `0.0.0.0/0` for routine development.
- Admin creation and login both require a working database connection. After the backend connects, run `cd backend` and `npm run create:admin` to create the single admin account or reset its password. Use the credentials printed by the command.
- If login still shows `Server error` while the backend is connected, check the backend terminal for the `Login failed:` detail. A normal email or password mismatch returns `Invalid credentials`.

## Production / Deployment
- Backend production notes:
  - `backend/PRODUCTION.md`
- Cluster deployment with Nginx:
  - `deploy/README.md`
  - `deploy/docker-compose.cluster.yml`
  - `deploy/nginx/campus-eats.conf`

## Migrations & Performance Utilities
- Vendor-shop unique index migration:
```bash
cd backend
npm run migrate:vendor-shop-index
```

- Load tests:
```bash
cd backend
npm run loadtest:autocannon
npm run loadtest:k6
```
See `backend/loadtests/README.md` for required env variables.

## Versioning Strategy
This project uses Semantic Versioning and changelog-based releases:
- Changelog: `CHANGELOG.md`
- Initial release tag target: `v1.0.0`

Recommended release flow:
1. `feature/*` branch
2. PR/merge into `main`
3. Create version tag (`vX.Y.Z`)
4. Deploy tagged release

## Current Baseline
Current baseline is release candidate for:
- role-segregated operations
- realtime vendor updates
- concurrency-safe order transitions
- deployment-ready backend architecture

