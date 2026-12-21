---
sidebar_position: 22
title: 量化类型（Atkey QTT）
description: "Verum 文档：量化类型（Atkey QTT）。"
locale: "zh"
canonicalId: "verification/quantitative-types"
canonicalSha256: "a7c364a6b345e8b0"
slug: "/zh/docs/verification/quantitative-types"
---

# 量化类型 —— Verum 中的 Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum 中的每一个绑定器（binder）都可以声明一个**数量（quantity）** `q ∈ {0, 1, ω}`，用于控制其函数体可以使用该绑定变量的次数。这三个层级——*擦除*（0）、*线性*（1）、*无限制*（ω）——在单一类型系统中统一了幽灵索引、能力追踪、文件句柄线性性以及零成本幽灵状态。


---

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
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes>;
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

未知拼写（如 `@quantity(2)`、`@quantity(affine)`、`@quantity(infinity)`）会在解析阶段被**拒绝**——静默接受拼写错误将造成可靠性漏洞。

### 2.2 拒绝路径 {#2-2-reject-paths}

| 输入 | 结果 |
|---|---|
| `@quantity(2)` | 拒绝 —— `2` 不在 `{0, 1, omega}` 中 |
| `@quantity(affine)` | 拒绝 —— `affine` 是*类型级*修饰符（见 §6），而非 Atkey QTT 中的绑定器数量 |
| `@quantity`（无参数） | 拒绝 —— 缺少必需参数 |
| `@quantity(0, 1)` | 拒绝 —— 要求恰好一个参数 |
| `@inline(0)` | 无效但无此属性行为 —— `from_attribute` 返回 `None`，因为属性名不是 `quantity` |

上述每条拒绝路径在编译器属性处理测试套件中均有解析器测试夹具覆盖，因此新增别名（或接受新写法）都必须同时修改代码并补充配套测试。

---

## 3. 完整示例 {#3-worked-examples}

### 3.1 文件句柄线性性（q=1） {#3-1-file-handle-linearity-q-1}

```verum
@quantity(1)
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f 恰好使用一次 —— 合法
    bytes
}

// 被 V2 强制检查拒绝：
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // E_LINEAR_DOUBLE_USE —— f 被使用了两次
    (a, b)
}

// 被 V2 强制检查拒绝：
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // E_LINEAR_NEVER_USED —— 从未引用 f
}
```

### 3.2 幽灵宽度（q=0） {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Hash {
    // Width 是编译期索引 —— 仅用于类型中，从不出现在运行时。
    // 在生成代码中会被完全擦除。
    sha256_of(buf)
}

// 被 V2 强制检查拒绝：
public fn leak_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Int {
    Width                          // E_ERASED_AT_RUNTIME —— Width 的 q=0，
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

## 4. 强制检查：当前编译器行为与预期设计 {#4-enforcement-what-happens-today-and-what-is-intended}

:::warning{title="当前编译器如何处理 `@quantity`"}

已针对当前发布的编译器进行核实。`@quantity` 尚未注册在解析器的属性表中，因此无论合法与否，对它的每一次使用都会得到相同的响应并正常完成检查：

```verum
fn consume(@quantity(1) handle: Int) -> Int { handle }
// warning<W0400>: unknown attribute `@quantity`
// ……程序正常运行，对 consume(3) 打印 3。
```

- **不会检查放置位置。** 按本页规则属于非法放置的函数级 `@quantity(1)` 只会触发相同的警告，此外别无处理。
- **不会检查参数。** `@quantity(zzz_not_a_quantity)` 也会以完全相同的方式被接受；没有任何诊断会指出拼写问题。
- **裸形式无法解析。** `@1` 会报错 `error<E013>: invalid attribute: missing attribute name after @`。
- **三条使用次数诊断均不会触发。** 使用两次的 `@quantity(1)` 参数、从未使用过的 `@quantity(1)` 参数，以及在运行时读取的 `@quantity(0)` 参数，各自都只产生一条 W0400 警告而无其他报错。这与下文所述的分阶段推进策略一致——在此明确说明，以免读者测试后误以为自己的标注已被系统正式接纳。

类型系统侧的实现是真实且独立存在的：`verum_types` 已经包含 `Quantity` 类型和 QTT 使用次数遍历，类型推导也确实会读取该属性。目前缺失的是让 `@quantity` 成为受检表面语法的前端注册。下文其余部分描述的是预期中的完整规则。
:::

预期规则在**绑定器层面采用建议性约束，在表面语法层面采用强制性检查**：

- §3 中的完整语法——裸写法 `@0` / `@1` / `@ω`、完整写法 `@quantity(...)` 以及所有合法与非法的放置位置——均由前端解析与校验，并对非法形式输出诊断。
- 该标注会一直保留到 IR 层，因此即使函数体级别的线性度遍历尚未启用，下游消费方（内核、代码生成）也能获取量化信息。
- `verum check src/` 接受参数位置上的所有合法 `@quantity(...)` 标注，并拒绝非法放置。

函数体级别的*使用次数*诊断（`E_LINEAR_DOUBLE_USE`、`E_LINEAR_NEVER_USED`、`E_ERASED_AT_RUNTIME`）由一个线性度追踪遍（pass）计算，该遍在类型检查之后遍历函数体。该遍历遵循 McBride 2016 §3——统计每个绑定变量的语法出现次数，沿结构规则求和，并要求模式匹配*在每一条路径上恰好消费线性绑定器一次*。该遍被安排在表面语法约束之后分阶段上线，以确保在演进期间带有 `@quantity(...)` 标注的程序保持有效。

---

## 5. 与其他类型系统特性的交互 {#5-interaction-with-other-type-system-features}

### 5.1 精化子类型 {#5-1-refinement-subtypes}

数量与精化子类型正交组合——数量追踪*使用次数*，而精化类型追踪*值谓词*。两者可以修饰同一个绑定器：

```verum
public fn read_bounded(@quantity(1) buf: Vec<Byte>{len(it) <= 4096}) -> Bytes;
```

内核的 K-Refine 规则（§7.3）与线性度追踪遍（上文 §4.2）作用于同一 AST 节点，彼此互不干扰。

### 5.2 线性能力的精化 {#5-2-refinement-of-the-linear-capability}

带有精化条件的 `q=1` 能力可以进一步收窄使用点：

```verum
public fn debit_account(
    @quantity(1) tx: Transaction{state == Open},
    amount: Int,
) -> Transaction{state == Closed};
```

线性约束确保事务*恰好被消费一次*（避免双花）；精化约束确保入口状态为 `Open`、出口状态为 `Closed`。Verum 将两者结合，兼得了 F\* 与 Liquid Haskell 各自擅长的能力。

### 5.3 CBGR（基于能力与代际的引用）内存安全 {#5-3-cbgr-memory-safety}

量化类型在不同层面上与 CBGR（§15.1）形成互补：CBGR 强制保证*时间维度的*内存安全（无释放后使用）；数量强制保证*资源*纪律（恰好使用一次）。函数可以同时接受 CBGR 引用和线性值：

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [u8],
) -> Result<()>;
```

### 5.4 上下文系统 {#5-4-effect-context-system}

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
| `affine type Foo { ... }`（或 `linear`） | 类型声明 | 按类型 | 类型 Foo 的值至多消费一次 / 恰好消费一次 |
| `fn f(@quantity(1) x: T)` | 按绑定器 | 按参数 | `x` 的此次特定绑定为恰好消费一次 |

类型级修饰符（`affine type Foo` 或 `linear type Foo`）约束的是*类型的析构契约*——仿射（affine）类型的每一个值在其生命周期内都携带相同的“至多一次”规则。

绑定器级数量（本页介绍的 `@quantity(N)`）约束的是*这个特定使用点*——同一函数的不同参数即便类型相同，也可以拥有不同的数量。

这两种机制是**正交**的——函数可以以 `q=ω` 接收一个仿射类型参数（函数自由使用该值；*调用方*仍需满足全局至多一次的规则），也可以以 `q=1` 接收一个非仿射类型（仅在该函数中的这一次出现是线性的；该类型的值在其他调用点不受约束）。

---

## 7. CLI 工作流 {#7-cli-workflow}

```bash
verum check src/                     # 解析并校验每一个 @quantity(...)
verum verify src/                    # 函数体级别的线性度诊断
verum audit --epsilon                # @enact (Actic) 独立于数量
```

`verum audit --kernel-rules` 会枚举当前生效的内核规则；一旦函数体级别的遍在某个模块启用，线性度规则（`K-Quant`）便会加入该列表。

---

## 8. 阅读清单 {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. —— Verum 表面语法所遵循的 QTT 演算。
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* —— V2 强制检查所采用的 `q ∈ {0, 1, ω}` 操作语义与模式绑定规则。
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  —— 与依赖类型的交互。
- Mai, Y. 2017. *On Strict Linearity.* —— Verum 默认采用的严格线性纪律（严格遵守 q=1，不放宽为仿射）。

---

## 9. 延伸阅读 {#9-further-verum-reading}

- [可信内核](trusted-kernel.md) —— V2 数量检查将与之集成的内核级不变式层。
- [精化反射](refinement-reflection.md) —— 精化子类型与数量正交配合。
- [CBGR](../language/cbgr.md) —— 运行时内存安全；在不同层面上与数量互补。
- 
  —— 本页的规范性来源。
