## Team
- HILMI HAIKAL BIN HASAN
- NOOR FATIN AQILAH BINTI AMAT ROSLAN
- WAN ALIEF AIMAN BIN WAN AZLAN
- SHAH MUHAMMAD AIZAT BIN SHAH NUZI

# Kopitiam & Warung Quick-Order

Mobile ordering for a small F&B stall: customers browse the daily menu, order with a pickup time and track status; staff mark items sold out and move orders through PENDING > PREPARING > READY > COLLECTED.

## Architecture

```
[MIT App Inventor app] --HTTP/JSON--> [api: Node.js/Express :3000] --internal network--> [db: PostgreSQL 16]
                                              |                                              |
                                        /health endpoint                          named volume: pgdata
```

- `mobile/` App Inventor project (`.aia`). The app calls the API with the Web component.
- `backend/` REST API (Express). Business rules live in `backend/src/logic.js`.
- `db/init.sql` creates tables and seeds the menu the first time the volume is created.
- The database has no published port. Only the API can reach it (internal `backend` network).

## Requirements

- Docker Desktop (Compose v2)
- VS Code with Git (to push changes)
- MIT App Inventor + the MIT AI2 Companion app on an Android phone on the same Wi-Fi

## Environment variables

Copy `.env.example` to `.env` and fill in values. `.env` is in `.gitignore` and must never be committed.

| Variable | Purpose | Example |
| --- | --- | --- |
| `DB_USER` | Postgres user | `kopitiam` |
| `DB_PASSWORD` | Postgres password (secret) | `a-strong-password` |
| `DB_NAME` | Database name | `kopitiam` |
| `API_PORT` | Port the API listens on | `3000` |

In GitHub Actions, `DB_USER` and `DB_PASSWORD` are **repository secrets**; `DB_NAME` and `API_PORT` are **repository variables**.

## Run locally (Docker Compose lifecycle)

```bash
docker compose up -d --build       # build and start (waits for DB healthcheck)
docker compose ps                  # both services should be "healthy"
docker compose logs -f api         # follow API logs
docker compose down                # stop and remove containers (data is KEPT in the volume)
docker compose up -d               # start again: menu and orders are still there
docker compose down -v             # stop AND delete the volume (wipes all data)
```

Check it works: open http://localhost:3000/health and http://localhost:3000/menu

Run the end-to-end test (order flow + sold-out race) against the live stack:

```bash
docker compose exec api node scripts/e2e.js
```

## API

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | | API + database status (200 or 503) |
| GET | `/menu` | | Menu with price, stock, soldOut |
| PUT | `/menu/:id/availability` | `{"available": false, "stock": 0}` | Staff toggles availability |
| POST | `/orders` | `{"customerName":"Ali","pickupInMinutes":15,"items":[{"menuItemId":1,"qty":2}]}` | Place order |
| GET | `/orders` | | Latest 50 orders |
| GET | `/orders/:id` | | One order with items |
| PUT | `/orders/:id/status` | `{"status":"READY"}` | Update status |

Errors return `{"error": "CODE", "message": "..."}`: 400 invalid input, 404 not found, 409 sold out, 503 database down.

## Tests and CI/CD

```bash
cd backend && npm ci && npm run lint && npm test
```

`.github/workflows/ci.yml` runs on every pull request and push to `main`:

1. **Lint & Unit Tests**: ESLint + unit tests for order totals, sold-out rejection, invalid qty/pickup.
2. **Container Build & Integration Check**: validates config, builds the image, starts Compose, checks `/health`, runs the e2e order flow.
3. **Mobile Build Artifact**: checks the `.aia` file and uploads it as a workflow artifact.
4. **Publish** (main only): pushes `ghcr.io/<owner>/<repo>/api:sha-<commit>` and `:latest` to GitHub Container Registry.

## Branch workflow

`main` is protected. Work on a feature branch, open a pull request, get 1 approval and green CI, then merge.

## Known limitations

- No login: anyone with the app can use staff functions.
- Plain HTTP on the local network; production would need HTTPS.
- The phone must be on the same Wi-Fi as the laptop running Docker, using the laptop's IP address.
- The APK is built manually in App Inventor (no command-line build), so CI checks and stores the `.aia` source.

## Troubleshooting (tested on Windows 11)

- **Use Git Bash on Windows:** commands such as `cp .env.example .env` work as written in Git Bash. Docker Desktop must be open and show "Engine running" before running `docker compose`.
- **Phone cannot reach the API on Wi-Fi (page keeps loading or times out):** some Wi-Fi networks block device-to-device traffic (client isolation). Connecting the laptop and phone to a phone hotspot fixed it. Test first with `http://<laptop-IP>:3000/health` in the phone browser.
- **Server address changes:** the laptop IP changes whenever the network changes. Run `ipconfig` again and update the server address in the app.
- **`git push` returns 403:** the GitHub account used by Git must be the one that accepted the collaborator invitation. Remove old GitHub credentials in Windows Credential Manager and sign in again with the correct account.
