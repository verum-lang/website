---
sidebar_position: 12
title: "정제 타입 기반 네트워킹 — V1–V10"
description: "warp TLS 1.3 + QUIC + X.509 스택이 SMT 계층을 통해 10개의 검증 의무를 어떻게 해소하는지 설명합니다."
locale: "ko"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/ko/docs/verification/networking"
---

# 정제 타입 기반 네트워킹 — V1–V10 {#refinement-typed-networking-v1-v10}

순수 Verum으로 구현된 TLS 1.3 + QUIC + X.509 스택(코드명 **warp**)은
설계상 반드시 성립해야 하는 **10가지** 검증 의무를 포함하고 있습니다.
각 의무는 호출 지점에서 정제 타입으로 표현되므로, SMT 계층이 컴파일 타임에 이를 해소합니다.
즉, 이는 런타임 단언문(assert)이나 단위 테스트가 아닙니다.

이 10가지 의무는 해당 스택이 주변 네트워크에 대해 지켜야 하는 프로토콜 정확성 계약에서 비롯됩니다.
여기에는 TLS 1.3 핸드셰이크 상태 머신의 정형성(well-formedness), QUIC 패킷 번호의 단조 증가성,
혼잡 제어 윈도우의 비퇴화(non-degenerate) 경계, 증폭 방지(anti-amplification) 회계,
AEAD 시퀀스의 엄격한 단조 증가성, 전송 파라미터 경계, 그리고 X.509 체인 검증이 포함됩니다.
아래 매트릭스는 각 의무의 이름과 증명을 연결하여 보여줍니다.

이 페이지에서는 각 의무를 해당 정리(theorem) 파일, 계약을 담고 있는 타입,
그리고 솔버가 사용하는 증명 택틱(tactic)에 매핑합니다.

## 해소 매트릭스 {#discharge-matrix}

| 정리 | 주제 | 파일 | 증명 시간 |
|:------:|---------|------|:----------:|
| V1 | TLS 1.3 `derive_secret` 레이블 구별성 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate 세대 단조 증가성 | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | `AckRanges.insert` 불변식 보존 | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | PN 공간별 `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | 활성 CID 개수 ≤ 한도 | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | 경로 증폭 ≤ 수신 바이트의 3× | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` 엄격한 단조 증가성 | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | 전송 파라미터 경계 | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509 체인 검증 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## 정리의 해소 방식 {#how-a-theorem-is-discharged}

ACK 범위 불변식인 **V3**을 대표적인 패턴으로 살펴보겠습니다.

`AckRanges` 타입은 정제(refinement) 안에 자신의 불변식을 담고 있습니다:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // 엄격히 내림차순, 간격 ≥ 2
```

:::note{title="전칭 `forall` 구문 대 쌍별 해소(pairwise discharging)"}

전칭 한정자(universal quantifier)는 `requires`, `ensures`, 타입 `where` 절,
그리고 `@verify(...)` 블록 내부에서 접두사 없는 `forall i in 0..n. p` 구문을 사용합니다
(절대로 `@forall`을 사용하지 않습니다). 전칭 한정 형태는 직접 파싱되고 타입 검사되지만,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`에서는 형식 검증기가
한정자 인스턴스화 타임아웃 없이 의무를 안정적으로 해소할 수 있도록 구체적인 인접 범위에 대해
쌍별 `(i, i + 1)` 불변식 단계를 명시적으로 서술합니다.

:::

`AckRanges.insert(pn)`는 사후 조건(postcondition)을 갖습니다:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr`는 다음과 같이 의무를 선언합니다:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed`는 해당 타입이 지닌 것과 동일한 `forall` 술어입니다.
검증기는 `core/net/quic/ack_ranges.vr`에 있는 `insert`의 AST를 받아
`verum_smt::backend`를 통해 인코딩하고, `(ranges, pn)`에 대한 검증 조건(VC)을 방출합니다.
컴파일러는 [`verification/smt-routing`](/ko/docs/verification/smt-routing)에 설명된
`refinement_reflection` 전략을 통해 라우팅하고 `unsat`(사후 조건의 부정이 충족 불가능함)을 반환하며,
이것이 곧 타당성(validity)의 증명이 됩니다.

## V7 상세 — 증폭 방지 {#v7-in-detail-anti-amplification}

`Path`는 `bytes_sent`와 `bytes_received`를 추적하며 아웃바운드 전송을 제어합니다:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7은 경로가 검증되지 않은(unvalidated) 상태일 때 `bytes_sent`를 3× 상한 위로 밀어 올리는
어떠한 `can_send`도 `Ok(_)`를 반환할 수 없음을 의미합니다.
솔버는 `requested ≤ 3*bytes_received - bytes_sent`(`Ok`를 반환하는 유일한 분기)라는
함의를 증명함으로써 이 의무를 해소합니다.

런타임 동반 테스트인 `path_anti_amp.vr`은 육안 교차 검토를 통한 심층 방어(defence-in-depth)를 위해
수십 가지의 삽입 시퀀스로 동일한 속성을 실행 검증합니다.

## V10 — X.509 체인 {#v10-x-509-chain}

10가지 의무 중 가장 구조적인 정리입니다. `VerifiedChain`은 다음을 담고 있습니다:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

비어 있지 않음, 모든 인접 간선의 서명 유효성, 신뢰 저장소(trust store) 내의 앵커라는
세 가지 하위 조건으로 구성됩니다. `chain.validate(chain, &trust)`는 반환 타입이
정제된 `VerifiedChain`인 구성적 함수이므로, 이를 호출하고 언래핑하는 것 자체가
증명 아티팩트(proof artifact)가 됩니다.

## 의존성 {#dependencies}

각 검증 호출은 언어의 타입 지정 AST 인코딩을 법(modulo)으로 하는 QF_AUFLIA 위의
SMT 계층을 통해 라우팅됩니다. 배경 지식은 다음을 참고하십시오:

- [검증 파이프라인](/ko/docs/architecture/verification-pipeline)
- [SMT 라우팅](/ko/docs/verification/smt-routing) — SMT와 정제 리플렉션(refinement reflection),
  그리고 폴백 추상 해석기 중 언제 무엇을 사용해야 하는지 설명합니다.
- [반례](/ko/docs/verification/counterexamples) — 코드 변경 후 이러한 정리 중 하나가
  해소에 실패했을 때 `unsat` 실패를 읽는 방법을 설명합니다.

## 로컬에서 재현하기 {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

기반 모듈을 수정한 뒤 이 10개 중 하나라도 `verify-fail`로 전환되면,
해당 변경은 타입 오류와 동일한 규율로 컴파일 타임에 거부됩니다.
CI 게이트는 매 커밋마다 `warp` 네트워킹 코퍼스에 대해 각 의무를 실행합니다.

## 참고 항목 {#see-also}

- [QUIC 레퍼런스](/ko/docs/stdlib/net/quic/) — 각 정리가 적용되는 모듈 구조입니다.
- [TLS 1.3 레퍼런스](/ko/docs/stdlib/net/tls/) — 핸드셰이크 측 레퍼런스입니다.
