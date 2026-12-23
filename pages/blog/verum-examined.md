---
id: "page:/blog/verum-examined"
slug: "/blog/verum-examined"
title: "Why Verum accepts port zero in one place and rejects it in another"
description: "Compare two standard library calls, catch a mistake at 65535 and see why a verifier can accept a function that rejects every port."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
---

# Why Verum accepts port zero in one place and rejects it in another {#verum-examined-making-program-intent-checkable}

[Verum Engineering Blog](/blog) · 1 / 3 · *Published 2026-04-17 · Verum Team*

Zero works in one part of the Verum standard library and fails in another. Construct an IPv4 socket address with port zero and you can read zero back. Pass the same integer to the shell configuration parser and you get an error. Which one should a validator follow?

We want a configuration field that names a **fixed port**. That gives us a precise rule. Accept every integer from 1 through 65535 and reject everything else. We'll compare a small implementation with the library, introduce a one-digit error and then give the verifier a much worse implementation that it can prove correct.

## Which operation accepts zero? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) constructs an address. Its range includes zero. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) takes an integer and returns a `Result`. Its lower bound is one. We can call both without opening a socket.

Save this as `ports.vr`. The first line puts the file in [script mode](/docs/getting-started/script-mode), so the calls can sit alongside the function declarations.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

The address assertion passes. The interpreter prints these rows and exits successfully.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Why supply `expected` when we already have two implementations to compare? If both happened to accept zero, they would agree with each other and violate the configuration rule. Each assertion compares its answer with the decision written into the test case.

## The last line before the assertion fails {#verification-results-have-different-meanings}

In `valid_port` alone, change `n < 65536` to `n < 65535`. Run the same commands. Both expressions have type `Bool`, so `check` still succeeds. The interpreter gets as far as this pair of rows.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

The second assertion in `sample` fails and the process exits with code 1. The missing row for 65536 matters when reading a test report. That case is present in the file, but this execution never reached it. Restore the original comparison.

## Ask for the input that breaks the rule {#types-and-contracts-make-requirements-inspectable}

Put the predicate in its own file, `policy.vr`. Write the [postcondition](/docs/verification/contracts) using the inclusive limits from the requirement. Keep the exclusive upper bound in the body.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

The verification report shows `1 proved`. To look for a violation, the verifier needs an integer for which the body and the postcondition disagree. Over integers, the largest value strictly below 65536 is 65535. At the other end, the smallest integer above zero is one. The expressions agree throughout the range and outside it.

Make the same edit in the body of `policy.vr`, leaving `ensures` untouched. This time `verify` exits with a failure and gives the following counterexample.

```text
n = 65535
result = false
```

The verifier got no list of sample ports. Its input was a function and a claim about the value it returns. A timeout or a report with no obligations would leave that claim unresolved.

## A verified function that rejects every port {#packages-and-foundations-need-an-auditable-trust-boundary}

A plausible review comment is “make sure every accepted port is in range”. Try exactly that requirement in `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

The report again says `1 proved`. Read `!result || …` from left to right. Whenever the function rejects a port, the first term is already true. There is no input on which the second term has to do any work.

Replace only `!result ||` with `result ==` and verify the file again. With the original two-way rule, our run found `n = 1` and `result = false`. Any integer in the allowed range would expose the same defect.

## What to keep in the test suite {#dependencies-computation-and-architecture-answer-different-questions}

Keep the zero case next to the two library calls. It records which API matches this field. Keep the 65535 case because it distinguishes the two upper bounds. And when reviewing a new contract, try replacing the body with a constant. If the proof still goes through, check which direction of the requirement you wrote down.

The proof for `policy.vr` covers the integer predicate. The script checks the parser on seven inputs. Neither exercise parses a configuration string or tries to bind an address. A deployment check still needs to try the actual bind and handle a busy port.

[The next article](/blog/architecture-as-types) asks when a writer can acknowledge a change. [The third](/blog/ai-agents-tests-and-proofs) examines a change that preserves every output while breaking a condition on a call.
