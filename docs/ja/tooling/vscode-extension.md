---
sidebar_position: 7
title: VS Code 拡張機能
description: "Visual Studio Code 用 Verum 言語サポート — シンタックス、LSP、インレイヒント、デバッガー、プロファイルダッシュボード。"
locale: "ja"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/ja/docs/tooling/vscode-extension"
---

# VS Code 拡張機能 {#vs-code-extension}

**Verum for VS Code** 拡張機能は、Verum の主要な IDE 統合です。これは `verum lsp` と `verum dap` の薄い VS Code ラッパーであり、重い処理（構文解析、型チェック、篩検証、CBGR（ケイパビリティ付き世代参照）解析、SMT ベースの検証）は `verum` バイナリ側で行われます。拡張機能はエディター側のインターフェース（シンタックスハイライト、スニペット、コマンド、インレイヒント、コードアクション、プロファイルダッシュボード、デバッグ統合）を提供します。

## クイックスタート {#quick-start}

VS Code ワークスペースに単一の `.vr` ファイルを作成し、シンタックスハイライト、ホバー型表示、インレイヒント、および `verum run` / `verum dap` デバッグがエンドツーエンドで動作することを確認します。

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## インストール {#install}

### Marketplace から {#from-the-marketplace}

Marketplace から [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) をインストールするか、ターミナルで次のコマンドを実行します。VS Code 1.150 以降が必要です。

```bash
code --install-extension MaximSereda.verum-vscode
```

### `.vsix` ファイルから {#from-a-vsix-file}

拡張機能ビューの **…** メニューから「VSIX からのインストール…」を選択し、ダウンロードした `verum-vscode-<version>.vsix` ファイルを開きます。

拡張機能を使用するには、`$PATH` 上に `verum` バイナリが必要です（または `verum.lsp.serverPath` に絶対パスを設定してください）。[インストール](/ja/docs/getting-started/installation)に従ってツールチェーンをインストールしてください。

## 同梱コンポーネント {#what-ships-inside}

| コンポーネント | 役割 | 実装基盤 |
|---------------|------|----------|
| **TextMate 文法** | [EBNF 仕様](../reference/grammar-ebnf.md)に文法上完全に準拠したオフラインのシンタックスハイライト — キーワード、篩述語、生複数行文字列、タグ付きリテラル、`@attribute(args)`。 | `syntaxes/verum.tmLanguage.json` |
| **セマンティックハイライト** | TextMate に加えて LSP が提供するハイライト：篩型と通常型の区別、CBGR 参照 Tier、証明識別子、コンテキストの提供元・利用元。 | `verum lsp` → `textDocument/semanticTokens` |
| **スニペット** | `type is`、`is protocol { }`、`implement for`、`mount`、`fn-verify-formal`、`nursery`、`select`、篩形式、タグ付きリテラル、証明ブロック用のプレフィックス駆動スキャフォールド。 | `snippets/verum.json` |
| **診断（Diagnostics）** | 開いているバッファーに対するバージョン付きコンパイラ診断。明示的なカーソル位置の篩検証結果は独立した証明ステータスを持ちます。 | `verum lsp` → `textDocument/publishDiagnostics` |
| **コードアクション** | `&T` → `&checked T` への昇格、実行時チェックフォールバックの挿入、篩の緩和、シグマ型への変換。 | `textDocument/codeAction` |
| **インレイヒント** | 推論された篩型、推論されたジェネリックパラメーター、CBGR Tier ヒント。 | `textDocument/inlayHint` |
| **プロファイルダッシュボード** | 検証 / CBGR / コンパイルのメトリクスとホットスポットナビゲーションを表示する Webview。 | `verum/getProfile` カスタムリクエスト |
| **デバッグアダプター** | stdio 経由で DAP を話す `verum dap` による起動 / ステップ実行 / ブレークポイント。 | `verum dap --transport stdio` |
| **タスクプロバイダー** | `$verum` 問題マッチャー付きで `verum` に接続された `build` / `run` / `test` / `check`。 | VS Code task API |
| **ターミナルリンク** | 任意のターミナル内の `file.vr:42:10` がクリック可能なリンクになります。 | VS Code terminal-link API |

## アクティベーション {#activation}

拡張機能は次のいずれかで有効化されます：

- `.vr` ファイルを開いたとき（`onLanguage:verum`）。
- `type: verum` のデバッグセッションを開始または解決するとき（`onDebugResolve:verum`）。
- Verum タスクを実行または解決するとき（`onTaskType:verum`）。

有効化されると、拡張機能は次のコマンドを起動します：

```
${verum.lsp.serverPath} lsp --transport stdio
```

そして、ウィンドウが開いている間クライアントを維持します。最初に開いた `.vr` ファイルはモジュールとして解析されます。以降の編集ではバージョン付きの解析が生成されますが、インポートされた型やプロジェクト全体の契約にはプロジェクトチェックが必要です。

## アーキテクチャの探索 {#explore-architecture}

アクティブなファイルの宣言、明示的なコンテキスト要件、インポート、診断を確認するには **Verum: Show Architecture** を開きます。このツリーは [Studio](./studio.md) と同じ `verum/documentSnapshot` レスポンスを使用しており、拡張機能側に第 2 のパーサーは存在しません。項目を選択すると、そのソース範囲に移動します。

スナップショットは、開いているバッファーの URI、バージョン、ソースハッシュと一致する必要があります。ドキュメントを編集、閉じる、または切り替えると古いエントリは消去され、遅延したレスポンスでそれらを復元することはできません。これは「Architecture as Type」のソースレベルビューであり、実行時動作の証明や完全なクロスモジュール解析ではありません。このプロトコルを利用するには、拡張機能とあわせて `verum` バイナリも更新してください。

カーソル位置の篩アクションは明示的に実行され、保存済みのソースを必要とします。結果と提案された編集は、表示または適用前にドキュメントのリビジョンと照合されます。4 つの検証結果は **valid**、**invalid**、**unknown**、**not applicable** であり、空の診断リストが検証済み（verified）とラベル付けされることはありません。正確な境界については[検証結果](./lsp.md#analysis-revisions-and-verification-outcomes)を参照してください。

## コマンド {#commands}

すべてのコマンドは **`Verum`** カテゴリ（Ctrl/Cmd-Shift-P）の下にあります：

| コマンド | デフォルトのキーバインド | 効果 |
|----------|--------------------------|------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | VS Code タスクとして `verum run <file>` を実行します（`verum.run.defaultArgs` が空でない場合は `-- <args>` を付加します）。 |
| `Verum: Run Test` | — | カーソルが `fn` 宣言上にある場合は `verum test --filter <fn>` を、それ以外の場合はプロジェクト全体で `verum test` を実行します（`verum test` はプロジェクトテストを探索するため位置引数 `<file>` を取りません）。 |
| `Verum: Show Architecture` | — | `verum/documentSnapshot` に裏付けられた `Verum Architecture` エクスプローラービューにフォーカスを移動します。 |
| `Verum: Show Escape Analysis` | — | `editor.action.showHover` をディスパッチすることでカーソル位置の `&` シジルに対する CBGR エスケープ解析レポートを表示します（ホバーバブルが Tier、可変性、エスケープ判定、昇格の可否を描画します）。LSP コードアクション「View escape analysis details」から発行されます。 |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | 証明コメント付きで `&T` → `&checked T` へアップグレードするために `verum/promoteToChecked` をリクエストします。 |
| `Verum: Show Quick Fixes` | — | エディターのクイックフィックスアクションをトリガーします（エスケープ解析による昇格が利用できない場合の実行時チェックフォールバックを含む）。 |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | カーソル位置のシンボルに対する `verum/inferRefinement` をリクエストします。 |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | カーソル位置の篩に対する明示的なワンショット検証のために `verum/validateRefinement` をリクエストします。 |
| `Verum: Profile Current File` | — | アクティブなファイルに対して `verum/getProfile` をリクエストし、プロファイルダッシュボードを更新します。 |
| `Verum: Open Profile Dashboard` | — | `Verum Profile` エクスプローラー Webview にフォーカスを移動します。 |
| `Verum: Show CBGR Performance Profile` | — | アクティブなファイルのプロファイルから CBGR の内訳を表示します。 |
| `Verum: Show Verification Timing Availability` | — | アクティブなファイルで関数ごとの検証タイミングデータが利用可能かどうかを報告します。 |
| `Verum: Show Type Hierarchy` | — | カーソル位置のシンボルに対する LSP 型階層ビューを開きます。 |
| `Verum: Find All References` | — | カーソル位置のシンボルに対する LSP 参照一覧ビューを開きます。 |
| `Verum: Show Implementations` | — | カーソル位置のシンボルに対する LSP 実装一覧ビューを開きます。 |
| `Verum: Restart Language Server` | — | `verum lsp` を停止して再起動します。 |
| `Verum: Show Language Server Status` | — | *Verum Language Server* 出力チャンネルに現在のサーバー状態をログ出力します。 |
| `Verum: Format Document` | `Cmd+Shift+F` | LSP フォーマッター経由で `editor.action.formatDocument` に委譲します。 |

関数全体の契約検証（`verum.verifyFunction`）は言語サーバーでは公開されていません。関数全体の証明責務には CLI から `verum verify` を使用してください。

言語インスペクションを支えるサポート対象の `verum/*` JSON-RPC メソッドは Studio と共有されており、サーバーはそれらを `LspService.build(...).custom_method(...)` 経由でルーティングします。ハンドラーの future が `Send` になるよう、SMT レイヤーは専用の `verum-smt-worker` OS スレッドの背後に分離されています。呼び出しパスの全体については[LSP → カスタム `verum/*` JSON-RPC メソッド — アーキテクチャ](/ja/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)を参照してください。

## 設定 {#configuration}

拡張機能は `verum.*` 配下の設定を読み込みます。デフォルト値は [CLI](/ja/docs/tooling/cli) および [LSP](/ja/docs/tooling/lsp) の推奨値と一致しています。

### LSP {#lsp}

| 設定 | デフォルト | 意味 |
|------|------------|------|
| `verum.lsp.enable` | `true` | Verum 言語サーバーのマスタースイッチ。 |
| `verum.lsp.serverPath` | `"verum"` | `verum` CLI 実行ファイルへのパス（`verum lsp --transport stdio`）。 |
| `verum.lsp.validationMode` | `"quick"` | `quick`（100 ms 未満の期限）/ `thorough`（1 s 未満）/ `complete`（設定されたタイムアウトを使用）。 |
| `verum.lsp.enableRefinementValidation` | `true` | 明示的なカーソル位置の篩検証を有効にします。標準のコンパイラ診断は独立したままです。 |
| `verum.lsp.showCounterexamples` | `true` | 篩エラーに具体的な反例値（witness）を添付します。 |
| `verum.lsp.showInlayHints` | `true` | 推論された型と標準の LSP インレイヒントをインライン表示します。 |
| `verum.lsp.diagnosticDelay` | `200` ms | 編集後に Architecture ビューを更新するまでのデバウンス時間（`0`〜`2000` ms）。 |
| `verum.lsp.smtTimeout` | `50` ms | `verum lsp` に転送されるライブカーソル検証の検証義務ごとの検証タイムアウト（`10`〜`1000` ms。ビルド時のタイムアウトは別設定です。`verum.toml [verify] solver_timeout_ms` を参照してください）。 |
| `verum.lsp.cacheValidationResults` | `true` | ソース内容、位置、モード、設定ごとにカーソル結果をキャッシュします。 |
| `verum.lsp.cacheTtlSeconds` | `300` | キャッシュエントリの TTL（`60`〜`3600` s）。サーバーは `workspace/didChangeConfiguration` 時に容量と TTL を再起動なしでホットスワップします。 |
| `verum.lsp.cacheMaxEntries` | `1000` | キャッシュ容量（`100`〜`10000`）。縮小時には最も古いエントリが削除されます。 |
| `verum.lsp.maxCounterexampleTraces` | `5` | 反例に添付される実行トレースステップの最大数（`1`〜`20`）。 |
| `verum.lsp.showBreakingFixes` | `true` | 既存の呼び出し元を壊す可能性のあるクイックフィックスを含めます。 |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` を設定すると LSP トラフィックが出力チャンネルにダンプされます。 |

:::note{title="拡張機能の設定と LSP サーバーの初期化オプション"}
`verum lsp` は、LSP の `initializationOptions` および `workspace/didChangeConfiguration` において追加のサーバー側キー — `verificationEngine`（`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`）、`verificationTimeout`（`smtTimeout` を別名として受理）、`lint.{enabled, profile, binary}`、および `fmt.{enabled, binary}`（[LSP → 設定](/ja/docs/tooling/lsp#configuration)を参照） — を受け付けます。現在の VS Code 拡張機能スキーマでは上記の `verum.lsp.smtTimeout` のみを宣言しており、`verum.lsp.verificationEngine`、`verum.lsp.verificationTimeout`、`verum.lint.*`、`verum.fmt.*` の各設定は宣言していません。VS Code 内では、これらのサーバー側設定は `verum lsp` のデフォルト値（`verificationEngine: "auto"`、`lint.enabled: true`、`fmt.enabled: true`）のまま動作します。
:::

### CBGR {#cbgr}

| 設定 | デフォルト | 意味 |
|------|------------|------|
| `verum.cbgr.enableProfiling` | `false` | 言語サーバーからの詳細な CBGR 推定値を有効にします（目標：チェックあたり `< 15 ns`）。 |
| `verum.cbgr.showOptimizationHints` | `false` | `&checked T` への昇格を提案するオプトインのインレイヒントをすべての `&` 参照に表示します。デフォルトではオフであり、必要に応じてホバーバブルがすでにこの情報を表示します。 |

### 検証 {#verification}

| 設定 | デフォルト | 意味 |
|------|------------|------|
| `verum.verification.showCostWarnings` | `true` | 単一の検証義務が低速しきい値を超えた場合に警告します。 |
| `verum.verification.slowThresholdMs` | `5000` | 低速検証とみなすしきい値（`100`〜`60000` ms）。 |

### コードレンズ、実行、フォーマット、デバッグ {#code-lens-run-formatting-and-debug}

| 設定 | デフォルト | 意味 |
|------|------------|------|
| `verum.codeLens.enable` | `true` | すべてのコードレンズのオン / オフ。 |
| `verum.codeLens.showRunButton` | `true` | `fn main` の上に「▶ Run」を表示します。 |
| `verum.codeLens.showTestButton` | `true` | `@test fn` の上に「▶ Test」を表示します。 |
| `verum.codeLens.showReferences` | `true` | トップレベルシンボルの上に参照数を表示します。 |
| `verum.run.defaultArgs` | `[]` | `Verum: Run Current File` によって `--` の後に渡されるデフォルトのコマンドライン引数。 |
| `verum.formatting.enable` | `true` | Verum 言語サーバー経由でのフォーマットを有効にします（保存時フォーマットには `editor.formatOnSave` を使用してください）。 |
| `verum.semanticHighlighting.enable` | `true` | TextMate に加えて LSP セマンティックトークンを使用します。 |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter`（VBC（Verum バイトコード）、完全なステップ実行 / ブレークポイント対応）または `aot`（LLVM、制限付き）。 |
| `verum.debug.dapServerPath` | `""` | DAP サーバーのパスを上書きします。空の場合は `verum.lsp.serverPath` にフォールバックします。 |

設定の変更は `workspace/didChangeConfiguration` を介してライブで転送されるため、いずれの設定も再起動は不要です。

## シンタックスハイライトモデル {#syntax-highlighting-model}

文法は**文法駆動（grammar-driven）**です。[EBNF 仕様](../reference/grammar-ebnf.md)にあるすべてのキーワード、リテラル形式、属性形式に対応する TextMate パターンが用意されています。主なポイントは以下のとおりです：

- **キーワード**。4 つのティアすべて — 予約語（`let` / `fn` / `is`）、主要キーワード（`type` / `where` / `using`）、制御フロー、非同期、証明、および所有権修飾子（`ref` / `move`） — が網羅的にマッチされます。Rust スタイルの `struct` / `enum` / `trait` 宣言および `!` マクロは Verum 構文**ではなく**、Verum のキーワードとしてはハイライトされません。
- **文字列**。三重引用符 `"""..."""`（常に生文字列、常に複数行）、バイト文字列 `b"..."`、補間文字列 `f"..."` / `f"""..."""`（内部に `{expr:format}` の書式指定スコープあり）、文字リテラル `'x'`。
- **タグ付きリテラル**。`sql#"""..."""` および約 40 種類のフォーマットタグ仲間（`json`、`json5`、`yaml`、`toml`、`xml`、`html`、`csv`、`rx`、`url`、`d`、`dur`、`ip`、`b64`、`hex`、`sh`、`css`、`lua`、`asm` など）に対して適切な箇所では言語固有の埋め込みスコープを適用し、さらに `${expr}` 補間をサポートします。
- **篩述語**。型参照の直後にある `{ self > 0 && self <= 100 }` の形式をヒューリスティックに検出し、`meta.refinement.verum` としてスコープ付けし、`self` を言語変数としてハイライトします。
- **属性**。`@derive(A, B)` は各 derive 対象をハイライトし、`@verify(formal)` は文法内の 13 種類の戦略に対して検証され、`@name(args)` には汎用的なパラメーター・値スコープが付与されます。
- **`#[...]` はありません**。Verum は `@` のみを使用し、Rust スタイルのハッシュ属性はありません。
- **`name!` マクロはありません**。Verum にはマクロの `!` 構文はありません — コンパイル時構文はすべて `@` を使用します（`@derive`、`@const`、`@cfg`、`@sql_query`、ユーザー定義の `@my_macro`）。

## スニペット早見表 {#snippets-cheatsheet}

最もよく使われるプレフィックス：

| プレフィックス | 展開結果 |
|----------------|----------|
| `fn` | 関数定義 |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | 型付きエラー境界を持つ関数 |
| `fn-using` | `using [Context]` 句を持つ関数 |
| `type` | 型エイリアス |
| `type-refined` | 篩型（`Int { self > 0 }`） |
| `type-record` / `type-variant` | レコード型 / 直和型 |
| `type-newtype` | オペークラッパー（`type X is (Int);`） |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` 形式 |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | モジュールインポート |
| `match-maybe` / `match-result` | `Maybe<T>` / `Result<T, E>` のパターンマッチ |
| `try` / `try-finally` / `try-full` | エラー処理ブロック |
| `defer` / `errdefer` | スコープ付きクリーンアップ |
| `async-fn` / `spawn` / `nursery` / `select` | 非同期 / 構造化並行性 |
| `ref-checked` / `ref-unsafe` | CBGR Tier シジル |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | 証明構文 |
| `sql` / `regex` / `json` / `html` / `url` / `date` | タグ付きリテラルスキャフォールド |
| `fstring` / `fstring-multi` / `raw-string` | 文字列リテラル形式 |

## デバッグ {#debugging}

この拡張機能には VS Code のデバッグ構成タイプ `verum` が同梱されています。任意の `.vr` ファイル内で F5 キーを押すと、デフォルト構成で起動します：

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` は、完全な DAP サポート（ステップイン、ステップオーバー、ブレークポイント、変数インスペクション）付きで VBC インタープリターを通じてプログラムを実行します。`tier: "aot"` はネイティブリンクを行い、制限されたブレークポイントセットを提供します。初期構成パレットには、*Debug Current File*、*Debug with Arguments*、*Debug (Stop on Entry)* の 3 つのスキャフォールドが用意されています。

## タスク {#tasks}

この拡張機能は `verum` タスクタイプを登録します。`.vscode/tasks.json` では次のように記述します：

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

`$verum` 問題マッチャーは、`(error|warning|info)[A-Z\d+]: …` に続いて `--> file.vr:L:C` が現れる角括弧形式の診断ヘッダにマッチします。現在の Verum CLI は診断コードを山括弧（例: `error<E400>: …`）でフォーマットするため、タスク出力のマッチングでは角括弧の行のみが捕捉されます。CLI エラーへ直接ジャンプするには、問題パネルのライブ LSP 診断、または拡張機能のクリック可能なターミナルリンク（`file.vr:L:C`）を使用してください。

## トラブルシューティング {#troubleshooting}

### ステータスバーに `Verum: Error` が表示される {#status-bar-shows-verum-error}

LSP サーバーの起動に失敗しています。実際の stderr 出力を確認するには、*Verum Language Server* 出力チャンネルを確認してください。主な原因は次のとおりです：

- `$PATH` 上に `verum` が存在しない — `verum.lsp.serverPath` を修正してください。
- 使用している `verum` のバージョンがファイル内の文法に対して古すぎる — [GitHub Releases](https://github.com/verum-lang/verum/releases) からバイナリを再ダウンロードし、`/usr/local/bin/verum` を置き換えてください。
- 企業 VPN が証明書を書き換えている — 無関係です。LSP は stdio を使用します。

### カーソル位置の篩検証が `unknown` を返す、または複雑な篩型をスキップする {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

ライブカーソル検証が複雑な篩型に対して `unknown` を返す場合は、`verum.lsp.validationMode` を `"quick"`（100 ms 未満）から `"thorough"`（1 s 未満）または `"complete"` に引き上げ、`verum.lsp.smtTimeout`（デフォルト `50` ms、最大 `1000` ms）を増やしてください。`verificationEngine` を直接設定するカスタム LSP クライアントでは、`"fast"` が縮小された予算を使用し、`"disabled"` がワーカークエリを無効にする（常に `unknown` を返す）点に注意してください。完全なソルバー予算を使用するには、CLI から `verum verify` を実行してください。[検証 / SMT ルーティング](/ja/docs/verification/smt-routing)を参照してください。

### 入力中に `@verify(formal)` の検証義務がタイムアウトする {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` のデフォルトは `quick`（予算 100 ms 以下）です。積極的に証明を進めているファイルについては `thorough` に引き上げてください — 上限 1 s を許容し、別のタクティクで再試行します。ソルバーの予算を最大限に確保するには、入力時ではなくビルド時に `verum check` で検証してください。

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` は、CBGR 参照をゼロコスト Tier にアップグレードするようコンパイラに要求します。エスケープ解析で参照がスタックローカルであることを証明できない場合、昇格は拒否されます。代わりに、その参照に対して実行時チェックフォールバックが提示されている場合は `Verum: Show Quick Fixes` を使用して挿入してください。

## 関連項目 {#see-also}

- **[LSP](/ja/docs/tooling/lsp)** — 拡張機能が提供するプロトコルレベルの機能セット。
- **[CLI](/ja/docs/tooling/cli)** — タスク / 実行 / テスト / デバッグアクションによって呼び出されるコマンド。
- **[インストール](/ja/docs/getting-started/installation)** — 拡張機能が駆動する `verum` バイナリのインストール方法。
- **[Studio](/ja/docs/tooling/studio)** — 共有言語サービスを使用するグラフィカルワークスペース。
