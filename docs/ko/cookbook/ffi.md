---
title: C 라이브러리 호출하기
description: 'extern "C" 블록, 경계 계약, 타입 마샬링.'
locale: "ko"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/ko/docs/cookbook/ffi"
---

# C 라이브러리 호출하기 {#calling-into-a-c-library}

Verum은 C와 직접 통신합니다. bindgen도, 자동 생성 래퍼도 필요 없습니다. 경계 계약을 한 번 작성하면 컴파일러가 이를 강제합니다.

## 빠른 시작 {#quick-start}

`extern "C"` 경계를 넘나들 수 있는 C-ABI 호환 `@repr(C)` 레코드(`CPoint`)를 정의하고 Verum에서 직접 실행합니다:

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

fn dot_c(a: &CPoint, b: &CPoint) -> Float64 {
    a.x * b.x + a.y * b.y
}

fn main() {
    let p = CPoint { x: 3.0, y: 4.0 };
    let q = CPoint { x: 2.0, y: 5.0 };
    assert_eq(dot_c(&p, &q), 26.0);
    print(f"ffi ok: dot={dot_c(&p, &q)}");
}
```

### 경계 정의 {#the-boundary}

다음과 같은 인터페이스를 노출하는 C 라이브러리 `libfoo.so`가 있다고 가정합니다:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Verum 래퍼는 다음과 같이 작성합니다:

`src/foo_bindings.vr`:

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
    fn foo_shutdown();
}

ffi FooC {
    @extern("libfoo.so")
    fn compute(xs: &[Float]) -> Result<Float, Error>;

    requires       xs.len() > 0;
    memory_effects = Reads(xs) + Allocates;
    thread_safe    = true;
    errors_via     = ReturnCode(result < 0);
    @ownership(borrow)

    @extern("libfoo.so")
    fn init() -> Result<(), Error>;
    @extern("libfoo.so")
    fn shutdown();
}
```

`ffi FooC { ... }` 블록은 **타입이 지정된(typed)** 래퍼이며, `extern "C"` 블록은 원시(raw) 바인딩입니다. 각 진입점은 `@extern`으로 소속 라이브러리를 명시하며, 함수 뒤에 이어지는 계약 절(contract clause)은 해당 함수에 귀속됩니다: `requires` / `ensures`, `memory_effects`, `thread_safe`, `errors_via`, `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

계약 절은 바로 위에 선언된 함수에 부착되므로, 함수 없이 절로 시작하는 블록은 파싱되지 않습니다. 절의 값은 검사됩니다: `thread_safe = 42`는 "expected 'true' or 'false'" 오류로 거부되며, `memory_effects = Zzz`는 "expected memory effect" 오류로 거부됩니다. 메모리 효과는 쉼표가 아니라 `+`로 결합합니다.

### 소규모 라이브러리를 위한 간단한 형식 {#simpler-form-for-small-libraries}

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_shutdown();
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
}

public fn foo_init_safe() -> Result<(), Error> {
    let rc = unsafe { foo_init() };
    if rc == 0 { Result.Ok(()) }
    else { Result.Err(Error.new(f"foo_init failed: {rc}")) }
}

public fn foo_compute_safe(xs: &[Float]) -> Result<Float, Error> {
    let mut out = 0.0;
    let rc = unsafe {
        foo_compute(
            xs.as_ptr() as *const Float,
            xs.len() as Int32,
            &mut out as *mut Float,
        )
    };
    match rc {
        0 => Result.Ok(out),
        n => Result.Err(Error.new(f"foo_compute: {n}")),
    }
}
```

### 타입 마샬링 {#type-marshalling}

| C 타입 | Verum 대응 타입 |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (또는 `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (C 문자열) | `*const Byte` + 명시적 길이; `Text.from_utf8`를 통해 `Text`로 변환 |
| `const T *` (배열) | `*const T` + 별도 길이 |
| `T *` (출력 매개변수) | `*mut T` |
| `void *` | `*const Byte` 또는 불투명(opaque) 타입 |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (명시적 `= N` 판별자(discriminant)는 파싱되지만 폐기됩니다; 사용자 지정 C 열거형 값에는 `Int32` 상수를 사용하십시오) |

### 문자열 {#strings}

C 문자열은 널(null) 문자로 종료됩니다. C로 전달하려면 다음과 같이 작성합니다:

`to_c_string` 헬퍼 함수는 없으며, 표준 라이브러리에서는 버퍼를 직접 구성합니다(`core/sys/fs_watch.vr`를 참고하십시오):

```verum
fn nul_terminate(t: &Text) -> List<Byte> {
    let mut out = List.with_capacity(t.len() + 1);
    for b in t.clone().into_bytes().iter() { out.push(*b); }
    out.push(0);
    out
}

let c_string = nul_terminate(&"hello");
unsafe { c_fn(c_string.as_ptr()); }
```

C에서 문자열을 받으려면 다음과 같이 작성합니다:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // 길이를 알아야 합니다: C는 슬라이스가 아니라 포인터를 반환합니다.
    // 라이브러리가 길이를 알려주지 않는다면 `strlen`으로 구한 뒤 디코딩합니다.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr은 빌려온(borrowed) 포인터이므로, C가 소유권을 갖는다면 해제하지 마십시오.
}
```

### 구조체 — `@repr(C)` {#structs-repr-c}

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

@ffi("libgeom.so")
extern "C" {
    fn distance(a: *const CPoint, b: *const CPoint) -> Float64;
}

let a = CPoint { x: 0.0, y: 0.0 };
let b = CPoint { x: 3.0, y: 4.0 };
let d = unsafe { distance(&a as *const CPoint, &b as *const CPoint) };     // 5.0
```

`@repr(C)`는 다음을 보장합니다:
- 필드 순서 = 선언 순서.
- 패딩이 C ABI와 일치.
- `Copy` 타입에 태그 비트가 없음.

원시 타입을 감싸는 투명한 뉴타입(transparent newtype)에는 `@repr(transparent)`를 사용합니다.

### 콜백 {#callbacks}

macOS에서 libSystem의 `bsearch`는 두 요소 주소를 비교하는 비교기(comparator)를 받습니다. 외래 함수에 콜백 타입을 선언하고 Verum 비교기의 이름을 전달하십시오. 각 요소는 선언된 너비를 사용하여 로드합니다.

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

이 두 호출은 각 검색 동안 키와 배열의 저장 공간이 살아 있도록 같은 함수 안에 배치합니다.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

첫 번째 조회는 값이 41인 요소를 가리키는 포인터를 반환합니다. 두 번째 조회는 32가 존재하지 않으므로 널 포인터를 반환합니다. 비교기는 각 호출 중에 동기적으로 실행됩니다.

### 링크 {#linking}

`@ffi("libfoo.so")`와 `@extern("libfoo.so")`에 지정한 라이브러리 이름이
선언 위치에서 외래 라이브러리를 식별합니다. `verum.toml`에는
`[ffi.<name>]` 테이블이 없습니다 — 추가 네이티브 라이브러리 검색 경로와 링커
인자는 `verum.toml`의 `[linker]` 아래에 전달하십시오(또는 `verum build` 실행 중
플랫폼 링커 환경을 통해 전달하십시오).

### 불투명 핸들 {#opaque-handles}

불투명한 `void *` 포인터를 반환하는 C API는 `@repr(transparent)` 뉴타입으로
`*mut Byte`를 감쌉니다:

```verum
@repr(transparent)
type FooHandle is (*mut Byte);

@ffi("libfoo.so")
extern "C" {
    fn foo_new() -> FooHandle;
    fn foo_free(h: FooHandle);
    fn foo_use(h: FooHandle, x: Int) -> Int;
}

public type Foo is { h: FooHandle };

implement Foo {
    public fn new() -> Foo { Foo { h: unsafe { foo_new() } } }
    public fn use_(&self, x: Int) -> Int { unsafe { foo_use(self.h, x) } }
}

implement Drop for Foo {
    fn drop(&mut self) { unsafe { foo_free(self.h); } }
}
```

### 주의사항 {#pitfalls}

- **FFI 경계를 넘어 패닉(panic)을 전파하지 마십시오.** `extern "C" fn` 본문을 `try { ... } recover { _ => sentinel_error_code }`로 감싸십시오.
- **C 코드 내부에 참조를 저장하지 마십시오.** C는 CBGR(권한 기반 세대 참조)을 알지 못합니다. 전달된 모든 Verum 참조는 C 측에서 사실상 `&unsafe T`가 됩니다.
- **널 포인터**: 항상 확인하십시오. 역참조하기 전에 `ptr.is_null()`을 사용하십시오.
- **크기**: Verum의 `Int`는 기본적으로 64비트이지만, C의 `int`는 32비트입니다. 시그니처에서는 `Int32`를 명시적으로 사용하십시오.
- **정렬(alignment) 및 패킹(packing)**: C 구조체가 패킹되어 있다면 `@repr(packed)`를 사용하십시오. 그렇지 않으면 표준 정렬을 가정합니다.

### 참고 항목 {#see-also}

- **[언어 → FFI](/ko/docs/language/ffi)** — 전체 경계 계약 문법.
- **[intrinsics → memory](/ko/docs/stdlib/intrinsics#memory)** — 원시 포인터 연산.
- **[sys](/ko/docs/stdlib/sys)** — V-LLSI 시스템 콜 계층(더 큰 규모의 FFI 예제).
