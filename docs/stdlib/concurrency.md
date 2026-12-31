---
sidebar_position: 5
title: concurrency
description: π-calculus processes and session types — formal concurrency foundations.
status: partial
status_detail: "Interpreter conformance tests pass across core-tests/concurrency/{process,session} covering pi-calculus terms, free names, capture-avoiding substitution, alpha-equivalence, Clone/Eq, session Protocol duality, compatibility, and structural equality. Native AOT parity is tracked separately."
---

# `core.concurrency` — Process algebra & session types

Formal models for concurrent computation: the **π-calculus** (for
process semantics) and **session types** (for structured protocol
descriptions). Both modules are the user-facing mirror of the
compiler's `verum_types::pi_calculus` and `verum_types::session_types`
cores, giving you algebraic data types to model and reason about
concurrent protocols directly in Verum.

| File | What's in it |
|---|---|
| `process.vr` | `Process` (π-calculus), smart constructors, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (session types), smart constructors, `dual`, `compatible`, `protocols_equal` |

For runtime concurrency (threads, tasks, channels), see
[`async`](/docs/stdlib/async) and [`sync`](/docs/stdlib/sync).

## Choosing a concurrency module {#choosing-a-concurrency-module}

| Goal | Module | What it provides |
|---|---|---|
| Spawn async tasks, structured cancellation, channels, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, bounded/unbounded channels, `select` |
| OS thread locks, atomics, barriers, wait-free primitives | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Model and compare π-calculus concurrent processes | `core.concurrency.process` | `Process` AST, `free_names`, capture-avoiding `substitute`, `alpha_eq` |
| Specify and verify two-party communication protocols | `core.concurrency.session` | Session `Protocol` AST, `dual`, `compatible`, structural `protocols_equal` |

## Quick start {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-calculus α-equivalence ignores bound channel spellings
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Session-type duality verifies complementary client/server protocols
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-calculus — `process.vr`

### `Process` term algebra

```verum
public type Process is
    | Zero                                                               // 0 — inert process
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — parallel
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — name restriction
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — send on x, value y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — receive on x, bind z
    | Replicate { inner: Heap<Process> };                                // !P      — infinite replication
```

`Process` implements `PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`. Note
that `PartialEq` / `Eq` check **structural (syntactic)** equality:
`(νx) P` and `(νy) P[x:=y]` compare unequal under `==`. Use `alpha_eq`
for α-equivalence.

### Smart constructors

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Free names, substitution, and α-equivalence

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // capture-avoiding
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // de Bruijn-level α-equivalence
```

- `free_names` collects every channel, message, or object name that
  occurs outside the scope of an enclosing `Restrict` or `Recv` binder.
- `substitute` replaces free occurrences of `from` with `to`,
  α-renaming any binder (`Restrict` or `Recv`) that would otherwise
  capture `to`.
- `alpha_eq` compares two processes up to consistent renaming of bound
  names by walking both trees in parallel with de Bruijn levels.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // structural Eq compares binder spellings literally
```

### COMM rule

The characteristic π-calculus reduction:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Translates directly: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
reduces to `proc_par(p, substitute(q, "z", "y"))` for matching channel names.

---

## Session types — `session.vr`

Describe communication protocols at the type level. A session type is
a contract that a channel endpoint promises to follow.

### `Protocol`

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — send T, then Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — receive T, then Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — offer a choice
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — make a choice
    | End;                                                    // end of protocol
```

`Protocol` implements `PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`.

### Smart constructors

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Duality and compatibility

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // compatible iff protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Example — login-then-query protocol

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Client's view
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // success branch
                 recv("ErrorCode", end())));       // failure branch

// Server's view is dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

The compiler's `verum_types::session_types` module uses this session-type
algebra to analyse channel protocols — catching deadlocks, forgotten
handshakes, and protocol mismatches statically.

---

## Why formal models live here

The π-calculus and session types are **semantic foundations**, not
runtime primitives. They are exposed as Verum data types so you can:

- **Model** concurrent systems symbolically before implementing them.
- **Verify** that a concrete implementation refines its specification.
- **Translate** between systems that use different concurrency calculi
  (CSP ↔ π-calculus ↔ actors).
- **Prove properties** (deadlock-freedom, no channel-use-after-close,
  progress) using the term algebra and standard bisimulation techniques.

## Common patterns

### A client-server protocol with finite unfolding

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Unfolded finite prefix of an echo server: receive Int, send Int back, repeat.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Branching: "either succeed or fail"

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` vs `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "offer the other party a choice; I
  handle whichever branch they pick" (external choice).
- **`select(a, b)`** (`S₁ & S₂`) — "I select the branch; the other
  party handles whichever I pick" (internal choice).

`dual` swaps `offer` ↔ `select` and `send` ↔ `recv` to match the
directional flip, and `dual(dual(p)) == p`.

### Linearity checking

Session types encode **linearity** — each channel handle is used
exactly once per step before advancing to the continuation protocol:

- No channel is used after `End`.
- No channel is left unused while steps remain.
- No double-send or double-receive on a single step handle.

## Interaction with the runtime

At runtime, session-typed code compiles to ordinary channel operations —
`send`, `recv`, and matching on `Select`/`Offer` tags. The session type
is **erased**; what remains is a typed channel protocol with no
overhead beyond an ordinary (`Sender<T>`, `Receiver<T>`) pair.

See [`stdlib/async`](/docs/stdlib/async) for the runtime layer, and
[cookbook/channels](/docs/cookbook/channels) for everyday usage.

## Extended forms

### π-calculus congruences

The COMM rule is the core structural reduction; standard structural
congruences extend it:

```
P | 0 ≡ P                                (identity)
P | Q ≡ Q | P                            (commutativity)
(P | Q) | R ≡ P | (Q | R)                (associativity)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (scope extrusion)
(νx)(νy)P ≡ (νy)(νx)P                    (restriction commutes)
!P ≡ P | !P                              (replication unfolds)
```

These congruences are definitional. `core.concurrency.process` provides
the term algebra, `free_names`, capture-avoiding `substitute`, and
`alpha_eq`; build reducers or congruence checks on top of those
primitives by pattern matching on `Process`.

### Binary vs. multi-party session types

`core.concurrency.session` models **binary** (two-party) session types,
where single-party duality (`dual`) determines compatibility. Multi-party
(N-party) protocols are handled by projecting a global protocol
specification into per-role local session types.

## Status

| File | Status | Conformance suite |
|---|---|---|
| `mod.vr` | **partial** | — (umbrella re-exports) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Cross-references

- **[async](/docs/stdlib/async)** — the runtime implementation of
  channels (`Sender`/`Receiver`).
- **[sync](/docs/stdlib/sync)** — lower-level synchronisation
  primitives.
- **[logic](/docs/stdlib/logic)** — linear logic, the metatheory that
  backs session types (session types correspond to linear-logic
  propositions under the Curry–Howard correspondence).
- **[control](/docs/stdlib/control)** — delimited continuations; can be
  used to encode session protocols.
- **[cookbook/channels](/docs/cookbook/channels)** — day-to-day channel
  usage.
- **[language/async-concurrency](/docs/language/async-concurrency)** —
  runtime surface.
