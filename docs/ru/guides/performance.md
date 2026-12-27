---
sidebar_position: 5
title: Производительность
description: Измерение, понимание и повышение производительности программ на Verum.
locale: "ru"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/ru/docs/guides/performance"
---

# Производительность {#performance}

Код на Verum быстр изначально (LLVM AOT, анализ ускользания CBGR) и при
точечных усилиях может быть сделан ещё быстрее. В этом руководстве описано,
как измерять и куда направлять эти усилия.

## Быстрый старт {#quick-start}

Явно повысьте параметры срезов или фиксированных массивов во внутреннем горячем
цикле до ссылок уровня Tier 1 `&checked`, чтобы анализ ускользания гарантировал
нулевые накладные расходы на проверки CBGR:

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

## Скорость Verum {#the-speed-of-verum}

Чего стоит ожидать «из коробки»:

| Нагрузка | Планка относительно C |
|---|---|
| Плотные числовые циклы | 1× — паритет |
| Структуры с множеством указателей | 1× — паритет (проверки CBGR устраняются анализом уровней) |
| Асинхронные / IO-серверы | сопоставимо с Rust tokio |
| Математические / тензорные операции | ≥1× с SIMD |
| Нагрузки с интенсивной аллокацией | класс Mimalloc |

Паритет с C — это планка приёмки для каждого класса нагрузок; бенчмарк ниже 1×
считается дефектом, подлежащим исправлению, а не публикуемым целевым ориентиром.
Результаты выше паритета заложены архитектурой там, где общепрограммная оптимизация
(слияние, девиртуализация, устранение проверок границ) видит больше, чем компилятор C.

Разброс внутри диапазона зависит от того, насколько хорошо анализ ускользания CBGR
продвигает ссылки в вашем конкретном коде.

## Сначала измеряйте {#measure-first}

```bash
verum bench                              # запустить все функции @bench
verum profile --cpu [file.vr]            # затраченное время компилятора
verum profile --memory [file.vr]         # уровни ссылок компилятора и статическая модель стоимости
verum profile --compilation [file.vr]    # тайминги по фазам компиляции
verum analyze --escape                   # отчёт о продвижении уровней ссылок
verum analyze --refinement               # покрытие уточнениями
verum build --timings                    # время компиляции по фазам
```

Пишите бенчмарки как функции `@bench` без аргументов (`verum bench`
обнаруживает их в каталогах `benches/`, `tests/` и `src/`):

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

`verum bench` вызывает каждую функцию `@bench` без аргументов на фазах
прогрева и измерения, вычисляя медиану и доверительные интервалы. (Для
программных измерительных обвязок прямо в коде вне `verum bench` модуль
`core.runtime.Bencher` предоставляет `Bencher.new()` и `.iter(...)`.)

Никогда не делайте микрооптимизации до профилирования. В частности:

- **Накладные расходы CBGR часто равны нулю** (продвинуто до `&checked T`).
- **LLVM агрессивно встраивает функции** при `[optimization] level = 3` (релизные сборки).
- **`Iterator.fold` в целом так же быстр, как рукописный цикл.**

## Топ-5 способов ускорения {#the-top-5-wins}

### 1. Включите релизный режим {#1-turn-on-release-mode}

```bash
verum build --release
```

Отладочные сборки по умолчанию в 2–20× медленнее. Это самое большое ускорение —
всегда измеряйте на релизных сборках.

### 2. Включите LTO в релизном профиле {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # меньше единиц трансляции = лучшее встраивание

[lto]
enabled = true
mode = "thin"          # или "full" ради лишнего процента ценой гораздо более долгой компиляции
```

`thin` LTO даёт большую часть эффекта примерно при ~2× времени компиляции по сравнению
с отсутствием LTO. `full` LTO добавляет ещё пару процентов при росте времени сборки в 5–10×.

### 3. Целевой процессор {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # для машин, на которых вы сами разворачиваете код
# или для конкретной базовой ISA:
target_cpu = "x86_64-v3"
```

`native` открывает AVX2 / AVX-512 / BMI / FMA и всё, что есть у целевой машины.
Для релизных бинарников, поставляемых на разнородное оборудование, используйте
`@multiversion` на горячих функциях (см. ниже).

### 4. Продвижение уровня CBGR {#4-cbgr-tier-promotion}

Если `verum analyze --escape` показывает низкий процент продвижения на горячей
функции, перепишите её так, чтобы компилятор мог доказать локальную область видимости.
Типичные причины ускользания:

- Сохранение ссылки в записи, которая переживает текущую область (используйте
  `Heap<T>` для владения или `Shared<T>` для совместного владения).
- Передача ссылки в непрозрачную функцию (компилятор не видит, что с ней происходит).
- Возврат ссылки из функции, все входные параметры которой переданы по значению
  (ссылке не от чего заимствовать время жизни).

После переписывания запросите `&checked T` явно — компилятор подтвердит, что
продвижение стало возможным.

### 5. Выберите правильную структуру данных {#5-choose-the-right-data-structure}

- **Линейный поиск при малом n**: `List<T>` обгоняет `Set<T>`, пока множество не
  достаточно велико, чтобы окупить хеширование. Практическое правило: при < 16 элементов
  предпочитайте `List`.
- **Упорядоченный обход + поиск**: `BTreeMap` вместо `Map`. Тот же компромисс
  O(log n) против O(1), что и в Rust.
- **Производитель/потребитель**: предпочитайте `channel` (MPSC) связке
  `Mutex<List<T>>` + `Condvar`.

## Точечные оптимизации {#targeted-optimisations}

### Явный SIMD через `core.simd` {#explicit-simd-via-core-simd}

Явный SIMD требует известной целевой платформы развёртывания. Запрос возможностей
CPU платформы не имеет исполняемой реализации, поэтому
`@cfg(target_has_feature("avx2"))` не может установить, поддерживает ли цель AVX2.
Выбирайте инструкции только тогда, когда целевая платформа гарантирует их наличие.

См. [`simd`](/ru/docs/stdlib/simd).

### Диспетчеризация CPU во время выполнения с `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Компиляция единственной версии"}

`@multiversion` требует как минимум одну именованную запись вида
`variant = "features"`; фронтенд регистрирует её варианты, но компилятор
эмиттирует единственное скомпилированное тело без диспетчеризации по CPUID
во время выполнения. Пишите реализацию по умолчанию так, чтобы она была
полной и корректной сама по себе, поскольку выполняется только эта версия.

:::

### `@inline(always)` и `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Используйте экономно — собственные эвристики LLVM очень хороши. Приберегите эти
атрибуты для мест, важность которых доказана профилированием.

### Подсказки развёртки и векторизации циклов {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // позиционное число N или @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // или позиционный @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Оптимизация под профиль (PGO) {#profile-guided-optimisation}

Оптимизация под профиль (`--pgo`) не поддерживается в `verum build`. Для релизных сборок используйте оптимизацию на этапе компоновки (LTO) и профили сборки:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` предоставляет `--release`, `--profile <NAME>`, `--lto thin|full` и флаги инспекции `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); ни `--pgo`, ни `--opt-level` в командной строке не принимаются.

## Память и аллокации {#memory-allocation}

### Используйте `Shared<T>` / `Heap<T>` осознанно {#use-shared-heap-deliberately}

Каждый вызов `Heap.new` / `Shared.new` — это аллокация. Для горячего пути,
создающего множество короткоживущих значений в куче, рассмотрите:

1. **Локальный буфер**, переиспользуемый между итерациями.
2. **Арену** (`core.mem.arena.GenerationalArena`) — необобщённую байтовую
   арену с монотонной выдачей (bump), ростом через закреплённые фрагменты
   и массовым сбросом за O(1).

### Предпочитайте `&[T]` вместо `List<T>` в параметрах {#prefer-t-over-list-in-parameters}

Приём `&List<T>` требует от вызывающего именно конкретный `List`; приём `&[T]`
более универсален и позволяет передать срез, массив или поддиапазон `List`.

### Выделяйте память заранее, когда размер известен {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

или:

```verum
let out: List<_> = iter.map(transform).collect();   // также выделяет размер через size_hint()
```

Вторая форма может быть эквивалентна, если итератор даёт точную оценку размера.
Профилируйте оба варианта.

## Производительность асинхронного кода {#async-performance}

### Не делайте `await` под защитой `Mutex` {#don-t-await-inside-a-mutex-guard}

Вызов `core.sync.mutex.Mutex.lock()` синхронен и блокирует поток ОС.
Удерживание его `MutexGuard` через точку `.await` блокирует рабочий поток
и сериализует остальные задачи. Соберите необходимые данные, освободите
защитник и только затем выполните `await`:

```verum
// Не рекомендуется
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // блокирует рабочий поток через .await
guard.commit(data);

// Рекомендуется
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

### Используйте `spawn_blocking` для CPU-нагруженных задач {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Резервирует поток пула, чтобы асинхронный исполнитель продолжал обрабатывать
остальные задачи.

### Выбирайте подходящий исполнитель {#pick-the-right-executor}

Настраивайте асинхронный планировщик в секции `[runtime].async_scheduler`
файла `verum.toml`. По умолчанию используется `work_stealing` (также
доступен `multi_threaded`). Для однопоточных нагрузок, чувствительных к
задержкам (игры, GUI, встраиваемые системы), выбирайте `single_threaded` — он
убирает накладные расходы межпоточной синхронизации при каждом пробуждении
задачи.

## Производительность верификации {#verification-performance}

### Кэшируйте SMT-доказательства {#cache-smt-proofs}

Включено по умолчанию — результаты индексируются по SMT-LIB-отпечатку
обязательства. Между сборками типичен уровень попаданий ~85%. Проверить:

```bash
verum smt-stats
```

### Избегайте неограниченных кванторов {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` заставляет решатель синтезировать триггеры.
По возможности ограничивайте квантор: `forall x in 0..n. P(x)`.

### Отражайте общие предикаты {#reflect-common-predicates}

Вместо дублирования 10-строчного предиката в 50 разных уточнениях вынесите его
в отражённую (reflected) функцию. Решатель переиспользует аксиому во всех обязательствах.

## Скорость компиляции {#compile-time-performance}

Если `verum build` медленный на чистых сборках:

```toml
[profile.dev]
codegen_units = 256      # больше параллелизма
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` показывает, куда уходит время. Типичные горячие точки:

- Семантический анализ и анализ ускользания CBGR в коде с обилием обобщений.
- Формальная верификация, когда многие функции с `@verify(formal)` несут
  крупные обязательства.
- Нативное понижение AOT (из VBC в LLVM) при `lto = "full"`.

## См. также {#see-also}

- **[intrinsics](/ru/docs/stdlib/intrinsics)** — низкоуровневые примитивы
  производительности.
- **[simd](/ru/docs/stdlib/simd)** — переносимая векторизация.
- **[Устранение неполадок](/ru/docs/guides/troubleshooting)** — когда производительность
  катастрофически низкая.
- **[Архитектура → уровни выполнения](/ru/docs/architecture/runtime-tiers)**
  — модель исполнения интерпретатор / AOT, уровни безопасности CBGR и
  пять профилей рантайма.
