---
sidebar_position: 5
title: Поэтапное цитирование
description: 'Многоуровневое поэтапное метапрограммирование на N уровнях в Verum — meta(N), quote(M), межэтапный lift, $(stage N){ ... } и экранирование $$.'
locale: "ru"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/ru/docs/language/meta/staging"
---

# Поэтапное цитирование {#multi-stage-quoting}

В одноэтапном метапрограммировании `meta fn` выполняется на **этапе 1** и
порождает код для **этапа 0** (времени выполнения). Verum обобщает это до
**N-этапного цитирования**: функция этапа 2 порождает метафункции этапа 1,
функция этапа 3 порождает функции этапа 2 и так далее.

## Быстрый старт {#quick-start}

Разделите поэтапное вычисление времени компиляции (`@const fn`, вычисляемые в
константы `const`) и выполнение этапа 0 во время выполнения в `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Этапы и арифметика этапов {#stages-and-stage-arithmetic}

| Этап | Синтаксис | Что порождает |
|:----:|-----------|---------------|
| 0 | `fn` (время выполнения) | Выполняется во время выполнения |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` или `quote(0) { ... }` → код этапа 0 |
| 2 | `meta(2) fn` | `quote { ... }` или `quote(1) { ... }` → код `meta fn` этапа 1 |
| 3 | `meta(3) fn` | `quote { ... }` или `quote(2) { ... }` → код `meta(2) fn` этапа 2 |

Фундаментальный инвариант согласованности этапов (`grammar/verum.ebnf`
`meta_modifier` и `quote_expr`, обеспечиваемый кодом ошибки **`M405`**):

> Внутри функции на этапе `N` голое `quote { ... }` нацелено на этап `N - 1`.
> Явное `quote(M) { ... }` **должно удовлетворять условию `M < N`**.

Запись `quote(2) { ... }` непосредственно внутри `meta(2) fn` является ошибкой
этапа (`M405: Quote stage 2 >= current stage 2`); функция этапа 2 цитирует код
**этапа 1** с помощью `quote(1) { ... }` (или голого `quote { ... }`), а внутри
этой сгенерированной `meta fn` этапа 1 конструкция `quote(0) { ... }` (или голое
`quote { ... }`) цитирует код **этапа 0**.

## Когда многоэтапность оправдана {#when-multi-stage-is-worth-it}

Большинству кода времени компиляции нужен только этап 1. Обращайтесь к `meta(2)`,
когда у вас подлинная двухуровневая задача генерации:

- **Библиотеки, порождающие макросы** — библиотека генерирует
  специализированные derive-макросы или кодеки этапа 1, настроенные под
  предоставленную пользователем схему или протокол.
- **Поэтапная специализация** — этап 2 порождает генератор этапа 1,
  специализированный под фиксированные размерности или размещения в памяти,
  который этап 1 затем раскрывает в ядра времени выполнения.
- **Генераторы тактик** — этап 2 создаёт переиспользуемые тактики доказательств
  этапа 1.

## Объявление функции этапа 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Этап 2 генерирует код этапа 1 с помощью quote(1) (или голого quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Этап 1 генерирует код времени выполнения этапа 0 с помощью quote(0) (или голого quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Читая снаружи внутрь:

1. `meta(2) fn generator_for<T>` выполняется на этапе 2.
2. `quote(1) { ... }` понижает этап с 2 до 1, порождая токены `meta fn inner()`
   этапа 1.
3. Внутри `inner()` конструкция `quote(0) { ... }` понижает этап с 1 до 0,
   порождая функцию времени выполнения.

## Межэтапные ссылки {#cross-stage-references}

Связывание, созданное на этапе `N`, **невидимо неявно** внутри цитируемого
блока, нацеленного на этап `N - 1` или ниже; границу этапа необходимо пересекать
явно. Эту задачу решают три механизма:

### `lift(expr)` — подъём значения в токены {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` вычисляет `expr` на текущем этапе и встраивает его значение в
цитируемый вывод как литерал токена (синтаксический сахар для
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // связывание этапа 1
    quote(0) {
        let y: Int = lift(x);    // запекается как литерал 42 в коде этапа 0
    }
}
```

### `$(stage N){ expr }` — явный выход на этап {#stage-n-expr-explicit-stage-escape}

Вычисляет `expr` на этапе `N` и подставляет результат в охватывающую цитату:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Глубина многоэтапного сплайсинга (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Количество начальных символов `$` выбирает, на сколько уровней цитирования вверх
обращается сплайсинг:

- `$var` — сплайсинг из порождающего блока охватывающей цитаты (этап `N - 1`
  внутри генератора этапа `N`, либо этап 1 внутри цитаты этапа 0).
- `$$var` — сплайсинг на один уровень цитирования выше (с этапа 2 в цитату
  этапа 0, вложенную в цитату этапа 1).
- `$$$var` — сплайсинг на два уровня выше (с этапа 3 на этап 0).

То же правило действует для сплайсов выражений (`${expr}`, `$${expr}`) и
повторений (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // подставлено дословно с этапа 2 на этап 0
            }
        }
    }
}
```

Запись `$body` во внутреннем `quote(0)` искала бы связывание этапа 1 с именем
`body` вместо параметра этапа 2.

## Ошибки несоответствия этапов {#stage-mismatch-errors}

Компилятор отслеживает этап каждой функции, цитаты и связывания, выдавая при
нарушениях структурированные ошибки серии `M` и предупреждения линта `W10xx`:

| Код | Причина | Исправление |
|-----|---------|-------------|
| `M006` | Недопустимый уровень этапа в `meta(N)` или `quote(M)` | Используйте допустимый неотрицательный целочисленный уровень этапа |
| `M007` | Нарушение согласованности этапов | Упорядочивайте межэтапные вызовы от более высокого этапа к более низкому |
| `M405` | `QuoteStageError`: в `quote(target)` указано `target >= current` | Обеспечьте `target < current` (например, `quote(1)` внутри `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: значение не может быть поднято в токены | Извлеките поднимаемое представление (примитив, `Text`, `TokenStream`, `List`) перед вызовом `lift(...)` |
| `W1000` / `W1001` / `W1002` | Линт этапов: несоответствие этапа цитаты, неиспользуемый этап или понижение этапа | Приведите аннотации этапов в соответствие с фактической вложенностью цитат |

## Ограничения `lift` {#lift-limits}

Подниматься могут значения, имеющие каноническое представление токенами во
время компиляции (примитивы, такие как `Int`, `Float`, `Bool`, `Char`, `Text`,
`TokenStream`, `Token` и `List` из поднимаемых значений). Значения без
исходного представления поднять нельзя, что приводит к ошибке **`M406`**:

- Указатели на функции или замыкания.
- Ссылки (`&T`, `&checked T`, `&unsafe T`).
- Непрозрачные дескрипторы времени выполнения (сокеты, файловые дескрипторы,
  мьютексы).

Извлекайте сериализуемые метаданные (имена, счётчики, примитивные константы)
до вызова `lift(...)`.

## Этапы и гигиена {#staging-and-hygiene}

Каждый этап поддерживает собственное множество областей видимости гигиены.
Используйте `Hygiene.stage_unique_ident(base)` (или
`StageInfo.stage_unique_ident(base)`) при генерации идентификаторов, которые
должны оставаться различными между вложенными этапами:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // отдельное связывание, сгенерированное на этапе 2
                let $inner_name = 2;   // отдельное связывание, сгенерированное на этапе 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Отладка многоэтапного кода {#debugging-multi-stage-code}

1. **Контекст `StageInfo` (`core.meta.contexts.StageInfo`)** — запрашивайте
   состояние этапа непосредственно внутри `meta fn` и выводите его через
   `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Поэтапные лимиты: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Диагностика несоответствия этапов** — сообщает проблемный диапазон вместе
   с текущим этапом, целевым этапом и подсказкой по исправлению в тексте
   диагностики.

## Практический пример — поэтапная специализация ядра {#practical-example-staged-kernel-specialisation}

Генератор этапа 2 принимает размерности тензора времени компиляции и порождает
метафункцию этапа 1, настроенную под эту форму, которая в свою очередь
порождает функцию времени выполнения этапа 0 с запечённым вычисленным размером
тайла:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## См. также {#see-also}

- **[Модель компиляции](./compilation-model)** — многопроходный конвейер и
  гарантии песочницы.
- **[Квазицитирование и гигиена](./quote-and-hygiene)** — одноэтапное
  цитирование и гигиена множеств областей видимости.
- **[API потоков токенов](./token-api)** — `TokenStream`, `Token`, `MetaSpan` и
  `StageInfo`.
- **[Диагностика](./error-codes)** — `M006`, `M007`, `M405`, `M406` и
  `W1000`–`W1002`.
