---
sidebar_position: 17
title: "모듈 시스템"
description: "Verum 컴파일 전반에서 로더, 레지스트리, ID 할당기, 키워드 규칙 및 메서드 해석이 협력하는 방식입니다."
locale: "ko"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/ko/docs/architecture/module-system"
---

# 모듈 시스템 {#module-system}

모듈 서브시스템은 `core.mesh.xds.resources`와 같은 점(.)으로 구분된
경로를 (a) 디스크상의 구체적인 파일 및 (b) 임포터에게 보이는 안정적인
내보낸 항목 집합으로 해석하는 유일한 진실 공급원(source of truth)입니다.
이것이 올바르게 동작하려면 서로 맞물린 세 가지 불변량이 유지되어야 합니다:

1. **모듈당 하나의 정규 키(canonical key).** 특정 소스 파일은 어떤
   임포트 형식으로 도달했는지와 무관하게 정규화 후 정확히 하나의 점으로
   구분된 경로로 주소 지정 가능해야 합니다.
2. **모듈당 하나의 `ModuleId`.** 여러 서브시스템이 독립적으로 동일한
   모듈의 해석을 요청하더라도, 모두 동일한 숫자 `ModuleId`에 합의해야
   합니다.
3. **컴파일당 하나의 `ModuleRegistry`.** (`Shared<RwLock<…>>` 핸들을 통해)
   레지스트리에 대한 여러 *뷰*가 존재할 수 있지만, 그 배후의 상태는
   단일한 권위 있는 레코드여야 합니다.

세 가지 중 어느 하나라도 위반하면 동일한 유형의 증상이 나타납니다.
동일한 이름과 동일한 소스 파일이 서로 다른 ID 아래에 두 번 나타나며
`Conflicting export: 'X' already exported from ModuleId(Y)` 경고가
발생합니다.

## 빠른 시작 {#quick-start}

`core.collections.map.Map`을 명시적으로 마운트하고 Verum의 정규 모듈 레지스트리를 통해 해석되는 독립 실행형 단어 카운터를 실행해 보세요:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## 세 가지 서브시스템 {#the-three-subsystems}

| 서브시스템 | 크레이트 | 역할 |
|------------|----------|------|
| `ModuleLoader` | `verum_modules` | 디스크에서 `.vr` 파일을 찾고, 파싱하며, AST를 캐시 |
| `ModuleRegistry` | `verum_modules` | 로드된 `ModuleInfo` 소유 및 ID 할당 |
| `Session` | `verum_compiler` | 권위 있는 레지스트리 및 ID 할당기 소유 |

각 컴파일은 단일 `Session`에 고정됩니다. 모든 로더와 모든 다운스트림
소비자(타입 추론, VBC(Verum 바이트코드) 코드 생성, 검증)는 세션의
핸들을 통해 읽습니다.

## 정규화 — 불변량 #1 보장 {#canonicalisation-ensuring-invariant-1}

동일한 파일이 두 가지 점 구분 경로로 나타날 수 있습니다:

- 소스에 선언된 *절대* 형식:
  `module core.mesh.xds.resources;`
- 파일 시스템에서 파생된 *상대* 형식(로더의 루트가 `core/`이므로
  파일 시스템 기반 키는 `mesh.xds.resources`가 됨).

둘 다 동일한 키로 해석되어야 합니다. `ModuleLoader`와 `ModuleRegistry`에
`cog_name`을 설정하면 이를 강제할 수 있습니다. 첫 번째 세그먼트가 cog
이름과 일치하는 모든 경로는 해당 세그먼트를 제거하여 정규화됩니다.
`CompilationPipeline::new_core`와 `CompilationPipeline::new` 모두 세션 전체 레지스트리와
세션에서 파생된 모든 로더에 `cog_name = "core"`를 고정하므로, 모든
로더가 동일한 정규화 규칙을 따릅니다.

## 통합 ID 할당 — 불변량 #2 및 #3 보장 {#unified-id-allocation-ensuring-invariants-2-and-3}

독립적인 로더가 충돌하는 ID를 발급하지 않도록 `FileId`와 `ModuleId`
할당은 `Session`이 중앙에서 소유합니다:

- `Session`이 소유하는 항목:
  - `next_file_id: Shared<AtomicU32>` — 권위 있는 `FileId` 할당기.
  - `ModuleId` 할당을 위한 `ModuleRegistry::next_id: Shared<AtomicU32>`를
    소유하는 권위 있는 `ModuleRegistry` 핸들.
- `ModuleLoader`는 별도의 `next_file_id`와 `next_module_id` 카운터를
  유지하며, `set_file_id_allocator`와 `set_module_id_allocator`를 통해
  공유 할당기를 받아들입니다.
- `Session::create_module_loader`는 생성하는 모든 로더에 두 공유
  할당기를 모두 연결합니다.
- `Session::module_id_allocator()`와 `Session::file_id_allocator()`는
  다른 곳(`CompilationPipeline::new`의 `lazy_resolver` 등)에서 생성된 보조 로더에
  `Shared<AtomicU32>` 핸들을 제공합니다.

실무 규칙: **컴파일 중에 생성되는 모든 `ModuleLoader`는
`session.create_module_loader()`를 통해 생성하거나, 세터(setter)를
통해 두 할당기를 명시적으로 연결해야 합니다.** `ModuleLoader::new(path)`를
단독으로 호출하면 비공개 카운터가 생성되어 불변량 #2를 위반하게 됩니다.

## 복제본이 아닌 단일 레지스트리 — 불변량 #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry`는 `Session`이 소유한 것과 동일한 핸들
타입인 `Shared<parking_lot::RwLock<ModuleRegistry>>` 타입을 가집니다.
`TypeChecker::set_module_registry`는 레지스트리 내용을 복제하지 않고
공유 핸들을 복제(참조 카운트 증가)하므로, 세션을 통해 등록된 지연 로드
모듈이 스냅샷 불일치(snapshot drift) 없이 타입 검사에 즉시 보입니다.

## 내보내기 중복 제거 — 나머지 절반 {#export-deduplication-the-other-half}

불변량 #1–#3이 유지되면 `ExportTable::add_export`가 중복을 올바르게
제거할 수 있습니다. 규칙은 다음과 같습니다:

- 동일한 이름 + 동일한 종류 + 동일한 `source_module` → 무동작(재내보내기
  중복 제거).
- 동일한 이름 + 하나는 `Module`, 다른 하나는 비-`Module` → 비-모듈이
  우선함(예: `public module panic;` + `public mount .panic.panic;`).
- 동일한 이름 + `Type` 대 `Function` + **동일한** `source_module` →
  단일 모듈 내에서의 *배리언트 대 타입 네임스페이스 충돌*.
  대상 진단을 방출합니다:

  > 배리언트 생성자 `Cluster`가 동일한 모듈에 선언된 `type Cluster`와
  > 충돌합니다 — 배리언트는 부모 모듈의 네임스페이스로 평탄화됩니다.
  > 배리언트 또는 타입의 이름을 변경하십시오

- 그 외의 경우 → **실제** 충돌. 동일한 이름과 종류를 가지면서 서로 다른
  `source_module`이라는 것은 진정으로 다른 두 모듈이 모두 같은 이름을
  내보낸다는 뜻이며, 임포터 스코프에서 모호성을 해소할 수 없습니다.
  다음을 방출합니다:

  > 충돌하는 내보내기: `Cluster`가 이미 `ModuleId(N)`에서 타입으로
  > 내보내졌습니다. 임포트하는 스코프에서 양쪽 모두 동일한 이름으로
  > 해석됩니다 — 하나의 이름을 변경하거나 비공개 재내보내기 뒤로
  > 스코프를 제한하십시오

:::caution{title="이 규칙이 다루지 않는 영역"}

마지막 절을 문자 그대로 읽으십시오: ***임포트하는 스코프**에서 양쪽
모두 동일한 이름으로 해석됩니다*. 충돌은 두 모듈이 단순히 같은 이름을
선언할 때가 아니라, 임포터가 모호해질 때 발생합니다.

두 모듈이 각각 `public type S`를 선언하고 세 번째 모듈이 어느 쪽도
마운트하지 않은 채 단순 이름(bare name)을 사용하는 세 개 모듈로 된
표준 라이브러리에서 확인한 결과: 베이킹(bake) 과정은 충돌하는 내보내기
진단을 **단 한 건도** 방출하지 않고 완료됩니다. 선언 계층에서는 아무도
이의를 제기하지 않습니다.

대신 일어나는 일은 한 계층 아래인 타입 테이블에서 발생하며, 조용히
진행됩니다. 해당 테이블은 *(단순 이름, 종류)* 쌍을 식별자 키로 사용하며,
자체 일관성 검사에서 동일한 이름과 종류를 가진 두 항목은 하나의 ID를
공유해야 한다고 규정하므로, 두 개의 동명 레코드는 그곳에서 충돌이
아니라 두 번 등록된 하나의 타입으로 취급됩니다. 어느 선언이 살아남을지는
타입의 절반마다 다른 규칙으로 결정됩니다. ID는 마지막 등록(last claim)에
의해, 필드 레이아웃은 첫 번째 등록(first registration)에 의해 결정됩니다.
한 모듈이 자신의 생성자가 다른 모듈의 필드 개수를 방출하는 결과를 받을
수 있습니다.

표준 라이브러리 모듈 전반에서 반복되는 타입 이름을 검사하려면 다음을
실행합니다:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

이 패턴은 타입 이름 앞의 선택적 타입 수식자(`affine`, `linear`, `unique`,
`shared`)를 건너뛰고, 프로토콜 연관 타입 선언(`type Item;`)을 제외하기
위해 `is`를 요구하며, 대문자로 시작하는 타입 식별자와 매칭됩니다.

두 선언이 필드 이름을 전혀 공유하지 않는 충돌은 컴파일러가 알 수 없는
필드 오프셋 추측을 거부하는 방출 지점에서 명확히 실패합니다. 필드
이름을 공유하는 충돌은 조용히 지나가는 부분집합인데, 해당 이름이
살아남은 레이아웃 내의 잘못된 인덱스에 실제로 *존재*하기 때문입니다.

:::

## AST 순회 폴백에서의 가시성 검사 {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module`은 내보내기 테이블 폴백(fallback) 시
모듈 AST를 순회할 때 `Visibility::Public`을 강제합니다. 비공개 선언은
임포터에게 보이지 않는 상태로 유지되어 명시적 내보내기 테이블과
일치하며, 비공개 타입에 대한 전이적 참조가 임포터의 스코프로 누출되는
것을 방지합니다.

## 불변량 요약 {#invariant-summary}

| 방지되는 실패 모드 | 근본 원인 | 강제 메커니즘 |
|---|---|---|
| 서로 다른 ID에 걸친 `Conflicting export: 'X' from ModuleId(N)` | 병렬 ID 할당기 | 통합 `Session` 카운터 |
| 동일 파일이 두 번 등록됨 | 정규화되지 않은 cog 접두사 | `cog_name` 제거 |
| 임포트된 `type X { Y }` 해석 시 `type not found: Y` | 비공개 타입 가시성 누출 | 공개(public) 전용 AST 순회 |
| 지연 로드 후 타입 검사기의 오래된 모듈 집합 | 복제된 레지스트리 스냅샷 | 공유 `RwLock<ModuleRegistry>` 핸들 |

## 공개 타입 이름 고유성 — 배리언트 테이블 계약 {#public-type-name-uniqueness-variant-table-contract}

모든 합 타입 패턴 매칭을 뒷받침하는 배리언트 생성자 테이블은 정규화된
경로(qualified path)가 아니라 **단순 이름(simple name)**을 키로
사용합니다. 동일한 빌드 구성에서 함께 활성화된 두 개의
`public type Foo is …` 선언은 두 선언의 배리언트를 모두 동일한 `Foo`
키 아래에 등록합니다. 두 번째 등록이 첫 번째 등록의 배리언트를 조용히
가려버려(shadowing), 나중에 재선언 위치와는 한참 떨어진 곳에서 런타임
*"method `Foo.X` not found"* 패닉으로 드러납니다.

표준 라이브러리 전체 래칫(ratchet)이 `core/` 전반에서 고유성을
강제합니다. 이 검사는 `@cfg`를 인식합니다 — 상호 배타적인
`@cfg(...)` 속성(`target_os`, `target_arch`, `runtime`) 뒤에 위치한
타입들은 충돌하지 **않으며** 동일한 단순 이름을 공유할 수 있습니다.
cfg 배리언트별로 병렬 구현이 실제로 필요한 경우, 각 구현을 고유한
`@cfg(...)` 뒤에 배치하고 동일한 단순 이름을 재사용하십시오.

두 구현이 동일한 개념적 이름 아래 서로 다른 타입을 필요로 할 때 `core/`에서
사용하는 명명 규율:

  * **도메인 접두사**: 보다 지역적이거나 덜 정준적인(canonical) 구현에
    접두사를 붙입니다. 더 넓은 범위를 가지는 구현은 접두사 없는 이름을
    유지합니다. 예: 벤더 간 공통인 `core.database.common.error.DbError`는
    `DbError`를 유지하고, `core.database.sqlite.native.l7_api.database`의
    SQLite 네이티브 에러는 `SqliteApiDbError`가 됩니다.

  * **벤더 접두사**: 와이어 프로토콜용: `Pg…` (Postgres), `My…` (MySQL).
    예: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`.

  * **계층 접두사**: sqlite-native 타입용:
    고수준 API 표면에는 `Sqlite…`(예: 셀 타입인 `SqliteValue`),
    C-API 표면에는 `SqliteApi…`(예: `SqliteApiValue`, `SqliteApiDbError`),
    `sqlite3_stmt_status` / 카운터 종류에는 `SqliteStat…`(예:
    `SqliteStatStmtKind`).

  * **기능 접미사**: 마커 타입용: 트랜잭션 모드 마커에 `…Mode`
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **정준 이름(canonical name)**은 더 넓은 범위를 가진 타입에 남깁니다:
    `Frame` → `core.term.render.frame` (터미널 Layer 3의 핵심인 TUI 렌더링
    Frame). `core.database.postgres.wire.frame`은 `PgFrame`이 됩니다.

## 예약 키워드와 매개변수 이름 {#reserved-keywords-and-parameter-names}

`grammar/verum.ebnf`에서는 문법 전반에 걸쳐 무조건 예약된 키워드가
단 **3개의 핵심 키워드**(`let`, `fn`, `is`)뿐입니다.

**바인딩 및 매개변수 위치**(`let <name> = ...`, `fn f(<name>: T)` 및
패턴 바인딩)에서 파서(`verum_fast_parser::pattern`)는 **총 54개의 키워드
토큰**을 거부합니다: **3개의 핵심 예약 키워드**(`let`, `fn`, `is`)에
**51개의 추가 키워드**를 더한 것입니다:

- **`is_reserved_keyword_token`에 의해 `E071`로 거부되는 45개의 추가 토큰**:
  제어 흐름 키워드(`if`, `else`, `match`, `for`, `while`, `loop`, `return`,
  `break`, `continue`), 선언 및 수식자 키워드(`type`, `mount`, `where`,
  `async`, `const`, `static`, `public`, `private`, `pub`, `unsafe`,
  `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), 그리고 렉서 예약어
  (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`, `inject`,
  `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  바인딩 위치에서 이 중 하나라도 사용하면 대상 진단을 방출합니다:

  > `'mount'는 예약 키워드이므로 여기서 식별자로 사용할 수 없습니다 — \`mount_\` 등으로 이름을 변경하십시오`

- **패턴 위치에서 고정된 비바인딩 의미를 가지는 6개 토큰**:
  `mut`, `ref`, `true`, `false`, `self`, `Self`.

나머지 문맥적 키워드(`module`, `protocol`, `implement`, `meta`, `context`,
`provide`, `using`, `spawn`, `select`, `await`, `stream`, `set`, `gen`,
`requires`, `ensures`, `invariant` 및 증명 DSL 키워드 등)는 모호하지 않은
곳에서 바인딩 및 매개변수 식별자로 허용됩니다. 전체 키워드 분류는
**[레퍼런스 → 키워드](/ko/docs/reference/keywords)**를 참조하십시오.

## 패턴 내 바이트 문자열 리터럴 {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }`는 직접 지원됩니다.
렉서가 `TokenKind::ByteString`을 생성하고, 패턴 파서가 `parse_literal_pattern`
및 리터럴-또는-범위 분기에서 이를 처리합니다.

## 대입 대상에서의 스마트 포인터 자동 역참조 {#smart-pointer-auto-deref-on-assignment-target}

스마트 포인터 수신자를 통한 필드 대입(`g: MutexGuard<Inner>`일 때
`g.val = 100`)은 필드 읽기와 동일한 자동 역참조(auto-deref) 규칙을
따릅니다.

`assignment_target_type`의 field 분기(`crates/verum_types/src/infer/env.rs`)는
요청된 필드를 가진 타입이 나타날 때까지(또는 더 이상 `Target`이 정의되지 않을
때까지) `protocol_checker.try_find_associated_type(ty, "Target")`을 통해
`Deref.Target` 연관 타입 체인을 따라가며, 최대 8홉으로 제한됩니다.
표준 라이브러리의 `Deref`/`DerefMut` 프로토콜 선언이 유일한 진실
공급원이며, 하드코딩된 스마트 포인터 목록은 없습니다. 체인은 자연스럽게
합성됩니다: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## 프로토콜 메서드 수준 타입 매개변수 스코핑 {#protocol-method-level-type-param-scoping}

다음과 같은 프로토콜 선언은

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

impl이 등록될 때 두 계층의 제네릭이 관여합니다:

- impl 수준 매개변수(예: `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- 메서드 수준 매개변수(`map`의 `B`, `F`)

두 계층이 동일한 철자(`F`가 흔한 예)를 공유하는 경우, 이들을 구조적으로
구분하기 위해 세 가지 가드가 협력해야 합니다:

1. **프로토콜 등록 시점**에, 각 메서드 수준 제네릭은 전용 스코프 내의
   새로운 `TypeVar`에 바인딩됩니다. 이것이 없으면 `fn map<B, F>`가
   `Type::Var(fresh)` 대신 `Type::Named("B")` / `Type::Named("F")`로
   로워링되어, impl 스코프 내의 독립적인 동명 참조와 모호성을 해소할
   수 없게 됩니다.

2. **`ProtocolMethod.type_param_names`**는 메서드 수준 제네릭 이름 목록을
   기록합니다. 이는 프로토콜 정의 자체의 와이어 수준에서는 사용되지
   않지만, 이후 메서드 시그니처에 대한 모든 치환 과정에서 읽힙니다.

3. **`lookup_all_protocol_methods`**는 `substitute_type_params`를 호출하기
   전에 impl 수준의 `subst_map`에서 메서드 수준 이름을 제거(prune)합니다.
   이는 Named 키 기반 impl 수준 바인딩이 동일한 철자를 가진 Named 키 기반
   메서드 수준 참조를 포획(capture)하는 것을 방지합니다.

`generalize_ordered` 역시 마찬가지로 강화되었습니다. 새로운
`generalize_with_vars` 배리언트는 호출자(`register_impl_block` 등)가
이미 impl 수준과 메서드 수준 `TypeVar`를 모두 보유하고 있고 위치 정렬
보장을 원하는 경우를 위해 이름 기반 조회 없이 정렬된 `TypeVar` 목록을
직접 받습니다.

### 위치 정렬 재정렬 {#positional-alignment-reordering}

impl이 `for_type`이 언급하는 것보다 더 많은 타입 매개변수를 선언할 때,
추가 매개변수는 위치 정렬 슬롯 **뒤**에 배치되어야 합니다. 예:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 선언 순서: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — 슬롯이 2개뿐입니다.
- 모든 호출 지점에서 `receiver.args.len()` = 2.

만약 `scheme.vars`가 선언 순서대로 저장되면 `bind_limit = 2`가
`receiver.args[0]`을 `I`에 바인딩하고 `receiver.args[1]`을 `B`에
바인딩하게 됩니다 — 완전히 잘못된 결과입니다. `F`의 슬롯은 건너뛰어지고
`B`는 클로저 타입으로 오염됩니다. 그 결과 `.next()` 호출에서 `Maybe<B>`가
`Maybe<fn(Int) -> Int>`로 나타나고, 사용자 코드는 오해의 소지가 있는
"expected Int, found fn(Int) -> Int" 오류로 실패합니다.

수정 방법: 스킴 형성 시점에, `for_type.free_vars()`에 나타나는지 여부에
따라 impl 수준 TypeVar를 분할합니다:

1. **첫 번째 블록** — `for_type`에 포함된 impl TypeVar를 선언 순서대로
   배치합니다. `receiver.args`는 여기에 위치 기반으로 바인딩됩니다.
2. **두 번째 블록** — `for_type`에 포함되지 않은 impl TypeVar. 자유
   상태로 남겨두며, 실제 호출 시 제약(bounds) 및 단일화(unification)로부터
   추론됩니다.
3. **세 번째 블록** — 메서드 수준 TypeVar(메서드 자체의 `<U>`).

`impl_var_count`는 첫 번째 블록의 크기를 저장하므로
`bind_limit = impl_var_count`가 `receiver.args.len()`과 정렬됩니다.
`register_impl_block_inner`의 Inherent 및 Protocol 분기 모두에
적용됩니다.

회귀 테스트 범위:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —
`once_with(|| 5).map(|x| x*10).next()` 재현 사례.

## 프로토콜 메서드를 호출하는 스마트 포인터 수신자 {#smart-pointer-receivers-calling-protocol-methods}

### 메서드 해석 진입점에서의 자동 역참조 캐스케이드 {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl`은 메서드 조회를 실행하기 전에 수신자의
`Deref.Target` 체인을(최대 8홉으로 제한) 따라갑니다. 캐스케이드는 현재
계층이 메서드를 소유하는 즉시 중단되므로 `mutex.lock()`은 내부 `T`가
아니라 여전히 `Mutex`에 바인딩됩니다. 언래핑(unwrap) 결과로 본질적으로
크기가 정해지지 않은(unsized) `Type::DynProtocol`이 생성되면, dyn 프로토콜이
유효한 메서드 수신자로 동작하려면 참조 뒤에 존재해야 하므로 수신자를
`&dyn ...`으로 감쌉니다.

헬퍼 `type_or_dyn_has_method`는 어떤 스마트 포인터 타입도 특수 처리하지
않고 "이 타입이 여기서 메서드를 소유하는가?"에 대해 구조적으로 답합니다 —
고유 메서드 테이블, 프로토콜 impl 집합, 그리고 (dyn 프로토콜의 경우)
프로토콜 선언을 조회합니다. 하드코딩된 Heap/Shared/MutexGuard 목록은
없으며, 표준 라이브러리의 `Deref.Target` 연관 타입 선언이 전적으로
캐스케이드를 구동합니다.

### Dyn 프로토콜 메서드 조회 {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods`는 이제 `Type::DynProtocol { bounds }`를
일급 수신자로 처리합니다. (순수 dyn의 경우 항상 그렇듯) 구체적인 impl이
등록되지 않은 경우, 바인딩된 각 프로토콜의 `ProtocolDecl.methods`에서
메서드 시그니처를 직접 제공합니다. 이는 `(&dyn Protocol).method(...)`가
항상 디스패치되던 방식을 그대로 반영한 것으로, 이제 dyn 프로토콜 타입은
조회 경로에서 일급 시민입니다.

### 진단 폴백 {#diagnostic-fallback}

직접 `Heap<dyn P>.method()` 디스패치는 캐스케이드 + 후속 캐스케이드
해석(아래 참조)을 통해 완전히 연결되어 있습니다. 잔여 `MethodNotFound`
힌트는 안전망으로 남아 있습니다. 특정 호출 지점에서 상위 조건으로 인해
캐스케이드가 전파되지 못하는 경우, 사용자는 조용한 "no method named …"
오류 대신 명시적 역참조 우회 방법에 대한 안내를 받습니다:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

정상적인 조건에서는 `Heap<dyn P>` / `Shared<dyn P>`에 대해 이 진단이
더 이상 발생하지 않습니다. 출력에 이 진단이 나타난다면 캐스케이드의
버그를 의미하므로 보고되어야 합니다.

### 후속 캐스케이드 dyn 프로토콜 해석 {#post-cascade-dyn-protocol-resolution}

캐스케이드는 `Heap<dyn P>` / `Shared<dyn P>`에 대해 `&dyn P`에 도달하지만,
(순수 `DynProtocol` 수신자를 매칭하는) **조기(early)** DynProtocol 분기가
캐스케이드 이전에 실행되므로 감싸진 형태는 이를 놓칠 수 있습니다.
**후속 캐스케이드(post-cascade)** 해석이 조기 분기를 미러링합니다:

1. `recv_ty`에서 참조 계층 한 겹(`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`)을 벗겨냅니다.
2. 벗겨낸 타입이 `Type::DynProtocol { bounds, .. }`이면, `bounds`를
   순회하며 `protocol_checker.get_method_type(protocol_name, method)`에서
   메서드를 제공합니다.
3. 인자를 타입 검사하고 프로토콜의 메서드 타입을 반환합니다.

캐스케이드와 결합되어 전체 체인을 완성합니다:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` 역시 마찬가지로 참조 계층 한 겹을 벗겨내므로
캐스케이드의 정지 조건이 후속 캐스케이드 해석기와 일치합니다. `&dyn P`가
이미 메서드를 소유하고 있다면 캐스케이드는 더 이상의 대상을 헛되이
따라가지 않고 중단됩니다.

회귀 테스트 범위:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr`은
`Heap<dyn P>`, `Shared<dyn P>`, 직접 `&dyn P` 세 가지 형태를 모두
다룹니다.
