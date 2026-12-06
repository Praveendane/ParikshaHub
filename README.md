# ParikshaHub

A government recruitment examination management platform prototype built for the Algohire Technologies assessment.

## Technology Stack

- Frontend: React 19, TypeScript, Vite
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL 16
- ORM and migrations: Drizzle ORM
- Messaging: RabbitMQ
- Cache: Redis
- Object storage: SeaweedFS (S3-compatible)

## Project Structure

```text
parikshahub/
├── frontend/                  # React application
├── services/
│   ├── application-service/
│   ├── exam-service/
│   └── results-service/
├── workers/
│   ├── admit-card-worker/
│   ├── allocation-worker/
│   ├── notification-worker/
│   ├── payment-worker/
│   └── scoring-worker/
├── simulators/
│   ├── department/
│   ├── payment-gateway/
│   ├── scanning-hub/
│   ├── sms-vendor/
│   └── whatsapp-vendor/
├── packages/shared/
├── infrastructure/
├── tests/
├── docs/
├── docker-compose.yml
└── package.json
```

## Prerequisites

- Node.js 22 or later
- npm
- Docker Desktop with Docker Compose

## Environment Configuration

Create a local `.env` file in the project root.

Configure the required database, messaging, and payment settings. Use the variable names and values from your local development configuration. Never commit secrets or production credentials.

## Start Infrastructure

From the project root:

```powershell
docker compose up -d
```

This starts PostgreSQL, Redis, RabbitMQ, and SeaweedFS.

Services exposed locally:

| Component | Address |
|---|---|
| PostgreSQL | localhost:5434 |
| Redis | localhost:6379 |
| RabbitMQ | localhost:5672 |
| RabbitMQ Management | http://localhost:15672 |
| SeaweedFS S3 | http://localhost:8333 |
| SeaweedFS Admin | http://localhost:9333 |

## Install Dependencies

```powershell
npm install
```

## Run the Application

Open separate PowerShell terminals from the project root.

### Frontend

```powershell
npm run dev --prefix frontend
```

Frontend URL: http://localhost:5173/

### Application Service

```powershell
npm run dev --workspace @parikshahub/application-service
```

Default port: 4001.

### Results Service

```powershell
npx tsx services/results-service/src/index.ts
```

Port: 4003.

### Payment Gateway Simulator

```powershell
npm run dev --workspace @parikshahub/payment-gateway
```

Default port: 4020.

### Scanning Hub Simulator

```powershell
npx tsx simulators/scanning-hub/src/index.ts
```

Port: 4010.

### Scoring Worker

```powershell
npx tsx workers/scoring-worker/src/index.ts
```

Run each process in its own terminal. Other workers and services may require their respective startup configuration.

## Database Migrations

Application service:

```powershell
npm run db:migrate --workspace @parikshahub/application-service
```

Results service:

```powershell
npx drizzle-kit migrate --config=services/results-service/drizzle.config.ts
```

Ensure the required databases exist and the environment variables are configured before running migrations.

## Build and Type Check

TypeScript type checking:

```powershell
npm run typecheck
```

Frontend production build:

```powershell
npm run build --prefix frontend
```

Frontend build output is generated in `frontend/dist`.

## Assessment Scenarios

The prototype addresses these assessment scenarios:

1. Payment callback idempotency.
2. Deterministic examination-centre allocation.
4. Admit-card generation and retry handling.
7. Resumable examination scan uploads.
10. Answer-key revision and candidate result rescoring.

See [docs/solution.md](docs/solution.md) for architecture, implementation decisions, scenario details, assumptions, and limitations.

## Testing

The `tests/` directory contains scenario-specific scripts and verification utilities.

Run the relevant scripts using `npx tsx` from the project root. Check each script before execution for its required environment and running services.

## Current Scope and Limitations

- This is a local assessment prototype, not a production deployment.
- Infrastructure is started using Docker Compose; application processes are started separately.
- Production-scale capacity has not been established. Load-test results must be measured and reported separately.
- Object storage infrastructure is included, but scan-chunk persistence currently uses PostgreSQL.
- Some external integrations are represented by local simulators.
- Accessibility-aware centre allocation and production-grade operational recovery require further work.

## Security

- Keep `.env` out of version control.
- Do not commit credentials, tokens, or personal candidate data.
- Use local test data for assessment demonstrations.

## License

Created for the Algohire Technologies technical assessment.
