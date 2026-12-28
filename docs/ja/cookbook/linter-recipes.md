---
sidebar_position: 36
title: "リンターレシピ"
description: "Verum ドキュメント: リンターレシピ。"
locale: "ja"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/ja/docs/cookbook/linter-recipes"
---

# リンターレシピ {#linter-recipes}

`verum lint` を日常の開発フローに組み込むための、そのままコピー＆ペーストして使えるスニペット集です。`[lint]` スキーマについては
**[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** を、各ルールのセマンティクスについては
**[リファレンス → Lint ルール](/ja/docs/reference/lint-rules)** を参照してください。

## クイックスタート {#quick-start}

`verum lint` を実行する前に、明示的な篩型（refinement）、網羅的な分岐、未使用バインディングなしで構成された Lint クリーンな Verum モジュールから始めます：

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## ローカルで「いま何が壊れているか」を確認する {#local-what-s-broken-right-now}

```bash
verum lint                        # すべての組み込みルールをデフォルトの重大度で実行
verum lint --format human         # スパン下線付き、カラー表示、人間が読みやすい形式
verum lint --format json | jq .   # アドホックな分析向けの NDJSON
verum lint --explain todo-in-code # 単一ルールの完全なドキュメント
verum lint --explain todo-in-code --open  # ブラウザでドキュメントページを開く
verum lint --list-rules           # バイナリが認識しているすべてのルール
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # 保存時に再 Lint（デバウンス 300 ms）
```

`--format human` の形式は、Rust / Clippy / Ruff のユーザーにとって馴染みのあるものです。角括弧内のルールコード、`--> ` 付きのファイルパス、キャレット（`^`）による下線付きのソース行、修正のヒントが表示されます。CI のログでは `NO_COLOR=1` を設定してください。

## ベースラインを使って厳格モードを段階的に導入する — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

既存の警告が 200 件あるコードベースで、より厳格な Lint プリセットを有効にするのは、典型的な *「良いアイデアだが、いつまで経っても実現しない」* 問題です。`--write-baseline` は現在の状態を JSON ファイルにスナップショットとして保存し、リポジトリにコミットできるようにします。これにより、今後の実行ではベースラインに*含まれていない*問題のみが失敗するようになります。

```bash
# 1. 現在の N 件の問題をスナップショットし、ファイルをコミットします。
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. これ以降、CI は新規の問題のみで失敗します。既存の 200 件の
#    警告はチームが対応するまで抑制されます。
verum lint --severity warn --max-warnings 0
```

誰かが古い警告を修正すると、そのルールは発火しなくなるため、次回の `--write-baseline` 実行時にそのエントリはベースラインから削除されます（現在の実行で出現しないエントリは自動的に整理されます）。

一致ポリシー：
- `(rule, file, message_hash)` が完全一致する必要があります。
- 行位置は ±5 行のずれが許容されます。TODO コメントを 3 行下に移動しただけでは、抑制は解除されません。±5 行を超えると、新しい検出として扱われます。

CLI フラグ：

| フラグ | 効果 |
|------|--------|
| `--baseline FILE` | FILE から抑制設定を読み込みます（存在する場合、デフォルトは `.verum/lint-baseline.json`）。 |
| `--no-baseline` | この実行でのベースライン参照を無効にします。 |
| `--write-baseline` | 今回の実行で検出された問題セットを FILE にスナップショット保存します。問題があっても終了コード 0 で終了します。 |

デフォルトのベースラインパスは自動検出されます。`.verum/lint-baseline.json` が存在すれば、フラグを指定しなくても使用されます。そのため、ベースラインをシードした後は `verum lint` だけで適切に動作します。

## pre-commit フック {#pre-commit-hook}

最短ルート — コピー＆ペースト不要の 1 コマンドです：

```bash
verum hooks install
```

これにより、`verum lint --since HEAD --severity error` と `verum fmt --check` を実行する `.git/hooks/pre-commit` が書き込まれます。このスクリプトにはヘッダーマーカーが含まれているため、`verum hooks uninstall` は Verum が生成したフックのみを削除し、手動で書かれたフックが誤って上書きされることはありません。

```bash
verum hooks status            # フックがインストールされているか、Verum 所有のものかを確認
verum hooks install --force   # 既存のフックを上書き
verum hooks uninstall         # 削除（Verum が所有している場合のみ）
```

カスタムフック（追加チェックやプロジェクト固有のゲート）が必要な場合の手動レシピは次のとおりです：

```bash
#!/usr/bin/env bash
set -euo pipefail

# .vr ファイルに変更がなければ即座に終了コード 0 で終了
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. スキーマ検証 — 不正な verum.toml を高速に失敗させる
verum lint --validate-config

# 2. error 重大度のみでリンターを実行 — warning / info は
#    コミットをブロックしないが、エディタには表示される
verum lint --severity error

# 3. オプション: 段階的なクリーンアップのための警告予算
verum lint --severity warn --max-warnings 50
```

`.git/hooks/pre-commit` として保存し、`chmod +x` を実行してください。

## プロジェクトを "strict" モードに固定する {#pin-a-project-to-strict-mode}

`verum.toml`：

```toml
[lint]
extends = "strict"

# 既知のパターン向けに少数の例外を許可する
[lint.severity]
todo-in-code = "warn"        # TODO で CI を失敗させない

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` は、すべての Safety / Verification 警告をエラーに昇格させます。オーバーライドによって `tests/` と `benches/` を除外しているため、テスト専用のパターンでビルドが失敗することはありません。

## PR のみに対する問題報告 {#pr-only-issue-reporting}

`--since GIT_REF` は REF 以降に変更されたファイルのみを Lint しますが、それらのファイル内の*すべての*問題を報告するため、既存の問題も表示されます。*「この PR をクリーンに保つ」* ためのゲートでは、通常、差分によって新たに導入された問題のみを対象にしたいはずです。そのために使うのが `--new-only-since` です：

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

仕組み：

1. HEAD（PR ブランチ）を Lint します → 集合 A。
2. 一時ディレクトリで `git worktree add --detach <REF>` を実行し、それを Lint します → 集合 B。
3. A − B（ルール、ファイル、行、メッセージハッシュで照合）を報告します。
4. worktree をクリーンアップします。

worktree アプローチにより、ユーザーのインデックスやステージング領域が変更されることはなく、実行中のライブツリーに対する同時編集によって結果が変わることもありません。`--since` とは排他的です。

## CI ゲート（GitHub Actions） {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` は `::error file=…,line=N,col=M,title=<rule>::<msg>` アノテーションを出力し、GitHub UI 上で *PR 差分に直接インライン表示* されます。追加のレポーターステップは不要です。

## CI ゲート（GitLab） {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## 包括的な CI レシピ（本番環境向け） {#comprehensive-ci-recipe-production}

このパイプラインは、本格的な本番環境向け CI で推奨される順序に従って、すべての安定したフラグを組み合わせています：

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

各ステップで得られる効果：

- **validate-config** — 不正な `verum.toml` を高速に失敗させます。低コストです。
- **--new-only-since** — 新規の問題のみで PR を失敗させるため、レガシーな警告のベースラインによってすべての変更がブロックされるのを防ぎます。
- **--max-warnings + --baseline** — PR ゲートの後に実行するコーパス全体のチェックです。ベースラインが既存の 200 件を抑制し、予算によってチームがそれ以上警告を増やさないようにします。
- **SARIF upload** — 失敗時にも実行されるため（`if: always()`）、ビルド結果にかかわらず GitHub Code Scanning がレポートを受け取ります。

## レガシーコードベースの移行 {#migrating-a-legacy-codebase}

ステップ 1 — 致命的なエラーのみが表面化するように `minimal` から始めます：

```toml
[lint]
extends = "minimal"
```

ステップ 2 — ルールを 1 つずつ有効にしていきます：

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import          = "warn"        # インポートを整理する準備ができたら追加
deprecated-syntax      = "error"       # minimal でも既に error
empty-refinement-bound = "error"       # AST 駆動、誤検知ゼロ
```

ステップ 3 — コードベースがクリーンになったら `recommended` に切り替えます：

```toml
[lint]
extends = "recommended"
```

## 簡単な修正を自動適用する {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # 自動修正可能なすべてのルールの提案を適用
verum lint --fix && git diff      # 結果を確認
```

たとえば、`--fix` は `Vec<T>` を `List<T>` に置換できます。Rust の `Box::new(x)` 呼び出しに対しては、`deprecated-syntax` 診断が手動での編集 `Heap.new(x)` を提案します。

## 個別の問題を抑制する {#suppressing-one-issue}

設定ファイルではなく、抑制の理由を説明したいコード*そのものの場所*に抑制を記述したい場合（呼び出し箇所単位）は、ソース内で `@allow / @deny / @warn` を使用します：

```verum
@allow("unused-import", reason = "derive マクロが参照するために必要")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

第 1 引数は**文字列リテラル**です（ルール名はケバブケースを使用するため、Verum の識別子としてパースできません）。抑制のスコープはその項目のソーススパンであり、重複時は最も具体的（最小）な一致が優先されます。ソース内属性は常に `[lint.severity]` や CLI フラグより優先されます。
**[リファレンス → 属性レジストリ → Lint の抑制](/ja/docs/reference/attribute-registry#lint-suppression-promotion)** を参照してください。

設定を通じてルール単位で抑制することもできます：

```toml
[lint.severity]
unused-import = "off"       # グローバルに無効化
```

…あるいは、レガシーモジュール、生成されたグルーコード、結合テストなど、ノイズが特定のパスに集中している場合はファイル単位で抑制できます：

```toml
[lint.per_file_overrides]
"src/legacy/**"       = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"            = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob パターンは `**`、`**/`, `/**`、`*`（単一セグメント）、および汎用部分文字列 `*` を解釈します。同じファイルに複数のパターンが一致する場合は、最も具体的（最長）なものが優先されます。

## 篩型の罠を検出する {#catching-refinement-type-traps}

AST 駆動の 2 つのルールにより、他のリンターでは見つけられないバグを検出します：

```verum
type Always is Int{ true };                  // ヒント: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // エラー: empty-refinement-bound
//                                              境界 `101..=49` は空です
```

`Empty` は構築不可能です。`Empty` の値を得たと想定しているすべての呼び出し箇所はデッドコードになります。これを Lint 時に検出する方が、実行時に発見するよりはるかに低コストです。

## プロジェクト固有の AST ルールを作成する {#author-a-project-local-ast-rule}

Rust のパスを書かずに、本番コードでの `.unwrap()` を禁止したい場合は、`[lint.custom.ast_match]` を使って AST の形状を宣言的に記述します：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "unwrap() の代わりに `?` または `expect(\"理由\")` を使用してください"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

すぐに使えるその他の形状：

```toml
# 直接の `panic(...)` 呼び出しをすべて禁止する。
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panic は篩型で検証された事前条件の背後に配置する必要があります"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# すべての `@deprecated` 項目を検出する — リリース前の確認に有用。
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated 項目はリリース前に削除する必要があります"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# アプリケーション層での `unsafe { ... }` ブロックをすべて禁止する。
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe はランタイム / FFI ブリッジ専用です"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST パターンルールは正規表現ルールよりもはるかに正確です。パースされたモジュールを `verum_ast::visitor::Visitor` で走査するため、文字列リテラルやコメント内のテキストには反応しません。なお、glob パターンを使用する `[lint.per_file_overrides]` とは異なり、`[[lint.custom]]` の `paths` および `exclude` はリテラルのパス部分文字列（`"src/"` や `"src/legacy/"` など）にマッチする点に注意してください。カスタムルールは、組み込みルールとまったく同様に、`[lint.severity]`、ファイル別オーバーライド、および `@allow(...)` の対象になります。

## Lint 出力をプログラムから読み取る {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # エラー件数
```

スキーマはリリース間で安定しています。
[lint 設定 § 出力フォーマット](/ja/docs/reference/lint-configuration#severity-output-fix-policy) セクションを参照してください。

## 関連項目 {#see-also}

- **[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** — 完全なスキーマ。
- **[リファレンス → Lint ルール](/ja/docs/reference/lint-rules)** — 全ルールと例。
- **[アーキテクチャ → Lint エンジン](/ja/docs/architecture/lint-engine)** — 内部構造（テキストスキャン + AST）。
- **[ツール → CLI](/ja/docs/tooling/cli)** — `verum lint` クイックリファレンス。
