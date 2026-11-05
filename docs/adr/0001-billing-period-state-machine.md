# Billing period state machine

A **Billing period** moves through an explicit six-state machine rather than an ad-hoc
status field, because the monthly close has a mandatory human review gate and runs on a
failure-prone serverless cron.

States and transitions:

```mermaid
stateDiagram-v2
    [*] --> open
    open --> processing: cron or panel claims it
    failed --> processing: next daily cron or panel retry
    processing --> processing: reclaimed after 15 minutes
    processing --> failed: error
    processing --> pending_review: cron close succeeds
    processing --> approved: panel calculation succeeds
    pending_review --> approved: admin approves
    approved --> pending_review: admin undoes (full month only)
```

- **open** — period created, awaiting its close. The daily cron creates and claims it in the same
  run, so it rarely stays here.
- **processing** — cron is reading breakers, pricing, generating lines/CSV/PDF. Older than 15
  minutes means its function was killed: the period can be claimed again.
- **pending_review** — artifacts ready and emailed to the building admin, who must review before
  anything is entered in the expensas statement. A building has at most one per month, enforced by
  a partial unique index.
- **approved** — admin signed off; amounts are final. Unit PDFs can be downloaded.
- **exported** — reserved for "the admin downloaded the file or copied the amounts". No code sets
  it yet; existing code treats it as finished and not revertible.
- **failed** — an error occurred during `processing`; retryable back into `processing`.

## Why

- `processing` and `failed` are distinct so a cron timeout/error is retryable without losing
  the period or double-billing — required because buildings are processed in a serverless
  invocation under a time limit.
- `pending_review → approved` encodes the human gate on automated closes: Evon never presents a
  cron result as final until the admin approves it. The email to that admin attaches the
  unapproved CSV, and its subject says it is ready for review.
- A panel calculation goes straight to `approved` because the admin requested it directly. It can
  cover part of a month, so periods are unique per building + start + end. Approved partial periods
  cannot be reverted.

Reversing this later (e.g. collapsing states) would require touching the orchestrator, cron
retry logic, panel, and a data migration — hence recorded here.
