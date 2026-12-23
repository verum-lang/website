---
id: "page:/blog"
slug: "/blog"
ogType: "website"
title: "Verum Engineering Blog"
description: "The Verum language, how it evolves and how people use it."
---

# Verum Engineering Blog {#verum-engineering-blog}

The Verum language, how it evolves and how people use it.

## [Reviewing an AI patch that passes every input case](/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum Team*

All eight assertions pass after a branch edit. Break one assertion instead and the proof still passes. Reproduce both outcomes in Verum.

## [The cache says 42. What survives a restart?](/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum Team*

Move one line in a Verum test to acknowledge a write too early. Then lose just the request key and see why a retry would create version 43.

## [Why Verum accepts port zero in one place and rejects it in another](/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum Team*

Compare two standard library calls, catch a mistake at 65535 and see why a verifier can accept a function that rejects every port.
