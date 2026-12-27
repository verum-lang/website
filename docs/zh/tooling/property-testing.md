---
sidebar_position: 9
title: 属性测试
description: "Verum 文档：属性测试。"
locale: "zh"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/zh/docs/tooling/property-testing"
---

# 基于属性的测试 {#property-based-testing}

Verum 原生提供一流的基于属性的测试（property-based testing）能力。只需用 `@property` 标注函数并为其提供带类型的参数，测试框架就会向其输入随机数据——默认 256 次（`[test].proptest_cases = 256`）——并在失败时自动执行集成收缩（integrated shrinking）。无需外部 crate，也无需编写 `Arbitrary` 样板代码。精化类型本身即可兼作生成器规格：`Int{ it > 0 && it <= 100 }` 会自动在界内生成值。

:::tip{title="本页中的所有代码片段均可通过 verum check"}
本页示例使用的是 `verum check` 与 `verum test` 支持的属性、生成器和断言（`@property`、`@property(runs = N, seed = 0x…)`、内置生成器、精化类型驱动的 `Int{…}` 边界，以及 `core.base.panic` 中的断言）。将其中任意示例复制到 `tests/*.vr` 即可直接运行。
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## 快速开始 {#quick-start}

在将其提升为 `verum test` 下的随机化 `@property` 测试之前，先直接在 `fn main()` 中验证对合性质（`reverse(reverse(xs)) == xs`）：

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## 一个可运行的示例 {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

运行这些测试：

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

`ok (N.NNms)` 计时为全部 N 次迭代的累计挂钟时间（而非单次迭代耗时），与普通 `@test` 的显示方式一致。

## 属性测试的运行方式 {#how-a-property-is-run}

测试框架会对函数参数的 AST 类型进行反射，为每个参数挑选一个生成器，并在进程内驱动 VBC（Verum 字节码）解释器执行：

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

即使指定了 `--aot`，属性测试也始终通过 Tier 0 解释器运行。逐次迭代的参数注入需要在进程内构造 `Value`，如果每次迭代都要重新拉起整个原生二进制进程，开销将彻底淹没属性测试所需的基准级吞吐量。

## 支持的类型（生成器注册表） {#supported-types-generator-registry}

| 类型 | 生成器 | 边界情况偏置 |
|------|-----------|----------------|
| `Bool` | 公平硬币（等概率） | — |
| `Int`、`Int64`、`ISize` | 偏向较小绝对值，向外呈指数分布 | 15% 概率采样 `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` |
| `Int8`、`Int16`、`Int32`（以及 `I8`、`I16`、`I32`） | 在有符号位宽的精确范围内均匀分布 | — |
| `UInt8`/`Byte`、`UInt16`、`UInt32`（以及 `U8`、`U16`、`U32`） | 在无符号位宽的精确范围内均匀分布 | — |
| `UInt64`、`U64`、`USize`、`Nat` | 非负有符号 64 位范围 `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }`（或 `> 0`、`< N` 等） | 界内均匀分布 | — |
| `Float`、`F32`、`F64` | IEEE 754 f64 | 15% 概率采样 `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` |
| `Text` | 长度 ∈ `[0..32]`，80% 为 ASCII 可打印字符，20% 为特殊字符（NUL、DEL、组合标记、CJK、emoji、辅助平面字符） | 空字符串是廉价的收缩目标 |
| `Ordering` | 在 `Less`、`Equal`、`Greater` 上均匀分布 | 向 `Equal` 收缩 |
| `Unit` / `()` | 单元值 `()` | — |
| `Maybe<T>` | `None` 或 `Some(gen(T))` | 将 `Some(v)` 向 `None` 收缩并收缩内部值 |
| `Result<T, E>` | `Ok(gen(T))` 或 `Err(gen(E))` | 收缩内部载荷 |
| `List<T>` | 长度 ∈ `[0..8]`，元素由 `gen(T)` 生成 | 删除元素、长度折半、收缩元素 |
| `(T1, T2, …)` | 由各分量生成器逐元素构造的元组 | 独立收缩每个位置 |
| `&T`、`&mut T`、`&checked T`、`&unsafe T`、`Heap<T>`、`Shared<T>` | 对 `gen(T)` 的透明包装 | 继承内部收缩行为 |

未在此注册表中的类型（例如用户自定义记录或自定义和类型）会记录一条警告并回退至单元值 `()`，而不会合成结构字段。

## 精化类型驱动的生成器 {#refinement-driven-generators}

Verum 的精化类型在类型层面上描述了合法的值域。属性测试（PBT）框架会读取这些谓词，并严格在边界内生成值——无需任何额外策略：

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // 每次调用收到的值均严格满足 1 ≤ x ≤ 100。
    assert(x * x >= 1);
}
```

在底层，`extract_bounds` 会遍历谓词 AST，并收集所有针对隐式绑定变量 `it` 的简单整数比较。可识别的形式如下：

| 形式 | 解释 |
|------|----------------|
| `it == N` | 精确相等——生成器每次都输出 `N` |
| `it < N`、`it <= N` | 上界 |
| `it > N`、`it >= N` | 下界 |
| `N < it`、`N <= it`、`N > it`、`N >= it` | 同上，反向写法 |
| `P1 && P2 && …` | 上述条件的交集 |

任何更复杂的形式（非 `it` 绑定、函数调用、sigma 类型）都会回退到该基础类型的无界生成器。这是有意为之的设计：Verum 的精化表达能力是 PBT 框架能够有效离散化的超集，这种回退机制保证了行为的可预测性。

## 集成收缩（Hedgehog 风格） {#integrated-shrinking-hedgehog-style}

当某条属性失败时，测试框架会执行贪心收缩（greedy shrinking）以寻找最小反例。每个生成的值都自带其收缩方案，**包括**生成它时所依据的边界——因此收缩永远不会逃出精化值域：

- `Int { value, lo, hi }` 通过折半与邻近值向 0 收缩，但会跳过 `[lo, hi]` 之外的任何候选值。
- `Text { value, max_len }` 通过删减字符与长度折半进行收缩，并遵守 `max_len`。
- `Float(x)` 依次向 0、`trunc(x)` 与 `x/2` 收缩。
- `Bool(true)` 收缩为 `false`；`false` 已是最小。
- `Ordering` 将 `Less` 与 `Greater` 收缩为 `Equal`。
- `Maybe<T>`、`Result<T, E>`、`List<T>` 与元组会进行结构收缩（优先倾向于 `None` 或更短的列表），并递归收缩内部值。

收缩器会独立地遍历每个输入位置，逐一尝试候选值，并接受第一个仍会导致失败的值。当某个位置无法继续收缩时，便转向下一个位置，每条失败属性的收缩预算固定为最多 500 次尝试。

下面看一个病态示例——一个故意写错的恒等式：

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // 当 x != ∞ 时恒为假
}
```

首次运行输出如下：

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

测试框架仅用 1 步收缩就将一个巨大的随机整数缩减为 `0`——依然破坏该属性的最小值。

## 确定性回放与回归数据库 {#deterministic-replay-the-regression-db}

每一个失败种子都会被写入 `target/test/pbt-regressions.json`：

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

在随后的每一次 `verum test` 运行中，这些种子都会以 `pinned_seed = true, runs = 1` **优先回放**。这带来三个效果：

1. **百万分之一的偶发失败会变为永久固定用例。** 运行器第一次撞上坏种子后，它就会被永久记录下来——直到您修复该 Bug。
2. **修复后自动清理。** 当某个回放种子如今能够通过测试时，说明它捕获的 Bug 已经消失，该条目会立即从数据库中移除。
3. **该数据库可安全提交至版本库。** 文件体积小、人类可读，且跨版本格式稳定（`schema: verum-pbt-regressions/v1`）。

请将该数据库提交到仓库中。在全新克隆的环境下，您的 CI 会在随机生成之前先重新运行所有历史失败种子——测试套件*记住*了过去的每一个 Bug。

## `@property` 属性 {#the-property-attribute}

该属性接受具名参数：

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| 键 | 类型 | 默认值 | 含义 |
|-----|------|---------|---------|
| `runs` | `Int` | `256` | 正整数迭代次数。仅对该条属性生效的局部覆盖（默认读取 `[test].proptest_cases`）。 |
| `seed` | `Int` | 随机 | 将执行固定到单个种子。设置后，测试框架仅执行一次迭代，使该属性实质上等效于一个带硬编码输入的 `@test`。用于 CI 回归锁定。 |

为属性加上 `@ignore` 即可像常规 `@test` 一样跳过它：

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## 实用范式 {#recipes}

### 编解码往返测试 {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### 交换律、结合律与单位元 {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### 对照参考模型测试 {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // 标准库 —— 受信任的参考实现
    assert_eq(mine, ref_);
}
```

*“对照参考模型测试我的代码”*这种风格能捕获单元测试容易遗漏的 Bug——参考模型覆盖了规范，生成器覆盖了输入空间，二者之间的任何分歧都是 Bug。

### 有界数据 {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

精化边界生成器确保测试仅覆盖合法的长度范围——无需手写专用的 `gen_len_in_range(0, 8192)` 辅助函数。

## 设计原理 {#design-rationale}

Verum 的属性测试实现借鉴了数十年来的先驱工作：

| 框架 | 我们借鉴的特性 |
|-----------|------------------|
| **QuickCheck**（Haskell，2000） | 核心思想：属性 + 随机输入 + 收缩。 |
| **Hypothesis**（Python） | 回归数据库、回放优先语义、边界情况偏置、修复后自动清理。 |
| **Hedgehog**（Haskell/F#） | 集成收缩——收缩逻辑内嵌在生成的值中，而不是独立的 `Shrink` typeclass。彻底消除了“收缩器与生成器漂移不一致”这一类 Bug。 |
| **PropTest**（Rust） | 基于文件的回归数据库惯例、噪声阈值回归检测。 |
| **FastCheck**（JS） | 通过短字符串回放——即我们的 `-Z test.property_seed=0x…` 回放标志。 |

每一行都是 Verum 用户*免费*继承的能力：生成器子系统、回归数据库以及失败回放体验都不是外挂库——它们直接内建于 `verum test` 之中。

## 注意事项 {#gotchas}

- **PBT 运行器内部禁用了解释器的 100M 操作上限。**
  包含紧凑内层循环的基准测试或属性测试否则会触发 Tier 0 安全上限。CLI 运行器同时为 `verum bench` 与 `@property` 执行解除了该限制。
- **`@property` 始终使用解释器。** 在 CLI 中传入 `--aot` 不会改变这一点：原生二进制文件在不重新拉起进程的情况下无法接受逐次迭代的参数注入。同一文件中完全可以混用 `@property` 与 `@test`——`@test` 会正常遵循 `--tier`。
- **仅支持 AST 可见的边界。** 若 `Int{ it > 0 && it <= N }` 中的具名常量 `N` 在解析期间被内联，则可以正常工作；否则框架会回退为无界生成。对于 `@property` 使用的精化类型，建议优先使用内联字面量。
- **收缩是贪心的，而非全局最优的。** 对于非常庞大的输入树，贪心搜索可能会停在距离真正最小用例仍差两步收缩的局部极小值处。每条失败属性的收缩预算固定为 500 次尝试，且 `verum test` 不提供用于覆盖该值的 CLI 标志。

## 相关内容 {#related}

- **[工具链 → 测试](/zh/docs/tooling/testing)** — 完整的测试指南。
- **[语言 → 精化类型](/zh/docs/language/refinement-types)** — 生成器所读取的类型系统。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry)** — 包含 `@property` 在内的完整属性语义。
- **[参考 → CLI 命令](/zh/docs/reference/cli-commands)** — `verum test` 的全部命令行标志。
