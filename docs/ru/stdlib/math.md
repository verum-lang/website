---
sidebar_position: 1
title: math
description: "Многослойный математический стек — libm, linalg, calculus, тензоры, автодифференцирование, нейросети, SSM, агенты, чистая математика."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят для core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), тогда как поддеревья научных вычислений (включая advanced, autodiff, checked, complex, internal, tensor), нейросетей/SSM/агентов, чистой математики и ∞-топосов (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) и основополагающих фреймворков (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) имеют частичное покрытие в интерпретаторе; нативный паритет AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/ru/docs/stdlib/math"
---

# `core.math` — Математика {#core-math-mathematics}

`core.math` — многослойная математическая библиотека Verum: 10-слойный стек
научных вычислений наряду с ветвью чистой математики, ∞-топосов и
основополагающих фреймворков. Полностью без libm — каждая скалярная,
трансцендентная и линейно-алгебраическая процедура реализована на Verum поверх
интринсиков CPU.

- **Слои колец** (`core/rings.toml`):
  - **Ring 2 (`data`)**: базовый математический стек (`core.math` и
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: подмодули, связывающие математику с рантаймом и
    векторными примитивами (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: внешние каталоги аксиом фреймворков и
    самораспознавание (`core.math.frameworks`, `core.math.foundations`).
- **Пути монтирования:** `core.math` реэкспортирует часто используемые элементы
  со слоёв 0–7, либо импортируйте отдельные подмодули напрямую (например,
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` или `core.math.frameworks`).
- **Когда выбирать `core.math` или альтернативы:** используйте `core.math.simple`
  для удобных вспомогательных средств работы с тензорами и обучения,
  `core.math.advanced` — для явного разбиения на блоки (tiling), буферов и
  пользовательских ядер CPU, `core.simd` — для низкоуровневых переносимых
  дорожек SIMD, и `core.random` — для скалярной генерации псевдослучайных или
  криптографически стойких случайных чисел.

## Выбор области `core.math` {#choosing-a-math-domain}

| Задача | С чего начать | Кольцо | Типичные точки входа |
|---|---|---|---|
| Скалярная математика, целочисленная арифметика, большие целые, битовые векторы | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, деление по Евклиду/с округлением вниз/вверх |
| Векторы, матрицы, разложения, численный анализ | `linalg`, `calculus`, `complex` | Ring 2 | Матричные операции, транспонирование, численное интегрирование и дифференцирование |
| Тензоры, автодифференцирование, нейросети, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, прямое/обратное автодифференцирование, слои |
| Распределённые коллективные операции и векторный ГПСЧ | `distributed`, `random_vec` | Ring 3 | Метаданные коллективных операций, разделяемый векторный ГСЧ |
| Чистая математика, HoTT/кубическая теория, ∞-топосы и аксиомы фреймворков | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Пути, расслоения, эпистемические теории, OWL 2 FS |

## Быстрый старт {#quick-start}

Монтируйте нужный подмодуль напрямую — здесь `core.math.integers` для деления по Евклиду и с округлением вниз, а также операций теории чисел:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Статус модулей {#module-status}

Каждый прошедший аудит модуль `core.math.*` отслеживает соответствие в `core-tests/math/`
согласно [общему соглашению о статусах](./status-convention.md#status-keywords):

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — варианты `DivMode`, деление по Евклиду/с округлением вниз/вверх, НОД/НОК и модульная арифметика |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — конструирование `RandomKey` и операции с разделяемыми ключами ГПСЧ |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` и примитивы состояния агента |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — беззнаковая арифметика произвольной точности `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — конструкторы и операции битовых векторов фиксированной ширины |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — транспонирование матриц и интерфейс данных линейной алгебры |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — интерфейс `OttType` наблюдательной теории типов |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — варианты и теги стратификации MSFS `Stratum` |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — байтовые диапазоны, целочисленные носители, владение хранилищем, приведения типов, шаговые представления и границы в интерпретаторе и AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — побитово точные сравнения для `exp`, `exp2`, `expm1`, `ln` и `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — подмножество прямого и обратного автоматического дифференцирования |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — типы и метаданные коллективных коммуникаций |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — знаковые экстремумы, совпадения и модули величин в интерпретаторе и AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` и операции с проверкой и насыщением для `Int64` |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — конечные категории, объекты, морфизмы и поиск композиции |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — дифференцируемые носители, дескрипторы GPU, нейросетевой протокол `Module`, примитивы RAG/guardrail/SSM и векторный ГПСЧ |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Наборы чистой математики, ∞-топосов и теории категорий в [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math), охватывающие алгебраические/топологические/аналитические структуры, пути HoTT и кубической теории, когезивные модальности, расширения Кана, свёртку Дэя, матрицы плотности квантовой логики, протоколы симплициальных/модельных/∞-категорий/∞-топосов, сигма-алгебры Жири, синтетическую дифференциальную геометрию и свидетели носителей эпистемических структур, Diakrisis и MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Наборы носителей аксиом фреймворков в [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks), охватывающие классификацию катастроф, эпистемические теги, сорта и счётчики OWL 2 FS, уникальность канонического реестра фреймворков и категориальные/геометрические протоколы свидетелей |

## Обзор слоёв {#layer-overview}

Плоские подмодули в `core/math/` представляют собой отдельные файлы `.vr` (без
завершающего `/`); подкаталогами являются только `frameworks/`, `foundations/`,
`rich_s/` и `s_definable/`.

```text
Слой 9   Агенты, барьеры и RAG                  agent  guardrails  rag
Слой 8   Модели пространства состояний и распр. ssm  distributed (Ring 3)
Слой 7   Нейронные сети                         nn
Слой 6   Автоматическое дифференцирование       differentiable  autodiff
Слой 5   GPU / ускорители                       gpu
Слой 4   Тензорная система                      tensor
Слой 3   Численный анализ и векторный ГСЧ       calculus  random_vec (Ring 3)  (скалярный ПГСЧ: core.random.deterministic)
Слой 2   Линейная алгебра (в стиле BLAS)        linalg
Слой 1   Скалярная математика                   constants  elementary  hyperbolic  special
Слой 0   Основа                                 ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Чистая математика:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Основания ∞-топосов:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Пакеты оснований и фреймворков:** подкаталоги `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, а также модули Diakrisis и MSFS
верхнего уровня (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Прочие:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Слой 0 — Основа {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Функции декомпозиции возвращают записи с тремя публичными полями. `sign`
имеет значение `true` при отрицательном знаковом бите. `exponent` — беззнаковое
смещённое поле порядка. `mantissa` содержит сохранённые биты дробной части.
Соответствующая функция композиции принимает показанный ниже тип-запись.

| Формат | Декомпозиция | Запись | Композиция |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` и `classify_f32` различают ноль, субнормальные, нормальные,
бесконечные значения и NaN. Модуль также предоставляет соответствующие
предикаты, а также `signbit` и `copysign`. Для binary64 функции `next_up`
и `next_down` возвращают соседнее представимое значение в выбранном
направлении. `ulp_distance` подсчитывает число представимых шагов, считает оба
нуля со знаком равными и возвращает `UInt64.MAX`, если любой из входов равен NaN.

Интринсик `core.intrinsics.conversion.f64_from_bits` реинтерпретирует
`UInt64` как binary64. Нативные битовые приведения и сериализованные константы с
плавающей точкой сохраняют все 64 бита, включая полезную нагрузку NaN.

Регистры интерпретатора сохраняют каждое конечное значение, бесконечность и
сигнальный NaN. Для тихого NaN знак и младшие 48 бит дробной части сохраняются
всегда. Старшие три бита полезной нагрузки (биты дробной части с 50 по 48)
определяют, какие тихие NaN помещаются точно. Положительный тихий NaN
помещается, когда эти биты равны нулю. Отрицательный тихий NaN помещается для
значений от нуля до шести. Для любого из оставшихся случаев явное битовое
приведение или загрузка константы с плавающей точкой сообщает об ограничении
регистра. Результаты арифметики, числа с плавающей точкой, импортированные из
скрипта или внешнего вызова, а также числа, прочитанные из упакованного
хранилища, могут уже иметь эти три бита сброшенными к моменту, когда
`f64_to_bits` наблюдает значение.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Модуль экспортирует `sqrt(x: Float) -> Float` и
`sqrtf(x: Float32) -> Float32`. Обе функции сохраняют знак нуля.
Они возвращают положительную бесконечность для положительной бесконечности и NaN
для отрицательных ненулевых входов. Интерпретатор и нативный код используют
квадратный корень с объявленной точностью.

`hypot(x, y)` и `hypotf(x, y)` вычисляют длину двумерного вектора. Если любая
из компонент бесконечна, результат равен положительной бесконечности, даже когда
другая компонента равна NaN. Две нулевые компоненты дают положительный ноль.

`cbrt(x)` и `cbrtf(x)` вычисляют действительный кубический корень. Они сохраняют
знак нуля и бесконечности и принимают отрицательные конечные входы.

Эти четыре функции работают над целочисленными значащими частями и округляют
результат один раз до ближайшего представимого значения, выбирая чётную
значащую часть при равенстве. Имена с окончанием `f` принимают и возвращают
`Float32`. Остальные используют `Float` (binary64).

Натуральная экспонента `exp(x)` вычисляет *e* в степени *x*. Двоичная
экспонента `exp2(x)` вычисляет два в степени *x*. Обе используют binary64.
Соответствующие функции для binary32 — `expf(x)` и `exp2f(x)`.
Все четыре возвращают единицу для любого знака нуля, ноль для отрицательной
бесконечности и положительную бесконечность для положительной бесконечности.
Входы NaN дают NaN.

Используйте `expm1(x)` для вычисления *e* в степени *x* минус один, или
`expm1f(x)` для binary32. Эти функции вычитают единицу до округления. Это
сохраняет малые результаты вблизи нуля, где предварительное округление
экспоненты может дать ровно единицу. Обе функции сохраняют знак нуля.
Отрицательная бесконечность отображается в −1, положительная бесконечность — в
положительную бесконечность, а NaN — в NaN.

Реализация ограничивает результат с помощью целочисленной арифметики. Для
натуральной экспоненты она сначала заключает в интервал остаток после
вычитания кратного ln(2). Точность повышается до тех пор, пока оба конца
интервала не округлятся к одному и тому же значению, включая субнормальные
результаты. Если бюджет точности исчерпан до совпадения концов, операция
вызывает панику.

Остальные тригонометрические (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), гиперболические (`sinh`, `cosh`, `tanh`), логарифмические (`ln`,
`log2`, `log10`, `ln1p`) и степенные (`pow`) функции — вместе с их вариантами
`*f` для binary32 — также реализованы на чистом Verum в
`core/math/ieee754_deterministic.vr` с использованием адаптивных интервальных
оценок с фиксированной точкой, построенных исключительно поверх
зарегистрированных интринсиков `sqrt_f64`/`sqrt_f32` и
`f{32,64}_{to,from}_bits`. Для более быстрых трансцендентных функций общего
назначения без строгого побитово-точного округления см. `core.math.libm` или
`core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory предоставляет mod_pow
```

`gcd`, `gcd_binary` и `lcm` возвращают неотрицательные знаковые целые числа. Они
вызывают панику, если результат превышает `Int.MAX`. Проверяемые формы
`try_gcd` и `try_lcm` возвращают `Maybe<Int>`. Например, `try_gcd(Int.MIN, -12)`
возвращает `Some(4)`, а `lcm(0, Int.MIN)` возвращает ноль.

`gcd_magnitude(a, b)` возвращает точный делитель как `UInt64`. Она также
доступна под именем `core.math.number_theory.gcd`. Для `(Int.MIN, 0)` делитель
равен 9223372036854775808. Чтобы вычислить наименьшее общее кратное с
результатом типа `UInt64`, используйте `try_lcm_magnitude(a, b)`. Она возвращает
`None`, когда произведение превышает `UInt64.MAX`.

`core.math.number_theory.prime_factors` раскладывает модуль числа на простые
множители, повторяя каждый простой делитель согласно его кратности. Для
`Int.MIN` возвращается 63 двойки.
`IntFraction.try_new(p, q)` сокращает обе компоненты перед проверкой их
знаковых диапазонов. Она возвращает `None` при нулевом знаменателе или для
несократимой дроби, которую нельзя представить с положительным знаменателем
и обеими компонентами в `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Безопасные к переполнению арифметические обёртки (тонкий слой поверх
интринсиков, но с использованием типов-уточнений для документирования инвариантов).

### `math.big_uint` {#math-biguint}

Беззнаковые целые произвольной точности (`BigUint`), хранимые как нормализованные
слова `List<UInt32>` в порядке little-endian без завершающих нулевых слов
(`BigUint.zero()` не содержит ни одного слова). Предназначены для проверки
открытых ключей RSA/DH и модулярной арифметики там, где недостаточно
фиксированных 64-битных целых.

| Элемент | Сигнатура | Семантика |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Аддитивная и мультипликативная единицы |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Построение из 64-битного беззнакового целого |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Декодирование байтов в порядке big-endian (отбрасывает ведущие нули) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Кодирование в big-endian с дополнением нулями слева до `target_len`; возвращает `Maybe.None`, если значение отрицательно или не помещается по `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` тогда и только тогда, когда `self` не содержит слов |
| `BigUint.bit_len` | `fn(&self) -> Int` | Позиция старшего установленного бита (`0` для нуля) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Трёхзначное сравнение (`-1`, `0`, `+1`) и сравнение по значению |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Точное беззнаковое сложение |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Возвращает `Maybe.None` при отрицательном переполнении (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | «Школьное» умножение по словам за `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Нормализованное деление столбиком по основанию `2^32` (алгоритм D); возвращает `BigUint.zero()`, если `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Логический сдвиг влево на `n` бит |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Двоичное возведение в степень с редукцией по `modulus` на каждом шаге |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Не выполняется за постоянное время"}
`core.math.big_uint` выполняет «школьное» умножение с переменным временем и
зависящее от ветвлений модулярное возведение в степень. Модуль подходит для
проверки открытых ключей и публичных экспонент, но не для секретной подписи
или расшифрования с чувствительными экспонентами.
:::

### `math.libm` {#math-libm}

Скалярная математическая библиотека на чистом Verum (`sin`, `cos`, `exp`, `log`, `pow` и др.),
реализованная поверх битовых примитивов выше без зависимости от библиотеки C.
`core.math.libm.atan` и `atan2` используют короткий полиномиальный ряд вблизи
`|x| = 1`; для `atan`/`atan2` с редукцией диапазона предпочитайте
`core.math.elementary`, а для корректно округлённых результатов —
`core.math.ieee754_deterministic`.

---

## Слой 1 — Скалярная математика {#layer-1-scalar-math}

### Комплексное умножение {#complex-multiplication}

`core.math.complex.Complex<T>` поддерживает `left * right`, когда компоненты
реализуют `Copy`, а сложение, вычитание и умножение возвращают `T`. Например,
`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` равно
`Complex<Int>.new(-7, 22)`.

Для компонент, реализующих `Clone`, `left.product(&right)` заимствует оба
операнда и перемножает их клонированные компоненты. Сохраняйте операнды живыми,
если тип компоненты может заимствовать из получателя клона.
`left.scale(&factor)` умножает обе компоненты на заимствованный скаляр типа `T`.

:::note{title="Поведение и точность скалярной математики"}

Зафиксированные контрольные проверки `core.math.elementary` используют ненулевые
входы, чтобы отличать выбранную функцию от результата по умолчанию:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Каждое значение — верное число. Оставшиеся отклонения относятся к обычной
точности, а не к неверной вызываемой функции: `exp`, `expm1` и `log` дают около
девяти значащих цифр, что соответствует чисто-Verum реализации этого стека, а не
системной libm платформы.

`atan` использует приведение диапазона, чтобы сохранять область значений
`(−π/2, π/2)` и избегать медленной сходимости короткого ряда Тейлора вблизи
`|x| = 1`. Зафиксированные сравнения дают:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Зафиксированная максимальная погрешность на `[−40, 40]` составляет `1.65e-10`;
это ограниченная численная проверка, а не гарантия по всем входам с плавающей
точкой. `atan2` использует ту же реализацию.

**Три реализации `atan`.** `core.math.elementary.atan` / `atan2` использует
редукцию диапазона и достигает точности около `1.65e-10` (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` вычисляет короткий ряд Тейлора вблизи
`|x| = 1` (`atan(1.0) ≈ 0.7543`); а `core.math.ieee754_deterministic.atan` / `atan2`
применяет адаптивные интервалы с фиксированной точкой для корректно округлённых
результатов binary64 (`atan(1.0) = 0.7853981633974483`). Короткий импорт
`mount core.math.*` разрешается в `core.math.elementary`; указывайте модуль явно,
когда важно строгое округление.

`core.math.elementary.asin` и `acos` принимают значения из `[−1, 1]` и
возвращают радианы. В точке `0.5` результаты равны π/6 и π/3 с точностью чисел
с плавающей точкой. Вблизи `1` `acos` вычисляет малый угол напрямую.
Для входа, диапазон которого неизвестен, `asin_safe` и `acos_safe` возвращают
`None` при NaN или значении вне интервала.
:::

### `math.constants` {#math-constants}

Фундаментальные константы binary64/binary32 и псевдонимы типов-уточнений для
математических областей определения:

| Символ | Определение / значение | Область или роль |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | константы `Float` | Константы окружности, экспоненты и золотого сечения (плюс `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | константы `Float` IEEE 754 | Особые значения и пределы binary64 (плюс `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` для `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Открытый интервал `(0, 1)` (`Probability` — псевдоним `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Замкнутый интервал `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Главный угол `[-π, π)` в радианах |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Неотрицательный угол `[0, 2π)` в радианах |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Коэффициент корреляции `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Неотрицательное целое, положительное целое и положительная размерность матрицы |

### `math.elementary` {#math-elementary}

```verum
// Тригонометрия
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Экспоненты и логарифмы
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Степени и корни
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Округление
floor / ceil / round / rint / trunc / fract

// Минимум/максимум/ограничение
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Совмещённые операции
fma(a, b, c)                            // (a*b + c) с однократным округлением
lerp(a, b, t)                            // линейная интерполяция
inverse_lerp(a, b, x) -> Float           // положение x в [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // перенос x из [lo1, hi1] в [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Безопасные варианты — возвращают Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Гиперболические и обратные гиперболические функции на чистом Verum поверх
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Специальные функции на чистом Verum (аппроксимации Ланцоша / Стирлинга и
разложения в ряды) поверх `core.math.elementary`.

---

## Слой 2 — Линейная алгебра {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` принимает список в строчном (row-major)
порядке. Обе размерности должны быть неотрицательны, их произведение должно
помещаться в `Int`, а длина списка должна равняться этому произведению. Пустой
список может представлять матрицу с нулевым числом строк или столбцов.
`get(row, col)` и `set(row, col, value)` требуют, чтобы обе координаты
находились в пределах своей оси. Выход координаты за границы вызывает панику.

`transpose()` меняет местами число строк и столбцов, в том числе когда одно из
них равно нулю. `matmul()` для матрицы `m` на `k` и матрицы `k` на `n`
возвращает матрицу `m` на `n` в строчном порядке. Когда `k` равно нулю, каждый
выходной элемент равен аддитивной единице. `matvec()` следует тому же правилу
для каждой выходной строки.

`Vector.get(i)` и `Matrix.get(row, col)` возвращают элемент по значению.
Оба метода вызывают панику при выходе индекса за границы. Их получатель
`@noescape &self` ограничивает разделяемое заимствование контейнера временем
вызова. Любые ссылки, хранящиеся в возвращённом элементе, сохраняют свои
исходные времена жизни.

`Vector.get_ref(i)` и `Matrix.get_ref(row, col)` возвращают разделяемую ссылку
на хранимый элемент. Оба метода проверяют каждый индекс, включая нижнюю
границу. Используйте эти аксессоры для инспекции аффинного элемента через его
владельца. Для копируемого элемента `Vector.get_or(i, default)` возвращает
элемент, если индекс в пределах границ, и переданное значение в противном
случае.

`clone()` на любом из контейнеров требует `T: Clone` и вызывает реализацию
клонирования элемента. `Vector.swap(&mut other)` обменивает лежащие в основе
списки векторов равной длины. `Matrix.swap_rows(i, j)` обменивает две строки на
месте. Оба обмена также поддерживают элементы без реализации клонирования.

`gemv` принимает `Transpose.NoTrans`, `Transpose.Trans` и
`Transpose.ConjTrans`. Для матрицы с `m` строками и `n` столбцами
транспонированное умножение читает `m` входных элементов и обновляет `n`
выходных элементов. Несовпадение форм вызывает панику.

`gemm` вычисляет `C = α op(A) op(B) + β C`. Два флага транспонирования
независимо выбирают исходную матрицу, её транспонирование или её эрмитово
сопряжение. Внутренние размерности должны совпадать, а `C` должна иметь
результирующее число строк и столбцов. При пустой внутренней размерности
операция масштабирует `C` на `β`.

`trsm` перезаписывает `B` решением `op(A) X = α B` слева или `X op(A) = α B`
справа. Флаг треугольника описывает хранимую квадратную матрицу `A` до
транспонирования. `DiagonalType.Unit` трактует её диагональ как единичную.

`syrk` обновляет выбранный треугольник квадратного результата значением
`α A Aᵀ + β C` или `α Aᵀ A + β C`. Противоположный треугольник сохраняет свои
исходные элементы. Это симметрическое произведение использует обычное
транспонирование, даже когда вызывающий код передаёт `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` и `Matrix<T>` имеют размерности времени выполнения.
`StaticVector<T, N>` и `StaticMatrix<T, M, N>` несут свои положительные
размерности как параметры `meta USize`. `StaticMatrix.from_rows` принимает ровно
`M` строк по `N` элементов. Вызов `into_rows()` поглощает матрицу и возвращает
строки в исходном порядке.
Интерпретатор VBC (байткода Verum) поддерживает извлечение этих фиксированных
строк. Нативная компиляция программы, которая извлекает и индексирует их,
может остановиться при доказательстве размещения возвращённого массива через
поток управления.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Уровень 1 (векторные операции)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // индекс максимума |element|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Уровень 2 (матрица-вектор)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // решение с треугольной матрицей
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // симметрическое обновление ранга 1

// Уровень 3 (матрица-матрица)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Разложения
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Решатели
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` выбирает ведущий элемент по модулю в каждом столбце. `T` — тип
элементов матрицы, а `R` — вещественный тип, возвращаемый её нормой. Используйте
`lu_solve` с тем же квадратным разложением для последовательных правых частей.
Точный ноль на диагонали верхнего множителя заставляет `lu_solve` вызвать панику.
`solve<T, R>` возвращает `Maybe.None` для вырожденной квадратной матрицы.
`inverse<T, R>` находит все столбцы обратной матрицы за одно LU-разложение и
также возвращает `Maybe.None` для вырожденной матрицы.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` раскладывает симметричную положительно определённую квадратную
матрицу по её нижнему треугольнику. Неположительный ведущий элемент возвращает
`Maybe.None`. Передайте разложение в `cholesky_solve`, чтобы решить другую
систему с той же матрицей.

Для вещественной матрицы, у которой строк не меньше, чем столбцов, `qr_solve`
использует её QR-разложение Хаусхолдера для решения задачи наименьших квадратов.
При полном столбцовом ранге невязка ортогональна столбцам входа. Если
диагональный элемент треугольного множителя по модулю не превышает машинный
эпсилон, `qr_solve` обнуляет соответствующую компоненту решения.

Для конечной вещественной матрицы с `m` строками и `n` столбцами
`svd(&a).into_factors()` возвращает `(u, values, vt)`. При `k = min(m, n)`
матрица `u` имеет `k` ортонормированных столбцов, `values` содержит `k`
неотрицательных сингулярных чисел в порядке убывания, а `vt` — полный
транспонированный правый множитель `n` на `n`. Умножение `u`, диагональной
матрицы из `values` и первых `k` строк `vt` восстанавливает `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` возвращает `Maybe.Some` с отношением наибольшего сингулярного
числа к наименьшему. Пустой спектр или нулевое наименьшее сингулярное число
даёт `Maybe.None`. `cond(&a)` вызывает панику на пустом спектре. Для
вырожденной матрицы она делит единицу на ноль в скалярном типе. `Float` и
`Float32` возвращают положительную бесконечность. `rank(&a, tol)` подсчитывает
сингулярные числа строго выше неотрицательного абсолютного допуска. Столбцы
`null_space(&a, tol)` образуют ортонормированный базис соответствующего
правого ядра матрицы.

Для конечной симметричной квадратной матрицы `eigh(&a).into_eigenpairs()`
возвращает собственные значения в порядке убывания и матрицу, столбцами
которой являются соответствующие им собственные векторы. Несимметричный вход
вызывает срабатывание `assert`. `into_eigenvalues()` поглощает то же разложение
и возвращает только его собственные значения как `List<T>`.

Для конечной вещественной квадратной матрицы `schur(&a).into_factors()`
возвращает `(t, z)`. Ортогональные столбцы `z` удовлетворяют `a z = z t`.
Диагональ `t` содержит вещественные блоки один на один и блоки два на два для
комплексно-сопряжённых пар. `eig(&a).into_parts()` возвращает параллельные
векторы вещественных и мнимых частей в порядке блоков. Для каждой сопряжённой
пары первой указывается положительная мнимая часть. Итерация Шура вызывает
панику при достижении лимита итераций.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` стартует с нормированного вектора из одних
единиц. Она останавливается, когда евклидова норма `a v − λ v` не превышает
`tol` или исчерпывается бюджет итераций.
`inverse_iteration(&a, sigma, max_iter, tol)` повторно использует разложение
`a − sigma I`. Последовательные единичные векторы, различающиеся только знаком,
представляют одно и то же направление. Вырожденное решение со сдвигом вызывает
панику.

---

## Слой 3 — Численный анализ и случайные числа {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Дифференцирование
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // вторая производная, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5-точечный шаблон, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // центральная разность с optimal_h
richardson(f, x, h, order: USize) -> Float   // order в 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Интегрирование
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // требует положительного чётного n
simpson38(f, a, b, n: USize) -> Float        // требует положительного n, кратного 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3- или 5-точечный (по умолч. 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Решатели ОДУ — система dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Поиск корней
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // содержит последнее приближение

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // явная производная df
newton(f, x0, tol, max_iter: USize) -> RootResult               // без производной (центр. разность)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Оптимизация
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Обратите внимание на различие между `newton` и `newton_raphson`: функция
`newton` не требует производной и приближает `f'(x)` с помощью центральной
разности с шагом `optimal_h(x)`, тогда как `newton_raphson` принимает
аналитическую производную `df`. Все методы поиска корней возвращают
`RootResult` (`Found(x)` или `NoConvergence(last)`), а все оптимизаторы
возвращают `OptimResult` (содержащий итоговую точку `x`, значение целевой
функции `f_val`, флаг сходимости `converged` и число итераций `iterations`).

### Случайная выборка (`core.random.deterministic`) {#mathrandom}

Детерминированные генераторы псевдослучайных чисел и скалярные/списочные
распределения находятся в `core.random.deterministic` (Ring 1.5). Векторные
семплеры, возвращающие или заимствующие `core.math.linalg.Vector<Float>`,
находятся отдельно в `core.math.random_vec` (Ring 3, описан ниже).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// СЫРЫЕ ГЕНЕРАТОРЫ — поток битов, ничего лишнего.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // два слова: seed и stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// СЕМПЛИРОВАНИЕ — `Rng` это ЗАПИСЬ, хранящая ключ, и она владеет
// методами распределений с состоянием. Сырые генераторы выше их НЕ имеют.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Семплеры скаляров и списков по ключу в core.random.deterministic"}
`Rng` — это обёртка с состоянием вокруг `RandomKey` (`{ high: UInt64, low: UInt64 }`),
тогда как сырые генераторы вроде `XorShift128` и `PCG` являются отдельными типами.
К свободным функциям без состояния, принимающим ключ, в `core.random.deterministic`
относятся `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (возвращает `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` и
`choice_without_replacement`.

Семплеры для `Vector<Float>` — включая `categorical`, `categorical_logits`,
`multinomial` и векторные генераторы `*_vec` — находятся в
`core.math.random_vec`, а не в `core.random.deterministic`.
:::

### Векторные семплеры (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

Модуль `core.math.random_vec` связывает `core.random.deterministic.RandomKey`
(Ring 1.5) и `core.math.linalg.Vector<Float>` (Ring 2), поэтому он размещён в
**Ring 3 (`runtime`)** для сохранения строгих нисходящих зависимостей между
кольцами. Каждая функция расщепляет переданный `RandomKey` на независимые
подключи для каждого элемента с помощью `key.split_n(...)`.

| Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Семплирует `n` независимых значений в `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Семплирует `n` независимых значений в `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Семплирует `n` стандартных нормальных значений `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Семплирует `n` нормальных значений `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Семплирует `n` показательных значений с интенсивностью `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Семплирует один индекс категории в `0..probs.len()` по нормированным вероятностям |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Численно устойчивое семплирование Gumbel-max по ненормированным лог-вероятностям |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Выполняет `n` независимых категориальных выборок и возвращает счётчики по категориям |

---

## Слой 4 — Тензорная система {#layer-4-tensor-system}

`DynTensor<T>` имеет тип элементов и форму, определяемые во время выполнения.
`Tensor<T>` и `RuntimeShapedTensor<T>` — псевдонимы одного и того же типа.
`DynTensor<USize>` может хранить индексы, а `DynTensor<Bool>` — предикаты,
полученные поэлементным сравнением. Передайте эту маску в
`where_tensor(&mask, &x, &y)`, чтобы выбрать элемент из `x` на каждой истинной
позиции и из `y` на каждой ложной позиции. Все три тензора должны иметь
одинаковую форму и устройство. Результат сохраняет форму и тип элементов `x`.
На CPU `ge(&scores, &zero)` включает оценки, равные нулю. Для оценок
`[-1, 3, 0, -2]` маска выбирает второе и третье значения из `x`, а первое и
четвёртое — из `y`. Каждый операнд использует собственные шаги (strides).

Запросы формы используют один и тот же интерфейс для любого типа элементов.
`rank()` и `ndim()` возвращают число осей. `dim(axis)` читает длину одной оси
и требует `axis < rank()`. Арифметические функции объявляют свои собственные
требования. Например, `tensor_sqrt` требует элемент `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Компилятор допускает запрос ранга у индексного тензора. Применение
`tensor_sqrt` к этому тензору вызывает ошибку ограничения типажа в месте вызова.
То же различие действует и для функций, обобщённых по типу элементов.

`core.math.tensor.Device.from_device_id(id)` преобразует идентификатор из
реестра в `Maybe<Device>`. Идентификатор CPU даёт `Maybe.Some(Device.CPU)`.
Индексированный GPU сохраняет свой индекс. Идентификатор TPU даёт `Maybe.None`.
`Device.current()` читает это размещение из предоставленного `ComputeDevice`.
Два размещения на CPU считаются равными. Два размещения на GPU равны при
совпадении индексов устройств. Размещение на CPU и размещение на GPU не равны.
`core.math.simple.device()` читает размещение по умолчанию из реестра. Оба
сообщают о неподдерживаемом размещении, если выбранный идентификатор нельзя
представить.

Конструкторы `core.math.simple` (`zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` и `tensor`) требуют от вызывающего контекст `ComputeDevice`.
`layer_norm(shape)` использует тот же контекст для создания тензоров масштаба и
сдвига. `rms_norm(width)` использует его для создания тензора масштаба.
Функции семплирования `rand` и `randn`, а также конструкторы слоёв `linear` и
`linear_no_bias` требуют оба контекста: `Random` и `ComputeDevice`.
Вызывающий может объявить эти контексты в своей сигнатуре или предоставить их
через `provide` до вызова. Например, следующие объявления проходят проверку
типов.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` принимает знаковые длины осей. Одно значение `-1`
запрашивает единственную длину, сохраняющую число входных элементов. Для 24
элементов `[2, -1, 3]` разрешается в `[2, 4, 3]`. Пустая форма описывает один
скаляр. Для пустого тензора `[3, -1]` разрешается в `[3, 0]`, тогда как
`[0, -1]` оставляет выводимую ось неоднозначной. Расчёт формы отвергает
несколько выводимых осей, другие отрицательные длины, произведение,
превышающее `USize`, и изменение числа элементов.

Заполненные тензоры используют хранилище CPU, выбранное контекстом
`ComputeDevice` вызывающего. `full<Float>` хранит 64-битные значения, а
`full<Float32>` — 32-битные значения. `zeros_like`, `ones_like` и `full_like`
выделяют память на устройстве входного тензора с его формой. Пустая форма
содержит один скаляр. Ось нулевой длины делает тензор пустым и сохраняет длины
остальных осей. Хранилище CPU поддерживает до восьми осей. Запрос заполнения на
GPU завершается ошибкой до выделения памяти.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

С провайдером CPU `make_sheet().get(&[1, 2])` читает `-3.5`, а остальные пять
координат сохраняют `7.25`. Фабрики CPU `eye`, `arange` и `linspace`
предоставляют форму и тип элементов своего вычисленного хранилища. Например,
`eye(2)` имеет форму `[2, 2]` с единицами на диагонали.

`core.math.tensor.mm` умножает два тензора ранга два. Например,
`[[1, -2, 3], [4, 0, -1]]` на `[[2, 1], [-1, 3], [0, 2]]` даёт
`[[4, 1], [8, 2]]`. `bmm` попарно умножает матрицы в двух тензорах ранга три с
одинаковыми размерами батча. `matmul` транслирует (broadcasts) ведущие
батч-размерности и сворачивает последнюю ось левого операнда со строчной осью
матрицы правого операнда. Единичные батч-оси могут расширяться независимо.
Два вектора дают скалярное произведение. Вектор в паре с матрицей даёт вектор.
Пустая свёртка даёт нули. Несовместимые размерности свёртки или батча вызывают
ошибку.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` отсчитывает элементы в логическом порядке тензора `source`. Смещение `offset` задаёт первый элемент. При форме `[2, 2]`, шагах `[3, -1]` и смещении `2` получаем индексы `[[2, 1], [5, 4]]`. Представление удерживает исходный тензор. Метод `to_tensor()` собирает выбранные значения в тензор.

`core.math.advanced.tensor_with_buffer` заимствует изменяемый срез без копирования элементов. При форме `[2, 2]` и шагах `[3, 1]` строки занимают позиции `0, 1` и `3, 4`. Элемент в позиции `2` остаётся нетронутым. Для следующего обращения сохраните представление, которое вернул `write`. Чтобы читать строки в обратном порядке, используйте `HostTensorView<Float>.at_offset` с шагами `[-3, 1]` и начальной позицией `3`. Для записи диапазоны по осям не должны пересекаться.

`core.math.internal.tensor_debug_info` возвращает снимок параметров `DynTensor`. Поле `id` идентифицирует результат в текущей среде исполнения. Поле `storage_size` показывает, сколько байтов выделено под данные. Это значение может отличаться от произведения числа логических элементов на размер типа.

Для двух матриц на CPU выберите реализацию `PrecisionMode` по типу элементов. Для `Float32` используйте `MatrixFloat32`, для `Float` — `MatrixFloat64`. Оба режима сохраняют субнормальные числа и округляют до ближайшего значения, а при равном расстоянии выбирают чётное. `core.math.advanced.matmul_precise` разбивает матрицы на блоки размером 32 по каждой оси. `matmul_tiled` принимает три положительных размера блока и требует CPU в `ComputeDevice`. Обе функции отклоняют режимы `Float16`, `BFloat16`, `TensorFloat32` и любую точность, несовместимую с типом элементов.

В `core.math.advanced` вызов `CpuStream.new(DeviceId.cpu(), initial, tasks)` передаёт потоку набор задач `CpuTask` во владение. `record_event(&work, 2)` ставит отметку после второй задачи. Сами задачи при этом не запускаются. Сохраните поток, который вернёт `wait_event(work, &event)`. Вызов выполняет задачи до отметки и пропускает уже завершённые. `stream_synchronize` завершает оставшиеся задачи и возвращает поток. `with_stream` завершает их и передаёт итоговое состояние функции обратного вызова. Поток отклоняет события другого набора задач и не отправляет команды на GPU.

В `core.math.advanced` сохраните новый `KernelRegistry<T>`, который возвращает `register_kernel` при успехе. Исходный реестр остаётся прежним. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` находит ядро по точному имени и заимствует входные тензоры. Допустимы тензоры `Float` или `Float32` на CPU. До вызова обеих функций реестр проверяет поддержку требуемых инструкций SIMD на целевой платформе и число входов. Первой вызывается функция расчёта формы. Если результат ядра отличается по рангу или размеру любой оси, вызов возвращает `KernelError.ShapeMismatch`.

Для тензора индексов `indices: DynTensor<USize>` вызов `indices.cast<Float32>()` сохраняет форму и округляет каждое целое число сразу до binary32. Например, `16777217` превратится в `16777216`. Для точной индексации сохраните исходный тензор.

### Редукции и классификация {#reductions-and-classification}

В VBC функции `core.math.simple.sum`, `mean`, `min` и `max` редуцируют весь
тензор в скаляр. `sum_dim` и `mean_dim` удаляют выбранную ось и сохраняют
остальные оси по порядку. Отрицательный индекс оси отсчитывается с конца.
Для тензора, содержащего целые числа от 0 до 23 в форме `[2, 3, 4]`, сумма по
оси 1 имеет форму `[2, 4]`, а её элемент в позиции `[1, 2]` равен 54.
`core.math.tensor.sum_keepdim` сохраняет эту ось с длиной один. Ось за
пределами ранга тензора вызывает ошибку. На нативном бэкенде macOS редукция по
оси на форме `[2, 3]` может давать одноэлементный тензор там, где требуются три
суммы по столбцам.

В VBC функции `core.math.tensor.softmax` и `log_softmax` нормируют каждую полосу
вдоль выбранной оси. Строки независимы при оси `-1`. Для логитов
`[[1000, 1001], [1000, 999]]` первая строка имеет вероятности
`[0.26894142, 0.73105858]`. Вдоль оси `0` первый столбец имеет вероятности
`[0.5, 0.5]`. Обе функции сохраняют форму тензора и тип элементов. Нативный
softmax нормирует все элементы вместе, а не вдоль выбранной оси.

`core.math.tensor.one_hot<Float32>(labels, 3)` в VBC превращает
`DynTensor<USize>`, содержащий `[2, 0, 1]`, в три строки `[0, 0, 1]`,
`[1, 0, 0]` и `[0, 1, 0]`. `one_hot<Float>` создаёт значения двойной точности.
Метки должны образовывать тензор ранга один, число классов должно быть
положительным, а каждая метка — меньше этого числа. Пустой вектор меток даёт
форму `[0, classes]`. Нативная операция one-hot вызывает ошибку.

`core.math.tensor.accuracy` подсчитывает равные элементы в тензорах одинаковой
формы. `top_k_accuracy` принимает оценки формы `[rows, classes]` и по одному
индексу класса на строку, которые можно получить из `argmax_axis`. При
совпадении оценок меньший индекс класса стоит выше. Индексы классов должны быть
в допустимом диапазоне, а `k` — от одного до числа классов. Для знаковых
оценок и меток `true_positives`, `false_positives` и `false_negatives` считают
положительным классом значения больше нуля.

В VBC с вычислительным провайдером CPU `bernoulli<Float>(shape, p)` делает одну
равномерную выборку из активного провайдера `Random` на каждый элемент.
Выборка ниже `p` даёт 1.0, а выборка, равная или превышающая `p`, даёт 0.0.
Допустимый диапазон для `p` — от 0 до 1 включительно. Для логитов формы
`[rows, classes]` `categorical_sample<Float>(&logits)` делает одну выборку на
логит и возвращает один целочисленный индекс класса для каждой строки.

---

## Слой 5 — GPU {#layer-5-gpu}

`get_registry()` обнаруживает устройства при первом вызове и возвращает
разделяемый снимок. CPU занимает индекс ноль. `get_registry().get_device(DeviceId.cpu())`
возвращает информацию о процессоре, а `select_device(DeviceSelector.ByIndex(i))`
возвращает `None` для индекса за пределами реестра. В интерпретаторе по
умолчанию выделения памяти и копирования на `DeviceId.cpu()` используют память
хоста. Перечисление физических GPU через этот реестр недоступно для Metal,
CUDA, ROCm и Vulkan.

| Операция | Результат |
|---|---|
| `get_registry().device_count()` | Число зарегистрированных устройств, включая CPU |
| `GPUBuffer.allocate(count, device)` | Владеемое хранилище на `count` элементов объявленного типа буфера |
| `to_device(&values[..], device)` | Владеемый буфер, содержащий элементы среза хоста |
| `to_host(&buffer)` | Новый `List<T>` в исходном порядке элементов |
| `buffer.free()` | Поглощает буфер и освобождает его память |
| `parallel_devices(&ids[..], &data[..], f)` | Применяет `f(device, &element)` в порядке устройств и возвращает результаты в списке |

Передачи принимают целые числа машинного размера, 8-, 16-, 32- и 64-битные
целые числа, `Float32` и `Float`. Перед копированием они проверяют тип
элементов и число байтов. Пустой числовой срез даёт пустой буфер и читается
обратно как пустой список. Отображение на устройства требует хотя бы по одному
входному элементу на каждое запрошенное устройство.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` сдвигает `DevicePtr<T>` на `n` элементов. Исходный
дескриптор сохраняет свой адрес. Сдвиг на три элемента перемещает на три байта
для `UInt8` и на шесть байтов для `UInt16`. Байтовое смещение должно
помещаться в `ISize`. Результат должен оставаться в том же выделении памяти или
указывать на один элемент за его конец. Разыменовывать можно только указатель в
пределах границ.

`MemorySpace` описывает размещение, а `PinnedBuffer<T>` задаёт закреплённую
(pinned) область хоста. API ядер объявляет `launch(config, kernel, args)` и
`device_synchronize()`. Его типы потоков, событий и графов — `GpuStream`,
`GpuEvent` и `CudaGraph`.

См. [`simd.gpu`](/ru/docs/stdlib/simd#gpu-simd-gpu) и
[`intrinsics → gpu`](/ru/docs/stdlib/intrinsics#gpu) для интринсиков на
стороне устройства.

---

## Слой 6 — Автоматическое дифференцирование {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Выбирает ForwardMode, когда output_dim > input_dim, иначе ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Градиенты
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Вектор-якобианные произведения
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Высшие порядки
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // произведение гессиана на вектор
gnvp(f, &x, &v) -> Vector<Float>            // произведение Гаусса–Ньютона на вектор

// Управление
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Память
core.math.autodiff.checkpoint(f, x)         // пометить активную ленту градиентов
recompute(values)
```

`ComputeGraph.new()` создаёт пустой граф. Метод `record_op` записывает зависимости в порядке операндов. Для внешнего входа ребро не создаётся. Если операция дважды использует один вычисленный результат, в графе появятся два ребра. Повторное присваивание идентификатора выхода и совпадение выхода с входом приводят к ошибке. Граф при этом остаётся прежним. Запись графа сама по себе не вычисляет градиенты.

В `core.math.autodiff.TensorTape` операции на CPU записывают явно. Для каждого листа графа вызовите `watch(&w)`. Метод `apply` поддерживает `Add`, `Sub`, `Mul`, `Div`, `Neg` и суммирование всех элементов через `Sum`. Для собственной операции вызовите `register_vjp` и `apply_custom` на той же ленте. Метод `backward(&loss)` принимает записанный тензор потерь с одним элементом. `get_grad(&w)` возвращает градиент только для листьев, участвовавших в расчёте потерь.

Чтобы усреднить градиенты за два шага, вызовите `accumulated_backward(&first, 2, false)`, снова вызовите `watch` для тех же весов, запишите второй граф и выполните `accumulated_backward(&second, 2, true)`. Локальное среднее доступно только после последнего шага. При `w = 3` и функциях потерь `w²` и `4w` градиент равен `(6 + 4) / 2 = 5`. Для следующего пакета создайте новую ленту.

### Области записи {#recording-scopes}

`GradientScope.no_grad()` приостанавливает запись на текущей ленте.
`GradientScope.enable_grad()` может возобновить запись внутри области
`no_grad`. `GradientScope.inference_mode()` сохраняет запись
приостановленной даже при вложенных вызовах `enable_grad`. Уничтожение
охранника (guard) восстанавливает объемлющий режим. Проверяемое исключение
восстанавливает режим, который был активен при входе в выражение `try` блока
восстановления.

Режим записи действует в рамках текущего вычисления и не требует провайдера `AutodiffContext`. `with_no_grad(f)` и
`with_inference(f)` удерживают соответствующий охранник на время выполнения
`f`. Попытка вычислить производную при приостановленной записи сообщает об
ошибке. Скалярное вычисление, выполненное при приостановленной записи, по-прежнему
вносит своё значение в результат и даёт нулевой вклад в его производную.

### Позиции контрольных точек {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` возвращает
позиции слоёв в порядке возрастания. Пустая последовательность не имеет
позиций. Для непустой последовательности позиция ноль соответствует начальному
входу. Бюджет ограничивает число дополнительных позиций, сохраняемых
расписанием. Девять слоёв с одним дополнительным слотом дают `[0, 5]`. С
восемью слотами расстановка по квадратному корню даёт `[0, 3, 6]`.

### Тензорные контрольные точки {#tensor-checkpoints}

В интерпретаторе байткода `core.math.advanced.checkpoint(segment, inputs)`
однократно выполняет тензорный сегмент. Его `GradientCheckpoint` владеет
сегментом и его входными тензорами. Вызовите `value()` для прямого результата
и `pullback(seed)` для списка входных градиентов в порядке входов. Каждый
`pullback` пересчитывает сегмент. Реализуйте `CheckpointSegment.forward` так,
чтобы повторное воспроизведение давало тот же результат из сохранённых входов.
Его `pullback` получает эти входы, пересчитанный выход и входящий градиент.
Предоставьте вектор-якобианное произведение для вашей операции. Затравка
(seed) должна совпадать с выходом по форме и устройству, а каждый возвращённый
градиент — со своим входом.

Для возведения 3 в квадрат затравка −2 даёт градиент −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Для последовательности унарных сегментов `optimal_checkpoint(layers, input)`
сохраняет вход на каждой границе блока. Каждый блок содержит до
`ceil(sqrt(layers.len()))` слоёв. Обратный проход обходит блоки в обратном
порядке, пересчитывает выходы каждого блока и применяет `pullback` сегментов
от последнего к первому. Пустая последовательность возвращает вход и
пропускает затравку без изменений. Отдельно квалифицированная
`core.math.autodiff.checkpoint` помечает активную ленту градиентов в
интерпретаторе. Используйте тензорный API выше, когда обратному проходу
нужно воспроизводить переданный сегмент.

### Масштабирование потерь в смешанной точности {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` принимает
положительное конечное `Float`. `scale_loss` применяет этот масштаб до
округления результата к точности хранения тензора. Например, при масштабе 4
сохранённый градиент `Float32`, равный −10, после снятия масштаба становится
−2.5. `unscale_and_check(&mut grads)` обновляет каждый тензор в списке, включая
представления с шагами (strided views). Она возвращает `false`, если
какой-либо результат бесконечен или равен NaN. Этот шаг уменьшает масштаб вдвое
и сбрасывает счётчик роста. После 2 000 последовательных конечных шагов
масштаб удваивается. Обновление сохраняет прежний масштаб, если новое значение
исчезло бы в ноль или переполнилось в бесконечность.

### Гессианы скалярных функций {#hessians-of-scalar-functions}

`hessian(f)(&point)` вычисляет обратный вызов один раз и возвращает квадратную
`Matrix<Float>` в строчном порядке. Каждая входная координата имеет
собственную производную, включая координаты с равными значениями. Пустая точка
даёт матрицу ноль на ноль. Обратный вызов принимает разделяемый
`Vector<Float>` и возвращает конечное `Float`. Используйте `point.get_or(i, 0.0)`
для чтения координаты.

`hvp(f, &point, &direction)` вычисляет произведение гессиана на направление за
один направленный проход. Она принимает по одной конечной компоненте
направления на каждую входную координату. Для `f(x, y) = x³ + 2xy + xy²` в
точке `(-2, 3)` строки гессиана равны `[-12, 8]` и `[8, -4]`. Направление
`(2, -3)` даёт `(-48, 28)`.

Обе операции дифференцируют скалярные инструкции, достигнутые обратным
вызовом. Они отвергают неконечную входную координату и сообщают об ошибке, если
обратный вызов сохраняет дифференцируемую координату в поле записи.

### Скалярные производные в прямом режиме {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` возвращает `JVPResult`. Вызовите `primal()` для
заимствования значения `f(x)` и `tangent()` для заимствования производной по
направлению. Обратный вызов выполняется один раз. Для возведения 3 в квадрат
направление −2 даёт прямое значение 9 и касательную −12. Нулевое направление
даёт нулевую касательную. Для функции, которая всегда возвращает 3, касательная
равна нулю, даже когда её вход также равен 3.

Интерпретатор и нативный бэкенд macOS поддерживают такие многочлены над
`Float`, включая обратный вызов, захватывающий независимый коэффициент.
Вложенная запись градиентов вызывает ошибку дифференцирования высшего порядка.
Передача записи со своей собственной реализацией `Differentiable` вызывает
ошибку неподдерживаемого носителя при скалярном прямом дифференцировании.

### Скалярные градиенты в интерпретаторе {#scalar-gradients-in-the-interpreter}

`grad(f)` возвращает функцию производной. `value_and_grad(f)` возвращает
функцию, которая однократно вычисляет прямое значение и возвращает как его, так
и его производную. Тип входа для этих синхронных функций реализует
`Differentiable` и `Copy`. Свидетельство `Copy` гарантирует, что завершение
времени жизни входа не может запустить пользовательский деструктор. Общие
интерфейсы `vjp` и `jvp` принимают вход типа `Differentiable`. Их скалярная
лента выполняет арифметику `Float` в интерпретаторе.

Для `f(x) = (x − 2)⁴ + x` вызов `value_and_grad(f)(4.0)` даёт `(20.0, 33.0)`,
а `value_and_grad(f)(-1.0)` даёт `(80.0, -107.0)`.

`grad_argnums(f, positions)` принимает обратный вызов с одним позиционным
аргументом. Выбор `[0]` возвращает список, содержащий кокасательную этого
аргумента. Выбор `[]` однократно вычисляет обратный вызов и возвращает пустой
список. Повторяющаяся позиция или индекс вне списка параметров обратного
вызова вызывает ошибку при конструировании преобразования.

`jacobian` и `gnvp` принимают обратный вызов типа `fn(&Vector<Float>) ->
Vector<Float>`. Их входы и производные — векторы. Выполнение этих произведений
на непустых векторах требует агрегатной записи, которую скалярная лента
интерпретатора не поддерживает.

`vjp(f, x)` вычисляет `f` один раз. Результат сохраняет своё прямое значение и
записанные операции. Вызовите `primal()` для заимствования этого значения и
`pullback(seed)` для умножения производной на кокасательную затравку. Каждый
`pullback` начинает с переданной затравки, поэтому вы можете повторно
использовать результат после дифференцирования другого входа.

Для `f(x) = x³ − 4x + 1` прямое значение в точке 2 равно 1, а производная — 8.
Затравка −0.5 даёт −4. В точке −1 прямое значение равно 4, а производная — −1.
Затравка 3 тогда даёт −3. Интерпретатор удерживает записанную скалярную ленту
после выхода результата из области видимости, поэтому повторяющиеся записи
могут увеличивать потребление памяти.

В интерпретаторе каждая скалярная запись может вмещать до 65 536 тензорных
узлов. Вход, промежуточные результаты и любые отдельно записанные операнды
учитываются в этом лимите. Если лента не может сохранить ещё одну операцию,
интерпретатор отклоняет эту производную. Новая запись начинается со своей
собственной ёмкостью.

Во время скалярной записи градиента `Float` выбранный исходный числовой метод
вносит арифметику, выполненную его телом. Получатель и явные аргументы
сохраняют свои градиентные связи через вызов, как и возвращаемый скаляр. Это
охватывает прямые значения и локальные ссылки, передаваемые в `self` по
значению. Ссылочные получатели, чьё происхождение на ленте градиентов не может
быть восстановлено, приводят к ошибке неподдерживаемого градиента.
Встроенное правило производной для имени вроде `sin` применяется, когда
выполняется эта встроенная операция. Исходный метод с тем же именем следует
своему собственному телу.

Это поведение интерпретатора не устанавливает тензорное или нативное
дифференцирование и не валидирует отдельное преобразование компилятора для
функций `@differentiable`. См. [компиляцию автодифференцирования](/ru/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Масштабируемое скалярное внимание {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` принимает запросы
формы `[B,H,Q,D]`, ключи формы `[B,H,K,D]` и значения формы
`[B,H,K,V]`. Её выход имеет форму `[B,H,Q,V]`. Все три тензора
находятся на одном устройстве. Каждый элемент батча и каждая голова вычисляют
собственный softmax по ключам с масштабом `1 / sqrt(D)`. Ширина признаков
должна быть положительной, а непустая последовательность запросов требует хотя
бы одного ключа.

`memory_efficient_attention_pullback(q, k, v, dy)` принимает кокасательную с
формой выхода и возвращает три входных градиента в порядке: запросы, ключи и
значения. `pullback` пересчитывает по одной строке весов внимания за раз. Обе
функции поддерживают тензоры `Float` и `Float32` на CPU в интерпретаторе. Для
этой операции вызывайте тензорный `pullback` напрямую.

Для одного батча и одной головы запросы `[0, ln(3)]` и ключи `[0, 1]` дают
построчные вероятности `[1/2, 1/2]` и `[1/4, 3/4]`. При значениях
`[[2, -1], [6, 3]]` выход равен `[[4, 1], [5, 2]]`. Выходная кокасательная
`[[2, -1], [-3, 2]]` даёт градиенты запросов `[1, -0.75]`.

### Касательные значения и скалярные коэффициенты {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` определяет `Differentiable` и `AutodiffScalar`.
Оба доступны через `core.math` и `core.math.autodiff`.
Вызовите `primal.zero_tangent()` для аддитивной единицы. Вектор сохраняет
свою длину, матрица сохраняет число строк и столбцов, а динамический тензор
использует форму и устройство прямого тензора.

`Float`, `Vector<Float>` и `Matrix<Float>` реализуют `Differentiable`.
Их касательные имеют тот же тип, что и прямое значение. `scale_tangent`
умножает каждый элемент на переданный коэффициент и возвращает масштабированную
касательную. Динамические тензоры реализуют протокол для элементов,
удовлетворяющих `AutodiffScalar`, который расширяет `RealField` методом
`from_float(value: Float) -> Self`.

Преобразование `Float` сохраняет коэффициент. Преобразование `Float32`
округляет к binary32. Например, 16777217 преобразуется в 16777216 как `Float32`
и остаётся 16777217 как `Float`. Эти преобразования позволяют тензорным
правилам выражать константу в типе элементов.
Автономная скалярная реализация `Differentiable` предусмотрена для `Float`.
Пользовательские записи могут реализовывать протокол напрямую.
`@derive(Differentiable)` сообщает предупреждение `W0507`, поскольку у
компилятора нет генератора для этого протокола.

---

## Слой 7 — Нейронные сети {#layer-7-neural-networks}

Выбирайте контракт прямого прохода по зависимостям, которые нужны слою.
`Module<In, Out>` имеет свободный от контекстов `forward(&self, input: In) -> Out`.
`StochasticModule<In, Out>` объявляет `using [Random, ComputeDevice]` для той же
операции. Импортируйте `Random` из `core.context.random` и `ComputeDevice` из
`core.math.gpu`. Оба протокола предоставляют `parameters()` и
`parameters_mut()` для заимствования тензорных весов.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` и слои нормализации реализуют
`Module`. Их конструкторам может требоваться устройство или случайная
инициализация, даже если их прямой проход не зависит от контекстов. `Dropout`,
`MultiHeadAttention`, `FeedForward` и `TransformerBlock` реализуют
`StochasticModule`. Блоки внимания и трансформера принимают
`AttentionInput(input, mask)`. Для модели пространства состояний, содержащей
внимание, используйте стохастическое ограничение при вызове `Jamba`,
`JambaLayer` или `MoETransformerBlock`.

`Dropout.new(p)` принимает `0 ≤ p < 1` и запускается в режиме обучения.
`eval()` переключает его в режим инференса. Инференс и обучение с `p == 0`
возвращают вход без изменений и выполняют ноль случайных выборок. При
положительном `p` прямой проход семплирует маску и масштабирует сохранённые
элементы на `1 / (1 - p)`. Вызов внедрённого провайдера `Random`, реализованного
обычными методами записи, также может завершиться ошибкой во время выполнения
при выборе метода провайдера.

Используйте `Parameterized.params()` и `params_mut()` для записей параметров с
состоянием градиента. `Parameter.from_tensor(data)` принимает существующий
тензор с плавающей точкой. `Parameter.new(shape)` создаёт нули и требует
`ComputeDevice`. Оптимизатор получает изменяемые ссылки на параметры в `step`
и `zero_grad`. И `SGD.simple(lr)`, и `AdamW.new(lr, weight_decay)`
поддерживают чтение и изменение скорости обучения через `Optimizer`.

`core.math.simple.train` принимает модель, реализующую оба протокола:
`Trainable<SimpleTensor, SimpleTensor>` и `Parameterized`. Реализуйте
`zero_grad` для очистки градиентов модели и `backward` для накопления
переданной производной в её параметрах. Каждый непустой батч задаёт по одному
целочисленному индексу класса на строку логитов. Цикл обучения очищает
градиенты, запускает прямой и обратный проходы модели, затем передаёт
`params_mut()` в `AdamW.step`. Оптимизатор сохраняет свои моменты между
эпохами в одном вызове `train`. Пустая эпоха оставляет веса без изменений.

Например, рассмотрим двухклассовую модель, которая добавляет по одному смещению
на класс к нулевым входам. Установите оба смещения в `1.0` и обучайте на
классе `1` один раз за эпоху. На интерпретаторе VBC на CPU две эпохи при
встроенной скорости обучения `0.001` и затухании весов `0.01` дают смещения
приблизительно `0.9979800363` и `1.0019799639`. Сообщаемая функция потерь
снижается с `0.6931` до `0.6921`.

В режиме обучения `BatchNorm.new(channels).forward(input)` сохраняет ось 1 для
каналов и вычисляет среднее и генеральную дисперсию каждого канала по батчу и
всем пространственным осям. Выход имеет ту же форму, что и вход. При начальном
масштабе один и сдвиге ноль канал с постоянным входом даёт нули.

| Операция | Входы |
| --- | --- |
| `Linear.new` | Ширина входа, ширина выхода, флаг смещения |
| `Embedding.new` | Размер словаря, ширина эмбеддинга |
| `Conv2d.new` | Входные каналы, выходные каналы, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Срез формы / ширина / число признаков |
| `MultiHeadAttention.new` | Ширина эмбеддинга, число голов, вероятность dropout |
| `FeedForward.new` | Ширина, скрытая ширина, вероятность dropout, активация |
| `TransformerBlock.new` | Ширина, число голов, скрытая ширина, вероятность dropout |
| `RoPE.new` | Положительная чётная ширина и положительное основание частоты |
| `SGD.new` | Скорость обучения, импульс, затухание весов |
| `CosineScheduler.new` | Начальная скорость, минимальная скорость, шаги разогрева, всего шагов |
| `LinearWarmup` | `target_lr` и `warmup_steps` |
| `cross_entropy_loss` | Логиты с плавающей точкой `[batch, classes]` и целочисленные индексы классов `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Тензоры предсказаний и целей |
| `clip_grad_norm` | Изменяемый список параметров и неотрицательная максимальная норма |

Функции активации включают `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis` и `softplus`.

---

## Слой 8 — SSM и распределённые вычисления {#layer-8-ssm-distributed}

### `math.ssm` — модели пространства состояний {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

В интерпретаторе байткода `DataParallel<M, I, O>.new(model, devices)`
настраивает клонируемый `Module<DynTensor<I>, DynTensor<O>>` для обработки
батча строк. `I` и `O` по умолчанию равны `Float`. Передайте непустой срез
элементов `Device.CPU`. При одном элементе CPU `forward` вызывает исходную
модель один раз. При нескольких элементах он по порядку обходит непустые
шарды, передавая каждому клон модели. Размеры шардов различаются не более чем
на одну строку, причём лишние строки назначаются первым шардам. Например, пять
строк и два элемента дают батчи размера три и два. Выходы конкатенируются
вдоль оси ноль в порядке входов. Пустой батч проходит через исходную модель
один раз.

`parameters()` и `parameters_mut()` предоставляют доступ к весам исходной
модели. Сделанные там изменения видны клонам, создаваемым при следующем
`forward`. Элементы GPU отвергаются при конструировании обёртки. На macOS
нативная компиляция прямого прохода с несколькими репликами может остановиться
до выполнения, когда компилятор не может определить размещение упакованного
массива через ветви.

`ProcessGroup.world()` читает переменные запущенного воркера `WORLD_SIZE` и
`RANK`, либо переменные Open MPI `OMPI_COMM_WORLD_SIZE` и
`OMPI_COMM_WORLD_RANK`. Каждая пара должна передаваться целиком. Если
присутствуют обе пары, их размеры и ранги должны совпадать. Если нет ни одной
пары, процесс получает ранг ноль в мире из одного процесса.
`ProcessGroup.from_ranks(ranks)` принимает непустой упорядоченный список
различных мировых рангов. Его `rank()` — позиция вызывающего в этом списке.
Вызывающий вне группы не может участвовать. [Окружение воркеров](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Окружение Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

В одноэлементной группе редукции сохраняют переданные значения. `all_gather`
и `gather` добавляют ведущую ось длины один. `broadcast` и `gather` определяют
свой источник или получатель по мировому рангу. Коллективная операция,
требующая второго процесса, сообщает, что межпроцессный транспорт недоступен.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
разделяет выходные признаки по группе. При отключённой сборке каждый ранг
возвращает собственные выходные столбцы. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` разделяет входные признаки. Оба
конструктора требуют `Random` и `ComputeDevice`, а разделяемое число признаков
должно нацело делиться на размер группы. `with_bias()` добавляет обучаемое
смещение, инициализированное нулями. `parameters_mut()` возвращает локальную
матрицу весов, за которой следует необязательное смещение.

`RowParallelLinear.local_contribution(input)` вычисляет локальное
произведение до суммирования или добавления смещения. Для полного входа
`[1, 2, 3, 4]` и локальных строк весов `[1, 2]` и `[3, 4]` два вклада равны
`5` и `25`. При включённом `input_is_parallel` передавайте только входные
признаки этого ранга. Полный построчно-параллельный `forward` суммирует вклады
и добавляет смещение один раз. Он требует коллективной операции группы, как и
постолбцово-параллельный `forward` со сборкой.

`DistributedDataParallel` принимает модель и группу процессов.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` принимает
упорядоченный список унарных стадий `CheckpointSegment<T>` и их мировых рангов.
Для локального `OneFOneBSchedule` метод `forward_backward_1f1b(inputs, &objective)`
прогоняет каждый микробатч через каждую стадию, применяет скалярную целевую
функцию, затем вызывает `pullback` каждой стадии в обратном порядке. Удалённое
размещение завершается ошибкой до запуска первой стадии. У других вариантов
расписания нет исполнителя.

Целевая функция — это унарный `CheckpointSegment<T>`, выход которого содержит
один элемент. Его `pullback` получает затравку `1 / num_microbatches`.
Возвращаемый `PipelineStep<T>` предоставляет среднюю потерю через
`mean_loss()` и по одному входному градиенту на микробатч, в порядке входов,
через `input_gradients()`. Для входов `2` и `−1`, стадий `x²` и `3x + 1` и
квадратичной целевой функции средняя потеря равна `92.5`, а входные градиенты
равны `156` и `−24`.

`FSDP<M, In, Out>` оборачивает `Module<In, Out>`. Типы входа и выхода по
умолчанию равны `DynTensor<Float>`. В одноэлементной группе каждый параметр и
его градиент сохраняют исходные формы и значения. Вызовы `parameters_mut()`
изменяют модель, используемую при следующем `forward`. `NoShard` и
`ShardGradOp` могут выполнять реплицированный прямой проход локально. При
нескольких участниках `FullShard` требует обмена параметрами, а
`reduce_scatter_grads()` требует обмена градиентами. Запрос любого из этих
обменов или настройка смешанной точности приводит к ошибке до вызова модели
или обновления параметров.

`ActorMesh.spawn(dims, init, capacity)` создаёт локальных акторов и
ограниченные FIFO-почтовые ящики. Запускатель поддерживает один хост. Он
вызывает `init(rank)` один раз для каждого логического GPU и слота конвейера в
порядке рангов. Например, `MeshDims.new(1, 2, 2)` создаёт четыре актора с
рангами от 0 до 3. Используйте `mesh.state_at(rank)` для чтения текущего
состояния актора.

Вызовите `mesh.broadcast(message)` с клонируемым сообщением типа актора.
Его `List<Bool>` фиксирует, принял ли каждый почтовый ящик сообщение, в порядке
рангов. Полный или закрытый ящик возвращает `false`. Вызов
`mesh.process_one(rank)` доставляет старейшее сообщение этому актору и
возвращает его необязательный ответ. Пустой ящик сообщает `TryRecvError.Empty`,
пока открыт, и `TryRecvError.Disconnected` после закрытия.

`mesh.slice_mesh(selector)` выбирает ранги вдоль осей хоста, GPU и конвейера.
Две пересекающиеся выборки адресуют одних и тех же акторов. Передайте исходную
сетку в метод `broadcast`, `process_one` или `close` выборки. Для сетки с
двумя GPU и двумя слотами конвейера выбор GPU 1 и всех слотов конвейера
нацелен на ранги 2 и 3.

`RdmaRef<T>.from_local(value, actor)` передаёт значение во владение транспортному слою. Предоставьте доверенный `RdmaContext` с уникальным идентификатором домена и реализуйте `RdmaPayload` для типа значения. Токен области обозначает одно поколение регистрации. Перед передачей `fetch` и `write` проверяют домен и действительность регистрации. После `is_valid()` регистрацию могут отозвать, поэтому провайдер обязан повторно проверять владельца и поколение в момент чтения или записи. Аппаратный драйвер RDMA в стандартную библиотеку не входит.

---

## Слой 9 — Агенты, RAG, защитные механизмы {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` принимает системное сообщение и подставляет JSON
Schema, возвращаемую `T.json_schema()`. Реализуйте `JsonSchemaType` и
`TryFrom<JsonValue, Error = AgentParseError>` на типе результата. Примеры,
передаваемые в `add_example`, используют `core.encoding.json.JsonValue`.
`parse_response` принимает законченный документ JSON или ответ в блоке кода
JSON, отвергает повторяющиеся ключи объекта и пробрасывает ошибку преобразования
типа результата. Синтаксическая ошибка несёт байтовое смещение в ответе.

`FunctionCall.parse_arguments<T>()` читает один законченный документ JSON из
вызова. Реализуйте `TryFrom<JsonValue, Error = AgentParseError>` на `T` для
валидации декодированных аргументов. Завершающий текст, блоки кода Markdown и
значения, отвергнутые преобразованием, возвращают ошибку.

`PromptTemplate<Params>` использует текстовые значения, предоставляемые
`Params.to_map()`. Для шаблона вроде `é {name}, {name}` рендеринг с именем
`Ada` даёт `é Ada, Ada`. Рендеринг сохраняет неизвестные заполнители и
фигурные скобки внутри подставляемых значений. Используйте `validate(&params)`,
чтобы проверить, что для каждого заполнителя передано значение.

`Agent.think(&mut self, observation: Text)` возвращает ответ типа `Text`.
`Agent.act(&mut self, action: Text)` возвращает `Result<JsonValue, Error>`. Его
значение успеха использует `core.encoding.json.JsonValue`.
Оба метода получают владеемый запрос, который агент с состоянием может
сохранить после возврата из вызова.

Зарегистрируйте `Tool` через `LLMAgent.with_tool(tool)` или
`ReActAgent.with_tool(tool)` и используйте возвращённого агента.
`Tool.execute` получает разделяемую `Map<Text, JsonValue>` и возвращает
`Result<JsonValue, Error>`. Инструмент, складывающий число символов метки с
числом, получает текст `é,к` и целое `7` из `score(label="é,к", count=7)` и
может вернуть `JsonValue.JsonInt(10)`. Форма JSON
`{"name":"score","arguments":{"label":"x","count":3}}` передаёт те же типы
аргументов. Неизвестный инструмент или некорректно оформленный именованный
аргумент возвращает ошибку.

Успешный вызов инструмента добавляет его результат JSON в диалог. Запуск ReAct
передаёт этот результат модели как следующее наблюдение, либо передаёт ошибку,
если инструмент завершился сбоем. Финальный ответ завершает цикл. Исчерпание
`with_max_iterations(n)` возвращает ошибку. Замена инструмента под тем же
именем сохраняет прежний инструмент в любом другом агенте, который всё ещё
владеет им. Последовательные прямые вызовы `act` на одном и том же
зарегистрированном `LLMAgent` могут выдать диагностику сохранённой ссылки при
проверке типов.

`LLMAgent` включает системный промпт и предыдущие ходы при генерации ответа.
`generate(&prompt)` читает историю диалога. `think(observation)` также
сохраняет сообщение пользователя и ответ ассистента как один ход. Вызов
`reset()` очищает ходы и сохраняет системный промпт.

`with_max_tokens(n)` ограничивает каждый ответ `n` сгенерированными токенами.
Нулевой бюджет пропускает вызов модели. При положительном бюджете токенизатор
должен предоставить непустой префикс. Модель получает полный префикс на каждом
шаге и выдаёт логиты формы `[1, длина префикса, словарь]`. Генерация
останавливается до добавления EOS (ID токена 2) в ответ.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` принимает
раздельные реализации `Guardrail`. Например, входной
`LengthGuardrail.max_only(3).with_truncation()` передаёт агенту `"écl"` для
наблюдения `"éclair"`. Выходное правило проверяет ответ из `think`.
Заблокированное действие возвращает ошибку до того, как `act` дойдёт до
лежащего в основе агента.

`GuardedAgent<A>` по умолчанию устанавливает оба типа политик в `GuardrailChain`.
Цепочка, владеющая разнородными правилами, вызывает ошибку
времени выполнения при освобождении стёртого правила. Повторные изменяемые
вызовы на агенте с такими цепочками также могут вызывать диагностику
сохранённой ссылки при проверке типов. Конкретные типы правил сохраняют
информацию о владении.

`LlmTokenizer.encode(&text)` возвращает `List<U32>`, а `decode(tokens)`
принимает `&[U32]`. Чтобы передать ID токенов модели, постройте тензор CPU с
помощью `DynTensor.from_indices(values, shape)`. Входные значения — это
строчный `&[USize]`, и их количество должно равняться произведению размерностей.
`to_indices()` возвращает точные целочисленные значения в строчном порядке.

`SpeculativeDecoder.new(draft, target, k)` принимает две каузальные модели,
реализующие `Module<DynTensor<USize>, DynTensor<Float>>`. Передайте непустой
тензор токенов CPU формы `[1, length]` в `generate_step(&ids)`. Каждая модель
получает полный префикс и возвращает логиты формы
`[1, длина префикса, словарь]`. Черновая модель предлагает `k` жадных токенов.
Один вызов целевой модели проверяет предложения по предсказаниям с
предшествующих входных позиций.

Результат — пара, содержащая выпущенный `List<U32>` и его длину. При первом
расхождении список завершается исправлением целевой модели. Если все
предложения совпали, список включает один дополнительный токен целевой модели.
Нулевой бюджет вызывает целевую модель один раз и возвращает один токен.

`ContinuousBatcher.new(model, max_batch_size)` принимает положительный размер
батча. Передайте ID токенов и бюджет генерации через `add_request` и сохраните
возвращённый ID запроса. Каждый `step()` принимает запросы из очереди в порядке
поступления, выполняет один вызов модели для активных запросов, которым нужны
токены, и возвращает завершённые пары `(id, tokens)`. Запрос завершается по
исчерпании бюджета токенов или на EOS (ID токена 2). Запрос с нулевым бюджетом
возвращает пустой список. Положительный бюджет требует непустого префикса.

Модель получает дополненный справа тензор CPU формы `[batch, time]` и
возвращает логиты формы `[batch, time, vocabulary]`. Планировщик берёт каждое
предсказание в позиции последнего токена данного запроса. Шаг, содержащий
только запросы с нулевым бюджетом, пропускает вызов модели.

В интерпретаторе `sample_top_p(logits, p)` трактует элементы непустого
`DynTensor<Float>` как одно распределение. Она сортирует вероятности токенов
от наибольшей к наименьшей, оставляет кратчайший префикс, сумма вероятностей
которого не меньше `p`, и семплирует внутри этого префикса. Возвращаемое
`U32` — индекс в логическом строчном порядке. При нулевой вероятностной массе
семплер выбирает наиболее вероятный токен. Пустой тензор или `p` вне `[0, 1]`
вызывает ошибку. Нативный бэкенд понижает эту операцию к argmax для любого `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` строит слой инференса из `Linear` и
сохраняет его необязательное смещение. Каждая выходная строка матрицы весов
получает собственный масштаб и нулевую точку. Обе поддерживаемые разрядности
кода, 4 и 8 бит, используют знаковое побайтовое хранилище. В интерпретаторе
`forward` принимает входной вектор или батч векторов, последняя размерность
которых равна ширине входа.

`CallableTool<Params, Output>` разбирает один документ JSON и вызывает
переданную функцию, когда `Params.try_from` принимает его значение. Реализуйте
`JsonSchemaType` и `TryFrom<JsonValue, Error = AgentParseError>` на типе
параметров и `Into<JsonValue>` на типе результата. Например, инструмент,
удваивающий неотрицательное целое число, возвращает `JsonValue.JsonInt(14)` для
текста аргументов `7`. Некорректный JSON и значения, отвергнутые типом
параметров, вызывают ошибку.

`FunctionCallingAgent.with_tool(tool)` регистрирует `ExecutableTool`. Его схема
задаёт имя, описание и схему параметров, отправляемые модели.
`generate_with_tools(messages)` принимает ответ модели с массивом `tool_calls`.
Каждый элемент содержит ID, имя и JSON-значение аргументов. Например, этот
ответ по порядку вызывает два арифметических инструмента.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Когда `offset` прибавляет три, а `scale` умножает на три, следующий вход модели
содержит `5` под `first` и `12` под `second`. Ошибки инструментов также несут
свой ID вызова. Затем модель может вернуть финальный текст. Пакет,
превышающий оставшийся бюджет, выполняет ноль вызовов. Отсутствующий аргумент
или пустой пакет возвращает ошибку. `ToolChoice.Required` требует начального
вызова, `Specific(name)` проверяет весь пакет на соответствие этому имени, а
`None` пропускает диспетчеризацию инструментов.

`FunctionCallResult.success(id, value).to_message_content()` возвращает
`MessageContent.FunctionResultContent`. Его публичное поле `name` содержит ID
вызова, а публичное поле `content` — текст JSON результата.

`MemoryStore.new(model, dimension)` принимает модель эмбеддингов, которая
возвращает по одному конечному ненулевому вектору указанной размерности для
каждого текста. `add(content, metadata)` сохраняет одну запись.
`add_batch(contents, metadata_list)` сопоставляет каждый текст карте
метаданных на той же позиции и требует списков одинаковой длины.

`retrieve(&query, k)` возвращает до `k` пар из текста и косинусного сходства,
упорядоченных по убыванию оценки, причём при равенстве первыми идут более
ранние записи. Пустое хранилище или нулевой лимит возвращают пустой список без
вызова модели. `remove(predicate)` удаляет каждую запись, чьи метаданные
удовлетворяют предикату.

### `math.guardrails` {#math-guardrails}

Используйте `ClassificationResult.new()` для создания пустого результата.
Вызовите `set_score(label, score)`, чтобы записать или заменить уверенность в
диапазоне от 0 до 1 включительно. `get(&label)` возвращает `Maybe<Float>`.
Отсутствующая метка возвращает `Maybe.None`. Нулевая оценка возвращает
`Maybe.Some(0.0)`. `exceeds_threshold(&label, threshold)` допускает равенство
и возвращает `false` для отсутствующей метки.

| API | Назначение |
|---|---|
| `ContentClassifier.new(model)` | Обернуть модель с порогами категорий по умолчанию. |
| `Guardrail` | Протокол для проверки входного и выходного текста. |
| `PIIFilter.with_patterns(patterns, replacement)` | Использовать переданные вызывающим шаблоны редактирования и текст замены. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Проверить оценки тем по настроенным спискам. |
| `GuardrailChain.new(mode)` | Собрать проверки входа и выхода в режиме `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Прикрепить отдельные проверки ко входу и выходу агента. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight по умолчанию 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` принимает заимствованный срез документов. Вызывающий может
построить локальный `List<Document>` и передать его срез обобщённому хранилищу.
Хранилище, сохраняющее документы за пределами вызова, должно владеть
удерживаемыми данными. Реализация HNSW клонирует документы, у которых есть
эмбеддинги.

`TextChunker.chunk` измеряет размер и перекрытие в скалярных значениях Unicode.
Разделитель учитывается в целевом размере. При целевом размере четыре,
перекрытии один и разделителе `|` строка `A𝄞|λ|界` даёт `A𝄞|λ` и `λ|界`.
Абзацы сохраняются целиком, поэтому фрагмент может превышать целевой размер.

`TextChunker.chunk_with_metadata(&text, &metadata)` возвращает список
документов. Каждый документ владеет картой метаданных с переданными записями,
индексом `chunk_index` (с нуля) и общим числом `total_chunks`. Текстовый
`source` задаёт префикс ID документа. Например, источник `manual` даёт
`manual_0` и `manual_1`. Отсутствующий источник или источник другого типа даёт
префикс `doc`. Входная карта сохраняет своё исходное содержимое.

`Document.clone()` даёт копии собственную карту метаданных. Вы можете заменить
или добавить запись метаданных у копии, тогда как исходный документ сохранит
свои записи.

`HNSWIndex.search(&query, k)` ранжирует соседей по евклидову расстоянию и
возвращает до `k` пар из ID документа и оценки сходства. Оценка равна
`1 / (1 + distance)`, так что более близкие соседи идут первыми. Поиск с
`k = 0` возвращает пустой список.

---

## Чистая математика {#pure-mathematics}

Интерфейсы, исполняемые модели и явные математические допущения, используемые
системой верификации и `theory_interop`. Поддержка различается по ветвям:
объявленный протокол, булева проверка закона и проверенное ядром доказательство
дают разные гарантии.

- **`algebra`** — группы, кольца, поля, решётки, модули.
- **`graph`** — категориальные, симплициальные и спектральные графовые структуры.
  `graph.dijkstra` вычисляет минимальные веса из одной вершины в
  ориентированном графе с неотрицательными весами рёбер. Возвращаемая `Map`
  присваивает ноль стартовой вершине, даже если она отсутствует в графе, и
  опускает остальные недостижимые вершины. Параллельные рёбра и рёбра с
  нулевым весом участвуют в одном и том же расчёте путей. Интерпретатор
  выполняет алгоритм на `AdjacencyList`. На macOS нативная компиляция
  останавливается при разрешении целочисленного итератора
  диапазона в поиске минимального расстояния.
- **`category`** — категории, функторы, естественные преобразования,
  сопряжения, монады, пределы, копределы.
- **`topology`** — общая (теоретико-множественная) топология, многообразия,
  гомологии.
- **`analysis`** (и `analysis_axioms`) — вещественный, функциональный анализ, теория меры.
- **`logic`** — высказывания как типы, термы доказательств, разрешимость.
- **`hott`** — кубическая HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, плюс конкретные носители `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Фактор-провайдер `Q` использует отношение `R`,
  реализующее `QuotientRelation<A>`. Для упорядоченной пары `(a, b)` выражение
  `R.at(a, b)` даёт тип её свидетельства. При наличии свидетеля этого типа
  `Q.relate(a, b, witness)` возвращает путь от `Q.class(a)` к `Q.class(b)`.
- **`hott_theorems`** — доказанные теоремы HoTT о транспорте, группоиде путей,
  `ap` и конкретные теоремы `PathInt` (см. ниже).
- **`cubical`** — интервальные операции, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — операды, `E_n`-операды, ∞-операды.
- **`number_theory`** (и `number_theory_axioms`) — натуральные числа Пеано,
  простые числа, делимость, модулярная арифметика.
- **`coding`** — двоичный код Хэмминга `[7, 4, 3]` и плоскость Фано `PG(2, 2)`
  (см. ниже).

### Теоремы гомотопической теории типов (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

Модуль `core.math.hott_theorems` доказывает свойства транспорта, группоида
путей, функториальности и целочисленных путей поверх примитивов
`core.math.hott` без единого объявления `axiom`:

| Группа | Тактика доказательства | Доказанные теоремы |
| --- | --- | --- |
| Леммы о транспорте (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Структура группоида типов (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Функториальность `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Конкретные `PathInt` и законы равенства | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Алгебраическое кодирование (`core.math.coding`) {#algebraic-coding-core-math-coding}

Модуль `core.math.coding` реализует совершенный двоичный код Хэмминга
`[7, 4, 3]` над полем `F_2` на чистой битовой арифметике вместе с его стратом
веса 3 — семипрямой плоскостью Фано `PG(2, 2)`. Слова представлены битовыми
масками `Int`, где координата `j ∈ 1..=7` соответствует биту `j - 1`, а
столбец `j` проверочной матрицы `H` равен `binary(j)`, благодаря чему синдром
одиночной битовой ошибки в координате `j` равен `j`.

| Элемент | Сигнатура / значение | Семантика |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Маски строк проверочной матрицы кода Хэмминга `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Бесцикловой SWAR-подсчёт числа единиц (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Вес по модулю 2 (`0` или `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` на кодовых словах, либо координата `1..=7` единственной ближайшей одиночной ошибки |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` тогда и только тогда, когда `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Исправляет любую одиночную ошибку (тождественна на кодовых словах) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Систематический кодер: биты `d0..d3` в координатах `3, 5, 6, 7`, биты чётности в `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Извлекает 4-битный полубайт данных (`0..15`) из кодового слова |
| `hamming_codewords` | `fn() -> List<Int>` | Все 16 кодовых слов в порядке возрастания |
| `fano_lines` | `fn() -> List<Int>` | Семь прямых Фано `PG(2, 2)` в виде 7-битных масок кодовых слов веса 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Семь прямых Фано в виде 3-точечных подмножеств `{p, (p + 1) % 7, (p + 3) % 7}` множества `{0..6}` |

Доказанные теоремы (`proof by auto`) в `core.math.coding`:
`hamming7_perfect_tiling` (шары радиуса 1 вокруг 16 кодовых слов однозначно
покрывают все 128 7-битных слов) и `hamming7_weight_census` (точное
распределение весов `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // искажаем координату 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Категорные модели и свидетельства законов {#categorical-models-and-law-evidence}

`InfinityCategory` объявляет свой тип объектов `Object`, тип стрелок `Arrow` и
чистые операции концов `source` и `target`. Для `p: &F` при `F: InfPresheaf<C>`
выражение `p.sections(c)` является типом сечений этого предпучка над объектом
`c`. Ограничение вдоль `f: C.Arrow` принимает сечение типа
`p.sections(C.target(f))` и возвращает сечение типа `p.sections(C.source(f))`.
Сечение из другого предпучка или от другого конца требует свидетельства того,
что эти два типа совпадают.

Сайт (site) объединяет категорию с топологией на этой категории. При
`category: C` и `topology: J`, где `J: GrothendieckTopology<C>`, вызов
`Site.new(category, topology)` конструирует `Site<C, J>`. Его методы
`category()` и `topology()` заимствуют переданные значения. Например, на
категории с одним объектом и его тождественной стрелкой грубейшая топология
требует, чтобы решето содержало тождественную стрелку. Топология, в которой
покрывает каждое решето, допускает и пустое решето.

Терминальная модель `point_simplicial_set()` реализует `InfinityTopos` с одним
объектом и одной стрелкой, оба типа `()`. Её предпучковое представление
использует пустую категорию. В каждой степени единственное пустое семейство
компонент соответствует постоянному симплексу в вершине ноль. Взятие грани
или вырождения отвергает симплекс в другой вершине. На этой модели
`is_presentable()` возвращает `true`, а `is_cocartesian_closed()` проверяет
две композиции вычисления и транспонирования на единственной стрелке. Оба
метода возвращают `Bool`.
[Терминальная точечная модель](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Модель `SheafInfinityTopos<C>` объявляет свою `Topology`, тип пучкификации для
каждого предпучка и тип представимого пучка для своего вложения Йонеды. Для
`site: Site<C, X.Topology>` вызов `construct_sheaf_topos<C, X>(site)` вызывает
`X.from_site(site)` и возвращает выбранную вызывающим модель `X`.
[Объявления пучков и сайтов](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Для геометрических морфизмов `f: X → Y` и `g: Y → Z` вызов
`compose_geometric(f, g)` возвращает морфизм из `X` в `Z`. Вызов
`apply_direct_image(&simplex)` применяет прямые действия `f`, затем `g`.
Вызов `apply_inverse_image(&simplex)` применяет обратные действия `g`, затем
`f`. Две промежуточные категории должны совпадать. `id_geometric<X>()` задаёт
тождественные действия, сохраняющие входной симплекс. Библиотека хранит
объявления сопряжённости и левой точности как булевы значения. Вычисление
отображения симплексов проверяет его действие на данном входе.
[Объявления геометрических морфизмов](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
предоставляет `Category<Obj, Mor>` с явными носителями объектов и морфизмов.
`Mor` — плоский тип: `source` и `target` являются операциями, а не индексами,
ограничивающими, какие объекты соединяет морфизм. `compose(f, g)` означает **g
после f**. Его сигнатура не гарантирует `target(f) == source(g)`; общая модель
должна обрабатывать это условие области определения явно.

Методы `left_identity`, `right_identity` и `associativity` возвращают `Bool`.
Это диагностические запросы. Соответствие протоколу и возврат `true` не
устанавливают универсальные законы категории и не предоставляют значения
доказательств ядра.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
предоставляет `TerminalCategory`, реализующую `Category<(), ()>`. У неё один
объект и одна стрелка, поэтому любая пара стрелок компонуема. Её операции
тождества, композиции, источника и цели исполняемы; запросы законов сравнивают
выражения, построенные из этих операций. Проверка исходного кода, обобщённый
потребитель категорий и сериализация/исполнение VBC используют эту конкретную
модель. Она не является реализацией Set, Cat или Top, и модуль не
предоставляет свидетелей универсальной достижимости или конструкции
Гротендика.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
сохраняет носители в `AccessibleCategory<Obj, Mor, kappa>` и
`LambdaPresentable<Obj, Mor, C, lambda>`, где `C` должна реализовывать
`Category<Obj, Mor>`. `underlying_object` представимого объекта возвращает
`Obj`. Эти интерфейсы задают требования к модели; их булевы запросы не
являются доказательствами регулярности, представимости или достижимости.
Объявления, записанные как `axiom`, остаются явными допущениями.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
хранит конечные задания (презентации). Конструирование `FiniteCategory` или
добавление записи в таблицу не сертифицирует её законы. Её API поиска
тождеств и композиций возвращают пустой `Text` для отсутствующих записей,
поэтому вызывающий код не должен трактовать отсутствующую запись как
установленное тождество или композицию.

Отдельная
[нативная программа проверки конечных категорий](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
валидирует снимок конечного задания. Она требует тождественный морфизм для
каждого объекта и композицию для каждой компонуемой пары, проверяет концы, а
также проверяет уравнения тождественности и ассоциативности. Она также
перепроверяет сохранённые записи таблицы, включая те, на которые повлияла
замена морфизма. Эта программа проверки не вызывается автоматически из API
заданий Verum, а успех для перечисленной конечной модели не доказывает
утверждение о бесконечной категории.

### Основания ∞-топосов {#topos-foundations}

Модуль верхнего уровня `core.math` реэкспортирует `OrthomodularLattice` из
`core.math.algebra`, `MeasurableSpace` из `core.math.analysis` и
`SymmetricMonoidalCategory` из `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, мера, коммутатор.
- **`giry`** — `ProbabilityMeasure`, монада Жири, `LlmOracle`.
  Используйте `FunctorProposal.new(name, log_prob)` для передачи оценок в
  порядке словаря. Метод оракула `softmax_probs(&proposals)` возвращает по
  одной вероятности на предложение в том же порядке. При температуре 2 оценки
  `2 * ln(3)`, ноль и минус бесконечность дают вероятности 0.75, 0.25 и ноль.
  Минус бесконечность маскирует предложение. Пустой список даёт пустой список.
  Непустой список должен содержать конечную оценку. Метод отвергает NaN и
  положительную бесконечность, а оракул требует положительную конечную
  температуру.
- **`epistemic`** — конечные графы утверждений и покрытие статусов.
  `Theory.is_covered_by(&witnesses)` принимает список карт из ID утверждений
  в `EpistemicStatus`. Каждое целевое утверждение должно встречаться хотя бы в
  одной карте со статусом не ниже целевого. Разные карты могут свидетельствовать
  разные утверждения. Пустая цель покрывается пустым семейством. Отозванное
  целевое утверждение всё равно требует свидетеля под собственным ID.
  [Объявления теорий и статусов](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — когезивная структура: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — конечная свёртка Дэя, единица Йонеды и
  `CognitiveExtension`.
- **`sdg`** — синтетическая дифференциальная геометрия: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`) и модальные обёртки
  `ImModality` / `RhModality`.

#### Математические ожидания и относительная энтропия {#expectations-and-relative-entropy}

`MeasuredSpace` предоставляет `integrate_reference`, который интегрирует
скалярную наблюдаемую по своей опорной мере. Вызовите `Shared.new(space)` один
раз и передавайте клоны этого дескриптора плотностям над той же опорной мерой.
`ProbabilityMeasure.new(density, reference)` требует плотность типа
`fn(Float) -> NonNegative`, где `NonNegative` берётся из `core.math.constants`.
Конструктор проверяет, что проинтегрированная масса отличается от единицы не
более чем на `1e-12`. `measure.expect(&observable)` взвешивает наблюдаемую по
плотности. Точки с нулевой плотностью дают нулевой вклад, даже если
наблюдаемая там бесконечна.

Например, зададим точкам 0 и 1 опорные веса 2 и 1. Плотности
`p = (1/8, 3/4)` и `q = (1/4, 1/2)` тогда дают вероятности `(1/4, 3/4)` и
`(1/2, 1/2)`. Математическое ожидание `p` равно 0.75. При натуральных
логарифмах `kl_divergence(&p, &q)` составляет около 0.130812, а обратная —
около 0.143841. Множество с положительной `p`-массой, где `q` обращается в
ноль, даёт положительную бесконечность. `RadonNikodym.new(q, p)` даёт
плотность `p` относительно `q`, здесь 0.5 в точке 0 и 1.5 в точке 1.
Конструктор отвергает положительную `p`-массу на `q`-нулевом множестве. Его
производная принимает значение ноль в общих точках нулевой меры.

Мера Дирака вычисляет наблюдаемую в своей точке. Постройте её через
`giry_unit(reference, point)` или используйте `measure.into_giry()` для
плотности. `giry_map(mu, f, target)` вычисляет математические ожидания путём
композиции наблюдаемой с `f`. `giry_bind(mu, kernel)` интегрирует условное
ожидание ядра по `mu`. Конструируйте ядро через
`MarkovKernel.new(source, target, conditional)`, используя тот же разделяемый
источник, что и `mu`. Для композиции двух ядер используйте общий объект в
качестве цели первого и источника второго.

`core.math.quantum_logic.axiom_antitone(a, b)` и
`axiom_orthomodular_law(a, b)` принимают `OrthomodularLattice` с `PartialEq`.
Обе функции выводят порядок из `a.meet(b).eq(a)`. Когда `a ≤ b`, первая
проверяет `b⊥ ≤ a⊥`, а вторая проверяет `a ∨ (a⊥ ∧ b) = b`. Обе импликации
выполняются, когда `a ≤ b` ложно. `Bool2` и `Pow2` в `core.math.examples`
реализуют это равенство.

В `core.math.day_convolution` тип `Presheaf<C>` хранит дескриптор множества
сечений, функции ограничения и функториальности для базовой категории
`C: Category<Int, Int>`. Вызовите `day_conv(base, f, g)`, чтобы соединить два
предпучка на этой категории. Пять аргументов `convolve` — это заимствованная
свёртка, заимствованный свидетель, реализующий `SmcFull<C>`, целевой объект и
две функции, перечисляющие сечения `f` и `g` над объектом. Для каждой стрелки
из `a ⊗ b` в цель результат содержит по одному `FactorizationTriple` на каждую
пару сечений. Его публичные поля: `obj_a`, `obj_b`, `mor`, `fa` и `gb`. Этот
список является свободным заданием коконца (coend). Вычисление самого коконца
требует факторизации по переиндексации вдоль морфизмов.
[Объявления свёртки Дэя](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` принимает модель, реализующую
`CohesiveStructure<H>`, и собирает её базовый топос, четыре функтора, три
составные модальности и три свидетельства сопряжения в запись
`CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` принимает модель
`DifferentiallyCohesive<H>` и включает её три инфинитезимальные модальности и
два дополнительных сопряжения в `DifferentiallyCohesiveData<H>`. Обе функции
требуют `H: InfinityTopos`. Модель предоставляет синхронные функции над
целочисленными дескрипторами объектов.

`composed_apply<H>(&modality, &handle)` однократно применяет внутреннюю
функцию и передаёт её результат внешней функции. Модальность сохраняет
объявленный объемлющий топос `H`. Когда внутренняя функция прибавляет четыре, а
внешняя утраивает результат, составная модальность формы отображает дескриптор
`5` в `27`.
[Объявления когезивной структуры](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Построение преобразованных объектов и доказательство законов когезии для
полезной нагрузки требуют конкретной объемлющей модели и верифицированных
отображений сравнения. Модальные обёртки в `sdg` открывают доступ к своим
базовым значениям.
[Объявления SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Конечные покрытия Чеха {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
возвращает `Result<CechNerve, CechNerveError>`. На уровне `k` компонента состоит
из `k + 1` упорядоченных позиций в покрытии. Индекс представляет уровни от 0
до 5 и допускает не более `MAX_CECH_COMPONENTS` (1 000 000) компонент по
запрошенным уровням. Он проверяет их количество до выделения памяти под свою
копию покрытия и вычисляет отдельные кортежи по запросу.

`component_count(level)` возвращает число кортежей.
`component(level, ordinal)` возвращает дескрипторы их элементов в
лексикографическом порядке позиций. `face(level, ordinal, position)` удаляет
одну позицию, а `degeneracy(level, ordinal, position)` повторяет её. Эти
операции возвращают `Maybe`. Равные дескрипторы в разных позициях сохраняют
отдельные порядковые номера. Для покрытия `[1001, -12]` порядковый номер 2 на
уровне 1 обозначает `[-12, 1001]`. Его грани имеют порядковые номера 0 и 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` проверяет
предложенное глобальное целочисленное сечение конечного предпучка со значениями
в множествах. Передайте реализацию `CechRestrictions`, чей метод `to_member`
ограничивает кандидата на элемент покрытия. Его методы `from_first` и
`from_second` ограничивают два локальных сечения на одно и то же упорядоченное
пересечение. Непустое покрытие требует уровня 1. Проверка точно сравнивает все
локальные сечения и каждое упорядоченное пересечение. Ошибка указывает на
недостающие данные или на первое расхождение. Успех верифицирует данного
кандидата. Существование сечения для каждого согласованного семейства,
единственность и высший спуск требуют дополнительных математических
свидетельств.

Вызывающий код передаёт отображения ограничения первым аргументом и
обрабатывает `Result`, возвращённый `compute_cech_nerve`, до проверки
кандидата.
[Объявления конечных покрытий Чеха](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Прочее {#miscellaneous}

- **`complex`** — комплексные числа (`Complex<T>`).
- **`category_finite`** — конечные задания категорий: объекты, морфизмы,
  таблицы тождеств и композиций.
- **`bitvec`** — битовые векторы фиксированной ширины для верифицированного оборудования и криптографии.
- **`observational`** — наблюдательная теория типов (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — разобранные эталонные реализации по слоям алгебры,
  категорий, симплициальных множеств и топологии.
- **`internal`** — `core.math.bytecode.FunctionBody` формирует линейный код VBC для скалярной арифметики, подсчёта битов и чтения метаданных тензора. `core.math.mlir.MLIRBuilder` формирует MLIR для скалярных операций. Метод `emit` выводит тип результата, а `emit_typed` проверяет указанный тип. Перед добавлением инструкции оба построителя проверяют типы операндов и их принадлежность текущему построителю. Метод `finish` возвращает байты или текст модуля без выполнения сгенерированного кода.

  В `core.math.internal` функция `ffi_symbol` ищет точное совпадение имён библиотеки и символа среди переданных записей `FFIExport`. Если совпадений нет или их несколько, она возвращает ошибку. `ffi_call_raw` проверяет число аргументов перед вызовом зарегистрированного адаптера. Адаптер принимает от нуля до трёх аргументов `USize` и возвращает одно значение `USize`. Поиск не загружает библиотеку и не использует целое число как адрес функции.

  `copy_bytes` и `fill_bytes` проверяют весь диапазон до начала записи. Для копирования между пересекающимися участками одного изменяемого среза байтов используйте `copy_bytes_within`. Функция `compare_bytes` сравнивает байты как беззнаковые числа, включая нулевые байты. При выходе за границы функции возвращают `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` возвращает `IntegerValue`. Целое со знаком в пределах 48 бит помещается в одно слово VBC. Для остальных значений `IntegerValue` хранит собственное число `I64`. Метод `to_int()` восстанавливает исходное число. Индекс в таблице виртуальной машины нельзя передавать как слово со встроенным целым.

- **`simple` / `advanced`** — упрощённый API / низкоуровневый API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  заимствует диапазон существующего `List<Byte>`. Она возвращает
  `Maybe.Some(workspace)`, когда диапазон помещается в инициализированный
  список, а его байты занимают смежные адреса. Пустой диапазон допустим.
  Выходящие за границы позиции и непустые интервалы байтовых слотов размером
  со слово возвращают `Maybe.None`. Рабочая область использует переданное
  хранилище с адресацией хоста.

  `workspace.alloc(size, alignment)` возвращает изменяемый срез ровно из
  `size` байтов. Выравнивание — положительная степень двойки, измеряемая по
  фактическому адресу хранилища, включая начальную позицию подреза.
  Недостаток места и недопустимое выравнивание возвращают `Maybe.None` и
  сохраняют курсор. Запрос нулевого числа байтов может расходовать байты
  выравнивания. Пустое хранилище без байтового адреса поддерживает выравнивание
  единица. `capacity()` возвращает исходную длину, `used()` включает
  выравнивание, а `remaining()` возвращает оставшееся место. После последнего
  использования возвращённого среза `reset()` снова делает весь буфер доступным
  и сохраняет его содержимое.

  Чтобы делать последовательные резервирования, передавайте рабочую область в
  функцию, принимающую `&mut Workspace`. Повторный прямой вызов `alloc` на
  локальной рабочей области, извлечённой из `Maybe.Some`, может выдать `E312`
  даже после последнего использования первого среза.
- **`tactics`** — библиотека тактик для автоматизации доказательств.

---

## Пакеты оснований и внешних фреймворков {#foundational-and-framework-packages}

Наряду со слоями научных вычислений и чистой математики, `core.math` содержит
четыре подкаталога и набор модулей MSFS и Diakrisis верхнего уровня,
поддерживающих формальную метаклассификацию, аудит границ доказательств и
межфреймовое взаимодействие.

:::info{title="Различие между доказанными теоремами и аксиомами @framework"}
Модули этой ветви сочетают два различных вида объявлений:

- **Доказанные объявления `theorem`** закрываются стеком верификации Verum
  (`proof by auto`, `proof by cubical` и т. д.) и не вводят новых внешних
  допущений сверх символов, на которые они ссылаются.
- **Объявления `axiom` с `@framework(<corpus>, "<citation>")`** — это явные
  постулаты доверенной границы, ссылающиеся на результаты из внешней
  математической литературы. Каждая транзитивная зависимость от аксиомы
  `@framework` фиксируется в сертификатах доказательств и перечисляется
  командой `verum audit --framework-axioms`.
:::

### Подкаталоги в `core/math/` {#subdirectories-under-core-math}

| Подкаталог | Кольцо | Содержимое | Доказанные теоремы и аксиомы `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` в Ring 2) | Пакеты внешних ссылок: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (метаклассификатор), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; вложенные подкаталоги `owl2_fs/` (W3C OWL 2 Direct Semantics в модулях `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); а также каталог времени выполнения `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Почти полностью состоит из аксиом `@framework` в сочетании с чистыми вспомогательными средствами реестра времени выполнения (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — параметризованное свидетелями зеркало правил ядра Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Только аксиомы `@framework(diakrisis, ...)` (без доказанных объявлений `theorem`). |
| `rich_s/` | Ring 2 | Носители разумной богатой метатеории `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), канонические представители (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic) и контрсвидетели независимости (`non_examples`). | Только аксиомы `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Класс `S_S` S-определимых структур (`class_s_s`: `SSMembership`, `RefinedSSMembership`), аксиомы и носитель леммы 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`), а также `theorems`. | Смешанный: `class_s_s` и `axioms` объявляют аксиомы `@framework(msfs, ...)`; `lemma_3_4.vr` реэкспортирует эти аксиомы и доказывает `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` доказывает `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` и `msfs_refined_ss_depth_nonneg`. |

### Модули Diakrisis и MSFS верхнего уровня {#top-level-diakrisis-and-msfs-modules}

| Модуль | Кольцо | Ключевые типы и исполняемые носители | Граница доказанных `theorem` и `axiom` с `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, конструктивные свидетели (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Только аксиомы `@framework(msfs, ...)` (предложения 2.2 / 2.3 и опровержение `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Только аксиомы `@framework(diakrisis, ...)` (подъём универсумов `κ_1 → κ_2`, отражение Дрейка, непредставимость, точная граница 2 недостижимых кардиналов) |
| `core.math.meta_cls` и `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Разделено: `meta_cls.vr` объявляет шаговые аксиомы `@framework(msfs, ...)`; `meta_cls_theorems.vr` доказывает `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` и `msfs_theorem_9_6_meta_classification_stabilization_full` как `theorem` над этими свидетелями |
| `core.math.syn_mod_axioms` и `core.math.syn_mod` | Ring 2 | Категорные носители `Syn(F)` / `Mod(F)` и мост достижимости | Разделено: `syn_mod_axioms.vr` объявляет аксиомы `@framework(msfs, ...)`; `syn_mod.vr` доказывает `msfs_definition_3_3_o2_via_accessibility` и `syn_mod_lemma_3_4_steps_2_3` как `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Только аксиомы `@framework(msfs, ...)` (определение 4.4 и мосты шагов AFN-T) |
| `core.math.dual_absolute_layer` и `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` и протоколы шагов свидетелей | Разделено: `dual_absolute_layer.vr` объявляет аксиомы `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` доказывает `msfs_theorem_10_4_ac_oc_morita_duality_full` как `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Доказанная `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); ноль объявлений `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Доказанная `theorem` (`open_question_status_dichotomy`); ноль объявлений `axiom` |

---

## См. также {#see-also}

- **[simd](/ru/docs/stdlib/simd)** — SIMD-векторы, которые `math.tensor` использует внутри.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — низкоуровневые примитивы CPU/GPU.
- **[theory_interop](/ru/docs/stdlib/theory-interop)** — реестр теорий, трансляция, аудит когерентности и координаты MSFS, использующие `math.infinity_topos`, `math.kan_extension` и `math.giry`.
- **[action](/ru/docs/stdlib/action)** — предписания на стороне DC и каталог монад Клейсли в паре с `core.math`.
- **[architecture](/ru/docs/stdlib/architecture)** — основание `@arch_module` и аннотации стратов MSFS.
- **[proof](/ru/docs/stdlib/proof)** — сертификаты доказательств, верифицирующие обязательства математических модулей.
- **[Верификация → кубическая теория и HoTT](/ru/docs/verification/cubical-hott)** — кубические типы путей, моделируемые `math.hott` и `math.hott_theorems`.
- **[Верификация → аксиомы фреймворков](/ru/docs/verification/framework-axioms)** — аудит постулатов `@framework` в `core.math.frameworks`.
