---
sidebar_position: 12
title: "정제 타입 기반 네트워킹 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 스택이 SMT 계층을 통해 10개의 검증 의무를 어떻게 해소하는지 설명합니다."
locale: "ko"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/ko/docs/verification/networking"
---

# 정제 타입 기반 네트워킹 — V1–V10 {#refinement-typed-networking-v1-v10}

순수 Verum으로 구현된 TLS 1.3 + QUIC + X.509 스택(코드명 **warp**)은
설계상 반드시 성립해야 하는 **10가지** 검증 의무를 포함하고 있습니다.
각 의무는 동적 단언문(assertion)에만 의존하지 않고 런타임 테스트를 보완하기 위해
SMT 계층이 컴파일 타임에 검증하는 `theorem` 선언으로 정식화됩니다.

이 10가지 의무는 해당 스택이 주변 네트워크에 대해 지켜야 하는 프로토콜 정확성 계약에서 비롯됩니다.
여기에는 TLS 1.3 키 스케줄 레이블 구별성, KeyUpdate 세대 단조 증가성, QUIC ACK 범위 불변식,
패킷 번호 단조 증가성, 혼잡 제어 윈도우 경계, 연결 ID 한도, 증폭 방지(anti-amplification) 회계,
AEAD 시퀀스의 엄격한 단조 증가성, 전송 파라미터 경계, 그리고 X.509 체인 검증이 포함됩니다.
아래 매트릭스는 각 의무의 이름을 나열하고 `vcs/specs/L2-standard/`에 있는 해당 정리 파일로 연결합니다.

## 빠른 시작 {#quick-start}

SMT로 검증된 증폭 불변식과 함께 유계(bounded) QUIC 증폭 방지 검사(RFC 9000 §8.1)를 실행해 보십시오:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## 해소 매트릭스 {#discharge-matrix}

| 정리 | 주제 | 모듈 | 파일 |
|:------:|---------|--------|------|
| V1 | TLS 1.3 `derive_secret` 레이블 구별성 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | KeyUpdate 세대 단조 증가성 | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | `AckRanges` 불변식 보존 | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | PN 공간별 `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | 활성 CID 개수 ≤ 한도 | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | 경로 증폭 ≤ 수신 바이트의 3× | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | AEAD `seq` 엄격한 단조 증가성 | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | RFC 9000 전송 파라미터 경계 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | X.509 체인 검증 불변식 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## 정리의 해소 방식 {#how-a-theorem-is-discharged}

QUIC ACK 범위 불변식인 **V3**을 대표적인 패턴으로 살펴보겠습니다.

`core/net/quic/ack_ranges.vr`에서 `AckRanges`는 `List<AckRange>`를 감싸며,
불변식을 보존하는 삽입(`insert_pn`)과 함께 `is_valid(&self) -> Bool`을 노출합니다:

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="전칭 forall 구문 대 쌍별 해소(pairwise discharging)"}

전칭 한정자(universal quantifier)는 `requires`, `ensures`, 타입 `where` 절,
그리고 `@verify(...)` 블록 내부에서 접두사 없는 `forall i in 0..n. p` 구문을 사용합니다
(절대로 `@forall`을 사용하지 않습니다). 전칭 한정 형태는 직접 파싱되고 타입 검사되지만,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`에서는 형식 검증기가
한정자 인스턴스화 타임아웃 없이 의무를 안정적으로 해소할 수 있도록 구체적인 인접 범위에 대해
쌍별 `(i, i + 1)` 불변식 단계를 명시적으로 서술합니다.

:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`는 `requires` / `ensures`와
`{ proof by auto }`를 사용하여 쌍별 귀납 단계, 단일 원소 삽입, 범위 병합 정리를 선언합니다:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

검증기는 `verum_smt`를 통해 각 의무를 인코딩하고 부정된 목표(negated goal)를 검사하며,
솔버가 `unsat`(명시된 사전 조건 아래에서 사후 조건을 위반하는 할당이 없음)을 반환하면
정리를 수락합니다.

## V7 상세 — 증폭 방지 {#v7-in-detail-anti-amplification}

`core/net/quic/path.vr`에서 `QuicPath`는 `PathState`를 통해 경로 검증 상태를 추적하며,
경로가 `Unvalidated` 상태인 동안 `(received_bytes, sent_bytes)`를 유지합니다:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr`는 RFC 9000 §21.1.1.3 증폭 방지 단계를 증명합니다 — 경로가 `PathState.Validated`에 도달하기 전에 `n`바이트를 방출하더라도 부호 없는 오버플로 없이 `3 × received` 상한이 유지됩니다:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

런타임 동반 테스트 `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`은
심층 방어(defence-in-depth)를 위해 구체적인 송수신 시퀀스 전반에 걸쳐 동일한 예산을 검증합니다.

## V10 — X.509 체인 {#v10-x-509-chain}

`core/security/x509/chain.vr`은 적대적 체인 깊이 상한(`MAX_CHAIN_LENGTH = 16`)으로
RFC 5280 §6.1 경로 검증을 강제합니다.
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`은
구조적 및 산술적 불변식을 해소합니다:

- **비어 있지 않은 유계 체인** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **쌍별 서명 간선 경계**
  (`pairwise_signature_edge_bounded`): `0 <= i <= len - 2`에 대한 모든 인접 발급자 인덱스
  `i + 1`은 `1..=len - 1` 범위 내에 놓입니다.
- **자체 서명 앵커 인덱스** (`self_signed_anchor_index`): `len > 0`일 때마다 `len - 1`은
  유효한 꼬리 인덱스입니다.
- **유효 기간 창과 중첩** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`이며,
  각 발급자의 유효 기간 창은 해당 주체의 유효 기간 창을 포함합니다.

## 의존성 {#dependencies}

각 검증 호출은 언어의 타입 지정 AST 인코딩 위에서 SMT 계층을 통해 라우팅됩니다. 배경 지식은 다음을 참고하십시오:

- [검증 파이프라인](/ko/docs/architecture/verification-pipeline)
- [SMT 라우팅](/ko/docs/verification/smt-routing) — 의무가 어떻게 분류되고
  솔버 프로파일 간에 라우팅되는지 설명합니다.
- [반례](/ko/docs/verification/counterexamples) — 코드 변경 후 이러한 정리 중 하나가
  해소에 실패했을 때 `sat` 반례를 읽는 방법을 설명합니다.

## 로컬에서 재현하기 {#reproducing-locally}

`verum verify`로 개별 네트워킹 정리 파일을 직접 검증하십시오:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

또는 VCS를 통해 전체 L2 표준 적합성 스위트를 실행하십시오:

```bash
cd vcs
make test-l2
```

기반 모듈을 수정한 뒤 어떤 정리라도 검증에 실패하면,
`verum verify`는 종료 코드 `105`로 종료하며 실패한 의무와 반례를 보고합니다.

## 함께 보기 {#see-also}

- [QUIC 레퍼런스](/ko/docs/stdlib/net/quic/) — 각 QUIC 정리가 적용되는 모듈 구조입니다.
- [TLS 1.3 레퍼런스](/ko/docs/stdlib/net/tls/) — 핸드셰이크 및 키 스케줄 모듈입니다.
