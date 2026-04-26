# Contributing to Glim

Thanks for your interest. Glim is a small project; the contribution process is intentionally light.

## Found a bug?

Open an issue on [GitHub](https://github.com/playglim/glim/issues/new?template=bug_report.yml). Reproduction steps and your environment help a lot.

## Want a feature?

Open an issue on [GitHub](https://github.com/playglim/glim/issues/new?template=feature_request.yml). Describe the problem first, then the solution if you have one in mind.

## Want to contribute code?

Local setup:

```bash
git clone https://github.com/playglim/glim.git
cd glim
cp .env.example .env
echo "SETTINGS_ENCRYPTION_KEY=$(openssl rand -base64 32)" >> .env
pnpm install
docker compose up -d postgres minio
pnpm --filter @playglim/server exec prisma migrate deploy
```

Then in three terminals:

```bash
pnpm --filter @playglim/server dev      # http://localhost:3001
pnpm --filter @playglim/editor-web dev  # http://localhost:5173
pnpm --filter @playglim/player-web dev  # http://localhost:5174
```

Tests: `pnpm test` (server tests need the docker stack up).

## Where to start

If you want to pick up something concrete, look for issues tagged `good first issue`. If nothing fits, open a discussion in the issue tracker first so we can size the work together.

## Communication

- Bugs and feature requests: GitHub Issues.
- Work-in-progress code: open a draft pull request early; it is the easiest way to get feedback.
