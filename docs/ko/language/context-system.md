---
sidebar_position: 14
title: 컨텍스트 시스템
description: "Verum 문서: 컨텍스트 시스템."
locale: "ko"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/ko/docs/language/context-system"
---

# 컨텍스트 시스템 {#context-system}

컨텍스트 시스템은 전역 변수, 스레드 로컬(thread-local), 싱글턴, "마법 같은" 의존성 주입과 같은 암묵적 상태(ambient state)를 타입이 지정되고 명시적으로 선언된 기능(capability)으로 대체합니다.

## 두 가지 수준 {#two-levels}

Verum은 서로 보완하는 두 가지 의존성 주입(DI) 메커니즘을 제공합니다.

:::info{title="이미 존재하는 컨텍스트"}
컨텍스트는 `using [...]`에서 허용되기 전에 반드시 **선언**되어 있어야 합니다. 그렇지 않으면 `error<E605>: undefined context` 오류가 발생합니다.

일반 코드에서 자주 사용하게 될 열 가지는 `Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`(모두 `core/context/standard.vr`에 정의)과 `Random`(`core/context/random.vr`)입니다. [stdlib → context](/ko/docs/stdlib/context#the-10-standard-contexts)를 참조하십시오.

**다른 컨텍스트들도 사용할 수 있습니다.** 다음 명령어로 선언 목록을 확인할 수 있습니다.

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

열 개 파일에 걸쳐 34개의 선언이 있습니다. 열 가지 표준 런타임 컨텍스트(`core/context/standard.vr`의 `context Logger`와 함께 있는 `core/base/log.vr`의 `context type Logger is protocol` 포함) 외에도 `core/meta/contexts.vr`에 14개의 컴파일 타임 컨텍스트(`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`, `SourceMap`), 자동 미분용 3개(`AutodiffContext`, `GradientTape`, `GradientAccumulation`), 분산 작업용 2개(`RdmaContext`, `Supervision`), 그리고 `PrecisionMode`, `ComputeDevice`, `AllocationContext`, `Benchmark`가 있습니다. 이 목록을 먼저 확인한 뒤 필요한 경우에만 직접 선언하십시오.

이 페이지의 예제에서 만나는 그 밖의 모든 이름(`IO`, `Http`, `Store`, `Network` 등)은 **예제가 스스로 선언한** 컨텍스트입니다. 이는 설명용이며 기본 제공되는 것이 아니므로 스코프에 `context Http { ... }` 없이 `using [Http]`를 작성하면 오류가 발생합니다. 선언은 한 줄이면 됩니다.

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

또한 이 예제들에서 `IO`는 계산 속성 `IO`가 아니라 컨텍스트 이름입니다. 계산 속성(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`)은 컴파일러가 추론하며 `using` 절에는 절대 나타나지 않습니다.
:::

### 수준 1: 정적 `@injectable` {#level-1-static-injectable}

런타임 비용이 0인 컴파일 타임 의존성 주입입니다.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

`inject Logger` 표현식은 컴파일 타임에 해석됩니다. 컴파일러는 주입기(injector) 그래프를 순회하여 스코프에 따라 싱글턴 / 요청별 / 일시적(transient) 인스턴스를 연결하고, 이미 구축된 `&Logger`를 `process`에 전달합니다.

### 수준 2: 동적 `provide` / `using` {#level-2-dynamic-provide-using}

함수는 `using`으로 런타임 의존성을 선언하고, 호출자는 `provide`로 구현을 선택합니다. 컨텍스트 프로토콜의 경우 제공되는 값은 반드시 해당 프로토콜을 구현해야 합니다. 제네릭 제공자(provider)는 선언된 바운드를 통해 이를 보장할 수 있습니다.

컨텍스트는 `unsafe fn`으로 연산을 선언할 수 있습니다. 이를 호출하거나 함수 값으로 취하려면 `unsafe` 블록이나 `unsafe` 함수 본문이 필요합니다. `provide`로 컨텍스트를 공급해도 이 요구 사항은 그대로 유지됩니다. 동일한 제공자의 안전한 연산들은 안전 코드(safe code)에서 계속 호출할 수 있습니다.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

여기서 안쪽 호출은 `Mirror`에서 읽습니다. 그 블록을 벗어나면 다음 호출은 다시 바깥쪽 `Local`에서 읽습니다. 숫자나 관련 없는 `read` 메서드를 가진 타입을 제공하면 `provide Store` 위치에서 컴파일 오류가 발생합니다.

`context Storage { fn read(key: Int) -> Int; }`와 같은 일반 컨텍스트는 구체 제공자의 접근 가능한 메서드를 사용합니다. 컴파일러는 필수인 모든 메서드를 해당 제공자의 타입 인자, 수신자(receiver) 권한, 매개변수 및 결과 타입, 그리고 선언된 의존성과 대조하여 검사합니다.

컨텍스트 별칭(alias)을 통한 호출은 `provide`에서 선택된 메서드를 사용합니다. 다음 예제에서 `lookup()`은 안쪽 블록 전에는 `12`, 블록 안에서는 `22`, 블록 후에는 다시 `12`를 반환합니다. `scoped_reads()`는 `46`을 반환합니다.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

제공자는 제네릭 타입의 구체적 인스턴스화일 수 있습니다. `echo<T>(value: T) -> T`처럼 자체 타입 매개변수를 도입하는 메서드는 일반 컨텍스트에 설치될 때 소스 검사를 통과하더라도 바이트코드 검증에서 실패할 수 있습니다.

제공자는 어휘적 스코프(lexical scope)를 갖습니다. `provide Context = value;`는 감싸는 블록의 끝까지 유지되며, `provide Context = value in { ... }`는 해당 본문 동안만 유지됩니다. 중첩된 제공자는 바깥쪽 값을 가리며(shadow), 조기 반환(early return)을 포함해 스코프를 빠져나갈 때 원래 값이 복원됩니다. 같은 스코프 내 중복 제공자와 선언되지 않은 컨텍스트 이름은 거부됩니다.

중첩된 이름 있는 함수는 자체적으로 `using [...]`으로 의존성을 선언하거나 자신의 본문 안에서 제공자를 설치합니다. 해당 함수가 선언된 위치에 활성화된 제공자는 그 함수의 계약(contract) 일부가 되지 않습니다. 호출은 호출 지점(call site)에 활성화된 제공자를 사용합니다.

## 두 방식 중 선택하기 {#choosing-between-the-two}

| 정적 `@injectable` 사용 | 동적 `provide`/`using` 사용 |
|---|---|
| 싱글턴 / 잘 알려진 백엔드 | 요청 범위(request-scoped) 또는 런타임 선택 |
| 오버헤드 제로가 필수인 경우 | 유연한 지연 바인딩이 허용되는 경우 |
| 합리적인 단일 인스턴스만 존재하는 프로토콜 | 여러 유효한 인스턴스가 존재하는 프로토콜 |

두 방식을 섞어서 사용할 수도 있습니다. 예를 들어 `Database` 컨텍스트는 요청마다 동적으로 제공하고, `Metrics` 컨텍스트는 컴파일 타임 싱글턴으로 둘 수 있습니다.

## 컨텍스트 절 문법 {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // 필수 컨텍스트
fn f_neg() using [A, !Network] { /* ... */ }       // A 필수, Network 금지
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // 조건부
fn f_tr()  using [A.readonly()] { /* ... */ }      // 변환된 기능
fn f_als() using [A as primary] { /* ... */ }      // 별칭 지정
fn f_nam() using [db: Database] { /* ... */ }      // 이름 지정 (식별자 바인딩)
```

전체 문법은 컨텍스트 목록에서 다섯 종류의 항목을 허용합니다.

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### 부정 컨텍스트 {#negative-contexts}

`!Ctx`는 "이 함수는 `Ctx`를 사용할 수 없으며, 이 함수가 호출하는 어떤 것도 `Ctx`를 사용할 수 없다"는 뜻입니다. `using [!Ctx]`를 선언한 함수가 `using` 절에 `Ctx`를 포함하는 함수를 호출하면 계약을 위반하는 것이며, 컴파일러가 이를 알립니다.

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="컴파일러의 처리 방식"}
이는 **오류**이며 빌드가 실패합니다. `Verum.toml`(또는 레거시 소문자 `verum.toml`)의 `[context] unresolved_policy`가 심각도를 제어합니다.

| `unresolved_policy` | 종료 코드 | 진단 | 메시지 |
|---|---|---|---|
| 미지정 (기본값) | 0이 아님 | 오류 | 표시됨 |
| `"error"` | 0이 아님 | 오류 | 표시됨 |
| `"warn"` | 0 | 경고 | 표시됨 |
| `"allow"` | 0 | 없음 | 무음 |

제외 항목 역시 실제 컨텍스트를 지칭해야 합니다. `using [!Databse]`는 조용히 무시되는 무연산이 아니라 `error<E605>: undefined context`이므로, 오타가 보장으로 오인될 수 없습니다.
:::

부정 컨텍스트는 선언된 런타임 컨텍스트(`Network` 또는 `Database` 등)를 배제할 뿐이며, 컴파일 타임 순수성을 대체하지는 **않습니다**. 부수 효과가 없는 함수는 `pure fn`(컴파일 타임 계산 속성)으로 표시하고, 특정 주입된 런타임 의존성을 금지하려면 부정 컨텍스트 그룹을 사용하십시오:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### 컨텍스트 그룹 {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

그룹은 단순히 이름 붙은 목록이며 서로 합성됩니다.

### 변환된 컨텍스트 {#transformed-contexts}

`using` 항목은 컨텍스트의 메서드를 호출할 수 있으며, 그러면 함수 본문은 제공된 그대로의 컨텍스트가 아니라 그 호출의 **결과**를 보게 됩니다.

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

각 세그먼트는 컨텍스트의 일반 메서드이며 실제로도 그대로 로우어링됩니다. 컴파일러는 제공된 컨텍스트를 가져와 지정된 메서드를 호출한 다음, 그 결과를 본문의 컨텍스트로 설치합니다. 세그먼트는 왼쪽에서 오른쪽으로 연쇄됩니다.

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

변환 이름의 고정 목록은 없으며 컨텍스트가 선언한 것은 무엇이든 사용할 수 있습니다. 따라서 변환이 무엇을 의미하는지는 이를 선언하는 컨텍스트에 달려 있습니다. 위의 `readonly()`는 `write`가 무연산이거나 패닉을 일으키는 `Store`를 반환하며, 언어 자체가 그 약속을 대신 강제해 주지는 않습니다.

:::info{title="컨텍스트 메서드는 컴파일 타임에 검사됩니다"}
컨텍스트가 선언하지 않은 메서드를 호출하면 컴파일 타임에 `error<E606>`으로 거부됩니다.

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### 이름 지정 및 별칭 컨텍스트 {#named-and-aliased-contexts}

`Database as db` 또는 `db: Database`로 작성된 요구 사항은 지역 이름 `db`를 바인딩합니다. 해당 이름을 통한 호출은 선택된 컨텍스트 선언에 등록된 제공자를 사용합니다.

하나의 선언에 대한 두 개의 별칭은 동일한 런타임 슬롯을 가리킵니다. 독립적인 제공자를 동시에 공급하려면 각 역할마다 별도의 컨텍스트를 선언하십시오. 동일한 선언에 대한 중첩된 `provide`는 일시적으로 해당 제공자를 교체하고, 스코프를 빠져나갈 때 바깥쪽 바인딩을 복원합니다.

### 조건부 컨텍스트 (피처 플래그) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

`using [...]` 내부에서 `cfg.<flag>`는 `Verum.toml`의 `[features]`가 지원하는 컴파일 타임 조건이며, 함수 본문 내부에서는 `@cfg(feature = "...")`를 사용합니다([어트리뷰트 → 조건부 컴파일](/ko/docs/language/attributes#conditional-compilation-cfg) 참조). `--features analytics_enabled`로 컴파일하면 조건부 기능이 활성화되며, 해당 피처가 없으면 컨텍스트는 요구되지도 않고 코드로 방출되지도 않습니다.

조건은 다음 중 하나일 수도 있습니다.

- `identifier` — 컴파일 타임 상수.
- `cfg.identifier` — 빌드 피처.
- `platform.linux`, `platform.windows` 등 — 타깃 플랫폼.
- `T: Bound` — 타입 제약 조건.
- `&&`, `||`, `!`, `(…)`를 사용한 이들의 임의의 불리언 조합.

## 비동기 경계를 넘나드는 전파 {#propagation-across-async-boundaries}

컨텍스트 스택은 **태스크 로컬(task-local)**입니다. 비동기 및 구조적 동시성(structured concurrency)은 이를 보존합니다.

- **`spawn`**은 부모의 컨텍스트 스택을 복제합니다.
- **`.await`**는 일시 중단(suspension)을 거쳐도 스택을 보존합니다.
- 제너레이터 내의 **`for await`**는 yield마다 스택을 보존합니다.
- **`nursery`**는 자식 태스크로 스택을 상속합니다.
- **채널 `send`/`recv`**는 전파하지 *않습니다* — 채널은 기능 파이프가 아니라 데이터 파이프입니다.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // Database + Logger 상속
        primary_flow(req).await
    }
}
```

## 컨텍스트 프로토콜 {#context-protocols}

`context protocol`은 프로토콜(타입이 이를 구현함)이자 컨텍스트(함수가 이를 요청함)입니다. 이러한 이중 역할 덕분에 `Logger`가 `implement Logger for Console {}`와 `using [Logger]` 모두에 등장할 수 있습니다.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

동등한 타입 정의 형태는 `context type Clock is protocol { ... };`입니다. 두 형태 모두 동일한 제네릭 매개변수, 연관 타입(associated types), 제약, 그리고 컨텍스트 메서드 계약을 보존합니다. 일반 컨텍스트 레코드는 프로토콜이 아니므로 `implement` 선언의 프로토콜이 될 수 없으며, 반대로 `context` 없이 선언된 일반 제약 프로토콜은 `using [...]` 절에서 요청할 수 없습니다. 컨텍스트 프로토콜 메서드는 직접 호출할 수 있을 뿐만 아니라 메서드 값으로도 바인딩할 수 있습니다.

이름이 변경된 `mount`는 선택된 프로토콜의 정체성을 유지합니다. 해당 `using` 바인딩을 통한 호출은 메서드가 요구하는 추가 컨텍스트를 포함하여 선언된 인자 및 결과 타입을 검사합니다. 타입을 임포트하더라도 그 필드가 사용하는 타입이나 컨텍스트가 함께 마운트되지는 않으므로, 자신의 소스에서 사용하는 각 이름은 명시적으로 마운트하십시오.

## 메타 컨텍스트 — 컴파일 타임 미러 {#meta-contexts-the-compile-time-mirror}

컨텍스트 시스템은 컴파일 타임 프로그래밍으로도 확장됩니다. `meta fn` 함수는 런타임 함수와 **동일한 `using [...]` 문법**으로 기능을 선언하지만, 해당 컨텍스트는 컴파일러가 제공하며 런타임 비용 없이 컴파일 타임에 실행됩니다.

```verum
// 런타임 컨텍스트 — 호출 지점에서 제공자가 명시적임
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// 메타 컨텍스트 — 제공자는 컴파일러이며 암묵적임
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

언어에는 14개의 메타 전용 컨텍스트가 기본 포함되어 있습니다: `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`. `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`와 같은 합성 그룹은 런타임 컨텍스트의 `using WebRequest = [...]` 패턴을 그대로 반영합니다. 전체 API 표면은 **[stdlib → meta](/ko/docs/stdlib/meta)**를 참조하십시오.

## 컨텍스트가 소거되는 경우 {#where-contexts-are-erased}

정적으로 제공되는 컨텍스트(`@injectable`을 통한 컴파일 타임 해석, 또는 단형화된(monomorphic) 호출 그래프 내의 `provide`)는 **완전히 소거**되어, 생성된 코드가 구체적인 함수를 직접 호출합니다.

동적으로 제공되는 컨텍스트는 접근당 태스크 로컬 저장소에서 포인터를 한 번 로드하는 비용(~5–30 ns)이 듭니다.

## 컨텍스트가 *아닌* 것: 대수적 이펙트에 대한 의도적인 대안 {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Verum의 컨텍스트 시스템은 대수적 이펙트 시스템이 아니라 **기능 기반 의존성 주입(capability-based dependency injection)**입니다. 이 구분은 의도적인 설계 선택이며, 두 메커니즘이 자주 혼동되므로 자세히 살펴볼 가치가 있습니다.

### 이펙트 시스템의 전통 {#the-effect-system-tradition}

**Koka**, **Effekt**, **Eff**, **Frank**, **OCaml 5**와 같은 언어에서는 외부 세계와의 모든 상호작용(로깅, I/O, 비결정성, 가변 상태, 예외)을 주변의 *핸들러(handler)*가 해석하는 *이펙트 연산(effect operation)*으로 모델링합니다. 핸들러는 일시 중단된 계산을 값과 함께 재개(resume)하거나, 중단(abort)하거나, 여러 번 실행(비결정적 탐색 지원)하거나, 다른 핸들러와 합성하여 해석을 겹쳐 쌓을 수 있습니다. 이는 의존성 주입, 예외 처리, 코루틴, 제너레이터, 트랜잭션 상태, 논리 프로그래밍을 하나의 우아한 메커니즘으로 통합합니다.

```koka
// Koka — 대수적 이펙트로서의 Logger
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // 여기서 일시 중단될 수 있음!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // 핸들러가 수행할 동작을 선택함
  }
  greet("world")
}
```

### Verum이 이를 채택하지 않은 이유 {#why-verum-does-not-do-this}

이펙트 연산은 일반 함수 호출이 아닙니다. 연산은 원칙적으로 자기 자신의 연속(continuation)을 캡처할 수 있으므로, 모든 호출 지점은 마치 스택 전환이 일어날 수 있는 것처럼 컴파일되어야 합니다. Koka의 증거 전달 변환(evidence-passing transform), Effekt의 기능 전달 스타일(capability-passing style), OCaml 5의 파이버(fibre) 기반 런타임 모두 이 비용을 줄여 주지만, 실제로는 재개(resume)를 전혀 하지 않는 연산조차도 완전한 기능의 이펙트 장치가 갖는 비용을 치르게 됩니다.

Verum의 설계를 이끈 경험적 관찰은 다음과 같습니다. 실제 코드에서 **"이펙트를 동반하는" 연산의 압도적 다수는 단순한 의존성 주입입니다.** "`Logger`를 달라." "`Database`를 달라." "`Clock`을 달라." 이러한 호출은 자신의 연속을 캡처하려 하지 않습니다. 그저 vtable 디스패치와 테스트에서 모의 객체(mock)로 교체할 수 있는 수단을 원할 뿐입니다.

### Verum이 선택한 트레이드오프 {#the-tradeoff-verum-makes}

Verum의 컨텍스트 시스템은 모든 시스템 프로그래머가 이미 이해하고 있는 메커니즘으로 그 흔한 사례를 해결합니다.

| 차원 | 대수적 이펙트 (Koka, Effekt, OCaml 5) | Verum 컨텍스트 (`using [...]`) |
|---|---|---|
| **표현력** | 핸들러가 `resume`, `abort`, 다중 재개 가능 | 일반 가상 디스패치; 재개 없음 |
| **컴파일 방식** | 증거 전달 / CPS / 파이버 스택 전환 | 태스크 로컬 저장소에 대한 vtable 디스패치 |
| **호출당 비용** | 사소한 연산에도 수십 나노초 | 동적 ~5–30 ns, 단형화 시 0 |
| **비용 모델** | 모든 이펙트 연산이 일시 중단될 수 있음 | 연산 수와 무관한 함수 호출 비용 |
| **테스트** | 핸들러 교체 | 제공자 교체 (`provide X = mock`) |
| **비동기 상호작용** | 이펙트가 비동기를 포섭함 | 비동기와 컨텍스트가 직교하며 깔끔하게 합성됨 |
| **멘탈 모델** | 핸들러 대수 / 프리 모나드 학습 | "언어 수준 문법을 갖춘 DI" |

재해석 자체가 목적인 **나머지 5%**의 사례(비결정적 탐색, 확률적 프로그래밍, 역추적 파서, 증명 탐색)에 대해서는 Verum이 메타프로그래밍, 전술 콤비네이터(tactic combinators), 그리고 명시적 연속(`async`/`await`, 코루틴 스타일 제너레이터)을 제공합니다. 이들 중 어느 것도 프로그램 내의 모든 함수에 런타임 비용을 부과하지 않습니다.

### 실무에서의 의미 {#what-this-means-in-practice}

- **`Logger.info` 호출은 일시 중단 지점이 아니라 vtable 디스패치입니다.**
- **컨텍스트 제공자는 쌓인 핸들러가 아니라 어휘적 스코핑으로 합성됩니다.**
- **함수 시그니처에 컨텍스트를 추가해도** 기능 요구 사항을 추가하는 것 외에는 **ABI가 바뀌지 않으며**, 생성되는 코드 경로도 동일한 형태를 유지합니다.
- **컴파일 타임 DI와 런타임 DI가 하나의 표면을 공유합니다** — 둘 다 `using [...]`을 사용합니다. 이펙트 시스템은 이처럼 컴파일 타임 메타와 런타임 DI를 통합하지 않습니다.

Koka나 OCaml 5에서 넘어오셨다면 마음가짐을 이렇게 조정하시면 됩니다. **Verum의 컨텍스트는 의도적으로 더 적은 일을 합니다.** `resume`은 잃습니다. 대신 프로그램이 커져도 평탄하게 유지되는 비용 모델, `spawn`에 컨텍스트 스택을 넘기면 그대로 동작하는 편의성, 그리고 언어 수준 DI 메커니즘이 없는 언어들이 그 위에 얹어야만 했던 프레임워크 의식 없이 의존성 주입의 완전한 대수를 얻게 됩니다.

## 문법 {#grammar}

[문법 레퍼런스](/ko/docs/reference/grammar-ebnf)에서 발췌한 정의입니다.

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## 실전 예제 — 웹 서비스 배선하기 {#worked-example-wiring-a-web-service}

전형적인 최상위 진입점은 모든 컨텍스트를 한 번에 계층화합니다. 아래 코드는 독립 실행형 프로그램이 아니라 구조적 스케치입니다. `ConsoleLogger`, `PrometheusMetrics`, `HttpServer`, `Request`/`Response`, `ok_response`는 애플리케이션이 제공하는 요소이며, `core`는 `PgConfig`, `PgAdapter`, `LogLevel`, 그리고 (`core.database.sqlite.native.l0_vfs.clock.system_clock()`를 통한) `SystemClock`을 제공합니다.

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

다중 `provide` 형태는 쉼표로 구분된 바인딩과 **필수** 블록을 취합니다. 바인딩들은 오직 그 블록 안에서만 스코프에 유효합니다. 단일 바인딩은 감싸는 스코프의 끝까지 유지되는 `provide X = v;`를 사용하거나 `provide X = v { ... }`를 사용할 수 있습니다.

`handle` 함수는 시그니처에 필요한 모든 기능을 선언합니다. 필요한 기능을 선언하지 않고(또는 `provide`로 공급하지 않고) 컨텍스트 연산이나 컨텍스트를 요구하는 함수를 호출하면 `error<E613>: context 'Database' used but not declared in function signature` 오류로 거부됩니다.

이 의무는 전파됩니다. 컨텍스트를 선언하지 않은 함수에서 `handle(req)`를 호출하면 거부됩니다.

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

*다른* 컨텍스트를 선언하는 것으로도 충족되지 않습니다. 검사는 `using` 절의 존재 여부가 아니라 이름을 비교하기 때문입니다. 따라서 함수로 호출을 감싼다고 해서 요구 사항이 사라질 수 없으며, 이것이야말로 "숨겨진 상태 없음"이 의미 있기 위해 반드시 갖추어야 할 성질입니다.

테스트에서는 모의 구현으로 교체합니다.

```verum
@test
async fn test_handler() {
    // 여러 컨텍스트를 한 번에 제공: 쉼표로 구분된 바인딩, 하나의 블록.
    // `in`은 단일 바인딩에만 스코프를 지정하며 연쇄되지 않습니다.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="네 가지 중 제공되는 것과 직접 작성하는 것"}
`core/`는 표준 런타임 컨텍스트(`core/context/standard.vr`의 `Logger`, `Clock`, `Database`, `Metrics` 외 다섯 가지, 그리고 `core/context/random.vr`의 `Random`, 그 외 `core/` 전역의 24개 추가 도메인 및 메타 컨텍스트)와 위의 테스트 대역 중 하나인 `NullLogger`(`core/base/log.vr`)를 제공합니다. 나머지 세 가지는 애플리케이션의 스키마에 맞게 직접 정의해야 합니다.

```verum
// 예제에서 교체해 넣는 세 가지는 core가 아니라 테스트에서 선언합니다.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

모킹 프레임워크도, DI 컨테이너도 필요 없습니다. 컨텍스트는 선언된 기능(capability) 인터페이스(일반 값 타입이 아님)이며, `provide`는 어휘적 스코프에 구체적인 구현을 바인딩하고, 나머지는 컴파일러가 검증합니다.

전체 빌드는 [HTTP 서비스 튜토리얼](/ko/docs/tutorials/http-service)에서 확인할 수 있습니다.

## 관련 문서 {#see-also}

- **[Stdlib → context](/ko/docs/stdlib/context)** — `Provider`, `Scope`, `ContextError` 타입.
- **[비동기와 동시성](/ko/docs/language/async-concurrency)** — 컨텍스트가 태스크를 거쳐 흐르는 방식.
- **[아키텍처 → 실행 환경 (θ+)](/ko/docs/architecture/execution-environment)** — 컨텍스트가 메모리 / 복구 / 동시성과 상호작용하는 방식.
- **[아키텍처 → 런타임 계층](/ko/docs/architecture/runtime-tiers)** — 런타임이 태스크 로컬 저장소를 구현하는 방식.
- **[HTTP 서비스 튜토리얼](/ko/docs/tutorials/http-service)** — HTTP 서비스에서의 종단간 컨텍스트 주입 및 모의 테스트.
- **[쿡북 → 공유 상태](/ko/docs/cookbook/shared-state)** — `Mutex`로 감싼 컨텍스트가 적합한 형태일 때.
