---
sidebar_position: 19
title: 지속적 벤치마킹
description: "Verum 문서: 지속적 벤치마킹."
locale: "ko"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/ko/docs/tooling/benchmarking"
---

# `verum benchmark` — Coq / Lean4 / Isabelle / Agda와의 직접 비교 {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark`는 증명 보조 도구 생태계를 평가하기 위한
직접 비교(head-to-head) 인터페이스입니다. 하나 이상의 시스템을 대상으로
고정된 참조 스위트를 실행하고, 표준 성능 / 신뢰 / 기능 차원 전반에
걸친 타입 지정 비교 매트릭스를 출력합니다.

핵심 목적은 **재현성**입니다. 누구나 스위트를 다시 실행하여
수치를 검증할 수 있습니다. 마케팅성 주장 없이 검증 가능한 측정치만 다룹니다.

## 빠른 시작 {#quick-start}

`verum bench` 아래에 통계적 `@bench` 하네스를 연결하기 전에 `core.time.Instant`로 워크로드를 직접 측정해 보겠습니다:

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

## 개념 모델 {#mental-model}

Verum은 다섯 가지 증명 보조 도구를 벤치마킹합니다:

- **Verum** — 나머지 도구들과 비교하는 기준 대상입니다.
- **Coq** (`rocq` 별칭으로도 지정 가능) — `coqc`.
- **Lean 4** / **Mathlib** (별칭: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (별칭: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

각 `(system, theorem)` 쌍마다 러너는 시스템 태그, 스위트 + 정리 식별자,
측정 메트릭, 값, Unix 타임스탬프, 그리고 선택적 재현성 엔벨로프(입력 코퍼스의 해시)를
담은 **BenchmarkResult**를 방출합니다.
정리별 메트릭은 `ComparisonMatrix`를 통해 스위트별 리더보드로 집계됩니다.

## 9가지 표준 메트릭 {#the-9-canonical-metrics}

| 메트릭 | 방향 | 측정 대상 |
|---|---|---|
| `kernel_loc` | 낮을수록 좋음 | 신뢰 컴퓨팅 기반(TCB) 크기: 커널 LOC + 전이적 신뢰 의존성. |
| `lines_per_second` | 높을수록 좋음 | 컴파일 / 검증 속도(LOC/s). |
| `theorems_per_second` | 높을수록 좋음 | 초당 검증된 정리 수. |
| `peak_rss_bytes` | 낮을수록 좋음 | 정리별 최대 상주 메모리 크기(바이트). |
| `elapsed_ms` | 낮을수록 좋음 | 정리별 실제 소요 시간(밀리초). |
| `cross_format_exports` | 높을수록 좋음 | 증명을 재검사할 수 있는 독립적인 커널 형식 수. Verum 목표: 4(Coq + Lean + Isabelle + Dedukti); 타 시스템은 자체 형식만 재검사하므로 ⇒ 1. |
| `tactic_coverage_percent` | 높을수록 좋음 | 1줄 호출만으로 택틱 라이브러리가 종결하는 표준 증명 의무의 비율(`[0, 100]`). |
| `trust_diversification_count` | 높을수록 좋음 | 각 정리에 대해 동의하는 신뢰 서클 내 서로 다른 커널의 수. |
| `llm_acceptance_percent` | 높을수록 좋음 | 커널을 통과하는 LLM 제안 증명의 비율(`[0, 100]`). Verum은 LCF 스타일 fail-closed 루프(**[LLM 택틱 프로토콜](/ko/docs/tooling/llm-tactic)** 참조)를 통해 이를 지원하며, 비교 대상 시스템의 기준값은 0%입니다. |

`verum benchmark metrics`는 이 목록을 `higher_is_better` 방향과 함께 출력합니다.

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

단일 시스템에 대해 스위트를 실행합니다. 정리별 메트릭에 대해서는
`(theorem, metric)`마다 하나의 `BenchmarkResult`를, 스위트 수준 메트릭(예: `kernel_loc`)에
대해서는 메트릭마다 하나의 결과를 출력합니다.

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

요청된 모든 시스템(`--system`을 생략하면 5개 전체)에 대해 스위트를 실행하고
비교 매트릭스를 출력합니다.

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

Markdown 포맷터는 메트릭별 최우수 셀에 리더 표시를 추가합니다.
Markdown 출력은 릴리스 노트나 비교 페이지에 바로 붙여 넣을 수 있습니다.
JSON 출력은 전체 구조화된 매트릭스와 함께 CI 게이트에 적합한 `leaders` 요약을 방출합니다.

### `metrics` {#metrics}

지원되는 모든 메트릭을 `higher_is_better` 방향과 함께 출력합니다.
특정 메트릭에서 어느 방향이 "더 좋은" 값인지 알아야 하는 CI 스크립트에 유용합니다.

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

## 참조 러너 및 프로덕션 백엔드 {#reference-runners-and-production-backends}

CLI는 문서화된 평가 차원을 반영하는 고정 기준 수치를 출력하는
결정론적 **참조(`mock`) 러너**를 내장하고 있습니다:

- Verum 커널 TCB: 단일 검토자 / 단일 세션 감사 예산 내로 유지되는,
  판정을 생성하는 신뢰 경계 하위 집합입니다. 주변 커널 인프라
  (apply-graph, ATS-V 디스패치, bridge-audit)는 같은 크레이트의 일부이지만
  커널 판정을 생성하는 것이 아니라 소비하므로, 주장하는 TCB 외부에 위치합니다.
  반면 주류 증명 보조 도구들은 대략 두 자릿수 배수만큼 큰 신뢰 기반을 가집니다.
  Coq의 커널은 수십만 줄 규모의 OCaml 코드이며, Lean 4의 커널은 수만 줄 규모,
  Isabelle은 수만 줄 초반대, Agda도 이와 비슷한 규모입니다. Verum의 더 작은 TCB는
  LCF 스타일 설계의 핵심이며, 벤치마크는 이 더 작은 표면적이 더 큰 커널들과
  동일한 증명 의무를 포착하는지 비교합니다.
- 컴파일 속도: Verum의 목표는 ≥ 50 KLOC/s이며, 비교 대상의 주류 AOT 컴파일러들은
  통상 15–30 KLOC/s 범위로 측정됩니다.
- LLM 수락률: Verum의 LCF 스타일 fail-closed 루프는 추측성 택틱을
  수락 또는 거부 판정으로 전환합니다. 주류 비교 대상 시스템에는 이에 상응하는 기능이 없습니다.

이 결정론적 기준값들은 프로토콜 형태, 매트릭스 집계, 리더 탐지 계약,
그리고 `plain` / `json` / `markdown` / `csv` 출력 스키마를 검증하기 위한 것이며,
외부 `coqc`, `lean`, `isabelle`, `agda` 바이너리를 실제로 호출한 실시간
wall-clock 측정치가 **아닙니다**. 외부 도구 러너는 동일한 `BenchmarkRunner`
인터페이스에 연결되어 완전히 동일한 스키마를 출력하므로, `verum benchmark compare --format json`을
소비하는 CI 워크플로는 스키마 변경 없이 그대로 사용할 수 있습니다.

## 재현성 엔벨로프 {#reproducibility-envelope}

모든 결과에는 선택적인 `repro_envelope` 필드가 포함됩니다. 이는 입력 코퍼스 +
도구 버전의 해시입니다. 이 필드가 설정되어 있으면, 동일한 해시 + 동일한
도구 버전을 동일한 하드웨어에서 실행했을 때 동일한 값이 재현되어야 합니다.
이 엔벨로프가 바로 감사 가능한 주장입니다:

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

검토자는 엔벨로프 해시를 가져와 일치하는 코퍼스 스냅샷을 받고,
일치하는 도구 버전을 설치해 다시 실행함으로써(하드웨어 노이즈 범위 내에서)
동일한 수치를 얻을 수 있습니다. 편차(drift)는 기준값 대비 CI diff로 드러납니다.

## CI 활용 {#ci-usage}

어떤 시스템에서든 회귀가 발생하면 즉시 드러나도록 시스템 간 리더보드를 고정합니다:

```bash
# .github/workflows/bench.yml — 매주 실행
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

표준 릴리스 공지 워크플로:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## 출력 스키마 {#output-schemas}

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

메트릭별 최우수 셀을 표시하는 피벗 테이블(위 예시 참조)로,
릴리스 노트와 비교 표에 맞춰 서식화됩니다.

## 상호 참조 {#cross-references}

- **[택틱 카탈로그](/ko/docs/tooling/tactic-catalogue)** —
  `tactic_coverage_percent`를 좌우하는 콤비네이터 인터페이스입니다.
- **[LLM 택틱 프로토콜](/ko/docs/tooling/llm-tactic)** —
  `llm_acceptance_percent`를 좌우하는 LCF 스타일 fail-closed 루프입니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 내보낸 모든 논문
  초안은 `verum benchmark compare --format markdown`을 논문 템플릿으로 파이프하여
  최신 비교 매트릭스를 포함할 수 있습니다.
- **[외부 시스템 가져오기](/ko/docs/tooling/foreign-import)** —
  `cross_format_exports`의 역방향 기능으로, 외부 정리를 Verum으로 가져옵니다.
- **[증분 캐시](/ko/docs/tooling/incremental-cache)** — 벤치마크가 한 번
  검증되면 클로저 캐시 덕분에 이후 실행 비용이 크게 줄어듭니다.
