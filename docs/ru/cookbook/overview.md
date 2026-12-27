---
sidebar_position: 1
title: "Книга рецептов"
description: "Практические рецепты — готовый код для типовых задач на Verum."
slug: "/ru/docs/cookbook"
locale: "ru"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Книга рецептов {#cookbook}

Короткие, сфокусированные рецепты для задач, которые действительно встречаются в работе.
Каждый рецепт самодостаточен — скопируйте его в свой проект как отправную точку.

Ищете более подробные пошаговые проекты? См. **[Руководства](/ru/docs/tutorials)**.

## Быстрый старт {#quick-start}

Каждый рецепт в книге рецептов самодостаточен и запускается командой `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Получение данных {#getting-data-in}

- **[Построчное чтение файла](/ru/docs/cookbook/file-io)** — `BufReader`,
  асинхронные варианты, безопасная запись.
- **[Разбор и валидация JSON](/ru/docs/cookbook/json)** — строгий разбор во
  время выполнения в `JsonValue`, явное декодирование типизированных записей,
  обработка ошибок и JSON Lines.
- **[Валидация на границах](/ru/docs/cookbook/validation)** — типы-уточнения
  на границах системы; типизированные ответы об ошибках.
- **[Регулярные выражения](/ru/docs/cookbook/regex)** — компиляция шаблонов с
  помощью `Regex.new`, поиск совпадений и извлечение групп захвата, замена и
  разбиение.

## Взаимодействие с внешним миром {#talking-to-the-world}

- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — типизированные ответы,
  повторные попытки, конфигурация TLS.
- **[HTTP-сервер](/ru/docs/cookbook/http-server)** — минимальный типизированный
  сервер с маршрутизацией, внедрением зависимостей через систему контекстов и тестовыми заглушками.
- **[TCP-сокеты](/ru/docs/cookbook/tcp)** — эхо-сервер, фрейминг,
  обработка полузакрытия (half-close).
- **[DNS-запросы](/ru/docs/cookbook/dns)** — записи A/AAAA, SRV, MX,
  тайм-ауты.
- **[QUIC-клиент](/ru/docs/cookbook/quic-client)** — объявление QUIC-клиента
  и параметры транспорта.
- **[QUIC-сервер](/ru/docs/cookbook/quic-server)** — параметры транспорта
  QUIC-сервера и API прослушивания.
- **[HTTP/3-клиент](/ru/docs/cookbook/h3-client)** — настройки `H3Client`,
  запросы и ответы поверх QUIC.
- **[HTTP/3-сервер](/ru/docs/cookbook/h3-server)** — UDP-узел с колбэком
  или асинхронным обработчиком HTTP/3.

## Выполнение кода {#running-code}

- **[Основы асинхронности](/ru/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, отмена.
- **[Каналы](/ru/docs/cookbook/channels)** — MPSC, broadcast, one-shot
  с противодавлением (back-pressure).
- **[Генераторы](/ru/docs/cookbook/generators)** — синхронные `fn*` и асинхронные
  `async fn*` итераторы.
- **[Структурированная конкурентность с `nursery`](/ru/docs/cookbook/nursery)** —
  параллельная выборка, ограниченный параллелизм, семантика отмены.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки,
  автоматические выключатели, политики супервизии.
- **[Планировщик](/ru/docs/cookbook/scheduler)** — циклы `TimerInterval` и
  `Interval`, таймеры с джиттером, расписания `CronExpr` и кучи дедлайнов.

## Коллекции и состояние {#collections-state}

- **[Идиомы коллекций](/ru/docs/cookbook/collections)** — группировка,
  подсчёт, сортировка, паттерны `Map.entry`.
- **[Внутренняя мутабельность](/ru/docs/cookbook/interior-mutability)** —
  дерево решений для `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Разделение состояния между задачами](/ru/docs/cookbook/shared-state)** —
  `Shared<T>`, атомики, `Mutex<T>`, `RwLock<T>` и акторы на каналах.
- **[Разделяемое владение](/ru/docs/cookbook/shared-ownership)** — семантика `Shared<T>`,
  разрыв циклов с помощью `Weak<T>`.

## Типы, которые доказывают свойства {#types-that-prove-things}

- **[Паттерны уточнений](/ru/docs/cookbook/refinements)** — положительные /
  ненулевые / в диапазоне, коллекции с индексированной длиной, текст с проверкой
  по шаблону, межаргументные уточнения.
- **[Массивы с проверкой размерностей](/ru/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` с проверкой размерностей на этапе
  компиляции и динамически формованные `DynTensor<T>`.
- **[Доказательства `calc`](/ru/docs/cookbook/calc-proofs)** — эквациональное
  рассуждение внутри тела функции.
- **[Добавление `@verify(formal)`](/ru/docs/cookbook/adding-verification)** —
  перевод проверок времени выполнения в инварианты, доказанные SMT-решателем.
- **[Предикаты, пригодные для отражения](/ru/docs/cookbook/logic-functions)** —
  написание чистых функций, которые верификатор разворачивает автоматически.
- **[Отладка сбоев SMT](/ru/docs/cookbook/smt-debug)** — диагностика
  контрпримеров, тайм-ауты, эскалация стратегий.
- **[Рассуждения в OWL 2](/ru/docs/cookbook/owl2-reasoning)** — классификация
  онтологий, проверка непротиворечивости, `count_o` и круговой обмен в
  Functional-Style Syntax.

## Память {#memory}

- **[Ссылки на практике](/ru/docs/cookbook/references)** — когда использовать
  `&T`, а когда `&checked T` или `&unsafe T`.
- **[Арены](/ru/docs/cookbook/arenas)** — `GenerationalArena`, снимки и массовый
  сброс, `MemStackAllocator` и контексты областного выделения памяти.

## Метапрограммирование {#metaprogramming}

- **[Написание `@derive(...)`](/ru/docs/cookbook/write-a-derive)** — подробный
  разбор `@derive(DisplayAll)` и `@derive(Getters)`.

## Системное программирование {#systems}

- **[Инструмент CLI](/ru/docs/cookbook/cli-tool)** — приложения и подкоманды
  `core.cli`, файлы конфигурации TOML, цепочки ошибок, коды возврата и
  индикаторы вращения (spinners).
- **[TUI с циклом Elm](/ru/docs/cookbook/tui)** — 7-слойный терминальный
  фреймворк, сцены, обработка событий.
- **[FFI](/ru/docs/cookbook/ffi)** — вызов библиотек C, граничные
  контракты, передача владения.
- **[Сценарии оболочки](/ru/docs/cookbook/shell-scripting)** — типобезопасное
  экранирование, структурированная конкурентность и типизированные DSL команд.

## Тестирование и линтинг {#testing-linting}

- **[Рецепты тестирования](/ru/docs/cookbook/testing-recipes)** — тесты
  `@property`, `@test_case`, моки контекстов, `catch_unwind` и базовые линии
  бенчмарков.
- **[Рецепты для линтера](/ru/docs/cookbook/linter-recipes)** — базовые линии,
  хуки pre-commit, проверки только для PR и собственные правила AST.

## См. также {#see-also}

- **[Руководства](/ru/docs/tutorials)** — более длинные сквозные проекты:
  сокращатель URL, комбинатор парсеров, верифицированная структура данных,
  ETL-конвейер и классификатор MNIST.
- **[Практические руководства](/ru/docs/guides/best-practices)** — FAQ,
  производительность, безопасность, устранение неполадок.
