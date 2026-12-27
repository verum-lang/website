---
title: "Shared<T> and cycle-breaking with Weak<T>"
description: "Multi-owner heap, reference counting, breaking cycles without leaks."
---

# `Shared<T>` + `Weak<T>`

`Heap<T>` is unique ownership; `Shared<T>` is multiple owners via
atomic reference counting. `Weak<T>` breaks cycles.

## Quick Start {#quick-start}

Mutate a uniquely owned `Shared<Int>` in place via `get_mut()`, then clone it
to share read-only ownership across handles and observe `strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### When to reach for `Shared`

- Multiple tasks need the same data.
- You want the data freed automatically when no one references it.
- You can't (or don't want to) impose a single owner.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // bumps strong count to 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

All clones point to the same payload. The last strong owner drops the
payload. Weak handles can outlive it and retain the allocation used for
reference counts.

### Exclusive access with `get_mut`

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Use `borrow()` (or `get()`) for a shared read. A write through `get_mut()`
requires a mutable handle, one strong owner, and zero weak handles.
`is_unique()` checks only the strong count.

Internally in `core/base/memory.vr`, `get_mut()` acquires an atomic lock state
on the weak-count word (`WEAK_COUNT_LOCKED`) via compare-and-swap while
checking `strong_count == 1`, serialising against concurrent `downgrade()`
calls. For clone-on-write mutation when `T: Clone`, use `make_unique()`; to
move `T` out when you are the last strong owner, use `try_unwrap()`. For a
value updated concurrently by several tasks, share an atomic counter or a
synchronised container instead.

### Cycles leak without `Weak`

Children pointing to parents via `Shared` creates a reference cycle
that ARC can't break:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Parent owns child; child owns parent. Neither refcount reaches 0.
// Memory leaks.
```

### Break with `Weak`

This declaration sketch shows owning child edges and weak parent links:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // non-owning
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Updating a shared node needs an explicit mutation API. The ownership
topology above does not make mutation through a cloned handle valid;
`clone().get_mut().unwrap()` cannot establish unique access while the
original strong handle remains live.

- `s.downgrade() -> Weak<T>` — creates a non-owning handle.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — returns `Some` if the
  target is still live; `None` if the last `Shared` was dropped.
- `Weak` doesn't keep the allocation alive; cycles involving only
  `Shared` + `Weak` free correctly.

### Typical cases

| Relationship | Pattern |
|---|---|
| Tree (parents own children) | parents `Shared`, children `Weak` back-pointer |
| Observer | subject keeps `List<Weak<Observer>>`; observers hold `Shared<Subject>` (or nothing) |
| Cache with weak refs to loaded values | `Map<Key, Weak<Value>>` |
| Graph with shared nodes | `Shared<Mutex<GraphData>>` — central data, avoid cycles altogether |

### Count inspection

```verum
let strong = s.strong_count();      // current number of Shared clones
let weak = s.weak_count();          // current number of Weak clones
```

### Thread-safety

- `Shared<T>` is `Send` and `Sync` when `T: Send + Sync`.
- Cloning / dropping is atomic.
- **Interior mutation still needs synchronisation** — wrap in `Mutex<T>`
  / `RwLock<T>` or use atomic types (`AtomicInt`, `AtomicU64`, `AtomicBool`,
  `AtomicPtr<T>`) for multi-task writes.

### Pitfall — accidentally constructing a cycle

Always audit *both directions*: if a `Shared<Parent>` holds a
`List<Shared<Child>>` and `Shared<Child>` holds a `Shared<Parent>`,
you have a cycle. One of the two arrows **must** be `Weak`.

### Why no separate single-threaded `Rc<T>`?

Verum exposes one ref-counted handle, `Shared<T>`, with atomic
counters.  The cost is one atomic-fetch-add on `.clone()` and one
atomic-fetch-sub on drop — typically 1–2 ns on modern CPUs, and
uncontended atomics on the same cache line are nearly free relative
to the surrounding memory traffic.

For the rare case where the atomic cost matters in a tight
single-threaded loop, prefer the inline alternatives — pass `&T`
references, hold ownership behind a parent `Heap<T>`, or use
`Cow.Borrowed`.  The cost model is then explicit at the type
boundary rather than hidden behind a parallel ref-counted type.

### See also

- **[base → memory](/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/docs/stdlib/mem#shared-atomically-ref-counted)** —
  implementation details.
- **[Shared state](/docs/cookbook/shared-state)** — multi-task
  mutation patterns.
