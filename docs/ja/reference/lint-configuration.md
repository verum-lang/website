---
sidebar_position: 11
title: Lint 設定
description: "Verum ドキュメント: Lint 設定。"
locale: "ja"
canonicalId: "reference/lint-configuration"
canonicalSha256: "a2fb7a680f9c3c5e"
slug: "/ja/docs/reference/lint-configuration"
---

# `[lint]` 設定 {#lint-configuration}

`verum lint` は `verum.toml` 内の `[lint]` ブロックからポリシーを読み込みます。マニフェストを簡潔に保ちたい場合は、専用の `.verum/lint.toml` から読み込むこともできます。スキーマはマニフェストの他のセクション（`[verify]`、`[linker]`、`[codegen]`）を反映しているため、Verum で他の設定をしたことがあればすぐに馴染めるでしょう。

これまでのリンターと一線を画しているのは、汎用的な AST ビジターでは実現できないレベルでルールが**言語を認識する（language-aware）**点です。

- **篩型対応（Refinement-aware）** — ルールは述語の形状（`Int{ x > 0 }`）を読み取り、冗長な制約や欠落している制約に反応できます。
- **ケイパビリティ対応（Capability-aware）** — `[lint.capability_policy]` ルールは明示的なケイパビリティアノテーション向けに構成されています（注：`@cap(...)` は現在属性バリデータに未登録であり、`W0400` を出力します。[属性レジストリ](/ja/docs/reference/attribute-registry)を参照してください）。
- **コンテキスト対応（Context-aware）** — `using [Database, Logger]` 節が第一級のルール入力として扱われます。
- **CBGR ティア対応（CBGR-tier-aware）** — 管理された `&`（約 15 ns）と `&checked`（0 ns）と `&unsafe` の違いが診断に表れ、バジェットルールによってモジュールごとのコスト上限が強制されます。

以下のリファレンスでは、`verum lint` の完全な設定スキーマを解説します。

## クイックスタート {#quick-start}

デフォルト設定は妥当なものになっており、`[lint]` ブロックを持たないプロジェクトでは `recommended` プリセットが使用されます。カスタマイズするには以下のように記述します。

```toml
# verum.toml
[lint]
extends = "recommended"           # または "minimal" | "strict" | "relaxed"

# ルールごとに深刻度を調整
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# ルール固有の設定項目
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# ファイルごとの上書き
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

これだけです。以降のセクションでは、利用可能なすべての設定項目を説明します。

### 実行可能な lint クリーン例 {#runnable-lint-clean-example}

以下のファイルを保存し、`verum run` とあわせて `verum lint` を実行して、篩型・借用パラメータ・明示的なアサーションが `recommended` および `strict` プリセットを問題なく通過することを確認できます。

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## トップレベルの `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # ベースプリセット (§ プリセット)
disabled = []                     # 無効化するルール（同義: severity = "off"）
denied   = ["deprecated-syntax"]  # 深刻度を強制的に error にするルール
allowed  = []                     # 無効化するルール（"allow" リント系動詞）
warned   = []                     # 深刻度を強制的に warn にするルール
```

| キー | 型 | デフォルト | 意味 |
|-----|------|---------|---------|
| `extends` | string | `"recommended"` | 継承元の組み込みプリセット。[§ プリセット](#presets)を参照してください。 |
| `disabled` | list of strings | `[]` | 完全に無効化するルール。`severity.<rule> = "off"` と同じ効果です。 |
| `denied` | list of strings | `[]` | 深刻度を強制的に `error` にします。 |
| `warned` | list of strings | `[]` | 強制的に `warn` にします。 |
| `allowed` | list of strings | `[]` | 出力を抑制します（`disabled` の同義語、libtest の慣習）。 |

## ルールごとの深刻度 {#per-rule-severity}

ルールを無効化せずにデフォルトのレベルを上書きします。

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # disabled = ["todo-in-code"] と同等
```

受け付けられる値：`error | warn | info | hint | off`。

参照されたルール名、`extends` のプリセット／グループ、およびドキュメントポリシーの真偽値を検証するには、`verum lint --validate-config` を実行してください。

## ルールごとの設定 {#per-rule-configuration}

ルール固有のテーブルは `[lint.rules.<rule_name>]` の下に配置します。現在、エンジンは以下の 3 つのルール別設定テーブルを読み込みます。

```toml
[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.rules.documentation-policy]
public_must_have_doc = true
```

`LintConfig::rule_config` は `serde::Deserialize` のデフォルトを使用してルール別テーブルを寛容にデシリアライズするため、ルールテーブル内の未知のキーは拒否されず無視されます。

## ファイルごとの上書き {#per-file-overrides}

相対パスに対して glob（または部分文字列）で一致させます。

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

各上書きでは `allow`、`deny`、`warn`、`disable` を指定できます。

## プロファイル {#profiles}

名前付きプロファイルは `verum lint --profile <name>`（または環境変数 `VERUM_LINT_PROFILE`）で選択します。プロファイルはデフォルトで継承を行い、`extends`、深刻度リスト、およびルールごとの深刻度を上書きできます。

```toml
[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]

[lint.profiles.dev]
extends = "recommended"

[lint.profiles.legacy]
extends  = "relaxed"
disabled = ["public-must-have-doc"]
```

これは `[verify.profiles.<name>]` を反映した設計です。CI で `verum lint` を呼び出す際は、`--deny-warnings` や `--format sarif` などの CLI フラグを渡してください。

## アーキテクチャ / レイヤリング {#architecture-layering}

レイヤリングと禁止リスト（ban list）により、モジュールのインポート制約を機械的に強制されるルールへと変換できます。

```toml
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# 方向性あり: 「X は Y からインポートできない」
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

解決方法：すべての `mount X.Y.Z` が、インポート元ファイルのレイヤーのルールと明示的な禁止リストに対して照合されます。違反は `architecture-violation` のリント検出として報告されます。

## 命名規則 {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # 外部規約に合わせる FFI 型
```

認識される値：`snake_case`、`kebab-case`、`PascalCase`、`camelCase`、`SCREAMING_SNAKE_CASE`、`lowercase`、`UPPERCASE`。認識されない値は設定読み込みエラーになります。

## Verum 独自のポリシーブロック {#verum-unique-policy-blocks}

これらのブロックはこのリンターの最大の特長です。型レベルで篩型、コンテキストシステム、ケイパビリティ、およびティア付きメモリモデルを公開している言語は他にないため、他のどの言語にもこのような機能はありません。

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # 公開関数: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # 篩型パラメータは @verify を暗黙に要求
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="将来予定の @cap(...) 属性のステータス"}
以下の `[lint.capability_policy]` スキーマキーは `verum.toml` でパースされますが、`@cap(...)` はコンパイラの属性バリデータにまだ登録されていません（現在 `@cap(...)` を使用すると `W0400` が出力されます。[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)を参照してください）。
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap 宣言
require_cap_for_ffi      = true
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

`forbid`、`allow`、`forbid_all` の各キーは、VPN スタイルの明示的リストを反映しています。解決はマニフェストセクションの glob 優先順位（より具体的なパスが優先）に従います。

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe が必須
```

`cbgr-budget-exceeded` によって読み取られます。`measurements` を通じて有効なプロファイルファイルが設定されている場合、リントは記録された `deref_ns_p99` の値をバジェットと比較します。利用できない場合は、1 回の参照外しあたり 15 ns の静的推定値にフォールバックします。

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ @verify(...) が必須
```

## ドキュメントポリシー {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
```

## 命名以外のスタイルポリシー {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
```

## 深刻度 / 出力 / 修正ポリシー {#severity-output-fix-policy}

出力形式、自動修正の適用、深刻度のしきい値、および警告のエラー昇格は、独立した `[lint.policy]` や `[lint.output]` マニフェストテーブルではなく、`verum lint` の CLI フラグで制御します。

- `--fix` — 構造化編集を提供するルールに対して自動修正を適用します。
- `--format pretty|human|json|sarif|github-actions|tap` — 出力形式を選択します。
- `--severity error|warn|info|hint` — 報告する最小深刻度を指定します。
- `--deny-warnings` / `--max-warnings <N>` — 警告時に CI を失敗させます。
- `--color auto|always|never`（または `NO_COLOR=1`） — ターミナルのカラー出力を制御します。

## 出力スキーマ {#output-schemas}

各 `--format` は安定したドキュメント化済みのストリームを生成するため、CI スクリプトやダッシュボードはパッチリリース間で出力形状が変わらないことを前提に動作できます。

### `--format human` — スパン下線付き診断 {#format-human-span-underlined-diagnostics}

すべての Rust / Python / JS 開発者にとって見慣れた形式です。角括弧内のルールコード、`--> ` に続くファイルパス、問題のあるソース行、問題箇所の列を指すキャレット下線、そしてルールが提案を提供する場合のヘルプ行が含まれます。`Box::new(5)` に対しては、割り当ての診断が 13 列目に表示されます。2 つ目の診断は 16 列目の `::` 区切り文字を指します。

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

キャレットの長さはその列から始まる識別子様トークンを辿り、極端に長い行で画面が埋め尽くされないよう最大 80 文字に制限されます。ANSI カラーは既存の `--color` 対応パスを通じて付加されます。`NO_COLOR=1` を設定すると、同じ診断がモノクロで出力されます — ANSI を除去する CI ログで便利です。

人間が読む場合はこの形式が推奨デフォルトです。`pretty` 形式は、その出力を解析する既存スクリプトとの互換性のために引き続き利用可能です（デフォルトはこの形式です）。

### `--format json` — 改行区切り JSON {#format-json-newline-delimited-json}

1 行につき 1 つの問題が出力されます。すべての行に `schema_version` が含まれるため、コンシューマはフィールドをパースする前にその形式を解釈できるか確認できます。新しいフィールドの追加は非破壊的変更であり、フィールドの名前変更や削除ではバージョンが上がります。以下の割り当て診断は可読性のために整形展開しています。

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| フィールド | 型 | 備考 |
|-------|------|-------|
| `event` | string | 診断行では常に `"lint"` |
| `schema_version` | integer | `1` |
| `rule` | string | ケバブケース（kebab-case）のルール名 |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | 実行ディレクトリからの相対パス |
| `line` | integer | 1 始まり |
| `column` | integer | 1 始まり |
| `message` | string | 人間が読める要約 |
| `fixable` | boolean | `--fix` がこの問題を修復する方法を知っている場合は `true` |
| `suggestion` | string | 置換 / ヒントテキスト。`fixable` が `true` の場合に存在し、修正不可能な問題でも手動対応のヒントとして出力されることがあります |
| `fix.edits` | array | 自動修正が利用可能な場合の LSP スタイルの構造化編集情報。正確な置換内容を持つ `fixable` な問題にのみ存在します。各要素は `{start_line, start_column, end_line, end_column, new_text}` で、すべて 1 始まりです。このフィールドの追加は非破壊的変更であり、`schema_version` は 1 のままです。`fix` を認識しないコンシューマはこれを無視します |

#### ストリーミングと順序 {#streaming-ordering}

`--format json` は、実行時に `--baseline`（読み込みおよび `--write-baseline`）も `--fix` も使用しない場合、**ストリーミングモード**で動作します。診断は各ファイルのファイル単位フェーズが完了するたびに stdout へフラッシュされ、ファイル横断（cross-file）の検出結果はファイル横断フェーズの最後に送出されます。Time-to-first-byte（最初のバイトが出力されるまでの時間）が「コーパス全体のレイテンシ」から「単一ファイルのレイテンシ」へ短縮されるため、後続ファイルの解析中でも最初の問題を表示したい IDE や CI のコンシューマにとって有用です。

その結果、**出力順はファイル順ではありません**。ストリーミング順はワーカースレッドの完了順に従うため、rayon による並列実行下では非決定的になります。診断のスキーマ上安定した識別子は `(rule, file, line, column)` であるため、ソートされた一覧が必要なコンシューマはこれらのキーで事後ソートしてください。

`--baseline` / `--write-baseline` / `--fix` のいずれかが有効な場合、ランナーは非ストリーミングパスにフォールバックします。すべての診断がバッファリングされ、ソート・フィルタリングされた上で単一ブロックとして出力されます。スキーマとフィールド集合は同一であり、順序のみが異なります。

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

1 回の実行につき OASIS SARIF 2.1.0 スキーマに準拠した 1 つの JSON ドキュメントを出力します。GitHub Code Scanning、Azure DevOps、および大半の静的解析アグリゲータで使用されます。レベルの語彙は以下のようにマッピングされます。

| Verum レベル | SARIF レベル |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | （省略） |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` に続いて `1..N` プランと、問題ごとに 1 つの `ok` / `not ok` 行が出力されます。エラーと警告は `not ok` を出力し、info と hint は厳格な TAP コンシューマが非ブロッキングな問題で失敗しないよう `ok ... # SKIP info` を出力します。各 `not ok` にはルール、レベル、ファイル、行、列を含む YAML 診断ブロックが付きます。

### `--format github-actions` {#format-github-actions}

問題ごとに 1 つのワークフローアノテーション行が出力されます。
`::error file=path,line=N,col=M,title=<rule><message>`。メッセージ内の改行は `%0A` にエンコードされるため、複数行のメッセージも GitHub の行単位アノテーションパーサーで壊れずに処理されます。

## ソース内属性 {#in-source-attributes}

`verum.toml` を変更せずに特定のアイテムに対して設定を上書きします。ケバブケース（kebab-case）のルール名は文字列リテラルとしてクォートする必要があります（クォートがないと、`unused-import` は減算 `unused - import` として構文解析されます）。

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

任意の `reason = "..."` 引数は、ソースを読むレビュアー向けに*なぜ*そのリントが抑制されたのかを文書化します。

属性のスコープ：

- `fn` 上 → その関数のソーススパンを対象とします
- `type` 上 → その型宣言のソーススパンを対象とします
- `theorem`、`lemma`、`corollary`、または `axiom` 上 → その宣言のソーススパンを対象とします
- モジュール（ファイル）レベル → そのファイル内のすべての行を対象とします

## ルールの非推奨化と移行 {#rule-deprecations-migration}

ルール名が変更された場合（または削除が予定された場合）、ルールは即座に消滅するわけではありません — そうするとそのルールを参照しているすべての設定が壊れてしまいます。代わりにルールは *Deprecated* ステータスへ移行します。自身の診断は発火しなくなりますが、それへの参照（`[lint.severity]`、`@allow / @deny / @warn`、CLI フラグ）は 1 マイナーリリース期間中動作し続け、置き換え先のルールを示すヒントを出力します。

非推奨化サイクル：

1. **非推奨としてマーク。** ルールは `since: "<version>"` と `replacement: Some(...)` を伴って `DEPRECATED_RULES` サイドマップへ移動します。`--list-rules` では `[DEPRECATED — use new-name]` と注記されます。
2. **1 リリースの猶予期間。** この期間中は新旧どちらの名前も機能し、古い名前への抑制指定も新しいルールの発火に引き続き適用されます。
3. **削除。** 次のマイナーリリースで、カタログと非推奨マップの両方からエントリが削除されます。まだ古い名前を参照している設定は `--validate-config` で失敗します。

この非推奨化ワークフローを通じてルールが名前変更または廃止されるまで、非推奨ルール一覧は空です。

## リントグループ {#lint-groups}

`extends` は 4 つの組み込みプリセットに*加えて*、オプトインのルール群を指定する `verum::<group>` ハンドルを受け付けます。`[lint.severity]` に各ルール名を列挙することなく、名前付きのルール一式を有効にしたい場合にグループを使用します。

```toml
[lint]
extends = "verum::strict"
```

利用可能なグループ：

| グループ | メンバー |
|-------|---------|
| `verum::correctness` | すべての error レベルのルール。実際のバグを捕捉する最小限のゲートです。 |
| `verum::strict` | すべての安全性および検証ルール、ならびにすべての error レベルのルール。CI 向けです。 |
| `verum::pedantic` | すべての hint レベルのルール。コードベースのリファクタリング向けモードです。 |
| `verum::nursery` | 実験的ルール（`inconsistent-public-doc`、`unused-public`、`mount-cycle-via-stdlib`）。他のすべてのプリセットではデフォルトでオフです。 |
| `verum::deprecated` | 削除予定のルール。非推奨化されたルールがない場合は空です。 |

`verum lint --list-groups` を実行すると、各グループと現在のメンバールール一覧が出力されます — レジストリが唯一の信頼できる情報源であるため、このコマンドはバイナリが実際に適用する内容と常に一致します。

## カスタムルール {#custom-rules}

**部分文字列パターン（substring pattern）**ルール（`line.contains` によるリテラル部分文字列一致を用いた高速な行単位テキストスキャン）と **AST パターン**ルール（AST 対応で厳密に高精度 — パース済みモジュールを走査するため文字列リテラルやコメント内の部分文字列に誤爆しません）の 2 種類があります。ルールには `pattern` または `[lint.custom.ast_match]` のいずれか一方だけを指定します。

### パターンルール {#regex-rules}

```toml
[[lint.custom]]
name        = "no-raw-todo"
pattern     = "TODO:"
message     = "TODO must reference an issue: TODO(#XXXX)"
level       = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
suggestion  = "TODO(#XXXX):"   # 任意の手動修正ヒント
```

`pattern` と `paths` / `exclude` のいずれも、PCRE 正規表現やシェル glob ではなく、リテラル部分文字列一致（`line.contains(&rule.pattern)` および `path.contains(p)`）を使用します。

### AST パターンルール {#ast-pattern-rules}

```toml
# 1. メソッド呼び出し一致: あらゆる `.method(...)` 呼び出し。
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. 自由関数呼び出し一致: ドット区切りパスの呼び出し先。
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. 属性一致: この @attribute を持つあらゆるアイテム。
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. unsafe ブロック一致: あらゆる `unsafe { ... }` ブロック。
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

これら 4 つの `kind` 値は、ほとんどのチームが必要とする AST 形状（メソッド呼び出し、自由関数呼び出し、属性チェック、および `unsafe` ブロック）を網羅しています。各ルールは `verum_ast.Visitor` 経由でパース済みモジュールを走査し、自身の `name` で診断を出力するため、組み込みルールと同じ `[lint.severity]`、ファイルごとの上書き、`@allow(...)` 属性、および `--severity` フィルタがユーザールールにも一様に適用されます。

| フィールド | 必須 | 意味 |
|-------|----------|---------|
| `name` | はい | ルール名（ケバブケース、組み込みルールと競合不可） |
| `pattern` | `pattern` / `ast_match` のいずれか | ソース行ごとに一致判定されるリテラル部分文字列（`line.contains`） |
| `ast_match.kind` | `pattern` / `ast_match` のいずれか | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | `method_call` の場合 | メソッド名（例：`"unwrap"`）。空の場合は任意のメソッドに一致 |
| `ast_match.path` | `call` の場合 | ドット区切りの呼び出し先パス（例：`"core.unsafe.from_raw"`）。空の場合は任意の自由関数呼び出しに一致 |
| `ast_match.name` | `attribute` の場合 | `@` を除いた属性名（例：`"deprecated"`） |
| `message` / `description` | はい | 表示するメッセージ |
| `level` / `severity` | いいえ | `error \| warn \| info \| hint`。デフォルトは `warn` |
| `paths` | いいえ | 対象とするパス部分文字列（`path.contains`） |
| `exclude` | いいえ | 除外するパス部分文字列（`path.contains`） |
| `suggestion` | いいえ | 診断と併せて表示される任意のヒントテキスト |

## プリセット {#presets}

組み込みの `extends` 値です。各プリセットは以下の表に従って深刻度マップを設定します。明示的な `[lint.severity]` エントリは常にプリセットの選択よりも優先されるため、`extends = "strict"` かつ `severity.deprecated-syntax = "warn"` とすると、その単一ルール以外はすべて厳格モードが維持されます。

| プリセット | 動作 |
|--------|-----------|
| `minimal` | `Error` レベルのルールのみが error として残り、それ以外はすべて `Off` になります。レガシーコードを警告の洪水なしに Verum へ移植する際に有用です。 |
| `recommended` *(デフォルト)* | 各ルールが組み込みのレベルを維持します。プリセットが指定されない場合の標準動作です。 |
| `strict` | すべての error は error のまま維持され、**安全性（Safety）**および**検証（Verification）**の警告が *error に昇格*します。それ以外は各レベルを維持します。CI 向けです。 |
| `relaxed` | error は error のまま維持され、warning → info、info → hint に降格します。ビルドを失敗させない IDE 専用の「提案モード」として有用です。 |

以下の表は、一般的なルールに対する各プリセットの影響を示しています。完全なカタログは `verum lint --list-rules` で確認できます。

| ルール | カテゴリ | デフォルト | minimal | recommended | strict | relaxed |
|------|---------|---------|---------|------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

実装：`lint` モジュールの `LintPreset.level_for` を参照してください。

## 優先順位スタック {#precedence-stack}

`verum lint` が `(rule, file, item)` に対する実効深刻度を解決する際は、以下の順序（最優先から順）でルールを適用します。

1. **ソース内属性** — アイテムまたはそれを囲むファイル上の `@allow("rule")`、`@deny("rule")`、`@warn("rule")`（一致する最小の行スパンが優先）。`@allow` は設定による深刻度ルックアップが実行される前に一致する診断を除外します。`@deny` および `@warn` は、ファイル設定またはルール設定エントリによって上書きされない限り、アイテムの診断レベルを設定します。
2. **アクティブなプロファイル** — `--profile <name>` または `$VERUM_LINT_PROFILE`（`[lint.profiles.<name>]`）で選択され、ベース設定の上にマージされます。
3. **ファイルごとの上書き** — `[lint.per_file_overrides]`（一致する最長の glob パターンが優先）。
4. **ルールごとの深刻度** — `[lint.severity]`。
5. **許可 / 拒否 / 警告 / 無効リスト** — トップレベルの `[lint]`（`disabled`、`allowed`、`denied`、`warned`）。
6. **継承プリセットまたはグループ** — `recommended` / `strict` / `minimal` / `relaxed` または `verum::<group>`。
7. **組み込みデフォルト** — ルール本来のレベル。

空または未設定のエントリは下位へフォールスルーします。明示的な `off`（または `allow` / `disable`）はその層でルールを抑制します。ルールごとの深刻度が解決された後、CLI の実行時オプションが適用されます。`--severity <level>` はその閾値以上の診断に出力を絞り込み、`--baseline` はベースライン登録済みの問題を抑制し、`--deny-warnings` / `--max-warnings <N>` は終了ステータスを制御します。

## CLI サーフェス {#cli-surface}

`--fix` および `--deny-warnings` に加えて、以下のオプションがあります。

```bash
verum lint --profile ci                  # アクティブなプロファイル
verum lint --explain unused-import       # ルールのドキュメントと例を表示
verum lint --list-rules                  # 既知の全ルールとカテゴリを表示
verum lint --list-groups                 # 全リントグループとメンバールールを表示
verum lint --validate-config             # 設定のみを検証し、0/非0 で終了
verum lint --since origin/main           # 指定リファレンスから変更されたファイルのみ対象
verum lint --new-only-since origin/main  # 指定リファレンス以降に新たに導入された問題のみ対象
verum lint --severity error              # このレベル以上を報告
verum lint --format human                # スパン下線付きの人間向け出力
verum lint --format sarif > x.sarif      # 機械可読形式
verum lint --format github-actions       # ::warning file=…::msg アノテーション
verum lint --max-warnings 50             # 警告数が上限を超えたら失敗
verum lint --no-cache                    # ファイルごとのダイジェストキャッシュをバイパス
verum lint --clean-cache                 # target/lint-cache/ を削除して終了
verum lint --watch                       # 変更を監視し、保存時に再リント
verum lint --threads 4                   # ワーカー数（0 = 逐次実行）
```

`verum lint` は `-D`、`-W`、`-A`、`-F` フラグを**受け付けません** — これらのフラグはコンパイラのビルド時リント（`missing_intrinsic`、`missing_docs`、`missing_param_docs`、`doc_integrity` など）用として `verum build` に属しています。個々の `verum lint` ルールを調整するには、`[lint.severity]`、`[lint.per_file_overrides]`、`[lint.profiles.*]`、またはソース内の `@allow` / `@deny` / `@warn` 属性を使用してください。

### `--max-warnings N` バジェット — `verum lint` {#--max-warnings-n-budget}

すべてのフィルタ（severity_map、ファイルごとの上書き、`--severity`、ベースライン、`@allow`）を適用した後に、出力された警告数が N を超えた場合に実行を失敗させます。エラーは N に関係なく常に失敗します — このバジェットは警告バケットのみを対象とします。

| 指定 | 効果 |
|------------|--------|
| `--max-warnings 0` | 1 件でも警告があれば失敗します。`--deny-warnings` と同等です。 |
| `--max-warnings 50` | 警告数が 50 以下なら成功、50 を超えると失敗します。 |
| （省略） | 上限なし。設定されている場合は `--deny-warnings` のセマンティクスが適用されます。 |

段階的なクリーンアップ期間における典型的な CI ゲート：

```bash
verum lint --severity warn --max-warnings 50
```

チームが警告を修正するにつれてバジェットを下げていきます。誰かが 51 個目の警告を追加した瞬間にビルドが失敗するため、品質ラインが後退することはありません。

## 検証 {#validation}

`verum lint --validate-config` は設定バリデータを実行し、終了コード 0 / 非ゼロを返します — pre-commit フックや CI で利用できます。以下を検証します。

1. **ドキュメント設定** — 真偽値を検証し、`[lint]`、`[lint.documentation]`、および `[lint.rules.documentation-policy]` の間で競合する `public_must_have_doc` 宣言を拒否します。
2. **`extends` のプリセット / グループ** — `extends` が既知のプリセット（`minimal`、`recommended`、`strict`、`relaxed`）または `verum::<group>` を指定しているかを検証します。
3. **ルール名** — `disabled`、`denied`、`allowed`、`warned`、および `[lint.severity]` で参照されているすべてのルールが既知のルール（または移行通知を出力する非推奨エイリアス）であるかを確認します。

## 設定例 {#sample-configs}

### 小規模ライブラリ — 最小限の設定 {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### 本番アプリケーション — 厳格設定 {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # ホットパスはティア昇格が必須

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc = true

[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]
```

### 研究用コードベース — IDE 専用の提案のみ {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## 関連項目 {#see-also}

- **[リファレンス → CLI コマンド → verum lint](/ja/docs/reference/cli-commands#verum-lint)** — 全フラグの一覧。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — 完全なマニフェストスキーマ。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`。
- **[ツール → CLI](/ja/docs/tooling/cli)** — クイックリファレンス。
