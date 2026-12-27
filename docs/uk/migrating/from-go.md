---
sidebar_position: 3
title: З Go
description: Для розробників на Go — зіставлення ідіом із Verum.
locale: "uk"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/uk/docs/migrating/from-go"
---

# Міграція з Go {#migrating-from-go}

Go та Verum поділяють схильність до компактного ядра й явних залежностей.
Verum іде далі на осі системи типів (узагальнення тут повноцінні,
сумарні типи — справжні, помилки є значеннями, але зручнішими).

:::tip{title="Перші 5 помилок компілятора, на які натрапляють розробники Go"}
1. **Рядкові літерали проти `&Text` (`E400`):** `"hello"` має тип `Text`; передавайте `&"hello"`, коли функція очікує `&Text`.
2. **Немає неявних нульових значень або `nil`:** ініціалізуйте кожне поле запису явно, а відсутні значення моделюйте через `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Зарезервовані короткі слова (`E071`):** імена на кшталт `view`, `checked`, `is` та `match` не можна використовувати як ідентифікатори локальних змінних.
4. **Явні сигнатури помилок і залежностей:** прокидайте помилки через `?` на `Result<T, E>` й оголошуйте залежності часу виконання через `using [Logger, Database]` замість прихованих глобальних змінних.
5. **Тестування та верифікація:** розміщуйте `@test`-функції в `tests/*.vr` (`verum test`) і запускайте `verum verify`, щоб довести уточнення та умови контрактів.
:::

## Швидкий старт {#quick-start}

Запустіть цей приклад, щоб порівняти сумарні типи Verum, `Result<T, E>` та вичерпне зіставлення `match` із поверненнями `(T, error)` у Go:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Швидкий довідник {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (іменований тип) | `type MyInt is (Int);` (newtype) |
| `[]T`, зріз | `List<T>` — динамічний; `&[T]` — запозичений зріз |
| `[N]T`, масив | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (буферизований) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (небуферизований) | найближчий аналог — `bounded<T>(1)` — місткість має бути додатною |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (вираз із ключовим словом) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | скасування завдання через `nursery` |
| `defer` | `defer` (те саме); + `errdefer` для очищення лише при помилці |
| `panic` / `recover` | блок `panic` / `recover` усередині `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | оператор `?` |
| `errors.Is` / `errors.As` | зіставлення зі зразком на сумарних типах помилок |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | форматний літерал `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | шлях модуля визначається структурою каталогів |
| `unsafe.Pointer` | `&unsafe T` або `*const Byte` |

---

## Структури та інтерфейси {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**Явний `implement`** — Verum не задовольняє інтерфейси автоматично за
набором методів. Це виявляє одруківки, документує намір і робить
інструментарій значно швидшим.

---

## Сумарні типи (те, чого бракує в Go) {#sum-types-the-thing-go-lacks}

У Go розмічені об’єднання (tagged unions) імітуються через інтерфейси або поля
`interface{}`. У Verum вони є конструкцією першого класу:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

Зіставлення `match` є **вичерпним** — компілятор відхиляє невичерпний `match`.

---

## Горутини → завдання {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` повертає `JoinHandle<T>` (схожий на буферизований канал Go на 1
значення), до якого можна застосувати `.await`, отримуючи як результат, так і інформацію про паніку.

### Структурована конкурентність {#structured-concurrency}

Це найбільше оновлення. `go f()` у Go має семантику «запустити й забути»
(fire-and-forget); у Verum `nursery` обмежує час життя завдань областю видимості:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ гарантовано: до цієї точки кожне породжене завдання вже завершилося.
}
```

Жодного «протягування контексту» — скасування поширюється крізь область видимості
`nursery` автоматично.

---

## Канали {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

На відміну від Go, блокувальна й призупинна форми — це РІЗНІ МЕТОДИ:
ніщо не є неявно асинхронним. `send` / `recv` блокують потік так само, як
операція з каналом у Go блокує горутину; натомість `send_async(v).await` та
`recv_fut().await` — це форми, які передають керування виконавцю (executor):

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Конструктори:

- MPSC — обмежений `bounded<T>(N)`, необмежений `channel<T>()`. Обидва
  повертають `(Sender<T>, Receiver<T>)`; `bounded_channel` та
  `unbounded_channel` є псевдонімами.
- Розгалуження (fan-out) — `broadcast_channel<T>(N)` повертає
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` видає
  додаткових отримувачів.
- Одноразовий — `oneshot<T>()` повертає
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Помилки — це значення {#errors-are-values}

Жодних `err != nil`. Використовуйте `Result<T, E>`:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file автоматично знищується (і закривається) наприкінці області видимості.
```

Усю роботу виконує `?`. Для очищення ресурсів, яке не має спрацьовувати при
помилці: `defer`. Очищення лише при помилці: `errdefer`.

---

## Типи помилок {#error-types}

```go
// Go: типізовані рядками або перемикач типів (type switch)
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: зіставлення зі зразком на сумарному типі помилок
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Узагальнення {#generics}

Узагальнення в Go (1.18+) близькі до Verum. Відмінності:

- Синтаксис обмежень: `T Comparable` → `T: Eq + Ord`.
- Негативні обмеження: `T: Send + !Sync` — немає еквівалента в Go.
- Вищі роди (higher-kinded): `<F<_>: Functor>` — немає еквівалента в Go.
- Асоційовані типи: першокласна підтримка у Verum.

---

## Пакунки {#packages}

| Go | Verum |
|---|---|
| `package foo` | Неявно — визначається каталогом |
| `import "foo/bar"` | `mount foo.bar` |
| функції `init()` | Явна функція ініціалізації, що викликається з `main()` (або лінивий `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (також приймає `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / розв’язання lockfile під час `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Коги (пакунки Verum) дотримуються правила сиріт (orphan rule): реалізація
має міститися в когу, який визначає або протокол, або
тип, що його реалізує. Для зв’язування між когами використовуйте обгортки newtype.
Перекривні реалізації без `@specialize` відхиляються з `error<E405>` у типовому
режимі когерентності `strict`; неперекривні сирітські реалізації наразі видають
попередження `[coherence]`.

---

## Без `nil` {#no-nil}

`nil` не існує. Для необов’язкових значень використовуйте `Maybe<T>`:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Жодного розіменування `nil`-вказівників за самою побудовою мови.

---

## Продуктивність {#performance}

- **CBGR-посилання (проєктний бюджет < 15 нс, зазвичай одиниці наносекунд на
  перевірку)** коштують приблизно стільки ж, скільки перевірка меж масиву в Go
  — набагато дешевше за збільшення лічильника посилань. Аналіз втечі
  (escape analysis) повністю усуває перевірку для посилань, які можна підвищити
  до `&checked T`.
- **Нативні двійкові файли через LLVM** з агресивною оптимізацією — націлені
  на паритет із нативним C.
- **Без GC.** Керування пам’яттю через RAII + CBGR. Жодних пауз збирача сміття.
- **`Mutex<T>` базується на ОС (futex)**: `core.sync.mutex.Mutex<T>`
  блокує потік ОС при конкуренції, з низькими накладними витратами без
  конкуренції та без активного очікування. Уникайте утримання гарда `Mutex<T>`
  через точки `.await`; використовуйте асинхронні канали (`bounded<T>` / `channel<T>`)
  для неблокувальної координації завдань.

---

## Інструментарій {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Статичне запобігання гонкам даних через CBGR, ексклюзивність `&mut` та `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (набір лінтерів) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (вимірювання фаз компілятора та статична модель вартості CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (вбудовано) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (інструментує лічильники функцій; експорт у файл ще не реалізовано) |
| `delve` (налагоджувач) | `verum dap` (сервер DAP) |

---

## Тестування {#testing}

Примітиви тестування Verum живуть в атрибутах, а не в угодах про
іменування:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Тестування властивостей (property tests) є першокласною можливістю — жодного шаблонного коду `testing/quick`, жодного
імпорту `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Помітні відмінності:

- **Немає параметра `t *testing.T`** — твердження (assertions) викликають паніку, а виконавець тестів
  її перехоплює. Модель подібна до `libtest`, а не до `testing.T`.
- **`@test_case(args…)` замість табличних циклів** — кожен рядок
  стає окремим тестовим записом (`name[0]`, `name[1]`, …), тож збій
  вказує на точний випадок.
- **Тести розташовуються в `tests/`**, а не поруч із робочим кодом із
  суфіксом `_test.go`.
- **Виведення для CI**: `verum test --format junit | tap | sarif | json`
  постачається вбудовано. Жодних адаптерів на кшталт `gotestsum`.

Повний довідник наведено в **[Інструментарій → Тестування](/uk/docs/tooling/testing)**;
покроковий посібник **[Посібники → Практикум із тестування](/uk/docs/tutorials/testing-walkthrough)**
відтворює цикл розробки через тестування, якого очікує розробник на Go.

---

## Типові початкові труднощі {#common-first-pain-points}

1. **«Чому протоколи, а не качина типізація?»** — явні блоки `implement`
   роблять намір зрозумілим і виявляють одруківки.
2. **«Де `context.Context`?»** — використовуйте систему контекстів Verum:
   `using [Logger, Database, Clock]` у сигнатурі, `provide` на
   боці виклику. Жодного протягування параметрів.
3. **«Де `error` як друге повернене значення?»** — `Result<T, E>`
   є єдиним поверненим значенням; `?` відповідає за поширення помилок.
4. **«Чому `Sender<T>` можна клонувати?»** — канали Verum працюють за моделлю MPSC
   (багато виробників, один споживач); клонуйте відправника, зберігайте
   отримувача. Канали Go за замовчуванням є MPMC (інший компроміс).

---

## Дивіться також {#see-also}

- **[Огляд мови](/uk/docs/getting-started/tour)**
- **[Типи-уточнення](/uk/docs/language/refinement-types)** — типи, які
  виконують моделювання предметної області за вас.
- **[Структурована конкурентність](/uk/docs/language/async-concurrency#nursery-structured-concurrency)**
  — те, що Go додає через експериментальні пропозиції; у Verum це вже є.
