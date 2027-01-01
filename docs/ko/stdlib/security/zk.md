---
sidebar_position: 9
title: "zk — Halo2 + STARK 영지식 증명"
description: "Halo2 + KZG10(BLS12-381 기반 Plonk 스타일)과 STARK + FRI(양자 내성 보안, 투명 설정)입니다. 회로 DSL 설계를 공유하는 두 가지 상호 보완적인 영지식 증명 시스템입니다."
status: partial
status_detail: "Ring 5 (domain). 순수 Verum Halo2 + KZG10 및 STARK + FRI 엔진입니다. core-tests/security/zk/halo2/{circuit, prover, srs, verifier}와 core-tests/security/zk/stark/{air, prover}가 인터프리터에서 통과하며, core-tests/security/zk/stark/verifier는 미검증 상태로 남아 있고 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/ko/docs/stdlib/security/zk"
---

# `core.security.zk` — 영지식 증명 시스템 {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — 순수 Verum Halo2 + KZG10 및 STARK + FRI 증명 엔진**

이 모듈은 C/C++ 심(shim)과 미등록 런타임 인트린직 없이 순수 Verum으로 구현된 **Halo2 + KZG10** 및 **STARK + FRI** 엔진(`core/security/zk/halo2/engine.vr` 및 `core/security/zk/stark/engine.vr`)을 제공합니다. 두 엔진 모두 회로/AIR 빌더, 반복적 평가기, 증명 생성 및 검증 기능을 제공합니다. 아래 표는 기반 증명 시스템의 특성을 보여줍니다.

| 시스템 | 설정(Setup) | 양자 내성 | 증명 크기 | 검증 시간 | 적합한 용도 |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | 범용 SRS(단일 세리머니, 임의의 회로) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | 롤업 증명, 재귀적 집계, 단명 증명 |
| **STARK + FRI** | 투명(체와 해시 선택만 필요) | ✓ (충돌 저항성만 의존) | ~50–200 KB | ~5–15 ms | 장기 증명(attestation), 양자 내성 배포 |

두 시스템 모두 **회로 DSL 설계 패턴**을 공유합니다: 사용자는 증명하려는 관계에 대한 불변 기술(Halo2의 경우 `Circuit`, STARK의 경우 `Air`)을 구성한 다음, 위트니스(witness) 입력과 함께 증명기(prover)를 호출합니다. 검증기 측 아티팩트(`VerifyingKey` / `AirVk`)는 콘텐츠 주소 지정 방식(content-addressed)을 따릅니다.

---

## 선택 기준 {#choosing-a-proof-system}

### Halo2를 선택해야 하는 경우 {#choose-halo2-if}

* 네트워크 상에서 **매우 작은 증명 크기**(50–200 KB 대비 1–2 KB)가 필요한 경우.
* 롤업 집계기(aggregator)에서 사용하는 것처럼, N개의 증명을 하나의 간결한 외부 증명으로 증명하는 **재귀적 증명 합성(recursive proof composition)** 이 필요한 경우.
* 신뢰 모델이 일회성 범용 SRS 세리머니를 수용할 수 있는 경우.
* 높은 증명 처리량을 위해 최대 검증 속도가 필요한 경우.

### STARK를 선택해야 하는 경우 {#choose-stark-if}

* 별도의 설정 없이 **양자 내성 보안(post-quantum security)** 이 필요한 경우. STARK는 기반 해시의 충돌 저항성에만 의존하므로 격자나 페어링 가정이 필요하지 않습니다.
* 세리머니도 유독 폐기물(toxic waste)도 없는 **투명 설정(transparent setup)** 이 필요한 경우.
* 범용 GPU에서 증명기 처리량을 최적화하려는 경우.
* 검증기가 증명당 50–200 KB를 수용할 수 있는 경우.

두 시스템은 상호 배타적이지 않습니다. 하이브리드 배포에서는 빠른 롤업 경로에 Halo2를 사용하고, 장기 보관용 증명에 STARK를 사용할 수 있습니다.

---

## Halo2 회로 레이아웃 {#halo2-circuit-layout}

`core.security.zk.halo2`는 `CircuitColumnType`, `GateConstraint`, `ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey`, `precompute`를 내보냅니다. 구성 컨텍스트는 advice, instance, fixed 및 selector 열에 독립적으로 연속적인 인덱스를 할당합니다. `build(k)`는 구성을 소비하고 선언 순서대로 열, 셀렉터, 게이트 및 룩업(lookup)을 반환합니다. 행 개수는 `2^k`이며 부호 있는 `Int` 범위에 들어가야 합니다.

### 빠른 시작 {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

각 게이트는 최소 하나의 제약을 가져야 합니다. 룩업에는 할당된 셀렉터와 각 입력 식에 대응하는 고정 테이블 열이 하나씩 필요합니다. `set_membership_constraint`는 단일 열 룩업을 추가하며 잘못된 종류의 테이블은 거부합니다. `gate_count()`, `lookup_count()`, `selector_count()` 및 `column_count()`는 저장된 레이아웃을 조회합니다.

`UniversalSrs.capacity_exponent()`는 지원하는 차원 지수를 반환합니다. `precompute`는 증명 키와 검증 키를 도출하기 전에 해당 지수를 회로와 대조하여 검증합니다. 순수 Verum Halo2 엔진(`core/security/zk/halo2/engine.vr`)은 BLS12-381 `F_r` 기수-2 Cooley-Tukey NTT/INTT와 코셋(coset) LDE, BLS12-381 `G1`/`G2` 기반 범용 KZG10 SRS 세리머니(`setup`, `setup_with_entropy`, `verify`, `serialize`, `load`), 반복적(재귀 없음) `GateConstraint` 평탄화기 및 평가기, 커스텀 게이트, 셀렉터 불리언성(booleanity), Plonk 복사 제약 순열 논증, Halo2 룩업 논증, 몫(quotient) 청킹, 배치 다중 지점 KZG10 오프닝 및 배치 검증을 구현합니다.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

FRI 저차수 테스트(low-degree test)를 결합한 Reed-Solomon IOP입니다. 해시 함수의 충돌 저항성 하에서 양자 내성 보안을 제공하며 투명 설정을 사용합니다. StarkWare, RISC Zero, Plonky3 및 재귀적 zk-VM 설계에서 사용됩니다.

### 하위 모듈 {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (poly over trace cells) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Pure-Verum STARK + FRI engine (fields, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — 대수적 중간 표현(Algebraic Intermediate Representation) {#air-algebraic-intermediate-representation}

STARK에서 증명자의 주장은 "각각 K개의 체 원소로 이루어진 N개 행의 시퀀스인 *트레이스(trace)* 가 존재하여 다음을 만족한다"는 것입니다:

1. 마지막 행을 제외한 모든 행은 다음 행과의 *전이 제약(transition constraint)* 을 만족한다.
2. 특정 셀들은 *경계 제약(boundary constraint)* 을 만족한다.

AIR은 이 두 종류의 제약을 표현하는 *언어* 로, 트레이스 열에 대한 저차수 다변수 다항식 형태를 취합니다.

### 체(Field) 선택 {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD-friendly, M31 family
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT-friendly, Plonky3
    | Custom { public modulus: List<Byte> };
```

### API 표면 {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()`는 빌더를 소비합니다. 이 메서드는 2의 거듭제곱 행 수, 양의 열 수, 표현 가능한 바이트 길이 및 공개 입력 항수(arity)를 검사합니다. 각 전이 제약은 현재 행 또는 다음 행을 참조할 수 있습니다. AIR이 반환되기 전에 열, 경계 행 및 다항식 지수가 검증됩니다. `prove()`는 증명 생성을 요청하기 전에 입력 개수와 트레이스 형태를 검사합니다. 마지막 행이 불완전한 경우 실제 트레이스 바이트 길이와 행당 필요한 바이트 수를 보고합니다.


### 증명 매개변수 {#proof-params}

`ProofParams.{fast, production}`은 건전성(soundness)과 증명 크기 간의 절충을 위한 사전 설정 예산입니다:

* `fast()` — 100비트 건전성, 빠른 증명기. 테스트넷, 개발 환경, 저위험 증명에 적합합니다.
* `production()` — 128비트 건전성, 더 느린 증명기, 더 큰 증명 크기.

또는 레코드 리터럴을 직접 생성할 수 있습니다(`ProofParams { blowup_factor, num_queries, grinding_factor }`; 세 필드 모두 `public`입니다).

### 증명 생성 및 검증 {#proof-generation-and-verification}

순수 Verum STARK 엔진(`core/security/zk/stark/engine.vr`)은 외부 증명기 바인딩 없이 전체 증명 및 검증 파이프라인을 Verum으로 직접 구현합니다:

- **유한체**: Goldilocks(`p = 2^64 - 2^32 + 1`), BabyBear(`2^31 - 2^27 + 1`), Mersenne31 이차 확장체 `F_{p^2}`(2-adicity 32), 그리고 `BigUint`를 통한 임의의 사용자 정의 소수 법(modulus).
- **다항식 및 트레이스 산술**: 반복적 기수-2 Cooley-Tukey NTT/INTT, 코셋 저차수 확장(LDE), 그리고 반복적 전위 순회(prefix-order) `AirTerm` 평가 및 차수 제한(재귀 없음).
- **커밋먼트 및 FRI**: RFC 6962 도메인 분리 BLAKE3 머클 트리, Fiat-Shamir 스펀지 트랜스크립트, DEEP-ALI 합성 다항식, FRI 폴딩, 작업 증명 그라인딩(grinding), 단일 및 배치 검증.

## 관련 모듈 {#related-modules}

* [`core.security.ecc.bls12_381`](/ko/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — Halo2 + KZG10을 위한 페어링 백엔드.
* [`core.hash.crypto.blake3`](/ko/docs/stdlib/hash#blake3) —
  STARK를 위한 머클 커밋먼트 백엔드.

---

## 참고 문헌 {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
