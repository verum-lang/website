---
sidebar_position: 7
title: Лучшие практики тестирования
description: "Документация Verum: лучшие практики тестирования."
locale: "ru"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/ru/docs/guides/testing-best-practices"
---

# Лучшие практики тестирования {#testing-best-practices}

Исчерпывающее руководство по написанию поддерживаемых, быстрых и *надёжных*
наборов тестов на Verum. Каждая рекомендация здесь соответствует тестовому
раннеру — все показанные в примерах атрибуты, утверждения и флаги CLI
поддерживаются командами `verum test` и `verum bench`.

:::tip{title="Основано на тестовом раннере verum"}
Все вызовы утверждений, атрибуты и флаги CLI, показанные ниже, соответствуют
реализации раннера в `test.rs`, `property.rs` и `bench.rs`, а также
`core/base/panic.vr`. Контекстные моки используют стандартные привязки `provide`
с пользовательскими фейковыми реализациями.
:::

Пользовательскую поверхность (команды, форматы вывода, базу регрессий) см. в
**[Инструментарий → Тестирование](/ru/docs/tooling/testing)** и **[Инструментарий →
Тестирование свойств](/ru/docs/tooling/property-testing)**. Эта страница о том,
*как эффективно ими пользоваться*.

## Быстрый старт {#quick-start}

Делайте модульные проверки детерминированными и табличными с помощью встроенных
в Verum функций `assert_eq` и `assert_ne`:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Краткая выжимка (TL;DR) {#tl-dr}

1. По умолчанию выбирайте `@property` вместо `@test`, когда функция принимает
   типизированные входные данные — генераторы на основе уточнений дают покрытие бесплатно.
2. Одно утверждение на тестовый путь; пусть отчётность раннера по каждому тесту
   подскажет, какой именно путь упал.
3. Помечайте медленные тесты через `@ignore("…")`, а не комментируйте их —
   флаг `--include-ignored` оставляет их доступными для запуска.
4. Используйте `@test_case` для табличных тестов; избегайте цикла `for`
   внутри одного теста — суффикс `[N]` даёт точный адрес сбоя.
5. Сравнивайте числа с плавающей точкой через `assert_approx_eq`. Всегда.
6. Коммитьте `target/test/pbt-regressions.json` — это фиксирует плавающие ошибки
   навсегда, и CI убережёт вас от каждой из них повторно.
7. Уровень по умолчанию — AOT не просто так; `--interp` для быстрых итераций во
   внутреннем цикле разработки, `--aot` для сборки, которую запустит пользователь.
8. В CI предпочитайте `--format junit`; pretty/terse — для людей. JSON нужен,
   когда требуется собственный дашборд.

## Именование, структура, область видимости {#naming-layout-scope}

### Где размещаются файлы {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # рабочий код
├── tests/
│   ├── arith.vr         # один .vr-файл на связную область
│   ├── parser.vr
│   └── fixtures/        # эталонные файлы, снимки, JSON-фикстуры
└── verum.toml
```

`verum test` рекурсивно обходит `tests/*.vr`. Каждый файл разбирается и
компилируется независимо. Базовое имя файла становится меткой модуля
в выводе тестов: `tests/arith.vr` → `arith::test_name`.

### Именование тестов {#naming-tests}

Выбирайте имена, которые читаются как утверждения *о системе*, а не команды
*раннеру тестов*:

```verum
// хорошо — читается как утверждение
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// избегайте — повторяет очевидное
@test fn test_list() { … }
@test fn check_thing() { … }
```

Группируйте связанные утверждения в одном файле. Одиночное имя теста, затерянное
в море несвязанных тестов, потом трудно найти.

### Одна область ответственности на файл {#one-concern-per-file}

Если `tests/parser.vr` вырастает больше ~20 тестов, покрывающих разные аспекты
(например, лексер + парсер + сравнение AST), разделите его. Раннер компилирует
с гранулярностью до файла; меньшие файлы быстрее пересобираются при правках.

## Утверждения — выберите подходящее {#assertions-pick-the-right-one}

| Ситуация | Утверждение |
|-----------|-----------|
| Булев предикат | `assert(cond, "msg")` |
| Равенство для типов `Eq` | `assert_eq(left, right)` |
| Неравенство | `assert_ne(a, b)` |
| Сравнение float | `assert_approx_eq(a, b, tol)` |
| Проверка диапазона | `assert_between(v, lo, hi)` |
| Список отсортирован по возрастанию | `assert_is_sorted(&xs)` |
| Принадлежность | `assert_contains(&xs, &needle)` |
| Ожидание паники | `catch_unwind(\|\| risky())` (из `core.base.panic`) |
| Успех Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Неудача Optional/Result | `assert_none`, `assert_err` |

Третий строковый литерал в `assert_eq` или `assert_ne` задаёт сообщение об ошибке, специфичное для конкретного теста.

### Сравнение float — ошибка, которую нельзя писать никогда {#float-comparison-the-one-bug-to-never-write}

```verum
// Неверно. 0.1 + 0.2 != 0.3 в IEEE 754. Этот тест падает на реальных CPU.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Верно.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Допуск по умолчанию — `1e-9`; ужесточайте или ослабляйте его в каждом тесте исходя
из ожидаемой погрешности операции.

### Пользовательские сообщения — говорите, что пошло не так, а не что упало {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// шум — макрос утверждения и так сообщает, что X != Y
assert_eq(a, b, "values not equal");

// сигнал — теперь понятно, почему это могло произойти
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` против `@property` — дерево решений {#test-vs-property-a-decision-tree}

```
Принимает ли функция типизированные параметры, отображаемые в генераторы PBT
(Bool, Int, уточнённый Int, Float, Text, Maybe, Result, List, Ordering, кортежи)?
├── Да
│   ├── Свойство звучит как «для ВСЕХ входных данных области X выполняется P»? → @property
│   ├── Всего несколько конкретных случаев?                                     → @test_case (параметризация)
│   └── Один подобранный вручную случай?                                         → @test
└── Нет (изменение состояния, IO, async, пользовательский тип не поддерживается PBT)
    └── @test
```

**Примеры:**

```verum
// утверждение обо всех целых числах — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// подобранные вручную граничные случаи — @test_case принимает скалярные литералы (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 заворачивается в Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// изменение состояния, без параметров — обычный @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Тесты свойств — проектирование под минимизацию (shrinking) {#property-tests-designing-for-shrinking}

Раннер сжимает каждый контрпример до минимума. Чтобы получать полезные сжатия,
пишите свойства так, чтобы **меньшие падающие входные данные оставались валидными**:

```verum
// Хорошо — любой Int является допустимым входом, сжимается свободно.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Плохо — свойство срабатывает только для непустых списков; минимизатор не может
// сжать xs до [] из-за раннего возврата, поэтому сбой останавливается на
// случайной длине от ГПСЧ, а не на минимальном падающем входе.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Хорошо — постройте непустой список из отдельного первого элемента и хвоста,
// чтобы любой сгенерированный ввод был валиден, а `tail` свободно сжимался до [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Если сомневаетесь, запустите `verum test --filter your_prop` дважды и посмотрите
на сиды (seeds) в базе регрессий. Если повторные сбои сжимаются к одному и тому же
минимальному значению, ваше свойство сформулировано удачно.

### Выбор `runs` и `seed` {#picking-runs-and-seed}

```verum
// По умолчанию — выполняет `[test].proptest_cases` (256 по умолчанию).
@property fn fast(x: Int) { … }
```

Задайте количество прогонов и детерминированный сид воспроизведения в `verum.toml`
(`[test].proptest_cases` и `[test].property_seed = "0x..."`) или через
переопределения CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Именованные аргументы на уровне отдельного теста, такие как `@property(runs = ...)` или
`@property(seed = ...)`, в настоящее время не разбираются обработчиком аргументов
атрибута и игнорируются во время выполнения.)

## `@test_case` — табличные тесты по правилам {#testcase-table-driven-tests-done-right}

Каждый вызов `@test_case` порождает отдельный тест `name[N]`. Раннер отчитывается
о каждом независимо — сбои указывают на точную строку.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // юникод — считаются символы, а не байты
@test_case("a\u{0301}", 2)      // составной символ: a + комбинирующий акцент
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Вывод:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← строка с составным символом
```

**Антипаттерн: цикл `for` внутри одного теста:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Первый сбой прерывает цикл; вы не узнаете о последующих строках, пока не
исправите первую. С `@test_case` каждая строка выполняется независимо, и вы
видите всю картину сбоев за один проход.

## Игнорирование тестов — оставляйте след {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Запустить все тесты, включая игнорируемые:
```bash
verum test --include-ignored
```

Запустить *только* игнорируемые (например, при разборе нестабильных тестов):
```bash
verum test --ignored
```

Аргумент `reason` — необязательный пояснительный текст; всегда указывайте его,
чтобы пропущенные тесты оставались самодокументируемыми.

## Фильтрация, точное совпадение и клапан `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# поиск по подстроке — быстро и приблизительно
verum test --filter parser

# точное совпадение — когда фильтр слишком широк
verum test --filter "parser::handles_empty_input" --exact

# отрицательный фильтр — исключает то, что слишком жадно попало
# под подстроку. Можно указывать несколько раз.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Логика фильтрации:
1. `--filter` оставляет любое имя, содержащее строку (или совпадающее точно при `--exact`).
2. `--skip <PAT>` удаляет из оставшихся любое имя, содержащее `PAT`.
3. `--ignored` / `--include-ignored` дополнительно уточняют активный набор.

## Выбор уровня — когда какой использовать {#tier-choice-when-to-use-which}

`verum test --interp` (Уровень 0):

| Используйте для | Не используйте для |
|------------|------------------|
| Итераций во внутреннем цикле во время разработки | Интеграционных тестов, запускающих подпроцессы |
| Воспроизведения сбоя `@property` с полной диагностикой | Инструментирования покрытия (`--coverage` нацелен на сборки AOT) |
| Тестов, активно вызывающих примитивы FFI | Финальной проверки перед слиянием |

`verum test --aot` (Уровень 1, по умолчанию):

| Используйте для | Не используйте для |
|------------|------------------|
| Шлюзов CI и валидации автономного SDK | Быстрой локальной обратной связи (разогрев LLVM ощутим) |
| Нативной валидации, эквивалентной релизу | Воспроизведения одного теста при отладке |
| Проверок реальной производительности | Интерактивных правок во внутреннем цикле |

Когда AOT и интерпретатор расходятся, само расхождение — *это баг*. Заведите отчёт об ошибке.

## Параллелизм тестов {#test-parallelism}

В `verum.toml`:

```toml
[test]
parallel     = true        # по умолчанию: true (установите false для последовательного выполнения)
timeout_secs = 60          # по умолчанию: 60; 0 = без таймаута на тест
```

Переопределение числа потоков из CLI, когда `parallel = true` (по умолчанию
`--aot` использует 2 воркера для ограничения параллельного потребления памяти
LLVM, а `--interp` — число ядер CPU хоста):

```bash
verum test --test-threads 4    # ограничить 4 воркерами
verum test --test-threads 1    # сериализовать вопреки [test].parallel
```

Параллельное выполнение включено по умолчанию (`parallel = true`), поэтому тесты
не должны разделять изменяемое глобальное состояние. Если набор зависит от общего
внешнего состояния, установите `parallel = false` в `verum.toml` (или передавайте
`--test-threads 1`) и задокументируйте причину, чтобы при разборе сбоев
конкурентность можно было исключить сразу.

### Асинхронные тесты {#async-tests}

Учтите, что сгенерированная тестовая обёртка `verum test` вызывает каждую
функцию `@test` синхронно (`public fn {runner}() -> Int { {name}(); 0 }`),
поэтому запускайте асинхронную логику явно через синхронную тестовую обёртку или
локальный исполнитель рантайма, а не рассчитывайте на то, что `@test` будет
автоматически опрашивать обычную `async fn`, и проверяйте значения `Result` явно
(`@test`, возвращающий `()`, не может пробрасывать ошибки через `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Нужны фиктивные часы или тестовый контекст? См. **[Книга рецептов → Паттерны
отказоустойчивости](/ru/docs/cookbook/resilience)** для примеров тестов с фиктивными часами.

## Интеграция с CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Для Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### Классический / TAP-совместимый CI (Jenkins, BuildKite и др.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Пользовательские дашборды (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Схема JSON стабильна и следует `verum-pbt-regressions/v1` для базы регрессий
и аналогичной схеме результатов бенчмарков. Сравнивайте прогоны в CI, чтобы
отлавливать деградации до попадания в основную ветку.

## Покрытие {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` инструментирует AOT-тестовые бинарные файлы массивом
пофункционных счётчиков входов и сообщает число инструментированных функций.
Экспорт этих счётчиков во внешние форматы профилей (такие как `.profraw` /
`llvm-cov`) ещё не реализован; точный объём поддержки см. в разделе
**[Инструментарий → Тестирование (Покрытие)](/ru/docs/tooling/testing#coverage)**.

### Что отслеживать {#what-to-track}

При оценке полноты тестирования отдавайте приоритет **покрытию ветвлений (branch coverage)**
перед простым покрытием строк: ветка `match` с одним оператором может быть покрыта
одним входом и при этом скрывать непроверенную ветку. Для проектов, ориентированных
на верификацию, сочетайте тестирование ветвлений с контрактами уточнения и
генераторами `@property`.

## Бенчмаркинг — когда, что и как {#benchmarking-when-what-how}

### Когда писать `@bench` {#when-to-write-a-bench}

- Функция горячая — она видна на флеймграфе `--profile` или занимает
  измеримый процент значимого для вас бенчмарка.
- У функции есть заведомо плохая альтернатива, превосходство над которой нужно
  продемонстрировать (например, «конкатенация строк в 5× медленнее Builder»).
- Вы защищаетесь от деградаций на конкретном горячем пути проверкой базового
  уровня в CI.

### Когда НЕ писать `@bench` {#when-not-to-write-a-bench}

- Функция не является горячей точкой. Усилия на бенчмарк = шум.
- Дисперсия настолько велика, что итоговый ±CI95 шире, чем деградация, которую вы
  хотите обнаружить. Сначала снизьте дисперсию.
- Функция выполняет ввод-вывод или системные вызовы — они заглушат всё, что
  измеряется в теле функции. Используйте микробенчмарки для чистых вычислений.

### Соглашения {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // амортизация накладных расходов на итерацию

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Подбирайте `ITERS` так, чтобы один вызов `@bench` занимал ~1–10 мс. Слишком короткий
замер потонет в шуме таймера; слишком длинный не даст быстро крутить цикл правка-замер.

Для бенчмарков в режиме интерпретатора (`--interp`) раннер отключает ограничение в
100M инструкций VBC — см. **[Инструментарий → Тестирование свойств](/ru/docs/tooling/property-testing#gotchas)**.

### Базовые уровни (baselines) {#baselines}

```bash
# Зафиксируйте базовый уровень, с которым сможет сравнивать каждый
verum bench --aot --save-baseline main

# После ваших изменений сравните с сохранённым базовым уровнем (человекочитаемый diff;
# учтите, что `--format json` подавляет вывод сравнения с базовым уровнем, а `BenchResult`
# не содержит поля `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Критерий значимости: деградация фиксируется только тогда, когда (a) медиана
сдвинулась больше порога шума И (b) 95%-е доверительные интервалы текущего
и базового замеров не пересекаются. Оба условия должны выполняться одновременно.

## Рабочий процесс с базой регрессий {#regression-db-workflow}

Коммитьте `target/test/pbt-regressions.json` (это компактный стабильный JSON).
Прогон CI на свежем клоне сначала перезапускает каждый исторический падавший сид
и **лишь затем** генерирует новые — ваш набор тестов *помнит* о прошлых ошибках.

Когда сид из базы регрессий проходит (потому что баг исправлен), запись
автоматически удаляется. Исправление бага = на одну строку меньше в базе,
без ручного обслуживания.

Если база разрослась после рефакторинга:
```bash
rm target/test/pbt-regressions.json   # сбросить; заново наполнится при следующем сбое
```

## Моки и фейки {#mocks-and-fakes}

Система контекстов Verum напрямую отвечает за внедрение зависимостей. Определите
фейковую реализацию контекста и привяжите её на время теста с помощью `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// рабочий код
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// тест
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Блок с областью видимости `provide Database = fake { ... }` привязывает фейковый
контекст на время своего тела и восстанавливает внешний провайдер при выходе.
Используйте этот паттерн для детерминированных тестов, задействующих
`using [Logger]`, `using [Clock]`, `using [Random]` и аналогичные контексты.

## Частые антипаттерны {#common-anti-patterns}

### Тест = рабочий код, посыпанный `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// ПЛОХО — связность: такое пошаговое переписывание рабочего кода не поймает
// ровно тот же класс багов, что есть в продакшене.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Тест должен быть *независимым* от рабочего кода. Проверяйте относительно
**модели** — медленной, но очевидной эталонной реализации, посчитанного вручную
ожидаемого результата или математического инварианта. Если вы обнаруживаете, что
реализуете внутри теста рабочую логику, вы не тестируете.

### Ожидания через `sleep` в тестах {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` — это скрытое состояние гонки, привязанное к текущей загрузке вашей машины.
Доводите систему до известного состояния (примитивом синхронизации, циклом опроса
с таймаутом, фиктивными часами) и проверяйте это состояние.

### Отключение нестабильного теста удалением {#disabling-a-flaky-test-by-deletion}

Тест — это ранняя сигнализация. Не убивайте его. `@ignore("requires external
platform fixture")` сохраняет падение видимым в `--list` и в прогонах
`--include-ignored`, не ломая CI. А затем *исправьте баг.*

### Сокрытие логики во вспомогательной функции теста {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 строк настройки */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Вспомогательные функции допустимы; вспомогательные функции, прячущие логику ветвления
от тела теста, — нет. Если у `make_request` есть собственное дерево решений, тесты
выше тестируют вспомогательную функцию, а не вашу систему.

## Советы по производительности самого набора тестов {#performance-tips-for-the-test-suite-itself}

- **Компилируйте каждый файл тестов один раз.** Раннер делает это автоматически;
  не импортируйте через `mount` огромные транзитивные деревья ради одного хелпера.
- **Утверждения только для `--release`** принадлежат `@cfg(debug_assertions)`,
  а не тестам. Держите тесты быстрыми в dev-режиме.
- **Большие фикстуры** живут в `tests/fixtures/` и загружаются через
  `fs.read_to_string`. Не вставляйте JSON-литерал на 10K строк прямо в файл теста —
  парсер будет платить за него при каждой перекомпиляции.
- **Группируйте связанные тесты**, чтобы в файле было немного импортов.
  20 тестов, разделяющих один подключённый модуль, компилируются быстрее, чем 20 файлов,
  каждый из которых подключает свою копию.
- **Подбирайте подходящее значение `[test].proptest_cases`.** Значение 256 по умолчанию
  быстро работает в цикле разработки; для ночного CI увеличивайте его через
  `-Z test.proptest_cases=10000`.

## См. также {#see-also}

- **[Инструментарий → Тестирование](/ru/docs/tooling/testing)** — справочник по флагам.
- **[Инструментарий → Тестирование свойств](/ru/docs/tooling/property-testing)** — глубокое погружение в PBT.
- **[Справочник → Команды CLI](/ru/docs/reference/cli-commands#verum-test)** — все флаги.
- **[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry#testing)** — все атрибуты.
- **[Справочник → verum.toml](/ru/docs/reference/verum-toml)** — схема `[test]`.
- **[Миграция с Rust → тестирование](/ru/docs/migrating/from-rust#testing)** — шпаргалка `cargo test` ↔ `verum test`.
