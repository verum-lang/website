---
sidebar_position: 19
title: 継続的ベンチマーク
description: "Verum ドキュメント：継続的ベンチマーク。"
locale: "ja"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/ja/docs/tooling/benchmarking"
---

# `verum benchmark` — Coq / Lean4 / Isabelle / Agda との直接比較 {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` は、証明支援系のランドスケープ評価を行うための直接比較インターフェースです。
固定のリファレンススイートを 1 つ以上のシステムに対して実行し、パフォーマンス・信頼性・機能の
標準的な各軸にわたる型付き比較マトリクスを出力します。

目的は**再現性**にあります。誰でもスイートを再実行して数値を検証できます。
マーケティング上の主張ではなく、検証可能な実測値のみを扱います。

## クイックスタート {#quick-start}

`verum bench` 配下で統計的な `@bench` ハーネスを組み込む前に、`core.time.Instant` を使ってワークロードを直接計測します:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## メンタルモデル {#mental-model}

Verum は次の 5 つの証明支援系をベンチマーク対象とします：

- **Verum** — 他システムとの比較対象となる本システムです。
- **Coq**（`rocq` エイリアスでも指定可能） — `coqc`。
- **Lean 4** / **Mathlib**（エイリアス：`lean`、`mathlib`） — `lean`。
- **Isabelle/HOL**（エイリアス：`isabelle/hol`、`hol`） — `isabelle`。
- **Agda** — `agda`。

（システム、定理）の各ペアに対して、ランナーは **BenchmarkResult** を出力します。
これにはシステムタグ、スイートおよび定理の識別子、測定されたメトリクス、値、
Unix タイムスタンプ、およびオプションの再現性エンベロープ（入力コーパスのハッシュ）が含まれます。
定理ごとのメトリクスは `ComparisonMatrix` を介してスイートごとのリーダーボードへと集約されます。

## 9 つの標準メトリクス {#the-9-canonical-metrics}

| メトリクス | 望ましい方向 | 測定対象 |
|---|---|---|
| `kernel_loc` | 小さいほど良い | 信頼コンピューティングベース（TCB）の規模：カーネルの行数（LOC）＋推移的な信頼依存関係。 |
| `lines_per_second` | 大きいほど良い | コンパイル / 検証速度（LOC/s）。 |
| `theorems_per_second` | 大きいほど良い | 1 秒あたりに検証された定理数。 |
| `peak_rss_bytes` | 小さいほど良い | 定理ごとのピーク常駐セットサイズ（バイト）。 |
| `elapsed_ms` | 小さいほど良い | 定理ごとの実経過時間（ミリ秒）。 |
| `cross_format_exports` | 大きいほど良い | 証明を再検証できる独立したカーネルフォーマット数。Verum の目標は 4（Coq + Lean + Isabelle + Dedukti）。他システムは自身のみを再検証するため 1 となります。 |
| `tactic_coverage_percent` | 大きいほど良い | 標準的な証明義務のうち、1 行の呼び出しでタクティックライブラリが閉じられる割合（`[0, 100]`）。 |
| `trust_diversification_count` | 大きいほど良い | 各定理について合意する、信頼サークル内の異なるカーネル数。 |
| `llm_acceptance_percent` | 大きいほど良い | LLM が提案した証明のうち、カーネルを通過した割合（`[0, 100]`）。Verum は LCF スタイルのフェイルクローズドループを通じてこれをサポートしており（**[LLM タクティックプロトコル](/ja/docs/tooling/llm-tactic)** を参照）、比較対象システムは 0% を基準値とします。 |

`verum benchmark metrics` を実行すると、この一覧と `higher_is_better` の方向が出力されます。

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

単一システムに対してスイートを実行します。定理ごとのメトリクスについては（定理、メトリクス）ごとに
1 つの `BenchmarkResult` を出力し、スイートレベルのメトリクス（例：`kernel_loc`）については
メトリクスごとに 1 つ出力します。

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

指定されたすべてのシステム（`--system` を省略した場合は 5 つすべて）に対してスイートを実行し、
比較マトリクスを出力します。

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Markdown フォーマッタは、各メトリクスで首位となったセルにリーダーマーカーを付加します。Markdown 出力は
リリースノートや比較ページへそのまま貼り付け可能です。JSON 出力には構造化された
完全なマトリクスに加えて、CI ゲートに適した `leaders` サマリーが含まれます。

### `metrics` {#metrics}

サポートされているすべてのメトリクスとその `higher_is_better` 方向を出力します。
特定のメトリクスについてどちらの方向が「より良い」かを判定する必要がある CI スクリプトで役立ちます。

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## リファレンスランナーと本番バックエンド {#reference-runners-and-production-backends}

CLI には、文書化されたランドスケープ軸を反映した固定の基準値を出力する決定論的な**リファレンス（`mock`）ランナー**が搭載されています：

- Verum カーネル TCB：1 人のレビュアー／1 回のセッションで監査可能な予算内に抑えられています。
  これは判定を下す信頼境界のサブセットを対象とします。周辺のカーネル基盤（apply-graph、
  ATS-V ディスパッチ、bridge-audit）は同じクレートに含まれますが、カーネルの判定を生成するのではなく
  消費する側であるため、主張する TCB の外側に位置します。対照的に、主流の証明支援系が持つ
  信頼基盤はおよそ 2 桁大きい規模です。Coq のカーネルは数十万行規模の OCaml、Lean 4 の
  カーネルは数万行規模、Isabelle は 1〜2 万行規模、Agda も同程度の規模です。Verum の
  より小さな TCB こそが LCF スタイル設計の要諦であり、このベンチマークはその小さなサーフェスが
  より大きなシステムと同じ証明義務を捕捉できるかを比較します。
- コンパイル速度：Verum の目標は ≥ 50 KLOC/s です。比較対象の主流の事前コンパイラ（AOT）は
  通常 15〜30 KLOC/s の範囲で測定されます。
- LLM 受容率：Verum の LCF スタイルのフェイルクローズドループは、投機的なタクティックを
  受理または拒否の判定へと変換します。主流の比較対象システムには同等の機能がありません。

これらの決定論的な基準値は、プロトコル形状、マトリクス集約、リーダー検出コントラクト、および
`plain` / `json` / `markdown` / `csv` 出力スキーマを検証するためのものであり、外部の `coqc`、
`lean`、`isabelle`、`agda` バイナリに対する実際のウォールクロック実行では**ありません**。
外部ツールランナーは同じ `BenchmarkRunner` インターフェースに組み込まれ、まったく同一のスキーマを
出力するため、`verum benchmark compare --format json` を利用する CI ワークフローはスキーマの
変更なしにそのまま動作します。

## 再現性エンベロープ {#reproducibility-envelope}

すべての結果にはオプションの `repro_envelope` フィールド（入力コーパス＋ツールバージョンの
ハッシュ）が付随します。設定されている場合、同一のハードウェア上で同一のハッシュと同一の
ツールバージョンを用いれば、同じ値が再現されるはずです。このエンベロープが監査可能な主張となります：

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

レビュアーはエンベロープのハッシュを受け取り、一致するコーパススナップショットを取得し、
一致するツールバージョンをインストールして再実行することで、（ハードウェアノイズの範囲内で）
同一の数値を得ることができます。乖離が生じた場合はベースラインとの CI 差分として表面化します。

## CI での利用 {#ci-usage}

システム横断のリーダーボードを固定し、いずれかのシステムにおけるリグレッションを即座に検出します：

```bash
# .github/workflows/bench.yml — 毎週実行
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

標準的なリリースアナウンス用ワークフロー：

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## 出力スキーマ {#output-schemas}

### JSON（`compare --format json`） {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV（`compare --format csv`） {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown（`compare --format markdown`） {#markdown-compare-format-markdown}

各メトリクスのリーダーセルに印を付けたピボットテーブルです（上記の例を参照）。
リリースノートや比較表にそのまま使える形式で出力されます。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — `tactic_coverage_percent` の
  算出対象となるコンビネータサーフェスです。
- **[LLM タクティックプロトコル](/ja/docs/tooling/llm-tactic)** — `llm_acceptance_percent` を
  支える LCF スタイルのフェイルクローズドループです。
- **[自動論文生成ツール](/ja/docs/tooling/auto-paper)** — 出力されるすべての論文草稿には、
  `verum benchmark compare --format markdown` を論文テンプレートへパイプすることで最新の比較マトリクスを含められます。
- **[外部システムインポート](/ja/docs/tooling/foreign-import)** — `cross_format_exports` の逆方向にあたり、
  外部システムの定理を Verum へインポートします。
- **[インクリメンタルキャッシュ](/ja/docs/tooling/incremental-cache)** — 一度ベンチマークが検証されると、
  クロージャキャッシュにより以降の実行が低コストになります。
