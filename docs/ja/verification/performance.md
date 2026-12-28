---
sidebar_position: 12
title: パフォーマンスチューニング
description: "Verum ドキュメント: パフォーマンスチューニング。"
locale: "ja"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/ja/docs/verification/performance"
---

# 検証パフォーマンス {#verification-performance}

> 検証時間は、コンパイル時間や実行時間とは根本的に異なるリソースです。
> このページは「証明が遅い」ときのトラブルシューティングガイドであり、
> 理論分類ごとのコスト、リフレクション展開のコスト、限量子インスタンス化のトリガー、
> キャッシュポリシー、そして具体的な改善パターンを解説します。

`verum verify` の実行が数秒で完了するなら、このページはまだ不要です。数分や数時間かかる、あるいは完了しない場合は、ここから始めてください。

:::note{title="このページで使用する CLI フラグ"}
このページで参照するすべてのフラグ — `--profile`、`--profile-obligation`、`--show-cost`、`--dump-smt`、`--solver-protocol`、`--check-smt-formula`、`verum smt-stats` — は出荷されている CLI サーフェスの一部です。
:::

---

## クイックスタート {#quick-start}

検証において重要な検査を小さな線形ヘルパー関数に分割すると、ソルバが非線形な組み合わせ爆発を起こすことなく不変条件を高速に証明できます。

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. 検証時間の内訳 {#1-where-verification-time-goes}

すべての証明義務は 5 つのステージを通過します。

1. **生成（Emission）** — `verum_types` における IR レベルの証明義務構築。低コスト。関数本体サイズに対して $O(N)$。
2. **変換（Translation）** — `verum_smt::translate` を介した IR → SMT-LIB 変換。命題サイズに対して線形であり、命題が到達するリフレクション対象関数ごとに定義公理が 1 つ追加されます。
3. **ルーティング（Routing）** — ケイパビリティ分類。変換された論理式の理論の組み合わせに対して $O(1)$ で低コスト。
4. **ソルビング（Solving）** — ほとんどの証明義務で支配的なコスト。論理式サイズに対して非線形であり、最悪の場合は指数関数的になります。
5. **交差検証とカーネルチェック（Cross-validation and kernel checks）** — `Certified` の下では、直交する検証手法を実行することでソルバの実時間が追加されます。`verum_kernel` における閉じたネイティブ証明項（`.vproof` / `verum-native/1`）のチェックは項サイズに対して線形です（なお、`replay_smt_cert` はエンベロープフィールドを検証し、不透明なソルバトレースをリプレイするのではなく `Err(KernelError.UnsupportedSmtCertificate)` を返します）。

最も遅い最大 10 件の証明義務を表示するには `verum verify FILE --profile-obligation` を使用し、集約されたルーティング統計や理論ごとの統計を確認するには `verum smt-stats` / `verum smt-stats --json` を使用してください。

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. 理論分類ごとのコストプロファイル {#2-theory-taxonomy-cost-profile}

`--solver auto` の下では、ルータは各理論クラスに対して最も低コストなバックエンドを選択します。理論クラスごとの典型的な証明義務単位のソルババジェットは次のとおりです。

| 理論                       | 証明義務あたりの典型的な時間 | バックエンド         | エスカレーションコスト               |
|----------------------------|------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | プライマリアダプタ   | まれ。発生した場合はリフレクションを見直す。 |
| LRA（線形実数算術）        | 5–30 ms                      | プライマリアダプタ   | 非線形への上昇。                     |
| ビットベクタ（< 64 bits）  | 5–20 ms                      | プライマリアダプタ   | 256 ビット以上でビット幅の爆発。     |
| 配列 + LIA                 | 10–50 ms                     | プライマリアダプタ   | 外延性（Extensionality）で約 200 ms。|
| 文字列（基本）             | 20–200 ms                    | 文字列対応アダプタ   | 限量子付き文字列は数秒に達する場合あり。 |
| 非線形算術                 | 50–5,000 ms                  | NLA 対応アダプタ     | 次数に強く依存。                     |
| FMF 限量子                 | 100–10,000 ms                | FMF 対応アダプタ     | ドメインを有界化するか純粋なヘルパーを使用。10 倍速くなることが多い。 |
| 混合 + 限量子              | 500+ ms                      | Portfolio            | リフレクションヒントによる改善効果が最大。 |

対象の証明義務が上 2 行に収まっているなら、すでに十分高速です。下 2 行に位置している場合は、§5 の改善パターンが適用できます。

---

## 3. リフレクションのコスト {#3-what-reflection-costs}

リフレクションは自動で行われます。本体が変換可能フラグメント内に収まる純粋で単一式・パラメータ化された関数は、1 つの `declare-fun` と 1 つの全称限量された定義公理になります。再帰的なエンコーディングは存在しないため、展開深度の調整つまみはありません — 自己呼び出しを行う関数は単にリフレクション対象になりません。

リフレクション対象関数 1 つあたりのコストは次のとおりです。

- **1 つの定義。** ソルバが必要に応じてインスタンス化する限量付き等式。単体では無視できるコストです。
- **その宣言。** 不透明なパラメータソートおよび本体が使用する任意のフィールド・メソッド射影が `declare-sort` / `declare-fun` 行を追加し、モジュール全体で重複排除されます。
- **その呼び出し元。** 合成述語はコピーではなく呼び出しになります。`a() && b()` のコストは 2 つの定義にもう 1 つを加えたものであり、本体を展開してインライン化したものではありません。

実際に高コストになるのはゴール側 — 述語本体内の限量子と、その配下にある非線形算術 — です。

**改善パターン**:

1. 葉の述語は小さく、限量子を含まない形に保ちます。フィールド射影や比較は低コストですが、本体内の `forall` は高コストです。
2. 述語が再帰的である必要がある場合は、リフレクション対象から外したままにし、その保証を明示的な `requires` / `ensures` として記述します。これにより、暗黙に無制約になる代わりに、証明義務が可視化されます。
3. ゴールが閉じない場合は、何かを調整する前に `VERUM_TRACE_PROOFS=1` を付けて実行してください — リフレクションされなかった述語による未証明ゴールは、難しい証明義務による未証明ゴールとまったく同じように見えますが、対処法は正反対です。

対象フラグメント、ソート、および出力される SMT-LIB の詳細については、[リファインメント・リフレクション](./refinement-reflection.md)を参照してください。

---

## 4. 限量子トリガーのコスト {#4-quantifier-trigger-costs}

全称限量子（`forall x. P(x)`）は、ソルバ暴走の最大の原因です。SMT ソルバはこれを*インスタンス化*によって処理します。トリガーパターンに一致する項をソルバが見つけるたびに、その項で限量子をインスタンス化します。

Verum のトランスレータ（`verum_smt::translate` 内の内部 `PatternExtractor` で、公開の `TriggerDiagnostic` レコードを出力します）は限量子本体から自動的にトリガーを抽出します — 表面構文に手動のトリガー属性はありません。限量子本体に解釈済み演算子のみが含まれている場合や、ネストされた非有界な束縛子が含まれている場合、自動トリガー抽出が適切なパターンを見つけられなかったり、過剰なインスタンス化を起こして証明探索の爆発を招いたりすることがあります。

**診断**: 理論ごとのゴール数と平均解決時間を確認するには、`verum smt-stats` を実行してください（または `verum smt-stats --json` の `per_theory` を確認してください）。

**改善パターン**:

```verum
// 可能な限り、非有界な限量子よりも有界なドメインを優先する:
ensures forall i in 0..xs.len(). xs[i] >= 0

// 自動パターン抽出がインスタンス化対象とする未解釈関数ヘッドを持てるよう、
// 解釈済み算術式を純粋なリフレクション対象ヘルパーでラップする:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// ネストされた非有界な限量子（`forall x: Int. forall y: Int. ...`）は避け、
// 代わりに補題や明示的な帰納法へ分解する。
```

### 4.1 トリガー診断（W502 / W503 / W504） {#4-1-trigger-diagnostics-w502-w503-w504}

Verum は抽出されたすべての限量子トリガー（`verum_smt::translate::TriggerDiagnostic`）に対して構造的検証を適用します。トリガーは 3 つの形状レベルの欠陥に対して検査されます — これは SMT-LIB / Simplify 文献が「トリガーが暗黙のうちに発火しなくなる」と指摘している同じカタログです。

| コード | 欠陥                           | 修正方法                                                 |
|--------|--------------------------------|----------------------------------------------------------|
| W502   | 束縛変数参照なし               | トリガーが限量子変数を一切参照していないため、決して発火しません。部分項が束縛変数を参照するよう限量子本体を再構成してください。 |
| W503   | 束縛変数の欠落                 | 部分的な網羅 — 一部の束縛変数が抽出されたパターンでカバーされていません。すべての束縛変数をカバーするヘルパー述語を導入するか、限量子を分割してください。 |
| W504   | 解釈済み演算子が先頭           | トリガーの最外殻の先頭が `+` / `<=` / `=` / ブール結合子になっています。SMT ソルバは解釈済み先頭記号上では決してインスタンス化しないため、オペランドを純粋なリフレクション対象ヘルパー関数でラップするか、ドメインを有界化してください。 |

この検証は抽出されたすべてのトリガーに対して無条件に実行されます — 何千ものトリガーを出力するプロジェクトであっても、構造的な欠陥を即座に検出できます。W コードの診断には、CLI / LSP レンダラが利用する `tag()` と `summary()` が付与されます。

`W504` アンチパターンの例:

```verum
// 解釈済み先頭記号 `+`: `+` は解釈済み演算子であるため、
// `x + y` に対する自動パターン抽出は W504 を発火する。
ensures forall x: Int, y: Int. x + y == y + x
```

書き換え例:

```verum
// 抽出されるパターンが未解釈関数ヘッド（`sum(x, y)`）を持つよう、
// 補助的な純粋リフレクション関数を使う。
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. 具体的な改善レシピ {#5-concrete-remediation-recipes}

### 5.1 「ソルバが `unknown` を返した」 {#5-1-solver-returned-unknown}

まずここから試します:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

それでも unknown のままなら、次のいずれかを行います。

1. 自動トリガー抽出がクリーンなパターンを生成できるよう、限定子ドメインを有界化する（`forall i in 0..n`）か、解釈済み先頭記号を純粋なリフレクション対象ヘルパー関数でラップする。
2. 再帰的述語に非再帰的な定式化を与えるか、リフレクション対象外にしたままその保証を明示的な `requires` / `ensures` として記述する。
3. 構造化証明ブロック内の `have` ステップを使って、証明義務をサブゴールに分割する。
4. 証明自体は成り立つが単一ソルバがヒューリスティックで失敗している場合は、`--mode thorough`（または `@verify(thorough)`）へエスカレートしてより長いタイムアウトでのポートフォリオ競争を行う。

### 5.2 「CI で証明が遅い」 {#5-2-my-proof-is-slow-in-ci}

双方で `verum version --verbose` および `verum smt-info` を確認してください。ツールチェーンのずれや検証予算の相違は、「ローカルでは速いが CI では遅い」問題の最も一般的な原因です。CI で正確な `verum` ツールチェーンリリースを固定し、`Verum.toml` で明示的な `[verify.profiles.ci]` 予算を宣言してください。

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 「述語が何の意味も持っていないように見える」 {#5-3-the-predicate-seems-to-mean-nothing}

リフレクションされなかった述語に対するゴールは、難しいのではなく無制約なだけであり、本当に未解決の証明義務とまったく同じように失敗します。まず `VERUM_TRACE_PROOFS=1` を実行してリフレクション警告を確認してください。スキップされたエントリには、それを失敗させた葉の名前が記されています。無制約なゴールに対してソルバをチューニングするのは、誤った層に時間を費やすことになります。

### 5.4 「ポートフォリオの不一致」 {#5-4-portfolio-disagreement}

`Certified` 戦略では、両方のバックエンドが一致する必要があります。一致しない場合:

```bash
verum verify --mode proof <target> --compare-modes
```

これにより、ビルドを失敗させずに不一致がログ出力されるため、ソルバのバグなのかエンコーディングが曖昧なのかを調査できます。一般的な原因は、各アダプタで非線形算術の処理が異なること、またはリフレクションされていないユーザー定義関数の記号を各ソルバが独自の方法で未解釈のまま扱うことです。

### 5.5 「証明義務ごとのタイムアウト」 {#5-5-timeout-per-obligation}

`--timeout` で延長できます。ただしその前に、その証明義務が実際に証明可能であることを確認してください。

```bash
verum verify --solver portfolio --timeout 600
```

両方のバックエンドで 600 秒かけても閉じない場合、その証明義務はおそらく決定可能な SMT の範囲を超えています — 構造化証明（`proof by induction(…)` ブロック）またはフレームワーク公理が必要です。

### 5.6 「1 行変更したら 100 個の証明義務が失敗するようになった」 {#5-6-i-changed-one-line-and-now-100-obligations-fail}

変更のどこかが、共有された補題または不変条件を壊しています。次を使用してください:

```bash
verum verify --diff HEAD~1
```

これにより、直前のコミットと比較してどの証明義務がリグレッションしたかが表示されます。単一責任の原則に従えば、変更した不変条件はちょうど 1 つであり、出力は変更した 1 つに依存していた 99 個の証明義務を特定してくれます。

### 5.7 「ローカルでは通るのに stdlib アップグレード後に失敗する」 {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

stdlib によって自動登録される篩型の公理は、リリース間で変化します。stdlib のバージョンを固定し、各リリースのマイグレーションガイドに従ってください。

---

## 6. キャッシュ {#6-caching}

Verum は検証結果を複数のレベルでキャッシュします。

1. **セッション内（Intra-session）**: 各 `verum verify` 実行は、SMT-LIB ハッシュが以前のクエリと一致する証明義務の解を記憶します。
2. **セッション間（Cross-session）**: `verum verify` に `--cache`（またはプロジェクトモードにおける定理ごとのクロージャハッシュキャッシュ用に `--closure-cache` / `--closure-cache-root PATH`）を渡し、`verum.toml` の `[verify]`（`cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache`）および `[verify.solver.cache]`（`max_size`、`max_size_bytes`、`ttl`、`statistics_driven`）でキャッシュの格納と退避を設定します。すべてのキャッシュ設定項目については[ソルバーチューニング](./solver-tuning.md)を参照してください。

キャッシュの再利用率が想定より低い場合:

- `obligation_hash` が安定しているか確認してください — これは SMT-LIB 正規化に依存します。ユーザーコード内の不安定な識別子（例: 毎回新規生成される `Skolem_<n>` 定数）はキャッシュを無効化します。
- その実行で `--cache` または `--closure-cache` が有効になっており、`[verify.solver.static] enable_caching` が `false` に設定されていないか確認してください。

### 6.1 キャッシュの無効化 {#6-1-cache-invalidation}

キャッシュエントリは次の場合に無効化されます。

- SMT バックエンドのバージョンが変更されたとき。
- 論理式の証明義務ハッシュが一致しないとき。
- カーネルバージョンが上がったとき（スキーマ変更）。
- `.verum/verify-cache` を削除するか `verum clean --all` を実行して手動でクリアしたとき（`verum smt-stats --reset` がクリアするのは `smt-stats.json` のルーティング統計情報のみであり、キャッシュされた SMT 判定結果はクリアされないことに注意）。

---

## 7. 単一の証明義務のプロファイリング {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

個々の検査は速くてもコマンド全体に時間がかかる場合は、`timings.analysis_secs`（読み込みと型検査）、`timings.preparation_secs`（証明の準備）、`timings.verification_secs`（検証）を比較してください。合計は `total_time_secs` になります。

検証時間には、契約（`contract_solver_secs`）と関数本体（`body_solver_secs`）の検査でソルバーを直接呼び出した時間が含まれます。いずれも `timings` 内のフィールドです。合計に加えると二重計上になります。

端末には最大 10 件が表示されます。`timings.obligations` には失敗を含むすべての計測結果が入ります。`name` は `sort.ensures[0]` や `sort.body obligations` などの検査名、`secs` は所要時間（秒）です。個別の計測結果がない場合、端末には関数ごとの合計時間が表示されます。

### 7.2 SMT デバッグ用サイドチャネル {#7-2-smt-debugging-side-channels}

3 つの環境変数トグルが診断出力を制御します（CLI フラグまたはユーザーによってエクスポートされます）。

| 環境変数                | CLI フラグ              | 効果                                                    |
|-------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`        | すべてのソルバクエリを `DIR/<prefix>-<NNNNN>.smt2` として書き出します。 |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`     | `[→]` 送信行と `[←]` 受信行を stderr にストリーム出力します。 |
| `VERUM_LSP_MODE`        | `--lsp-mode`            | 検証診断を stdout に改行区切り JSON として出力します。  |

これら 3 つはすべて **pay-for-only-what-you-use（使った分だけのコスト）** です。検証エンジンは環境変数チェックの段階で診断呼び出しを短絡するため、CI のデフォルト（環境変数未設定）では観測可能なオーバーヘッドが一切発生しません。すべての内部エンジンが同じ `solver_diagnostics` ヘルパーを通るため、単一の IDE アダプタが特別な分岐なしに診断出力を統一的に処理できます。

### 7.3 往復実行可能なダンプ {#7-3-round-trippable-dumps}

`--dump-smt` の出力はそのまま直接リプレイ可能です:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … クエリが /tmp/queries/<prefix>-<NNNNN>.smt2 としてダンプされる
#   （プレフィックス: z3-query, cvc5-query, ast-goal, smtlib-check, source-words）…

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

特定の証明義務が遅く、毎回 Verum パイプライン全体を実行することなくソルバフラグを反復調整したい場合は、このループを使用してください。

---

## 8. 「遅い」ことが正しい答えである場合 {#8-when-slow-is-the-right-answer}

一部の証明義務は本質的に高コストです。例を挙げます。

- **層をまたぐ証明**（別の層にある圏論公理を呼び出す物理レベルの定理など）は、`Certified` 戦略で 10 秒〜60 秒かかる場合があります。これは交差検証のためのコストです。
- 並行データ構造における**大規模状態の不変条件** — 理論の組み合わせが非自明になります。
- 深さ 5 以上の**篩型チェーン** — 推移的に展開された述語が大きくなります。

回避策は**戦略の降格（strategy demotion）**です。CI（高速ビルド）ではその証明義務を `Formal` 戦略で実行し、リリースブランチでのみ `Certified` 戦略で実行します。`verum.toml` の `[verify.profiles.<name>]` 配下に名前付きプロファイルを設定します（`verum verify --verify-profile <name>` で選択します。なお、モジュール単位の `[verify.modules."..."]` テーブルは将来の拡張を見据えたマニフェストエントリとして構文解析されますが、検証ディスパッチにはまだ接続されていません）。

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. 実例: 遅い証明の最適化 {#9-worked-example-optimising-a-slow-proof}

`verum verify src/sort.vr --profile-obligation` が次のように報告したとします。

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**ステップ 1** — 証明義務をダンプします:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**ステップ 2** — `target/dump/` 配下にダンプされた `.smt2` ファイルを確認します。次の点を探してください。

- 無制限の限量子深度。
- リフレクションされた定義 — ゴールが到達する述語ごとの `(declare-fun …)` とその `(assert (forall …))`。
- 構造的分解の欠如、または解釈済み先頭記号を持つ限量子（`W504`）。

**ステップ 3** — 外側の非有界な限量子を、`xs` 上の明示的なパラメータ付き帰納法に置き換えます:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**ステップ 4** — 単一関数を再検証します:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

更新されたタイミング行を確認し、証明義務が予算内に収まって解消されるようになったことを確かめます。

---

## 10. 関連項目 {#10-see-also}

- [SMT ルーティング](./smt-routing.md) — どのバックエンドが選ばれるか、およびその理由。
- [リファインメント・リフレクション](./refinement-reflection.md) — どの関数が何へリフレクションされるか、およびそのフラグメントの境界。
- [CLI ワークフロー](./cli-workflow.md) §6–7 — `smt-stats` / `smt-info` コマンド。
- [反例](./counterexamples.md) — 証明が遅いのではなく*失敗する*場合。
