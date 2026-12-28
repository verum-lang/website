---
sidebar_position: 7
title: "Tier — 실행 배치"
description: "Tier 기본 요소: cog의 코드가 실행되는 위치(Interp, Aot, Gpu, Check, MultiTier)입니다. 명시적 브리지 없는 티어 불일치는 AP-004를 유발합니다."
slug: "/ko/docs/architecture-types/primitives/tier"
locale: "ko"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — 실행 배치 {#tier-execution-placement}

ATS-V에서 **티어(tier)**는 cog 코드의 실행 배치(execution placement)입니다.
즉, 런타임이 실제로 바이트코드를 어디에서 실행하는지를 나타냅니다. Verum의
실행 모델은 컴파일과 디스패치 방식은 다르지만 표준 중간 표현(IR)으로 VBC(Verum 바이트코드)를
공유하는 여러 티어를 제공합니다:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

다섯 가지 배리언트는 다음과 같습니다:

- **Interp** — Tier 0 인터프리터. 컴파일 없이 즉시 시작됩니다.
- **Aot** — LLVM을 통한 Tier 1 AOT(ahead-of-time) 네이티브 바이너리.
- **Gpu** — GPU 로워링 백엔드를 통한 GPU 대상 컴파일.
- **Check** — 타입 검사와 정적 분석만 수행하며 실행 코드는 방출하지 않습니다.
- **MultiTier(...)** — 나열된 여러 티어를 동시에 대상으로 하는 코드.

cog는 `@arch_module(at_tier: Tier.Aot)`를 통해 자신의 티어를 선언합니다.
호환되지 않는 티어 합성과 티어 간 호출은
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004)을 유발합니다.

:::note{title="양측 정렬"}
검사 전용 배리언트는 `core.architecture.types.Tier`와 `verum_kernel::arch::Tier::Check`
모두에서 `Tier.Check`로 표기되며 `verum_kernel::arch_parse::parse_tier`에 의해 파싱됩니다.
인식되지 않는 배리언트 이름은 `ArchParseError.UnknownVariant`로 파싱에 실패합니다.
정렬 규율에 대해서는 [양측 고정 테스트(cross-side pin test)](../cross-side-pin.md)를
참조하십시오.
:::

## 1. 실행 티어 지형 {#1-the-execution-tier-landscape}

Verum의 런타임 경로는 표준 중간 표현으로 VBC(Verum 바이트코드)를 공유합니다:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

바이트코드 표현은 공유되지만 디스패치, 시작 지연 시간, 런타임 특성은 백엔드마다
다릅니다. 현재 백엔드 실행 경계와 알려진 인터프리터/AOT 패리티 격차에 대해서는
[런타임 티어와 프로파일](../../architecture/runtime-tiers.md)을 참조하십시오.

## 2. `Tier.Interp` — 인터프리터 {#2-tier-interp-the-interpreter}

Tier 0 인터프리터는 VBC 바이트코드를 직접 실행합니다:

- **시작 시간:** LLVM 컴파일 단계 없이 즉시 시작됩니다.
- **정상 상태 속도:** 인터프리터 처리량으로, 대화형 작업에 적합합니다.
- **사용 사례:** 개발 반복, REPL, 스크립트, 빠른 피드백 루프.

`Tier.Interp`로 선언된 cog는 해석적 실행을 아키텍처 배치로 전달합니다.

## 3. `Tier.Aot` — AOT 컴파일러 {#3-tier-aot-the-aot-compiler}

Tier 1 경로는 VBC 바이트코드를 LLVM IR로 로워링하고 네이티브 바이너리를
방출합니다:

- **시작 시간:** 사전(ahead-of-time) LLVM 컴파일이 수행되며 증분 빌드로 상쇄됩니다.
- **정상 상태 속도:** 네이티브 C 동등(1×) 수준이 목표입니다.
- **사용 사례:** 프로덕션 바이너리, 장기 실행 서비스, 성능에 민감한 코드.

애너테이션이 없는 cog는 기본값으로 `Tier.MultiTier([Tier.Interp, Tier.Aot])`를
사용하며(`shape_default_for_unannotated()`와 일치), 인터프리터 실행으로 절대
폴백해서는 안 되는 프로덕션 모듈은 명시적으로 `Tier.Aot`를 고정합니다.
AOT 런타임은 [libc 비의존 계약](/ko/docs/architecture/no-libc-architecture)을
준수해야 합니다(Linux/FreeBSD에서는 직접 시스템 콜, macOS에서는 `libSystem`,
Windows에서는 `kernel32`/`ntdll`, 임베디드 대상에서는 베어메탈 기능 사용).
`Tier.Aot`를 선택하는 것만으로 적합성(conformance)이 증명되지는 않으며,
런타임 및 링커 격차가 여전히 남아 있으므로 생성된 산출물에 대한 검사가 필요합니다.

## 4. `Tier.Gpu` — GPU 로워링 {#4-tier-gpu-gpu-lowering}

GPU 티어는 GPU 대상 컴파일 및 실행을 지정합니다:

- **시작 시간:** GPU 백엔드 컴파일 시간.
- **정상 상태:** 병렬화되고 벡터화된 GPU 네이티브 실행.
- **사용 사례:** 텐서 연산, 병렬 시뮬레이션, 데이터 병렬 워크로드.

GPU 티어는 VBC 연산의 부분집합을 지원합니다. Tier 0 인터프리터에서
`GpuSubOpcode::Launch`와 `GpuSubOpcode::LaunchCooperative`는 `0`을 반환하는
CPU 폴백 스텁으로 동작하고, `GpuSubOpcode::LaunchMultiDevice`는 CPU 스레드
시뮬레이터를 실행하며, 알 수 없는 GPU 하위 옵코드(sub-opcode)는
`NotImplemented`를 반환합니다. 네이티브 GPU 워크로드는 AOT/GPU 백엔드 경로
(`verum run --aot --gpu` 또는 `verum build`)를 통해 컴파일됩니다.

## 5. `Tier.Check` — 추상 해석 전용 {#5-tier-check-abstract-interpretation-only}

Check 티어는 실행 코드를 방출하지 않고 cog를 정적으로 검사합니다. 다음 용도로
사용됩니다:

- 인터페이스나 이론을 문서화하는 것이 역할인 명세 cog.
- 런타임 구현을 기다리는 스텁(stub) cog.
- 런타임에 절대 실행되지 않는 정적 검증 스캐폴딩.

`Tier.Check` cog는 검사 및 감사 시점에는 허용되지만 런타임 산출물을 생성하지
않습니다. `tier_compatible_with(Tier.Check, other)`는 모든 실행 가능 티어
(`Interp`, `Aot`, `Gpu`)에 대해 `false`를 반환하므로, `Tier.Check` cog를
실행 가능한 cog와 합성하면 `AP-004`가 유발됩니다.

## 6. `Tier.MultiTier([...])` — 다중 티어 대상 {#6-tier-multitier-multi-tier-targets}

예를 들어 Tier 0(REPL 평가용)과 Tier 1(프로덕션용) 모두에서 사용되는 수학
라이브러리처럼 여러 티어를 정당하게 대상으로 삼는 cog는
`Tier.MultiTier([Tier.Interp, Tier.Aot])`를 선언합니다.

`tier_compatible_with`(및 커널 `verum_kernel::arch::Tier::compatible_with`) 아래에서 `MultiTier`
cog는 허용 목록에 포함된 티어를 가진 모든 cog와 `AP-004`를 유발하지 않고
직접 합성됩니다. 두 `MultiTier` shape가 `A ⊗ B`로 합성될 때는 허용된 티어
목록이 교집합을 이룹니다.

## 7. 티어 혼합 검사 {#7-the-tier-mixing-check}

`AP-004 TierMixing`(`ATS-V-AP-004`)은 티어 `T1`의 cog가 호환되지 않는 티어
`T2`의 cog에 의존하거나 그와 합성될 때(즉, `!tier_compatible_with(T1, T2)`)
발생합니다:

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // repl_helpers가 Tier.Interp인 경우 AP-004 유발
}
```

`AP-004`가 발생하면 다음 방법으로 불일치를 해결하십시오:

1. 티어 간 의존성을 제거합니다(프로덕션 코드는 인터프리터 전용 헬퍼에 의존해서는 안 됩니다).
2. 양쪽 티어가 실제로 모두 지원되는 경우 호출되는 cog를
   `Tier.MultiTier([Tier.Interp, Tier.Aot])`로 승격합니다.
3. `@bridge_tier(...)`로 명시적 브리지 경계를 문서화합니다(현재 컴파일러
   연결 상태는 아래 §8 참조).

## 8. `@bridge_tier(...)` 애트리뷰트 {#8-the-bridgetier-attribute}

티어 간 경계가 의도적인 경우, Verum은 타입이 지정된 애트리뷰트
`@bridge_tier(from: ..., to: ...)`를 인식합니다:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

애트리뷰트 파서(`verum_kernel::arch_parse::parse_bridge_tier`)는 두 필수
명명 인수(`from` 및 `to`)를 모두 `Tier`에 대해 검증하고
`verum_kernel::arch::BridgeTier` 값을 생성합니다(현재는 커널 단위 테스트에서만
실행되며 컴파일러나 CLI 호출자는 아직 없음).

:::caution{title="현재 제한 사항"}
`parse_bridge_tier`는 아직 컴파일러나 CLI 드라이버에 연결되지 않았고,
컴파일러는 호출 지점에 런타임 AOT-투-인터프리터 전환 썽크(thunk)를 자동으로
합성하지 않으며, `check_tier_mixing`은 `@bridge_tier(...)`를 참조하지 않은 채
선언된 모듈 shape와 해결된 피어 `callee_tiers`에 대해
`verum_kernel::arch::Tier::compatible_with`를 검사합니다. 인터프리터와
네이티브 빌드 간에 공유되는 코드에는 `Tier.MultiTier([Tier.Interp, Tier.Aot])`를
사용하는 것이 좋습니다.
:::

## 9. Tier와 CVE 수명 주기 상호작용 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check`는 실행 코드를 방출하지 않는 반면, `Lifecycle.Theorem(...)`은
세 가지 축 — 구성적(`C`), 검증 가능(`V`), 실행 가능(`E`) — 모두에 걸친
완전한 CVE+ 폐쇄를 약속합니다.

두 개의 독립적인 검사가 이 경계를 강제합니다:

- **`AP-004 TierMixing`:** `Tier.Check`는 `Tier.Interp`, `Tier.Aot`,
  `Tier.Gpu`와 호환되지 않으므로 검사 전용 명세 모듈이 실행 가능한 합성에
  조용히 진입하는 것을 방지합니다.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):**
  `Lifecycle.Theorem(...)`을 선언하는 모든 cog는 `strict` 플래그와 무관하게
  세 가지 CVE 축(`constructive`, `verifiable_strategy`, `executable`)을
  모두 제공해야 합니다.

따라서 실행 가능한 산출물이 없는 검사 전용 명세 모듈은
`Lifecycle.Definition` 또는 `Lifecycle.Postulate(...)`를 사용합니다:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier와 Foundation의 직교성 {#10-tier-and-foundation-orthogonality}

Tier와 [Foundation](./foundation.md)은 직교합니다 — 모든 조합이 허용됩니다:

| Foundation | Tier | 전형적 용도 |
|------------|------|-------------|
| ZfcTwoInacc | Aot | 프로덕션 코드 |
| ZfcTwoInacc | Interp | 개발 스크립트 |
| Hott | Check | 정리 전용 연구 |
| Cic | Aot | 검증된 프로덕션 코드 |
| Cubical | Interp | Cubical 평가기 REPL |

Foundation과 Tier의 호환성 표는 서로 독립적입니다. `(Foundation.Hott, Tier.Aot)`에
속한 cog는 HoTT의 AOT 추출 제약을 따릅니다(구성적 단편이 추출을 지원합니다).
생성된 AOT 런타임의 libc 비의존 계약은 추가적인 구현 및 산출물 요구 사항이며,
타입 검사만으로는 링크된 출력이 이를 충족함을 증명하지 않습니다.

## 11. 상호 참조 {#11-cross-references}

- [Stratum 기본 요소](./stratum.md) — `AP-011 AbsoluteBoundaryAttempt`(및
  `CorpusInvariant.NoLAbsClaim`)에 의해 강제되는 논리적 허용 계층.
- [Lifecycle 기본 요소](./lifecycle.md) — Tier와 상호작용하는 CVE 7-기호 분류체계.
- [Foundation 기본 요소](./foundation.md) — Tier와 직교하는 메타이론적 프로파일.
- [안티패턴 AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architecture → runtime tiers](../../architecture/runtime-tiers.md)
  — 각 티어의 구현 수준 세부 정보.
- [Architecture → VBC bytecode](../../architecture/vbc-bytecode.md)
  — 공유 중간 표현.
