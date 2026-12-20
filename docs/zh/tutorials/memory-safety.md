---
sidebar_position: 10
title: 内存安全（CBGR）
description: 用三种方式构建双向链表，以理解 Tier 0、Tier 1 和 Tier 2 引用。
locale: "zh"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
slug: "/zh/docs/tutorials/memory-safety"
---

# 教程：使用 CBGR 实现内存安全 {#tutorial-memory-safety-with-cbgr}

CBGR（基于能力与代际的引用，Capability-Based Generational References）是 Verum 的内存安全系统。与单一所有权模型（如 Rust）或垃圾回收器（如 Go）不同，CBGR 提供了具有不同开销与安全权衡的**三层引用模型**。

本教程通过一个小项目展开：**用三种方式实现双向链表（DLL）**，每种方式对应一个层级。读完后，你将清楚何时该使用哪一层，以及编译器如何自动在它们之间进行提升。

**预计用时：45 分钟。**

**前置要求：**[Hello, World](/zh/docs/getting-started/hello-world)，并对 `&T` 有基本了解。

## 三层引用一览 {#the-reference-tiers-at-a-glance}

| 层级 | 语法 | 运行时开销 | 不变式由谁保证 |
|------|------|-----------|----------------|
| 0 | `&T` | 1.2–1.7 ns（设计目标 ≤ 15 ns） | CBGR 代际计数器 |
| 1 | `&checked T` | 0 ns | 编译器逃逸分析 |
| 2 | `&unsafe T` | 0 ns | 开发者自己，配合 `// SAFETY: …` |

完整规范请参阅 [language/references](/zh/docs/language/references)。

## 第 1 步——搭建项目 {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

创建 `src/lib.vr`：

```verum
public type Node<T> is {
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Tier 0 —— 全程使用普通的 &T
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

双向链表的每个节点都有*两个*指针（前向和后向）——这是所有权归属天然模糊的经典例子。

## 第 2 步——Tier 0：托管式双向链表 {#step-2-tier-0-the-managed-dll}

实现默认的 `DllT0`：

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

运行：

```bash
$ verum run
```

`node_iter` 中的每一个 `&self` 和每一个 `&Node<T>` 都是 **Tier 0 引用**——每次解引用仅需 1.2–1.7 ns。对于双向链表遍历而言，这完全可以接受——代际检查能够保护你免受释放后使用（use-after-free）和迭代中途修改的影响。

### 检查生成的代码 {#check-the-generated-code}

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

分析能够证明为局部的每个引用都会免费**提升至 Tier 1**；保留在 Tier 0 的引用则会附带无法提升的原因——在这里是它们逃逸出了作用域。该报告按函数粒度输出，且作用于整个项目而非单个文件。

## 第 3 步——Tier 1：显式 `&checked` {#step-3-tier-1-explicit-checked}

有时你希望显式断言 Tier 1，让逃逸分析的约束直接体现在签名中：

```verum
// src/t1.vr
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` 强制要求编译器证明该引用不会逃逸。如果逃逸分析失败，预期编译会失败并给出诊断信息——本页原此处对应的输出记录已被移除而非直接修改：如今在站点其他位置核查到的每一份 `error[V####]: ... --> file:line:col` 格式记录都被发现属于形态杜撰（真实的 `verum verify` 输出是带有原始反例的逐函数报告，而非带源码锚点的诊断信息——已捕获的真实示例请参阅 [tooling → LSP](/zh/docs/tooling/lsp#diagnostics)），且此特定示例在发现该问题模式前未经过独立复现验证。

## 第 4 步——Tier 2：走原始路径的 `&unsafe` {#step-4-tier-2-unsafe-for-the-raw-path}

要实现能够编译为 C ABI 兼容结构的双向链表，可以降级到 Tier 2：

```verum
// src/t2.vr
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
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` 必须可安全读取；仅在独占访问模式下调用；
    //         不存在指向 `self.head` 的外部引用。
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

`&unsafe mut` 引用不带任何运行时检查。每次解引用都必须放在 `unsafe` 块中，并且需要用 `// SAFETY:` 注释记录其安全不变式。

在以下情况使用 Tier 2：

- 你需要特定的内存布局（`@repr(C)`）用于 FFI。
- 你正在实现底层数据结构（例如无锁队列），而 CBGR 检查本身正是你*试图消除的开销*。
- 你自行承担安全证明责任，并能够清晰地阐述该证明。

## 第 5 步——编译器何时会自动提升 {#step-5-when-the-compiler-promotes-automatically}

Verum 的 CBGR pass 会对每个 `&T` 运行逃逸分析。如果该引用不可能逃逸出其所在函数的作用域，它就会被静默提升至 Tier 1：

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // 自动提升为 Tier 1
    *r
}                            // r 无法逃逸——0 ns
```

对比以下情况：

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // 发生了逃逸——但通过移动，而非借用
}
```

或者：

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // 被拒绝——&x 逃逸，x 已被销毁
}                            // 编译器会捕获此错误
```

编译器可通过 `verum analyze --escape` 打印提升和拒绝的原因。

## 第 6 步——构建与基准测试 {#step-6-build-and-benchmark}

配置三种构建方案：

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # 所有引用保持在 Tier 0

[profile.checked]
runtime.cbgr_mode = "checked"     # 激进提升

[profile.mixed]
runtime.cbgr_mode = "mixed"       # 默认值
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

以上数字反映的是整个 `push_front` 操作的耗时，而非单次裸引用检查的开销——裸检查耗时为 1.2–1.7 ns，而 15 ns 是设计上限而非实际成本。`managed` profile 始终执行检查；`mixed` 会在可证明安全处消除检查（默认值）；`checked` 则要求编译器证明每个 `&T` 都安全，否则编译失败。

## 你学到了什么 {#what-you-learned}

- **Tier 0**（`&T`）是默认选项——每次 1.2–1.7 ns 的安全检查，默认适用于绝大多数场景。
- **Tier 1**（`&checked T`）是逃逸分析成功时 Tier 0 **编译成的目标形态**。当你希望在函数签名层面保证零开销时，可使用其显式形式。
- **Tier 2**（`&unsafe T`）适用于 FFI 以及由开发者自行承担安全证明的底层代码。
- 编译器的 **CBGR pass** 会在安全处执行提升，并通过 `verum analyze --escape` 报告结果。
- 清单文件中的 `[runtime].cbgr_mode` 字段允许你按 profile 选择策略。

## 延伸阅读 {#further-reading}

- **[language/memory-model](/zh/docs/language/memory-model)** —
  所有权体系详解。
- **[language/references](/zh/docs/language/references)** —
  完整的引用语法与语义。
- **[language/cbgr](/zh/docs/language/cbgr)** — CBGR 机制。
- **[architecture/cbgr-internals](/zh/docs/architecture/cbgr-internals)** —
  `ThinRef` / `FatRef` 布局、代际计数器语义。
- **[cookbook/references](/zh/docs/cookbook/references)** — 面向任务的引用实战配方。
- **[cookbook/arenas](/zh/docs/cookbook/arenas)** — 带类型的 arena，双向链表的常见替代方案。
- **[cookbook/shared-ownership](/zh/docs/cookbook/shared-ownership)** —
  `Shared<T>`、`Weak<T>`。
