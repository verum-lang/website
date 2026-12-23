---
id: "page:/blog/ai-agents-tests-and-proofs"
slug: "/blog/ai-agents-tests-and-proofs"
title: "AI agents, eight correct answers and one broken contract"
description: "How to review an AI agent’s patch in Verum when every output looks right. Trace a call, test a precondition and replay the proof against the exact claim."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
---

# AI agents, eight correct answers and one broken contract {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum Engineering Blog](/blog) · 3 / 3 · *Published 2026-10-28 · Verum Team*

Give a coding agent a function with three Boolean inputs. Ask it to test every combination. It can produce a complete truth table, compare every cell against an independently written specification and still miss a bug.

Here is a review exercise built around [a small Verum example](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr). The interesting question is what you would ask the agent to record **in addition to the return value**.

## The missing question in a perfect truth table {#the-feedback-loop-can-validate-its-own-misunderstanding}

The function `publish(ready, requested, accepted)` should return true exactly when all three inputs are true. If `ready && requested` holds, it calls `checked_finish(ready, accepted)`. Otherwise it returns false. The helper calls `finish`, whose body computes `ready && accepted`. Both helpers require `ready`.

Imagine a patch that simplifies the branch condition to `requested`. The author argues that `finish` checks readiness anyway. Expand the Boolean expressions on paper and the author is right about every output. The patch also allows a caller to enter a helper outside its declared domain.

## Change one condition and follow the call {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

Take `(false, true, true)`. The original branch returns false immediately. The edited branch calls `checked_finish(false, true)`. Evaluating the bodies as Boolean formulas still gives false. An execution that enforces preconditions can stop at the call.

Ask the agent for a test that distinguishes these paths. A trace can record whether the helper ran. A stronger check asks whether every reachable call satisfies its precondition. The [source replay tests](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs) inspect five obligations for this example, one contract per function and one precondition at each of the two call sites. Counting outputs alone misses that second dimension.

## Who can change the acceptance criterion? {#a-green-target-can-move-while-the-agent-is-pursuing-it}

An agent could repair the failing check by removing `requires ready`. That grants every caller a new right. A future implementation of `finish` might already assume readiness when it opens a resource. The reviewer responsible for the contract should decide whether to extend the domain and examine all implementations that rely on it.

We ask for the change to the contract in a separate diff. A few lines showing what callers may now do often tell us more than a page of generated tests.

## Keep a failure that future versions can reproduce {#repositories-evolve-their-obligations-must-survive}

Keep the original input and the reason it mattered. If a refactor inlines the helper, an assertion about its name expires. The underlying rule might survive as “no publication until ready”. To justify that wording, point to the operation that actually publishes. This Boolean example has no storage and makes no durability guarantee.

## Read the evidence behind the report {#the-report-is-another-artifact-to-verify}

For a negative control, record where the rejection occurred. A missing import can make the process exit unsuccessfully before the checker ever sees the call. Save the exact source, selected declaration, tool identity, command, exit status and complete response. Another reviewer should be able to repeat the run and find the same obligation.

## A restart makes the distinction visible {#why-stateful-systems-expose-the-weakness}

Suppose a service promises that an acknowledged version survives a restart. Pause the writer between enqueue and commit. If the service acknowledges the version, stop the process, reopen the store and read that version by its identifier. Observing a successful enqueue would miss the loss. A service that never acknowledges anything would also escape this check. A separate progress requirement must say when a healthy writer owes the client a reply.

## What we learned working with SYNARC {#lessons-from-an-agent-developed-learning-system}

Our work with [SYNARC](https://synarc.ai) brought up the same review problem in a learning system. Three small examples show how the choice of observation changes the conclusion.

### When does it pay to merge two histories? {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Consider the binary Krichevsky–Trofimov (KT) predictor. It starts each symbol with half a count. Let `Q` be the probability it assigns to an ordered word. Encoding two words separately resets the counts between them. Joining them carries the first word’s counts into the second.

For a fixed weight of one third, joining wins when the ratio of joint to separate probabilities exceeds three. Take sixteen zeros followed by either sixteen zeros or sixteen ones. The [Lean model](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean) derives both ratios from the sequential predictor.

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

Each complete sequence has probability `2⁻³²` under the same fair, independent coin tosses. The first earns back the price. The second loses even before the price is charged. This loss persists for opposite runs of any positive length `n`. After `j` ones, the next one has the same numerator `j + 1/2` in both predictors, but the joined denominator is `n + j + 1` instead of `j + 1`. Every factor is smaller. A shared source law cannot guarantee a profitable merger by any fixed length. A proof that the first fraction exceeds three covers only the arithmetic. The link to the predictor has its own [checks and false variants](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### A later action separates two equal observations {#equal-observations-now-do-not-imply-equal-behavior-later}

Observe only parity. The states 0 and 2 look identical. Divide by two using integer division and observe again. Now one is even and the other odd. Before merging states, ask whether each permitted action preserves the proposed equivalence. For deterministic transitions, that condition plus agreement on current observations gives agreement along every finite action sequence by induction.

### A reset can erase the event being scored {#a-successful-reset-can-erase-the-event-being-judged}

An action ends an episode. A reset supplies the first observation of the next episode. Which observation should train the predictor for the original action? The [action capture model](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) keeps them in separate fields. A successful restart cannot supply a missing terminal observation.

### Check the evaluator with a deliberate omission {#the-evaluator-itself-can-be-wrong}

The [export checker](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) compares supplied records with the model. Ask which records reached it. A producer that omits an entire failed episode can leave a perfectly consistent file. To detect that omission, compare the export with an independent record of dispatched actions. Agreement on the supplied cases alone says nothing about the missing one.

## Freeze the prediction before revealing the outcome {#frontier-ai-adds-a-moving-evaluator}

For an adaptive predictor, save the prediction and the state version that produced it before disclosing the next observation. Score that saved prediction, then allow the update. As a control, change only the future observation while holding the prefix and randomness fixed. If the earlier prediction changes, investigate what crossed the time boundary. Good scores on a repeated run can reproduce a leak.

## What a proof checker can settle {#proof-producing-agents-need-an-independent-checker-too}

Consider the claim that under `x == 7` we have `x < 8`. Replace the conclusion with `x == 8`. The assignment `x = 7` satisfies the premise and refutes the new claim. It is a **model of the premise and the negated conclusion**. A proof certificate instead carries a derivation for a specific judgment. A checker can validate that derivation under its declared assumptions.

Now make the premise contradictory. Both implications hold, and neither describes a possible call. This is why we ask separately for a witness that meets the preconditions.

## Give the agent a reproducible Verum task {#the-verum-workflow-we-want-to-make-ordinary}

Save the linked example as `contracted_transition.vr`. With `jq` and `verum-source-replay` on your path, run these commands in the same directory. They keep the request and the full response for review.

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. Follow the [native replay guide](/docs/tooling/native-proof-replay). Put the full example in the JSON request’s `source` field, choose `verum-source-finite/1` and set `declaration` to `publish`. Run `verum-source-replay --worker` with the request on standard input. We got `verified` in the JSON `status` field and five entries in `implementation.obligations`. Inspect the call ranges.
2. Try the branch edit. **Both worker runs exited with code 0.** For the edit, `status` was `rejected`, `diagnostic.code` was `type_mismatch` and `diagnostic.message` identified the `BodyCall` obligation in `publish`. Treat unsupported syntax or an exhausted budget as an unresolved experiment.
3. Select `finish` and use `--check-requires`. Inspect `implementation.requires_evidence.status`. We got `inhabited` with a witness satisfying `ready = true`. The [worker tests](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs) also show a verified implication with `a && !a` and status `empty`. A missing precondition gives `unconditional`. An `inconclusive` result leaves feasibility open.
4. Independently replay the certificate against the expected statement. The regression removes one supporting proof and requires both native checking procedures to reject the altered bundle.

## What we would sign off on {#what-exists-and-what-remains-to-build}

A compiler [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) records verification metadata. The [verification pipeline](/docs/architecture/verification-pipeline) and source replay provide different evidence. For this example we would accept a checked claim about the translated functions and their calls. We would still ask the service team to run the restart experiment on the binary it plans to ship.

Earlier in this series we explored [how Verum expresses intent](/blog/verum-examined) and [how types describe architecture](/blog/architecture-as-types).
