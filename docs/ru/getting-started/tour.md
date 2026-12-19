---
sidebar_position: 3
title: Тур по языку
description: "Документация Verum: Тур по языку."
locale: "ru"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/ru/docs/getting-started/tour"
---

# Тур по языку {#language-tour}

Двенадцать минут. Двенадцать возможностей. Без лишних слов. Быстрый
обзор синтаксиса — каждый фрагмент написан на настоящем Verum, а не на
псевдокоде, но некоторые примеры намеренно сокращены, чтобы сосредоточить
внимание на конкретной возможности (например, асинхронный пример опускает
собственные вспомогательные типы). Относитесь к этой странице как к карте,
а не как к источнику для копирования; за полной проработанной версией
переходите к связанной главе, указанной для каждого раздела.

## 1. Типы и функции {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` объявляет запись.
- Тела функций являются выражениями; возвращается последнее выражение.
- Точка с запятой после возвращаемого выражения не ставится.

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
- `Heap<T>` — владеющее размещение в куче. Тип `Tree<T>` ссылается сам
  на себя, поэтому он непрямой.
- `match` по суммарному типу со связыванием остальных полей через шаблон `..`.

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

- `type P is protocol { ... }` определяет интерфейс.
- `implement<T: Bound> P for X { ... }` задаёт реализацию.
- `&Self` — тип получателя; без лишнего синтаксического шума вроде `self:`.

## 4. Типы-уточнения {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT доказывает ограничение типа-уточнения для результата
}
```

Предикаты типов-уточнений являются частью типа. Они проверяются на
границах, где значения переходят из неограниченных типов в типы-уточнения,
и стираются во время выполнения, когда доказательство завершается успешно.
Маршрутизатор возможностей SMT (`verum_smt.BackendSwitcher`) выбирает
бэкенд — отдельный адаптер или портфолио — на основе набора теорий,
используемых в предикате.

## 5. Трёхуровневые ссылки {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 1,2–1,7 нс — проверка CBGR (измерено) */ }
fn proven (x: &checked T) { /* 0 нс — проверено компилятором */ }
fn escape (x: &unsafe T)  { /* 0 нс — вы ручаетесь, что всё корректно */ }
```

Начинайте с `&T`. Профилируйте. Когда анализ ускользания доказывает, что
ссылка не может оказаться висячей, повышайте её до `&checked T`.
Используйте `&unsafe T` только тогда, когда возникает обязательство,
которое компилятор не может верифицировать, и вы готовы подтвердить его
вручную при ревью. Проверка CBGR (ссылки с поколениями и возможностями)
реализована в `verum_cbgr` и сегодня занимает 1,2–1,7 нс при проектном
целевом пороге в 15 нс.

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

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Никаких глобальных переменных. Никакого `@Autowired`. Контексты
объявляются в сигнатуре, распространяются по графу вызовов и стираются при
статическом разрешении.

## 7. Асинхронность и структурированная конкурентность {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` и `.await`.
- `nursery { ... }` — область видимости структурированной конкурентности:
  все порождённые задачи ожидаются или отменяются до выхода из `nursery`.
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
- `invariant` и `decreases` позволяют автоматически доказать корректность
  и завершение цикла.
- `@verify(formal)` запрашивает формальную верификацию на уровне SMT.

## 9. Зависимые типы и кубическая HoTT {#9-dependent-types-and-cubical-hott}

```verum
/// Зависимая пара: список с длиной в типе.
type Vec is n: Int, data: [Int; n];

/// Зависимая функция: тип возвращаемого значения зависит от значения аргумента.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// Тип пути из кубической HoTT — пропозициональное равенство является типом.
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Σ-типы (`n: Int, data: [Int; n]`), Π-типы (`[Int; n]`, где `n` — значение)
и типы путей (`HottPath<T>(x, y)` — тип путей от `x` к `y`) сосуществуют
с типами-уточнениями и остальной частью поверхностного языка. Слой HoTT
в ядре (`Transport`, `HComp`, `Glue`) связан со своими правилами редукции
в `verum_smt.cubical_tactic`.

:::caution{title="Часть с типом пути пока не компилируется"}

Приведённый выше блок с `HottPath` / `refl` / `I` показывает планируемый
поверхностный синтаксис, а не рабочий пример. Если скопировать его в файл
дословно и запустить, компиляция остановится на этапе проверки типов:

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**Проблема в поставляемой стандартной библиотеке, а не в самой
возможности языка.** Та же конструкция, описанная непосредственно в вашем
файле, компилируется и выполняется:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

Рассматривайте это как способ *увидеть работу опкодов*, а не как
полноценный тип пути: строка `let x: Int = myrefl(7);` тоже принимается
и выполняется — выводя `nil`, а не `7`. (Обычный тип отклоняет такую
строку: `let x: Int = wrap(7);` для записи `Wrapped` выдаст
`expected 'Int', found 'Wrapped'`.) У вывода типов нет ветви обработки для
этих имён, поэтому объявленный тип возвращаемого значения никогда не
сверяется с телом — это та же недостающая часть, на которой падает
импортированная версия, только здесь ошибка происходит тихо, а не явно.

(При этом компиляция выдаёт `warning<E0410>: unknown meta-function` для
каждого `@builtin_*` — в реестре известных метафункций парсера о них
пока нет записи — но всё равно выполняется.)

Сбой вызывает заархивированная `core.math.hott.refl`, у которой сохранённый
тип возвращаемого значения возвращается как `Unit`: если запросить его
напрямую через `let x: Int = refl(7);`, ответом будет
`expected 'Int', found 'Unit'`. Остальной механизм уже на месте —
кодогенерация связывает вызовы `@builtin_*` с подоперациями VBC
(байткода Verum) `CubicalExtended`, интерпретатор реализует двенадцать
из них, а `verum_smt.cubical_tactic` проводит рассуждения о типах.

Σ-типы, Π-типы, `Vec` и `replicate` в том же блоке работают без сбоев
и успешно выполняются.

Это ограничение относится к заархивированной сигнатуре
`core.math.hott.refl`; одно только исходное объявление не гарантирует
сохранение импортируемого типа возвращаемого значения.

:::

## 10. Аксиомы фреймворков {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ НИГДЕ НЕ ОБЪЯВЛЕНО в
//                                              core/. `Site` существует; имя
//                                              аксиомы — нет.

/// Теорема, использующая Lurie HTT 6.2.2.7 в качестве доверенного постулата.
/// Зависимость автоматически отображается в `verum audit --framework-axioms`.
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` помечает аксиомы, обоснование которых
опирается на внешнюю математику (Lurie HTT, Schreiber DCCT, реконструкция
Конна, классификация Петца, теория катастроф Арнольда–Мезера,
когерентность Баэза–Долана). Шесть пакетов стандартной библиотеки
поставляют 36 аксиом с такими библиографическими ссылками. Запустите
`verum audit --framework-axioms`, чтобы перечислить доверенную границу
любого корпуса доказательств — никаких скрытых постулатов.

## 11. Метапрограммирование {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` генерирует реализации с прозрачным, детерминированным
  раскрытием.
- `meta fn` выполняется во время компиляции; `quote { ... }` гигиенично
  строит AST.

## 12. Доверенное ядро {#12-the-trusted-kernel}

Всё перечисленное выше — тактики, доказательства через SMT, кубические
редукции, аксиомы фреймворков, код от `@derive` — в конечном итоге
порождает терм доказательства. Этот терм повторно проверяется в
`verum_kernel` — ядре в стиле LCF, которое является **единственным**
доверенным верификатором в стеке Verum. Его объём выдержан в рамках
бюджета аудита одним рецензентом за одну сессию, а поставляемый обширный
набор библиотечных тестов фиксирует каждое правило типизации.

```bash
$ verum audit --framework-axioms    # перечислить доверенную границу
$ cargo test -p verum_kernel        # повторно запустить набор тестов TCB
```

Ошибка в любом месте за пределами ядра проявляется как «корректная
программа отклонена» или «реплей сертификата не удался», но никогда как
«ложная теорема принята». См. **[Архитектура → доверенное ядро](/ru/docs/architecture/trusted-kernel)**.

## Куда дальше {#where-to-next}

Каждой из рассмотренных выше возможностей посвящена отдельная глава:

- **Типы**: [/docs/language/types](/ru/docs/language/types)
- **Типы-уточнения**: [/docs/language/refinement-types](/ru/docs/language/refinement-types)
- **Зависимые типы**: [/docs/language/dependent-types](/ru/docs/language/dependent-types)
- **Ссылки и память**: [/docs/language/memory-model](/ru/docs/language/memory-model)
- **Система контекстов**: [/docs/language/context-system](/ru/docs/language/context-system)
- **Асинхронность**: [/docs/language/async-concurrency](/ru/docs/language/async-concurrency)
- **Постепенная верификация** (9 стратегий, двухуровневая диспетчеризация): [/docs/verification/gradual-verification](/ru/docs/verification/gradual-verification)
- **Кубические типы и HoTT**: [/docs/verification/cubical-hott](/ru/docs/verification/cubical-hott)
- **Аксиомы фреймворков** (доверенная граница): [/docs/verification/framework-axioms](/ru/docs/verification/framework-axioms)
- **Доверенное ядро** (TCB в стиле LCF): [/docs/architecture/trusted-kernel](/ru/docs/architecture/trusted-kernel)
- **Метапрограммирование**: [/docs/language/meta/overview](/ru/docs/language/meta/overview)