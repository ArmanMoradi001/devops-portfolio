# QuickCloud — Dockerized Static Website Infrastructure

A hosting-template website turned into a small, production-style DevOps project. The site
started as a static HTML/CSS/JS template with a single PHP contact form. It now runs as a
multi-container stack with a PostgreSQL-backed API, CI/CD to Docker Hub, a reverse proxy
with TLS, observability, and automated tests.

The goal of this repository is to demonstrate **how I build, containerize, test, deploy and
operate** a web application — not just how it looks.

---

## What this project demonstrates

| Area | Implementation |
| --- | --- |
| Containerization | Multi-stage Dockerfile for the static site; dedicated PHP-FPM image |
| Orchestration | Docker Compose with health checks, internal networking and resource limits |
| Configuration | `.env` / `.env.example`; secrets and credentials never committed |
| Data | PostgreSQL with a named volume, init schema and backup script |
| Backend | PHP API for registration, login, comments and contact email (msmtp/SMTP) |
| CI/CD | GitHub Actions: tests → image validation → build & push to Docker Hub |
| Deployment | VPS system nginx as TLS reverse proxy to the containerized app |
| Observability | Prometheus, Grafana, node-exporter and cAdvisor |
| Testing | 25 dependency-free Node tests + PHP CLI tests + HTTP integration tests |

---

## Architecture

```mermaid
flowchart LR
    User --> Proxy["VPS nginx<br/>TLS termination"]
    Proxy -->|127.0.0.1:8080| Web["web container<br/>nginx + static site"]
    Web -->|FastCGI :9000| PHP["php container<br/>PHP-FPM + API"]
    PHP -->|SQL :5432| DB[("db container<br/>PostgreSQL + pgdata volume")]
    PHP --> SMTP["SMTP provider<br/>via msmtp"]

    subgraph Monitoring
        P[Prometheus] --> G[Grafana]
        N[node-exporter] --> P
        C[cAdvisor] --> P
    end
```

- **web** — nginx serves minified HTML/CSS/JS from `out/site`, built in a `node:20-alpine`
  stage and copied into `nginx:1.27-alpine`.
- **php** — `php:8.3-fpm-alpine` with `pdo_pgsql` and `msmtp`. It serves `contact.php` and
  the JSON API under `/api/`.
- **db** — `postgres:16-alpine`, data in the `pgdata` named volume, schema from `db/init.sql`.
- **Monitoring** — Prometheus scrapes node-exporter, cAdvisor and the database host; Grafana
  visualizes it.

Only the reverse proxy is exposed to the internet. The PHP port and database port are never
published to the host.

---

## Repository layout

```
.
├── Dockerfile             # multi-stage build for the static web image
├── Dockerfile.php         # PHP-FPM + pdo_pgsql + msmtp image
├── docker-compose.yaml    # application + monitoring services
├── docker/
│   ├── nginx.conf.template    # nginx config (envsubst for SERVER_NAME)
│   └── php-entrypoint.sh      # builds msmtp config from env at startup
├── api/                   # register / login / comments / logout endpoints
├── db/init.sql            # database schema
├── scripts/build.js       # minification + build-info.json
├── scripts/backup-db.sh   # pg_dump helper
├── tests/                 # frontend, API, mail, database, hardening, HTTP tests
├── .github/workflows/ci.yaml
├── VERSION                # image release tag
└── prometheus.yaml        # scraping configuration reference
```

---

## Getting started (local)

Requirements: Docker, Docker Compose, Node.js, PHP CLI (for the PHP tests).

```bash
cp .env.example .env
# edit .env with your own values
docker compose up -d --build
docker compose ps
curl http://localhost:8080/healthz        # -> ok
```

The first database start creates the `users` and `comments` tables from `db/init.sql`.

Useful commands:

```bash
docker compose logs -f web php db
docker compose down                 # containers stop, pgdata volume survives
docker compose down -v              # also removes the database volume
```

---

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `HTTP_PORT` | Compose | Host port for the web container (default 8080) |
| `SERVER_NAME` | nginx | Server name rendered into the nginx config |
| `CONTACT_EMAIL` | PHP | Address that receives contact form submissions |
| `CONTACT_FROM` | PHP/msmtp | `From:` address |
| `CONTACT_SUBJECT_PREFIX` | PHP | Subject prefix |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_TLS` | msmtp | Outbound mail delivery |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | db + php | Database credentials |

`.env` is gitignored. `.env.example` is committed as the template.

---

## API

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/register.php` | POST | Create account (`email`, `password`) — passwords hashed with `password_hash()` |
| `/api/login.php` | POST | Start a session (`email`, `password`) |
| `/api/logout.php` | POST | Destroy the session |
| `/api/comments.php` | GET | List the 50 newest comments |
| `/api/comments.php` | POST | Add a comment (login required) |

All queries use PDO prepared statements. Credentials come from the environment.

---

## Testing

```bash
npm test                 # everything (needs PHP CLI for test:php)
```

Individual suites:

```bash
npm run test:frontend        # pages, local assets, no committed API key, JS syntax
npm run test:frontend-api    # forms and fetch wiring
npm run test:mail            # msmtp/entrypoint/Compose configuration
npm run test:database        # PostgreSQL service, volume, health check
npm run test:api             # API files, hashing, prepared statements, schema
npm run test:hardening       # health checks, resource limits, backup script
npm run test:php             # PHP handler via CLI with mail stubs
npm run test:backend         # HTTP integration against php -S
```

CI (`.github/workflows/ci.yaml`) runs these, validates both Dockerfiles with
`docker/build-push-action` (`push: false`), then builds and pushes tagged images to Docker Hub.

---

## Deployment

CI publishes two images to `armanmoradi001/quickcloud`:

- `web-latest` / `web-v<VERSION>`
- `php-latest` / `php-v<VERSION>`

On the VPS only `docker-compose.yaml` and `.env` are needed (the PHP code is inside the PHP
image):

```bash
mkdir -p /opt/quickcloud && cd /opt/quickcloud
# copy docker-compose.yaml here, create .env
chmod 600 .env
docker compose pull
docker compose up -d
```

VPS nginx reverse proxy:

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name example.com www.example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Do **not** use `try_files` in a proxied `location /` — it checks files on the VPS filesystem
and returns 404 before `proxy_pass` runs. TLS is managed with Certbot; only ports 80/443
should be open publicly.

---

## Backup

```bash
./scripts/backup-db.sh       # writes ./backups/quickcloud-YYYY-MM-DD-HHMM.sql
```

Dumps are gitignored. Restore with:

```bash
docker compose exec -T db psql -U quickcloud quickcloud < backups/<file>.sql
```

---

## CI/CD

1. `test` — all test suites (Node 24 + PHP 8.3).
2. `docker-check` — build both images without pushing.
3. `build` — log in to Docker Hub and push `web`/`php` images with `latest` and version tags.

Required GitHub secrets: `DOCKER_USERNAME`, `DOCKER_PASSWORD`.

---

## Notes / next improvements

- The Google Maps key in `contact.html` is intentionally a placeholder — inject a
  domain-restricted key at build time.
- `prometheus.yaml` is a reference for the Prometheus config mounted on the VPS under
  `~/promgrafnode/prometheus/prometheus.yml`.
- Potential follow-ups: dedicated app/monitoring networks, non-root Grafana/Prometheus
  containers, localhost-bound monitoring ports, CSRF tokens, rate limiting and scheduled
  backups.
