---
sidebar_position: 17
title: LLM 전술 프로토콜
description: "Verum 문서: LLM 전술 프로토콜."
locale: "ko"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/ko/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF 스타일 Fail-Closed LLM 증명 제안기 {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum은 LLM 지원이 *구조적으로(by construction)* 건전성을 보장하는 최초의
증명 보조기입니다. LLM은 모든 목표(goal)에 대해 전술(tactic) 시퀀스를 제안할 수
있지만, 해당 제안은 확정(commit)되기 전에 **항상 커널에 의해 재검사**됩니다.
커널이 어느 한 단계라도 거부하면 제안은 폐기되고 감사 추적(audit trail)에
거부 사실이 기록됩니다.

LLM은 결코 커널을 우회할 수 없습니다. 이는 일반화된 LCF 원칙입니다. 즉,
누가 또는 무엇이 제안했는지와 무관하게 모든 항은 커널의 검사를 거칩니다.

## 빠른 시작 {#quick-start}

`verum llm-tactic`을 통해 증명 트랜스크립트를 제안하고, 감사하며, 재현할 수 있는 검증된 산술 목표입니다:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## 사고 모델 {#mental-model}

이 프로토콜은 네 가지 요소로 구성됩니다:

1. **목표 요약(Goal summary)** — 현재 초점이 맞춰진 증명 상태의 타입화된 투영
   (정리 이름 + 명제 + 가설 + 스코프 내 보조정리 + 최근 전술 이력 + 스코프 내
   프레임워크 공리).
2. **LLM 어댑터** — 목표에 대한 전술 시퀀스를 제안합니다. 모델 ID, 프롬프트 해시,
   완성 결과 해시, 그리고 파싱된 전술 시퀀스를 반환합니다.
3. **커널 검사기(Kernel checker)** — 제안된 모든 단계를 목표에 대조하여 재검사합니다.
   Fail-closed 방식으로 동작하므로 검사기가 건전성을 *증명*할 수 없는 모든 단계는
   거부됩니다.
4. **감사 추적(Audit trail)** — 모델 ID, 프롬프트 해시, 완성 결과 해시를 키로
   삼는 추가 전용(append-only) 이벤트 로그로, 로그만으로 모든 증명을 재현할 수
   있게 합니다.

`verum llm-tactic propose`는 이 프로토콜의 한 라운드를 종단 간(end-to-end)으로
조율합니다.

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

한 라운드를 실행합니다. 구성된 어댑터에 전술 시퀀스를 요청하고, 게이트를 통해
모든 단계를 재검사한 뒤 판정을 출력합니다. `--hint <TEXT>`를 전달하면 `echo`
어댑터(`--model`로 레이블이 지정되며 기본값은 `mock`)가 실행되고, `--hint`를
생략하면 기본 시퀀스(`intro`, `auto`)를 사용하는 `mock` 어댑터가 실행됩니다.

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

잘못된 제안의 경우:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(커널 거부는 0이 아닌 종료 코드를 반환하므로 CI가 이를 자동으로 포착합니다.)

### `audit-trail` {#audit-trail}

디스크에 기록된 모든 이벤트를 읽습니다:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

모든 이벤트는 **model_id + prompt_hash + completion_hash**를 포함하므로 증명을
재현할 수 있습니다. 동일한 프롬프트로 어댑터를 다시 실행하면 동일한 완성 결과가
생성되어야 하며, 커널은 이를 동일하게 재검사합니다.

### `models` {#models}

사용 가능한 어댑터를 나열합니다:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## 네 가지 이벤트 종류 {#the-four-event-kinds}

모든 프로토콜 라운드는 1~2개의 감사 이벤트를 생성합니다:

| 이벤트 | 발생 시점 |
|---|---|
| `LlmInvoked` | 어댑터에 질의하여 제안을 반환받았을 때(커널 결과와 무관). |
| `KernelAccepted` | 커널이 모든 단계를 성공적으로 재검사했을 때. |
| `KernelRejected` | 커널이 하나 이상의 단계를 거부했을 때(`failed_step_index` + `reason` 포함). |
| `ProtocolError` | 어댑터 자체에서 오류가 발생했을 때(전송 / 설정 / 거부). |

성공한 라운드는 `LlmInvoked` + `KernelAccepted`를 기록합니다. 거부된 라운드는
`LlmInvoked` + `KernelRejected`를 기록합니다. 어댑터 실패는 `ProtocolError`만
기록합니다.

## 검증 규약 — `verum llm-tactic propose` {#validation-contract}

| 규칙 | 오류 |
|---|---|
| `--theorem`이 비어 있음 | `--theorem must be non-empty` |
| `--goal`이 비어 있음 | `--goal must be non-empty` |
| `--format`이 `plain`/`json`이 아님 | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 형식 오류(`:::` 없음) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` 이름 또는 시그니처가 비어 있음 | `--lemma name + signature must be non-empty` |
| `--hyp` 형식 오류(`:` 없음) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` 이름 또는 타입이 비어 있음 | `--hyp name + type must be non-empty` |
| 커널이 제안을 거부함 | 0이 아닌 종료 코드, `kernel rejected the LLM proposal` |

## 영속화 {#persistence}

기본적으로 감사 추적은 한 번의 `propose` 호출 동안 메모리에만 유지됩니다.
이벤트를 디스크에 플러시하려면 `--persist`를 전달합니다:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

`--audit`을 지정하지 않으면 기본 경로는 프로젝트의 매니페스트 디렉터리를 기준으로
`target/.verum_cache/llm-proofs.jsonl`입니다.

## Fail-Closed 규약 {#the-fail-closed-contract}

이 프로토콜을 정의하는 불변 조건은 **커널 판정이 권위를 갖는다**는 것입니다.
LLM이 무엇을 제안하든, 감사 추적에 무엇이 기록되어 있든, 전술 시퀀스를 증명 본문에
확정하는 유일한 방법은 커널이 모든 단계를 수락하는 것뿐입니다.

즉, 다음을 의미합니다:

- 버그가 있는 LLM(존재하지 않는 전술을 환각으로 생성하는 경우)은 항상
  `KernelRejected` 이벤트를 생성합니다. 증명 본문은 변경되지 않습니다.
- 악의적인 어댑터(`False`를 증명하기 위해 `apply axiom_of_choice`를 주입하려는
  경우)는 `axiom_of_choice`가 이미 스코프 내의 정당한 프레임워크 인용으로
  등록되어 있지 않은 한 성공할 수 없으며, 등록된 경우에도 해당 신뢰에 대한
  책임은 사용자에게 있습니다.
- 네트워크 장애(클라우드 LLM 연결 불가)는 `ProtocolError` 이벤트를 생성합니다.
  증명 본문은 변경되지 않으며, 사용자는 재시도하거나 어댑터를 전환할 수 있습니다.

모든 실패 모드에서 **커널이 단일 진실 공급원(source of truth)**입니다.

### 검사 경계 {#checking-boundary}

CLI에서 `verum llm-tactic propose`는 `verum_verification::llm_tactic`의
`PatternKernelChecker`를 실행하여, 각 단계의 전술 헤드를 정규 전술 목록과 대조해
검증하고 모든 `apply NAME` 대상이 제공된 `--lemma` 목록에 존재하는지 확인합니다.
활성 `verum_kernel::AxiomRegistry`를 보유한 라이브러리 및 컴파일러 소비자는
`KernelInferChecker`를 사용하여 등록된 공리와 정의를 기준으로 커널이 증명한
`apply NAME` 해석을 강제할 수 있으며, 완전한 의미론적 증명 해소는 `verum verify`와
`verum elaborate-proof`를 통해 실행됩니다.

## 로컬 대 클라우드 {#local-vs-cloud}

CLI는 현재 두 가지 참조 어댑터(결정론적 테스트 실행용 `mock` 및 `--hint`로
전달한 수동 시퀀스용 `echo`)를 기본 제공합니다. 외부의 로컬 온디바이스 또는
원격 HTTP 어댑터도 동일한 `verum_verification::llm_tactic::LlmTacticAdapter`
Rust 인터페이스를 통해 통합되며, 동일한 `KernelGate` 재검사와 JSONL `AuditTrail`
기록(`model_id`, `prompt_hash`, `completion_hash`)을 거칩니다.

## CI 사용법 {#ci-usage}

회귀 테스트 코퍼스에 대해 감사 추적 이벤트 수를 고정해 두면 향후 제안 회귀가
즉시 드러납니다:

```bash
# `verum llm-tactic propose --persist`로 제안을 기록한 후:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

감사 추적은 **증명 이력 감사**의 기준선이기도 합니다. 검토자는
`verum llm-tactic audit-trail`을 실행하여 어느 모델이 어떤 단계를 제안했는지
정확히 확인할 수 있으므로, 코퍼스 내 LLM 지원 증명에 대해 정보에 기반한 신뢰
결정을 내릴 수 있습니다.

## 상호 참조 {#cross-references}

- **[전술 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 제안된 모든 전술이
  준수해야 하는 콤비네이터 인터페이스입니다.
- **[증명 초안 작성](/ko/docs/tooling/proof-drafting)** — 순위화된 제안을 제공하는
  비-LLM 경로로, 루프에 모델을 넣고 싶지 않은 IDE 호버 패널에 유용합니다.
- **[증명 복구](/ko/docs/tooling/proof-repair)** — 커널이 거부했을 때 복구
  엔진에 구조화된 순위별 수정 사항을 요청하는 방법을 설명합니다.
- **[검증 → 반례](/ko/docs/verification/counterexamples)** — 커널이 거부한 단계에서
  SMT가 SAT를 반환할 때 모델이 실패 세부 정보로 제공되는 방식을 다룹니다.
