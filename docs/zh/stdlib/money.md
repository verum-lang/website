---
sidebar_position: 18
title: "Money — 具备货币感知的货币金额类型"
description: "带有 ISO 4217 货币描述符、由 BigDecimal 支撑的 Money 数值类型，支持货币校验算术、显式舍入与保留余数的公平拆分。"
status: partial
status_detail: "core-tests/money/currency 与 core-tests/money/money 针对 ISO 4217 Currency 描述符、MoneyError ADT，以及由 BigDecimal 支撑的 Money 构造器、货币校验算术、显式舍入、保留余数拆分、比较与 ISO 格式化具备解释器覆盖；原生 AOT 对等性需要单独验证。"
slug: "/zh/docs/stdlib/money"
locale: "zh"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — 具备货币感知的货币金额类型 {#core-money-currency-aware-monetary-values}

`core.money` 在 **Ring 5（domain）** 提供精确且带有货币标签的金融算术。每个 `Money` 值都将一个任意精度的 `BigDecimal` 金额与一个 ISO 4217 `Currency` 描述符配对，强制保证小数标度（scale）始终等于该货币的最小单位精度（例如：`USD` 为 `2` 位小数，`JPY` 为 `0` 位，`BHD` 为 `3` 位）。

直接从模块根部挂载类型和预定义货币构造器（`mount core.money.{Money, MoneyError, Currency, usd, eur};`），或从定义子模块 `core.money.currency` 与 `core.money.money` 导入。

## 选择货币或数值 API {#choosing-a-monetary-or-numeric-api}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 强制校验货币与最小单位标度的精确账本金额、价格、发票与余额 | `Money`（`from_minor_units`、`from_amount`、`add`、`sub`） | `core.money.money`（在 `core.money` 重导出） |
| ISO 4217 货币元数据与 25 个预定义零/二/三位小数工厂函数 | `Currency`、`usd()`、`eur()`、`jpy()`、`bhd()` 等 | `core.money.currency`（在 `core.money` 重导出） |
| 带显式舍入的税率/汇率缩放与保留余数的账单拆分 | `mul_scalar`、`div_scalar`、`split`、`RoundingMode` | `core.money` + `core.text.numeric` |
| 无量纲汇率、百分比、基点与任意精度中间公式 | `Decimal`、`BigDecimal`、`Rational`（[`core.text`](./text)） | `core.text.numeric` |
| 非金融领域的科学或几何浮点数学计算 | `Float` / `Float32` | `core.base` / `core.math` |

## 快速开始 {#quick-start}

下面这个示例计算发票小计，采用银行家舍入（`RoundingMode.HalfEven`）应用 8.25% 的销售税，并将最终总额公平拆分给三位付款人，既不会丢失也不会凭空多出一分钱：

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 美分 = 3 * 3608 + 1 美分余数
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## 模块布局 {#module-layout}

| 模块 | 导出内容 |
| --- | --- |
| `core.money` | 在模块根重导出 `Currency`、全部 25 个预定义 ISO 4217 货币工厂函数、`Money` 与 `MoneyError`。 |
| `core.money.currency` | `Currency` 描述符类型、固有方法、协议实现以及 25 个预定义货币工厂函数。 |
| `core.money.money` | `Money` 值类型、构造器、谓词、算术运算、公平拆分、比较、渲染以及 `MoneyError`。 |

## `Currency` {#currency}

`Currency` 在私有字段中存储货币代码及其最小单位小数精度。由于 `Text` 采用引用计数，克隆操作成本极低。`Currency` 实现了 `Clone`、`Display`（仅渲染 ISO 代码，如 `"USD"`）、`Debug`、`PartialEq` 与 `Eq`。

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | 构造自定义货币描述符。调用方负责确保 ISO 代码的有效性与最小单位精度。 |
| `code` | `fn code(&self) -> &Text` | 借用 ISO 4217 货币代码。 |
| `minor_units` | `fn minor_units(&self) -> Int` | 返回十进制精度（一个最小货币单位的小数位数）。 |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | 仅按 ISO 代码比较两种货币（与 `PartialEq` / `==` 一致）。 |

### 预定义 ISO 4217 工厂函数 {#predefined-iso-4217-factories}

全部 25 个零参数工厂函数均返回一个 `Currency` 值，并在 `core.money` 中重导出：

| 最小单位小数位 | 构造器 |
| --- | --- |
| `0`（无小数子单位） | `jpy` (JPY)、`krw` (KRW)、`vnd` (VND)、`clp` (CLP)、`isk` (ISK) |
| `2`（分 / 标准） | `usd` (USD)、`eur` (EUR)、`gbp` (GBP)、`cad` (CAD)、`aud` (AUD)、`nzd` (NZD)、`chf` (CHF)、`cny` (CNY)、`inr` (INR)、`brl` (BRL)、`mxn` (MXN)、`zar` (ZAR)、`sek` (SEK)、`nok` (NOK)、`dkk` (DKK) |
| `3`（费尔 / 毫） | `bhd` (BHD)、`kwd` (KWD)、`omr` (OMR)、`jod` (JOD)、`tnd` (TND) |

## `Money` {#money}

`Money` 私有地存储其 `BigDecimal` 金额与 `Currency`，并在每个构造器和运算中维护 `money.amount().scale() == money.currency().minor_units()` 这一不变式。使用 `BigDecimal` 而非定宽 64 位 `Decimal` 可避免在大额资金或高精度中间乘积上发生静默溢出。

### 构造器与访问器 {#constructors-and-accessors}

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | 包装现有的 `BigDecimal`。任何标度不匹配都会以 `MoneyError.ScaleMismatch { expected, actual }` 拒绝。 |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | 根据带符号整数的最小单位计数构造精确金额。通过 `MoneyError.Underlying` 拒绝超出 `BigDecimal` `0..=1024` 范围的标度。 |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | 在 `currency.minor_units()` 标度下构造零金额。 |
| `amount` | `fn amount(&self) -> &BigDecimal` | 借用底层精确的 `BigDecimal` 金额。 |
| `currency` | `fn currency(&self) -> &Currency` | 借用附带的 `Currency` 描述符。 |

### 谓词、符号运算与渲染 {#predicates-sign-operations-and-rendering}

以下操作绝不会失败，且会保留货币与标度：

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | 当且仅当金额等于零时为 `true`。 |
| `is_negative` | `fn is_negative(&self) -> Bool` | 当且仅当金额严格小于零时为 `true`。 |
| `is_positive` | `fn is_positive(&self) -> Bool` | 当且仅当金额严格大于零时为 `true`。 |
| `abs` | `fn abs(&self) -> Money` | 返回同一货币下的非负绝对值金额。 |
| `neg` | `fn neg(&self) -> Money` | 返回同一货币下取反后的金额。 |
| `to_text` | `fn to_text(&self) -> Text` | 格式化为 `"<amount> <ISO_CODE>"`（例如 `"12.34 USD"`、`"100 JPY"`、`"1.235 BHD"`、`"-0.50 EUR"`），保留尾部小数零。 |

### 算术与公平拆分 {#arithmetic-and-fair-splitting}

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | 精确求和 `self + other`。若货币不一致，则失败并返回 `CurrencyMismatch` 或 `ScaleMismatch`。 |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | 精确求差 `self - other`。与 `add` 具有相同的货币一致性契约。 |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 乘以无量纲的 `BigDecimal` 标量，并使用 `mode` 舍入回 `currency.minor_units()`。 |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 除以无量纲的 `BigDecimal` 标量，舍入至 `currency.minor_units()`。零除数返回 `MoneyError.DivByZero`。 |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | 拆分为 `n` 份，其精确总和等于 `self`。非正数 `n` 返回 `MoneyError.InvalidSplit`。 |

### 比较 {#comparisons}

所有比较运算均会校验货币一致性并返回 `Result`，因此跨货币比较绝不会静默排序：

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | 单一货币内的三路比较（`Less`、`Equal`、`Greater`）。 |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | 相等性检查（`compare(other)? is Equal`）。 |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | 严格小于。 |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | 严格大于。 |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | 小于或等于。 |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | 大于或等于。 |

## 公平余数拆分 {#fair-remainder-splitting}

`split(n)` 将金额转换为其有符号的最小单位整数计数 $M$，通过向零截断除法计算商 $q = M / n$ 与余数 $r = M \bmod n$，并将 $|r|$ 个剩余最小单位按每份一个分配给前 $|r|$ 个元素：

- 对于正金额，前 $r$ 份获得 $q + 1$ 个最小单位，其余 $n - r$ 份获得 $q$。
- 对于负金额，前 $|r|$ 份获得 $q - 1$ 个最小单位（远离零方向多一个单位），其余 $n - |r|$ 份获得 $q$。

返回各份之和始终严格等于原始 `Money` 值，没有任何舍入漂移。

## 错误分类 {#error-taxonomy}

`MoneyError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：

| 变体 | 公开字段 | 返回时机 |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`、`right: Text` | `add`、`sub` 或任何比较运算接收到 ISO 货币代码不同的操作数。 |
| `ScaleMismatch` | `expected: Int`、`actual: Int` | `from_amount` 接收到的 `BigDecimal` 标度与 `currency.minor_units()` 不一致，或两个操作数共享同一 ISO 代码但携带不同的自定义 `minor_units`。 |
| `DivByZero` | *（无）* | `div_scalar` 接收到零 `divisor`。 |
| `InvalidSplit` | `reason: Text` | `split(n)` 接收到 `n <= 0`。 |
| `Underlying` | `source: BigDecimalError` | 底层 `BigDecimal` 运算失败（例如自定义货币的标度超出 `0..=1024` 导致 `BigDecimalError.ScaleOutOfRange`）。 |

:::note{title="MoneyError.Underlying 的相等性"}
尽管 `BigDecimalError` 实现了 `PartialEq` 与 `Eq`，`MoneyError` 当前的 `PartialEq` 实现仍会将任意两个 `MoneyError.Underlying` 变体视为相等，而不检查其内部包装的 `source` 负载。当需要区分具体 `BigDecimalError` 原因时，请直接模式匹配 `MoneyError.Underlying { source }`（并使用 `==` 比较 `source` 值）。
:::

## 安全性、精度与内存语义 {#safety-precision-and-memory-semantics}

- **无界精度：**`Money` 存储由 `BigInt` 支撑的 `BigDecimal`，而非定宽 64 位整数。大额资金池汇总与高精度标量乘积绝不会静默回绕或丢失有效数字。将小额数值桥接到热路径定宽算术时，请检查 `money.amount().try_to_decimal()`。
- **标度不变式：**每个 `Money` 构造器与运算都保证 `money.amount().scale() == money.currency().minor_units()`。`mul_scalar` 与 `div_scalar` 均要求显式传入 `RoundingMode`（`HalfEven`、`HalfUp`、`HalfDown` 或 `Truncate`），使舍入策略在调用点始终清晰可见。
- **零拷贝检查：**`amount()`、`currency()` 与 `Currency.code()` 返回经 CBGR（基于能力与代际的引用）检查的借用（`&BigDecimal`、`&Currency`、`&Text`），不会克隆底层缓冲区。克隆 `Currency` 仅会递增其 `Text` 代码的引用计数。

### 显式货币转换与错误处理 {#explicit-currency-conversion-and-error-handling}

由于 `add`、`sub` 与比较运算会拒绝不匹配的货币，跨货币转换需使用调用方提供的汇率显式执行：

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## 常见陷阱与当前限制 {#pitfalls-and-current-limitations}

:::warning{title="跨货币与自定义标度检查"}
`Currency.eq`（以及 `==`）仅比较 ISO 代码，而 `Money` 运算会**同时**校验 ISO 代码与 `minor_units()`。两个自定义描述符（如 `Currency.new("USD", 2)` 与 `Currency.new("USD", 4)`）作为 `Currency` 值比较时相等，但对由它们构建的 `Money` 值求和会返回 `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`。
:::

- **`Money` 上的协议实现：**`Money` 当前未实现 `Clone`、`PartialEq`、`Eq`、`Ord`、`Display` 或 `Debug`。请使用 `a.eq(&b)?`、`a.compare(&b)?` 与 `a.to_text()`，而不要使用 `==`、`<` 或直接格式化插值。
- **无内置外汇换算：**跨货币算术始终会被拒绝。要转换货币，请乘以显式的 `BigDecimal` 汇率并在目标货币的最小单位标度下构造新的 `Money` 值。
- **无运行时 ISO 4217 查找或本地化格式化：**仅存在 25 个预定义构造器与 `Currency.new`；`to_text()` 始终输出 `"<amount> <ISO_CODE>"`，不包含货币符号或区域分组。

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 仅模块根重导出。 |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — 预定义 ISO 4217 工厂函数、`Currency.new`、`Currency.eq` 以及属性定律在解释器下均已通过。 |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — 覆盖 `MoneyError` ADT；`Money` 算术覆盖取决于 `BigDecimal` 的稳定化。 |

## 另请参阅 {#see-also}

- [十进制算术与精确转换](/zh/docs/stdlib/decimal) — `Decimal`、`BigInt`、`BigDecimal`、`Rational` 与 `RoundingMode`。
- [文本处理](/zh/docs/stdlib/text) — `Text` 格式化与解析原语。
