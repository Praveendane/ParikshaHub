# Local Operations Guide

## Scope
This guide describes the local assessment prototype, not a production deployment.

## Prerequisites
- Node.js and npm
- Docker Desktop with Docker Compose
- PostgreSQL client tools
- Root .env file configured; never commit or expose its secrets.

## Start infrastructure
Run from the repository root:
docker compose up -d
docker compose ps

Services: PostgreSQL (5434), RabbitMQ (5672, management 15672), Redis (6379), SeaweedFS (8333, 9333).
Docker Compose starts infrastructure only, not the complete application stack.

## Database migrations
npx drizzle-kit migrate --config=services/results-service/drizzle.config.ts
Use each database service's own migration configuration.

## Start application processes
Run each command in a separate PowerShell terminal from the repository root:

Application: npx tsx services/application-service/src/server.ts
Results: npx tsx services/results-service/src/index.ts
Payment simulator: npx tsx simulators/payment-gateway/src/index.ts
Scanning hub: npx tsx simulators/scanning-hub/src/index.ts
Frontend: npm run dev --prefix frontend
Frontend URL: http://localhost:5173/
Workers have separate entrypoints and are not started automatically.

## Health checks
http://localhost:4001/health
http://localhost:4003/health
http://localhost:4010/health
http://localhost:4020/health

## Build and type checks
npm run typecheck
npm run build --prefix frontend

## Scenario verification
npx tsx tests/run-assessment-scenarios.ts
The current runner automates the scanning-hub scenario only.
Scenario 7 stores scan bytes in PostgreSQL BYTEA; SeaweedFS is not the scan storage backend.

## Troubleshooting
Use docker compose ps and docker compose logs postgres or docker compose logs rabbitmq to inspect infrastructure.
Check service ports before stopping processes.
Payment signature verification uses HMAC-SHA256 and the raw request body. Do not disable verification.
Scan uploads require all chunks and a valid SHA-256 checksum before finalization.

## Known limitations
- Local assessment prototype, not a production deployment.
- Compose starts infrastructure only.
- Scan storage uses PostgreSQL BYTEA, not SeaweedFS.
- The scenario runner does not automate every assessment scenario.
- No 900,000-candidate load-test result is claimed. Report only measured test results and environment details.
