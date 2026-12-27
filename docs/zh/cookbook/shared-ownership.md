---
title: "Shared<T> 与使用 Weak<T> 打破循环引用"
description: "多所有权堆分配、引用计数与无泄漏打破循环引用。"
locale: "zh"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/zh/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` 表示独占所有权；`Shared<T>` 通过原子引用计数实现多所有权。`Weak<T>` 用于打破循环引用。

## 快速开始 {#quick-start}

通过 `get_mut()` 原地修改唯一拥有的 `Shared<Int>`，随后将其克隆以在多个句柄间共享只读所有权，并观察 `strong_count()` 的变化：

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

### 何时使用 `Shared` {#when-to-reach-for-shared}

- 多个任务需要访问同一份数据。
- 你希望数据在不再被任何地方引用时自动释放。
- 你无法（或不希望）强制指定单一所有者。

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // 强引用计数增至 2
let copy2 = config.clone();        // 增至 3
config.strong_count();            // -> 3
```

所有克隆都指向同一份底层负载。最后一个强所有者释放该负载。弱句柄的生命周期可以长于负载本身，并会保留用于存放引用计数的那块分配内存。

### 使用 `get_mut` 进行独占访问 {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

共享读取请使用 `borrow()`（或 `get()`）。通过 `get_mut()` 写入则要求持有可变句柄、强引用计数为 1 且弱引用计数为 0。`is_unique()` 仅检查强引用计数。

在 `core/base/memory.vr` 内部，`get_mut()` 会在检查 `strong_count == 1` 时通过比较并交换（CAS）将弱引用计数字置为原子锁定状态（`WEAK_COUNT_LOCKED`），从而与并发的 `downgrade()` 调用串行化。当 `T: Clone` 且需要写时复制修改时，请使用 `make_unique()`；当你作为最后一个强所有者需要将 `T` 移出时，请使用 `try_unwrap()`。对于由多个任务并发更新的值，请改用共享原子计数器或带同步机制的容器。

### 不使用 `Weak` 时循环引用会泄漏 {#cycles-leak-without-weak}

子节点通过 `Shared` 指向父节点会产生原子引用计数无法自行打破的引用环：

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// 父节点拥有子节点；子节点拥有父节点。双方引用计数永远不会归零。
// 发生内存泄漏。
```

### 使用 `Weak` 打破环路 {#break-with-weak}

下面的声明草图展示了由父节点拥有子节点边、并通过弱引用回指父节点的结构：

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // 非所有权引用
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

更新共享节点需要显式的可变修改 API。上述所有权拓扑本身并不允许通过克隆句柄直接修改；当原始强句柄仍然存活时，`clone().get_mut().unwrap()` 无法获得独占访问权。

- `s.downgrade() -> Weak<T>` — 创建一个非所有权句柄。
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — 如果目标仍然存活则返回 `Some`；如果最后一个 `Shared` 已被释放则返回 `None`。
- `Weak` 不会维持负载对象存活；仅由 `Shared` + `Weak` 组成的环路能够正确释放。

### 典型场景 {#typical-cases}

| 关系 | 模式 |
|---|---|
| 树（父节点拥有子节点） | 父节点持有 `Shared`，子节点持有 `Weak` 反向指针 |
| 观察者模式 | 主题持有 `List<Weak<Observer>>`；观察者持有 `Shared<Subject>`（或不持有） |
| 对已加载值使用弱引用的缓存 | `Map<Key, Weak<Value>>` |
| 带共享节点的图 | `Shared<Mutex<GraphData>>` — 集中存储数据，从根本上避免环路 |

### 计数检查 {#count-inspection}

```verum
let strong = s.strong_count();      // 当前 Shared 克隆数量
let weak = s.weak_count();          // 当前 Weak 克隆数量
```

### 线程安全 {#thread-safety}

- 当 `T: Send + Sync` 时，`Shared<T>` 同时满足 `Send` 和 `Sync`。
- 克隆与释放操作都是原子的。
- **内部可变性仍然需要同步** — 多任务写入时需包装在 `Mutex<T>` / `RwLock<T>` 中，或使用原子类型（`AtomicInt`、`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`）。

### 常见陷阱——无意中构造出循环引用 {#pitfall-accidentally-constructing-a-cycle}

务必检查*双向*引用：如果 `Shared<Parent>` 持有 `List<Shared<Child>>`，而 `Shared<Child>` 又持有 `Shared<Parent>`，就构成了环路。两条边中**必须**有一条使用 `Weak`。

### 为何没有单独的单线程 `Rc<T>`？ {#why-no-separate-single-threaded-rc}

Verum 只暴露一种基于原子计数的引用计数句柄 `Shared<T>`。其开销在于 `.clone()` 时执行一次原子 fetch-add，释放时执行一次原子 fetch-sub——在现代 CPU 上通常为 1–2 ns，而且在同一缓存行上的无竞争原子操作相对于周围的内存访问开销几乎可以忽略不计。

在紧凑的单线程循环中极少数真正需要计较原子操作开销的场景下，优先选择内联替代方案——传递 `&T` 引用、将所有权保存在父级 `Heap<T>` 之后，或使用 `Cow.Borrowed`。这样成本模型在类型边界处就是显式的，而无需隐藏在一套并行的引用计数类型背后。

### 延伸阅读 {#see-also}

- **[base → memory](/zh/docs/stdlib/base#heap-shared-cow-pin)** — `Heap`、`Shared`、`Weak`。
- **[mem](/zh/docs/stdlib/mem#shared-atomically-ref-counted)** — 实现细节。
- **[共享状态](/zh/docs/cookbook/shared-state)** — 多任务可变状态模式。
