---
id: "page:/blog"
slug: "/blog"
ogType: "website"
title: "Verum Engineering Blog"
description: "Engineering notes on testing Verum scripts, tracing lost writes and checking contracts in code written by AI agents."
---

# Verum Engineering Blog {#verum-engineering-blog}

Which check would catch a one-line mistake? We change a Verum program, follow the calls and see exactly what the tests and proofs cover.

## [AI agents, eight correct answers and one broken contract](/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum Team*

An agent changes a branch. All eight outputs still match. Inspect the calls along the way to find the precondition the tests missed.

## [When is a write really complete?](/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum Team*

Version 42 is saved. After a restart, the reader gets 41. Trace the acknowledgement through the storage layer and decide where a crash test belongs.

## [What can Verum prove about a port number?](/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum Team*

A service accepts port 443 but rejects 65535. Run the script, change one comparison, then ask the verifier which input breaks the contract.
