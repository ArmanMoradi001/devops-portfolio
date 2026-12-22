# DevOps Portfolio

A collection of hands-on DevOps projects covering containerization, CI/CD, deployment, infrastructure, and observability.

## Projects

| Project | Focus | Status |
| --- | --- | --- |
| [QuickCloud](projects/quickcloud/) | Docker Compose, PHP-FPM, PostgreSQL, GitHub Actions, VPS deployment, Prometheus, and Grafana | Deployed |

Each project has its own source, documentation, and project-specific CI workflow. GitHub Actions discovers workflows from the repository-level `.github/workflows/` directory, so workflow files are kept separate there and named for their project (for example, `quickcloud-ci.yaml`).

## Repository layout

```text
projects/
└── quickcloud/       # QuickCloud source, deployment config, tests, and README
.github/workflows/
└── quickcloud-ci.yaml
```

To explore a project, open its folder and start with its README.
