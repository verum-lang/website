---
sidebar_position: 3
title: Переход с Go
description: Для Go-разработчиков — сопоставление идиом с Verum.
locale: "ru"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/ru/docs/migrating/from-go"
---

# Переход с Go {#migrating-from-go}

Go и Verum разделяют стремление к компактному ядру и явным зависимостям.
Verum идёт дальше по оси системы типов (обобщения — конструкции первого класса,
суммы типов настоящие, ошибки — это значения, но устроенные лучше).

:::tip{title="Первые 5 ошибок компилятора, с которыми сталкиваются Go-разработчики"}
1. **Строковые литералы и `&Text` (`E400`):** `"hello"` имеет тип `Text`; передавайте `&"hello"`, если функция ожидает `&Text`.
2. **Нет неявных нулевых значений или `nil`:** инициализируйте каждое поле записи явно и моделируйте отсутствие значения через `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Зарезервированные короткие слова (`E071`):** имена вроде `view`, `checked`, `is` и `match` нельзя использовать как идентификаторы локальных переменных.
4. **Явные сигнатуры ошибок и зависимостей:** пробрасывайте ошибки оператором `?` над `Result<T, E>` и объявляйте зависимости времени выполнения через `using [Logger, Database]` вместо скрытых глобальных переменных.
5. **Тестирование и верификация:** размещайте функции с `@test` в `tests/*.vr` (`verum test`) и запускайте `verum verify` для доказательства уточнений и контрактов.
:::

## Быстрый старт {#quick-start}

Запустите этот пример, чтобы сравнить суммы типов Verum, `Result<T, E>` и исчерпывающий `match` с возвращаемыми значениями `(T, error)` в Go:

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

## Краткий справочник {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (именованный тип) | `type MyInt is (Int);` (newtype) |
| `[]T`, срез | `List<T>` — динамический; `&[T]` — заимствованный срез |
| `[N]T`, массив | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (буферизованный) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (небуферизованный) | ближайший аналог — `bounded<T>(1)` (ёмкость должна быть положительной) |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (ключевое выражение) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | отмена задачи через `nursery` |
| `defer` | `defer` (то же); + `errdefer` для очистки только при ошибке |
| `panic` / `recover` | блок `panic` / `recover` внутри `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | оператор `?` |
| `errors.Is` / `errors.As` | сопоставление с образцом по суммам типов ошибок |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | литерал форматирования `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | путь модуля определяется структурой каталогов |
| `unsafe.Pointer` | `&unsafe T` или `*const Byte` |

---

## Структуры и интерфейсы {#structs-interfaces}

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

**Явный `implement`** — Verum не удовлетворяет интерфейсы автоматически по
набору методов. Это отлавливает опечатки, документирует намерение и делает
инструментарий радикально быстрее.

---

## Суммы типов (то, чего не хватает в Go) {#sum-types-the-thing-go-lacks}

В Go размеченные объединения имитируются через интерфейсы или полезную нагрузку
`interface{}`. В Verum они — конструкции первого класса:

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

`match` **исчерпывающий** — компилятор отвергает неисчерпывающий `match`.

---

## Горутины → задачи {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` возвращает `JoinHandle<T>` (как буферизованный канал Go на 1
значение), к которому можно применить `.await` — получая как значение, так и информацию о панике.

### Структурированная конкурентность {#structured-concurrency}

Это самое крупное улучшение. В Go вызов `go f()` работает по принципу «запустил
и забыл»; в Verum `nursery` ограничивает время жизни задач областью видимости:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ гарантировано: каждая запущенная задача завершилась к этому моменту.
}
```

Никакого «пробрасывания контекста» — отмена распространяется по области видимости
`nursery` автоматически.

---

## Каналы {#channels}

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

В отличие от Go, блокирующая и приостанавливающая (suspending) формы — это РАЗНЫЕ МЕТОДЫ:
ничто не является асинхронным неявно. `send` / `recv` блокируют поток так же, как
операция с каналом Go блокирует горутину; а формы `send_async(v).await` и
`recv_fut().await` передают управление исполнителю:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Конструкторы:

- MPSC — `bounded<T>(N)` ограниченный, `channel<T>()` неограниченный. Оба
  возвращают `(Sender<T>, Receiver<T>)`; `bounded_channel` и
  `unbounded_channel` являются псевдонимами.
- Разветвление (fan-out) — `broadcast_channel<T>(N)` выдаёт
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` создаёт
  дополнительных получателей.
- Одноразовый — `oneshot<T>()` выдаёт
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

## Ошибки как значения {#errors-are-values}

Никаких `err != nil`. Используйте `Result<T, E>`:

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
// file освобождается автоматически (что закрывает его) в конце области видимости.
```

Всю работу делает `?`. Для очистки ресурсов, которая не должна срабатывать при
ошибке: `defer`. Для очистки только при ошибке: `errdefer`.

---

## Типы ошибок {#error-types}

```go
// Go: строковая типизация или type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: сопоставление с образцом по сумме типов ошибок
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Обобщения {#generics}

Обобщения Go (1.18+) близки к Verum. Различия:

- Синтаксис ограничений: `T Comparable` → `T: Eq + Ord`.
- Отрицательные ограничения: `T: Send + !Sync` — в Go эквивалента нет.
- Типы высших родов (higher-kinded): `<F<_>: Functor>` — в Go эквивалента нет.
- Ассоциированные типы: конструкции первого класса в Verum.

---

## Пакеты {#packages}

| Go | Verum |
|---|---|
| `package foo` | Неявно — определяется каталогом |
| `import "foo/bar"` | `mount foo.bar` |
| Функции `init()` | Явная функция инициализации, вызываемая из `main()` (или ленивый `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (также принимается `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / разрешение lockfile при `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Пакеты `cog` (пакеты в Verum) подчиняются правилу сирот (orphan rule): реализация
должна находиться в том `cog`, который определяет либо протокол, либо
реализуемый тип. Используйте обёртки newtype для связующего кода между разными `cog`.
Пересекающиеся реализации без `@specialize` отвергаются с `error<E405>` в режиме
когерентности `strict` по умолчанию; непересекающиеся сиротские реализации в
настоящее время выдают предупреждение `[coherence]`.

---

## Отсутствие `nil` {#no-nil}

`nil` не существует. Используйте `Maybe<T>` для опциональных значений:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Разыменование `nil`-указателя невозможно по построению.

---

## Производительность {#performance}

- **Ссылки CBGR (< 15 нс проектный бюджет, обычно считанные единицы
  наносекунд на проверку)** обходятся примерно во столько же, сколько проверка
  границ массива в Go — намного дешевле, чем инкремент счётчика ссылок.
  Анализ ускользания полностью устраняет проверку для ссылок,
  которые можно повысить до `&checked T`.
- **Нативные бинарные файлы через LLVM** с агрессивной оптимизацией — нацелено
  на паритет с нативным C.
- **Без GC.** Управление памятью через RAII + CBGR. Никаких пауз сборщика мусора.
- **`Mutex<T>` опирается на ОС (futex)**: `core.sync.mutex.Mutex<T>`
  блокирует поток ОС при конкуренции, с малыми накладными расходами без
  конкуренции и без активного ожидания. Избегайте удержания гарда `Mutex<T>`
  через точки `.await`; используйте асинхронные каналы (`bounded<T>` / `channel<T>`)
  для неблокирующей координации задач.

---

## Инструментарий {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Статическое предотвращение гонок данных через CBGR, эксклюзивность `&mut` и `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (набор линтеров) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (замер фаз компилятора и статическая модель стоимости CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (встроен) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (инструментирует счётчики функций; экспорт файла пока не реализован) |
| `delve` (отладчик) | `verum dap` (сервер DAP) |

---

## Тестирование {#testing}

Примитивы тестирования в Verum задаются через атрибуты, а не соглашения
об именовании:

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

Тестирование на основе свойств (property testing) поддерживается как конструкция первого класса — без шаблонного кода `testing/quick` и без импорта `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Заметные различия:

- **Нет параметра `t *testing.T`** — утверждения вызывают панику, а раннер
  перехватывает её. Модель устроена в духе libtest, а не `testing.T`.
- **`@test_case(args…)` вместо табличных циклов** — каждая строка
  становится отдельной записью теста (`name[0]`, `name[1]`, …), поэтому при сбое
  указание ведёт прямо на конкретный случай.
- **Тесты располагаются в каталоге `tests/`**, а не рядом с рабочим кодом с
  суффиксом `_test.go`.
- **Вывод для CI**: `verum test --format junit | tap | sarif | json`
  поставляется «из коробки». Адаптеры вроде `gotestsum` не нужны.

Полный справочник находится в разделе **[Инструментарий → Тестирование](/ru/docs/tooling/testing)**;
а пошаговое руководство **[Руководства → Пошаговое руководство по тестированию](/ru/docs/tutorials/testing-walkthrough)**
повторяет цикл разработки через тестирование, привычный для Go-разработчика.

---

## Частые первые трудности {#common-first-pain-points}

1. **«Почему протоколы, а не утиная типизация?»** — явные блоки `implement`
   делают намерение очевидным и отлавливают опечатки.
2. **«Где `context.Context`?»** — используйте систему контекстов Verum:
   `using [Logger, Database, Clock]` в сигнатуре, `provide` на стороне
   вызывающего кода. Никакого ручного пробрасывания.
3. **«Где `error` как второе возвращаемое значение?»** — `Result<T, E>`
   является единым возвращаемым значением; `?` отвечает за пробрасывание ошибок.
4. **«Почему `Sender<T>` можно клонировать?»** — каналы в Verum используют модель MPSC
   (несколько производителей, один потребитель); клонируйте отправителя и храните
   одного получателя. Каналы в Go по умолчанию MPMC (другой компромисс).

---

## Смотрите также {#see-also}

- **[Обзор языка](/ru/docs/getting-started/tour)**
- **[Типы-уточнения](/ru/docs/language/refinement-types)** — типы, которые
  берут моделирование предметной области на себя.
- **[Структурированная конкурентность](/ru/docs/language/async-concurrency#nursery-structured-concurrency)**
  — то, что в Go добавляют через экспериментальные предложения; в Verum это уже есть.
