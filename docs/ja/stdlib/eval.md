---
sidebar_position: 3
title: "eval"
description: "Call-by-Push-Value（値呼び・プッシュ型）項代数 — 計算プロパティと評価戦略の基盤。"
status: partial
status_detail: "core-tests/eval/cbpv のインタプリタ適合性テストは CbpvTerm 代数、カインド分類、正規値述語、変数捕獲を回避する代入、小ステップ簡約、ステップ上限付きの正規化、および α 同値性をカバーしています。ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/ja/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value**（CBPV）のための項代数と小ステップ簡約器です。CBPV は、値呼び（call-by-value）と名前呼び（call-by-name）の間に位置する Levy の統一的フレームワークです。このモジュールは [`verum_types::cbpv`](/ja/docs/architecture/crate-map) にある CBPV 解析コアのユーザー向けミラーであり、構文上の代数、構文カテゴリ分類、変数捕獲を回避する代入、小ステップ簡約、ステップ上限付きの正規化、および α同値性を純粋 Verum で提供します。

このモジュールは次の用途に利用できます。

- 計算体系としての CBPV の学習。
- CBV プログラムと CBN プログラムの相互変換。
- サンク化・強制評価される計算を原理的に扱う必要がある IR の構築。
- 評価戦略変換の性質の検証。

## なぜ CBPV なのか？ {#why-cbpv}

CBPV は構文を**値（value）**と**計算（computation）**に分離します。

- **値**は純粋であり、コピー可能かつ消去可能です — 変数、ラムダ、およびサンクが含まれます。
- **計算**は副作用を持ちうるアクションです。値を得るためには**必ず**逐次化（sequence）しなければならず、安易に複製することはできません。

この分割により、評価戦略がすっきりと整理されます。値呼びと名前呼びはどちらも CBPV として符号化できます。

- CBV = `SeqTo` を使って引数を先に評価し、その後に値を渡す。
- CBN = 引数を `thunk (return V)` 値として中断し、各利用箇所で `force` する。

遅延評価と正格評価の両方を同時に推論したい場合、CBPV は理想的な中間表現となります。Verum のコンパイラが `pure` 関数の解析、ステージングされたメタコードのローワリング、および `Async` / `IO` 分離の検証に CBPV を使用しているのもそのためです。

## 評価モデルの選択 {#choosing-an-evaluation-model}

| モデル | `core.eval.cbpv` での表現 | 典型的な用途 |
|---|---|---|
| **値呼び（CBV）** | `SeqTo` で引数を逐次化し、その後 `CbpvKind.Value` 項を渡す | 正格評価意味論および正格 IR ローワリング |
| **名前呼び（CBN）** | `Thunk(Return(V))` で引数を中断し、各利用箇所で `Force` する | 遅延評価意味論および非正格変換の証明 |
| **Call-by-Push-Value（CBPV）** | `CbpvKind.Value` と `CbpvKind.Computation` の明示的な分離 | 正格／遅延の混在、純粋性、およびステージング実行の統一解析 |
| **限定継続** | [`core.control.continuation`](./control.md)（`shift` / `reset`） | エフェクトハンドラおよび高階制御フロー計算体系のモデル化 |

## モジュール構成 {#module-shape}

| ファイル | 内容 |
|---|---|
| `cbpv.vr` | `CbpvKind`、`CbpvTerm`、`CbpvStep`、スマートコンストラクタ、`cbpv_kind_of`、`cbpv_is_canonical`、`cbpv_occurs_free`、`cbpv_substitute`、`cbpv_step`、`cbpv_normalise`、`cbpv_alpha_eq` |

## クイックスタート {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) は 1 ステップで return x に簡約される
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. 逐次束縛: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## カインド {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

すべての CBPV 項は一意の構文カテゴリ（`CbpvKind.Value` または `CbpvKind.Computation`）を持ちます。`CbpvKind` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

## 項 {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

`core.eval.cbpv` の統一エンコーディングでは、両方の構文カテゴリが `cbpv_kind_of` によって分類される単一の代数的データ型（ADT）を共有します。

- `Var` — 変数参照（**値**）。
- `Lam` — 本体が計算であるラムダ**値**。
- `Thunk` — **値**としてパッケージ化された中断計算。
- `Return` — 値を自明な**計算**へと持ち上げる操作。
- `SeqTo` — 逐次化**計算**：生成側の計算を実行し、返された値を `binder` に束縛して、`body` を継続実行します。
- `Force` — サンク化された計算を実行する**計算**。
- `App` — 関数項を値引数に適用する**計算**。

`CbpvTerm` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。`PartialEq` / `Eq` は構文的等価性を検査します。α同値性には `cbpv_alpha_eq` を使用してください。

## スマートコンストラクタ {#smart-constructors}

生のバリアントコンストラクタよりもこちらの使用を推奨します。子要素を `Heap<T>` でラップしてくれます。

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## 述語 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

`t` の構文カテゴリを返します。失敗することはありません。すべての整形式の項は一意なカインドを持ちます（`Var`、`Lam`、`Thunk` → `CbpvKind.Value`、`Return`、`SeqTo`、`Force`、`App` → `CbpvKind.Computation`）。

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

`t` が**正規値（canonical value）** — 具体的には `Lam` または `Thunk`（未具体化の `Var` や、`Return`、`SeqTo`、`Force`、`App` などの計算ノードではないもの） — である場合に `true` を返します。

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 簡約規則 {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

純粋な CBPV においては、これら 3 つの規則で完全です。`cbpv_step` はこれらを最上位および合同位置（`Force` 配下、`SeqTo` の生成側配下、`App` の被演算子配下、および `Return` 配下）に適用します。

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

`CbpvStep` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

- `cbpv_occurs_free` は、`name` が `t` 内に自由に出現するか（囲みの `Lam.param` や `SeqTo.binder` によって束縛されていないか）を検査します。
- `cbpv_substitute` は**捕獲回避代入**です。置換後の自由変数を捕獲してしまう束縛子の下に降りる場合、その束縛子は新しい名前に αリネームされます。
- `cbpv_step` はどちらの分岐（`Stepped` / `Normal`）でも項をそのまま返すため、反復処理にクローンは不要です。ADT は `Heap<CbpvTerm>` の子要素を保持し、所有権はループを通じて受け渡されます。
- `cbpv_normalise(t, gas)` は厳密なステップ上限（budget）のもとで小ステップ簡約器を不動点まで駆動します。返り値は `(final_term, steps_used)` です。`steps_used < gas` は正規形に到達したことを意味し、`steps_used == gas` は非停止な簡約（例：`ω = thunk (force x)`）により予算を使い切ったことを意味します。
- `cbpv_alpha_eq` は、並列なスコープスタックを用いて、束縛変数の一貫した名前付け替えのもとで 2 つの項を比較します。

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 実例 — CBV と CBN の符号化比較 {#worked-example-cbv-vs-cbn-encoding}

関数 `f` を引数計算 `arg` に適用する例を考えます。

### CBV 符号化（`SeqTo` を介して `arg` を先に評価する） {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

引数の生成計算が**先に**実行され、返された値が `y` に束縛されたうえで `y` が `fn_val` に渡されます。

### CBN 符号化（`arg` を `Thunk` として中断する） {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

CBN では引数はサンクとして中断されており、関数本体内で `x` を `cbpv_force` するたびに中断された計算が再実行されます。

CBPV はこれら両方の形式を構文的に明示するため、解析処理が正格評価と遅延評価を統一的に検査・変換できます。

## Verum コンパイラでの利用 {#use-by-the-verum-compiler}

コンパイラは評価順序解析のため、`verum_types::cbpv` においてユーザーレベルの構文要素を CBPV へ写像します。

- `pure fn` 本体 → 純粋な CBPV 計算。
- `async fn` 本体 → `IO`/`Async` の特性を持つ CBPV 計算。
- `@const` 式 → コンパイル時に評価される CBPV 計算。
- `fn*` ジェネレータの `yield` → 再開可能な束縛子を持つ CBPV の `SeqTo`。

コンパイラの内部ローワリング自体はユーザー API としては公開されていません。本モジュールは、それに対応するユーザー空間向けの項代数と簡約器を提供します。

## 制限事項 {#limitations}

このモジュールは意図的に焦点を絞って設計されています。

- 静的なカインド／型判定チェッカは含まれません — `cbpv_kind_of` は個々のノードを分類するものであり、完全なカインドおよび型の検証は `verum_types::cbpv` にあります。
- 代数的エフェクト層はありません — Verum はコードから推論される**計算特性**によって副作用を追跡しており、CBPV のエフェクト演算子や代数的エフェクトシステムを用いるわけではありません。

## `core.control` との関係 {#relationship-to-core-control}

どちらのモジュールも制御フローおよび評価の研究のための項代数と小ステップ簡約器を公開しています。

| モジュール | 計算体系 |
|---|---|
| `core.control` | 限定継続（`shift`/`reset`）。 |
| `core.eval` | Call-by-push-value（CBPV）。 |

両者は**直交**しており、それぞれ異なる種類の意味論的研究に適しています。CBPV はモナド意味論や評価順序解析の本来の場であり、shift/reset は表現力の高い限定制御（コルーチン、バックトラッキング、ハンドラ）の本来の場です。

## ステータス {#status}

| ファイル | ステータス | 適合性スイート |
| --- | --- | --- |
| `mod.vr` | **partial** | —（アンブレラ再エクスポート） |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## 関連項目 {#see-also}

- **[`stdlib/control`](/ja/docs/stdlib/control)** — 限定継続。
- **[関数 → 修飾子](/ja/docs/language/functions#function-modifiers)** — `pure` は CBPV の純粋部分体系を使用します。
- **[アーキテクチャ → コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — ローワリングにおける CBPV の位置付け。
- 論文: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
