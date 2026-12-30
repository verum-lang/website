---
sidebar_position: 2
title: collections
description: List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — every semantic-honest collection.
status: partial
status_detail: "Interpreter conformance suites cover all 21 core.collections submodules: LruCache (complete) and List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind, and Graph (partial); native AOT parity is tracked separately."
---

# `core.collections` — Lists, Maps, Sets, Deques

Semantic-honest data structures across two dependency rings in `core/rings.toml`:
`collections.{list, map, set, slice}` live in **Ring 0 (`primitive`)** (with `List`, `Map`, and `Set` re-exported automatically by `core.prelude`), while the `core.collections` umbrella and all remaining structures (deques, multisets, heaps, B-trees, caches, probabilistic sketches, tries, graphs, disjoint-set forests, and weighted sampling) live in **Ring 2 (`data`)**.

### Choosing a container {#choosing-a-container}

| Container | Ordering | Lookup | Insert / Push | Best used for |
|---|---|---|---|---|
| `List<T>` | Insertion / index | `O(1)` by index | `O(1)` amortized push | Default dynamic sequence (`core.prelude`) |
| `Deque<T>` | Insertion / ring | `O(1)` by index | `O(1)` both ends | FIFO queues, sliding windows, worklists |
| `Map<K, V>` | Unordered (hash) | `O(1)` avg | `O(1)` avg | Fast key-value lookup (`core.prelude`) |
| `BTreeMap<K, V>` | Sorted by `K: Ord` | `O(log n)` | `O(log n)` | Range scans, deterministic sorted iteration |
| `Set<T>` | Unordered (hash) | `O(1)` avg | `O(1)` avg | Deduplication and membership tests (`core.prelude`) |
| `BTreeSet<T>` | Sorted by `T: Ord` | `O(log n)` | `O(log n)` | Ordered unique sets and min/max queries |
| `BinaryHeap<T>` | Max-heap (`Reverse<T>` for min) | `O(1)` peek | `O(log n)` | Priority queues, schedulers, Dijkstra |
| `LruCache<K, V>` | Recency order | `O(1)` | `O(1)` with eviction | Fixed-capacity bounded caches |

## Quick start {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map, and Set are available via core.prelude; mount other structures explicitly.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### Mount cheat sheet — root re-exports vs submodule mounts

`core/collections/mod.vr` re-exports the core containers and several sketches at the `core.collections` root, while specialized structures must be mounted from their defining submodule:

| Import surface | Available items |
|---|---|
| `core.prelude` *(automatic)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(root re-exports)* | `List` (+ iterators, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iterators, `map`), `Set` (+ iterators, `set`), `Multiset` (+ iterators), `Deque` (+ iterators, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entries, iterators, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, constants `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Submodule mount required** *(not re-exported at root)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Module status

Each `core.collections.*` module carries an explicit conformance status
so you know what each module covers under the conformance suite.
The status is the truth-table over the module's API surface as exercised
by `core-tests/collections/<module>/` under both `verum test --interp`
(Tier 0 VBC interpreter) and `verum test --aot` (Tier 1 LLVM AOT).

:::note{title="Backend coverage"}

The module statuses record conformance coverage, not a guarantee that
all collection operations agree between the interpreter and native
execution. Per-module audits cover different subsets; use API-specific backend
limitations when choosing an execution mode.

**Known limitation:** native `List<Byte>` allocation
can return an invalid handle on the shrink-and-regrow path. Do not rely
on native byte-list resizing in production until that path is verified.
Empty and nonempty `List<Byte>` and `List<Int>` shrink, push, reserve and
value-preservation checks pass under the interpreter. These results
cover those operations, not every `List` method or another collection.

:::

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. Completion also requires end-to-end checks in both the interpreter and native AOT backend; **stable** alone does not imply this. |
| **stable** | The covered suite passes under the interpreter. Native coverage must be stated separately; this status does not establish backend parity. See the [shared status convention](./status-convention.md#status-keywords). |
| **partial** | Only a subset of the API has conformance coverage. Consult the backend-specific limitations before using it; a passing or unignored test alone is not a production-safety guarantee. |
| **regression-only** | Module is gated by upstream stdlib / language-level defects. Public-API tests remain disabled; only `@ignore`d regressions lock the defect shapes. Do not use in production. |
| **undocumented** | Documentation in this reference is authoritative, and the module is not routed through the `core-tests/` conformance suite. The current page is a best-effort snapshot of the source; it may drift from runtime behaviour. |
| **unverified** | The conformance suite has not been run against this module, so nothing on its row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result has been recorded since the liveness check that began demanding one. |

| Module | Status | Conformance suite |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — interpreter shrink/regrow and reserve checks preserve Byte and Int values. Native byte-list allocation remains unsafe on that path; see the backend limitation above. Other method coverage remains partial. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — interpreter coverage includes lookup, insertion, removal and mutation through `get_mut`. Entry operations, iterator helpers and map copying remain incomplete. See [Map support](#map-support). Native coverage is not established by interpreter results. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — unit, property, integration, and pinned regression coverage. `Set.insert` returns `Bool`; `Set.union` and `Set.intersection` auto-deref CBGR ref needles. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — constructors, borrowed queries, count algebra and interrupted retention pass in the interpreter. Native duplicate insertion with an affine key can report the wrong count. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — interpreter coverage includes `get`, `get_mut` across wrap-around, `contains`, `clear` + refill, `with_capacity`, singleton edge cases, repeated `push_front`, drain-to-empty refill, and alternating push/pop. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — construction, `push_pop` and `replace` in every variant, `try_push`, singletons, insertion in either order, duplicates, list conversions, `clear`, and bulk drain are covered using safe indexed accessors. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — the interpreter exercises insertion, mutable lookup, removal, root splits, merging, and ordering of user-defined keys across unit, property, integration, and regression suites. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — borrowed access, searching by key, stable ordering of affine elements, successive chunks and the first result of window and split iterators are covered in the interpreter. [Slice utilities](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — unit, property, integration, and regression suites pass under `--interp`, covering capacity clamping, recency updates, eviction, collisions, statistics, and owned replacement values. [Caches](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — live value borrowing, deadline expiry, purging, and capacity eviction pass under the interpreter across unit, property, integration, and regression suites. [Caches](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — constructors, membership, counters, reset, `BloomFilter.try_new` and the error variants are covered.  |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — the constructors, the precision constants, the error variant and the precision-mismatch case of `merge` are all covered.  |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — construction and the error algebra are covered.  |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) covers filling, uniform replacement, ownership, reset, and the stream-count limit under the interpreter. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — empty-ring surface (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) is covered; `add_node` integration is not covered in the conformance suite. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — isolated vertices, parallel edges, self-loops and borrowed edge lists are covered in the interpreter. [Graph collections](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — directed `Edge<V, L>` construction, field access, `Clone`, and the unlabelled `UEdge<V>` alias are covered under the interpreter. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — unit, property, integration, and regression suites pass under the interpreter covering `AliasError` variants and sampler metadata. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Graph collections](#graph-collections) describes dependency order, collisions, duplicate edges, cycles, and consuming traversal covered under the interpreter. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — exact lookup, prefix enumeration, empty keys and affine value ownership are covered in the interpreter. [Byte trie](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — dense (`UnionFindInt`) and generic (`UnionFind<T>`) disjoint-set forests with path compression and collision handling are covered under the interpreter. [Disjoint-set union](#unionfindint-and-unionfind-disjoint-set-union) |

### Byte trie

`Trie<V>` accepts arbitrary byte slices, including the empty key. `insert`
returns the previous value for an exact match. `remove` transfers that value
to the caller and keeps longer keys reachable. Either operation accepts
non-Clone values. `contains` only tests for an exact key.

`get`, `longest_prefix` and `entries_with_prefix` return owned copies and
require `V: Clone`. Longest-prefix lookup can return the empty key as a
fallback. Prefix enumeration returns full keys in unspecified order and
traverses deep branches iteratively.

On macOS arm64, inserting, enumerating and removing a 2048-byte list-backed
key works in native code. A longest-prefix lookup after populating several
related keys can fault. The native compiler can also reject fixed-array keys
when converting them to byte slices.

### Graph collections

#### Edge vocabulary (`core.collections.graph`)

`core.collections.graph` defines the shared directed-edge types used by both `core.collections.adjacency_list` and `core.math.graph`. Mount directly via `mount core.collections.graph.{Edge, UEdge};` (not re-exported at `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // unlabelled directed edge
```

`Edge<V, L>` implements `Clone` when `V: Clone` and `L: Clone`.

#### `AdjacencyList<V, L>` and `TopoGraph<N>`

`AdjacencyList<V, L>` preserves vertex insertion order. `add_edge` registers
both endpoints, preserves parallel edges in their insertion order and moves
the label into the edge. For an isolated vertex, `out_edges_ref(&v)` returns
`Some` with an empty list. An unknown vertex yields `None`. Edge lists stay
borrowed from the graph.

`TopoGraph<N>` stores each distinct node once. Nodes implement `Hash + Eq`.
When hashes match, the graph compares the keys for equality. Repeated edges
count as one prerequisite. Each wave of ready nodes follows vertex insertion
order. A cycle returns `TopoError.Cycle` with labels such as `"node 0"` for
the zero-based insertion positions of unresolved nodes, including nodes
whose prerequisites depend on a cycle.

`toposort()` returns owned copies and requires `N: Clone`.
`append_sorted(&mut output)` consumes the graph and moves the original values
after the existing output prefix. A cycle leaves the whole output unchanged.

On macOS, a native client that checks parallel edge labels and another that
sorts record keys with equal hashes can return different results from
the interpreter.

### Core data structures

| File | What's in it |
|---|---|
| `list.vr` | `List<T>` + adapters (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (hash bag with strictly-positive multiplicities) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, range iterators |
| `slice.vr` | slice utilities — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | graph edge vocabulary — `Edge<V, L>`, `UEdge<V>` |

### Caches + probabilistic sketches

| File | What's in it |
|---|---|
| `lru.vr` | `LruCache<K,V>` — pure capacity-bounded LRU |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + per-entry TTL |
| `bloom.vr` | `BloomFilter` — "is X present?" probabilistic set |
| `hyperloglog.vr` | `HyperLogLog` — "how many distinct?" cardinality |
| `count_min.vr` | `CountMinSketch` — "how often was X seen?" frequency |
| `reservoir.vr` | `Reservoir<T>` — Algorithm R uniform streaming sample |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama-compatible distribution |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — Walker's alias method for O(1) weighted sampling |

Each collection declares the protocols available for its element types.
For example, `List<T>` implements `IntoIterator`, and `list.iter()` returns
a `ListIter<T>` that implements both `Iterator` and `IntoIterator`. Every
collection iterator in `core.collections` — including `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>`, and `MultisetDistinctIter<T>` — implements `IntoIterator`,
so any iterator returned by `.iter()`, `.into_iter()`, or `.values_mut()` works
directly in `for` loops. A `Set<T>` requires `T: Hash + Eq` for iteration. The
collection sections give the bounds for cloning, comparison and hashing. Equal
collections must produce the same hash even when their insertion orders differ,
if their equality ignores insertion order.

---

## `List<T>` — dynamic array

### Owned storage and borrowed elements

`List<T>`, `Map<K, V>`, `Set<T>` and `Deque<T>` own their backing storage.
Their allocation pointers do not by themselves make an owned result
borrow its caller's local variables. The compiler distinguishes that
storage from references carried by the actual element, key or value types:
returning `List<Int>` differs from returning `List<&Int>` whose elements
still borrow other values. Nested records and type aliases preserve this
distinction.

Owning the allocation does not extend the lifetime of a view into it.
A callback returning a reference into a collection must retain the
collection's lifetime, and a collection of references cannot outlive its
referents. The same rules apply when declarations come from a compiled
cog. A user type with the same short name does not inherit a standard
collection's storage contract.

### Operations

Pushing or popping at the end takes amortised O(1) time. Indexing takes
O(1). Inserting in the middle takes O(n) because later elements move.

| Operation | Element requirements | Result |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formats each element and inserts the separator between adjacent elements. An empty list produces empty text. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Adds cloned elements from left to right, starting with `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplies cloned elements from left to right, starting with `T.one()`. |
| `rows.flatten()` | `List<List<T>>` with `T: Clone` | Returns a new `List<T>` containing the cloned elements of each row in order. Empty rows contribute no elements. |

### Construction

| Operation | Result |
| --- | --- |
| `List.new()` | An empty list. A surrounding `List<T>` annotation can supply the element type. |
| `List.with_capacity(n)` | An empty list with space for the requested elements. Allocation failure raises a panic. |
| `List<T>.try_with_capacity(n)` | A `Result<List<T>, AllocError>`. A negative capacity yields `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfers the elements of an owned array into a list in source order. |
| `List.from_slice(slice)` | Clones the elements of a borrowed slice into a list. |

An array containing affine values is consumed by `List.from`. Use
`List.from_slice(&values[..])` to clone elements and keep the original array.
A list can also carry independent exclusive references to their original values.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

A successful reservation leaves the length unchanged. If a list stores
references, growing its buffer preserves their referents. A borrow of an
element slot must end before an operation that can relocate the buffer.
The specialized constructor can appear directly in a `match` expression,
including when the element type is a reference.

`[1, 2, 3]` constructs an array literal. `[0; 10]` repeats its element ten times.
Array-literal construction uses the canonical collection declaration and
its supported construction operation. A user type named `List`, generic
type arguments, or an `ArrayCoercible` marker alone does not grant that
operation.

A function or closure returning `List<T>` can copy a directly produced
packed numeric array into a new list that supports growth. This conversion
has [specific return-boundary limits](../language/types.md#returning-an-array-as-a-list);
it does not apply to every array-valued expression or function argument.

### Capacity & size

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` and `Deque.len()` can be called from a `pure fn`, including when the container holds affine elements. Both borrow the container and leave its elements live.

### Access

| Operation | Result | Out of bounds or empty |
|---|---|---|
| `xs[i]` | Element at index `i` | Panics |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Use a mutable accessor to edit an element in place. A successful lookup gives
the caller exclusive access to that slot. The list can grow or move again
after the last use of the borrow. Negative indices also return `None`.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("missing middle element"),
    };
    assert(xs[1] == 23);
}
```

### Raw pointers

`xs.as_ptr()` returns `*const T`. With exclusive access, `xs.as_mut_ptr()` returns `*mut T`. Keep the owner alive and the allocation stable while using a pointer. The initialized range contains `xs.len()` elements. A list with zero capacity can return a null pointer.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` and literals with a declared `List<Byte>` destination store consecutive bytes. Generic code gets the same layout when its element type resolves to `Byte`. These lists can supply a raw byte span to a foreign function.

A list supplied by a host or loaded from bytecode can hold each byte in a wider value slot. Both pointer methods check the stride before issuing a multi-element span. Indexing, iteration and borrowed slices also work with these wider slots. To obtain consecutive bytes from such a list, create a packed owner and copy the elements.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

For Value-slot-backed `List<Int>` and `Deque<Int>` allocations, 8-byte raw
reads and writes (`ptr_read`, `ptr_write`) through `as_ptr()` and `as_mut_ptr()`
track the exported heap backing across Tier 0 and Tier 1 so Verum's Value-slot
representation is decoded and encoded consistently and revoked before the
backing is freed. Raw allocations, packed `List<Byte>`, and foreign buffers
retain plain machine-word semantics; foreign APIs still require their own
explicit scalar or record layout.

### Mutation

| | |
|---|---|
| `xs.push(value)` | Appends one element. |
| `xs.try_push(value) -> Result<(), AllocError>` | On a growth failure it returns the allocator error and keeps the existing elements and capacity. The rejected value is dropped. |
| `xs.pop() -> Maybe<T>` | Moves out the last element. |
| `xs.pop_front() -> Maybe<T>` | Moves out the first element. An empty list returns `None`. |
| `xs.append(&mut other)` | Moves all elements to the end in order. The emptied list keeps its capacity. |
| `xs.split_off(at) -> List<T>` | Moves the suffix starting at `at` into a new list. |
| `xs.extract_if(predicate) -> List<T>` | Moves matching elements into a new list. Both lists preserve their original order. If the predicate panics, the source list keeps all its elements. |
| `xs.insert(index, value)` | Moves the value into the list and shifts the following elements one position to the right. |
| `xs.remove(index) -> T` | Moves out the stored element and shifts the following elements left. References carried by the returned value still borrow their original referents. |
| `xs.swap_remove(index) -> T` | Moves out the element at `index` and fills the gap with the last element in O(1) time. |
| `xs.swap(i, j)` | Exchanges two elements in place. Equal indices leave the list unchanged. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | extend from an iterator |
| `xs.retain(\|x\| pred(x))` | keep only matching elements |
| `xs.dedup()` | remove consecutive duplicates (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, faster, not stable |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Borrows the value (`&T`) and clones it once per element. Requires `T: Clone`. |
| `xs.fill_with(\|\| make())` | Calls the generator once per element. An empty list makes zero calls. |
| `xs.resize(new_len, value)` | T: Clone |

Both `swap` and `swap_remove` panic on an out-of-bounds index. Their
`@noescape &mut self` receiver limits the exclusive borrow of the list to
the call. If you remove an element from a `List<&Int>`, the returned
reference still borrows the original integer.

### Slicing

```verum
xs[a..b]              // panics on OOB range
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

For `T: Clone`, `xs.take(n)`, `xs.skip(n)` and `xs.slice(start, end)` each
return an independently owned `List<T>`. They call the element's `clone()`
once per selected position, in source order. An empty result calls no
element method. The two bounds of `slice` are clamped to the list and the
end is exclusive.

### Iteration

```verum
xs.iter()                 // ListIter<T>      lazy, Item = &T
xs.iter_mut()             // ListIterMut<T>   lazy, Item = &mut T
xs.into_iter()            // IntoList<T>      lazy, Item = T; consumes xs
xs.drain(start, end)      // Drain<T> owns the removed range, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALISED
xs.chunks_exact(n)        // List<List<T>>    MATERIALISED, remainder DROPPED
xs.chunks_exact_remainder(n)  // List<T>      the part chunks_exact drops
xs.windows(n)             // List<List<T>>    MATERIALISED
xs.enumerate()            // List<(Int, T)>   MATERIALISED
```

An owning list iterator moves its elements. For a `List<(Int, &Int)>`, each pair keeps its reference to the original integer. Collecting these pairs preserves both references in their original order.

:::caution{title="Some of these return heap addresses instead of elements"}
Checked at Tier 0 on `[1, 2, 3, 4]`, and the split is not
where you would guess:

| Answers correctly | Answers with pointers or worse |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` is reading an unrelated string out of the heap. The
lengths and the separators are right throughout, which is what makes
this survivable in a smoke test: only the ELEMENTS are wrong.

**Why the split falls where it does.** Although `List<T>` declares `{ len: Int, cap: Int, ptr: *mut T }`, Tier-0 VBC stdlib bodies that index directly off the raw pointer field can still mis-resolve elements, whereas methods that answer correctly are intercepted natively by the interpreter so their bodies never run. There are 41 such intercepts against 96 methods that touch the pointer.

Until that is fixed, prefer the intercepted spellings above, and check
any list-returning method you rely on by printing it once.
:::

`xs.drain(start, end)` removes the half-open range immediately. The list
can be used while its removed elements are consumed from either end.
Dropping the iterator releases each remaining element once. Both bounds
must satisfy `0 <= start <= end <= xs.len()`. An empty range leaves the
list intact.

**The lower group allocates.** `List` does not implement `Iterator` —
`chunks`, `windows` and `enumerate` are methods on `List` itself and each
one builds the whole result before returning it, so `xs.chunks(n)` on a
million-element list allocates a million elements' worth of chunks
whether or not you consume them all. The lazy forms exist and are reached
through `iter()`, which does implement `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — lazy
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — lazy
xs.iter().enumerate()     // lazy
```

### Searching

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Conversion

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clone into a new List
```

### Example

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### Pitfall — `swap_remove` destroys order

`swap_remove(i)` is O(1) because it swaps with the last element. If
order matters, use `remove(i)` (O(n)).

---

## `Map<K, V>` — hash map

Hash map with `K: Hash + Eq`. The
[source implementation](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
uses Robin Hood probing; the interpreter uses a separate runtime representation. See
[Map support](#map-support) for the resulting API limitations.

Two maps compare equal when they contain the same keys and each corresponding
value compares equal, regardless of insertion order. `V: PartialEq` supports
comparison. `V: Eq` additionally gives the map reflexive equality. Keys and
values can participate without implementing `Debug`.

The signatures and call shapes in this section are reference excerpts,
not standalone programs. For a complete lookup example, see the
[collections cookbook](/docs/cookbook/collections#map-values-and-mutable-access).

### Construction

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Size

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Access

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panics on missing
```

`get` takes its key by value and returns `V` inside `Maybe`; it does not
return a reference to the map's value slot. This is not a promise of a
deep copy: values containing references can still alias other objects.
`get_mut` borrows the key and, when present, returns a mutable reference
to the stored value. Replacing `*value` through that reference updates
the original map.

Keep the map alive and end the returned borrow before inserting,
removing or clearing entries, reserving capacity, shrinking, or otherwise
rebuilding its table. These operations can remove or relocate slots.
Changing the stored value through `&mut V` does not permit a concurrent
change to the map's structure. This is a validity requirement; it is not
a claim that every stale-reference use is detected.

### Mutation

```verum
m.insert(key, value) -> Maybe<V>       // returns old value if any
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter yields (K, V)
```

With `m.insert_if_absent(key, value)`, a vacant key returns `Result.Ok` with a mutable reference to the newly stored value. A duplicate key preserves the stored key and value. In this case `Result.Err` returns the supplied value to the caller. End the mutable borrow before removing entries or reserving capacity.

### Map support

Focused interpreter checks cover present and missing keys, scalar replacement
through `get_mut`, and mutation inside nested variant values. A subsequent
`get` observes the changed entry. This does not establish complete Map support.

The source methods and runtime representation do not share one
entry layout: the source uses slots containing key, value, hash and probe
distance, while the interpreter stores key/value pairs.

The entry API and other methods that access the source layout, including
`get_key_value` and `remove_entry`, remain incomplete. Failures are not
restricted to empty maps. A successful `get` does not establish that these
methods can read the same table correctly. Iterator helpers and map copying
also have separate limitations listed under [open defects](#open-defects-in-collections).

Use `get` or `get_or` followed by `insert` for insert-or-update code;
the [cookbook](../cookbook/collections.md#the-entry-api) shows this pattern.
These interpreter results do not establish native AOT support, general
entry-API support, or enforcement of every borrow invalidation rule.

### Entry API — insert-or-update without double lookup

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// On Occupied only:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // returns old
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iteration

| Method | Iterator | Item |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; consumes the map |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; consumes entries |

Each call to `next()` on a map drain moves one occupied key and value to the caller. Dropping the drain early drops the remaining entries. The empty map keeps its capacity for later insertions.

`keys()` and `values()` return iterators. Call `next()` to advance them;
exhaustion returns `Maybe.None`. `keys_list()` and `values_list()` collect
owned values into lists and require `Clone` for the corresponding item type.
For a key or value iterator, `len()` counts the entries still available.
A successful `next()` reduces this count by one. An iterator over an empty map
has length zero.
These operations have interpreter coverage for populated and empty maps.

The interpreter reads both fields in place and computes 76 in this example.
On macOS the native program terminates with a segmentation fault.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**Iteration order is UNSPECIFIED.** `Map` is open-addressed with
tombstones and `resize` moves entries, so the order is a function of
hashes and of the insert history — for example, inserting
`zebra, apple, mango, kiwi` and iterating the keys can yield
`mango kiwi apple zebra`. Nothing in `core/collections/map.vr` promises
otherwise, and the `Hash` impl below is deliberately order-independent
for the same reason. Sort the keys when you need an order, and never
compare a `Map`'s iteration against a literal in a test.

Shared iteration keeps ownership in the map. Affine keys and values can be
inspected through the returned references, including when several keys share a
hash. `into_iter()` transfers ownership of each key and value to the caller.

`iter_mut()` borrows the map exclusively and yields a shared key and a mutable
value. A write through the returned value changes the entry seen by `get()`.
`values_mut()` yields the mutable value alone. Keep the map alive until its
iterator and its borrowed entries are finished. `drain()` removes entries
and yields owned pairs.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API sketches

These reference sketches describe the declared entry API and retain the
[interpreter limitation](#map-support) above.

```verum
// count words
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// group by key
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// insert or update
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Pitfall — mutating while iterating

Do not insert, remove, clear or resize the map while its iterator is in
use. Collect changes and apply them after iteration, or use `retain`.

---

## `Set<T>` — hash set

`T: Hash + Eq`.

### Construction

| Constructor | Result |
|---|---|
| `Set.new()` | An empty set |
| `Set.with_capacity(cap)` | An empty set with room for at least `cap` elements |
| `Set.from(values)` | A set containing the distinct values from the array |

### Size & access

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // returns the stored value
```

`s.iter()` borrows the set and has item type `&T`. Both `s.into_iter()`
and `s.drain()` yield owned elements. Inserting a duplicate returns `false`
and preserves the stored key. Cloning a set whose elements implement `Clone`
produces an independent set. On macOS, native programs that create and
copy a `Set<Text>` or store keys with a custom destructor can terminate
during execution.

A set drain skips removed keys. After exhaustion, further calls to `next()` return `Maybe.None`.

`find(predicate)` returns `Maybe.Some` with the first matching key in traversal order, or `Maybe.None` when the predicate matches no key. The returned reference borrows the stored key from the set.

### Mutation

```verum
s.insert(value) -> Bool        // true if it was new
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // remove + return the stored value
s.replace(value) -> Maybe<T>   // replace if present
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` inserts a missing key and returns `Maybe.None`. For an equal key, the set stores the incoming key and returns the previous key in `Maybe.Some`.
`into_list()` consumes the set and returns its keys in unspecified order. The list keeps ownership of every stored key.
Both operations accept affine keys that implement `Hash` and `Eq`.

### Set algebra

```verum
a.union(&b)                 // Set<T>   — a NEW set, not an iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**All four return a `Set<T>` outright**, built eagerly — `union` clones
`self` and inserts the other side's elements. They are not lazy views,
there is nothing to `.collect()`, and `Set<T>` has no `.copied()`. Each
therefore requires `T: Clone`.

`a.extend_from_set(&b)` adds keys and preserves the representative in `a` when the sets contain equal keys. `a.remove_from_set(&b)` removes their common keys. `a.symmetric_difference_update(&b)` removes common keys and adds keys found only in `b`. Each update borrows the source set for the duration of the call.

The in-place intersection `a.retain_from_set(&b)` removes every key of `a` that has no equal key in `b`. Each surviving key keeps its original value in the receiving set. This operation also accepts affine keys.

### Example

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Protocol implementations

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // order-independent
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Plus set operators on &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// and in-place BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

The `Eq` and `Hash` impls are order-independent — two sets with the
same elements but different insertion order compare equal and hash
identically.  Implementation delegates to the underlying
`Map<T, ()>` so set semantics fall out for free from map's
order-independent invariants.

---

## `Multiset<T>` — hash bag with multiplicities

`T: Hash + Eq`. Generalisation of `Set<T>`: every element carries
an integer **multiplicity** ≥ 1. Insert a value already present →
multiplicity increments; remove → decrement; reaching zero evicts
the entry.

Backed by `Map<T, Int>` exactly the way `Set<T>` is backed by
`Map<T, ()>` — same Robin-Hood hashing, same amortised O(1) per-
element ops.

### Two distinct sizes

Multisets have two natural "size" notions, both exposed:

| Method | Returns | Cost |
|---|---|---|
| `distinct_len()` | number of unique elements (= \|support\|) | O(1) |
| `cardinality()` | sum of multiplicities (Σ counts) | O(1) — cached |

The deprecated `len()` is **not** provided to force the choice —
`Set.len()` has one answer, `Multiset.len()` would have two; making
the caller pick prevents silent wrong-size bugs.

### Construction

| Constructor | Behavior |
|---|---|
| `Multiset.new()` | Creates an empty bag. |
| `Multiset.with_capacity(cap)` | Preallocates buckets for distinct keys. |
| `Multiset.try_with_capacity(cap)` | Returns the bag or an `AllocError`. A capacity overflow retains the requested size. |
| `Multiset.from(values)` | Takes an array of keys and counts each occurrence. |
| `Multiset.from_counts(pairs)` | Takes an array of key and count pairs. Positive counts add together. Zero and negative counts contribute nothing. |

Both array constructors take ownership of their keys. Keys need `Hash + Eq`. Borrowed lookups and removals also work for keys without a `Clone` implementation.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Access

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicities
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicity of v (0 if absent)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutation

```verum
m.insert(value)            -> Int      // returns new multiplicity
m.insert_n(value, n)       -> Int      // increment by n; n ≤ 0 is a no-op
m.remove(&value)           -> Int      // decrement by 1; saturates at 0
m.remove_n(&value, n)      -> Int      // decrement by n; saturates
m.remove_all(&value)       -> Int      // evict entirely; returns evicted count
m.clear()
m.retain(|v, count| pred(v, count))    // keeps `cardinality` consistent
```

Fallible counterparts (`try_insert`, `try_insert_n`, `try_reserve`)
return `Result<_, AllocError>` instead of panicking on growth.

### Algebraic operations

Standard multiset algebra (Knuth TAOCP §4.6.3) over (ℕ, +, max, min):

| Op | Per-element semantics | Notation |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (multiset disjoint sum) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` follow the multiset definitions
(every-element multiplicity ≤, ≥, share-no-support respectively).

### Iteration

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinct + multiplicity
m.distinct_iter()              // Iterator<&T>                  — distinct only
m.to_list()       -> List<T>   // expand by multiplicity (cardinality entries)
m.to_count_list() -> List<(T, Int)>   // (element, count) without expansion
```

Both cursors lend the stored keys. Creating another owned bag with the algebra methods or expanding its contents with `to_list` or `to_count_list` requires `T: Clone`.

If a `retain` predicate throws, entries already rejected stay removed. The bag retains the correct total multiplicity of the surviving keys.

On macOS, adding three occurrences of an affine key already present twice can return an incorrect multiplicity in a native executable. The interpreter returns five.

### Statistics

```verum
m.mode() -> Maybe<&T>          // element with largest multiplicity (ties broken arbitrarily)
```

### When to choose Multiset vs Set

* **Set** — identity / membership only; "is x present?".
* **Multiset** — frequency counting; "how many times has x occurred?". Statistical aggregations, deduplication-with-counts, MVCC bag semantics, simplicial-multiset structures, fractal-holon sub-holon multisets.

### Protocol implementations

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // every element same multiplicity
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Multiset equality is structural — same support, same per-element
multiplicity. Two multisets with the same elements but different
insertion order compare equal.

---

## `Deque<T>` — double-ended queue

Ring buffer. O(1) push/pop at both ends.

| Constructor | Behavior |
|---|---|
| `Deque.new()` | Creates an empty deque. |
| `Deque.with_capacity(cap)` | Preallocates space for at least `cap` elements (panics on allocation failure). |
| `Deque.try_with_capacity(cap)` | Fallible preallocation returning `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Moves elements from an owned `List<T>` (`From<List<T>>`). |
| `Deque.from_list(&list)` | Clones elements from a borrowed `List<T>` (`T: Clone`). |
| `Deque.from_iter(iter)` | Builds a deque by consuming any `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Convenience helper (re-exported at `core.collections`) cloning from a slice (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = front
q[i]                      // panics on OOB
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implements `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>`, and `Length`.

Use as FIFO (`push_back` + `pop_front`) or LIFO (`push_back` + `pop_back`).

Removing an element from the front of a `Deque<&Int>` returns the stored
reference. That reference can outlive the deque when its referent does.
Returning a reference to a local integer that went into the queue is rejected.

`Deque.from_iter(cursor)` consumes the cursor and appends each item in the order
returned by `next()`. A deque can keep references the cursor held to external
values. A reference into the consumed cursor would outlive its storage and is
rejected.

`q.split_off(at)` moves the suffix into a new deque in its original order.
The first `at` elements stay in `q`. Splitting supports affine elements and
panics if `at` is negative or exceeds `q.len()`.

`q.truncate(n)` drops excess elements from the back and retains the allocated
capacity. A negative length empties the deque.

`q.resize(n, &value)` calls `value.clone()` once per added element. Shrinking
drops elements from the back. `q.intersperse(&separator)` clones the elements
into a new deque and inserts one clone of the separator between each pair.
A clone can retain a reference to its source, so the borrowed exemplar must
outlive any such reference in the result.

`q.fold(seed, step)` visits elements from front to back. Each call to `step`
takes the previous accumulator by value and borrows the current element.
An empty deque returns the seed. References carried by the seed, borrowed
from an element or captured by the callback retain their original lifetimes.

`q.is_sorted()` compares adjacent elements in logical order. The comparison
function passed to `is_sorted_by` and the key function passed to
`is_sorted_by_key` borrow the original elements. These operations also work
with affine elements.

`q.extract_if(predicate)` visits each element from front to back. It moves
matching elements into a list and keeps the others in the deque. Both retain
their original order. If the predicate throws, every element remains in its
original slot.

`q.dedup()` keeps the first element in each run of equal values and returns
the number removed. `dedup_by` supplies the equality test, and `dedup_by_key`
compares the keys of the last retained element and the current element.
If a comparison or key function throws, the deque keeps all its original
elements in order.

---

## `BinaryHeap<T>` / `MinHeap<T>` — priority queue

Max-heap: `BinaryHeap<T>`. Min-heap: `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // heapify in O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // unordered drain; HeapDrain
h.drain_sorted()          // yields in heap order; HeapDrainSorted
h.into_sorted_list() -> List<T>   // ascending; `to_list` keeps heap order
h.iter()                  // unordered
```

`push_pop(value)` returns the input when the heap is empty or the input ranks at
least as high as its current maximum. Otherwise it returns the old maximum and
keeps the input. `replace(value)` always keeps the input and returns the previous
maximum as a `Maybe<T>`. On a nonempty heap, `PeekMut.replace(value)` consumes
the guard and returns the old maximum directly. All three operations transfer
ownership of the returned element and accept affine values that implement `Ord`.

`BinaryHeap.from_list(items)` consumes the list and builds the heap in its
existing allocation in linear time. `into_sorted_list()` returns the elements
in ascending order in that allocation. These operations and
`heap.extract_if(predicate)` move elements, including affine values.
Extraction restores heap order for the retained elements. If the predicate
panics, the heap keeps all its elements.

`BinaryHeap.from_iter(cursor)` collects the items and builds a heap in linear
time. `extend` and `try_extend` insert items into the existing heap. Equal
items keep their multiplicity when popped.

`heap.iter()` visits elements in heap order. The first call to `next()` on a
nonempty max-heap yields a reference to its largest element. The reference
borrows the heap and can outlive the local cursor that produced it.

`heap.top_k(k)` clones the largest elements in descending order.
`heap.bottom_k(k)` clones the smallest in ascending order. Both return an
empty list when `k <= 0` and include duplicates.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### Min-heap via wrapping

For "min by custom key", wrap values in `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Protocol implementations

| bounds | protocol | type | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | compares elements in priority order |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | hashes elements in ascending order |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Equality and hashing rank the positions of the elements and leave the heaps
intact. Heaps with the same elements and multiplicities compare equal and
produce the same hash across different insertion orders.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordered

A B-tree keeps keys in the order defined by `K: Ord`. Each node holds up to eleven keys. When a node fills, insertion splits it and moves the median key and its value into the parent.

Insertion and removal move keys and values. An affine key needs an `Ord` implementation and the value can be affine as well. An equal key replaces the stored value. `insert` returns the previous value in `Maybe.Some` and preserves the entry count. Inserting a new key returns `Maybe.None`. `get(&key)` uses the same ordering and returns `Maybe.None` when the key is absent.

`get_mut(&key)` returns a mutable reference to the value for an existing key. Mutating the borrowed value updates the entry in place. `remove_entry(&key)` removes the entry whose key compares equal to the argument. The returned pair contains the stored key and its value. Both operations return `Maybe.None` when the key is absent. `pop_first()` removes the least entry and `pop_last()` removes the greatest.

`iter_mut()` visits entries in key order. Each pair borrows its shared key and mutable value from the same tree node. Updating the value is visible through a later `get`, including when the key orders by just one of its fields.

`keys_list()` clones keys, `values_list()` clones values, and `to_entries()` clones both fields of each pair. All three lists follow the ordering of the keys. A clone can borrow a field of the stored entry. The tree must stay alive while that reference is in use.

`filter` and `partition` call the predicate once per entry in key order. Filtering clones only the entries that pass the predicate. `fold` visits entries in the same order. A mapped value can borrow a field of the original entry. Keep the tree alive while using that field.

`into_iter()` consumes the tree and yields its stored entries in key order. A map yields `(K, V)` and a set yields `T`. Dropping the iterator drops its remaining entries. A stored reference remains usable while its referent is alive. Use `iter()` to borrow entries and keep the tree for later operations.

`drain()` empties the map and yields its stored key-value pairs in key order. The map can accept new entries while the drain iterator is still in use. `into_keys()` and `into_values()` consume the map and return the stored keys or values in the same order. `destination.append(&mut source)` moves the entries into the destination and empties the source. For equal keys, the destination keeps its stored key and takes the value from the source.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Here `previous` is `Maybe.Some(34)`, `current` is `Maybe.Some(73)`, and `prices.len()` is `1`.

### Common operations (BTreeMap/BTreeSet both)

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` requires `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` also provides `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | sorted ascending |
| `.keys() / .values() / .values_mut()` | map only |
| `.into_iter()` | consumes the tree and yields owned entries |
| `.drain()` | drain all entries (`K: Clone, V: Clone` on map; `T: Clone` on set) |
| `.retain(\|k, v\| pred) / \|v\| pred` | requires `Clone` on retained keys/values |
| `.clear()` |  |

### Ordered operations

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // smallest
m.last_key_value()  -> Maybe<(&K, &V)>    // largest
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterator in range (shared refs)
m.iter_mut()  m.values_mut()     // mutable iteration is whole-map
m.split_off(&key) -> BTreeMap<K,V>   // split into two halves (K: Clone, V: Clone)
```

### Entry API

Same shape as `Map`'s entry API (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), with `where K: Clone, V: Clone` on
`BTreeEntry` mutation methods.

### Example — windowed metrics

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … populate …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Choice guide

| Need | Use |
|---|---|
| key lookup, any order | `Map<K,V>` (hash) |
| key lookup **+** ordered iteration | `BTreeMap<K,V>` |
| set membership, any order | `Set<T>` |
| set membership **+** ordered iteration / range queries | `BTreeSet<T>` |
| FIFO/LIFO queue | `Deque<T>` |
| priority queue | `BinaryHeap<T>` (or wrap in `Reverse` for min-heap) |
| "just a list" | `List<T>` |

---

## Slice utilities (`slice.vr`)

> **Status: partial**.
> `&[T]` is the source-level type for a borrowed view of a contiguous
> run of `T`, but at the VBC runtime slice receivers share the `List`
> runtime kind, so methods declared in `implement<T> [T] { ... }` that are
> not also present on `List<T>` dispatch through `CallM` and can fail with
> `method 'List.<name>' not found`. The working surface — methods
> with a parallel `List<T>` implementation — is conformance-tested
> under `--interp`:
>
> | Method | Conformance |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | supported |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | supported |
> | `min`, `max`, `contains` | supported |
> | `iter()` → `SliceIter.next()` | supported |
>
> Slice-only methods — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — remain limited because `&[T]`
> shares the `List` runtime dispatch kind at those call sites.

`&[T]` is the shared type for "borrowed view of a contiguous run of
`T`". All collections' `.iter()` and indexing yield slices where it
makes sense.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // sliding, size-n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterator of sub-slices
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // unsafe bridge (no as_mut_ptr on [T])
```

`List<T>.as_slice()` and `List<T>.as_mut_slice()` give you `&[T]` /
`&mut [T]` for interop with slice-accepting functions.

### Exchanging elements across a split

For a mutable slice, `split_at_mut(middle)` returns the part before `middle`
and the part starting there. The two parts borrow the same owner. An element
from each part can be passed to `swap` in the same call. Splitting at zero
leaves the first part empty. Splitting at the length leaves the second empty.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

A slice also has a `swap(a, b)` method. Both indices are relative to that
slice. Equal indices leave the element in place, and either index outside the
slice triggers a bounds assertion.

### Searching and ordering borrowed slices

`binary_search_by_key` takes a borrowed query and a function that extracts
an ordered key from each element. The slice must already be sorted by that
key. A hit returns `Result.Ok(index)` at one matching element. A miss
returns `Result.Err(index)` at the insertion position, including either end.

`sort_by` and `sort_by_key` preserve the original order of equal elements.
They compare borrowed elements and move them by swapping, so affine elements
and keys can participate. Their temporary storage is proportional to the
slice length and holds integer positions.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` borrows its donor and clones it into each element. An integer such as
`fill(42)` is borrowed automatically. `copy_from` and `copy_from_slice`
require equal slice lengths and `Copy` elements.

`rows.as_slice().chunks(2)` borrows from `rows`. With `[11, 13, 17]`,
successive calls to `next()` yield `[11, 13]`, then `[17]`, then `Maybe.None`.
You can still read the first chunk after obtaining the second while `rows`
remains alive. The interpreter also returns the first exact chunk, sliding
window or predicate-delimited piece.
On macOS, native compilation can also reject the slice method target for
`binary_search_by_key` or the comparator call in `sort_by`.


---

## Implementation summary

| Collection | Default implementation | Notes |
|---|---|---|
| `List<T>` | growable contiguous buffer, factor = 2 | `@repr(contiguous, growth = N)` overrideable |
| `Map<K,V>` | Robin Hood probing in source; separate interpreter storage | See [Map support](#map-support); source and interpreter use distinct entry representations. |
| `Set<T>` | Robin Hood `Map<T, ()>` | thin wrapper over `Map<T, ()>`; inherits order-independent `Eq` and `Hash` |
| `Multiset<T>` | Robin Hood `Map<T, Int>` | cached total `cardinality()` and distinct count `distinct_len()` |
| `BTreeMap<K,V>` | B-tree of minimum degree 6 | up to eleven keys per node |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordered by `T: Ord` |
| `BinaryHeap<T>` | array-backed binary heap | binary layout |
| `Deque<T>` | ring buffer | rotation is pointer-update only |

## Complexity comparison

| Collection | Lookup / Access | Insert | Remove | Push / Pop ends | Ordered iteration |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` by index; `O(n)` search | `O(1)`* back, `O(n)` middle | `O(1)` back / `swap_remove`, `O(n)` ordered | `O(1)`* back, `O(n)` front | Index order |
| `Deque<T>` | `O(1)` by index | `O(1)`* front/back, `O(n)` middle | `O(1)` front/back, `O(n)` middle | `O(1)`* both ends | Insertion / queue order |
| `Map<K, V>` | `O(1)` avg | `O(1)`* avg | `O(1)` avg | — | Unspecified |
| `Set<T>` | `O(1)` avg | `O(1)`* avg | `O(1)` avg | — | Unspecified |
| `Multiset<T>` | `O(1)` avg | `O(1)`* avg | `O(1)` avg | — | Unspecified |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` min/max (`pop_first`/`pop_last`) | Ascending `Ord` order |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` peek max/min | `O(log n)` | `O(log n)` pop max/min | `O(log n)` | Via `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` avg | `O(1)` avg | `O(1)` avg | `O(1)` LRU eviction | Recency order |
| `Trie<V>` | `O(\|key\|)` bytes | `O(\|key\|)` bytes | `O(\|key\|)` bytes | — | Prefix traversal |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` per weighted draw | `O(n)` build (`from_weights`) | — | — | — |

*\* Amortized complexity across resizes or path-compression steps.*

---

## Caches

### `LruCache<K, V>`

Inserting an equal key replaces its value and returns the previous value.
`get(&mut self, key: &K) -> Maybe<V>` moves the matching entry to the most
recently used position and returns an owned copy (requiring `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` likewise marks a
present key as most recently used and updates `hits()` / `misses()`, but
borrows the stored value mutably in place without requiring `V: Clone` —
suitable for in-place updates or non-`Clone` stateful values (the `@noescape`
key bound keeps the returned `&mut V` tied solely to `&mut self`; finish the
borrow before mutating the cache via `insert`, `remove`, or `clear`).
`peek` leaves the entry's position unchanged and returns an owned copy
(`V: Clone`). Keys require `Hash + Eq`. `remove` transfers the stored value
to the caller, including affine values.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` provides read-only `size()`, `hits()`, `misses()` and
`evicted()` counters. Both caches clamp capacities below one to one
and preserve their counters across `clear()`.

### `TtlCache<K, V>`

`TtlCacheConfig.new(capacity, default_ttl)` sets the capacity and the
default lifetime. `insert_with_ttl` sets an individual entry's lifetime.
`get` checks the monotonic deadline and returns a reference to the stored
value while the entry is live. Bind the query before keeping an explicitly
typed `Maybe<&V>`, and finish using the reference before mutating the cache.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` returns the number of removed entries. A lookup or
purge that removes an expired entry increments `expired()`. Capacity
eviction increments `evicted()`. The remaining statistics use the same
accessors as `LruCache`.

On macOS native builds, the first `insert(5, 19)` completes in both
caches and the LRU reports a size of one. The subsequent `get(&5)` can
give an incorrect result in either cache. The interpreter retrieves 19
from both.

---

## Probabilistic sketches

The Bloom / HLL / Count-Min trio — bounded-memory answers to
"is X there?", "how many distinct?", "how often?". Each sketch uses
HMAC-SHA256 keyed hashing seeded with per-filter CSPRNG keys via
`core.random.secure.fill_secure`, so adversarial inputs cannot skew past the
theoretical error bound.

### `BloomFilter`

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // expected items
    1000,      // target FP rate × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // atomic check-and-set
bf.clear();                                 // new HMAC key generated
```

Kirsch-Mitzenmacher double hashing: one HMAC call → two 64-bit
halves → k probe offsets via `h1 + i × h2 mod m`. Typical
operation: ~150 ns end-to-end.

### `HyperLogLog`

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0.81% error
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Mergeable sketches across processes share a 32-byte key.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 with small-range linear-counting correction.
Precision `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) controls
memory and accuracy; `DEFAULT_PRECISION` (`14`) matches the Redis
`PFCOUNT` default.

### `CountMinSketch`

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% error (ε) at 99.9% confidence (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // may over- but never under-report
```

Cormode & Muthukrishnan 2005. Width w = ⌈e / ε⌉, depth d =
⌈ln(1/δ)⌉. Saturating `UInt32` cells — no wraparound even at hot
items past 4 billion observations.

### `Reservoir<T>`

`Reservoir.new(k)` clamps capacity to at least one. `offer(item)` retains
the first `capacity()` items. Once full, it draws an unbiased rank from the
operating system's random source. When the rank is below capacity, the new
item replaces that slot. The return value tells whether this offer retained
the item. After observing `n` items, each has retention probability
`min(1, capacity / n)`.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` counts retained samples and `seen()` counts accepted calls to
`offer`, including calls that discarded their inputs. The counter supports
the full `UInt64` range. Offering one more item after `UInt64.MAX` observations
panics before the sample changes.

`reset()` drops retained elements, preserves capacity and resets the count
to zero. `take()` consumes the reservoir and transfers its samples, including
affine records, into an owned `List<T>`. Sample elements do not need `Clone`.

---

## `ConsistentHashRing`

```verum
let mut ring = ConsistentHashRing.new();    // 160 vnodes default (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama-compatible position derivation — virtual-node positions
are `sha256(node_name + "-" + decimal(vnode_idx))[..8]` as little-endian
`UInt64`. Wire-compatible with memcached Ketama, Redis ring_hash,
Envoy `ring_hash` load balancer.

Adding/removing one node moves only `key_count / node_count`
entries (the consistent-hashing property). `nodes_for_key(key, N)`
returns N distinct nodes in preference order — primary first,
then replicas.

---

## `AliasSampler` — O(1) weighted sampling (`core.collections.alias_sampler`)

Walker's alias method (built via Vose's `O(n)` two-queue algorithm) draws discrete indices from arbitrary finite non-negative weights in `O(1)` time per draw using CSPRNG entropy (`random_u64` with rejection sampling to eliminate modulo bias). Mount explicitly from `core.collections.alias_sampler` (not re-exported at `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* probability + alias tables */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // index in 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // clone of sampled item
    public fn len(&self) -> Int;
}
```

`AliasError` implements `Display`, `Debug`, `PartialEq`, and `Eq`. Weights may be unnormalized; a zero weight never samples, while an empty slice or an all-zero weight vector returns `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Current conformance status"}
`core.collections.alias_sampler` carries status **partial** in the conformance inventory: its unit, property, integration, and regression suites pass under the interpreter (`AliasError` variants and sampler metadata), while broader native AOT parity remains tracked separately.
:::

---

## `UnionFindInt` and `UnionFind<T>` — Disjoint-Set Union

Use a disjoint-set forest to track components as edges arrive. A successful union merges two components. Repeating the union returns `false`. Queries can determine membership, component size, or the representative shared by every member.

### Dense integer keys

`UnionFindInt.new(n)` creates one component for each integer in `0..n`. A shared borrow can inspect the forest with `representative`. With an exclusive borrow, `find` also compresses the path, making subsequent queries cheaper.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### Generic keys

`UnionFind<T>` accepts keys implementing `Hash` and `Eq`. It stores each distinct key once and resolves hash collisions using equality. A dense integer forest tracks the components. Only `find`, which returns an owned key, requires `T: Clone`.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` registers a key and `union` registers both endpoints. Queries treat an unregistered key as its own singleton and leave the registered key count unchanged. The representative can change after a union. Use `same_set` to test membership.

### Operation costs

| Operation | Dense forest |
| --- | --- |
| `representative` through a shared borrow | `O(log n)` worst case by union by rank |
| `find`, `union`, `same_set`, `component_size` | Amortized `O(α(n))` with path compression |
| `len`, `component_count` | `O(1)` |
| `clear` on `UnionFindInt` | `O(n)` |

Generic operations also hash each queried key and compare keys that share its hash. When every key has the same hash, a lookup can examine all registered keys.

---

## Open defects in collections

The recorded populated-map controls identify three failure families.
These results apply to the tested interpreter surface; they do not
establish complete native coverage.

| Defect | Where it shows | Evidence |
|---|---|---|
| Source-layout access can fail: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | includes populated maps; method and path matter | field-access failures; see [Map support](#map-support) |
| `clone` and `partition` can trap | copying and partitioning a map | a null dereference at `Map.clone` and `Map.partition` |
| `extend` cannot find `next` on its receiver at all | merging one map into another | the map arrives where an iterator was expected |

`entry` also has a failing populated-map control. An empty map is not a
sufficient explanation for the failure.

Basic lookup and update operations have interpreter coverage. This does
not establish correctness for every entry operation, iterator helper,
capacity change or native execution path; consult [Map support](#map-support).

Key and value iterators, including `keys_list()` and `values_list()`,
have interpreter execution coverage. Map copying remains a separate
limitation: `Data.merge` in `core.base.data` calls `Map.clone` and can
encounter its failure.

### Workarounds

`to_entries()` answers, so a pair-yielding lookup is a filter over it.
For `entry`-shaped code, use `get` followed by `insert` when a separate
lookup and update fits the operation.

### Focused working controls

These behaviours have individual execution controls:

* **`Map.get` on a miss** yields `Maybe.None`.
* **`Map.get_mut`** yields `Maybe.None` on a miss and a mutable reference
  on a hit. Scalar replacement and nested variant mutation are visible
  through a subsequent lookup under the interpreter.
* **`Map.contains_key`** answers `true` for a present key and `false` for
  an absent one.
* **`Text` equality** on byte-identical literals is `true`, and `false`
  on different ones.
* **`Text.from_utf8_unchecked`** builds a Text whose `as_bytes().len()`
  matches its `len()` — two bytes in, two bytes out.
* **`Reservoir.offer`** uses the operating-system entropy provided by `random_u64`.

Use the runnable controls and linked per-module audits to evaluate the
relevant API and execution backend.

## Collection architecture

Coverage differs across collection modules under the interpreter; the table
summarizes supported surfaces and known limitations.

| Module | State | Known limitations |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) describes replacement, transfer and count overflow. |
| `toposort` | partial | [Graph collections](#graph-collections) describes ordering and macOS native coverage. |
| `heap` | usable | `Heap.into_inner` does not dispatch on a generic receiver |
| `set` | usable | `into_list` and `extract_if` |
| `map` | partial | [Map support](#map-support) describes lookup, mutation, entry and iterator limitations. |
| `list` | usable | `List.of`, `from_elem`, `fill` and the shuffle helpers |
| `slice` | usable | `position` dispatches to the wrong method |
| `multiset` | limited | `iter()` does not dispatch through the wrapper |
| `trie` | partial | The interpreter supports exact and prefix operations. macOS native execution has limits for fixed-array keys and longest-prefix lookup. [Byte trie](#byte-trie) |
| `btree` | partial | The interpreter supports insertion, mutable lookup, removal of stored entries and extraction of both ends across node splits and merges. Native execution on macOS can fault during a program that grows the map across multiple node splits. |
| `bloom` / `hyperloglog` / `count_min` | limited | the hashing helper they share does not resolve across module boundaries |
| `alias_sampler` | limited | construction is blocked by the same resolution defect |

The three probabilistic structures and `alias_sampler` share one cause:
a call that crosses a module boundary is resolved by numeric id within the
producing module, so a stdlib body reached transitively — one whose home
module the program never mounted directly — can land on an unrelated
function. All four share that cross-module call-resolution limitation.

---

## See also

- **[base](/docs/stdlib/base)** — `Iterator` protocol and adapters.
- **[text](/docs/stdlib/text)** — `Text` (semantic "collection of Unicode scalars").
- **[math](/docs/stdlib/math)** — fixed-width bit-vectors (`core.math.bitvec.BitVec`) and mathematical collections.
- **[sync](/docs/stdlib/sync)** — locking wrappers (`Mutex<List<T>>`, etc.).
- **[Language → patterns](/docs/language/patterns)** — slice, record, rest patterns over these types.
