---
sidebar_position: 18
title: "Money — 通貨対応の金額型"
description: "通貨チェック付き算術、明示的な丸め、および端数保持分割を備えた、ISO 4217 Currency 記述子と BigDecimal ベースの Money 値。"
status: partial
status_detail: "core-tests/money/currency および core-tests/money/money は、ISO 4217 Currency 記述子、MoneyError ADT、ならびに BigDecimal ベースの Money コンストラクタ、通貨チェック付き算術、明示的な丸め、端数保持分割、比較、および ISO フォーマットに対するインタプリタカバレッジを備えています。ネイティブ AOT パリティには個別の検証が必要です。"
slug: "/ja/docs/stdlib/money"
locale: "ja"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — 通貨対応の金額値 {#core-money-currency-aware-monetary-values}

`core.money` は **Ring 5（`domain`）** において厳密で通貨タグ付きの金融算術を提供します。各 `Money` 値は任意精度の `BigDecimal` 金額と ISO 4217 `Currency` 記述子を対にし、十進スケールが常にその通貨の最小単位精度（たとえば `USD` では小数点以下 `2` 桁、`JPY` では `0` 桁、`BHD` では `3` 桁）と等しくなることを強制します。

型および定義済み通貨コンストラクタはモジュールルートから直接マウントするか（`mount core.money.{Money, MoneyError, Currency, usd, eur};`）、定義サブモジュール `core.money.currency` および `core.money.money` からマウントしてください。

## 通貨または数値 API の選択 {#choosing-a-monetary-or-numeric-api}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 通貨と最小単位スケールを強制する厳密な元帳金額、価格、請求書、および残高 | `Money`（`from_minor_units`、`from_amount`、`add`、`sub`） | `core.money.money`（`core.money` で再エクスポート） |
| ISO 4217 通貨メタデータおよび 0 桁／2 桁／3 桁小数対応の 25 個の定義済みファクトリ | `Currency`、`usd()`、`eur()`、`jpy()`、`bhd()` など | `core.money.currency`（`core.money` で再エクスポート） |
| 明示的な丸めを伴う税率・レート乗除および端数保持の割り勘分割 | `mul_scalar`、`div_scalar`、`split`、`RoundingMode` | `core.money` + `core.text.numeric` |
| 無次元のレート、パーセンテージ、ベーシスポイント、および任意精度の中間計算式 | `Decimal`、`BigDecimal`、`Rational`（[`core.text`](./text)） | `core.text.numeric` |
| 非金融の科学技術計算または幾何学的な浮動小数点演算 | `Float` / `Float32` | `core.base` / `core.math` |

## クイックスタート {#quick-start}

この例では請求書の小計を計算し、銀行丸め（`RoundingMode.HalfEven`）で 8.25% の消費税を適用し、1 セントも失ったり作り出したりすることなく最終合計を 3 人の支払者に分割します：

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

    // 108.25 USD = 10825 セント = 3 * 3608 + 余り 1 セント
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

## モジュール構成 {#module-layout}

| モジュール | エクスポート |
| --- | --- |
| `core.money` | `Currency`、25 個すべての定義済み ISO 4217 通貨ファクトリ、`Money`、および `MoneyError` のルート再エクスポート。 |
| `core.money.currency` | `Currency` 記述子型、固有メソッド、プロトコル実装、および 25 個の定義済み通貨ファクトリ。 |
| `core.money.money` | `Money` 値型、コンストラクタ、述語、算術演算、均等分割、比較、文字列化、および `MoneyError`。 |

## `Currency` {#currency}

`Currency` は通貨コードとその最小単位の十進精度をプライベートフィールドに格納します。`Text` が参照カウントされているため、クローンは低コストです。`Currency` は `Clone`、`Display`（`"USD"` のように ISO コードのみを描画）、`Debug`、`PartialEq`、および `Eq` を実装します。

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | カスタム通貨記述子を構築します。ISO コードの妥当性および最小単位精度は呼び出し側の責任です。 |
| `code` | `fn code(&self) -> &Text` | ISO 4217 通貨コードを借用します。 |
| `minor_units` | `fn minor_units(&self) -> Int` | 十進精度（1 最小単位あたりの小数桁数）を返します。 |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | 2 つの通貨を ISO コードのみで比較します（`PartialEq` / `==` に一致）。 |

### 定義済み ISO 4217 ファクトリ {#predefined-iso-4217-factories}

25 個すべての無引数ファクトリ関数は `Currency` 値を返し、`core.money` で再エクスポートされます：

| 最小単位桁数 | コンストラクタ |
| --- | --- |
| `0`（小数補助単位なし） | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2`（セント / 標準） | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3`（フィルス / ミリム） | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` は `BigDecimal` 金額と `Currency` をプライベートに保持し、すべてのコンストラクタおよび操作にわたって不変条件 `money.amount().scale() == money.currency().minor_units()` を保ちます。固定幅 64 ビット `Decimal` ではなく `BigDecimal` を使用することで、大きな元帳や高精度な中間積における暗黙のオーバーフローを防ぎます。

### コンストラクタとアクセサ {#constructors-and-accessors}

| メソッド | シグネチャ | 動作 |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | 既存の `BigDecimal` をラップします。スケールの不一致は `MoneyError.ScaleMismatch { expected, actual }` で拒否します。 |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | 最小単位の符号付き整数カウントから厳密な金額を構築します。`BigDecimal` の `0..=1024` 範囲外のスケールは `MoneyError.Underlying` で拒否します。 |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | `currency.minor_units()` スケールでゼロ金額を構築します。 |
| `amount` | `fn amount(&self) -> &BigDecimal` | 基礎となる厳密な `BigDecimal` 金額を借用します。 |
| `currency` | `fn currency(&self) -> &Currency` | 付与された `Currency` 記述子を借用します。 |

### 述語、符号操作、および文字列化 {#predicates-sign-operations-and-rendering}

これらの操作は失敗せず、通貨とスケールを保持します：

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | 金額がゼロに等しい場合に限り `true`。 |
| `is_negative` | `fn is_negative(&self) -> Bool` | 金額が厳密にゼロより小さい場合に限り `true`。 |
| `is_positive` | `fn is_positive(&self) -> Bool` | 金額が厳密にゼロより大きい場合に限り `true`。 |
| `abs` | `fn abs(&self) -> Money` | 同じ通貨で非負の絶対値を返します。 |
| `neg` | `fn neg(&self) -> Money` | 同じ通貨で符号反転した金額を返します。 |
| `to_text` | `fn to_text(&self) -> Text` | 末尾の小数ゼロを保持したまま `"<amount> <ISO_CODE>"`（例：`"12.34 USD"`、`"100 JPY"`、`"1.235 BHD"`、`"-0.50 EUR"`）として整形します。 |

### 算術演算と均等分割 {#arithmetic-and-fair-splitting}

| メソッド | シグネチャ | 動作 |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | 厳密な和 `self + other`。通貨が一致しない場合は `CurrencyMismatch` または `ScaleMismatch` で失敗します。 |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | 厳密な差 `self - other`。`add` と同じ通貨一致契約を持ちます。 |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 無次元の `BigDecimal` スカラーを乗算し、`mode` を用いて `currency.minor_units()` に丸めます。 |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | 無次元の `BigDecimal` スカラーで除算し、`currency.minor_units()` に丸めます。除数がゼロの場合は `MoneyError.DivByZero` を返します。 |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | 厳密な合計が `self` に等しくなる `n` 個のシェアに分割します。非正の `n` は `MoneyError.InvalidSplit` を返します。 |

### 比較 {#comparisons}

すべての比較操作は通貨の一致を検証し、異なる通貨間での暗黙の順序付けが決して起きないよう `Result` を返します：

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | 単一通貨内での 3 方向比較（`Less`、`Equal`、`Greater`）。 |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | 等価性チェック（`compare(other)? is Equal`）。 |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | 狭義小なり。 |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | 狭義大なり。 |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | 以下。 |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | 以上。 |

## 端数保持による均等分割 {#fair-remainder-splitting}

`split(n)` は金額を最小単位の符号付き整数カウント $M$ へ変換し、ゼロ方向への切り捨て除算により商 $q = M / n$ と剰余 $r = M \bmod n$ を計算して、残った $|r|$ 最小単位を先頭 $|r|$ 個の要素へ 1 単位ずつ配分します：

- 正の金額では、最初の $r$ 個のシェアが $q + 1$ 最小単位を受け取り、残りの $n - r$ 個のシェアが $q$ を受け取ります。
- 負の金額では、最初の $|r|$ 個のシェアが $q - 1$ 最小単位（ゼロから 1 単位だけ遠い値）を受け取り、残りの $n - |r|$ 個のシェアが $q$ を受け取ります。

返されるシェアの合計は、丸め誤差なしに常に元の `Money` 値と厳密に等しくなります。

## エラー分類 {#error-taxonomy}

`MoneyError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します：

| バリアント | 公開フィールド | 返却条件 |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`、`sub`、またはいずれかの比較が異なる ISO 通貨コードのオペランドを受け取ったとき。 |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` が `currency.minor_units()` と異なるスケールの `BigDecimal` を受け取ったとき、または 2 つのオペランドが同じ ISO コードを持ちながら異なるカスタム `minor_units` を持つとき。 |
| `DivByZero` | *（なし）* | `div_scalar` がゼロの `divisor` を受け取ったとき。 |
| `InvalidSplit` | `reason: Text` | `split(n)` が `n <= 0` を受け取ったとき。 |
| `Underlying` | `source: BigDecimalError` | 基礎となる `BigDecimal` 操作が失敗したとき（例：`0..=1024` 範囲外のカスタム通貨に対する `BigDecimalError.ScaleOutOfRange`）。 |

:::note{title="MoneyError.Underlying 上の等価性"}
`BigDecimalError` は `PartialEq` および `Eq` を実装していますが、`MoneyError` の `PartialEq` 実装は現在、ラップされた `source` ペイロードを検査することなく任意の 2 つの `MoneyError.Underlying` バリアントを等しいものとして比較します。`BigDecimalError` の原因を区別する必要がある場合は、`MoneyError.Underlying { source }` に直接マッチしてください（そして `source` の値を `==` で比較してください）。
:::

## 安全性、精度、およびメモリセマンティクス {#safety-precision-and-memory-semantics}

- **無制限精度：** `Money` は固定幅 64 ビット整数ではなく `BigInt` に裏打ちされた `BigDecimal` を格納します。大規模な財務合計や高精度なスカラー積が暗黙にラップアラウンドしたり有効数字を失ったりすることはありません。小さな金額をホットパスの固定幅算術へ橋渡しする場合は、`money.amount().try_to_decimal()` を確認してください。
- **スケール不変条件：** すべての `Money` コンストラクタおよび操作は `money.amount().scale() == money.currency().minor_units()` を保証します。`mul_scalar` と `div_scalar` はどちらも明示的な `RoundingMode`（`HalfEven`、`HalfUp`、`HalfDown`、または `Truncate`）を要求するため、丸めポリシーは常に呼び出し箇所で明示されます。
- **ゼロコピー検査：** `amount()`、`currency()`、および `Currency.code()` は、基礎となるバッファをクローンすることなく CBGR チェック付き借用（`&BigDecimal`、`&Currency`、`&Text`）を返します。`Currency` のクローンは、その `Text` コード上の参照カウントをインクリメントするだけです。

### 明示的な通貨換算とエラー処理 {#explicit-currency-conversion-and-error-handling}

`add`、`sub`、および比較は不一致の通貨を拒否するため、異なる通貨間の換算は呼び出し側が提供する為替レートを用いて明示的に実行します：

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

## 落とし穴と現在の制限事項 {#pitfalls-and-current-limitations}

:::warning{title="クロス通貨およびカスタムスケールチェック"}
`Currency.eq`（および `==`）は ISO コードのみを比較するのに対し、`Money` 操作は ISO コードと `minor_units()` の**両方**を検証します。たとえば `Currency.new("USD", 2)` と `Currency.new("USD", 4)` という 2 つのカスタム記述子は `Currency` 値としては等しいと判定されますが、それらから構築された `Money` 値を加算すると `MoneyError.ScaleMismatch { expected: 2, actual: 4 }` を返します。
:::

- **`Money` 上のプロトコル実装：** `Money` は現在 `Clone`、`PartialEq`、`Eq`、`Ord`、`Display`、および `Debug` を実装していません。`==`、`<`、または直接のフォーマット補間の代わりに、`a.eq(&b)?`、`a.compare(&b)?`、および `a.to_text()` を使用してください。
- **組み込み FX 換算なし：** 異なる通貨間の算術演算は常に拒否されます。通貨を換算するには、明示的な `BigDecimal` 為替レートを乗算し、対象通貨とその最小単位スケールで新しい `Money` 値を構築してください。
- **実行時 ISO 4217 検索およびロケールフォーマットなし：** 25 個の定義済みコンストラクタと `Currency.new` のみが存在し、`to_text()` は通貨記号やロケールごとの桁区切りなしで常に `"<amount> <ISO_CODE>"` を出力します。

## ステータス {#status}

| ファイル | ステータス | 注記 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | ルートの再エクスポートのみ。 |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — 定義済み ISO 4217 ファクトリ、`Currency.new`、`Currency.eq`、およびプロパティ則がインタプリタ下でパスします。 |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — `MoneyError` ADT をカバー。`Money` 算術カバレッジは `BigDecimal` の安定化に依存します。 |

## 関連項目 {#see-also}

- [十進演算と厳密な変換](/ja/docs/stdlib/decimal) — `Decimal`、`BigInt`、`BigDecimal`、`Rational`、および `RoundingMode`。
- [テキスト処理](/ja/docs/stdlib/text) — `Text` のフォーマットおよびパースプリミティブ。
