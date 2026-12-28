---
sidebar_position: 14
title: "이중 대상 표면"
description: "모든 ATS-V 산출물은 간결한 개발자용 인체공학적 표현과 포괄적이고 기계 판독 가능한 감사자용 표현이라는 두 대상을 위해 동시에 렌더링됩니다."
slug: "/ko/docs/architecture-types/dual-audience"
locale: "ko"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# 이중 대상 표면 {#dual-audience-surface}

ATS-V는 요구 사항이 실질적으로 다른 두 대상(audience)에게 서비스를 제공합니다:

- **개발자** — 간결하고 인체공학적인 문법, 한 줄짜리 피드백, 빠른 반복 주기를 원합니다. 개발자는 하루에도 수백 번씩 코드를 읽고 씁니다.
- **감사자** — 포괄적이고 기계 판독 가능한 JSON, 안정적인 식별자를 갖춘 열거 가능한 명제(claim), 아카이브 수준의 보고서를 원합니다. 감사자는 몇 주 또는 몇 달 간격으로 승인(sign-off) 시점에 동일한 코드를 검토합니다.

두 요구를 모두 충족하는 단일 주석(annotation) 표면은 일상적인 사용에는 지나치게 장황하거나, 승인 절차에는 지나치게 빈약할 수밖에 없습니다. ATS-V는 *동일한 소스로부터 두 대상을 위한 모든 산출물을 렌더링*함으로써 이러한 비대칭성을 해결합니다. 이 페이지에서는 그 원칙과 체계를 설명합니다.

## 1. 동일한 Shape에 대한 두 가지 뷰 {#1-two-views-of-the-same-shape}

cog는 자신의 `Shape`를 한 번 선언합니다. 그러면 도구 체인이 해당 `Shape`와 추론된 capability 표면을 두 가지 뷰로 렌더링합니다:

### 1.1 개발자 뷰 — 소스 코드 {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

이 주석은 개발자가 편집하는 동안 읽는 형태입니다. 모든 필드에 이름이 지정되어 있고, 생략된 선택 필드는 기본값이 암묵적으로 적용되며, strict 모드는 CVE 폐포(closure)와 CVE-AH 선언이 존재하는지 검사합니다.

### 1.2 감사자 뷰 — JSON {#1-2-auditor-view-the-json}

다음은 동일한 컴파일된 `Shape`의 정규화된 JSON 투영 예시입니다(실제 단일 파일 capability 질의 JSON 계약은 `verum arch query --at FILE --json`으로 출력되며 [ATS-V-2 질의 계약](./ats-v2-direction.md#what-ships-today)에 문서화되어 있습니다):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

이 JSON은 감사자가 소비하는 형태입니다. 모든 필드가 명시적으로 드러나고, 모든 기본값이 구체화되며, 모든 배리언트가 연관된 메타데이터(rank, glyph, stable tag)를 함께 갖습니다.

## 2. 동일한 진단에 대한 두 가지 뷰 {#2-two-views-of-the-same-diagnostic}

다음 예시 렌더링은 capability 진단이 보존해야 하는 정보를 보여 줍니다. 현재 기계 판독 가능한 capability 질의는 [질의 계약](./ats-v2-direction.md#what-ships-today)에 문서화되어 있습니다.

### 2.1 개발자 뷰 — 진단 메시지 {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

간결하고 소스 위치(span)를 정확히 가리키며, 수정 안내와 안정적인 문서 링크를 제공합니다. 개발자는 이를 보고 몇 초 만에 문제를 수정할 수 있습니다.

### 2.2 감사자 뷰 — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

모든 필드를 열거할 수 있습니다. 감사자는 코드, cog 또는 단계(phase)별로 필터링하고, 리비전 간 차이(delta)를 계산하며, JSON을 영구 기록으로 보관할 수 있습니다.

## 3. 동일한 감사 게이트에 대한 두 가지 뷰 {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle`은 두 뷰를 동시에 생성합니다(표준 출력으로 JSON 번들 페이로드를 직접 출력하려면 `--format json`을 사용합니다).

### 3.1 개발자 뷰 — 요약 {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

PR 설명에 들어갈 게이트별 통과/실패 행과 함께 단일 요약 줄이 출력됩니다.

### 3.2 감사자 뷰 — 번들 {#3-2-auditor-view-the-bundle}

`verum audit --bundle`은 `bundle.json`을 기록하고 `target/audit-reports/` 아래의 기반 게이트 실행기들을 호출합니다:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # 전체 실행 영수증
```

독립 감사 플래그(`--arch-coverage`, `--framework-axioms`, `--kernel-rules`, `--kernel-recheck`, 그리고 `kernel-soundness/` 아래에 Coq 및 Lean 스키마 파일을 생성하는 `--kernel-soundness` 등)를 직접 호출하면 동일한 디렉터리에 추가 보고서가 기록됩니다.

번들에는 실행(run) 및 게이트별로 식별되는 현재 실행 영수증이 포함됩니다. 게이트별 파일은 별도의 진단 정보이며, 번들은 정확한 입력/실행 바인딩이 없기 때문에 이를 증명 증거로 읽지 않습니다. 번들의 `l4_load_bearing` 필드는 `false`입니다. 신뢰 경계에 대해서는 [감사 프로토콜](./audit-protocol.md)을 참조하십시오.

## 4. 원칙 — 단일 소스, 두 가지 렌더링 {#4-the-discipline-one-source-two-renderings}

이중 대상 표면을 작동하게 만드는 세 가지 원칙은 다음과 같습니다:

1. **단일 진실 공급원(Single source of truth).** 두 뷰 모두 *동일한* 컴파일된 `Shape`와 행(row) 기반 추론 요약에서 계산됩니다. 서로 어긋날 가능성이 있는 별도의 "개발자용 형식"과 "감사자용 형식"이 존재하지 않습니다.
2. **안정적인 코드.** 모든 진단, 모든 `Lifecycle`, 모든 capability, 모든 안티패턴에는 안정적인 RFC 코드 또는 배리언트 태그(`ATS-V-AP-001` .. `ATS-V-AP-046`)가 부여됩니다. 이 코드들은 설명 문구가 바뀌더라도 유지되며, 도구는 이를 영구 식별자로 활용합니다.
3. **스키마 버전이 지정된 JSON.** 모든 기계 판독 가능 보고서에는 `schema_version` 필드가 포함됩니다(또는 `verum arch query --at <FILE> --json`에서와 같이 추가 전용(append-only) 계약을 따릅니다). 스키마 변경은 하위 소비자를 조용히 깨뜨리는 대신 명시적으로 버전이 관리됩니다.

그 결과 개발자는 간결한 텍스트를 읽고, 감사자는 구조화된 JSON을 읽으며, 두 뷰 모두 *동일한* 기반 산출물을 기술합니다.

## 5. 렌더러 {#5-the-renderers}

컴파일러와 CLI는 동일한 커널 타입(`verum_kernel::arch::Shape`, `verum_kernel::arch_anti_pattern::AntiPatternViolation`, `verum_compiler::arch_query::ArchQueryReport`) 위에서 두 대상 표면을 모두 노출합니다:

- **일반 텍스트 / 개발자 표면** — `phase_ats_v`가 내보내는 컴파일러 진단, capability에 대한 정규 `Display` 표기(`@arch_module(...)`로 직접 왕복 변환 가능), 그리고 `verum arch check` / `catalog` / `explain` 및 `verum audit`의 `--format plain` 출력입니다(`verum arch query --at FILE`은 기본적으로 일반 텍스트를 출력하며, JSON 출력에는 `--format`이 아니라 `--json`을 사용합니다).
- **JSON / 감사자 표면** — `verum audit`와 `verum arch check` / `catalog` / `explain` 전반의 `--format json`, 그리고 `verum arch query --at FILE --json` 출력입니다.

두 표면 모두 컴파일된 `Shape`, 추론된 행, 위반 구조체에 대한 순수 투영(pure projection)입니다. 공유되는 가변 렌더링 상태는 없으므로, 일반 텍스트 출력의 서식 조정이 JSON 스키마를 바꿀 수 없고 그 반대도 마찬가지입니다.

## 6. CI 통합 패턴 {#6-ci-integration-patterns}

이중 표면을 활용하는 두 가지 권장 CI 패턴은 다음과 같습니다:

### 6.1 PR 설명에 표시되는 개발자 뷰 {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

PR 설명에는 요약 줄과 게이트별 판정 결과가 표시됩니다. 리뷰어는 한눈에 판정 결과를 확인할 수 있습니다.

### 6.2 감사 기록에 보관되는 감사자 뷰 {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

구조화된 JSON이 커밋별로 아카이브됩니다. 감사 기록(audit chronicle)은 프로젝트 판정 결과의 연대기적 기록을 형성하며, 감사자는 리비전 간 diff를 통해 프로젝트의 명제들이 어떻게 변천했는지 확인합니다.

## 7. 왜 단일 형식을 사용하지 않는가? {#7-why-not-a-single-format}

자연스럽게 *"선택적 상세도 플래그를 둔 단일 형식을 쓰면 안 되는가?"*라는 설계 의문이 들 수 있습니다. 여기에는 두 가지 이유가 있습니다:

- **서로 다른 소비자.** 개발자 출력에 `--verbose` 플래그를 붙여도 여전히 텍스트가 렌더링되지만, 감사자는 JSON을 원합니다. 반대로 JSON 출력에 `--format json`을 사용해도 개발자를 만족시키지 못하는데, JSON은 인라인 진단으로 쓰기에 지나치게 장황하기 때문입니다.
- **서로 다른 안정성 보장.** 텍스트 형식은 사람이 읽기 쉽게 최적화되어 있으며 릴리스에 따라 서식(타이포그래피, 색상, span 포인터 스타일)이 재구성될 수 있습니다. 반면 JSON 형식은 *스키마가 고정(schema-locked)*되어 있어 필드가 버전 관리되거나 추가 전용으로 유지되며, 스키마 버전을 올리지 않고는 제거하거나 이름을 바꿀 수 없습니다.

두 형식은 *안정성 보장의 측면에서* 의도적으로 구분되어 있습니다. 개발자 뷰는 자유롭게 발전하고, 감사자 뷰는 명시적인 스키마 버전 관리를 통해서만 발전합니다.

## 7.5. CVE-영역 경계 {#7-5-the-cve-zone-boundary}

이중 대상 표면은 모든 산출물의 **전달 가능하고 명료화할 수 있는 윤곽(transmissible articulable contour)**을 기계화합니다. 모든 지식 산출물에는 정체성 손실 없이 실행자 간에 전달될 수 있는 부분(**CVE-영역**)과, 개별 숙련자의 작업에서만 생겨나며 지시만으로는 전달할 수 없는 부분(**CVE-영역 외부**)이 있습니다. 정규 구분에 대해서는 [CVE — CVE-영역 vs CVE-영역 외부](./cve/overview.md#cve-zone)를 참조하십시오.

| | CVE-영역 | CVE-영역 외부 |
|---|----------|------------------|
| **기저(Substrate)** | `AnalyticDecompositional`(기본값); 그리고 `HolisticRelational`, `ActionCentric`, `TraditionTransmitting`의 명료화 가능한 윤곽 | 해당 기저들의 비명료화 영역 — 미적 감각, 고유한 스타일, 전례 없는 상황에서의 독자적 판단 |
| **ATS-V가 감사하는 항목** | capability 규율, 수명 주기(lifecycle), CVE 폐포, 선언된 목적, 선언된 기저, 선언된 정박(anchoring) | 없음 — 이러한 측면은 정당하지만 설계상 ATS-V의 감사 대상에서 제외됨 |
| **전달 가능성** | 두 번째 실행자가 선언된 `Shape`와 문서화된 절차를 바탕으로 산출물을 재현할 수 있음 | 재현에 개별적인 숙련 작업이 필요하며, 산출물만으로는 도출할 수 없음 |
| **성숙한 실무의 태도** | 무엇이 전달 가능한지(CVE-영역)와 무엇이 숙련도에 종속되는지(CVE-영역 외부)를 구분하며 두 층위를 혼동하지 않음 | — |

선언된 수명 주기가 `[T]` Theorem인 실무 cog는 자신의 CVE-영역(프로토콜, 측정 가능한 지표, 인증 표면)을 완전히 닫아야(closed) 합니다. CVE-영역 밖에 놓인 측면(숙련자의 고유한 타이밍, 독자적인 미적 조율)은 **정당하지만** ATS-V 감사 대상이 아닙니다. 이중 대상 표면은 CVE-영역만을 렌더링합니다 — 감사자 뷰가 명료화할 수 없는 숙련도를 생략하는 것은 결함이 아니라 올바르게 경계가 설정된 결과입니다.

산출물의 정체성이 실제로는 CVE-영역 외부에 있음에도 `[T]`를 주장하며 두 층위를 혼동하면, 기저가 생략된 경우 [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)이 발생하고, `[T]` 주장에도 불구하고 산출물이 암묵적으로 `[I]`인 경우 [`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)가 발생합니다.

## 8. 상호 참조 {#8-cross-references}

- [감사 프로토콜](./audit-protocol.md) — 두 뷰를 모두 생성하는 게이트 실행기.
- [ATS-V-2 질의 계약](./ats-v2-direction.md#what-ships-today) — 기계 판독 가능한 `verum arch query --at <FILE> --json` 계약.
- [안티패턴 개요](./anti-patterns/overview.md) — 진단이 이중으로 렌더링되는 46개 패턴 카탈로그.
- [자기 적용](./self-application.md) — 역시 이중으로 렌더링되는 ATS-V의 자기 증명(self-attestation).
- [CVE 개요 — 인지적 기저 공개](./cve/overview.md#substrate-disclosure) — CVE-영역의 경계를 정하는 명세 프리미티브.
