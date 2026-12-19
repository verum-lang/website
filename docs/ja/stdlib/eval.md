---
sidebar_position: 3
title: "eval"
description: "Call-by-Push-Value（値呼び・プッシュ型）項代数 — 副作用と評価戦略の基盤。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/ja/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value**（CBPV）のための項代数です。CBPV は、値呼び（call-by-value）と名前呼び（call-by-name）の間に位置する Levy の統一的フレームワークです。このモジュールは [`verum_types.cbpv`](/ja/docs/architecture/crate-map) にある CBPV 解析コアに対するユーザー向けインターフェースであり、簡約自体は Rust クレート側が担当し、この Verum モジュールが構文上の代数を提供します。

このモジュールは次の用途に利用できます。

- 計算体系としての CBPV の学習。
- CBV プログラムと CBN プログラムの相互変換。
- サンク化・強制評価される計算を原理的に扱う必要がある IR の構築。
- 副作用追跡変換の性質の検証。

## なぜ CBPV なのか？ {#why-cbpv}

CBPV は構文を**値（value）**と**計算（computation）**に分離します。

- **値**は純粋であり、コピー可能かつ消去可能です。関数ではなく変数、数値リテラル、サンクなどが値に分類されます（訳注: 関数抽象自体は CBPV では計算ですが、サンク化された関数は値になります）。
- **計算**は副作用を持ちうるアクションです。値を得るためには**必ず**逐次化（sequence）しなければならず、安易に複製することはできません。

この分割により、副作用と評価戦略がすっきりと整理されます。値呼びと名前呼びはどちらも CBPV として符号化できます。

- CBV = 「すべての引数が `return V` 計算である」。
- CBN = 「すべての引数が `thunk (return V)` 値である」。

遅延評価と正格評価の両方を同時に扱いたい場合、CBPV は理想的な中間表現となります。Verum のコンパイラが `pure` 関数の解析、ステージングされたメタコードのローワリング、および `Async` / `IO` 分離の検証に CBPV を使用しているのもそのためです。

## モジュール構成 {#module-shape}

| ファイル | 内容 |
|---|---|
| `cbpv.vr` | `CbpvKind`、`CbpvTerm`、スマートコンストラクタ、カインド述語、正規形述語 |

## カインド {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

すべての CBPV 項は厳密に 1 つのカインドを持ちます。項のカインドが判明していることで、計算を直接 force したり、サンク化された値を値としてそのまま返したりといった不正な操作をコンパイラが拒否できます。

## 項 {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` — 変数参照（**値**）。
- `Lam` — 関数抽象（**計算**）。通常の λ 計算とは異なり、ラムダを強制評価するとその本体が実行されるため、ラムダは値ではなく計算となります。
- `Thunk` — 値として保持される中断された計算。
- `Return` — 値を自明な計算へと持ち上げる操作。
- `SeqTo` — 逐次化：生成側の計算を実行し、返された値を束縛して、本体を継続実行します。
- `Force` — サンクを実行します。
- `App` — 関数計算を値引数に適用します。

## スマートコンストラクタ {#smart-constructors}

生のバリアントコンストラクタよりもこちらの使用を推奨します。子要素を `Heap<T>` でラップしてくれます。

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## 述語 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

`t` の構文上のカインドを返します。失敗することはありません。すべての整形式の項は一意なカインドを持ちます。

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

項が正規形（`Var`、`Lam`、`Thunk`、または `V` 自身が正規形であるような `Return(V)`）である場合に**正規（canonical）**と判定します。正規項とは、観測者がそれ以上の簡約なしに検査できる値のことです。

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 簡約規則 {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

純粋な CBPV においては、これら 3 つの規則で完全です。実際の実装では副作用を取り扱うために `IO` や `State` などの規則を追加してこれらを拡張しますが、上記の純粋な代数こそが Verum の `pure` チェッカの動作対象です。

## 代入および簡約のインターフェース {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` は**捕獲回避代入**です。置換後の自由変数を捕獲してしまう束縛変数の下に降りる場合、その束縛変数は新しい名前に α リネームされます。
- `cbpv_step` はどちらの分岐（`Stepped` / `Normal`）でも項をそのまま返すため、反復処理に `Clone` は不要です。直和型は `Heap<CbpvTerm>` の子要素を保持し、所有権はループを通じて受け渡されます。
- `cbpv_normalise(t, gas)` は厳密なステップ予算のもとで小ステップ簡約器を不動点まで駆動します。返り値は `(final_term, steps_used)` です。`steps_used < gas` は正規形に到達したことを意味し、`steps_used == gas` は非停止な簡約（例：`ω = thunk (force x)`）により予算を使い切ったことを意味します。
- `cbpv_alpha_eq` は、深さを追跡するリネームコンテキスト（ド・ブラウン・レベル方式）を用いて、束縛変数の一貫したリネームを同一視しつつ 2 つの項を比較します。

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 実例 — CBV と CBN の符号化比較 {#worked-example-cbv-vs-cbn-encoding}

式 `(λx. x + x) (1 + 2)` を考えます。

### CBV 符号化（引数が `return V` である場合） {#cbv-encoding-argument-is-a-return-v}

```verum
// 元の式: (λx. x + x) (1 + 2)
// CBV:    (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 1 + 2 を符号化 */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

引数が**先に評価され**、束縛されたうえで関数に渡されます。

### CBN 符号化（引数が `thunk (return V)` である場合） {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN:    (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — x を 2 回使用するため再実行される */
);

let program = cbpv_app(fn_, arg);
```

CBN では引数は中断されており、関数本体で `x` を使用するたびにサンクが再び強制評価されます。つまり `1 + 2` の計算が 2 回実行されます。

CBPV はこれら両方の形式を構文的に明示します。コンパイラはいずれかの符号化を選択することも、あるいは呼び出しごとにどちらが高速かを解析によって決定することもできます。

## Verum コンパイラでの利用 {#use-by-the-verum-compiler}

コンパイラは検証のためにユーザーレベルの構文要素を CBPV へ写像します。

- `pure fn` 本体 → 純粋な CBPV 計算。
- `async fn` 本体 → `IO`/`Async` の特性を持つ CBPV 計算。
- `@const expr` → コンパイル時に評価される CBPV 計算。
- `fn*` ジェネレータの `yield` → 再開可能な束縛子を持つ CBPV の `SeqTo`。

この写像自体はユーザー API としては公開されていません。本モジュールは、それらの変換が生成する*項代数*を提供するものです。

## 制限事項 {#limitations}

このモジュールは意図的に最小限に保たれています。

- 組み込みの簡約ループはありません。ステップごとの簡約器が必要な場合は、`cbpv_is_canonical` とパターンマッチングを組み合わせて駆動してください。
- 型付け判定規則はありません。型検査後の利用を想定しています（カインドの検証は Rust コアがすでに実施しています）。
- 独立したエフェクト層はありません。Verum はコードから推論される**計算特性**によって副作用を追跡しており、CBPV の専用演算子や特別なエフェクトシステムを用いるわけではありません。

## `core.control` との関係 {#relationship-to-core-control}

どちらのモジュールも制御フロー研究のための項代数を公開しています。

| モジュール | 計算体系 |
|---|---|
| `core.control` | 限定継続（shift/reset） |
| `core.eval` | Call-by-push-value（CBPV） |

両者は**直交**しており、それぞれ異なる種類の意味論的研究に適しています。CBPV はモナド意味論や副作用解析の本来の場であり、shift/reset は表現力の高い制御構造（コルーチン、バックトラッキング、ハンドラ）の本来の場です。

## 関連項目 {#see-also}

- **[`stdlib/control`](/ja/docs/stdlib/control)** — 限定継続。
- **[関数 → 修飾子](/ja/docs/language/functions#function-modifiers)** — `pure` は CBPV の純粋部分体系を使用します。
- **[アーキテクチャ → コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — ローワリングにおける CBPV の位置付け。
- 論文: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
