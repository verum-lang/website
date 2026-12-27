---
sidebar_position: 18
title: Атрибути
description: "Анотації часу компіляції @name у Verum: виведення реалізацій, розмітка пам'яті, верифікація, FFI, оптимізація, тестування й умовна компіляція."
locale: "uk"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/uk/docs/language/attributes"
---

# Атрибути {#attributes}

Атрибути (записуються як `@name` або `@name(args)`) — це анотації часу
компіляції, прикріплені до оголошення, блоку, поля, варіанта, гілки `match`
або циклу, що йдуть безпосередньо за ними. Вони керують виведенням протоколів,
розміткою пам'яті, стратегією верифікації, зв'язуванням FFI, підказками
оптимізації, тестуванням та умовною компіляцією.

Ця сторінка є посібником із використання. Повну таблицю за кожним атрибутом
і коди валідації див. у
**[Реєстрі атрибутів](/uk/docs/reference/attribute-registry)**.

## Швидкий старт {#quick-start}

Поєднайте `@derive(Clone, PartialEq, Eq)`, `@repr(C)` та `@inline(always)` для
типу і допоміжної функції в одному виконуваному файлі:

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
@derive(Clone, PartialEq)                  // для типу
@verify(thorough)                          // для функції
@cfg(feature = "gpu")                      // для будь-якого елемента або блоку
@test                                      // позначає модульний тест
public fn api_entry() { ... }
```

Форми:

- `@name` — атрибут без аргументів.
- `@name(arg1, arg2)` — позиційні аргументи.
- `@name(key = value)` або `@name(key: value)` — іменовані аргументи (у новому
  коді перевага надається `=`; граматика приймає як `=`, так і `:`).

Атрибути завжди прикріплюються до **наступного** елемента. Атрибути рівня
модуля (такі як `@profile(systems)`, `@no_implicit_prelude` або `@cfg(...)`)
розміщуються безпосередньо над заголовком `module`. Verum послідовно використовує
префікс `@` і не має синтаксису атрибутів у квадратних дужках.

## Поширені сімейства атрибутів {#common-attribute-families}

### Виведення реалізацій — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

На звичайному шляху компіляції з вихідного коду компілятор розгортає:

- `Clone` (з необов'язковим `@clone(copy)` для полів `Copy`), `PartialEq`,
  `Eq` і `Hash` для номінальних записів та сумарних типів.
- `Ord` і `Default` для непорожніх проєктних записів (`PartialOrd` надається
  автоматично узагальненою реалізацією стандартної бібліотеки для `Ord`).

Запит непідтримуваного протоколу в `@derive(...)` видає попередження `W0507`;
реалізуйте такий протокол явно за допомогою `implement Proto for T { ... }`. Див.
**[Виведені реалізації протоколів](/uk/docs/language/meta/derives)**.

### Розмітка пам'яті — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C-сумісна розмітка
@repr(transparent) type Wrapper is (Int);                   // розмітка ідентична внутрішньому типу
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // примусове вирівнювання на 16 байтів
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // усунення проміжків між полями

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` дійсний **лише для типів** (ніколи для функцій). `@bitfield` не можна
поєднувати з `@repr` або `@packed`.

### Верифікація — `@verify` {#verification-verify}

```verum
@verify(runtime)           // лише перевірки під час виконання
@verify(static)            // статичні перевірки рівня типів та CBGR
@verify(formal)            // повна SMT-верифікація (рекомендовано за замовчуванням для продакшну)
@verify(fast)              // короткий тайм-аут; може поступатися на складних цілях
@verify(proof)             // тактичне доведення користувача з повторною перевіркою в ядрі
@verify(thorough)          // портфельна гонка зі збільшеним тайм-аутом + перевірки завершуваності
@verify(reliable)          // thorough + одностайне погодження двох солверів
@verify(certified)         // reliable + експортований сертифікат доведення, перевірений ядром
@verify(synthesize)        // синтезувати терм зі специфікації
@verify(complexity_typed)  // верифікація поліноміального часу в обмеженій арифметиці
@verify(coherent_static)   // статичні перевірки операційної когерентності
@verify(coherent_runtime)  // coherent_static + генерація монітора часу виконання
@verify(coherent)          // повна двонапрямлена статична + runtime-верифікація когерентності
```

Стратегія визначає, **який вид гарантії** ви хочете отримати; підсистема
солверів обирає, **який бекенд** закриває зобов'язання через маршрутизатор
можливостей.

**Семантика стратегій:**

| Стратегія | SMT? | Множник тайм-ауту | Перехресна перевірка | Експорт серт. | Коли використовувати |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | н/з | — | — | розробка / налагодження, прийнятні витрати під час виконання |
| `static` | — | н/з | — | — | лише структурні / CBGR-перевірки |
| `formal` | ✓ | 1× | — | — | за замовчуванням для зобов'язань уточнення |
| `proof` | ✓ / тактика | 1× | повторна перевірка в ядрі | — | тактичні доведення, надані користувачем |
| `fast` | ✓ | 0.3× | — | — | IDE / під час набору, допустиме часткове покриття |
| `thorough` | ✓ | 2× | портфоліо | — | релізні збірки, обов'язкові інваріанти й завершуваність |
| `reliable` | ✓ | 2× | погодження двох солверів | — | високонадійний код, що вимагає згоди солверів |
| `certified` | ✓ | 3× | портфоліо + реплей у ядрі | ✓ | постачання експортованих сертифікатів доведення |
| `synthesize` | ✓ | 5× | — | — | виведення тіл функцій зі специфікацій |
| `complexity_typed` | ✓ | обмежений | — | — | фрагменти поліноміального часу з обмеженою арифметикою |
| `coherent_static` | ✓ | 1× | — | — | перевірки операційної когерентності під час компіляції |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` плюс генерація монітора часу виконання |
| `coherent` | ✓ | 2× | двонапрямлена | — | повна статична та runtime-валідація когерентності |

Налаштування з боку солвера (тайм-аути, обмеження пам'яті, стратегія кванторів,
кешування) задаються у `verum.toml` в розділі `[verify.solver]` — див.
**[верифікація → налаштування солвера](/uk/docs/verification/solver-tuning)** та
**[верифікація → маршрутизація SMT](/uk/docs/verification/smt-routing)**.

**Пріоритет** (від найвищого до найнижчого):

1. Прапорець CLI (`verum verify --mode thorough` або `-m thorough`).
2. `[verify.profiles.<name>]`, якщо задано `--verify-profile <name>`.
3. Атрибут `@verify(<strategy>)` на самому елементі.
4. Глобальний `[verify].default_strategy`.
5. Вбудоване значення за замовчуванням (`formal`).

:::note{title="Перевизначення на рівні модулів у маніфесті"}
`[verify.modules."<path>"]` приймається парсером маніфесту `verum.toml` як
зарезервований перспективний розділ, але пофайлова/помодульна диспетчеризація
ще не підключена до конвеєра верифікації. Для активних перевизначень
використовуйте атрибути `@verify(...)` на рівні елементів або іменовані профілі
`[verify.profiles.<name>]` із прапорцем `--verify-profile`.
:::

`@verify` не є повторюваним (`W0403` при накладанні двічі на один елемент).
Ланцюжок запасних стратегій задавайте в одному атрибуті
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... тіло формального доведення ...
}
```

Запасна верифікація на рівні проєкту налаштовується у `verum.toml` через
`[verify].default_strategy` (для конвеєра верифікації) та
`[profile.<name>].verification` (для профілів збирання):

```toml
[verify]
default_strategy = "formal"       # будь-яка з 13 стратегій граматики

[profile.release]
verification = "certified"        # будь-яка стратегія або "none" (у нижньому регістрі, без підкреслень)
```

| Параметр | Типово | Допустимі значення |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Будь-яка з 13 стратегій граматики (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` або будь-який рівень верифікації, серіалізований у нижньому регістрі (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Детермінізм — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // попередження при недетермінованому виклику (за замовчуванням)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // помилка при недетермінованому виклику
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` — це **ключовий контракт детермінізму чисел із рухомою
комою (FP-детермінізму)**, який фіксує функцію на побітово відтворюваній
семантиці обчислень із рухомою комою:

1. **Режим округлення** — округлення до найближчого парного; тіло не може
   відкривати область `with_rounding(...)`.
2. **Без згортання FMA** — генератор коду видає окремі інструкції `mul` + `add`
   навіть на апаратурі з нативним FMA.
3. **Обмеження математичної бібліотеки** — трансцендентні виклики обмежено
   канонічною підмножиною [`core.math.ieee754_deterministic`](/uk/docs/stdlib/math).
   Виклики платформних функцій `libm` позначаються як порушення.

Ця властивість поширюється транзитивно: виклик недетермінованої щодо FP
функції видає попередження за `@deterministic_fp` і жорстку помилку за
`@deterministic_fp(strict)`.

#### Чому це окремо від `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (і його псевдонім `@pure`) оголошує обчислювальну властивість часу
компіляції `Pure` (відсутність побічних ефектів, нульові накладні витрати під
час виконання). FP-детермінізм — це незалежна вісь: функція може бути чистою,
але залежною від апаратури (через FMA чи платформну `libm`), або нечистою, але
FP-детермінованою (логування з обмеженням операцій із рухомою комою до
детермінованої підмножини).

| Шлях | Рекомендація |
|---|---|
| Обчислення хешу блоку консенсусу / кореня стану | `@deterministic_fp(strict)` |
| Крок CPTP / Ліндблада над матрицями густини холонів | `@deterministic_fp(strict)` |
| Генерація трасувальних поліномів STARK / Halo2 | `@deterministic_fp(strict)` |
| Числове ядро для відтворюваних збірок | `@deterministic_fp(strict)` |
| Чутливий до продуктивності рендеринг UI, гарячі цикли симуляції | залишити без анотації (дозволені FMA та нативна математика) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Оптимізація — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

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

- `@vectorize` приймає `@vectorize`, `@vectorize(force)` або
  `@vectorize(width: N)` для циклів або функцій.
- `@unroll(N)` та `@unroll(full)` застосовуються до **циклів** (`@no_unroll`
  вимикає розгортання).
- Конфліктні пари (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`)
  видають `W0402`.

### Тестування — `@test`, `@property`, `@bench` {#testing-test-property-bench}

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

### Умовна компіляція — `@cfg` {#conditional-compilation-cfg}

Усі накладені на оголошення умови мають виконуватися одночасно. Умова на
варіанті сумарного типу визначає, чи існує цей варіант. Умова на іменованому
полі навантаження визначає поля, доступні конструкторам і шаблонам.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

На macOS `Data` має одне поле й доступний варіант `Darwin`. На Windows `Data`
також має `extra`, а на AArch64 доступний `ArmWindows`.

`@cfg` не обмежується оголошеннями. Він також керує **блоком інструкцій**,
**методом усередині блока `implement`**, і його можна зчитувати як **значення
`Bool`**:

```verum
fn tune() {
    // Блок інструкцій: виключені блоки не компілюються І не проходять
    // перевірку типів, тож вони можуть посилатися на платформно-специфічні імена.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Позиція значення: власне значення істинності предиката.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Керований умовою блок є **інструкцією** і не повертає значення, тож ланцюжок
блоків `@cfg` не може бути хвостовим виразом функції:

```verum
// НЕПРАВИЛЬНО — тіло складається з двох інструкцій, тому `pick` повертає Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Використовуйте явні інструкції `return` (із запасним хвостовим виразом для
неперелічених платформ) або винесіть предикат у вираз `if`, коли гілки є
значеннями:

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

Усередині блоків `implement` керуйте платформно-специфічними визначеннями
методів безпосередньо:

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

Виключене тіло відкидається до перевірки типів, тому може використовувати
імпорти та інтринсики, специфічні для його цільової платформи. Будь-який імпорт,
потрібний лише для умовно включеного блока, має містити відповідний `@cfg(...)`.

### Допоміжні атрибути серіалізації {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Валідація {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Документація {#documentation}

Коментарі `///` розцукровуються у `@doc("...")`. Прикріплюйте `@doc("...")`
явно, коли генеруєте документацію програмно.

### Видобування програм {#program-extraction}

```verum
// Видобути конструктивне доведення як виконуваний код (ціль Verum за замовчуванням).
@extract
public fn double(n: Int) -> Int { n + n }

// Видобути у Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Прив'язати верифіковану специфікацію до інтринсика часу виконання без втрати
// перевіреної доведенням зовнішньої сигнатури.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Див. **[Верифікація → Видобування програм](/uk/docs/verification/program-extraction)**
та **[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry#program-extraction)**.

## Цілі атрибутів {#attribute-targets}

Кожен зареєстрований атрибут визначає, які цілі AST він може анотувати
(функції, типи, поля, варіанти, блоки `implement`, протоколи, модулі, цикли,
інструкції, вирази, параметри або статичні змінні).

Компілятор примусово перевіряє правила цілей безпосередньо:

- Застосування `@repr(...)` до функції **безумовно відхиляється** в усіх
  командах `verum check`, `verum verify` і `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Інші невідповідності цілей видають `W0401` (`@name is not valid on <target>`),
  невідомі імена атрибутів видають `W0400` (або `W0402` у суворому режимі
  валідації), конфлікти видають `W0402`, а дублікати неповторюваних атрибутів —
  `W0403`.

Допустимі цілі для кожного атрибута див. у
**[Реєстрі атрибутів](/uk/docs/reference/attribute-registry)**.

## Користувацькі атрибути {#custom-attributes}

Обробники часу компіляції пишуться як оголошення `meta fn` з використанням
стандартних мета-контекстів (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`)
та реєструються за допомогою `@derive_macro("Name")`, `@tagged_literal("tag")`
або `@interpolation_handler("name")`. Дорадчі атрибути також можна інспектувати
безпосередньо через `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Перевірити `content` під час компіляції та видати токени через `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Повну модель реєстрації та розгортання див. у
**[Метапрограмуванні](/uk/docs/language/meta/overview)** та
**[Чотирьох видах макросів](/uk/docs/language/meta/macro-kinds)**.

## Накладання атрибутів {#stacking}

Кілька атрибутів накладаються згори донизу на одне оголошення:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Компілятор перевіряє кожен атрибут у стеку на відповідність цільовому елементу
та відстежує конфлікти й неповторювані дублікати.
