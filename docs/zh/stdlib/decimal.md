---
sidebar_position: 17
title: "core.text.numeric.decimal — 定点数十进制算术"
description: "用于货币、金融和无损数值工作负载的基础定点数 Decimal 类型。支持解析、渲染、加、减、乘、除及比较运算，并采用银行家舍入语义。"
status: undocumented
slug: "/zh/docs/stdlib/decimal"
locale: "zh"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` 是标准库中的基础类型，适用于二进制浮点数（`Float = f64`）不适用的场景：货币金额、金融计算、科学仪器读数以及 PostgreSQL `NUMERIC` 参数绑定。其值精确表示为：

```text
value = coefficient × 10^(-scale)
```

该实现为**纯标准库**实现——无需新增 AST 节点，也无需新增编译器内建函数（intrinsic）。每次运算都会进行溢出检查，并在表示范围无法容纳结果时返回精确的 `DecimalError` 变体。

## 何时使用 Decimal {#when-to-use-decimal}

| 工作负载 | 选用 | 原因 |
|---|---|---|
| 货币（USD、EUR、JPY 等） | `Decimal` | 规模化计算时，浮点舍入会造成真实的资金损失。 |
| PG `NUMERIC` 参数绑定 | `Decimal` | 二进制编码现已通过 `encode_numeric_from_decimal` 桥接。 |
| 已知标度的科学读数 | `Decimal` | 精确保留仪器的分辨率。 |
| 统计、高速循环、机器学习 | `Float` | `Decimal` 单次运算较慢；仅在正确性有要求时选用。 |
| 亚纳秒级时间戳 | `Int` ns | 时间不应发生舍入。 |

## 类型接口 {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // 有符号 i64；值的符号与系数的符号一致
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // 银行家舍入（IEEE 754 默认；消除 +0.5 偏差）
    | HalfUp      // 0.5 向远离零的方向舍入
    | HalfDown    // 0.5 向零方向舍入
    | Truncate;   // 无条件向零截断
```

`MAX_SCALE = 18` —— 在保留至少一位有效数字的前提下，`i64` 系数所能容纳的最大标度（scale）。超出此范围的构造将返回 `ScaleOutOfRange { scale }`。

## 构造函数 {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` 与 `one` 为规范表示：`(coefficient: 0, scale: 0)` 和 `(coefficient: 1, scale: 0)`。`from_int` 不会失败。`from_parts` 会拒绝 `scale ∉ [0, 18]` 的输入。

## 精确分量与转换 {#exact-components-and-conversions}

`coefficient()` 返回带符号整数，`scale()` 返回小数位数（包含尾随零）。例如，`-12.340` 的分量为 `-12340` 和 `3`。两个方法均借用该十进制数。定长 `Decimal` 返回 `Int` 系数，而 `BigDecimal` 返回共享的 `&BigInt`。

`BigDecimal.from_decimal(&value)` 会同时保留这两个分量。反方向上，当系数可容纳于 `Int` 且标度处于 `0..=18` 时，`try_to_decimal()` 返回 `Maybe.Some`；对于更大的系数或标度（包括标度为 19 的零值），则返回 `Maybe.None`。`Rational.from_decimal` 和 `Rational.from_bigdecimal` 可精确构造约分后的分数。例如，`-12.340` 会得到 `-617/50`。

## 谓词与一元运算 {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## 算术运算 {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` 通过 19 项的 `POW10` 查找表对齐标度，然后使用 `checked_add` / `checked_sub` 对系数执行加减。`mul` 在重新收窄之前使用 `i128` 中间结果计算系数乘积。

`div` 对 `i64` 系数执行经典长除法，迭代 `precision + 1` 步长除法（多出的 1 步为舍入位），在循环后的余数上跟踪粘滞位（sticky bit），并根据 `(round_digit, sticky)` 元组应用舍入策略。除法是**符号感知**的：`(-7) / 2` 采用 `HalfEven` 得到 `-3.5`。

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### 舍入模式语义 {#rounding-mode-semantics}

对于典型的 `5/2 = 2.5` 中间值（half-tie）：

| 模式 | 结果 | 说明 |
|---|---|---|
| `HalfEven` | `2` | 末位可表示数字取偶数（2 为偶数，3 为奇数 → 2） |
| `HalfUp` | `3` | 0.5 向远离零的方向舍入 |
| `HalfDown` | `2` | 0.5 向零方向舍入 |
| `Truncate` | `2` | 丢弃舍入位 |

`HalfEven` 是 `div_round` 的默认模式，因为它消除了普通 `HalfUp` 在多次运算中累积产生的系统性 +0.5 偏差。

## 比较运算 {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` 具有符号快速路径：符号不同时无需触及系数即可决定大小顺序。同号值会先对齐标度再直接比较系数。在标度对齐本身也会溢出的极端情况下，`compare` 会退回到比较渲染后的文本——虽然较慢但始终正确。

## 解析与渲染 {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` 接受规范的十进制文法：

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

V0 版本暂不支持科学计数法——指数形式解析属于 V1 后续计划。小数部分的尾随零会被**保留**：`parse_decimal("1.50")` 生成 `(coefficient: 150, scale: 2)`，`to_text` 输出 `"1.50"`。

`to_text` 与规范文本格式保持逐字节精确对应。往返性质：对每个格式良好的 `Decimal d`，均有 `parse_decimal(d.to_text()) = Ok(d)`。

## 与 PostgreSQL `NUMERIC` 的集成 {#integration-with-postgresql-numeric}

位于 `core.db.postgres.codec` 的 PG 线协议编解码器暴露了两个编码器，均通过 `Decimal` 桥接：

```verum
// 整数快速路径（无 Decimal 分配，V0）。
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// 基于 Decimal 的编码器（V1；非整数值）。
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// 便捷包装器：Text → Decimal → 编码。
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

在 V1 之前，非整数的 `NUMERIC` 参数绑定会回退到 `FmtText` 模式。在 V1 之后，每次 `NUMERIC` 绑定都走二进制路径，并与 PG 端保持完全一致的保真度。

## V0 边界与 V1 后续计划 {#v0-boundaries-and-v1-follow-ups}

| 接口面 | V0 | V1 计划 |
|---|---|---|
| 系数精度 | `Int`（i64，约 18 位有效数字） | `BigInt` 系数 |
| 标度范围 | `[0, 18]` | 与 `BigInt` 一同扩展 |
| 科学计数法解析 | **超出当前范围** | `1.5e3` → `Decimal` |
| 平方根与超越函数 | **超出当前范围** | 需要扩展精度中间表示 |
| 除法 | **已交付**（默认 `HalfEven`） | — |
| 银行家舍入 | **已交付**（`RoundingMode.HalfEven`） | — |

## 测试 {#testing}

完备的功能测试夹具位于 `vcs/specs/L2-standard/text/numeric_decimal.vr`，涵盖以下内容：

- 每个构造函数与每条错误路径。
- 加 / 减 / 乘的标度对齐与溢出检测。
- 全部四种舍入模式在典型 `5/2` 中间值上的表现。
- 包含 `i64::MIN` 饱和处理的符号传播。
- 包含尾随零保留在内的往返解析/渲染保真度。

## 交叉引用 {#cross-references}

- [PostgreSQL 线协议编解码器](./database-postgres.md) —— 主要的 V1 使用方。
- [`stdlib/text`](./text.md) —— 文本解析工具。
- [`stdlib/math`](./math.md) —— 对应的浮点数实现。
