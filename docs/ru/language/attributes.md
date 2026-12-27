---
sidebar_position: 18
title: Атрибуты
description: "Аннотации времени компиляции @name в Verum: автоматические реализации, размещение в памяти, верификация, FFI, оптимизация, тесты и условная компиляция."
locale: "ru"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/ru/docs/language/attributes"
---

# Атрибуты {#attributes}

Атрибуты (записываемые как `@name` или `@name(args)`) — это аннотации времени
компиляции, прикрепляемые к объявлению, блоку, полю, варианту, ветке `match` или
циклу, которые следуют непосредственно за ними. Они управляют автоматическим
выводом протоколов, размещением в памяти, стратегией верификации, связыванием
FFI, подсказками оптимизации, тестированием и условной компиляцией.

Эта страница представляет собой руководство по использованию. Полную таблицу
по каждому атрибуту и кодам валидации см. в
**[реестре атрибутов](/ru/docs/reference/attribute-registry)**.

## Быстрый старт {#quick-start}

Объедините `@derive(Clone, PartialEq, Eq)`, `@repr(C)` и `@inline(always)` для
типа и вспомогательной функции в одном исполняемом файле:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Синтаксис {#syntax}

```verum
@derive(Clone, PartialEq)                  // для типа
@verify(thorough)                          // для функции
@cfg(feature = "gpu")                      // для любого элемента или блока
@test                                      // помечает модульный тест
public fn api_entry() { ... }
```

Формы записи:

- `@name` — атрибут без аргументов.
- `@name(arg1, arg2)` — позиционные аргументы.
- `@name(key = value)` или `@name(key: value)` — именованные аргументы (в новом
  коде предпочтительно `=`; грамматика допускает и `=`, и `:`).

Атрибуты всегда прикрепляются к **следующему за ними** элементу. Атрибуты
уровня модуля (такие как `@profile(systems)`, `@no_implicit_prelude` или
`@cfg(...)`) размещаются непосредственно над заголовком `module`. Verum
единообразно использует префикс `@` и не имеет синтаксиса атрибутов в
квадратных скобках.

## Основные семейства атрибутов {#common-attribute-families}

### Автоматические реализации — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

На обычном пути компиляции исходного кода компилятор раскрывает:

- `Clone` (с опциональным `@clone(copy)` для полей `Copy`), `PartialEq`, `Eq`
  и `Hash` для номинальных записей и сумм типов.
- `Ord` и `Default` для непустых записей проекта (`PartialOrd` предоставляется
  автоматически через общую реализацию для `Ord` в стандартной библиотеке).

Запрос неподдерживаемого протокола в `@derive(...)` вызывает предупреждение
`W0507`; реализуйте такой протокол явно с помощью `implement Proto for T { ... }`.
См. **[Автоматические реализации протоколов](/ru/docs/language/meta/derives)**.

### Размещение в памяти — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C-совместимое размещение
@repr(transparent) type Wrapper is (Int);                   // размещение, идентичное внутреннему типу
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // принудительное выравнивание по 16 байтам
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // удаление выравнивающих заполнителей между полями

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` допустим **только для типов** (никогда для функций). `@bitfield` нельзя
сочетать с `@repr` или `@packed`.

### Верификация — `@verify` {#verification-verify}

```verum
@verify(runtime)           // только проверки во время выполнения
@verify(static)            // статические проверки уровня типов и CBGR
@verify(formal)            // полная SMT-верификация (рекомендуемое значение по умолчанию для продакшена)
@verify(fast)              // короткий таймаут; может сдаваться на сложных целях
@verify(proof)             // тактическое доказательство пользователя, перепроверяемое ядром
@verify(thorough)          // портфельная гонка солверов с увеличенным таймаутом + проверки завершения
@verify(reliable)          // thorough + единогласное согласие двух солверов
@verify(certified)         // reliable + экспортируемый сертификат доказательства, перепроверяемый ядром
@verify(synthesize)        // синтезировать терм из спецификации
@verify(complexity_typed)  // полиномиальная по времени верификация в ограниченной арифметике
@verify(coherent_static)   // статические проверки операционной когерентности
@verify(coherent_runtime)  // coherent_static + генерация монитора времени выполнения
@verify(coherent)          // полная двунаправленная статическая + динамическая верификация когерентности
```

Стратегия задаёт, **какого рода гарантия** вам нужна; подсистема солвера
выбирает, **какой бэкенд** закрывает обязательство через маршрутизатор
возможностей.

**Семантика стратегий:**

| Стратегия | SMT? | Множитель таймаута | Перекрёстная проверка | Экспорт серт. | Когда использовать |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | н/д | — | — | разработка / отладка, допустимы накладные расходы в рантайме |
| `static` | — | н/д | — | — | только структурные проверки / проверки CBGR |
| `formal` | ✓ | 1× | — | — | по умолчанию для обязательств типов-уточнений |
| `proof` | ✓ / тактика | 1× | перепроверка ядром | — | тактические доказательства, предоставленные пользователем |
| `fast` | ✓ | 0.3× | — | — | IDE / проверка при вводе, допустимо неполное покрытие |
| `thorough` | ✓ | 2× | портфель (portfolio) | — | релизные сборки, обязательные инварианты и завершение |
| `reliable` | ✓ | 2× | согласие двух солверов | — | высоконадёжный код, требующий согласия солверов |
| `certified` | ✓ | 3× | портфель + реплей ядром | ✓ | поставка экспортируемых сертификатов доказательств |
| `synthesize` | ✓ | 5× | — | — | синтез тел функций из спецификаций |
| `complexity_typed` | ✓ | ограниченный | — | — | полиномиальные по времени фрагменты в ограниченной арифметике |
| `coherent_static` | ✓ | 1× | — | — | проверки операционной когерентности на этапе компиляции |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` плюс генерация монитора времени выполнения |
| `coherent` | ✓ | 2× | двунаправленная | — | полная статическая + динамическая валидация когерентности |

Параметры солвера (таймауты, ограничения памяти, стратегия кванторов,
кэширование) настраиваются в `verum.toml` в секции `[verify.solver]` — см.
**[Верификация → настройка солвера](/ru/docs/verification/solver-tuning)** и
**[Верификация → маршрутизация SMT](/ru/docs/verification/smt-routing)**.

**Приоритет** (от высшего к низшему):

1. Флаг CLI (`verum verify --mode thorough` или `-m thorough`).
2. `[verify.profiles.<name>]`, если задан `--verify-profile <name>`.
3. Атрибут `@verify(<strategy>)` на самом элементе.
4. Верхнеуровневый `[verify].default_strategy`.
5. Встроенное значение по умолчанию (`formal`).

:::note{title="Переопределения манифеста по модулям"}
Секция `[verify.modules."<path>"]` принимается парсером манифеста `verum.toml` как
зарезервированная на будущее, но диспетчеризация по модулям пока не подключена
к конвейеру верификации. Для действующих переопределений используйте атрибуты
`@verify(...)` на уровне элементов или именованные профили `[verify.profiles.<name>]`
с флагом `--verify-profile`.
:::

`@verify` нельзя повторять (`W0403` при двойном указании на одном элементе).
Цепочку резервных стратегий задавайте в одном атрибуте
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... тело формального доказательства ...
}
```

Резервная верификация уровня проекта настраивается в `verum.toml` через
`[verify].default_strategy` (для конвейера верификации) и
`[profile.<name>].verification` (для профилей сборки):

```toml
[verify]
default_strategy = "formal"       # любая из 13 стратегий грамматики

[profile.release]
verification = "certified"        # любая стратегия или "none" (в нижнем регистре, без подчёркиваний)
```

| Параметр | По умолчанию | Допустимые значения |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Любая из 13 стратегий грамматики (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` или любой уровень верификации в нижнем регистре (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Детерминизм — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // предупреждение при вызове недетерминированной функции (по умолчанию)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // ошибка при вызове недетерминированной функции
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` — это **несущий контракт детерминизма вычислений с плавающей
точкой**, фиксирующий побитово воспроизводимую семантику floating-point:

1. **Режим округления** — округление к ближайшему чётному; внутри тела нельзя
   открывать область `with_rounding(...)`.
2. **Без сжатия FMA** — кодогенерация выдаёт отдельные инструкции `mul` + `add`
   даже на оборудовании с аппаратным FMA.
3. **Ограничение математической библиотеки** — вызовы трансцендентных функций
   ограничены каноническим подмножеством
   [`core.math.ieee754_deterministic`](/ru/docs/stdlib/math). Вызовы функций
   платформенной `libm` помечаются диагностикой.

Это свойство распространяется по вызовам: обращение к функции без
детерминированной плавающей точки вызывает предупреждение под `@deterministic_fp`
и жёсткую ошибку под `@deterministic_fp(strict)`.

#### Почему это отделено от `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (и его псевдоним `@pure`) объявляет вычислительное свойство времени
компиляции `Pure` (отсутствие побочных эффектов, нулевая стоимость в рантайме).
Детерминизм FP — это независимая ось: функция может быть чистой, но зависеть
от оборудования (использовать FMA или платформенную `libm`), или нечистой, но
FP-детерминированной (вести логирование, ограничивая операции с плавающей точкой
детерминированным подмножеством).

| Сценарий | Рекомендация |
|---|---|
| Вычисление хэша блока / корня состояния в консенсусе | `@deterministic_fp(strict)` |
| Шаг CPTP / Линдблада над матрицами плотности холонов | `@deterministic_fp(strict)` |
| Генерация полиномов трассы STARK / Halo2 | `@deterministic_fp(strict)` |
| Численное ядро для воспроизводимых сборок | `@deterministic_fp(strict)` |
| Рендеринг UI и горячие циклы симуляций, критичные к скорости | не аннотировать (разрешены FMA и нативная математика) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Оптимизация — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` допускает формы `@vectorize`, `@vectorize(force)` или
  `@vectorize(width: N)` для циклов и функций.
- `@unroll(N)` и `@unroll(full)` применяются к **циклам** (`@no_unroll` отключает
  разворачивание).
- Конфликтующие пары (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) вызывают
  `W0402`.

### Тестирование — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Условная компиляция — `@cfg` {#conditional-compilation-cfg}

Все условия, сложенные на одном объявлении, должны выполняться одновременно.
Условие на варианте суммы типов определяет, существует ли этот вариант. Условие
на именованном поле полезной нагрузки управляет полями, доступными конструкторам
и шаблонам.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

На macOS у `Data` есть одно поле, а вариант `Darwin` доступен. На Windows у
`Data` также есть поле `extra`, а вариант `ArmWindows` доступен на AArch64.

`@cfg` не ограничивается объявлениями. Он также управляет **блоком
инструкций**, **методом внутри блока `implement`** и может читаться как
**значение типа `Bool`**:

```verum
fn tune() {
    // Блок инструкций: исключённые блоки не компилируются И не проходят
    // проверку типов, поэтому могут ссылаться на платформо-зависимые имена.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Позиция значения: истинностное значение самого предиката.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Условный блок является **инструкцией** и не возвращает значения, поэтому цепочка
блоков `@cfg` не может быть хвостовым выражением функции:

```verum
// НЕВЕРНО — тело состоит из двух инструкций, поэтому `pick` возвращает Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Используйте явные инструкции `return` (с резервным хвостовым выражением для
неперечисленных платформ) или вынесите предикат в выражение `if`, если ветки
являются значениями:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Внутри блоков `implement` ограничивайте платформенные определения методов
напрямую:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Исключённое тело отбрасывается до проверки типов, поэтому оно может использовать
импорты и интринсики, специфичные для своей целевой платформы. Любой импорт,
нужный только для условного блока, должен нести соответствующий `@cfg(...)`.

### Вспомогательные атрибуты сериализации {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Валидация {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Документация {#documentation}

Комментарии `///` разворачиваются в `@doc("...")`. Указывайте `@doc("...")` явно
при программной генерации документации.

### Извлечение программ {#program-extraction}

```verum
// Извлечь конструктивное доказательство в виде исполняемого кода (цель Verum по умолчанию).
@extract
public fn double(n: Int) -> Int { n + n }

// Извлечь в Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Связать верифицированную спецификацию с рантайм-интринсиком без потери
// сигнатуры, проверенной доказательством.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

См. **[Верификация → Извлечение программ](/ru/docs/verification/program-extraction)**
и **[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry#program-extraction)**.

## Цели атрибутов {#attribute-targets}

Каждый зарегистрированный атрибут определяет, какие узлы AST он может
аннотировать (функции, типы, поля, варианты, блоки `implement`, протоколы,
модули, циклы, инструкции, выражения, параметры или статические переменные).

Компилятор напрямую контролирует правила применимости к целям:

- Применение `@repr(...)` к функции **безусловно отклоняется** в
  `verum check`, `verum verify` и `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Прочие несоответствия цели вызывают `W0401` (`@name is not valid on <target>`),
  неизвестные имена атрибутов — `W0400` (или `W0402` в строгом режиме
  валидации), конфликты — `W0402`, а дублирование неповторяемых атрибутов —
  `W0403`.

Допустимые цели каждого атрибута см. в
**[реестре атрибутов](/ru/docs/reference/attribute-registry)**.

## Пользовательские атрибуты {#custom-attributes}

Обработчики времени компиляции пишутся как объявления `meta fn` с
использованием стандартных метаконтекстов (`AstAccess`, `TypeInfo`,
`CompileDiag`, `Hygiene`) и регистрируются с помощью `@derive_macro("Name")`,
`@tagged_literal("tag")` или `@interpolation_handler("name")`. Консультативные
атрибуты также можно инспектировать напрямую через
`core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Валидировать `content` во время компиляции и породить токены через `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Полную модель регистрации и раскрытия см. в разделах
**[Метапрограммирование](/ru/docs/language/meta/overview)** и
**[Четыре вида макросов](/ru/docs/language/meta/macro-kinds)**.

## Наслоение атрибутов {#stacking}

Несколько атрибутов складываются сверху вниз над объявлением:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Компилятор проверяет каждый атрибут в стеке на соответствие целевому элементу,
а также отслеживает конфликты и недопустимые повторы.
