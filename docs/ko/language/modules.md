---
sidebar_position: 13
title: 모듈
description: "Verum 문서: 모듈."
locale: "ko"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/ko/docs/language/modules"
---

# 모듈 {#modules}

기본적으로 Verum의 모듈 경로는 디렉터리 구조를 따릅니다. 각 `.vr` 파일은 하나의 모듈이며,
`mod.vr`을 포함하는 각 디렉터리 역시 하나의 모듈입니다. 임포트는 `mount`로 명시합니다.

## 파일 = 모듈 {#file-module}

```
src/
├── main.vr           // 모듈 `my_cog.main` (애플리케이션 진입점)
├── lib.vr            // 모듈 `my_cog.lib`
├── util.vr           // 모듈 `my_cog.util`
├── http/
│   ├── mod.vr        // 모듈 `my_cog.http`
│   ├── client.vr     // 모듈 `my_cog.http.client`
│   └── server.vr     // 모듈 `my_cog.http.server`
```

매니페스트의 cog 이름이 네임스페이스 접두사를 제공합니다. 하이픈은 밑줄로 변환됩니다.
파일은 이름에서 확장자를 제외한 어간(stem)을 모듈 경로에 기여하며, 파일 이름이 `mod.vr`인
경우에는 이를 감싸는 디렉터리가 모듈 경로를 제공합니다. 진입 함수는 형제 모듈과 동일한
가시성 규칙에 따라 자체 파일의 모듈 내에서 검사됩니다.
[두 파일 예제로 실습해 보기](/ko/docs/getting-started/project-structure#mounting-modules).

`my_cog.http` 모듈은 `src/http.vr`과 `src/http/mod.vr` 중 한 파일에만 정의하세요. 두 파일에 모두 정의하면 `verum check`와 `verum run`이 `E_MODULE_PATH_COLLISION` 오류를 보고하고 중단됩니다. 정의를 하나만 남기거나 다른 하나를 별도의 모듈 경로로 옮기세요.

명시적인 완전 수식 `module` 선언은 해당 파일의 선언된 네임스페이스를 제공합니다.
진입 파일은 임포트와 프로토콜 일관성(coherence) 검사를 위해 이 식별자를 일관되게 사용합니다.
선언된 동일한 모듈 식별자 아래에서 이미 로드된 다른 소스를 대체할 수는 없습니다.

소스 타입 검사는 표준 라이브러리 코드와 프로젝트 코드 모두에 동일한 규칙을 적용합니다.
`mod.vr`이 있는 디렉터리를 포함해 `core/` 아래에 파일을 둔다고 해서 타입 오류가 억제되거나
미해결 메서드 및 필드가 허용되지는 않습니다. 의존성은 사용처가 검사되기 전에 먼저
해당 선언으로 해석되어야 합니다. 하나의 소스 파일이 검사를 통과했다고 해서 전체 라이브러리
아카이브가 빌드되고 검증되었음을 의미하지는 않습니다.

## `mount` — 임포트 {#mount-import}

이름 지정 마운트(named mount)는 모듈에서 선언을 선택해 가져옵니다. `my-project`라는
cog에서 `mount my_project.model.{read};`는 모델의 `read` 함수를 호출자가 사용할 수 있게 합니다.
함수를 마운트하면 시그니처에 포함된 타입도 함께 유지됩니다. 이러한 타입은 해당 함수가 선언된
파일의 자체 마운트를 포함해 그 선언 파일 내에서 해석됩니다. 호출자 쪽에 이름이 같은 타입이
있더라도 반환 타입을 대신할 수 없습니다.

사용자 모듈에는 비공개 암묵적 `mount core.prelude.*;`가 자동으로 제공됩니다. 이를 통해
진입 파일과 임포트된 프로젝트 모듈 모두에서 재내보내기 없이 `Result` 같은 이름을 사용할 수 있습니다.
특정 파일에서 암묵적 마운트를 비활성화하려면 모듈 헤더 바로 위에 `@no_implicit_prelude`를 배치하십시오:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

해당 모듈에서도 명시적 마운트는 여전히 적용됩니다. 다른 라이브러리 항목은 해당 항목을
소유한 모듈에서 직접 마운트하십시오. `mount core.*;`와 같은 글로브(glob)는 루트 전체의
내보내기를 요청하므로 컴파일 작업량이 크게 늘어날 수 있습니다.

패키징된 검사기는 prelude 외부의 일부 공개 아카이브 상수도 해석할 수 있습니다.
예를 들어 `fn main() { print(WAL_MAGIC_LE); }`는 마운트 없이도 검사를 통과합니다.
의존성을 명시적으로 드러내야 할 때는 이름 지정 마운트를 사용하십시오. 파일의 마운트 목록만
살펴보면 이러한 주변(ambient) 이름을 놓칠 수 있습니다.

## 가시성 {#visibility}

소스에 정의된 연관 상수는 임포트와 이름 변경 바인딩을 거치더라도 원래 선언 타입과 가시성을
유지합니다. 타입을 임포트한다고 해서 해당 타입의 비공개 상수까지 노출되지는 않습니다.
타입 이름과 같은 지역 값이 존재하면 지역 값이 우선하며, 이 경우 멤버 접근은 타입 생성자가
아니라 해당 값을 사용합니다.

각 [레코드 필드](/ko/docs/language/types#field-visibility)는 고유한 가시성을 가집니다.
타입 또는 모듈 별칭과 팩토리가 반환한 값은 원래의 필드 권한을 유지합니다. 컴파일러는
`pub(in path)`의 상대 경로를 선언 모듈 기준으로 해석합니다.

가시성 수정자는 개별 선언에 적용됩니다. `public`과 `pub`는 동일한 표기이며, 표시되지 않은
선언은 비공개(private)입니다. 문법에서는 제한된 공개 형태인 `internal`, `protected` 및
명시적 `private`도 허용합니다.

현재 모듈 접근 검사기는 내보낸 항목이 도달할 때 다음 규칙을 적용합니다:

| 수정자 | 모듈 접근 검사기의 규칙 |
|--------|------------------------|
| (없음) 또는 `private` | 정의한 모듈에서만 접근 가능. |
| `pub(super)` | 직계 부모 모듈에서만 접근 가능; 형제 모듈이나 더 먼 상위 모듈에는 접근을 허용하지 않음. |
| `pub(in path)` | 지정된 모듈과 그 하위 트리에서 접근 가능. |
| `pub(cog)` | 같은 cog 내의 모듈에서 접근 가능. |
| `public` 또는 `pub` | 모든 모듈에서 접근 가능. |
| `internal` | 현재 구현에서는 정의한 모듈에서만 접근 가능. |
| `protected` | 현재 구현에서는 정의한 모듈에서만 접근 가능. |

**구현 제한:** `internal`은 `pub(cog)`의 별칭이 아니라 별도의 수정자로 파싱됩니다.
cog 내부에서의 의도된 가시성을 표현하기는 하지만, 모듈 검사기는 이에 `pub(cog)`와 동일한
접근 권한을 부여하지 않습니다. 마찬가지로 `protected`도 이 검사를 통해 하위 모듈이나
구현 타입에 접근 권한을 부여하지 않습니다.
[가시성 파서](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[선언 모델](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
및 [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs)를
참조하십시오.

:::caution{title="임포트 가시성은 컴파일러 경로 전반에서 일관되지 않습니다"}

일반 소스 내보내기 추출은 제한된 선언과 그 접근 정책을 보존합니다. 이름 지정 임포트와
직접 와일드카드 임포트는 해당 정책을 임포트하는 모듈에 적용합니다. 예를 들어 `public(cog)`
헬퍼는 자신의 cog 내부에서는 사용할 수 있지만 다른 cog에서는 접근할 수 없습니다. 공개 함수
하나를 임포트한다고 해서 해당 모듈의 비공개 함수까지 호출자의 단순 이름(bare-name) 스코프로
가져오지는 않습니다.

컴파일된 라이브러리 역시 명목적 타입(nominal type)과 타입 별칭의 선언된 스코프를 유지합니다.
`core` 아래의 형제 모듈은 `public(in core)` 타입을 수식 경로로 지칭하거나 지역 별칭으로
마운트할 수 있습니다. `core` 외부의 모듈은 어느 표기 방식을 쓰더라도 가시성 오류나 임포트
오류를 받게 됩니다.

컴파일러는 소스 cog 의존성과 크로스 파일 모듈 등록에 이러한 선언 보존 추출 방식을 사용합니다.
반면 별도의 프로젝트 파일 로딩 경로는 비공개 선언을 내보내기 테이블에 공개 항목으로 등록합니다.
따라서 한 경로에서 임포트가 허용되었다고 해서 모든 컴파일 경로에서 비공개 헬퍼가 숨겨진 채
유지된다고 보장할 수는 없습니다. 이는 현재 구현상의 제약 사항입니다.

관련 경계는
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[의존성 및 프로젝트 파일 로딩](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
및 [크로스 파일 등록](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs)입니다.

또한 [코드 생성기](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs)에는
별도의 이름 해석 폴백이 존재합니다. 수식 이름 조회가 실패하면 대신 단순 이름을 바인딩할 수 있으며,
`[mount-fallback]` 경고가 해당 경로를 알립니다. 이 경로를 통해 호출이 성공하더라도 작성된
모듈 경로나 그 가시성이 준수되었다는 증거가 되지는 않습니다.

:::

## 프로토콜 일관성 {#protocol-coherence}

모든 `implement P for T`에 대해 `P` 또는 `T` 중 적어도 하나는 해당 구현을 제공하는 cog에서
정의되어야 합니다. 이것이 **고아 규칙(orphan rule)**입니다. 이 규칙이 없다면 두 개의 cog가
각각 `implement Display for ThirdPartyType`을 제공할 수 있게 되어, 하위 사용자는 어느
인스턴스를 호출해야 할지 모호해집니다.

Verum의 `CoherenceChecker`는 컴파일 타임에 `[protocols].coherence` 설정(기본값 `strict`,
`lenient` 및 `unchecked`도 선택 가능) 아래에서 네 가지 보장을 검사합니다:

1. **고아 규칙(Orphan)** — 위의 `P`/`T` 동일 위치(co-location) 규칙입니다. 현재 겹치지 않는
   고아 구현은 컴파일 실패 대신 `[coherence]` 경고를 보고합니다.
2. **겹침 감지(Overlap detection)** — `@specialize` 없이 동일한 구체 타입에 적용될 수 있는
   두 개의 `implement` 블록은 기본 `strict` 모드에서 `error<E405>`로 거부됩니다(`lenient`에서는
   경고로 하향 조정됨).
3. **특수화 검사(Specialisation checking)** — `implement<T: A> P for List<T>`와 더 구체적인
   `implement<T: A + B> P for List<T>`는 정초(well-founded) 계층 구조를 형성해야 하며,
   다이아몬드 구조가 발견되면 표시됩니다.
4. **cog 간 충돌 감지(Cross-cog conflict detection)** — 두 의존성 cog가 모두 구현을
   제공하는 경우, 링커가 조용히 하나를 선택하지 않고 충돌을 보고합니다.

외부 타입을 외부 프로토콜로 확장해야 하는 경우, 해당 타입을 뉴타입(newtype)으로 감싸십시오:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## 재내보내기 {#re-exports}

```verum
public mount .self.internal.Tool;    // `Tool`을 이 모듈의 API 일부로 만듦
public mount .self.util.*;            // `util`의 모든 공개 항목을 재내보내기
```

재내보내기를 사용하면 깊은 내부 구조로부터 평탄한 공개 API를 구성할 수 있습니다.

재내보내기는 제네릭 매개변수를 포함해 원래의 명목적 타입 정체성을 유지합니다.
VBC(Verum 바이트코드) 소스 컴파일에서는 네임스페이스 마운트나 네임스페이스 별칭을
사용해 해당 공개 API를 통해 노출된 타입을 수식할 수 있습니다. 임포트의 이름을
바꾼다고 해서 타입이 변경되거나 비공개 선언이 공개로 전환되지는 않습니다. 다른 모듈이
동일한 짧은 이름을 선언하더라도 누락되었거나 모호한 내보내기 타입은 거부됩니다.
라이브러리 메타데이터는 이름 지정 임포트, 와일드카드 임포트 및 재내보내기 체인
전반에 걸쳐 정규(canonical) 선언 모듈을 보존합니다. 선언을 다시 로드할 때는 호출자
측에서 타입 이름을 해석하는 대신 이러한 바인딩을 사용합니다. 미해결된 명시적
재내보내기는 두 번째 와일드카드 임포트에서 가져온 동명의 타입으로 대체될 수
없습니다. 위에 설명된 로더별 가시성 제한 사항은 여전히 적용됩니다.

글로브(`*`)는 마운트되든 재내보내기되든 대상의 공개 타입, 프로토콜, 상수 및 자유
함수를 모두 가져옵니다:

* `mount core.prelude.*` 후 `range(0, 5)` — 동작합니다.
* `mount core.base.iterator.*` 후 `range(0, 5)` — 동작합니다.
* `mount core.text.format.*` 후 `println_empty()` — 동작합니다.

위에 문서화된 로더별 가시성 제한 사항은 여전히 적용됩니다.

## 마운트하지 않고 이름 사용하기 {#using-a-name-without-mounting-it}

완전 수식 경로(fully-qualified path)는 하나의 표현식이므로, 이름을 스코프에 전혀
가져오지 않고도 한 번 사용할 수 있습니다:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

이는 `mount`가 수행하는 것과 동일한 해석을 해당 한 번의 출현에 대해서만 실행합니다.
즉, 모듈이 로드되고 항목이 마운트할 때와 정확히 동일하게 해석되지만, 그 이후에 짧은
이름이 바인딩된 채로 **남지 않습니다**. `core.a.b.NAME`을 한 번 작성했다고 해서 다음
줄에서 `NAME`이 보이게 되는 것은 아닙니다. 그렇게 하려면 마운트해야 합니다.

이름을 두 번 이상 사용할 때는 `mount`를 사용하십시오. 반면 한 번만 참조하는 경우에
마운트를 쓰면 파일에 실제로는 없는 의존성처럼 보일 수 있으므로, 이럴 때는 완전 수식
형태가 제 몫을 합니다.

두 표기 방식 모두 동일한 모듈을 로드하며 동일한 시간 안에 컴파일되므로, 선택은 오로지
가독성의 문제입니다.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // 자유 함수, 글로브를 통해 스코프에 포함됨
    let e: Range<Int> = r;    // 타입 역시 마찬가지
}
```

고유 메서드(`List.push`)는 모듈 수준 이름이 아니므로 마운트로 도입되지 않으며,
수신자(receiver)를 통해 접근합니다.

## 모듈 수준 항목 {#module-level-items}

모듈 스코프에서는 다음 항목들이 유효합니다:

- `type T is ...` — 타입 정의.
- `fn ...` — 함수.
- `const X: T = v;` — 상수.
- `static X: T = v;` — 정적 변수(`mut`에는 `unsafe` 필요).
- `implement ...` — 프로토콜 구현.
- `module M { ... }` — 인라인 하위 모듈.
- `extern "C" { ... }` — FFI 선언.
- `context ...` — 컨텍스트 정의.
- `mount ...` — 임포트.
- `public mount ...` — 재내보내기.

## 순환 모듈 {#cyclic-modules}

순환 `mount`는 허용됩니다. 컴파일러는 선언 순서 추론과 지연 정교화(delayed
elaboration)를 통해 순환을 해결합니다. 실제 제약은 순환 **타입** 정의가 무한 크기
순환을 끊기 위해 간접 참조(`Heap<T>` 또는 `Shared<T>`)를 필요로 한다는 점입니다:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

순환을 해결할 수 없는 경우, 진단 메시지에는 실제 의존성 그래프에서 도출된 순위별
**순환 해소 전략(break strategies)** 목록이 포함됩니다:

| 전략 | 컴파일러가 제안하는 조치 |
|------|------------------------|
| `ExtractInterface` | 양쪽이 모두 의존하는 새 모듈로 공유 프로토콜을 추출합니다. |
| `InvertDependency` | 직접 임포트하는 대신 콜백이나 제공자(provider)를 전달합니다. |
| `LazyInit` | 첫 사용 시점 헬퍼로 초기화를 지연합니다. |
| `MergeModules` | 강하게 결합된 두 모듈을 하나로 합칩니다. |
| `MoveItems` | 문제를 일으키는 항목을 옮겨 의존성 간선을 끊습니다. |
| `RuntimeDependency` | 런타임 디스패치(dyn / `@injectable`)를 사용하여 순환을 허용합니다. |

전략은 리팩터링 복잡도에 따라 1–4등급으로 순위가 매겨져 있으므로(`MoveItems`는 1,
`LazyInit`과 `MergeModules`는 2, `ExtractInterface`와 `InvertDependency`는 3,
`RuntimeDependency`는 4), 상황에 맞는 가장 비용이 적은 옵션을 선택할 수 있습니다.

## 조건부 모듈 {#conditional-modules}

모듈은 `@cfg` 속성으로 게이트(gate)할 수 있습니다. 로더는 술어가 거짓으로 평가되는
게이트된 모듈을 건너뛰며 아예 파싱하지 않으므로, 의존성 그래프를 최소한으로 유지합니다.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

IFDEF 스타일의 잡음 없이 선택적 백엔드, 플랫폼별 코드 및 런타임 계층별 구현을 위해
이 기능을 사용하십시오.

## 언어 프로파일 {#language-profiles}

모든 cog는 어떤 언어 기능과 검증 기본값이 적용되는지를 제약하는 **프로파일(profile)**을
선택합니다. 프로파일은 `Verum.toml`(하위 호환을 위해 소문자 `verum.toml`도 허용)의
`[language]` 아래에 선언되며 cog의 모든 모듈에 전파됩니다.

| 프로파일 | `unsafe` | 검증 기본값 | 주요 대상 |
|----------|----------|------------|-----------|
| `application` | 기본적으로 금지됨 | 런타임 검사 + 정제 타입 | 서비스, CLI 도구, 앱 |
| `systems` | 허용됨 | 런타임 검사 + 정제 타입 | 할당자, 드라이버, 엔진 |
| `research` | 기본적으로 금지됨 | 정형 검증 활성화 | 의존 타입, 증명 중심 코드 (`cubical`, `hott`) |

베어메탈 및 노런타임(no-runtime) 대상은 네 번째 `[language]` 프로파일 값이 아니라,
타깃/런타임 설정 및 `@cfg(runtime = "embedded")`와 같은 조건부 컴파일 속성을 통해
별도로 구성됩니다.

## 증분 및 병렬 로딩 {#incremental-and-parallel-loading}

모듈 로더는 파싱된 소스를 캐시하며, 컴파일러 분석은 모듈 의존성과 항목 해시를 별도로
추적합니다. 표준 라이브러리 컴파일은 `verum stdlib precompile --threads N`으로 선택된
제한된 워커 풀을 사용해 독립적인 소스 모듈을 병렬로 검사할 수 있습니다. 아카이브를
생성하기 전에 선택된 모든 소스가 검사를 통과해야 하며, 최종 진단 메시지는 소스 순서를
유지합니다.

이들은 서로 다른 단계이므로, 병렬 로딩이 모든 컴파일러 패스의 병렬 실행이나 고정된
속도 향상을 의미하지는 않습니다. 캐시 경계, 워커 제어 및 프로파일링에 대해서는
[증분 컴파일](/ko/docs/architecture/incremental-compilation)을 참조하십시오.

## 프라이버시는 파일이 아닌 항목 단위입니다 {#privacy-is-by-item-not-by-file}

`public`은 선언의 의도된 내보내기 API를 표시합니다. 모듈 역시 해석되어야 하며 항목이
내보내기 테이블에 도달해야 합니다. 소스 임포트와 프로젝트 파일 로딩 간의 현재 차이점은
[가시성 제한 사항](#visibility)을 참조하십시오. 수정자만으로는 모든 수식 접근 경로가
동일한 경계를 강제한다고 보장할 수 없습니다.

## `cog` — 패키지 {#cog-the-package}

cog는 배포 단위입니다. cog는 `Verum.toml`(소문자 `verum.toml`도 허용)에 기술됩니다.
**[Cog 패키지](/ko/docs/tooling/cog-packages)**와
**[verum.toml 참조](/ko/docs/reference/verum-toml)**를 참조하십시오.

수식 경로에서 `cog`는 현재 패키지의 루트에서 시작합니다. 예를 들어 `cog.api`는 패키지의
`api` 항목을 가리킵니다. 값 표현식에 단독으로 쓰인 `cog`는 같은 이름의 지역 바인딩을
읽으므로 `&cog`는 해당 바인딩을 대여합니다. 동일한 구분이 단독으로 쓰인 `super`와
`super.api`처럼 부모 모듈에서 시작하는 경로에도 적용됩니다.

## 예약된 모듈 이름 {#reserved-module-names}

- `core` — 내장 표준 라이브러리.
- `std` — 컴파일 타임에서의 `core` 별칭.
- `meta` — 컴파일 타임 표준 라이브러리.
- `intrinsics` — 컴파일러 내장 함수(intrinsics).

이 이름들은 섀도잉(shadowing)할 수 없습니다.

## 섀도잉 및 지원 중단 경고 {#shadowing-and-deprecation-warnings}

| 코드 | 의미 |
|------|------|
| W001 | `PreludeShadowing` — 지역 선언이 같은 이름의 prelude 항목을 섀도잉함 |
| W002 | `UnusedImport` — 임포트된 항목이 전혀 사용되지 않음 |
| W003 | `GlobImportShadowing` — 두 글로브 마운트에서 동일한 이름이 들어옴 |
| W004 | `DeprecatedItem` — 임포트된 항목에 `@deprecated`가 지정됨 |
| W005 | `SelfShadowing` — 정의가 바깥쪽 스코프의 같은 이름 정의를 섀도잉함 |
| W006 | `ModuleNameCollision` — 하나의 모듈 이름이 파일과 인라인으로 동시에 선언됨 |

각 코드는 문제가 되는 모듈이나 항목에 `@allow(W0NN)`을 붙여 개별적으로 억제할 수 있습니다.

## 참고 항목 {#see-also}

- **[도구 → cog 패키지](/ko/docs/tooling/cog-packages)** — 모듈이
  배포 단위에 매핑되는 방식.
- **[참조 → verum.toml](/ko/docs/reference/verum-toml)** — 프로파일 선언,
  기능 게이트, 의존성 문법.
- **[아키텍처 → 증분 컴파일](/ko/docs/architecture/incremental-compilation)**
  — 캐시 및 병렬 로딩 메커니즘.
- **[쿡북 → 검증 추가하기](/ko/docs/cookbook/adding-verification)**
  — 모듈 간 정제 계약.
