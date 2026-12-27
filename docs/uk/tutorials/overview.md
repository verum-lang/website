---
sidebar_position: 1
title: Посібники
description: Багатокрокові покрокові розробки. Пройдіть шлях від нуля до робочої програми.
slug: "/uk/docs/tutorials"
locale: "uk"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Посібники {#tutorials}

Докладні, покрокові розробки. Кожен посібник дає у результаті працездатну програму
й послідовно навчає окремого цілісного зрізу мови. Вони спроєктовані так, щоб їх
можна було читати **у довільному порядку** — кожен містить перелік передумов і
ґрунтовно розкриває одну концептуальну тему.

**Передумови для всіх посібників**:
[Встановлення](/uk/docs/getting-started/installation) та
[Огляд мови](/uk/docs/getting-started/tour).

Шукаєте стислі фрагменти під конкретні задачі?
Дивіться **[Книгу рецептів](/uk/docs/cookbook)**.

## Швидкий старт {#quick-start}

Перевірте свій набір інструментів на 15-рядковій програмі, перш ніж розпочинати будь-який із напрямів нижче:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Вибір напряму {#picking-a-track}

| Якщо ви хочете вивчити…                                      | Почніть із                                                                |
|---------------------------------------------------------------|---------------------------------------------------------------------------|
| Мову наскрізно на прикладі невеликого проєкту                       | **[Типізована утиліта CLI](/uk/docs/tutorials/cli-tool)**                         |
| Модульні тести, `@test_case`, тестування властивостей і бенчмарки   | **[Покроковий вступ до тестування](/uk/docs/tutorials/testing-walkthrough)**      |
| Типи-уточнення та формальна верифікація                             | **[Типи-уточнення](/uk/docs/tutorials/refinement-types)**                         |
| Зіставлення зі зразком, `match`, активні зразки               | **[Зіставлення зі зразком](/uk/docs/tutorials/pattern-matching)**         |
| Протоколи та узагальнене програмування у стилі типажів        | **[Протоколи](/uk/docs/tutorials/protocols)**                             |
| Впровадження контекстів (DI)                                  | **[Система контекстів](/uk/docs/tutorials/context-system)**               |
| Асинхронне середовище виконання, `nursery`, `select`          | **[Асинхронний конвеєр](/uk/docs/tutorials/async-pipeline)**              |
| Модель пам'яті та трирівневу систему посилань                 | **[Безпека пам'яті](/uk/docs/tutorials/memory-safety)**                   |
| Побудову нетривіальної програми (парсер, ML)                  | **[Парсер](/uk/docs/tutorials/parser)** / **[Мала нейромережа](/uk/docs/tutorials/small-nn)** |

## Для початківців {#for-beginners}

### [Створіть типізовану утиліту CLI](/uk/docs/tutorials/cli-tool) — 30 хв {#build-a-typed-cli-tool-30-min}

Створіть `wordcount` — утиліту командного рядка для підрахунку рядків, слів і
байтів із прапорцями, форматами виводу text/JSON/CSV, модульними тестами та
бенчмарком.

- **Чого навчає**: `Result`, поширення помилок через `?`, аргументи командного
  рядка (`core.base.env`), файлове введення/виведення (`core.io.fs`, `Path`),
  форматовані рядки, модульні тести в `tests/` та `@bench`.
- **Що потрібно знати**: нічого.
- **Дивіться також**: [cookbook/cli-tool](/uk/docs/cookbook/cli-tool),
  [cookbook/file-io](/uk/docs/cookbook/file-io),
  [language/error-handling](/uk/docs/language/error-handling).

### [Покроковий вступ до тестування](/uk/docs/tutorials/testing-walkthrough) — 30 хв {#testing-walkthrough-30-min}

Створіть невелику бібліотеку утиліт для роботи з текстом і розширте її набір
тестів від одного `@test` через таблиці `@test_case`, стиснення `@property` і
фіксацію регресій до форматів CI та базових ліній `@bench`.

- **Чого навчає**: `@test`, `@test_case`, `@property`, інтегроване стиснення
  (shrinking), `pbt-regressions.json`, `--interp` проти `--aot`, вивід
  JUnit / SARIF / TAP та базові лінії `verum bench`.
- **Що потрібно знати**: нічого.
- **Дивіться також**: [tooling/testing](/uk/docs/tooling/testing),
  [tooling/property-testing](/uk/docs/tooling/property-testing),
  [guides/testing-best-practices](/uk/docs/guides/testing-best-practices).

### [Зіставлення зі зразком](/uk/docs/tutorials/pattern-matching) — 30 хв {#pattern-matching-30-min}

Пройдіть усі форми зіставлення зі зразком, написавши мініатюрний інтерпретатор
Scheme: лексичний аналіз, парсинг, обчислення.

- **Чого навчає**: `match`, зразки записів, деструктуризація варіантів,
  обмежувальні умови (`if` / `where`), зразки `or` та `and`, перевірки типу `is`.
- **Що потрібно знати**: нічого.
- **Дивіться також**: [language/patterns](/uk/docs/language/patterns),
  [language/active-patterns](/uk/docs/language/active-patterns),
  [language/destructuring](/uk/docs/language/destructuring).

## Для теорії типів {#for-type-theory}

### [Типи-уточнення](/uk/docs/tutorials/refinement-types) — 45 хв {#refinement-types-45-min}

Реалізуйте кільцевий буфер, інваріанти якого — непорожність, обмеженість,
впорядкованість — перевіряє SMT-розв'язувач під час компіляції, а не під час виконання.

- **Чого навчає**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` у циклах.
- **Що потрібно знати**: базове знайомство з `match`.
- **Дивіться також**: [language/refinement-types](/uk/docs/language/refinement-types),
  [verification/smt-routing](/uk/docs/verification/smt-routing),
  [cookbook/refinements](/uk/docs/cookbook/refinements).

### [Протоколи](/uk/docs/tutorials/protocols) — 45 хв {#protocols-45-min}

Побудуйте невеликий фреймворк серіалізації: визначте протокол `Serialize`,
реалізуйте його для базових типів і виведіть автоматично для типів користувача.

- **Чого навчає**: `type X is protocol { ... }`, `implement ... for ...`,
  асоційовані типи, узагальнені обмеження, розширення протоколів через `extends`,
  `@derive`.
- **Що потрібно знати**: узагальнені типи (generics).
- **Дивіться також**: [language/protocols](/uk/docs/language/protocols),
  [language/generics](/uk/docs/language/generics),
  [cookbook/write-a-derive](/uk/docs/cookbook/write-a-derive).

## Для прикладних програм {#for-applications}

### [Створіть верифікований HTTP-сервіс](/uk/docs/tutorials/http-service) — 60 хв {#build-a-verified-http-service-60-min}

Невеличкий сервіс скорочення URL із маршрутами на типах-уточненнях, сховищем,
що впроваджується через контексти, та структурованою конкурентністю.

- **Чого навчає**: маршрутизація, уточнення, `nursery`, пул воркерів, обмежений
  семафором `Semaphore`, тестування з переданими заглушками, `@verify(formal)`
  з інваріантами циклу.
- **Що потрібно знати**: посібник із CLI (для розуміння структури проєкту).
- **Дивіться також**: [cookbook/http-server](/uk/docs/cookbook/http-server),
  [language/async-concurrency](/uk/docs/language/async-concurrency).

### [Створіть верифікований сервіс HTTP/3](/uk/docs/tutorials/h3-service) — 75 хв {#build-a-verified-http-3-service-75-min}

Створіть `tickr` — сервіс потокового передавання подій HTTP/3 поверх QUIC і
TLS 1.3 із темами на типах-уточненнях та розгалуженням, обмеженим через
`nursery`.

- **Чого навчає**: налаштування сертифікатів TLS 1.3, `H3Server`, слухачі QUIC,
  теми підписок на типах-уточненнях, потокова передача Server-Sent Events та
  спостережуваність.
- **Що потрібно знати**: посібник із HTTP-сервісу або рецепт HTTP/3-сервера.
- **Дивіться також**: [cookbook/h3-server](/uk/docs/cookbook/h3-server),
  [cookbook/refinements](/uk/docs/cookbook/refinements).

### [Система контекстів](/uk/docs/tutorials/context-system) — 30 хв {#context-system-30-min}

Візьміть наявну функцію й крок за кроком проведіть рефакторинг від неявного
глобального стану до повністю явного `using [...]`.

- **Чого навчає**: `context`, `provide`, умовні контексти
  (`if cfg.feature`), іменовані/псевдонімовані контексти, негативні контексти для
  доведень чистоти.
- **Що потрібно знати**: посібник із CLI.
- **Дивіться також**: [language/context-system](/uk/docs/language/context-system),
  [`stdlib/context`](/uk/docs/stdlib/context).

## Для бібліотек {#for-libraries}

### [Напишіть парсер з нуля](/uk/docs/tutorials/parser) — 45 хв {#write-a-parser-from-scratch-45-min}

Комбінаторний парсинг для невеликої арифметичної DSL.

- **Чого навчає**: функційні типи, успіх/невдача на основі `Maybe`,
  композиція комбінаторів, рекурсивне AST із `Heap<T>`, тестування властивостей.
- **Що потрібно знати**: узагальнені типи, зразки.
- **Дивіться також**: [cookbook/regex](/uk/docs/cookbook/regex),
  [language/functions](/uk/docs/language/functions).

## Для системного програмування {#for-systems}

### [Верифікована структура даних](/uk/docs/tutorials/verified-data-structure) — 60 хв {#a-verified-data-structure-60-min}

Реалізуйте відсортований список і доведіть інваріант впорядкованості за допомогою
`@verify(formal)`.

- **Чого навчає**: рефлексія уточнень, інваріанти, рефлектовані предикати,
  інваріанти циклів, `decreases` для завершуваності.
- **Що потрібно знати**: посібник із типів-уточнень.
- **Дивіться також**: [language/refinement-types](/uk/docs/language/refinement-types),
  [language/proof-dsl](/uk/docs/language/proof-dsl),
  [cookbook/calc-proofs](/uk/docs/cookbook/calc-proofs).

### [Безпека пам'яті](/uk/docs/tutorials/memory-safety) — 45 хв {#memory-safety-45-min}

Реалізуйте самопосилальну структуру даних (двозв'язний список) тричі:
з `&T` (стандартний Рівень 0), з `&checked T`, де аналіз втечі (escape analysis) це
допускає, та з `&unsafe T`, де ви берете зобов'язання доведення на себе.

- **Чого навчає**: трирівнева модель посилань, CBGR (посилання з поколіннями та повноваженнями),
  теги поколінь, `ThinRef` / `FatRef`, безпечна внутрішня змінність через `Cell` / `RefCell`,
  аналіз втечі (escape analysis), коли Рівень 1 застосовується автоматично.
- **Що потрібно знати**: нічого (але матеріал щодо володіння насичений).
- **Дивіться також**: [language/memory-model](/uk/docs/language/memory-model),
  [language/references](/uk/docs/language/references),
  [language/cbgr](/uk/docs/language/cbgr),
  [cookbook/arenas](/uk/docs/cookbook/arenas).

## Для конкурентності {#for-concurrency}

### [Асинхронний конвеєр зі зворотним тиском](/uk/docs/tutorials/async-pipeline) — 55 хв {#an-async-pipeline-with-backpressure-55-min}

Розгалуження та зведення потоків (fan-out / fan-in) з обмеженими каналами,
логікою повторних спроб і коректним завершенням за сигналом зупинки.

- **Чого навчає**: канали, `select`, `Semaphore`, шаблон супервізора,
  обробка сигналів, контракти етапів на типах-уточненнях, структуроване
  скасування, обробники таймаутів у `nursery`.
- **Що потрібно знати**: посібник із системи контекстів.
- **Дивіться також**: [language/async-concurrency](/uk/docs/language/async-concurrency),
  [cookbook/channels](/uk/docs/cookbook/channels),
  [cookbook/scheduler](/uk/docs/cookbook/scheduler),
  [cookbook/resilience](/uk/docs/cookbook/resilience).

## Для ML та чисельних обчислень {#for-ml-numerics}

### [Навчіть невелику нейронну мережу](/uk/docs/tutorials/small-nn) — 45 хв {#train-a-small-neural-net-45-min}

Класифікатор MNIST на базі `math.nn` з автоматичним диференціюванням.

- **Чого навчає**: тензори, статичні розмірності, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, цикл навчання, перевірка розмірностей через
  залежні типи.
- **Що потрібно знати**: типи-уточнення корисні, але не обов'язкові.
- **Дивіться також**: [`stdlib/math`](/uk/docs/stdlib/math),
  [cookbook/shape-safe](/uk/docs/cookbook/shape-safe).

## Що далі після посібників? {#what-s-next-after-tutorials}

- **[Книга рецептів](/uk/docs/cookbook)** — стислі, сфокусовані рецепти для типових задач.
- **[Довідник мови](/uk/docs/language/overview)** — нормативні описи кожної можливості.
- **[Стандартна бібліотека](/uk/docs/stdlib/overview)** — повний каталог API.
- **[Архітектура](/uk/docs/architecture/overview)** — як поєднуються компілятор,
  VBC (байткод Verum), рівні виконання та SMT-бекенди.
