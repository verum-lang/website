---
sidebar_position: 8
title: 精化类型
description: "构建一个经过验证的有界环形缓冲区，见证 SMT 求解器消解每一个不变量。"
locale: "zh"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/zh/docs/tutorials/refinement-types"
---

# 教程：精化类型 {#tutorial-refinement-types}

精化类型会将一条**谓词**附加到类型上。该类型的每一个值都必须满足这条谓词——由 SMT 求解器在编译期完成证明，运行时零开销。

在本教程中，我们将构建一个**经过验证的 `Int` 环形缓冲区**——这种经典数据结构的各项不变量（有界、非负索引、容量守恒）正是精化类型大显身手的舞台。你将学会：

- 编写精化约束。
- 观察 SMT 求解器如何接受可证明的目标并拒绝不可能成立的目标。
- 编写 `requires` 与 `ensures` 子句。
- 在循环中使用 `invariant` / `decreases`。
- 将函数沿验证阶梯向上提升。

**耗时：45 分钟。**

**前置条件：**[Hello, World](/zh/docs/getting-started/hello-world)，以及对 `@verify` 的基本了解。

## 第 1 步 — 你的第一个精化类型 {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // 不可能发生除以零
}
```

`Int { self > 0 }` 表示“满足谓词 `self > 0` 的 `Int`”。当你传入一个值时，SMT 求解器必须证明该谓词成立；传入 `0` 或 `-5` 将导致编译错误。

```verum
fn main() {
    let n: PositiveInt = 42;                 // 合法 — 42 > 0 可被证明
    let result = divide(100, n);             // 合法
    print(f"{result}");

    // let bad: PositiveInt = -5;            // 编译错误
    // let zero: PositiveInt = 0;            // 编译错误
}
```

## 第 2 步 — 设计环形缓冲区 {#step-2-design-the-ring-buffer}

一个环形缓冲区具有以下特征：

- 拥有固定**容量**（在创建时确定）。
- 在 `List<Int>` 中最多存储 `capacity` 个元素。
- 拥有可回绕的 `head` 和 `tail` 索引。
- 拥有 `len`——当前已占用的槽位数量。

以下是核心类型：

```verum
public type RingBuffer is {
    data:     List<Int>,           // 预分配，始终满足 data.len() == capacity
    capacity: Int { self > 0 },    // 非零
    head:     Int { 0 <= self && self < self },   // TODO — 下文修复
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

这些 `TODO` 指出我们需要让精化约束引用**其他字段**——`head` 必须 `< capacity`，`len` 必须 `<= capacity`。Verum 通过**整条记录的精化约束**来解决这一问题。

## 第 3 步 — 整条记录的精化约束 {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // 索引记账恒等式：
      (self.head + self.len) % self.capacity == self.tail;
```

每一个 `RingBuffer` 值都必须满足全部五条谓词。SMT 求解器会在构造以及每一次修改操作时进行验证。

## 第 4 步 — 构造函数 {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT 求解器必须为返回的值证明**全部五条**不变量：

1. `self.data.len() == self.capacity` → 我们刚刚按此构造。
2. `0 <= 0 && 0 < self.capacity` → 由 `self.capacity > 0` 推出。
3. `tail` 同理。
4. `0 <= 0 && 0 <= self.capacity` → 显然成立。
5. `(0 + 0) % self.capacity == 0` → 显然成立。

全部都可由 `omega` 证明。编译器顺利接受。

## 第 5 步 — 带 `requires` / `ensures` 的 `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`**——调用方必须证明该前置条件。对已满的缓冲区调用 `push` 会触发**编译错误**（除非调用方先证明其未满）。
- **`ensures`**——被调用方必须证明该后置条件。`old(self.len)` 指代调用**之前**的值。
- SMT 求解器会验证修改之后每个字段的不变量依然成立：
  - `data.len() == capacity`——未发生变化。
  - `head`、`tail`——`(self.tail + 1) % self.capacity` 仍然 `< self.capacity`。
  - `len`——原本 `< capacity`，加 1 后仍然 `<= capacity`。
  - 索引记账恒等式——在模运算下保持不变。

## 第 6 步 — 安全调用 `push` {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // 错误：无法证明 `self.len < self.capacity`
}
```

要调用 `push`，我们需要证明其前置条件。可以通过一次显式检查来完成：

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // 合法 — 作用域内已有证明
    }
}
```

或者由我们自己维持这一不变量：

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## 第 7 步 — `pop` 与 `let else` 精化控制流 {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

这些 `ensures` 子句是*条件式*的：“若结果为 `Some`，则 `len` 减 1；若为 `None`，则 `len` 保持不变。”SMT 求解器会分别检查每个分支。

## 第 8 步 — 添加循环不变量 {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`**——求解器必须在**进入循环前**、**每次迭代保持时**以及**退出循环时**证明的谓词。
- **`decreases`**——终止性见证。`self.len - i` 始终非负且严格递减；求解器借助它证明循环一定会终止。

不变量与 `decreases` 共同补齐了完全正确性（total correctness）的最后一环——函数被证明**必定终止**，且产出与规约一致的结果。

## 第 9 步 — 升级至 `@verify(formal)` {#step-9-promote-to-verify-formal}

默认情况下，未加注解的函数运行在 `@verify(static)` 下——编译器会检查容易证明的规则，并将较难的目标降级为运行时 panic。下面强制将所有验证义务交给 SMT 求解器：

```verum
@verify(formal)
implement RingBuffer {
    // ... 上述所有方法
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 个证明——全部由 SMT 层消解，每个目标中位耗时 42 ms。

## 第 10 步 — 观察验证拒绝 {#step-10-see-a-rejection}

从 `push` 中移除 `requires`：

```verum
public fn push(&mut self, value: Int)
    // 已移除：requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` 本身从不运行 SMT 验证义务阶段——那是一个独立入口 `verum verify`（`verum check` 对无法静态分派的内容会回退为运行时断言）。它的输出是按函数汇总的报告，而非锚定源码位置的诊断信息。下面直接截取（而非重构）自最接近的最小等价示例 `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`：

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

对于 `push`，你会看到相同形态的输出，只是把 `result`/`x` 换成 `self.len`/`self.capacity`——没有源码行号，也没有插入符指示；反例是 `Counterexample:` 下列出的一份扁平绑定列表，而且它是求解器找到的*最弱*违规输入，不一定恰好是“缓冲区已满”这种具体情形。无论输出文本格式如何，其核心结论不变：该类型的整条记录不变量规定了 `len <= capacity`，而在缺少前置条件的情况下，你就可以对已满缓冲区调用 `push` 并破坏其不变量。

## 第 11 步 — 用于精化输入的标记字面量 {#step-11-tagged-literals-for-refined-input}

精化类型也能与标记字面量很好地配合：

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// 或通过编译期校验的格式：
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 显然在范围内
```

## 你构建了什么 {#what-you-built}

一个有界环形缓冲区，其：

- **容量**非零（精化类型）。
- **索引**始终处于有效范围内（整条记录的精化约束）。
- **长度**受容量约束（整条记录的精化约束）。
- **`push`** 拥有前置条件（`requires`）与两条后置条件。
- **`pop`** 拥有条件后置条件。
- **`sum`** 拥有循环不变量与终止性见证。
- 每一条验证义务都在编译期由 SMT 求解器消解。
- 全程零运行时开销——所有谓词在构建时都会被擦除。

## 下一步阅读 {#where-to-go-next}

- **[language/refinement-types](/zh/docs/language/refinement-types)**——规范参考。
- **[language/quantifiers](/zh/docs/language/quantifiers)**——精化约束中的 `forall` / `exists`。
- **[language/dependent-types](/zh/docs/language/dependent-types)**——当你需要把值放*进*类型之中时。
- **[verification/refinement-reflection](/zh/docs/verification/refinement-reflection)**——用于非 SMT 原生属性的纯辅助谓词。
- **[cookbook/refinements](/zh/docs/cookbook/refinements)**——常用精化类型目录。
- **[tutorials/verified-data-structure](/zh/docs/tutorials/verified-data-structure)**——更大型的已验证数据结构（有序列表）。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)**——编译器如何选择适配器或求解器组合。
