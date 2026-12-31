---
sidebar_position: 17
title: "core.text.numeric — Decimal、BigInt、BigDecimal、Rational、Modular"
description: "標準ライブラリの厳密数値演算：固定精度の Decimal、任意精度の BigInt と BigDecimal、既約分数の Rational、および合同算術・数論プリミティブ。"
status: partial
status_detail: "インタプリタ適合性テストは 5 つのサブモジュールすべてをカバーしており、bigint、rational、および modular は stable、decimal と bigdecimal は partial（bigdecimal はインタプリタおよびネイティブのリグレッションカバレッジあり）です。"
slug: "/ja/docs/stdlib/decimal"
locale: "ja"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — 厳密数値演算 {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` は、IEEE 754 二進浮動小数点数（`Float`）では表現誤差が生じるワークロード向けの、Verum の Ring 2（`core/rings.toml` における `data`）厳密数値ファミリーです。5 つのサブモジュールすべてがコンパイラ組み込み関数や AST 拡張を使わない純粋な Verum で実装されており、主要な項目は `core.text.numeric` から再エクスポートされています。

- **`Decimal`** (`core.text.numeric.decimal`) — 固定精度 64 ビット仮数の十進数（$\text{coefficient} \times 10^{-\text{scale}}$、$0 \le \text{scale} \le 18$）。ヒープ割り当てなし。
- **`BigInt`** (`core.text.numeric.bigint`) — リトルエンディアン基数 $10^9$ 格納、Knuth アルゴリズム D による除算、および符号なしバイト列シリアライズを備えた任意精度符号付き整数。
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — `BigInt` 仮数に裏打ちされた任意精度十進数（$0 \le \text{scale} \le 1024$）。PostgreSQL `NUMERIC`、MySQL `DECIMAL`、および `core.money.Money` で使用されます。
- **`Rational`** (`core.text.numeric.rational`) — 除算で精度を一切失わない、`BigInt` 上の厳密な既約分数 `numerator / denominator`（$1/3 + 1/3 + 1/3 = 1$）。
- **`modular`** (`core.text.numeric.modular`) — `BigInt` 上の数論プリミティブ：`gcd`、`lcm`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`（Tonelli-Shanks）、Miller-Rabin 素数判定 `is_probable_prime`、および中国剰余定理（`crt`、`crt2`）。

## 適切な数値型の選択 {#choosing-the-right-numeric-type}

| ワークロード | 推奨される型 | 理由 |
|---|---|---|
| 約 18 桁以内の高速で厳密な十進数 | `core.text.numeric.Decimal` | オーバーフロー検査と明示的な `RoundingMode` を備えた、ゼロ割り当ての 64 ビット `Int` 仮数 |
| 任意精度整数、大規模カウンタ、数論 | `core.text.numeric.BigInt` | `div_rem` とバイト列変換を備えた、基数 $10^9$ チャンクによる無制限の符号付き整数 |
| 高精度十進数、連鎖的な金融乗数、PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | スケール上限 `1024` までの無制限 `BigInt` 仮数；中間仮数オーバーフローが発生しない |
| 無損失除算、厳密な照合比率 | `core.text.numeric.Rational` | 正規の既約 `BigInt` 分数；`to_bigdecimal` で表示時まで丸めを遅延可能 |
| 通貨対応の金額 | [`core.money.Money`](/ja/docs/stdlib/money) | `BigDecimal` と ISO 4217 `Currency` を対にし、最小単位スケールを強制して通貨不一致を拒否 |
| 合同算術、素数判定、CRT、平方剰余根 | `core.text.numeric.modular` | `gcd`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`、`crt`、Miller-Rabin の純粋 `BigInt` 実装 |
| 符号なし多倍長 RSA / 公開鍵バイトリム | `core.math.big_uint.BigUint` | RFC 8017 バイトレイアウトおよびべき乗剰余に最適化された基数 $2^{32}$ 符号なしリム |
| 科学技術計算ループ、ML テンソル、統計 | `Float` | 二進丸めが許容される場合のハードウェア IEEE 754 `f64` スループット |
| タイムスタンプ、バイトオフセット、厳密カウンタ | `Int` | 丸めもヒープ割り当てもない厳密な 64 ビット整数 |

## クイックスタート {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // 銀行丸めを備えた固定精度 Decimal
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // 無損失 Rational 算術
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // 任意精度 BigDecimal -> 厳密 Rational -> 丸め済み BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // BigInt 上の合同算術
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## 固定精度十進数 (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` は厳密な 10 進数値 $\text{coefficient} \times 10^{-\text{scale}}$ を 2 つの 64 ビット整数で格納します。すべての演算でオーバーフローおよびスケール範囲が検査され、`Result<Decimal, DecimalError>` を返します。

### 型と定数 {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // 符号付き 64 ビット整数; 符号を保持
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
    | HalfEven    // 銀行丸め（IEEE 754 デフォルト; +0.5 バイアスを排除）
    | HalfUp      // 0 から遠ざかる方向への四捨五入
    | HalfDown    // 0 に近づく方向への丸め
    | Truncate;   // 0 方向への無条件切り捨て
```

- `Decimal` は `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています（`Display` は `to_text()` を出力し、`Debug` は `Decimal(<value>)` を出力し、等価性／順序比較は `compare` 経由で数値的に比較します）。
- `RoundingMode` は `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。
- `DecimalError` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### コンストラクタ、要素アクセサ、および述語 {#constructors-components-and-predicates}

| メソッド | シグネチャ | 注記 |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | 正規の `(0, 0)` および `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | 失敗しない `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | `scale < 0` または `scale > 18` を `ScaleOutOfRange` で拒否 |
| `coefficient` / `scale` | `fn(&self) -> Int` | 厳密な符号付き仮数および小数部桁数（保持された末尾ゼロを含む。例：`-12.340` → `-12340` および `3`） |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | 符号分類 |
| `abs` / `neg` | `fn(&self) -> Decimal` | 絶対値および符号反転（スケールを保持） |

### 算術演算と丸め {#arithmetic-and-rounding}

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

- `add` と `sub` は 19 エントリの `10^k` ルックアップテーブルを用いて小さい方のスケールのオペランドを揃え、検査付き 64 ビット算術を実行します。桁揃えまたは加算が符号付き 64 ビット範囲を超えると `DecimalError.Overflow` を返します。
- `mul` はスケールを加算し（`scale > 18` を `ScaleOutOfRange` で拒否）、符号付き 64 ビット乗算オーバーフローを検査します（`{0, 1}` 以外の `k` に対する `Int64.MIN * k` を拒否）。
- `div` はオペランドのスケールを揃え、余りの有無を示すスティッキービット付きで `precision + 1` 桁を筆算抽出し、`mode` に従って丸めます。除算は符号を正しく扱います（`precision = 1` での `(-7) / 2` は `-3.5`）。
- `div_round` はデフォルトで `RoundingMode.HalfEven` を使用し、`div_trunc` は `RoundingMode.Truncate` で `scale = 0` の整数商を計算します。

`precision = 0` における典型的な `5 / 2 = 2.5` の境界値（half-tie）は次のようになります：

| モード | 結果 | タイブレーク規則 |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | 厳密な中央値を末尾が偶数になる方向へ丸める（`2.5 -> 2`, `3.5 -> 4`） |
| `RoundingMode.HalfUp` | `3` | 中央値を 0 から遠ざかる方向へ丸める |
| `RoundingMode.HalfDown` | `2` | 中央値を 0 に近づく方向へ丸める（スティッキービットが立っているときのみ切り上げ） |
| `RoundingMode.Truncate` | `2` | 丸め桁を無条件に破棄する |

### 比較、パース、および文字列化 {#comparison-parsing-and-rendering}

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

- `compare` は符号が異なる場合の高速パスを取り、符号が一致する場合はスケールを揃えて比較し、スケール揃え自体がオーバーフローする場合はテキスト比較にフォールバックします。
- `parse_decimal` は前後の任意の ASCII 空白文字（`' '`、`'\t'`、`'\n'`、`'\r'`）、任意の `+` または `-`、整数部桁列、および小数部桁列を伴う任意の `.` を受理します。負の境界へ向かって累積することで `Int64.MIN` を受け入れ、末尾の小数ゼロを保持し（`"1.50"` → `coefficient: 150, scale: 2`）、指数表記（`e`/`E`）を `ParseInvalidShape` で拒否します。
- `to_text` はすべての有効な `Decimal` をラウンドトリップします：`parse_decimal(&d.to_text()) == Result.Ok(d)`。

---

## 任意精度整数 (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` は任意の大きさの符号付き整数を、符号フラグと基数 $10^9$ チャンクのリトルエンディアン `List<Int>`（`BIGINT_BASE = 1_000_000_000`、`BIGINT_DIGITS_PER_CHUNK = 9`）として表現します。すべての公開エントリポイントにわたって正規不変条件が保たれます。すなわち、先行ゼロチャンクは存在せず、各チャンクは `[0, 999_999_999]` の範囲にあり、ゼロは `sign = false`、`digits = []` として表現されます。

### 型とエラーサーフェス {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // 負のときに限り true; ゼロは常に sign = false
    public digits: List<Int>,  // リトルエンディアンの基数 10^9 チャンク
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` は `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています（`Display` は `to_text()` を出力し、`Debug` は `BigInt(<value>)` を出力し、等価性／順序比較は `compare` に委譲します）。
- `BigIntError` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### API サマリー {#api-summary}

| カテゴリ | シグネチャ | 注記 |
|---|---|---|
| コンストラクタ | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` は前後の ASCII 空白と任意の `+`/`-` を許可し、小数点と指数を拒否 |
| 述語と単項演算 | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` は最下位チャンクのみを検査（`10^9` は偶数のため） |
| 算術演算 | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | 筆算 $O(N \cdot M)$ 乗算；単一チャンク高速パスまたは複数チャンク除算用の Knuth アルゴリズム D。`div_rem` はゼロ方向切り捨て符号規約を使用（`rem` は `self` の符号を取る） |
| 比較 | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | 符号高速パスの後、チャンク数と絶対値を比較 |
| スカラーおよびテキスト変換 | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` は値が符号付き 64 ビット `Int`（`Int64.MIN` を含む）に収まる場合に限り `Maybe.Some(n)` を返す |
| 符号なしバイト列相互運用 | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | 絶対値上で動作（符号は無視）；`0` は空リストにエンコード；パディング付きエンコーダは `byte_length() > length` の場合空リストを返す |

### 例 {#example}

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

## 任意精度十進数 (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` は `BigInt` 仮数と最大 `MAX_SCALE_BIG = 1024` までの整数スケールを組み合わせます。64 ビット仮数の上限がない点を除き、`Decimal` と厳密に同じセマンティクスおよび `RoundingMode` を共有しており、連鎖的な金融計算やデータベース計算における中間仮数オーバーフローを排除します。

### 型と定数 {#types-and-constants-1}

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

`BigInt` 仮数は無制限であるため、`BigDecimalError` には `Overflow` バリアントが存在しません。`mul` と `div` は、結果のスケールが `MAX_SCALE_BIG` を超えた場合にのみ `ScaleOutOfRange` を返します。

- `BigDecimal` は `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています（`Display` は `to_text()` を出力し、`Debug` は `BigDecimal(<value>)` を出力し、等価性／順序比較は `compare` 経由で異なるスケール間も数値的に比較します）。
- `BigDecimalError` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### API サマリー {#api-summary-1}

| カテゴリ | シグネチャ | 注記 |
|---|---|---|
| コンストラクタ | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` は仮数とスケールの両方を無損失で保持 |
| 要素アクセサと述語 | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | 狭小化せず厳密な `&BigInt` 仮数を借用 |
| 算術演算 | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | すべて `Result<BigDecimal, BigDecimalError>` を返す；`div` は保持桁がゼロでも厳密商の符号を処理 |
| 比較と変換 | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` は `coefficient` が `Int` に収まり `scale` が `0..=18` の場合に限り `Maybe.Some` を返す（スケール `19` のゼロに対しては `Maybe.None` を返す） |

---

## 厳密有理数 (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` は `BigInt` 上の正規既約分数 `numerator / denominator` として厳密な有理数を表現します：

- 常に `denominator > 0`（符号は `numerator` が保持）。
- すべての演算後に `gcd(|numerator|, denominator) == 1`。
- ゼロの正規表現は `0 / 1`。

### 型とエラーサーフェス {#types-and-error-surface-1}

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

- `Rational` は `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています（`Display` は `to_text()` を出力し、`Debug` は `Rational(<value>)` を出力し、等価性／順序比較は `compare` に委譲します）。
- `RationalError` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### API サマリー {#api-summary-2}

| カテゴリ | シグネチャ | 注記 |
|---|---|---|
| コンストラクタ | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` はスラッシュ形式（`"3/4"`, `"-22/7"`）、整数形式（`"-7"`）、または小数形式（`"-12.340"` → `-617/50`）を受理；`"x/0"` を `DenominatorIsZero` で拒否 |
| 述語と単項演算 | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` は `0` に対して `DenominatorIsZero` でエラー |
| 厳密算術演算 | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | 4 演算すべてが厳密であり、ユークリッドの互除法 GCD により自動約分 |
| 比較、文字列化、丸め | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` は `denominator == 1` のとき `"num"`、それ以外は `"num/den"` を出力；`to_bigdecimal` は境界で有限スケールへ丸める |

### 型間の厳密な変換 {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`：`BigDecimal.from_decimal(&d)` は仮数とスケールを厳密に保持します。
- `BigDecimal` → `Decimal`：`bd.try_to_decimal()` は仮数が `Int` に収まり、かつ `scale` が `0..=18` の場合に限り成功します。
- `Decimal` / `BigDecimal` → `Rational`：`Rational.from_decimal(&d)` と `Rational.from_bigdecimal(&bd)` は既約分数を厳密に構築します（たとえば、`-12.340` は `-617/50` になります）。
- `Rational` → `BigDecimal`：`r.to_bigdecimal(precision, mode)` は厳密な分数を指定された十進スケールへ丸めます。

---

## 合同算術と数論 (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` は、`[0, m)` への数学的ユークリッド剰余（非負剰余）を用いた `BigInt` 上の数論アルゴリズムを提供します。

### エラー分類 {#error-taxonomy}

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

`ModularError` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### 関数 {#functions}

| 関数 | シグネチャ | セマンティクスとエラー条件 |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非負のユークリッド最大公約数；`gcd(0, b) == \|b\|`、`gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | 非負の最小公倍数 `\|a * b\| / gcd(a, b)`；どちらかのオペランドが `0` の場合は `0` を返す |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | `a * s + b * t == g` となる `(g, s, t)` を返す反復拡張ユークリッド互除法 |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | バイナリ法 $base^{exp} \bmod m$；`m == 1` は `0`、`exp == 0` は `1`（`m > 1` のとき）；`m == 0`（`ZeroModulus`）と `exp < 0`（`NegativeExponent`）を拒否 |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | `ext_gcd` により $a \cdot x \equiv 1 \pmod m$ を満たす一意な $x \in [0, m)$ を求める；`m == 0`（`ZeroModulus`）または $\gcd(a, m) \ne 1$（`NoInverse`）を拒否 |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Tonelli-Shanks 法による平方剰余根（奇素数 `p` に対する $x^2 \equiv a \pmod p$）。$p \equiv 3 \pmod 4$ には閉形式の高速パスを使用。$p < 3$ または偶数の `p`（`NotPrime`）およびオイラーの規準による平方非剰余（`NotQuadraticResidue`）を拒否。呼び出し側は `p` が素数であることを保証する必要がある |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | 呼び出し側指定の証人リスト上の決定的 Miller-Rabin 素数判定（`[2, n - 2]` 範囲外の証人はスキップ）。`{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` を用いると $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ に対して決定的 |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | 一意な $x \in [0, \prod m_i)$ を返す構成的中国剰余定理；長さ不一致（`LengthMismatch`）、空リスト（`EmptyInput`）、ゼロ法（`ZeroModulus`）、または互いに素でない法（`NotCoprime`）を拒否 |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | 2 つの法に対する `crt` の簡易ラッパー |

### 例：CRT、Tonelli-Shanks、および Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // 拡張ユークリッド恒等式: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // 中国剰余定理: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // 平方剰余根: r^2 ≡ 10 (mod 13) => r = 6 または 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // 決定的 Miller-Rabin 判定
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## 標準プロトコル実装 {#standard-protocol-implementations}

`core.text.numeric` 内のすべての数値型およびエラー型は、標準的なフォーマット、クローン、および等価性プロトコルを実装しています（順序付き数値型のすべてで `Ord`、スタック割り当て型では `Copy` も実装）：

| 型 | 実装されているプロトコル | 注記 |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` は `compare` 経由で異なるスケール間も数値的に比較；`Display` は `to_text()`、`Debug` は `Decimal(<value>)` を出力 |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` と `Debug` はバリアント名（`HalfEven`、`HalfUp`、`HalfDown`、`Truncate`）を出力 |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | ヒープバックの `List<Int>`（`Copy` ではない）；`Display` は `to_text()`、`Debug` は `BigInt(<value>)` を出力 |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` バック（`Copy` ではない）；`PartialEq`/`Eq`/`Ord` は `compare` 経由で異なるスケール間も数値的に比較 |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` バック（`Copy` ではない）；`Display` は `to_text()`、`Debug` は `Rational(<value>)` を出力 |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | バリアントとフィールドにわたる構造的等価性 |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | バリアントとフィールドにわたる構造的等価性 |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | バリアントとフィールドにわたる構造的等価性 |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | バリアントとフィールドにわたる構造的等価性 |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | バリアントとフィールドにわたる構造的等価性 |

---

## PostgreSQL `NUMERIC` との統合 {#integration-with-postgresql-numeric}

`core.database.postgres.wire.codec` にある PostgreSQL バイナリワイヤコーデックは、`Decimal` と任意精度 `BigDecimal` の両方を PostgreSQL の基数 10000 `NUMERIC` ワイヤフォーマットへ直接橋渡しします：

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// ゼロ割り当て整数高速パス:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// 固定精度 Decimal エンコーダ（共通の基数 10000 エンコーダへ BigDecimal 経由で委譲）:
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// 任意精度 BigDecimal エンコーダ（PostgreSQL NUMERIC の全範囲に対応）:
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// 簡易テキストエンコーダ（parse_bigdecimal 経由でパースし、18 桁制限を解除）:
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// BigDecimal へのバイナリワイヤデコーダ（PostgreSQL NaN および ±Infinity を拒否）:
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## 現在の境界 {#v0-boundaries-and-v1-follow-ups}

| サーフェス | 現在の動作 | 注記 |
|---|---|---|
| `Decimal` の精度とスケール | 64 ビット `Int` 仮数（有効桁数約 18 桁）、スケール `0..=18` | 64 ビット範囲またはスケール `18` を超える値には `BigDecimal` を使用 |
| `BigDecimal` の精度とスケール | 無制限 `BigInt` 仮数、スケール `0..=1024`（`MAX_SCALE_BIG`） | 乗算連鎖での際限ないメモリ増加を防ぐためスケールに上限を設定 |
| `Decimal` / `BigDecimal` 混在演算 | 明示的な変換が必要 | `BigDecimal.from_decimal(&d)` または `bd.try_to_decimal()` で変換 |
| 除算と丸め | `div(&other, precision, mode)`、`div_round`（`HalfEven`）、および `div_trunc` でサポート | `Decimal` と `BigDecimal` の両方で利用可能；`Rational.div` は厳密 |
| 指数表記のパース | `parse_decimal` / `parse_bigdecimal` では未サポート | 標準の十進表記（例：`"1.5e3"` ではなく `"1500"`）を指定 |
| 平方根および超越関数 | `Decimal` / `BigDecimal` では未サポート | 奇素数上の平方剰余根（`mod_sqrt`）は `BigInt` でサポート |
| `BigInt` 乗算とバイト列相互運用 | 筆算 $O(N \cdot M)$ 乗算；$O(N^2)$ の基数 $10^9$ ↔ 基数 256 変換 | 大きな符号なし基数 $2^{32}$ 暗号リムには `core.math.big_uint.BigUint` を使用 |
| `mod_sqrt` と `is_probable_prime` | `mod_sqrt` は奇素数 `p` を前提とする（非剰余探索上限 `10_000`、ループ反復上限 `1_024`）；`is_probable_prime` は明示的な証人を取る | 素数性が保証されていない場合は `is_probable_prime` で `p` を検証 |

## 適合性ステータス {#conformance-status}

| サブモジュール | ステータス | 適合性スイート |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## 関連項目 {#see-also}

- **[Stdlib → money](/ja/docs/stdlib/money)** — `BigDecimal` 上に構築された通貨対応 `Money`。
- **[Stdlib → PostgreSQL](/ja/docs/stdlib/database-postgres)** — `Decimal` と `BigDecimal` を使用するバイナリ `NUMERIC` ワイヤコーデック。
- **[Stdlib → text](/ja/docs/stdlib/text)** — `Text` のフォーマットおよびパースユーティリティ。
- **[Stdlib → math](/ja/docs/stdlib/math)** — 浮動小数点数学および `core.math.big_uint.BigUint`。
