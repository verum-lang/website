---
sidebar_position: 4
title: 他言語との比較
description: "Rust、OCaml、Swift、Idris、Dafny、F* に対する Verum の位置づけ。"
locale: "ja"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/ja/docs/foundations/comparisons"
---

# Verum の比較 {#how-verum-compares}

Verum がアイデアを借りてきた言語、そして Verum が最もユーザーを引きつける可能性が高い言語に対する位置づけです。この評価は率直であり、特定のタスクにおいて競合言語の方が適切な選択である場合は、このページでその旨を明記しています。

## クイックスタート {#quick-start}

Verum ならではの組み合わせ — 意味的な型、篩型制約、および明示的な `using [...]` による依存性注入 — を 1 つの短いプログラムで試してみましょう。

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## クイックセレクター：ワークロード別言語選択 {#which-language-for-which-workload}

| ワークロード | 最適な選択 | 理由 |
|---|---|---|
| ライフタイム注釈なしでの検証済みシステムサービス、API、パーサー、DB・暗号エンジン | **Verum** | ネイティブ LLVM AOT + CBGR 安全性 + 第一級の篩型、コンテキスト、段階的 SMT 検証 |
| 今すぐ成熟した借用チェッカのエコシステムを必要とするハードリアルタイム / カーネルコード | **Rust** | 成熟した `crates.io` エコシステムと実戦投入済みの借用チェッカツールチェーン |
| Apple プラットフォーム向けアプリと UI フレームワーク | **Swift** | ネイティブな Cocoa/SwiftUI 統合と Apple SDK ツール群 |
| 機械検証された純粋数学および対話的定理証明を最優先 | **Lean 4 / Idris 2 / F\*** | 専用の証明支援系エコシステムとタクティックライブラリ |
| ネイティブシステム I/O なしの教育用途や単体アルゴリズム検証 | **Dafny** | マネージドランタイムをターゲットとする軽量な検証ファースト言語 |

## 要点一覧表 {#tl-dr-table}

| 機能 / 関心事                        | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| 篩型                                 | 第一級            | なし          | なし              | なし            | TH/LH 経由   | なし         | あり         | あり        |
| 依存型                               | Σ/Π; パス†        | const ジェネリクス | なし         | GADTs           | 昇格カインド / 型族 | あり    | 限定的       | あり        |
| SMT 駆動                             | あり（ルーティング） | kani 経由   | なし              | なし            | LH（外部）   | なし         | あり         | あり        |
| 所有権 / 借用                        | 3 層 + CBGR       | 借用チェッカ  | ARC               | なし            | なし         | 線形型オプション | GC       | F\*→C       |
| シグネチャ内のライフタイム           | なし              | あり          | なし              | なし            | なし         | なし         | なし         | なし        |
| シグネチャ上の副作用・依存関係       | コンテキスト（`using`）+ `throws` + 推論された計算特性（代数的エフェクトなし） | なし*     | throws            | エフェクト (OCaml 5) | IO / エフェクト型 | エフェクト | 仕様    | エフェクト  |
| 第一級非同期                         | あり              | あり          | あり              | あり (OCaml 5)  | IO           | なし         | なし         | なし        |
| 構造化並行性（nursery）              | 組み込み          | tokio クレート | task groups      | lwt / eio       | stm          | なし         | なし         | なし        |
| ケイパビリティに基づく減衰           | 組み込み          | なし          | なし              | なし            | なし         | なし         | なし         | なし        |
| 意味的に誠実な標準ライブラリ名       | あり              | `Vec` 等      | `Array` 等        | `list` / `array`| `[]`         | `List`       | `seq` 等     | `list`      |
| 予約語数                             | 3 コア（束縛位置では 54 個が束縛不可）‡ | 52 | 70+         | 42              | ~50          | ~40          | ~50          | ~40         |
| タグ付きリテラル（`sql#`, `rx#`）    | 40 種以上組み込み§ | なし         | なし              | なし            | TH           | なし         | なし         | なし        |
| 安全性のためのデフォルトゼロコスト   | Tier 1 自動化     | debug_assert  | ARC 省略          | —               | —            | 線形型オプション | —        | —           |
| LLVM 経由のネイティブバイナリ        | あり              | あり          | あり              | あり (flambda)  | GHC→LLVM     | LLVM バックエンド | —       | C へ抽出    |
| 証明証明書                           | あり（cert 戦略） | なし          | なし              | なし            | LH（外部）   | あり         | なし         | あり        |
| Cubical HoTT / パス                  | CoreTerm フラグメント† | なし     | なし              | なし            | なし         | なし         | なし         | なし        |

\* Rust は `async fn` によって非同期を、`const fn` によって純粋性を示しますが、IO や状態などを包含する第一級の*エフェクト*注釈は持ちません。

† Verum のより広い `CoreTerm` は cubical / パス演算を表現します。最小の `.vproof` 計算体系は Π/Σ とその同一型フラグメントをサポートしますが、任意の cubical 導出を検査するわけではありません。ソースからのエラボレーション、証明エクスポート、実行カバレッジはそれぞれ別個に評価する必要があります。[カーネル境界リファレンス](../architecture/trusted-kernel.md)を参照してください。

‡ どこでも予約されるコア予約語は 3 つ（`let`、`fn`、`is`）のみですが、パーサーは変数束縛位置で 54 個のキーワードトークンを拒否します。[キーワードリファレンス](/ja/docs/reference/keywords)を参照してください。

§ 現在の複合リテラルテーブル（`LiteralKind::Composite`）は 70 種類のタグ表記を 43 個の異なるターゲット型にマッピングしており、そのうち現在 `core/` に宣言が存在するのは 16 個です。[Verum vs Rust](#verum-vs-rust) 内の警告を参照してください。

---

## Verum vs Rust {#verum-vs-rust}

**共通の DNA**: システム重視、強い型付け、GC による停止なし、所有権、ゼロコスト抽象化、LLVM コード生成。

### Verum の相違点 {#where-verum-differs}

**篩型が第一級である。** `Int { self > 0 }` は実行時チェック付きのニュータイプではなく、1 つの型そのものです。Rust で最も近いのは `typed-builder`、実行時の `assert!`、あるいは [`kani`](https://model-checking.github.io/kani/) や [`creusot`](https://github.com/creusot-rs/creusot) といった外部ツールです。

**依存型。** `type SizedVec is n: Int, data: [Int; n];` は「長さ `n`、ちょうど `n` 個の `Int` からなるペイロード」を表現し、コンパイラはインデックスアクセスが安全であることを証明できます。Rust の const ジェネリクスには大きな制約があります（依存戻り値型がなく、篩型との連携もありません）。

**コンパイラフェーズとしての SMT 支援検証。** Verum は SMT バックエンドを第一級のコンパイルフェーズとして統合しています。`@verify(formal)` は外部ツールのフックではなく文法そのものです。（実装ではケイパビリティルータの背後にあるソルバアダプタへ証明義務をディスパッチします。）Rust では、SMT ベースの検証はソースを再パースする外部ツールの中に存在します。

**3 層参照。** Verum には `&T`（管理対象、CBGR（ケイパビリティ付き世代参照）チェック付き、`< 15 ns` 設計予算）、`&checked T`（コンパイラによる証明済み、0 ns）、`&unsafe T`（プログラマによる証明済み、0 ns）があります。Rust には `&T`（借用チェック済み、0 ns）と `unsafe`（プログラマによる証明済み）があります。Rust の単一ティアはソースレベルでより制約が強く、CBGR は Rust の借用チェッカが拒否するパターンも許容します。一方で、Rust の単一ティアの方がシンプルでもあります。

**シグネチャにライフタイムを書かない。** CBGR の世代カウンタが、ライフタイムが符号化していたものの大半を吸収します。`fn head<T>(xs: &List<T>) -> &T` には `'a` がありません。これによりシグネチャが簡潔になり、高階のジェネリックコードが格段に書きやすくなります。その代償が CBGR の実行時チェック（Tier 0）です。

**意味的に誠実な標準ライブラリ名。** `Vec`、`String`、`HashMap` ではなく、`List`、`Text`、`Map` を用います。[意味的誠実さ](/ja/docs/foundations/semantic-honesty)を参照してください。

**`@` プレフィックスのマクロ、`!` サフィックスなし。** `@derive(Clone)` が `#[derive(Clone)]` に代わります。`print("x")` は通常の関数です。`f"{x}"` はマクロではなくリテラルです。[メタプログラミング](/ja/docs/language/meta/overview)を参照してください。

**明示的なコンテキスト。** `using [Database, Logger]` が暗黙の環境状態、スレッドローカル、`once_cell` グローバルに代わります。[コンテキストシステム](/ja/docs/language/context-system)を参照してください。

**ケイパビリティ型。** `Database with [Read]` は `Database` の部分型です — 読み取りアクセスのみを必要とする関数が書き込みを行えないことが型レベルで証明されます。Rust にはこれに相当する機能がありません。

**後から継ぎ足したのではなく言語に組み込まれたタグ付きリテラル。** `sql#"..."`、`json#"..."`、`rx#"..."`、`url#"..."`、`d#"2026-04-17"` はコンパイラ自身によって字句解析および型付けされます。Rust で最も近いものは外部マクロやクレートごとの `proc-macro` 駆動の検証です。

:::warning{title="それらの多くはまだ使用可能な値を生成しません"}

現在の `LiteralKind::Composite` パスにおいて、コンパイラは 43 個の異なる型にマッピングされる 70 種類のタグ表記を認識していますが、**それらの型のうち `core/` に存在するのは 16 個であり、27 個は存在しません**。`d#"2026-04-17"` は `DateTime` として型付けされ、`url#"..."` は `Uri` として型付けされますが、どちらも `core/` で宣言されていないため、何もメソッドを呼び出すことができません。`sql#"..."` も同様に存在しない `SqlQuery` として型付けされます。バックエンドの型が存在するタグの中では、`sh#"..."`（`sh`/`shell`/`bash`）は引数エスケープ付きで `ShellCommand.new(...)` へ直接ローワリングされる一方、その他のタグの多くは実行時に依然としてプレーンテキストを保持しています — その文書化された影響は [cookbook/regex](/ja/docs/cookbook/regex) に示されています。

この段落で挙げた 5 つの形式のうち 3 つはその型欠落グループに含まれます。同じ方法でどれでも確認してみてください — 次のコマンドの出力がすべてを物語っています。

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

1 つ目は何も出力せず、2 つ目は宣言を出力します。上記の件数と字句解析は本物ですが、その先に型付きの値が得られるケースはほとんどありません。
:::

### Rust を選ぶべき場面 {#when-rust-is-the-right-call}

- 今日すぐに crates.io エコシステムが必要な場合。
- Rust に成熟した実績がある `no_std` 組み込み開発を行う場合。
- チームがすでに Rust に深く習熟しており、プロジェクトが篩型から大きな恩恵を受けない場合。
- 所有権バグを捕捉しつつ、よりシンプルな型システムを望む場合。

---

## Verum vs Swift {#verum-vs-swift}

**共通の DNA**: ARC スタイルの参照カウントが利用可能（`Shared<T>`）、関数上の `throws` 句、パターンマッチング、プロトコル。

### Verum の相違点 {#where-verum-differs-1}

- **均一な ARC に対する 3 層参照。** Verum の Tier 0 は（ARC ではなく）CBGR であり、`Shared<T>` は存在するもののオプトインです。
- **篩型。** Swift にはありません。
- **型抽象と依存。** Swift の `some P` は具象型を隠蔽しつつその同一性を保ち、`any P` は基底型が変わり得る存在型コンテナです。どちらも Verum の値添字付き Π/Σ 構成要素と同一視すべきではありません。これらは強さの階層ではなく、異なるメカニズムです。[Swift の不透明型とボックス化プロトコル型](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/)を参照してください。
- **SMT 検証。** Swift にはありません。
- **意味的に誠実な標準ライブラリ。** Swift の `Array`、`String`、`Dictionary` は実装寄り（operational-honest）に近いです。
- **3 つのコア予約語。** Swift には 70 以上ありますが、Verum は 3 つのコア予約語（`let`、`fn`、`is`）を予約しており、変数束縛位置では 54 個のキーワードトークンが束縛不可となっています（[キーワードリファレンス](/ja/docs/reference/keywords)を参照）。

### Swift を選ぶべき場面 {#when-swift-is-the-right-call}

- iOS / macOS 開発。
- ARC の予測可能性と Apple エコシステムを求める場合。

---

## Verum vs OCaml {#verum-vs-ocaml}

**共通の DNA**: ML 系譜の構文骨格、パターンマッチングを伴うバリアント、型推論、高速なコンパイル、関数型ファーストの表現力。

### Verum の相違点 {#where-verum-differs-2}

- **所有権と参照。** OCaml には統一的な GC がありますが、Verum には GC なしの 3 つの参照層があります。
- **篩型。** OCaml にはありません。
- **依存型。** OCaml には GADT がありますが、Σ/Π/パス型はありません。
- **代数的エフェクトとコンテキストの比較。** OCaml 5 には再開可能なハンドラとファイバベースのスタック切り替えを伴う代数的エフェクトがあります。Verum には**ケイパビリティに基づくコンテキスト**（`using [...]`）と明示的な `throws` があり、これは意図的に設計されたより軽量な代替手段です。コンテキストはタスクローカルストレージ上の vtable ディスパッチ（約 5〜30 ns）であり、`resume` をサポートしない代わりに、すべての呼び出しでエフェクト操作のコストを支払うこともありません。このトレードオフの詳細は[言語 → コンテキストシステム → コンテキストではないもの](/ja/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects)で説明されています。
- **並行性。** Verum は構造化並行性（`nursery`）と `select` をネイティブで提供しますが、OCaml は `eio` / `lwt` ライブラリに依存します。
- **証明 DSL。** OCaml にはありませんが、Verum は定理とタクティクスを統合しています。

### OCaml を選ぶべき場面 {#when-ocaml-is-the-right-call}

- OCaml が名高いタイトなネイティブコードのコンパイルループが必要な場合。
- ライブラリプリミティブとして代数的エフェクトを使いたい場合。
- 問題が GC 上で綺麗に分解でき、きめ細かいメモリ制御を必要としない場合。

---

## Verum vs Haskell {#verum-vs-haskell}

**共通の DNA**: 強く表現力豊かな型システム、デフォルトで純粋志向、型クラス（Verum では*プロトコル*）。

### Verum の相違点 {#where-verum-differs-3}

- **エフェクトと依存関係。** Haskell の `IO` は明示的な順序付けを伴うアクションを表現し、Verum の `using [...]` は必要なコンテキストケイパビリティを公開します。依存関係へのアクセスとエフェクト合成は異なる契約です。表現力が等価であると主張するには、振る舞い・エフェクト・ハンドラを保存する定義された変換が必要になりますが、ここではそのような変換は確立されていません。[Haskell I/O セマンティクス](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)および [Verum コンテキストシステム](/ja/docs/language/context-system)を参照してください。
- **遅延評価。** Haskell はデフォルトで遅延評価です。Verum は正格評価であり、遅延データ構造はオプトインです。
- **メモリモデル。** Haskell には GC があります。Verum には 3 つの参照層があります。
- **SMT / 検証。** Haskell は LiquidHaskell（アドオン）に依存しますが、Verum は SMT を第一級のフェーズとして統合しています。
- **証明 DSL。** Haskell には統合された証明言語がありませんが、Verum には定理とタクティクスがあります。
- **型レベルプログラミング。** GHC の `DataKinds` は適切なデータ型をカインドへ昇格させ、型族が型レベル関数をサポートします。Verum は依存関数および依存ペアの構成要素を公開しており、そのより広い cubical 表現には上述のフラグメント境界があります。これらの事実だけでは、言語全体間の包含関係は一切確立されません。[GHC データ型昇格](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html)を参照してください。

### Haskell を選ぶべき場面 {#when-haskell-is-the-right-call}

- チームが遅延関数型の世界で力を発揮できる場合。
- 既存の Hackage エコシステムが必要な場合。

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

これらのシステムは依存型と、証明構築と証明検査の分離を共有しています。それらの計算体系、ランタイムモデル、サポートされるライブラリは異なっており、機能チェックリストは数学的強さのランキングではありません。

### Lean の実際のベースライン {#lean-s-actual-baseline}

Lean はプログラミング言語と形式的推論を結合しています。そのカーネルは明示的な項を検査し、Rust や Lean で書かれた独立したチェッカー実装が存在します。したがって複数のチェッカーを持つことは共有されたエンジニアリング手法であり、Verum だけの排他的な利点ではありません。[Lean のカーネルリファレンス](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

Lean はまた、証明での使用に対する明示的な制限付きで、実行可能な `partial` および `unsafe` 定義もサポートしています。アプリケーションコードにおける一般再帰は、すべてのプログラムが全関数であると証明されることを要求しません。[Lean の再帰リファレンス](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/)。

どちらのシステムにおいても、証明を受理することと、その命題が著者の意図した意味を持っているかを確立することとは別の検査です。インポートされた公理やネイティブ評価の信頼も、選択されたプロファイルに属します。[Lean 証明の検証](https://lean-lang.org/doc/reference/latest/ValidatingProofs/)。

### Verum の具体的な方向性 {#verum-s-concrete-direction}

Verum はシステムプログラミング、メモリ/参照規律、契約、および証明成果物を 1 つの言語プラットフォームに結びつけることを目指しています。その有用な拡張点は具体的です。

| メカニズム | 現在のサーフェス | 必要な境界 |
|---|---|---|
| 証明項リプレイ | 閉じた Π/Σ/同一型証明書 | 正確な計算体系、検査対象命題、サポート対象ソースブリッジを明示する |
| 複数の検査戦略 | 直接検査および NbE 検査、さらにマニフェストポリシー | 共有依存と不完全な結果を保持する |
| 基礎理論インベントリ | 引用分類および既知の競合チェック | 分類は解釈を構築したり無矛盾性を証明したりするものではない |
| 理論の相互運用性 | エクスポートおよびフレームワーク帰属 | 命題の足場と翻訳された導出を分離する |
| アプリケーション検証 | 契約、ソルバルーティング、実行ツール群 | ソルバ信頼と実行時保存義務を特定する |

[カーネル境界リファレンス](../architecture/trusted-kernel.md)は、それらのインターフェースが何を確立するかを規定しています。[ソースブリッジ](../verification/knowledge-systems.md#source-to-goal-boundary)は、型とスコープを忠実に翻訳できない AST 形式を明示的に拒否します。これは手動で供給された形式項を受理することとは別個です。これらの組み合わせは[知識システム統合](../verification/knowledge-systems.md)にとって価値があります。すなわち、仮定、証拠、および実行可能動作をまとめて可視状態に保つことができます。これにより、別の証明器よりも高い健全性、より強い基礎理論、より優れた性能、あるいは完全な機能パリティが確立されるわけではありません。

### ツールの選択 {#choosing-a-tool}

あなたのプロジェクトが依存する数学をすでに形式化している証明器とライブラリを使ってください。Verum の評価は、そのアプリケーション言語統合と明示的な検証インターフェースが具体的なエンジニアリング上の問題を解決する場合に行い、実際のワークロード上で該当するバックエンドと証明フラグメントを確認してください。どちらの選択も、他方のシステムを理論的限界として扱う必要はありません。

---

## Verum vs F\* {#verum-vs-f}

**共通の DNA**: 篩型、SMT 駆動検証、実用的検証への注力。

### Verum の相違点 {#where-verum-differs-4}

- **自動化インターフェース。** Verum はソルバルーティングと検証モードを公開しています。F\* は SMT 自動化とプログラム可能な Meta-F\* タクティクスを組み合わせており、ソルバ選択だけで両者の証明能力を順位付けすることはできません。サポートされるゴール、保持される証拠、信頼境界を比較してください。[F\* タクティクス](https://fstar-lang.org/tutorial/book/part5/part5_meta.html)を参照してください。
- **システム統合。** Verum は言語プラットフォーム内部で 3 層参照モデルを開発しています。F\* には複数の抽出ルートと、並行コード向けの Pulse を含む検証済み命令型プログラミング機能があります。それらのメモリ保証と並行性保証は、単に出力言語だけでなく、選択されたソースフラグメントと抽出パスに依存します。
- **Cubical 表現。** Verum のより広い `CoreTerm` には cubical 演算が含まれています。これは具体的な拡張サーフェスであり、任意の cubical HoTT 証明が最小チェッカーに受理されたり、あらゆるバックエンドを通じて翻訳されたりするという主張ではありません。
- **ツール群。** Verum は LSP と対話型ツールを提供します。F\* はインクリメンタルな対話型開発を含め Emacs と VS Code の両方をサポートしています。該当するエディタとワークフローを直接評価してください。[公式 F\* 概要](https://github.com/FStarLang/FStar/blob/master/README.md)がエディタサポート、抽出、および Pulse について説明しています。

### F\* を選ぶべき場面 {#when-f-is-the-right-call}

- Low\* ターゲットのシステムコード（暗号、ネットワークスタック）を書いており、既存の F\* 標準ライブラリと証明が本質的な基盤となっている場合。
- すでに F\* エコシステムに深く関わっている場合。

---

## Verum vs Dafny {#verum-vs-dafny}

**共通の DNA**: 篩型、SMT 駆動検証、開発者指向の検証。

### Verum の相違点 {#where-verum-differs-5}

- **ランタイム統合。** Dafny は選択されたコンパイルバックエンドを使用し、Verum は 3 層参照を備えたランタイムを開発しています。ターゲットワークロードに対する具体的な割り当ておよび検証契約を比較してください。
- **コレクション。** Dafny の列、集合、写像は言語で定義された意味論を持つ数学的な値型です。それらのコンパイルされた表現は、ホストコレクションの薄いラッパに還元されるわけではありません。Verum の命名上の選択は API の設計方針であり、より強い数学的保証ではありません。
- **余帰納法（Coinduction）。** Dafny は余帰納的データ型（coinductive datatypes）と最大補題（greatest lemmas）をサポートします。これらの機構は Verum のより広い表現における cubical / パス構築子とは異なるものであり、どちらも他方の代替にはなりません。
- **証明開発。** Dafny は SMT による解消と、明示的な補題、帰納法、アサーション、`assert ... by` ブロック、および `calc` 証明を組み合わせています。Verum の検証モードは検査ポリシーと自動化を設定するものであり、モード名の数を数えても証明の表現力は測れません。有用な比較とは、同じ証明義務に対して証明構造、仮定、および再現可能な証拠を追跡することです。

これらの Dafny の機構は[リファレンスマニュアル](https://dafny.org/dafny/DafnyRef/DafnyRef)で規定されています。

### Dafny を選ぶべき場面 {#when-dafny-is-the-right-call}

- .NET または JVM との緊密な統合が必要な場合。
- 実戦投入された教育ツールキットが欲しい場合 — オンラインプレイグラウンドは検証のオンボーディングに非常に優れています。

---

## Verum vs Zig {#verum-vs-zig}

**共通の DNA**: システム重視、明示的な制御、comptime（Verum の `meta`）、隠れた割り当てなし。

### Verum の相違点 {#where-verum-differs-6}

- **型。** Verum には篩型と依存型がありますが、Zig にはありません。
- **検証。** Verum にはコンパイルフェーズとしての SMT 検証がありますが、Zig は実行時テストと `unreachable` に依存します。
- **所有権。** Zig には所有権がなく、プログラマがアロケータを明示的に管理します。Verum には CBGR + 3 つの層があります。
- **非同期。** Zig は 0.11 で非同期を削除しました。Verum の非同期は構造化並行性ファーストです。
- **予約語数。** Verum は 3 つのコア予約語を予約しており（束縛位置では 54 個が束縛不可。[キーワードリファレンス](/ja/docs/reference/keywords)を参照）、Zig は約 40 です。

### Zig を選ぶべき場面 {#when-zig-is-the-right-call}

- あらゆる境界で手動のアロケータ制御を行いたい場合。
- Verum よりも小さな言語を求めている場合。
- Zig の C 互換性ストーリーが必要な場合。

---

## Verum vs Go / Java / Kotlin / サーバー向け Swift / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum は直接競合しているわけではありません。これらの言語は異なる優先事項 — 高速なイテレーション、マネージドランタイム、広範なエコシステム、産業用ツール群 — をターゲットにしています。Verum は習得が難しく、初期の記述速度も遅くなります。

問われるべきなのは、出荷するコードに備える不変条件がその学習コストに見合うかどうかです。検証されていない CRUD サービスは、検証された CRUD サービスと比べて壊滅的に劣るわけではありません。しかし検証されていない合意形成アルゴリズムは、時として*壊滅的*になり得ます。それに応じて選択してください。

---

## Verum を選ぶべき場面 {#when-verum-is-the-right-call}

- **安全性が極めて重要なシステム**: カーネル、ハイパーバイザ、暗号、合意形成、トランザクションプロセッサ。
- **1 つのオフバイワンが CVE を意味するプロトコル実装**。
- **市場投入までの時間よりも正確性が優先される金融システム**。
- **真のコンパイル性能*と*真の証明の両方を必要とする研究プロジェクト**。
- **形状の不変条件が不可欠なデータパイプラインおよび ETL**（[cookbook/shape-safe](/ja/docs/cookbook/shape-safe) を参照）。
- **現在** `// SAFETY: ...` **と書いていて、ソルバがそれをチェックしてくれればよいのにと感じているあらゆる場所**。

## Verum が不向きな場面 {#when-verum-is-the-wrong-call}

- Verum エコシステムにまだ存在しないクレート / パッケージが必要であり、移植コストが見合わない場合。
- チームが篩型について推論する準備ができていない場合（スキップすることもできますが、それでは価値の半分が失われます）。
- ドメインの正確性予算が学習投資を正当化しない場合（手早いプロトタイプ、スクリプト、使い捨てツール）。
- .NET / JVM / JS プラットフォーム固有のマネージドランタイム機能が必要な場合。

---

## 関連項目 {#see-also}

- **[設計原則](/ja/docs/foundations/principles)** — Verum が強制する 10 のエンジニアリング原則。
- **[意味的誠実さ](/ja/docs/foundations/semantic-honesty)** — 標準ライブラリを形作る命名哲学。
- **[段階的検証](/ja/docs/foundations/gradual-verification)** — Verum を Rust と Coq の両方から際立たせる 13 の戦略ラダー。
- **[Rust / TypeScript / Go からの移行](/ja/docs/migrating/from-rust)** — 具体的な翻訳ガイド。
