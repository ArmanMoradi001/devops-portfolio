# QuickCloud

A static, responsive hosting-template site (7 HTML pages, local CSS/JS/fonts/images) with a
single PHP endpoint for the contact form. Currently served directly by nginx on a VPS;
being reshaped into a containerized DevOps portfolio project.

## Current state

| Path | Purpose |
| --- | --- |
| `index.html`, `about.html`, `features.html`, `pricing.html`, `hosting.html`, `domain.html`, `contact.html` | Static pages |
| `css/`, `js/`, `fonts/`, `images/` | Local assets |
| `contact.php` | Contact-form endpoint (posts via jQuery from `contact.html`) |

Run locally without containers:

```bash
python3 -m http.server 8080
# open http://localhost:8080/
```

The contact form needs PHP + an MTA, so it will report a configuration error until the
PHP service is running (see target architecture below).

## Target architecture (planned)

```mermaid
flowchart LR
    Internet --> Proxy

    subgraph edge["edge network"]
        Proxy["reverse proxy<br/>TLS termination"]
    end

    subgraph app["app network"]
        Web["nginx<br/>static site"]
    end

    subgraph backend["backend network (internal: true)"]
        PHP["php-fpm<br/>contact.php"]
        Mail["msmtp / MailHog<br/>mail delivery"]
    end

    Proxy --> Web
    Web -->|"fastcgi :9000"| PHP
    PHP --> Mail
```

The PHP container is attached **only** to the internal network, so it is never reachable
from the internet — only through nginx. This is what gives the custom networks, health
checks, persistent volumes, resource limits and environment variables a real purpose
instead of being decorative.

## Configuration

`contact.php` reads its settings from the environment:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `CONTACT_EMAIL` | yes | — | Address that receives contact-form submissions |
| `CONTACT_FROM` | no | `no-reply@quickcloud.local` | `From:` header address |
| `CONTACT_SUBJECT_PREFIX` | no | `QuickCloud` | Prefix for the email subject |

If `CONTACT_EMAIL` is missing or invalid, the endpoint fails with HTTP 503 and writes a
diagnostic to the PHP error log instead of silently pretending success.

The Google Maps key in `contact.html` is a **placeholder**. Inject a domain-restricted
key at build/deploy time; never commit a real key.

## Fixes already applied

- Removed `get_magic_quotes_gpc()` (removed in PHP 8.0) — handler now works on PHP 7.4–8.x.
- Replaced the hardcoded recipient with `CONTACT_EMAIL`.
- Added input validation, CR/LF header-injection stripping, a honeypot, honest HTTP status
  codes and error logging around `mail()`.
- Added client-side constraints and an AJAX failure handler so the submit button cannot get
  stuck on a network/server error.
- Added the previously missing `favicon.ico` and `apple-touch-icon.png`.
- Removed the exposed Google Maps API key from source.

Containerization steps (Dockerfile, Compose, volumes, networks, health checks, limits,
CI/CD) are tracked in a local, untracked planning file and are intentionally left as
hands-on work.
