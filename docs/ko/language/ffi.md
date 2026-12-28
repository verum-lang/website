---
sidebar_position: 19
title: FFI
description: "Verum 문서: FFI."
locale: "ko"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/ko/docs/language/ffi"
---

# 외부 함수 인터페이스(FFI) {#foreign-function-interface}

Verum은 C와 대화합니다. 모든 FFI 경계는 C ABI를 사용합니다 — C++도 아니고, Rust의 `extern "Rust"`도 아니며, 마샬링(marshalling)을 숨기는 고수준 바인딩도 아닙니다. 이것이 상호 운용에 적용된 **의미적 정직성(semantic honesty)**입니다. 경계는 시스템 수준의 계약이며, Verum은 그렇지 않은 척하지 않습니다.

## 빠른 시작 {#quick-start}

`extern "C"` 경계를 넘을 수 있도록 고정 너비 FFI 필드(`Int64`, `Float64`)를 갖춘 C ABI 호환 `@repr(C)` 레코드(`CMetrics`)를 정의합니다:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## `extern "C"` 블록 {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Verum에서 사용할 수 있는 C 함수를 선언합니다. 이 선언들은 코드를 생성하지 않으며, 외부 심볼의 시그니처를 기술합니다.

:::caution{title="Text는 C 문자열이 아닙니다"}

가변 인자 호출은 동작합니다 — `snprintf(buf, 32, fmt, 42)`는 두 계층 모두에서 `2`를 반환하고 `42`를 기록합니다 — 하지만 위 포맷 인자는 C의 `const char *`이며, `Text.as_ptr()`는 그런 포인터를 주지 않습니다. `Text`는 종료 문자(null terminator) 없이 길이 접두사(length-prefixed) 방식을 쓰므로, 피호출자는 힙의 어딘가에서 0 바이트를 찾을 때까지 끝을 지나쳐 계속 읽게 됩니다.

실패 여부는 인접한 힙 메모리에 따라 달라지므로 놓치기 쉽습니다. 길이가 같은 문자열이라도 메모리에서 바로 뒤에 어떤 바이트가 오는지에 따라 다르게 동작할 수 있습니다:

```
"%ld"      뒤에 0이 오면 성공      "%d"       뒤에 0이 오면 성공
"%ld-x"    뒤에 0이 오면 성공      "abcde"    뒤에 0이 오면 성공
"%ld-%ld"  끝을 지나쳐 인접 바이트까지 읽음
```

명시적인 `0` 바이트를 넣어 C 문자열을 직접 구성하거나, 피호출자가 길이를 함께 받는다면 바이트 슬라이스와 길이를 같이 전달하세요.

:::

:::note{title="가변 인자 꼬리 부분의 비트 폭"}

가변 인자 꼬리 부분의 인자들은 선언된 타입이 없으므로 Verum 자체의 비트 폭으로 전달됩니다: `Int`는 64비트, `Float`는 64비트입니다. 이는 `%ld`, `%lld`, `%f`, `%p`가 읽는 폭과 일치합니다. 반면 32비트를 읽는 `%d`와는 일치하지 **않으며**, 이때 잘림(truncation)은 아무 경고 없이 조용히 일어납니다:

```
%d   4294967338 전달 시   42 출력
%ld  4294967338 전달 시   4294967338 출력
```

64비트 지정자를 사용하거나, 호출 전에 값을 직접 좁혀(narrow) 전달하세요.

:::

## 호출 규약 {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

호출 규약: `C`, `stdcall`, `fastcall`, `sysv64`, `system`, `interrupt`, 그리고 `naked`(어셈블리 상호 운용용).

## Verum을 C에 노출하기 {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

`@extern("C") public fn`은 C 링키지(linkage)로 방출됩니다. 이름은 유효한 C 식별자여야 합니다.

## 경계 계약 {#boundary-contracts}

모든 FFI 경계는 단순한 타입뿐만 아니라 보장을 담은 경계 계약을 선언해야 합니다:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

계약 구성 요소:

- **`requires`** — 호출자가 반드시 보장해야 하는 선행 조건(precondition)입니다.
- **`ensures`** — 라이브러리가 약속하는 후행 조건(postcondition)입니다.
- **`memory_effects`** — 호출이 읽고, 쓰고, 할당하고, 해제하는 대상입니다. 옵션:
  - `Pure` — 메모리 부수 효과 없음(읽기, 쓰기, 할당 또는 해제 없음).
  - `Reads(path, ...)` — 지정된 메모리 영역에서 읽음(실제 파서는 쉼표로 구분된 경로들을 허용하며, `grammar/verum.ebnf`에는 단일 경로 기본 형태가 명시되어 있습니다).
  - `Writes(path, ...)` — 지정된 메모리 영역에 씀.
  - `Allocates` — 새 힙 메모리를 할당함(호출자가 소유권을 가짐).
  - `Deallocates(path)` — `path`의 메모리를 해제함.
  - `+`로 조합 가능: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — 불리언. 외부 동기화 없이 동시에 호출해도 안전한지 여부입니다.
- **`errors_via`** — 오류가 보고되는 방식:
  - `None` — 실패하지 않음.
  - `Errno` — 스레드 지역 `errno`.
  - `ReturnCode(pattern)` — 센티널(sentinel) 반환값. 실제 파서는 `grammar/verum.ebnf`의 패턴 형태와 함께 `ReturnCode(result < 0)`("음수 반환값이 오류")과 같은 비교 표현식도 허용합니다.
  - `ReturnValue(expr)` — 호출이 구별되는 특정 값을 반환하며, `expr`과 같으면 오류가 신호된 것입니다. 선택적 `with Errno` 접미사는 `errno`가 오류 코드를 담고 있음을 나타냅니다: `ReturnValue(0) with Errno`(또는 포인터 반환의 경우 `result.is_null()` 확인).
  - `Exception` — FFI 오류 프로토콜 문법에서의 외부 언와인드(unwind)/예외 경계(`extern "C++"` 자체는 지원되지 않으므로 C++ 라이브러리는 `extern "C"` 심(shim)으로 감싸야 합니다).
- **`@ownership(...)`** — 경계에 대한 단일 소유권 모드를 선언합니다:
  - `transfer_to = "caller"` — 호출이 소유된 리소스를 반환하며, 호출자가 이를 해제해야 합니다.
  - `transfer_from = "caller"` — 호출이 인자의 소유권을 가져가며, 호출자는 더 이상 이를 사용할 수 없습니다.
  - `borrow` — 소유권 변화 없음; 호출자가 소유권을 유지합니다.
  - `shared` — 양쪽 모두 참조 카운트된 뷰를 유지합니다.

이 계약들은 모든 호출 지점에서 SMT 의무가 됩니다.

## 원시 포인터 {#raw-pointers}

```verum
*const T            // 불변 원시 포인터
*mut T              // 가변 원시 포인터
*volatile T         // volatile 읽기
*volatile mut T     // volatile 쓰기
```

- 역참여(dereference)는 `unsafe`입니다.
- 원시 포인터는 널일 수 있습니다 — `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()`로 생성하고 `ptr.is_null()`로 검사합니다(Verum에는 `null` 키워드가 없습니다).
- CBGR(권한 기반 세대 참조) 보호가 없습니다 — 순수한 주소일 뿐입니다.
- **포인터 별칭에 대한 가변 출력 매개변수(out-parameter)**: 타입이 원시 포인터 별칭(`type Handle is *mut Byte;` 또는 `PthreadT` 등)인 가변 지역 변수 또는 매개변수에 `&mut handle as *mut Handle`을 취하면, 저장된 포인터 값이 아니라 해당 바인딩의 스택 슬롯 주소를 가리킵니다. 출력 매개변수(`*mut Handle`)를 채우는 C 함수는 Tier 0 및 Tier 1 AOT 모두에서 새 핸들을 호출자의 바인딩에 직접 기록하며, 불변 대여(`&ptr`)는 계속해서 읽기 전용 접근을 강제합니다.

## 레이아웃 {#layout}

FFI 경계를 넘나드는 타입은 안정적인 레이아웃을 가져야 합니다. `@repr(C)`를 사용하세요:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // null 종료 UTF-8
    padding: [UInt8; 4],
};
```

`@repr(C)` 레코드 및 extern에서 참조되는 레코드 내부의 인라인 고정 크기 배열 필드 `[T; N]`은 레코드의 배열 및 중첩 배열을 포함하여 소스 컴파일과 직렬화된 VBC(Verum 바이트코드) 와이어 형식 모두에서 정확한 C ABI 크기, 정렬 및 요소 저장 공간을 유지합니다. 레이아웃 해석은 `extern "C"` 및 `ffi` 블록뿐만 아니라 선언된 타입 별칭(`type CcBytes is [Byte; 20];`), 투명한(transparent) 단일 필드 뉴타입(`type Handle is (*mut Byte);`), 명시적 정수 표현을 가진 단위 열거형(`@repr(UInt8)`, `@repr(Int32)` 및 기타 고정 폭 정수 표현), 중첩된 인라인 모듈, 단일 함수 `@ffi("...") extern fn` 선언을 통해서도 확장됩니다.

인터프리터는 선언된 C 레이아웃과 실제 Verum 요소 저장소 사이를 양방향으로 마샬링하며, 인라인 고정 배열은 포인터로 대체되지 않고 레코드 내부에 직접 배치됩니다.

레이아웃 검증은 포인터 크기의 필드를 몰래 만들어 내는 대신 컴파일 타임에 안전하게 실패(fail closed)합니다:

- 배열 크기는 레이아웃 크기 제한 내의 양의 상수로 해석되어야 하며, 집합체 중첩과 별칭 확장은 깊이가 제한됩니다(최대 8단계).
- 지원되지 않는 비-C 필드 타입 — `Tuple`, 크기가 지정되지 않은 `Slice`, `Text`, 제네릭 타입, 해석되지 않은 타입 경로, 명시적 정수 `@repr(...)`가 없는 합 타입, 순환하거나 너무 깊은 타입 별칭, 재귀적인 값 전달 레코드 — 은 컴파일 타임 오류입니다.
- 고정 배열 `[T; N]`은 (직접이든 타입 별칭을 통해서든) 외부 함수 시그니처에서 값으로 전달되거나 반환될 수 없습니다. 대신 포인터나 참조를 전달하세요: `&[T; N]`, `&mut [T; N]`, `&unsafe [T; N]`, `*const [T; N]`, `*mut [T; N]`은 유효한 포인터 매개변수로 유지됩니다.

64비트 ARM 및 x86 타깃에서 AOT 호출자는 불리언 및 정수 필드로 구성된 지역에서 생성된 평면 `@repr(C)` 레코드를 고정 시그니처 외부 함수에 빌려줄 수 있습니다. 컴파일러는 각 필드를 선언된 C 오프셋에 배치합니다. 가변 매개변수의 경우 호출 후 필드를 다시 복사합니다. 예를 들어 Darwin `kevent`는 4바이트가 들어 있는 파이프에 대해 사용 가능한 4바이트를 보고하며, 부호 있는 필터와 전체 포인터 크기의 사용자 값이 호출자에게 전달됩니다.

네이티브 AOT 백엔드는 레코드의 할당을 식별하고 선언된 필드 이름 및 타입을 일치시킬 수 있어야 합니다. 네이티브 하향(lowering)은 원시 Verum 객체 헤더를 전달하는 대신, 값으로 반환되는 집합체, 필드 어댑테이션이 필요한 값 전달 집합체 매개변수, 어댑테이션되지 않은 가변 인자 또는 간접 집합체 호출, 알 수 없는 저장소를 가진 레코드, 그리고 변환이 필요한 인라인 배열이나 중첩 레코드를 가진 레이아웃에 대해 안전하게 실패합니다.

뉴타입 래퍼에는 `@repr(transparent)`를 사용하세요:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## 문자열 상호 운용 {#string-interop}

C 문자열은 `*const Byte`(null 종료)입니다. Verum에는 `from_c_str`이 없습니다. 포인터는 슬라이스가 아니므로 길이를 제공하고 명시적으로 디코딩해야 합니다.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8`은 `Result<Text, Utf8Error>`를 반환합니다 — 유효성 검사는 변환 도중 보이지 않게 일어나는 일이 아니라 여러분이 직접 처리하는 값입니다. 대신 `Text.from_utf8_lossy`는 대체 문자로 치환합니다. null 종료되지 않은 원시 바이트 시퀀스에는 `&unsafe [Byte]`를 사용하세요.

## 콜백 {#callbacks}

`extern "C"` 선언의 함수 타입 매개변수에 이름 있는 Verum 함수를 전달할 수 있습니다. 네이티브 컴파일러는 매개변수 및 결과 타입을 사용해 C 진입점을 생성합니다. 다음 비교기는 살아 있는 바이트를 가리키는 두 포인터를 받아 음수, 0 또는 양수의 `Int32`를 반환합니다.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

콜백은 원시 포인터와 지원되는 스칼라 값을 받을 수 있습니다. 인자와 반환값은 선언된 C 시그니처와 일치해야 합니다. 네이티브 진입점은 프로그램 전체 수명(lifetime)을 가집니다. 호출자는 각 호출 동안 포인터를 통해 접근되는 모든 데이터를 계속 살아 있게 유지해야 합니다. 캡처된 상태, 런타임 컨텍스트, 비동기 함수, 예외를 던지는(`throws`) 시그니처, 값으로 전달되는 집합체는 다른 인터페이스가 필요합니다.

## 빌드 시스템 통합 {#build-system-integration}

`Verum.toml` (소문자 `verum.toml`도 레거시 폴백으로 허용됩니다):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

복잡한 설정에는 빌드 스크립트를 사용하세요. **[빌드 시스템](/ko/docs/tooling/build-system)**을 참조하세요.

## Verum이 하지 않는 것 {#what-verum-does-not-do}

- **bindgen 없음**: Verum은 C 헤더에서 FFI 바인딩을 자동 생성하지 않습니다. C 라이브러리를 바인딩하는 것은 의도적인 계약 작성 행위입니다.
- **`extern "C++"` 없음**: ABI가 천차만별인 C++은 범위 밖입니다. C++은 C 심(shim)으로 감싸세요.
- **자동 마샬링 없음**: `Text`가 조용히 `char*`가 되지 않습니다. 변환은 직접 작성합니다.

## 실전 예제 — 최소 `libsodium` 바인딩 {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// FFI 바이트 버퍼는 반드시 `List<Byte>.as_mut_ptr()`가 아니라
// 패킹된 `[Byte; N]` 배열(또는 패킹된 바이트 저장소가 뒷받침하는
// 서브슬라이스 `&[Byte]` / `&mut [Byte]`)로 C 경계를 건너야 합니다.
// `List<Byte>`는 연속된 `uint8_t` 바이트가 아니라 8바이트 NaN-boxed 슬롯을 저장하기 때문입니다.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

모든 unsafe 블록은 범위가 좁게 제한되며, 경계 계약은 라이브러리가 읽고 쓰는 대상을 고정하고, SMT는 각 호출 지점에서 `requires`를 해소합니다. 경계 너머의 오류 변환을 포함한 전체 안내는 **[쿡북 → FFI](/ko/docs/cookbook/ffi)**를 참조하세요.

## 참고 {#see-also}

- **[쿡북 → FFI](/ko/docs/cookbook/ffi)** — 경계 너머 오류 변환을 포함한 종단 간(end-to-end) 안내.
- **[언어 → 어트리뷰트](/ko/docs/language/attributes)** — `@extern`, `@repr`.
- **[표준 라이브러리 → sys](/ko/docs/stdlib/sys)** — 동일한 FFI 메커니즘을 사용하는 V-LLSI 커널 부트스트랩 계층.
- **[아키텍처 → 코드 생성](/ko/docs/architecture/codegen)** — LLVM 백엔드가 FFI 트램펄린을 방출하는 방식.
