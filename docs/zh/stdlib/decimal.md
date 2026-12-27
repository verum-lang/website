---
sidebar_position: 17
title: "core.text.numeric — Decimal、BigInt、BigDecimal、Rational 与 Modular"
description: "标准库中的精确数值算术：定点数 Decimal、任意精度 BigInt 与 BigDecimal、规范有理分数 Rational 以及模数论原语。"
status: partial
status_detail: "解释器一致性测试覆盖全部五个子模块：bigint、rational 与 modular 已稳定；decimal 与 bigdecimal 为部分覆盖（bigdecimal 具备解释器与原生回归测试覆盖）。"
slug: "/zh/docs/stdlib/decimal"
locale: "zh"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — 精确数值算术 {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` 是 Verum 在 Ring 2（`core/rings.toml` 中的 `data` 层）提供的精确数值家族，专为 IEEE 754 二进制浮点数（`Float`）会引入表示误差的工作负载而设计。全部五个子模块均采用纯 Verum 实现，不包含编译器内建函数或 AST 扩展，其核心项均从 `core.text.numeric` 重导出：

- **`Decimal`**（`core.text.numeric.decimal`）— 定精度 64 位系数十进制数（$\text{coefficient} \times 10^{-\text{scale}}$，$0 \le \text{scale} \le 18$），零堆内存分配。
- **`BigInt`**（`core.text.numeric.bigint`）— 基于小端 $10^9$ 进制存储的任意精度有符号整数，支持 Knuth Algorithm D 除法与无符号字节序列化。
- **`BigDecimal`**（`core.text.numeric.bigdecimal`）— 由 `BigInt` 系数支撑的任意精度十进制数（$0 \le \text{scale} \le 1024$），用于 PostgreSQL `NUMERIC`、MySQL `DECIMAL` 与 `core.money.Money`。
- **`Rational`**（`core.text.numeric.rational`）— 基于 `BigInt` 的精确约分分数 `numerator / denominator`，除法永远不会丢失精度（$1/3 + 1/3 + 1/3 = 1$）。
- **`modular`**（`core.text.numeric.modular`）— 基于 `BigInt` 的数论原语：`gcd`、`lcm`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`（Tonelli-Shanks）、Miller-Rabin `is_probable_prime` 以及中国剩余定理（`crt`、`crt2`）。

## 选择合适的数值类型 {#choosing-the-right-numeric-type}

| 工作负载 | 推荐类型 | 原因 |
|---|---|---|
| 约 18 位有效数字以内的快速精确十进制数 | `core.text.numeric.Decimal` | 零分配 64 位 `Int` 系数，带溢出检查与显式 `RoundingMode` |
| 任意精度整数、大计数器、数论运算 | `core.text.numeric.BigInt` | 基于 $10^9$ 进制分块的无界有符号整数，支持 `div_rem` 与字节转换 |
| 高精度十进制数、链式金融乘数、PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | 无界 `BigInt` 系数且标度最高支持 `1024`；中间结果不会发生系数溢出 |
| 无损除法、精确对账比例 | `core.text.numeric.Rational` | 规范约分 `BigInt` 分数；可通过 `to_bigdecimal` 将舍入推迟到展示边界 |
| 具备货币安全性的货币金额 | [`core.money.Money`](/zh/docs/stdlib/money) | 将 `BigDecimal` 与 ISO 4217 `Currency` 配对，强制执行最小货币单位标度并拒绝货币不匹配 |
| 模算术、素性测试、CRT、模平方根 | `core.text.numeric.modular` | `gcd`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`、`crt`、Miller-Rabin 的纯 `BigInt` 实现 |
| 无符号多精度 RSA / 公钥字节肢（limb） | `core.math.big_uint.BigUint` | 针对 RFC 8017 字节布局与模幂运算优化的 $2^{32}$ 进制无符号肢 |
| 科学循环、机器学习张量、统计计算 | `Float` | 当二进制舍入可接受时，提供硬件 IEEE 754 `f64` 吞吐量 |
| 时间戳、字节偏移量、精确计数器 | `Int` | 精确的 64 位整数，无舍入且无堆内存分配 |

## 快速开始 {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // 使用银行家舍入的定精度 Decimal
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // 无损 Rational 算术
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // 任意精度 BigDecimal -> 精确 Rational -> 舍入后的 BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // 基于 BigInt 的模算术
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## 定精度十进制数（`core.text.numeric.decimal`） {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` 使用两个 64 位整数存储精确的十进制值 $\text{coefficient} \times 10^{-\text{scale}}$。每次运算都会检查溢出与标度边界，并返回 `Result<Decimal, DecimalError>`。

### 类型与常量 {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // 有符号 64 位整数；携带符号位
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // 银行家舍入（IEEE 754 默认；消除 +0.5 偏差）
    | HalfUp      // 遇 5 远离零进位（四舍五入）
    | HalfDown    // 遇 5 向零舍去
    | Truncate;   // 无条件向零截断
```

- `Decimal` 实现了 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` 和 `Ord`（`Display` 输出 `to_text()`，`Debug` 输出 `Decimal(<value>)`，相等性与序关系通过 `compare` 按数值比较）。
- `RoundingMode` 实现了 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq` 和 `Eq`。
- `DecimalError` 实现了 `Clone`、`Display`、`Debug`、`PartialEq` 和 `Eq`。

### 构造器、分量与谓词 {#constructors-components-and-predicates}

| 方法 | 签名 | 说明 |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | 规范的 `(0, 0)` 与 `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | 不会失败的 `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | 对 `scale < 0` 或 `scale > 18` 返回 `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | 精确的带符号系数及小数位数（包含保留的尾部零，例如 `-12.340` → `-12340` 与 `3`） |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | 符号分类 |
| `abs` / `neg` | `fn(&self) -> Decimal` | 绝对值与符号取反（保留标度） |

### 算术与舍入 {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` 与 `sub` 通过一个 19 项的 `10^k` 查找表对齐较小标度的操作数，并执行带溢出检查的 64 位算术运算；若对齐或加法超出 64 位有符号整数范围，则返回 `DecimalError.Overflow`。
- `mul` 将标度相加（若 `scale > 18` 则返回 `ScaleOutOfRange`），并检查有符号 64 位乘法溢出（拒绝 `k` 在 `{0, 1}` 之外的 `Int64.MIN * k`）。
- `div` 对齐操作数标度，提取 `precision + 1` 位长除法数字以及用于其余数的粘滞位（sticky bit），然后按 `mode` 舍入。除法具有符号感知能力（`precision = 1` 时 `(-7) / 2` 得到 `-3.5`）。
- `div_round` 默认采用 `RoundingMode.HalfEven`；`div_trunc` 在 `scale = 0` 上使用 `RoundingMode.Truncate` 计算整数商。

对于 `precision = 0` 下经典的半位平局 `5 / 2 = 2.5`：

| 模式 | 结果 | 平局打破规则 |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | 精确平局时向偶数末尾数字舍入（`2.5 -> 2`，`3.5 -> 4`） |
| `RoundingMode.HalfUp` | `3` | 半位向远离零方向舍入 |
| `RoundingMode.HalfDown` | `2` | 半位向零方向舍入（仅当粘滞位被置位时进位） |
| `RoundingMode.Truncate` | `2` | 无条件丢弃舍入位 |

### 比较、解析与渲染 {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` 对不同符号走符号快速路径，对相同符号对齐标度；若标度对齐本身会溢出，则回退到文本比较。
- `parse_decimal` 接受可选的前导/尾部 ASCII 空白符（`' '`、`'\t'`、`'\n'`、`'\r'`）、可选的 `+` 或 `-`、整数数字以及可选的 `.` 与小数数字。它通过向负边界累加来接纳 `Int64.MIN`，保留尾部小数零（`"1.50"` → `coefficient: 150, scale: 2`），并以 `ParseInvalidShape` 拒绝科学计数法（`e`/`E`）。
- `to_text` 可对每一个有效 `Decimal` 执行无损往返转换：`parse_decimal(&d.to_text()) == Result.Ok(d)`。

---

## 任意精度整数（`core.text.numeric.bigint`） {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` 使用一个符号标志加一个 $10^9$ 进制的小端 `List<Int>` 分块列表表示任意大的有符号整数（`BIGINT_BASE = 1_000_000_000`、`BIGINT_DIGITS_PER_CHUNK = 9`）。所有公共入口点均维持规范不变式：没有前导零分块，每个分块位于 `[0, 999_999_999]` 内，且零始终表示为 `sign = false`、`digits = []`。

### 类型与错误接口 {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // 当且仅当为负数时为 true；零的 sign 始终为 false
    public digits: List<Int>,  // 小端 10^9 进制分块
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` 实现了 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 和 `Ord`（`Display` 输出 `to_text()`，`Debug` 输出 `BigInt(<value>)`，相等性与序关系委托给 `compare`）。
- `BigIntError` 实现了 `Clone`、`Display`、`Debug`、`PartialEq` 和 `Eq`。

### API 摘要 {#api-summary}

| 类别 | 签名 | 说明 |
|---|---|---|
| 构造器 | `BigInt.zero()`、`BigInt.one()`、`BigInt.from_int(n: Int)`、`parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` 允许前导/尾部 ASCII 空白符与可选 `+`/`-`；拒绝小数点与指数 |
| 谓词与一元运算 | `is_zero()`、`is_negative()`、`is_positive()`、`is_even()`、`is_odd()`、`abs()`、`neg()`、`clone()` | `is_even()` 仅检查最低有效分块（$10^9$ 为偶数） |
| 算术运算 | `add(&other)`、`sub(&other)`、`mul(&other)`、`div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`、`div(&other)`、`rem(&other)` | 教科书级 `O(N·M)` 乘法；单分块走快速路径，多分块采用 Knuth Algorithm D 除法。`div_rem` 采用向零截断符号约定（`rem` 取 `self` 的符号） |
| 比较 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge` | 先走符号快速路径，再比较分块数量与绝对值 |
| 标量与文本转换 | `to_text() -> Text`、`to_int() -> Maybe<Int>` | 当且仅当值可放入有符号 64 位 `Int`（包括 `Int64.MIN`）时，`to_int()` 返回 `Maybe.Some(n)` |
| 无符号字节互操作 | `bit_length() -> Int`、`byte_length() -> Int`、`to_unsigned_bytes_be() -> List<Byte>`、`to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`、`to_unsigned_bytes_le() -> List<Byte>`、`to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`、`BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`、`BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | 对绝对值操作（忽略符号）；`0` 编码为空列表；若 `byte_length() > length`，带填充编码器返回空列表 |

### 示例 {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## 任意精度十进制数（`core.text.numeric.bigdecimal`） {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` 将 `BigInt` 系数与上限为 `MAX_SCALE_BIG = 1024` 的整数标度配对。它与 `Decimal` 共享完全相同的语义与 `RoundingMode`，但没有 64 位系数上限，从而消除了链式金融或数据库计算中的中间系数溢出。

### 类型与常量 {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

请注意，`BigDecimalError` 没有 `Overflow` 变体，因为 `BigInt` 系数是无界的；`mul` 与 `div` 仅在结果标度超过 `MAX_SCALE_BIG` 时返回 `ScaleOutOfRange`。

- `BigDecimal` 实现了 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 和 `Ord`（`Display` 输出 `to_text()`，`Debug` 输出 `BigDecimal(<value>)`，相等性与序关系通过 `compare` 跨标度按数值比较）。
- `BigDecimalError` 实现了 `Clone`、`Display`、`Debug`、`PartialEq` 和 `Eq`。

### API 摘要 {#api-summary-1}

| 类别 | 签名 | 说明 |
|---|---|---|
| 构造器 | `BigDecimal.zero()`、`BigDecimal.one()`、`BigDecimal.from_int(n)`、`BigDecimal.from_bigint(b: &BigInt)`、`BigDecimal.from_decimal(d: &Decimal)`、`BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`、`parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` 无损保留系数与标度 |
| 分量与谓词 | `coefficient(&self) -> &BigInt`、`scale(&self) -> Int`、`is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()` | 借用精确的 `&BigInt` 系数，不作窄化 |
| 算术运算 | `add(&other)`、`sub(&other)`、`mul(&other)`、`div(&other, precision: Int, mode: RoundingMode)`、`div_round(&other, precision: Int)`、`div_trunc(&other)` | 全部返回 `Result<BigDecimal, BigDecimalError>`；即使保留位为零，`div` 也能正确处理精确商的符号 |
| 比较与转换 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge`、`to_text() -> Text`、`try_to_decimal(&self) -> Maybe<Decimal>` | 当且仅当 `coefficient` 可放入 `Int` 且 `scale` 位于 `0..=18` 内时，`try_to_decimal()` 返回 `Maybe.Some`（标度为 `19` 的零会返回 `Maybe.None`） |

---

## 精确有理数（`core.text.numeric.rational`） {#exact-rationals-core-text-numeric-rational}

`Rational` 将精确有理数表示为基于 `BigInt` 的规范约分分数 `numerator / denominator`：

- 始终满足 `denominator > 0`（符号位保存在 `numerator` 中）。
- 每次运算后均保证 `gcd(|numerator|, denominator) == 1`。
- 零的规范表示为 `0 / 1`。

### 类型与错误接口 {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` 实现了 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 和 `Ord`（`Display` 输出 `to_text()`，`Debug` 输出 `Rational(<value>)`，相等性与序关系委托给 `compare`）。
- `RationalError` 实现了 `Clone`、`Display`、`Debug`、`PartialEq` 和 `Eq`。

### API 摘要 {#api-summary-2}

| 类别 | 签名 | 说明 |
|---|---|---|
| 构造器 | `Rational.zero()`、`Rational.one()`、`Rational.from_int(n)`、`Rational.from_bigint(b: &BigInt)`、`Rational.from_decimal(d: &Decimal)`、`Rational.from_bigdecimal(bd: &BigDecimal)`、`Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`、`parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` 接受斜线形式（`"3/4"`、`"-22/7"`）、整数形式（`"-7"`）或小数形式（`"-12.340"` → `-617/50`）；对 `"x/0"` 返回 `DenominatorIsZero` |
| 谓词与一元运算 | `is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()`、`reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` 在操作数为 `0` 时返回 `DenominatorIsZero` |
| 精确算术 | `add(&other) -> Rational`、`sub(&other) -> Rational`、`mul(&other) -> Rational`、`div(&other) -> Result<Rational, RationalError>` | 全部四种运算均精确无损，并通过欧几里得 GCD 自动约分 |
| 比较、渲染与舍入 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge`、`to_text() -> Text`、`to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | 当 `denominator == 1` 时 `to_text()` 渲染为 `"num"`，否则渲染为 `"num/den"`；`to_bigdecimal` 在边界处转换至有限标度 |

### 精确跨类型转换 {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`：`BigDecimal.from_decimal(&d)` 保留精确的系数与标度。
- `BigDecimal` → `Decimal`：当且仅当系数可放入 `Int` 且 `scale` 在 `0..=18` 内时，`bd.try_to_decimal()` 成功。
- `Decimal` / `BigDecimal` → `Rational`：`Rational.from_decimal(&d)` 与 `Rational.from_bigdecimal(&bd)` 精确构造约分分数（例如 `-12.340` 变为 `-617/50`）。
- `Rational` → `BigDecimal`：`r.to_bigdecimal(precision, mode)` 将精确分数舍入到请求的十进制标度。

---

## 模算术与数论（`core.text.numeric.modular`） {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` 在 `BigInt` 上提供数论算法，采用数学欧几里得归约至 `[0, m)`（非负剩余类）。

### 错误分类 {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` 实现了 `Clone`、`Display`、`Debug`、`PartialEq` 和 `Eq`。

### 函数 {#functions}

| 函数 | 签名 | 语义与错误条件 |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非负欧几里得最大公约数；`gcd(0, b) == \|b\|`，`gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非负最小公倍数 `\|a * b\| / gcd(a, b)`；若任一操作数为 `0` 则返回 `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | 迭代扩展欧几里得算法，返回满足 `a * s + b * t == g` 的 `(g, s, t)` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | 平方乘幂法计算 $base^{exp} \bmod m$；`m == 1` 得 `0`，`exp == 0` 得 `1`（对 `m > 1`）；拒绝 `m == 0`（`ZeroModulus`）和 `exp < 0`（`NegativeExponent`） |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | 通过 `ext_gcd` 计算满足 $a \cdot x \equiv 1 \pmod m$ 的唯一 $x \in [0, m)$；拒绝 `m == 0`（`ZeroModulus`）或 $\gcd(a, m) \ne 1$（`NoInverse`） |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Tonelli-Shanks 模平方根（对于奇素数 `p` 求解 $x^2 \equiv a \pmod p$），对 $p \equiv 3 \pmod 4$ 走闭式快速路径。拒绝 $p < 3$ 或偶数 `p`（`NotPrime`），并通过欧拉准则拒绝二次非剩余（`NotQuadraticResidue`）。调用方须保证 `p` 为素数 |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | 基于调用方提供的证人列表执行确定性 Miller-Rabin 素性测试（超出 `[2, n - 2]` 的证人将被跳过）。对于 $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$，使用 `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` 具有完全确定性 |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | 构造性中国剩余定理，返回唯一 $x \in [0, \prod m_i)$；拒绝长度不匹配（`LengthMismatch`）、空列表（`EmptyInput`）、零模数（`ZeroModulus`）或非互素模数（`NotCoprime`） |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | 对 `crt` 的双模数便捷封装 |

### 示例：CRT、Tonelli-Shanks 与 Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // 扩展欧几里得恒等式：240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // 中国剩余定理：x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // 模平方根：r^2 ≡ 10 (mod 13) => r = 6 或 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // 确定性 Miller-Rabin 检查
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## 标准协议实现 {#standard-protocol-implementations}

`core.text.numeric` 中的每一个数值类型与错误类型均实现了标准的格式化、克隆与相等性协议（其中所有有序数值类型实现了 `Ord`，栈上分配的类型实现了 `Copy`）：

| 类型 | 已实现协议 | 说明 |
|---|---|---|
| `Decimal` | `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | `PartialEq`/`Eq`/`Ord` 通过 `compare` 跨标度按数值比较；`Display` 输出 `to_text()`，`Debug` 输出 `Decimal(<value>)` |
| `RoundingMode` | `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` | `Display` 与 `Debug` 输出变体名称（`HalfEven`、`HalfUp`、`HalfDown`、`Truncate`） |
| `BigInt` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 基于堆的 `List<Int>`（非 `Copy`）；`Display` 输出 `to_text()`，`Debug` 输出 `BigInt(<value>)` |
| `BigDecimal` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 由 `BigInt` 支撑（非 `Copy`）；`PartialEq`/`Eq`/`Ord` 通过 `compare` 跨标度按数值比较 |
| `Rational` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 由 `BigInt` 支撑（非 `Copy`）；`Display` 输出 `to_text()`，`Debug` 输出 `Rational(<value>)` |
| `DecimalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨变体与字段的结构化相等性 |
| `BigIntError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨变体与字段的结构化相等性 |
| `BigDecimalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨变体与字段的结构化相等性 |
| `RationalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨变体与字段的结构化相等性 |
| `ModularError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨变体与字段的结构化相等性 |

---

## 与 PostgreSQL `NUMERIC` 集成 {#integration-with-postgresql-numeric}

位于 `core.database.postgres.wire.codec` 的 PostgreSQL 二进制线协议编解码器直接将 `Decimal` 与任意精度 `BigDecimal` 桥接至 PostgreSQL 的 $10000$ 进制 `NUMERIC` 线缆格式：

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// 零分配整数快速路径：
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// 定精度 Decimal 编码器（通过 BigDecimal 委托给共享的 10000 进制编码器）：
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// 任意精度 BigDecimal 编码器（完整 PostgreSQL NUMERIC 范围）：
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// 便捷文本编码器（通过 parse_bigdecimal 解析，消除 18 位限制）：
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// 解码为 BigDecimal 的二进制线解码器（拒绝 PostgreSQL NaN 与 ±Infinity）：
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## 当前边界 {#v0-boundaries-and-v1-follow-ups}

| 接口 | 当前行为 | 说明 |
|---|---|---|
| `Decimal` 精度与标度 | 64 位 `Int` 系数（约 18 位有效数字），标度 `0..=18` | 当数值超出 64 位范围或标度 `18` 时请使用 `BigDecimal` |
| `BigDecimal` 精度与标度 | 无界 `BigInt` 系数，标度 `0..=1024`（`MAX_SCALE_BIG`） | 限制标度上限，防止在连续乘法链中出现失控的内存增长 |
| 混合 `Decimal` / `BigDecimal` 运算 | 需要显式转换 | 通过 `BigDecimal.from_decimal(&d)` 或 `bd.try_to_decimal()` 转换 |
| 除法与舍入 | 通过 `div(&other, precision, mode)`、`div_round`（`HalfEven`）与 `div_trunc` 支持 | `Decimal` 与 `BigDecimal` 均支持；`Rational.div` 为精确运算 |
| 科学计数法解析 | `parse_decimal` / `parse_bigdecimal` 不支持 | 请提供标准十进制形式（例如使用 `"1500"` 而非 `"1.5e3"`） |
| 平方根与超越函数 | `Decimal` / `BigDecimal` 不支持 | 奇素数上的 `BigInt` 支持模平方根（`mod_sqrt`） |
| `BigInt` 乘法与字节互操作 | 教科书级 `O(N·M)` 乘法；`O(N^2)` $10^9$ 进制 ↔ 256 进制转换 | 若需大型无符号 $2^{32}$ 进制密码学肢运算，请使用 `core.math.big_uint.BigUint` |
| `mod_sqrt` 与 `is_probable_prime` | `mod_sqrt` 假定 `p` 为奇素数（非剩余搜索上限为 `10_000`，循环迭代上限为 `1_024`）；`is_probable_prime` 接受显式证人列表 | 当无法事先确保素性时，请先用 `is_probable_prime` 校验 `p` |

## 一致性状态 {#conformance-status}

| 子模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## 另请参阅 {#see-also}

- **[标准库 → money](/zh/docs/stdlib/money)** — 构建于 `BigDecimal` 之上的货币感知型 `Money`。
- **[标准库 → PostgreSQL](/zh/docs/stdlib/database-postgres)** — 使用 `Decimal` 与 `BigDecimal` 的二进制 `NUMERIC` 线协议编解码器。
- **[标准库 → text](/zh/docs/stdlib/text)** — `Text`、格式化与解析工具。
- **[标准库 → math](/zh/docs/stdlib/math)** — 浮点数学与 `core.math.big_uint.BigUint`。
