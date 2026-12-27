---
sidebar_position: 5
title: Огляд мови
description: Десятихвилинний огляд Verum — типи, протоколи, уточнення, посилання, контексти, конкурентність, верифікація та метапрограмування.
locale: "uk"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/uk/docs/getting-started/tour"
---

# Огляд мови {#language-tour}

Десять хвилин. Одинадцять ключових можливостей. Без зайвої води. Швидкий огляд синтаксису — кожен фрагмент є справжнім кодом Verum, а не псевдокодом, хоча кілька наступних розділів скорочено, щоб зосередити увагу на одній можливості.

## Спробуйте за 30 секунд {#try-it-in-30-seconds}

Скопіюйте цю самодостатню програму у файл `tour.vr` і запустіть `verum run --interp tour.vr`:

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

Сприймайте одинадцять розділів нижче як карту; переходьте за посиланням на відповідний розділ у кінці сторінки, щоб побачити повну робочу версію кожної можливості.

## 1. Типи та функції {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` оголошує запис.
- Тіла функцій є виразами; повертається останній вираз.
- У виразі повернення крапка з комою в кінці не ставиться.

## 2. Сумарні типи {#2-sum-types}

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

- `type T is A | B | ...` оголошує сумарний тип.
- `Heap<T>` — це алокація в купі з правом володіння. `Tree<T>` є самореференційним, тому потребує непрямого розміщення.
- `match` за сумарним типом зі шаблоном ігнорування решти полів `..`.

## 3. Узагальнення та протоколи {#3-generics-and-protocols}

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

- `type P is protocol { ... }` — це інтерфейс.
- `implement<T: Bound> P for X { ... }` надає реалізацію.
- `&Self` — це тип отримувача; без зайвого синтаксису на кшталт `self:`.

## 4. Типи-уточнення {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT доводить уточнення для результату
}
```

Предикати-уточнення є частиною типу. Вони перевіряються на межах, де значення переходять від необмежених до уточнених, і стираються під час виконання, якщо доведення успішне. Маршрутизатор можливостей SMT (`verum_smt::SmtBackendSwitcher`) вибирає бекенд — окремий адаптер або портфоліо — залежно від поєднання теорій у предикаті.

## 5. Трирівневі посилання {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* цільова перевірка CBGR < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — перевірено компілятором */ }
fn escape (x: &unsafe T)  { /* 0 ns — потрібне ручне доведення безпеки */ }
```

Починайте з `&T`. Профілюйте. Коли аналіз втечі (escape analysis) доводить, що посилання не може повиснути, підвищуйте його до `&checked T`. Використовуйте `&unsafe T` лише тоді, коли маєте зобов'язання безпеки, яке компілятор не може перевірити і яке ви готові обґрунтувати вручну. Перевірка CBGR (посилання з поколіннями та повноваженнями) реалізована в `verum_cbgr` із проєктним бюджетом `< 15 ns`.

## 6. Явні контексти {#6-explicit-contexts}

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

Жодних глобальних змінних. Жодних `@Autowired`. Контексти оголошуються в сигнатурі, поширюються графом викликів і стираються за статичного розв'язання.

## 7. Асинхронність і структурована конкурентність {#7-async-structured-concurrency}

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

- `async fn` і `.await`.
- `nursery { ... }` — це область структурованої конкурентності: усі породжені задачі завершуються (`join`) або скасовуються до виходу з `nursery`.
- Контексти автоматично передаються крізь `spawn`.

## 8. Верифікація {#8-verification}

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

- `where ensures ...` — це післяумова.
- `invariant` та `decreases` дають змогу автоматично довести коректність і завершуваність циклу.
- `@verify(formal)` запитує верифікацію на рівні SMT. Verum надає **13 стратегій верифікації** уздовж монотонної шкали — `runtime`, `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `coherent_static`, `coherent_runtime`, `coherent` і `synthesize` — а також відстежуваний аудитом аварійний вихід `assume` (переглядайте реєстри доведень та аксіом за допомогою `verum audit --proof-honesty`, а зовнішніх постулатів — за допомогою `verum audit --framework-axioms`). Див. [Поступова верифікація](/uk/docs/verification/gradual-verification).

## 9. Залежні типи та теореми {#9-dependent-types-and-theorems}

Залежні типи дають змогу типам залежати від значень, а оголошення `theorem` дають змогу формулювати й перевіряти алгебраїчні властивості поруч зі звичайним кодом:

```verum
/// Залежна пара (Σ-тип): вектор фіксованої довжини.
type SizedVec is n: Int, data: [Int; n];

/// Залежна функція (Π-тип): тип результату залежить від значення аргументу.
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

- Σ-типи (`n: Int, data: [Int; n]`) і Π-типи (`[Int; n]`) співіснують із типами-уточненнями та звичайними узагальненнями.
- `requires` / `ensures` прикріплюють перевірювані контракти безпосередньо до функцій і теорем.
- `proof by ...` викликає вбудовані тактики — зокрема `trivial`, `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`, `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`, `cases`, `blast`, `auto`, `smt`, а також високорівневі предметні тактики (`cubical`, `category_simp`, `category_law`, `descent_check`). Див. [Каталог тактик](/uk/docs/reference/tactics).

## 10. Метапрограмування {#10-metaprogramming}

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

- `@derive(...)` генерує детерміністичні реалізації протоколів для `Clone`, `PartialEq`, `Eq`, `Hash` і (для непорожніх записів) `Ord` та `Default`. Див. [Похідні реалізації](/uk/docs/language/meta/derives).
- `meta fn` виконується під час компіляції з тим самим синтаксисом і системою типів Verum; `quote { ... }` гігієнічно конструює фрагменти AST.
- Вбудовані метафункції часу компіляції (`@file()`, `@line()`, `@stringify(...)`, `@const(...)`, `@cfg(...)`) завжди використовують префікс `@` — ніколи `!` у стилі Rust.

## 11. Довірене ядро {#11-the-trusted-kernel}

Уся робота з доведеннями — тактики, розв'язання через SMT, кубічні редукції та явно процитовані аксіоми `@framework(id, "citation")` — породжує терми доведення, які перевіряє `verum_kernel`, LCF-подібне ядро, що є **єдиним** довіреним перевіряльником у стеку Verum. Воно утримується в межах бюджету аудиту для одного рецензента / однієї сесії й постачається з великим набором модульних тестів, що фіксують кожне правило типізації.

```bash
$ verum audit --framework-axioms    # перелічити всі постульовані зовнішні аксіоми
$ cargo test -p verum_kernel        # повторно запустити набір тестів довіреного ядра
```

Помилка будь-де поза ядром проявляється як «відхилено коректну програму» або «не вдалося відтворити сертифікат», але ніколи як «прийнято хибну теорему». Див. **[Архітектура → довірене ядро](/uk/docs/architecture/trusted-kernel)**.

## Поглиблення: формальні доведення та кубічна HoTT {#going-deeper-formal-proofs-cubical-hott}

Щойно ви впевнено опануєте повсякденний Verum (записи, протоколи, уточнення, контексти та контракти `requires` / `ensures`), ви зможете підключати глибші шари формальної верифікації всюди, де цього потребує предметна область:

- **[Формальні доведення](/uk/docs/verification/proofs)** — структурна індукція, обчислювальні (`calc`) ланцюжки, кроки `have` / `show` і власні тактики.
- **[Кубічна теорія та HoTT](/uk/docs/verification/cubical-hott)** — типи шляхів (`HottPath<T>(a, b)`), `transport`, `hcomp` та обчислювальна унівалентність для еквівалентнісних міркувань вищого порядку.
- **[Фреймворкові аксіоми](/uk/docs/verification/framework-axioms)** — зовнішні математичні постулати з посиланнями на джерела, які проходять аудит за допомогою `verum audit --framework-axioms`.

## Куди далі {#where-to-next}

Кожна з описаних вище можливостей має окремий розділ:

- **Ментальна модель і «Розеттський камінь»**: [/docs/getting-started/mental-model](/uk/docs/getting-started/mental-model)
- **Типи**: [/docs/language/types](/uk/docs/language/types)
- **Типи-уточнення**: [/docs/language/refinement-types](/uk/docs/language/refinement-types)
- **Залежні типи**: [/docs/language/dependent-types](/uk/docs/language/dependent-types)
- **Посилання та пам'ять**: [/docs/language/memory-model](/uk/docs/language/memory-model)
- **Система контекстів**: [/docs/language/context-system](/uk/docs/language/context-system)
- **Асинхронність**: [/docs/language/async-concurrency](/uk/docs/language/async-concurrency)
- **Поступова верифікація** (13 стратегій + `assume`, 2-шарова диспетчеризація): [/docs/verification/gradual-verification](/uk/docs/verification/gradual-verification)
- **Формальні доведення**: [/docs/verification/proofs](/uk/docs/verification/proofs)
- **Кубічна теорія та HoTT**: [/docs/verification/cubical-hott](/uk/docs/verification/cubical-hott)
- **Фреймворкові аксіоми** (довірена межа): [/docs/verification/framework-axioms](/uk/docs/verification/framework-axioms)
- **Довірене ядро** (LCF-подібне TCB): [/docs/architecture/trusted-kernel](/uk/docs/architecture/trusted-kernel)
- **Метапрограмування**: [/docs/language/meta/overview](/uk/docs/language/meta/overview)
