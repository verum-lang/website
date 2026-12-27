---
sidebar_position: 5
title: Обзор языка
description: Десятиминутный обзор Verum — типы, протоколы, уточнения, ссылки, контексты, конкурентность, верификация и метапрограммирование.
locale: "ru"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/ru/docs/getting-started/tour"
---

# Обзор языка {#language-tour}

Десять минут. Одиннадцать ключевых возможностей. Без лишней воды. Быстрый обзор синтаксиса —
каждый фрагмент является настоящим кодом на Verum, а не псевдокодом, хотя некоторые последующие
разделы сокращены, чтобы сфокусироваться на одной возможности.

## Попробуйте за 30 секунд {#try-it-in-30-seconds}

Скопируйте эту самодостаточную программу в `tour.vr` и запустите `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Относитесь к одиннадцати разделам ниже как к карте; перейдите по ссылке на соответствующую
главу в конце страницы, чтобы увидеть полную рабочую версию каждой возможности.

## 1. Типы и функции {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` объявляет тип-запись.
- Тела функций являются выражениями; возвращается последнее выражение.
- После возвращаемого выражения точка с запятой не ставится.

## 2. Суммы типов {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` объявляет сумму типов.
- `Heap<T>` — это владеющее размещение в куче. Тип `Tree<T>` рекурсивно ссылается на себя
  и потому требует косвенности.
- `match` по сумме типов с подстановочным связыванием полей `..`.

## 3. Обобщения и протоколы {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` — это интерфейс (протокол).
- `implement<T: Bound> P for X { ... }` задаёт реализацию.
- `&Self` — тип получателя; без синтаксического шума вроде `self:`.

## 4. Типы-уточнения {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT автоматически доказывает уточнение для результата
}
```

Предикаты уточнения являются частью типа. Они проверяются на
границах, где значения переходят из неограниченных в уточнённые, и стираются
во время выполнения при успешном доказательстве. Маршрутизатор возможностей SMT
(`verum_smt::SmtBackendSwitcher`) выбирает бэкенд — одиночный адаптер или
портфель решателей — на основе сочетания теорий в предикате.

## 5. Трёхуровневые ссылки {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* целевой бюджет проверки CBGR < 15 нс */ }
fn proven (x: &checked T) { /* 0 нс — доказано компилятором */ }
fn escape (x: &unsafe T)  { /* 0 нс — требуется ручное доказательство безопасности */ }
```

Начинайте с `&T`. Профилируйте. Когда анализ ускользания (escape analysis) доказывает, что ссылка
не может повиснуть, повышайте её до `&checked T`. Используйте `&unsafe T` только тогда,
когда у вас есть обязательство безопасности, которое компилятор не может проверить и которое вы готовы
обосновать инспекцией кода. Проверка CBGR (ссылок с поколениями и полномочиями) реализована в `verum_cbgr`
с проектным бюджетом `< 15 нс`.

## 6. Явные контексты {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Никаких глобальных переменных. Никакого `@Autowired`. Контексты объявляются в сигнатуре,
распространяются по графу вызовов и стираются при статическом разрешении.

## 7. Асинхронность и структурированная конкурентность {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` и `.await`.
- `nursery { ... }` — область структурированной конкурентности: все порождённые
  задачи ожидаются или отменяются до выхода из `nursery`.
- Контексты автоматически передаются через `spawn`.

## 8. Верификация {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` — постусловие.
- `invariant` и `decreases` позволяют автоматически верифицировать цикл.
- `@verify(formal)` запрашивает верификацию уровня SMT. Verum предоставляет
  **13 стратегий верификации** вдоль монотонной лестницы — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` и `synthesize` — плюс отслеживаемый аудитом обходной путь `assume`
  (просматривайте реестры доказательств и аксиом с помощью
  `verum audit --proof-honesty`, а внешние постулаты — с помощью
  `verum audit --framework-axioms`). См.
  [Постепенная верификация](/ru/docs/verification/gradual-verification).

## 9. Зависимые типы и теоремы {#9-dependent-types-and-theorems}

Зависимые типы позволяют типам зависеть от значений, а объявления `theorem`
позволяют формулировать и проверять алгебраические свойства рядом с обычным кодом:

```verum
/// Зависимая пара (Σ-тип): вектор, индексированный длиной.
type SizedVec is n: Int, data: [Int; n];

/// Зависимая функция (Π-тип): тип возвращаемого значения зависит от значения аргумента.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-типы (`n: Int, data: [Int; n]`) и Π-типы (`[Int; n]`) сосуществуют
  с типами-уточнениями и обычными обобщениями.
- `requires` / `ensures` прикрепляют проверяемые контракты непосредственно к функциям
  и теоремам.
- `proof by ...` вызывает встроенные тактики — включая `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, а также предметные тактики более высокого уровня
  (`cubical`, `category_simp`, `category_law`, `descent_check`). См.
  [Каталог тактик](/ru/docs/reference/tactics).

## 10. Метапрограммирование {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` генерирует детерминированные реализации протоколов для
  `Clone`, `PartialEq`, `Eq`, `Hash` и (для непустых записей) `Ord`
  и `Default`. См. [Производные реализации](/ru/docs/language/meta/derives).
- `meta fn` выполняется во время компиляции с тем же синтаксисом и системой типов
  Verum; `quote { ... }` гигиенично конструирует фрагменты AST.
- Встроенные метафункции времени компиляции (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) используют префикс `@`
  — никогда не применяется `!` в стиле Rust.

## 11. Доверенное ядро {#11-the-trusted-kernel}

Вся работа по доказательству — тактики, выгрузка в SMT, кубические редукции и
явно цитируемые аксиомы `@framework(id, "citation")` — порождает термы доказательств,
проверяемые в `verum_kernel`, ядре доказательств в стиле LCF, которое является
**единственным** доверенным проверяющим компонентом в стеке Verum. На него распространяется
жёсткий бюджет аудита в рамках одного рецензента и одной сессии, и оно поставляется с обширным
набором библиотечных тестов, фиксирующим каждое правило типизации.

```bash
$ verum audit --framework-axioms    # перечислить все постулированные внешние аксиомы
$ cargo test -p verum_kernel        # повторно запустить набор тестов доверенного ядра
```

Ошибка за пределами ядра может проявиться лишь как «отклонена корректная
программа» или «сбой воспроизведения сертификата», но никогда как «принята ложная
теорема». См. **[Архитектура → доверенное ядро](/ru/docs/architecture/trusted-kernel)**.

## Углубляясь дальше: формальные доказательства и кубическая HoTT {#going-deeper-formal-proofs-cubical-hott}

Освоив повседневный Verum (записи, протоколы,
типы-уточнения, контексты и контракты `requires` / `ensures`), вы можете
подключать более глубокие уровни формальной верификации, когда этого требует
предметная область:

- **[Формальные доказательства](/ru/docs/verification/proofs)** — структурная
  индукция, цепочки вычислений (`calc`), шаги `have` / `show` и
  пользовательские тактики.
- **[Кубическая теория типов и HoTT](/ru/docs/verification/cubical-hott)** — типы путей
  (`HottPath<T>(a, b)`), `transport`, `hcomp` и вычислительная
  унивалентность для высших эквациональных рассуждений.
- **[Фреймворк-аксиомы](/ru/docs/verification/framework-axioms)** —
  помечаемые цитатами внешние математические постулаты, проверяемые командой
  `verum audit --framework-axioms`.

## Куда двигаться дальше {#where-to-next}

У каждой из описанных выше возможностей есть отдельная глава:

- **Ментальная модель и Розеттский камень**: [/docs/getting-started/mental-model](/ru/docs/getting-started/mental-model)
- **Типы**: [/docs/language/types](/ru/docs/language/types)
- **Типы-уточнения**: [/docs/language/refinement-types](/ru/docs/language/refinement-types)
- **Зависимые типы**: [/docs/language/dependent-types](/ru/docs/language/dependent-types)
- **Ссылки и память**: [/docs/language/memory-model](/ru/docs/language/memory-model)
- **Система контекстов**: [/docs/language/context-system](/ru/docs/language/context-system)
- **Асинхронность**: [/docs/language/async-concurrency](/ru/docs/language/async-concurrency)
- **Постепенная верификация** (13 стратегий + `assume`, двухуровневая диспетчеризация): [/docs/verification/gradual-verification](/ru/docs/verification/gradual-verification)
- **Формальные доказательства**: [/docs/verification/proofs](/ru/docs/verification/proofs)
- **Кубическая теория типов и HoTT**: [/docs/verification/cubical-hott](/ru/docs/verification/cubical-hott)
- **Фреймворк-аксиомы** (граница доверия): [/docs/verification/framework-axioms](/ru/docs/verification/framework-axioms)
- **Доверенное ядро** (доверенная база вычислений в стиле LCF): [/docs/architecture/trusted-kernel](/ru/docs/architecture/trusted-kernel)
- **Метапрограммирование**: [/docs/language/meta/overview](/ru/docs/language/meta/overview)
