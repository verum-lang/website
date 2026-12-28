---
sidebar_position: 22
title: 量化类型（Atkey QTT）
description: "Verum 文档：量化类型（Atkey QTT）。"
locale: "zh"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/zh/docs/verification/quantitative-types"
---

# 量化类型 —— Verum 中的 Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum 中的每一个绑定器（binder）都可以声明一个**数量（quantity）** `q ∈ {0, 1, ω}`，用于控制其函数体可以使用该绑定变量的次数。这三个层级——*擦除*（0）、*线性*（1）、*无限制*（ω）——在单一类型系统中统一了幽灵索引、能力追踪、文件句柄线性性以及零成本幽灵状态。


---

## 快速开始 {#quick-start}

通过将值移入消费函数并返回新凭证，对单次消费的资源所有权进行建模：

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. 三种数量 {#1-the-three-quantities}

Atkey 2018 / McBride 2016 的量化类型论（Quantitative Type Theory）将绑定器划分为三种**资源类别**：

| 数量 | 表面写法 | 使用次数 | 运行时存在性 | 使用场景 |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | 恰好 0 次 | 已擦除 | 幽灵索引、幽灵状态、仅限规约的参数 |
| `One` | `@quantity(1)` | 恰好 1 次 | 运行时存在 | 文件句柄、互斥锁、能力令牌、事务 |
| `Many` | `@quantity(omega)` | 任意次（≥0） | 运行时存在 | 标准函数式编程默认行为 |

Verum 内核的默认值为 `Many`——在没有显式数量标注时，绑定器是无限制的，因此所有现有代码都可以继续正常工作。数量标注是*可选启用（opt-in）*的；不需要线性约束的用户无需承担任何语法负担。

---

## 2. 表面形式 {#2-surface-forms}

### 2.1 `@quantity(...)` 类型化属性 {#2-1-quantity-typed-attribute}

规范写法是在参数前附着 `@quantity(...)` 属性：

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

`@quantity` 属性解析器接受三种表面形式：

| 形式 | 示例 | 降级结果 |
|---|---|---|
| 整数字面量 | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| 路径标识符 | `@quantity(omega)`、`@quantity(linear)`、`@quantity(erased)` | 通过 `Quantity.parse` 解析 |
| 字符串字面量 | `@quantity("omega")` | 通过 `Quantity.parse` 解析 |

`Quantity.parse` 识别的别名：

| 拼写 | 解析为 |
|---|---|
| `0`、`Zero`、`zero`、`erased` | `Quantity.Zero` |
| `1`、`One`、`one`、`linear` | `Quantity.One` |
| `omega`、`ω`、`Many`、`many`、`unrestricted` | `Quantity.Many` |

未知拼写（如 `@quantity(2)`、`@quantity(affine)`、`@quantity(infinity)`）会被 `QuantityAttr::from_attribute` **拒绝**（返回 `Maybe.None`），而不会静默强制转换为其他数量。

### 2.2 拒绝路径 {#2-2-reject-paths}

| 输入 | 结果 |
|---|---|
| `@quantity(2)` | 拒绝 —— `2` 不在 `{0, 1, omega}` 中 |
| `@quantity(affine)` | 拒绝 —— `affine` 是*类型级*修饰符（见 §6），而非 Atkey QTT 中的绑定器数量 |
| `@quantity`（无参数） | 拒绝 —— 缺少必需参数 |
| `@quantity(0, 1)` | 拒绝 —— 要求恰好一个参数 |
| `@inline(0)` | 无效但无此属性行为 —— `from_attribute` 返回 `Maybe.None`，因为属性名不是 `quantity` |

上述每条拒绝路径在编译器属性处理测试套件中均有解析器测试夹具覆盖，因此新增别名（或接受新写法）都必须同时修改代码并补充配套测试。

---

## 3. 完整示例 {#3-worked-examples}

### 3.1 文件句柄线性性（q=1） {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f 恰好使用一次 —— 合法
    bytes
}

// 由 QTT 使用量检查器标记（`ViolationKind::OverUse`）：
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse —— f 被使用了两次
    (a, b)
}

// 由 QTT 使用量检查器标记（`ViolationKind::UnderUse`）：
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse —— 从未引用 f
}
```

### 3.2 幽灵宽度（q=0） {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width 是编译期 `meta` 参数（自动为 Quantity::Zero）——
    // 仅用于类型中，在生成代码中会被完全擦除。
    sha256_of(buf)
}

// 由 QTT 使用量检查器标记（`ViolationKind::ErasedUsedAtRuntime`）：
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime —— Width 的 q=0，
                                   // 不能出现在值级（计算）位置。
}
```

### 3.3 默认值（q=ω） {#3-3-default-q-ω}

```verum
// 无限制 —— 等价于完全不加标注。
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// 默认（无标注）同样是 q=ω。现有函数保持合法：
public fn id<T>(x: T) -> T { x }    // x 具有隐式 q=ω
```

### 3.4 混合数量 {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // 已擦除
    @quantity(1) capability:      Capability, // 线性
    @quantity(omega) message:     Message,    // 无限制
) -> NewState {
    consume(capability);                       // 线性：使用一次
    log(message);                              // ω：任意次数
    log(message);                              // （仍然合法）
    next(message)                              // （再次使用也合法）
}
```

---

## 4. 强制检查与前端行为 {#4-enforcement-current-behavior-and-design}

:::warning{title="前端属性注册与建议性使用量检查"}

`@quantity` 已注册在解析器的已知属性表（`crates/verum_fast_parser/src/attr_validation.rs`）中，因此 `@quantity(...)` 不会触发未知属性警告（`W0400`）。强制检查边界如下：

- **`attr_validation.rs` 不限制目标放置位置。** 将 `@quantity(...)` 置于非参数条目上不会被属性校验拒绝。
- **无法识别的参数会回退为 `Quantity::Omega`。** `QuantityAttr::from_attribute`（`crates/verum_ast/src/attr/typed.rs`）对未知拼写或错误参数个数返回 `Maybe::None`；当类型推导调用 `extract_quantity_from_attrs`（`crates/verum_types/src/infer/helpers.rs`）时，未附带合法已解析 `@quantity(...)` 的参数会默认视为无限制（`Quantity::Omega`），而不会中止编译。
- **裸数字形式无法解析。** `@0` 与 `@1` 在解析器中会报错 `error<E013>: invalid attribute: missing attribute name after @`；请使用 `@quantity(...)` 属性形式。
- **函数体使用量检查输出建议性警告。** 在函数体类型推导之后（`crates/verum_types/src/infer/modules/function_scope.rs`），编译器会将 `meta` 泛型参数注册为 `Quantity::Zero`，并根据 `@quantity(...)` 注册普通参数，遍历语句与尾表达式（`walk_stmt_for_qtt_usage` 与 `qtt_walker::walk_expr`），再通过 `verum_types::qtt_usage::check_usage` 校验使用量。违规项（`OverUse`、`UnderUse`、`BranchDisagreement`、`ErasedUsedAtRuntime`）会作为建议性追踪警告输出，而非硬性编译错误。
:::

在内部，`verum_types::ty::Quantity` 与 `Type::Quantified { inner, quantity }` 一同表示 `Zero`、`One`、`Omega`、`AtMost(n)` 以及 `Graded(n)`。`crates/verum_types/src/qtt_usage.rs` 中的独立使用量追踪器遵循 McBride 2016：顺序组合累加观测到的运行时使用次数，分支组合（`if` / `match`）取各分支中的最坏情况最大值，而 `assert_branches_agree` 会检查线性（`One`）绑定是否在每条分支上均以相同次数被消费。

---

## 5. 与其他类型系统特性的交互 {#5-interaction-with-other-type-system-features}

### 5.1 精化子类型 {#5-1-refinement-subtypes}

数量与精化子类型正交组合——数量追踪*使用次数*，而精化类型追踪*值谓词*。两者可以修饰同一个绑定器：

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

精化检查（`verum_kernel` 中的 `K-Refine`）与 QTT 使用量遍历（`verum_types::qtt_usage`）作用于同一 AST 节点，彼此互不干扰。

### 5.2 线性能力的精化 {#5-2-refinement-of-the-linear-capability}

带有精化条件的 `q=1` 能力可以进一步收窄使用点：

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

线性约束确保事务*恰好被消费一次*（避免双花）；精化约束确保入口状态为 `TxState.Open`、出口状态为 `TxState.Closed`。Verum 将两者结合，兼得了 F\* 与 Liquid Haskell 各自擅长的能力。

### 5.3 CBGR（基于能力与代际的引用）内存安全 {#5-3-cbgr-memory-safety}

量化类型在不同层面上与 CBGR 形成互补：CBGR 强制保证*时间维度的*内存安全（无释放后使用）；数量强制保证*资源*纪律（恰好使用一次）。函数可以同时接受 CBGR 引用和线性值：

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 上下文系统 {#5-4-context-system}

数量**独立于** `using [...]` 上下文系统。线性绑定器可以来自受上下文约束的函数调用：

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

运行时上下文图与绑定器线性度图完全分离。

---

## 6. 与 `affine` / `linear` 类型级修饰符的区别 {#6-difference-from-affine-linear-type-level-modifiers}

Verum 具有*两种*容易混淆的线性相关表面语法：

| 表面语法 | 层级 | 粒度 | 追踪对象 |
|---|---|---|---|
| `type affine Foo is { ... };`（或 `type linear`） | 类型声明 | 按类型 | 类型 `Foo` 的值至多消费一次 / 恰好消费一次 |
| `fn f(@quantity(1) x: T)` | 按绑定器 | 按参数 | `x` 的此次特定绑定为恰好消费一次 |

类型级修饰符（`type affine Foo` 或 `type linear Foo`）约束的是*类型的析构契约*——仿射（affine）类型的每一个值在其生命周期内都携带相同的“至多一次”规则。

绑定器级数量（本页介绍的 `@quantity(N)`）约束的是*这个特定使用点*——同一函数的不同参数即便类型相同，也可以拥有不同的数量。

这两种机制是**正交**的——函数可以以 `q=ω` 接收一个仿射类型参数（函数自由使用该值；*调用方*仍需满足全局至多一次的规则），也可以以 `q=1` 接收一个非仿射类型（仅在该函数中的这一次出现是线性的；该类型的值在其他调用点不受约束）。

---

## 7. CLI 工作流 {#7-cli-workflow}

```bash
verum check                          # 解析 @quantity(...) 并运行推导后的 QTT 使用量遍历
verum verify                         # 对项目中的契约与精化类型运行形式化验证
verum verify src/main.vr             # 验证单个 .vr 文件
verum audit --epsilon                # @enact (Actic) 独立于数量
```

`verum audit --kernel-rules` 会枚举 `verum_kernel` 实现的 38 条推理规则；数量使用量检查作为类型检查器遍位于 `verum_types::qtt_usage` 中，而非一条独立的内核推理规则。

---

## 8. 阅读清单 {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. —— Verum 表面语法所遵循的 QTT 演算。
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* —— 函数体级别线性度检查所采用的 `q ∈ {0, 1, ω}` 操作语义与模式绑定规则。
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  —— 与依赖类型的交互。
- Mai, Y. 2017. *On Strict Linearity.* —— Verum 默认采用的严格线性纪律（严格遵守 q=1，不放宽为仿射）。

---

## 9. 延伸阅读 {#9-further-verum-reading}

- [可信内核](trusted-kernel.md) —— 与函数体级别数量检查集成的内核级不变式层。
- [精化反射](refinement-reflection.md) —— 精化子类型与数量正交配合。
- [CBGR](../language/cbgr.md) —— 运行时内存安全；在不同层面上与数量互补。
