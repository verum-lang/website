---
id: "page:/blog/verum-examined"
slug: "/blog/verum-examined"
title: "What can Verum prove about a port number?"
description: "Write a Verum script, catch a one-character mistake at port 65535, and see what tests, contracts and proof replay each establish."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
---

# What can Verum prove about a port number? {#verum-examined-making-program-intent-checkable}

[Verum Engineering Blog](/blog) · 1 / 3 · *Published 2026-04-17 · Verum Team*

A colleague changes a configuration check. The development server still starts on port 443. A customer running the same service on 65535 can no longer deploy it. Both teams tested their usual port. What would have caught the difference before release?

Our service requires a **fixed listening port from 1 through 65535, inclusive**. Some systems let you request an automatically assigned port by passing zero. We deliberately exclude that option because our clients need a predictable address.

## Start with a script {#a-language-surface-that-exposes-intent}

Verum is also a scripting language. Save this as `port.vr`, with the `#!` line first.

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

A successful run prints `ports checked` and exits with status 0. Each `assert` stops the script if its condition is false. The `!` reverses a Boolean, so the first assertion expects zero to be rejected. The first line tells Verum to execute the statements in order. There is no project manifest or `main` function to write. The [script guide](/docs/getting-started/script-mode) also covers input from the command line and standard input.

The five examples serve different purposes. Port 443 is an ordinary case. Each pair at the edges puts an accepted value beside a rejected one. Try changing `n < 65536` to `n < 65535`. The fourth assertion catches exactly the failure our customer saw. Restore the original line.

## Turn the rule into a contract {#types-and-contracts-make-requirements-inspectable}

Save the following declaration in a separate file, `policy.vr`. It contains just the function so you can check it independently of the script.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

Here `Int` lets the function inspect even an invalid input. `Bool` tells the caller how to read the answer. The [postcondition](/docs/verification/contracts) after `ensures` says precisely when that answer must be true. Equality matters. A condition that only said “every accepted port is in range” would let an implementation reject every port.

The body uses an exclusive upper bound. The contract uses the inclusive limit from the requirement. A reviewer can read the intended policy directly and leave the equivalence of the two expressions to the verifier.

## Check that a mistake is detected {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` looks for source and type errors. `verify` asks the verifier to establish the postcondition for all inputs in the supported model. For the original `valid_port`, look for one proved obligation. A missing solver, a timeout or a run that checks no obligations leaves the question open.

Repeat the one-character change in the **body only** of `policy.vr`. Keep `ensures` intact. The edited expression still has type `Bool`. On this version `verify` reports a counterexample with `n = 65535` and `result = false`. You can check it by hand. The body asks whether 65535 is less than itself, while the contract allows equality. A verification procedure that accepts both versions needs investigation. Restore the body before continuing.

## What happens when the configuration changes? {#memory-safety-has-an-explicit-cost-model}

Our function takes an integer by value. It can finish its work even if the service replaces its configuration immediately afterwards. Imagine instead keeping a reference to the old configuration across a reload.

Verum’s [capability-based generational references](/docs/language/cbgr) (CBGR) associate a reference with an allocation generation and access rights. Reusing an address for a new object does not make an old reference valid again. Ordinary `&T` references can involve runtime checks. With `&checked T` the compiler must establish safety statically. With `&unsafe T` the programmer assumes the relevant safety obligations. Passing just the port keeps this particular lifetime question out of the validator.

## Keep the decision separate from the operation {#dependencies-computation-and-architecture-answer-different-questions}

A port can be in range and already occupied. Keep the range check independent of the code that opens a socket. The latter needs access to the operating system and a way to report a failed bind. A Verum `using [...]` clause can state which context providers that code requires.

This split also makes failures easier to reproduce. You can test 65535 without opening a socket. To find out how your service responds when a second process owns the port, run an integration test on the target system.

## Run the same script two ways {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

The [compiler](/docs/architecture/compilation-pipeline) produces Verum Bytecode (VBC). The interpreter executes those instructions. The ahead-of-time backend lowers them through LLVM to native code. Compare the message and exit status on both runs. If you repeat the bad edit, both should stop at the same assertion. This comparison tells you how the two backends handle the operations in this script on your machine.

## Replay a smaller claim {#packages-and-foundations-need-an-auditable-trust-boundary}

Suppose two checks have already established whether the number meets the lower and upper bounds. The remaining decision has just four possible input pairs. Save this model by itself as `decision.vr`.

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

In [Verum Studio](/docs/tooling/studio) with a source proof worker configured, open **Execution options**, select **Finite function contract** under **Proof scope**, enter `accept` under **Proof declaration**, then choose **Check a declaration**. [Native proof replay](/docs/tooling/native-proof-replay) checks the proof for the translated declaration. Changing `else { false }` to `else { true }` breaks it whenever `lower` is false.

The finite model covers even the pair where both checks fail. No integer can produce that pair here. It knows nothing about the numbers 1 and 65535. A wrong comparison upstream can therefore survive a successful replay of `accept`.

## Review the change together {#the-platform-we-are-building}

Create a checkpoint in Studio before asking an AI agent to change the validator. Give it the boundary cases and ask for the failing example first. Review the diff against the checkpoint. If the agent changed both the comparison and the expected answer, decide whether the policy itself was supposed to change.

Suppose the service confirms that it saved configuration version 42. Which version will it load after a power cut? [The second article](/blog/architecture-as-types) follows that promise through a database write. [The third](/blog/ai-agents-tests-and-proofs) shows how to review an agent’s change when every test returns the expected value.
