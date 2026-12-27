---
sidebar_position: 8
title: 선형 및 아핀 타입
description: "정확히 한 번(linear) 또는 최대 한 번(affine) 사용하는 리소스를 타입 수준에서 표현하며, 런타임 비용 없이 컴파일 타임에 강제합니다."
locale: "ko"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/ko/docs/language/linearity"
---

# 선형성 — 선형 및 아핀 타입 {#linearity-linear-and-affine-types}

> **요약.** *선형(linear)* 값은 **정확히 한 번** 소비되어야 합니다. *아핀(affine)* 값은 **최대 한 번** 소비될 수 있습니다. 일반 값은 **무제한(unrestricted)**입니다(0회 이상 사용). 선형성은 컴파일 타임 속성이므로 런타임에는 사라집니다.

```verum
type affine FileHandle is { fd: Int };   // 버릴(drop) 수는 있으나 복제할 수 없음
type linear Promise<T> is { pending: Shared<Cell<T>> }; // 반드시 해결(resolve)되어야 함
type Point is { x: Int, y: Int };        // 일반 타입 — 자유롭게 복제/드롭 가능
```

:::caution{title="리소스 정리"}
리소스 수식자는 값이 사용될 수 있는 횟수를 제약할 뿐, 그 자체로 모든 실행 경로에서 소멸자가 올바르게 실행됨을 보장하지는 않습니다. 인터프리터와 네이티브 AOT 모두 소유된 아핀/선형 튜플 구조 분해(`let (key, value) = entry;`, 부분 패턴 `(key, _)` 포함)를 지원하며, 인터프리터는 해석된 아핀 지역 변수를 레코드와 배리언트로 이전하는 것도 지원합니다. 제네릭 호출, 풀(pool) 소유권, 그리고 네이티브 프로그램에서의 일반적인 자동 소멸은 아직 불완전합니다. 스코프 종료 시 핸들을 닫거나 락을 해제하는 동작에 의존하기 전에 해당 API의 정리 계약을 확인하십시오. [구현 상태](#implementation-status)를 참고하십시오.
:::

## 빠른 시작 {#quick-start}

스코프 종료 시 안전하게 드롭되는 `affine` 리소스와 함께, `redeem`에 의해 정확히 한 번 소비되어야 하는 `linear` 리소스(`OneTimeTicket`)를 선언합니다:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## 왜 선형성인가? {#why-linearity}

대부분의 타입 시스템은 값이 **무엇**인지 추적합니다. 선형성은 여기에 직교하는 질문을 덧붙입니다. 바로 값을 **몇 번** 사용할 수 있는가입니다. 값이 하나의 *리소스*를 나타낼 때 던지는 질문이 정확히 이것입니다.

| 리소스 | 선형성이 없을 때의 문제 | 의도된 리소스 계약 |
|---|---|---|
| 파일 핸들 | 이중 닫기 / 누수 | 닫기가 **정확히**(linear) 또는 **최대**(affine) 한 번 실행됨 |
| 락 가드 | 두 번 해제 / 미해제 | `MutexGuard`가 락을 획득한 영역 밖으로 탈출할 수 없음 |
| 네트워크 연결 | 소켓 누수 | 모든 `Connection`이 정적으로 `.close()`로 끝남 |
| 데이터베이스 트랜잭션 | 실수로 이중 커밋 | `Tx`는 `commit()` 또는 `rollback()` 중 하나로만 소비됨 |
| 암호화 논스(nonce) | 논스 재사용 | `Nonce`는 선형 타입 — 재사용은 타입 오류 |
| 물리적 권한 토큰 | 실수로 복제 | `AdminToken`은 연산당 한 번만 사용 |
| GPU 버퍼 | 매핑 해제 후 해제(free-after-unmap) | 매핑이 버퍼를 소비하고, 매핑 해제가 복원함 |
| 단발성 송신자(one-shot sender) | 두 번 전송 | `oneshot.Sender<T>`가 `.send(v)`로 이동하며 소멸 |

**부분구조 타입 이론**(Girard, Wadler)과 **Linear Haskell**에서 영감을 받은 Verum의 해법은, 타입 정의에 일급 속성으로 선형성을 부여하는 것입니다. 그러면 컴파일러가 복제되거나 버려져서는 안 되는 값의 복제·폐기를 원천적으로 막습니다.

### 대안과의 비교 {#compared-with-alternatives}

| 접근법 | 한계 | Verum |
|---|---|---|
| Rust 이동/빌림 | 선형성이 암묵적 — 비-`Copy` 타입은 모두 아핀이며, 드롭을 금지할 방법이 없음. 스코프 종료 시 `Drop` 트레이트 실행. | 명시적 `linear`가 소비를 강제함; `affine`은 Rust의 기본값과 일치. |
| C++ `unique_ptr` | 복제는 금지되지만 컴파일러가 삽입하는 소멸자 때문에 **항상** 드롭됨 — "반드시 소비되어야 함" 검사가 없음. | `linear`가 정적으로 소비를 증명함. |
| Haskell `LinearTypes` | 선형성이 타입이 아니라 화살표(`a %1 -> b`)에 붙음. 전파가 번거로움. | **타입**에 선형성 부여 — 레코드/배리언트를 통해 자동 전파됨. |
| 세션 타입(예: `session-haskell`) | 별도의 DSL이라 일반 코드와 섞기 어려움. | 세션 타입이 일반 선형 값이 되어 단일 모델로 통합됨. |
| 런타임 리소스 관리자 | 이중 닫기를 런타임에 잡거나 아예 잡지 못함. | 프로그램 실행 전에 타입 검사기가 잡아냄. |

## 세 가지 리소스 카인드 {#the-three-resource-kinds}

Verum의 모든 타입은 **리소스 카인드(resource kind)**를 가지며, 컴파일러가 타입 정의로부터 이를 도출합니다.

```
ResourceKind = Copy      // 무제한 사용
             | Affine    // 최대 한 번
             | Linear    // 정확히 한 번
```

규칙:

- 일반 값은 **무제한** 사용이 가능합니다. `T: Copy` 바운드의 경우, 검사기는 저장된 필드와 배리언트 페이로드를 기준으로 정준 `Copy` 구현을 검증합니다. 불변 참조는 복제할 수 있습니다. 배타적 참조와 아핀 또는 선형 페이로드는 거부됩니다. 제네릭 필드 타입 `T`에는 `T: Copy` 근거가 필요합니다. `Drop` 특수화는 그 타입 인자가 `Copy`가 다루는 모든 경우를 배제할 때 공존할 수 있습니다.
- 타입이 `affine`으로 선언되었**거나** 필드 중 하나라도 아핀이면 그 타입은 **Affine**입니다.
- 타입이 `linear`로 선언되었**거나** 필드 중 하나라도 선형이면 그 타입은 **Linear**입니다.

이것이 *전염 규칙(contagion rule)*입니다. 구조적 컨테이너는 내부 페이로드 중 가장 엄격한 리소스 규율을 **상속**합니다. 별도의 어노테이션 없이도 선형성이 합성될 수 있는 이유가 바로 이 규칙입니다.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// Some 페이로드가 Affine이므로 MaybeFile은 자동으로 Affine이 됩니다
```

## 문법 {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Verum은 핵심 어휘 키워드로 `let`, `fn`, `is`만 지정하고 있지만, `linear`와 `affine` 역시 렉서에서 예약된 토큰이므로 변수 바인딩 위치에서는 거부됩니다(`E071`).

### 문법 예시 {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// 선형성 인식 내용을 담은 제네릭
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>>는 전염 규칙에 의해 자동으로 Linear가 됩니다.
```

## 첫 번째 예시 — 닫지 않을 수 없는 파일 {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f가 이 호출로 이동되어 소비됩니다.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

사용 예:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // 빌림, 소비하지 않음
    close(f);                    // 정확히 여기서 소비됨
    // close(f); // 오류: f는 이미 소비되었습니다
}
```

`close(f)`를 잊어버리면 `f`는 단순히 *드롭*되며, `affine`은 이를 허용합니다. 닫기를 **필수**로 만들고 싶다면 선형으로 선언하십시오.

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // 스코프 끝에서 오류: f는 선형 값이며 아직 소비되지 않았습니다
}
```

이제 같은 프로그램은 모든 제어 흐름 경로에서 `close(f)`를 호출할 때까지 컴파일되지 않습니다.

## 이동, 빌림, 소비 {#moving-borrowing-consuming}

모든 값에는 세 가지 연산이 존재하며, 선형성은 그중 허용되는 연산을 바꿉니다.

| 연산 | Copy | Affine | Linear |
|---|---|---|---|
| 암묵적 복사 `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| 이동 `let b = a; use(b)` | ✓ | ✓ | ✓ |
| 드롭(스코프 종료 시 소비되지 않음) | ✓ | ✓ | ✗ |
| 빌림 `&a` / `&mut a` | ✓ | ✓ | ✓ |
| 바인딩 없는 패턴 매칭 | ✓ | ✓ | ✗ |

빌림은 선형성과 무관하게 **항상** 허용됩니다. 참조는 대상을 절대 소비하지 않습니다.

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek`는 공유 참조를 받으므로, 호출이 반환된 뒤에도 호출자는 여전히 선형 연결을 소유합니다.

## 패턴 매칭으로 소비하기 {#consuming-by-pattern-matching}

선형 레코드를 구조 분해하면 레코드가 소비되고 각 필드가 고유한 리소스 카인드를 가진 채 개별적으로 산출됩니다.

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o는 소비되고, slot은 Linear
    slot.take().unwrap()         // 여기서 slot이 소비됨
}
```

선형 *배리언트* 타입의 경우, `match`의 모든 분기가 페이로드를 소비해야 합니다.

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // sock 소비
    Live(conn)      => conn.shutdown(),  // conn 소비
    Closed          => {},                // 소비할 것 없음
}
```

컴파일러는 **모든** 분기가 페이로드를 빠짐없이 처리하는지 검증합니다. 페이로드를 소비하지 않고 넘어가면 타입 오류(linear) 또는 경고(affine + `@must_use`)가 발생합니다.

## 선형 값 분할하기 {#splitting-a-linear-value}

전이중(full-duplex) 연결을 수신기(reader)와 송신기(writer)로 나누는 것처럼, 하나의 선형 값을 두 개로 분할해야 할 때가 있습니다.

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

반환된 두 부분 모두 선형성을 상속받으므로, 호출자는 각각을 여전히 소비해야 합니다.

이름 있는 소유된 아핀 또는 선형 튜플을 구조 분해(`let (key, value) = entry;`, `let (key, _) = entry;` 같은 부분 패턴 및 투명 타입 별칭 포함)하면 바인딩된 각 구성 요소의 소유권을 복제 없이 직접 이전하며, 건너뛴 구성 요소는 Tier 0과 Tier 1 AOT 모두에서 스코프 종료 시 정리됩니다. 역참조된 빌림으로부터 아핀이나 선형 구성 요소를 꺼내어 이동하거나 허가되지 않은 필드 이동을 통해 꺼내는 행위는 여전히 거부됩니다.

## 선형 값 빌리기 {#borrowing-a-linear-value}

선형성은 참조를 깨뜨리지 **않습니다**. 선형 타입 `T`에 대한 `&T`나 `&mut T`는 그 수명 동안 여전히 자유롭게 복사 가능한 빌림입니다.

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db는 여전히 살아 있는 선형 값이므로 아래에서 반드시 소비해야 함
    db.close();
}
```

경험 법칙: **선형성은 소유권을 다스리고, 참조는 수명을 다스립니다.** 둘은 직교적으로 합성되며, CBGR(권한 기반 세대 참조) 시스템이 GC 없이도 수명 측의 안전성을 보장합니다.

## 선형 함수 화살표 {#linear-function-arrows}

Verum은 화살표 수준이 아니라 타입 수준의 선형성을 사용합니다. 하지만 화살표가 중요해지는 경우가 하나 있는데, 바로 **고차 소비자**입니다. 선형 인자를 소비하는 클로저는 자기 자신이 복제될 수 없습니다. 복제되면 단 하나의 인자가 두 번 소비되기 때문입니다. 컴파일러는 이를 자동으로 추론합니다.

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// 전달된 클로저가 환경 안으로 선형 값을 이동시키면
// 선형 캡처(linear-capturing) 클로저로 취급됩니다.
```

대부분의 경우 이를 명시적으로 신경 쓸 필요가 없으며, 클로저 캡처 규칙이 알맞은 카인드를 자동으로 도출합니다.

## 선형성과 비동기(async) {#linearity-and-async}

선형 매개변수를 받는 `async fn`은 호출 시 매개변수를 한 번 소비합니다. 선형 데이터를 캡처하는 태스크를 스폰하면 한 번을 초과하여 `await`하거나 복제할 수 없는 태스크 핸들이 생성됩니다.

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // 오류: task는 선형 데이터를 캡처하며 이미 await되었습니다
}
```

선형 데이터를 캡처하는 태스크나 `Future<T>`는 선형성을 상속받으며 반드시 한 번 소비되어야 합니다.

## 패턴: 정준 선형 API {#patterns-canonical-linear-apis}

### 선형 self 매개변수를 통한 타입 상태(typestate) {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

모든 전이는 이전 상태를 **소비**하고 새 상태를 **생성**합니다. 컴파일러는 닫힌 연결로 데이터를 보내거나 연결을 두 번 닫는 일이 절대 불가능함을 증명합니다.

### 컴파일 타임 완전성을 갖춘 빌더 {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()`는 `.host(..)`와 `.auth(..)`를 거친 뒤에만 호출할 수 있습니다. 중간 빌더들이 선형이므로 도중에 버릴 수 없습니다.

### 단발성 채널 {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // Sender를 소비하므로 두 번 보낼 수 없음
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### 권한 토큰 {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n이 소비되어 재사용이 불가능함
    ...
}
```

암호학의 고전적 실수인 논스 재사용이 *타입 오류*가 됩니다. 런타임 검사도, 코드 리뷰 규율도 필요 없습니다.

## 다른 기능과의 상호작용 {#interaction-with-other-features}

### 정제 타입과 함께 사용하기 {#with-refinement-types}

선형성과 정제는 서로 직교합니다. 정제된 선형 타입을 만들 수 있습니다.

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

정제는 SMT가 검사하고 선형성은 리소스 추적기가 검사합니다. 어느 쪽도 다른 쪽을 대체하지 않습니다.

### 컨텍스트 시스템과 함께 사용하기 {#with-context-system}

컨텍스트 경계를 통과하는 선형 값도 여전히 선형입니다.

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx는 action에 의해 소비되거나 action이 오류를 반환함
}
```

### CBGR(권한 기반 세대 참조)과 함께 사용하기 {#with-cbgr-three-tier-references}

참조는 티어와 무관하게 값을 소비하지 않습니다.

| 참조 | 선형 `T`와의 상호작용 |
|---|---|
| `&T` | 선형 `T`를 소비하지 않고 빌립니다. 수명은 CBGR(권한 기반 세대 참조)이 관리합니다. |
| `&mut T` | 배타적으로 빌립니다. 빌림이 끝나면 호출자가 소유권을 되찾습니다. |
| `&checked T` | 동일한 의미론이며, 컴파일 타임에 수명을 증명합니다. |
| `&unsafe T` | 빌림이 선형성을 위반하지 않는 이유를 호출자가 직접 문서화해야 합니다. |

### 공패턴(copattern)과 함께 사용하기 {#with-copatterns}

소비자가 선형적으로 구동한다면 `cofix` 스트림도 선형 값을 산출할 수 있습니다. 이것이 `async` 제너레이터가 일회성 의미론을 보존하는 방식입니다.

## 흔한 함정 {#common-pitfalls}

### "`match`의 모든 분기가 값을 이동시켜서 사용할 수가 없습니다" {#i-can-t-use-match-because-every-arm-moves-the-value}

바로 그것이 목적입니다. 모든 분기가 선형 값을 밖으로 이동시키면 컴파일러는 통과시킵니다. 일부 분기가 소비하지 않으면 오류가 발생하며, 이는 실제로 그 경로에서 리소스 누수가 일어나는 버그입니다.

### "태스크 간에 선형 값을 공유해야 합니다" {#i-need-to-share-a-linear-value-between-tasks}

공유할 수 없습니다. 그렇게 하면 단일 소비 원칙을 위반하기 때문입니다. `Shared<Cell<T>>`로 감싸거나 채널을 통해 소비자 태스크로 전달하십시오. "공유 소유권"과 "선형성"은 서로 모순되며, 선형 값은 정확히 하나의 소비자에게 속합니다.

### "선형으로 만들고 싶은데 필드가 `Copy`인 `Int`입니다" {#i-want-linear-but-my-field-is-int-which-is-copy}

선형성은 **위로** 전파되지 **아래로** 전파되지 않습니다. 선형 레코드는 `Copy` 필드를 담을 수 있으며, 패턴 매칭으로 그 필드를 읽으면 레코드가 소비되고 기본 타입 필드들이 풀려납니다. 풀려난 기본 타입 값들은 자유롭게 사용할 수 있습니다.

### "Rust에서는 `Drop`이 소멸자를 실행해 주는데, Verum은 왜 다른가요?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Verum의 `linear`는 **조용한 드롭이 버그를 숨기기 때문에** 이 편의를 의도적으로 금지합니다. 스코프 종료 시 자동 정리를 원한다면 `affine`에 `@must_use` 속성을 함께 사용하십시오. 컴파일러가 경고는 띄우되 막지는 않습니다.

### "`if`의 한 분기에서 소비하는 것을 잊었습니다" {#i-forgot-to-consume-in-one-branch-of-an-if}

리소스 검사기는 도달 가능한 **모든** 제어 흐름 경로를 따라 선형 값이 소비될 것을 요구합니다. 한 분기에서 `tx`를 소비하고(예: `tx.commit()`) 다른 분기에서는 소비하지 않은 채 빠져나가면 컴파일러는 해당 함수를 거부합니다. 모든 분기에서 `tx`를 소비(`tx.commit()` 또는 `tx.rollback()`)하거나, 소비하는 호출을 `if` 표현식 뒤로 옮기십시오.

## 선형성과 제네릭 {#linearity-and-generics}

`T: Any`에 대한 제네릭은 `T`의 리소스 카인드와 무관하게 허용되지만, 컴파일러가 카인드 제약을 전파합니다.

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

`T`가 선형 타입일 때 호출되면 인자 `v`는 정확히 한 번의 사용처로 흘러가야 합니다. 이 경우에는 한 번의 사용에 해당하는 `Some(v)` 안으로 들어갑니다. 제네릭 코드는 이를 신경 쓰지 않으며, 인스턴스화 지점이 이를 검사합니다.

특정 카인드를 명시적으로 요구하려면 **선형성 바운드**를 사용하십시오.

```verum
fn drop_silently<T: Affine>(_: T) {}
// T가 Copy 또는 Affine일 때만 호출 가능하며, Linear일 때는 절대 호출 불가
```

알지 못하는 매개변수의 암묵적 복제가 필요한 함수는 `T: Copy`를 요구할 수 있습니다. 호출자는 이에 맞는 선언을 제공해야 합니다.

컴파일된 선언 인터페이스는 소거된 호출 규약과 별도로 소스 매개변수 및 반환 타입을 보존합니다. 따라서 생성자 결과와 호출 가능 바운드는 직렬화, 링킹, 특수화 이후에도 제네릭 소유권 증거(witness)를 제공할 수 있습니다. 선언 근거가 누락된 경우는 미지(unknown)로 남으며, 소거된 반환 타입이나 텍스트 형태의 타입 힌트만으로는 소유권 이전을 인가할 수 없습니다. 이러한 메타데이터 보존이 완전한 제네릭 정리나 네이티브 소멸자 커버리지를 보장하는 것은 아닙니다.

## 선형성과 프로토콜 {#linearity-and-protocols}

프로토콜 메서드는 `self`, `&self`, `&mut self`를 받을 수 있습니다. 선형 타입에서 `fn(self)`는 수신자를 **소비**합니다.

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // 소비함
    fn size(&self) -> Int { fs_size(self.fd) } // 빌림
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

선형 타입이 구현할 수 있어야 하는 프로토콜은 수신자를 신중하게 선언해야 합니다. 그렇지 않으면 구현자가 해당 메서드를 제공할 수 없습니다.

## 구현 상태 {#implementation-status}

| 기능 | 상태 | 비고 |
|---|---|---|
| `linear` / `affine` `type_def` | **안정** | 타입 수준에서 선언 |
| 리소스 카인드 추적 | **안정** | 세 가지 카인드: Copy / Affine / Linear |
| 전염 규칙(필드 기반 카인드) | **안정** | 레코드가 가장 엄격한 필드의 카인드를 상속 |
| 선형 `self`의 1회 소비 | **안정** | 추론 단계에서 강제 |
| `if`/`match` 분기 간 드롭 검사 | **성숙 단계** | 모든 분기가 동등하게 소비/이동해야 함 |
| 루프 간 드롭 검사 | **실험적** | 선형성 테스트 스위트에서 검증 |
| 제네릭의 `Linear` / `Affine` 카인드 바운드 | **실험적** | 파서는 인식하나 추론은 부분적 |
| 아핀 및 선형 튜플 구조 분해 | **지원됨** | Tier 0과 Tier 1 AOT 전반에서 이름 있는 소유 지역 변수, 매개변수, 부분 `(k, _)`, 투명 별칭 지원 |
| 레코드와 배리언트로의 아핀 이전 | 부분 지원 | 인터프리터에서 해석된 지역 선언에 한해 지원; 제네릭 소유권은 미완성 |
| 네이티브 자동 소멸 | 미완료 | 리소스 수식자가 네이티브 소멸자 실행을 보장하지는 않음 |
| 선형성 다형 화살표 | 미지원 | — |

적합성 픽스처는 `vcs/specs/L0-critical/memory-safety/`(`cbgr-analysis/linear_types.vr` 및 `linear_unconsumed_on_one_branch.vr` 포함)에 있습니다. 컴파일 타임 사용 검사와 런타임 정리는 별개의 요구사항이므로, 한쪽을 통과한다고 해서 다른 쪽이 보장되지는 않습니다.

## 자주 묻는 질문(FAQ) {#faq}

**선형성이 `&T`에도 상속되나요?** 아니요. 참조는 항상 무제한이며, 기저 소유자만 추적됩니다.

**선형 타입에 대해 `Clone`을 구현할 수 있나요?** 예. 명시적 `clone`은 자기만의 소비 의무를 지닌 새로운 리소스를 생성할 수 있습니다. 동일한 선형 저장소에 대해 정준 `Copy` 마커를 선언하면 E405가 발생합니다.

**선형성이 런타임 성능에 영향을 주나요?** 아니요. 이는 컴파일 타임 규율입니다. 생성된 코드는 Rust 프로그래머가 손으로 작성한 코드와 동일합니다.

**`Shared<T>`와 `Heap<T>`는 어떻게 되나요?** `Shared<T>`는 참조 카운트를 사용하므로 복제 가능하며, 따라서 선형 페이로드를 직접 감쌀 수 없습니다. `Heap<T>`는 유일한 소유 박스이므로 선형 페이로드를 자유롭게 담을 수 있습니다.

**Rust의 소유권과는 무엇이 다른가요?** Rust의 비-`Copy` 타입은 이미 아핀(이동 전용, 드롭 가능)입니다. Verum은 여기에 반드시 소비되어야 하는 타입을 위한 **선형(linear)** 계층을 추가하고, 두 수준 모두를 타입에 대한 일급 선언으로 만듭니다.

**선형 필드와 비선형 필드를 섞을 수 있나요?** 예. 레코드의 카인드는 필드 중 가장 강한 카인드를 따릅니다. 패턴 매칭으로 비선형 필드를 읽으면 레코드가 소비됩니다.

## 참고 {#see-also}

- [참조와 CBGR](./references.md) — 빌림이 선형성과 어떻게 상호작용하는지 설명합니다.
- [메모리 모델](./memory-model.md) — Verum의 이동/복사/드롭 의미론.
- [타입 상태 쿡북 레시피](../cookbook/shape-safe.md) — 완전한 타입 상태 예시.
- [컨텍스트 시스템](./context-system.md) — 선형성 친화적인 의존성 주입.
