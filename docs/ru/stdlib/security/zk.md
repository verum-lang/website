---
sidebar_position: 9
title: "zk — доказательства с нулевым разглашением Halo2 + STARK"
description: "Halo2 + KZG10 (в стиле Plonk над BLS12-381) и STARK + FRI (постквантовая стойкость, прозрачная настройка). Две взаимодополняющие системы доказательств с нулевым разглашением и единым DSL-подходом к схемам."
status: partial
status_detail: "Кольцо 5 (domain). Движки Halo2 + KZG10 и STARK + FRI на чистом Verum; наборы core-tests/security/zk/halo2/{circuit, prover, srs, verifier} и core-tests/security/zk/stark/{air, prover} проходят в интерпретаторе, тогда как core-tests/security/zk/stark/verifier остаётся непроверенным, а паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/ru/docs/stdlib/security/zk"
---

# `core.security.zk` — системы доказательств с нулевым разглашением {#core-security-zk-zero-knowledge-proof-systems}

**Кольцо 5 (`domain`) — движки доказательств Halo2 + KZG10 и STARK + FRI на чистом Verum**

Модуль поставляется с движками **Halo2 + KZG10** и **STARK + FRI** на чистом
Verum (`core/security/zk/halo2/engine.vr` и `core/security/zk/stark/engine.vr`)
без C/C++-прослоек и без незарегистрированных интринсиков среды выполнения. Оба
движка предоставляют конструкторы схем и AIR, итеративные вычислители,
построение и верификацию доказательств. В таблице приведены характеристики
базовых систем доказательств.

| Система | Настройка | PQ-стойкость | Размер доказательства | Время верификатора | Лучше всего для |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | универсальный SRS (одна церемония, любая схема) | ✗ (BLS12-381 + DLog) | ~1–2 КБ | ~3–5 мс | доказательства для rollup, рекурсивная агрегация, краткоживущие доказательства |
| **STARK + FRI** | прозрачная (только выбор поля и хэша) | ✓ (только стойкость к коллизиям) | ~50–200 КБ | ~5–15 мс | долгоживущие аттестации, постквантовые развёртывания |

Обе системы разделяют **паттерн проектирования circuit-DSL**: пользователь
конструирует неизменяемое описание доказываемого отношения (`Circuit` для
Halo2, `Air` для STARK), затем вызывает доказывающую сторону (prover) со
значениями свидетелей (witness). Артефакты стороны верификатора (`VerifyingKey`
/ `AirVk`) имеют контентную адресацию.

---

## Когда что выбирать {#choosing-a-proof-system}

### Выбирайте Halo2, если {#choose-halo2-if}

* Вам нужны **крошечные доказательства** при передаче по сети (1–2 КБ против 50–200 КБ).
* Вам нужна **рекурсивная композиция доказательств** — доказательство N
  доказательств в одном сжатом внешнем доказательстве, применяемое
  агрегаторами rollup.
* Ваша модель доверия допускает однократную церемонию универсального SRS.
* Вам нужна максимальная скорость верификатора при большом потоке доказательств.

### Выбирайте STARK, если {#choose-stark-if}

* Вам нужна **постквантовая безопасность** из коробки. STARK опирается только
  на стойкость базовой хэш-функции к коллизиям; допущения на решётках и
  спариваниях не применяются.
* Вам нужна **прозрачная настройка** — без церемоний и «токсичных отходов».
* Вы оптимизируете пропускную способность доказывающей стороны на обычных GPU.
* Ваш верификатор может принимать 50–200 КБ на доказательство.

Эти две системы не исключают друг друга — в гибридном развёртывании Halo2
используется на горячих путях rollup, а STARK — для долгоживущих архивных
аттестаций.

---

## Компоновка схем Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` экспортирует `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` и `precompute`.
Конфигурация независимо присваивает последовательные индексы столбцам advice,
instance, fixed и selector. `build(k)` поглощает конфигурацию и возвращает её
столбцы, селекторы, вентили (gates) и таблицы поиска (lookups) в порядке
объявления. Число строк равно `2^k` и должно помещаться в знаковый `Int`.

### Быстрый старт {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Каждому вентилю требуется хотя бы одно ограничение. Поиску по таблице (lookup)
нужен выделенный селектор и по одному фиксированному столбцу таблицы для каждого
входного выражения. `set_membership_constraint` добавляет одностолбцовый поиск
и отклоняет таблицу неверного типа. `gate_count()`, `lookup_count()`,
`selector_count()` и `column_count()` позволяют инспектировать сохранённую
компоновку.

`UniversalSrs.capacity_exponent()` возвращает поддерживаемую размерность.
`precompute` проверяет эту экспоненту относительно схемы перед выводом ключей
доказательства и верификации. Движок Halo2 на чистом Verum
(`core/security/zk/halo2/engine.vr`) реализует преобразования NTT/INTT
Кули–Тьюки по основанию 2 и смежные LDE в `F_r` кривой BLS12-381, церемонию
универсального KZG10 SRS (`setup`, `setup_with_entropy`, `verify`, `serialize`,
`load`) над `G1`/`G2` BLS12-381, итеративный (без рекурсии) разворачиватель и
вычислитель `GateConstraint`, пользовательские вентили, булевость селекторов,
аргументы перестановок ограничений копирования Plonk, аргументы табличного
поиска Halo2, разбиение частного на блоки, а также пакетное многоточечное
раскрытие и пакетную верификацию KZG10.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP с проверкой низкой степени FRI. Постквантовая стойкость при
стойкости хэш-функции к коллизиям. Прозрачная настройка. Используется в
архитектурах StarkWare, RISC Zero, Plonky3 и рекурсивных zk-VM.

### Подмодули {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (многочлен над ячейками трассы) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Движок STARK + FRI на чистом Verum (поля, NTT, Меркл, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Алгебраическое промежуточное представление {#air-algebraic-intermediate-representation}

В STARK утверждение доказывающей стороны звучит так: «существует *трасса*
(последовательность из N строк по K элементов поля в каждой), такая что:

1. каждая строка, кроме последней, удовлетворяет *ограничению перехода*
   относительно следующей за ней строки;
2. некоторые конкретные ячейки удовлетворяют *граничным ограничениям*».

AIR — это *язык*, на котором выражаются оба вида ограничений: многомерные
многочлены низкой степени над столбцами трассы.

### Выбор поля {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — дружественно к SIMD, семейство M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — дружественно к NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Поверхность API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` поглощает конструктор. Он проверяет, что число строк является
степенью двойки, число столбцов положительно, длина в байтах представима, а
арность публичных входов корректна. Каждый переход может ссылаться на текущую
или следующую строку. Столбцы, граничные строки и показатели степеней
многочленов проверяются до возврата AIR. `prove()` проверяет количество входов
и форму трассы перед запросом генерации доказательства. Неполная последняя
строка сообщает фактическую длину трассы в байтах и требуемое число байтов
на строку.


### Параметры доказательства {#proof-params}

`ProofParams.{fast, production}` — это предустановленные бюджеты для
компромисса между надёжностью (soundness) и размером:

* `fast()` — 100-битная надёжность, быстрый prover. Подходит для тестнетов,
  сред разработки и доказательств с низкими ставками.
* `production()` — 128-битная надёжность, более медленный prover, более крупные доказательства.

Либо сконструируйте литерал записи напрямую (`ProofParams { blowup_factor, num_queries, grinding_factor }`; все три поля имеют видимость `public`).

### Построение и верификация доказательств {#proof-generation-and-verification}

Движок STARK на чистом Verum (`core/security/zk/stark/engine.vr`) реализует
полный конвейер построения и верификации доказательств непосредственно на Verum
без внешних привязок доказателя:

- **Конечные поля**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), квадратичное расширение Mersenne31 `F_{p^2}` (2-адичность 32) и произвольные пользовательские простые модули через `BigUint`.
- **Арифметика многочленов и трасс**: итеративное преобразование NTT/INTT Кули–Тьюки по основанию 2, смежное низкостепенное расширение (coset LDE), а также итеративное префиксное вычисление `AirTerm` и ограничение степени (без рекурсии).
- **Обязательства и FRI**: деревья Меркла на базе BLAKE3 с разделением доменов по RFC 6962, транскрипт-губка Фиата–Шамира, композиционный многочлен DEEP-ALI, свёртка FRI, подбор proof-of-work (grinding), а также одиночная и пакетная верификация.

## Связанные модули {#related-modules}

* [`core.security.ecc.bls12_381`](/ru/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — бэкенд спариваний для Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/ru/docs/stdlib/hash#blake3) —
  бэкенд меркловских обязательств для STARK.

---

## Ссылки {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
