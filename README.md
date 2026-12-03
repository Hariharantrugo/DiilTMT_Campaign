# Diil TMT WhatsApp Campaign

WhatsApp campaign management system for **Diil TMT**, a steel manufacturing company in Hyderabad.

Stack: **React.js** · **NestJS** · **MongoDB** · **Swagger**

## Features

- Management **Sign up / Sign in**
- **Dashboard** with customers, outstanding totals, campaign stats
- **Customers**: add manually or import CSV (`name`, `whatsappNumber`, `outstandingAmount`, `dueDay`)
- **Payment reminder campaign** with template:
  > Hii {customerName}, your payment is still pending. Please complete it by day {dueDay}-({outstandingAmount}). The next dispatch will not be processed until payment is received.
- **Live price campaign** — enter price per MT and broadcast
- **Custom message campaign**
- WhatsApp Cloud API delivery + Swagger docs at `/api/docs`

## Prerequisites

- Node.js 18+
- MongoDB running locally (default `mongodb://127.0.0.1:27017/diil-tmt-campaign`)

## Setup

### Backend

```bash
cd backend
cp .env.example .env   # already filled for local demo if .env exists
npm install
npm run start:dev
```

API: `http://localhost:3000/api`  
Swagger: `http://localhost:3000/api/docs`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:5173` (proxies `/api` to the backend)

## Deploy both together

One process serves the API and the built UI.

```bash
npm install --prefix backend
npm install --prefix frontend
npm run build
npm start
```

Open `http://localhost:3000`. The React app and `/api` are on that same address, so the deployed UI calls `/api` on its own host. Set `PORT` and `MONGODB_URI` in `backend/.env` for the server you deploy to. `FRONTEND_URL` is only needed when the UI is hosted on a different origin (comma-separated if there is more than one).

## WhatsApp credentials

Configured in `backend/.env`:

| Key | Value |
| --- | --- |
| App | Do4mo (`1031236972647065`) |
| Sender | `+91 96003 87958` (Trugotech) |
| Phone number ID | `1161373183724003` |
| Access token | stored in `WHATSAPP_ACCESS_TOKEN` |
| Message mode | `template` (`hello_world` until custom templates are approved) |

### Why API says “sent” but WhatsApp is empty

`wamid` / app **SENT** only means Meta **accepted** the request. Delivery can still fail later (e.g. Meta `#131000`). Use **approved Utility templates**, Live app mode, and a Meta billing method.

**Security note:** Rotate the Meta access token if it was shared in chat/logs. Never commit production tokens.

## Sample CSV

Use `sample-customers.csv` from the project root for import testing.

## Default payment template placeholders

- `{customerName}`
- `{dueDay}`
- `{outstandingAmount}`
- `{livePricePerMt}` (live price campaigns)
