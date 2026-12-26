---
sidebar_position: 4
title: control
description: "限定継続 — shift / reset 項代数。"
status: regression-only
status_detail: "core-tests/control/continuation は CcTerm の構築、自由変数解析、変数捕獲を回避する代入、小ステップ簡約、正規化、および α 同値性に対するリグレッション専用のインタプリタカバレッジを持ちます。"
locale: "ja"
canonicalId: "stdlib/control"
canonicalSha256: "801dc70ad2e96bd6"
slug: "/ja/docs/stdlib/control"
---

# `core.control` — 限定継続 {#core-control-delimited-continuations}

`shift` および `reset` による**限定継続**のための項代数と小ステップ簡約器です。

本モジュールは、継続計算（continuation calculus）をデータ構造として公開するとともに、自由変数解析、変数捕獲を回避する代入、小ステップ簡約、ステップ上限付きの正規化、および α同値性を提供します。Verum 自身の並行性プリミティブ（`async fn`、ジェネレータ関数 `fn*`、`Result` によるエラー階層）はファーストクラス継続を使用せず、直接コンパイルされます。本モジュールが提供するのは、shift/reset を用いる言語（OCaml のエフェクトハンドラ、限定形式の Scheme の `call/cc`、Racket の限定プロンプト、F# のコンピュテーション式、および代数的エフェクトシステム）のコードを**モデル化**し、その**性質を証明**し、あるいは**変換**するための手段です。

次のような場合に本モジュールを使用してください。

- 限定継続計算を操作的意味論の観点から研究したいとき。
- エフェクトハンドラを用いたプログラムを、ランタイムの shift/reset を使わずに Verum コードへ変換したいとき。
- 高階制御フロープログラムの性質を検証したいとき。

## モジュールの構成 {#module-shape}

| ファイル | 内容 |
|---|---|
| `continuation.vr` | `CcTerm`、`CcStep`、スマートコンストラクタ、`cc_is_value`、`cc_occurs_free`、`cc_substitute`、`cc_step`、`cc_normalise`、`cc_alpha_eq` |

`core.control.continuation` はコンパイラの `verum_types::continuation_calculus` 解析コアのソースレベルミラーであり、項代数と実行可能な小ステップ簡約器の両方を純粋 Verum で提供します。

## クイック例 {#quick-example}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_normalise, cc_alpha_eq,
};

fn main() {
    // 簡約: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));
}
```

## 項 {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // 原子値
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — 原子値のペイロードです。`Text` フィールドは自由形式のラベルであり、この計算体系は値ドメインに関して多相です。
- `Var`、`Lam`、`App` — 通常のラムダ計算の核です。
- `Reset` — **区切り子（delimiter）**です。`reset M` を評価すると `M` が完全に評価され、`M` 内部の任意の `shift` はこの境界までを捕捉します。
- `Shift` — **継続の捕捉（capture）**です。`reset` の内側で `shift k. M` は周囲の計算を `k`（継続値）として捕捉し、`k` を束縛した状態で `M` を評価します。

`CcTerm` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。`PartialEq` / `Eq` は構文的等価性を検査します（`λx. x` と `λy. y` は不等と判定されます）。α同値性には `cc_alpha_eq` を使用してください。

### フィールドの形状 {#field-shape}

`CcTerm` は再帰的であるため、`Lam`、`App`、`Reset`、`Shift` の子は `Heap<T>` に保持されます。ヒープ間接参照により、非有界な構文木に対するサイズ付きの表現が得られます。

## スマートコンストラクタ {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // 原子定数
public fn cc_var(name: Text) -> CcTerm;                      // 自由変数
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ抽象
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // 関数適用
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

生のバリアントコンストラクタよりもスマートコンストラクタの使用を推奨します。`Heap<T>` のラップを自動的に処理してくれます。

## 述語 {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

項がそれ以上単独で簡約できない場合、その項は**値（value）**です。この計算体系では、`Const` と `Lam` のみが値です。変数、関数適用、`reset`、`shift` は値ではありません。

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

`name` が `t` 内に自由に出現する場合 — すなわち同じ名前を持つ囲みの `Lam` または `Shift` によって束縛されていない場合 — に `true` を返します。変数捕獲を回避する代入が、いつ αリネームが必要かを判定するために内部的に使用します。

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## 変数捕獲を回避する代入 {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

`t` 内の `from` という名前の変数におけるすべての**自由出現**に対して `to` を代入します。束縛子のスコープを尊重するため、`from` を再束縛する `Lam` や `Shift` の配下でシャドウされた部分項はスキップし、`to` の自由変数を捕獲してしまう束縛子は αリネームします。

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## 簡約規則 {#reduction-rules}

shift/reset の 3 つの規則からなる操作的意味論です。

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (V が値のとき)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β簡約**は通常の関数適用です。

**reset-value** は、区切られた部分計算が値に到達したら区切り子を取り除くことを表します。

**shift-capture** がこの計算を特徴づける規則です。`E` は評価文脈、すなわち `shift` の厳密に外側かつ `reset` の内側にあるすべての部分です。捕捉される継続は `λx. reset E[x]` です。これは、`x` を引数に呼び出されると `x` を `E` の穴に埋め戻し、その結果の計算を再び `reset` する関数であり、これにより `E[x]` 内部のさらなる `shift` が外側の `reset` ではなく*この* `reset` に結び付くようにします。`cc_step` では、直下のプロンプト規則が `reset (shift k. M) ↦ reset (M[k := λx. reset x])` として発火します。

### `shift`/`reset` が強力な理由 {#what-makes-shift-reset-powerful}

捕捉された継続は**ファーストクラス値**です。

- **0 回呼び出す**ことができます（継続を中断・破棄する）。
- **1 回呼び出す**ことができます（通常のケース — `yield` 風の振る舞い）。
- **複数回呼び出す**ことができます（非決定的探索、バックトラッキング、コルーチン）。

ほとんどすべての高階制御構文は、これらのパターンのいずれかに帰着します。

## 制御演算子のエンコード {#encoding-control-operators}

### `yield`（ワンショット捕捉） {#yield-one-shot-capture}

一度値を生成（yield）し、その後再開するジェネレータです。

```verum
// reset ( ... shift k. (yield_value, k) ... )
let producer =
    cc_reset(
        cc_app(
            cc_lam("x", cc_app(cc_var("consume"), cc_var("x"))),
            cc_shift("k", cc_const("yield-value"))
        )
    );
```

簡約後、`k` は捕捉された継続に束縛されます。ジェネレータが生成した値は `"yield-value"` であり、新しい入力を与えて `k` を呼び出すことでジェネレータを先へ進めることができます。

### 例外処理（ゼロショット捕捉） {#exception-handling-zero-shot-capture}

捕捉された継続を無視する例外です。

```verum
// reset ( ... shift k. handler ... )     (k を破棄する)
let with_exception =
    cc_reset(
        cc_app(
            cc_lam("x", cc_var("use_result")),
            cc_shift("k",
                cc_const("error!")          // 本体は k を無視する
            )
        )
    );
```

`k` が使用されないため、周囲の計算は**中断**され、`shift` 本体の値で置き換えられます。これは継続渡し意味論における `throw` と `try/recover` の脱糖（desugar）そのものです。

### 非決定的選択（マルチショット捕捉） {#non-deterministic-choice-multi-shot-capture}

```verum
// shift k. (k "left", k "right")
let choice_body =
    cc_shift("k",
        cc_app(
            cc_app(cc_var("pair"),
                   cc_app(cc_var("k"), cc_const("left"))),
            cc_app(cc_var("k"), cc_const("right"))
        )
    );

let non_det = cc_reset(cc_app(cc_var("consume"), choice_body));
```

継続 `k` が 2 回呼び出されます。結果は、2 つの入力候補それぞれについて継続が生成する値のペアとなり、古典的な天使的非決定性（angelic non-determinism）を表現します。

## なぜ Verum はこれを言語機能ではなくライブラリとして提供するのか {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum の設計では、**小さく特化した**一連の制御機構を採用しています。

- サスペンションのための `async fn`（ステートマシンへ脱糖され、継続は使いません）。
- ジェネレータのための `fn*` / `async fn*`（イテレータプロトコルであり、継続は使いません）。
- 回復可能なエラーのための `Result<T, E>` + `?`（直和型であり、スタックアンワインドは使いません）。
- アンワインドのための `panic` + `recover`（タスク単位であり、継続捕捉は使いません）。

この構成は**ゼロコスト**で、**C との相互運用が可能**であり、**検証可能**です。ファーストクラス限定継続はランタイムコスト（捕捉時のコールスタックコピー）と検証上の負担を増大させます。この計算体系を純粋な項代数と簡約器として公開することで、Verum は言語のランタイムを予測可能に保ちながら、継続ベースのプログラムについて推論できるようにしています。

## 簡約エンジン {#reduction-engine}

3 つの簡約規則は、自由変数解析、代入、および α同値性とともに小ステップ簡約器として提供されます。

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` も `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

- `cc_step` は `App` の最上部で β 簡約を、`Reset` の内部で値規則および直下の `Shift` 規則を発火させ、さらに合同位置（`App` の関数部と引数部、`Reset` の本体）の内部でも簡約を行います。いかなる `Reset` の外側にもない `Shift` は停止（stuck）状態となり、限定制御の操作的意味論と一致します。
- 直下の shift 規則における捕捉された継続は、新しい変数 `x`（`body` 内の自由変数を誤ってシャドウしないよう選択されたもの）を用いて `λx. reset x` として具現化（reify）されます。
- `cc_normalise(t, gas)` は厳密なステップ上限（budget）のもとで不動点に達するまで簡約を実行し、`(final, steps_used)` を返します。`steps_used < gas` は正規形に到達したことを意味します。
- `cc_alpha_eq` は、[`cbpv_alpha_eq`](/ja/docs/stdlib/eval) と同様にスコープを追跡する並列走査を用いて、`Lam` / `Shift` 束縛子の一貫した名前付け替えのもとで項を比較します。

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## 関連項目 {#see-also}

- **[非同期処理と並行性](/ja/docs/language/async-concurrency)** — Verum が採用しているサスペンションの仕組み。
- **[`stdlib/eval`](/ja/docs/stdlib/eval)** — Call-by-Push-Value の項代数と小ステップ簡約器。
- **[`stdlib/logic`](/ja/docs/stdlib/logic)** — 型レベルの論理。この制御代数とは直交します。
- 論文: *A Monadic Framework for Delimited Continuations* (Dybvig, Peyton Jones, Sabry).
