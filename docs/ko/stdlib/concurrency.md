---
sidebar_position: 5
title: "동시성 (concurrency)"
description: "π-계산 프로세스와 세션 타입 — 동시성의 형식적 기초를 다룹니다."
status: partial
status_detail: "인터프리터 적합성 테스트가 core-tests/concurrency/{process,session} 전반에서 통과하며, π-계산 항, 자유 이름, 포획 회피 치환, α-동치, Clone/Eq, 세션 Protocol 쌍대성, 호환성 및 구조적 동등성을 다룹니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/ko/docs/stdlib/concurrency"
---

# `core.concurrency` — 프로세스 대수와 세션 타입 {#core-concurrency-process-algebra-session-types}

동시 계산을 위한 형식 모델인 **π-계산**(프로세스 의미론용)과 **세션 타입**(구조화된 프로토콜 기술용)을 제공합니다. 두 모듈 모두 컴파일러의 `verum_types::pi_calculus` 및 `verum_types::session_types` 코어를 사용자 수준으로 노출한 미러이며, Verum에서 동시 프로토콜을 직접 모델링하고 추론할 수 있는 대수적 데이터 타입을 제공합니다.

| 파일 | 내용 |
|---|---|
| `process.vr` | `Process` (π-계산), 스마트 생성자, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (세션 타입), 스마트 생성자, `dual`, `compatible`, `protocols_equal` |

런타임 동시성(스레드, 태스크, 채널)에 대해서는 [`async`](/ko/docs/stdlib/async) 및 [`sync`](/ko/docs/stdlib/sync)를 참조하시기 바랍니다.

## 동시성 모듈 선택하기 {#choosing-a-concurrency-module}

| 목표 | 모듈 | 제공 기능 |
|---|---|---|
| 비동기 태스크 생성, 구조화된 취소, 채널, `select` | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, 유한/무한 채널, `select` |
| OS 스레드 락, 원자적 연산, 배리어, 대기 없는(wait-free) 프리미티브 | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| π-계산 동시 프로세스 모델링 및 비교 | `core.concurrency.process` | `Process` AST, `free_names`, 포획 회피 `substitute`, `alpha_eq` |
| 양자간 통신 프로토콜 명세 및 검증 | `core.concurrency.session` | 세션 `Protocol` AST, `dual`, `compatible`, 구조적 `protocols_equal` |

## 빠른 시작 {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-계산 α-동치는 바인딩된 채널 철자를 무시합니다
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. 세션 타입 쌍대성은 상보적인 클라이언트/서버 프로토콜을 검증합니다
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-계산 — `process.vr` {#π-calculus-process-vr}

### `Process` 항 대수 {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — 불활성 프로세스
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — 병렬
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — 이름 제한
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — x로 값 y 송신
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — x에서 수신 후 z에 바인딩
    | Replicate { inner: Heap<Process> };                                // !P      — 무한 복제
```

`Process`는 `PartialEq`, `Eq`, `Clone`, `Display` 및 `Debug`를 구현합니다. `PartialEq` / `Eq`는 **구조적(구문적) 동등성**을 검사한다는 점에 유의하십시오. `(νx) P`와 `(νy) P[x:=y]`는 `==` 연산자에서 같지 않은 것으로 비교됩니다. α-동치 비교에는 `alpha_eq`를 사용하시기 바랍니다.

### 스마트 생성자 {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### 자유 이름, 치환 및 α-동치 {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // 포획 회피 치환
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // 드 브루인(de Bruijn) 레벨 α-동치
```

- `free_names`는 둘러싼 `Restrict` 또는 `Recv` 바인더의 스코프 바깥에서 나타나는 모든 채널, 메시지 또는 객체 이름을 수집합니다.
- `substitute`는 `from`의 자유 출현을 `to`로 치환하며, 그렇지 않으면 `to`를 포획하게 될 모든 바인더(`Restrict` 또는 `Recv`)를 α-이름 변경합니다.
- `alpha_eq`는 드 브루인(de Bruijn) 레벨을 사용하여 두 트리를 병렬로 순회함으로써 바인딩된 이름의 일관된 재명명을 기준으로 두 프로세스를 비교합니다.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // 구조적 Eq는 바인더 철자를 문자 그대로 비교합니다
```

### COMM 규칙 {#comm-rule}

특징적인 π-계산 축약 규칙은 다음과 같습니다.

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

이는 직접적으로 변환됩니다. 채널 이름이 일치하는 경우 `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`는 `proc_par(p, substitute(q, "z", "y"))`로 축약됩니다.

---

## 세션 타입 — `session.vr` {#session-types-session-vr}

타입 수준에서 통신 프로토콜을 기술합니다. 세션 타입은 채널 엔드포인트가 따르겠다고 약속하는 계약입니다.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — T 송신 후 Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — T 수신 후 Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 선택지 제공
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 선택 수행
    | End;                                                    // 프로토콜 종료
```

`Protocol`은 `PartialEq`, `Eq`, `Clone`, `Display` 및 `Debug`를 구현합니다.

### 스마트 생성자 {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### 쌍대성과 호환성 {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // protocols_equal(dual(a), b)일 때만 호환 가능
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### 예제 — 로그인 후 질의 프로토콜 {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// 클라이언트 관점
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 성공 분기
                 recv("ErrorCode", end())));       // 실패 분기

// 서버 관점은 dual(client)입니다:
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

컴파일러의 `verum_types::session_types` 모듈은 이 세션 타입 대수를 사용하여 채널 프로토콜을 분석하며, 교착 상태(deadlock), 누락된 핸드셰이크 및 프로토콜 불일치를 정적으로 포착합니다.

---

## 형식 모델이 여기에 있는 이유 {#why-formal-models-live-here}

π-계산과 세션 타입은 런타임 프리미티브가 아니라 **의미론적 기초**입니다. 다음과 같은 용도로 사용할 수 있도록 Verum 데이터 타입으로 노출됩니다.

- 구현에 앞서 동시 시스템을 기호적으로 **모델링**합니다.
- 구체적인 구현이 명세를 정제하는지 **검증**합니다.
- 서로 다른 동시성 계산(CSP ↔ π-계산 ↔ 액터)을 사용하는 시스템 간에 **변환**합니다.
- 항 대수와 표준 쌍모방(bisimulation) 기법을 사용하여 **속성을 증명**(교착 상태 없음, 닫힌 후 채널 사용 없음, 진행성)합니다.

## 일반적인 패턴 {#common-patterns}

### 유한 전개를 가진 클라이언트-서버 프로토콜 {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// 에코 서버의 전개된 유한 접두사: Int를 수신하고, Int를 되돌려 보낸 뒤 반복합니다.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 분기: "성공 또는 실패" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer`와 `select`의 차이:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "상대방에게 선택지를 제공합니다. 나는 상대방이 선택한 분기를 처리합니다"(외부 선택, external choice).
- **`select(a, b)`** (`S₁ & S₂`) — "내가 분기를 선택합니다. 상대방이 내가 선택한 분기를 처리합니다"(내부 선택, internal choice).

`dual`은 방향 반전에 맞추어 `offer` ↔ `select` 및 `send` ↔ `recv`를 서로 바꾸며, `dual(dual(p)) == p`가 성립합니다.

### 선형성 검사 {#linearity-checking}

세션 타입은 **선형성(linearity)**을 인코딩합니다. 즉, 각 채널 핸들은 후속 프로토콜로 진행하기 전에 단계당 정확히 한 번씩 사용됩니다.

- `End` 이후에는 채널이 사용되지 않습니다.
- 단계가 남아 있는 동안 채널이 미사용 상태로 남지 않습니다.
- 단일 단계 핸들에서 이중 송신이나 이중 수신이 발생하지 않습니다.

## 런타임과의 상호작용 {#interaction-with-the-runtime}

런타임에 세션 타입 코드는 일반적인 채널 연산 — `send`, `recv`, 그리고 `Select`/`Offer` 태그에 대한 매칭 — 으로 컴파일됩니다. 세션 타입은 **소거(erased)**되며, 남는 것은 일반적인 (`Sender<T>`, `Receiver<T>`) 쌍 이상의 오버헤드가 없는 타입 지정 채널 프로토콜입니다.

런타임 계층은 [`stdlib/async`](/ko/docs/stdlib/async)를, 일상적인 사용법은 [cookbook/channels](/ko/docs/cookbook/channels)를 참조하시기 바랍니다.

## 확장 형식 {#extended-forms}

### π-계산 합동식 {#π-calculus-congruences}

COMM 규칙은 핵심 구조적 축약이며, 표준 구조적 합동식(structural congruences)이 이를 확장합니다.

```
P | 0 ≡ P                                (항등원)
P | Q ≡ Q | P                            (교환 법칙)
(P | Q) | R ≡ P | (Q | R)                (결합 법칙)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (스코프 돌출)
(νx)(νy)P ≡ (νy)(νx)P                    (제한 교환)
!P ≡ P | !P                              (복제 전개)
```

이러한 합동식은 정의적입니다. `core.concurrency.process`는 항 대수, `free_names`, 포획 회피 `substitute` 및 `alpha_eq`를 제공합니다. `Process`에 대한 패턴 매칭을 통해 이러한 프리미티브 위에 축약기(reducer)나 합동성 검사기를 구축할 수 있습니다.

### 이진 세션 타입 대 다자간 세션 타입 {#binary-vs-multi-party-session-types}

`core.concurrency.session`은 단일 당사자 쌍대성(`dual`)으로 호환성을 결정하는 **이진**(양자간) 세션 타입을 모델링합니다. 다자간(N자간) 프로토콜은 전역 프로토콜 명세를 역할별 지역 세션 타입으로 투영(projecting)하여 처리합니다.

## 상태 {#status}

| 파일 | 상태 | 적합성 스위트 |
|---|---|---|
| `mod.vr` | **partial** | — (엄브렐러 재내보내기) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## 상호 참조 {#cross-references}

- **[async](/ko/docs/stdlib/async)** — 채널(`Sender`/`Receiver`)의 런타임 구현
- **[sync](/ko/docs/stdlib/sync)** — 저수준 동기화 프리미티브
- **[logic](/ko/docs/stdlib/logic)** — 선형 논리, 즉 세션 타입을 뒷받침하는 메타이론(커리-하워드 대응 하에서 세션 타입은 선형 논리 명제에 대응합니다)
- **[control](/ko/docs/stdlib/control)** — 구획된 연속. 세션 프로토콜을 인코딩하는 데 사용할 수 있습니다.
- **[cookbook/channels](/ko/docs/cookbook/channels)** — 일상적인 채널 사용법
- **[language/async-concurrency](/ko/docs/language/async-concurrency)** — 런타임 표면
