---
sidebar_position: 1
title: math
description: "Багатошаровий математичний стек — libm, лінійна алгебра, математичний аналіз, тензори, автодиференціювання, нейронні мережі, моделі простору станів, агенти, чиста математика."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), тоді як піддерева наукових обчислень (включно з advanced, autodiff, checked, complex, internal, tensor), нейронних мереж/SSM/агентів, чистої математики й ∞-топосів (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) та основоположних фреймворків (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) мають часткове покриття в інтерпретаторі; нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/uk/docs/stdlib/math"
---

# `core.math` — Математика {#core-math-mathematics}

`core.math` — багаторівнева математична бібліотека Verum: 10-шаровий стек наукових обчислень поряд із гілкою чистої математики, ∞-топосів та основоположних фреймворків. Вона не залежить від `libm` — кожна скалярна, трансцендентна та лінійно-алгебраїчна процедура реалізована мовою Verum поверх інтринсиків процесора.

- **Шари кілець** (`core/rings.toml`):
  - **Кільце 2 (`data`)**: базовий математичний стек (`core.math` і `core.math.frameworks.msfs.key_symbols`).
  - **Кільце 3 (`runtime`)**: підмодулі мосту до середовища виконання та векторів (`core.math.distributed`, `core.math.random_vec`, `core.math.stack_model`).
  - **Кільце 5 (`domain`)**: зовнішні каталоги аксіом фреймворків і саморозпізнавання (`core.math.frameworks`, `core.math.foundations`).
- **Шляхи підключення:** `core.math` реекспортує найуживаніші сутності з шарів 0–7, або підключайте окремі підмодулі безпосередньо (такі як `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`, `core.math.coding`, `core.math.hott` чи `core.math.frameworks`).
- **Коли обирати `core.math` замість альтернатив:** використовуйте `core.math.simple` для зручних допоміжних засобів тензорів і навчання, `core.math.advanced` для явного тайлінгу, буферів і власних ядер CPU, `core.simd` для сирих переносимих ліній SIMD, а `core.random` для скалярної псевдовипадкової або криптографічно стійкої генерації випадкових чисел.

## Вибір домену `core.math` {#choosing-a-math-domain}

| Робоче навантаження | З чого почати | Кільце | Типові точки входу |
|---|---|---|---|
| Скалярна математика, цілочисельна арифметика, довгі цілі, бітові вектори | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Кільце 2 | `f64_decompose`, `BigUint`, ділення Евкліда / з округленням вниз / вгору |
| Вектори, матриці, розклади, чисельне обчислення | `linalg`, `calculus`, `complex` | Кільце 2 | Матричні операції, транспонування, чисельне інтегрування/диференціювання |
| Тензори, автодиференціювання, нейронні мережі, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Кільце 2 | `DynTensor`, пряме/зворотне автодиференціювання, шари |
| Розподілені колективні операції та векторний ГПВЧ | `distributed`, `random_vec` | Кільце 3 | Метадані колективних операцій, розщеплюваний векторний ГПВЧ |
| Чиста математика, HoTT/кубічна теорія, ∞-топоси та аксіоми фреймворків | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Кільце 2 / Кільце 5 | Шляхи, розшарування, епістемічні теорії, OWL 2 FS |

## Швидкий старт {#quick-start}

Підключайте потрібний підмодуль безпосередньо — тут `core.math.integers` для ділення Евкліда, ділення з округленням вниз та операцій теорії чисел:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Статус модулів {#module-status}

Кожен перевірений модуль `core.math.*` відстежує відповідність у `core-tests/math/`
згідно зі [спільною конвенцією статусів](./status-convention.md#status-keywords):

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — варіанти `DivMode`, ділення Евкліда / з округленням вниз / вгору, НСД/НСК та модульна арифметика |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — конструювання `RandomKey` і операції з розщеплюваними ключами ГПВЧ |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` і примітиви стану агентів |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — беззнакова арифметика довільної точності `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — конструктори та операції бітових векторів фіксованої ширини |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — транспонування матриць та інтерфейс даних лінійної алгебри |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — інтерфейс `OttType` спостережної теорії типів |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — варіанти й теги `Stratum` стратифікації MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — байтові діапазони, цілочисельні носії, володіння сховищем, приведення типів, розріджені (strided) представлення та перевірка меж в інтерпретаторі й AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — побітово точні порівняння для `exp`, `exp2`, `expm1`, `ln` та `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — підмножина прямого та зворотного автоматичного диференціювання |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — типи та метадані колективної комунікації |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — знакові екстремуми, рівності (ties) та модулі в інтерпретаторі й AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` і перевірені/насичувані операції над `Int64` |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — скінченні категорії, об’єкти, морфізми та пошук композиції |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — диференційовні носії, дескриптори GPU, нейромережевий протокол `Module`, примітиви RAG/guardrail/SSM і векторний ГПВЧ |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Набори чистої математики, ∞-топосів і теорії категорій у [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math), що охоплюють алгебраїчні/топологічні/аналітичні структури, шляхи HoTT і кубічної теорії, когезивні модальності, розширення Кана, згортку Дея, матриці густини квантової логіки, протоколи симпліційних/модельних/∞-категорій/∞-топосів, сигма-алгебри Жірі, синтетичну диференціальну геометрію та свідки носіїв епістемічних структур, Діакрізису й MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Набори носіїв аксіом фреймворків у [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks), що охоплюють класифікацію катастроф, епістемічні теги, сорти й лічильники OWL 2 FS, унікальність канонічного реєстру фреймворків та категорні/геометричні протоколи свідків |

## Огляд шарів {#layer-overview}

Плоскі підмодулі в `core/math/` — це окремі файли `.vr` (без кінцевого `/`); лише `frameworks/`, `foundations/`, `rich_s/` та `s_definable/` є підкаталогами.

```text
Layer 9  Agents, guardrails & RAG              agent  guardrails  rag
Layer 8  State-space models & distributed      ssm  distributed (Ring 3)
Layer 7  Neural networks                       nn
Layer 6  Automatic differentiation             differentiable  autodiff
Layer 5  GPU / accelerator                     gpu
Layer 4  Tensor system                         tensor
Layer 3  Numerical analysis & vector random    calculus  random_vec (Ring 3)  (scalar PRNG: core.random.deterministic)
Layer 2  Linear algebra (BLAS-style)           linalg
Layer 1  Scalar math                           constants  elementary  hyperbolic  special
Layer 0  Foundation                            ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Чиста математика:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Основи ∞-топосів:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Основоположні та фреймворкові пакети:** підкаталоги `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, а також модулі Діакрізису та MSFS
верхнього рівня (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Інше:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Шар 0 — Основи {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Функції декомпозиції повертають записи з трьома публічними полями. `sign`
має значення `true` для від’ємного біта знака. `exponent` — це беззнакове
зміщене поле експоненти. `mantissa` містить збережені біти дробової частини.
Відповідна функція композиції приймає тип-запис, показаний нижче.

| Формат | Декомпозиція | Запис | Композиція |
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

`classify` і `classify_f32` розрізняють нуль, субнормальні, нормальні,
нескінченні значення та значення NaN. Модуль також надає відповідні
предикати, а також `signbit` і `copysign`. Для binary64 функції `next_up`
і `next_down` повертають сусіднє представиме значення в обраному
напрямку. `ulp_distance` підраховує кількість представимих кроків, вважає обидва
знакові нулі рівними та повертає `UInt64.MAX`, якщо будь-який із вхідних аргументів є NaN.

Інтринсик `core.intrinsics.conversion.f64_from_bits` реінтерпретує
`UInt64` як binary64. Нативні бітові приведення (bitcast) і серіалізовані константи з рухомою комою
зберігають усі 64 біти, включно з корисним навантаженням NaN.

Регістри інтерпретатора зберігають кожне скінченне значення, нескінченність і сигнальний
NaN. Для тихого NaN знак і молодші 48 бітів дробової частини зберігаються завжди.
Три старші біти корисного навантаження (біти дробової частини з 50-го по 48-й) визначають, які
тихі NaN уміщуються точно. Додатний тихий NaN уміщується, коли ці біти дорівнюють нулю.
Від’ємний тихий NaN уміщується для значень від нуля до шести. Для обох інших
випадків явне бітове приведення або завантаження константи з рухомою комою повідомляє про обмеження
регістра. Результати арифметичних операцій, числа з рухомою комою, імпортовані зі скрипту чи зовнішнього виклику, а також
числа, зчитані з упакованого сховища, можуть уже мати ці три біти очищеними,
коли `f64_to_bits` спостерігає значення.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Модуль експортує `sqrt(x: Float) -> Float` і
`sqrtf(x: Float32) -> Float32`. Обидві функції зберігають знак нуля.
Вони повертають додатну нескінченність для додатної нескінченності та NaN для від’ємних
ненульових вхідних значень. Інтерпретатор і нативний код обчислюють квадратний корінь із
заявленою точністю.

`hypot(x, y)` і `hypotf(x, y)` обчислюють довжину двовимірного
вектора. Якщо будь-який із компонентів є нескінченним, результат — додатна нескінченність,
навіть коли інший компонент дорівнює NaN. Два нульові компоненти дають додатний
нуль.

`cbrt(x)` і `cbrtf(x)` обчислюють дійсний кубічний корінь. Вони зберігають
знак нуля й нескінченності та приймають від’ємні скінченні вхідні значення.

Ці чотири функції оперують цілочисельними мантисами й округлюють один раз
до найближчого представимого результату, обираючи парну мантису в разі
рівновіддаленості. Імена, що закінчуються на `f`, приймають і повертають `Float32`. Інші дві
використовують `Float` (binary64).

Натуральна експонента `exp(x)` обчислює *e* в степені *x*. Двійкова
експонента `exp2(x)` обчислює два в степені *x*. Обидві використовують binary64.
Відповідні функції для binary32 — `expf(x)` і `exp2f(x)`.
Усі чотири повертають одиницю для будь-якого знака нуля, нуль для від’ємної нескінченності
та додатну нескінченність для додатної нескінченності. Вхідний NaN дає NaN.

Використовуйте `expm1(x)` для обчислення *e* в степені *x* мінус один, або `expm1f(x)` для
binary32. Ці функції віднімають одиницю перед округленням. Це зберігає
малі результати поблизу нуля, де попереднє округлення експоненти може дати
рівно одиницю. Обидві зберігають знак нуля. Від’ємна нескінченність відображається в
−1, додатна нескінченність — у додатну нескінченність, а NaN — у NaN.

Реалізація обмежує результат за допомогою цілочисельної арифметики. Для
натуральної експоненти вона спочатку бере в інтервал залишок після віднімання
кратного ln(2). Вона підвищує точність, доки обидва кінці інтервалу не округляться до
одного й того самого значення, включно із субнормальними результатами. Якщо бюджет точності
вичерпується до того, як кінці збігаються, операція завершується панікою.

Решта тригонометричних (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`),
гіперболічних (`sinh`, `cosh`, `tanh`), логарифмічних (`ln`, `log2`, `log10`,
`ln1p`) та степеневих (`pow`) функцій — разом з їхніми відповідниками `*f` для
binary32 — так само реалізовані чистим Verum у
`core/math/ieee754_deterministic.vr` із застосуванням адаптивних інтервальних
обмежувачів із фіксованою точкою, побудованих виключно на зареєстрованих
інтринсиках `sqrt_f64`/`sqrt_f32` та `f{32,64}_{to,from}_bits`. Для швидших
трансцендентних функцій загального призначення без строгого побітово-точного
округлення дивіться `core.math.libm` або `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory надає mod_pow
```

`gcd`, `gcd_binary` і `lcm` повертають невід’ємні знакові цілі числа. Вони
викликають паніку, якщо результат перевищує `Int.MAX`. Перевірені форми `try_gcd` і
`try_lcm` повертають `Maybe<Int>`. Наприклад, `try_gcd(Int.MIN, -12)`
повертає `Some(4)`, а `lcm(0, Int.MIN)` повертає нуль.

`gcd_magnitude(a, b)` повертає точний дільник як `UInt64`. Вона також
доступна як `core.math.number_theory.gcd`. Для `(Int.MIN, 0)` дільник
дорівнює 9223372036854775808. Щоб обчислити найменше спільне кратне з результатом
типу `UInt64`, використовуйте `try_lcm_magnitude(a, b)`. Вона повертає `None`, щойно
добуток перевищує `UInt64.MAX`.

`core.math.number_theory.prime_factors` розкладає модуль числа на прості множники й повторює
кожне просте число відповідно до його кратності. Для `Int.MIN` вона повертає 63 двійки.
`IntFraction.try_new(p, q)` скорочує обидва компоненти перед перевіркою їхніх
знакових діапазонів. Вона повертає `None` для нульового знаменника або нескоротного
дробу, який не може мати додатний знаменник з обома компонентами в межах
`Int`.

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

Арифметичні обгортки, захищені від переповнення (тонкий шар поверх інтринсиків, але
з використанням типів-уточнень для документування інваріантів).

### `math.big_uint` {#math-biguint}

Беззнакові цілі числа довільної точності (`BigUint`), що зберігаються як нормалізовані
кільця (limbs) `List<UInt32>` у порядку little-endian без завершальних нульових кілець
(`BigUint.zero()` має нуль кілець). Створено для верифікації відкритих ключів RSA/DH
та модулярної арифметики, де фіксованих 64-бітних цілих чисел недостатньо.

| Елемент | Сигнатура | Семантика |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Адитивна та мультиплікативна одиниці |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Побудова з 64-бітного беззнакового цілого |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Декодування байтів мережевого порядку big-endian (відкидає початкові нульові байти) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Кодування в big-endian із доповненням нулями ліворуч до `target_len`; повертає `Maybe.None`, якщо `target_len` від’ємна або замала для `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` тоді й лише тоді, коли `self` не має кілець |
| `BigUint.bit_len` | `fn(&self) -> Int` | Позиція найстаршого встановленого біта (`0` для нуля) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Триточкове порівняння (`-1`, `0`, `+1`) і рівність за значенням |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Точне беззнакове додавання |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Повертає `Maybe.None` при антипереповненні (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Шкільне множення кілець за `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Нормалізоване ділення в стовпчик за основою `2^32` (алгоритм D); повертає `BigUint.zero()`, якщо `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Логічний зсув ліворуч на `n` бітів |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Двійкове піднесення до степеня справа наліво зі зведенням за модулем `modulus` на кожному кроці |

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

:::caution{title="Не є константно-часовим"}
`core.math.big_uint` виконує множення шкільним методом зі змінним часом
та модульне піднесення до степеня з розгалуженнями. Модуль підходить для
перевірки відкритих ключів і відкритих експонент, але не для підписання
секретними ключами чи розшифрування над чутливими експонентами.
:::

### `math.libm` {#math-libm}

Скалярна математична бібліотека чистою мовою Verum (`sin`, `cos`, `exp`, `log`, `pow` тощо),
реалізована поверх бітових примітивів вище без жодної залежності від бібліотеки C.
`core.math.libm.atan` і `atan2` використовують короткий поліноміальний ряд поблизу
`|x| = 1`; для `atan`/`atan2` із редукцією діапазону надавайте перевагу
`core.math.elementary`, а для коректно округлених результатів —
`core.math.ieee754_deterministic`.

---

## Шар 1 — Скалярна математика {#layer-1-scalar-math}

### Комплексне множення {#complex-multiplication}

`core.math.complex.Complex<T>` підтримує `left * right`, коли компоненти
реалізують `Copy`, а додавання, віднімання й множення повертають
`T`. Наприклад, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` дорівнює
`Complex<Int>.new(-7, 22)`.

Для компонентів, які реалізують `Clone`, `left.product(&right)` запозичує обидва
операнди та множить їхні клоновані компоненти. Зберігайте операнди живими, якщо
тип компонента може запозичувати з отримувача клонування. `left.scale(&factor)`
множить обидва компоненти на запозичений скаляр типу `T`.

:::note{title="Поведінка та точність скалярної математики"}

Зафіксовані контрольні тести `core.math.elementary` використовують ненульові вхідні дані, щоб
відрізнити обрану функцію від результату зі значенням за замовчуванням:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Кожне з цих значень є правильним числом. Решта відхилень стосуються звичайної
точності, а не помилкового вибору функції: `exp`, `expm1` і `log` досягають близько дев’яти
значущих цифр, що відповідає реалізації цього стека чистою мовою Verum,
а не системній `libm` платформи.

`atan` використовує редукцію діапазону, щоб зберегти область значень `(−π/2, π/2)` та
уникнути повільної збіжності короткого ряду Тейлора поблизу `|x| = 1`.
Зафіксовані порівняння дають:

```text
вхід    elementary atan        еталон
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Зафіксована максимальна похибка на відрізку `[−40, 40]` становить `1.65e-10`; це
обмежена чисельна перевірка, а не гарантія для всіх значень із рухомою комою.
`atan2` використовує ту саму реалізацію.

**Три реалізації `atan`.** `core.math.elementary.atan` / `atan2` застосовує
редукцію діапазону та досягає точності близько `1.65e-10` (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` обчислює короткий ряд Тейлора поблизу
`|x| = 1` (`atan(1.0) ≈ 0.7543`); а `core.math.ieee754_deterministic.atan` / `atan2`
використовує адаптивні інтервали з фіксованою комою для коректно округлених
результатів binary64 (`atan(1.0) = 0.7853981633974483`). Голий `mount core.math.*`
розв’язується в `core.math.elementary`; указуйте модуль явно, коли важливе
суворе округлення.

`core.math.elementary.asin` і `acos` приймають значення з інтервалу `[−1, 1]` і
повертають радіани. У точці `0.5` результати дорівнюють π/6 і π/3 із точністю
чисел із рухомою комою. Поблизу `1` функція `acos` обчислює малий кут безпосередньо.
Для вхідних даних із невідомим діапазоном `asin_safe` і `acos_safe`
повертають `None` для NaN або значень поза інтервалом.
:::

### `math.constants` {#math-constants}

Фундаментальні константи binary64/binary32 та псевдоніми типів-уточнень для
математичних областей визначення:

| Символ | Визначення / Значення | Область визначення або роль |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Константи `Float` | Колові константи, основа експоненти та золотий перетин (плюс `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Константи IEEE 754 типу `Float` | Особливі значення та межі binary64 (плюс `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` для `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Відкритий інтервал `(0, 1)` (`Probability` є псевдонімом `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Замкнутий інтервал `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Головний кут `[-π, π)` у радіанах |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Невід’ємний кут `[0, 2π)` у радіанах |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Коефіцієнт кореляції `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Невід’ємне ціле, додатне ціле та додатна розмірність матриці |

### `math.elementary` {#math-elementary}

```verum
// Тригонометрія
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Експоненти та логарифми
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Степені та корені
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Округлення
floor / ceil / round / rint / trunc / fract

// Мінімум/максимум/обмеження
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Суміщені операції
fma(a, b, c)                            // (a*b + c) з одноразовим округленням
lerp(a, b, t)                            // лінійна інтерполяція
inverse_lerp(a, b, x) -> Float           // де x розташовано в [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // перенесення x із [lo1, hi1] у [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Безпечні варіанти — повертають Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Гіперболічні та обернені гіперболічні функції чистою мовою Verum поверх
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Спеціальні функції чистою мовою Verum (апроксимації Ланцоша / Стірлінга та
розкладання в ряди) поверх `core.math.elementary`.

---

## Шар 2 — Лінійна алгебра {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` приймає список у рядковому порядку (row-major). Обидві розмірності мають
бути невід’ємними, їхній добуток має вміщуватися в `Int`, а список повинен містити саме стільки
елементів. Порожній список може представляти матрицю з нулем рядків або нулем
стовпців. `get(row, col)` і `set(row, col, value)` вимагають, щоб обидві координати
перебували в межах своєї осі. Координата поза межами викликає паніку.

`transpose()` міняє місцями кількість рядків і стовпців, включно з випадками, коли одна з них
дорівнює нулю. `matmul()` над матрицею `m` на `k` і матрицею `k` на `n` повертає
матрицю `m` на `n` у рядковому порядку. Коли `k` дорівнює нулю, кожен вихідний елемент
є адитивною одиницею. `matvec()` дотримується того самого правила для кожного вихідного рядка.

`Vector.get(i)` і `Matrix.get(row, col)` повертають елемент за значенням.
Обидва методи панікують при індексі поза межами. Їхній отримувач `@noescape &self`
обмежує спільне запозичення контейнера тривалістю виклику. Будь-які посилання,
збережені в поверненому елементі, зберігають свої початкові часи життя.

`Vector.get_ref(i)` і `Matrix.get_ref(row, col)` повертають спільне посилання на
збережений елемент. Обидва методи перевіряють кожен індекс, включно з нижньою межею. Використовуйте
ці аксесори для інспектування афінного елемента через його власника.
Для копійованого елемента `Vector.get_or(i, default)` повертає елемент, коли
індекс у межах, і передане значення в іншому разі.

`clone()` на будь-якому з контейнерів вимагає `T: Clone` і викликає реалізацію
клонування елемента. `Vector.swap(&mut other)` обмінює внутрішні списки
векторів однакової довжини. `Matrix.swap_rows(i, j)` міняє місцями два рядки на
місці. Обидва обміни також підтримують елементи без реалізації клонування.

`gemv` приймає `Transpose.NoTrans`, `Transpose.Trans` і `Transpose.ConjTrans`.
Для матриці з `m` рядками та `n` стовпцями транспоноване множення зчитує
`m` вхідних елементів і оновлює `n` вихідних елементів. Невідповідність форм викликає паніку.

`gemm` обчислює `C = α op(A) op(B) + β C`. Два прапорці транспонування
незалежно обирають початкову матрицю, її транспоновану або комплексно-спряжену
транспоновану матрицю. Внутрішні розмірності мають узгоджуватися, а `C` повинна мати
відповідну кількість рядків і стовпців. За порожньої внутрішньої розмірності
операція масштабує `C` на `β`.

`trsm` перезаписує `B` розв’язком `op(A) X = α B` ліворуч
або `X op(A) = α B` праворуч. Прапорець трикутності описує збережену
квадратну матрицю `A` до транспонування. `DiagonalType.Unit` трактує її
діагональ як одиничну.

`syrk` оновлює обраний трикутник квадратного виходу значенням
`α A Aᵀ + β C` або `α Aᵀ A + β C`. Протилежний трикутник зберігає свої
початкові елементи. Цей симетричний добуток використовує звичайне транспонування, навіть якщо
викликач передає `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` і `Matrix<T>` мають розмірності часу виконання. `StaticVector<T, N>`
і `StaticMatrix<T, M, N>` несуть свої додатні розмірності як параметри
`meta USize`. `StaticMatrix.from_rows` приймає рівно `M` рядків по `N` елементів.
Виклик `into_rows()` споживає матрицю й повертає рядки в їхньому
початковому порядку.
Інтерпретатор VBC підтримує видобування цих фіксованих рядків. Нативна компіляція
програми, що видобуває та індексує їх, може зупинитися під час доведення
розміщення поверненого масиву крізь потік керування.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Рівень 1 (векторні операції)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // індекс максимального |element|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Рівень 2 (матрично-векторні операції)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // розв’язання трикутної системи
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // симетричне оновлення рангу 1

// Рівень 3 (матрично-матричні операції)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Розклади
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Розв’язувачі
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` обирає ведучий елемент за модулем у кожному стовпці. `T` — це
тип елементів матриці, а `R` — дійсний тип, який повертає її норма. Використовуйте
`lu_solve` із тим самим квадратним розкладом для послідовних правих частин.
Точний нуль на діагоналі верхнього множника призводить до паніки в `lu_solve`.
`solve<T, R>` повертає `Maybe.None` для виродженої квадратної матриці. `inverse<T, R>`
знаходить усі стовпці оберненої матриці за допомогою одного LU-розкладу і також
повертає `Maybe.None` для виродженої матриці.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` розкладає симетричну додатно визначену квадратну матрицю за допомогою її
нижнього трикутника. Недодатний ведучий елемент повертає `Maybe.None`. Передайте множник
у `cholesky_solve`, щоб розв’язати іншу систему з тією самою матрицею.

Для дійсної матриці, у якої кількість рядків не менша за кількість стовпців, `qr_solve`
використовує її QR-розклад Хаусхолдера для розв’язання задачі найменших квадратів. За повного
стовпцевого рангу залишок ортогональний до стовпців вхідної матриці. Якщо діагональний елемент
трикутного множника має модуль, що не перевищує машинного епсилону, `qr_solve`
присвоює відповідному компоненту розв’язку нуль.

Для скінченної дійсної матриці з `m` рядками та `n` стовпцями `svd(&a).into_factors()`
повертає `(u, values, vt)`. За `k = min(m, n)` матриця `u` має `k` ортонормованих
стовпців, `values` містить `k` невід’ємних сингулярних значень у порядку спадання,
а `vt` є повним транспонованим правим множником розміру `n` на `n`. Добуток
`u`, діагоналі з `values` та перших `k` рядків `vt` відновлює `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` повертає `Maybe.Some` відношення найбільшого сингулярного значення до
найменшого. Порожній спектр або нульове найменше сингулярне значення дає
`Maybe.None`. `cond(&a)` панікує на порожньому спектрі. Для виродженої матриці
вона ділить одиницю на нуль у скалярному типі. `Float` і `Float32` повертають
додатну нескінченність. `rank(&a, tol)` підраховує сингулярні значення, строго більші за
невід’ємний абсолютний допуск. Стовпці `null_space(&a, tol)` утворюють
ортонормований базис відповідного правого нуль-простору.

Для скінченної симетричної квадратної матриці `eigh(&a).into_eigenpairs()` повертає
власні значення в порядку спадання та матрицю, стовпці якої є відповідними
власними векторами. Несиметричний вхід спричиняє спрацювання твердження (`assert`).
`into_eigenvalues()` споживає той самий розклад і повертає лише його
власні значення як `List<T>`.

Для скінченної дійсної квадратної матриці `schur(&a).into_factors()` повертає `(t, z)`.
Ортогональні стовпці `z` задовольняють рівність `a z = z t`. Діагональ `t`
містить дійсні блоки один на один і блоки два на два для комплексно-спряжених пар.
`eig(&a).into_parts()` повертає паралельні вектори дійсних і уявних частин
у порядку блоків. Кожна спряжена пара наводить спочатку додатну уявну частину.
Ітерація Шура панікує, якщо досягає обмеження на кількість ітерацій.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` починається з нормованого вектора з усіх
одиниць. Вона зупиняється, коли евклідова норма `a v − λ v` не перевищує `tol`
або вичерпується бюджет ітерацій. `inverse_iteration(&a, sigma, max_iter, tol)`
повторно використовує розклад `a − sigma I`. Послідовні одиничні вектори, що різняться
лише знаком, представляють той самий напрямок. Вироджена зсунута система панікує.

---

## Шар 3 — Чисельний аналіз та випадкові числа {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Диференціювання
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // друга похідна, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5-точковий шаблон, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // центральна різниця з optimal_h
richardson(f, x, h, order: USize) -> Float   // order у діапазоні 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Інтегрування
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // вимагає додатного парного n
simpson38(f, a, b, n: USize) -> Float        // вимагає додатного n, кратного 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3- або 5-точкова (типово 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Розв’язувачі ЗДР — система dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Пошук коренів
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // містить останнє наближення

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // явна похідна df
newton(f, x0, tol, max_iter: USize) -> RootResult               // без похідної (центральна різниця)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Оптимізація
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

Зверніть увагу на різницю між `newton` і `newton_raphson`: `newton` не потребує
похідної та наближує `f'(x)` через центральні різниці за допомогою `optimal_h(x)`,
тоді як `newton_raphson` приймає аналітичну похідну `df`. Кожен пошукач коренів
повертає `RootResult` (`Found(x)` або `NoConvergence(last)`), а кожен оптимізатор
повертає `OptimResult` (із кінцевою точкою `x`, значенням цільової функції `f_val`,
прапорцем збіжності `converged` та кількістю ітерацій `iterations`).

### Випадкове семплювання (`core.random.deterministic`) {#mathrandom}

Детерміновані генератори псевдовипадкових чисел та скалярні/спискові розподіли
містяться в `core.random.deterministic` (Кільце 1.5). Векторні семплери, які
повертають або запозичують `core.math.linalg.Vector<Float>`, розміщені окремо
в `core.math.random_vec` (Кільце 3, описано нижче).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// СИРІ ГЕНЕРАТОРИ — потік бітів, нічого більше.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // два слова: seed і stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// СЕМПЛЮВАННЯ — `Rng` є ЗАПИСОМ, що зберігає ключ і володіє
// методами розподілів зі станом. Сирі генератори вище НЕ мають цих методів.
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

:::note{title="Скалярні та спискові семплери з ключем у core.random.deterministic"}
`Rng` є обгорткою зі станом над `RandomKey` (`{ high: UInt64, low: UInt64 }`),
тоді як сирі генератори на кшталт `XorShift128` і `PCG` є окремими типами.
Вільні функції без стану в `core.random.deterministic`, що приймають ключ,
включають `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (повертає `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` і
`choice_without_replacement`.

Семплери для `Vector<Float>` — зокрема `categorical`, `categorical_logits`,
`multinomial` і векторні генератори `*_vec` — містяться в
`core.math.random_vec`, а не в `core.random.deterministic`.
:::

### Векторні семплери (`core.math.random_vec`, Кільце 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` поєднує `core.random.deterministic.RandomKey`
(Кільце 1.5) та `core.math.linalg.Vector<Float>` (Кільце 2), тому розташовується
в **Кільці 3 (`runtime`)**, щоб зберігати строгу низхідну залежність кілець.
Кожна функція розщеплює переданий `RandomKey` на незалежні піделементні підключі
через `key.split_n(...)`.

| Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Семплює `n` незалежних значень у `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Семплює `n` незалежних значень у `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Семплює `n` стандартних нормальних значень `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Семплює `n` нормальних значень `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Семплює `n` експоненціальних реалізацій із параметром `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Семплює один індекс категорії в `0..probs.len()` за нормалізованими ймовірностями |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Чисельно стійке семплювання Gumbel-max із ненормалізованих логарифмічних імовірностей |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Виконує `n` незалежних категоріальних семплів і повертає кількість по кожній категорії |

---

## Шар 4 — Тензорна система {#layer-4-tensor-system}

`DynTensor<T>` має тип елементів і форму, що визначаються під час виконання.
`Tensor<T>` і `RuntimeShapedTensor<T>` є псевдонімами того самого типу.
`DynTensor<USize>` може містити індекси, а `DynTensor<Bool>` може містити
предикати, отримані поелементним порівнянням. Передайте таку маску у
`where_tensor(&mask, &x, &y)`, щоб вибрати елемент з `x` на кожній істинній
позиції та з `y` на кожній хибній позиції. Усі три тензори повинні мати однакову
форму й однаковий пристрій. Результат зберігає форму й тип елементів `x`.
На CPU `ge(&scores, &zero)` включає оцінки, що дорівнюють нулю. Для оцінок
`[-1, 3, 0, -2]` маска обирає друге й третє значення з `x`,
а перше й четверте — з `y`. Кожен операнд використовує власні кроки (strides).

Запити форми використовують однаковий інтерфейс для кожного типу елементів. `rank()` і
`ndim()` повертають кількість осей. `dim(axis)` зчитує довжину однієї осі
та вимагає `axis < rank()`. Арифметичні функції оголошують власні
вимоги. Наприклад, `tensor_sqrt` вимагає елемента типу `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Компілятор приймає запит рангу для тензора індексів. Застосування
`tensor_sqrt` до цього тензора спричиняє помилку обмежень у точці виклику.
Та сама різниця діє і для функцій, узагальнених за типом елемента.

`core.math.tensor.Device.from_device_id(id)` перетворює ідентифікатор реєстру
на `Maybe<Device>`. Ідентифікатор CPU дає `Maybe.Some(Device.CPU)`. Індексований GPU зберігає свій індекс. Ідентифікатор TPU дає `Maybe.None`.
`Device.current()` зчитує це розміщення з переданого `ComputeDevice`.
Два розміщення CPU порівнюються як рівні. Два розміщення GPU порівнюються як рівні, коли
збігаються індекси їхніх пристроїв. Розміщення CPU і розміщення GPU не рівні.
`core.math.simple.device()` зчитує розміщення за замовчуванням із реєстру. Обидві функції
повідомляють про непідтримуване розміщення, якщо вибраний ідентифікатор не може бути представлений.

Конструктори з `core.math.simple`: `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` і `tensor` вимагають `ComputeDevice` від викликача.
`layer_norm(shape)` використовує той самий контекст для створення тензорів масштабу й зсуву.
`rms_norm(width)` використовує його для створення тензора масштабу.
Функції семплювання `rand` і `randn`, а також конструктори шарів
`linear` і `linear_no_bias` вимагають як `Random`, так і `ComputeDevice`.
Викликач може оголосити ці контексти у своїй сигнатурі або надати їх
перед викликом. Наприклад, наведені нижче оголошення проходять перевірку типів.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` приймає знакові довжини осей. Одне значення `-1` запитує
єдину довжину, яка зберігає кількість елементів входу. Для 24 елементів
`[2, -1, 3]` розв’язується в `[2, 4, 3]`. Порожня форма описує один
скаляр. Для порожнього тензора `[3, -1]` розв’язується в `[3, 0]`, тоді як
`[0, -1]` залишає виведену вісь неоднозначною. Обчислення форми
відхиляє кілька виведених осей, інші від’ємні довжини, добуток, що
перевищує `USize`, та зміну кількості елементів.

Заповнені тензори використовують CPU-сховище, обране через `ComputeDevice` викликача.
`full<Float>` зберігає 64-бітні значення, а `full<Float32>` зберігає 32-бітні значення.
`zeros_like`, `ones_like` і `full_like` виділяють пам’ять на пристрої вхідного тензора
з його формою. Порожня форма містить один скаляр. Вісь нульової
довжини робить тензор порожнім і зберігає довжини інших осей. CPU-сховище
підтримує до восьми осей. Запит на заповнення на GPU завершується помилкою
ще до виділення пам’яті.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

За наявності CPU-провайдера `make_sheet().get(&[1, 2])` зчитує `-3.5`, а інші
п’ять координат зберігають `7.25`. CPU-фабрики `eye`, `arange` і
`linspace` відкривають форму та тип елементів свого обчисленого сховища.
Наприклад, `eye(2)` має форму `[2, 2]` з одиницями на діагоналі.

`core.math.tensor.mm` перемножує два тензори рангу два. Наприклад,
`[[1, -2, 3], [4, 0, -1]]` на `[[2, 1], [-1, 3], [0, 2]]`
дає `[[4, 1], [8, 2]]`. `bmm` поєднує в пари матриці у двох тензорах рангу три
з однаковими розмірами пакета (batch). `matmul` транслює (broadcasts) провідні пакетні розмірності та
згортає останню вісь лівого операнда з віссю рядків матриці
правого операнда. Одиничні пакетні осі можуть розширюватися незалежно.
Два вектори дають скалярний скалярний добуток. Вектор у парі з матрицею
дає вектор. Порожня згортка дає нулі. Несумісні
розмірності згортки чи пакета спричиняють помилку.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` відлічує елементи в логічному порядку тензора `source`. Зміщення задає перший елемент подання. За форми `[2, 2]`, кроків `[3, -1]` і зміщення `2` індекси вибраних елементів становлять `[[2, 1], [5, 4]]`. Подання зберігає посилання на базовий тензор. `to_tensor()` створює новий тензор із вибраних значень.

`core.math.advanced.tensor_with_buffer` позичає змінюваний зріз без копіювання елементів. Для форми `[2, 2]` і кроків `[3, 1]` рядки займають позиції `0, 1` та `3, 4`. Елемент у позиції `2` залишається незмінним. Для наступного звернення збережіть подання, яке повертає `write`. Щоб змінити порядок рядків на зворотний, використайте `HostTensorView<Float>.at_offset` із кроками `[-3, 1]` та початковою позицією `3`. Для запису діапазони за осями не мають перетинатися.

`core.math.internal.tensor_debug_info` повертає знімок параметрів `DynTensor`. Поле `id` ідентифікує результат у поточному середовищі виконання. Поле `storage_size` показує кількість байтів, виділених під дані. Вона може відрізнятися від добутку кількості логічних елементів на розмір типу.

Для двох матриць на CPU виберіть реалізацію `PrecisionMode` за типом елементів. Для `Float32` використовуйте `MatrixFloat32`, для `Float` — `MatrixFloat64`. Обидва режими зберігають субнормальні числа й округлюють до найближчого значення, а за однакової відстані вибирають парне. `core.math.advanced.matmul_precise` розбиває матриці на блоки розміром 32 уздовж кожної осі. `matmul_tiled` приймає три додатні розміри блока й вимагає CPU в `ComputeDevice`. Обидві функції відхиляють режими `Float16`, `BFloat16`, `TensorFloat32` та будь-яку точність, несумісну з типом елементів.

У `core.math.advanced` виклик `CpuStream.new(DeviceId.cpu(), initial, tasks)` передає потоку у володіння набір завдань `CpuTask`. `record_event(&work, 2)` ставить позначку після другого завдання. Самі завдання при цьому не запускаються. Збережіть потік, який поверне `wait_event(work, &event)`. Виклик виконує завдання до позначки та пропускає вже завершені. `stream_synchronize` завершує решту завдань і повертає потік. `with_stream` завершує їх і передає підсумковий стан функції зворотного виклику. Потік відхиляє події іншого набору завдань і не надсилає команд на GPU.

У `core.math.advanced` збережіть новий `KernelRegistry<T>`, який повертає `register_kernel` у разі успіху. Вихідний реєстр не змінюється. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` знаходить ядро за точним іменем і позичає вхідні тензори. Допустимі тензори `Float` або `Float32` на CPU. До виклику обох функцій реєстр перевіряє підтримку потрібних інструкцій SIMD на цільовій платформі й кількість входів. Спочатку виконується функція обчислення форми. Якщо результат ядра відрізняється за рангом або розміром будь-якої осі, виклик повертає `KernelError.ShapeMismatch`.

Для тензора індексів `indices: DynTensor<USize>` виклик `indices.cast<Float32>()` зберігає форму й округлює кожне ціле число безпосередньо до binary32. Наприклад, `16777217` стане `16777216`. Для точної індексації збережіть початковий тензор.

### Редукції та класифікація {#reductions-and-classification}

У VBC `core.math.simple.sum`, `mean`, `min` і `max` зводять увесь
тензор до скаляра. `sum_dim` і `mean_dim` видаляють обрану вісь і
зберігають решту осей по порядку. Від’ємна вісь відлічується з кінця.
Для тензора, що містить цілі числа від 0 до 23 у формі
`[2, 3, 4]`, сума вздовж осі 1 має форму `[2, 4]`, а її елемент
на позиції `[1, 2]` дорівнює 54. `core.math.tensor.sum_keepdim` зберігає цю вісь
із довжиною один. Вісь поза межами рангу тензора спричиняє помилку.
На нативному бекенді macOS редукція за віссю для форми `[2, 3]` може
видати одноелементний тензор там, де потрібні три суми стовпців.

У VBC `core.math.tensor.softmax` і `log_softmax` нормалізують кожну доріжку
вздовж обраної осі. Рядки незалежні, коли вісь дорівнює `-1`.
Для логітів `[[1000, 1001], [1000, 999]]` перший рядок має ймовірності
`[0.26894142, 0.73105858]`. Уздовж осі `0` перший стовпець має
ймовірності `[0.5, 0.5]`. Обидві функції зберігають форму й тип елементів
тензора. Нативний `softmax` нормалізує всі елементи разом, а не вздовж осі.

`core.math.tensor.one_hot<Float32>(labels, 3)` перетворює `DynTensor<USize>`,
що містить `[2, 0, 1]`, на три рядки `[0, 0, 1]`, `[1, 0, 0]` і
`[0, 1, 0]` у VBC. `one_hot<Float>` створює елементи подвійної точності.
Мітки повинні утворювати тензор рангу один, кількість класів має бути додатною, а
кожна мітка має бути меншою за цю кількість. Порожній вектор міток дає
форму `[0, classes]`. Нативна операція `one_hot` спричиняє помилку.

`core.math.tensor.accuracy` підраховує рівні елементи в тензорах однакової
форми. `top_k_accuracy` приймає оцінки форми `[rows, classes]` і
по одному індексу класу на рядок, які можна отримати з `argmax_axis`. Коли оцінки
рівні, менший індекс класу має вищий ранг. Індекси класів повинні бути в діапазоні,
а `k` має бути між одиницею та кількістю класів. Для знакових оцінок
і міток `true_positives`, `false_positives` і `false_negatives`
вважають додатним класом значення, більші за нуль.

У VBC із CPU-провайдером обчислень `bernoulli<Float>(shape, p)` бере по одному
рівномірному семплу з активного провайдера `Random` для кожного елемента. Значення нижче
`p` дає 1.0, а значення, більше або рівне `p`, дає 0.0. Допустимий
діапазон для `p` — від 0 до 1 включно. Для логітів форми
`[rows, classes]` функція `categorical_sample<Float>(&logits)` семплює один раз на
логіт і повертає один цілочисельний індекс класу для кожного рядка.



---

## Шар 5 — GPU {#layer-5-gpu}

`get_registry()` виявляє пристрої під час першого виклику й повертає спільний
знімок. CPU займає нульовий індекс. `get_registry().get_device(DeviceId.cpu())` повертає
інформацію про його процесор, а `select_device(DeviceSelector.ByIndex(i))`
повертає `None` для індексу поза межами реєстру. У стандартному інтерпретаторі
виділення пам’яті та копіювання на `DeviceId.cpu()` використовують пам’ять хоста. Перелік
фізичних GPU через цей реєстр недоступний для Metal, CUDA, ROCm і
Vulkan.

| Операція | Результат |
|---|---|
| `get_registry().device_count()` | Кількість зареєстрованих пристроїв, включно з CPU |
| `GPUBuffer.allocate(count, device)` | Власне сховище для `count` елементів оголошеного типу буфера |
| `to_device(&values[..], device)` | Власний буфер, що містить елементи зрізу хоста |
| `to_host(&buffer)` | Новий `List<T>` у початковому порядку елементів |
| `buffer.free()` | Споживає буфер і звільняє його виділену пам’ять |
| `parallel_devices(&ids[..], &data[..], f)` | Застосовує `f(device, &element)` у порядку пристроїв і повертає результати у списку |

Перенесення приймають цілі числа машинного розміру, 8-, 16-, 32- і 64-бітні цілі числа,
`Float32` та `Float`. Вони перевіряють тип елементів і кількість байтів перед
копіюванням. Порожній числовий зріз дає порожній буфер і зчитується назад як
порожній список. Відображення на пристрої вимагає щонайменше одного вхідного елемента на кожен
запитаний пристрій.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` просуває `DevicePtr<T>` на `n` елементів. Початковий
дескриптор зберігає свою адресу. Зсув на три елементи переміщує на три
байти для `UInt8` і на шість байтів для `UInt16`. Байтовий зсув повинен уміщуватися в
`ISize`. Результат має залишатися в тій самій ділянці виділеної пам’яті або вказувати на один елемент за її
кінцем. Розіменовувати можна лише вказівник у межах виділеної пам’яті.

`MemorySpace` описує розміщення, а `PinnedBuffer<T>` ідентифікує закріплений (pinned)
діапазон пам’яті хоста. API ядер оголошує `launch(config, kernel, args)` і
`device_synchronize()`. Його типи потоків, подій і графів — `GpuStream`,
`GpuEvent` та `CudaGraph`.

Дивіться [`simd.gpu`](/uk/docs/stdlib/simd#gpu-simd-gpu) і
[`intrinsics → gpu`](/uk/docs/stdlib/intrinsics#gpu) для інтринсиків
на боці пристрою.

---

## Шар 6 — Автоматичне диференціювання {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Обирає ForwardMode, коли output_dim > input_dim, інакше ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Градієнти
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Вектор-якобіанові добутки
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Вищі порядки
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // добуток Гессіана на вектор
gnvp(f, &x, &v) -> Vector<Float>            // добуток Гаусса–Ньютона

// Керування
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Пам’ять
core.math.autodiff.checkpoint(f, x)         // позначити активну стрічку градієнтів
recompute(values)
```

`ComputeGraph.new()` створює порожній граф. `record_op` записує залежності в порядку операндів. Зовнішні входи не додають ребер. Якщо використати обчислене значення двічі, граф отримає два ребра. Якщо повторно використати ідентифікатор виходу або призначити виходу ідентифікатор входу, `record_op` поверне помилку, а граф залишиться без змін. Сам запис графа не обчислює градієнтів.

У `core.math.autodiff.TensorTape` операції на CPU записують явно. Для кожного листка графа викличте `watch(&w)`. Метод `apply` підтримує `Add`, `Sub`, `Mul`, `Div`, `Neg` і підсумовування всіх елементів через `Sum`. Для власної операції викличте `register_vjp` і `apply_custom` на тій самій стрічці. Метод `backward(&loss)` приймає записаний тензор втрат з одним елементом. `get_grad(&w)` повертає градієнт лише для листків, що брали участь в обчисленні втрат.

Щоб усереднити градієнти за два кроки, викличте `accumulated_backward(&first, 2, false)`, знову викличте `watch` для тих самих ваг, запишіть другий граф і виконайте `accumulated_backward(&second, 2, true)`. Локальне середнє доступне лише після останнього кроку. При `w = 3` і функціях втрат `w²` та `4w` градієнт дорівнює `(6 + 4) / 2 = 5`. Для наступного пакета створіть нову стрічку.

### Області запису {#recording-scopes}

`GradientScope.no_grad()` призупиняє запис на поточній стрічці. `GradientScope.enable_grad()` може відновити запис усередині області `no_grad`. `GradientScope.inference_mode()` утримує запис призупиненим крізь вкладені виклики `enable_grad`. Видалення охоронця (guard) відновлює охоплюючий режим. Перевірений виняток відновлює режим, який діяв на вході до виразу `try` блоку відновлення.

Режим запису діє в межах поточного обчислення й не потребує постачальника `AutodiffContext`. `with_no_grad(f)` і `with_inference(f)` утримують відповідний охоронець під час виконання `f`. Запуск обчислення похідної, доки запис призупинено, повідомляє про помилку. Скалярне обчислення, виконане під час призупиненого запису, усе одно передає своє значення до результату й дає нульовий внесок до його похідної.

### Позиції контрольних точок {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` повертає
позиції шарів у порядку зростання. Порожня послідовність не має позицій. Для
непорожньої послідовності нульова позиція позначає початковий вхід. Бюджет обмежує,
скільки додаткових позицій зберігає розклад. Дев’ять шарів з одним додатковим
слотом дають `[0, 5]`. Із вісьмома слотами інтервали за квадратним коренем дають `[0, 3, 6]`.

### Тензорні контрольні точки {#tensor-checkpoints}

У байткодовому інтерпретаторі `core.math.advanced.checkpoint(segment, inputs)`
виконує тензорний сегмент один раз. Його `GradientCheckpoint` володіє сегментом і його
вхідними тензорами. Викличте `value()` для прямого результату та `pullback(seed)` для
списку градієнтів входів у порядку входів. Кожен `pullback` переобчислює сегмент.
Реалізуйте `CheckpointSegment.forward` так, щоб повторне відтворення давало той самий результат
зі збережених входів. Його `pullback` отримує ці входи, переобчислений
вихід і вхідний градієнт. Подайте вектор-якобіановий добуток для вашої
операції. Початковий градієнт (`seed`) повинен відповідати формі та пристрою виходу, а кожен повернений
градієнт — своєму входу.

Для квадрата числа 3 початковий градієнт −2 дає градієнт −12.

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

Для послідовності унарних сегментів `optimal_checkpoint(layers, input)` зберігає
вхід на кожній межі блоку. Кожен блок містить до
`ceil(sqrt(layers.len()))` шарів. Зворотний прохід обходить блоки у
зворотному порядку, переобчислює виходи кожного блоку та застосовує
зворотні проходи (`pullback`) сегментів від останнього до першого. Порожня послідовність повертає вхід і пропускає
початковий градієнт наскрізь. Окремо кваліфікована функція `core.math.autodiff.checkpoint`
позначає активну стрічку градієнтів в інтерпретаторі. Використовуйте наведений вище тензорний API,
коли зворотний прохід потребує повторного відтворення переданого сегмента.

### Масштабування втрат змішаної точності {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` приймає додатне
скінченне значення `Float`. `scale_loss` застосовує цей масштаб перед округленням результату до
точності зберігання тензора. Наприклад, за масштабу 4 збережений у Float32
градієнт −10 розмасштабовується в −2.5. `unscale_and_check(&mut grads)` оновлює
кожен тензор у списку, включно зі страйд-поданнями (strided views). Вона повертає `false`, коли
будь-який результат є нескінченним або NaN. Такий крок зменшує масштаб удвічі та скидає
лічильник зростання. Після 2 000 послідовних скінченних кроків масштаб подвоюється.
Оновлення зберігає попередній масштаб, якщо нове значення зазнало б антипереповнення до нуля
або переповнення до нескінченності.

### Гессіани скалярних функцій {#hessians-of-scalar-functions}

`hessian(f)(&point)` обчислює зворотний виклик один раз і повертає квадратну
`Matrix<Float>` у рядковому порядку. Кожна координата входу має власну
похідну, включно з координатами з однаковими значеннями. Порожня точка дає
матрицю нуль на нуль. Зворотний виклик приймає спільний `Vector<Float>` і
повертає скінченний `Float`. Використовуйте `point.get_or(i, 0.0)` для зчитування координати.

`hvp(f, &point, &direction)` обчислює добуток Гессіана на напрямок за один
напрямний прохід. Вона приймає по одному скінченному компоненту напрямку на кожну координату входу.
Для `f(x, y) = x³ + 2xy + xy²` у точці `(-2, 3)` рядками Гессіана є
`[-12, 8]` і `[8, -4]`. Напрямок `(2, -3)` дає `(-48, 28)`.

Обидві операції диференціюють скалярні інструкції, яких досягає зворотний виклик.
Вони відхиляють нескінченні координати входу й повідомляють про помилку, якщо зворотний виклик
зберігає диференційовану координату в полі запису.

### Скалярні похідні прямого режиму {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` повертає `JVPResult`. Викличте `primal()` для запозичення
значення `f(x)` і `tangent()` для запозичення похідної за напрямком.
Зворотний виклик виконується один раз. Для квадрата числа 3 напрямок −2 дає пряме
значення 9 і дотичну −12. Нульовий напрямок дає нульову дотичну.
Для функції, яка завжди повертає 3, дотична дорівнює нулю, навіть коли її
вхід також дорівнює 3.

Інтерпретатор і нативний бекенд macOS підтримують ці поліноми над `Float`,
включно зі зворотним викликом, що захоплює незалежний коефіцієнт.
Вкладений запис градієнтів викликає помилку диференціювання вищого порядку.
Передавання запису з власною реалізацією `Differentiable` викликає помилку
непідтримуваного носія під час скалярного прямого диференціювання.

### Скалярні градієнти в інтерпретаторі {#scalar-gradients-in-the-interpreter}

`grad(f)` повертає функцію похідної. `value_and_grad(f)` повертає функцію,
яка обчислює пряме значення один раз і повертає як його, так і похідну.
Вхідний тип для цих синхронних функцій реалізує `Differentiable` і
`Copy`. Свідчення `Copy` гарантує, що виведення входу з обігу не може запустити користувацький
деструктор. Загальні інтерфейси `vjp` і `jvp` приймають вхід типу `Differentiable`.
Їхня скалярна стрічка виконує арифметику над `Float` в інтерпретаторі.

Для `f(x) = (x − 2)⁴ + x` виклик `value_and_grad(f)(4.0)` дає `(20.0, 33.0)`,
а `value_and_grad(f)(-1.0)` дає `(80.0, -107.0)`.

`grad_argnums(f, positions)` приймає зворотний виклик з одним позиційним аргументом.
Вибір `[0]` повертає список, що містить кодотичну цього аргументу. Вибір
`[]` обчислює зворотний виклик один раз і повертає порожній список. Повторена позиція
або індекс поза списком параметрів зворотного виклику викликає помилку під час
конструювання перетворення.

`jacobian` і `gnvp` приймають зворотний виклик типу `fn(&Vector<Float>) ->
Vector<Float>`. Їхні входи та похідні є векторами. Виконання цих
добутків на непорожніх векторах вимагає агрегатного запису, якого скалярна
стрічка інтерпретатора не підтримує.

`vjp(f, x)` обчислює `f` один раз. Результат зберігає її пряме значення та записані
операції. Викличте `primal()` для запозичення цього значення та `pullback(seed)` для
множення похідної на кодотичне початкове значення. Кожен `pullback` починається з
переданого початкового значення, тож ви можете повторно використовувати результат після диференціювання іншого входу.

Для `f(x) = x³ − 4x + 1` пряме значення в точці 2 дорівнює 1, а похідна — 8.
Початкове значення −0.5 дає −4. У точці −1 пряме значення дорівнює 4, а похідна — −1.
Тоді початкове значення 3 дає −3. Інтерпретатор утримує записану скалярну стрічку
після виходу результату за межі області видимості, тому повторні записи можуть збільшувати споживання пам’яті.

В інтерпретаторі кожен скалярний запис може містити до 65 536 тензорних вузлів. Вхід, проміжні
результати та будь-які окремо записані операнди враховуються в цьому ліміті. Якщо
стрічка не може зберегти ще одну операцію, інтерпретатор відхиляє цю похідну.
Новий запис починається з власною місткістю.

Під час запису скалярного градієнта над `Float` вибраний числовий метод із вихідного коду
додає арифметику, виконану його тілом. Отримувач і явні
аргументи зберігають свої градієнтні зв’язки крізь виклик, так само як і
повернений скаляр. Це охоплює прямі значення та локальні посилання, передані у
`self` за значенням. Отримувачі-посилання, походження яких на стрічці градієнтів не вдається
відновити, спричиняють помилку непідтримуваного градієнта.
Вбудоване правило диференціювання для такого імені, як `sin`, застосовується, коли виконується ця вбудована
операція. Метод із вихідного коду з таким самим іменем дотримується власного тіла.

Така поведінка інтерпретатора не встановлює тензорного або нативного
диференціювання й не валідує окреме перетворення компілятора для
функцій `@differentiable`. Дивіться [компіляцію автодиференціювання](/uk/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Масштабована увага за скалярним добутком {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` приймає запити
форми `[B,H,Q,D]`, ключі форми `[B,H,K,D]` і значення форми
`[B,H,K,V]`. Її вихід має форму `[B,H,Q,V]`. Усі три тензори
поділяють один пристрій. Кожен пакет і голова обчислює власний `softmax` по
ключах із масштабом `1 / sqrt(D)`. Ширина ознак має бути додатною,
а непорожня послідовність запитів потребує щонайменше одного ключа.

`memory_efficient_attention_pullback(q, k, v, dy)` приймає кодотичну
з формою виходу й повертає три градієнти входів у порядку запиту,
ключа та значення. Зворотний прохід переобчислює по одному рядку вагових коефіцієнтів уваги
за раз. Обидві функції підтримують CPU-тензори `Float` і `Float32` в
інтерпретаторі. Викликайте тензорний `pullback` безпосередньо для цієї операції.

Для одного пакета й однієї голови запити `[0, ln(3)]` та ключі `[0, 1]`
дають імовірності рядків `[1/2, 1/2]` і `[1/4, 3/4]`. Зі значеннями
`[[2, -1], [6, 3]]` вихід становить `[[4, 1], [5, 2]]`. Вихідна
кодотична `[[2, -1], [-3, 2]]` дає градієнти запитів `[1, -0.75]`.

### Дотичні значення та скалярні коефіцієнти {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` визначає `Differentiable` та `AutodiffScalar`.
Обидва доступні через `core.math` і `core.math.autodiff`.
Викликайте `primal.zero_tangent()` для адитивної одиниці. Вектор зберігає свою
довжину, матриця зберігає кількість рядків і стовпців, а динамічний тензор використовує
форму та пристрій прямого тензора.

`Float`, `Vector<Float>` і `Matrix<Float>` реалізують `Differentiable`.
Їхні дотичні мають той самий тип, що й пряме значення. `scale_tangent` множить
кожен елемент на переданий коефіцієнт і повертає масштабовану дотичну.
Динамічні тензори реалізують протокол для елементів, які задовольняють
`AutodiffScalar`, що розширює `RealField` операцією
`from_float(value: Float) -> Self`.

Перетворення в `Float` зберігає коефіцієнт. Перетворення у `Float32`
округлює до binary32. Наприклад, 16777217 перетворюється на
16777216 як `Float32` і залишається 16777217 як `Float`. Ці перетворення
дозволяють тензорним правилам виражати константу в типі елемента.
Окрема скалярна реалізація `Differentiable` призначена для `Float`.
Користувацькі записи можуть реалізовувати цей протокол безпосередньо.
`@derive(Differentiable)` видає попередження `W0507`, оскільки компілятор
не має генератора для цього протоколу.

---

## Шар 7 — Нейронні мережі {#layer-7-neural-networks}

Обирайте контракт прямого проходу за залежностями, які потрібні шару. `Module<In, Out>` має безконтекстний `forward(&self, input: In) -> Out`. `StochasticModule<In, Out>` оголошує `using [Random, ComputeDevice]` для тієї самої операції. Імпортуйте `Random` із `core.context.random`, а `ComputeDevice` — із `core.math.gpu`. Обидва протоколи надають `parameters()` і `parameters_mut()` для запозичення тензорних ваг.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` і шари нормалізації реалізують `Module`. Їхні конструктори можуть вимагати пристрій або випадкову ініціалізацію, навіть коли їхній прямий прохід є безконтекстним. `Dropout`, `MultiHeadAttention`, `FeedForward` і `TransformerBlock` реалізують `StochasticModule`. Блоки уваги та трансформера приймають `AttentionInput(input, mask)`. Для моделі простору станів, що містить увагу, використовуйте стохастичне обмеження під час виклику `Jamba`, `JambaLayer` або `MoETransformerBlock`.

`Dropout.new(p)` приймає `0 ≤ p < 1` і запускається в режимі навчання. `eval()` перемикає його в режим виведення (inference). Виведення та навчання з `p == 0` повертають вхід без змін і не виконують жодного випадкового семплювання. За додатного `p` пряма операція семплює маску й масштабує збережені елементи на `1 / (1 - p)`. Виклик ін’єктованого провайдера `Random`, реалізованого звичайними методами запису, також може зазнати невдачі під час виконання при виборі методу провайдера.

Використовуйте `Parameterized.params()` і `params_mut()` для записів параметрів зі станом градієнтів. `Parameter.from_tensor(data)` приймає наявний тензор із рухомою комою. `Parameter.new(shape)` створює нулі та вимагає `ComputeDevice`. Оптимізатор отримує змінювані посилання на параметри в `step` і `zero_grad`. І `SGD.simple(lr)`, і `AdamW.new(lr, weight_decay)` підтримують читання та зміну швидкості навчання через `Optimizer`.

`core.math.simple.train` приймає модель, яка реалізує одночасно `Trainable<SimpleTensor, SimpleTensor>` і `Parameterized`. Реалізуйте `zero_grad` для очищення градієнтів моделі та `backward` для накопичення переданої похідної в її параметрах. Кожен непорожній пакет містить по одному цілочисельному індексу класу на рядок логітів. Цикл навчання очищає градієнти, виконує прямий і зворотний проходи моделі, а потім передає `params_mut()` до `AdamW.step`. Оптимізатор зберігає свої моменти між епохами в межах того самого виклику `train`. Порожня епоха залишає ваги без змін.

Наприклад, розгляньмо двокласову модель, яка додає по одному зміщенню на клас до нульових входів. Почнімо з обох зміщень, що дорівнюють `1.0`, і навчімо на класі `1` по одному разу за епоху. На CPU-інтерпретаторі VBC дві епохи за вбудованої швидкості навчання `0.001` і згасання ваг `0.01` дають зміщення приблизно `0.9979800363` і `1.0019799639`. Повідомлені втрати знижуються з `0.6931` до `0.6921`.

У режимі навчання `BatchNorm.new(channels).forward(input)` залишає вісь 1 для каналів і обчислює середнє та дисперсію сукупності кожного каналу по пакету й усіх просторових осях. Вихід має ту саму форму, що й вхід. Із початковим масштабом одиниця та зсувом нуль канал із константним входом дає нулі.

| Операція | Вхідні параметри |
| --- | --- |
| `Linear.new` | Ширина входу, ширина виходу, прапорець зміщення |
| `Embedding.new` | Розмір словника, ширина вбудовування |
| `Conv2d.new` | Вхідні канали, вихідні канали, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Зріз форми / ширина / кількість ознак |
| `MultiHeadAttention.new` | Ширина вбудовування, кількість голів, імовірність dropout |
| `FeedForward.new` | Ширина, прихована ширина, імовірність dropout, активація |
| `TransformerBlock.new` | Ширина, кількість голів, прихована ширина, імовірність dropout |
| `RoPE.new` | Додатна парна ширина та додатна базова частота |
| `SGD.new` | Швидкість навчання, імпульс, згасання ваг |
| `CosineScheduler.new` | Початкова швидкість, мінімальна швидкість, кроки розігріву, усього кроків |
| `LinearWarmup` | `target_lr` і `warmup_steps` |
| `cross_entropy_loss` | Логіти з рухомою комою `[batch, classes]` і цілочисельні індекси класів `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Тензори передбачення та цілі |
| `clip_grad_norm` | Змінюваний список параметрів і невід’ємна максимальна норма |

Функції активації включають `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis` та `softplus`.

---

## Шар 8 — SSM і розподілені обчислення {#layer-8-ssm-distributed}

### `math.ssm` — моделі простору станів {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

У байткодовому інтерпретаторі `DataParallel<M, I, O>.new(model, devices)` налаштовує клоновану `Module<DynTensor<I>, DynTensor<O>>` для обробки пакета рядків. `I` та `O` за замовчуванням дорівнюють `Float`. Передайте непорожній зріз елементів `Device.CPU`. За одного елемента CPU `forward` викликає початкову модель один раз. За кількох елементів він послідовно обходить непорожні шарди (shards), передаючи кожному клон моделі. Розміри шардів відрізняються щонайбільше на один рядок, причому зайві рядки призначаються першим шардам. Наприклад, п’ять рядків і два елементи дають пакети по три та два рядки. Виходи конкатенуються вздовж нульової осі в порядку входу. Порожній пакет проходить крізь початкову модель один раз.

`parameters()` і `parameters_mut()` відкривають доступ до ваг початкової моделі. Зміни, внесені туди, видно клонам, створеним наступним викликом `forward`. Елементи GPU відхиляються під час конструювання обгортки. На macOS нативна компіляція багатореплікового `forward` може зупинитися до виконання, коли компілятор не може визначити розміщення упакованого масиву крізь гілки.

`ProcessGroup.world()` зчитує змінні середовища запущеного воркера `WORLD_SIZE` і `RANK`
або змінні Open MPI `OMPI_COMM_WORLD_SIZE` і `OMPI_COMM_WORLD_RANK`. Кожна пара
повинна передаватися разом. Якщо існують обидві пари, їхні розміри та ранги мають
узгоджуватися. За відсутності обох пар процес має ранг нуль у світі розміром один.
`ProcessGroup.from_ranks(ranks)` приймає непорожній упорядкований список різних
світових рангів. Його `rank()` — це позиція викликача в цьому списку. Викликач
поза групою не може брати участь. [Середовище воркерів](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Середовище Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

У групі з одного учасника редукції зберігають передані значення. `all_gather`
і `gather` додають провідну вісь завдовжки один. `broadcast` і `gather`
ідентифікують своє джерело або призначення за світовим рангом. Колективна операція, яка
потребує другого процесу, повідомляє, що міжпроцесний транспорт недоступний.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
розбиває вихідні ознаки між учасниками групи. За вимкненого збирання кожен ранг
повертає власні вихідні стовпці. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` розбиває вхідні ознаки. Обидва
конструктори вимагають `Random` і `ComputeDevice`, а кількість розбиваних
ознак повинна ділитися націло на розмір групи. `with_bias()` додає
ініційоване нулями навчане зміщення. `parameters_mut()` відкриває локальну матрицю
ваг, а за нею — опціональне зміщення.

`RowParallelLinear.local_contribution(input)` обчислює локальний добуток
до підсумовування чи зміщення. Для повного входу `[1, 2, 3, 4]` і локальних рядків
ваг `[1, 2]` та `[3, 4]` два внески дорівнюють `5` і `25`.
Із увімкненим `input_is_parallel` передавайте лише вхідні ознаки цього рангу.
Повний рядково-паралельний `forward` підсумовує внески та додає зміщення
один раз. Він вимагає групової колективної операції, так само як і стовпцево-паралельний
`forward` зі збиранням.

`DistributedDataParallel` приймає модель і групу процесів.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` приймає впорядкований
список унарних етапів `CheckpointSegment<T>` і їхні світові ранги. Для
локального `OneFOneBSchedule` виклик `forward_backward_1f1b(inputs, &objective)` проганяє
кожен мікропакет крізь кожен етап, застосовує скалярну цільову функцію, а потім викликає
`pullback` кожного етапу у зворотному порядку. Віддалене розміщення зазнає невдачі ще до
запуску першого етапу. Інші варіанти розкладу не мають виконавця.

Цільова функція — це унарний `CheckpointSegment<T>`, вихід якого має один елемент.
Його `pullback` отримує початкове значення `1 / num_microbatches`. Повернений
`PipelineStep<T>` надає середню втрату через `mean_loss()` і по одному градієнту
входу на мікропакет у порядку входів через `input_gradients()`. Для
входів `2` і `−1`, етапів `x²` та `3x + 1` і квадратичної цільової функції
середня втрата дорівнює `92.5`, а градієнти входів — `156` і `−24`.

`FSDP<M, In, Out>` обгортає `Module<In, Out>`. Типи входу та виходу
за замовчуванням дорівнюють `DynTensor<Float>`. У групі з одного учасника кожен параметр і його
градієнт зберігають початкові форми та значення. Виклики `parameters_mut()`
змінюють модель, яку використовує наступний `forward`. `NoShard` і `ShardGradOp` можуть
виконувати реплікований прямий прохід локально. За кількох учасників `FullShard`
вимагає обміну параметрами, а `reduce_scatter_grads()` вимагає обміну
градієнтами. Запит будь-якого з цих обмінів або налаштування змішаної точності
спричиняє помилку ще до виклику моделі чи оновлення параметрів.

`ActorMesh.spawn(dims, init, capacity)` створює локальних акторів та обмежені поштові скриньки FIFO. Запускач підтримує один хост. Він викликає `init(rank)` один раз для кожного логічного GPU та слота конвеєра в порядку рангів. Наприклад, `MeshDims.new(1, 2, 2)` створює чотирьох акторів із рангами від 0 до 3. Використовуйте `mesh.state_at(rank)`, щоб прочитати поточний стан актора.

Викликайте `mesh.broadcast(message)` із клонованим повідомленням типу актора. Його `List<Bool>` фіксує, чи прийняла кожна поштова скринька повідомлення в порядку рангів. Переповнена або закрита поштова скринька повертає `false`. Виклик `mesh.process_one(rank)` доставляє найдавніше повідомлення цьому актору й повертає його опціональну відповідь. Порожня поштова скринька повертає `TryRecvError.Empty`, доки відкрита, і `TryRecvError.Disconnected` після закриття.

`mesh.slice_mesh(selector)` обирає ранги вздовж осей хоста, GPU та конвеєра. Дві вибірки, що перекриваються, адресують тих самих акторів. Передавайте початкову сітку (`mesh`) до методу `broadcast`, `process_one` або `close` вибірки. Для сітки з двома GPU і двома слотами конвеєра вибір GPU 1 та всіх слотів конвеєра обирає ранги 2 і 3.

`RdmaRef<T>.from_local(value, actor)` передає значення у власність транспортному шару. Надайте довірений `RdmaContext` з унікальним ідентифікатором домену й реалізуйте `RdmaPayload` для типу значення. Токен області позначає одне покоління реєстрації. Перед передаванням `fetch` і `write` перевіряють домен і чинність реєстрації. Після `is_valid()` реєстрацію можуть відкликати, тому провайдер має повторно перевіряти власника й покоління під час читання чи запису. Апаратний драйвер RDMA до стандартної бібліотеки не входить.

---

## Шар 9 — Агенти, RAG, запобіжники {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` приймає системне повідомлення й передає JSON
Schema, повернену `T.json_schema()`. Реалізуйте `JsonSchemaType` і
`TryFrom<JsonValue, Error = AgentParseError>` на типі результату. Приклади,
передані в `add_example`, використовують `core.encoding.json.JsonValue`.
`parse_response` приймає повний JSON-документ або відповідь у блоці JSON (fenced JSON),
відхиляє повторювані ключі об’єкта та прокидає помилку перетворення
типу результату. Синтаксична помилка містить своє байтове зміщення у відповіді.

`FunctionCall.parse_arguments<T>()` зчитує один повний JSON-документ із виклику. Реалізуйте `TryFrom<JsonValue, Error = AgentParseError>` на `T` для валідації декодованих аргументів. Залишковий текст, блоки коду Markdown і значення, відхилені перетворенням, повертають помилку.

`PromptTemplate<Params>` використовує текстові значення, передані через `Params.to_map()`. Для такого шаблону, як `é {name}, {name}`, рендеринг з іменем `Ada` дає `é Ada, Ada`. Рендеринг зберігає невідомі заповнювачі та фігурні дужки всередині значень підстановки. Використовуйте `validate(&params)`, щоб перевірити, що кожен заповнювач має передане значення.

`Agent.think(&mut self, observation: Text)` повертає відповідь типу `Text`.
`Agent.act(&mut self, action: Text)` повертає `Result<JsonValue, Error>`. Його значення успіху використовує `core.encoding.json.JsonValue`.
Обидва методи отримують запит із передаванням володіння, який агент зі станом може зберегти
після повернення з виклику.

Реєструйте `Tool` за допомогою `LLMAgent.with_tool(tool)` або `ReActAgent.with_tool(tool)` і використовуйте поверненого агента. `Tool.execute` отримує спільний `Map<Text, JsonValue>` і повертає `Result<JsonValue, Error>`. Інструмент, який додає кількість символів мітки до числа, отримує текст `é,к` і ціле число `7` із `score(label="é,к", count=7)` і може повернути `JsonValue.JsonInt(10)`. JSON-форма `{"name":"score","arguments":{"label":"x","count":3}}` передає ті самі типи аргументів. Невідомий інструмент або некоректний іменований аргумент повертає помилку.

Успішний виклик інструмента додає його JSON-результат до розмови. Запуск ReAct передає цей результат моделі як її наступне спостереження або передає помилку, коли інструмент зазнає невдачі. Остаточна відповідь завершує цикл. Вичерпання `with_max_iterations(n)` повертає помилку. Заміна інструмента під тим самим іменем зберігає інструмент у будь-якого іншого агента, який досі ним володіє. Послідовні прямі виклики `act` на одному й тому самому зареєстрованому `LLMAgent` можуть видавати діагностику збереженого посилання під час перевірки типів.

`LLMAgent` включає системний промпт і попередні репліки під час генерації відповіді. `generate(&prompt)` зчитує історію розмови. `think(observation)` також зберігає повідомлення користувача та відповідь асистента як одну репліку. Виклик `reset()` очищає репліки та зберігає системний промпт.

`with_max_tokens(n)` обмежує кожну відповідь `n` згенерованими токенами. Нульовий бюджет пропускає виклик моделі. За додатного бюджету токенізатор повинен надати непорожній префікс. Модель отримує повний префікс на кожному кроці й видає логіти форми `[1, prefix length, vocabulary]`. Генерація зупиняється перед додаванням EOS (ідентифікатор токена 2) до відповіді.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` приймає
окремі реалізації `Guardrail`. Наприклад, вхідний запобіжник
`LengthGuardrail.max_only(3).with_truncation()` передає `"écl"`
агенту для спостереження `"éclair"`. Вихідне правило перевіряє відповідь
від `think`. Заблокована дія повертає помилку до того, як `act` досягне
базового агента.

`GuardedAgent<A>` за замовчуванням використовує `GuardrailChain` для обох типів політик.
Ланцюжок, який володіє різнорідними правилами, викликає помилку часу виконання,
коли звільняє правило зі стертим типом. Повторні змінювані виклики на агенті з
такими ланцюжками також можуть видавати діагностику збереженого посилання під час
перевірки типів. Конкретні типи правил зберігають інформацію про володіння.

`LlmTokenizer.encode(&text)` повертає `List<U32>`, а `decode(tokens)` приймає `&[U32]`. Щоб подати ідентифікатори токенів до моделі, побудуйте CPU-тензор через `DynTensor.from_indices(values, shape)`. Вхідні значення — це `&[USize]` у рядковому порядку, і їхня кількість має дорівнювати добутку розмірностей. `to_indices()` повертає точні цілочисельні значення в рядковому порядку.

`SpeculativeDecoder.new(draft, target, k)` приймає дві каузальні моделі, які реалізують `Module<DynTensor<USize>, DynTensor<Float>>`. Передайте непорожній CPU-тензор токенів форми `[1, length]` до `generate_step(&ids)`. Кожна модель отримує повний префікс і повертає логіти форми `[1, prefix length, vocabulary]`. Чернеткова модель (draft) пропонує `k` жадібних токенів. Один виклик цільової моделі (target) звіряє пропозиції з передбаченнями для попередніх позицій входу.

Результатом є пара, що містить виданий `List<U32>` та його довжину. За першої розбіжності список закінчується виправленням від цільової моделі. Якщо всі пропозиції збігаються, список включає ще один додатковий токен цільової моделі. Нульовий бюджет викликає цільову модель один раз і повертає один токен.

`ContinuousBatcher.new(model, max_batch_size)` приймає додатний розмір пакета. Надсилайте ідентифікатори токенів і бюджет генерації через `add_request` та зберігайте повернений ідентифікатор запиту. Кожен виклик `step()` приймає запити з черги в порядку надходження, робить один виклик моделі для активних запитів, яким потрібні токени, та повертає завершені пари `(id, tokens)`. Запит завершується після вичерпання бюджету токенів або на EOS (ідентифікатор токена 2). Запит із нульовим бюджетом повертає порожній список. Додатний бюджет вимагає непорожнього префікса.

Модель отримує доповнений праворуч (right-padded) CPU-тензор форми `[batch, time]` і повертає логіти форми `[batch, time, vocabulary]`. Планувальник бере кожне передбачення на останньому токені відповідного запиту. Крок, що містить лише запити з нульовим бюджетом, пропускає виклик моделі.

В інтерпретаторі `sample_top_p(logits, p)` трактує елементи непорожнього `DynTensor<Float>` як один розподіл. Вона сортує ймовірності токенів від найбільшої до найменшої, залишає найкоротший префікс, сума ймовірностей якого становить щонайменше `p`, і семплює в межах цього префікса. Повернутий `U32` є індексом у логічному рядковому порядку. За нульової ймовірнісної маси семплер обирає найімовірніший токен. Порожній тензор або `p` поза `[0, 1]` спричиняє помилку. Нативний бекенд понижує цю операцію до `argmax` для будь-якого `p`.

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

`QuantizedLinear.from_float(&layer, bits)` будує шар виведення з `Linear` і зберігає його опціональне зміщення. Кожен вихідний рядок матриці ваг отримує власний масштаб і нульову точку. Обидві підтримувані розрядності коду — 4 і 8 бітів — використовують знакове побайтове зберігання. В інтерпретаторі `forward` приймає вхідний вектор або пакет векторів, остання розмірність якого дорівнює ширині входу.

`CallableTool<Params, Output>` розбирає один JSON-документ і викликає передану функцію, коли `Params.try_from` приймає його значення. Реалізуйте `JsonSchemaType` і `TryFrom<JsonValue, Error = AgentParseError>` на типі параметра, а також `Into<JsonValue>` на типі виходу. Наприклад, інструмент, що подвоює невід’ємне ціле число, повертає `JsonValue.JsonInt(14)` для тексту аргументу `7`. Некоректний JSON і значення, відхилені типом параметра, повертають помилку.

`FunctionCallingAgent.with_tool(tool)` реєструє `ExecutableTool`. Його схема надає ім’я, опис і схему параметрів, які надсилаються моделі. `generate_with_tools(messages)` приймає відповідь моделі з масивом `tool_calls`. Кожен елемент містить ідентифікатор, ім’я та JSON-значення аргументу. Наприклад, ця відповідь послідовно викликає два арифметичні інструменти.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Коли `offset` додає три, а `scale` множить на три, наступний вхід моделі містить `5` під ідентифікатором `first` і `12` під ідентифікатором `second`. Помилки інструментів також несуть ідентифікатор виклику. Після цього модель може повернути свій остаточний текст. Пакет, що перевищує залишковий бюджет, не виконує жодного виклику. Відсутній аргумент або порожній пакет повертає помилку. `ToolChoice.Required` вимагає початкового виклику, `Specific(name)` перевіряє весь пакет на відповідність цьому імені, а `None` пропускає диспетчеризацію інструментів.

`FunctionCallResult.success(id, value).to_message_content()` повертає `MessageContent.FunctionResultContent`. Його публічне поле `name` містить ідентифікатор виклику, а публічне поле `content` — JSON-текст результату.

`MemoryStore.new(model, dimension)` приймає модель вбудовування, яка повертає один скінченний ненульовий вектор заданої розмірності для кожного тексту. `add(content, metadata)` зберігає один запис. `add_batch(contents, metadata_list)` зіставляє кожен текст із картою метаданих на тій самій позиції та вимагає списків однакової довжини.

`retrieve(&query, k)` повертає до `k` пар із тексту та косинусної подібності, упорядкованих за оцінкою, де за рівності оцінок першими йдуть раніші записи. Порожнє сховище або нульовий ліміт повертає порожній список без звернення до моделі. `remove(predicate)` видаляє кожен запис, метадані якого задовольняють предикат.

### `math.guardrails` {#math-guardrails}

Використовуйте `ClassificationResult.new()`, щоб створити порожній результат. Викличте
`set_score(label, score)`, щоб записати або замінити впевненість у діапазоні від 0 до 1
включно. `get(&label)` повертає `Maybe<Float>`. Відсутня мітка повертає
`Maybe.None`. Оцінка нуль повертає `Maybe.Some(0.0)`.
`exceeds_threshold(&label, threshold)` допускає рівність і повертає `false`
для відсутньої мітки.

| API | Призначення |
|---|---|
| `ContentClassifier.new(model)` | Обгорнути модель зі стандартними порогами категорій. |
| `Guardrail` | Протокол для перевірки вхідного й вихідного тексту. |
| `PIIFilter.with_patterns(patterns, replacement)` | Використовувати передані викликачем шаблони редагування та текст заміни. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Перевіряти оцінки тем за налаштованими списками. |
| `GuardrailChain.new(mode)` | Зібрати вхідні та вихідні перевірки під єдиним `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Прикріпити окремі перевірки до входу й виходу агента. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight за замовчуванням дорівнює 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` приймає запозичений зріз документів. Викликач може
побудувати локальний `List<Document>` і передати його зріз до узагальненого сховища.
Сховище, яке утримує документи після завершення виклику, повинно володіти даними, які воно
зберігає. Реалізація HNSW клонує документи, що мають вбудовування.

`TextChunker.chunk` вимірює розмір і перекриття в скалярних значеннях Unicode. Роздільник ураховується в цільовому розмірі. За цільового розміру чотири, перекриття один і `|` як роздільника `A𝄞|λ|界` дає `A𝄞|λ` та `λ|界`. Абзаци залишаються цілісними, тому фрагмент може перевищувати цільовий розмір.

`TextChunker.chunk_with_metadata(&text, &metadata)` повертає список документів.
Кожен документ володіє картою метаданих із переданими записами, нуль-індексованим
`chunk_index` і кількістю `total_chunks`. Текстовий `source` задає префікс ідентифікатора
документа. Наприклад, джерело `manual` дає `manual_0` і `manual_1`.
Відсутнє джерело або джерело іншого типу дає префікс `doc`.
Вхідна карта зберігає свій початковий вміст.

`Document.clone()` надає копії власну карту метаданих. Ви можете замінити або додати
запис метаданих у копії, тоді як початковий документ зберігає свої записи.

`HNSWIndex.search(&query, k)` ранжує сусідів за евклідовою відстанню й повертає
до `k` пар ідентифікатора документа та оцінки подібності. Оцінка дорівнює
`1 / (1 + distance)`, тому ближчі сусіди з’являються першими. Пошук із `k = 0`
повертає порожній список.

---

## Чиста математика {#pure-mathematics}

Інтерфейси, виконувані моделі та явні математичні припущення, що використовуються
системою верифікації та `theory_interop`. Підтримка залежить від гілки:
оголошений протокол, булева перевірка законів і доведення, перевірене ядром, надають
різні гарантії.

- **`algebra`** — групи, кільця, поля, ґратки, модулі.
- **`graph`** — категорійні/симплиціальні/спектральні структури графів.
  `graph.dijkstra` обчислює мінімальні ваги від однієї вершини в орієнтованому графі
  з невід’ємними вагами ребер. Повернута `Map` присвоює нуль початковій
  вершині, навіть якщо вона відсутня в графі, та пропускає інші недосяжні вершини.
  Паралельні ребра й ребра з нульовою вагою беруть участь у тому самому обчисленні шляхів.
  Інтерпретатор виконує алгоритм на `AdjacencyList`. На macOS нативна
  компіляція зупиняється під час розв’язання ітератора цілочисельного діапазону в
  пошуку мінімальної відстані.
- **`category`** — категорії, функтори, природні перетворення,
  спряження, монади, границі, кограниці.
- **`topology`** — загальна топологія, многовиди, гомології.
- **`analysis`** (і `analysis_axioms`) — дійсний і функціональний аналіз, теорія міри.
- **`logic`** — висловлення як типи, терми доведення, розв’язність.
- **`hott`** — кубічна HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, а також конкретні носії `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Провайдер фактор-типу `Q` використовує відношення `R`,
  що реалізує `QuotientRelation<A>`. Для впорядкованої пари `(a, b)` виклик `R.at(a, b)`
  дає тип її свідчення. За наявності свідка цього типу `Q.relate(a, b, witness)`
  повертає шлях від `Q.class(a)` до `Q.class(b)`.
- **`hott_theorems`** — доведені теореми HoTT про транспорт, групоїд шляхів, `ap`
  і конкретні теореми `PathInt` (див. нижче).
- **`cubical`** — інтервальні операції, `Face`, `comp`, `Glue`.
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
- **`operad`** — операди, `E_n`-операди, ∞-операди.
- **`number_theory`** (і `number_theory_axioms`) — натуральні числа Пеано,
  прості числа, подільність, модулярна арифметика.
- **`coding`** — двійковий код Геммінга `[7, 4, 3]` та площина Фано `PG(2, 2)`
  (див. нижче).

### Теореми гомотопічної теорії типів (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` доводить властивості транспорту, групоїда шляхів,
функторіальності та цілочисельних шляхів поверх примітивів із `core.math.hott`
без жодного оголошення `axiom`:

| Група | Тактика доведення | Доведені теореми |
| --- | --- | --- |
| Леми про транспорт (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Структура групоїда типів (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Функторіальність `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Конкретний `PathInt` і закони рівності | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Алгебраїчне кодування (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` реалізує досконалий двійковий код Геммінга `[7, 4, 3]` над
`F_2` за допомогою чистої побітової арифметики разом із його стратою ваги 3 —
семипрямою площиною Фано `PG(2, 2)`. Слова є бітовими масками `Int`, де
координата `j ∈ 1..=7` відповідає біту `j - 1`, а стовпець `j` матриці
перевірки парності `H` дорівнює `binary(j)`, тож синдром однобітової помилки
в координаті `j` дорівнює `j`.

| Елемент | Сигнатура / Значення | Семантика |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Маски рядків перевірки парності коду Геммінга `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Безцикловий підрахунок одиничних бітів SWAR (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Вага за модулем 2 (`0` або `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` на кодових словах, або координата `1..=7` єдиної найближчої однобітової помилки |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` тоді й лише тоді, коли `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Виправляє будь-яку однобітову помилку (тотожна на кодових словах) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Систематичний кодер, що розміщує `d0..d3` у координатах `3, 5, 6, 7`, а біти парності в `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Виділяє 4-бітний блок даних (`0..15`) із кодового слова |
| `hamming_codewords` | `fn() -> List<Int>` | Усі 16 кодових слів у порядку зростання |
| `fano_lines` | `fn() -> List<Int>` | Сім прямих Фано `PG(2, 2)` як 7-бітні маски кодових слів ваги 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Сім прямих Фано як 3-точкові підмножини `{p, (p + 1) % 7, (p + 3) % 7}` із `{0..6}` |

Доведені теореми (`proof by auto`) у `core.math.coding`:
`hamming7_perfect_tiling` (кулі радіуса 1 навколо 16 кодових слів однозначно
замощують усі 128 7-бітних слів) і `hamming7_weight_census` (точний розподіл
ваг `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // пошкодити координату 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Категорійні моделі та свідчення законів {#categorical-models-and-law-evidence}

`InfinityCategory` оголошує свій тип об’єктів `Object`, тип стрілок
`Arrow` та чисті операції кінців `source` і `target`. Для
`p: &F`, де `F: InfPresheaf<C>`, `p.sections(c)` є типом перетинів
цього передпучка на об’єкті `c`. Обмеження вздовж `f: C.Arrow` приймає
перетин типу `p.sections(C.target(f))` і повертає перетин типу
`p.sections(C.source(f))`. Перетин з іншого передпучка чи іншого
кінця потребує свідчення про збіг цих двох типів.

Сайт поєднує категорію з топологією на цій категорії. Якщо задано `category: C`
та `topology: J`, де `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` конструює `Site<C, J>`. Його методи `category()`
і `topology()` запозичують передані значення. Наприклад, на
категорії з одним об’єктом і його тотожною стрілкою найгрубіша топологія
вимагає, щоб решето містило тотожність. Топологія, у якій покриває кожне
решето, приймає також порожнє решето.

Термінальна модель `point_simplicial_set()` реалізує `InfinityTopos` з
одним об’єктом і однією стрілкою, обидва типу `()`. Її представлення через передпучки використовує
порожню категорію. У кожному степені єдина порожня сім’я компонент
відповідає сталому симплексу в нульовій вершині. Взяття грані або
виродження відхиляє симплекс в іншій вершині. На цій моделі
`is_presentable()` повертає `true`, а `is_cocartesian_closed()` перевіряє дві
композиції обчислення та транспозиції на єдиній стрілці. Обидва
методи повертають `Bool`.
[Термінальна точкова модель](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Модель `SheafInfinityTopos<C>` оголошує свою `Topology`, тип пучківки (sheafification)
для кожного передпучка та тип представного пучка для свого вкладення
Йонеди. Для `site: Site<C, X.Topology>` виклик
`construct_sheaf_topos<C, X>(site)` викликає `X.from_site(site)` і повертає
обрану викликачем модель `X`.
[Оголошення пучків і сайтів](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Для геометричних морфізмів `f: X → Y` і `g: Y → Z` функція
`compose_geometric(f, g)` повертає морфізм із `X` у `Z`.
Виклик `apply_direct_image(&simplex)` застосовує прямі дії
`f`, а потім `g`. Виклик `apply_inverse_image(&simplex)` застосовує обернені
дії `g`, а потім `f`. Дві проміжні категорії мають узгоджуватися.
`id_geometric<X>()` надає тотожні дії, що зберігають вхідний
симплекс. Бібліотека зберігає оголошення спряження та лівої точності
як булеві значення. Обчислення відображення симплексів перевіряє його дію на цьому вході.
[Оголошення геометричних морфізмів](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
надає `Category<Obj, Mor>` із явними носіями об’єктів і морфізмів.
`Mor` — це плоский тип: `source` і `target` є операціями, а не індексами, що
обмежують, які об’єкти з’єднує морфізм. `compose(f, g)` означає **g після f**.
Його сигнатура не забезпечує умову `target(f) == source(g)`; загальна модель
повинна обробляти цю умову області визначення явно.

Методи `left_identity`, `right_identity` і `associativity` повертають
`Bool`. Вони є діагностичними запитами. Відповідність протоколу та повернене
`true` не встановлюють універсальних законів категорії та не надають значень
доведень ядра.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
надає `TerminalCategory`, що реалізує `Category<(), ()>`. Вона має один
об’єкт і одну стрілку, тому кожна пара стрілок допускає композицію. Її операції тотожності,
композиції, джерела й цілі є виконуваними; запити законів
порівнюють вирази, побудовані з цих операцій. Перевірка вихідного коду, узагальнений
споживач категорії та серіалізація/виконання VBC використовують цю конкретну
модель. Вона не є реалізацією Set, Cat або Top, і модуль
не надає жодного універсального свідка доступності чи конструкції Ґротендіка.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
зберігає носії в `AccessibleCategory<Obj, Mor, kappa>` і
`LambdaPresentable<Obj, Mor, C, lambda>`, де `C` повинен реалізовувати
`Category<Obj, Mor>`. Метод `underlying_object` представного об’єкта повертає
`Obj`. Ці інтерфейси формулюють вимоги до моделей; їхні булеві запити
не є доведеннями регулярності, представності чи доступності. Оголошення,
записані як `axiom`, залишаються явними припущеннями.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
зберігає скінченні задання (presentations). Конструювання `FiniteCategory` або додавання запису до таблиці
не сертифікує її закони. Її API пошуку тотожностей і композицій
повертають порожній `Text` для відсутніх записів, тож викликачі не повинні тлумачити
відсутній запис як установлену тотожність або композицію.

Окремий
[нативний перевірник скінченних категорій](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
валідує знімок скінченного задання. Він вимагає тотожності для кожного
об’єкта й композиції для кожної композитної пари, перевіряє кінці та
перевіряє рівняння тотожності й асоціативності. Він також повторно перевіряє збережені
записи таблиці, включно з тими, що зазнали впливу заміни морфізму. Цей перевірник
не викликається автоматично API задання Verum, і успіх
для переліченої скінченної моделі не доводить твердження про нескінченну
категорію.

### Основи ∞-топосів {#topos-foundations}

Модуль верхнього рівня `core.math` повторно експортує `OrthomodularLattice` із
`core.math.algebra`, `MeasurableSpace` із `core.math.analysis` і
`SymmetricMonoidalCategory` із `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, міра, комутатор.
- **`giry`** — `ProbabilityMeasure`, монада Жірі, `LlmOracle`.
  Використовуйте `FunctorProposal.new(name, log_prob)` для передавання оцінок у порядку
  словника. Метод оракула `softmax_probs(&proposals)` повертає по одній імовірності на
  пропозицію в тому самому порядку. За температури 2 оцінки `2 * ln(3)`, нуль
  і мінус нескінченність дають імовірності 0.75, 0.25 і нуль.
  Мінус нескінченність маскує пропозицію. Порожній список дає порожній список.
  Непорожній список повинен містити скінченну оцінку. Метод відхиляє NaN і
  додатну нескінченність, а оракул вимагає додатної скінченної температури.
- **`epistemic`** — скінченні графи тверджень і покриття статусів.
  `Theory.is_covered_by(&witnesses)` приймає список карт від ідентифікаторів тверджень
  до `EpistemicStatus`. Кожне цільове твердження має траплятися щонайменше в одній карті
  зі своїм або вищим статусом. Різні карти можуть засвідчувати різні твердження.
  Порожня ціль покривається порожньою сім’єю. Відкликане цільове твердження
  все одно потребує свідка під власним ідентифікатором.
  [Оголошення теорій і статусів](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — когезивна структура: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — скінченна згортка Дея, одиниця Йонеди та
  `CognitiveExtension`.
- **`sdg`** — синтетична диференціальна геометрія: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), та модальні
  обгортки `ImModality` / `RhModality`.

#### Математичні сподівання та відносна ентропія {#expectations-and-relative-entropy}

`MeasuredSpace` надає `integrate_reference`, який інтегрує скалярну
спостережувану за своєю еталонною мірою. Викличте `Shared.new(space)` один раз і передавайте
клони цього дескриптора щільностям на тій самій еталонній мірі.
`ProbabilityMeasure.new(density, reference)` вимагає щільності типу
`fn(Float) -> NonNegative`, де `NonNegative` походить із `core.math.constants`.
Конструктор перевіряє, що проінтегрована маса відрізняється від одиниці щонайбільше на
`1e-12`. `measure.expect(&observable)` зважує спостережувану за щільністю.
Точки з нульовою щільністю дають нульовий внесок, навіть коли спостережувана там нескінченна.

Наприклад, задаймо точкам 0 і 1 еталонні ваги 2 та 1. Щільності
`p = (1/8, 3/4)` і `q = (1/4, 1/2)` тоді дають імовірності `(1/4, 3/4)`
і `(1/2, 1/2)`. Середнє `p` дорівнює 0.75. За натуральних логарифмів
`kl_divergence(&p, &q)` становить приблизно 0.130812, а зворотна — приблизно 0.143841.
Множина з додатною масою `p`, де `q` зануляється, дає додатну нескінченність.
`RadonNikodym.new(q, p)` дає щільність `p` відносно `q`, тут 0.5
у точці 0 і 1.5 у точці 1. Конструктор відхиляє додатну масу `p`
на `q`-нульовій множині. Його похідна набуває нульового значення на спільних нульових точках.

Міра Дірака обчислює спостережувану в своїй точці. Сконструюйте її за допомогою
`giry_unit(reference, point)` або використайте `measure.into_giry()` для щільності.
`giry_map(mu, f, target)` обчислює сподівання через композицію спостережуваної
з `f`. `giry_bind(mu, kernel)` інтегрує умовне сподівання ядра
відносно `mu`. Конструюйте ядро за допомогою
`MarkovKernel.new(source, target, conditional)`, використовуючи те саме спільне джерело,
що й для `mu`. Щоб утворити композицію двох ядер, поділіть першу ціль із другим джерелом.

`core.math.quantum_logic.axiom_antitone(a, b)` і `axiom_orthomodular_law(a, b)`
приймають `OrthomodularLattice` із `PartialEq`. Обидві виводять порядок із
`a.meet(b).eq(a)`. Коли `a ≤ b`, перша перевіряє `b⊥ ≤ a⊥`, а друга
перевіряє `a ∨ (a⊥ ∧ b) = b`. Обидві імплікації виконуються, коли `a ≤ b` хибне.
`Bool2` і `Pow2` у `core.math.examples` забезпечують таку рівність.

У `core.math.day_convolution` тип `Presheaf<C>` зберігає дескриптор множини перетинів,
функції обмеження та функторіальності для базової категорії `C: Category<Int, Int>`.
Викличте `day_conv(base, f, g)`, щоб поєднати два передпучки на цій категорії.
П’ять аргументів `convolve` — це запозичена згортка, запозичений
свідок, що реалізує `SmcFull<C>`, цільовий об’єкт і дві функції, які
перелічують перетини `f` і `g` на об’єкті. Для кожної стрілки з
`a ⊗ b` у ціль результат містить по одному `FactorizationTriple` на
пару перетинів. Його публічні поля: `obj_a`, `obj_b`, `mor`, `fa`
та `gb`. Цей список є вільним заданням кокінця (coend). Обчислення самого
кокінця потребує факторизації за переіндексуванням уздовж морфізмів.
[Оголошення згортки Дея](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` приймає модель, що реалізує `CohesiveStructure<H>`,
і збирає її базовий топос, чотири функтори, три складені модальності та три
свідки спряження в записі `CohesiveToposData<H>`.
`differentially_cohesive_data<H, M>` приймає модель `DifferentiallyCohesive<H>`
і включає її три інфінітезимальні модальності та два додаткові
спряження до `DifferentiallyCohesiveData<H>`. Обидві вимагають
`H: InfinityTopos`. Модель надає синхронні функції на цілочисельних
дескрипторах об’єктів.

`composed_apply<H>(&modality, &handle)` застосовує внутрішню функцію один раз
і передає її результат зовнішній функції. Модальність зберігає свій
оголошений об’ємний топос `H`. Коли внутрішня функція додає чотири, а зовнішня
функція потроює результат, складена модальність форми відображає дескриптор
`5` у `27`.
[Оголошення когезивності](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Конструювання перетворених об’єктів і доведення законів когезивності для корисного навантаження
потребує конкретної об’ємної моделі та верифікованих відображень порівняння. Модальні
обгортки в `sdg` відкривають доступ до своїх базових значень.
[Оголошення SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Скінченні покриття Чеха {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
повертає `Result<CechNerve, CechNerveError>`. На рівні `k` компонента
складається з `k + 1` упорядкованих позицій у покритті. Індекс представляє
рівні від 0 до 5 і приймає щонайбільше `MAX_CECH_COMPONENTS` (1 000 000)
компонент на всіх запитаних рівнях. Він перевіряє кількість перед тим, як
виділити пам’ять для своєї копії покриття, і обчислює окремі кортежі на запит.

`component_count(level)` повертає кількість кортежів. `component(level,
ordinal)` повертає дескриптори їхніх елементів у лексикографічному порядку позицій.
`face(level, ordinal, position)` видаляє одну позицію, а
`degeneracy(level, ordinal, position)` повторює її. Ці операції повертають
`Maybe`. Однакові дескриптори на різних позиціях зберігають окремі порядкові номери.
Для покриття `[1001, -12]` порядковий номер 2 на рівні 1 позначає `[-12, 1001]`.
Його грані мають порядкові номери 0 та 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` перевіряє
запропонований глобальний цілочисельний перетин скінченного множиннозначного передпучка. Передайте
реалізацію `CechRestrictions`, чий метод `to_member` обмежує
кандидата на елемент покриття. Його методи `from_first` і `from_second` обмежують
два локальні перетини на те саме впорядковане перекриття. Непорожнє покриття
вимагає рівня 1. Перевірка точно порівнює всі локальні перетини та кожне впорядковане
перекриття. Невдача визначає відсутні дані або першу
розбіжність. Успіх верифікує цього кандидата. Існування перетину
для кожної узгодженої сім’ї, єдиність і спуск вищих порядків потребують
додаткових математичних свідчень.

Викликачі передають відображення обмежень першими та обробляють `Result`,
повернений `compute_cech_nerve`, перед перевіркою кандидата.
[Оголошення скінченного покриття Чеха](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Різне {#miscellaneous}

- **`complex`** — комплексні числа (`Complex<T>`).
- **`category_finite`** — задання скінченних категорій: об’єкти, морфізми,
  таблиці тотожностей і композицій.
- **`bitvec`** — бітові вектори фіксованої ширини для верифікованої апаратури та криптографії.
- **`observational`** — обсерваційна теорія типів (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — розібрані еталонні реалізації, що охоплюють шари алгебри,
  категорій, симпліціальних множин та топології.
- **`internal`** — `core.math.bytecode.FunctionBody` формує лінійний код VBC для скалярної арифметики, підрахунку бітів і читання метаданих тензора. `core.math.mlir.MLIRBuilder` формує MLIR для скалярних операцій. Метод `emit` виводить тип результату, а `emit_typed` перевіряє вказаний тип. Перед додаванням інструкції обидва побудовники перевіряють типи операндів і їхню належність до поточного побудовника. Метод `finish` повертає байти або текст модуля без виконання згенерованого коду.

  У `core.math.internal` функція `ffi_symbol` шукає точний збіг назв бібліотеки та символу серед переданих записів `FFIExport`. Якщо збігів немає або їх кілька, вона повертає помилку. `ffi_call_raw` перевіряє кількість аргументів перед викликом зареєстрованого адаптера. Адаптер приймає від нуля до трьох аргументів `USize` і повертає одне значення `USize`. Пошук не завантажує бібліотеку й не використовує ціле число як адресу функції.

  `copy_bytes` і `fill_bytes` перевіряють увесь діапазон перед записом. Якщо вихідний і цільовий діапазони в одному змінюваному зрізі байтів перекриваються, використовуйте `copy_bytes_within`. `compare_bytes` порівнює байти як беззнакові цілі числа, враховуючи й нульові байти. Для неприпустимих діапазонів функції повертають `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` повертає `IntegerValue`. Значення, що вкладаються в діапазон 48-бітного цілого числа зі знаком, зберігаються безпосередньо в одному слові VBC. Для значень поза цим діапазоном `IntegerValue` використовує власне значення типу `I64`. `to_int()` відновлює початкове число. Індекс у таблиці віртуальної машини не можна використовувати як слово з вбудованим значенням.

- **`simple` / `advanced`** — зручний API / деталізований API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  запозичує діапазон наявного `List<Byte>`. Вона повертає
  `Maybe.Some(workspace)`, коли діапазон уміщується в ініціалізованому списку і
  його байти займають послідовні адреси. Порожній діапазон є валідним.
  Позиції поза межами та непорожні проміжки зі слотів байтів розміром у слово повертають
  `Maybe.None`. Робочий простір використовує надане хост-адресовне сховище.

  `workspace.alloc(size, alignment)` повертає змінюваний зріз рівно на
  `size` байтів. Вирівнювання — це додатний степінь двійки, виміряний за
  фактичною адресою зберігання, включно з початковою позицією підзрізу.
  Недостатньо місця та некоректне вирівнювання повертають `Maybe.None` і зберігають
  курсор. Запит на нуль байтів може споживати вирівнювальне заповнення (padding). Порожнє
  сховище без байтової адреси підтримує вирівнювання один.
  `capacity()` повертає початкову довжину, `used()` враховує заповнення, а
  `remaining()` повідомляє простір, що ще залишається доступним. Після останнього
  використання поверненого зрізу `reset()` знову робить доступним увесь буфер і зберігає
  його вміст.

  Щоб виконувати послідовні резервування, передавайте робочий простір у функцію, що приймає
  `&mut Workspace`. Другий прямий виклик `alloc` на локальному робочому просторі, видобутому
  з `Maybe.Some`, може повідомити `E312` навіть після останнього використання першого зрізу.
- **`tactics`** — бібліотека тактик для автоматизації доведень.

---

## Основоположні та фреймворкові пакети {#foundational-and-framework-packages}

Поряд із шарами наукових обчислень та чистої математики,
`core.math` містить чотири підкаталоги та набір модулів MSFS і Діакрізису
верхнього рівня, які підтримують формальну метакласифікацію, аудит меж доведення
та міжфреймворкову взаємодію.

:::info{title="Розрізнення доведених теорем та аксіом @framework"}
Модулі цієї гілки поєднують два відмінні види оголошень:

- **Доведені оголошення `theorem`** закриваються стеком верифікації Verum
  (`proof by auto`, `proof by cubical` тощо) і не вводять жодних нових
  зовнішніх припущень поза символами, на які посилаються.
- **Оголошення `axiom` із `@framework(<corpus>, "<citation>")`** є явними
  постулатами межі довіри, що посилаються на результати зовнішньої
  математичної літератури. Кожна транзитивна залежність від аксіоми
  `@framework` фіксується в сертифікатах доведень і перелічується командою
  `verum audit --framework-axioms`.
:::

### Підкаталоги в `core/math/` {#subdirectories-under-core-math}

| Підкаталог | Кільце | Вміст | Доведені теореми проти аксіом `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Кільце 5 (`frameworks.msfs.key_symbols` у Кільці 2) | Зовнішні пакети посилань: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (метакласифікатор), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; вкладені підкаталоги `owl2_fs/` (W3C OWL 2 Direct Semantics у `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); а також каталог часу виконання `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Майже повністю аксіоми `@framework` у парі з чистими допоміжними функціями реєстру часу виконання (`registry.vr`). |
| `foundations/` | Кільце 5 | `self_recognition` — параметризоване свідками дзеркало правил ядра Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Лише аксіоми `@framework(diakrisis, ...)` (без доведених оголошень `theorem`). |
| `rich_s/` | Кільце 2 | Носії розумної багатої метатеорії `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), канонічні члени (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic) і контрсвідки незалежності (`non_examples`). | Лише аксіоми `@framework(msfs, ...)`. |
| `s_definable/` | Кільце 2 | Клас `S_S` S-означуваних структур (`class_s_s`: `SSMembership`, `RefinedSSMembership`), аксіоми й носій леми 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) та `theorems`. | Змішано: `class_s_s` та `axioms` оголошують аксіоми `@framework(msfs, ...)`; `lemma_3_4.vr` реекспортує ці аксіоми та доводить `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` доводить `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` і `msfs_refined_ss_depth_nonneg`. |

### Модулі Діакрізису та MSFS верхнього рівня {#top-level-diakrisis-and-msfs-modules}

| Модуль | Кільце | Ключові типи та виконувані носії | Межа між доведеними `theorem` та `@framework` `axiom` |
| --- | --- | --- | --- |
| `core.math.strata` | Кільце 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, конструктивні свідки (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Лише аксіоми `@framework(msfs, ...)` (Твердження 2.2 / 2.3 і спростування `L_Abs = ∅`) |
| `core.math.stack_model` | Кільце 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Лише аксіоми `@framework(diakrisis, ...)` (підйом універсуму `κ_1 → κ_2`, відбиття Дрейка, непредставність, точна межа 2 недосяжних кардиналів) |
| `core.math.meta_cls` і `core.math.meta_cls_theorems` | Кільце 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Розділено: `meta_cls.vr` оголошує крокові аксіоми `@framework(msfs, ...)`; `meta_cls_theorems.vr` доводить `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` і `msfs_theorem_9_6_meta_classification_stabilization_full` як `theorem` над цими свідками |
| `core.math.syn_mod_axioms` і `core.math.syn_mod` | Кільце 2 | Категорійні носії `Syn(F)` / `Mod(F)` і міст доступності | Розділено: `syn_mod_axioms.vr` оголошує аксіоми `@framework(msfs, ...)`; `syn_mod.vr` доводить `msfs_definition_3_3_o2_via_accessibility` і `syn_mod_lemma_3_4_steps_2_3` як `theorem` |
| `core.math.absolute_layer` | Кільце 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Лише аксіоми `@framework(msfs, ...)` (Означення 4.4 і крокові мости AFN-T) |
| `core.math.dual_absolute_layer` і `core.math.dual_absolute_layer_theorems` | Кільце 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` і протоколи крокових свідків | Розділено: `dual_absolute_layer.vr` оголошує аксіоми `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` доводить `msfs_theorem_10_4_ac_oc_morita_duality_full` як `theorem` |
| `core.math.diakrisis_primitive` | Кільце 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Доведена `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); нуль оголошень `axiom` |
| `core.math.open_question` | Кільце 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Доведена `theorem` (`open_question_status_dichotomy`); нуль оголошень `axiom` |

---

## Див. також {#see-also}

- **[simd](/uk/docs/stdlib/simd)** — SIMD-вектори, які `math.tensor` використовує «під капотом».
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — сирі примітиви CPU/GPU.
- **[theory_interop](/uk/docs/stdlib/theory-interop)** — реєстр теорій, трансляція, аудит когерентності та координати MSFS, що споживають `math.infinity_topos`, `math.kan_extension` та `math.giry`.
- **[action](/uk/docs/stdlib/action)** — втілення з боку DC і каталог монад Кляйслі в парі з `core.math`.
- **[architecture](/uk/docs/stdlib/architecture)** — основа `@arch_module` та анотації страт MSFS.
- **[proof](/uk/docs/stdlib/proof)** — сертифікати доведень, які верифікують зобов’язання математичних модулів.
- **[Верифікація → кубічна теорія та HoTT](/uk/docs/verification/cubical-hott)** — кубічні типи шляхів, модельовані `math.hott` і `math.hott_theorems`.
- **[Верифікація → аксіоми фреймворків](/uk/docs/verification/framework-axioms)** — аудит постулатів `@framework` у `core.math.frameworks`.
