---
sidebar_position: 20
title: SMT 인증서 검사
description: "Verum 문서: SMT 인증서 검사 — 형식, 구조적 리플레이 파이프라인, 백엔드, JSON 스키마 및 권한 경계."
locale: "ko"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/ko/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT 인증서 검사 {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay`는 SMT 인증서 봉투(`SmtCertificate`)를 검사하고, Verum의 내장
구조적 검사기(`kernel_only`)를 실행하며, 인식된 검증기 슬롯 전반에 걸쳐 백엔드별
리플레이 판정을 수집합니다.

`kernel_only` 어댑터는 콘텐츠 무결성(BLAKE3 `body_hash`), SMT-LIB 이론 포함
여부, 형식별 단계 분해, 그리고 정규 규칙 레지스트리 내 규칙 이름 포함 여부를
검사합니다. 이 어댑터는 전제로부터 결론으로 이어지는 각 추론 단계의 논리적
타당성을 검증하지는 **않습니다**. 따라서 성공 결과도 `Accepted`가 아니라
`StructuralOnly`입니다.

인증서에 거짓인 결론과 새로 계산되어 완벽히 일치하는 BLAKE3 해시가 함께 들어
있을 수도 있습니다. 마찬가지로 `refl`과 같은 규칙 이름을 인식한다고 해서 해당
단계 결론의 두 항이 실제로 같다는 것이 입증되지는 않습니다. 무결성과 규칙 이름
포함 여부 검사는 손상되거나 잘못된 형식의 솔버 출력을 포착하는 데 유용한 진단
도구이지만, 어느 쪽도 SMT 솔버를 신뢰 컴퓨팅 기반(TCB)에서 제거하지는 못합니다.

Verum의 신뢰할 수 있는 네이티브 체커로 정확한 명제를 검사하는 네이티브 증명 항의
경우에는 [네이티브 증명 리플레이](./native-proof-replay.md)를 사용하십시오.

## 빠른 시작 {#quick-start}

외부 리플레이 백엔드를 호출하기 전에 `verum cert-replay`가 반환하는 `StructuralOnly` 대 `Rejected` 봉투 판정을 모델링해 보십시오:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### 입력 모드(`--cert` 대 인라인 플래그) {#input-modes-cert-vs-inline-flags}

`replay`와 `cross-check`는 모두 상호 배타적인 두 가지 방식 중 하나로 인증서를
입력받습니다:

- **파일 입력 (`--cert <FILE>`)**: 디스크에서 JSON 직렬화된 `SmtCertificate`를
  읽어 저장된 `body_hash`를 `body`의 BLAKE3 다이제스트와 대조합니다. 영속화된
  인증서 및 변조 탐지에 권장됩니다.
- **인라인 입력 (`--format`, `--theory`, `--conclusion`, `--body`)**:
  메모리에서 `SmtCertificate`를 구성하고 `--body`로부터 `body_hash`를 자동으로
  계산합니다. `--format`, `--theory`, `--conclusion`, `--body` 네 가지를 모두
  비어 있지 않은 값으로 제공해야 합니다.

`--cert`가 전달되면 인라인 플래그는 무시됩니다.

### 공통 옵션 {#common-options}

| 플래그 | 기본값 | 의미 |
| --- | --- | --- |
| `--backend <BACKEND>` | *(`replay`에서는 필수, `cross-check`에서는 선택 사항이며 반복 지정 가능)* | 호출할 백엔드 슬롯. `cross-check`에서 `--backend`를 생략하면 항상 실행되는 `kernel_only` 기준선과 함께 모든 외부 백엔드 슬롯을 실행합니다. |
| `--cert <FILE>` | — | JSON `SmtCertificate` 파일 경로(예: `proof.cert.json`). |
| `--format <FMT>` | `""` | 인라인 인증서 형식 태그(`--cert` 생략 시 필수). |
| `--theory <TH>` | `""` | 인라인 SMT-LIB 이론 이름(`--cert` 생략 시 필수). |
| `--conclusion <C>` | `""` | 정리 형태의 인라인 결론 문자열(`--cert` 생략 시 필수). |
| `--body <BODY>` | `""` | 인라인 원시 인증서 본문 텍스트(`--cert` 생략 시 필수). |
| `--require-consensus` | `false` | `cross-check`에서 `ToolMissing`이 아닌 모든 백엔드가 `Accepted`를 반환했는지 추가로 검증합니다. |
| `--output <FMT>` | `plain` | 보고서 형식: `plain`, `json`, 또는 `markdown`. |

## 인증서 JSON 스키마(`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

`--cert`에 전달된 파일은 `verum_verification::cert_replay::SmtCertificate`로 직접
역직렬화됩니다:

| 필드 | 타입 | 필수 여부 | 설명 |
| --- | --- | --- | --- |
| `format` | string | 예 | 정규 `snake_case` 형식 식별자(`verum cert-replay formats` 참조). |
| `theory` | string | 예 | 선언된 SMT-LIB 이론 태그(20개 항목의 `KNOWN_THEORIES` 허용 목록으로 검증됨). |
| `conclusion` | string | 예 | 인증서가 주장하는 정리 형태의 결론(비어 있지 않아야 함). |
| `body` | string | 예 | 형식별 원시 증명 트레이스 페이로드(비어 있지 않아야 함). |
| `body_hash` | string | 예 | `body`의 소문자 64자리 16진수 BLAKE3 다이제스트. 방출 후 변조를 탐지하기 위해 `kernel_only`가 검사합니다. |
| `source_solver` | string \| `null` | 아니오 | 원본 검증기 빌드를 식별하는 선택적 자유 형식 출처 문자열. |

백엔드 비의존적인 `verum_canonical` 형식을 사용하는 `proof.cert.json` 예제:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## 지원되는 인증서 형식(`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats`는 구조적 분해기(structural decomposer)가 인식하는
**6개**의 인증서 형식 — 백엔드 중립 또는 솔버 간 공통 트레이스 형식 4가지와
주/보조 SMT 백엔드용 네이티브 증명 형식 2가지 — 을 열거합니다.

| 형식 / 별칭 | `decompose_cert`가 파싱하는 트레이스 구문 | 주석 구문 |
| --- | --- | --- |
| `verum_canonical` (별칭: `canonical`, `verum`) | 줄 기반: `step <id> <rule> [<premise>...] : <conclusion>` | 줄 끝까지 `;` |
| `alethe` | 괄호 형식: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | 줄 끝까지 `;` |
| `lfsc_pattern` (별칭: `lfsc`) | 리스트 헤드 아톰이 정규 규칙 레지스트리에서 해석되는 중첩 S-표현식 | 줄 끝까지 `;` |
| `open_smt` (별칭: `opensmt`, `opensmt2`) | 줄 기반: `<id> := <rule> [<premise>...] : <conclusion>` | 줄 끝까지 `;` |
| `mathsat` (별칭: `mathsat5`) | 줄 기반: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | 줄 끝까지 `#` |
| 주 솔버 네이티브 증명 형식 | 깊이 우선 순회되는 중첩 S-표현식 트리 `(rule_name <subproof>* <conclusion>)` | 줄 끝까지 `;` |

현재 도구 체인 빌드에 등록된 정확한 6개의 형식 식별자를 확인하려면
`verum cert-replay formats --output json`을 실행하십시오:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

형식이 목록에 나열되어 있다는 것은 구조적 분해기가 해당 단계 구문을 파싱하고
규칙 이름을 검사할 수 있음을 의미할 뿐, 의미론적 추론 리플레이를 뜻하지는 **않습니다**.

## 인식되는 리플레이 백엔드(`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends`는 인식되는 **6개**의 백엔드 슬롯을 열거합니다:

- **`kernel_only`** (별칭: `kernel`, `is_intrinsic: true`): Verum의 내장 구조적
  검사 기준선입니다. `replay`와 `cross-check` 모두에서 항상 가장 먼저 실행됩니다.
  `StructuralOnly` 또는 `Rejected`를 반환하며(절대 `Accepted`를 반환하지 않음) 동작합니다.
- **외부 어댑터 슬롯** (`is_intrinsic: false`): `verit`, `open_smt`
  (별칭: `opensmt`, `opensmt2`), `mathsat` (별칭: `mathsat5`), 그리고
  `verum cert-replay backends`가 출력하는 주/보조 SMT 솔버 슬롯입니다.

:::warning{title="외부 추론 리플레이 어댑터는 구현되어 있지 않습니다"}
외부 백엔드를 선택하면 `certificate inference replay adapter for <backend> is not implemented`라는
메시지와 함께 `ReplayVerdict::Error`가 반환됩니다. `PATH`에 솔버 실행 파일을
설치하더라도 어댑터가 구현되는 것은 **아닙니다**. 테스트 대역(`MockReplayEngine`)은
크레이트 단위 테스트에만 존재하며 CLI를 통해 선택할 수 없습니다.
:::

`verum cert-replay backends --output json`의 출력 형태 예시:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## 구조적 검사 단계 및 `Rejected` 진단 {#structural-inspection-stages-and-rejected-diagnostics}

모든 `replay`와 `cross-check` 실행은 먼저 `KernelOnlyReplayEngine`을 통해 여섯 개의
순차적 검사를 수행합니다. 어느 하나라도 실패하면 단계별 `reason`과 함께
`ReplayVerdict::Rejected`를 반환합니다:

| 단계 | 수행되는 검사 | 거부 `reason` |
| --- | --- | --- |
| 1. 본문 존재 여부 | `body`가 비어 있지 않음 | `empty body` |
| 2. 결론 존재 여부 | `conclusion`이 비어 있지 않음 | `empty conclusion` |
| 3. 이론 허용 목록 | `theory`가 `KNOWN_THEORIES` (20개 SMT-LIB 논리: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`)에 포함됨 | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 무결성 | 다시 계산한 `body`의 BLAKE3 16진수 다이제스트가 `body_hash`와 일치함 | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. 단계 분해 | `decompose_cert`가 `format`에 맞춰 `body`를 하나 이상의 `InferenceStep` 레코드로 파싱함 | `cert body malformed (line N): <detail>` 또는 `cert body decomposed to zero steps` |
| 6. 규칙 이름 레지스트리 | 모든 단계의 `rule`이 `KERNEL_RULE_REGISTRY` (명제/분해, De Morgan/ITE/XOR, 등식, 전건긍정/가정, 양화사/바인더, 선형/비선형 산술, 배열, 재작성, 정의 및 닫힘 마커)의 항목에 매핑됨 | `rules not in canonical kernel-rule registry: <sorted list>` |

여섯 가지 검사를 모두 통과하면 `kernel_only`는 다음 `detail`과 함께
`StructuralOnly`를 방출합니다:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## 실제 실행 예제 {#worked-examples}

### 인라인 구조적 검사(일반 텍스트) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

구조적 검사만으로는 증명 권한을 확립할 수 없으므로, 이 명령은 전체 보고서를
출력하고 0이 아닌 종료 코드로 종료합니다.

### JSON 보고서(`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown 보고서(`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### 거부된 인증서(미등록 규칙) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### 교차 검사 보고서(`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## 결과 권한 및 종료 상태 {#result-authority-and-exit-status}

| 결과 | 의미 | 증명 권한을 확립하는가? |
| --- | --- | --- |
| `StructuralOnly` | 무결성, 이론, 구문 및 규칙 이름은 검사했으나, 논리적 추론 타당성은 검증하지 않음. | 아니오 |
| `Accepted` | 선택한 어댑터가 증명 단계를 재검사하고 인증서를 수락함(명시적 신뢰 경계를 갖춘 구현된 추론 리플레이 어댑터 필요). | 어댑터에 따라 다름 |
| `Rejected` | 검사 또는 리플레이가 산출물을 거부함. 실패 단계는 `reason`을 확인하십시오. | 아니오 |
| `ToolMissing` | 요청된 외부 리플레이 실행 파일을 `PATH`에서 찾을 수 없음. | 아니오 |
| `Error` | 리플레이 어댑터가 미구현되었거나 내부/전송 오류로 실패함. | 아니오 |

### 종료 코드 규약 {#exit-code-contract}

- `verum cert-replay formats`와 `verum cert-replay backends`는 `--output`이
  유효하면 `0`으로 종료합니다.
- `verum cert-replay replay`와 `verum cert-replay cross-check`는 상태를
  반환하기 전에 항상 보고서(`plain`, `json`, 또는 `markdown`)를 출력합니다.
  `kernel_only`가 `StructuralOnly`를 반환한 경우, 외부 백엔드가 `Error`나
  `ToolMissing`을 반환한 경우, 또는 `--require-consensus` 없이 `cross-check`를
  실행한 경우를 포함하여 증명 권한이 부재할 때는 언제나 **0이 아닌 코드**로
  종료합니다. `--require-consensus`를 제거하더라도 구조적 검사나 누락된
  어댑터가 통과 종료 코드로 바뀌지는 않습니다.

네이티브 정리 인증에는 적격(well-formed) 명제, 해당 명제에 대해 검증된 증명 항,
명시적 가정, 그리고 소스로부터의 충실한 정교화(elaboration)가 필요합니다.
교차 형식 인증에는 추가로 명제 보존 번역과 대상 시스템에 의한 검사가 요구됩니다.
인증서 파일 이름이나 구조적 검사 통과만으로는 이러한 의무를 충족할 수 없습니다.

## 검증 규약 {#validation-contract}

| 규칙 | 오류 |
| --- | --- |
| `--output`이 `plain` / `json` / `markdown`이 아님 | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| 알 수 없는 `--format` | 인식되는 형식 이름과 별칭을 나열하는 잘못된 인자 오류 |
| 알 수 없는 `--backend` | 인식되는 백엔드 이름을 나열하는 잘못된 인자 오류 |
| 인라인 `--theory`, `--conclusion`, 또는 `--body`가 비어 있음 | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` 파일을 읽을 수 없거나 유효하지 않은 JSON | I/O 실패 또는 `cert file <path> must be valid SmtCertificate JSON: ...` |

## 참고 항목 {#see-also}

- **[네이티브 증명 리플레이](./native-proof-replay.md)** — 커널 검사 기반
  네이티브 판정(`verum-native/1`) 및 소스 증명 전달자.
- **[검증 → 증명 내보내기](../verification/proof-export.md)** — 산출물 구분 표와
  현재 내보내기 경계.
- **[검증 → 신뢰 커널](../verification/trusted-kernel.md)** — 이식 가능한
  네이티브 `proof_checker` 및 신뢰 컴퓨팅 기반.
- **[CLI 레퍼런스](./cli.md#smt-certificate-replay)** — 최상위 CLI 요약.
