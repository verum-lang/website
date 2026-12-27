---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — 診断、補完、ホバー、篩型の反例、CBGR ヒント。
locale: "ja"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/ja/docs/tooling/lsp"
---

# 言語サーバー {#language-server}

`verum lsp` はデフォルトで標準入出力上で **Language Server Protocol 3.17** サーバーを実行し、`--transport socket --port <PORT>`（`127.0.0.1` 上の TCP）および `--transport pipe`（Unix ドメインソケット `/tmp/verum-lsp.sock` または Windows 名前付きパイプ `\\.\pipe\verum-lsp`）もサポートしています。すべての主要なエディタから接続でき、サーバーはインデクシング基盤を [Studio](/ja/docs/tooling/studio) および REPL と共有しています。

## クイックスタート {#quick-start}

この自己完結したファイルを LSP 対応エディタで開くと、`verum lsp` による篩型のホバーシグネチャ、CBGR 借用ティア、およびライブ診断を確認できます。

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## 60 秒で LSP セットアップを検証する {#verify-lsp-in-60-seconds}

1. **サーバーバイナリの起動を確認する:** `verum lsp --help` を実行し、エディタが `PATH` 上の同じ `verum` 実行ファイルを指していることを確認します（stdlib メタデータの利用可能性は `verum doctor` で確認してください）。
2. **トランスポートモードを確認する:** ほとんどのエディタは stdio 経由で `verum lsp` を起動します。リモートデバッグや手動検査の場合は、`--transport socket --port 9257` または `--transport pipe` を指定してください。
3. **ライブ解析スコープを検査する:** プレリュードシンボル（`List`、`Maybe`）または `mount core.*` インポートにホバーします。スタンドアロンホストで stdlib メタデータの欠落を報告する診断が出た場合は、リリースバイナリの組み込み `.core_metadata` アーティファクトが損なわれていないか確認してください。
4. **スクリプトモードとモジュールモードを一致させる:** `#!` または `// /// script` フロントマターを持たないファイルはデフォルトでモジュール構文を使用します。トップレベルのスクリプト用スクラッチファイルは `languageId: "verum-script"` で開くか、スクリプトヘッダを追加してください。
5. **プロジェクト全体のチェックを確認する:** LSP は低レイテンシのフィードバックのため、開かれているバッファと参照されている依存宣言をチェックします。プロジェクト全体のビルドおよび契約受け入れには CLI から `verum check` または `verum verify` を実行してください。

## 機能 {#features}

### 診断 {#diagnostics}

開かれているドキュメントは、キャプチャされたプロジェクトソース世代に対してパースおよび型チェックが行われます。本サービスは、モジュール候補の解決、エクスポート可視性、インポート解決、および宣言の準備をコンパイラと共有しています。そのため、プロジェクトの型、関数、エイリアス、再エクスポートは、同一のソースレジストリから診断、インポート済み名前の補完、ホバー、および定義ジャンプへ供給されます。

`#!` で始まるソースファイル（UTF-8 BOM に対応）またはインラインの `// /// script` フロントマターブロックで始まるソースファイルはスクリプトとして解析されます。それらのトップレベル文にはコンパイラのスクリプトスコープが使用され、診断情報には元のソース位置が保持されます。`// /// script` ... `// ///` フロントマターブロックでローカルの `path` 依存関係が宣言されている場合 — テーブル配列形式（`dependencies = [{ name = "helper", path = "./helper" }]`）またはテーブル形式（`[dependencies]` / `helper = { path = "./helper" }`）のいずれであっても — 言語サーバーは `verum.toml` を必要とせずに、診断、ホバー、補完、および定義へ移動のためにそれらのローカルモジュールを自動的に抽出・解決します。スクリプトヘッダを持たないファイルはデフォルトでモジュール構文を使用します。クライアントはエントリを `languageId: "verum-script"` として明示的に開くことでトップレベル文を許可したり、`"verum"` としてソース宣言を保持したりできます。このモードはそのドキュメントに属し、プロジェクトリビジョンに関与し、インクリメンタル編集後も維持されます。ただし、インポートされたファイルでのスクリプト構文は許可されません。モードを変更するには、対応する言語 ID でドキュメントを閉じて開き直してください。Studio はこの共通ポリシーを実行オプションとして公開しています。

`Verum.toml` または `verum.toml` マニフェストは cog 名とローカルパス依存関係を提供し、`src/` ディレクトリが存在する場合はそこをソースルートとして選択します。マニフェストがない場合、ワークスペースディレクトリがそのままソースルートになります。開かれているバッファはキャプチャされたディスク内容より優先されます。有効な依存関係の内容が変更されると、ドキュメントバージョンが変わっていないコンシューマも含め、開かれているコンシューマが再チェックされます。変更されていない保存済みソースを開閉した場合は、他のドキュメントの解析結果が再利用されます。ソースレイアウト内で編集された依存関係を閉じるとディスク上の内容が復元され、内容が異なる場合はコンシューマが無効化されます。一度も保存されていないファイルを閉じると、その宣言が世代から削除されます。再利用は、失敗したルックアップやエイリアスを含め、チェッカーが実際に読み取ったモジュールデータに基づいています。無関係な編集では、完了したチェックを保持したままプロジェクト世代レシートを進めることができます。再エクスポート、観測された宣言の変更、および新たに解決可能になったインポートは、その再利用を無効化します。カタログスキャンは保守的にカタログ全体に依存します。ファイルウォッチャ通知および解析リクエストも、ディスク上のソースやマニフェストの変更を検出します。

プロジェクト内かつ設定されたソースルート外にある開かれたエントリも解析に参加します。それらのプロジェクト相対モジュール所有権と正確なバッファバイト列が同じソース世代に入るため、サービスがそれらを先に保存したり追加ディレクトリを検索したりする必要はありません。これらのエントリは開かれている間のみ参加します。インポート、型、ナビゲーションには通常のプロジェクトソースと同じレジストリが使用されます。同じモジュールを主張する 2 つのソースファイルは曖昧（ambiguous）として拒否され、一方のファイルが他方を上書きすることはありません。明示的なスクリプトモードであっても、このルールをバイパスしたり、インストール済みライブラリモジュールをエントリで置き換えたりすることはできません。プロジェクトの名前空間が設定されている場合でも、モジュールの所有権は保持されます。同じサフィックスを持つローカルモジュールと依存モジュールは異なるアイデンティティを保ち、曖昧な相対リクエストは登録順でどちらかを選ぶのではなく修飾名で指定する必要があります。

公開される各診断セットにはそのドキュメントバージョンが含まれ、スナップショットリクエストは有効なソース、プロジェクト設定、およびライブラリ識別情報から導出されたプロジェクト世代ハッシュも返します。ドキュメントバージョンと再オープンインカーネーション（reopen incarnation）は別個の公開ガードとして維持されます。古い診断世代が現在の結果を置き換えることはできません。`verum/getProfile` は完了したプロジェクトチェック数を `compilationMetrics.projectChecks` で報告するため、未変更ドキュメントの再利用を観測できます。位置情報には、非 BMP 文字や CRLF 改行を含め LSP UTF-16 列が使用されます。ワークスペースルートがない場合、解析はモジュールローカルにとどまります。

リリース CLI は組み込み標準ライブラリの型メタデータをこのサービスに提供します。ライブラリのインポートでは、宣言の所有権、public 可視性、定数、static 値を含め、コンパイラのモジュールエクスポート射影と型チェッカーが使用されます。スナップショットには `library_metadata.sha256` が含まれ、このアーティファクト識別情報もプロジェクト世代ハッシュに関与します。ソーステキストを持たないライブラリシンボルは、捏造されたナビゲーション位置なしで型情報を提供します。

スタンドアロンホストは、対応するリリースの `.core_metadata` アーティファクトを提供できます。これがない場合、`analysis_scope` はビルトインのみを用いた解析を報告します。レジストリからインストールされたバイナリ cog はエディタサービスではロードされません。ソースのみのブランケットプロトコル実装のシード処理は引き続きコンパイラの責務です。空の診断リストは、開かれているモジュール本体と利用可能な依存宣言を対象としており、すべての依存本体やプロジェクト全体のコントラクトを網羅するものではありません。ビルドの受け入れ判定には CLI のプロジェクトチェッカーを使用してください。オプションのディスク lint は保存済みソースがバッファと一致する場合にのみ実行され、カーソル位置の篩型検証は別のリクエストとして実行されます。

診断範囲は、それを生成したファイルおよびソースリビジョンに属します。依存関係のインポート中に発見されたエラーは、閉じているファイルを含めその依存関係に対して公開され、診断プル（diagnostic pull）レスポンスには関連ドキュメントレポートとして含まれます。ドキュメントスナップショットはそれらを `dependency_diagnostics` 内で、ソース URI および SHA-256 とともに現在のバッファの診断とは分けて公開します。Unicode 列には LSP UTF-16 座標が使用されます。

`verum/documentSnapshot` および `verum/projectSnapshot` リクエストは、これと同じ宣言、解決済みバインディング、ソースハッシュ、プロジェクトリビジョン、およびキャプチャ上の問題を Studio、VS Code の Architecture ビュー、およびレビュー済みエージェントツールに公開します。ソースキャプチャは 4,096 ファイル、1 ファイルあたり 512 KiB、合計 64 MiB に制限されており、制限を超えた場合は古い世代を保持するのではなく解析利用不可を報告します。明示的なソースライブラリディレクトリは、起動時の `initializationOptions.libraryRoots` に cog 名から絶対ソースルートへのマップとして渡すことで指定できます。カスタムビルド機能の選択、ファイル相対マウント、およびバイナリアーカイブのロードは引き続きコンパイラビルドの責務です。

### ロスレス IDE 構文木 {#lossless-ide-syntax-tree}

開かれているドキュメントは、ロスレスのインクリメンタル構文木パイプライン（`AstSink` を伴う `LosslessParser` / `EventBasedParser`）を通してパースされ、診断、ナビゲーション、リファクタリングに用いる意味 AST と並行して、ラウンドトリップ可能な元のソーステキストをそのまま保持します。

すべての表層表記にわたるプロトコル宣言（`protocol`、`context protocol`、`context type ... is protocol`、`type ... is protocol`、`unsafe type ... is protocol`）は、別個の縮小版パーサーではなく正規のコンパイラ文法に直接委譲されます。ロスレス具象構文木とローワリングされた正規の `TypeDecl` プロトコルキャリアの双方が、厳密な `FileId` 識別子、バイト単位で正確なスパン、連続する先頭外部属性（`@cfg` や `@deprecated` など）、可視性修飾子（制限付き `public(in ...)` を含む）、ジェネリックパラメータ、`extends` 境界、`where` 句および `where meta` 句、関連型および関連定数、コンテキストメソッドシグネチャを保持します。不正な形式のプロトコル宣言内で構文回復が実行された場合、回復されたすべてのパーサー診断は問題のあるトークンの正確なスパンに出力されます。

### コードナビゲーション {#code-navigation}

- **定義 / 宣言 / 型定義 / 実装へ移動。**
- **参照の検索** — プロトコルメソッドのディスパッチを含みます。mount された関数については、インポートエイリアス経由の呼び出しも含めて、開かれているファイル全体で宣言を追跡します。同名のローカルバインディングは別の宣言に属します。
- **ドキュメントシンボル** — トップレベル項目の折りたたみ可能なツリー。
- **ワークスペースシンボル** — cog を横断するあいまい検索。
- **ドキュメントハイライトとリンク** — 同一シンボルのハイライト表示とクリック可能な `mount` リンク。
- **選択範囲と折りたたみ範囲** — 構文を意識した選択の拡大・縮小およびコードの折りたたみ。
- **コール階層** — この関数を誰が呼び出しているか、この関数が何を呼び出しているか。
- **型階層** — どの型がこのプロトコルを実装しているか、どのプロトコルがそれを拡張しているか。
- **コードレンズとインラインデバッグ値** — 実行可能なエントリポイントとデバッガの値検査。

### 編集支援 {#editing}

- **補完** — コンテキスト対応、`.` の後のプロトコルメソッド、`match` 内のパターン補完、`mount` の後のモジュール項目。許容値の集合が有限な属性引数は LSP の選択肢スニペットを出力します。`@inline(` と入力すると `always | never | hint | release` がインライン提示され、`@repr(` では `C | packed | transparent | cache_optimal`、`@optimize(` では `none | size | speed | balanced`、`@device(` では `cpu | gpu` が提示されます。
- **シグネチャヘルプ** — 呼び出しの入力中にライブで引数ヒントを表示します。
- **ホバー** — 完全な型、篩型、コントラクト、属性、ドキュメントコメント、および計算された**実効（effective）**特性（例：「`&checked` に昇格済み」）。
- **インレイヒント**：
  - `let` バインディングにおける推論された型。
  - CBGR（ケイパビリティ付き世代参照）ティア（昇格後の `&T` → `&checked T`）。
  - ケイパビリティビット（`Database with [Read]`）。
  - `using [...]` コンテキスト句（暗黙的な場合）。
  - 篩述語（推論された場合）。
- **名前の変更（Rename）** — シンボルを認識し、可視性を尊重します。mount された関数については、宣言の名前を変更する前にインポート側のファイルを開いてください。プロジェクトグラフが閉じているインポータを特定した場合、サーバーは部分的な編集を避けるため名前の変更を拒否します。また、曖昧な編集やローカルのインポートエイリアスを上書きするような変更も拒否します。
- **コードアクション**：
  - 自動インポート。
  - 不足しているプロトコルメソッドの導出。
  - `@verify(...)` アノテーションの追加。
  - `match` アームの分割 / マージ。
  - 証明が成功した場合の `&checked` への昇格。
  - `if let` から `match` への変換。
  - マクロのインライン展開。
  - `using [...]` の自動伝播を伴う「関数の抽出」。

### フォーマット {#formatting}

- `verum fmt` による**ファイル全体、選択範囲、および入力時フォーマット**（`}`、`;`、`\n`、および `|>` パイプライン向けの `>` でトリガー。`fmt.enabled` が `false` の場合は LSP 内蔵フォーマッタにフォールバック）。
- `verum.toml` または `.verum.toml` の `[fmt]`（または `[format]`）による設定が可能：

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### リファクタリング {#refactoring}

- **関数 / 変数の抽出。**
- **関数 / 変数のインライン化。**
- **篩型形式の変換** — インライン ↔ 型レベル ↔ 裸の `requires` 句。
- **リフト / シンク** — ブロック構造の上下にバインディングを移動します。
- **脱糖（Desugar）** — `if let Some(x) = … else { return }` ↔ `let Some(x) = … else { return };` ↔ `let x = …?;`。

### セマンティックトークン {#semantic-tokens}

静的解析に基づくきめ細かな構文ハイライトを提供します。

- **未使用** / 変更された / ムーブされた変数を区別します。
- **ケイパビリティ付き参照**を異なる色で表示します。
- **検証済み**のコードパスと未検証のコードパスを区別して示します。
- **純粋**関数とコンテキスト使用または副作用を持つ関数で異なる色調を用います。

## 設定 {#configuration}

サーバーは、クライアントが `initializationOptions`（起動時）**および** `workspace/didChangeConfiguration`（再起動不要でライブ反映）を通じて送信するすべての設定ノブを尊重します。`workspace/didChangeConfiguration` 経由で送信された入れ子の `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }` オブジェクトは、以下に示す同じ `LspConfig` キーにフラット化されます。

### `initializationOptions` キー {#initializationoptions-keys}

| キー | 型 | デフォルト | 用途 |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | 篩型診断のマスタースイッチ。 |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | 呼び出しごとの期限：100 ms、1 s、または設定された `verificationTimeout`。 |
| `showCounterexamples` | bool | `true` | 診断情報に具体的な反例を含めます。 |
| `maxCounterexampleTraces` | int | `5` | 反例内の実行トレースステップ数の上限。 |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | カーソル位置の篩型検証におけるソルバー非依存の検証戦略（`"disabled"` はワーカークエリを無効化し `unknown` を返します）。 |
| `verificationTimeout` | int (ms) | `50` | ライブカーソル検証におけるクエリごとの検証タイムアウト（エイリアス `smtTimeout` も受け付けます）。 |
| `cacheValidationResults` | bool | `true` | 変更されていない篩型が再実行されないよう検証クエリをキャッシュします。 |
| `cacheTtlSeconds` | int | `300` | キャッシュエントリの TTL。 |
| `cacheMaxEntries` | int | `1000` | キャッシュ容量。縮小時には最も古いエントリから破棄されます。 |
| `cbgrEnableProfiling` | bool | `false` | CBGR 実行時プロファイリング計測を有効にします。 |
| `cbgrShowOptimizationHints` | bool | `false` | オプトインの CBGR インレイヒント（`0ns` / `~1.5ns` バッジ）。 |
| `verificationShowCostWarnings` | bool | `true` | 関数の検証に時間がかかる場合に診断を公開します。 |
| `verificationSlowThresholdMs` | int | `5000` | 関数が「遅い」とみなされるしきい値。 |
| `lint.enabled` | bool | `true` | 診断の公開時に、保存済みドキュメントに対して `verum lint` を実行します（フラットエイリアス: `lintEnabled`）。 |
| `lint.profile` | string \| null | `null` | `verum lint` に転送される任意の `--profile NAME`（フラットエイリアス: `lintProfile`）。 |
| `lint.binary` | string \| null | `null` | Lint に使用する `verum` バイナリの明示的なパス（`null` の場合は `PATH` を使用、フラットエイリアス: `lintBinary`）。 |
| `fmt.enabled` | bool | `true` | `textDocument/formatting` を `verum fmt` にルーティングします（`false` の場合は LSP 内蔵フォーマッタにフォールバック、フラットエイリアス: `fmtEnabled`）。 |
| `fmt.binary` | string \| null | `null` | フォーマットに使用する `verum` バイナリの明示的なパス（`null` の場合は `PATH` を使用、フラットエイリアス: `fmtBinary`）。 |
| `libraryRoots` | Record\<string, string\> | `{}` | ソースライブラリ向けに cog 名から絶対ソースルートディレクトリへ対応付ける任意の起動時マップ。 |

サーバーは `initialize` 時にこれらのキーを一度適用し、`workspace/didChangeConfiguration` を受け取るたびに再適用します。キャッシュはその場で `resize` されるため、新しい容量が許す限りウォームエントリは維持されます。なお、`verum_lsp` は `verum.toml` の `[lsp]` セクションではなく、LSP の `initializationOptions` および `workspace/didChangeConfiguration` から設定を読み取ります。

### エディタ側のオーバーライド（VS Code） {#editor-side-overrides-vs-code}

VS Code 拡張機能は `settings.json` で次の `verum.*` 設定を提供し、起動時およびライブ設定変更時にサーバー向けのキーを転送します。

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code スキーマ対完全な LSP 初期化オプション"}
`verum.lsp.smtTimeout` は `smtTimeout` として転送されます（`verum lsp` は `verificationTimeout` と併せてこれを受け付けます）。追加のサーバー側キーである `verificationEngine`、`verificationTimeout`、`lint.*`、`fmt.*`、および `libraryRoots` は、VS Code 拡張機能マニフェストの設定として宣言されるのではなく、LSP の `initializationOptions` を通じて `verum lsp` が直接受け付けます（たとえば Neovim やカスタム LSP クライアントなど）。
:::

### カスタム `verum/*` JSON-RPC メソッド — アーキテクチャ {#custom-verum-json-rpc-methods-architecture}

サポートされている `verum/*` メソッドは[カスタム LSP 拡張](#custom-lsp-extensions)に一覧表示されています。呼び出し経路は次のとおりです。

1. クライアントは stdio / TCP / パイプのトランスポート経由で `verum/validateRefinement`（または同様のメソッド）を送信します。
2. LSP ルーターは、標準のカスタムメソッドチェーンを通じて登録された対応する `handle_*` 非同期メソッドにディスパッチします。
3. 篩型ハンドラは開かれているドキュメントをキャプチャし、その正確なソースを解析します。検証処理は専用の `verum-smt-worker` スレッドに SMT 作業を送信します。解析中にドキュメントが変更された、閉じられた、または開き直された場合、レスポンスは拒否されます。
4. ワーカースレッドはソルバーアダプタのコンテキストを排他的に所有し、`tokio.sync.oneshot` を通じて `SmtCheckResult` を返します。await 境界を越えるのは `Send` な型のみです。
5. `getEscapeAnalysis` と `getProfile` は SMT レイヤに触れず、ハンドラの非同期コンテキスト上で直接実行されます。

補完的なクライアント側のインターフェース：

- `verum.showEscapeAnalysis`（VS Code コマンド）はカーソルを再配置して `editor.action.showHover` を呼び出します。ホバーバブルにはサーバーが返した完全な CBGR Markdown がすでに含まれています。
- クイックフィックスや `&checked` への昇格は、LSP がすでにルーティングしている標準の `textDocument/codeAction` を通じても利用できます。
- `verum profile` / `verum verify --profile` CLI コマンドは、引き続き非対話型のエントリポイントです。

## エディタ統合 {#editor-integration}

### VS Code {#vs-code}

Marketplace から [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) をインストールするか、ターミナルで次のコマンドを実行します。VS Code 1.150 以降が必要です。

```bash
code --install-extension MaximSereda.verum-vscode
```

VS Code 拡張機能固有の機能：

- インライン反例エクスプローラー。
- 「カーソル位置のテストを実行」コードレンズ。
- 明確な結論不能（inconclusive）結果を区別して扱う明示的なカーソル篩型検証。

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDEs {#jetbrains-ides}

マーケットプレイスから **Verum** プラグインをインストールします。ネイティブの LSP クライアントを登録し、IntelliJ のインテンションメニューに Verum 固有のクイックフィックスを公開します。

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / 任意の LSP 対応エディタ {#kate-sublime-any-lsp-capable-editor}

汎用 LSP 設定：コマンド `verum lsp`、ルートマーカー `verum.toml`、ファイルタイプ `.vr`。

## カスタム LSP 拡張 {#custom-lsp-extensions}

標準の LSP 3.17 に加えて、Verum サーバーは次の JSON-RPC メソッドをルーティングします。

| メソッド | 用途 |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource` | `core.*` モジュール URI に対して埋め込み標準ライブラリのソーステキストを返します（標準ライブラリへの定義ジャンプで使用）。 |
| `verum/validateRefinement` | カーソル位置の篩型を検証します。反例とクイックフィックス編集を含む `{ status, valid, diagnostics, performance_ms }` を返します。 |
| `verum/promoteToChecked` | 証明コメント付きで `&T` → `&checked T` にアップグレードします。適用すべき `TextEdit` 一覧を返します。 |
| `verum/inferRefinement` | シンボルの使用箇所から最もタイトな篩型を推論します。`{ inferred_type, confidence, usages, edits }` を返します。 |
| `verum/getEscapeAnalysis` | カーソル下の参照シジルに対する CBGR エスケープ解析レポート。`{ markdown, range, sigil, tier, derefCostNs, promotable }` を返します。 |
| `verum/getProfile` | ダッシュボード webview で使用される、キャッシュ済みのドキュメント単位コンパイル / CBGR プロファイリングサマリーを返します。 |
| `verum/documentSnapshot` | 開かれているドキュメントの `verum-document-analysis/1`（ソースハッシュ、バージョン、診断、宣言、コンテキスト、mount 情報、依存関係の診断）を返します。 |
| `verum/documentEvidence` | 開かれているドキュメントスナップショットに対する構造化された検証・解析エビデンスを返します。 |
| `verum/projectSnapshot` | 開かれているドキュメントおよびソース依存関係にわたる `verum-project-analysis/1`（`coverage: "open-documents-and-source-dependencies"`）を、インポートトポロジおよびライブラリメタデータを含めて返します。 |
| `verum/checkSnapshot` | 開かれているドキュメント（ウォームパス）または一時的な代替ドラフトソースをチェックし、返却時に開かれているバッファを復元します。 |

これらのメソッドは LSP サービスのカスタムメソッドチェーンを通じて登録されます。篩型メソッドを駆動する SMT アダプタセッションは、非同期ランタイムから隔離された専用の OS スレッド（`verum-smt-worker`）上で実行されるため、`Send` 境界を越える Future が非 `Send` なアダプタバインディング型を捕捉することはありません。

## 解析リビジョンと検証結果 {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` は `{ textDocument: { uri }, version }` を受け取り、`verum-document-analysis/1`（正確なソースハッシュ、バージョン、コンパイラ診断、宣言範囲、コンテキスト要件、および mount 情報）を返します。バージョンが一致しない場合は `ContentModified` で拒否されます。`verum/documentEvidence` は開かれているドキュメントスナップショットの構造化エビデンスを検査し、`verum/checkSnapshot` はウォームな開かれているバッファまたは一時的なドラフトソースのいずれかをチェックして、終了時に開かれているバッファを復元します。`verum/projectSnapshot` は開かれているドキュメントおよびソース依存関係にわたる `verum-project-analysis/1` を `coverage: "open-documents-and-source-dependencies"` として返しますが、これはプロジェクト全体の証明ではありません。[Studio](./studio.md) および [VS Code 拡張機能](./vscode-extension.md) はこれらの共通射影を利用します。

篩型メソッドは `text_document`、`include_proof`、`inferred_type`、`performance_ms` のような snake_case フィールドを使用します。対象ドキュメントは LSP セッション内で開かれている必要があります。`verum/validateRefinement` は次のいずれかを報告します。

| ステータス | 意味 |
|--------|---------|
| `valid` | 選択された篩義務が解消されました。 |
| `invalid` | その義務に対する反例が見つかりました。 |
| `unknown` | 検証が無効化されているか、選択されたワーカーで未サポート、タイムアウト、または結論不能です。 |
| `not_applicable` | カーソル位置にサポートされた篩義務が見つかりませんでした。 |

互換用フィールド `valid` は、ステータスが `valid` の場合にのみ `true` になります。義務が存在しない場合、結果が欠落している場合、またはタイムアウトした場合は、決して証明成功として提示されてはなりません。検証キャッシュはソース内容、カーソル位置、モード、および設定に紐付けられます。結論不能な結果はキャッシュされません。`verificationEngine` を `"disabled"` に設定すると、妥当性を主張するのではなく `unknown` を返します。このカーソル操作は関数全体やプロジェクト全体の正当性を確立するものではありません。それらの義務には検証コマンドを使用してください。

## パフォーマンス {#performance}

言語サーバーは、大規模なワークスペースでも編集の応答性を維持するため、次の 3 つのインクリメンタル機構を組み合わせています。

- **宣言対本体のインターフェースフィンガープリント**: 各モジュールは、エクスポートされた宣言のソース位置に依存しないハッシュを関数本体とは別に計算します。依存関係における本体のみの編集では、変更されていないコンシューマの型チェック結果をキャッシュから再利用し、依存モジュールを再型チェックすることなく定義スパンをその場で更新します。シグネチャやエクスポートが変更された場合は、影響を受けるコンシューマを再チェックします。
- **遅延起動の検証ワーカー**: 専用のバックグラウンド検証ワーカースレッドは、サーバー起動時ではなく最初の篩型検証リクエスト時に遅延起動されるため、通常の編集作業でのコールドスタート時間が短く保たれます。篩型クエリは呼び出しごとの期限を遵守し、同一のソースと設定に対してキャッシュ結果を再利用します。期限によるタイムアウトが検証成功として扱われることはありません。
- **シャーディングされた `VRMETA2` `CoreMetadataIndex`**: 標準ライブラリの型メタデータは、シャーディングされた `VRMETA2` サイドカーから読み込まれます。起動時にはモジュールディレクトリのみをデコードし（組み込みリリースメタデータの場合はゼロコピー）、個別の標準ライブラリモジュールシャードはインポートによる参照時にオンデマンドでデコードされます。

## ロギングと診断 {#logging-and-diagnostics}

stdio モードでは `stdout` と `stderr` が LSP JSON-RPC ストリームを運ぶため、`verum lsp` はサーバーのトレーシングログを `/tmp/verum-lsp.log` に追記します。

```bash
tail -f /tmp/verum-lsp.log
```

また、エディタの LSP トレースレベルを `"verbose"` に設定すると、JSON-RPC メッセージ、リクエストの所要時間、キャッシュヒット率、および検証ワーカーの判断をエディタの出力パネルで直接確認できます。

## 敵対的入力に対する堅牢性 {#robustness-against-adversarial-input}

LSP はエディタのプロセス内、または長寿命のサーバーサブプロセスとして動作するため、どのリクエストハンドラであってもパニックが起きると言語サーバー接続が切断され、手動での再起動を余儀なくされます。Verum の LSP は厳格な **no-panic-on-any-input（いかなる入力でもパニックしない）** コントラクトを掲げており、任意のドキュメントテキストとカーソル位置を受け取るすべてのエントリポイントは、以下のような入力に対してもクラッシュせずに終了しなければなりません。

- **マルチバイト UTF-8 カーソル** — 結合アクセント（`U+0301`）、4 バイトの補助面コードポイント（`U+1F980`）、CJK 識別子（`测试`、`函数`）、識別子やコメント位置におけるギリシャ文字・キリル文字・ヘブライ文字・アラビア文字。LSP 経由で送られるカーソル位置は（UTF-16 ↔ UTF-8 の列丸めにより）マルチバイトシーケンスの途中に落ちることがありますが、サーバーはスライスでパニックするのではなく、直前の文字境界に丸め込み（clamp）ます。
- **不均衡な区切り記号**（例：`((((((`、`}}}}}}`、入れ子・交差した `({[<({[<({[<`）。
- **途中で切れたトークン** — 単語の途中で切断されたあらゆるキーワードや構造形式。
- **病的な構造入力** — 256 段の深いネストを持つジェネリクス、1000 アームの `match`、1000 ステップのメソッドチェーン、256 個積み重なった `@inline` 属性、64 KB の 1 行ドキュメント、10 万行の空行ドキュメント。
- **不正なエスケープシーケンス** — 終端されていない形式を含む、文字列リテラルおよび文字リテラル内の不正なエスケープ。
- **ソース途中の NUL バイト**。

サーバーの UTF-8 セーフなテキストプリミティブは `verum_common::text_utf8` に置かれており、LSP、REPL、診断システム、およびバイトコード逆アセンブラ間で共有されています。

- `clamp_to_char_boundary(text, byte_offset)` — バイトオフセットを直前の文字境界へ切り下げます。
- `safe_prefix(text, byte_offset)` — UTF-8 セーフな `&text[..n]` の代替です。
- `truncate_chars(text, max_chars)` — 文字数単位の切り詰めを行います（診断プレビュースニペット用）。
- `find_word_bounds(text, byte_offset, is_word_char)` — 文字境界における単語の開始・終了バイト境界を返します。`prepare_rename`、`word_at_position`、`complete_at_position` で使用されます。

これらのプリミティブはホットパス上でゼロアロケーション、標準ライブラリのみ（`is_char_boundary` / `char_indices`）を使用し、`O(prefix-length)` で動作します。これは置き換え前のバグを含んだアドホックなコードと同じ計算量境界です。

## 関連項目 {#see-also}

- **[CLI](/ja/docs/tooling/cli)** — `verum lsp` サブコマンド。
- **[Studio](/ja/docs/tooling/studio)** — 同じ言語サービスを使用するグラフィカルワークスペース。
- **[REPL](/ja/docs/tooling/repl)** — 行指向の対話モード。
- **[インストール](/ja/docs/getting-started/installation)** — エディタのセットアップ。
