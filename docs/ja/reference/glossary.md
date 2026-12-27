---
sidebar_position: 7
title: 用語集
description: "Verum ドキュメント: 用語集。"
locale: "ja"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/ja/docs/reference/glossary"
---

# 用語集 {#glossary}

Verum のドキュメント全体で登場する用語と、その厳密な意味をまとめています。

## クイックスタート {#quick-start}

Verum の 4 つの基本用語（篩型 `Score`、直和型 `Outcome`、パターンテスト `is`、および純粋な評価関数）を 1 つの実行可能なスニペットでまとめて確認します:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**アフィン型 (Affine type)** — 値を高々 1 回しか使用できない型です。コンパイラは複製を禁止しますが、破棄は許可します。`type affine T is ...` で宣言します。

**AOT** — 事前コンパイル (Ahead-of-Time compilation)。ネイティブバイナリを生成する Verum の LLVM バックエンドです。2 層実行モデルの Tier 1 にあたります。

**エイリアシング (Aliasing)** — 同じ値に対する複数の参照です。Verum の規則では、任意個の不変参照（`&T`）、またはちょうど 1 つの可変参照（`&mut T`）のいずれかのみが許可されます。

**属性 (Attribute)** — `@derive(Clone)` や `@verify(formal)` のように `@` 接頭辞を付けて記述するコンパイル時アノテーションです。

## C {#c}

**ケーパビリティ (Capability)** — (1) コンテキストシステムにおける、`provide` で提供され `using [...]` で要求される宣言された実行時依存関係または権限（`Database` や `Database with [Read]` など）。(2) CBGR（ケイパビリティ付き世代参照）における、参照に許可された操作（`READ`、`WRITE`、`EXECUTE`、`DELEGATE`、`REVOKE`、`BORROWED`、`MUTABLE`、`NO_ESCAPE`）を示す 8 ビットのいずれかで、単調減衰 (monotonic attenuation) に従います。

**CBGR（ケイパビリティ付き世代参照）** — Capability-Based Generational References。Verum のデフォルトのメモリ安全性機構であり、参照外しあたり `< 15 ns` の実行時チェックオーバーヘッドを目標としています。

**Cog** — Verum のパッケージです。VBC（Verum バイトコード）、メタデータ、およびオプションの証明証明書を含む配布可能なアーカイブです。

**計算特性 (Computational property)** — 型チェッカによって推論される、実行時オーバーヘッドゼロのコンパイル時副作用分類（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`）です。実行時コンテキスト（`using [...]`）とは別個のものであり、Verum には代数的エフェクト（algebraic effects）はありません。

**コンテキスト (Context)** — `using [...]` で要求し、`provide` で提供する、宣言された実行時依存関係のインターフェースです。グローバル変数やスレッドローカル変数を置き換えます。

**契約 (Contract)** — 関数またはループの仕様です。`requires`、`ensures`（または `where ensures`）、ループの `invariant`、および `decreases` などがあります。

**キュービカル (Cubical)** — キュービカル型理論 (Cubical type theory)。計算可能な一価性 (univalence) を備えたパス型および高次帰納的型に対する Verum の基盤です。

## D {#d}

**依存型 (Dependent type)** — 値に依存する型です。Π型（戻り値の型が引数に依存する関数型）、Σ型（第 2 要素の型が第 1 要素の値に依存するペア）、パス型などがあります。

**導出 (Derive)** — `@derive(P)` によるプロトコル実装の自動生成です。

## E {#e}

**エポック (Epoch)** — CBGR 参照スナップショットにおいて、割り当てメタデータと照合される追加のバージョンです。エポックは定期的なクロックではなく明示的な操作によって進みます。割り当て世代の枯渇はこれとは別に処理されます。詳細は[メモリ管理](/ja/docs/stdlib/mem)を参照してください。

**エスケープ解析 (Escape analysis)** — 参照がそれを生成したスコープよりも長く生存しうるかをコンパイル時に推論する解析です。`&T` を `&checked T` に昇格させるために使用されます。

**実行モード (Execution mode)** — インタープリタ（VBC（Verum バイトコード）の直接解釈、即時起動）または AOT（CPU 向けには LLVM、あるいは `@device(gpu)` コード向けには MLIR を介して VBC をローワリング）のいずれかです。Verum には JIT 層はありません。詳細は**[ランタイム層](/ja/docs/architecture/runtime-tiers)**を参照してください。

**実行層 (Execution tier)** — Verum の 2 つのコンパイル・実行層のいずれかです。**Tier 0**（直接 VBC バイトコードインタプリタ）および **Tier 1**（LLVM AOT ネイティブバイナリコンパイル）があります。参照層とは独立しています。**[ランタイム層](/ja/docs/architecture/runtime-tiers)**を参照してください。

## F {#f}

**FatRef** — サイズ不定型（スライス、`dyn`）向けの 32 バイト参照です。

**FFI** — 外部関数インターフェース (Foreign Function Interface)。コントラクトを持つ `ffi Name { ... }` ブロックと、`@extern(...)` 宣言により `"C"`、`"stdcall"`、`"fastcall"`、`"sysv64"`、`"system"`、`"interrupt"`、および `"naked"` 呼び出し規約をサポートします。詳細は **[言語 → FFI](/ja/docs/language/ffi)** を参照してください。

## G {#g}

**世代 (Generation)** — 割り当ての CBGR ヘッダ内にある 32 ビットカウンタで、解放時にインクリメントされます。古い世代を持つ参照は拒否されます。

**ジェネリクス (Generic)** — 型、定数値、ライフタイム、カインド、またはコンテキストによってパラメータ化された型または関数です。

## H {#h}

**HIT** — 高次帰納的型 (Higher-Inductive Type)。パスコンストラクタ（値だけでなく等式を生成するコンストラクタ）を持つ直和型です。

**HoTT** — ホモトピー型理論 (Homotopy Type Theory)。パス型と一価性が第一級の要素となる型理論の族です。Verum はキュービカルな断片を実装しています。

## I {#i}

**インクリメンタルコンパイル (Incremental compilation)** — ソースまたは依存関係が変更された関数のみを再コンパイルする手法です。Verum のデフォルトモードです。

**不変条件 (Invariant)** — ループのすべての反復で成り立つ性質であり、`invariant` 句で記述します。

**`is`** — 予約キーワードです。`type T is ...` や、パターン／型テスト演算子として使用されます。

## L {#l}

**線形型 (Linear type)** — 値をちょうど 1 回使用しなければならない型です。アフィン型よりも強い制約を持ちます。

**LSP** — Language Server Protocol。`verum lsp` は LSP 3.17 を実装しています。

## M {#m}

**メタ関数 (Meta function)** — `meta fn` — コンパイル時に実行される関数です。

**モジュール (Module)** — `.vr` ファイル、または `mod.vr` を含むディレクトリです。`mount` でインポートします。

## N {#n}

**ナーサリー (Nursery)** — 構造化並行性のスコープです。タスクの集合を所有し、すべてのタスクが結合 (join) またはキャンセルされるまで戻りません。

## O {#o}

**証明責務 (Obligation)** — 検証器によって生成される証明要求です（「`xs[i]` が範囲内にあることを証明せよ」や「事後条件が成り立つことを証明せよ」など）。

**オーファン規則 (Orphan rule)** — cog 間におけるプロトコル実装のコヒーレンス規則です。`implement P for T` は、`P` または `T` のいずれかがその実装を定義する cog に属している場合にのみ有効です。

## P {#p}

**パス型 (Path type)** — `Path<A>(a, b)` — 型 `A` において `a` と `b` が等しいことの証明であり、トランスポート可能なデータとして扱われます。

**ポートフォリオ検証 (Portfolio (verification))** — 同じ証明責務に対して複数のソルバアダプタを並列に実行し、相互検証を行う手法です。

**プロトコル (Protocol)** — 他の言語でトレイト (trait) やインターフェースと呼ばれるものに対する Verum での名称です。`type P is protocol { ... };` として宣言します。

## R {#r}

**参照層 (Reference tier)** — Verum の 3 つの CBGR 参照安全性層のいずれかです。**Tier 0**（`&T` / `&mut T`、`< 15 ns` の検証目標を持つデフォルトのマネージド CBGR 参照）、**Tier 1**（`&checked T` / `&checked mut T`、コンパイラによってエスケープ安全が証明された `0 ns` 実行時チェックの参照）、および **Tier 2**（`&unsafe T` / `&unsafe mut T`、手動の安全性証明を要する `0 ns` オーバーヘッドの非検査参照）があります。実行層とは独立しています。

**篩型 (Refinement type)** — すべての値が満たさなければならない述語を伴う型です。例: `Int { self > 0 }`。

**篩リフレクション (Refinement reflection)** — ユーザー定義の純粋述語を SMT 定義として利用可能にすることで、篩型の語彙を拡張する機能です。

## S {#s}

**意味的誠実性 (Semantic honesty)** — 型名は実装ではなく意味を表すべきであるという Verum の原則です。`List`（`Vec` ではない）、`Text`（`String` ではない）など。

**SMT** — Satisfiability Modulo Theories。Verum の検証バックエンドがディスパッチするソルバのクラスです。言語仕様としての Verum は特定の SMT ソルバに依存しません。実装ではケーパビリティルータの背後にあるソルバアダプタへ証明義務をディスパッチします。

**SSA** — 静的単一代入形式 (Static single assignment form)。CBGR 解析で使用されます。

**構造化並行性 (Structured concurrency)** — タスクのライフタイムを所有するレキシカルスコープ（ナーサリー）に整理された並行性モデルです。

## T {#t}

**タスク (Task)** — 非同期実行の単位です。`spawn` で生成し、`JoinHandle` を介して結合 (join) します。

**定理 (Theorem)** — `theorem` キーワードで宣言された証明済みの命題です。

**理論間相互運用 (Theory interop)** — `core.theory_interop` は、形式的に表現された理論を ∞-トポス内の対象として整理し、Kan 拡張を通じて理論間を翻訳し、降下条件 (descent condition) によって整合性を監査する研究向けの標準ライブラリモジュールです。

**ThinRef** — サイズ既知型向けの 16 バイト参照です。

**層 (Tier)** — 「実行層 (Execution tier)」および「参照層 (Reference tier)」を参照してください。

**トランスポート (Transport)** — 型レベルのパスに沿って値を移動させる操作です。キュービカル型理論における中核的な操作です。

## U {#u}

**一価性 (Univalence)** — 「型の同値は型の等価である」という公理です。Verum はキュービカル断片においてこれを計算可能に実装しています。

## V {#v}

**V-LLSI** — Verum Low-Level System Interface。zero-FFI カーネルレイヤです。

**VBC（Verum バイトコード）** — Verum ByteCode。コンパイラの統一中間表現です。すべての実行層が VBC 上で動作します。

**VCS** — Verum Conformance Suite。`vcs/` にある包括的な言語適合性テストスイートです。
