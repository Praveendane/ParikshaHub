import { makeEvent, runWithTrace, newTraceId, setTime } from "./index";

setTime(new Date("2026-12-10T10:00:00.000Z"));

const trace = newTraceId();
const event = runWithTrace(trace, () =>
  makeEvent({
    type: "PaymentSucceeded",
    version: 1,
    producer: "application-service",
    data: { applicantId: "A1" },
  })
);

console.log(event);
console.log("trace matches:", event.traceId === trace);
console.log("time is the fake time:", event.occurredAt === "2026-12-10T10:00:00.000Z");