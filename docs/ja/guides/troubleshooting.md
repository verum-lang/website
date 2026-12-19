---
sidebar_position: 4
title: トラブルシューティング
description: よくあるエラーとその解決方法。
locale: "ja"
canonicalId: "guides/troubleshooting"
canonicalSha256: "8cab7c3adac74881"
slug: "/ja/docs/guides/troubleshooting"
---

# トラブルシューティング {#troubleshooting}

よくある失敗に対する簡潔な対処法です。特定のエラーコードについては `verum explain V####` を実行してください。

## ビルドエラー {#build-errors}

### 呼び出し箇所での篩条件違反 {#refinement-violated-at-call-site}

**このセクションには以前、このエラーに関して捏造された出力ログが掲載されていたため、パッチではなく修正が行われました。** 直接テストした結果、`b != 0` を要求する関数をリテラル `0` で呼び出した場合、`verum verify` は失敗ではなく `Proved` を報告しました。したがって、元の主張（「SMT ソルバーは呼び出し箇所で証明されていない証明責務を拒否する」）は、失敗出力の見た目がどうであれ、現在そのままでは再現しません。実際にこのケースに遭遇した場合、実際の `verum verify` の出力はソース位置付きの `error[...]` ブロックではなく、生の反例を伴う関数ごとのレポートになります。実際の出力形式のキャプチャ例については、[ツール → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください（事前条件ではなく事後条件に対するものですが、事後条件側の形式は独立に確認済みです）。

呼び出し前に値を絞り込む（`if input != 0 { divide(10, input) }`）か、仮引数の型を `Int { self != 0 }` に変更しても解消しない場合は、既知のパターンではなく報告に値する事象に遭遇しています。

### `[V5201]: cannot prove reference is safe for &checked T` {#v5201-cannot-prove-reference-is-safe-for-checked-t}

エスケープ解析が `&T` を `&checked T` に昇格できませんでした。次のいずれかを行ってください。
1. `checked` を外す — チェック（1.2–1.7 ns）を受け入れます。*または*
2. 参照のターゲットがローカルであることが証明できるよう、呼び出し構造を見直します。

### `[V4101]: non-exhaustive patterns` {#v4101-non-exhaustive-patterns}

不足している分岐アームを追加してください。コンパイラは何が不足しているかを出力します。

```
note: pattern `Err(ConnectionError.Timeout { .. })` not covered
```

### `[V1001]: `mount` target not found` {#v1001-mount-target-not-found}

パスのスペルミスか、依存関係が `verum.toml` に宣言されていません。`verum check` を実行してください — コンパイル前にインポートを検証します。

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

プラットフォームにリンカがありません。Debian/Ubuntu の場合は `apt install build-essential`、Arch の場合は `pacman -S base-devel`、macOS の場合は `xcode-select --install` を実行してください。

## SMT に関する問題 {#smt-issues}

### "The solver timed out"（ソルバーのタイムアウト） {#the-solver-timed-out}

デフォルトのタイムアウトは証明責務あたり 5 秒です。原因は以下のとおりです。
- 非有界な限量子: `forall x: Int. P(x)` → `forall x in 0..n. P(x)` のように範囲を限定してください。
- 高度な非線形性: `@verify(thorough)` に引き上げてください — デフォルトのアダプタと CAD 対応アダプタ（非線形算術に強い）を競合実行します。
- 古いキャッシュ結果: `verum clean` を実行して再試行してください。

プロジェクト単位で増やす場合: `verum.toml [verify] solver_timeout_ms = 30_000`。

### "Solvers disagreed on obligation"（ソルバー間の判定不一致） {#solvers-disagreed-on-obligation}

ポートフォリオ実行で 2 つのアダプタの判定が食い違いました。非常に稀な事象で、通常はソルバーのバグです。失敗したソースとプローバートレース（`VERUM_TRACE_PROOFS=1 verum verify …`）を添えて報告してください。Verum チームが上流に報告できるようになります。

### 「証明責務が真であることは分かるが、ソルバーが証明できない」 {#i-can-see-my-obligation-is-true-but-the-solver-can-t}

3 つの手段があります。
1. **純粋なヘルパー述語を追加して**主要な述語に名前を付けます。ソルバーが都度再導出する代わりに、その断片を再利用できるようになります。
2. 証明ブロック内で **`have` を使ってヒントを与えます**: `have h: x < y by auto;`。
3. **`@verify(certified)` にアップグレードし**、手動で証明を記述します。

### "Cannot reflect a reflected function — NotReflectable"（リフレクション不可） {#cannot-reflect-a-reflected-function-notreflectable}

関数が健全性ゲート（純粋 + 全域 + 閉じた式）に違反しました。以下を確認してください。
- 純粋（Pure）: IO、ミューテーション、コンテキストを使用しないこと。
- 全域（Total）: すべての入力を網羅すること。再帰には `decreases` メジャーを使用してください。
- 閉じた式（Closed）: 環境から自由変数をキャプチャしないこと。

[篩型リフレクション → 制限事項](/ja/docs/verification/refinement-reflection)を参照してください。

## 実行時の問題 {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR（ケイパビリティ付き世代参照）がダングリング参照を捕捉しました。エラーには以下が含まれます。
- ポインタアドレス。
- 期待される世代 + エポックと実際の値。
- 生成時およびデリファレンス試行時のスタックトレース。

ほとんどの場合、`&unsafe T` がターゲットの生存期間を超えて保持されたか、参照が static / グローバル変数に保存されて割り当てより長く生存したことを意味します。`&unsafe` ブロックの `SAFETY` コメントを見直し、主張している不変条件が実際に成り立っているか確認してください。

### "stack overflow"（スタックオーバーフロー） {#stack-overflow}

深い再帰です。次のいずれかを行ってください。
- 反復処理に書き換えます。
- スタックサイズを増やします: `verum.toml [runtime] stack_size = 4_194_304`。
- 相互再帰の呼び出し連鎖にはトランポリン / CPS を使用します。

### "attempt to panic during panic"（パニック中のパニック） {#attempt-to-panic-during-panic}

プロセスがすでにアンワインドしている最中にデストラクタ（`fn drop`）がパニックしました。`drop` は失敗しないようにしてください — 内部でエラーを握りつぶすかログに記録し、伝播させないでください。

### "nursery task panicked"（nursery タスクのパニック） {#nursery-task-panicked}

```
NurseryError.Panic { task_name, info }
```

`on_error: cancel_all` の場合、兄弟タスクはキャンセルされ、nursery はこのエラーを返します。パニックから回復可能であれば `recover { NurseryError.Panic(_) => ... }` で捕捉し、そうでなければ伝播させてください。

## パフォーマンスの問題 {#performance-issues}

### 「ホットループが遅い」 {#my-hot-loop-is-slow}

`verum analyze --escape` を実行してください。

```
function          total   tier0   tier1   tier2   promoted
tight_loop           48      45       3       0     3/48 (6.3%)
```

昇格率が低いということは、ほとんどの `&T` 参照が実行時チェックを行っていることを意味します。選択肢は次のとおりです。
1. たとえばローカル配列上の反復処理にするなど、参照がエスケープしないようリファクタリングします。
2. 明示的に `&checked T` を要求します。なぜ安全性を証明できないのかをコンパイラが正確に教えてくれます。
3. ホットであることが実証された内側ループでは、正当性を説明する `SAFETY` ブロックとともに `&unsafe T` を使用します。

### 「ビルドが遅い」 {#build-is-slow}

```bash
verum build --timings
```

でフェーズごとの所要時間が表示されます。主な原因は次のとおりです。
- 多くの `@verify(formal)` 関数を含む大きなファイルでのフェーズ 3a（契約）またはフェーズ 4（篩型検証）: SMT が必要な範囲を絞り込むか、`[verify.modules.*]` を使って必要な関数に対してのみ `[verify] solver_timeout_ms` を引き上げてください。
- 大きな cog でのフェーズ 7（AOT: VBC（Verum バイトコード） → LLVM）: `[profile.release]` で `codegen_units` を増やしてください（並列度が上がり、インライン化はわずかに減ります）。

### 「リリースバイナリが大きすぎる」 {#release-binary-too-large}

```toml
[profile.release]
optimize = "aggressive"
lto      = "full"
strip    = true
panic    = "abort"
```

`verum build --emit-vbc` で VBC をダンプし、`target/release/*.vbc.txt` を調べて肥大化した関数がないか確認してください（マクロ展開の膨張がよくある原因です）。

## ツールチェーンの問題 {#toolchain-issues}

### インストール後の "verum: command not found" {#verum-command-not-found-after-install}

インストーラはバイナリを `~/.verum/bin` に配置します。`PATH` に追加してください。

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found"（verum.toml が見つからない） {#verum-toml-not-found}

プロジェクトディレクトリの外で `verum build` を実行しています。ディレクトリへ `cd` するか、`--manifest-path path/to/verum.toml` を指定してください。

### 「LSP が応答しない」 {#lsp-not-responding}

エディタでログを確認してください。VS Code では `VerumLSPLog` コマンド、neovim では `:LspLog` です。主な原因は次のとおりです。
- PATH 上の `verum` バイナリが誤っている。`verum --version` を確認してください。
- `verum.toml` のないワークスペースを開いている。LSP にはプロジェクトルートが必要です。
- 巨大なプロジェクトを初めて開いた直後。初期インデックス作成には数十秒かかることがあります。

### 「`@verify(certified)` には証明項が必要だが指定していない」 {#verify-certified-needs-a-proof-term-but-i-didn-t-supply-one}

以前ここに掲載されていた出力ログは、このページの他の `error[V####]` 形式の例が捏造された形式であることが判明する前に独立して再検証されていなかったため、未確認のまま引き継ぐのではなく削除しました。`@verify(certified)` が証明項のない宣言を拒否する場合は、まず `proof by auto` から始めて、そこから洗練させてください。[検証 → 証明](/ja/docs/verification/proofs)を参照してください。

## パッケージングの問題 {#packaging-issues}

### "Publication archive checksum mismatch"（公開アーカイブのチェックサム不一致） {#publication-archive-checksum-mismatch}

クライアントは HTTP リクエストを送信する前に、ソースアーカイブの正確なバイト列をハッシュ化し、その結果を公開メタデータ内のチェックサムと比較します。アーカイブとそのメタデータを一緒に再作成し、ダイジェストを計算してからアップロードするまでの間にアーカイブが変更されないようにしてください。

レジストリのバージョン競合は、サーバーからの別のレスポンスになります。クライアント側のチェックおよびレジストリ統合の制限については、[公開](/ja/docs/tooling/cog-packages#publishing)を参照してください。

### 「依存バージョンの競合」 {#dependency-version-conflict}

```
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

cog-a を serde 2.0 を使うようにアップグレードするか（利用可能な場合）、`[overrides]` で cog-b を serde 1.4 互換バージョンに固定してください。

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

- `verum explain V####` — エラーコードの詳細な説明。
- [クラッシュ診断](/ja/docs/tooling/diagnostics) — レポート、パンくずリスト、シグナル処理。
- [用語集](/ja/docs/reference/glossary) — すべての用語の定義。
- [FAQ](/ja/docs/guides/faq) — 概念に関するよくある質問。
- プロジェクトリポジトリ上の GitHub Discussions
- IRC / Matrix: libera.chat の #verum
