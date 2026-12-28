---
sidebar_position: 9
title: "증명 내보내기"
description: "verum export에서 지원하는 내보내기 형식, 외부 증명 대상 거부, 출력 경로, 출처 사이드카 및 허용 요구사항."
locale: "ko"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/ko/docs/verification/proof-export"
---

# 증명 내보내기 {#proof-export}

`verum export`(및 그 별칭 `verum export-proofs`)는 두 가지 활성화된 내보내기 대상—**버전 관리되는 타입 지정 IR**(`typed-ir`)과 **OWL 2 함수형 스타일 문법**(`owl2-fs`)—을 제공하는 반면, 외부 증명 대상(`lean`, `coq`, `dedukti`, `agda`, `metamath`)은 출력 파일을 탐색하거나 생성하기 전에 fail-closed 방식으로 **거부**합니다.

:::warning{title="외부 증명 대상은 파일 I/O 전에 거부됩니다"}
프로젝트 내보내기 기능은 아직 정확한 타입 지정 소스 명제를 외부 증명 보조기 렌더러까지 보존하지 못합니다. `axiom name : Prop`, `sorry`, `Admitted`, `postulate`, 또는 `$= ? $.`를 출력하는 것은 소스 명제를 입증하지 못하며, 소스 인용이나 출처 사이드카(provenance sidecar) 역시 누락된 변환을 복구할 수 없습니다. `lean`, `coq`, `dedukti`, `agda`, 또는 `metamath`를 요청하면 종료 코드 `106`(`FeatureNotImplemented`)으로 종료하며 사용자가 선택한 기존 출력을 건드리지 않고 그대로 둡니다.
:::

## 빠른 시작 {#quick-start}

`verum export --to typed-ir`(또는 별칭 `verum export-proofs`)로 타입 지정 증명 IR을 내보내기 전에 깔끔한 산술 정리를 로컬에서 검증하십시오:

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## 명령 개요 {#command-synopsis}

`verum export`와 `verum export-proofs`는 모두 `crates/verum_cli/src/commands/export.rs`의 동일한 구현을 통해 실행됩니다:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| 플래그 / 인자 | 필수 여부 | 동작 |
|---|---|---|
| `--to <FORMAT>` | 예 | 대상 형식을 선택합니다(아래 대상 표 참고). |
| `[FILE]` | `typed-ir`에만 해당 | 타입 검사 및 내보내기를 수행할 단일 `.vr` 소스 파일. `Verum.toml`이 있는 프로젝트 루트를 순회하는 `owl2-fs`에서는 사용되지 않습니다. |
| `-o`, `--output <PATH>` | 아니오 | 대상 파일 경로. 기본값은 `typed-ir`의 경우 `<source>.vtir`, `owl2-fs`의 경우 `certificates/owl2-fs/export.ofn`입니다. 상위 디렉토리는 자동으로 생성됩니다. |
| `--with-provenance` | 아니오 | `owl2-fs`의 경우 `<output>.provenance.json`에 귀속 사이드카(attribution sidecar)를 작성합니다. `typed-ir`에서는 무시됩니다. 거부된 외부 증명 대상을 활성화하지 않으며 어떠한 증명 권한도 지니지 않습니다. |

## 대상 형식 {#target-formats}

| 대상 (`--to`) | 허용 별칭 | 확장자 | 상태 | 기본 출력 경로 | 종료 동작 |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | 활성화 | `<source>.vtir` | 검사된 내보내기 성공 시 `0`; 타입 검사 실패 또는 `<FILE>` 누락 시 0이 아닌 값 |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | 활성화 | `certificates/owl2-fs/export.ofn` | 내보내기 성공 시 `0`; 매니페스트를 찾지 못하거나 파일 I/O 실패 시 0이 아닌 값 |
| `lean` | `lean4` | `.lean` | 거부 | 작성되지 않음 | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | 거부 | 작성되지 않음 | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | 거부 | 작성되지 않음 | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | 거부 | 작성되지 않음 | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | 거부 | 작성되지 않음 | `106` (`FeatureNotImplemented`) |

인식되지 않는 형식 이름(예: `isabelle`)은 인자 파싱 단계에서 잘못된 인자 진단과 함께 종료 코드 `1`로 거부됩니다.

## 타입 지정 IR 내보내기 (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir`은 프론트엔드 타입 검사 후 바이트코드 또는 네이티브 로어링 전에 단일 검증된 Verum 모듈(`verum_compiler::typed_export`, 스키마 `verum-typed-ir` 버전 `2.0.0`)의 정규적이고 버전 관리되며 자기 서술적인(self-describing) JSON 직렬화를 방출합니다.

```bash
# 기본 출력: src/main.vtir
verum export --to typed-ir src/main.vr

# 명시적 출력 경로
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### 계약 및 정규 바이트 {#contract-and-canonical-bytes}

1. **내보내기 전 검사(Checked-before-export).** 프론트엔드는 아티팩트를 생성하기 전에 전체 파싱, 등록 및 타입 추론(`check_only`)을 실행합니다. 타입 에러가 하나라도 있는 파일은 거부되며 `.vtir` 파일이 작성되지 않습니다.
2. **명시적 스키마 경계.** 와이어 타입은 내부 AST 구조에서 직접 직렬화되지 않고 명시적으로 변환됩니다.
3. **바이트 결정성.** 맵은 정렬된 키를 사용하고, 선언은 이름순으로 정렬되며, 중첩 항목은 소스 순서를 보존하고, 출력은 끝에 개행이 포함된 보기 좋게 포맷된 JSON입니다. 타임스탬프, 절대 파일시스템 경로 또는 환경 값은 파일에 포함되지 않습니다.
4. **무손실 폴백을 갖춘 구조화된 표현식.** 계약(`requires`, `ensures`, `decreases`), 어트리뷰트 및 본문은 지원되는 범위에서 구조적으로 방출되며, 지원되지 않는 형식에 대해서는 정규 프리티 프린터로 렌더링된 명시적 `Opaque { source }` 노드로 폴백합니다.
5. **어트리뷰트 원문 보존.** 외부 백엔드가 이를 키로 활용할 수 있도록 어트리뷰트는 이름과 소스 렌더링 인자와 함께 보존됩니다.

대표적인 최상위 봉투(envelope):

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## OWL 2 온톨로지 내보내기 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs`는 현재 프로젝트 매니페스트 디렉토리 아래의 모든 `.vr` 파일을 순회하며(숨김 디렉토리, `target/`, `node_modules/` 제외), `verum audit --owl2-classify`와 공유하는 정규 `Owl2Graph`를 구축한 다음, 결정론적인 CI diff를 위해 정렬된 W3C OWL 2 함수형 스타일 문법 `.ofn` 문서를 작성합니다.

```bash
# 기본 출력: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# 사용자 지정 출력 경로 및 출처 사이드카 (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

정확한 어트리뷰트-공리 매핑, 기본 IRI 규칙 및 `verum import --from owl2-fs`와의 왕복 워크플로에 대해서는 [OWL 2 통합](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)을 참고하십시오.

### 출처 사이드카 (`--with-provenance`) {#provenance-sidecar-with-provenance}

`--to owl2-fs`와 함께 `--with-provenance`가 전달되면 Verum은 `.ofn` 파일 옆에 `<output>.provenance.json`을 작성합니다. 각 항목은 프로젝트 순회 중 발견된 선언 귀속 정보를 기록합니다:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

보조 파일에는 검색된 소스 파일의 최상위 수준에 선언된 공리, 정리, 보조정리, 따름정리가 포함됩니다. `--with-provenance`를 사용하면 파일 순회 또는 구문 분석 중에 오류가 발생하거나, 이들 선언 중 하나에 있는 `@framework` 표식의 형식이 잘못되었거나, 소스 범위가 모호한 경우 두 출력 파일 중 어느 것도 쓰기 전에 내보내기가 중단됩니다.

| 사이드카 필드 | 의미 |
|---|---|
| `schema_version` | 선언 하나라도 `@framework` 표시가 여러 개 있으면 파일 전체에 버전 `2`를 사용합니다. 그 외에는 버전 `1`을 사용합니다. |
| `target_format` | 정규 대상 문자열 (`"owl2-fs"`). |
| `declaration_count` | 수집된 `axiom`, `theorem`, `lemma`, `corollary` 선언의 개수. |
| `declarations[].name`, `kind`, `source_file` | 선언된 식별자, 키워드 종류 및 매니페스트 기준 상대 경로. |
| `declarations[].framework_name`, `framework_citation` | 표시가 하나일 때 두 필드에 해당 정보를 기록합니다. 표시가 없거나 여러 개이면 두 필드 모두 `null`입니다. |
| `declarations[].frameworks` | 버전 `2`에서만 제공됩니다. 각 선언에 `{name, citation}` 쌍을 소스 코드 순서대로 나열하며 중복 항목과 알 수 없는 이름도 유지합니다. 표시가 없으면 목록은 `[]`입니다. |
| `declarations[].discharge_strategy` | 항상 `"statement_only"` — 로어링된 증명 항이 없는 귀속 메타데이터임을 나타냅니다. |
| `declarations[].obligation_hash`, `proof_term` | 예약 필드 (`null`); 출처 정보는 증명을 인증하거나 리플레이하지 않습니다. |

## 외부 증명 대상 거부 {#refusal-of-foreign-proof-targets}

`lean`, `coq`, `dedukti`, `agda` 또는 `metamath`로 `verum export` 또는 `verum export-proofs`를 호출하면 프로젝트 파일을 스캔하거나 파일시스템을 수정하기 전에 즉시 실패합니다:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

명령을 반복 실행해도 기존 아티팩트를 덮어쓰지 않으며, 허용(admitted) 스캐폴드로 대체하지도 않습니다. 다른 곳에 저장된 과거의 스캐폴드는 증명 인증서가 아닌 미검증 마이그레이션 입력으로 남습니다.

## 구별되는 아티팩트 {#distinct-artifacts}

| 아티팩트 | 의미 |
|---|---|
| `verum-native/1` 판단(judgment) | 이식 가능한 검사기로 리플레이되는 정확한 네이티브 명제 및 인증서 |
| `verum-native-funext/1` 판단 | 명시적으로 선택된 의존 함수 외연성 하에서의 네이티브 리플레이 |
| `verum-source-pi-id/1` 캐리어 | 명시적 논리 프로필 하에서 정교화(elaborate)된 실제 소스 및 선택된 선언 |
| `verum-source-finite/1` 캐리어 | 전체 입력 네이티브 판단으로 정교화된 실제 유한 함수 본문 및 계약 |
| `.vproof` | 자체 입력 계약 하에서 `verum check-proof`가 수락하는 최소 닫힌 인증서 |
| `SmtCertificate` | 불투명한 추적 바이트와 의무 해시를 담고 있는 비신뢰 솔버 봉투; `replay_smt_cert`에 의해 `UnsupportedSmtCertificate`로 거부됨 |
| 타입 지정 IR (`.vtir`) | 정규 검사된 프로그램 표현(`verum-typed-ir` v`2.0.0`), 외부 정리 증명이 아님 |
| OWL 2 출력 (`.ofn`) | `@owl2_*` 어트리뷰트로부터 방출된 온톨로지 표현, 소스 계약의 증명이 아님 |
| 출처 사이드카 (`.provenance.json`) | 소스 및 `@framework(...)` 귀속 메타데이터, 정리 인증서가 아님 |

## 유지되는 외부 렌더러 vs 활성화된 허용 경로 {#retained-foreign-renderers-vs-enabled-admission-paths}

코드베이스에 남아 있는 내부 외부 렌더러는 렌더링 회귀 제어 테스트에서 실행되는 구현 컴포넌트일 뿐, 활성화된 프로젝트 증명 허용 경로가 아닙니다. 지원되는 적용(application)은 모든 명시적 인자를 보존하며, 렌더러는 최종 결론만 증명하기 위해 중간 단계를 누락하는 대신 충실하게 변환할 수 없는 중간 명제, 스코프 바인딩 또는 제네릭 인스턴스화를 거부합니다.

포맷팅 검사만으로는 대상 검사기(target-checker)의 수락 여부를 입증하지 못합니다. 표적화된 독립 Lean 제어 테스트는 실제 렌더링된 적용을 검사하고 인자가 변경된 동일한 적용을 거부하지만, 일반적인 변환 건전성(soundness)을 주장하지는 않습니다.

소스 및 네이티브 증명 검사를 위해서는 [지식 시스템 프로필](./knowledge-systems.md) 또는 명시적인 [유한 소스 함수 프로필](../tooling/native-proof-replay.md#finite-source-function-contracts)을 사용하십시오.

## 증명 대상을 활성화하기 위한 조건 {#conditions-for-enabling-a-proof-target}

외부 증명 대상을 프로젝트 인증서 내보내기 도구로 활성화하려면 다음 조건을 모두 충족해야 합니다:

1. **완전한 명제 보존.** 바인더, 우주 계층(universe level), 의존 타입, 전제, 정의 및 허용된 공리는 명제를 단순한 `Prop` 플레이스홀더로 축소하지 않고 충실하게 변환되어야 합니다.
2. **거주된(inhabited) 증명 항.** 증명 항은 변환된 명제에 거주해야 합니다. 명제 진술 자체는 자기 자신의 증명이 아닙니다.
3. **대상 검사기 리플레이.** 대상 검사기는 선언되지 않은 가정이나 허용된 구멍(hole) 없이 방출된 항을 리플레이해야 합니다.
4. **보존된 출처 및 결과.** 소스 식별자, 대상 식별자 및 검사기 결과는 인증서와 함께 기록되어야 합니다.

증명 보존은 기초(foundation)의 보존성(conservativity), 충실성(faithfulness) 또는 동치성(equivalence)보다 약한 성질입니다. 더 강한 메타이론적 성질 각각에는 고유한 증명이 필요하며, 프레임워크 레이블만으로는 그중 어느 것도 입증할 수 없습니다.

## 구현 및 관련 문서 {#implementation-and-related-documentation}

- 프로젝트 내보내기 허용 게이트:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- 타입 지정 IR 직렬화기:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- 독립 소스 정교화기:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI 검증 워크플로](./cli-workflow.md): 종료 코드(`101`, `105`, `106`) 및 명령 계약.
- [지식 시스템 프로필](./knowledge-systems.md): 재현 가능한 네이티브 및 소스 연결 리플레이.
- [OWL 2 통합](./owl2.md): 함수형 스타일 문법 내보내기 및 가져오기 워크플로.
