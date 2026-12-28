---
sidebar_position: 1
title: FAQ
description: インストール前に気になる疑問への回答集。
locale: "ja"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/ja/docs/guides/faq"
---

# よくある質問（FAQ） {#frequently-asked-questions}

## クイックスタート {#quick-start}

篩型（`MetricValue`）、セマンティックコレクション（`List<T>`）、およびデフォルトの Tier 0 借用参照（`&List<MetricValue>`）を組み合わせた、最小限の実行可能な例です：

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## 言語 {#language}

### 現在の安定性はどの程度ですか？ {#what-is-the-current-stability}

ドキュメント化されたコア機能セット（篩型、依存型、Cubical HoTT、SMT 検証、VBC（Verum バイトコード）インタプリタ、LLVM AOT）はすべて実装されており、適合性スイートで検証されたうえで単一の `verum` バイナリとして提供されています。新しい機能（Cubical 正規化や MLIR GPU）の周辺には荒削りな部分が残っています。
アーリーアダプターとしての試行錯誤が伴うことをご了承ください。

### 実行速度はどのくらいですか？ {#how-fast-is-it}

LLVM-AOT ビルドでは **ネイティブ C と同等の性能水準（1×）** を維持しており、同等を下回るワークロードは許容される範囲ではなく、解消すべき不具合として扱われます。
[CBGR（ケイパビリティ付き世代参照）モデル](/ja/docs/language/cbgr) は、昇格されなかった Tier-0 参照外しに対して **15 ns 未満** の設計目標を掲げており、ほとんどのコードでは目に見えず、エスケープ解析が参照を `&checked T` へ昇格させた箇所では完全に除去（`0 ns`）されます。

### 組み込み・ベアメタル開発に使えますか？ {#can-i-use-it-for-embedded-bare-metal-work}

はい。標準ライブラリはフリースタンディングおよび最小ターゲットを `@cfg(runtime = "embedded")`（スタックのみ、ヒープなし）と `@cfg(runtime = "none")`（ランタイムなし、`core/sys/no_runtime.vr`）で分離しています。`verum.toml` では `[runtime]` が `runtime = "..."` という文字列キーを取るのではなくランタイムの振る舞い（`cbgr_mode`、`async_scheduler`、`heap_policy` など）を設定します — 正確なプロファイル一覧と現在の CLI セレクタの制限については [ランタイムティアとプロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles) を参照してください。
生成された AOT プログラムは、Linux/FreeBSD では直接システムコールを、macOS では libSystem を、Windows では kernel32/ntdll を、組み込みターゲットではベアメタル機構を必要とします。
ネイティブ実装のギャップがまだ残っているため、フリースタンディング環境へのデプロイに成果物を利用する前に [AOT libc 非依存ステータス](/ja/docs/architecture/no-libc-architecture) を確認してください。ホスト CLI とインタプリタには別途クリーン OS 互換性要件があり、libc を使用する場合があります。

### ガベージコレクションはありますか？ {#does-it-have-garbage-collection}

ありません。メモリモデルは CBGR であり、一意所有権（`Heap<T>`）、アトミック参照カウントによる共有（`Shared<T>`）、そして参照外し時に世代カウンタを検査する（`< 15 ns` 設計目標、エスケープ解析による昇格時は `0 ns`）借用参照（`&T`）で構成されます。GC による停止時間（ポーズ）はありません。

### 非同期処理（async）はどうなっていますか？ {#what-about-async}

第一級機能として組み込まれています。`async fn`、`.await`、ワークスティーリングエグゼキュータ、非同期チャネル・ブロードキャスト・セマフォ、`nursery` による構造化並行性、キーワード式としての `select` を備えています（`core.sync` の同期型 `Mutex` および `RwLock` も併設されています）。詳細は [async](/ja/docs/stdlib/async) を参照してください。

### Windows / macOS / Linux で動作しますか？ {#does-it-work-on-windows-macos-linux}

3 つすべてに加え、WASM、組み込み、no-runtime 環境で動作します。iOS および Android ターゲットはまだサポートされていません。

---

## 検証 {#verification}

### これは定理証明器ですか？ {#is-this-a-theorem-prover}

定理証明器レベルの証明も*可能*ですが（[証明](/ja/docs/verification/proofs) を参照）、必ずそれを使う必要はありません。
ほとんどのコードは [篩型](/ja/docs/language/refinement-types) と `@verify(formal)` を組み合わせて使っており、「定理証明」というよりも「非常に強力な型チェック」に近い感覚で扱えます。

### すべてを証明しなければなりませんか？ {#do-i-have-to-prove-everything}

いいえ。検証は段階的な [スペクトラム](/ja/docs/foundations/gradual-verification) になっています。
`application` および `systems` プロファイルのデフォルトは `runtime` です（一方、`research` プロファイルでは `dev`/`test` で `formal`、`release` で `certified` がデフォルトになり、`[verify].default_strategy` のデフォルトは `"formal"` です）。重要な箇所にだけ `@verify(static)` や `@verify(formal)`、あるいはそれ以上の検証レベルを選択的に適用できます。

### どの SMT ソルバを使用していますか？ {#which-smt-solver-does-it-use}

言語レイヤはバックエンド非依存です。ツールチェーンはケイパビリティルータの背後にソルバアダプタ群を同梱しており、理論ごとに（LIA / ビットベクトル / 配列 対 文字列、非線形算術、SyGuS、有限モデル探索など）異なるアダプタへルーティングされます。`@verify(thorough)` ではそれらを跨いでクロス検証を行います。
詳細は [SMT ルーティング](/ja/docs/verification/smt-routing) を参照してください。

### ソルバがタイムアウトした場合はどうなりますか？ {#what-happens-when-the-solver-times-out}

デフォルトでは 1 つの証明義務あたり 10 秒（`solver_timeout_ms = 10000`）です。タイムアウト時はフォールバックとして別のソルバで再試行します。`verum.toml` の `[verify]` における `solver_timeout_ms` や、名前付きプロファイル `[verify.profiles.<name>]`（`--verify-profile <name>` で選択。なお、`[verify.modules.*]` は将来の拡張を見据えてパースされますが、ディスパッチにはまだ接続されていません）で設定可能です。

### 外部ライブラリの証明を再検証せずに検査できますか？ {#can-i-check-proofs-of-an-external-library-without-re-verifying}

はい、Proof-Carrying Code（証明付きコード）により可能です。VBC アーカイブは証明義務に対する `ProofCertificate` を埋め込んでおり、利用側はコンパイラ全体を実行することなくオフラインでバンドルを検証できます。詳細は [proof → PCC](/ja/docs/stdlib/proof#proof-carrying-code-pcc-vr) を参照してください。

---

## 型 {#types}

### 篩型は本当に実行時コストゼロですか？ {#do-refinement-types-really-have-zero-runtime-cost}

はい。すべての篩は型チェック後に消去されます。実行時の値は単なる `Int`（あるいはその基底型）そのものです。

### ドメインモデリングに使えますか？ {#can-i-use-them-for-domain-modelling}

それが主な用途です。

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

メールアドレスなどの本格的な正規表現フォーマットについては、境界で `core.text.regex.Regex.new` を用いて検証し、結果をニュータイプにラップしてください。[篩型パターン](/ja/docs/cookbook/refinements) を参照してください。

### `List<T>` と `Vec<T>` の違いは何ですか？ {#what-s-the-difference-between-list-and-vec}

Verum に `Vec` はありません。[意味的誠実さ（Semantic honesty）](/ja/docs/foundations/semantic-honesty) に基づき、型はメモリレイアウトではなく意味を表します。`List<T>` は「順序付きコレクション」という意味です。デフォルト実装は連続領域に伸縮するバッファですが、将来別の実装に変わってもソースコードを変更する必要はありません。

### 低レベルのアンセーフな処理も書けますか？ {#can-i-still-do-unsafe-low-level-stuff}

はい。`&unsafe T`、`*const T`、`*mut T`、`*volatile T`、`unsafe fn`、`extern "C"` ブロックが用意されています。FFI、メモリマップド I/O、アロケータ実装、および `core.mem` 内のプリミティブに使用されます。

---

## ツールチェイン {#tooling}

### IDE サポートはありますか？ {#ide-support}

LSP 3.17 に完全対応しています。VS Code 拡張（[Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)）、Neovim 設定、Emacs `lsp-mode` 設定が [インストールガイド](/ja/docs/getting-started/installation) に掲載されています。
反例付きのリアルタイム診断、補完、インレイ型ヒント、CBGR 参照ティアのヒント、篩のヒント、クイックフィックスといった機能を提供します。

### デバッガはありますか？ {#debugger}

`verum dap` が Debug Adapter Protocol を実装しています。DAP 対応の任意のフロントエンド（VS Code、nvim-dap、IntelliJ）で動作します。

### パッケージレジストリはありますか？ {#package-registry}

`verum package publish`、`search`、`install` はプロジェクトの `[registry].index` URL を使用します。レジストリサービスおよび公開からビルドまでの一貫したワークフローは現在開発中です。ソース公開ではバージョン指定されたレジストリ依存関係を受け付けますが、ローカル依存および Git 依存は公開前に明示的に置き換える必要があります。CLI マニフェストは IPFS 依存関係フィールドを拒否します。サポートされているコマンドと制限事項については [Cog パッケージ](/ja/docs/tooling/cog-packages) を参照してください。

### C を呼び出す単一バイナリをビルドできますか？ {#can-i-write-one-binary-that-calls-out-to-c}

はい。境界契約（事前条件、メモリ効果、スレッド安全性、所有権移転、エラープロトコル）を伴う `extern "C"` ブロックを使用します。
詳細は [FFI](/ja/docs/language/ffi) を参照してください。

### `cargo add` に相当するコマンドはどれですか？ {#where-s-cargo-add}

`verum deps add <dep>` です。ツールチェインのコマンド一覧は [CLI リファレンス](/ja/docs/reference/cli-commands) を参照してください。

---

## 学習 {#learning}

### どこから始めればよいですか？ {#where-do-i-start}

1. [インストール](/ja/docs/getting-started/installation)（`curl ... | sh`）。
2. [Hello, World](/ja/docs/getting-started/hello-world)（5 分）。
3. [言語ツアー](/ja/docs/getting-started/tour)（10 分）。
4. 目的のタスクに近い [クックブックのレシピ](/ja/docs/cookbook) を 1 つ選ぶ。
5. *なぜそうなっているか* を理解したくなったら [設計思想](/ja/docs/foundations/principles) を読む。

### Rust / TypeScript / Go を知っています。早見表はありますか？ {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Rust からの移行](/ja/docs/migrating/from-rust)
- [TypeScript からの移行](/ja/docs/migrating/from-typescript)
- [Go からの移行](/ja/docs/migrating/from-go)

### 高度な機能を学ぶ推奨順序はありますか？ {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **篩型** — あらゆる場所で使われるため、ここから始めます。
2. **コンテキストシステム** — `using [...]` がグローバル変数を置き換えます。
3. **構造化並行性** — `nursery`、`select`。
4. **3 つの参照ティア** — 最初は CBGR を意識する必要はありません。性能が重要になったときに `&checked T` へ昇格させます。
5. **`@verify(formal)`** — 重要な関数 1 つに注釈を付けて、ソルバが何を指摘するか見てみます。
6. **依存型 / Cubical** — 具体的な必要が生じたときに手を伸ばしてください。

---

## 設計 {#design}

### なぜ `null` がないのですか？ {#why-no-null}

デフォルトで null を許容する設計は「10 億ドルの過ち」につながるからです。
`Maybe<T>` によって「値の不在」が明示的なケースとなり、コンパイラがその処理を強制します。

### なぜ参照に 3 つのティアがあるのですか？ {#why-three-reference-tiers}

単一のティアだけでは、常にチェックコストを払う（`< 15 ns` 設計目標 — 小さいもののホットループでは無償ではない）か、常にゼロコストにする（デフォルトとしては危険すぎる）かの二択になってしまうからです。
エスケープ解析が安全性が証明可能な場合に `&T` を `&checked T` へ自動昇格させるため、人間は書きやすさを保ったまま、作業をコンパイラに任せられます。

### マクロに `!` ではなく `@` を使うのはなぜですか？ {#why-not-for-macros}

`!` は論理否定（NOT）および never 型のために予約されているため、Verum ではコンパイル時構文（`@derive`、`@cfg`、`@verify`、および `@sql_query` などのユーザー定義マクロ）に一貫して `@` プレフィックスを使用し、一方で `print(...)` や `assert(...)` のような組み込み操作は通常の関数、`f"..."` はフォーマットリテラルとなっています。

### パッケージマネージャを `cog` と名付けたのはなぜですか？ {#why-name-the-package-manager-cog}

「package」は意味が多義的すぎ、「crate」はすでに使われており、そして **cog（歯車）** は他の部品と噛み合ってより大きな機械を動かす存在だからです。この比喩は名前にふさわしい働きをしています。

### なぜラテン語なのですか？ {#why-latin}

*Verum* とは「真実」を意味します。この言語は、プログラムに関する真実を機械的に検証可能にすることを軸に構築されています。そして、見つけられる限り最も短く印象的な名前でもありました。

---

## 関連項目 {#see-also}

- **[トラブルシューティング](/ja/docs/guides/troubleshooting)** — うまくいかないときの手引き。
- **[ベストプラクティス](/ja/docs/guides/best-practices)** — 経験豊富なユーザーのコード構成法。
- **[設計思想](/ja/docs/foundations/principles)** — 設計の根拠。
