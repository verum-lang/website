---
sidebar_position: 7
title: "libc 비의존 — 핵심 아키텍처 불변량"
description: "모든 티어에 걸친 소스 수준 C/C++ 중간 계층 금지 규칙, 생성된 AOT 프로그램에 대한 엄격한 libc 비의존 규칙, 이식 가능한 호스트 CLI 요구 사항, 남은 검증 항목 및 아티팩트 검증입니다."
locale: "ko"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/ko/docs/architecture/no-libc-architecture"
---

# libc 비의존 아키텍처 {#no-libc-architecture}

**상태: 두 가지 별개의 아키텍처 경계가 적용됩니다 — 모든 티어에 걸친
소스 수준 C/C++ 중간 계층 금지 규칙과, 생성된 AOT 프로그램에 대한 엄격한
libc 비의존 계약입니다. 호스트 CLI에는 별도의 OS 호환성 및 패키징 요구
사항이 적용됩니다.**

## 빠른 시작 {#quick-start}

작성된 C/C++ 심(shim)이나 libc 호출 없이 VBC 내장 함수를 통해 직접 로어링되는 순수 Verum 바이트 처리를 실행해 보세요:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## 소스 수준 경계 (모든 티어) {#source-level-boundary-all-tiers}

언어 및 표준 라이브러리 기본 요소는 **VBC(Verum 바이트코드) 내장 함수**로
구현됩니다. 내장 함수 레지스트리가 그 식별자를 소유하며, 인터프리터(Tier 0)는
해당 VBC 연산을 직접 실행하고 네이티브 백엔드(Tier 1)는 해당 VBC 연산을
타겟 기계어 명령 또는 LLVM IR로 직접 로워링합니다.

**어떤 티어에서도 Verum 연산을 구현하기 위해 프로젝트에서 작성한 C/C++
중간 계층(interlayer)을 사용하는 것은 허용되지 않습니다.** C/C++ 심(shim)을
오브젝트 파일이나 LLVM 비트코드로 컴파일하거나, Rust에 임베딩하거나,
정적으로 링크하는 것 역시 동일하게 금지됩니다. 동적 libc 임포트가 없는
정적 실행 파일이라는 사실이 이 소스 경계가 준수되었다는 증거는 아닙니다.
LLVM, LLD 및 TableGen에 대한 컴파일러 호스트 바인딩과 독립적인 벤치마크
기준선은 호스트 도구 체인 및 측정 인프라이며, Verum 연산의 구현이
아닙니다. VBC 내장 함수 디스패치, 반환 참조 및 FFI 바이트 버퍼 계약에
대해서는 **[내장 함수, 값 복사 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts)**을
참조하십시오.

## 바이너리 및 런타임 경계 {#binary-and-runtime-boundaries}

Verum이 생성한 **AOT 프로그램**(Tier 1)은 방출된 런타임, 라이브러리 및
오브젝트 파일을 포함하여 아래의 libc 비의존 경계를 준수해야 합니다.
macOS에서는 Apple의 지원되는 `libSystem.B.dylib` ABI가 문서화된 플랫폼
예외입니다.

**`verum` CLI 및 VBC 인터프리터**(Tier 0)는 libc 및 기타 기본 시스템
라이브러리를 사용할 수 있습니다. 이들은 별도로 설치된 서드파티 라이브러리
없이도 문서화된 지원 대상 OS의 클린 설치 환경에서 실행되어야 합니다. 이는
빌드 머신에 있는 모든 라이브러리가 사용자 시스템에도 존재한다고 가정하는
것이 아니라, OS 기준선(baseline)을 정의하고 테스트함을 의미합니다.
Homebrew OpenSSL 경로는 패키징 결함이며, 호스트 도구의 libc 사용은
AOT libc 비의존 위반이 아닙니다.

컴파일러를 빌드하려면 추가로 문서화된 Rust/C++/LLVM 호스트 도구 체인이
필요합니다. 빌드 전제 조건, CLI 배포 의존성 및 생성된 프로그램의 의존성은
서로 다른 세 가지 검증 대상입니다. 단일 파일 다운로드나 빌드 호스트에서의
`--version` 성공만으로는 클린 타겟 머신에 대해 이 세 가지 중 어느 것도
입증하지 못합니다.

인터프리터 핸들러와 AOT 로워링은 동일한 언어 및 플랫폼 연산 계약을
구현해야 합니다. Tier 0에서 기본 OS 라이브러리 사용이 허용된다고 해서
호스트 libc 호출이 생성된 AOT 코드로 누출되는 것이 허용되지는 않습니다.

## 1. 플랫폼별 대체 전략 {#1-per-platform-replacement-strategy}

| AOT 타겟 | 필수 생성 런타임 경계 |
|----------|------------------------|
| Linux | 직접 커널 시스템 콜: x86_64에서는 `syscall`, aarch64에서는 `svc #0`; glibc 또는 musl 금지. |
| macOS | OS 및 스레딩 진입점을 포함한 Apple의 지원되는 `libSystem.B.dylib` ABI. |
| Windows | `kernel32.dll` + `ntdll.dll`; MSVC CRT 또는 UCRT 금지. |
| FreeBSD | 직접 커널 시스템 콜. |
| Embedded | 베어메탈(bare-metal) 기능; OS 런타임 없음. |

macOS는 불안정한 직접 시스템 콜 인터페이스에 의존하지 않고 지원되는
시스템 라이브러리 ABI를 사용합니다. Windows는 선언된 DLL 경계를
사용합니다. GPU 프레임워크와 애플리케이션이 요청한 외부 라이브러리는
별도로 공개되고 감사되어야 하는 추가 의존성을 도입합니다. WASM-WASI
프로그램은 호스트의 WASI 임포트를 사용하며, 이는 독립 실행형 네이티브
실행 파일에 대한 주장이 아니라 별도의 런타임 경계입니다.

## 2. 이 설계가 중요한 이유 {#2-why-this-matters}

AOT 계약은 OS 접근과 런타임 의존성을 명시적으로 만듭니다. Linux에서 이
계약을 충족하면 배포판의 libc 버전에 대한 의존성이 제거되지만, 커널
기능과 타겟 아키텍처는 여전히 호환성을 제약합니다. 또한 런타임 구현을
검사 가능한 상태로 유지합니다. 이 설계나 링크된 라이브러리의 부재 자체가
특정 프로그램의 보안이나 성능을 입증하지는 않습니다.

## 3. 이 규칙이 배제하는 항목 {#3-what-this-rules-out}

다음은 현재의 모든 구현 경로나 호스트 CLI libc에 대한 금지가 아니라,
적합한(conforming) 생성 AOT 런타임에 대한 요구 사항입니다:

- 파일, 네트워크, 시간 및 프로세스 연산은 위의 타겟 경계를 사용해야
  합니다. `open`, `socket`, `clock_gettime`, `__errno_location`과 같은
  Linux libc 래퍼가 직접 시스템 콜을 대체해서는 안 됩니다.
- 할당은 C 런타임의 `malloc`, `calloc`, `realloc` 또는 `free` 대신
  Verum의 할당자와 OS 매핑 기본 요소를 사용해야 합니다.
- 바이트 및 문자열 연산은 내부 구현이나 적절한 LLVM 내장 함수를
  사용해야 합니다. LLVM이 내장 함수를 라이브러리 호출로 로워링할 수
  있으므로 최종 오브젝트와 링크 단계에 대한 검사는 여전히 필요합니다.
- 숫자 포매팅과 파싱은 libc의 `printf`, `snprintf`, `strtol` 또는
  `strtod` 대신 내부 구현을 사용해야 합니다.
- 스레딩은 플랫폼 경계를 따라야 합니다. Linux는 `pthread`에 의존해서는
  안 되며, macOS의 pthread 진입점은 허용된 libSystem 경계의 일부입니다.
  Windows는 자체 OS API를 사용합니다.
- 오류 처리는 타겟 ABI를 따라야 합니다. 예를 들어 Linux 시스템 콜 결과는
  음수 errno 값을 전달하며, macOS는 libSystem의 `__error`를 사용할 수
  있습니다.

## 4. 타겟 트리플 규율 {#4-the-target-triple-discipline}

생성된 코드의 플랫폼별 결정(시스템 콜 번호, 구조체 레이아웃, errno
진입점 및 호출 규약)은 반드시 **타겟** 트리플을 읽어야 합니다. 호스트
`#[cfg(target_os = "...")]` 결정이 요청된 타겟을 대신할 수 없습니다.

`crates/verum_codegen/src/llvm/target_triple.rs`는 정준적인 Linux /
Darwin / Windows 및 아키텍처 술어를 제공합니다. 링크 구성, 진입점 및
타겟 라이브러리는 동일한 타겟에 일치해야 합니다.

## 5. 검증 절차 {#5-verification-procedure}

정확한 CLI 다운로드 파일과 정확한 생성 프로그램을 **서로 다른 기준**으로
감사하십시오. 타겟, 빌드 구성 및 체크섬을 기록하십시오. 예:

```bash
# Linux: 바이너리를 실행하지 않고 검사합니다.
readelf -l ./verum          # 프로그램 인터프리터(있는 경우)
readelf -d ./verum          # NEEDED 공유 라이브러리(있는 경우)
readelf --version-info ./verum
nm -u ./verum               # 미정의 심볼; 방출된 오브젝트도 함께 검사

# verum build가 생성한 프로그램에 대해서도 반복합니다.
readelf -l ./program
readelf -d ./program

# macOS: 임포트된 라이브러리 및 프레임워크.
otool -L ./verum
otool -L ./program

# Windows: 임포트된 DLL.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

**생성된 Linux AOT 프로그램**의 경우, glibc/musl 및 의도하지 않은 런타임
라이브러리를 거부하십시오. **완전 정적 ELF** 주장은 추가로 프로그램
인터프리터가 없고 동적 라이브러리 의존성이 없음을 확인해야 합니다. 정적
링크만으로는 정적으로 링크된 libc가 없음을 배제할 수 없습니다. 심볼과
링크 입력도 함께 검사하십시오. 생성된 macOS 및 Windows 프로그램의 경우,
임포트 목록을 AOT 플랫폼 경계 및 명시적으로 요청된 기능 라이브러리와
비교하십시오.

**호스트 CLI**의 경우, 임포트 목록과 심볼 버전을 클린 지원 OS 설치
환경과 비교한 다음, 해당 기준선에서 호환성 테스트를 실행하십시오. Linux
glibc 심볼 요구 사항은 CLI libc 비의존 위반이 아니라 호환성 제약입니다.
OpenSSL, C++ 런타임 라이브러리 및 Windows CRT 구성 요소가 모든 설치
환경에 존재한다고 가정해서는 안 됩니다. 명시된 기준선에서 사용 가능 여부를
검증하고 없는 의존성은 패키징하거나 제거하십시오. libc 비의존 AOT 스모크
검사가 이 클린 호스트 테스트를 대체하지는 않습니다.

`scripts/ci/check_no_libc_link.sh`는 고유한 임시 작업 공간에서 **생성된
AOT 스모크 프로그램**을 빌드하거나, `--artifact PATH`로 기존 실행 파일을
검사합니다. 검사기는 호스트와 무관하게 아티팩트로부터 ELF, Mach-O 또는
PE를 선택합니다. 알 수 없는 임포트, 누락된 도구, 검사 실패, 잘못된 형식의
출력 및 지원되지 않는 형식은 비성공(non-success) 결과를 반환합니다. Linux
대조군은 동적 런타임이나 사용자 공간 로더를 전혀 허용하지 않으며, macOS
대조군은 정확히 libSystem만 허용하고, Windows 대조군은 kernel32/ntdll을
허용하며 지연 임포트(delayed imports)도 함께 검사합니다. 명시적
애플리케이션 FFI 또는 기능 라이브러리는 별도의 감사가 필요합니다.

회귀 테스트는 의존성 결정 및 스모크 격리를 다룹니다. 실제 ELF, PE 및
Mach-O 호스트 CLI 아티팩트 검사는 AOT 정책 아래에서 해당 의존성을
거부했으며, 생성된 Darwin 대조군은 통과했습니다. 의존성 검사는
아티팩트를 실행하지 않습니다. 이러한 검사가 정적 libc 부재, 완전한 런타임
커버리지 또는 Linux/Windows 실행을 입증하지는 않습니다. 호스트 CLI
호환성은 별도의 릴리스 요구 사항으로 남아 있습니다.

## 6. 구현 및 남은 검증 항목 {#6-implementation-and-remaining-checks}

Linux AOT 코드 생성은 타겟 인식 LLVM IR 및 Linux 시스템 콜을 통해 직접
로워링함으로써 여러 역사적 libc 누출을 제거했습니다:

- **Errno 및 프로세스/스레드 식별자**: Linux AOT는 glibc `__errno_location`,
  `getpid`, `gettid`를 피하고 음수 Linux 시스템 콜 반환값에서 직접
  errno를 도출하며 `SYS_getpid` / `SYS_gettid`를 직접 호출합니다.
- **수학 및 메모리 기본 요소**: 부동소수점 나머지(`fmod`)와 대량
  메모리/문자열 루틴(`memcpy`, `strlen`)은 libc 심볼을 임포트하는 대신
  자체 인라인 로워링이나 타겟 안전 LLVM 내장 함수를 사용합니다.
- **타겟 트리플 규율**: `verum_codegen` 전반의 플랫폼별 로워링 결정은
  `crates/verum_codegen/src/llvm/target_triple.rs`를 통해
  `module.get_triple()`을 읽어 크로스 컴파일 중 호스트
  `#[cfg(target_os = "...")]` 누출을 제거합니다.
- **숫자 포매팅**: 일반 정수 및 `Float` 출력은 자체 포매팅과 공통
  타겟 인식 라이터(writer)를 사용합니다. 집중된 생성 코드 검사는 혼합
  출력 순서, 아주 작거나 큰 유한 `f64` 값, 부호 있는 0, 부분 쓰기 및
  타겟 임포트를 다룹니다.

이러한 검사는 소스 로워링, LLVM/JIT 실행 및 방출된 오브젝트를 다루며,
완전한 CLI 실행 및 타겟 시스템 수락 검증은 별도로 남아 있습니다.

다음 항목에는 여전히 생성된 AOT 수락 검증이 필요합니다:

| 표면 | 현재 제한 사항 |
|------|----------------|
| 숫자 포매팅 | 기본 f64 출력과 float-to-text는 공유 자체 포매터를 사용합니다. 명시적 정밀도, 소스 전용 변환 및 나머지 표현 모드에는 별도의 의미론적 검사가 필요합니다. 포매팅 검사 성공이 모든 출력 또는 링커 경로를 인증하지는 않습니다. |
| 링커 폴백 | `crates/verum_codegen/src/link.rs`의 `NoLibcConfig::nostdlib_cc_driver_enabled`는 기본값이 비활성화입니다(`VERUM_NOSTDLIB_CC_DRIVER`를 통해 옵트인). 따라서 컴파일러 드라이버 폴백이 생성된 프로그램에 기본 런타임 라이브러리를 추가할 수 있습니다. 소스에 libc 비의존 구성이 존재한다는 사실이 모든 최종 링크가 이를 사용한다는 증거는 아닙니다. |

표준 라이브러리 터미널 경로(`core/term/raw/termios.vr` 및
`core/term/event/source.vr`)에는 `@ffi("libc")` 선언이 없습니다. Linux
터미널 제어는 직접 `ioctl` 시스템 콜(`core.sys.linux.syscall`)을 사용하고,
macOS는 문서화된 `libSystem` 경계(`core.sys.darwin.libsystem`)를 사용하며,
준비 상태 폴링(readiness polling)은 `core.sys.common` 및 Windows
`kernel32.dll`을 통해 라우팅됩니다.

아래의 호스트 표면에는 일괄적인 libc 비의존 금지가 아니라 **별도의
이식성 요구 사항**이 적용됩니다:

| 호스트 표면 | 검증해야 할 항목 |
|-------------|------------------|
| 배포된 CLI | 빌드 워크플로는 `--version`을 스모크 테스트하고 패키징된 실행 파일에서 외부 Git/OpenSSL 의존성을 확인합니다. 이 검사는 Linux 심볼 버전, Windows 런타임 가용성 또는 클린 OS에서의 실행을 인증하지 않습니다. [설치](../getting-started/installation.md#what-the-verum-binary-itself-links-against)에 아티팩트 검사 증거가 연결되어 있으며 필수 호환성 검사가 설명되어 있습니다. |
| 인터프리터 네트워킹 | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs`는 `std::net`과 libc 소켓 연산을 사용합니다. 이는 지원되는 OS 기준선과 AOT와의 API 동등성을 조건으로 허용된 호스트 구현 선택입니다. |
| 인터프리터 FFI | `crates/verum_vbc/src/ffi/platform/linux.rs`는 libc 동적 로딩 및 매핑 함수를 사용합니다. 해당 호스트 의존성과 명시적으로 요청된 외부 라이브러리는 자체 배포 검사가 필요하며, 암묵적인 AOT 런타임 의존성이 되어서는 안 됩니다. |

Linux 예외 로워링은 이제 LLVM SJLJ 내장 함수를 사용하며, Darwin은
libSystem의 `_setjmp` / `longjmp`를 사용합니다. 이로써 Linux 본문이
반드시 libc를 호출한다는 오래된 설명은 해소되었지만, 결과 아티팩트에는
여전히 자체 링크 및 실행 검사가 필요합니다.

AOT 스모크 프로그램이 통과하더라도 해당 프로그램의 검사된 경계만
입증됩니다. 다른 방출 경로에는 여전히 검사 및 실행 확인이 필요합니다.
완전한 AOT libc 비의존 적합성(conformance)은 아직 미완료 상태이며, CLI
이식성은 별도로 검증됩니다.

## 7. 담당자 및 메커니즘 {#7-owner-and-mechanism}

코드 생성 및 런타임 유지관리자는 엄격한 생성 AOT 경계와 소스 수준
C/C++ 중간 계층 금지 불변량을 담당합니다. 인터프리터 유지관리자는
티어 전반에 걸쳐 언어 및 플랫폼 연산 의미론을 보존해야 합니다. 릴리스
유지관리자는 클린 지원 OS 기준선과의 CLI 호환성을 담당합니다. 리뷰에서는
어느 아티팩트가 영향을 받는지 명시하고 해당 검사를 적용해야 하며, 두
요구 사항을 혼동하지 않고 AOT 위반과 호스트 패키징 결함을 명확히
구분해 유지해야 합니다.

## 8. 상호 참조 {#8-cross-references}

- [내장 함수, 값 복사 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts) — VBC 내장 함수 디스패치 권한, 반환 참조, 값 복사, FFI 바이트 버퍼 및 크로스 타겟 로워링
- [표준 라이브러리 → 내장 함수](/ko/docs/stdlib/intrinsics) — 컴파일러가 제공하는 VBC 내장 함수 표면
- [설치 및 배포 바이너리 의존성](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [아키텍처 → 컴파일 파이프라인](./compilation-pipeline.md)
- [아키텍처 → 코드 생성](./codegen.md)
- [아키텍처 → 런타임 티어](./runtime-tiers.md)
- [검증 → 코드 생성 증명](../verification/codegen-attestation.md)
