---
sidebar_position: 17
title: "core.text.numeric — Decimal、BigInt、BigDecimal、Rational 與 Modular"
description: "標準程式庫中的精確數值算術：固定精確度 Decimal、任意精確度 BigInt 與 BigDecimal、正規化 Rational 分數以及模數論原語。"
status: partial
status_detail: "直譯器一致性測試涵蓋全部五個子模組：bigint、rational 與 modular 為穩定狀態；decimal 與 bigdecimal 為部分涵蓋（bigdecimal 具備直譯器與原生迴歸測試涵蓋）。"
slug: "/zh-tw/docs/stdlib/decimal"
locale: "zh-tw"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — 精確數值算術 {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` 是 Verum 位於 Ring 2（`core/rings.toml` 中的 `data` 層）的精確數值家族，專為 IEEE 754 二進位浮點數（`Float`）會引入表示誤差的工作負載所設計。全部五個子模組皆以純 Verum 實作，不含任何編譯器內建函式或 AST 擴充，且其核心項目皆由 `core.text.numeric` 重新匯出：

- **`Decimal`**（`core.text.numeric.decimal`）— 固定精確度 64 位元係數十進位數（$\text{coefficient} \times 10^{-\text{scale}}$，$0 \le \text{scale} \le 18$），零堆積配置。
- **`BigInt`**（`core.text.numeric.bigint`）— 任意精確度有號整數，採用小端序 $10^9$ 進位儲存、Knuth Algorithm D 除法與無號位元組序列化。
- **`BigDecimal`**（`core.text.numeric.bigdecimal`）— 由 `BigInt` 係數支撐的任意精確度十進位數（$0 \le \text{scale} \le 1024$），用於 PostgreSQL `NUMERIC`、MySQL `DECIMAL` 與 `core.money.Money`。
- **`Rational`**（`core.text.numeric.rational`）— 基於 `BigInt` 的精節約分分數 `numerator / denominator`，除法絕不會遺失精確度（$1/3 + 1/3 + 1/3 = 1$）。
- **`modular`**（`core.text.numeric.modular`）— 基於 `BigInt` 的數論原語：`gcd`、`lcm`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`（Tonelli-Shanks）、Miller-Rabin `is_probable_prime`，以及中國剩餘定理（`crt`、`crt2`）。

## 選擇合適的數值型別 {#choosing-the-right-numeric-type}

| 工作負載 | 建議型別 | 原因 |
|---|---|---|
| 約 18 位有效數字內的快速精確十進位數 | `core.text.numeric.Decimal` | 零配置的 64 位元 `Int` 係數，具備溢位檢查與明確的 `RoundingMode` |
| 任意精確度整數、大型計數器、數論 | `core.text.numeric.BigInt` | 以 $10^9$ 進位區塊儲存的無上限有號整數，支援 `div_rem` 與位元組轉換 |
| 高精確度十進位數、鏈式金融乘數、PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | 無上限 `BigInt` 係數，小數位數可達 `1024`；不會發生中間係數溢位 |
| 無損除法、精確對帳比例 | `core.text.numeric.Rational` | 正規化約分 `BigInt` 分數；可將捨入延後至顯示時透過 `to_bigdecimal` 處理 |
| 具幣別安全性的貨幣金額 | [`core.money.Money`](./money.md) | 將 `BigDecimal` 與 ISO 4217 `Currency` 配對，強制最小單位小數位數並拒絕幣別不符 |
| 模運算、質數檢定、CRT、模平方根 | `core.text.numeric.modular` | 純 `BigInt` 實作的 `gcd`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`、`crt`、Miller-Rabin |
| 無號多精度 RSA / 公鑰位元組 limb | `core.math.big_uint.BigUint` | 專為 RFC 8017 位元組佈局與模冪運算最佳化的 $2^{32}$ 進位無號 limb |
| 科學運算迴圈、機器學習張量、統計 | `Float` | 當二進位捨入可接受時，提供硬體 IEEE 754 `f64` 吞吐量 |
| 時間戳記、位元組偏移量、精確計數器 | `Int` | 無捨入且無堆積配置的精確 64 位元整數 |

## 快速入門 {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // 具備銀行家捨入的固定精確度 Decimal
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // 無損 Rational 算術
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // 任意精確度 BigDecimal -> 精確 Rational -> 捨入後的 BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // 基於 BigInt 的模運算
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## 固定精確度十進位數（`core.text.numeric.decimal`） {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` 以兩個 64 位元整數儲存精確的十進位值 $\text{coefficient} \times 10^{-\text{scale}}$。每個操作皆會檢查溢位與小數位數邊界，並回傳 `Result<Decimal, DecimalError>`。

### 型別與常數 {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // 有號 64 位元整數；攜帶正負號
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
    | HalfEven    // 銀行家捨入（IEEE 754 預設值；消除 +0.5 偏差）
    | HalfUp      // 五入（遠離零方向）
    | HalfDown    // 五捨（朝向零方向）
    | Truncate;   // 無條件朝向零截斷
```

- `Decimal` 實作 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`（`Display` 輸出 `to_text()`、`Debug` 輸出 `Decimal(<value>)`，而相等性／排序則透過 `compare` 依數值比較）。
- `RoundingMode` 實作 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq` 與 `Eq`。
- `DecimalError` 實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

### 建構子、組成元件與述詞 {#constructors-components-and-predicates}

| 方法 | 簽章 | 備註 |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | 標準 `(0, 0)` 與 `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | 不會失敗的 `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | 拒絕 `scale < 0` 或 `scale > 18`，回傳 `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | 精確的有號係數與小數位數（包含保留的尾隨零，例如 `-12.340` → `-12340` 與 `3`） |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | 正負號分類 |
| `abs` / `neg` | `fn(&self) -> Decimal` | 絕對值與變號（保留小數位數） |

### 算術與捨入 {#arithmetic-and-rounding}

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

- `add` 與 `sub` 透過 19 個項目的 $10^k$ 查找表對齊較小位數的運算元並執行受檢 64 位元算術，若對齊或加減超出 64 位元有號範圍則回傳 `DecimalError.Overflow`。
- `mul` 加總兩者的小數位數（若 `scale > 18` 則拒絕並回傳 `ScaleOutOfRange`）並檢查有號 64 位元乘法溢位（當 `k` 不屬於 `{0, 1}` 時拒絕 `Int64.MIN * k`）。
- `div` 對齊運算元的小數位數、透過長除法擷取 `precision + 1` 位數字並附帶代表其餘殘餘的黏滯位元（sticky bit），然後依 `mode` 捨入。除法具正負號感知（`(-7) / 2` 於 `precision = 1` 時產生 `-3.5`）。
- `div_round` 預設採用 `RoundingMode.HalfEven`；`div_trunc` 則以 `RoundingMode.Truncate` 在 `scale = 0` 計算整數商。

以標準的 `5 / 2 = 2.5` 在 `precision = 0` 的平手情況為例：

| 模式 | 結果 | 平手決斷規則 |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | 恰好為 `.5` 時朝向偶數尾數位捨入（`2.5 -> 2`、`3.5 -> 4`） |
| `RoundingMode.HalfUp` | `3` | `.5` 時遠離零方向進位 |
| `RoundingMode.HalfDown` | `2` | `.5` 時朝向零方向捨去（僅在設定黏滯位元時才進位） |
| `RoundingMode.Truncate` | `2` | 無條件捨棄捨入位數 |

### 比較、剖析與轉譯呈現 {#comparison-parsing-and-rendering}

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

- `compare` 對不同正負號走快速路徑，對相同正負號則對齊小數位數；若對齊本身會溢位，則退回文字比較。
- `parse_decimal` 接受選用的前導／尾隨 ASCII 空白字元（`' '`、`'\t'`、`'\n'`、`'\r'`）、選用的 `+` 或 `-`、整數數字，以及選用的 `.` 與小數數字。它透過朝負邊界累加來容納 `Int64.MIN`，保留尾隨小數零（`"1.50"` → `coefficient: 150, scale: 2`），並以 `ParseInvalidShape` 拒絕科學記號（`e`/`E`）。
- `to_text` 對每個有效的 `Decimal` 皆可完整來回轉換：`parse_decimal(&d.to_text()) == Result.Ok(d)`。

---

## 任意精確度整數（`core.text.numeric.bigint`） {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` 將任意大的有號整數表示為一個正負號旗標加上一個小端序的 $10^9$ 進位區塊串列 `List<Int>`（`BIGINT_BASE = 1_000_000_000`、`BIGINT_DIGITS_PER_CHUNK = 9`）。每個公開進入點皆維持正規不變量：無前導零區塊、每個區塊位於 `[0, 999_999_999]`，且零固定表示為 `sign = false`、`digits = []`。

### 型別與錯誤介面 {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // 若且唯若為負數時為 true；零恆為 sign = false
    public digits: List<Int>,  // 小端序 10^9 進位區塊
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` 實作 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`（`Display` 輸出 `to_text()`、`Debug` 輸出 `BigInt(<value>)`，而相等性／排序則委派給 `compare`）。
- `BigIntError` 實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

### API 摘要 {#api-summary}

| 類別 | 簽章 | 備註 |
|---|---|---|
| 建構子 | `BigInt.zero()`、`BigInt.one()`、`BigInt.from_int(n: Int)`、`parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` 允許前導／尾隨 ASCII 空白與選用的 `+`/`-`；拒絕小數點與指數 |
| 述詞與一元運算 | `is_zero()`、`is_negative()`、`is_positive()`、`is_even()`、`is_odd()`、`abs()`、`neg()`、`clone()` | `is_even()` 僅檢視最低有效區塊（$10^9$ 為偶數） |
| 算術 | `add(&other)`、`sub(&other)`、`mul(&other)`、`div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`、`div(&other)`、`rem(&other)` | 教科書式 `O(N·M)` 乘法；單區塊除法走快速路徑，多區塊除法使用 Knuth Algorithm D。`div_rem` 採用朝零截斷的正負號慣例（`rem` 取 `self` 的正負號） |
| 比較 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge` | 正負號快速路徑，接著比較區塊數量與量值 |
| 純量與文字轉換 | `to_text() -> Text`、`to_int() -> Maybe<Int>` | 當且僅當數值可容納於有號 64 位元 `Int`（含 `Int64.MIN`）時，`to_int()` 回傳 `Maybe.Some(n)` |
| 無號位元組互通 | `bit_length() -> Int`、`byte_length() -> Int`、`to_unsigned_bytes_be() -> List<Byte>`、`to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`、`to_unsigned_bytes_le() -> List<Byte>`、`to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`、`BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`、`BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | 操作於量值（忽略正負號）；`0` 編碼為空串列；若 `byte_length() > length`，填補版本編碼器會回傳空串列 |

### 範例 {#example}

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

## 任意精確度十進位數（`core.text.numeric.bigdecimal`） {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` 將 `BigInt` 係數與最高可達 `MAX_SCALE_BIG = 1024` 的整數小數位數配對。它與 `Decimal` 共用完全相同的語意與 `RoundingMode`，但移除了 64 位元係數上限，消除了鏈式金融或資料庫計算中的中間係數溢位。

### 型別與常數 {#types-and-constants-1}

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

請注意 `BigDecimalError` 沒有 `Overflow` 變體，因為 `BigInt` 係數並無上限；只有在結果小數位數超過 `MAX_SCALE_BIG` 時，`mul` 與 `div` 才會回傳 `ScaleOutOfRange`。

- `BigDecimal` 實作 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`（`Display` 輸出 `to_text()`、`Debug` 輸出 `BigDecimal(<value>)`，而相等性／排序則透過 `compare` 跨小數位數依數值比較）。
- `BigDecimalError` 實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

### API 摘要 {#api-summary-1}

| 類別 | 簽章 | 備註 |
|---|---|---|
| 建構子 | `BigDecimal.zero()`、`BigDecimal.one()`、`BigDecimal.from_int(n)`、`BigDecimal.from_bigint(b: &BigInt)`、`BigDecimal.from_decimal(d: &Decimal)`、`BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`、`parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` 無損保留係數與小數位數 |
| 組成元件與述詞 | `coefficient(&self) -> &BigInt`、`scale(&self) -> Int`、`is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()` | 在不窄化的情況下借用精確的 `&BigInt` 係數 |
| 算術 | `add(&other)`、`sub(&other)`、`mul(&other)`、`div(&other, precision: Int, mode: RoundingMode)`、`div_round(&other, precision: Int)`、`div_trunc(&other)` | 皆回傳 `Result<BigDecimal, BigDecimalError>`；即使保留位數為零，`div` 仍處理精確商數的正負號 |
| 比較與轉換 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge`、`to_text() -> Text`、`try_to_decimal(&self) -> Maybe<Decimal>` | 當且僅當 `coefficient` 可容納於 `Int` 且 `scale` 位於 `0..=18` 時，`try_to_decimal()` 回傳 `Maybe.Some`（小數位數 `19` 的零會回傳 `Maybe.None`） |

---

## 精確有理數（`core.text.numeric.rational`） {#exact-rationals-core-text-numeric-rational}

`Rational` 將精確的有理數表示為基於 `BigInt` 的正規約分分數 `numerator / denominator`：

- 恆滿足 `denominator > 0`（正負號位於 `numerator`）。
- 每次操作後恆滿足 `gcd(|numerator|, denominator) == 1`。
- 零正規表示為 `0 / 1`。

### 型別與錯誤介面 {#types-and-error-surface-1}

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

- `Rational` 實作 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`（`Display` 輸出 `to_text()`、`Debug` 輸出 `Rational(<value>)`，而相等性／排序則委派給 `compare`）。
- `RationalError` 實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

### API 摘要 {#api-summary-2}

| 類別 | 簽章 | 備註 |
|---|---|---|
| 建構子 | `Rational.zero()`、`Rational.one()`、`Rational.from_int(n)`、`Rational.from_bigint(b: &BigInt)`、`Rational.from_decimal(d: &Decimal)`、`Rational.from_bigdecimal(bd: &BigDecimal)`、`Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`、`parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` 接受斜線形式（`"3/4"`、`"-22/7"`）、整數形式（`"-7"`）或小數形式（`"-12.340"` → `-617/50`）；以 `DenominatorIsZero` 拒絕 `"x/0"` |
| 述詞與一元運算 | `is_zero()`、`is_negative()`、`is_positive()`、`abs()`、`neg()`、`reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` 對 `0` 回報 `DenominatorIsZero` 錯誤 |
| 精確算術 | `add(&other) -> Rational`、`sub(&other) -> Rational`、`mul(&other) -> Rational`、`div(&other) -> Result<Rational, RationalError>` | 四種運算皆為精確運算，並透過歐幾里得 GCD 自動約分 |
| 比較、轉譯與捨入 | `compare(&other) -> Ordering`、`eq`、`lt`、`gt`、`le`、`ge`、`to_text() -> Text`、`to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | 當 `denominator == 1` 時 `to_text()` 輸出 `"num"`，否則輸出 `"num/den"`；`to_bigdecimal` 在邊界處固定為有限小數位數 |

### 精確跨型別轉換 {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`：`BigDecimal.from_decimal(&d)` 保留精確的係數與小數位數。
- `BigDecimal` → `Decimal`：當且僅當係數可容納於 `Int` 且小數位數位於 `0..=18` 時，`bd.try_to_decimal()` 成功。
- `Decimal` / `BigDecimal` → `Rational`：`Rational.from_decimal(&d)` 與 `Rational.from_bigdecimal(&bd)` 精確建構約分分數（例如 `-12.340` 會轉為 `-617/50`）。
- `Rational` → `BigDecimal`：`r.to_bigdecimal(precision, mode)` 將精確分數捨入至請求的十進位小數位數。

---

## 模運算與數論（`core.text.numeric.modular`） {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` 透過將數值歐幾里得化簡至 `[0, m)`（非負餘數），在 `BigInt` 之上提供數論演算法。

### 錯誤分類 {#error-taxonomy}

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

`ModularError` 實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

### 函式 {#functions}

| 函式 | 簽章 | 語意與錯誤條件 |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非負歐幾里得最大公因數；`gcd(0, b) == \|b\|`，`gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非負最小公倍數 `\|a * b\| / gcd(a, b)`；任一運算元為 `0` 時回傳 `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | 疊代式擴展歐幾里得演算法，回傳滿足 `a * s + b * t == g` 的 `(g, s, t)` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | 平方乘冪演算法 $base^{exp} \bmod m$；`m == 1` 產生 `0`，`exp == 0`（對 `m > 1`）產生 `1`；拒絕 `m == 0`（`ZeroModulus`）與 `exp < 0`（`NegativeExponent`） |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | 透過 `ext_gcd` 求滿足 $a \cdot x \equiv 1 \pmod m$ 的唯一 $x \in [0, m)$；拒絕 `m == 0`（`ZeroModulus`）或 $\gcd(a, m) \ne 1$（`NoInverse`） |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Tonelli-Shanks 模平方根（對奇質數 `p` 求解 $x^2 \equiv a \pmod p$），針對 $p \equiv 3 \pmod 4$ 具備封閉形式快速路徑。拒絕 $p < 3$ 或偶數 `p`（`NotPrime`），並透過歐拉準則拒絕非剩餘（`NotQuadraticResidue`）。呼叫端必須確保 `p` 為質數 |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | 針對呼叫端提供之見證集合的決定性 Miller-Rabin 質數檢定（會略過 `[2, n - 2]` 範圍外的見證）。使用 `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` 對於 $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ 為決定性檢定 |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | 構造式中國剩餘定理，回傳唯一 $x \in [0, \prod m_i)$；拒絕長度不符（`LengthMismatch`）、空串列（`EmptyInput`）、零模數（`ZeroModulus`）或非互質模數（`NotCoprime`） |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | 針對兩個模數的 `crt` 便利包裝函式 |

### 範例：CRT、Tonelli-Shanks 與 Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // 擴展歐幾里得恆等式：240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // 中國剩餘定理：x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // 模平方根：r^2 ≡ 10 (mod 13) => r = 6 或 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // 決定性 Miller-Rabin 檢查
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## 標準協定實作 {#standard-protocol-implementations}

`core.text.numeric` 中的每個數值型別與錯誤型別皆實作了標準的格式化、複製與相等性協定（其中所有有序數值皆實作 `Ord`，且堆疊配置的型別皆實作 `Copy`）：

| 型別 | 實作的協定 | 備註 |
|---|---|---|
| `Decimal` | `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | `PartialEq`/`Eq`/`Ord` 透過 `compare` 跨小數位數依數值比較；`Display` 輸出 `to_text()`、`Debug` 輸出 `Decimal(<value>)` |
| `RoundingMode` | `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` | `Display` 與 `Debug` 輸出變體名稱（`HalfEven`、`HalfUp`、`HalfDown`、`Truncate`） |
| `BigInt` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 由堆積上的 `List<Int>` 支撐（非 `Copy`）；`Display` 輸出 `to_text()`、`Debug` 輸出 `BigInt(<value>)` |
| `BigDecimal` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 由 `BigInt` 支撐（非 `Copy`）；`PartialEq`/`Eq`/`Ord` 透過 `compare` 跨小數位數依數值比較 |
| `Rational` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、`Ord` | 由 `BigInt` 支撐（非 `Copy`）；`Display` 輸出 `to_text()`、`Debug` 輸出 `Rational(<value>)` |
| `DecimalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨變體與欄位的結構性相等 |
| `BigIntError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨變體與欄位的結構性相等 |
| `BigDecimalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨變體與欄位的結構性相等 |
| `RationalError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨變體與欄位的結構性相等 |
| `ModularError` | `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` | 跨變體與欄位的結構性相等 |

---

## 與 PostgreSQL `NUMERIC` 整合 {#integration-with-postgresql-numeric}

位於 `core.database.postgres.wire.codec` 的 PostgreSQL 二進位線路編解碼器將 `Decimal` 與任意精確度 `BigDecimal` 兩者直接橋接至 PostgreSQL 的 10000 進位 `NUMERIC` 線路格式：

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// 零配置整數快速路徑：
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// 固定精確度 Decimal 編碼器（透過 BigDecimal 委派給共用的 10000 進位編碼器）：
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// 任意精確度 BigDecimal 編碼器（完整 PostgreSQL NUMERIC 範圍）：
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// 便利文字編碼器（透過 parse_bigdecimal 剖析，移除 18 位數限制）：
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// 解碼為 BigDecimal 的二進位線路解碼器（拒絕 PostgreSQL NaN 與 ±Infinity）：
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## 目前邊界 {#v0-boundaries-and-v1-follow-ups}

| 介面 | 目前行為 | 備註 |
|---|---|---|
| `Decimal` 精確度與小數位數 | 64 位元 `Int` 係數（約 18 位有效數字），小數位數 `0..=18` | 當數值超過 64 位元範圍或小數位數 `18` 時請使用 `BigDecimal` |
| `BigDecimal` 精確度與小數位數 | 無上限 `BigInt` 係數，小數位數 `0..=1024`（`MAX_SCALE_BIG`） | 限制小數位數上限以防止連鎖乘法造成記憶體失控成長 |
| 混合 `Decimal` / `BigDecimal` 運算 | 需要明確轉換 | 透過 `BigDecimal.from_decimal(&d)` 或 `bd.try_to_decimal()` 轉換 |
| 除法與捨入 | 透過 `div(&other, precision, mode)`、`div_round`（`HalfEven`）與 `div_trunc` 支援 | 同時適用於 `Decimal` 與 `BigDecimal`；`Rational.div` 則為精確運算 |
| 科學記號剖析 | `parse_decimal` / `parse_bigdecimal` 不支援 | 請提供標準十進位形式（例如以 `"1500"` 取代 `"1.5e3"`） |
| 平方根與超越函式 | `Decimal` / `BigDecimal` 不支援 | 基於奇質數的 `BigInt` 支援模平方根（`mod_sqrt`） |
| `BigInt` 乘法與位元組互通 | 教科書式 `O(N·M)` 乘法；`O(N^2)` 的 $10^9$ 進位 ↔ 256 進位轉換 | 針對大型無號 $2^{32}$ 進位密碼學 limb 請使用 `core.math.big_uint.BigUint` |
| `mod_sqrt` 與 `is_probable_prime` | `mod_sqrt` 假設 `p` 為奇質數（非剩餘搜尋上限為 `10_000` 且迴圈疊代上限為 `1_024`）；`is_probable_prime` 接收明確見證 | 當質數性尚未獲得保證時，請先以 `is_probable_prime` 驗證 `p` |

## 一致性狀態 {#conformance-status}

| 子模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## 另請參閱 {#see-also}

- **[Stdlib → money](./money.md)** — 建構於 `BigDecimal` 之上的具幣別意識 `Money`。
- **[Stdlib → PostgreSQL](./database-postgres.md)** — 使用 `Decimal` 與 `BigDecimal` 的二進位 `NUMERIC` 線路編解碼器。
- **[Stdlib → text](./text.md)** — `Text`、格式化與剖析公用程式。
- **[Stdlib → math](./math.md)** — 浮點數數學與 `core.math.big_uint.BigUint`。
