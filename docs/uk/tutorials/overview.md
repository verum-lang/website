---
sidebar_position: 1
title: Посібники
description: Багатокрокові покрокові розробки. Пройдіть шлях від нуля до робочої програми.
slug: "/uk/docs/tutorials"
locale: "uk"
canonicalId: "tutorials/overview"
canonicalSha256: "615f5b0b147d6b06"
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

## Вибір напряму {#picking-a-track}

| Якщо ви хочете вивчити…                                      | Почніть із                                                                |
|---------------------------------------------------------------|---------------------------------------------------------------------------|
| Мову наскрізно на прикладі невеликого проєкту                 | **[Типізована утиліта CLI](/uk/docs/tutorials/cli-tool)**                 |
| Типи-уточнення та SMT-верифікацію                             | **[Типи-уточнення](/uk/docs/tutorials/refinement-types)**                 |
| Зіставлення зі зразком, `match`, активні зразки               | **[Зіставлення зі зразком](/uk/docs/tutorials/pattern-matching)**         |
| Протоколи та узагальнене програмування у стилі типажів        | **[Протоколи](/uk/docs/tutorials/protocols)**                             |
| Впровадження контекстів (DI)                                  | **[Система контекстів](/uk/docs/tutorials/context-system)**               |
| Асинхронне середовище виконання, `nursery`, `select`          | **[Асинхронний конвеєр](/uk/docs/tutorials/async-pipeline)**              |
| Модель пам'яті та трирівневу систему посилань                 | **[Безпека пам'яті](/uk/docs/tutorials/memory-safety)**                   |
| Побудову нетривіальної програми (парсер, ML)                  | **[Парсер](/uk/docs/tutorials/parser)** / **[Мала нейромережа](/uk/docs/tutorials/small-nn)** |

## Для початківців {#for-beginners}

### [Створіть типізовану утиліту CLI](/uk/docs/tutorials/cli-tool) — 30 хв {#build-a-typed-cli-tool-30-min}

Створіть невеликий аналізатор журналів командного рядка, який зчитує файл
конфігурації та формує звіт у форматі JSON.

- **Чого навчає**: `Result`, поширення помилок через `?`, файлове введення/виведення,
  впровадження контекстів (`using [FileSystem, IO]`), форматовані рядки, модульні тести.
- **Що потрібно знати**: нічого.
- **Дивіться також**: [cookbook/file-io](/uk/docs/cookbook/file-io),
  [cookbook/json](/uk/docs/cookbook/json),
  [language/error-handling](/uk/docs/language/error-handling).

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
