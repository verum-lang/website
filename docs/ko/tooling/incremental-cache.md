---
sidebar_position: 14
title: 증분 검증 캐시
description: "Verum 문서: 증분 검증 캐시."
locale: "ko"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/ko/docs/tooling/incremental-cache"
---

# `verum cache-closure` — 정리별 증분 검증 캐시 {#verum-cache-closure-per-theorem-incremental-verification-cache}

수백 개의 정리를 포함하는 코퍼스(일반적인 연구용 코퍼스는 30개에서 1,000개
이상의 정리를 포함합니다)에서는 저장할 때마다 전체를 다시 검사하는 것이
비현실적입니다. Verum의 **클로저 해시 증분 캐시(closure-hash incremental cache)**는
정리별 `(fingerprint → verdict)` 레코드를 디스크에 저장하며,
검증 실행 중 `Ok` 판정에 대한 지문(fingerprint) 일치를 확인하면
커널 / SMT 재검사를 완전히 건너뜁니다.

## 빠른 시작 {#quick-start}

`@const fn`을 통해 결정적인 컴파일 타임 지문 상수를 계산하고
런타임에서도 동일한 결과가 나오는지 확인하세요:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## 사고 모델 {#mental-model}

모든 정리는 타입이 지정된 **클로저 지문(closure fingerprint)**을 가집니다:

```text
ClosureFingerprint = blake3(
    kernel_version       // Verum 커널 릴리스별로 고정됨
    +  signature         // 정리 시그니처 페이로드
    +  body              // 증명 본문 페이로드
    +  citations         // 정렬 및 중복 제거된 @framework 인용 목록
)
```

지문은 다음 경우에 변경됩니다:

- 정리의 시그니처가 변경된 경우(이름 변경, `requires` 절 추가, 반환 타입 변경).
- 증명 본문이 변경된 경우(전술 추가, `apply` 대상 교체).
- 전이적 `@framework(name, "citation")` 인용 집합이 변경된 경우(해시 전에 정렬 및
  중복 제거가 적용되므로 순서는 무관합니다).
- **커널 버전이 변경된 경우.** 커널 규칙이 하나라도 수정되면 고정된 커널 버전이
  변경되며, 신뢰 경계가 이동했으므로 모든 캐시가 무조건 무효화됩니다.

캐시 조회는 타입이 지정된 **결정(decision)**을 반환합니다:

| 결정 | 의미 |
|---|---|
| `Skip` | 지문이 일치하고 캐시된 판정이 Ok이므로 커널 재검사를 완전히 건너뜁니다. |
| `Recheck (no_cache_entry)` | 이 정리를 처음 확인하는 경우입니다. |
| `Recheck (fingerprint_mismatch)` | 캐시가 기록된 이후 정리가 변경되었습니다. |
| `Recheck (kernel_version_changed)` | 커널 버전이 변경되어 전체 캐시가 무효화되었습니다. |
| `Recheck (previous_verdict_failed)` | 캐시된 판정이 실패였으므로 반드시 재확인해야 합니다(커널이 새 규칙을 학습했을 수 있음). |

모든 재검사는 **특정 원인으로 추적 가능**하며, 조용한 폴백(silent fall-through)은
없습니다. 이것이 이 규약의 핵심입니다.

## 프로덕션 연동 {#production-wiring}

캐시는 `verum verify`의 정리 증명 파이프라인에 통합되어 있습니다.
두 개의 플래그로 제어합니다:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — 캐시 사용을 활성화합니다. 기본값은 비활성화입니다.
- `--closure-cache-root <PATH>` — 캐시 루트 경로를 재정의합니다. 지정하면
  `--closure-cache`가 암묵적으로 활성화됩니다. 표준 CI 활용 방식은 여러 에이전트가
  캐시된 판정을 재사용할 수 있도록 이 경로를 공유 NFS 경로로 지정하는 것입니다.

지정하지 않으면 캐시 루트의 기본값은 다음과 같습니다:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

이는 Verum의 `target/` 빌드 출력 레이아웃을 따릅니다.

검증 실행 요약에는 캐시 적중률 줄이 포함됩니다:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

클로저 캐시는 CLI 플래그(`verum verify`의 `--closure-cache` 및
`--closure-cache-root`, `verum cache-closure`의 `--root`)를 통해 구성합니다.
`verum.toml`의 `[verify]` 섹션은 `closure_cache_*` 키를 정의하지 **않으며**,
그 안의 `cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`,
`distributed_cache_trust` 키는 별도의 일반 검증 캐시를 구성합니다
([레퍼런스 → verum.toml](/ko/docs/reference/verum-toml) 참조).

## 하위 명령 레퍼런스 {#subcommand-reference}

`verum cache-closure` 하위 명령은 캐시를 검사하고 제어하는 인터페이스입니다:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root`는 기본 캐시 위치를 재정의합니다(`verify` 측 플래그와 동일한 기본값).
모든 하위 명령은 루트 디렉터리가 없으면 자동으로 생성합니다.

### `stat` {#stat}

요약 통계:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits`와 `misses`는 프로세스 내 캐시 인스턴스가 관리하는 실시간 카운터입니다.
`stat` 하위 명령은 **디스크상의** 상태와 저장된 카운터를 보고합니다(새 핸들의 경우
0에서 시작하며, 이는 검증 파이프라인의 실행별 텔레메트리를 위한 것입니다).

### `list` {#list}

현재 캐시된 모든 정리 이름을 한 줄에 하나씩 출력합니다.

### `get <theorem>` {#get}

단일 레코드(지문 + 판정)를 출력합니다. 일반 텍스트 출력:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

존재하지 않는 정리 이름에 대해서는 0이 아닌 종료 코드를 반환합니다.

### `clear` {#clear}

모든 항목을 제거합니다. 멱등성이 보장됩니다(빈 캐시를 비워도 `cleared: 0`과 함께
종료 코드 0을 반환합니다).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

커널을 호출하지 않고 주어진 지문에 대한 Skip / Recheck 여부를 캐시에
질의합니다. 시그니처 / 본문 / 인용 페이로드는 blake3로 해시되어 지문을
생성합니다. 정교화된(elaborated) 정리의 안정적인 직렬화 형태라면 무엇이든
동작하며(검증 파이프라인은 이를 자동으로 수행합니다), CLI에서 임시로 사용할 때는
정규 문자열을 그대로 전달하면 됩니다.

`--kernel-version`의 기본값은 실행 중인 커널 버전입니다.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## 검증 규약 {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| 규칙 | 오류 |
|---|---|
| `--format`이 `plain`/`json`이 아님 | `--format must be 'plain' or 'json'` |
| `decide --signature`가 비어 있음 | `--signature must be non-empty` |
| `decide --body`가 비어 있음 | `--body must be non-empty` |
| `get <theorem>`을 찾을 수 없음 | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear`는 실패하지 않습니다(빈 캐시 루트에서도 자동으로
디렉터리를 생성하고 종료 코드 0을 반환합니다).

## 저장소 레이아웃 {#storage-layout}

캐시는 캐시 루트 아래에 정리당 하나의 JSON 파일을 저장합니다:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

파일 이름 형식은 `<sanitized_name>-<short_blake3>.json`입니다. 이름은 정제되며
(영숫자 / `.` / `-` / `_`는 유지되고 나머지는 `_`로 대체됨), 32비트 blake3
접미사는 정제된 이름 줄기가 충돌하더라도 서로 다른 이름이 서로 다른 파일에
매핑되도록 보장합니다.

JSON 파일 형식:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

손상되었거나 읽을 수 없는 파일은 조용히 "항목 없음"으로 처리됩니다. 파싱 실패는
실행을 오염시키는 대신 안전하게 재검사로 전환됩니다.

## 분산 캐시(CI) {#distributed-cache-ci}

캐시를 공유하는 CI 에이전트의 경우 `--closure-cache-root`를 마운트된 NFS
경로로 지정하거나(`rsync` / 오브젝트 스토리지로 동기화) 사용할 수 있습니다:

```bash
# CI 에이전트 A, 09:00에 실행:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI 에이전트 B, 같은 브랜치에서 09:05에 실행:
#   정리 137 → SKIP (에이전트 A 실행에서의 캐시 적중)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

공유 루트 패턴은 POSIX 디렉터리를 노출하는 모든 스토리지 백엔드(로컬 디스크,
NFS, ZFS, EFS)에서 작동합니다. 오브젝트 스토리지 또는 Redis 기반 검증 캐싱의
경우 별도의 `verum verify --distributed-cache URL`(`[verify].distributed_cache`)
캐시 계층을 사용하십시오.

## 캐시 무효화 정책 {#cache-invalidation-policies}

캐시는 항목을 자동으로 무효화하므로 수동으로 "오래된 항목"을 탐지하는 단계가
필요하지 않습니다. 네 가지 무효화 트리거는 다음과 같습니다:

1. **커널 버전 변경** — 저장된 `kernel_version`이 실행 중인 커널과 다른 모든
   항목은 `Recheck`으로 처리됩니다. 커널 규칙이 수정되면 버전이 올라가므로
   도구 체인 업그레이드 시 사용자가 자동으로 재검증하게 됩니다.
2. **지문 불일치** — 정리의 시그니처, 증명 본문 또는 인용 집합이 변경되면
   새로운 지문이 생성됩니다.
3. **이전 실패** — 캐시된 `Failed` 판정은 매 검사마다 다시 실행됩니다. 이는
   의도된 동작으로, 커널이 이전에 미해결(Open)이었던 의무를 닫을 수 있는 새
   규칙을 학습했을 수 있으므로 도구 체인이 발전했을 때 이전 실패를 계속 믿지
   않도록 하기 위함입니다.
4. **수동 `clear`** — `verum cache-closure clear`는 모든 항목을 제거하며,
   클린 빌드 벤치마크 전에 유용합니다.

## 상호 참조 {#cross-references}

- **[검증 → CLI 워크플로](/ko/docs/verification/cli-workflow)**
  — `--closure-cache` 연동을 포함한 `verum verify` 명령의 전체 플래그 목록을
  다룹니다.
- **[아키텍처 → 증분 컴파일](/ko/docs/architecture/incremental-compilation)**
  — 보다 넓은 범위의 증분 컴파일 파이프라인(빌드 캐시, VBC(Verum 바이트코드) 캐시, 증명 캐시)을 설명합니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 렌더링되는 모든 정리는
  재현성 범위를 위해 동일한 클로저 해시를 함께 기록합니다.
