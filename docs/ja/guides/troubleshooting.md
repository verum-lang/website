---
sidebar_position: 4
title: トラブルシューティング
description: よくあるエラーとその解決方法。
locale: "ja"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/ja/docs/guides/troubleshooting"
---

# トラブルシューティング {#troubleshooting}

よくある失敗に対する簡潔な対処法です。特定の診断コードについては `verum explain E####`（たとえば `verum explain E310` や `verum explain E0601`）を実行してください。

## クイックスタート {#quick-start}

直和型のすべてのバリアントに対して `match` 式を網羅的に保ち、コンパイラが `E0601` を発生させないようにします。

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## クイックトリアージ — 症状からコマンドへ {#symptom-to-command}

| 症状 | 最初に実行するコマンド | 得られる情報 |
|---|---|---|
| 構文、mount、または型エラー | `verum check` | コード生成やリンクなしの高速なフロントエンド診断 |
| 見慣れないエラーコード（`E####` / `W####`） | `verum explain E####` | ルール解説、最小再現コード、修正パターン |
| 篩条件 / `requires` / `ensures` 違反 | `verum verify`（または `verum verify --dump-smt <DIR>`） | 具体的なソルバ反例を表示し、必要に応じて `.smt2` クエリをダンプ |
| `&checked T` エスケープエラー（`E310`）または意図しない CBGR チェック | `verum analyze --escape` | 参照が Tier 0 に留まった理由を示すエスケープ解析レポート |
| コンパイラのクラッシュまたは内部エラー報告 | `verum diagnose show` | キャプチャされたローカルのクラッシュバンドルとブレッドクラムを調査 |
| ツールチェーン、リンカ、またはターゲット環境の問題 | `verum doctor` | ツールチェーンの健全性、ターゲット、環境パスをチェック |

## ビルドエラー {#build-errors}

### 篩条件またはコントラクトの違反 {#refinement-or-contract-violation}

`verum verify` が事後条件または篩の証明責務の違反を検出すると、rustc 風のコンパイルエラーブロックではなく、失敗した証明責務と反例を含む関数ごとの検証レポートを出力します。診断出力のキャプチャ例については、[ツール → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください。

呼び出し箇所で事前条件または篩の証明責務を満たすには、次のいずれかを行います。
1. 呼び出し前にガードで値を絞り込む（`if input != 0 { divide(10, input) }`）、*または*
2. 呼び出し元のパラメータに篩型を引き継ぐ（`input: Int { self != 0 }`）。

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

エスケープ解析が `&checked T` 参照がその対象の生存期間内に留まることを証明できませんでした（または競合する借用やムーブ後の使用を検出しました）。次のいずれかを行ってください。
1. マネージドな `&T` 参照を使い、CBGR チェックを受け入れる（警告 `W1009` は Tier 0 に留まった参照を示します）。*または*
2. 参照の対象がローカルかつ非エスケープであることを証明できるよう、呼び出し構造を見直す。

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

不足している分岐アームを追加してください。コンパイラは `match` 式で網羅されていないパターンを報告します。

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

`mount` パスのスペルミスか、依存関係が `verum.toml` に宣言されていません。`verum check` を実行してください — コード生成の前にインポートとモジュール解決を検証します。

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

プラットフォームにリンカがありません。Debian/Ubuntu の場合は `apt install build-essential`、Arch の場合は `pacman -S base-devel`、macOS の場合は `xcode-select --install` を実行してください。

## 検証に関する問題 {#verification-issues}

### 「検証エンジンがタイムアウトした」 {#the-verification-engine-timed-out}

`verum.toml` では、`[verify].solver_timeout_ms` のデフォルトは `10_000` ms（10 秒）で、戦略ごとの倍率（`fast` 0.3×、`thorough` 2×、`certified` 3×、`synthesize` 5×）が適用されます。CLI では `verum verify --timeout` のデフォルトが `120` 秒です。タイムアウトの主な原因は次のとおりです。

- 非有界な限量子: `forall x: Int. P(x)` → `forall x in 0..n. P(x)` のように範囲を限定してください。
- 高度な非線形性: `@verify(thorough)` に引き上げるか、`verum verify --solver portfolio` を実行して複数の検証戦略を試してください。
- 古いキャッシュ結果: `verum clean` を実行して再試行してください。

プロジェクト単位で増やす場合は `verum.toml` で設定します。

```toml
[verify]
solver_timeout_ms = 30_000
```

### 「検証バックエンド間で証明責務の判定が不一致になった」 {#verification-backends-disagreed-on-obligation}

デュアルエンジン相互検証（`@verify(reliable)` または `@verify(certified)`）で、独立した 2 つのバックエンドの判定が食い違いました。調査できるよう、失敗したソースに加えて検証トレースとダンプしたクエリを取得してください。

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### 「証明責務が真であることは分かるが、自動検証では証明できない」 {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

3 つの手段があります。
1. **純粋なヘルパー述語を追加して**主要な性質に名前を付けます。検証器が都度再導出する代わりに、その断片を再利用できるようになります。
2. 証明ブロック内で **`have` を使ってヒントを与えます**:
   `have h: x < y by auto;`。
3. **`@verify(proof)` にアップグレードし**（エクスポート可能な証明証明書も必要な場合は `@verify(certified)`）、タクティク証明を明示的に記述します。

### "Cannot reflect a reflected function — NotReflectable"（リフレクション不可） {#cannot-reflect-a-reflected-function-notreflectable}

関数が健全性ゲート（純粋 + 全域 + 閉じた式）に違反しました。以下を確認してください。
- 純粋（Pure）: IO、ミューテーション、コンテキストを使用しないこと。
- 全域（Total）: すべての入力を網羅すること。再帰には `decreases` メジャーを使用してください。
- 閉じた式（Closed）: 環境から自由変数をキャプチャしないこと。

[篩型リフレクション → 制限事項](/ja/docs/verification/refinement-reflection)を参照してください。

## 実行時の問題 {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR（ケイパビリティ付き世代参照）がダングリング参照、または無効な世代／エポックヘッダを捕捉しました。`UseAfterFreeError` には以下が含まれます。
- 対象の型名（`type_name`）。
- 期待される世代とエポック（`expected_gen`、`expected_epoch`）と、実際に観測された `(actual_gen, actual_epoch)` のペア（`actual`）。
- 診断用の説明（`description`）。

これは通常、`&unsafe T` が対象の生存期間を超えて保持されたこと、ハンドルがまだ生存している間にアリーナがリセットされたこと、あるいは参照が割り当ての生存期間を超えたことを示します。すべての `&unsafe` ブロックの `SAFETY` コメントを見直し、主張している不変条件が実際に成り立っているか確認してください。

### "stack overflow"（スタックオーバーフロー） {#stack-overflow}

深い再帰です。次のいずれかを行ってください。
- 明示的なワークリストを使った反復処理に書き換えます。
- `verum.toml` でスポーンされたタスクのスタックサイズを増やします:
  `[runtime] task_stack_size = 4_194_304`（0 は OS のデフォルトを使用）。
- 相互再帰の呼び出し連鎖にはトランポリン / 継続渡しスタイル（CPS）を使用します。

### "attempt to panic during panic"（パニック中のパニック） {#attempt-to-panic-during-panic}

プロセスがすでにアンワインドしている最中にデストラクタ（`fn drop`）がパニックしました。`drop` は失敗しないようにしてください — 内部でエラーを握りつぶすかログに記録し、伝播させないでください。

### "nursery task panicked"（nursery タスクのパニック） {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

`on_error: cancel_all` の場合、兄弟タスクはキャンセルされ、nursery は `NurseryError.Panic(msg)` を返します。パニックから回復可能であれば `recover { NurseryError.Panic(msg) => ... }` で捕捉し、そうでなければ伝播させてください。

## パフォーマンスの問題 {#performance-issues}

### 「ホットループが遅い」 {#my-hot-loop-is-slow}

`verum analyze --escape` を実行して CBGR の昇格率を確認し、個々の参照がなぜ Tier 0 に留まっているかを調べます。

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

昇格率が低いということは、ほとんどの `&T` 参照が実行時チェックを行っていることを意味します。選択肢は次のとおりです。
1. たとえばローカルのコレクションやスライス上の反復処理にするなど、参照がエスケープしないようリファクタリングします。
2. 明示的に `&checked T` を要求します。なぜ安全性を証明できないのかをコンパイラが報告してくれます。
3. ホットであることが実証された内側ループでは、`// SAFETY: ...` による正当性説明とともに `&unsafe T` を使用します。

### 「ビルドが遅い」 {#build-is-slow}

```bash
verum build --timings
```

を実行するとフェーズごとの所要時間が表示されます。主な原因は次のとおりです。
- 多くの `@verify(formal)` 関数を含む大きなファイルでのコントラクトと篩型の検証: 形式検証を重要な関数に絞り込むか、`verum.toml` で名前付きプロファイル `[verify.profiles.<name>]` を定義し、`verum verify --verify-profile <name>` で選択してください。
- 大きな cog での AOT LLVM コード生成: `[profile.release]` で `codegen_units` を増やしてください（並列度が上がり、ユニットをまたぐインライン化はわずかに減ります）。

### 「リリースバイナリが大きすぎる」 {#release-binary-too-large}

`verum.toml` でリリース最適化と LTO を調整します。

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

ビルド時に CLI フラグでシンボルをストリップします。

```bash
verum build --release --lto full --strip
```

`verum build --emit-vbc` で VBC をダンプし、出力された `.vbc.txt` の逆アセンブリを調べて肥大化した関数がないか確認してください（マクロ展開の膨張がよくある原因です）。

## ツールチェーンの問題 {#toolchain-issues}

### インストール後の "verum: command not found" {#verum-command-not-found-after-install}

インストーラはバイナリを `~/.verum/bin` に配置します。`PATH` に追加してください。

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found"（verum.toml が見つからない） {#verum-toml-not-found}

プロジェクトディレクトリの外で `verum build` を実行しています。プロジェクトディレクトリへ `cd` するか、プロジェクトパス（または `.vr` ファイル）を位置引数として渡してください: `verum build path/to/project`。

### 「LSP が応答しない」 {#lsp-not-responding}

エディタで Verum Language Server の出力チャネルを確認してください（例: VS Code では「出力 → Verum Language Server」、Neovim では `:LspLog`）。主な原因は次のとおりです。
- `PATH` 上の `verum` バイナリが誤っている。`verum --version` を確認してください。
- `verum.toml` のないワークスペースを開いている。LSP にはプロジェクトルートが必要です。
- 巨大なプロジェクトを初めて開いた直後。初期インデックス作成には数十秒かかることがあります。

### 「`@verify(proof)` または `@verify(certified)` には証明項が必要」 {#verify-proof-or-verify-certified-needs-a-proof-term}

カーネル検証済みの証明項を必要とする戦略では、証明本体なしでは証明責務を解消できない宣言が拒否されます。定理や補題にまず `proof by auto;` を記述し、タクティク（`have`、`induction`、`rewrite`、`smt`）を使って段階的に洗練させてください。[検証 → 証明](/ja/docs/verification/proofs)を参照してください。

## パッケージングの問題 {#packaging-issues}

### "Publication archive checksum mismatch"（公開アーカイブのチェックサム不一致） {#publication-archive-checksum-mismatch}

クライアントは HTTP リクエストを送信する前に、ソースアーカイブの正確なバイト列をハッシュ化し、その結果を公開メタデータ内のチェックサムと比較します。アーカイブとそのメタデータを一緒に再作成し、ダイジェストを計算してからアップロードするまでの間にアーカイブが変更されないようにしてください。

レジストリのバージョン競合は、サーバーからの別のレスポンスになります。クライアント側のチェックおよびレジストリ統合の制限については、[公開](/ja/docs/tooling/cog-packages#publishing)を参照してください。

### 「依存バージョンの競合」 {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

各 cog 間で `[dependencies]` のバージョン制約を揃えたうえで（たとえば `cog-a` を `2.0` 対応リリースにアップグレードするか、互換性のある `cog-b` バージョンを選択するなど）、`verum deps update` で `Verum.lock` を更新してください。

## コンパイラのクラッシュ（パニック、SIGSEGV など） {#compiler-crashes-panics-sigsegv}

`verum` がクラッシュした場合 — パニック、または `[1] … segmentation fault` で終了した場合 — ツールチェーンはすでに詳細を捕捉しています。カスタムログを付けて再実行せず、レポータが書き出したばかりのレポートをそのまま読んでください。

### レポートの場所を特定する {#locate-the-report}

```bash
verum diagnose list
```

各行にはレポートのパス、種類（`panic` か致命的シグナルか）、メッセージ、ビルド ID、およびコンパイルパイプラインの*最後に確認されたフェーズ*が表示されます。通常、そのフェーズだけでクラッシュを分類するのに十分です。

### 最新のレポートを読む {#read-the-most-recent-report}

```bash
verum diagnose show                       # 人間が読める完全な形式
verum diagnose show --json                # 構造化形式
verum diagnose show --scrub-paths         # 公開貼り付け用にパスをマスクした形式
```

レポートには以下が含まれます。

- 正確な `verum …` コマンド、カレントディレクトリ（cwd）、およびフィルタリングされた環境変数。
- ビルド ID（`verum` のバージョン、git SHA、プロファイル、ターゲット、`rustc` バージョン） — 誰でもビルドを再現できる情報。
- 失敗したフェーズ（例: `compiler.phase.generate_native`、`compiler.phase.verify`）に至るまでのパンくずリスト（トレース）。
- Rust のバックトレース。

バックトレースにマングルされた LLVM シンボルしか表示されない場合は、`release-debug-tables` プロファイルで再ビルドして再試行してください — 行テーブルが外部の `.dSYM` / `.dwp` バンドルに出力され、レポータが自動的に拾います。

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # クラッシュを再現
verum diagnose show                              # file:line が解決されるようになる
```

### Issue を登録する {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # 添付用の tar.gz
verum diagnose submit --dry-run                  # または gh に任せる
```

`submit` は最新レポートのサマリー（パスはマスク済み）をあらかじめ入力した状態で `gh` CLI を通じて GitHub Issue を作成します。ワークフロー全体については **[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

## さらなるヘルプを得る {#getting-more-help}

- `verum explain E####` — 診断コードの詳細な説明。
- [クラッシュ診断](/ja/docs/tooling/diagnostics) — レポート、パンくずリスト、シグナル処理。
- [用語集](/ja/docs/reference/glossary) — すべての用語の定義。
- [FAQ](/ja/docs/guides/faq) — 概念に関するよくある質問。
- プロジェクトリポジトリ上の GitHub Discussions
- IRC / Matrix: libera.chat の #verum
