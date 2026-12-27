---
sidebar_position: 5
title: "Продуктивність"
description: "Вимірювання, розуміння та підвищення продуктивності Verum."
locale: "uk"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/uk/docs/guides/performance"
---

# Продуктивність {#performance}

Код на Verum швидкий уже з коробки (LLVM AOT, аналіз втечі (escape analysis) у CBGR) і
піддається подальшому прискоренню за допомогою точкових оптимізацій. Цей посібник
пояснює, як вимірювати продуктивність і куди спрямовувати зусилля.

## Швидкий старт {#quick-start}

Явно підвищуйте параметри зрізів або масивів фіксованого розміру в гарячих
внутрішніх циклах до посилань рівня 1 `&checked`, щоб аналіз втечі (escape analysis)
гарантував нульові накладні витрати на перевірки CBGR:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Швидкість Verum {#the-speed-of-verum}

Очікуваний рівень із коробки:

| Навантаження | Орієнтир відносно C |
|---|---|
| Щільні числові цикли | 1× — паритет |
| Структури з інтенсивними вказівниками | 1× — паритет (перевірки CBGR усуваються аналізом рівнів) |
| Асинхронні / IO-сервери | співмірно з Rust tokio |
| Математичні / тензорні операції | ≥1× із SIMD |
| Навантаження з інтенсивними алокаціями | класу Mimalloc |

Паритет із C є приймальною планкою для кожного класу навантажень — бенчмарк,
що показує менше 1×, вважається дефектом, який потрібно закрити, а не
опублікованим орієнтиром. Результати вище паритету є цільовим наміром там, де
оптимізація на рівні всієї програми (злиття, девіртуалізація, усунення перевірок
меж) бачить більше, ніж здатен побачити компілятор C.

Коливання в межах діапазону залежать від того, наскільки ефективно аналіз втечі (escape analysis)
CBGR підвищує рівень посилань саме у вашому коді.

## Спочатку вимірюйте {#measure-first}

```bash
verum bench                              # запустити всі функції @bench
verum profile --cpu [file.vr]            # витрачений час компіляції
verum profile --memory [file.vr]         # рівні посилань компілятора та статична модель вартості
verum profile --compilation [file.vr]    # таймінги компіляції по фазах
verum analyze --escape                   # звіт про підвищення рівнів посилань
verum analyze --refinement               # покриття уточненнями
verum build --timings                    # час компіляції по фазах
```

Пишіть бенчмарки як функції `@bench` без аргументів (їх виявляє
`verum bench` у `benches/`, `tests/` та `src/`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` викликає кожну функцію `@bench` без аргументів у фазах
прогріву й вимірювання та обчислює медіану й довірчі інтервали. (Для
програмних вимірювальних циклів у коді поза `verum bench` модуль
`core.runtime.Bencher` надає `Bencher.new()` та `.iter(...)`.)

Ніколи не вдавайтеся до мікрооптимізацій до профілювання. Зокрема:

- **Накладні витрати CBGR часто дорівнюють нулю** (посилання підвищується до `&checked T`).
- **LLVM агресивно вбудовує функції (inlining)** при `[optimization] level = 3` (релізні збірки).
- **`Iterator.fold` зазвичай настільки ж швидкий, як і написаний вручну цикл.**

## Топ-5 способів прискорення {#the-top-5-wins}

### 1. Увімкніть режим релізу {#1-turn-on-release-mode}

```bash
verum build --release
```

Збірки за замовчуванням у режимі зневадження у 2–20 разів повільніші. Це найбільший
одиночний приріст — завжди вимірюйте продуктивність на релізних збірках.

### 2. Увімкніть LTO у профілі release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # менше одиниць трансляції = кращий інлайнінг

[lto]
enabled = true
mode = "thin"          # або "full" для ще одного відсотка за значно вищої вартості компіляції
```

`thin` LTO дає більшу частину виграшу приблизно за подвійний час компіляції
порівняно з вимкненим LTO. `full` LTO додає ще кілька відсотків за ціною часу компіляції у 5–10 разів більшого.

### 3. Цільовий процесор {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # для машин, на яких розгортатимете
# або для конкретної базової архітектури ISA:
target_cpu = "x86_64-v3"
```

`native` розблоковує AVX2 / AVX-512 / BMI / FMA й усе, що підтримує цільовий процесор.
Для релізних бінарників, які постачаються на різнорідне обладнання, використовуйте
`@multiversion` на гарячих функціях (див. нижче).

### 4. Підвищення рівня посилань CBGR {#4-cbgr-tier-promotion}

Якщо `verum analyze --escape` показує низьку частку підвищень у гарячій
функції, перепишіть її так, щоб компілятор міг довести локальність області дії.
Типові причини втечі (escape):

- Збереження посилання в записі, який переживає область дії (використовуйте
  `Heap<T>` для володіння або `Shared<T>` для спільного доступу).
- Передача посилання до непрозорої функції (компілятор не бачить,
  що з ним відбувається).
- Повернення посилання з функції, усі вхідні параметри якої є значеннями з володінням
  (посиланню немає з чого позичати).

Після переписування явно запитайте `&checked T` — компілятор
підтвердить, що підвищення рівня стало можливим.

### 5. Обирайте правильну структуру даних {#5-choose-the-right-data-structure}

- **Лінійний пошук на малих n**: `List<T>` перемагає `Set<T>`, доки множина
  не стане достатньо великою, щоб амортизувати хешування. Орієнтир: при < 16 елементів
  надавайте перевагу `List`.
- **Впорядкована ітерація + пошук**: `BTreeMap` замість `Map`. Той самий компроміс
  O(log n) проти O(1), що й у Rust.
- **Виробник/споживач**: віддавайте перевагу `channel` (MPSC) над `Mutex<List<T>>`
  + `Condvar`.

## Цільові оптимізації {#targeted-optimisations}

### Явний SIMD через `core.simd` {#explicit-simd-via-core-simd}

Явний SIMD потребує відомої цільової платформи розгортання. Платформний запит
можливостей CPU не має виконуваної реалізації, тож
`@cfg(target_has_feature("avx2"))` не може гарантувати, що цільова платформа
підтримує AVX2. Обирайте інструкції лише тоді, коли платформа розгортання їх гарантує.

Див. [`simd`](/uk/docs/stdlib/simd).

### Диспетчеризація CPU під час виконання з `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Компіляція єдиної версії"}

`@multiversion` вимагає щонайменше одного іменованого запису
`variant = "features"`; його варіанти фіксуються фронтендом, проте
компілятор генерує єдине скомпільоване тіло без диспетчеризації через CPUID
під час виконання. Пишіть реалізацію за замовчуванням так, щоб вона була
повною та коректною сама по собі, оскільки виконується лише ця версія.

:::

### `@inline(always)` і `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Застосовуйте ощадливо — власні евристики LLVM дуже сильні. Залишайте ці
атрибути для випадків, важливість яких підтвердило профілювання.

### Підказки для розгортання циклів і векторизації {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // позиційна кількість N або @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // або позиційно @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Профільно-керована оптимізація (PGO) {#profile-guided-optimisation}

Профільно-керована оптимізація (`--pgo`) не підтримується в `verum build`. Для релізних збірок натомість використовуйте оптимізацію під час компонування (LTO) та профілі збірки:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` надає `--release`, `--profile <NAME>`, `--lto thin|full` і прапорці інспекції `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); ані `--pgo`, ані `--opt-level` у командному рядку не приймаються.

## Пам’ять / алокації {#memory-allocation}

### Використовуйте `Shared<T>` / `Heap<T>` свідомо {#use-shared-heap-deliberately}

Кожен виклик `Heap.new` / `Shared.new` — це алокація. На гарячому шляху,
який створює багато короткоживучих значень у купі, розгляньте:

1. **Локальний буфер**, що повторно використовується між ітераціями.
2. **Арену** (`core.mem.arena.GenerationalArena`) — неузагальнену
   байтову bump-арену з чанковим закріпленим зростанням і масовим скиданням за O(1).

### Віддавайте перевагу `&[T]` перед `List<T>` у параметрах {#prefer-t-over-list-in-parameters}

Параметр `&List<T>` вимагає від викликувача мати конкретний `List`; параметр
`&[T]` загальніший і дає змогу передати зріз, масив або піддіапазон `List`.

### Виділяйте пам’ять наперед, коли розмір відомий {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

проти:

```verum
let out: List<_> = iter.map(transform).collect();   // також коректно визначає розмір через size_hint()
```

Другий варіант може бути еквівалентним, якщо ітератор дає точну підказку розміру.
Профілюйте обидва.

## Асинхронна продуктивність {#async-performance}

### Не робіть `await` усередині охоронця `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` є синхронним і блокує потік ОС. Утримування
його `MutexGuard` крізь точку `.await` блокує робочий потік і серіалізує
інші задачі. Зберіть потрібні дані, звільніть охоронець і лише тоді робіть
`await`:

```verum
// Не варто
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // блокує робочий потік крізь .await
guard.commit(data);

// Варто
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Використовуйте `spawn_blocking` для CPU-навантажень {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Резервує потік із пулу потоків, щоб асинхронний виконавець міг і далі
обробляти інші задачі.

### Обирайте відповідний виконавець {#pick-the-right-executor}

Налаштуйте асинхронний планувальник у секції `[runtime].async_scheduler` у
`verum.toml`. Типовим є `work_stealing` (також доступний `multi_threaded`).
Для чутливих до затримок однопотокових навантажень (ігри, графічні
інтерфейси, вбудовані системи) оберіть `single_threaded` — це прибирає
накладні витрати міжпотокової синхронізації при кожному пробудженні задачі.

## Продуктивність верифікації {#verification-performance}

### Кешуйте SMT-доведення {#cache-smt-proofs}

Увімкнено за замовчуванням — результати індексуються за відбитком зобов’язання
у форматі SMT-LIB. Типовий показник влучань між збірками становить ~85%. Перевірка:

```bash
verum smt-stats
```

### Уникайте необмежених кванторів {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` змушує солвер синтезувати тригери.
Коли це можливо, обмежуйте квантор: `forall x in 0..n. P(x)`.

### Рефлектуйте спільні предикати {#reflect-common-predicates}

Замість того щоб вбудовувати 10-рядковий предикат у 50 різних уточнень,
винесіть його в рефлектовану функцію. Солвер повторно використовує аксіому між
різними зобов’язаннями.

## Швидкість компіляції {#compile-time-performance}

Якщо `verum build` повільний на чистих збірках:

```toml
[profile.dev]
codegen_units = 256      # більше паралелізму
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` показує, куди витрачається час. Типові вузькі місця:

- Семантичний аналіз та аналіз втечі CBGR у коді з великою кількістю дженериків.
- Формальна верифікація, коли багато функцій із `@verify(formal)` мають
  громіздкі зобов’язання.
- Нативне зниження AOT (з VBC до LLVM), коли LTO встановлено в `full`.

## Дивіться також {#see-also}

- **[intrinsics](/uk/docs/stdlib/intrinsics)** — низькорівневі примітиви
  продуктивності.
- **[simd](/uk/docs/stdlib/simd)** — портативна векторизація.
- **[Усунення несправностей](/uk/docs/guides/troubleshooting)** — коли продуктивність
  катастрофічно низька.
- **[Архітектура → рівні виконання](/uk/docs/architecture/runtime-tiers)**
  — модель виконання інтерпретатор / AOT, рівні безпеки CBGR та
  п’ять профілів середовища виконання.
