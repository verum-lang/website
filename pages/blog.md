---
id: "page:/blog"
slug: "/blog"
title: "Verum Engineering Blog"
description: "Three investigations in Verum, from a boundary error in a script to a lost write and a contract violation that passes every output test."
---

# Verum Engineering Blog {#verum-engineering-blog}

Where can a defect slip through a successful check? Follow three investigations, starting with a script you can run. Each article changes one thing and shows what you would need to observe to catch it.

## [What can Verum prove about a port number?](/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum Team*

A service accepts port 443 but rejects 65535. Run the script, change one comparison, then ask the verifier which input breaks the contract.

## [When is a write really complete?](/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum Team*

Version 42 is saved. After a restart, the reader gets 41. Trace the acknowledgement through the storage layer and decide where a crash test belongs.

## [AI agents, eight correct answers and one broken contract](/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum Team*

An agent changes a branch. All eight outputs still match. Inspect the calls along the way to find the precondition the tests missed.
