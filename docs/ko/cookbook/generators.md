---
title: 제너레이터 (동기 및 비동기)
description: 'fn* 및 async fn* — yield를 사용한 지연 시퀀스, 콤비네이터, 오류 전파, 배압.'
locale: "ko"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/ko/docs/cookbook/generators"
---

# 제너레이터 {#generators}

제너레이터는 모든 값을 미리 계산하지 않고 값 사이에서 실행을 중단하면서 **지연(lazily)** 방식으로 시퀀스를 생성하는 함수입니다. Verum에는 두 가지 형태가 있습니다:

- `fn*` — 동기 제너레이터로, 이터레이터(`Iterator<Item = T>`)를 생성합니다.
- `async fn*` — 비동기 제너레이터로, 비동기 이터레이터(`AsyncIterator<Item = T>`, `for await`로 소비)를 생성합니다. 표준 라이브러리에서 이에 대응하는 저수준 폴(poll) 기반 타입은 `Stream<Item = T>`(`core.async.stream`)이며, `StreamExt` 프로토콜이 스트림 콤비네이터를 제공합니다.

바이트코드 인터프리터는 값 매개변수가 있는 `fn*` 제너레이터의 첫 번째 재개 시 첫 번째 `yield` 이전에 이를 거부할 수 있습니다. 표준 라이브러리는 또한 값을 산출하고, 보류 중인 작업을 보고하며, 완료 시 상태를 해제할 수 있는 콜백 기반 이터레이터와 스트림도 제공합니다. [표준 라이브러리 제너레이터 생성자](/ko/docs/stdlib/async#generators).

공귀납적(coinductive, 관찰 지향적) 대응 기능은 [language/copatterns](/ko/docs/language/copatterns)를 참고하십시오. 제너레이터는 명령형(imperative)으로서 `yield`로 구동하는 반면, `cofix` 함수는 관찰형(observational)으로서 소비자가 `.head` / `.tail`을 요청하여 구동합니다.

## 동기 제너레이터 — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T`는 제너레이터를 선언합니다. `yield value`는 다음 항목을 산출하고 실행을 일시 중단하며, 이터레이터의 `.next()`가 다음으로 호출될 때 실행이 재개됩니다.

### 상태 유지 {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

내부적으로 컴파일러는 제너레이터를 **상태 머신(state machine)**으로 컴파일합니다. 각 `yield`는 중단 지점(suspension point)이 되며, 제너레이터의 지역 변수들은 상태 구조체의 필드가 됩니다.

### 매개변수화 {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

제너레이터는 인자를 받을 수 있고 다른 이터레이터와 상호작용할 수 있습니다.

## 동기 제너레이터 소비하기 {#consuming-sync-generators}

`for` 문으로 구동하거나, 소진될 때까지 `next()`로 값을 꺼낼 수 있습니다:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

제너레이터는 이터레이터이므로 어댑터 체인도 동일하게 적용됩니다. 다음은 제너레이터 표현식에 어댑터를 연결하고 `collect`로 구체화하는 예제입니다:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

무한 시퀀스를 멈추기 위해 하위 어댑터에 의존하기보다는, 제너레이터 본문에 종료 조건이 있는 `while`을 두거나 `gen{…}`에 유한 범위를 지정하여 소스 단계에서 시퀀스를 제한하십시오.

`.map`, `.filter`, `.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by` 등 전체 `Iterator` 프로토콜을 모두 사용할 수 있습니다. [`stdlib/base`](/ko/docs/stdlib/base)를 참고하십시오.

## 비동기 제너레이터 — `async fn*` {#async-generator-async-fn}

중단(네트워크, 파일, 스트림 등)이 수반되는 시퀀스에는 비동기 제너레이터를 사용합니다:

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open`은 `&Path`가 아닌 `&Text`로 경로를 받습니다.
    // `BufReader<R: Read>`는 `into_inner()`를 통해 기반 `File`을 감쌉니다.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async`는 `IoResult<Maybe<Text>>`를 반환합니다 — EOF는
        // 바이트 수 0이 아니라 `Maybe.None`입니다. `read_line_async`는 없습니다.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### `for await`로 소비하기 {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await`는 `for`의 비동기 대응 문법입니다. 각 반복에서 다음 항목을 `await`하므로 소비자와 생산자가 협력적으로 번갈아 실행됩니다.

### 스트림과 콤비네이터 {#streams-are-combinator-friendly}

`core.async.stream.StreamExt`는 `Stream`에 콤비네이터와 싱크(sink)를 확장합니다:

| 어댑터 | 어댑터 | 어댑터 |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

예제: `Http1Client`를 사용해 `Stream` 파이프라인으로 URL 목록 가져오기:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

순차적인 `.then(...)` 대신 진행 중인 퓨처들에 대해 제한된 병렬성이 필요하다면 `.for_each_concurrent(Maybe.Some(16), |url| ...)`를 사용하십시오.

## 제너레이터 닫기 {#closing-a-generator}

언어 차원의 제너레이터(`fn*`)는 드롭(drop)될 때 캡처한 리소스를 해제하며 `.close()` 메서드를 정의하지 않습니다. 반면 `core.async.generator`의 표준 라이브러리 제너레이터 타입들(`Generator`, `AsyncGenerator`, `FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)은 결정론적인 조기 정리를 위해 명시적인 `close()` 및 `has_next()` 메서드를 제공합니다:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // 상태 해제 및 소진 상태로 표시
assert(!g.has_next());
```

`close()` 호출 후 이어지는 `.next()` 호출은 `Maybe.None`을 반환합니다.

## 제너레이터에서의 오류 전파 {#error-propagation-from-generators}

`Result<T, E>`를 산출하는 `async fn*`는 흔한 패턴입니다. 다음은 헬퍼 예제입니다:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

`async fn*`에 `throws(E)`를 지정하면 제너레이터는 `T` 값을 산출하며, 오류가 발생하면 전파가 `for await` 루프를 단락(short-circuit)시킵니다:

```verum
for await line in try_lines(path) {
    process(line);
}
// 제너레이터가 오류를 던지면 `for await`가 해당 오류를 반환합니다.
```

이는 `Result<T, E>`를 산출하는 제너레이터와 동등하지만 훨씬 인체공학적입니다.

## 배압 {#backpressure}

비동기 제너레이터는 `.await` 지점에서 일시 중단됩니다. 느리게 당겨오는(pull) 소비자는 빠르게 생성하는 생산자의 속도를 자연스럽게 제한하므로 **내장 배압(built-in backpressure)**이 동작합니다. 별도의 채널이 필요 없습니다.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source가 우리를 기다립니다
    }
}
```

## 제너레이터 표현식 — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

일회성 지연 시퀀스에는 함수를 정의할 필요 없이 제너레이터 표현식을 사용하십시오:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

[language/comprehensions](/ko/docs/language/comprehensions)를 참고하십시오 — `gen`은 다섯 가지 컴프리헨션(comprehension) 형식 중 하나입니다.

## 주의할 점 {#gotchas}

### `fn*` 본문 밖에서의 `yield` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // 컴파일 오류: yield는 fn* / async fn* 내부에서만 유효함
}
```

### 제너레이터에서의 `return value;` {#return-value-in-a-generator}

제너레이터는 값을 `return`할 수 없으며, 시퀀스를 끝내기 위한 빈 `return`만 허용됩니다. 최종 값이 필요하다면 먼저 `yield`한 다음 `return`하십시오.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### `.collect()`에 전달된 무한 제너레이터 {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()`는 영원히 실행됩니다. 유한한 접두사(prefix)를 원한다면 `.collect()` 앞에 `.take(n)`을 추가하십시오.

### `.await` 지점에서만 동작하는 취소 {#cancellation-only-at-await-points}

비동기 제너레이터는 `.await` 사이에서만 취소 요청을 처리합니다. `async fn*` 내부의 긴 동기 블록은 취소를 지연시킵니다. 취소 체크포인트를 추가하려면 `yield_now().await`를 삽입하십시오.

## 컴파일 타임 대 런타임 — 제너레이터는 VBC입니다 {#compile-time-vs-runtime-generators-are-vbc}

제너레이터는 VBC(Verum 바이트코드)의 상태 머신으로 컴파일됩니다. 제너레이터가 캡처한 지역 변수들은 필드가 되고, `yield`는 반환 후 재개(return-plus-resume)로 변환됩니다. 결과 코드는 빠르며, 오버헤드는 수작업으로 작성한 이터레이터 레코드와 거의 같습니다.

## 참고 항목 {#see-also}

- **[language/async-concurrency](/ko/docs/language/async-concurrency#generators-fn-and-async-fn)** — 문법 명세.
- **[language/comprehensions](/ko/docs/language/comprehensions)** — `gen{ ... }` 표현식.
- **[language/copatterns](/ko/docs/language/copatterns)** — 관찰 쌍대(dual)로서의 `cofix`.
- **[`stdlib/base`](/ko/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/ko/docs/stdlib/async)** — `Stream`.
