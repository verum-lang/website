---
sidebar_position: 5
title: "Інтринсики (intrinsics)"
description: "Компіляторні інтринсики — арифметика, побітові операції, числа з рухомою комою, пам'ять, атомарні операції, тензори, GPU, середовище виконання та низькорівневі апаратні операції."
status: partial
status_detail: "Покриття відповідності в інтерпретаторі та нативному виконанні охоплює арифметичні, побітові, конверсійні, з рухомою комою, пам'яттєві, атомарні, керувальні, type_info, simd, тензорні та gpu-інтринсики, із задокументованими прогалинами Tier-1 AOT за підмодулями в INVENTORY.md."
locale: "uk"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/uk/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Компіляторні інтринсики {#core-intrinsics-compiler-intrinsics}

Наданий компілятором міст між кодом Verum та операціями процесора
й середовища виконання. Вищорівневі модулі стандартної бібліотеки обгортають їх
у безпечні API; на цій сторінці перелічено сиру поверхню для авторів
середовища виконання, розробників драйверів та спеціалістів із мікрооптимізації.

## Віддавайте перевагу високорівневим API стандартної бібліотеки {#prefer-high-level-apis}

Більшість прикладного коду має підключати безпечні високорівневі обгортки замість прямих викликів `core.intrinsics.*`:

| Група інтринсиків | Використовуйте цей високорівневий модуль |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Власні методи на `Int`, `Float`, `UInt*`, `Int*` у [`core.base`](./base) |
| `float` (елементарна тригонометрія, `exp`, `sqrt`, округлення) | [`core.math`](./math) |
| `atomic` (завантаження, збереження, CAS, бар’єри) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` у [`core.sync`](./sync) |
| `memory` (алокація, копіювання, `uninit`) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` у [`core.base`](./base) та [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` та [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) та [`core.runtime`](./runtime) |

## Вибір групи інтринсиків {#choosing-an-intrinsic-group}

Використовуйте цю таблицю вибору під час реалізації низькорівневих примітивів середовища виконання, алокатора або ядра, які неможливо виразити через високорівневі обгортки стандартної бібліотеки:

| Завдання | Підмодуль інтринсиків | Кільце | Примітки |
| --- | --- | --- | --- |
| Перевірена, циклічна, з насиченням або розширювальна цілочисельна арифметика | `core.intrinsics.arithmetic` | Ring 0 | Точні за розрядністю примітиви, що лежать в основі власних операцій `Int`/`UInt*` |
| Зсуви, циклічні зсуви, лійкові зсуви, `clz`/`ctz`/`popcnt`, перестановка байтів | `core.intrinsics.bitwise` | Ring 0 | Детерміновані на рівнях Tier 0 і Tier 1 |
| Округлення IEEE 754, FMA/FMS, класифікація, реінтерпретація бітів | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Для переносимої скалярної математики віддавайте перевагу `core.math` |
| Безблокувальні завантаження, збереження, CAS, операції RMW, бар'єри пам'яті та компілятора | `core.intrinsics.atomic` | Ring 0 | Віддавайте перевагу `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Копіювання за сирими вказівниками, `uninit`/`zeroed`, блоки volatile, сирі операції зі зрізами | `core.intrinsics.memory` | Ring 0 | Зберігають свідчення розмітки; віддавайте перевагу безпечним обгорткам `core.mem` |
| Розмітка типів часу компіляції (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Властивості розмітки, визначені оголошенням |
| Підказки розгалуження, пастки, `catch_unwind`, метадані цілі, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | Системний RNG і межі розкручування стека |
| Векторні доріжки, непрозорі тензорні операції та ядра пристроїв/потоків GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Віддавайте перевагу `core.simd` і `core.math.tensor` |
| Прямі хуки ABI середовища виконання (async, CBGR, сира пам'ять, sync, TLS, скриптинг) | `core.intrinsics.runtime.*` | Ring 0 | Внутрішня межа середовища виконання; використовуйте `core.async`/`core.runtime`/`core.sys` |
| Архітектурно-специфічні регістри, можливості CPU, операції ядра та MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` і `kernel` є `@llvm_only`; `mmio` працює на обох рівнях |

## Швидкий старт {#quick-start}

Викликайте перевірену арифметику, точний за розрядністю підрахунок бітів і визначені оголошенням властивості розмітки типів напряму:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Розподіл за кільцями: Кільце 0 проти Кільця 1 {#ring-layering-ring-0-vs-ring-1}

| Піддерево | Кільце | Причина |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Кільце 0 (`primitive`, cohesive)** | Базові розпізнавані компілятором примітиви, взаємозалежні з `core.base` (`Maybe`, `Result`) та `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Кільце 1 (`platform`, cohesive)** | Виявлення можливостей апаратури (`lowlevel.aarch64`) читає `core.sys.linux.auxv`, а `core.sys` будується безпосередньо на цих інтринсиках. |

| Категорія | Модуль / Файли | Роль |
|---|---|---|
| [Арифметика](#arithmetic) | `arithmetic.vr` | Перевірена, циклічна, з насиченням, зі звітом про переповнення та розширювальна цілочисельна/числова арифметика |
| [Побітові операції](#bitwise) | `bitwise.vr` | Побітові маніпуляції, зсуви, циклічні зсуви, лійкові зсуви, підрахунок одиниць/нулів, перестановка байтів/бітів |
| [Числа з рухомою комою](#float) | `float.vr` | Елементарна математика, округлення, FMA/FMS, класифікація IEEE 754 та реінтерпретація бітів |
| [Атомарні операції](#atomic) | `atomic.vr` | Узагальнені та типізовані за шириною атомарні завантаження, збереження, CAS, операції RMW і бар'єри пам'яті/компілятора |
| [Пам'ять](#memory) | `memory.vr` | Масове/типізоване копіювання, сирі вказівники, зрізи, `uninit`/`zeroed`, `list_storage_move`, блоки `volatile` |
| [Інформація про типи](#type-info) | `type_info.vr` | Властивості розмітки часу компіляції (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Перетворення](#conversion) | `conversion.vr` | Числові перетворення, `bitcast`, перетворення байтів порядку байтів (endian), бітові кодеки IEEE 754 |
| [Керування](#control) | `control.vr` | Підказки розгалуження (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, системний RNG |
| [Платформа](#platform) | `platform.vr` | Запити цільової платформи (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Векторні операції рівня доріжок: splat, видобування/вставка, перестановка, арифметика, редукції, маски |
| [Тензори](#tensor) | `tensor.vr` | Створення тензорів із непрозорим дескриптором, форма, лінійна алгебра, редукції, згортки, нормалізація |
| [GPU](#gpu) | `gpu.vr` | Керування пристроями, виділення пам'яті, пересилання, потоки, події, захоплення графів, запуск ядер |
| [Середовище виконання](#runtime) | `runtime/*.vr` | ABI середовища виконання для асинхронних операцій, CBGR, рушія введення-виведення, сирої пам'яті, системних викликів ОС, скриптингу, синхронізації, тексту, рівня виконання, часу, TLS |
| [Низькорівневі операції](#low-level) | `lowlevel/*.vr` | Архітектурно-специфічні апаратні інтринсики Кільця 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Анотації, які ви зустрінете на оголошеннях інтринсиків:
- `@intrinsic("…")` — пов'язує оголошення із зареєстрованим ключем інтринсика VBC.
- `@llvm_only` — доступно лише при зниженні до LLVM (не в інтерпретаторі VBC).
- `@inline(always)` — компілятор завжди вбудовуватиме виклик.
- `@target_feature(enable = "…")` — потребує певної можливості цільового процесора.

---

## Незареєстровані ключі інтринсиків {#unimplemented-intrinsic-keys}

Функція, оголошена з незареєстрованим ключем `@intrinsic`, спрацьовує з
безпечною відмовою (fail-closed): компіляція користувацького коду видає
попередження про невідомий ключ, а виклик функції спричиняє пастку (trap) часу
виконання з назвою відсутнього ключа замість повернення значення-заглушки.

Усі ключі інтринсиків у просторі імен `verum.*`, оголошені в `core/`
(`verum.io.write_stderr`, `verum.process.exit` та `verum.x25519.scalar_mult`),
зареєстровані в реєстрі VBC — у стандартній бібліотеці немає жодного
нереалізованого ключа `verum.*`. Криптографічні примітиви (SHA-2, SHA-3/SHAKE,
BLAKE3, Ed25519, NIST P-256 та постквантові схеми), TLS 1.3, QUIC, HTTP/3,
детерміновані операції з рухомою комою IEEE 754
(`core.math.ieee754_deterministic`), ідентифікація SPIFFE, Kubernetes і клієнти
сховищ секретів (`core.security.secrets`) реалізовані на чистому Verum поверх
зареєстрованих примітивів VBC, а не через нереалізовані хостові інтринсики.

Мовні та стандартнобібліотечні примітиви реалізовані безпосередньо як
зареєстровані інтринсики VBC, які знижуються інтерпретатором і нативним
бекендом LLVM, без жодних проєктних прошарків на C/C++. Діють вибір цільової
платформи та обмеження рівнів виконання (наприклад, апаратні інтринсики
`@llvm_only` недоступні в інтерпретаторі VBC).
[Інструменти CLI](/uk/docs/tooling/cli) повідомляють діагностику інтринсиків
для обраної цільової платформи.

## Статус відповідності за підмодулями {#conformance-status-by-submodule}

Статуси відповідають [угоді щодо статусів](./status-convention.md), а
набори тестів відповідності містяться в `core-tests/intrinsics/<module>/`.

| Підмодуль | Статус | Набір тестів відповідності та примітки |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — узагальнені цілочисельні операції з перевіркою та насиченням дотримуються оголошених ширин операндів; інші сімейства операцій потребують окремої валідації. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — базові зсуви, циклічні зсуви, підрахунки бітів і перестановки покрито; окремі регресії залишаються на відстеженні. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — елементарні операції, округлення (`roundeven`/`rint`/`nearbyint` через `RoundEvenF64`), екстремуми (`minimum`/`maximum`) і допоміжні функції класифікації покриті на обох рівнях; поліморфне заперечення чисел із рухомою комою (`fneg`/`fms`) залишається обмеженим у зниженні AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — операції на рівні значень та міст сирих вказівників; `uninit<T>()` і `zeroed<T>()` зберігають оголошені метадані розмітки сховища (`InitMemory`) крізь узагальнену інстанціацію на обох рівнях. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — набір інтерпретатора перевіряє завантаження/збереження/RMW/CAS/бар'єри; обробка кортежу `(observed, succeeded)` для compare-and-swap під AOT та атомарне сховище на базі сирого вказівника `List` залишаються частковими. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — властивості типів зберігають свідчення оголошень на обох рівнях; `needs_drop<T>()` читає оголошений план знищення й відхиляє неповні свідчення. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — див. [обмеження байтових перетворень](#byte-conversion-limitations); реінтерпретація бітів `Float32` також має обмеження в AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — підказки розгалужень, порожні операції та системні генератори випадкових чисел проходять в інтерпретаторі; відновлення корисного навантаження паніки `catch_unwind` і розпакування узагальненої `expect<T>` в арифметиці залишаються обмеженими. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — метадані цілі, підтримка атомарних операцій, запити можливостей CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — інтерпретатор виконує повні ядра CPU; AOT знижує базову групу і явно переходить у пастку на непідтримуваних операціях. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` наразі знижується до однодоріжкового скалярного резервного шляху; `gpu` не має повної відповідності бекенда. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` працює на обох рівнях; `x86_64`, `aarch64` і `kernel` є привілейованими/`@llvm_only` і недоступні в інтерпретаторі. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — набори тестів мосту середовища виконання, що охоплюють запити рівня, годинники, сиру пам'ять, CBGR, futex/spinlock/бар'єри/waitgroup і слоти TLS, проходять в інтерпретаторі. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — низькорівневий міст середовища виконання для UTF-8 і кодування тексту проходить модульні й property-тести в інтерпретаторі; окремі шляхи інтеграції залишаються частковими. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — низькорівневі мости інтринсиків рушія I/O та системних викликів ОС залишаються неперевіреними. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — інтерпретатор покриває класифікацію результатів, `last_error_kind`, глобальні змінні, паливо пісочниці та маршалінг `List`; AOT без хука компілятора повідомляє код помилки `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — сирі оголошення ABI; надавайте перевагу типізованим обгорткам у `core.async` і `core.sys`. |
| Парасолькові `mod` | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — надавайте перевагу явним спискам реекспорту замість фігурного підключення з маскою. |

Відкриті наскрізні обмеження: розіменування сирих вказівників за перевірок
рівня Tier-0, недетерміноване розв'язання реекспортів із маскою у парасолькових
модулях, окремі прекомпільовані узагальнені тіла інтринсиків поза межами
арифметичного набору, приведення неанотованих літералів `Int` до параметрів
`USize`/`ISize` прекомпільованих вільних функцій, вибір резервної гілки `@cfg`
на елементах `const` та ізоляція стану між тестами під час високопаралельних
прогонів інтерпретатора.

---

## Арифметика {#arithmetic}

Узагальнена арифметика над необмеженим `<T>` або `<T: Integer>`. Кілька варіантів покривають
семантику з перевіркою / циклічним перенесенням / насиченням / звітуванням про переповнення.

Для цілочисельних аргументів одного типу `checked_add`, `checked_sub`
та `checked_mul` повертають `None`, якщо точний результат виходить за межі
діапазону цього типу. Відповідні `saturating_add`, `saturating_sub` та
`saturating_mul` обмежують результат найближчою межею. Наприклад,
додавання 250 і 10 як `UInt8` дає `None` при додаванні з перевіркою та
255 при додаванні з насиченням. З операндами `Int64` ті самі виклики
повертають `Some(260)` і 260.

```verum
// Базові
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// З перевіркою — повертають Maybe<T>; None при переповненні
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Зі звітом про переповнення — повертають (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Циклічні (wrapping) — модульна арифметика, без переповнення
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// З насиченням (saturating) — обмеження межами T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Порівняння
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Широка арифметика
widening_mul<T: Integer>(a, b) -> (T, T)          // молодша, старша частини
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Допоміжні
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` повертає молодшу та старшу половини беззнакового добутку для
оголошеної розрядності цілого числа. `widening_mul_signed` інтерпретує обидва операнди
як знакові значення в доповняльному коді цієї розрядності. `carrying_add` і
`borrowing_sub` повертають беззнаковий перенос або позику тієї самої розрядності, зокрема
й коли аргументи мають знаковий тип. Наприклад, множення двох значень
`255_u8` дає `(1_u8, 254_u8)`. Операції над машинними словами приймають примітивні
цілі числа та їхні прозорі псевдоніми через `core.base.protocols.Integer`.
Перетворення значення `UInt128` за допомогою `as T` використовує розрядність і знаковість
цільового типу, коли `T: Integer`. Наприклад, `254_u128` стає `-2_i8` для `Int8` і `254_u8` для `UInt8`.
Користувацькі типи-записи можуть надавати арифметику через протоколи операторів, такі як `Mul`.

Варіанти з фіксованою розрядністю (наприклад, `wrapping_add_u32`, `saturating_mul_u8`)
надаються для уникнення узагальненої інстанціації на гарячих шляхах.

### Умови паніки для форм із пастками {#panic-conditions-on-the-trapping-forms}

Операції без префіксів `checked_` / `wrapping_` / `saturating_`
викликають паніку на наведених нижче вхідних даних. Використовуйте сімейство `checked_*`,
щоб відновлюватися без паніки.

| Операція | Панікує на (знакове ціле `T`) | Поведінка для рухомої коми |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | переповнення зверху / знизу | IEEE 754 — насичується до `±inf` |
| `div` | `b == 0`; **також** `T.MIN / -1` (математичний результат непредставний) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (математичний результат `\|T.MIN\|` непредставний) | змінює знак / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (пара `T.MIN / -1` циклічно переноситься замість паніки) | н/д |

`signum` є тотальною: повертає `-1` / `0` / `1` для цілих чисел; для `NaN`
із рухомою комою повертає `NaN`. `add` / `sub` / `mul` для беззнакового `T` є
звичайними модульними операціями на бітових ширинах і ніколи не панікують через
переповнення.

### Статус відповідності — arithmetic (частково) {#conformance-status-arithmetic-partial}

Набір тестів: `core-tests/intrinsics/arithmetic/`.

**Покрито під `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(плюс `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` і
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) та розрядно-специфічні `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` і `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
обгортки порівняння (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); та цілочисельні допоміжні
функції (`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Операції без
виділених опкодів VBC (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
реалізовані безпосередньо як чисті тіла Verum у `core/intrinsics/arithmetic.vr`.
Явні оголошення `mount X.{name}` зв'язують підмонтоване ім'я інтринсика напряму
без колізії з непідмонтованими перевантаженнями. Узагальнені вільні функції
`min`, `max` і `clamp` знижуються через узагальнені інтринсики порівняння
(`le` / `ge`) для точного впорядкування цілочисельних і чисел із рухомою
комою (відповідно до `x.min(y)`, `x.max(y)` і `x.clamp(lo, hi)`).

**Відоме обмеження:**

- **Диспетчеризація вкладених викликів:** вкладені виклики узагальнених
  інтринсиків на кшталт `mul(a, add(b, c))` можуть помилково диспетчеризувати
  зовнішній виклик. У вкладених узагальнених виразах віддавайте перевагу
  операторним формам (`==`, `<`, `+`, `*`, …) та інтринсикам із фіксованою
  розрядністю (`saturating_add_u32`, …).

---

## Побітові операції {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (арифм.)  lshr (логічн.)  ashr (арифм.)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // лійковий зсув (funnel shift)

clz<T>(a) -> Int            // кількість провідних нулів
ctz<T>(a) -> Int            // кількість кінцевих нулів
popcnt<T>(a) -> Int         // підрахунок одиниць (population count)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Розмірні варіанти: `clz_u32`, `ctz_u64`, `popcnt_u64` тощо.

Усі узагальнені форми працюють на **64-бітній ширині** (цілочисельні значення VBC під час
виконання мають тип `i64` — та сама модель, що й в [арифметиці](#arithmetic)). Варіанти підрахунку
`_u32` коректно враховують розрядність: `clz_u32` віднімає надлишок 32-бітного носія
(`clz64(x) - 32`), а `ctz_u32` встановлює сторожовий біт (`ctz64(x | 1<<32)`), щоб
нульове слово давало `32`, а не `64`.

`byte_swap_bits` обертає порядок бітів *усередині* кожного байта (позиції байтів
незмінні) — тотожність `byte_swap_bits = bswap ∘ bitreverse`. `ashr`
виконує знакове розширення; `lshr` заповнює нулями; голий `shr` є арифметичним.

### Статус відповідності — bitwise (частково) {#conformance-status-bitwise-complete}

Набір тестів: `core-tests/intrinsics/bitwise/`. Обидва режими
`verum test --interp` і `verum test --aot` перевіряють публічну поверхню побітових
операцій, включно із законами булевої алгебри (комутативність,
асоціативність, Де Моргана, дистрибутивність, ідемпотентність), інваріантами
бітових маніпуляцій (інволюції, збереження `popcnt`, оберненість циклічного
зсуву), точними за розрядністю `clz_u32`/`ctz_u32`, логічним і арифметичним
зсувами праворуч (`lshr`/`ashr`) та `byte_swap_bits`. Окремі регресії
залишаються на відстеженні в інвентарі відповідності.

У звичайному режимі збірки AOT ког стандартної бібліотеки `core` обслуговується
з вбудованого прекомпільованого архіву, тож нативна кодогенерація компілює
лише досяжні функції.

---

## Числа з рухомою комою {#float}

```verum
// Елементарні
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Округлення
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Злиті (fused)
fma<T>(a, b, c) -> T       // a*b+c з одним округленням
fms<T>(a, b, c) -> T       // a*b-c

// Знак / модуль
copysign<T>(mag, sign) -> T
minnum / maxnum            // IEEE 754 з обробкою NaN
minimum / maximum          // з урахуванням знакового нуля
fmod / remquo              fabs / fneg

// Тригонометрія
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Гіперболічні
sinh / cosh / tanh / asinh / acosh / atanh

// Класифікація
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Для `Float32` і `Float64` `exp10(x)` обчислює десять у степені `x`. Обидва
знакові нулі дають одиницю. Мінус нескінченність дає плюс нуль, а плюс
нескінченність дає плюс нескінченність.

`remquo(x, y)` повертає остачу за IEEE та `Int`. Вона округлює
частку до найближчого цілого, розв'язуючи півцілі значення в бік парного цілого.
Цілочисельний результат зберігає молодші сім бітів модуля частки
зі знаком частки. Нульова остача зберігає знак `x`.
Вхідний `NaN`, нескінченне ділене або нульовий дільник дають `(NaN, 0)`. Для
скінченного діленого та нескінченного дільника результатом є `(x, 0)`.

### Бітові операції IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Модель часу виконання: числа з рухомою комою VBC відповідають IEEE **f64** (`Float32` розширюється до `f64` під час виконання);
узагальнені форми природно працюють із `f64`, а `_f32`/`_f64` несуть свою розрядність. Більшість
функцій диспетчеризуються через опкод `MathExtended` (~2 нс).

### Статус відповідності — float (частково) {#conformance-status-float-partial}

Набір тестів: `core-tests/intrinsics/float/`. Обидва рівні реєструють та
знижують елементарну математику, округлення половини до парного (`roundeven`,
`rint`, `nearbyint` через `MathSubOpcode::RoundEvenF64`), `trunc` (через
`trunc_f64`), екстремуми (`minimum`, `maximum`), предикати класифікації
(`is_subnormal`, `is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`,
`hypot`, `cbrt`, `powi` та константи IEEE-754 (`epsilon`, `min_positive`,
`max_float`).

**Відоме обмеження — лише AOT (інтерпретатор проходить):** поліморфне
заперечення чисел із рухомою комою (`fneg`/`fms`) не заперечує числа з рухомою
комою під час зниження AOT.

---

## Атомарні операції {#atomic}

`MemoryOrder` має п'ять варіантів: `Relaxed`, `Acquire`, `Release`, `AcqRel`
та `SeqCst`. Кожна операція приймає явний порядок пам'яті.

| Операція | Обмеження узагальнення | Сховище та результат |
|---|---|---|
| `atomic_load` | `T: Atomic` | Читає `&T`, повертає `T` |
| `atomic_store` | `T: Atomic` | Записує значення у `&mut T` |
| `atomic_xchg` | `T: Atomic` | Обмінює через `&mut T`, повертає старе значення |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Порівнює та обмінює через `&mut T`, повертає `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Оновлює через `&mut T`, повертає старе значення |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Використовує знакове порівняння та повертає старе значення |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Використовує беззнакове порівняння та повертає старе значення |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Виконує побітове оновлення та повертає старе значення |

Порівняння з обміном приймає окремі порядки пам'яті для успіху та невдачі. Слабкий
варіант може хибно завершуватися невдачею. `atomic_fence(order)` та `compiler_fence(order)`
забезпечують бар'єри без операнда сховища.

`Atomic` та `Integer` є незалежними можливостями: цілочисельна арифметика включає
128-бітні значення, тоді як стандартні атомарні реалізації охоплюють скалярні ширини
до 64 бітів. `target_has_atomic<T>()` перевіряє підтримку для обраної цільової платформи;
сама лише реалізація протоколу не встановлює підтримку цілі чи відсутність блокувань (lock freedom).

11 узагальнених операцій RMW (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) мають прямі записи в реєстрі зі
збереженням ширини (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` та `atomic_cmpxchg_weak` досі посилаються на 64-бітні
операції VBC, тож для вужчого сховища використовуйте явні примітиви з фіксованою
розрядністю. Узагальнені функції-посередники також можуть відхилятися з `E312`,
доки перевіряльник встановлює походження збереженого посилання. Ці обмеження
стосуються шляху узагальненої обгортки незалежно від запиту можливостей цілі.
Див. [реалізацію диспетчеризації інтринсиків](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Прямі примітиви VBC із фіксованою розрядністю {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Розміру Int (розрядність вказівника платформи) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Кожен інтринсик `atomic_cas_*` повертає `(T, Bool)` — `(observed_value, succeeded)`:
у разі успіху `observed == expected` і записується `desired` (`succeeded == true`);
у разі невдачі `observed` є поточним значенням комірки, а сама комірка залишається
незмінною (`succeeded == false`). Константи `ORDERING_*` — це драбина сили `UInt8`
(`Relaxed` = `0` … `SeqCst` = `4`), яку споживають типізовані за шириною інтринсики;
АТД `MemoryOrder` є типізованою поверхнею над ними.

### Статус відповідності — atomic (частково) {#conformance-status-atomic-partial}

Набір тестів: `core-tests/intrinsics/atomic/`. Однопотокові тести відповідності
перевіряють семантику значень (результат читання-модифікації-запису та повернене
попереднє значення) для `load`/`store`, `fetch_add`/`sub`/`and`/`or`/`xor`,
`exchange`, compare-and-swap і бар'єрів під інтерпретатором. Атомарні операції
завантаження, запису, порівняння з обміном і RMW також однаково працюють через
межі викликів на відкритих локальних скалярних регістрах і полях записів на
рівнях 0 та 1, коректно відхиляючи несумісні носії (заголовки керованих об'єктів
купи, невідповідність ширини скаляра, виведені з обігу адреси відкритих
регістрів, нецілочисельні операнди та записи через запозичення лише для читання)
до звернення до пам'яті.

**Відомі обмеження — лише AOT:** операційні тести, які виконують атомарні операції
через сирий вказівник із `List.as_mut_ptr()`, зазнають збою під AOT (включно
зі звичайними `store` та `load`) через шлях зберігання сирих вказівників на
буфер `List` у AOT, а не через самі атомарні інструкції. Тип `MemoryOrder`,
константи `ORDERING_*` і бар'єри проходять на обох рівнях. Семантика
міжпотокового впорядкування належить до набору тестів конкурентності (поза
межами цього розділу).

---

## Пам'ять {#memory}

```verum
// Масові операції
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Типізовані операції
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB у разі перекриття
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // витік, без деструктора
transmute<S, D>(value: S) -> D                    // реінтерпретація бітів

// Робота з вказівниками
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Зрізи (небезпечні)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Сира ініціалізація
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Однорегістрові операції з core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Операції над блоками unsafe і сховищем списків із core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Споріднені помічники: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Перетворення посилань
ptr_to_ref<T>(p: *const T) -> &T                   // UB, якщо null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Сирий зріз над `*const Byte` читає суміжні байти починаючи з переданої
адреси. Щоб записувати байти на місці, передайте `*mut Byte` до
`slice_from_raw_parts_mut`. Довжина рахується в елементах. Коли власником є
`List<Byte>`, використовуйте його метод `as_slice()` або `as_mut_slice()`, щоб подання
зберігало розмітку сховища списку.

`list_storage_move` переміщує `count` слотів елементів усередині одного ексклюзивно
позиченого списку та повертає `()`. Обидва діапазони повинні вміщуватися в місткість списку
і можуть перекриватися. Операція залишає довжину незмінною та
не виконує жодного клонування чи знищення елементів. Викликач повинен відстежувати, які слоти залишаються
ініціалізованими, та гарантувати, що кожне живе значення буде знищено рівно один раз. Переміщення
посилання між слотами зберігає його початковий час життя.

Прямі виклики `@intrinsic("replace", slot, replacement)` дотримуються того
самого контракту перевіреного запису в слот, що й `core.base.memory.replace`:
перевіряльник типів перевіряє арність, вимагає ексклюзивне змінюване посилання
на слот, перевіряє типізацію заміни, застосовує правила позик виклику та
афінного споживання, відхиляє витоки перевірених посилань, зберігає відстеження
походження старого корисного навантаження на поверненому значенні та зберігає
походження запису для збережених позик у цільовому слоті.

### Відстеження ініціалізації {#tracking-initialization}

Використовуйте `Maybe<T>`, коли потрібно перевірити, чи містить слот значення.
`is_some()` перевіряє варіант без читання сирого сховища. `replace(value)`
зберігає `Some(value)` і повертає попередній варіант. `take()` повертає
поточний варіант і залишає `None`. Нуль є коректним корисним навантаженням.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

У `core.intrinsics.memory` небезпечні функції `uninit<T>()` та
`zeroed<T>()` повертають `T` напряму й зберігають оголошену розмітку сховища
`T` (`InitMemory`) крізь узагальнену інстанціацію на обох рівнях виконання.
Ініціалізуйте сховище з `uninit<T>()` перед його читанням або знищенням.
Використовуйте результат `zeroed<T>()` як значення лише тоді, коли повністю
нульовий бітовий патерн є коректним для `T`.

Для ручної ініціалізації `core.base.memory.MaybeUninit<T>` обгортає
один `T` без тегу ініціалізації. Відстежуйте успішні записи самостійно,
включно із записами через `as_mut_ptr()`. Викликайте `assume_init()`,
`assume_init_ref()` або `assume_init_mut()` лише після встановлення факту, що
слот містить коректний `T`. Сире посилання не може встановити цей факт.

Метод `write(value)` обгортки перезаписує слот без знищення старого
корисного навантаження. Знищення обгортки також пропускає деструктор корисного навантаження. Перед
повторним використанням або звільненням сховища перемістіть назовні або знищте будь-яке живе значення рівно один раз.

### Сира пам'ять та вирівнювання {#raw-memory-and-alignment}

Використовуйте `ptr_is_aligned<T>`, щоб перевірити адресу відносно `T.alignment`. Ця
перевірка не читає значення й не встановлює, що адреса жива.
Використовуйте `ptr_read_unaligned<T>` або `ptr_write_unaligned<T>` для значення за
адресою, якій може бракувати природного вирівнювання `T`. Викликачу потрібна
жива, доступна для читання чи запису ділянка, що покриває повне значення. Значення,
прочитане зі сховища, повинно мати коректне представлення для свого оголошеного типу.
Викликайте `volatile_copy` та `volatile_set` у блоці `unsafe`. Кількість задається в
елементах. Передавайте конкретне ціле число шириною 8, 16, 32 або 64 біти, `Float32`,
`Float64`, `Bool` або `Char`. Відкритий параметр типу або тип-запис такого ж
розміру не можуть визначити тип елемента.

Для ненульової кількості передавайте вирівняні вказівники та достатньо доступного для запису місця
в призначенні. Копіювання також потребує ініціалізованих, доступних для читання елементів джерела.
Перекриття діапазонів дозволяється. Самокопіювання виконує кожне volatile-читання
та volatile-запис. Нульова кількість допускає нульові вказівники. Volatile-доступ не надає
жодної атомарності чи синхронізації.

Сирий запис передає володіння своїм аргументом і пропускає деструктор
попереднього вмісту. Спочатку звільніть будь-якого попереднього власника. Після зворотного читання
афінного значення спожийте цього власника один раз і вважайте старі байти
неініціалізованими. Тип-запис із кількома полями займає повні слоти значень Verum.
Для зовнішнього дротового формату читайте окремі скалярні поля та явно
враховуйте порядок байтів.

---

## Інформація про типи {#type-info}

Використовуйте властивості типів для розмітки сховища та ідентифікації. Вони зберігають точні аргументи
типів крізь узагальнені виклики та збережений байткод.

| Властивість | Результат | Значення |
|----------|--------|---------|
| `T.size` | `Int` | Оголошений розмір сховища в байтах |
| `T.alignment` | `Int` | Необхідне вирівнювання сховища |
| `T.stride` | `Int` | Вирівняний крок елемента масиву |
| `T.bits` | `Int` | Оголошений розмір сховища в бітах |
| `T.id` | `UInt64` | Перевірений ідентифікатор у межах однієї скомпонованої програми |
| `T.name` | `Text` | Діагностичне ім'я повного типу |

Розміри беруться з розв'язаного оголошення, включно з псевдонімами та узагальненими
аргументами. Написання типу не визначає його розмітку. Відсутність метаданих
розмітки є помилкою; вона не породжує усталеного розміру машинного слова.

`T.id` ідентифікує повний розв'язаний тип у межах однієї скомпонованої програми.
Псевдоніми поділяють ідентичність зі своїми цільовими типами; номінальні оголошення та узагальнені
аргументи залишаються різними. Реалізація перевіряє повний ключ перед
прийняттям компактного ідентифікатора. Відсутні свідчення або колізія спричиняють
помилку. Ці числа не є сталими ідентифікаторами схем чи міжзбірковими ідентифікаторами.
Див. [властивості типів](/uk/docs/language/type-properties#names-and-identifiers).

`T.name` розв'язує псевдоніми та включає номінальних власників і узагальнені аргументи.
Це діагностичний текст, а не унікальний ключ чи дозвіл на приведення значення.
Типи, що викликаються, чий повний обчислювальний контракт недоступний для VBC,
та нерозв'язані проєкції відхиляються замість призначення стертого імені.

`core.intrinsics.type_info` експортує два додаткові запити:

- `needs_drop<T>() -> Bool` повідомляє, чи виконує фактичний належний оголошенню
  план знищення очищення. Відсутні свідчення поля або деструктора є
  помилкою. Власний тип-запис потребує очищення, навіть якщо його поля є скалярами.
- `min_align() -> USize` отримує мінімальне примітивне вирівнювання з
  оголошеної байтової розмітки.


---

## Перетворення {#conversion}

```verum
// Ціле ↔ рухома кома
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Точність
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Побітова реінтерпретація
unsafe fn bitcast<S, D>(x: S) -> D   // числові скаляри однакової ширини

// Байтові розмітки
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Фіксована ширина: вхід/вихід Int, із масивами по 2, 4 або 8 байтів
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Порядок байтів
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Зручні обгортки
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Використовуйте `bitcast` усередині блоку `unsafe` для реінтерпретації бітів
цілого значення або числа з рухомою комою IEEE. Обидва аргументи типу повинні розв'язуватися до
числових скалярів однакової бітової ширини. Посилання, тип-запис або дескриптор не можуть
виступати числовим скаляром лише тому, що їхнє сховище має такий самий розмір.

Для фіксованих пар IEEE використовуйте `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
та `f64_from_bits`. Інтерпретатор відхиляє бітові патерни binary64 NaN, які
конфліктували б із його тегами значень. На платформах із прямим порядком байтів (little-endian) `to_le`
і `from_le` зберігають порядок байтів, а `to_be` і `from_be` обертають його.

### Статус відповідності — conversion (частково) {#conformance-status-conversion-partial}

Набір тестів: `core-tests/intrinsics/conversion/`.

Підтримка байтових перетворень залежить від обраного числового оголошення та
бекенду виконання. Оголошення в
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
задають форму результату; обраний продуцент також визначає їхнє сховище.

### Обмеження байтових перетворень {#byte-conversion-limitations}

Звичайні перевірки інтерпретатора на macOS arm64 верифікують кожен вихідний байт для
таких форм:

| Виклик і зв'язування результату | Інтерпретатор |
|---|---|
| `UInt64.to_be_bytes()`, виведений тип результату | Очікувані байти проходять, включно з індексованим читанням у циклі. |
| `UInt64.to_be_bytes()` або `UInt64.to_le_bytes()`, явний результат `[Byte; 8]` | Очікувані байти проходять. |
| Типізований літерал `[Byte; 8]` | Очікувані байти проходять. |
| `UInt16.to_be_bytes()` із `[Byte; 2]`, або `UInt32.to_be_bytes()` із `[Byte; 4]` | Очікувані байти проходять. |

Валідація AOT залишається окремою. Фокусовані контролі LLVM/JIT покривають вибрані
числові тіла та сховище результатів викликів масивів, але не підтверджують повні
програми AOT, зворотні перетворення чи довільне використання на межах функцій.
Нативні споживачі з непідтвердженим сховищем зберігають
[задокументовані відмови компіляції](/uk/docs/architecture/codegen#storage-of-array-call-results).

Байтові масиви фіксованого розміру не мають єдиної універсальної розмітки сховища. Окремі
функції з ідентичними сигнатурами масивів можуть повертати упаковані або спискові
значення. Зв'язування результату з `[Byte; N]` саме по собі не копіює його в
суміжний байтовий буфер. Ані оголошений тип повернення, ані проходження перевірки елемента
не встановлюють безпечний сирий байтовий вказівник для FFI. Дотримуйтеся
[контракту байтового буфера](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
для фактичного продуцента та споживача на цільовому бекенді.

[`Sha256.digest`](/uk/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
також повертає очікуваний дайджест для еталонного вхідного значення через звичайний
інтерпретатор, включно з внутрішнім перетворенням довжини у зворотний порядок байтів (big-endian). Інші хеші
та нативне виконання дайджестів потребують власної валідації.

Реінтерпретація бітів `Float32` має окреме обмеження в AOT:
`f32_to_bits` та `f32_from_bits` можуть повертати `0` замість очікуваного бітового
патерна.

---

## Керування {#control}

```verum
trap() -> !                         // аварійне завершення — «не повинно виконуватися»
unsafe fn unreachable() -> !         // підказка UB
debugtrap()                          // точка зупинки
nop()                                 // порожня інструкція-заповнювач
unsafe fn assume(cond: Bool)          // підказка оптимізатору
likely(cond: Bool) -> Bool            // підказка передбачувачу розгалужень
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // негайне; без розкручування стека
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // ГВЧ ОС
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` запускає синхронний зворотний виклик і повертає його значення в `Result.Ok`. Якщо він перехоплює паніку, помилкою є `IntrinsicPanicInfo`. Викличте `message()`, щоб позичити її текст, і `location()`, щоб отримати необов'язкове позичене `IntrinsicSourceLocation`. Прочитайте місце виникнення за допомогою `file()`, `line()`, `column()` і `offset()`. Точка входу `panic_impl` передає файл, рядок і стовпець та записує нульовий зсув. [Тести корисного навантаження паніки](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Статус відповідності — control (неперевірено) {#conformance-status-control-value-surface-both-tiers}

Набір тестів: `core-tests/intrinsics/control/` (`verum test --interp` і `--aot`).

Інтринсики **підказок розгалужень** є семантично прозорими — вони скеровують
оптимізатор, повертаючи свій основний операнд незмінним: `likely(c)` /
`unlikely(c)` повертають `c`, а `expect<T>(v, hint)` повертає `v` (підказка має
лише рекомендаційний характер).

`likely`, `unlikely` та `expect` знижуються через зареєстрований інтринсик
`expect`, який повертає свій перший аргумент без змін і трактує операнд
підказки як рекомендаційний на обох рівнях виконання.

Покриті операції включають тотожність підказок розгалужень (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`,
`random_u64()` та підказки в потоці керування.

**Відоме обмеження:** узагальнена `expect<T>` може повертати упаковане
представлення значення, арифметичне використання якого
(`acc + expect(i * i, 0)`) дає хибний результат; неузагальнені підказки
`likely` та `unlikely` не зачеплені.

Тести корисного навантаження паніки покривають нормальне завершення зворотного
виклику та відновлення після локалізованої паніки в інтерпретаторі, включно з
виконанням із серіалізованого байткоду. Покриття дивергентних операцій та
операцій попередньої вибірки залишається частковим.

---

## Платформа {#platform}

Константи цільової платформи та режиму збірки використовують обрану конфігурацію компіляції.
`is_debug()` слідує за її прапорцем налагоджувальних тверджень; `is_release()` є її доповненням.
Ці запити описують цільову платформу, а не машину, на якій запущено компілятор.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // компактне кодування, див. platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // інструкція pause / yield
```

На x86_64 `rdtscp()` читає лічильник часових міток та `IA32_TSC_AUX`
разом. Операційна система обирає допоміжне значення. Воно може мати
інше значення, ніж ідентифікатор процесора. Виконання потребує дозволу на використання
CPUID та читання лічильника й завершується збоєм на процесорі без RDTSCP. Ця операція
не забезпечує повного бар'єра пам'яті або синхронізації між ядрами.

`target_has_atomic<T>()` повідомляє про підтримку атомарного сховища для оголошеного цілого,
булевого типу або типу вказівника, включно з псевдонімами. Вона поєднує ліміт ширини атомарних
операцій обраного бекенду з ширинами, реалізованими у VBC. Однаковий розмір не робить
тип-запис атомарним; нерозв'язані аргументи типів відхиляються. Узагальнений байткод зберігає
свідчення типу та обчислює його для цілі виконання.

`target_has_feature(feature: Text)` перевіряє каталог можливостей обраного процесора за
точним іменем. Вимкнені та невідомі імена повертають `false`; недоступні метадані
цілі є помилкою. Параметри CPU та можливостей керують як запитами, так і генерацією
нативного коду. Некоректні імена CPU та перемикачі можливостей відхиляються.

Підтримка атомарного сховища слідує моделі виконання цілі; вона не обіцяє
багатопотоковості зі спільною пам'яттю. Наприклад, WebAssembly може підтримувати операції атомарного
сховища у своїй однопотоковій моделі без можливості процесора `atomics`. Використовуйте
запит можливості, коли ця різниця має значення. Ці функції не розширюють
підтримувані предикати `@cfg`. Автономні вбудовувачі VBC повинні передавати можливості цілі
явно; відсутні можливості ніколи не стають вгаданою відповіддю.

---

## SIMD {#simd}

Примітиви рівня доріжок (`core/intrinsics/simd.vr`). Вищорівневий API міститься в [`simd`](/uk/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Горизонтальні редукції
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Поелементна арифметика
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Порівняння та маскований вибір
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Побітові операції та зсуви
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Тензори {#tensor}

Тензорні обчислення часу виконання над **непрозорими дескрипторами** (`Int` на
поверхні). Підтримує `math.tensor` та стек автодиференціювання. Інтерпретатор
виконує ядра CPU (`crates/verum_vbc/src/interpreter/tensor.rs`; включно з
SVD/QR/eig/einsum/conv2d); Рівень 1 знижується безпосередньо в LLVM IR без
прошарків на C/C++.

**Дротовий контракт і кодування підопкодів.** Кожен тензорний інтринсик генерує
`Opcode::TensorExtended` (`0xFC`) з операндами `[dst][mode?][arg-registers…]` —
усі значення надходять у регістрах, ніколи як вбудовані безпосередні константи
(immediates), і обгортка байтів операндів (а не читання конкретної гілки)
просуває потік інструкцій. Це єдине джерело істини, спільне для емітера, гілок
інтерпретатора та зниження AOT. У межах `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` призначено підопкод **`0xB9`**.
- Байт підопкоду **`0xFF`** постійно зарезервовано як
  `TENSOR_EXT_ESCAPE_SUB_OP` для розширених escape-обгорток
  `TensorExtSubOpcode` (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` постійно повертає `None`, гарантуючи, що
  операнди `BatchNorm` не можуть конфліктувати з escape-обгортками.

### Типи елементів (константи `DTYPE_*`) {#element-dtypes-dtype-constants}

Передавайте їх до `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — вони дзеркалять байтове кодування `DType` часу виконання:

| Константа | Id | | Константа | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Читання (`tensor_get_scalar → Float`) та записи (`tensor_set_scalar`,
заповнення, копіювання `from_slice`) **конвертують тип даних** в обох
напрямках, включно з тензорами F32 та цілочисельними тензорами. Нативне
виділення тензорів, ініціалізація зі зрізу та звільнення (`verum_tensor_free`)
обчислюють байтовий розмір опорного буфера за збереженим байтом `u8` `dtype` у
заголовку тензора (`16` байтів на елемент для `DTYPE_COMPLEX128`, `8` байтів на
елемент для скалярних типів), тож ширини при виділенні й звільненні завжди
збігаються.

### Таблиці кодів операцій {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (булевий тензор).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 згортає всі осі).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Байтові значення визначаються переліками `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` та `CompareOp` у визначеннях інструкцій VBC.

### Поверхня API за групами {#surface-by-group}

```verum
// Створення                       // Фабрики
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Форма                           // Індексація
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List дескрипторів
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List дескрипторів
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Поелементні                     // Лінійна алгебра
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Редукції                        // Нормалізація
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // за лініями
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // стабільний LSE
tensor_argmax(t, axis)  // → індексний ТЕНЗОР I64 (axis<0 ⇒ плоский глобальний)
tensor_topk(t, k, axis) // → тензор ЗНАЧЕНЬ, відсортований за спаданням
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Згортки (valid padding, крок 1)
tensor_conv(input, kernel)     // 1-D операнди автоматично загортаються в NCHW
tensor_conv2d(input, kernel)   // вхід NCHW, ядро OIHW

// Просунуті
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Контракти з одним результатом {#single-output-contracts}

Поверхня `.vr` повертає ОДИН дескриптор, тому кожен розклад повертає
свій задокументований **основний множник**: `tensor_qr → Q`,
`tensor_svd → сингулярні числа`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → власні значення`, `tensor_topk → значення`,
`tensor_split → дескриптор` (повертає дескриптор на список фрагментів). Кортежі з кількома множниками не
експонуються через цю сиру поверхню дескрипторів; використовуйте розклади з
`core.math.linalg`, коли потрібні всі множники.

### Контракт рівнів виконання {#tier-contract}

* **Інтерпретатор (Рівень 0)** — повна поверхня, ядра CPU;
  відповідність: `core-tests/intrinsics/tensor`.
* **AOT (Рівень 1)** — базова група (`new`/`fill`/`from_slice`/
  доступ до елементів/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) знижується до нативних тіл IR; кожна інша
  операція знижується до пастки часу виконання з назвою непідтримуваної
  операції замість невизначеного `extern`, тож непідтримувана операція падає
  в місці виклику, а не на етапі компонування. Редукція з урахуванням осі та
  `softmax` належать до операцій без зниження на Рівні 1.

### Відомі обмеження {#open-defects}

| Обмеження | Що це означає для вас |
|---|---|
| Трансляція (broadcasting) не повертає нічого для рядка-тайла проти матриці | Розширюйте операнд явно перед операцією. |
| `det` і `trace` відповідають через хибний канал значень | Їхні результати непридатні для використання; обчислюйте через факторизацію. |
| Редукція та `softmax` ігнорують `axis` при компіляції AOT | Вони виконують редукцію по всьому тензору. Під інтерпретатором `axis` враховується. |
| Тензори не мають автоматичного звільнення та форматування `Display` | Нативні тензори зберігають внутрішні метадані заголовка `dtype`/форми для виділення пам'яті та `verum_tensor_free`, але тензори не звільняються автоматично в тривалих циклах і виводяться в f-рядках як сирі дескриптори. |
| Доступ до елементів ігнорує кроки (strides) подання | Читайте через базовий тензор, а не через подання. |

---

## GPU {#gpu}

Низькорівневі інтринсики оркестрування (`core/intrinsics/gpu.vr`), що використовуються в `math.gpu` та `@kernel`. Кожна функція на цьому сирому рівні є неузагальненою й обмінюється непрозорими дескрипторами/кодами стану типу `Int`:

```verum
// Керування пристроями
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Виділення пам'яті
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Пересилання даних
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Потоки та події
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Запуск ядер (6 аргументів: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// Graph API (захоплення + відтворення)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Перелік пристроїв
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Профілювання
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Середовище виконання {#runtime}

Інтринсики рівня середовища виконання в `core/intrinsics/runtime/`, що забезпечують активні можливості середовища виконання. Див. [`runtime`](/uk/docs/stdlib/runtime)
щодо доступних конфігураційних варіантів.

### Асинхронність (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Цей модуль оголошує сирий ABI середовища виконання. Його непрозорі дескриптори не реалізують
`Future`, а саме лише оголошення не підтверджує підтримку бекендом.

Типізованою функцією одноразового опитування є
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Вона один раз викликає обрану реалізацію `Future.poll` із переданим викликачем
`&mut Context`, повертаючи `Some(value)` для `Poll.Ready(value)` та `None` для
`Poll.Pending`. Очікувальний ф'ючер може клонувати наданий пробуджувач (waker)
для подальшого сповіщення, а готове значення зберігає будь-який час життя
посилання, наданий ф'ючером або контекстом. Вона не керує виконавцем.

Сирі операції `@intrinsic("future_poll_sync")` та
`@intrinsic("exec_with_recovery")` не мають реалізації.
Виклики цих оголошень відхиляються віртуальною машиною; зниження AOT відхиляє
досяжні непідтримувані оголошення. Ані очікуваний результат, ані успішне
відновлення не можуть виводитися з цих сирих операцій. Використовуйте типізований інтерфейс
`Future` для опитування; API відновлення потребують власної реалізації та
валідації.

Інші сирі оголошення, реекспортовані з `core.intrinsics`, включають
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` та `supervisor_set_parent`,
разом із `RecoveryError` (реекспортується з `RawRecoveryError`) та непрозорими
обгортками дескрипторів `RawJoinHandleOpaque`, `RawExecutorHandle`,
`RawFutureHandle`, `RawSupervisorHandleOpaque`, `RawChildSpecOpaque`,
`RawExecutionEnvOpaque`, `RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`,
`RawIODriverHandle`, `RawMiddlewareChainOpaque` і
`RawSingleThreadExecutorOpaque`. Див. [async](/uk/docs/stdlib/async) та
[runtime](/uk/docs/stdlib/runtime) щодо типізованих API та їхніх обмежень.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Системні виклики (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Час (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` запитує хост виконання під час роботи програми. Зниження AOT надає
реалізацію для Linux і macOS; непідтримувані цільові платформи відхиляються.
Збій запиту до операційної системи повідомляється як помилка, а не
вигадана кількість процесорів.

### Сира пам'ять (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Операції над пам'яттю за сирими адресами (вказівники `Int`) — побайтовий шар
під типізованими вказівниками `core/intrinsics/memory.vr`. Адреси є звичайними
цілими числами (отриманими з `cbgr_allocate` або FFI); усі зсуви задано в байтах.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // без перекриття (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // безпечно при перекритті (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // заповнює value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // обгортка над memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // до першого NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Суфікс `_addr` у `memcpy_addr`, `memmove_addr`, `memset_addr` і
`memcmp_addr` відрізняє ці функції з адресами типу `Int` від оголошень
`memcpy`, `memmove`, `memset` і `memcmp` із типізованими вказівниками в
`core.intrinsics.memory`.

### Системні виклики ОС (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Централізовані інтринсики межі ядра, що лежать в основі `core.sys`, `core.io`,
`core.net` і `core.base.panic`. Оголошення зберігають конвенцію іменування
`__*_raw`; Рівень 0 диспетчеризується через обробники середовища виконання VBC,
тоді як Рівень 1 генерує LLVM IR під цільовий тріпл (`syscall`/`svc #0` на
Linux, `libSystem` на macOS, `kernel32`/`ntdll` на Windows).

| Група | Функції |
|---|---|
| **Файлове введення-виведення** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Реакторне введення-виведення з тайм-аутом** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (статус: `>0` прогрес, `0` порожньо/немає, `-1` EOF, `-2` тайм-аут, `-3` помилка реактора, `-4` помилка введення-виведення) |
| **Час і сире виділення** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Процеси й середовище** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Контекст, defer і синхронізація** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr і завершення** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Рушій введення-виведення та сокети (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Низькорівневий мультиплексор готовності й інтринсики параметрів сокетів, що
підтримують `core.io.engine` (`epoll` на Linux, `kqueue` на macOS, IOCP + WinSock на Windows):

```verum
// Мультиплексор готовності
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Параметри сокетів
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Асинхронне введення-виведення сокетів через рушій
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Вбудований скриптинг (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Прив'язки інтерпретатора VBC хост-до-скрипту під ергономічним API
[`core.script`](/uk/docs/stdlib/script). Прикладний код повинен надавати перевагу
`core.script`; використовуйте ці інтринсики лише під час створення власних
хостових прив'язок. Компіляція вихідного коду потребує встановленого хука
компілятора (доступного в CLI та REPL); зрізані двійкові файли AOT без хука
компілятора повідомляють код помилки `4` (`compiler-unavailable`).

| Група | Типи / Функції |
|---|---|
| **Непрозорі дескриптори** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Рушій і пісочниця** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Обчислення та злінковані сесії** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` немає, `1` компіляція, `2` виконання, `3` точку входу не знайдено, `4` компілятор недоступний, `5` внутрішня) |
| **Інспектування результату** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` непрозорий), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Маршалінг колекцій** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Глобальні змінні й зворотні виклики** | З боку хоста: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. З боку скрипту: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Спільні світи** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Синхронізація (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Сирі примітиви WaitGroup:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Валідація — без пасток (повертає вердикт; пастки у стилі ChkRef —
// це перевірки в місцях розіменування, не цей API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Публічний міст алокації — API користувацьких вказівників над 32-байтовою
// моделлю AllocationHeader (size@0, align@4, generation@8, epoch@12,
// flags@20). Обидва рівні поділяють розмітку: AOT через середовище виконання
// verum_cbgr_*, інтерпретатор через побітово ідентичну реалізацію.
// Вирівнювання дотримується до 32 (степінь двійки); 0 = збій.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // не виконує дій для 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // зберігає min(old,new)

// Додаткові примітиви життєвого циклу та перевірок середовища виконання:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Текст (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Копія володіє своїми байтами UTF-8 та зберігає вбудовані нульові символи (NUL). Довжина рахується в байтах. Обидві операції приймають позичений текст, включно зі значеннями, створеними під час виконання.

| Операція | Результат |
| --- | --- |
| `text_capacity(&Text)` | Доступна для використання місткість сховища в байтах |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Подання сирих байтів і допоміжні функції життєвого циклу власного сховища |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` та `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Власний `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` та `(Char, Int)` для байтового зрізу |
| `char_encode_utf8(ch, buf)` | Кількість байтів UTF-8, записаних до змінюваного байтового зрізу |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Предикати класифікації символів Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Відображення регістру, налагоджувальне екранування та пошук загальної категорії Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Хуки паніки часу виконання та налагоджувального твердження з текстовим повідомленням |


### Рівень виконання (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true в інтерпретаторі VBC (Рівень 0); false в AOT
get_tier() -> UInt8             // 0 = інтерпретатор VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // підказка підвищення рівня
```

`get_tier()` повідомляє рівень виконання VBC/AOT (`0` для інтерпретатора VBC,
`3` для LLVM AOT); Verum компілюється в інтерпретатор VBC або нативний AOT без
JIT. Рівні безпеки посилань CBGR (`ExecutionTier`) — це окремий тип, визначений
у `core.runtime.env`.

---

## Низькорівневі операції (Кільце 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` розташовано в **Кільці 1 (`platform`)**, а не в Кільці 0,
оскільки виявлення апаратури взаємодіє з `core.sys` (наприклад,
`lowlevel.aarch64` перевіряє `core.sys.linux.auxv`). Архітектурно-специфічні
інтринсики в `x86_64`, `aarch64` і `kernel` мають анотацію `@llvm_only` і
недоступні в інтерпретаторі VBC; примітиви волатильних регістрів у `lowlevel.mmio`
підтримуються на обох рівнях.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Елемент | Сигнатура / Тип | Опис |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Переносимий знімок можливостей цільового CPU. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Максимальна ширина регістра SIMD цілі в бітах. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Бажана ширина регістра SIMD цілі в бітах. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Волатильні звернення до регістрів вводу-виводу з відображенням у пам'ять (MMIO)
та бар'єри пам'яті, спільні для bare-metal драйверів (`core.sys.mmio`) і
низькорівневої синхронізації. Як інтерпретатор, так і нативний AOT генерують
волатильні доступи ширини відповідного регістра (вказівники мають адресувати живе,
природно вирівняне сховище).

```verum
// Волатильні завантаження та збереження регістрів
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Бар'єри пам'яті (BarrierKind реекспортується через core.sys.mmio)
public type BarrierKind is
    | Compiler    // Лише запобігти перевпорядкуванню компілятором
    | Acquire     // Бар'єр завантаження
    | Release     // Бар'єр запису
    | AcqRel      // Acquire + release
    | SeqCst;     // Повна послідовна узгодженість

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Бар'єр синхронізації даних

@intrinsic("isb")
public fn isb();   // Бар'єр синхронізації інструкцій
```

На хостових цілях (інтерпретатор і AOT) `barrier(kind)` наразі є обгорткою без дії,
тоді як `volatile_load_acquire` / `volatile_store_release` і атомарні інтринсики
несуть явну семантику впорядкування; ядрові та вбудовані збірки поєднують
`volatile_*` із `dsb()` та `isb()`.


### `lowlevel/x86_64.vr` (лише x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Бітові маніпуляції
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Криптографічні
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Привілейовані та керування ядром
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Таймінг / серіалізація
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Введення/виведення через порти
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (лише aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Кожне поле можливості має префікс `has_`, включно з тими, що
// раніше скорочувалися тут; `sve_width` — єдиний UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // переносимий псевдонім
cpu_features() -> Aarch64CpuFeatures

// NEON (рухома кома)
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON (цілі числа)
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Скалярний добуток (із накопиченням: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Криптографічні
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Атомарні операції LSE
ldadd_i64 / swp_i64 / cas_i64

// Системні регістри та винятки
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Бар'єри пам'яті
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Кеш і TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Підказки
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Точки входу запуску
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Прологи / епілоги переривань та керування перериваннями
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Перехресні посилання {#cross-references}

- **[simd](/uk/docs/stdlib/simd)** — вищорівневі обгортки навколо SIMD-інтринсиків.
- **[math](/uk/docs/stdlib/math)** — шари libm, тензорів і GPU, побудовані на цих інтринсиках.
- **[mem](/uk/docs/stdlib/mem)** — CBGR використовує атомарні інтринсики та інтринсики пам'яті.
- **[sys](/uk/docs/stdlib/sys)** — інтринсики системних викликів забезпечують операції платформи.
- **[Мова → атрибути](/uk/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
