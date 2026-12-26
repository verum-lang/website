---
title: "좌표 일관성 및 프레임워크 건전성 감사"
sidebar_position: 19
description: "Verum 문서: 좌표 일관성 및 프레임워크 건전성 감사."
locale: "ko"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "ca8fd70c6dd1c336"
slug: "/ko/docs/verification/coord-consistency-audit"
---

# 좌표 일관성 + 프레임워크 건전성 감사 {#coord-consistency-framework-soundness-audits}

이 하위 명령들은 선언 구문과 프레임워크 메타데이터를 검사합니다. 명제를
증명하거나 일관성을 확립하거나 증명 검사를 대체하지는 않습니다.

| 감사 | 입력 | 표면화하는 항목 |
|---|---|---|
| `verum audit --framework-soundness` | 공리 명제 구문 및 계약 정직성 | 리터럴 `true` 자리 표시자, `requires == ensures` 또는 모순되는 선행 조건 반향(echo), 파싱 오류 |
| `verum audit --coord-consistency` | 프레임워크 인용 및 검증 어노테이션 | 기록된 프레임워크 계보가 없는 검증 어노테이션과 좌표 분류 |

두 명령 모두 표준 출력으로 텍스트 및 JSON 출력을 지원합니다. 보고서 파일이
필요한 경우 JSON 출력을 리다이렉션하십시오. 좌표 감사는 프레임워크 누락 행이 있으면 실패하며, 프레임워크 감사는
파싱 오류가 있으면 실패하고(파싱 불가능한 `.vr` 파일은 절대 조용히
건너뛰지 않음) 자리 표시자에 대해서는 실패하지 않고 공리 분류 결과를
보고합니다.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

프로젝트의 모든 `axiom` 선언을 순회하며 `check_axiom_honesty` 및
`expr_is_trivially_true`를 통해 해당 명제와 계약 절을 분류합니다:

| 분류 | JSON `totals` 키 | 정의 | 의미 |
|---|---|---|---|
| `sound` | `sound` | 가정 반향이나 모순되는 선행 조건이 없는 비자명 명제 | 구문상 분류이며, 참 거짓 여부와 일관성은 확립되지 않음 |
| `trivial-placeholder` | `trivial_placeholder` | 명제가 `true`(또는 `true` 리터럴의 `&&` 연쇄)이거나 자명한 계약으로 표시됨 | 명제가 `true` 이상의 주장을 담지 않음; 의도된 의미 검토 필요 |
| `tautological-echo` | `tautological_echo` | `requires == ensures`(가정 반향) 또는 서로 모순되는 `requires` 절 | 계약 형태에 의해 공리가 공허하게 참(vacuously true)임; 강화하거나 재진술 필요 |

구현은 `crates/verum_cli/src/commands/audit.rs`(`audit_framework_soundness_with_format` 및 `expr_is_trivially_true`)에 있으며 `verum_verification::contract_honesty::check_axiom_honesty`를 호출합니다. 이 구현은 커널의 `AxiomRegistry::register` 검사를 호출하지 않습니다. 리터럴 `false`조차도 자명한 `true` 표현식이나 가정 반향이 아니므로 `sound` 분류를 받습니다. 이 레이블은 증명 판정이 아닙니다.

### 출력 예시 {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON 스키마(v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### 자리 표시자 행 해석 {#interpreting-placeholder-rows}

자리 표시자는 정의, 출처 인용 또는 의도된 신뢰 경계를 표시할 수 있습니다.
그 이름이나 인용이 연관된 수학적 법칙을 확립해 주지는 않습니다. 명제가
`true`인 표지는 오직 `true`만을 증명합니다. 법칙을 주장하기 전에 실제 명제를
명시하고 검사된 증거 또는 명시적으로 검토된 가정을 제공하십시오.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

`invert_to_per_theorem`을 사용하여 프레임워크 인용과 검증 어노테이션에서
선언별 좌표를 수집합니다. 보고된 각 좌표를 인용된 프레임워크의 기본 좌표와
비교하고 누락된 인용을 분류합니다.

| 분류 | 정의 | 의미 |
|---|---|---|
| `consistent` | `inferred_nu`가 최대 인용 프레임워크의 기본 ν와 일치함 | 정리의 ν가 순수하게 프레임워크 인용에서 도출됨 |
| `verify-lift` | `inferred_nu`가 추론된 프레임워크의 기본 좌표와 다름 | 어노테이션에서 파생된 좌표 차이를 보고하며, 증명을 검사하지는 않음 |
| `missing-framework` | 정리에 `@verify(...)`가 있으나 `@framework(...)` 인용이 **없음** | **위반** — 정리의 주장에 기록된 프레임워크 계보가 없음 |

메타데이터 감사는 증명 검사와 별개로 유지됩니다.
`crates/verum_kernel/src/infer.rs`의 `infer_with_full_context`는 재귀적
타입 검사 의무를 통해 정리 좌표를 전달하고, 두 좌표가 모두 사용 가능할 때
각 공리 참조를 검사합니다. 투명 정의(transparent definition)는 타입과 본문 중
더 강한 인용 요구사항을 유지하므로 별칭으로 이를 지울 수 없습니다.
어노테이션이 없는 공리와 정리 좌표가 없는 호출자는 이 좌표 정책 검사를 받지
않으며, 감사 분류만으로는 증명 유효성이 확립되지 않습니다.

### 출력 예시 {#coord-consistency-output}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

순회기(walker)는 `missing_framework` 행이 하나라도 발견되면 종료 코드 1로
종료합니다.

### 분류 결과 읽기 {#reading-the-classifications}

- `consistent`는 보고된 좌표가 인용된 프레임워크의 기본 좌표와 일치함을
  의미합니다. 이는 정리 유효성 결과가 아닙니다.
- `verify-lift`는 검증 전략과 연관된 좌표 차이를 기록합니다. 어노테이션만으로는
  증명 의무가 해소되지 않습니다.
- `missing-framework`는 선언에 프레임워크 인용 없이 검증 어노테이션이 있음을
  의미합니다. 이는 계보 정책 위반이지 명제가 거짓이라는 시연이 아닙니다.

## CI 게이트 패턴 {#ci-gate-pattern}

두 감사 모두 코퍼스 측 `Makefile`에 통합됩니다.

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency`는 위반 사항이 하나라도 있으면 0이 아닌 종료 코드를
반환하므로 `make audit-coord-consistency`가 빌드를 실패시킵니다.
`audit-framework-soundness`는 보고서를 출력하지만 실패하지는 않습니다(이러한
표지를 포함하는 코퍼스에서는 `trivial-placeholder` 집합이 0이 아닐 것으로
예상되기 때문입니다).

## 관련 항목 {#related-surfaces}

* **[증명 정직성 감사](./proof-honesty.md)** — 증명 본문 형태 분류를 위한
  `verum audit --proof-honesty` 순회기.
* **[`verum audit --coord`](./msfs-coord.md)** — 정리별 `(Framework, ν, τ)`
  MSFS 좌표(이 감사가 검증하는 기반).
* **[`verum audit --coherent`](./coherence.md)** — 운영 일관성
  (α-cert ⟺ ε-cert 대응).
* **[신뢰 커널](./trusted-kernel.md)** — LCF 코어 + `axiom` 모듈의
  `K-FwAx` 승인 게이트.
