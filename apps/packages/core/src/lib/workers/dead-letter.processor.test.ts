import type { Job } from "bullmq";
import type { Logger } from "pino";
import { expect, it, vi } from "vitest";
import { handleDeadLetterJob } from "./dead-letter.processor.js";

it("logs which booking a failed job was for, but no client details", () => {
  const log = { child: vi.fn(), info: vi.fn(), error: vi.fn() };
  const job = {
    id: "job-1", name: "stk-push", attemptsMade: 3,
    data: { bookingId: "b", paymentId: "p", phoneNumber: "254700000001", amount: 250, rawCallback: { PhoneNumber: 254700000001 } },
  };
  handleDeadLetterJob("payment", job as unknown as Job, log as unknown as Logger, new Error("failed"));

  const logged = log.error.mock.calls[0]?.[0];
  expect(logged).toMatchObject({ event: "dead_letter.job", jobId: "job-1", bookingId: "b", paymentId: "p", error: "failed" });
  expect(JSON.stringify(log.error.mock.calls)).not.toContain("254700000001");
});
