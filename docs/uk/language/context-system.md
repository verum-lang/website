---
sidebar_position: 14
title: Система контекстів
description: "Документація Verum: Система контекстів."
locale: "uk"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/uk/docs/language/context-system"
---

# Система контекстів {#context-system}

Система контекстів замінює неявний стан оточення — глобальні змінні, локальні змінні потоку, одинаки (singletons), «магічне» впровадження залежностей — типізованими, явно оголошеними повноваженнями (capabilities).

## Два рівні {#two-levels}

Verum пропонує два взаємодоповнювальні механізми впровадження залежностей (DI).

:::info{title="Які контексти вже існують"}
Контекст має бути **оголошений** перед тим, як `using [...]` його прийме — інакше виникне помилка `error<E605>: undefined context`.

Десять контекстів, до яких ви звертатиметеся у звичайному коді: `Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` (усі в `core/context/standard.vr`) та `Random` (`core/context/random.vr`). Див. [stdlib → context](/uk/docs/stdlib/context#the-10-standard-contexts).

**Доступні й інші контексти.** Переглянути їхні оголошення можна за допомогою:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Тридцять чотири оголошення в десяти файлах. Окрім десяти стандартних контекстів часу виконання (включно з `context type Logger is protocol` у `core/base/log.vr` поряд із `context Logger` у `core/context/standard.vr`): чотирнадцять контекстів часу компіляції в `core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`, `SourceMap` — три для автоматичного диференціювання (`AutodiffContext`, `GradientTape`, `GradientAccumulation`), два для розподіленої роботи (`RdmaContext`, `Supervision`), а також `PrecisionMode`, `ComputeDevice`, `AllocationContext` і `Benchmark`. Оголошуйте власні лише після перевірки цього списку.

Будь-яке інше ім'я, яке ви зустрінете на цих сторінках — `IO`, `Http`, `Store`, `Network` та подібні — це контекст, **який приклад оголошує сам для себе**. Вони ілюстративні, а не вбудовані: написання `using [Http]` без `context Http { ... }` в області видимості є помилкою. Оголосити такий контекст можна в один рядок:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Зверніть також увагу, що `IO` у цих прикладах є іменем контексту, а не обчислювальною властивістю `IO`. Обчислювальні властивості (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) виводяться компілятором і ніколи не з'являються у реченні `using`.
:::

### Рівень 1: статичний `@injectable` {#level-1-static-injectable}

Впровадження залежностей на етапі компіляції з нульовими витратами часу виконання.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

Вираз `inject Logger` розв'язується під час компіляції. Компілятор обходить граф інжектора, зшиває екземпляри рівня одинака / запису / тимчасові екземпляри відповідно до області видимості та передає у `process` уже збудований `&Logger`.

### Рівень 2: динамічні `provide` / `using` {#level-2-dynamic-provide-using}

Функція оголошує свої залежності часу виконання за допомогою `using`. Викликач обирає реалізацію через `provide`. Для протоколу контексту передане значення має реалізовувати цей протокол. Узагальнений постачальник (provider) може підтвердити це через оголошене обмеження.

Контекст може оголосити операцію з `unsafe fn`. Її виклик або взяття як значення функції потребує блоку `unsafe` або тіла функції `unsafe`. Надання контексту через `provide` зберігає цю вимогу в силі. Безпечні операції того самого постачальника залишаються доступними для виклику з безпечного коду.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Тут внутрішній виклик читає з `Mirror`. Після виходу з цього блоку наступний виклик знову читає із зовнішнього `Local`. Передавання числа або типу з непов'язаним методом `read` спричиняє помилку компіляції в `provide Store`.

Звичайний контекст, наприклад `context Storage { fn read(key: Int) -> Int; }`, використовує доступні методи конкретного постачальника. Компілятор перевіряє кожен необхідний метод щодо аргументів типу цього постачальника, дозволів отримувача (`self`), типів параметрів і результату та оголошених залежностей.

Виклики через псевдонім контексту використовують методи, обрані в `provide`. У цьому прикладі `lookup()` повертає `12` перед внутрішнім блоком, `22` усередині нього і знову `12` після нього. `scoped_reads()` повертає `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Постачальником може бути конкретна інстанціація узагальненого типу. Метод, що вводить власний параметр типу, як-от `echo<T>(value: T) -> T`, може пройти перевірку вихідного коду й не пройти валідацію байткоду при встановленні у звичайний контекст.

Постачальники мають лексичну область видимості. `provide Context = value;` діє до кінця охопного блоку; `provide Context = value in { ... }` діє лише для цього тіла. Вкладений постачальник затіняє зовнішнє значення, яке відновлюється при виході, включно з достроковим поверненням (`return`). Повторні постачальники в тій самій області видимості та неоголошені імена контекстів відхиляються.

Вкладена іменована функція оголошує власні залежності через `using [...]` або встановлює постачальників усередині власного тіла. Постачальник, активний у місці оголошення такої функції, не стає частиною її контракту. Виклики використовують постачальника, активного в точці виклику.

## Вибір між двома рівнями {#choosing-between-the-two}

| Використовуйте статичний `@injectable` | Використовуйте динамічні `provide`/`using` |
|----------------------------------------|--------------------------------------------|
| Одинаки / заздалегідь відомі бекенди | З областю видимості запиту або вибором у runtime |
| Потрібні нульові накладні витрати | Прийнятне гнучке пізнє зв'язування |
| Протоколи з єдиним розумним екземпляром | Протоколи з кількома можливими реалізаціями |

Ви можете поєднувати обидва підходи. Контекст `Database` може надаватися динамічно на кожен запит; контекст `Metrics` може бути одинаком часу компіляції.

## Синтаксис речення контексту {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // необхідні контексти
fn f_neg() using [A, !Network] { /* ... */ }       // необхідний A, заборонений Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // умовний
fn f_tr()  using [A.readonly()] { /* ... */ }      // трансформоване повноваження
fn f_als() using [A as primary] { /* ... */ }      // із псевдонімом
fn f_nam() using [db: Database] { /* ... */ }      // іменований (зв'язування ідентифікатора)
```

Повна граматика допускає п'ять видів елементів у списку контекстів:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Негативні контексти {#negative-contexts}

`!Ctx` означає «ця функція не може використовувати `Ctx`, як і будь-що, що вона викликає». Функція, яка оголошує `using [!Ctx]` і викликає іншу, чиє речення `using` містить `Ctx`, порушує контракт, і компілятор повідомляє про це:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Що компілятор із цим робить"}
Це **помилка**, і збірка завершується невдачею. Параметр `[context] unresolved_policy` у `Verum.toml` (або застарілій назві в нижньому регістрі `verum.toml`) керує серйозністю:

| `unresolved_policy` | код виходу | діагностика | повідомлення |
|---|---|---|---|
| відсутній (типово) | ненульовий | error | показане |
| `"error"` | ненульовий | error | показане |
| `"warn"` | 0 | warning | показане |
| `"allow"` | 0 | немає | приховане |

Виключення також має називати реальний контекст: `using [!Databse]` видає `error<E605>: undefined context`, а не тихо ігнорується, щоб одрук не сприймався як гарантія.
:::

Негативні контексти виключають оголошені контексти часу виконання (такі як `Network` або `Database`); вони **не** є заміною чистоти під час компіляції. Позначайте функції без побічних ефектів як `pure fn` (обчислювана властивість часу компіляції), а групи негативних контекстів використовуйте для заборони конкретних впроваджених залежностей часу виконання:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Групи контекстів {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Групи — це просто іменовані списки. Вони композиційні.

### Трансформовані контексти {#transformed-contexts}

Елемент `using` може викликати методи на контексті, і тоді тіло функції бачить РЕЗУЛЬТАТ цих викликів, а не контекст у тому вигляді, в якому його надано:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Кожен сегмент — це звичайний метод на контексті, і саме так він знижується (lowers): компілятор отримує наданий контекст, викликає на ньому названий метод і встановлює результат як контекст для тіла. Сегменти зчіплюються зліва направо:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Немає фіксованого списку імен трансформацій — можна використовувати все, що оголошує контекст. Тому зміст трансформації залежить від контексту, який її оголошує: `readonly()` вище повертає `Store`, у якому `write` нічого не робить або викликає паніку, і мова не перевіряє цю обіцянку за вас.

:::info{title="Методи контексту перевіряються під час компіляції"}
Виклик методу, якого контекст не оголошує, відхиляється під час компіляції з `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Іменовані та псевдонімовані контексти {#named-and-aliased-contexts}

Вимога, записана як `Database as db` або `db: Database`, зв'язує локальне ім'я `db`. Виклики через це ім'я використовують постачальника, зареєстрованого для обраного оголошення контексту.

Два псевдоніми одного оголошення звертаються до того самого слота часу виконання. Щоб одночасно надати незалежних постачальників, оголосіть окремий контекст для кожної ролі. Вкладений `provide` для того самого оголошення тимчасово замінює його постачальника і відновлює зовнішнє зв'язування при виході з області видимості.

### Умовні контексти (прапорці функціональності) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Усередині `using [...]` вираз `cfg.<flag>` є умовою часу компіляції, що
спирається на `[features]` у `Verum.toml`; усередині тіл функцій використовуйте
`@cfg(feature = "...")` (див.
[Атрибути → Умовна компіляція](/uk/docs/language/attributes#conditional-compilation-cfg)).
Компіляція з `--features analytics_enabled` вмикає умовне повноваження; без
нього контекст ані вимагається, ані генерується.

Умовою також може бути:

- `identifier` — константа часу компіляції.
- `cfg.identifier` — прапорець збірки.
- `platform.linux`, `platform.windows` тощо — цільова платформа.
- `T: Bound` — умова обмеження типу.
- Будь-яка булева комбінація зазначеного з `&&`, `||`, `!`, `(…)`.

## Поширення через межі async {#propagation-across-async-boundaries}

Стеки контекстів є **локальними для завдання** (task-local). Асинхронність і структурована конкурентність зберігають їх:

- **`spawn`** клонує стек контекстів батьківського завдання.
- **`.await`** зберігає стек через точку призупинення.
- **`for await`** у генераторі зберігає стеки на кожен `yield`.
- **`nursery`** успадковує стеки до дочірніх завдань.
- **`send`/`recv` каналу** _не_ поширює — канали є каналами даних, а не каналами повноважень.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // успадковує Database + Logger
        primary_flow(req).await
    }
}
```

## Протоколи контекстів {#context-protocols}

`context protocol` — це одночасно протокол (типи реалізують його) і контекст (функції запитують його). Саме ця подвійна роль дозволяє `Logger` з'являтися як в `implement Logger for Console {}`, так і в `using [Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Еквівалентна форма визначення типу: `context type Clock is protocol { ... };`. Обидві форми зберігають ті самі узагальнені параметри, асоційовані типи, обмеження та контракти методів контексту. Звичайний запис контексту не є протоколом і не може виступати протоколом в оголошенні `implement`; і навпаки, звичайний протокол-обмеження, оголошений без `context`, не можна запитувати в реченні `using [...]`. Методи протоколу контексту можна як викликати напряму, так і зв'язувати як значення методів.

Перейменоване монтування (`mount`) зберігає ідентичність обраного протоколу. Виклики через його зв'язування `using` перевіряють оголошені типи аргументів і результату, включно з будь-якими додатковими контекстами, які вимагає метод. Імпортування типу не монтує автоматично типи чи контексти, що використовуються його полями; монтуйте кожне ім'я, яке ви використовуєте у власному вихідному коді, явно.

## Метаконтексти — дзеркало часу компіляції {#meta-contexts-the-compile-time-mirror}

Система контекстів поширюється на програмування часу компіляції: функції `meta fn` оголошують свої повноваження за допомогою **того самого синтаксису `using [...]`**, що й функції часу виконання, але контексти надаються компілятором і виконуються під час компіляції з нульовими витратами часу виконання.

```verum
// Контекст часу виконання — постачальник явний у точці виклику
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Метаконтекст — постачальником є компілятор, неявно
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Із мовою постачаються чотирнадцять метаспецифічних контекстів: `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`. Складені групи на кшталт `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` віддзеркалюють шаблон `using WebRequest = [...]` для контекстів часу виконання. Див. **[stdlib → meta](/uk/docs/stdlib/meta)** для повної поверхні API.

## Де контексти стираються {#where-contexts-are-erased}

Контексти, надані статично (через `@injectable` із розв'язанням під час компіляції або `provide` у мономорфному графі викликів), **повністю стираються** — згенерований код викликає конкретну функцію безпосередньо.

Динамічно надані контексти коштують одне завантаження вказівника з локального сховища завдання на кожне звернення (~5–30 нс).

## Чим контексти *не* є: свідома альтернатива алгебраїчним ефектам {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Система контекстів Verum — це **впровадження залежностей на основі повноважень** (capability-based dependency injection), а не система алгебраїчних ефектів. Це розрізнення є свідомим архітектурним вибором і варте роз'яснення, оскільки ці два механізми часто плутають.

### Традиція систем ефектів {#the-effect-system-tradition}

У таких мовах, як **Koka**, **Effekt**, **Eff**, **Frank** та **OCaml 5**, кожна взаємодія із зовнішнім світом (логування, ввід-вивід, недетермінізм, змінний стан, винятки) моделюється як *операція ефекту*, яку інтерпретує навколишній *обробник* (handler). Обробники можуть відновити призупинене обчислення зі значенням, перервати його, виконати багато разів (підтримуючи недетермінований пошук) або компонуватися з іншими обробниками, нашаровуючи інтерпретації. Це об'єднує впровадження залежностей, обробку винятків, співпрограми, генератори, транзакційний стан і логічне програмування в єдиному елегантному механізмі.

```koka
// Koka — Logger як алгебраїчний ефект
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // це може призупинитися!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // обробник обирає, що робити
  }
  greet("world")
}
```

### Чому Verum так не робить {#why-verum-does-not-do-this}

Операції ефектів не є звичайними викликами функцій. Операція в принципі може захопити власне продовження (continuation), тож кожну точку виклику потрібно компілювати так, ніби може відбутися перемикання стека. Перетворення передавання свідчень (evidence-passing) у Koka, стиль передавання повноважень у Effekt та середовище виконання на основі волокон (fibres) в OCaml 5 зменшують ці витрати, але ціну повноцінного механізму ефектів сплачують навіть ті операції, які ніколи насправді не відновлюються.

Емпіричне спостереження, яке визначило дизайн Verum: у реальному коді **переважна більшість «ефектних» операцій є звичайним впровадженням залежностей**. «Дай мені `Logger`». «Дай мені `Database`». «Дай мені `Clock`». Такі виклики не хочуть захоплювати своє продовження. Їм потрібна диспетчеризація через vtable та спосіб підміняти реалізацію (mock) у тестах.

### Компроміс, на який іде Verum {#the-tradeoff-verum-makes}

Система контекстів Verum задовольняє цей найпоширеніший випадок механізмом, який уже розуміє кожен системний програміст:

| Вимір                 | Алгебраїчні ефекти (Koka, Effekt, OCaml 5)    | Контексти Verum (`using [...]`)                    |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Потужність**        | Обробники можуть робити `resume`, `abort`, multi-shot | Звичайна віртуальна диспетчеризація; без відновлення |
| **Компіляція**        | Передавання свідчень / CPS / перемикання стека волокон | Диспетчеризація vtable через task-local сховище |
| **Вартість виклику**  | Десятки наносекунд навіть для тривіальних операцій | ~5–30 нс динамічно, нуль при мономорфізації      |
| **Модель витрат**     | Кожна операція ефекту може призупинитися      | Вартість виклику функції, незалежно від числа операцій |
| **Тестування**        | Підміна обробника                             | Підміна постачальника (`provide X = mock`)         |
| **Взаємодія з async** | Ефекти поглинають async                       | Async ортогональний до контекстів, чисто компонується |
| **Ментальна модель**  | Вивчати алгебру обробників / вільні монади    | «Це DI із синтаксисом на рівні мови»               |

Для тих **5 % випадків**, де переінтерпретація *дійсно* є суттю — недетермінований пошук, імовірнісне програмування, парсери з поверненням (backtracking), пошук доведень — Verum пропонує метапрограмування, комбінатори тактик та явні продовження (`async`/`await`, генератори в стилі співпрограм). Жоден із них не накладає витрат часу виконання на кожну функцію в програмі.

### Що це означає на практиці {#what-this-means-in-practice}

- **Виклик `Logger.info` — це диспетчеризація через vtable**, а не точка призупинення.
- **Постачальники контекстів компонуються за лексичною областю видимості**, а не шляхом нашарування обробників.
- **Додавання контексту до сигнатури функції не змінює її ABI** поза додаванням вимоги повноваження; згенерований шлях коду має ту саму форму.
- **DI часу компіляції та часу виконання мають спільну поверхню** — `using [...]` для обох. Системи ефектів не об'єднують метапрограмування часу компіляції та DI часу виконання таким чином.

Якщо ви приходите з Koka або OCaml 5, ментальне налаштування таке: **контексти Verum за задумом роблять менше**. Ви втрачаєте `resume`. Натомість ви отримуєте модель витрат, що залишається рівною зі зростанням програми, можливість передати стек контекстів у `spawn`, щоб усе просто працювало, та повну алгебру впровадження залежностей без жодних церемоній фреймворків, які доводиться нашаровувати мовам без механізму DI на рівні мови.

## Граматика {#grammar}

Із [довідника граматики](/uk/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Розібраний приклад — підключення вебсервісу {#worked-example-wiring-a-web-service}

Типова точка входу верхнього рівня підключає кожен контекст один раз. Цей приклад — це структурний ескіз, а не самостійна програма: `ConsoleLogger`, `PrometheusMetrics`, `HttpServer`, `Request`/`Response` та `ok_response` надаються застосунком — `core` постачає `PgConfig`, `PgAdapter`, `LogLevel` та `SystemClock` (через `core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

Множинна форма `provide` приймає розділені комами зв'язування та ОБОВ'ЯЗКОВИЙ блок — зв'язування перебувають в області видимості цього блоку й ніде більше. Одиничне зв'язування може використовувати `provide X = v;` до кінця охопної області видимості або `provide X = v { ... }`.

Функція `handle` оголошує кожне потрібне їй повноваження у своїй сигнатурі. Виклик операції контексту або функції, що вимагає контекст, без оголошення необхідного повноваження (або його надання через `provide`) відхиляється з `error<E613>: context 'Database' used but not declared in function signature`.

Зобов'язання поширюється. Виклик `handle(req)` із функції, яка не оголошує жодних контекстів, відхиляється:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Оголошення *іншого* контексту теж не задовольняє вимогу — перевірка порівнює імена, а не саму наявність речення `using`. Тож вимогу неможливо втратити, загорнувши виклик у функцію, а саме це й має означати «відсутність прихованого стану», щоб мати реальну цінність.

Тести підставляють заглушки:

```verum
@test
async fn test_handler() {
    // Кілька контекстів одночасно: зв'язування через кому, ОДИН блок.
    // `in` обмежує ОДНЕ зв'язування і не утворює ланцюжка.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Які з цих чотирьох постачаються, а які пишете ви"}
`core/` постачає стандартні контексти часу виконання — `Logger`, `Clock`, `Database`, `Metrics` та ще п'ять у `core/context/standard.vr`, плюс `Random` у `core/context/random.vr` (із ще 24 доменними та метаконтекстами в решті `core/`) — і одну з наведених вище тестових замін: `NullLogger` (`core/base/log.vr`). Інші три ви визначаєте самостійно під схему даних вашого застосунку:

```verum
// Три типи, які підставляє тест, оголошені самим тестом, а не в core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Жодного фреймворку мокінгу. Жодного DI-контейнера. Контексти — це оголошені
інтерфейси повноважень (а не звичайні типи значень); `provide` прив'язує
конкретну реалізацію для лексичної області видимості, а компілятор перевіряє
решту.

Повна збірка — у [посібнику з HTTP-сервісу](/uk/docs/tutorials/http-service).

## Див. також {#see-also}

- **[Stdlib → context](/uk/docs/stdlib/context)** — типи `Provider`, `Scope` та `ContextError`.
- **[Async і конкурентність](/uk/docs/language/async-concurrency)** — як контексти передаються між завданнями.
- **[Архітектура → середовище виконання (θ+)](/uk/docs/architecture/execution-environment)** — як контекст взаємодіє з пам'яттю / відновленням / конкурентністю.
- **[Архітектура → рівні виконання](/uk/docs/architecture/runtime-tiers)** — як середовище виконання реалізує task-local сховище.
- **[Посібник з HTTP-сервісу](/uk/docs/tutorials/http-service)** — наскрізне впровадження контекстів і тестування із заглушками в HTTP-сервісі.
- **[Кулінарна книга → спільний стан](/uk/docs/cookbook/shared-state)** — коли контекст, обгорнутий у `Mutex`, є доречною формою.
