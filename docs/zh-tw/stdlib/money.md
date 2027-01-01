---
sidebar_position: 18
title: "Money — 具幣別意識的貨幣值"
description: "ISO 4217 幣別描述子與由 BigDecimal 支撐的 Money 值，具備幣別檢查算術、明確捨入與保留餘數的公平拆分。"
status: partial
status_detail: "core-tests/money/currency 與 core-tests/money/money 在 ISO 4217 Currency 描述子、MoneyError ADT，以及由 BigDecimal 支撐的 Money 建構子、幣別檢查算術、明確捨入、保留餘數拆分、比較與 ISO 格式化上具備直譯器涵蓋率；原生 AOT 對等性需另行驗證。"
slug: "/zh-tw/docs/stdlib/money"
locale: "zh-tw"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — 具幣別意識的貨幣值 {#core-money-currency-aware-monetary-values}

`core.money` 在 **Ring 5（domain）** 提供精確且標記幣別的金融算術。每個 `Money` 值將一個任意精確度的 `BigDecimal` 金額與一個 ISO 4217 `Currency` 描述子配對，並強制要求十進位小數位數（scale）恆等於該幣別的最小單位精確度（例如 `USD` 為 `2` 位小數、`JPY` 為 `0` 位小數、`BHD` 為 `3` 位小數）。

可直接從模組根層級掛載型別與預定義幣別建構子（`mount core.money.{Money, MoneyError, Currency, usd, eur};`），或從定義子模組 `core.money.currency` 與 `core.money.money` 掛載。

## 選擇貨幣或數值 API {#choosing-a-monetary-or-numeric-api}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 強制執行幣別與最小單位小數位數的精確分類帳金額、價格、發票與餘額 | `Money`（`from_minor_units`、`from_amount`、`add`、`sub`） | `core.money.money`（於 `core.money` 重新匯出） |
| ISO 4217 幣別中繼資料與 25 個預定義零／二／三位小數工廠函式 | `Currency`、`usd()`、`eur()`、`jpy()`、`bhd()` 等 | `core.money.currency`（於 `core.money` 重新匯出） |
| 具明確捨入的稅率／匯率縮放與保留餘數的帳單拆分 | `mul_scalar`、`div_scalar`、`split`、`RoundingMode` | `core.money` + `core.text.numeric` |
| 無因次匯率、百分比、基點與任意精確度中間公式 | `Decimal`、`BigDecimal`、`Rational`（[`core.text`](./text)） | `core.text.numeric` |
| 非金融領域的科學或幾何浮點數學運算 | `Float` / `Float32` | `core.base` / `core.math` |

## 快速入門 {#quick-start}

此範例計算發票小計、以銀行家捨入（`RoundingMode.HalfEven`）套用 8.25% 銷售稅，並在不遺失亦不憑空產生一分錢的情況下將最終總額平分給三位付款人：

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

    // 108.25 USD = 10825 分 = 3 * 3608 + 餘數 1 分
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

## 模組配置 {#module-layout}

| 模組 | 匯出內容 |
| --- | --- |
| `core.money` | 根層級重新匯出 `Currency`、全部 25 個預定義 ISO 4217 幣別工廠函式、`Money` 與 `MoneyError`。 |
| `core.money.currency` | `Currency` 描述子型別、固有方法、協定實作以及 25 個預定義幣別工廠函式。 |
| `core.money.money` | `Money` 值型別、建構子、述詞、算術、公平拆分、比較、轉譯呈現與 `MoneyError`。 |

## `Currency` {#currency}

`Currency` 以私有欄位儲存幣別代碼與最小單位的十進位精確度。因為 `Text` 採用參考計數，複製的成本極低。`Currency` 實作 `Clone`、`Display`（僅輸出如 `"USD"` 的 ISO 代碼）、`Debug`、`PartialEq` 與 `Eq`。

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | 建構自訂幣別描述子。呼叫端須自行負責 ISO 代碼有效性與最小單位精確度。 |
| `code` | `fn code(&self) -> &Text` | 借用 ISO 4217 幣別代碼。 |
| `minor_units` | `fn minor_units(&self) -> Int` | 回傳十進位精確度（一個最小單位的小數位數）。 |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | 僅依 ISO 代碼比較兩個幣別（與 `PartialEq` / `==` 一致）。 |

### 預定義 ISO 4217 工廠函式 {#predefined-iso-4217-factories}

全部 25 個零引數工廠函式皆回傳一個 `Currency` 值，並於 `core.money` 重新匯出：

| 最小單位位數 | 建構子 |
| --- | --- |
| `0`（無小數子單位） | `jpy` (JPY)、`krw` (KRW)、`vnd` (VND)、`clp` (CLP)、`isk` (ISK) |
| `2`（分 / 標準） | `usd` (USD)、`eur` (EUR)、`gbp` (GBP)、`cad` (CAD)、`aud` (AUD)、`nzd` (NZD)、`chf` (CHF)、`cny` (CNY)、`inr` (INR)、`brl` (BRL)、`mxn` (MXN)、`zar` (ZAR)、`sek` (SEK)、`nok` (NOK)、`dkk` (DKK) |
| `3`（費爾 / 毫） | `bhd` (BHD)、`kwd` (KWD)、`omr` (OMR)、`jod` (JOD)、`tnd` (TND) |

## `Money` {#money}

`Money` 以私有方式儲存其 `BigDecimal` 金額與 `Currency`，並在每個建構子與操作中維持不變量 `money.amount().scale() == money.currency().minor_units()`。採用 `BigDecimal` 而非固定寬度的 64 位元 `Decimal`，可避免在大型帳本或高精確度中間乘積時發生靜默溢位。

### 建構子與存取子 {#constructors-and-accessors}

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | 包裝既有的 `BigDecimal`。任何小數位數不符皆以 `MoneyError.ScaleMismatch { expected, actual }` 拒絕。 |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | 從最小單位的有號整數計數建構精確金額。透過 `MoneyError.Underlying` 拒絕超出 `BigDecimal` `0..=1024` 範圍的小數位數。 |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | 建構位於 `currency.minor_units()` 小數位數的零金額。 |
| `amount` | `fn amount(&self) -> &BigDecimal` | 借用底層的精確 `BigDecimal` 金額。 |
| `currency` | `fn currency(&self) -> &Currency` | 借用附掛的 `Currency` 描述子。 |

### 述詞、符號操作與轉譯呈現 {#predicates-sign-operations-and-rendering}

這些操作永不失敗，並保留幣別與小數位數：

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | 當且僅當金額等於零時為 `true`。 |
| `is_negative` | `fn is_negative(&self) -> Bool` | 當且僅當金額嚴格小於零時為 `true`。 |
| `is_positive` | `fn is_positive(&self) -> Bool` | 當且僅當金額嚴格大於零時為 `true`。 |
| `abs` | `fn abs(&self) -> Money` | 回傳相同幣別的非負量值。 |
| `neg` | `fn neg(&self) -> Money` | 回傳相同幣別的相反數金額。 |
| `to_text` | `fn to_text(&self) -> Text` | 格式化為 `"<amount> <ISO_CODE>"`（例如 `"12.34 USD"`、`"100 JPY"`、`"1.235 BHD"`、`"-0.50 EUR"`），並保留尾隨小數零。 |

### 算術與公平拆分 {#arithmetic-and-fair-splitting}

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | 精確加總 `self + other`。若幣別不一致則以 `CurrencyMismatch` 或 `ScaleMismatch` 失敗。 |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | 精確相減 `self - other`。與 `add` 遵循相同的幣別一致性合約。 |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 乘以無因次 `BigDecimal` 純量，並使用 `mode` 捨入回 `currency.minor_units()`。 |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 除以無因次 `BigDecimal` 純量並捨入至 `currency.minor_units()`。除數為零時產生 `MoneyError.DivByZero`。 |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | 分割為 `n` 份，使其精確總和等於 `self`。非正數的 `n` 會產生 `MoneyError.InvalidSplit`。 |

### 比較 {#comparisons}

所有比較操作皆會驗證幣別一致性並回傳 `Result`，因此跨幣別比較絕不會被靜默排序：

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | 單一幣別內的三向比較（`Less`、`Equal`、`Greater`）。 |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | 等價檢查（`compare(other)? is Equal`）。 |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | 嚴格小於。 |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | 嚴格大於。 |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | 小於或等於。 |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | 大於或等於。 |

## 公平餘數拆分 {#fair-remainder-splitting}

`split(n)` 將金額轉換為其最小單位的有號整數計數 $M$，透過截斷除法計算商 $q = M / n$ 與餘數 $r = M \bmod n$，並將剩餘的 $|r|$ 個最小單位逐一分配給前 $|r|$ 個元素：

- 對於正數金額，前 $r$ 份獲得 $q + 1$ 個最小單位，其餘 $n - r$ 份獲得 $q$。
- 對於負數金額，前 $|r|$ 份獲得 $q - 1$ 個最小單位（離零更遠一個單位），其餘 $n - |r|$ 份獲得 $q$。

回傳的各份總和恆等於原始的 `Money` 值，絕無捨入漂移。

## 錯誤分類 {#error-taxonomy}

`MoneyError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：

| 變體 | 公開欄位 | 回傳時機 |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`、`right: Text` | `add`、`sub` 或任何比較收到具有不同 ISO 幣別代碼的運算元。 |
| `ScaleMismatch` | `expected: Int`、`actual: Int` | `from_amount` 收到小數位數不同於 `currency.minor_units()` 的 `BigDecimal`，或兩個運算元共用 ISO 代碼卻攜帶不同的自訂 `minor_units`。 |
| `DivByZero` | *（無）* | `div_scalar` 收到零 `divisor`。 |
| `InvalidSplit` | `reason: Text` | `split(n)` 收到 `n <= 0`。 |
| `Underlying` | `source: BigDecimalError` | 底層 `BigDecimal` 操作失敗（例如自訂幣別超出 `0..=1024` 時觸發 `BigDecimalError.ScaleOutOfRange`）。 |

:::note{title="MoneyError.Underlying 的等價比較"}
雖然 `BigDecimalError` 實作了 `PartialEq` 與 `Eq`，但 `MoneyError` 目前的 `PartialEq` 實作仍會將任意兩個 `MoneyError.Underlying` 變體視為相等，而不會檢查其包裝的 `source` 酬載。當您需要區分 `BigDecimalError` 的具體成因時，請直接對 `MoneyError.Underlying { source }` 進行模式比對（並使用 `==` 比較 `source` 值）。
:::

## 安全性、精確度與記憶體語意 {#safety-precision-and-memory-semantics}

- **無上限精確度：** `Money` 儲存由 `BigInt` 支撐的 `BigDecimal`，而非固定寬度的 64 位元整數。大額資金庫總和與高精確度純量乘積絕不會靜默捲繞或遺失有效數字。當需要將小額金額橋接至熱路徑固定寬度算術時，請檢視 `money.amount().try_to_decimal()`。
- **小數位數不變量：** 每個 `Money` 建構子與操作皆保證 `money.amount().scale() == money.currency().minor_units()`。`mul_scalar` 與 `div_scalar` 兩者皆要求明確傳入 `RoundingMode`（`HalfEven`、`HalfUp`、`HalfDown` 或 `Truncate`），使捨入原則在呼叫端點永遠清晰可見。
- **零複製檢視：** `amount()`、`currency()` 與 `Currency.code()` 回傳受 CBGR 檢查的借用（`&BigDecimal`、`&Currency`、`&Text`），不複製底層緩衝區。複製 `Currency` 僅會遞增其 `Text` 代碼的參考計數。

### 明確幣別轉換與錯誤處理 {#explicit-currency-conversion-and-error-handling}

由於 `add`、`sub` 與比較皆會拒絕不匹配的幣別，跨幣別轉換必須使用呼叫端提供的匯率明確執行：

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

## 常見陷阱與目前限制 {#pitfalls-and-current-limitations}

:::warning{title="跨幣別與自訂小數位數檢查"}
`Currency.eq`（與 `==`）僅比較 ISO 代碼，而 `Money` 操作則會**同時**驗證 ISO 代碼與 `minor_units()`。兩個自訂描述子如 `Currency.new("USD", 2)` 與 `Currency.new("USD", 4)` 作為 `Currency` 值比較時會相等，但將由此建立的 `Money` 值相加時會回傳 `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`。
:::

- **`Money` 上的協定實作：** `Money` 目前未實作 `Clone`、`PartialEq`、`Eq`、`Ord`、`Display` 或 `Debug`。請使用 `a.eq(&b)?`、`a.compare(&b)?` 與 `a.to_text()`，而非 `==`、`<` 或直接格式化插值。
- **無內建外匯轉換：** 跨幣別算術一律會被拒絕。若需轉換幣別，請乘以明確的 `BigDecimal` 匯率，並以目標幣別及其最小單位小數位數建構新的 `Money` 值。
- **無執行時期 ISO 4217 查找或地區格式化：** 目前僅提供 25 個預定義建構子與 `Currency.new`；`to_text()` 一律輸出 `"<amount> <ISO_CODE>"`，不帶幣別符號或地區千分位分組。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 僅根層級重新匯出。 |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — 預定義 ISO 4217 工廠函式、`Currency.new`、`Currency.eq` 與性質定律於直譯器下皆已通過。 |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — 涵蓋 `MoneyError` ADT；`Money` 算術涵蓋仍仰賴 `BigDecimal` 穩定化。 |

## 另請參閱 {#see-also}

- [十進位算術與精確轉換](./decimal.md) — `Decimal`、`BigInt`、`BigDecimal`、`Rational` 與 `RoundingMode`。
- [文字處理](./text.md) — `Text` 格式化與剖析原語。
