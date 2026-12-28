---
sidebar_position: 8
title: "代数的データ型"
description: "Verum ドキュメント: 代数的データ型。"
locale: "ja"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/ja/docs/verification/adt-encoding"
---

# 代数的データ型 {#algebraic-data-types}

Verum の検証レイヤーは、宣言されたバリアント型（`type T is A | B | C;`）を **ペアワイズ非交性（pairwise disjointness）** と **網羅性（exhaustiveness）** という 2 つの相補的な SMT 公理族でエンコードします。これらを組み合わせることで、ソルバーコンテキストに専用の ADT データ型を導入することなく、バリアントソートの要素に関する完全な情報を SMT レイヤーに提供します。このエンコーディングは完全に未解釈整数定数上で行われるため、すべての SMT クエリがバックエンドで適切に処理できる理論の組み合わせに収まります。

このページでは、そのエンコーディング、サポートされる主張、および検証器がユーザーに代わって出力する公理について説明します。

## クイックスタート {#quick-start}

コンストラクタと射影が SMT 代数的データ型へ素直に変換される直和型（`Shape`）と、純粋で網羅的なマッチャー（`shape_weight`）を定義します。

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## エンコーディング規約 {#the-encoding-contract}

モジュールスコープのバリアント宣言

```verum
public type Color is Red | Green | Blue;
```

ごとに、検証器はモジュール内のいずれの定理を検査するよりも前に、次の 2 種類の事実を出力します。

### 1. ペアワイズ非交性 {#1-pairwise-disjointness}

異なるコンストラクタの組ごとに 1 つの公理を出力します：

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* 個のコンストラクタからは *N·(N−1)/2* 個の公理が生成されます。これらはユーザーレベルの `requires` や標準ライブラリの不変条件とともに、`ProofSearchEngine::try_smt_discharge` 内でソルバーにアサートされます。

### 2. 網羅性 {#2-exhaustiveness}

定理パラメータ `p: Color` ごとに、次の仮定

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

が、ゴールをソルバーへ送る前に証明義務の仮定集合へ追加されます。ペアワイズ非交性と組み合わせることで、ソルバーは次のことを認識します：

* `p` は宣言されたコンストラクタ値のいずれか 1 つを厳密にとる、かつ
* それらの値は互いに異なる。

網羅性はパラメータ単位で出力されます。バリアント型ではない型のパラメータには何も追加されません。

## 証明できるもの {#what-you-can-prove}

このエンコーディングは、引数を持たないバリアント（列挙型）上で表現可能なあらゆる主張をサポートします：

### 反射性と同一性 {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### 相異性 {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

非交性公理を使用します。

### 網羅性 {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

`c` に対する網羅性仮定を使用します。

### 否定に基づくケース消去 {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

網羅性と `requires` から導出されます。

### バリアントに対するパターンマッチ {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

マッチ変換器は、各分岐を通じてコンストラクタの同一性を伝播させるために非交性公理を利用し、`ite` チェーンへと降下させます。

## 適用範囲と制限 {#scope-and-limits}

**適用範囲内**（完全自動化）：

* ペイロードを持たない零項バリアント — `type T is A | B | C;`。
* ペアワイズ等価性／相異性の主張。
* 宣言されたコンストラクタに対する網羅性の主張。
* リテラルまたはコンストラクタ参照の判別子を持つ `match` 式。
* 上記の組み合わせ — `requires`/`ensures` の連鎖、連言、選言、含意。

**現在の制限事項**（0 引数コンストラクタ向けエンコーディングでは扱われません）：

* ペイロード引数を持つバリアント — `Maybe.Some(T)`、`Cons(T, List<T>)`。
  現在のエンコーディングでは、コンストラクタ参照が異なる SMT シンボルであるため `Maybe.None != Maybe.Some` を述べることはできますが、`Maybe.Some(v)` 項を分解して `v` について推論することはできません。
* コンストラクタ引数を法とする構造的等価性 — コンポーネントが等しいために 2 つの `Cons(1, [2,3])` 項が等しいとみなすこと。
* 帰納的再帰原理 — `∀c: T. P(c)` をケースごとの推論に還元すること。

これらの主張には `@verify(certified)` 戦略、または明示的なケース本体を持つ `proof by induction` 本体を使用してください。基盤となるソルバーレイヤーはネイティブ ADT データ型をサポートしています（`@verify(synthesize)` における SyGuS パスを通じて有効化されます）。Verum は型変換器を通じて `Type::Variant` に対する実際の SMT データ型も出力します — 各バリアントはペイロード型付きフィールドを持つコンストラクタになり、構造的に同一のバリアント型は同じソートにキャッシュされます。

## レジストリの登録方法 {#how-the-registry-is-populated}

各証明検証パスの開始時に、`proof_verification::variants::ProofVariants::collect` はローカルおよび公開マウントされた `TypeDeclBody::Variant` 本体を持つ `ItemKind::Type` 宣言を走査し、続いて `ProofVariants::register_theorems` が `ProofSearchEngine` に登録します：

1. **ローカル有限零項バリアント**（`constructors.len() > 1` を満たす `FiniteVariant::from_declaration`）は `engine.register_local_variant(finite)` を介して登録され、すべての `try_smt_discharge` ソルバーコンテキストにペアワイズなコンストラクタ非交性と閉じた網羅性を供給します。
2. **その他のバリアント型**は `engine.register_variant_type(name, constructors)` を介して登録され、定理パラメータがバリアント型である場合に仮定精緻化パスから参照されます。

標準ライブラリのハードコーディングはありません — 同じ仕組みがユーザー定義型、標準ライブラリ型（`Maybe`、`Result`）、および外部コーパス型に対して区別なく適用されます。

## 健全性 {#soundness}

このエンコーディングは構造上保守的です：

* 非交性公理は `T.A != T.B` を主張します — これは異なる構文上のコンストラクタに対して異なる値を用いる任意の解釈に対して健全であり、言語が宣言する意味論と一致します。
* 網羅性公理は宣言されたコンストラクタ上の選言を主張します — 任意の閉じたバリアント型に対して健全です。Verum にはこのレイヤーにおける開いた／拡張可能なバリアントはありません。
* 偽の主張は失敗します：`theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`（`Color.Blue` が欠落）は、正しく反例 `c = Color.Blue` を報告します。

偽定理の健全性リグレッションテストにより、宣言されたコンストラクタのいずれかを省略すると、欠落したバリアントを反例としてその証明義務が拒否されることが検証されています。

## 実装へのポインタ {#implementation-pointers}

* `proof_verification::variants` モジュール（`crates/verum_compiler/src/phases/proof_verification/variants.rs`）：
  * `ProofVariants::collect(module, mounted)` — ローカルおよびマウントされたバリアント宣言を収集。
  * `ProofVariants::register_theorems(engine)` — 有限ローカルバリアントおよびバリアント型を証明探索エンジンに登録。
  * `ProofVariants::register_reflection(registry)` — 篩リフレクション用にバリアント型名を登録。
* `proof_search` モジュール：
  * `ProofSearchEngine::register_local_variant` — 有限バリアントの非交性と網羅性の登録。
  * `ProofSearchEngine::register_variant_type` — バリアントレジストリ。
  * `try_smt_discharge` — アサーション箇所。
* `translate` モジュール：
  * フィールドアクセス分岐が `Type.Variant`（大文字レシーバ）とレコードフィールドアクセスを曖昧性なく区別し、`c == Color.Red` の両辺が同じ SMT シンボルを指すようにします。

## 関連資料 {#further-reading}

* [SMT ルーティング](smt-routing.md) — ソルバーアダプタがどのようにディスパッチされるか。
* [篩リフレクション](refinement-reflection.md) — ソルバーレベルでのユーザー関数展開。
* [証明](proofs.md) — タクティク表面構文と証明本体の形式。
