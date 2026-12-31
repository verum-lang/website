---
sidebar_position: 9
title: "random — захищена та детермінована"
description: "Криптографічно стійка ентропія ОС (core.random.secure), відокремлена за шляхом підключення від відтворюваних функційних і станових ГПВЧ та розподілів імовірностей (core.random.deterministic)."
status: partial
status_detail: "Помічники CSPRNG ОС (core.random.secure) та детерміновані ГПВЧ, розподіли, перестановки й перемішування (core.random.deterministic) покриті в інтерпретаторі наборами core-tests/random/{secure,deterministic} і core-tests/math/random; кросплатформний нативний паритет AOT залишається на відстеженні."
locale: "uk"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/uk/docs/stdlib/random"
---

# `core.random` — криптографічна та детермінована випадковість {#core-random-cryptographic-and-deterministic-randomness}

`core.random` розташований на **Рівні 1.5 (byte-primitive)** і навмисно розділяє випадковість на два підмодулі **без кореневих реекспортів**, змушуючи кожного викликача декларувати свою гарантію безпеки в рядку `mount`:

## Вибір модуля випадковості {#choosing-a-randomness-module}

| Модуль | Гарантія | Ініціалізується зерном / відтворюваний | Режим відмови | Для чого використовувати |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Непередбачуваність для зловмисника, який спостерігав довільну кількість попередніх виходів (CSPRNG ОС). | Ні | Fail-closed: процес завершується, якщо ентропія ОС недоступна (ніколи не переходить на ГПВЧ). | Ключі, nonce, IV, солі, токени сесій, осліплення обміну ключами, токени скидання пароля. |
| `core.random.deterministic` | Точне відтворення потоку з явного зерна `UInt64`; функційні розщеплювані ключі для паралельних завдань. | Так | Чисте обчислення (перевірки `assert` на некоректних параметрах розподілу). | Симуляції Монте-Карло, тести властивостей, ігри, перемішування, відтворюване чисельне семплювання. |

:::warning{title="Правило вибору"}
Якщо зловмисник не повинен передбачити вивід — використовуйте `core.random.secure`. Якщо запуск має відтворюватися із зерна — використовуйте `core.random.deterministic`. Спостереження лише кількох виходів `XorShift128` або `PCG` розкриває їхній внутрішній стан — ніколи не використовуйте `core.random.deterministic` для ключів, nonce, солей або токенів.
:::

## Швидкий старт {#quick-start}

Отримуйте непередбачувані цілі числа з CSPRNG ОС через `core.random.secure` та створюйте відтворювані потоки із зерном або незалежні підпотоки PCG через `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG операційної системи {#core-random-secure-operating-system-csprng}

`core.random.secure` заповнює буфери байтів безпосередньо з платформного CSPRNG через `@intrinsic("random_u64")` (та операції VBC середовища виконання `RandomU64` / `RandomFloat`):

- **Linux:** прямий системний виклик `getrandom(2)` із повтором при `EINTR` (без libc).
- **macOS:** `getentropy(3)` через `libSystem`.
- **Windows:** `BCryptGenRandom` (інтерпретатор) / `ProcessPrng` (нативний AOT).
- **Непідтримувані платформи:** негайне аварійне завершення процесу (без резервних варіантів від годинника або в просторі користувача).

Низькорівневий код часу виконання, якому потрібне зчитування зрізу байтів із можливою помилкою, використовує `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Довідник захищеного API {#secure-api-reference}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Перезаписує всі `buf.len()` байтів на місці свіжими байтами CSPRNG ОС. Списки нульової довжини є порожньою операцією (використовуйте `List.from_elem(0_u8, n)`, а не саме лише `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Перезаписує виділений на стеку байтовий масив фіксованого розміру `buf.len()` байтами CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Перезаписує будь-який змінюваний зріз (або підзріз) байтів на місці свіжими байтами CSPRNG ОС. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Виділяє та повертає новий `List<Byte>` із `n` байтів CSPRNG (повертає порожній `List`, коли `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Отримує одне криптографічно стійке беззнакове ціле з CSPRNG ОС. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Отримує криптографічно стійке, незміщене ціле рівномірно в `[0, bound)` методом вибірки з відхиленням (повертає `0_u64`, якщо `bound <= 1_u64`). |

Високорівневі криптографічні API (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) беруть випадковість із CSPRNG внутрішньо; викликайте `core.random.secure` безпосередньо при конструюванні власних nonce, солей або токенів:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Гарантії середовища виконання, апаратної ентропії та мережевого кодування {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **Апаратно підкріплені CSPRNG ОС:** платформні CSPRNG поповнюють зерно з апаратних джерел ентропії (RDRAND на x86, інструкції ентропії ARM і пули переривань ОС) та відповідають вимогам NIST SP 800-90B.
- **Рівномірні вибірки IEEE 754 з рухомою комою:** вибірки `RandomFloat` у середовищі виконання обчислюють `(bits >> 11) * 2^-53` із 53 криптографічних бітів, тож кожне подаване двійково-раціональне значення у `[0.0, 1.0)` рівноймовірне, а округлення ніколи не дає `1.0`. Масштабовані за діапазоном вибірки перевіряють числові межі як в інтерпретаторі, так і в нативному пониженні AOT.
- **Контракт fail-closed:** якщо ентропію ОС неможливо отримати, середовище виконання завершує роботу замість повернення часткових або слабких байтів.
- **Мережева оболонка VBC з екрануванням `0xFF`:** `RandomU64` і `RandomFloat` кодуються всередині розширеної оболонки опкодів із префіксом довжини та екрануванням `0xFF`, відхиляючи хвостові байти операндів і застарілі неекрановані опкоди перед виконанням.

## `core.random.deterministic` — відтворювані ГПВЧ і розподіли {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` написано чистим Verum і він підтримує два стилі:

1. **Функційні розщеплювані ключі (`RandomKey`)** — 128-бітні ключі в стилі JAX, які розщеплюються на незалежні підключі для детермінованого паралельного семплювання без спільного змінюваного стану.
2. **Імперативні станові генератори (`XorShift128`, `PCG`, `Rng`)** — змінювані генератори для послідовних циклів.

*(Внутрішньо `RandomKey` і `XorShift128` використовують приватну функцію перемішування SplitMix64 для розширення зерна та розщеплення ключів; SplitMix64 є внутрішнім помічником і не є публічним типом.)*

### Генератори та ключі {#generators-and-keys}

#### `RandomKey` (функційний 128-бітний ключ) {#randomkey-functional-128-bit-key}

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Розширює 64-бітне зерно у 128-бітний `RandomKey`. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Розщеплює на два незалежні підключі. Завжди розщеплюйте перед вибіркою; ніколи не передавайте один ключ до двох вибірок. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Породжує `n` незалежних підключів (для паралельних воркерів або векторизованих вибірок). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Детерміновано домішує індекс кроку або ідентифікатор воркера в новий підключ. |

#### `XorShift128` (становий XorShift128+, період $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Ініціалізує стан із 64-бітного зерна. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Наступне 64-бітне беззнакове слово. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Рівномірне `Float` у `[0.0, 1.0)` (53 біти). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | Рівномірне `Float32` у `[0.0, 1.0)` (24 біти). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Незміщене ціле у `[0, bound)` методом вибірки з відхиленням (повертає `0`, якщо `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | Рівномірне `Bool` зі старшого біта. |

#### `PCG` (PCG-XSH-RR 32/64 із незалежними потоками) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Ініціалізує потік PCG (`inc = (stream << 1) \| 1`). Різні ідентифікатори `stream` породжують статистично незалежні послідовності навіть для того самого `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Наступний 32-бітний переставлений вивід. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 64-бітне слово, складене з двох викликів `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Рівномірне `Float` у `[0.0, 1.0)`. |

#### `Rng` (імперативна обгортка поверх `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` обгортає `RandomKey` й автоматично розщеплює його на кожній вибірці:

- Конструктори: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Методи семплювання: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Розподіли імовірностей {#probability-distributions}

Усі 17 функційних семплерів розподілів споживають `RandomKey`:

| Функція | Сигнатура | Розподіл і примітки |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Неперервний рівномірний на `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Неперервний рівномірний на `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Дискретний рівномірний на `[0, bound)` через вибірку з відхиленням. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Дискретний рівномірний на `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Стандартний нормальний $\mathcal{N}(0, 1)$ через перетворення Бокса–Мюллера. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Нормальний $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Нормальний на `[low, high]` через вибірку з відхиленням; обмежує фінальну вибірку після `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Експоненційний з інтенсивністю $\lambda$ (середнє $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Одне випробування, що повертає `true` з імовірністю `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` незалежних випробувань Бернуллі. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Невдачі до першого успіху; перевіряє `0.0 < p && p <= 1.0` (повертає `0`, коли `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Пуассона($\lambda$); алгоритм Кнута для $\lambda < 30$, нормальне відхилення для $\lambda \ge 30$; перевіряє `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Гамма($\alpha, \beta$) через Аренса–Дітера ($\alpha < 1$) і Марсальї–Цанга ($\alpha \ge 1$); перевіряє `shape > 0.0 && rate > 0.0`. Названо `gamma_sample`, щоб уникнути колізії з `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Бета($\alpha, \beta$) на `[0, 1]` із двох незалежних гамма-вибірок. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ через `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Стьюдента $t$ із $\nu$ ступенями свободи. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Коші($x_0, \gamma$) через обернену функцію розподілу. |

### Перемішування, перестановки та вибірки {#shuffling-permutations-and-sampling}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Рівномірна перестановка Фішера–Єйтса діапазону `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Перемішування Фішера–Єйтса на місці. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Один рівномірно вибраний елемент із `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` незалежних вибірок із поверненням. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` різних вибірок через `permutation`; перевіряє `n <= v.len()`. |

### Відтворюваний приклад Монте-Карло {#reproducible-monte-carlo-example}

Використання `RandomKey.fold_in` дає кожному випробуванню незалежний підключ незалежно від порядку виконання чи паралелізму:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // побітово ідентичні між запусками

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Ніколи не використовуйте RandomKey повторно"}
Значення `RandomKey` — це детерміновані зерна, а не змінювані курсори. Передавання того самого ключа до двох вибірок (`uniform_01(key)` і `uniform_01(key)`) дає однакові числа; завжди виводьте свіжі підключі за допомогою `split()`, `split_n(n)` або `fold_in(tag)`.
:::

### Імперативне багатопотокове перемішування `PCG` та `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Під час написання послідовних циклів або незалежних потоків воркерів використовуйте `PCG` із різними ідентифікаторами `stream` або `Rng` для автоматичного керування розщепленням ключів:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Два незалежні потоки PCG з одного зерна.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Становий Rng автоматично розщеплює свій внутрішній RandomKey на кожній вибірці.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — охоплює `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` та незміщену `secure_range` під інтерпретатором. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) і [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — охоплює `RandomKey`, `XorShift128`, багатопотоковий `PCG`, `Rng`, усі семплери розподілів, перестановки, перемішування та вибірки під інтерпретатором. |

## Див. також {#see-also}

- [`core.id`](/uk/docs/stdlib/id) — генератори ідентифікаторів UUID, ULID, NanoID і Snowflake.
- [`core.subtle`](/uk/docs/stdlib/subtle) — порівняння за сталий час і занулення секретів.
- [`core.hash`](/uk/docs/stdlib/hash) — криптографічні та некриптографічні дайджести.
- [`core.math`](/uk/docs/stdlib/math) — елементарні функції, константи та семплювання тензорів.
