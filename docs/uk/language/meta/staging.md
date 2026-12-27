---
sidebar_position: 5
title: Багатоетапне цитування
description: N-рівневе стадійоване метапрограмування у Verum — meta(N), quote(M), міжетапний lift, $(stage N){ ... } та екранування $$.
locale: "uk"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/uk/docs/language/meta/staging"
---

# Багатоетапне цитування {#multi-stage-quoting}

В одноетапному метапрограмуванні `meta fn` виконується на **етапі 1** і породжує
код для **етапу 0** (часу виконання). Verum узагальнює це до **N-етапного цитування**:
функція етапу 2 генерує метафункції етапу 1, функція етапу 3
генерує функції етапу 2 тощо.

## Швидкий старт {#quick-start}

Відокремте стадіювання часу компіляції (`@const fn`, що обчислюється в
константи `const`) від виконання етапу 0 у `fn main()`:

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

## Етапи та арифметика етапів {#stages-and-stage-arithmetic}

| Етап | Синтаксис | Генерує |
|:----:|-----------|---------|
| 0 | `fn` (час виконання) | Виконується під час виконання |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` або `quote(0) { ... }` → код етапу 0 |
| 2 | `meta(2) fn` | `quote { ... }` або `quote(1) { ... }` → код `meta fn` етапу 1 |
| 3 | `meta(3) fn` | `quote { ... }` або `quote(2) { ... }` → код `meta(2) fn` етапу 2 |

Фундаментальний інваріант узгодженості етапів (`grammar/verum.ebnf` `meta_modifier`
та `quote_expr`, що забезпечується кодом помилки **`M405`**):

> Усередині функції на етапі `N` голий `quote { ... }` націлений на етап `N - 1`.
> Явний `quote(M) { ... }` **повинен задовольняти `M < N`**.

Запис `quote(2) { ... }` безпосередньо всередині `meta(2) fn` є помилкою етапу
(`M405: Quote stage 2 >= current stage 2`); функція етапу 2 цитує
код **етапу 1** через `quote(1) { ... }` (або голий `quote { ... }`), а всередині
цієї згенерованої `meta fn` етапу 1 `quote(0) { ... }` (або голий `quote { ... }`)
цитує код **етапу 0**.

## Коли багатоетапність виправдана {#when-multi-stage-is-worth-it}

Більшості коду часу компіляції достатньо лише етапу 1. Звертайтеся до `meta(2)`, коли маєте
справжню дворівневу задачу генерації:

- **Бібліотеки, що генерують макроси** — бібліотека генерує спеціалізовані виведення
  або кодеки етапу 1, пристосовані до заданої користувачем схеми чи протоколу.
- **Стадійована спеціалізація** — етап 2 видає генератор етапу 1, спеціалізований під
  фіксовані розмірності або компонування, який етап 1 потім розгортає в ядра часу виконання.
- **Генератори тактик** — етап 2 породжує багаторазові тактики доведень етапу 1.

## Оголошення функції етапу 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Етап 2 генерує код етапу 1 через quote(1) (або голий quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Етап 1 генерує код часу виконання етапу 0 через quote(0) (або голий quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Читаючи ззовні всередину:

1. `meta(2) fn generator_for<T>` виконується на етапі 2.
2. `quote(1) { ... }` знижує етап із 2 до 1, створюючи токени для
   `meta fn inner()` етапу 1.
3. Усередині `inner()` вираз `quote(0) { ... }` знижує етап із 1 до 0, створюючи
   функцію часу виконання.

## Міжетапні посилання {#cross-stage-references}

Зв’язування, створене на етапі `N`, **не є неявно видимим** усередині цитованого
блоку, націленого на етап `N - 1` або нижче; межу етапів потрібно перетинати
явно. Для цього слугують три механізми:

### `lift(expr)` — підняття значення у токени {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` обчислює `expr` на поточному етапі та вбудовує його значення як
токен-літерал у цитований вивід (синтаксичний цукор для
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // зв’язування етапу 1
    quote(0) {
        let y: Int = lift(x);    // запечено як літерал 42 у коді етапу 0
    }
}
```

### `$(stage N){ expr }` — явний перехід між етапами {#stage-n-expr-explicit-stage-escape}

Обчислює `expr` на етапі `N` і підставляє результат у охоплювальне цитування:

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

### Глибина багатоетапної підстановки (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Кількість початкових символів `$` визначає, на скільки рівнів цитування вгору
звертається підстановка:

- `$var` — підстановка від виробника безпосередньо охоплювального цитування (етап `N - 1` усередині
  генератора етапу `N`, або етап 1 усередині цитування етапу 0).
- `$$var` — підстановка на один рівень цитування далі назовні (з етапу 2 у цитування етапу 0,
  вкладене в цитування етапу 1).
- `$$$var` — підстановка на два рівні далі назовні (з етапу 3 в етап 0).

Це саме правило застосовується до підстановок виразів (`${expr}`, `$${expr}`) та
повторень (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // підставлено дослівно з етапу 2 в етап 0
            }
        }
    }
}
```

Запис `$body` у внутрішньому `quote(0)` шукав би зв’язування етапу 1 із назвою
`body` замість параметра етапу 2.

## Помилки невідповідності етапів {#stage-mismatch-errors}

Компілятор відстежує етап кожної функції, цитування та зв’язування, видаючи
структуровані помилки серії `M` та попередження лінтера `W10xx` у разі порушень:

| Код | Причина | Виправлення |
|-----|---------|-------------|
| `M006` | Неприпустимий рівень етапу в `meta(N)` або `quote(M)` | Використовуйте коректний невід’ємний цілочисельний рівень етапу |
| `M007` | Порушення узгодженості етапів | Зберігайте порядок міжетапних викликів від вищого етапу до нижчого |
| `M405` | `QuoteStageError`: у `quote(target)` маємо `target >= current` | Забезпечте `target < current` (наприклад, `quote(1)` усередині `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: значення не можна підняти у токени | Вилучіть підіймане подання (примітив, `Text`, `TokenStream`, `List`) перед викликом `lift(...)` |
| `W1000` / `W1001` / `W1002` | Попередження етапів: невідповідність етапу цитування, невикористаний етап або пониження етапу | Узгодьте анотації етапів із фактичною вкладеністю цитувань |

## Обмеження `lift` {#lift-limits}

Значення, що мають канонічне подання у вигляді токенів часу компіляції, можна піднімати
(примітиви, як-от `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`,
`Token`, а також `List` підійманих значень). Значення без вихідного
подання неможливо підняти, і вони спричиняють помилку **`M406`**:

- Вказівники на функції або замикання.
- Посилання (`&T`, `&checked T`, `&unsafe T`).
- Непрозорі дескриптори часу виконання (сокети, файлові дескриптори, м’ютекси).

Вилучайте серіалізовані метадані (імена, лічильники, примітивні константи) перед
викликом `lift(...)`.

## Стадіювання та гігієна {#staging-and-hygiene}

Кожен етап підтримує власну множину областей видимості гігієни. Використовуйте
`Hygiene.stage_unique_ident(base)` (або `StageInfo.stage_unique_ident(base)`),
коли генеруєте ідентифікатори, які мають залишатися різними між вкладеними етапами:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // окреме зв’язування, згенероване на етапі 2
                let $inner_name = 2;   // окреме зв’язування, згенероване на етапі 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Налагодження багатоетапного коду {#debugging-multi-stage-code}

1. **Контекст `StageInfo` (`core.meta.contexts.StageInfo`)** — запитуйте стан етапу
   безпосередньо всередині `meta fn` та журналюйте його через `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Ліміти на етап: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Діагностика невідповідності етапів** — повідомляє проблемний проміжок (span) разом із
   поточним етапом, цільовим етапом і підказкою щодо виправлення в діагностичному
   повідомленні.

## Практичний приклад — стадійована спеціалізація ядра {#practical-example-staged-kernel-specialisation}

Генератор етапу 2 приймає розмірності тензора часу компіляції та видає метафункцію
етапу 1, налаштовану під цю форму, яка своєю чергою видає функцію часу виконання
етапу 0 з обчисленим розміром тайлу, запеченим у коді:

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

## Див. також {#see-also}

- **[Модель компіляції](./compilation-model)** — багатопрохідний конвеєр і
  гарантії пісочниці.
- **[Quote і гігієна](./quote-and-hygiene)** — одноетапне цитування та
  гігієна множин областей видимості.
- **[API потоку токенів](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  та `StageInfo`.
- **[Діагностика](./error-codes)** — `M006`, `M007`, `M405`, `M406` та
  `W1000`–`W1002`.
