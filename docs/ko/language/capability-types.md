---
sidebar_position: 28
title: 권한 타입
description: "T with [Read, Write, ...]를 사용한 타입 안전한 권한 감쇠."
locale: "ko"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/ko/docs/language/capability-types"
---

# 권한 타입 {#capability-types}

Verum에는 서로 보완적인 두 가지 의존성 주입 메커니즘이 있습니다:

- **컨텍스트(Contexts)** (`using [Database, Logger]`) — 함수가 *어떤* 리소스를
  필요로 하는지 지정합니다.
- **권한(Capabilities)** (`Database with [Read]`) — 함수가 이미 보유한 리소스로
  *무엇을* 할 수 있는지 제한합니다.

권한 타입은 호출 지점보다 앞선 타입 수준에서 타입의 유효 API를 좁힙니다.
`Database with [Read]`는 `.write(...)`를 호출할 수 **없습니다** — 런타임 검사
때문이 아니라 메서드 해석 단계에서 해당 심볼을 찾지 못하도록 거부하기 때문입니다.

## 빠른 시작 {#quick-start}

`context`, `using [...]`, `provide`를 사용하여 명시적인 권한 경계를 표현해 보십시오:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## 세 가지 권한 계층 비교 {#three-capability-layers-compared}

| 메커니즘 | 문법 / 모듈 | 강제 시점 | 제어 대상 |
|---|---|---|---|
| **컨텍스트 시스템 (DI)** | `using [Database, Logger]` + `provide` | 컴파일 타임 연결 + 태스크 로컬 조회 | 함수가 도달할 수 있는 서비스 의존성 *종류* |
| **권한 타입 (Capability types)** | `Database with [Read]` | 컴파일 타임 메서드 해석 (0 ns) | 이미 스코프에 있는 핸들에서 *어떤 연산*이 보이는지 (감쇠 전용) |
| **CBGR `epoch_caps` & `PermissionRouter`** | `ThinRef` 권한 비트 / `core.security.permission` | 런타임 메모리/OS 경계 검사 | 포인터 읽기/쓰기/위임 권한 및 호스트 OS 리소스 정책 |

## 문법 {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

예제:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...)는 동작합니다 (Read 권한이 .query를 제공함)
    // db.write(...)는 타입 검사 단계에서 거부됩니다
}
```

## 내장 권한 어휘 {#the-built-in-capability-vocabulary}

문법에 정의된 어휘는 다음과 같습니다:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

모든 `identifier`가 사용자 정의 권한으로 사용될 수 있으므로 사용자 코드가 내장
목록에만 제한되지 않습니다. 내장 권한들은 단지 표준 라이브러리가 사용하는
컴파일러 인지 관례일 뿐입니다.

## 서브타이핑 {#subtyping}

권한의 **상위 집합(superset)**을 가진 권한 타입은 더 적은 권한을 가진 타입의
서브타입(subtype)입니다:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

권한 목록에는 적어도 하나의 권한이 포함되어야 합니다 — 비어 있는 `T with []`는 파서에서 `error<E076>`으로 거부됩니다(권한 한정자가 필요하지 않을 때는 일반 `T`를 사용하십시오).

이것이 호출 지점에서의 **자동 감쇠(automatic attenuation)**의 기반입니다. 변환
코드를 직접 작성할 필요 없이, 컴파일러가 피호출자가 요구하는 권한이 호출자가
제공하는 권한의 부분집합인지 검사합니다.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // fn log_stats(db: Database with [Read]) 호출
    migrate(db);        // fn migrate(db: Database with [Read, Write]) 호출
    purge_deleted(db);  // fn purge(db: Database with [Admin]) 호출
}
```

세 내부 호출 모두 자신이 요구하는 권한의 서브타입을 전달받습니다.

## 합집합을 통한 합성 {#composition-via-union}

단일 권한 항목은 `|`를 사용한 **합집합(union)**이 될 수 있으며, "이 권한들 중
어느 하나만 있어도 충분함"을 의미합니다:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute`는 둘 중 하나로 충족되는 단일 권한 슬롯입니다. 권한 목록에서의
합집합은 두 개의 개별 권한을 나열하는 것과 구별됩니다:

```verum
[Read | Execute]       // 슬롯 1개, 둘 중 하나 필요
[Read, Execute]        // 슬롯 2개, 둘 다 필요
```

:::caution{title="합집합 형태는 아직 컴파일되지 않습니다"}

쉼표 형태는 구현되어 있지만 합집합 형태는 아직 구현되지 않았습니다.
`Resource with [Read, Execute]`는 파싱되지만 `Resource with [Read | Execute]`는
`unclosed delimiter ']'`를 보고합니다 — 파서가 권한 슬롯당 하나의 식별자만 읽고
`|`에서 멈추기 때문입니다. 이 선택 문법은 문법 명세(`capability_or_expr`)에는
존재하므로 기능에 대한 반대가 아니라 파서의 미구현 간극입니다.
이 기능이 반영될 때까지는 요구 사항을 쉼표 목록이나 두 개의 오버로드로 작성하십시오.

:::

## 정제된 타입 선언 {#declaring-refined-types}

`type`을 사용하여 특정 감쇠에 이름을 붙일 수 있습니다:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="감쇠는 강제 적용되며, 이름은 일반 식별자입니다"}
`with [...]`는 실제로 동작하며 엄격하게 **강제**됩니다 — 감쇠가 제거한 메서드에
대한 호출은 거부됩니다:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

`type File.Read is ...`처럼 점으로 묶인 선언 이름은 사용할 수 없습니다.
`type_def`는 경로가 아니라 일반 `identifier`를 받으며(`grammar/verum.ebnf`),
파서 역시 `error<E044>: expected `is` keyword in type definition`을 보고합니다.
묶음 표기 대신 `core/`와 `core-tests/`에서 이미 사용하는 방식처럼
`FileRead`, `DatabaseReadOnly`, `DbAdmin` 같은 접두사를 사용하십시오.
:::

접두사는 명명 관례일 뿐 런타임 의미는 없습니다. 실제 의미를 운반하는 것은
권한 목록입니다.

그러면 함수 경계에서 이 좁혀진 이름을 사용하여 소통할 수 있습니다:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## 컨텍스트 시스템과의 상호작용 {#interaction-with-the-context-system}

컨텍스트(`using [...]`)와 권한 감쇠 타입(`T with [...]`)은 직교적으로 합성됩니다: `using [...]`에서 컨텍스트를 요청하고(선택적으로 `Database.readonly()` 같은 컨텍스트 메서드를 통해 변환할 수 있음), 타입이 지정된 매개변수를 통해 권한이 한정된 값을 전달하십시오:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // `using`을 통해 Logger 및 조건부 Analytics 주입 (DI)
    // `db`는 `with [Read]`를 통해 타입 수준에서 좁혀짐
}
```

`with [...]`는 타입 표현식 한정자이므로 `using [...]` 절 내부에서 직접 파싱되지 않는다는 점에 유의하십시오. 주입된 컨텍스트를 좁히려면 변환된 컨텍스트 메서드를 사용하거나(예: `using [Database.readonly()]`) 권한이 한정된 타입 매개변수를 전달하십시오.

## 권한을 준수하는 표준 라이브러리 프로토콜 {#stdlib-protocols-that-respect-capabilities}

표준 라이브러리의 프로토콜은 권한 요구 사항에 대해 제네릭입니다. 일반적인 패턴은
다음과 같습니다:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation`은 `DatabaseReadOnly`를 받을 수 없습니다 — 프로토콜 바운드가 이를
금지합니다.

## 경계에서의 권한 검사 {#capability-assertion-at-call-sites}

일반 Verum 코드 내부에서 권한 검사는 순전히 정적입니다. 함수 매개변수 타입(`db: Database with [Read, Write]`)이 어떠한 런타임 매크로나 캐스트 없이도 컴파일 타임에 감쇠를 강제합니다.

타입이 지정되지 않은 경계(예: FFI 핸들 또는 외부 서술자)에서는 권한을 검증하고 좁혀진 권한 타입을 담은 `Result`를 반환하는 검사된 생성자로 경계를 감싸십시오:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

일단 생성되고 나면 정적 서브타입 관계가 모든 하위 호출 전반에 걸쳐 권한 집합을 자동으로 전달합니다.

## `&T`, `&mut T` 및 티어와의 관계 {#relationship-with-t-mut-t-and-tiers}

권한 감쇠는 참조 티어와 독립적입니다. 자유롭게 결합할 수 있습니다:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

권한 목록이 참조 대상에 붙을 때는 괄호로 묶으십시오: `&(T with [R])`. 괄호 없는
형태인 `&T with [R]`은 "T에 대한 참조를 만든 다음 [R]로 확장"으로 파싱됩니다 —
구문 위치는 다르지만 실질적인 효과는 같으며, 명시적 괄호가 권장됩니다.

## 예제 {#examples}

### 읽기 전용 파일 핸들 {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // 여기서 f.write(...)는 타입 오류입니다.
}
```

### 관리자 전용 마이그레이션 {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

관리자가 아닌 호출자는 스코프 내에 `[Read, Write, Admin]`이 없으면 **함수의 인자
타입을 지칭하는 것조차 불가능**합니다. 권한 타입은 함수 경계에서 권한 실패를
드러냅니다.

### 최소 권한 인증 안전 로거 {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger는 잠재적으로 [Logging, Metrics, Config, Auth]를 가질 수 있다고 가정합니다

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token()은 타입 오류입니다
}
```

## 문법 {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## 참고 {#see-also}

- **[컨텍스트 시스템](/ko/docs/language/context-system)** — `using [...]`, DI.
- **[참조](/ko/docs/language/references)** — 3-티어 참조.
- **[타입](/ko/docs/language/types)** — 타입 문법에서 권한 타입의 위치.
- **[`stdlib/security`](/ko/docs/stdlib/security)** — 권한 인식 기본 요소.
