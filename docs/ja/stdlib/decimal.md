---
sidebar_position: 17
title: "core.text.numeric.decimal — 固定精度十進演算"
description: "金額・金融計算・無損失数値ワークロード向けの基盤的な固定精度 Decimal 型。銀行丸め（偶数丸め）セマンティクスを備えたパース・文字列化・加減乗除・比較を提供します。"
status: undocumented
slug: "/ja/docs/stdlib/decimal"
locale: "ja"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` は、二進浮動小数点数（`Float = f64`）が適さない用途、すなわち金額、金融計算、科学計測機器の読み取り値、および PostgreSQL の `NUMERIC` パラメータバインディングなどのための標準ライブラリ基盤型です。値は次のように厳密に表現されます。

```text
value = coefficient × 10^(-scale)
```

この実装は**純粋な標準ライブラリ**であり、新しい AST ノードも新しいコンパイラ組込み関数も導入しません。すべての演算でオーバーフローが検査され、結果を表現で保持できない場合は明確な `DecimalError` バリアントが返されます。

## Decimal を使うべき場面 {#when-to-use-decimal}

| ワークロード | 使用する型 | 理由 |
|---|---|---|
| 通貨・金額（USD、EUR、JPY、…） | `Decimal` | 浮動小数点数の丸め誤差は大規模計算で実際の金銭的損失を生みます。 |
| PG `NUMERIC` パラメータバインディング | `Decimal` | バイナリエンコードが `encode_numeric_from_decimal` 経由で連携するようになりました。 |
| 既知のスケールを持つ科学計測値 | `Decimal` | 計測器の分解能を厳密に保持します。 |
| 統計処理、高速ループ、ML | `Float` | `Decimal` は演算ごとのコストが高いため、正確性が求められる場面でのみ使用してください。 |
| サブナノ秒タイムスタンプ | `Int` ns | 時刻は丸めるべきではありません。 |

## 型のインターフェース {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // 符号付き i64; 値の符号は coefficient の符号に従う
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
      HalfEven    // 銀行丸め（IEEE 754 の既定値; +0.5 バイアスを排除）
    | HalfUp      // 0 から遠ざかる方向に四捨五入
    | HalfDown    // 0 に近づく方向に四捨五入
    | Truncate;   // 0 方向へ無条件に切り捨て
```

`MAX_SCALE = 18` は、少なくとも 1 桁の有効数字を持ちつつ `i64` の仮数（coefficient）に収まる最大のスケールです。これを超える値を構築しようとすると `ScaleOutOfRange { scale }` が発生します。

## コンストラクタ {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` と `one` は正規形であり、それぞれ `(coefficient: 0, scale: 0)` および `(coefficient: 1, scale: 0)` となります。`from_int` は失敗しません。`from_parts` は `scale ∉ [0, 18]` を拒否します。

## 正確な成分と変換 {#exact-components-and-conversions}

`coefficient()` は符号付き整数を返し、`scale()` は末尾のゼロを含む小数点以下の桁数を返します。たとえば、`-12.340` の成分は `-12340` と `3` です。どちらのメソッドも対象の小数を借用します。固定精度の `Decimal` は `Int` の仮数を返し、`BigDecimal` は共有参照 `&BigInt` を返します。

`BigDecimal.from_decimal(&value)` は両方の成分を保持します。逆方向の `try_to_decimal()` は、仮数が `Int` に収まり、かつスケールが `0..=18` の範囲内にある場合に `Maybe.Some` を返します。仮数またはスケールがこれを超える場合（スケール 19 のゼロを含みます）は `Maybe.None` を返します。`Rational.from_decimal` および `Rational.from_bigdecimal` は約分済みの分数を厳密に構築します。たとえば、`-12.340` は `-617/50` になります。

## 述語 {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## 算術演算 {#arithmetic}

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

`add` / `sub` は 19 エントリの `POW10` テーブルを用いてスケールを揃えた後、`checked_add` / `checked_sub` で仮数を加算または減算します。`mul` は仮数の積を中間値 `i128` で計算してから再びナローイングします。

`div` は `i64` 仮数に対して筆算の除算を実行し、`precision + 1` ステップの筆算を反復して（+1 は丸め判定桁用です）、ループ後の剰余からスティッキービットを追跡し、`(round_digit, sticky)` の組に対して丸めポリシーを適用します。除算は**符号を考慮**します。たとえば `(-7) / 2` の `HalfEven` は `-3.5` となります。

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### 丸めモードのセマンティクス {#rounding-mode-semantics}

ちょうど中間の値 `5/2 = 2.5` に対する振る舞いは次のとおりです。

| モード | 結果 | 備考 |
|---|---|---|
| `HalfEven` | `2` | 最下位の表現可能桁が偶数になるように丸めます（2 は偶数、3 は奇数 → 2） |
| `HalfUp` | `3` | 中間値を 0 から遠ざかる方向に丸めます |
| `HalfDown` | `2` | 中間値を 0 に近づく方向に丸めます |
| `Truncate` | `2` | 丸め判定桁を切り捨てます |

`div_round` の既定値には `HalfEven` が採用されています。これは、単純な `HalfUp` が多数の演算を通じて生み出す +0.5 の系統的バイアスを排除するためです。

## 比較 {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` は符号による高速パスを備えており、符号が異なる場合は仮数に触れずに順序を決定します。同符号の値はスケールを揃えて仮数を直接比較します。スケール合わせ自体がオーバーフローする特殊なケースでは、レンダリングしたテキストを比較する方式にフォールバックします（低速ですが常に正確です）。

## パースとレンダリング {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` は次の正規の十進数文法を受け付けます。

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

V0 では指数表記（科学技術表記）に対応していません。指数表記のパースは V1 での拡張予定です。小数部の末尾のゼロは**保持**されます。たとえば `parse_decimal("1.50")` は `(coefficient: 150, scale: 2)` を生成し、`to_text` は `"1.50"` を出力します。

`to_text` は正規テキスト形式に対してバイト単位で厳密です。任意の整形された `Decimal d` に対して、往復特性 `parse_decimal(d.to_text()) = Ok(d)` が成り立ちます。

## PostgreSQL `NUMERIC` との統合 {#integration-with-postgresql-numeric}

`core.db.postgres.codec` にある PG ワイヤコーデックは、どちらも `Decimal` を介して連携するエンコーダを公開しています。

```verum
// 整数高速パス（Decimal の割り当てなし、V0）
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Decimal ベースのエンコーダ（V1; 非整数値向け）
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// 利便性ラッパー: Text → Decimal → エンコード
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

V1 以前は、非整数の `NUMERIC` パラメータバインディングは `FmtText` モードにフォールバックしていました。V1 以降は、すべての `NUMERIC` バインディングが PG 側の精度を完全に保ったままバイナリパスを通ります。

## V0 の境界と V1 での拡張予定 {#v0-boundaries-and-v1-follow-ups}

| 機能領域 | V0 | V1 計画 |
|---|---|---|
| 仮数精度 | `Int`（i64、約 18 桁の有効数字） | `BigInt` 仮数 |
| スケール範囲 | `[0, 18]` | `BigInt` とあわせて追跡 |
| 指数表記のパース | **対象外** | `1.5e3` → `Decimal` |
| 平方根・超越関数 | **対象外** | 拡張精度の中間値が必要 |
| 除算 | **実装済み**（既定は `HalfEven`） | — |
| 銀行丸め | **実装済み**（`RoundingMode.HalfEven`） | — |

## テスト {#testing}

網羅的な機能テストフィクスチャは `vcs/specs/L2-standard/text/numeric_decimal.vr` に配置されています。このテストでは以下を検証しています。

- すべてのコンストラクタとすべてのエラーパス。
- 加減乗算のスケール合わせとオーバーフロー検出。
- ちょうど中間の `5/2` に対する 4 種類すべての丸めモード。
- `i64::MIN` の飽和を含む符号伝播。
- 末尾のゼロ保持を含むパース・レンダリング往復の忠実性。

## 相互参照 {#cross-references}

- [PostgreSQL ワイヤコーデック](./database-postgres.md) — V1 における主要な利用先。
- [`stdlib/text`](./text.md) — テキストパースユーティリティ。
- [`stdlib/math`](./math.md) — 浮動小数点演算の対応機能。
