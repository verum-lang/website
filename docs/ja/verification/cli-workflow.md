---
sidebar_position: 13
title: "CLI ワークフロー"
description: "Verum の契約を検証し、証明に失敗した原因を調べ、CI で JSON レポートを正しく扱う方法を説明します。"
locale: "ja"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/ja/docs/verification/cli-workflow"
---

# CLI ワークフロー {#cli-workflow}

まず `verum check` で構文と型のエラーを探し、次に `verum verify` で契約を検証します。[実例](#4-typical-invocations)では、成立する事後条件、成立しない事後条件、ゼロ除算の違いを確認します。

## クイックスタート {#quick-start}

次の自己完結型モジュールを保存して、`verum check`、`verum verify`、`verum run --interp` を順に試します。

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. コマンド概要 {#1-command-overview}

編集中は `check` と `verify` を使います。プロジェクトの解析には `analyze`、前提の監査には `audit` を使います。`smt-info` は利用可能なソルバーを表示し、`smt-stats` はテレメトリを読み取ります。その他のコマンドは [CLI リファレンス](../tooling/cli.md)を参照してください。

## 2. `verum check` — ファイルまたはプロジェクトをチェックする {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### フラグ {#flags}

ファイル指定時、`--parse-only` は構文解析で処理を終了します。スクリプト構文を使うファイルには `--script`、ワークスペースには `--workspace` を指定します。この 2 つは併用できません。

### 終了コード {#exit-codes}

成功時の終了コードは `0` です。ファイルの構文解析または型検査でコンパイルエラーが発生すると `101` を返します。その他の非ゼロのコードについては診断を確認してください。

## 3. `verum verify` — 契約と定理を検証する {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

`FILE` を指定すると 1 ファイルを解析します。宣言を選ぶには `--function NAME` を使います。パスを省略する場合はプロジェクトのルートで実行します。個別のレポートが必要なら、出力先を変えて 1 ファイルずつ検証します。

### 検証モード {#mode-flags-layer-1-verificationlevel}

既定値は `--mode proof` です。`thorough` と `certified` はそれぞれ対応する戦略を選びます。ファイル指定時は `cubical` と `dependent` でも証明の処理を実行します。プロジェクトの `runtime` モードは契約を証明せずにチェックします。

### 戦略の選択 {#strategy-flags-layer-2-verifystrategy}

`verum verify` は `--mode static` を拒否し、`--strategy` オプションも受け付けません。宣言ごとの `@verify(...)` の扱いは[戦略の振り分け](#ladder-dispatch-ladder)で確認できます。

### ソルバー選択 {#solver-selection}

既定値は `--solver auto` です。ソルバーの機能に応じて選ぶには `--solver capability`、複数の戦略を要求するには `--solver portfolio` を使います。実行結果を比較する際は選択した設定を記録してください。

### タイムアウトとバジェット {#timeout-and-budget}

`--timeout 60` はソルバーの制限時間を秒単位で指定します。`--budget 5m` はプロジェクト全体の検証時間を制限します。実行中のクエリは制限時間を過ぎてから終わることがあります。`FILE` を指定すると CLI は警告を出し、`--budget` を無視します。

### 反例 {#counterexamples}

`failed` の結果では `counterexample` にモデルがテキストで入ることがあります。その値を違反した条件と照合してください。モデルがない場合や `timeout` の場合は、[反例](./counterexamples.md)が得られたとは言えません。

### プロファイリング {#profiling}

`--profile` は解析、証明の準備、検証に要した時間を個別に表示します。`--profile-obligation` はさらに時間のかかったチェックを最大 10 件表示します。`--profile-obligation` と `--export PATH` はどちらもプロファイリングを有効にします。提案を表示するには `--show-cost` を追加します。

### エクスポート {#export}

`verum verify FILE --export report.json` は検証レポートを書き出します。ソースファイルと別の新しいパスを実行ごとに選んでください。処理の初期にエラーが起きると、以前のレポートがそのまま残る場合があります。

プロジェクトのレポートでは、ファイルごとの結果を `files[].status` に記録します。証明戦略は通常 `mode` に記録されますが、`mode` が `compare` の場合は `comparison_strategy` に記録されます。 時間制限によりファイルまたは比較ステップ（`runtime_check`）が `skipped_budget` として省略された場合、`budget_status` は `exhausted` になります。省略がなく期限を過ぎて処理が完了した場合は `exceeded` になります。どちらも終了コードは `105` です。

`verum export` とその別名 `verum export-proofs` は `typed-ir` と `owl2-fs` に対応します。Lean、Coq、Agda、Dedukti、Metamath 向けの証明書を要求するとファイルを書き出す前に `106` を返します。[証明のエクスポート](./proof-export.md)を参照してください。

### 比較モードと対話モード {#comparison-and-interactive-modes}

プロジェクトで `--compare-modes` を指定すると、証明の検証と通常のチェックを比較します。`--interactive` と `--interactive-tactic` は同じ対話セッションを開きます。これらのオプションでは `FILE` を省略します。

### ラダーディスパッチ (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` はプロジェクトの戦略ディスパッチャーを個別に実行します。`theorems[].verdict` の `open` と `timeout` は失敗です。`dispatch_pending` は `thorough` と `certified` では失敗、その他の戦略では参考情報です。義務が解消されたことを示すのは `closed` だけです。

宣言された戦略に `thorough` または `certified` があれば、保留中の定理は `pending_strict` に 1 件だけ加算されます。`totals` の `dispatch_pending` には `pending_strict` が含まれます。`hard_failures` が正なら終了コードは `105` です。`hard_failures = open + timeout + pending_strict`。

### クロージャキャッシュによる増分検証 (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

プロジェクトで `--closure-cache` を指定すると、定理の検証結果をキャッシュするよう要求します。`--closure-cache-root PATH` はディレクトリも指定します。同じ[入力](../tooling/incremental-cache.md)で比較し、実際のキャッシュヒットを確認してから高速化の要因を判断してください。

### デバッグフラグ {#debug-flags}

`--dump-smt DIR` と `--solver-protocol` はソルバーへのクエリを調べるのに役立ちます。`--check-smt-formula FILE` は SMT 式を個別にチェックします。`--smt-proof-preference` だけでは証明書は生成されません。

`--diff` で変更ファイルを列挙しても、検証対象がそのファイルだけに限定される保証はありません。個別に検証する場合はファイルのパスを指定します。

### 終了コード {#exit-codes-1}

通常の `verum verify FILE` は成功時に `0` を返します。義務の違反やタイムアウトを含む検証エラーでは `105` を返します。CLI は `105` を返す前に JSON を書き出すことがあります。引数の誤りなどには別のコードが使われる場合があります。

## 4. 3 つの検証結果を読み取る {#4-typical-invocations}

新しいディレクトリに次のコードを `sample.vr` として保存してください。3 つの関数はすべて型検査に通ります。すべての証明義務を満たすのは最初の関数だけです。

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 入力をチェックする {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

検証を始める前にソースのエラーを見つけるための手順です。

### 4.2 値が変わらないことを検証する {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

期待する終了コードは `0` で、結果は 1 件です。`function` は `unchanged`、`status` は `proved` です。関数本体は契約で保証した値をそのまま返します。

### 4.3 事後条件が破れることを確かめる {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

`broken` の場合は `105` と `failed` が期待されます。本体は依然として `x` を返します。`result = x` というモデルはどれも厳密な不等式に反します。特定の整数に依存せず、この関係を確認してください。

### 4.4 関数本体の問題を見つける {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

`quotient` の場合は `105` と `failed` が期待されます。明示的な事後条件がなくても、除算の安全性を示す必要があります。モデルは `b = 0` を示します。除数がゼロでないことを事前条件にするか、本体でゼロの場合を処理するかを選びます。

以下は `quotient.json` の `results[0]` から抜き出したフィールドです。モデルはテキストで、書式が変わることがあります。

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 CI で変更を検査する {#4-5-migration-audit}

元のコードと、条件を 1 つだけ変更したコピーを検証します。元のコードは成功し、変更した宣言は期待した理由で失敗し、他の結果は変わらないことを確認します。構文エラー、タイムアウト、無関係な失敗があればこのテストは無効です。

## 5. `verum analyze` — 静的解析スイート {#5-verum-analyze-static-analysis-suite}

参照のエスケープには `--escape`、コンテキストの使用状況には `--context`、リファインメント型の適用範囲には `--refinement` を使います。`--all` で 3 つすべてを要求します。

## 6. `verum smt-stats` — ソルバーの統計 {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` は記録済みのソルバー統計を読み取ります。`--reset` の前に保存してください。セッションの集計には複数のファイルが含まれることがあります。

## 7. `verum smt-info` — バックエンド診断 {#7-verum-smt-info-backend-diagnostics}

同じ入力でローカルと CI の結果が異なる場合、両環境の `verum smt-info --json` の出力を比較してください。

## 8. `verum audit` — 信頼境界の列挙 {#8-verum-audit-trusted-boundary-enumeration}

`verum audit --proof-honesty` で証明の質を、`--framework-axioms` で前提を調べます。機械処理用の監査結果には `--format json` を指定します。

## 9. 設定ファイルリファレンス {#9-configuration-file-reference}

プロジェクトの `verum.toml` で既定の時間制限を指定し、必要に応じて名前付きプロファイルで上書きします。

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

`verum verify --verify-profile release` でこのプロファイルを選びます。明示的な `--budget` が優先されます。

## 10. 相互運用性 {#10-interoperability}

### 10.1 終了コード規約 {#10-1-exit-code-contract}

CI ではプロセスの終了コードを確認し、期待する宣言をそれぞれ `results[].function` で探します。`status` と、存在する場合は `diagnostic` を確認します。欠落や重複のある結果は拒否してください。

`proved` と `tactic_checked` は別々に数えます。`no_obligations` は証明する義務がなかったことを示します。`assumed`、`admitted`、`skipped`、`timeout` は証明の完了を示しません。

定理の場合、`function` には `theorem workspace_window_fits` のような値が入ります。名前の照合では接頭辞も含めてください。失敗を期待するテストでは、`counterexample` に期待した値があることも確認します。

集計値 `failed` には 3 種類の結果が含まれます。宣言ごとに `results[].status` を確認してください。`failed` の行には反例が含まれることがあります。`interrupted` は検証が途中で中断されたこと、`inconclusive` は結論が出なかったことを示します。いずれも命題の真偽は未確定です。

### 10.2 対応する JSON 形式を読む {#10-2-json-schema-stability}

`verify FILE --export PATH` は `results` と集計値を、`verify --ladder --ladder-format json` は `theorems` と `totals` を出力します。`audit --format json` は独自の形式です。`verum verify` に汎用の `--json` はありません。

### 10.3 LSP と Studio {#10-3-lsp}

`--lsp-mode` または `VERUM_LSP_MODE` を指定すると、診断が 1 行に 1 件ずつ JSON で出力されます。`--export` と通常の終了コードも有効です。プロジェクトを `--mode runtime` で比較なしに検査すると、通常のテキストが出力され、`--budget` と `--export` は無視されます。

[Studio](../tooling/studio.md) は個々の証明の検査に `verum-source-replay` を使います。選択した宣言とプロファイルを、別途取得した CLI レポートとともに記録してください。

## 11. トラブルシューティング早見表 {#11-troubleshooting-quick-table}

| 症状 | 確認すること |
| --- | --- |
| レポートがない | 出力先のディレクトリ、ソースの診断、LSP モードを確認します。 |
| 予想外に成功する | 宣言名、`no_obligations` の有無、結果が空でないかを確認します。 |
| 検証が遅い | `--profile-obligation` でソルバーの時間を解析と準備の時間から切り分けます。 |
| 証明書がない | 要求した形式と `106` の診断を確認します。 |

## 12. 関連項目 {#12-see-also}

- [段階的検証](./gradual-verification.md)
- [信頼カーネル](./trusted-kernel.md)
- [SMT ルーティング](./smt-routing.md)
- [反例](./counterexamples.md)
- [ツール → CLI](../tooling/cli.md)
