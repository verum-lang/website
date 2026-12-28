---
sidebar_position: 3
title: "Найкращі практики"
description: "Патерни, до яких сходяться стандартна бібліотека та промисловий код на Verum."
locale: "uk"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/uk/docs/guides/best-practices"
---

# Найкращі практики {#best-practices}

Ідіоми й принципи організації коду, до яких сходяться досвідчені
користувачі. Стисло, принципово й з обґрунтуванням.

## Швидкий старт {#quick-start}

Змоделюйте граничні інваріанти за допомогою невеликого уточнення (`PositiveLimit`),
поверніть типізовану суму доменних помилок (`ParseFailure`) та обробіть помилки
явно без паніки:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Від задачі до ідіоми Verum {#problem-to-idiom}

| Задача | Ідіоматична конструкція Verum | Де дізнатися більше |
|---|---|---|
| Забезпечити доменні інваріанти на межах | Типи-уточнення (`Int { self > 0 }`) + newtypes | [Книга рецептів → Уточнення](/uk/docs/cookbook/refinements) |
| Чисто прокидати типізовані помилки | `Result<T, E>` + `?` + `throws(...)` | [Мова → Обробка помилок](/uk/docs/language/error-handling) |
| Впроваджувати підставні DB / Logger / Clock | `context` + `using [...]` + `provide` | [Мова → Система контекстів](/uk/docs/language/context-system) |
| Запускати конкурентні задачі з гарантованим очищенням | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/uk/docs/stdlib/async) |
| Безпечно ділити стан без часів життя | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Книга рецептів → Посилання](/uk/docs/cookbook/references) |
| Систематично тестувати закони та граничні випадки | `@test`, `@test_case`, `@property` у `tests/` | [Інструментарій → Тестування](/uk/docs/tooling/testing) |
| Вичерпно доводити критичні інваріанти | `requires` / `ensures` / `invariant` + `verum verify` | [Верифікація → Контракти](/uk/docs/verification/contracts) |

## Змоделюйте предметну область, потім — дані {#model-your-domain-then-your-data}

Verum надає типи-уточнення, суми типів, записи та нові типи (newtypes).
Застосовуйте їх саме в такому порядку під час проєктування нової предметної області.

1. **Типи-уточнення** фіксують інваріанти:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Суми типів** фіксують альтернативи, які мають бути оброблені вичерпно:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Записи** об’єднують іменовані поля:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Нові типи (newtypes)** розрізняють структурно ідентичні примітиви:
   `type UserId is (Int) { self > 0 };`.

Не беріть звичайний `Int` чи `Text` там, де доречніший окремий newtype.

## Зробіть некоректні стани невиразними в типах {#make-invalid-states-unrepresentable}

Компілятор може запобігти лише тим помилкам, які ви виразили в типах. Замініть
оборонні перевірки під час виконання кодуванням на рівні типів:

```verum
// Слабко — кожен виклик мусить не забути перевірити
fn process(user: User, is_authenticated: Bool) { ... }

// Сильно — сам тип свідчить, що перевірку вже виконано
fn process(user: AuthenticatedUser) { ... }
```

## Тримайте типи-уточнення компактними {#keep-refinements-small}

Короткий розв’язний предикат коштує SMT-солверу мілісекунди; складний предикат
із кванторами, маніпуляціями над рядками та перехресними посиланнями на параметри
може тривати секунди. Якщо уточнення розростається, винесіть його в іменований
чистий допоміжний предикат — це дає змогу повторно використовувати фрагменти доведень і прискорює солвер.

## Починайте з `@verify(static)`, підвищуйте там, де це окупається {#start-with-verify-static-upgrade-where-it-pays}

Профілі `application` та `systems` за замовчуванням використовують `@verify(runtime)`
(а `[verify].default_strategy` за замовчуванням має значення `"formal"` під час виклику
`verum verify`), тож явно вмикайте `@verify(static)` там, де потрібні швидкі
перевірки потоку даних / CBGR під час компіляції без SMT. Застосовуйте
`@verify(formal)` до функцій, де контракти справді оперують
значеннями, і використовуйте `@verify(thorough)` для критично важливого коду:
криптографії, інваріантів протоколів і ядер.

## Віддавайте перевагу структурованій конкурентності {#prefer-structured-concurrency}

Будь-який `spawn`, що має завершитися до повернення з функції-ініціатора,
належить розміщувати всередині `nursery`. Задачі типу «запустив і забув» (публікація
метрик, довготривалі цикли) мають працювати під `Supervisor`. Звичайний `spawn`
призначений для дуже короткочасних задач рівня «запусти це просто зараз, нам байдуже».

## Робіть контексти частиною сигнатури типу {#make-contexts-part-of-the-type-signature}

Якщо функція використовує `Database`, вкажіть це явно: `using [Database]`. Не
ховайте це за «глобальною конфігурацією». Компілятор поширює це
оголошення крізь `spawn` та `.await`; у тестах можна підставити мок через `provide`
без жодного фреймворку для моків.

Групуйте типові набори в `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Віддавайте перевагу `&T`, потім `&checked T`, потім `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **За замовчуванням використовуйте `&T`.** Аналіз втечі (escape analysis) підвищує рівень більшості таких посилань автоматично.
- **Запитуйте `&checked T` явно**, коли навіть перевірка CBGR `< 15 нс`
  має значення і ви хочете, щоб компілятор довів можливість пропустити
  перевірку.
- **Вдавайтеся до `&unsafe T` лише тоді**, коли вам потрібен FFI або низькорівневі примітиви;
  обов’язково супроводжуйте його коментарем `// SAFETY: ...`.

## Повертайте `Result<T, E>`, поширюйте через `?` {#return-result-propagate-with}

Не викликайте паніку при відновлюваних помилках. Бібліотеку, яка панікує на
некоректному вводі, значно важче комбінувати, ніж ту, що повертає `Result`.

## Використовуйте типізовані суми типів помилок на межах бібліотек {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Споживачі можуть точно розбирати їх через `match`; зміни в нижчих шарах
не ламають обробку в місцях виклику.

## Обирайте `Maybe` замість сигнальних значень {#embrace-maybe-over-sentinel-values}

`Maybe.None` зрозуміліше за `-1`, `""` чи `List.new()` у ролі значень-заглушок.
Компілятор змушує обробити відсутність значення, тоді як сигнальні значення
з часом деградують і призводять до помилок.

## Пишіть короткі функції; безжально декомпозуйте {#keep-functions-short-extract-ruthlessly}

Докладні сигнатури типів у Verum роблять довгі функції громіздкими. Це
свідома особливість — вона підштовхує до маленьких композиційних одиниць. Прагніть
до функцій з очевидними контрактами; нехай система типів сама їх документує.

## Віддавайте перевагу ітераторам замість циклів за індексом {#prefer-iterators-to-index-based-loops}

```verum
// Не варто
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Варто
for x in xs.iter() {
    process(x);
}
```

Ітератори добре компонуються, захищені від виходу за межі й дають змогу
перейти до паралельних чи лінивих варіантів без рефакторингу.

## Тримайте набори тестів `@test` організованими в каталозі `tests/` {#write-test-near-the-code-under-test}

`verum test` рекурсивно виявляє функції верхнього рівня `@test`,
`@test_case` та `@property` у файлах `.vr` під каталогом `tests/`
(вбудовані модулі `@cfg(test)` усередині `src/` командою `verum test` не
виявляються). Віддзеркалюйте структуру модулів `src/` усередині `tests/` —
наприклад, `src/date.vr` у парі з `tests/date_test.vr` — щоб модульні
тести залишалися легко доступними без змішування суто тестових помічників
із продакшн-кодом.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Властивісні тести для всього алгебраїчного {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

У запускачі тестів Verum вбудовано властивісне тестування. Застосовуйте
його для інваріантів структур даних, циклів серіалізації/десеріалізації
парсера та всього іншого, чиєю специфікацією є математична тотожність.

## Тримайте тестові стенди `@bench` сфокусованими {#keep-bench-harnesses-focused}

`verum bench` виявляє функції `@bench` без аргументів у `benches/`,
`tests/` та `src/` (розміщення їх у `benches/` відокремлює підготовку
бенчмарка від бібліотечного коду):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Запускайте через `verum bench`. Пишіть змістовні бенчмарки: не порівнюйте
код із масовим створенням об’єктів, якщо вимірюєте не саму алокацію.

## Документація — повноцінний артефакт {#documentation-is-a-first-class-deliverable}

Пишіть `///` для кожного `public`-елемента. Додавайте короткий приклад, якщо сигнатура
не говорить сама за себе. Генератор документації (`verum doc`) перетворює їх на
зручний сайт із навігацією.

## Організація cog-пакета {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # реекспорт публічного API
│   ├── types.vr           # базові типи
│   ├── parser.vr          # одна концепція на файл
│   ├── serde.vr
│   └── internal/          # непублічні допоміжні модулі
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Поверхня іменування — за порядком {#naming-surface-in-order}

1. **Іменники** — `User`, `Request`, `Connection`.
2. **Прикметники** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Дієслова** — `process`, `validate`, `connect`.
4. **Прислівники** (зрідка) — `eagerly_collect`, `lazily_map`. Лише коли
   існують і дешевий, і дорожчий варіанти, й обидва варто зберегти.

## Не зловживайте параметризацією {#don-t-over-parameterise}

Функція, яка приймає `Collection<Display + Hash + Ord>`, імовірно, бере на себе
забагато. Схиляйтеся до конкретних типів, доки поліморфізм справді себе не
окупить. Додавайте узагальнення (дженерики), коли маєте щонайменше два конкретні місця виклику.

## Оптимізуйте після профілювання {#optimise-after-profiling}

`verum profile` та `verum bench` — ваші джерела істини. Не займайтеся
ручною оптимізацією до вимірювань: аналіз втечі (escape analysis) у CBGR напрочуд
добрий, а LLVM — ще кращий. Їхнє поєднання часто перевершує написаний вручну
«швидкий» код.

## Дивіться також {#see-also}

- **[Посібник зі стилю](/uk/docs/guides/style-guide)** — нижчорівневі
  правила.
- **[Патерни типів-уточнень](/uk/docs/cookbook/refinements)**.
- **[Nursery](/uk/docs/cookbook/nursery)**.
