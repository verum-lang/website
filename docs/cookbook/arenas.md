---
title: Arenas for parser trees
description: Bulk-allocate, bulk-free. Bypass per-object CBGR for request-scoped work.
---

# Arenas

An arena allocates O(1) via bump-pointer advancement, never frees
individual items, and invalidates every object at once on a single
`reset()` call.

`GenerationalArena` does **not** implement `Drop`: memory is released
by an explicit `destroy()`, while `reset()` frees any retired growth
chunks, keeps the active buffer for reuse, and bumps the generation.
Neither happens automatically when a binding goes out of scope.

**When to reach for an arena:**

- Parse trees inside a single parse.
- Game-loop objects inside a single frame.
- Request-scoped allocation inside a single HTTP request.
- Anything with a well-defined "batch lifetime."

---

## Quick Start {#quick-start}

Allocate bytes from a growable `GenerationalArena`, confirm pointer ownership
and allocation count, invalidate the entire batch in O(1) via `reset()`, and
release the underlying buffers with `destroy()`:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena`

:::caution{title="It is a byte arena, not a slotmap"}
`GenerationalArena` is **not generic**, and there is no `ArenaHandle<T>`,
`insert`, `get`, `get_mut` or `remove`. It is a bump allocator over byte
chunks: `alloc` returns a raw **address** (`Int`), and a single shared
generation counter invalidates every outstanding reference at once on
`reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Fixed-size arena (no growth):
let mut fixed = GenerationalArena.new(4096);       // capacity in BYTES

// Growable arena with unbounded chunked pinning (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 on failure
let aligned = arena.alloc_aligned(64, 32);         // no auto-growth on this path

arena.used()        // bytes allocated across all live chunks
arena.capacity()    // byte capacity across all live chunks
arena.remaining()   // remaining bytes in the active chunk before growth
arena.alloc_count() // individual allocations since last reset
arena.generation()  // the stamp for a ThinRef into this arena
arena.contains_ptr(addr)                           // checks active + retired chunks
```

When a growable arena's active chunk fills, `alloc` uses **chunked pinning
growth**: it allocates a fresh zeroed chunk and pins the previous chunk in
place rather than relocating or freeing prior memory. Existing raw pointers
and internal region handles therefore stay valid at their exact addresses
across growth until rewound by `restore()`, invalidated by `reset()`, or
freed by `destroy()`. Setting `max_capacity = 0` in `ArenaConfig.custom`
permits unbounded growth; any positive `max_capacity` caps total combined
capacity across all live chunks.

`alloc_aligned` does **not** trigger auto-growth: it returns `0` if the
aligned allocation exceeds the active chunk's capacity, because freshly
allocated chunks only guarantee `ARENA_ALIGNMENT` (8-byte) base alignment
rather than arbitrary caller alignments. Size an arena that requires higher
alignment up front:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

The generation is what makes a stale pointer *detectable* rather than
silently dangling. `arena.generation()` is the value to stamp into a
`ThinRef` built over arena memory, so that after a `reset()` the CBGR
check on that reference fails with `UseAfterFreeError` instead of reading
recycled bytes.

```verum
arena.reset();      // frees retired chunks, rewinds active chunk `used` to 0,
                    // keeps active buffer for reuse, and bumps the generation
arena.destroy();    // frees all chunks (retired + active)
```

---

## Context-scoped allocation

`GenerationalArena` does **not** implement `Allocator`, so it cannot be
bound to `AllocationContext`. The bump allocator that implements
`Allocator` is `MemStackAllocator` — the four `Allocator` implementors
are `GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` and
`MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` is a STATEMENT, not an expression: the block has no value,
    // so the result leaves through a binding declared outside it.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // O(1) rewind for the next parse
    Result.Ok(ast.unwrap())
}
```

Inside the `provide` block, functions declaring `using [AllocationContext]`
route their allocations through `bump`. Outside the block, the enclosing
provider resumes. `bump.bytes_used()` and `bump.peak()` report how much of
the reservation the batch actually consumed.

---

## Nested scopes — `snapshot` / `restore`

Arena scoping is explicit rather than lexical, and nesting comes from
saving and restoring a snapshot:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // frees post-mark chunks and rewinds active bump pointer
```

`restore` rewinds across chunk boundaries if the arena grew after `mark`:
it frees the current active chunk and any newer retired chunks, makes the
snapshot's chunk active again, and rolls back its bump pointer and
`alloc_count`. `restore` returns `Bool`, and it returns **`false`** when
the snapshot is stale (different arena, intervening `reset()` or
`destroy()`, or a snapshot from a discarded rewind branch). Check the
return value rather than discarding it: a `false` result means the
rollback did not occur.

:::warning{title="restore is weaker than reset"}
`restore` rewinds **without** bumping the generation. Raw references into
the rolled-back span therefore become address-invalid (and freed chunks
are unmapped) while remaining generation-**valid** for CBGR checks.
`reset()` is the operation that bumps the generation and makes stale
references detectable. Use `restore` only when no reference escapes across
the snapshot mark.
:::

---

## Pattern — parser with arena

Because the arena deals in bytes and addresses, a typed tree over it is
built the way any index-based tree is: nodes live in a `List`, and the
arena backs the batch lifetime rather than the individual nodes. The
node identity a parser passes around is an index, not an arena handle.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Wrapping that parse in `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
gives context-aware allocations an arena-shaped profile: one reservation
up front instead of per-allocation CBGR setup, and an O(1) rewind at the
end. `NodeId` stays `Copy`, so the tree carries no lifetime annotations.

---

## Performance

An arena outperforms per-object heap allocation when objects are small and
share a well-scoped batch lifetime: it trades N individual allocations and
N CBGR headers for bump-pointer allocation across contiguous pinned chunks
and a single generation bump on `reset()`. Benchmark your workload on your
target tier (`verum bench`) to measure the gain against `Heap<T>` and
`List<T>` storage.

---

## Pitfalls

- **Do not hold an address past a `reset()` or `destroy()`.** A
  reference stamped with the old generation fails the CBGR check on the
  next deref — that is the arena working, not a bug to route around.
- **`alloc` returns `0` on failure** rather than a `Result`. Always check
  for `0`. Growable configs grow via chunked pinning without moving prior
  allocations; `alloc_aligned` never grows and returns `0` if the active
  chunk cannot hold the aligned request.
- **`restore` returns `false`** when a snapshot is stale (for example after
  `reset()` or a discarded rewind branch) and frees chunks allocated after
  the snapshot without bumping the generation. Do not discard that `Bool`.
- **Call `destroy()` explicitly.** `GenerationalArena` has no `Drop`
  implementation.
- **Arenas are not thread-safe by default.** Use one arena per thread or
  protect shared access with `Shared<Mutex<GenerationalArena>>`.
- **Don't use an arena for data that outlives the batch.** Results
  that escape must be copied out to ordinary `Heap`/`Shared` storage
  before the arena resets or ends.

---

## See also

- **[mem → arena](/docs/stdlib/mem#generationalarena)**
- **[mem → the allocator protocol](/docs/stdlib/mem#allocator-protocol)** —
  what `provide AllocationContext` actually requires.
- **[mem → capabilities](/docs/stdlib/mem#capabilities)** — the
  capability bits stamped alongside the generation.
- **[Performance](/docs/guides/performance)** — when to use arenas.
