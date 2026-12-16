<img src="public/logo.svg" alt="GreenPlate" width="200" />

# GreenPlate

> Cloud-native vegetarian recipe platform demonstrating modern full-stack development, DevOps automation, observability, and secure API integration.

---

## 📖 Overview

GreenPlate is a serverless web application that enables users to discover vegetarian recipes, find recipes based on available ingredients, save favorites, and generate PDF cookbooks.

The project demonstrates a complete software delivery lifecycle, from local development and automated testing through hardened CI/CD deployment, observability, and incident response.

### Key Engineering Objectives

- Secure API consumption through a serverless proxy
- Two-layer rate limiting and quota protection (`localStorage` + Upstash Redis)
- Offline-first recipe browsing via shared local caching
- Hardened, non-root containerized execution with Docker and Nginx
- Automated CI/CD security and quality gates using GitHub Actions and Vercel
- Production error tracking and synthetic health monitoring

---

## ✨ Features

### 🔎 Recipe Discovery

- Vegetarian recipe search powered by Spoonacular
- Detailed ingredients, nutrition, and step-by-step cooking instructions
- Input validation and HTML sanitization with DOMPurify

### 🥦 MyFridge Ingredient Matching

- Search recipes using 2 to 5 available ingredients
- Dynamic relevance-based ranking
- Used vs. missing ingredient comparison

### ❤️ Favorites & Offline Support

- Persistent favorites stored in `localStorage`
- Shared `localStorage` recipe cache (`greenplate_cached_recipes`) shared across VegSearch and MyFridge
- Live client-side keyword and ingredient filtering (with plural stemming) during network outages or daily quota exhaustion

### 📄 PDF Cookbook Generation

- Export individual recipes to PDF
- Generate multi-recipe cookbooks containing up to 30 favorite recipes with automatic quota-limit protection

### 🛡 API Protection & Rate Limiting

- Server-side Spoonacular API key isolation
- Two-layer quota enforcement: client pre-checks paired with server-side Upstash Redis limits (**50 global requests/day**, **6 VegSearch queries/IP/day**, **4 MyFridge queries/IP/day**)
- Fail-closed architecture that blocks unthrottled requests if Redis is misconfigured (`500`) or unreachable (`503`)

---

## 🏗 Architecture

### High-Level System Design

```text
[ Browser ]
      │
      ├── localStorage (Favorites, Client Quota, Offline Recipe Cache)
      │
      ▼
[ React 19 Frontend ]
      │
      ▼
[ Vercel Serverless Functions ]
      │
      ├── /api/spoonacular ──┬── Upstash Redis (Per-IP & Global Rate Limiting)
      │                      └── Spoonacular API (Recipe Data)
      │
      └── /api/health ────────── Deep Readiness Probe (Env + Redis Ping)
```

### CI/CD Pipeline

```text
Developer
    │
    ▼
GitHub Repository (Dependabot + CodeQL SAST)
    │
    ▼
GitHub Actions (SHA-Pinned Workflows)
    │
    ├── ESLint
    ├── Vitest Coverage Gate + Artifact Upload
    ├── Dependency Audit (npm audit --omit=dev --audit-level=high)
    ├── Production Vite Build
    └── Docker Build & /healthz Validation
    │
    ▼
Vercel Deployment
    │
    ▼
Production Environment
    │
    ├── Sentry Error & Release Monitoring
    └── UptimeRobot Dual Monitors (Frontend + /api/health)
```

---

## 🌍 Environment Strategy

| Environment | Purpose | Access |
| :--- | :--- | :--- |
| Development | Local development and debugging | `localhost` |
| Staging | Pull request validation and QA | Vercel Preview Deployments |
| Production | Public-facing deployment | [https://flg-greenplate.vercel.app](https://flg-greenplate.vercel.app) |

### Configuration Matrix

| Configuration | Development | Staging | Production |
| :--- | :--- | :--- | :--- |
| Runtime | Local Vercel (`vercel dev`) | Vercel Preview | Vercel Production |
| Monitoring | Optional | Enabled | Enabled |
| Redis | Development DB | Staging DB | Production DB |
| Error Tracking | Sentry Development | Sentry Staging | Sentry Production |

---

## ⚙️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, React Router 7, Tailwind CSS |
| HTTP Client & Sanitization | Axios, DOMPurify |
| Build Tool | Vite 8 |
| Testing | Vitest, React Testing Library, V8 Coverage |
| Backend | Vercel Serverless Functions (Node.js) |
| Rate Limiting | Upstash Redis |
| Monitoring & Observability | Sentry, Vercel Logs |
| Availability Monitoring | UptimeRobot |
| CI/CD & Security | GitHub Actions, CodeQL, Dependabot |
| Containerization | Docker (Multi-Stage Alpine), Non-Root Nginx |
| Deployment | Vercel |
| PDF Generation | jsPDF, html2pdf.js |

---

## 🏛 Architecture Decisions

| Decision | Justification |
| :--- | :--- |
| Vercel Functions | Eliminate backend infrastructure management while isolating API credentials |
| Upstash Redis | Serverless-compatible HTTP/REST rate limiting with automatic 48h TTL expiration |
| Shared `localStorage` Cache | Seamless offline fallback and live filtering across VegSearch and MyFridge without extra API calls |
| GitHub Actions Quality Gates | Enforce linting, coverage, dependency audits, and Docker build checks before deployment |
| Non-Root Docker & Nginx | Reproducible builds running unprivileged on port `8080` with security headers and `/healthz` checks |
| Sentry & UptimeRobot | Combine client/server exception tracing with external frontend and deep `/api/health` checks |

---

## 🔒 Security Controls

- Spoonacular API credentials never exposed to the browser; all external requests route through `/api/spoonacular`
- Fail-closed Redis rate limiting (`500` on missing secrets, `503` on Redis outage, `429` on quota exceeded)
- Client input validation and DOMPurify HTML sanitization for rendered recipe summaries
- Blocking CI dependency vulnerability gate (`npm audit --omit=dev --audit-level=high`), CodeQL static analysis, and automated Dependabot updates
- Third-party GitHub Actions pinned to immutable commit SHAs
- Hardened multi-stage Docker image running as unprivileged `nginx` user on port `8080` with CSP, `X-Frame-Options`, and `X-Content-Type-Options` headers

---

## 📊 Monitoring & Incident Response

### Sentry Error Monitoring

#### Alert Triggers

- React runtime exceptions
- Unhandled API request failures
- Client-side crashes
- Serverless execution errors

#### Interpreting Sentry Alerts

When Sentry triggers an email or dashboard notification, evaluate the following fields to determine severity and root cause:

- **Issue Title & Exception Type:** Identifies the error class and message (e.g., `TypeError` for malformed API responses vs. `Error: DevOps Incident Simulation: Sentry Test Crash` for intentional pipeline verification).
- **Environment & Release Tag:** Confirms whether the event occurred in `production` and links it to the exact deployed commit SHA.
- **Stack Trace & Suspect Commit:** Pinpoints the exact component, file, and line number where execution failed.
- **Events vs. Users Affected:** Distinguishes an isolated single-user glitch from a systemic production regression impacting all sessions.
- **Breadcrumbs:** Displays the chronological trail of user clicks, route changes, and `/api/spoonacular` network requests immediately preceding the exception.

#### Resolution Workflow

1. Review issue details in Sentry
2. Analyze stack trace, breadcrumbs, and environment metadata
3. Reproduce locally
4. Implement and validate a fix
5. Push update and allow CI/CD execution
6. Verify successful deployment
7. Confirm resolution in Sentry

---

### UptimeRobot Availability Monitoring

#### Monitored Endpoints

- **Frontend Availability:** `https://flg-greenplate.vercel.app` (HTTP status check)
- **Backend Readiness Probe:** `https://flg-greenplate.vercel.app/api/health` (Keyword monitor verifying `"status":"ok"` alongside live Upstash Redis `PING` latency)

#### Monitoring Frequency

```text
Every 5 minutes
```

#### Interpreting UptimeRobot Alerts

UptimeRobot sends a DOWN alert if consecutive HTTP checks fail, time out, or lack the `"status":"ok"` keyword, followed by an UP alert once service recovers:

- **HTTP 200 OK (`"status":"ok"`):** Production frontend, serverless runtime, environment variables, and Upstash Redis are all healthy.
- **HTTP 429 Too Many Requests:** Spoonacular API quota exhausted or Upstash Redis rate limiting triggered.
- **HTTP 500 Internal Server Error (DOWN):** Missing required production environment secrets (`SPOONACULAR_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) or unhandled serverless exception.
- **HTTP 503 Service Unavailable (DOWN):** Upstash Redis unreachable or failed readiness ping.
- **Connection Timeout / DNS Failure (DOWN):** Vercel edge network disruption or domain routing issue.

#### Resolution Workflow

1. Check Vercel and Upstash platform status
2. Review recent GitHub Actions workflows
3. Analyze Vercel runtime logs for `/api/health` and `/api/spoonacular`
4. Verify production environment variables in Vercel Project Settings
5. Roll back deployment if a recent release introduced a regression
6. Confirm recovery after HTTP `200` and `"status":"ok"` restoration

---

## 💻 Getting Started

### Prerequisites

- Node.js 20+
- npm
- Docker Desktop *(optional, for containerized builds)*

### Installation

```bash
git clone https://github.com/filos93/greenplate.git
cd greenplate
npm install
```

*(The Vercel CLI is included in `devDependencies`, so no global installation is required.)*

### Environment Variables

Create a `.env.local` file in the project root:

```env
SPOONACULAR_API_KEY=your_spoonacular_api_key
UPSTASH_REDIS_REST_URL=https://your-db.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_upstash_token
```

---

## ▶️ Running Locally

### Full-Stack Development (Frontend + Serverless API)

Runs Vite together with `/api/spoonacular` and `/api/health` *(if prompted on first run, link your Vercel project)*:

```bash
npm run vercel:dev
```

Application URL: `http://localhost:3000`

### Docker Deployment

Runs the hardened non-root Nginx static bundle on port `8080` and transparently reverse-proxies `/api/*` requests to the hosted Vercel serverless backend (no `.env.local` required):

```bash
# Build and start in detached mode
docker compose up --build -d

# Check container status and /healthz healthcheck
docker compose ps

# Stop and remove containers
docker compose down
```

Application URL: `http://localhost:8080`

### Frontend / Offline-Only Development

Runs the Vite SPA alone without serverless API routes *(automatically exercises the `localStorage` offline fallback)*:

```bash
npm run dev
```

Application URL: `http://localhost:5173`

---

## 📜 Available Scripts

```bash
npm run dev            # Start Vite frontend dev server (port 5173)
npm run vercel:dev     # Start full-stack Vite + Vercel serverless runtime (port 3000)
npm run build          # Create production bundle in dist/
npm run lint           # Run ESLint across the codebase
npm run test           # Run Vitest unit tests once
npm run test:coverage  # Run Vitest with V8 code coverage report
```

---

## 📁 Project Structure

```text
greenplate/
├── .github/
│   ├── dependabot.yml
│   └── workflows/
├── api/
│   ├── health.js
│   └── spoonacular.js
├── public/
├── src/
│   ├── api/
│   ├── components/
│   ├── context/
│   ├── hooks/
│   ├── pages/
│   └── utils/
├── .dockerignore
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── package.json
└── vite.config.js
```

---

## 🌐 Live Demo

- **Application:** [https://flg-greenplate.vercel.app](https://flg-greenplate.vercel.app)
- **Health Endpoint:** [https://flg-greenplate.vercel.app/api/health](https://flg-greenplate.vercel.app/api/health)
- **CI/CD Pipeline:** [https://github.com/filos93/greenplate/actions](https://github.com/filos93/greenplate/actions)

---

## 📄 License

This project is licensed under the MIT License. See the `LICENSE` file for details.

---

## 👨‍💻 Author

Developed with ❤️ by

<img src="public/flg-signature.svg" alt="FLG — Neuroscience & Technology" width="200" />

---

## 🙏 Acknowledgements

- Spoonacular API
- Upstash Redis
- React
- Vite
- Docker
- Nginx
- Vercel
- GitHub Actions
- Sentry
- UptimeRobot