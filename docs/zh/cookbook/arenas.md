---
title: 用于解析树的 Arena 分配器
description: 批量分配、批量释放。针对请求作用域的工作绕过逐对象的 CBGR 检查。
locale: "zh"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/zh/docs/cookbook/arenas"
---

# Arena 分配器 {#arenas}

Arena 通过碰撞指针前移实现 O(1) 分配，绝不单独释放单个元素，并在单次 `reset()` 调用中同时使所有对象失效。

`GenerationalArena` **并未**实现 `Drop`：内存通过显式调用 `destroy()` 来释放，而 `reset()` 会释放所有已退役的扩容块、保留活跃缓冲区以供复用，并递增代际计数（generation）。当绑定离开作用域时，这两者都不会自动发生。

**何时应当选用 Arena：**

- 单次解析过程内的解析树。
- 游戏循环中单帧内的临时对象。
- 单个 HTTP 请求内的请求作用域分配。
- 任何具有明确“批次生命周期”的场景。

---

## 快速开始 {#quick-start}

从可扩容的 `GenerationalArena` 中分配字节，确认指针归属与分配次数，通过 `reset()` 在 O(1) 时间内使整批对象失效，并使用 `destroy()` 释放底层缓冲区：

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

## `GenerationalArena` {#generationalarena}

:::caution{title="它是字节 Arena，而非槽位映射（slotmap）"}
`GenerationalArena` **不是泛型类型**，也不存在 `ArenaHandle<T>`、`insert`、`get`、`get_mut` 或 `remove`。它是一个构建在字节块之上的碰撞指针（bump）分配器：`alloc` 返回原始**地址**（`Int`），并由单个共享代际计数器在 `reset()` 时同时使所有未决引用失效。
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// 固定大小 Arena（不扩容）：
let mut fixed = GenerationalArena.new(4096);       // 容量单位为字节

// 支持无界分块固定扩容的可增长 Arena（max_capacity = 0）：
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 失败时返回 0
let aligned = arena.alloc_aligned(64, 32);         // 此路径不会自动扩容

arena.used()        // 所有存活块上已分配的总字节数
arena.capacity()    // 所有存活块上的总字节容量
arena.remaining()   // 扩容前活跃块中的剩余字节数
arena.alloc_count() // 自上次重置以来的单次分配次数
arena.generation()  // 指向此 arena 的 ThinRef 所需的代际戳
arena.contains_ptr(addr)                           // 检查活跃块 + 已退役块
```

当可扩容 Arena 的活跃块填满时，`alloc` 采用**分块固定扩容（chunked pinning growth）**：它会分配一块全新的清零块并将前一块原地固定，而不会搬迁或释放原有内存。因此，既有的原始指针和内部区域句柄在扩容后仍于其精确地址处保持有效，直至通过 `restore()` 回滚、经由 `reset()` 失效或调用 `destroy()` 释放。在 `ArenaConfig.custom` 中将 `max_capacity = 0` 设为允许无界扩容；任何正数 `max_capacity` 则限定所有存活块的合计总容量上限。

`alloc_aligned` **不会**触发自动扩容：如果对齐后的分配超出了活跃块容量，它会返回 `0`，因为新分配的块仅保证 `ARENA_ALIGNMENT`（8 字节）基址对齐，而不保证任意调用方请求的对齐要求。对于需要更高对齐要求的 Arena，请提前指定足够的容量：

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

代际计数（generation）使陈旧指针成为*可检测的*，而非静默悬垂。`arena.generation()` 用于向基于该 Arena 内存构造的 `ThinRef` 写入代际戳，这样在调用 `reset()` 之后，针对该引用的 CBGR（基于能力与代际的引用）检查会以 `UseAfterFreeError` 失败，而不会读取已被复用的字节。

```verum
arena.reset();      // 释放已退役块，将活跃块的 `used` 回退为 0，
                    // 保留活跃缓冲区以供复用，并递增代际计数
arena.destroy();    // 释放所有块（已退役块 + 活跃块）
```

---

## 上下文作用域分配 {#context-scoped-allocation}

`GenerationalArena` **没有**实现 `Allocator`，因此无法绑定到 `AllocationContext`。实现了 `Allocator` 的碰撞指针分配器是 `MemStackAllocator`——`Allocator` 的四个实现者分别是 `GlobalAllocator`、`TieredAllocator`、`SimpleAllocator` 和 `MemStackAllocator`。

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` 是一条语句，而非表达式：代码块本身没有返回值，
    // 因此需要通过声明在外部的绑定将结果带出。
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // 为下一次解析执行 O(1) 回绕
    Result.Ok(ast.unwrap())
}
```

在 `provide` 代码块内部，声明了 `using [AllocationContext]` 的函数会将其分配路由到 `bump`。离开代码块后，恢复外层提供者。`bump.bytes_used()` 和 `bump.peak()` 报告该批次实际消耗了多少预留空间。

---

## 嵌套作用域 — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Arena 的作用域是显式而非词法绑定的，嵌套能力通过保存和恢复快照来实现：

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // 释放 mark 之后的块并回退活跃块的碰撞指针
```

如果 Arena 在 `mark` 之后发生过扩容，`restore` 会跨越块边界回滚：释放当前活跃块以及任何较新的已退役块，将快照所在的块重新设为活跃块，并回退其碰撞指针和 `alloc_count`。`restore` 返回 `Bool`，当快照陈旧（来自不同 Arena、期间调用过 `reset()` 或 `destroy()`，或快照属于已被丢弃的回滚分支）时返回 **`false`**。请务必检查该返回值而不要直接丢弃：返回 `false` 意味着回滚并未发生。

:::warning{title="restore 弱于 reset"}
`restore` 会在**不**递增代际计数的情况下执行回滚。因此，指向被回滚区间的原始引用在地址上已经失效（且被释放的块会被取消映射），但在 CBGR 检查中于代际上仍然**有效**。只有 `reset()` 才会递增代际计数并让陈旧引用变得可检测。请仅在确认没有任何引用逃逸出快照标记范围时使用 `restore`。
:::

---

## 模式 — 结合 Arena 的解析器 {#pattern-parser-with-arena}

由于 Arena 直接处理字节与地址，在其上构建类型化树的方式与其他基于索引的树相同：节点存放在 `List` 中，而 Arena 支撑的是整个批次的生命周期，而非单个节点。解析器传递的节点标识是索引，而不是 Arena 句柄。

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

将该解析过程包裹在 `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)` 中，就能使上下文感知的分配呈现出 Arena 形态：用预先的一次内存预留取代每次分配时的 CBGR 设置，并在结束时执行 O(1) 回绕。`NodeId` 保持 `Copy`，因此树结构不需要生命周期标注。

---

## 性能 {#performance}

当对象较小且共享清晰的批次生命周期时，Arena 的性能优于逐对象堆分配：它将 N 次独立分配与 N 个 CBGR 头部替换成跨连续固定块的碰撞指针分配，以及 `reset()` 时的单次代际递增。请在目标执行层级上使用 `verum bench` 对你的工作负载进行基准测试，以衡量相比 `Heap<T>` 和 `List<T>` 存储的实际收益。

---

## 常见陷阱 {#pitfalls}

- **不要在 `reset()` 或 `destroy()` 之后继续持有地址。** 带有旧代际戳的引用在下次解引用时会触发 CBGR 检查失败——这正是 Arena 在正常工作，而非需要绕过的 Bug。
- **`alloc` 在失败时返回 `0`**，而不是返回 `Result`。请务必检查返回值是否为 `0`。可扩容配置通过分块固定进行扩容，不会移动先前的分配；`alloc_aligned` 永不扩容，若活跃块无法容纳对齐后的请求则直接返回 `0`。
- **当快照陈旧（例如在 `reset()` 之后或来自已被丢弃的回滚分支）时，`restore` 会返回 `false`**，并在不递增代际计数的情况下释放快照之后分配的块。请勿丢弃这个 `Bool` 返回值。
- **请显式调用 `destroy()`。** `GenerationalArena` 没有 `Drop` 实现。
- **Arena 默认不是线程安全的。** 请为每个线程使用独立的 Arena，或通过 `Shared<Mutex<GenerationalArena>>` 保护共享访问。
- **不要将 Arena 用于生命周期超出当前批次的数据。** 需要逃逸出批次的结果，必须在 Arena 重置或结束前拷贝到普通的 `Heap` / `Shared` 存储中。

---

## 另见 {#see-also}

- **[mem → arena](/zh/docs/stdlib/mem#generationalarena)**
- **[mem → 分配器协议](/zh/docs/stdlib/mem#allocator-protocol)** — `provide AllocationContext` 的实际要求。
- **[mem → 能力](/zh/docs/stdlib/mem#capabilities)** — 与代际计数一同写入的能力位。
- **[性能指南](/zh/docs/guides/performance)** — 何时使用 Arena。
