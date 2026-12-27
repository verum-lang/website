---
sidebar_position: 7
title: 스크립트 모드
description: "보일러플레이트 없는 단일 파일 Verum 스크립트, 인라인 평가, 온디맨드 프렐류드, 종료 코드 전파, 세분화된 권한, 인터프리터 및 네이티브 AOT 실행을 다룹니다."
locale: "ko"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/ko/docs/getting-started/script-mode"
---

# 스크립트 모드 {#script-mode}

Verum 스크립트는 최상위 문장(top-level statement)을 포함하는 단일 `.vr` 파일입니다.
`verum.toml`, 명시적 `fn main()`, 또는 반복적인 `mount` 보일러플레이트 없이도
언어의 전체 타입 시스템, 메모리 모델, 표준 라이브러리를 그대로 사용합니다.

이 페이지에서는 스크립트 모드가 지원하는 기능, Verum 스크립트를 작성하고 실행하는 방법,
그리고 파서, CLI, 런타임이 강제하는 계약을 설명합니다.

---

## 빠른 시작 {#quick-start}

이 독립 실행형 파일을 `squares.vr`로 저장한 뒤 `verum run squares.vr`로
바로 실행해 보세요. `Verum.toml` 매니페스트는 필요하지 않습니다:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## 소스 형태와 실행 백엔드 {#two-execution-roles-three-invocation-modes}

Verum은 `.vr` 소스 파일이 수행할 수 있는 두 가지 **역할**을 구분합니다.

- **Verum 애플리케이션**은 `fn main()`을 선언하며 스크립트 헤더가 없습니다.
  인터프리터(`verum run file.vr`)에서 실행되거나 네이티브 바이너리(`verum run --aot file.vr` / `verum build file.vr`)로 컴파일됩니다.

- **Verum 스크립트**는 바이트 0 위치의 `#!` 셔뱅(UTF-8 BOM 허용) 또는 인라인
  PEP-723 스타일의 `// /// script` 메타데이터 블록으로 시작합니다. 최상위 문장은
  합성된 진입 래퍼(synthesised entry wrapper)를 통해 소스 순서대로 실행됩니다.
  셔뱅 실행 파일이 명시적 진입 함수를 선호하는 경우, 스크립트는 최상위 문장 없이
  `fn main()`을 선언할 수도 있습니다.

실행 백엔드는 해당 진입점이 VBC(Verum 바이트코드) 인터프리터(Tier 0)에서 실행될지,
아니면 컴파일된 네이티브 바이너리(Tier 1 AOT)로 실행될지를 선택합니다.

| 백엔드 | 소스 형태 | 호출 방식 | 신호 |
|---|---|---|---|
| **인터프리터** | 애플리케이션 | `verum run file.vr [-- args…]` | `fn main()` (동기 또는 비동기) |
| **AOT** | 애플리케이션 | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **인터프리터** | 스크립트 | `verum file.vr [args…]` *또는* `./file.vr` | 바이트 0 위치의 `#!` 셔뱅 |
| **인터프리터** | 스크립트 | `verum run [--interp] file.vr [-- args…]` | `#!` 또는 `// /// script` |
| **AOT** | 스크립트 | `verum run --aot file.vr [-- args…]` | `#!` 또는 `// /// script` |
| **독립 실행 바이너리** | 스크립트 | `verum build file.vr` | `#!` 또는 `// /// script` |
| **인라인 / 표준 입력** | 스크립트 | `verum -e '<code_or_expr>'` / `verum -` | 암묵적 스크립트 모드 |
| **감시 모드** | 스크립트 | `verum watch file.vr [--aot] [--clear] [-- args…]` | 저장 시 재실행 |

셔뱅이 없는 `.vr` 파일은 단순 축약형인 `verum file.vr`을 사용할 수 없습니다.
이를 단독으로 호출하면 다음과 같은 직접적인 복구 안내가 출력됩니다.

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## 첫 번째 스크립트 {#your-first-script}

다음 내용을 `hello.vr`로 저장하고 실행 가능하게 만듭니다.

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # OS 셔뱅 실행
verum hello.vr              # 축약 호출 (Tier 0, 캐시된 VBC)
verum run --aot hello.vr    # 네이티브 바이너리 (Tier 1, execve를 사용한 캐시된 AOT)
verum build hello.vr        # 독립 네이티브 실행 파일
```

(`verum build`에서 `-o <FILE>`은 `--emit-obj` 또는 `--emit-asm`으로 최종 산출물을
내보낼 때만 사용하며, 독립 네이티브 실행 파일을 빌드할 때는 `verum build`가
출력하는 기본 출력 경로에 기록됩니다.)

컴파일된 바이트코드는 `~/.verum/script-cache/`에 캐시되며(LZ4 압축 및 자동 LRU 제거 적용),
컴파일된 네이티브 바이너리는 `~/.verum/script-aot-cache/`에 캐시됩니다. 두 캐시 모두
진입 소스, 컴파일러 식별자, 실행 플래그, 권한 정책, 언어 기능, 내장 표준 라이브러리 다이제스트,
그리고 모든 전이적(transitive) 로컬 의존성을 해시합니다.

---

## 인라인 평가와 표준 입력(stdin) {#inline-eval-and-stdin}

간단한 한 줄 명령과 셸 파이프라인을 위해서는 `-e` / `--eval`로 코드를 직접 전달하거나
`-`를 통해 소스를 파이프합니다.

```bash
verum -e '21 * 2'                        # 순수 표현식은 자동 출력됨: 42
verum -e 'let x = 21; print(x * 2)'      # 다중 문장 스크립트는 그대로 실행됨
echo 'print(f"sum={6 * 7}");' | verum -  # 표준 입력에서 스크립트 읽기
```

인라인 `-e`와 `-` 호출은 임시 파일을 만들거나 디스크 상의 스크립트 캐시를 오염시키지 않고
메모리 내에서 실행되며, 현재 작업 디렉터리에 `verum.toml`이 있는지 여부와 관계없이
`<eval>` 또는 `<stdin>` 기준으로 정확한 1-기반 줄 번호를 보고합니다.

---

## 보일러플레이트 없는 온디맨드 스크립트 프렐류드 {#script-prelude}

스크립트는 일상적인 스크립팅 작업을 위해 보일러플레이트 `mount` 선언을 작성할 필요가 없습니다.
스크립트가 다음의 바인딩되지 않은 식별자를 참조하면, 컴파일러는 실제로 사용된 정확한
선택적 `mount` 선언만 자동으로 주입합니다. 사용하지 않는 모듈에 대한 오버헤드는 없으며,
라이브러리 `core.prelude`를 오염시키지도 않습니다.

- **프로세스 및 환경**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **파일 및 경로**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **데이터, 텍스트 및 셸**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **시간 및 HTTP**: `Duration`, `Instant`, `Http1Client`

사용자 선언, 명시적 `mount` 문, 최상위 `let` 바인딩은 항상 우선권을 가지며
프렐류드 이름을 깔끔하게 가립니다(shadow).

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## 최상위 문장, `?` 전파 및 `sh#` 리터럴 {#top-level-statements}

스크립트 모드 내부에서는 문장과 선언을 소스 순서대로 자유롭게 섞어 사용할 수 있습니다.

```verum
#!/usr/bin/env verum

// 1. let 바인딩과 최상위 `?` 오류 전파 (Result 또는 Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. ${expr}에 자동 POSIX 이스케이프가 적용되는 셸 명령 리터럴.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. 최상위 defer / errdefer 및 unsafe 블록.
defer print("(cleanup ran)");

// 4. 문장과 함께 사용하는 보조 함수 선언.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **최상위 `?`**: 스크립트에서 반환 타입을 선언하지 않고도 `Result<T, E>`와 `Maybe<T>`
  모두에 동작합니다. `Err(e)` 또는 `None`이 발생하면 Tier 0과 Tier 1 AOT 모두 오류 페이로드를
  `stderr`에 출력하고 0이 아닌 종료 상태로 종료합니다.
- **범위 지정 `await` 감지**: 스크립트는 최상위 수준에 `await`가 나타날 때만 비동기가 됩니다.
  `async { ... }` 블록, 클로저, 또는 `async fn` 선언 내부에 중첩된 `await`는 최상위 스크립트를
  비동기로 강제하지 않습니다.
- **셸 리터럴 (`sh#"..."`)**: 모든 `${expr}` 보간은 `ShellCommand`를 구성하기 전에
  `Escaper.posix`를 통해 자동으로 셸 이스케이프됩니다. 신뢰할 수 있는 셸 구문을 의도적으로
  삽입(splicing)할 때만 `$unsafe{expr}`을 사용하십시오.

---

## 종료 코드 {#exit-codes}

스크립트의 꼬리(tail) 값은 Tier 0과 Tier 1 AOT에서 동일하게 프로세스 종료 상태를 제어합니다.

### 규칙 1 — 꼬리 `Int` 값이 종료 코드가 됩니다 {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### 규칙 2 — 꼬리 `Bool` 값은 Unix 관례를 따릅니다 {#rule-2-tail-bool-follows-unix-convention}

`true`는 `0`(성공)으로 종료되고, `false`는 `1`(실패)로 종료됩니다.

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### 규칙 3 — 그 외의 모든 값은 `0`으로 종료됩니다 {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text`, 그리고 구조화된 값들은 스크립트가 패닉을 일으키거나,
`?`로 실패를 전파하거나, `exit(code)`를 호출하지 않는 한 `0`으로 종료됩니다.

---

## 인라인 메타데이터(`// /// script`)와 `[profile]` {#frontmatter}

스크립트는 선택적 셔뱅 바로 뒤(또는 셔뱅이 없는 파일의 맨 위)에 `// /// script` … `// ///`
줄 주석 형태로 TOML 메타데이터를 내장할 수 있습니다.

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

인식되는 필드는 다음과 같습니다.

- `verum`: 최소 Verum 툴체인 버전 요구 사항(semver 사양, 실행 전 확인).
- `dependencies`: 축약형(`"json@1"`) 또는 전체 테이블 형식(`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`)의
  인라인 cog 의존성입니다. 로컬 `path` 의존성은 `verum lsp`에서도 자동으로 해석되어
  호버(hover), 자동 완성, 진단, 정의로 이동 기능을 제공합니다.
- `permissions`: 런타임이 강제하는 세분화된 기능(capability) 권한 부여입니다.
- `edition`: 언어 에디션 문자열(정보 제공용).
- `[profile]`: 스크립트별 실행 기본값(`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  `tier = 1`을 설정하면 `--aot`를 전달하지 않아도 캐시된 Tier 1 AOT 실행이 자동으로 선택됩니다.
- `[run]`: `default-permissions = [...]`을 포함한 런타임 기본값으로,
  `permissions` 및 CLI `--allow` 플래그와 함께 병합됩니다.

---

## 감시 모드 {#watch-mode}

파일이나 형제 `.vr` 파일이 변경될 때마다 독립 실행형 스크립트를 자동으로 다시 실행하려면
`verum watch`를 사용하십시오.

```bash
verum watch deploy.vr --clear               # Tier 0 인터프리터
verum watch bench.vr --aot -- --iterations 5 # 인자가 전달되는 Tier 1 AOT
```

---

## 검증된 언어에서 스크립트를 쓰는 이유 {#why-scripts-in-a-verified-language}

Verum 스크립트는 컴파일된 애플리케이션과 동일한 보장을 상속받습니다.

- **정제 타입**: `let port: Int { self >= 1024 && self <= 65535 } = …`는
  스크립트가 I/O를 수행하기 전에 검사됩니다.
- **메모리 안전성**: 3계층 CBGR(권한 기반 세대 참조, **Capability-Based Generational
  References**)이 `< 15 ns` 검사 예산으로 기본 `&T` 참조를 보호하며,
  `&checked T`는 `0 ns` 오버헤드로 정적으로 안전성이 검증됩니다.
- **계산 속성과 명시적 컨텍스트**: 컴파일 타임 속성(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`)과
  명시적 `using [...]` 의존성 컨텍스트가 스크립트와 바이너리에서 동일하게 작동합니다.
- **전체 표준 라이브러리**: JSON, TOML, HTTP, SQLite, 정규식, glob, 셸 DSL,
  구조적 동시성 너서리(nursery)를 별도 설정 없이 바로 사용할 수 있습니다.
- **동일한 형식 검증기**: 스크립트 내부의 함수에 `@verify(formal)`을 추가하면
  라이브러리를 감사하는 것과 동일한 검증 파이프라인이 스크립트의 계약을 검증합니다.

---

## 권한으로 스크립트 샌드박싱하기 {#sandboxing-scripts-with-permissions}

CLI는 런타임 및 네이티브 게이트 전반에 걸쳐 명시적 권한 부여를 강제합니다.
프론트매터 `permissions`도 없고 CLI 권한 플래그도 없는 소스는 제한 없는 실행 상태를 유지합니다.
명시적인 `permissions = []`, `default-permissions = []`, 또는 `--deny-all`은 부여된 권한이
하나도 없는 전면 거부(deny-all) 정책을 설정합니다.

### 권한 부여 선언하기 {#declaring-grants}

각 권한 부여는 **종류(kind)**와 선택적인 쉼표 구분 **대상 목록(target list)**을 가집니다.

| 종류 | 의미 | 대상 지정 가능 여부 |
|---|---|---|
| `fs:read` | 파일 및 메타데이터 읽기 | 가능 (`fs:read=./data`) — 어휘적 `..` 정규화가 적용된 경로 접두사 |
| `fs:write` | 파일 쓰기, 생성, 이름 변경 또는 삭제 | 가능 (`fs:write=./out`) — `fs:read`와 분리됨 |
| `net` | TCP/UDP/HTTP 아웃바운드 및 수신 대기 | 가능 (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | 환경 변수 읽기, 열거(`env.vars()`), 변경 | 가능 (`env=PATH,APP_MODE`) |
| `run` | 하위 프로세스 및 셸 명령 생성 | 가능 (`run=git`, `run=/usr/bin/env`) |
| `ffi` | 원시 FFI / 시스템 콜 경계 | 가능 (심볼 이름) |
| `time` | 특권 시계(clock) 변경 | 불가 (포괄 권한만 가능) |
| `random` | 호스트 CSPRNG 시딩 | 불가 (포괄 권한만 가능) |

파일 시스템 권한은 엄격한 읽기-쓰기 분리와 어휘적 경로 정규화를 강제합니다.
`fs:read=./data`를 부여하면 `./data/file.txt` 읽기는 허용되지만 `./data/file.txt` 쓰기는 거부되며,
`./data/../secret.txt`와 같은 경로 순회(traversal) 탈출도 차단됩니다. 환경 권한은
`env.vars()` 열거를 필터링하고 읽기(`var`, `var_opt`)와 변경(`set_var`, `remove_var`)을 모두 제어합니다.

### CLI 재정의 {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # 읽기 전용 접두사 권한 추가
verum run --allow=env=APP_MODE script.vr      # 단일 환경 키 권한 부여
verum run --deny-all script.vr                # 모든 권한 거부
verum run --allow-all script.vr               # 모든 범위 권한 부여
verum script.vr                               # 프론트매터 정책 사용
```

CLI `--allow` 플래그는 프론트매터 권한 부여를 보강합니다. `--deny-all`과 `--allow-all`은
상호 배타적인 재정의 옵션입니다. 권한 모드와 부여된 권한은 VBC 및 AOT 캐시 키 모두에 혼합되므로,
제한된 실행이 제한 없는 캐시 항목을 재사용하는 일은 결코 발생하지 않습니다.

### 강제 적용: 티어 전반에 걸친 동일한 정책 모델 {#enforcement-same-policy-model-across-tiers}

* **인터프리터 (Tier 0)**: `PermissionRouter`가 웜 패스(warm-path) `(scope, target_id)` 캐시
  뒤에서 해시 키 기반(`PermissionAssert` / 원시 시스템 콜) 정책과 구조화된 문자열 대상(`check_target`)
  정책을 모두 검사합니다. 거부된 파일 시스템, 네트워크, 셸 작업은 타입이 지정된 `PermissionDenied`
  오류를 반환하고, 거부된 환경 또는 원시 시스템 콜 검사는 권한 거부 패닉을 발생시킵니다.

* **AOT (Tier 1)**: 해석된 정책이 컴파일 타임에 네이티브 바이너리에 구워집니다(baked).
  무조건 허용되는 `PermissionAssert` 위치는 완전히 제거되며, 거부되는 위치는 무조건적 오류 중단으로
  로어링(lowering)되고, 특정 대상 권한 부여는 간결한 대상 ID 검사로 로어링됩니다.

### 강제 적용 한계 {#enforcement-limits}

스크립트 권한은 언어 런타임 수준의 기능(capability) 계층이지, OS 수준의 컨테이너나
커널 샌드박스가 아닙니다. 런타임 경계 테이블 외부에 있는 분류되지 않은 원시 FFI 심볼은
FFI 게이트를 우회하며, `Memory`와 `Cryptography` 범위는 기본적으로 열려 있습니다.
내장 `Engine`, 컴파일된 `Session`, 중첩된 `World` 실행 경로는 기능 상속을 독립적으로 관리합니다.
신뢰할 수 없는 코드를 다룰 때는 Verum 스크립트 권한을 OS 수준의 격리(컨테이너, seccomp,
또는 macOS 샌드박스 프로필)와 결합해 사용하십시오.

### 와이어 포맷 계약 {#wire-format-contract}

인터프리터와 네이티브 백엔드는 `PermissionAssert`에 대해 안정적인 바이트 태그 매핑을 공유합니다.

| 바이트 | 범위 |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

알 수 없는 바이트(`>= 11`)는 `Syscall`로 축약되어, 잘못 구성된 호출 지점이 더 강력한
게이팅 아래에서 실패 닫힘(fail-closed)으로 동작하도록 합니다.

---

## 계약 {#the-contract}

1. **명시적 스크립트 신호**: 바이트 0 위치의 `#!` 셔뱅(BOM 허용), 인라인 `// /// script`
   프론트매터 블록, 또는 명시적 인라인/표준 입력 모드(`verum -e` / `verum -`)가
   스크립트 파싱을 활성화합니다.
2. **애플리케이션과의 깔끔한 분리**: 스크립트 헤더가 없는 라이브러리 및 애플리케이션 모듈은
   래퍼 오버헤드 없이 전혀 영향을 받지 않습니다.
3. **티어 일관성**: 인터프리터(Tier 0)와 네이티브 AOT(Tier 1)는 진입점 해석, 종료 코드,
   최상위 `?` 오류 처리, `sh#` 이스케이프, 그리고 캐시 무효화에 대해 동일하게 동작합니다.
