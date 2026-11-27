# Reload and save-failure recovery

This is a narrow follow-up to the first-run candidate `0.2.0-rc.1` at `f728878`. Preserve the project format, existing browser data, export contracts and first-run behavior. Root owns this design and acceptance; Sol owns storage, workspace lifecycle and regression tests; Luna owns the two small accessibility corrections and user-facing documentation.

## Problem and boundary

The existing atomic IndexedDB owner/revision check protects against stale writes. Its best-effort `pagehide` release can be interrupted by document teardown, leaving a saved project read-only on ordinary reload. An elapsed timeout cannot prove that an old tab is gone: it may be hidden, frozen or suspended. Never reclaim based on heartbeat age, visibility, a broadcast response deadline or a reused session-storage token.

## Optional owner-lifetime witness

Use an exclusive Web Lock tied to a fresh, unique writer token. Acquire it before publishing a corresponding owner marker in the project guard. The lock callback remains pending for that writer's lifetime; it is not a project-wide exclusion lock. Atomic IndexedDB ownership and revision comparisons remain the authority for every save, including explicit takeover.

When opening a project owned by another writer, automatic recovery is permitted only for a guard explicitly marked with this protocol. Acquire the previous owner's lock using `ifAvailable`, and keep the probe lock held while an IndexedDB transaction compares the previously observed owner, revision and marker. Claim only the still-matching record, using a new owner whose own lifetime lock is already held. An unavailable probe means the old writer may still be active. A changed guard means the observation is stale. Neither permits forced recovery.

Legacy guards, unavailable Web Locks and failed lock requests keep the existing read-only/manual recovery path. Merely detecting the API does not justify a marker. A successful save must retain its marker. Never use `query()` as proof of liveness, never use `steal`, and never reuse a released writer token.

Stop accepting work for a writer before releasing its witness. Drain or fence queued writes and clear its ownership when possible. Do not release on blur, hidden visibility or a persisted BFCache `pagehide`. Unexpected loss of a held witness must prevent further saves and preserve the local view. Switching, cancellation and teardown must not leak an acquired witness or release a different active session.

These lifecycle semantics follow the [Web Locks specification](https://www.w3.org/TR/web-locks/): the callback's pending promise holds the lock, and document teardown terminates its locks. This optional optimization does not make browser storage durable or replace portable project backups.

## Save failure

Wait for transaction abort before reporting failure so the original request or transaction error is available. A simulated quota failure and an abort after writes have run must leave the previous project, image bytes, index, active-project setting, guard revision and in-memory writer revision unchanged. The unsaved local snapshot must remain exportable. Once the cause is removed, Retry save must persist it with exactly one revision increment.

Use specific quota guidance only for `QuotaExceededError`. Other failures retain actionable backup guidance and the available error. No automatic deletion, overwrite or storage clearing is authorized.

## Verification requirements

- A marked live writer remains exclusive; a closed writer can be reclaimed with a fresh token.
- Two concurrent recoveries cannot both become writers; a probe must not overwrite a changed guard.
- Legacy/unavailable/rejected-lock cases remain conservative, and explicit takeover still fences old queued saves.
- Releasing or unexpectedly losing a witness invalidates its writer; cleanup and failed validation release acquired locks.
- Injected quota/abort failures preserve all stores and permit retry; export/reimport retains local changes and images.
- Existing tests, production build, example validation and a clean source-archive installation pass.
- Real-browser reload, close/reopen and two-tab acceptance remain a separate requirement. Windows Computer Use was blocked on 10 November 2026 before the first page capture because it could not confidently determine the browser URL for policy enforcement. Do not bypass that block or count deterministic tests as real-browser acceptance.

Firefox and WebKit were not found in the inspected local installations/runtime paths. Previous first-run Chromium evidence remains historical evidence for `0.2.0-rc.1`, not acceptance of this follow-up.
