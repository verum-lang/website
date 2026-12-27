---
sidebar_position: 1
title: "Книга рецептів"
description: "Практичні рецепти — реальний код для типових задач у Verum."
slug: "/uk/docs/cookbook"
locale: "uk"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Книга рецептів {#cookbook}

Короткі, сфокусовані рецепти для речей, які ви справді робите. Кожен
рецепт є самодостатнім — скопіюйте його у свій проєкт як відправну точку.

Шукаєте довші покрокові побудови? Дивіться **[Підручники](/uk/docs/tutorials)**.

## Швидкий старт {#quick-start}

Кожен рецепт у книзі рецептів є самодостатнім і запускається командою `verum run`:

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

## Отримання даних {#getting-data-in}

- **[Читання файлу рядок за рядком](/uk/docs/cookbook/file-io)** — `BufReader`,
  асинхронні варіанти, безпечний запис.
- **[Розбір і валідація JSON](/uk/docs/cookbook/json)** — суворий розбір
  під час виконання у `JsonValue`, явне декодування типізованих записів,
  обробка помилок і JSON Lines.
- **[Валідація на межах](/uk/docs/cookbook/validation)** — типи-уточнення
  на межах системи; типізовані відповіді з помилками.
- **[Регулярні вирази](/uk/docs/cookbook/regex)** — компіляція патернів
  через `Regex.new`, пошук збігів і витягування захоплень, заміна й
  розділення.

## Взаємодія зі світом {#talking-to-the-world}

- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — типізовані відповіді,
  повторні спроби, конфігурація TLS.
- **[HTTP-сервер](/uk/docs/cookbook/http-server)** — мінімальний типізований
  сервер із маршрутизацією, DI на основі контекстів і тестовими моками.
- **[TCP-сокети](/uk/docs/cookbook/tcp)** — ехо-сервер, фреймінг,
  обробка напівзакриття.
- **[DNS-запити](/uk/docs/cookbook/dns)** — записи A/AAAA, SRV, MX,
  тайм-аути.
- **[QUIC-клієнт](/uk/docs/cookbook/quic-client)** — оголошення QUIC-клієнта
  та транспортні параметри.
- **[QUIC-сервер](/uk/docs/cookbook/quic-server)** — транспортні параметри
  QUIC-сервера та API слухача.
- **[HTTP/3-клієнт](/uk/docs/cookbook/h3-client)** — налаштування `H3Client`,
  запити й відповіді поверх QUIC.
- **[HTTP/3-сервер](/uk/docs/cookbook/h3-server)** — UDP-кінцева точка з
  колбеком або асинхронним обробником HTTP/3.

## Виконання коду {#running-code}

- **[Основи асинхронності](/uk/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, скасування.
- **[Канали](/uk/docs/cookbook/channels)** — MPSC, broadcast, one-shot
  зі зворотним тиском.
- **[Генератори](/uk/docs/cookbook/generators)** — синхронні `fn*` та
  асинхронні `async fn*` ітератори.
- **[Структурована конкурентність із `nursery`](/uk/docs/cookbook/nursery)** —
  паралельне отримання, обмежений паралелізм, семантика скасування.
- **[Стійкість](/uk/docs/cookbook/resilience)** — повторні спроби,
  запобіжники (circuit breakers), політики нагляду.
- **[Планувальник](/uk/docs/cookbook/scheduler)** — цикли `TimerInterval` та
  `Interval`, таймери з джиттером, розклади `CronExpr` і купи дедлайнів.

## Колекції та стан {#collections-state}

- **[Ідіоми колекцій](/uk/docs/cookbook/collections)** — групування,
  підрахунок, сортування, патерни `Map.entry`.
- **[Внутрішня змінюваність](/uk/docs/cookbook/interior-mutability)** —
  дерево рішень `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Спільний стан між задачами](/uk/docs/cookbook/shared-state)** —
  `Shared<T>`, атоміки, `Mutex<T>`, `RwLock<T>` та актори на каналах.
- **[Спільне володіння](/uk/docs/cookbook/shared-ownership)** — семантика
  `Shared<T>`, розрив циклів за допомогою `Weak<T>`.

## Типи, що доводять властивості {#types-that-prove-things}

- **[Патерни уточнень](/uk/docs/cookbook/refinements)** — додатні /
  ненульові / у діапазоні, колекції з індексованою довжиною, текст із
  перевіркою за патерном, міжпараметричні уточнення.
- **[Масиви з безпечною формою](/uk/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` із перевіркою розмірностей під час
  компіляції та динамічно формовані `DynTensor<T>`.
- **[Доведення `calc`](/uk/docs/cookbook/calc-proofs)** — еквівалентні
  міркування всередині тіла функції.
- **[Додавання `@verify(formal)`](/uk/docs/cookbook/adding-verification)** —
  підвищення перевірок часу виконання до інваріантів, доведених SMT.
- **[Предикати, дружні до рефлексії](/uk/docs/cookbook/logic-functions)** —
  написання чистих функцій, які верифікатор розгортає автоматично.
- **[Налагодження збоїв SMT](/uk/docs/cookbook/smt-debug)** — діагностика
  контрприкладів, тайм-аути, ескалація стратегій.
- **[Виведення в OWL 2](/uk/docs/cookbook/owl2-reasoning)** — класифікація
  онтологій, перевірка несуперечності, `count_o` і зворотний обмін у
  Functional-Style Syntax.

## Пам’ять {#memory}

- **[Посилання на практиці](/uk/docs/cookbook/references)** — коли
  використовувати `&T`, `&checked T` або `&unsafe T`.
- **[Арени](/uk/docs/cookbook/arenas)** — `GenerationalArena`, знімки
  та масове скидання, `MemStackAllocator` і контексти обмеженого виділення пам'яті.

## Метапрограмування {#metaprogramming}

- **[Написання `@derive(...)`](/uk/docs/cookbook/write-a-derive)** —
  повний розбір `@derive(DisplayAll)` і `@derive(Getters)`.

## Системи {#systems}

- **[CLI-інструмент](/uk/docs/cookbook/cli-tool)** — застосунки й підкоманди
  `core.cli`, файли конфігурації TOML, ланцюжки помилок, коди виходу та
  спінери.
- **[TUI із циклом Elm](/uk/docs/cookbook/tui)** — 7-шаровий термінальний
  фреймворк, сцени, обробка подій.
- **[FFI](/uk/docs/cookbook/ffi)** — виклик бібліотек C, граничні
  контракти, передавання володіння.
- **[Сценарії оболонки](/uk/docs/cookbook/shell-scripting)** — типобезпечне
  екранування, структурована конкурентність і типізовані DSL команд.

## Тестування та лінтинг {#testing-linting}

- **[Рецепти тестування](/uk/docs/cookbook/testing-recipes)** — тести
  `@property`, `@test_case`, моки контекстів, `catch_unwind` і базові лінії
  бенчмарків.
- **[Рецепти для лінтера](/uk/docs/cookbook/linter-recipes)** — базові лінії,
  pre-commit хуки, перевірки лише для PR і власні AST-правила.

## Дивіться також {#see-also}

- **[Підручники](/uk/docs/tutorials)** — довші наскрізні побудови:
  скорочувач URL, комбінатор парсерів, верифікована структура даних,
  ETL-конвеєр та класифікатор MNIST.
- **[Посібники](/uk/docs/guides/best-practices)** — поширені запитання,
  продуктивність, безпека, усунення несправностей.
