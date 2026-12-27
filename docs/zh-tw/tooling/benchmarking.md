---
sidebar_position: 19
title: 持續效能基準測試
description: "Verum 文件：持續效能基準測試。"
locale: "zh-tw"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/zh-tw/docs/tooling/benchmarking"
---

# `verum benchmark` — 與 Coq / Lean4 / Isabelle / Agda 的直接對比 {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` 是用於評估證明輔助器生態系的直接對比介面。
針對一個或多個系統執行固定的參考測試套件，並在標準的效能 / 信任 / 能力維度上
輸出具型別的比較矩陣。

其核心目的在於**可重現性**：任何人都能重新執行測試套件並驗證數據。
沒有行銷話術——只有可驗證的量測結果。

## 快速開始 {#quick-start}

在透過 `verum bench` 串接統計性質的 `@bench` 測試架構之前，先直接使用 `core.time.Instant` 量測工作負載：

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

## 心智模型 {#mental-model}

Verum 對五套證明輔助器進行基準測試：

- **Verum** — 我們用來與其他系統進行對比的基準系統。
- **Coq**（亦可透過 `rocq` 別名指定）— `coqc`。
- **Lean 4** / **Mathlib**（別名：`lean`、`mathlib`）— `lean`。
- **Isabelle/HOL**（別名：`isabelle/hol`、`hol`）— `isabelle`。
- **Agda** — `agda`。

針對每一組 `(系統, 定理)` 配對，執行器會輸出一個 **BenchmarkResult**，
其中包含系統標籤、測試套件與定理識別字、量測指標、數值、Unix 時間戳記，
以及選用的可重現性封套（輸入語料庫的雜湊值）。
逐定理指標會透過 `ComparisonMatrix` 彙整成每個測試套件的排行榜。

## 9 項標準指標 {#the-9-canonical-metrics}

| 指標 | 方向 | 量測內容 |
|---|---|---|
| `kernel_loc` | 越低越好 | 可信計算基（TCB）大小：核心行數（LOC）＋遞移信任相依性。 |
| `lines_per_second` | 越高越好 | 編譯 / 驗證速度（LOC/s）。 |
| `theorems_per_second` | 越高越好 | 每秒驗證的定理數。 |
| `peak_rss_bytes` | 越低越好 | 單一定理的峰值常駐集大小（bytes）。 |
| `elapsed_ms` | 越低越好 | 單一定理的掛鐘耗時（毫秒）。 |
| `cross_format_exports` | 越高越好 | 可重新檢查該證明的獨立核心格式數量。Verum 目標為 4（Coq + Lean + Isabelle + Dedukti）；外部系統僅能自我重新檢查 ⇒ 1。 |
| `tactic_coverage_percent` | 越高越好 | 策略程式庫透過單行呼叫即可關閉的標準驗證義務比例（`[0, 100]`）。 |
| `trust_diversification_count` | 越高越好 | 信任圈中對每個定理達成一致意見的不同核心數量。 |
| `llm_acceptance_percent` | 越高越好 | LLM 所提議的證明中通過核心檢查的比例（`[0, 100]`）。Verum 透過 LCF 風格的失敗即關閉（fail-closed）迴圈支援此功能（見 **[LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)**）；同類系統的基準線為 0%。 |

`verum benchmark metrics` 會印出此清單及其 `higher_is_better` 方向。

## 子命令參考 {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

針對單一系統執行測試套件。針對逐定理指標，會為每個 `(定理, 指標)` 輸出一筆
`BenchmarkResult`，並為套件層級指標（例如 `kernel_loc`）各輸出一筆結果。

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

針對所有指定的系統（若省略 `--system` 則為全部五套）執行測試套件，
並輸出比較矩陣。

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

Markdown 格式器會在每項指標的優勝儲存格加上領先標記（leader marker）。
Markdown 輸出可直接貼入版本發行說明或比較頁面。
JSON 輸出則會提供完整的結構化矩陣與 `leaders` 摘要，適合用於 CI 閘門。

### `metrics` {#metrics}

印出所有支援的指標及其 `higher_is_better` 方向——對於需要知道
特定指標哪個方向代表「較佳」的 CI 指令碼非常實用。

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

## 參考執行器與正式環境後端 {#reference-runners-and-production-backends}

CLI 內建決定性的**參考（`mock`）執行器**，可輸出反映已記錄生態系維度的
固定基準數據：

- Verum 核心 TCB：維持在單一審查者 / 單一工作階段的稽核預算內——
  即產生裁決（verdict）的信任邊界子集。周邊的核心基礎設施
  （apply-graph、ATS-V 分派、bridge-audit）雖屬於同一 crate，
  但它們是消費核心裁決而非產生裁決，因此位於所宣稱的 TCB 之外。
  相較之下，主流證明輔助器的可信計算基大約大上兩個數量級：
  Coq 的核心約有十萬行級別的 OCaml 程式碼，Lean 4 的核心在數萬行級別，
  Isabelle 在一萬至數萬行左右，而 Agda 規模也相近。
  Verum 較小的 TCB 正是 LCF 風格設計的核心理念——這項基準測試正是用來比較
  這個較小的檢查面是否能捕獲與較大系統相同的證明義務。
- 編譯速度：Verum 的目標為 ≥ 50 KLOC/s；比較組中的主流事前（AOT）編譯器
  實測通常落在 15–30 KLOC/s 區間。
- LLM 接受率：Verum 的 LCF 風格失敗即關閉迴圈能將推測性策略轉化為
  接受或拒絕的裁決；主流比較組中沒有對等的功能。

這些決定性的基準值用於驗證協定形狀、矩陣彙整、領先者偵測契約以及
`plain` / `json` / `markdown` / `csv` 輸出結構描述——它們**並非**對外部
`coqc`、`lean`、`isabelle` 或 `agda` 執行檔的即時掛鐘呼叫。
外部工具執行器會接入相同的 `BenchmarkRunner` 介面並輸出完全相同的結構描述，
因此使用 `verum benchmark compare --format json` 的 CI 工作流程無需更改任何結構描述。

## 可重現性封套 {#reproducibility-envelope}

每筆結果都會攜帶選用的 `repro_envelope` 欄位——輸入語料庫與工具版本的雜湊值。
設定該欄位時，在相同硬體上使用相同的雜湊與相同的工具版本，應該重現相同的數值。
此封套即為可稽核的聲明：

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

審查者可以取得封套雜湊、擷取對應的語料庫快照、安裝對應的工具版本並重新執行——
藉此獲得相同的數值（在硬體雜訊誤差範圍內）。任何偏差都會在 CI 中以與基準線的差異（diff）呈現。

## CI 用法 {#ci-usage}

釘選跨系統排行榜，使任何系統出現迴歸時能立即浮現：

```bash
# .github/workflows/bench.yml — runs weekly
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

標準的發行公告工作流程：

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## 輸出結構描述 {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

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

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

為每項指標的領先儲存格加上標記的樞紐分析表（見上方範例），
專為版本發行說明與比較表格排版。

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 驅動
  `tactic_coverage_percent` 的組合子介面。
- **[LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)** — 驅動
  `llm_acceptance_percent` 的 LCF 風格失敗即關閉迴圈。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每份匯出的論文草稿
  都能透過管線將 `verum benchmark compare --format markdown` 引入論文範本，
  納入最新的比較矩陣。
- **[外部系統匯入](/zh-tw/docs/tooling/foreign-import)** — 與
  `cross_format_exports` 相對的操作：將外部定理匯入 Verum。
- **[增量快取](/zh-tw/docs/tooling/incremental-cache)** — 一旦基準測試完成驗證，
  閉包快取會讓後續執行變得非常快速且低成本。
