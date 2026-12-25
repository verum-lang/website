---
sidebar_position: 17
title: "core.text.numeric.decimal — 固定精確度十進位算術"
description: "用於貨幣、金融與無損數值工作負載的基礎固定精確度 Decimal 型別。支援剖析 / 轉譯 / 加 / 減 / 乘 / 除 / 比較，並具備銀行家捨入（banker's rounding）語意。"
status: partial
slug: "/zh-tw/docs/stdlib/decimal"
locale: "zh-tw"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` 是標準程式庫的基礎型別，適用於二進位浮點數（`Float = f64`）不合適的場景：貨幣金額、金融計算、科學儀器讀數，以及 PostgreSQL `NUMERIC` 參數繫結。數值以精確形式表示如下：

```text
value = coefficient × 10^(-scale)
```

其實作**純粹位於標準程式庫** — 沒有新增 AST 節點，也沒有新增編譯器內建函式（intrinsic）。每項運算都會檢查溢位，並在表示法無法容納結果時回報精確的 `DecimalError` 變體。

## 何時使用 Decimal {#when-to-use-decimal}

| 工作負載 | 使用型別 | 原因 |
|---|---|---|
| 貨幣（USD、EUR、JPY 等） | `Decimal` | 浮點數捨入在大量運算時會造成實際的金額損失。 |
| PG `NUMERIC` 參數繫結 | `Decimal` | 二進位編碼現已透過 `encode_numeric_from_decimal` 橋接。 |
| 已知小數位數的科學讀數 | `Decimal` | 精確保留儀器的解析度。 |
| 統計、高速迴圈、機器學習 | `Float` | `Decimal` 單次運算較慢；僅在正確性有需求時使用。 |
| 次奈秒時間戳記 | `Int` ns | 時間不應進行捨入。 |

## 型別介面 {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // 有號 i64；數值的正負號跟隨係數的正負號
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
      HalfEven    // 銀行家捨入（IEEE 754 預設值；消除 +0.5 偏差）
    | HalfUp      // 一半時遠離零捨入（四捨五入）
    | HalfDown    // 一半時向零捨入
    | Truncate;   // 無條件向零截斷
```

`MAX_SCALE = 18` — 這是 `i64` 係數在至少保留一位有效數字的情況下所能容納的最大十進位小數位數（scale）。超出此範圍的建構會引發 `ScaleOutOfRange { scale }`。

## 建構子 {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` 與 `one` 為標準形式：`(coefficient: 0, scale: 0)` 與 `(coefficient: 1, scale: 0)`。`from_int` 不會失敗。`from_parts` 會拒絕 `scale ∉ [0, 18]`。

## 精確元件與轉換 {#exact-components-and-conversions}

`coefficient()` 傳回有號整數，`scale()` 則傳回小數位數（包含尾端零）。例如，`-12.340` 的元件為 `-12340` 與 `3`。這兩個方法皆借用該十進位數。固定精確度 `Decimal` 傳回 `Int` 係數，而 `BigDecimal` 則傳回共用的 `&BigInt`。

`BigDecimal.from_decimal(&value)` 會保留這兩個元件。反向轉換時，當係數可容納於 `Int` 且小數位數在 `0..=18` 之間，`try_to_decimal()` 會傳回 `Maybe.Some`。對於更大的係數或小數位數（包含小數位數為 19 的零），則會傳回 `Maybe.None`。`Rational.from_decimal` 與 `Rational.from_bigdecimal` 會精確建構最簡分數。例如，`-12.340` 會得出 `-617/50`。

## 述詞 {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## 算術運算 {#arithmetic}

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

`add` / `sub` 會透過 19 筆項目的 `POW10` 查詢表對齊小數位數，接著使用 `checked_add` / `checked_sub` 加減係數。`mul` 會使用 `i128` 中間值計算係數乘積，再重新縮窄回原範圍。

`div` 對 `i64` 係數執行標準長除法，疊代執行 `precision + 1` 個長除法步驟（多出的 1 位即為捨入位數），透過迴圈後的餘數追蹤黏性位元（sticky bit），並將捨入原則套用於 `(round_digit, sticky)` 元組。除法具備**符號感知（sign-aware）**：`(-7) / 2` 在 `HalfEven` 下會得出 `-3.5`。

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### 捨入模式語意 {#rounding-mode-semantics}

以標準的 `5/2 = 2.5` 半值平手情況為例：

| 模式 | 結果 | 備註 |
|---|---|---|
| `HalfEven` | `2` | 最後一位可表示數字為偶數（2 為偶數、3 為奇數 → 2） |
| `HalfUp` | `3` | 半值時遠離零捨入 |
| `HalfDown` | `2` | 半值時向零捨入 |
| `Truncate` | `2` | 捨棄捨入位數 |

`HalfEven` 是 `div_round` 的預設值，因為它消除了單純的 `HalfUp` 在多次運算後所累積的系統性 +0.5 偏差。

## 比較運算 {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` 採用符號快速路徑：若正負號不同，無須觸及係數即可決定大小順序。相同正負號的數值會對齊小數位數並直接比較係數。在對齊小數位數本身就會溢位的極端退化情況下，`compare` 會改為比較轉譯後的文字 — 雖然較慢，但始終正確。

## 剖析與轉譯 {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` 接受標準的十進位語法：

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

`parse_decimal` 目前不支援科學記號表示法。小數部分的尾端零會被**保留**：`parse_decimal("1.50")` 會產生 `(coefficient: 150, scale: 2)`，而 `to_text` 會輸出 `"1.50"`。

`to_text` 相對於標準文字格式具備位元組級精確度。往返（round-trip）特性：對於每一個格式良好的 `Decimal d`，皆滿足 `parse_decimal(d.to_text()) = Ok(d)`。

## 與 PostgreSQL `NUMERIC` 整合 {#integration-with-postgresql-numeric}

位於 `core.db.postgres.codec` 的 PG 線路編解碼器揭露了兩個編碼器，兩者皆透過 `Decimal` 橋接：

```verum
// 整數快速路徑（無需配置 Decimal）。
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// 由 Decimal 支援的編碼器（非整數數值）。
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// 便利包裝函式：Text → Decimal → encode。
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

每個 `NUMERIC` 參數繫結皆使用二進位線路路徑，具備完整的 PostgreSQL 端保真度。

## 目前邊界 {#v0-boundaries-and-v1-follow-ups}

| 介面 | 目前行為 | 備註 |
|---|---|---|
| 係數精確度 | `Int`（i64，約 18 位有效數字） | 尚未實作任意精確度 `BigInt` 係數 |
| 小數位數範圍 | `[0, 18]` | 受限於 64 位元係數範圍 |
| 科學記號剖析 | 不支援 | 請使用十進位形式（例如 `"1500"` 而非 `"1.5e3"`） |
| 平方根、超越函式 | 不支援 | 需要擴展精確度的中間表示法 |
| 除法 | 支援（預設為 `RoundingMode.HalfEven`） | 透過 `div_rounded` 指定明確的捨入模式 |
| 銀行家捨入 | 支援（`RoundingMode.HalfEven`） | 預設的平手進位模式 |

## 測試 {#testing}

完整的功能測試裝置（test fixture）位於 `vcs/specs/L2-standard/text/numeric_decimal.vr`。其測試涵蓋：

- 每個建構子與每條錯誤路徑。
- 加 / 減 / 乘的小數位數對齊與溢位偵測。
- 標準 `5/2` 半值平手在四種捨入模式下的表現。
- 包含 `i64::MIN` 飽和在內的正負號傳遞。
- 含尾端零保留的往返剖析 / 轉譯保真度。

## 交叉參考 {#cross-references}

- [PostgreSQL 線路編解碼器](./database-postgres.md) — 主要 V1 使用者。
- [`stdlib/text`](./text.md) — 文字剖析公用程式。
- [`stdlib/math`](./math.md) — 對應的浮點數功能。
