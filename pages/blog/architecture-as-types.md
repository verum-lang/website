---
id: "page:/blog/architecture-as-types"
slug: "/blog/architecture-as-types"
title: "The cache says 42. What survives a restart?"
description: "Move one line in a Verum test to acknowledge a write too early. Then lose just the request key and see why a retry would create version 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
---

# The cache says 42. What survives a restart? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum Engineering Blog](/blog) · 2 / 3 · *Published 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

That line comes from a failing Verum test. A client received confirmation for version 42. A read through the cache would return 42. A reader with access only to the committed row would get 41.

It takes one line of code to produce this discrepancy. We'll move the acknowledgement across the commit, then try a second change that preserves the document but loses the information needed to handle a retry. The experiment runs entirely in memory. We choose exactly which state survives each interruption.

## What has the client been promised? {#start-with-questions-the-system-must-answer}

Take one document and one writer. Version 41 contains `"red"`. A request with key 7 asks to replace it with `"blue"`. There are no later edits. We want three things.

- Once the client receives success, recovery must return version 42 with body `"blue"`.
- If the client misses the reply, retrying a committed request with the same key and body must reuse version 42. The same key with different contents must produce a conflict.
- On the uninterrupted path, the client must actually receive a reply. Silence would make the first condition too easy to satisfy.

We'll model one atomic commit of the version, key and body. The cache holds the proposed row. Only `saved` survives a simulated interruption. The client keeps its own observation, `ack`, so a failure of the writer cannot erase a promise the client already received.

## Stop at three points in the write {#architectural-analysis-has-a-model-boundary}

In an empty directory, create `tests/recovery.vr`. Each call to `probe` asks what two readers would see if the write stopped there. Execution then continues so the same run covers the next interruption point. The retry function gets only the surviving row and the incoming request. Its result describes what to do next.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

The interpreter prints three lines and exits successfully.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Look at the first two lines. A client waiting for a reply sees the same thing in both cases. So does a reader using the cache. Yet a retry has to do different work. Before commit it must append version 42. After commit it must reuse 42. A test that checks only the number returned by the retry could miss this distinction. That's why the assertions check both the variant and its payload, `Append(42)` or `Reuse(42)`.

## Make a cache read give false reassurance {#three-axes-three-different-obligations}

Move `ack = true;` from the end of `main` to just before `probe("queued", cache, saved, ack);`. Keep both probes that follow it and rerun the commands.

The source still passes `check`. The interpreter prints the line at the top of this article and exits with code 1. The assertion on `warm` succeeds. The first assertion inside `if ack` fails because `cold` is still 41. This is the precise interval in which a successful response could outlive the data it describes.

To keep this as a [project test](/docs/tooling/testing), add a file named `Verum.toml` alongside the `tests` directory.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

The runner finds one whole-file test. With the early reply it reports a failure in `probe`. Return the line to its original position and run the test again. It should report one pass. A missing manifest stops discovery before the program runs.

## Lose just the key {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Starting from the passing version, replace `saved = cache;` with `saved = Row { version: 42, key: 6, body: "blue" };`. Run the interpreter again. The first two printed lines look exactly as they did in the passing run. The assertion expecting `Reuse(42)` now fails.

The surviving row carries the previous request's key. When key 7 arrives again, `retry` takes the first branch and proposes `Append(43)`. Even a fresh reader checking the version and body would have missed the lost key. This is a reason to commit the record of the request together with its result.

Restore the assignment and try removing `ack = true;` altogether. All three calls to `probe` finish. The final `assert(ack)` fails. That last assertion checks the particular successful path in this program. A bound on the time a real client must wait would need a separate test.

## What does an architectural declaration establish? {#what-the-compiler-actually-checks}

The two changes above concern the order of operations and the contents of a row. You can make both while retaining exactly the same permission to write. To see the scope of an [architectural type](/docs/architecture-types/primitives), save the following declaration separately as `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

In the `modules` array, find `example.publisher`. Its `annotated` flag is true, and `shape.requires` records write access to the database named `versions`. This file passes with no writer implementation at all.

Change `Lifecycle.Definition` to `Lifecycle.Theorem("1.0")` and run the command again. The checker reports `CveIncomplete`. That lifecycle requires a constructive witness, a verification strategy and an executable artefact. Changing the label alone supplies none of them. You still need to specify which property of the writer the evidence should establish.

## Where to interrupt a real writer {#the-direction-less-annotation-stronger-correspondence}

In the model, a single assignment makes the entire row recoverable. In a real storage test, identify the operation whose contract promises that result for the failure you care about. Pause the writer on either side of that operation. Record any reply outside the writer, interrupt it, then open a fresh reader and check the version, contents and retry decision. Include a run that loses the reply after commit.

The example never calls `fsync` or writes a file. Restarting a process can leave the operating system's cached writes intact. A claim about power loss needs a test environment that can discard unflushed writes. And once later edits are allowed, keeping only the most recent request key no longer suffices to recognise older retries.

[The port example](/blog/verum-examined) shows how an apparently reasonable contract can accept a useless function. [The next article](/blog/ai-agents-tests-and-proofs) asks what a reviewer can miss even after checking every return value.
