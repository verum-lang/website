---
id: "page:/blog/architecture-as-types"
slug: "/blog/architecture-as-types"
title: "When is a write really complete?"
description: "Verum’s architectural types can flag unexpected network access. To check whether version 42 survives a power cut, interrupt the write on either side of commit."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
---

# When is a write really complete? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum Engineering Blog](/blog) · 2 / 3 · *Published 2026-04-25 · Verum Team*

The client sees “Version 42 saved.” It refreshes the page and reads 42. Then the server loses power. After recovery the same client reads 41.

An AI agent has shortened the wait for a save. The handler now replies before the database confirms a durable commit. Both the handler and its test read through the same cache. The test gets faster too.

## What did the service promise? {#start-with-questions-the-system-must-answer}

Consider one document, one writer and no later edits. The service starts with version 41 on disk. The client sends new bytes with request key `k`. **Once the client receives success for 42, a fresh reader after recovery must get exactly those bytes as version 42.** We assume the storage system honours its durability guarantee across power loss.

The client may also time out. A timeout tells it nothing about whether the write committed. For this service, retrying `k` with the same bytes must return the same version if the write already committed. Reusing `k` with different bytes must fail.

## What the compiler can see {#what-the-compiler-actually-checks}

Architectural types separate permission to write from the writer’s promise. Save this declaration in `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

Verum’s architectural type system (ATS-V) records this requirement in the module’s `Shape`. The [reference](/docs/architecture-types/primitives) and [type declarations](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) distinguish capabilities a module requires from those it exposes. Omitting `requires` leaves this constraint unspecified. Writing `requires = []` explicitly rules out every capability checked against that list.

Suppose a helper starts sending an HTTP notification. During compilation, the [architectural analysis](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) propagates recognised operations through local calls and available imported summaries. If it detects outbound HTTP, the compiler issues a `CapabilityEscalation` warning for this declaration. An opaque foreign call may escape that analysis. Moving the reply earlier uses exactly the same capabilities as before.

## Three checks on a publisher {#three-axes-three-different-obligations}

Try each change separately to see [which check applies](/docs/architecture-types/orthogonality).

| Change | Where to look |
|---|---|
| Add outbound HTTP to a database writer | ATS-V compares inferred capabilities with the explicit `requires` list. |
| Read from storage inside a `pure fn` that calculates a version number | The function’s computational properties expose the conflict between `IO` and purity. |
| Call a function that declares `using [Database]` without supplying or forwarding that context | The context checker looks for a provider at the call site. |

A test double can supply `Database`, accept every write and forget everything at shutdown. All three checks can still pass.

## What counts as evidence? {#lifecycle-labels-must-follow-evidence}

Run `verum arch check publisher.vr --strict --format json`. Look for `example.publisher` in `modules`, with `annotated` set to `true` and the database name under `shape.requires`. This command checks the declaration. It accepts the example even though the file contains no writer.

Change only `Lifecycle.Definition` to `Lifecycle.Theorem("1.0")` and run it again. The command exits with an error and reports `CveIncomplete`. The declaration lacks a constructive witness, a verification strategy and an executable artefact. Even with those fields filled in, which proposition does the evidence establish?

A function contract such as “success implies queued” could be true in the faulty handler. The [verification pipeline](/docs/architecture/verification-pipeline) can only work with the postcondition supplied. A useful model relates the reply to the durable record for `k`, including its version and bytes.

## Crash the service on either side of commit {#architectural-analysis-has-a-model-boundary}

One transaction stores the bytes, updates the current version and maps `k` to 42. Hold the writer at each boundary and simulate loss of volatile state. Read through a new connection with an empty cache.

| Point of failure | Expected observation |
|---|---|
| Before commit, with 42 only in memory | Recovery shows 41. Any success already received for 42 is a defect. |
| After durable commit, before delivery of the reply | Recovery shows 42. Retrying `k` returns 42 without creating 43. |
| After delivery of success | Recovery shows 42 and the original bytes, even without a retry. |

For a negative control, deliberately reply at the first boundary. The test must fail there. A process restart may leave the operating system’s page cache intact. Testing power loss requires a harness that can discard unflushed writes.

## Read the audit report against the claim {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

From the project directory, run the [audit commands](/docs/architecture-types/audit-protocol) separately.

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

In `target/audit-reports/arch-corpus.json`, inspect `cogs`, `annotated_mount_count` for each entry and `violations`. This analysis follows resolved links among annotated modules. Files or annotations that fail to parse can be skipped. Check for the publisher and its expected dependencies before accepting a zero count.

The bundle can exit with an error and still write `target/audit-reports/bundle.json`. Even when `execution_status` is `completed`, inspect `checks_passed` and individual errors in `gates`. The bundle records `proof_status` as `no_bound_proof_evidence`. It supplies no proof that the deployed storage driver honours the commit boundary.

## The question to ask in review {#the-direction-less-annotation-stronger-correspondence}

Ask the agent to point to the operation that makes 42 recoverable and the first line that can send success. Then ask for the failing trace when those two steps trade places.

The [port number example](/blog/verum-examined) turns a boundary case into a contract. [The KT predictor example](/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) shows why one profitable merge cannot justify merging every pair of histories.
