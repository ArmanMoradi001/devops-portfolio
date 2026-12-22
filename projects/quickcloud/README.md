# QuickCloud | DevOps Portfolio Project

QuickCloud is a small hosting website used to demonstrate the delivery and operation of a containerized web application. The original static template has been extended with a PHP contact endpoint, a PostgreSQL-backed account and comments API, automated checks, container image publishing, and a monitoring stack.

The project is deployed on a VPS. This repository describes the implementation and provides reproducible deployment configuration; host-specific TLS, monitoring mounts, and DNS settings must be supplied by the operator.

All commands below assume the current directory is `projects/quickcloud` within the portfolio repository.

## DevOps work demonstrated

- **Containerization:** a multi-stage build creates a minified static site and serves it with Nginx; a separate PHP-FPM image includes the PostgreSQL PDO extension and `msmtp`.
- **Service orchestration:** Docker Compose runs the web, PHP, PostgreSQL, Prometheus, Grafana, node-exporter, and cAdvisor services on a bridge network.
- **Runtime configuration:** application and SMTP settings are passed through environment variables. `.env` is ignored by Git; `.env.example` is a starting template.
- **Data persistence:** PostgreSQL uses a named volume and initializes its schema from `backend/db/init.sql` on first startup. A `pg_dump` backup helper is included.
- **CI/CD:** GitHub Actions runs automated checks, verifies both Docker builds, then builds and publishes web and PHP images to Docker Hub with `latest` and version tags.
- **Deployment and TLS:** the web container binds to loopback on the VPS and is intended to sit behind the host's Nginx reverse proxy, where TLS is terminated.
- **Observability:** Prometheus is configured to scrape Prometheus, node-exporter, cAdvisor, and a host exporter endpoint; Grafana provides dashboards.
- **Testing:** Node's built-in test runner covers frontend assets, API wiring, configuration, database and hardening expectations, and HTTP behavior. PHP CLI tests exercise the contact handler.

## Architecture

```mermaid
flowchart LR
    U[Internet users] -->|HTTPS| HN[VPS Nginx reverse proxy<br/>TLS termination]
    HN -->|127.0.0.1:8080| W[web<br/>Nginx + static output]
    W -->|FastCGI :9000| P[php<br/>PHP-FPM + API]
    P -->|PostgreSQL :5432| DB[(db<br/>PostgreSQL + pgdata volume)]
    P -->|SMTP| Mail[SMTP provider]

    subgraph Monitoring
      NE[node-exporter] --> PR[Prometheus]
      CA[cAdvisor] --> PR
      HE[Host exporter<br/>configured endpoint] --> PR
      PR --> GF[Grafana]
    end
```

### Request and service flow

1. The VPS Nginx instance handles public HTTP/HTTPS and forwards requests to `127.0.0.1:${HTTP_PORT}` (default `8080`).
2. The `web` container serves generated static files and forwards `.php` requests to PHP-FPM.
3. The `php` container handles the public `/contact.php` route and `/api/` endpoints. It connects to PostgreSQL over the Compose network and sends contact email through `msmtp` when SMTP settings are supplied.
4. PostgreSQL stores its data in the `pgdata` named volume. The initialization SQL is applied only when the data directory is first created.

## Technology and repository map

| Path | Purpose |
| --- | --- |
| `Dockerfile` | Node build stage followed by the production Nginx image |
| `Dockerfile.php` | PHP 8.3 FPM image with `pdo_pgsql` and `msmtp` |
| `docker-compose.yaml` | Application and monitoring service definitions |
| `docker/nginx.conf.template` | Container Nginx config, health endpoint, static caching, and PHP-FPM routing |
| `docker/php-entrypoint.sh` | Builds an `msmtp` config from runtime environment variables |
| `scripts/build.js` | Minifies HTML, CSS, and JavaScript into `out/site` and writes build metadata |
| `site/` | Source pages, stylesheets, scripts, fonts, and images |
| `backend/api/` | Registration, login, logout, and comments endpoints |
| `backend/contact.php` | Contact form handler |
| `backend/db/init.sql` | Initial PostgreSQL tables and relationships |
| `scripts/backup-db.sh` | PostgreSQL dump helper using Compose credentials |
| `tests/` | Node and PHP test suites |
| [`../../.github/workflows/quickcloud-ci.yaml`](../../.github/workflows/quickcloud-ci.yaml) | This project's test, Docker build validation, and image publishing workflow |
| `prometheus.yaml` | Prometheus scrape configuration reference |
| `VERSION` | Version used for published image tags |

## Run locally

### Requirements

- Docker Engine and Docker Compose plugin
- Node.js 24 for the same test runtime used by CI
- PHP 8.3 CLI for the PHP and HTTP tests

### Start the stack

```bash
cp .env.example .env
# Edit .env and replace all example credentials and SMTP values.
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:8080/healthz
```

The health endpoint should return `ok`. The first database initialization creates the `users` and `comments` tables. Updating `backend/db/init.sql` later does not migrate an existing database volume.

Useful operations:

```bash
docker compose logs -f web php db
docker compose pull
docker compose up -d
docker compose down       # Keeps the pgdata volume
docker compose down -v    # Removes named volumes, including database data
```

## Configuration

| Variable | Purpose |
| --- | --- |
| `HTTP_PORT` | Host loopback port for the web container (default `8080`) |
| `SERVER_NAME` | Server name rendered into the container Nginx config |
| `CONTACT_EMAIL` | Contact form recipient |
| `CONTACT_FROM` | Sender address used by the contact handler and `msmtp` |
| `CONTACT_SUBJECT_PREFIX` | Contact email subject prefix |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_TLS` | Outbound SMTP configuration |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL database and credentials |

Create `.env` from `.env.example` and use unique values in every real deployment. The sample values are placeholders, not production credentials.

## CI/CD workflow

The workflow in [`../../.github/workflows/quickcloud-ci.yaml`](../../.github/workflows/quickcloud-ci.yaml) is triggered by pushes and pull requests targeting `main` when QuickCloud files change. Its jobs are ordered as follows:

1. **`test`** installs Node 24 and PHP 8.3, then runs the test suites.
2. **`docker-check`** builds both Dockerfiles with `push: false` after tests pass.
3. **`build`** logs in to Docker Hub, reads `VERSION`, then builds and pushes the web and PHP images.

The image tags are:

- `armanmoradi001/quickcloud:web-latest` and `web-v<VERSION>`
- `armanmoradi001/quickcloud:php-latest` and `php-v<VERSION>`

Configure the GitHub Actions secrets `DOCKER_USERNAME` and `DOCKER_PASSWORD` for publishing. Since the publishing job is in the workflow triggered by both pushes and pull requests, review that trigger and secret availability against your repository policy before relying on it for automated releases.

## Deploy to a VPS

The Compose file binds the application to loopback, leaving public ingress to the VPS Nginx reverse proxy. To run Compose from a deployment directory, provide at least:

- `docker-compose.yaml`
- `backend/db/init.sql` (mounted into PostgreSQL at startup)
- a protected `.env` file
- any host paths referenced by the monitoring service mounts, configured for that server

Example:

```bash
sudo mkdir -p /opt/quickcloud/backend/db
cd /opt/quickcloud
# Copy docker-compose.yaml and backend/db/init.sql into this directory,
# preserving the backend/db/init.sql relative path (or update the Compose mount).
# Copy scripts/backup-db.sh too if you want to run the backup helper here.
# Create .env using .env.example as a reference.
chmod 600 .env
docker compose pull
docker compose up -d
```

Example host Nginx server blocks (replace the domain and certificate paths):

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

Manage certificates separately (for example, with Certbot), and allow only the required public web ports in the host firewall. The Compose file publishes monitoring ports (`3000`, `8081`, `9090`, and `9100`) without a loopback host binding, so restrict access to those ports at the host firewall or change their bindings before exposing this stack on a public server.

## Monitoring

The Compose stack includes Prometheus, Grafana, node-exporter, and cAdvisor. `prometheus.yaml` is a reference configuration and currently includes a server-specific address for cAdvisor (`213.176.120.10:8081`) and a host exporter target (`213.176.120.10:9182`). Replace these targets with endpoints appropriate for your environment before using the file elsewhere. The Compose configuration mounts Prometheus and Grafana data/configuration from host paths under `~/promgrafnode`; create and verify those paths on the server.

For a public deployment, protect or firewall the monitoring interfaces. The application service network currently also includes the monitoring services, so adjust network boundaries to match the isolation requirements of your environment.

## Back up and restore PostgreSQL

Run the backup helper from the project or deployment directory containing `.env` and `docker-compose.yaml`:

```bash
./scripts/backup-db.sh
```

It writes a timestamped SQL dump to `./backups/`, a directory ignored by Git. Restore a dump with the database role and database configured in `.env`:

```bash
docker compose exec -T db sh -c 'exec psql -U "$POSTGRES_USER" "$POSTGRES_DB"' < backups/<dump-file>.sql
```

The backup script is a manual helper; scheduling, off-host storage, retention, and restore drills need to be configured separately for an operational backup policy.

## Tests

Run the complete suite:

```bash
npm test
```

Run individual groups:

```bash
npm run test:frontend       # Static page/assets and source checks
npm run test:frontend-api   # Frontend form/API integration wiring
npm run test:mail           # Mail and entrypoint configuration
npm run test:database       # PostgreSQL Compose configuration
npm run test:api            # API and schema checks
npm run test:hardening      # Health checks, resource limits, backup helper
npm run test:php            # Contact handler through PHP CLI
npm run test:backend        # HTTP integration against PHP's built-in server
```

These tests validate the checked-in code and configuration. The backend suite uses PHP's built-in development server and a local mail stub; it does not validate a live VPS, real SMTP delivery, or production monitoring connectivity.

## API overview

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/register.php` | POST | Create an account using an email and password |
| `/api/login.php` | POST | Start a session |
| `/api/logout.php` | POST | End a session |
| `/api/comments.php` | GET | Return recent comments |
| `/api/comments.php` | POST | Add a comment for an authenticated user |

The PHP API uses PDO prepared statements and hashes account passwords with PHP's password hashing functions.

## Known configuration notes

- The Google Maps key in `contact.html` is a placeholder. Supply a key restricted to the required domains if that feature is used.
- Monitoring scrape targets and mount paths are currently tied to a specific VPS layout; update them for another host.
- The contact endpoint uses a honeypot field and basic validation, while rate limiting and CSRF protection are not implemented in the checked-in application.

## License

The project is released under the MIT License; see [`LICENSE`](LICENSE). Third-party libraries, fonts, images, and template assets included in `site/` may be subject to their own licenses and terms.
