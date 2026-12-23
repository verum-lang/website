---
id: "page:/blog/ai-agents-tests-and-proofs"
slug: "/blog/ai-agents-tests-and-proofs"
title: "Reviewing an AI patch that passes every input case"
description: "All eight assertions pass after a branch edit. Break one assertion instead and the proof still passes. Reproduce both outcomes in Verum."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
---

# Reviewing an AI patch that passes every input case {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum Engineering Blog](/blog) · 3 / 3 · *Published 2026-10-28 · Verum Team*

Try this review exercise with a coding agent. Ask whether it is safe to simplify `if ready && requested` to `if requested`. The obvious argument in favour is that a helper already checks `ready` when computing the result, and the tests cover every combination of the three Boolean inputs.

In the example below, the edited program really does pass all eight assertions. The verifier identifies a call that violates the helper's contract for two of those inputs. We can reproduce both results, then reverse the experiment by breaking just one assertion.

## A complete table of return values {#the-feedback-loop-can-validate-its-own-misunderstanding}

Save this [Verum example](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) as `contracted_transition.vr`. The entry point exercises every input to `publish` once. Publication here is just a Boolean decision. No message leaves the process.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Run the three commands separately so that a failure in one does not hide the next result.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

The program prints `contracted-transition: all input cases passed`. The [verification report](/docs/architecture/verification-pipeline) shows three proved functions and `main: no obligations`. Keep that last line in mind.

## Remove one guard {#more-execution-is-not-necessarily-more-discrimination}

Make just this change in `publish` and repeat all three commands.

```diff
-    if ready && requested {
+    if requested {
```

`check` succeeds. The interpreter prints exactly the same message. In the verification report, `finish` and `checked_finish` still pass. The failure is in `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Why is `accepted` missing from a counterexample to a function with three arguments? Substitute the two values the verifier gives us.

| `accepted` | Original path | Edited path | Both return |
|---|---|---|---|
| `false` | Skip the call | `checked_finish(false, false)` | `false` |
| `true` | Skip the call | `checked_finish(false, true)` | `false` |

Both calls violate `requires ready` before the value of `accepted` matters. In the interpreter run, evaluating `ready && accepted` in `finish` still produces `false`. That is exactly what the third and fourth assertions expect. Adding more rows to this table cannot distinguish the paths.

What if the agent deletes `requires ready` from both helpers? That changes what every caller may do. It also creates a new obligation. For `finish(false, true)`, the body yields `false` while `ensures result == accepted` demands `true`. A change to the contract needs its own review.

## Break the test instead {#the-evaluator-itself-can-be-wrong}

Restore the original branch. Change only the last assertion in `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

This time the interpreter stops on the assertion. The verifier still reports three proved functions and `main: no obligations`. The assertion asks for the wrong answer. None of the contracts on the three functions changed.

Here are the outcomes side by side. Each edit starts from the original file.

| Source | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Original | Pass | All eight pass | Three proved |
| Remove `ready &&` | Pass | All eight pass | Failed call precondition in `publish` |
| Invert the final assertion | Pass | Assertion fails in `main` | Three proved |

These two small edits test the review procedure itself. If your automation accepts either one, you can tell which observation went missing.

## Inspect the evidence for a single declaration {#the-verum-workflow-we-want-to-make-ordinary}

There is a second way to examine the call. It needs `jq` and the separate [native source replay worker](/docs/tooling/native-proof-replay). Run the following block in a separate directory for each version of `contracted_transition.vr` to keep all three reports.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

For the original file, the result is `verified` with `accepted` set to `true`. The selected function has eight input cases. The report lists five obligations. Three are `function_contract` entries. The two `body_call` entries describe the calls from `publish` to `checked_finish` and from `checked_finish` to `finish`. These are two call sites in the source. The two rows in our table are different inputs reaching the same site.

The changed branch yields `rejected`, `accepted` set to `false` and diagnostic code `type_mismatch`. The message names the `BodyCall` obligation in `publish`. The source had already passed `verum check`. The mismatch here arose while the native checker was checking a proof.

The file with the inverted assertion still yields `verified`. Look at `source.sha256` and `source.span.sha256` in the full reports. The file hash changed, while the hash of the selected declaration stayed the same. `main` calls `publish`. Checking `publish` and the helpers it reaches does not check the expectations of its caller.

## What to request from an agent {#what-exists-and-what-remains-to-build}

All three worker processes exited with code 0, including the one that rejected the proof. Keep the request and the full response alongside the exact source, tool identity and exit status. Check the selected declaration and verdict. If a negative test was meant to expose a bad call, insist on the diagnostic for that call. Unsupported syntax or a resource limit leaves the experiment unresolved.

For this patch, ask the agent to show how the guard establishes `ready` at the call site. The original guard does. The proposed replacement cannot. Either row above is enough to explain why the patch should be declined even though every return value matches.

[The port example](/blog/verum-examined) tests whether a contract captures the whole requirement. [The recovery example](/blog/architecture-as-types) shows how two retries can produce the same version number by doing different work.
