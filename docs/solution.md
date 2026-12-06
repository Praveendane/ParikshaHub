# ParikshaHub â€” Technical Solution

## 1. Overview

ParikshaHub is a government recruitment examination management platform prototype. It demonstrates application registration, examination-fee payment processing, deterministic centre allocation, admit-card generation, resumable scanning uploads, and answer-key revision with result rescoring.

The implementation is a locally runnable, scaled-down assessment prototype. It is not a production deployment or a validated 900,000-applicant load test.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Databases | PostgreSQL |
| Database access | Drizzle ORM |
| Messaging | RabbitMQ |
| Cache / infrastructure | Redis |
| Object storage infrastructure | SeaweedFS S3-compatible service |
| Workers | Node.js and TypeScript |
| Local infrastructure | Docker Compose |

## 3. Architecture

The platform is divided into independent services and background workers.

### Services

- Application Service: registers candidates, creates applications, processes payment callbacks, and publishes payment events through an outbox.
- Exam Service: manages districts, examination centres, allocation requests, admit-card jobs, admit cards, scan batches, and scan chunks.
- Results Service: manages candidate submissions, answer-key versions, scoring history, current results, and rescoring jobs.
- Scanning Hub Simulator: accepts and validates examination scan chunks and supports upload recovery.
- Payment Gateway Simulator: simulates successful payment callbacks for local testing.

### Background workers

- Payment Worker: supports payment-related asynchronous processing in the project architecture.
- Allocation Worker: consumes payment-completed events and allocates examination centres.
- Admit Card Worker: processes pending admit-card jobs.
- Scoring Worker: processes pending result and rescoring jobs.
- Notification Worker: reserved for notification processing.

### Event communication

The Application Service uses an outbox table to persist events alongside application/payment transactions. An outbox publisher forwards unpublished events to RabbitMQ.

Consumers use inbox records to avoid processing the same event more than once.

The main demonstrated event flow is:

`Application Service â†’ Outbox â†’ RabbitMQ â†’ Allocation Worker`

## 4. Implemented Assessment Scenarios

### Scenario 1 â€” Application registration and payment

- Candidates can register through the React frontend.
- The Application Service persists candidate and application records in PostgreSQL.
- The payment simulator generates a transaction reference and sends a signed callback.
- The Application Service verifies the HMAC signature.
- Payment processing is idempotent.
- Duplicate callbacks do not create duplicate payment records or duplicate payment-completed events.
- A successful payment changes the application status to `PAID`.
- A late success can upgrade a failed payment; a late failure cannot downgrade a successful payment.

**Verification:** Frontend registration and payment were completed successfully. PostgreSQL confirmed the new candidate's application status as `PAID`.

**Limitation:** The payment gateway is a local simulator, not a real payment provider.

### Scenario 2 â€” Deterministic examination-centre allocation

- Payment-completed events trigger allocation requests.
- Candidates are processed in deterministic order.
- District preferences are considered in order.
- Centres are selected using their centre codes.
- Database locking and conditional capacity updates protect centre capacity.
- Unique application allocation and conflict handling prevent duplicate assignments.
- Candidates without available preferred centres are marked `UNALLOCATED`.

**Verification:** The allocation worker assigned a paid candidate to HYD-001. Database checks confirmed the allocation and capacity count.

**Demo data:** Three districts, six centres, and a total seeded capacity of 12 candidates.

### Scenario 4 â€” Admit-card generation and recovery

- Successful allocations create admit-card jobs.
- The worker processes pending jobs transactionally.
- Admit-card numbers are deterministic.
- Unique constraints and conflict handling prevent duplicate cards.
- Failed or interrupted database transactions can be retried without creating duplicate cards.

**Verification:** Admit-card generation and retry behavior were tested. Reprocessing a completed job did not create another card.

**Limitation:** Recovery was demonstrated through a reset-and-retry test, not a literal process kill during an active transaction. PDF generation and external object-storage persistence are not yet implemented.

### Scenario 7 â€” Resumable examination scan uploads

- Scanning Hub creates batches using scanner ID and batch key.
- Each chunk is validated using SHA-256 checksums.
- Chunk indexes are unique within a batch.
- Repeated uploads with matching checksums are treated as duplicates.
- Conflicting duplicate chunks are rejected.
- Progress reports received and missing chunk indexes.
- Finalization verifies that all chunks exist and that the complete payload checksum matches the expected checksum.
- Repeated finalization is idempotent.

**Verification:** A three-chunk test uploaded chunks out of order, recovered the missing chunk, tested duplicate upload handling, and finalized the batch successfully.

**Limitation:** Chunk payloads are stored in PostgreSQL BYTEA for this prototype. SeaweedFS is included in infrastructure but is not yet integrated into the scanning upload path.

### Scenario 10 â€” Answer-key revision and result rescoring

- Candidate submissions are stored with exam and shift information.
- Answer keys are versioned.
- Publishing a revised key creates a new version and queues rescoring jobs.
- Scoring records are retained in result history.
- Current results are updated only when the processed answer-key version is newer.
- Duplicate processing does not create duplicate history records.

**Scoring rule used in the demo:** +4 for a correct answer, -1 for a wrong answer, and 0 for an unanswered question.

**Verification:** A candidate was scored against version 1 and rescored against version 2. Both historical results were retained, and the current result reflected version 2.

## 5. Reliability and Failure Handling

| Failure case | Implemented behavior |
|---|---|
| Duplicate payment callback | Idempotent payment processing |
| Late payment success/failure | Prevents successful payments from being downgraded |
| Duplicate event delivery | Inbox deduplication |
| Centre capacity contention | Transaction locking and conditional updates |
| Duplicate allocation | Unique application constraint |
| Admit-card retry | Transactional processing and duplicate protection |
| Interrupted scan upload | Missing-chunk progress and resumable upload |
| Duplicate scan chunk | Checksum-based duplicate handling |
| Incomplete scan batch | Finalization is rejected |
| Answer-key revision | Versioned history and rescoring jobs |
| Duplicate scoring job | Idempotent result-history insertion |

## 6. Database Design

The prototype uses separate PostgreSQL databases for application, examination, and results data.

Important data structures include:

- Application database: applicants, applications, payments, outbox, inbox.
- Examination database: districts, exam centres, allocation requests, allocations, admit-card jobs, admit cards, scan batches, scan chunks.
- Results database: candidate submissions, answer-key versions, result history, current results, rescore jobs.

Database constraints, indexes, transactions, and unique keys are used to enforce important consistency rules.


## 7. Running Locally

Start infrastructure with `docker compose up -d` from the project root. Install dependencies with `npm install`. Start the frontend from the frontend directory using `npm run dev`. The frontend is available at http://localhost:5173.

Backend services, simulators, and workers are started separately using their development scripts. Environment variables are stored in the root .env file. Build the frontend from its directory using `npm run build`.

**Startup limitation:** Docker Compose currently starts infrastructure dependencies only. Full one-command application orchestration is not implemented.

## 8. Scaling Strategy

A production deployment for approximately 900,000 applicants requires additional infrastructure and load testing. Potential improvements include multiple stateless API instances behind a load balancer, PostgreSQL connection pooling and index optimization, horizontal RabbitMQ consumer scaling, dead-letter queues, S3-compatible scan storage, asynchronous admit-card generation, CDN delivery, result caching, rate limiting, and monitoring of queue depth, worker failures, request traces, and database latency.

No claim of handling 900,000 concurrent applicants or two million first-hour result lookups is made without load-test evidence.

## 9. Current Limitations and Future Improvements

- Payment integration uses a local simulator; no real payment provider is connected.
- Real SMS and WhatsApp notification delivery is not integrated.
- Admit-card PDF generation and delivery are not implemented.
- Scanning Hub stores chunks in PostgreSQL BYTEA rather than SeaweedFS.
- Results rescoring uses a database-backed job queue rather than RabbitMQ.
- Literal worker crash-injection testing can be expanded.
- Authentication, role-based access control, and production security hardening require further work.
- Full end-to-end Docker orchestration is not yet configured.
- Production-scale load testing has not been completed.

## 10. Conclusion

ParikshaHub demonstrates core examination-management workflows and selected failure-handling requirements. Its implementation focuses on transactional consistency, idempotency, deterministic centre allocation, resumable uploads, versioned scoring, and asynchronous processing.

The current deliverable is a locally runnable assessment prototype. Production readiness requires additional integrations, security controls, infrastructure orchestration, monitoring, and load testing.
