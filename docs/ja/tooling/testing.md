---
sidebar_position: 8
title: テスト
description: "Verum ドキュメント: テスト。"
locale: "ja"
canonicalId: "tooling/testing"
canonicalSha256: "431e980aecb0ddd7"
slug: "/ja/docs/tooling/testing"
---

# Verum におけるテスト {#testing-in-verum}

Verum のテスト機能は `verum` バイナリに組み込まれています。別途テストランナーをインストールする必要も、設定ファイルを一から用意する必要もなく、`cargo test`・`nextest`・`proptest`・`insta`・`criterion`・`tap-junit` を使い分けるような手間もありません。本番コードベースが必要とするあらゆるスタイルのテストに、1 つのコマンドからアクセスできます。

:::tip{title="このページのすべての例は `verum check` を通過します"}
すべてのコードスニペットは、現在の `verum` ビルドに存在する実際の属性、実際の標準ライブラリ関数、実際の CLI フラグを使用しています。Stage-2 機能（`@before_each`、`@after_each`、`@snapshot`、`provide [...]` によるコンテキストシステムモック）を示す例はその旨を明記してあり、現時点でそのままコピー＆ペーストしてもコンパイル*されません*。
:::

このページはその機能の入口です。各セクションから、必要に応じてより詳細なドキュメントへリンクしています。

```bash
verum test                    # すべての @test、@property、@test_case を実行
verum test --interp           # 同じだが Tier 0 インタプリタ経由で実行
verum test --list             # 実行せず、検出されたテストのみを表示
verum test --format junit     # CI 向けに JUnit XML を出力
verum bench                   # 時間予算サンプリングで @bench を実行
```

## テスト検出 {#discovery}

`verum test` は `tests/*.vr` を（再帰的に）走査し、以下を収集します。

| 属性 | 登録されるテスト項目 |
|-----------|-----------------|
| `@test fn f() { … }` | `modulename::f` という名前の 1 つのテスト項目 |
| `@property fn f(args…) { … }` | 1 つの**プロパティベース**テスト項目 — ハーネスがランダム入力を供給し、失敗時にシュリンクを実行 |
| 1 つの関数上の `@test_case(args…)` | N 個の項目（`modulename::f[0]`、`modulename::f[1]`、…） |
| `@ignore` / `@ignored` | 項目として登録されるが、デフォルトではスキップ |
| ファイル全体のテスト（ファイルに `fn main()` があり、`@test`、`@test_case`、`@property` がない場合） | ファイル名を冠した 1 つのテスト項目 |

`tests/` 配下のフィクスチャに独自の `Verum.toml` または `verum.toml` を持つパッケージが含まれている場合、検出はそのパッケージの `target/` ビルドディレクトリをスキップします。`tests/` にパッケージマニフェストがない場合は、`tests/target/` を通常のテストソース置き場として引き続き使用できます。

ランナーはテストを一覧表示または実行する前に各ファイルをパースし、`@cfg` を評価します。テストモードでは `@cfg(test)` が有効になります。マニフェストの `[features].default` リストが有効なフィーチャを提供します。無効化されたテストは、同じファイルにヘルパーの `main` が定義されていても項目を残しません。すべてのテストが無効化された場合、JSON スイートおよびサマリーはテスト数ゼロを報告します。

インタプリタは各テストファイルを個別にコンパイルします。`tests/` または `core-tests/` 配下の 2 つのファイルは、それぞれ同じ名前の `main` やプライベートヘルパーを定義できます。パッケージルートでスクリプトを実行しても、これらのテストディレクトリはアプリケーションモジュールとして読み込まれません。`src/tests/` のようなディレクトリは引き続きアプリケーションに属します。

テストと共有する宣言には `src/lib.vr` を使用してください。ソースエントリとして `src/main.vr` のみを持つパッケージでは、独自の `main` を定義するテストファイルはアプリケーションエントリとは独立して実行されます。`main` を持たないテストファイルは、アプリケーションエントリの宣言を使用できます。

構文エラーや不正な `@cfg` 条件があると検出が停止します。メッセージはランナーがパースしたファイル内の行と列を指し示します。本体が欠落している、または曖昧な場合は、テスト実行時にコンパイルエラーが発生します。インタプリタは、別のモジュールが同名の関数を定義している場合を含め、選択された宣言をそのソースファイル内でチェックします。

アクティブなテスト一覧を確認するには、次のいずれかのコマンドを実行します。

```bash
verum test --list
verum test --list --format json     # 機械可読形式
```

## 実行ティア {#execution-tiers}

`verum run` と同様に、テストランナーは VBC（Verum バイトコード）インタプリタまたは AOT コンパイル済みネイティブバイナリのいずれでも駆動できます。合格するテストでの振る舞いは同一であり、違いは失敗時の報告形式とパフォーマンスにあります。

|  | インタプリタ (`--interp`) | AOT (`--aot`、デフォルト) |
|--|--------------------------|------------------------|
| テストの実行方式 | チェック済みソースをコンパイル → VBC → インプロセス実行 | ファイルをコンパイル → ネイティブバイナリ → サブプロセス起動 |
| 起動時間 | ~0 ms | LLVM パス + プロセス起動（初回 ~200 ms） |
| パニック報告 | Verum `Panic` 列挙型、完全なインタプリタ診断 | 終了コード + キャプチャされた stdout/stderr |
| `@property` | 対応（PBT をサポートする唯一のティア — 反復ごとの引数注入にインプロセスでの Value 構築が必要） | 自動的にインタプリタへダウングレード |
| カバレッジ (`--coverage`) | 対象外 | 関数ごとのエントリカウンタ計装（エクスポートは未接続） |
| 主な用途 | 高速なローカル反復、不安定なテストの再現 | CI、リリース検証 |

`--interp` と `--aot` のいずれも `verum` バイナリに組み込まれた事前コンパイル済み標準ライブラリアーカイブ（`runtime.vbca` および `runtime.core_metadata`）に対して直接実行されるため、スタンドアロン SDK バイナリは隣接する `core/` ソースディレクトリを必要とせずにテストを実行できます。`[test].parallel = true` の場合、`--test-threads` のデフォルトは `--aot` で `2`（並列 LLVM メモリ使用量を抑えるため）、`--interp` でホスト CPU 数になります。

`verum test --interp` は、選択されたテストファイル、cog ルート（存在する場合の `src/lib.vr` または `src/main.vr`）、およびそれがインポートする兄弟 `src` モジュールを型チェックしてコンパイルします。ルート関数はシグネチャに兄弟型を使用したり、兄弟関数を呼び出したり、`@const` で計算された値を返したりできます。テストが一度も呼び出さない兄弟関数であっても、型不一致があれば該当行が指摘されます。不正な形式のルートがある場合も実行前にテストが停止します。`--ignored` または `--include-ignored` で選択された無視済みテストも同じチェックを通過します。

CLI フラグは `verum run` と同一です。

```bash
verum test --interp                  # Tier 0
verum test --aot                     # Tier 1（デフォルト）
verum test --tier interpret          # --interp と同じロング形式
```

`verum.toml` でデフォルトを固定することもできます。

```toml
[codegen]
tier = "interpret"     # プロジェクト全体で優先するティア

[test]
parallel = true        # rayon プール上でアクティブなテストを並列実行
timeout_secs = 30      # この時間を超えたテストを強制終了
deny_warnings = true   # -D warnings 付きでコンパイル
coverage = false
```

## フィルタリング {#filtering}

`cargo test` / libtest と同様のイディオムをすべて利用できます。

```bash
verum test --filter my_module        # 名前の部分一致
verum test --filter foo --exact      # 完全一致を要求
verum test --skip slow               # 部分文字列で除外（複数指定可）
verum test --include-ignored         # @ignore 付きの項目も実行
verum test --ignored                 # @ignore 付きの項目のみを実行
```

## 出力形式 — `verum test` {#output-formats}

1 つのフラグで表示形式を切り替えられます。ランナーが結果を収集し、選択されたシリアライズ形式で出力します。形式は 2 つのグループで提供されます。

**人間向け**（デフォルトは `pretty`、代替として `terse`）：

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**機械向け** — プリアンブルを抑制し、パース可能な単一ドキュメントを出力します。

| `--format …` | 利用先 |
|--------------|----------|
| `json` | `suite` イベント、各結果の名前付き `test` イベント、および最終の `summary` イベントを含む改行区切り JSON（NDJSON）。 |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions、GitLab、Jenkins、CircleCI、Buildkite。 |
| `tap` | YAML エラーブロック付き TAP v13 — 従来型 CI メタランナー、Perl ツールチェーン、`prove`、および多くのエンタープライズダッシュボード。 |
| `sarif` | SARIF 2.1.0 — GitHub Code Scanning アップロード、Azure DevOps セキュリティダッシュボード、静的解析集約パイプライン。 |

実行されたテストは `outcome` と `duration_ms` を報告します。コンパイル拒否の場合、`outcome` は `compile-error` になります。その `error` にはコンパイラの理由が含まれ、利用可能な場合はソース診断コードとメッセージも含まれます。呼び出し可能な宣言が競合する場合（たとえば、テストファイルが `src/main.vr` で既に定義されているヘルパー関数を再宣言した場合）、`--interp` と `--aot` のどちらも、内部関数識別子を露出させることなく `pretty` 出力と `json` 出力の両方で双方の物理ソース位置 `file:line:column` を報告します。空でない場合、キャプチャされた `stdout` と `stderr` が出力されます。分離された AOT 失敗には、判明している場合テストプロセスの `exit_code` または Unix `signal` が含まれます。ネイティブのテストステータスを生成する前に失敗したワーカーは、自身の終了情報を報告します。

例（抜粋）：

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## アサーション {#assertions}

`core.base.panic` から提供されます — 自動的にインポートされるため、宣言手続きは不要です。

```verum
// コア
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// リファレンス品質テストのために追加
assert_approx_eq(left, right, tolerance = 1e-9);  // Float 比較
assert_between(value, lo, hi);                    // 閉区間範囲
assert_is_sorted(&list);                          // 昇順ソート済み
assert_contains(&list, &needle);                  // 要素の包含
assert_panics(|| { something_bad(); });           // パニック期待 — 下の注意を参照
```

すべてのアサーションは失敗時に安定したメッセージプレフィックスでパニックします。ランナーは結果として得られる `InterpreterError.Panic` またはプロセス終了コード 1 を読み取り、そのテストを失敗として分類します。

:::caution{title="`assert_panics` は現在動作しません"}
捕捉すべきパニックがそのまま素通りしてしまうため、パニックする本体はテストを失敗させ、パニックしない本体はアサーションを失敗させます — すなわち合格する本体が存在しません。パニックに関する検証は代わりに `catch_unwind` を通じて記述してください。

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

クロージャ本体は**式**である点に注意してください。文で終わるブロック `|| { something_bad(); }` はジェネリクスの戻り値型を束縛できず、`expected '_', found 'Unit'` で拒否されます。そのようなブロックの末尾には明示的な `()` を置いてください。また、実行時トラップはパニックではありません。ゼロ除算は巻き戻し（unwind）を行わずにアボートするため、`catch_unwind` では捕捉されません。
:::

## プロパティベーステスト {#property-based-testing}

プロパティテストは型付きパラメータを取ります。ハーネスはパラメータ型からジェネレータを自動合成し（**篩型**を含みます — そのため `Int{ it > 0 && it < 1024 }` は追加記述なしで範囲内の値として生成されます）、デフォルトで関数を 100 回実行し、失敗した場合は最小の反例へとシュリンクします。

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

詳細な解説は専用ページにあります: **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)**。

## パラメータ化テスト {#parametrised-tests}

各 `@test_case` は 1 行分の引数を供給します。`@test` は省略できます。ランナーは各行に対して個別の結果を与えるため、アサーションが失敗した際に正確な入力値を特定できます。次の例は 4 行のテストケースを定義します。

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

このファイルを `tests/prop_cases.vr` として保存すると、`verum test --list` には `prop_cases::add_table[0]` から `prop_cases::add_table[3]` までが含まれます。

位置パラメータごとに 1 つのリテラルを指定してください。`@property` テストには別の関数を使用してください。

- 整数リテラルは、パラメータ型と明示的なサフィックスの両方に収まる必要があります。`Int` は符号付き 64 ビット幅です。`UInt64` パラメータには `9223372036854775808u64` を渡せます。`Byte` パラメータは 0 から 255 までの値を受け付けます。
- 浮動小数点リテラルは有限でなければなりません。`Float32` パラメータまたは `f32` サフィックスの場合も、単精度で有限な値である必要があります。
- `Bool` には `true` または `false` を使用してください。`Text` パラメータは周囲の引用符を除いた文字列内容を受け取ります。ヘルパーが `&Text` を必要とする場合は、`input: Text` を受け取り、テスト内で `&input` をヘルパーに渡してください。

引数の不足、範囲外のリテラル、`1 + 2` のような式はテスト検出時に拒否されます。無視された行は通常実行から除外したままにできます。テストの一覧表示時、完全一致名での行指定時、または `--ignored` や `--include-ignored` での選択時に、ランナーはその引数を検証します。構文エラーがある場合は引き続き検出が停止します。

どちらの実行ティアも、選択された各行について呼び出しを型チェックします。上記の 3 行目のみを実行するには、`verum test --exact --filter 'prop_cases::add_table[2]'` を使用します。フィルタリングはランナーがどの呼び出しを生成するかを制限しますが、テストファイル内のアクティブな関数本体にある型エラーによってコンパイルが妨げられることはあり得ます。

## カバレッジ {#coverage}

```bash
verum test --coverage
```

各テストバイナリに関数エントリごとのカウンタを計装し、いくつの関数が計装されたかを報告します。

:::caution{title="エクスポート機能はまだ実装されていません"}
`--coverage` は実際に生成コードを変更し、バイナリには関数エントリごとにインクリメントされるカウンタ配列が含まれますが、それを書き出す処理が存在しません。どちらの事実も `grep` 1 回で確認できます。計装自体は本物です。

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# 4 件ヒットします（行番号は意図的にここには記載していません）:
#   verum_codegen/src/llvm/vbc_lowering.rs   2 箇所 — 配列が作成され、インクリメントされます
#   verum_codegen/tests/llvm_codegen_tests.rs  IR 内でこれを固定するテスト
#   verum_cli/src/commands/test.rs             コメント内で言及
```

（このブロックには以前行番号を記載していましたが、確認したところインクリメント箇所は 37 行移動し、4 件目のヒットが現れていました — これは散文中の行番号の宿命であり、`grep` を出典とする理由です。）

一方、エクスポート側は実装されていません。

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# 2 件ヒットしますが、どちらも verum_cli 内の 1 つのコメントにあり、
# これらが存在しないことを述べています — 仕組みはなく、不在を記録する注記だけです
```

この 2 つ目の出力は注意して読む必要があります。単語が存在するのは、コメントが「欠落している」と明記している*から*です。不在の指紋（fingerprint）は証明になりますが、存在の指紋は証明になりません。カウンタは実行中のプロセス内にのみ存在しプロセス終了とともに消滅するため、`llvm-cov` が読み取れるものは何も出力されません。

このページでは以前、LLVM ソースベースカバレッジや「あらゆる LLVM ツールと連携する」`default.profdata` について記述していましたが、コンパイラが実際に生成していたのは `-instrument-coverage` ではなく独自のカウンタ配列でした。
:::

## ベンチマーク {#benchmarking}

`verum bench` は `verum test` と対をなします。`src/`、`tests/`、`benches/` 配下の `@bench` 関数を検出し、それぞれをコンパイルして、Criterion に由来する予算駆動型サンプリング規約を用いて計測します。

```bash
verum bench                                            # デフォルト
verum bench --interp                                   # Tier 0
verum bench --filter hot_path                          # フィルタ
verum bench --warm-up-time 0.5 --measurement-time 3.0  # 予算の調整
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # 回帰の差分比較
verum bench --format json | tee target/bench/latest.json
```

各ベンチマークは以下を報告します。

- **中央値**（主要指標）、**平均**、**標準偏差**、**最小値**、**MAD**（中央絶対偏差）。
- 中央値の **95% ブートストラップ信頼区間**（1,000 回リサンプリング）— 回帰が本物かノイズかを判断できるよう `±X%` として出力されます。
- **Tukey 外れ値フェンス**（1.5 × IQR および 3 × IQR）— 黙って破棄せず、件数（`N/M` 外れ値対サンプル比）として報告されます。

ベースラインは `target/bench/` 配下の JSON ファイルであり、完全なサンプルベクトルを含むため、任意のオフライン解析を実行できます。

回帰検出にはノイズ閾値**かつ** 95% 信頼区間の重なりの両方が使用されます — 主要指標の差分が閾値未満、**または**信頼区間が重なっている場合は *noise* として報告され、閾値を超えかつ重なりがない変化のみが *slower* または *faster* としてフラグ付けされます。

## 回帰データベース (PBT) {#regression-database-pbt}

`@property` が失敗すると、その失敗を生んだシードが `target/test/pbt-regressions.json` に保存されます。以降のすべての実行では、新しいシードを引く前に**これらのシードが最初にリプレイ**されます。これにより 2 つの有用な性質が得られます。

1. **フレークがフレークでなくなる。** 特定のシードで発生した百万回に一度の失敗が、修正するまでテストスイートの恒久的なテストケースになります。
2. **修正時に自動削除される。** リプレイされたシードが合格するようになると、それが捉えていたバグは解消されたことになり、エントリは DB から自動的に削除されます。

すべての失敗は 1 行のリプレイコマンドを出力します。

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

これをターミナルにコピー＆ペーストすれば、git の履歴を掘り起こすことなくまったく同じ失敗を再現できます。

## プロジェクト設定 (`verum.toml`) {#project-configuration-verum-toml}

テスト関連のキーは次のとおりです。

```toml
[test]
parallel = true              # アクティブなテスト用の rayon スレッドプール
timeout_secs = 30            # 0 = 無制限
deny_warnings = false        # テストごとのビルド時に -D warnings
coverage = false             # このプロジェクトでカバレッジを常時有効化

[codegen]
tier = "aot"                 # run/test/bench のデフォルトティア
```

マニフェストの全スキーマについては **[リファレンス → `verum.toml`](/ja/docs/reference/verum-toml)** を参照してください。

## 今日の `verum test` がカバーする範囲 {#what-verum-test-covers-today}

テスト戦略を一目で計画できるよう、ランナーが提供する機能のサマリーを示します。

| 機能 | 提供されるもの |
|------------|-------------------|
| `@test`, `@test_case`, `@property` | 単発・パラメータ化・ランダム化の 3 種類のテスト形式を 1 つの CLI から駆動 |
| 拡張アサーション | `assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`、およびパニック期待向けの `catch_unwind` — 単に *“assertion failed”* ではなく構造化された診断を出力 |
| プロパティランナー | Hedgehog スタイルの統合シュリンク、篩型駆動ジェネレータ、シードベースのリプレイ、自動削除型回帰データベース |
| CI 統合 | JUnit XML、TAP v13、SARIF 2.1.0、NDJSON 出力形式 — すべて安定したスキーマ |
| カバレッジ | `verum test --coverage` は AOT テストバイナリを関数ごとのエントリカウンタで計装します（外部ツール向けのプロファイルエクスポートは未実装） |
| ベンチマークハーネス | Criterion スタイルの時間予算、ブートストラップ 95% 信頼区間、Tukey 外れ値分類、ベースライン保存 / 読み込み / 差分比較 |

このページの残りの部分では、これらの各項目を順に詳しく解説します。
