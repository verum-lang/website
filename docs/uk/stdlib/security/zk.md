---
sidebar_position: 9
title: "zk — доведення з нульовим розголошенням Halo2 + STARK"
description: "Halo2 + KZG10 (у стилі Plonk над BLS12-381) та STARK + FRI (постквантово безпечна, прозора ініціалізація). Дві взаємодоповнювальні системи доведень із нульовим розголошенням зі спільною архітектурою DSL для схем."
status: partial
status_detail: "Кільце 5 (domain). Рушії Halo2 + KZG10 та STARK + FRI чистою мовою Verum; набори core-tests/security/zk/halo2/{circuit, prover, srs, verifier} і core-tests/security/zk/stark/{air, prover} проходять під інтерпретатором, тоді як core-tests/security/zk/stark/verifier залишається неверифікованим, а паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/uk/docs/stdlib/security/zk"
---

# `core.security.zk` — системи доведень із нульовим розголошенням {#core-security-zk-zero-knowledge-proof-systems}

**Кільце 5 (`domain`) — рушії доведень Halo2 + KZG10 та STARK + FRI чистою мовою Verum**

Модуль постачає рушії **Halo2 + KZG10** та **STARK + FRI** чистою мовою Verum
(`core/security/zk/halo2/engine.vr` і `core/security/zk/stark/engine.vr`) без
жодних прошарків C/C++ і без незареєстрованих інтринсиків часу виконання.
Обидва надають конструктори схем/AIR, ітеративні обчислювачі, побудову доведень
та верифікацію. У таблиці наведено характеристики базових систем доведень.

| Система | Ініціалізація | Постквантова безпека | Розмір доведення | Час верифікації | Найкраще для |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | універсальний SRS (одна церемонія для будь-якої схеми) | ✗ (BLS12-381 + DLog) | ~1–2 КБ | ~3–5 мс | доведень rollup, рекурсивної агрегації, короткоживучих доведень |
| **STARK + FRI** | прозора (лише вибір поля та гешу) | ✓ (лише стійкість до колізій) | ~50–200 КБ | ~5–15 мс | довготривалих атестацій, постквантових розгортань |

Обидві системи поділяють **шаблон проєктування circuit-DSL**: користувач
формує незмінний опис відношення, яке потрібно довести
(`Circuit` для Halo2, `Air` для STARK), а потім викликає прувер
із вхідними даними свідка (witness). Артефакти на боці верифікатора (`VerifyingKey` /
`AirVk`) є адресованими за вмістом.

---

## Коли що обирати {#choosing-a-proof-system}

### Обирайте Halo2, якщо {#choose-halo2-if}

* Вам потрібні **крихітні доведення** для передачі мережею (1–2 КБ проти 50–200 КБ).
* Вам потрібна **рекурсивна композиція доведень** — доведення N доведень в
  одному стислому зовнішньому доведенні, що використовується агрегаторами rollup.
* Ваша модель довіри допускає одноразову універсальну церемонію SRS.
* Вам потрібна максимальна швидкість верифікатора для великого обсягу доведень.

### Обирайте STARK, якщо {#choose-stark-if}

* Вам потрібна **постквантова безпека** з коробки. STARK спирається
  лише на стійкість базової геш-функції до колізій; ґраткові та
  білінійно-парингові припущення не застосовуються.
* Вам потрібна **прозора ініціалізація** — без церемонії, без «токсичних відходів».
* Ви оптимізуєте пропускну здатність прувера на звичайних GPU.
* Ваш верифікатор може приймати 50–200 КБ на одне доведення.

Ці дві системи не є взаємовиключними — у гібридному розгортанні
Halo2 використовують для гарячих шляхів rollup, а STARK — для довготривалих
архівних атестацій.

---

## Компонування схеми Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` експортує `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` та `precompute`.
Конфігурація призначає послідовні індекси незалежно стовпцям advice,
instance, fixed та selector. `build(k)` поглинає конфігурацію й
повертає її стовпці, селектори, вентилі (gates) та таблиці пошуку (lookups) у порядку оголошення.
Кількість рядків дорівнює `2^k` і має вміщуватися у знаковий `Int`.

### Швидкий старт {#quick-start}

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

Кожен вентиль (gate) потребує принаймні одного обмеження. Пошук (lookup) потребує виділеного селектора
та одного фіксованого табличного стовпця для кожного вхідного виразу. `set_membership_constraint`
додає одностовпцевий пошук і відхиляє таблицю неправильного типу.
`gate_count()`, `lookup_count()`, `selector_count()` та `column_count()` інспектують
збережене компонування.

`UniversalSrs.capacity_exponent()` повертає підтримувану розмірність. `precompute`
перевіряє цей показник відносно схеми перед виведенням ключів доведення та
верифікації. Рушій Halo2 чистою мовою Verum (`core/security/zk/halo2/engine.vr`)
реалізує NTT/INTT за основою 2 (Кулі–Тьюкі) та косетне низькостепеневе
розширення (LDE) над `F_r` кривої BLS12-381, універсальну церемонію SRS KZG10
(`setup`, `setup_with_entropy`, `verify`, `serialize`, `load`) над `G1`/`G2`
кривої BLS12-381, ітеративний (без рекурсії) розгортач і обчислювач
`GateConstraint`, користувацькі вентилі, булевість селекторів, аргументи
перестановок обмежень копіювання Plonk, аргументи таблиць пошуку Halo2,
розбиття часткового полінома (quotient chunking), а також пакетне
багатоточкове відкриття та пакетну верифікацію KZG10.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP із тестом низького степеня FRI. Постквантово безпечна
за припущення про стійкість геш-функції до колізій. Прозора
ініціалізація. Використовується у StarkWare, RISC Zero, Plonky3, рекурсивних
архітектурах zk-VM.

### Підмодулі {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (поліном над комірками траси) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — рушій STARK + FRI чистою мовою Verum (поля, NTT, Меркл, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — алгебраїчне проміжне представлення {#air-algebraic-intermediate-representation}

У STARK твердження прувера звучить так: «існує *траса* (послідовність
із N рядків по K елементів поля в кожному) така, що:

1. кожен рядок, окрім останнього, задовольняє *обмеження переходу*
   щодо свого наступника;
2. деякі конкретні комірки задовольняють *граничні обмеження*».

AIR — це *мова*, якою виражаються обидва види обмежень:
багатозмінні поліноми низького степеня над стовпцями траси.

### Вибір поля {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — дружнє до SIMD, сімейство M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — дружнє до NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Програмний інтерфейс {#api-surface}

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

`build()` поглинає конструктор. Він перевіряє, чи є кількість рядків степенем двійки, додатну
кількість стовпців, представну довжину в байтах і арність публічних входів. Кожен перехід
може посилатися на поточний або наступний рядок. Стовпці, граничні рядки та показники
степенів поліномів перевіряються перед поверненням AIR. `prove()` перевіряє кількість входів
і форму траси перед запитом на побудову доведення. Неповний останній рядок
повідомляє фактичну довжину траси в байтах і необхідну кількість байтів на рядок.


### Параметри доведення {#proof-params}

`ProofParams.{fast, production}` — це попередньо налаштовані бюджети для компромісу
між надійністю та розміром:

* `fast()` — 100-бітна надійність, швидкий прувер. Підходить для тестових мереж,
  середовищ розробки, доведень із низькими ставками.
* `production()` — 128-бітна надійність, повільніший прувер, більші доведення.

Або сконструюйте літерал запису безпосередньо (`ProofParams { blowup_factor, num_queries, grinding_factor }`; усі три поля мають видимість `public`).

### Побудова та верифікація доведень {#proof-generation-and-verification}

Рушій STARK чистою мовою Verum (`core/security/zk/stark/engine.vr`) реалізує
повний конвеєр побудови та верифікації доведень безпосередньо мовою Verum без
зовнішніх прив'язок до пруверів:

- **Скінченні поля**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), квадратичне розширення Mersenne31 `F_{p^2}` (2-адичність 32) і довільні користувацькі прості модулі через `BigUint`.
- **Поліномна та трасова арифметика**: ітеративні NTT/INTT за основою 2 (Кулі–Тьюкі), косетне низькостепеневе розширення та ітеративне обчислення й обмеження степеня `AirTerm` у префіксному порядку (без рекурсії).
- **Зобов'язання та FRI**: дерева Меркла BLAKE3 із розділенням доменів згідно з RFC 6962, транскрипт-губка Фіата–Шаміра, композиційний поліном DEEP-ALI, згортання FRI, підбір proof-of-work (grinding) та одиночна й пакетна верифікація.

## Пов'язані модулі {#related-modules}

* [`core.security.ecc.bls12_381`](/uk/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — паринговий бекенд для Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/uk/docs/stdlib/hash#blake3) —
  бекенд Меркл-зобов'язань для STARK.

---

## Джерела {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, «[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)» (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, «Constant-Size Commitments to Polynomials and Their Applications» (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, «[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)» (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, «[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)» (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, «[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)» (FRI, 2018)
* StarkWare, «[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)» (2021)
