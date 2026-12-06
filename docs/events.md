# Event and Queue Documentation

## RabbitMQ setup

The shared broker declares a durable topic exchange:

- Exchange: `parikshahub.events`
- Exchange type: `topic`
- Durable: `true`

Published messages are persistent JSON event envelopes. The publisher sets the AMQP message ID from `event.eventId`, the AMQP type from `event.type`, and headers for `traceId` and `version`.

The canonical envelope definition is in `packages/shared/src/events.ts`. The publisher implementation is in `packages/shared/src/broker.ts`.

## PaymentCompleted

**Purpose:** Notify the examination allocation worker that an application payment has completed.

- Routing key: `PaymentCompleted`
- Queue: `exam.payment-completed`
- Queue durability: `true`
- Consumer name used for inbox deduplication: `exam-allocation`
- Consumer: `workers/allocation-worker/src/consumer.ts`
- Prefetch: 20 messages

The consumer validates the event type and required data before creating an allocation request.

The consumer expects these data fields:

| Field | Meaning |
|---|---|
| `applicationId` | Application identifier |
| `paymentId` | Payment identifier |
| `amountPaise` | Payment amount in paise |
| `applicationNumber` | Human-readable application number |
| `preferredDistricts` | Candidate's preferred districts |
| `applicationCreatedAt` | Application creation timestamp |

The consumer uses an inbox record keyed by consumer and event ID to prevent duplicate event processing. The inbox insert and allocation-request insert occur in one database transaction. Successfully handled messages are acknowledged. Processing errors are negatively acknowledged and requeued.

## ApplicationCreated

The application creation route creates an `ApplicationCreated` event and writes it to the transactional outbox in the same database transaction as the application record.

The event data currently includes:

- `applicantId`
- `applicationId`
- `applicationNumber`
- `preferredDistricts`

This route-level outbox write is confirmed in `services/application-service/src/routes/applications.routes.ts`. Do not assume a downstream consumer unless one is implemented and configured.

## Scenario 10 rescoring jobs

Scenario 10 does not use the RabbitMQ exchange described above. Publishing a new answer-key version inserts affected candidate jobs into the `rescore_jobs` table in the results database. The scoring worker consumes those database-backed jobs.

This distinction is intentional in this implementation: payment-to-allocation uses RabbitMQ; answer-key revision and rescoring use persisted database jobs.

## Operational notes

- Keep the exchange and queue durable.
- Preserve persistent message publishing.
- Keep inbox deduplication when adding or changing consumers.
- Do not acknowledge a message before its database transaction succeeds.
- Review the event envelope definition in `packages/shared/src/events.ts` before changing event metadata or payload contracts.
