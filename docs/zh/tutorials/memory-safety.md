---
sidebar_position: 10
title: 内存安全（CBGR）
description: 用三种方式构建双向链表，以理解 Tier 0、Tier 1 和 Tier 2 引用。
locale: "zh"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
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
| 0 | `&T` | < 15 ns 设计目标 | CBGR 代际计数器 |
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
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tier 0 —— 全程使用普通的 &T
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

双向链表的每个节点都有*两个*链接（前向和后向）——这是单一所有权指针图变得棘手的经典例子。将节点存放在作为底层存储的 `List<Node<T>>` 中并使用索引链接，可以保持所有权单一明确，同时每次遍历都会产出普通的 Tier 0 `&Node<T>` 与 `&T` 引用。

## 第 2 步——Tier 0：托管式双向链表 {#step-2-tier-0-the-managed-dll}

在 `src/t0.vr` 中实现默认的 `DllT0`：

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

将各个模块组装到 `src/main.vr` 中，使项目可以构建并运行：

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

运行：

```bash
$ verum run
len = 3, sum = 60
```

`node_iter` 中的每一个 `&self` 和每一个 `&Node<T>` 都是 **Tier 0 引用**——受 CBGR 代际与纪元检查保护（设计目标 < 15 ns）。对于双向链表遍历而言，这能够保护你免受释放后使用（use-after-free）与失效引用的影响，同时免去了手动生命周期标注。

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

`&checked DllT0<Int>` 要求编译器的逃逸分析证明该引用不会逃逸出其作用域。如果逃逸分析无法证明局部性，编译会失败并给出诊断信息；运行 `verum analyze --escape` 可查看引用为何停留在 Tier 0。

## 第 4 步——Tier 2：面向 C ABI 路径的 `&unsafe` 与原始指针 {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

要实现能够编译为 C ABI 兼容结构的双向链表布局，可以降级到原始指针（`*mut T`）和 Tier 2 `&unsafe` 引用：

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

    // SAFETY: 调用时独占访问 `self`；不存在与 `self.head` 别名的外部指针；
    //         已分配的节点在 `Drop` 中通过 `cbgr_dealloc` 回收。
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
            // SAFETY: 链表中的每个节点均由 `cbgr_alloc` 分配并使用 `ptr_write` 初始化；
            //         `RawDll` 独占所有节点，因此读出节点会先运行 `T` 的析构函数，
            //         然后再用 `cbgr_dealloc` 释放底层内存块。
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

Tier 2 `&unsafe T` / `&unsafe mut T` 引用与原始 `*const T` / `*mut T` 指针不带任何运行时 CBGR 检查。每次解引用都需要放在 `unsafe` 块或 `unsafe fn` 中，并且需要用 `// SAFETY:` 注释记录其安全不变式。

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

将全部三个层级连同一项单元测试与一项基准测试接入 `src/main.vr`，以便 `verum run`、`verum test` 与 `verum bench` 同时覆盖 Tier 0、Tier 1（`sum_t1`）与 Tier 2（`RawDll`）：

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
    // SAFETY: `raw` 由 `main` 独占所有权；节点通过 `Drop` 回收。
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

在 `verum.toml` 的 `[runtime]` 下配置项目的 CBGR 策略，或通过 CLI 的 `--refs` / `--cbgr` 覆盖它：

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

使用 `verum build` 与 `verum bench` 对比三种安全模式：

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` 将所有 `&T` 保留在 Tier 0，执行运行时 CBGR 校验（设计检查上限为 < 15 ns）。
- `mixed`（默认值）会自动将可证明不逃逸的引用提升至 Tier 1（`0 ns`），同时将逃逸引用保留在 Tier 0。
- `checked` 要求逃逸分析在编译期证明每一个 `&T` 都安全，并拒绝无法提升的引用。

## 你学到了什么 {#what-you-learned}

- **Tier 0**（`&T`）是默认选项——运行时 CBGR 代际/纪元校验（设计目标 < 15 ns），无需手动生命周期标注即可适用于通用代码。
- **Tier 1**（`&checked T`）是逃逸分析成功时 Tier 0 **编译成的目标形态**。当你希望在函数签名层面保证零开销时，可使用其显式形式。
- **Tier 2**（`&unsafe T`）和原始指针（`*const T` / `*mut T`）适用于 FFI 以及由开发者自行承担安全证明的底层代码。
- 编译器的 **CBGR pass** 会在安全处执行提升，并通过 `verum analyze --escape` 报告结果。
- 清单文件中的 `[runtime].cbgr_mode` 字段以及 `--refs` / `--cbgr` CLI 标志可为每次构建或基准测试选择策略。

## 延伸阅读 {#further-reading}

- **[language/memory-model](/zh/docs/language/memory-model)** —
  所有权体系详解。
- **[language/references](/zh/docs/language/references)** —
  完整的引用语法与语义。
- **[language/cbgr](/zh/docs/language/cbgr)** — CBGR 机制。
- **[architecture/cbgr-internals](/zh/docs/architecture/cbgr-internals)** —
  `ThinRef` / `FatRef` 布局、代际计数器语义。
- **[cookbook/references](/zh/docs/cookbook/references)** — 面向任务的引用实战配方。
- **[cookbook/arenas](/zh/docs/cookbook/arenas)** — 支持分块固定扩容与 O(1) 代际重置的字节碰撞指针 arena，可替代逐节点堆分配。
- **[cookbook/shared-ownership](/zh/docs/cookbook/shared-ownership)** —
  `Shared<T>`、`Weak<T>`。
