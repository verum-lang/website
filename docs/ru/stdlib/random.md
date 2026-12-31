---
sidebar_position: 9
title: random — криптостойкая (secure) и детерминированная (deterministic) случайность
description: "Криптографически стойкая системная энтропия (core.random.secure), отделённая по пути монтирования от воспроизводимых функциональных и императивных ГПСЧ и распределений вероятностей (core.random.deterministic)."
status: partial
status_detail: "Помощники системного CSPRNG (core.random.secure) и детерминированные ГПСЧ, распределения, перестановки и перемешивание (core.random.deterministic) покрыты под интерпретатором в наборах core-tests/random/{secure,deterministic} и core-tests/math/random; кросс-платформенный нативный паритет AOT продолжает отслеживаться."
locale: "ru"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/ru/docs/stdlib/random"
---

# `core.random` — криптографическая и детерминированная случайность {#core-random-cryptographic-and-deterministic-randomness}

`core.random` располагается на уровне **Ring 1.5 (byte-primitive)** и намеренно разделяет случайность на два подмодуля **без корневых реэкспортов**, заставляя каждого вызывающего явно указывать требуемую гарантию безопасности в строке `mount`:

## Выбор модуля случайности {#choosing-a-randomness-module}

| Модуль | Гарантия | Воспроизводимость по seed | Режим отказа | Для чего использовать |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Непредсказуемо для злоумышленника, наблюдавшего произвольное число предыдущих выводов (системный CSPRNG). | Нет | Отказобезопасное завершение (fail-closed): процесс завершается при сбое системной энтропии (никогда не откатывается к ГПСЧ). | Ключи, nonce, IV, соли, токены сессий, ослепление долей ключей, токены сброса пароля. |
| `core.random.deterministic` | Точное воспроизведение потока из явного seed `UInt64`; функциональные расщепляемые ключи для параллельных задач. | Да | Чистое вычисление (утверждения на недопустимых параметрах распределений). | Симуляции Монте-Карло, property-тесты, игры, перемешивания, воспроизводимая числовая выборка. |

:::warning{title="Правило выбора"}
Если злоумышленник не должен предсказать вывод, используйте `core.random.secure`. Если прогон должен воспроизводиться по seed, используйте `core.random.deterministic`. Наблюдение даже за несколькими выводами `XorShift128` или `PCG` раскрывает их внутреннее состояние — никогда не используйте `core.random.deterministic` для ключей, nonce, солей или токенов.
:::

## Быстрый старт {#quick-start}

Извлекайте непредсказуемые целые числа из системного CSPRNG через `core.random.secure` и создавайте воспроизводимые потоки по seed или независимые подпотоки PCG через `core.random.deterministic`:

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

## `core.random.secure` — системный CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure` заполняет байтовые буферы непосредственно из платформенного CSPRNG через `@intrinsic("random_u64")` (и операции VBC `RandomU64` / `RandomFloat` среды выполнения):

- **Linux:** прямой системный вызов `getrandom(2)` с повтором при `EINTR` (без libc).
- **macOS:** `getentropy(3)` через `libSystem`.
- **Windows:** `BCryptGenRandom` (интерпретатор) / `ProcessPrng` (нативный AOT).
- **Неподдерживаемые цели:** немедленное аварийное завершение процесса (никакого отката к часам или пользовательскому ГПСЧ).

Низкоуровневый код среды выполнения, которому требуется выборка в срез байтов с возвратом ошибки, использует `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Справочник по API `secure` {#secure-api-reference}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Перезаписывает все `buf.len()` байтов на месте свежими байтами системного CSPRNG. Списки нулевой длины игнорируются (используйте `List.from_elem(0_u8, n)`, а не только `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Перезаписывает размещённый на стеке байтовый массив фиксированного размера `buf.len()` байтами CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Перезаписывает любой изменяемый срез (или подсрез) байтов на месте свежими байтами системного CSPRNG. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Выделяет и возвращает новый `List<Byte>` из `n` байтов CSPRNG (возвращает пустой `List`, если `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Извлекает одно криптографически стойкое беззнаковое целое из системного CSPRNG. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Извлекает криптографически стойкое несмещённое целое равномерно в `[0, bound)` через выборку с отклонением (возвращает `0_u64`, если `bound <= 1_u64`). |

Высокоуровневые криптографические API (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) обращаются к CSPRNG внутри себя; вызывайте `core.random.secure` напрямую при конструировании пользовательских nonce, солей или токенов:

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

### Гарантии среды выполнения, аппаратной энтропии и проводного кодирования {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **Системные CSPRNG с аппаратной опорой:** платформенные CSPRNG обновляют состояние из аппаратных источников энтропии (RDRAND на x86, инструкции энтропии ARM и пулы прерываний ОС) и удовлетворяют требованиям NIST SP 800-90B.
- **Равномерные выборки с плавающей запятой IEEE 754:** выборки `RandomFloat` в среде выполнения вычисляют `(bits >> 11) * 2^-53` из 53 криптографических битов, поэтому каждое представимое двоично-рациональное значение на `[0.0, 1.0)` равномерно, а округление никогда не даёт `1.0`. Вычисление значений в заданном диапазоне проверяет числовые границы как в интерпретаторе, так и при нативном снижении AOT.
- **Контракт отказобезопасного завершения (fail-closed):** если системную энтропию получить не удалось, среда выполнения завершает процесс вместо возврата частичных или слабых байтов.
- **Проводной конверт VBC с экранированием `0xFF`:** `RandomU64` и `RandomFloat` кодируются внутри расширенного конверта опкодов с префиксом длины и экранированием `0xFF`, отклоняя лишние байты операндов и устаревшие неэкранированные опкоды до исполнения.

## `core.random.deterministic` — воспроизводимые ГПСЧ и распределения {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` написан на чистом Verum и поддерживает два стиля:

1. **Функциональные расщепляемые ключи (`RandomKey`)** — 128-битные ключи в стиле JAX, расщепляющиеся на независимые подключи для детерминированной параллельной выборки без разделяемого изменяемого состояния.
2. **Императивные генераторы с состоянием (`XorShift128`, `PCG`, `Rng`)** — изменяемые генераторы для последовательных циклов.

*(Внутри `RandomKey` и `XorShift128` используют приватную функцию перемешивания SplitMix64 для расширения seed и расщепления ключей; SplitMix64 является внутренним помощником и не входит в публичный API.)*

### Генераторы и ключи {#generators-and-keys}

#### `RandomKey` (функциональный 128-битный ключ) {#randomkey-functional-128-bit-key}

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Разворачивает 64-битный seed в 128-битный `RandomKey`. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Расщепляет ключ на два независимых подключа. Всегда расщепляйте перед выборкой; никогда не передавайте один и тот же ключ в две выборки. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Создаёт `n` независимых подключей (для параллельных воркеров или векторизованных выборок). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Детерминированно примешивает индекс шага или ID воркера в новый подключ. |

#### `XorShift128` (XorShift128+ с состоянием, период $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Инициализирует состояние по 64-битному seed. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Следующее 64-битное беззнаковое слово. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Равномерный `Float` на `[0.0, 1.0)` (53 бита). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | Равномерный `Float32` на `[0.0, 1.0)` (24 бита). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Несмещённое целое в `[0, bound)` через выборку с отклонением (возвращает `0`, если `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | Равномерный `Bool` из старшего бита. |

#### `PCG` (PCG-XSH-RR 32/64 с независимыми потоками) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Инициализирует поток PCG (`inc = (stream << 1) \| 1`). Различные идентификаторы `stream` порождают статистически независимые последовательности даже при одном и том же `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Следующий 32-битный перестановочный вывод. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 64-битное слово, собранное из двух выборок `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Равномерный `Float` на `[0.0, 1.0)`. |

#### `Rng` (императивная обёртка поверх `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` хранит `RandomKey` и автоматически расщепляет его при каждой выборке:

- Конструкторы: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Методы выборки: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Распределения вероятностей {#probability-distributions}

Все 17 функциональных семплеров распределений поглощают `RandomKey`:

| Функция | Сигнатура | Распределение и примечания |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Непрерывное равномерное на `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Непрерывное равномерное на `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Дискретное равномерное на `[0, bound)` через выборку с отклонением. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Дискретное равномерное на `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Стандартное нормальное $\mathcal{N}(0, 1)$ через преобразование Бокса–Мюллера. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Нормальное $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Нормальное с выборкой с отклонением на `[low, high]`; ограничивает последнюю выборку после `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Экспоненциальное с интенсивностью $\lambda$ (среднее $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Одиночное испытание, возвращающее `true` с вероятностью `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` независимых испытаний Бернулли. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Число неудач до первого успеха; проверяет `0.0 < p && p <= 1.0` (возвращает `0`, если `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Распределение Пуассона($\lambda$); алгоритм Кнута для $\lambda < 30$, нормальная выборка с отклонением для $\lambda \ge 30$; проверяет `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Гамма-распределение($\alpha, \beta$) по методам Аренса–Дитера ($\alpha < 1$) и Марсальи–Цана ($\alpha \ge 1$); проверяет `shape > 0.0 && rate > 0.0`. Названа `gamma_sample` во избежание конфликта с `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Бета-распределение($\alpha, \beta$) на `[0, 1]` из двух независимых гамма-выборок. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ через `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Распределение Стьюдента с $\nu$ степенями свободы. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Распределение Коши($x_0, \gamma$) через обратную функцию распределения. |

### Перемешивание, перестановки и выборка {#shuffling-permutations-and-sampling}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Равномерная перестановка Фишера–Йейтса для `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Перемешивание Фишера–Йейтса на месте. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Один равномерно выбранный элемент из `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` независимых выборок с возвращением. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` различных выборок через `permutation`; проверяет `n <= v.len()`. |

### Воспроизводимый пример Монте-Карло {#reproducible-monte-carlo-example}

Использование `RandomKey.fold_in` даёт каждому испытанию независимый подключ независимо от порядка выполнения или параллелизма:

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
    assert_eq(a, b);  // побитовая идентичность между запусками

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Никогда не используйте RandomKey повторно"}
Значения `RandomKey` — это детерминированные начальные состояния, а не изменяемые курсоры. Передача одного и того же ключа в две выборки (`uniform_01(key)` и `uniform_01(key)`) даёт одинаковые числа; всегда порождайте свежие подключи через `split()`, `split_n(n)` или `fold_in(tag)`.
:::

### Императивные многопоточные `PCG` и перемешивание через `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

При написании последовательных циклов или независимых потоков воркеров используйте `PCG` с различными идентификаторами `stream` либо `Rng` для автоматического управления расщеплением ключей:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Два независимых потока PCG от одного seed.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng с состоянием автоматически расщепляет внутренний RandomKey при каждой выборке.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — покрывает `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` и несмещённую `secure_range` под интерпретатором. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) и [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — покрывает `RandomKey`, `XorShift128`, многопоточный `PCG`, `Rng`, все семплеры распределений, перестановки, перемешивание и выборку под интерпретатором. |

## См. также {#see-also}

- [`core.id`](/ru/docs/stdlib/id) — генераторы идентификаторов UUID, ULID, NanoID и Snowflake.
- [`core.subtle`](/ru/docs/stdlib/subtle) — сравнение за постоянное время и затирание секретов.
- [`core.hash`](/ru/docs/stdlib/hash) — криптографические и некриптографические дайджесты.
- [`core.math`](/ru/docs/stdlib/math) — элементарные функции, константы и выборка тензоров.
