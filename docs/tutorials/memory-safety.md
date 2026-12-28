---
sidebar_position: 10
title: Memory Safety (CBGR)
description: Build a doubly-linked list three ways to understand tier 0, tier 1, and tier 2 references.
---

# Tutorial: Memory Safety with CBGR

CBGR — Capability-Based Generational References — is Verum's memory
safety system. Rather than a single ownership model (like Rust) or a
garbage collector (like Go), CBGR offers **three reference tiers**
with different cost/safety trade-offs.

This tutorial walks through a small project: **a doubly-linked list
(DLL)** implemented three ways, one per tier. By the end you'll see
when each tier is appropriate and how the compiler promotes between
them automatically.

**Time: 45 minutes.**

**Prerequisites:** [Hello, World](/docs/getting-started/hello-world),
basic familiarity with `&T`.

## The reference tiers at a glance

| Tier | Syntax          | Runtime cost                              | Invariant provided by     |
|------|-----------------|-------------------------------------------|---------------------------|
| 0    | `&T`            | < 15 ns design target                     | CBGR generation counter   |
| 1    | `&checked T`    | 0 ns                                      | Compiler escape analysis  |
| 2    | `&unsafe T`     | 0 ns                                      | You, with `// SAFETY: …`  |

See [language/references](/docs/language/references) for the
normative reference.

## Step 1 — Set up the project

```bash
$ verum new dll --profile systems
$ cd dll
```

Create `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // tier 0 — plain &T throughout
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

A doubly-linked list has *two* links per node (forward and backward) — a
classic example where single-owner pointer graphs get awkward. Storing the
nodes in a backing `List<Node<T>>` with index links keeps ownership single
and unambiguous while every traversal yields plain Tier-0 `&Node<T>` and
`&T` references.

## Step 2 — Tier 0: the managed DLL

Implement the default `DllT0` in `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Wire the modules together in `src/main.vr` so the project builds and runs:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Run:

```bash
$ verum run
len = 3, sum = 60
```

Every `&self` and every `&Node<T>` in `node_iter` is a **tier 0
reference** — guarded by a CBGR generation and epoch check (with a < 15 ns
design target). For a DLL traversal, this protects you from use-after-free
and invalidation while avoiding manual lifetime annotations.

### Check the generated code

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Every reference the analysis can prove local is **promoted to tier 1**
for free; the ones it keeps at tier 0 come with the reason it could not
— here, they escape the scope. The report is per function, and it runs
on a project, not a single file.

## Step 3 — Tier 1: explicit `&checked`

Sometimes you want to assert tier-1 explicitly, to make the escape
analysis visible:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` requires the compiler's escape analysis to prove the
reference cannot escape its scope. If escape analysis cannot prove
locality, compilation fails with a diagnostic; run `verum analyze --escape`
to inspect why a reference stayed at Tier 0.

## Step 4 — Tier 2: `&unsafe` and raw pointers for the C-ABI path

For a DLL layout that compiles to a C-ABI-compatible structure, drop to
raw pointers (`*mut T`) and Tier-2 `&unsafe` references:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: called with exclusive access to `self`; no external pointers
    //         alias `self.head`; allocated nodes are reclaimed in `Drop` via `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: each node in the list was allocated by `cbgr_alloc` and
            //         initialised with `ptr_write`; `RawDll` owns every node
            //         exclusively, so reading it out runs `T`'s destructor before
            //         freeing the backing block with `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Tier-2 `&unsafe T` / `&unsafe mut T` references and raw `*const T` / `*mut T`
pointers carry zero runtime CBGR check. Every dereference requires an
`unsafe` block or `unsafe fn`, and you document the safety invariant with
`// SAFETY:` comments.

Use tier 2 when:

- You need a specific memory layout (`@repr(C)`) for FFI.
- You're implementing a low-level data structure (e.g. a lock-free
  queue) where CBGR's check is what you're *trying to replace*.
- You own the safety proof and can articulate it.

## Step 5 — When the compiler promotes automatically

Verum's CBGR pass runs escape analysis on every `&T`. If the
reference cannot escape its enclosing function's scope, it's
promoted to tier 1 silently:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automatically tier 1
    *r
}                            // r cannot escape — 0 ns
```

versus:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // escape — but via move, not borrow
}
```

or:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // REJECTED — &x escapes, x drops
}                            // compiler catches this
```

The compiler prints promotion/rejection reasons via
`verum analyze --escape`.

## Step 6 — Build and benchmark

Wire all three tiers into `src/main.vr` alongside a unit test and a
benchmark so `verum run`, `verum test`, and `verum bench` exercise
Tier 0, Tier 1 (`sum_t1`), and Tier 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` is exclusively owned by `main`; nodes are reclaimed by `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Configure the project's CBGR policy in `verum.toml` under `[runtime]`,
or override it from the CLI with `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Compare the three safe modes with `verum build` and `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` keeps every `&T` at Tier 0 with runtime CBGR validation
  (designed for a < 15 ns check ceiling).
- `mixed` (the default) promotes provably non-escaping references to
  Tier 1 (`0 ns`) automatically while keeping escaping references at
  Tier 0.
- `checked` requires escape analysis to prove every `&T` safe at
  compile time and rejects references that cannot be promoted.

## What you learned

- **Tier 0** (`&T`) is the default — runtime CBGR generation/epoch
  validation (< 15 ns design target), suitable for general code without
  manual lifetime annotations.
- **Tier 1** (`&checked T`) is what tier 0 **compiles to** when
  escape analysis succeeds. Use the explicit form when you want to
  guarantee a function signature is zero-cost.
- **Tier 2** (`&unsafe T`) and raw pointers (`*const T` / `*mut T`) are
  for FFI and low-level code that owns its safety proof.
- The compiler's **CBGR pass** promotes where safe and reports the
  result via `verum analyze --escape`.
- The `[runtime].cbgr_mode` manifest field and `--refs` / `--cbgr` CLI
  flags select the policy per build or benchmark run.

## Further reading

- **[language/memory-model](/docs/language/memory-model)** — the
  ownership story.
- **[language/references](/docs/language/references)** — the full
  reference grammar and semantics.
- **[language/cbgr](/docs/language/cbgr)** — the CBGR machinery.
- **[architecture/cbgr-internals](/docs/architecture/cbgr-internals)** —
  `ThinRef` / `FatRef` layout, generation counter semantics.
- **[cookbook/references](/docs/cookbook/references)** — task-oriented
  reference recipes.
- **[cookbook/arenas](/docs/cookbook/arenas)** — byte bump arenas with
  chunked pinning growth and O(1) generation reset, an alternative to
  per-node heap allocation.
- **[cookbook/shared-ownership](/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
