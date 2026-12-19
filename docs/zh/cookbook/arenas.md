---
title: 用于解析树的 Arena 分配器
description: 批量分配、批量释放。针对请求作用域的工作绕过逐对象的 CBGR 检查。
locale: "zh"
canonicalId: "cookbook/arenas"
canonicalSha256: "e34d83948c19ae0f"
slug: "/zh/docs/cookbook/arenas"
---

# Arena 分配器 {#arenas}

Arena 是一块支持 O(1) 分配、绝不单独释放单个元素，并通过一次调用同时使所有对象失效的内存区域。

`GenerationalArena` **并未**实现 `Drop`：其缓冲区通过显式调用 `destroy()` 来释放，而 `reset()` 会保留缓冲区并递增代际计数（generation）。离开作用域时不会自动触发这两种操作中的任何一种。

**何时应当选用 Arena：**

- 单次解析过程内的解析树。
- 游戏循环中单帧内的临时对象。
- 单个 HTTP 请求内的请求作用域分配。
- 任何具有明确“批次生命周期”的场景。

---

## `GenerationalArena` {#generationalarena}

:::caution{title="它是字节 Arena，而非槽位映射（slotmap）"}
`GenerationalArena` **不是泛型类型**，也不存在 `ArenaHandle<T>`、`insert`、`get`、`get_mut` 或 `remove`——本页早先的版本曾描述过这些方法。实际提供的是基于字节缓冲区的指针碰撞（bump）分配器：它返回一个**地址**（`Int`），并由单个共享的代际计数器同时使所有外部引用失效。
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

let mut arena = GenerationalArena.new(4096);       // 容量单位为字节

let addr = arena.alloc(64);                        // 容量不足时返回 0
let aligned = arena.alloc_aligned(64, 32);         // 此路径不会自动扩容

arena.used()        // 已分配字节数             arena.capacity()
arena.remaining()   // capacity - used          arena.alloc_count()
arena.generation()  // 指向此 arena 的 ThinRef 所需的代际戳
arena.contains_ptr(addr)                           // 该地址是否属于本 arena？
```

当配置允许时，`alloc` 会自动扩展缓冲区；而 `alloc_aligned` 不会自动扩展，因为扩容会移动基地址，新基地址未必满足调用方请求的对齐要求。对于需要对齐分配的 Arena，请提前指定足够的大小：

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

代际计数（generation）使陈旧指针成为*可检测的*，而非静默悬垂。`arena.generation()` 用于向基于该 Arena 内存构造的 `ThinRef` 写入代际戳，这样在调用 `reset()` 之后，针对该引用的 CBGR（基于能力与代际的引用）检查会以 `UseAfterFreeError` 失败，而不会读取已被复用的字节。

```verum
arena.reset();      // O(1)：递增代际计数，并将 `used` 重置为 0
                    // 缓冲区本身会被保留并复用
arena.destroy();    // 将缓冲区归还给分配器
```

---

## 上下文作用域分配 {#context-scoped-allocation}

`GenerationalArena` **没有**实现 `Allocator`，因此无法通过 `provide` 注入。实现了该协议的指针碰撞分配器是 `MemStackAllocator`——`Allocator` 的四个实现者分别是 `GlobalAllocator`、`TieredAllocator`、`SimpleAllocator` 和 `MemStackAllocator`。

```verum
mount core.mem.MemStackAllocator;

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` 是一条语句，而非表达式：代码块本身没有返回值，
    // 因此需要通过声明在外部的绑定将结果带出。
    let mut ast: Maybe<Ast> = Maybe.None;
    provide Allocator = bump in {
        ast = Maybe.Some(parse_body(source));   // 内部的每次 Heap.new 都会走碰撞分配
    }
    bump.reset();                      // 为下一次解析执行 O(1) 回绕
    Result.Ok(ast.unwrap())
}
```

在 `provide` 代码块内部，每一次 `Heap.new(...)` 分配都会路由到该碰撞分配器。离开代码块后，恢复正常的 CBGR 分配。`bump.used()` 和 `bump.peak()` 分别报告该批次实际使用了以及峰值占用了多少预留空间。

---

## 嵌套作用域 — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

:::caution{title="`new_region` 并不存在"}
目前不存在 `core.security.new_region`，也不存在 `Region<'_, T>`。本节早先描述的基于闭包的作用域形式从未被实现。
:::

Arena 的作用域是显式的而非词法绑定的，嵌套能力通过保存碰撞指针的位置来实现：

```verum
type ArenaSnapshot is { used: Int, alloc_count: Int, generation: Int };

let mut arena = GenerationalArena.new(64 * 1024);
let mark = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

arena.restore(mark);      // 自 `mark` 之后分配的所有内容均已清除
```

`restore` 返回 `Bool`；当快照已陈旧（即期间执行过 `reset()` 并递增了代际计数）时，它会返回 **false**。请务必检查该返回值而不是直接丢弃：返回 `false` 意味着回滚并未发生，碰撞指针仍停留在 `reset` 留下的位置。

:::warning{title="`restore` 弱于 `reset`"}
`restore` 会在**不**递增代际计数的情况下回退碰撞指针。因此，指向被回滚区间的引用在地址上已经失效，但在代际上仍然**有效**：CBGR 检查会通过，并可能读取到 Arena 随后分配给其他对象的字节。只有 `reset()` 才能让陈旧引用变得可检测。请仅在能够明确确认没有任何引用跨越 `mark` 留存的场景下使用 `restore`。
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

将该解析过程包裹在 `provide Allocator = bump` 中，就能使分配模式呈现出 Arena 形态：用预先的一次内存预留取代每次 `List` 扩容时的 CBGR 分配，并在结束时执行 O(1) 的回绕。无论哪种方式，`NodeId` 始终保持 `Copy`，因此树结构完全不携带生命周期参数。

---

## 性能 {#performance}

本页曾经列有一张对比表——在 M3 Max 上，按节点分配 `Heap<Node>` 耗时 145 ms / 88 MB，对比 `GenerationalArena` 的 82 ms / 42 MB，此前甚至还有一行 `new_region` 的数据。由于每一行测量的都是并不存在的 API，因此已将其全部移除而非修正。在有人基于实际发布的 Arena 运行对比测试之前，此处不再引用任何替代性的性能数字。

这一论断背后的逻辑依然成立：当对象较小且生命周期边界清晰时，Arena 优于逐对象堆分配，因为它将 N 次分配和 N 次 CBGR 戳记替换成了一次内存预留和一次代际递增。

---

## 常见陷阱 {#pitfalls}

- **不要在 `reset()` 或 `destroy()` 之后继续持有地址。** 带有旧代际戳的引用在下次解引用时会触发 CBGR 检查失败——这正是 Arena 在正常工作，而非需要绕过的 Bug。
- **`alloc` 在失败时返回 `0`**，而不是返回 `Result`。请务必检查返回值。此外，`alloc_aligned` 在空间不足时会直接拒绝分配，而不会自动扩容。
- **当 `reset()` 已使快照失效时，`restore` 会返回 `false`。** 请勿丢弃这个 `Bool` 返回值。
- **Arena 默认不是线程安全的。** 若多个任务需要向同一个 Arena 分配内存，请使用 `Shared<Mutex<GenerationalArena>>`。
- **不要将 Arena 用于生命周期超出当前批次的数据。** 需要逃逸出批次的结果，必须在 Arena 结束前拷贝到普通的 `Heap` / `Shared` 存储中。

---

## 另见 {#see-also}

- **[mem → arena](/zh/docs/stdlib/mem#generationalarena)**
- **[mem → 分配器协议](/zh/docs/stdlib/mem#allocator-protocol)** — `provide Allocator` 的实际要求。
- **[mem → 能力](/zh/docs/stdlib/mem#capabilities)** — 与代际计数一同写入的能力位。
- **[性能指南](/zh/docs/guides/performance)** — 何时使用 Arena。
