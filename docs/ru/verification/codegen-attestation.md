---
sidebar_position: 11
title: "Аттестация кодогенерации — верифицированная компиляция в стиле CompCert"
description: "Попроходная аттестация закрытия в ядре для шести проходов кодогенерации с отслеживанием статусов Discharged, DischargedByFramework, AdmittedWithIou и NotYetAttested."
slug: "/ru/docs/verification/codegen-attestation"
locale: "ru"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Аттестация кодогенерации — верифицированная компиляция в стиле CompCert {#codegen-attestation-compcert-style-verified-compilation}

Доказательство `theorem T` корректно ровно настолько, насколько корректен
*компилятор*, породивший исполняемый бинарный файл. Конвейер верификации Verum
проводит доказательства через `verum_kernel`; конвейер кодогенерации
(VBC → LLVM → машинный код) проводит их через шесть канонических проходов.
**Аттестация кодогенерации** — это поверхность аудита, отслеживающая
*для каждого прохода*, является ли инвариант сохранения семантики этого
прохода закрытым в ядре, принятым как допущение с опубликованным долговым
обязательством (IOU) или неаттестованным (`NotYetAttested`).

Эта дисциплина следует **CompCert** (Leroy, 2009), который связывает с каждым
проходом *теоремы симуляции*, доказывающие, что каждая фаза компилятора
сохраняет наблюдаемое поведение. Манифест аттестации Verum в
`verum_kernel::codegen_attestation` фиксирует инвариант, обязательство
доказательства и статус закрытия каждого прохода, позволяя проходам
продвигаться по отдельности от принятых долговых обязательств (IOU) к
цитируемым доказательствам во внешних фреймворках или к доказательствам,
закрытым в ядре.

Эта страница документирует шесть идентификаторов проходов, четыре статуса
аттестации, запись `PassAttestation` с JSON-схемой и шлюз аудита.

## Быстрый старт {#quick-start}

Смоделируйте статус попроходной аттестации, фиксируемый на канонических проходах кодогенерации Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Шесть канонических проходов кодогенерации {#1-the-six-canonical-codegen-passes}

Конвейер AOT-кодогенерации Verum проходит через шесть канонических проходов:

```text
   байткод VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  общий инвариант regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  распределитель линейного сканирования
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  финальная форма LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  граница чёрного ящика LLVM
   └──────────────────────────┘
        ↓
   нативный бинарный файл
```

Каждая запись в `CodegenPassId` несёт *инвариант симуляции*, утверждающий, что
проход сохраняет наблюдаемое поведение, в паре с интринсиком закрытия в ядре
`kernel_<pass_tag>_preserves_semantics` и модулем цитирования в
`core/verify/codegen_soundness/<pass_tag>.vr`.

| Проход | Тег | Реализация | Интринсик ядра |
|--------|-----|------------|----------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (делегируется) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | общий инвариант | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | распределитель по умолчанию | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | хвост конвейера AOT | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | бэкенд LLVM (чёрный ящик) | `kernel_machine_code_emission_preserves_semantics` |

Граница `MachineCodeEmission` является *переходом доверия* — после этой точки
работа происходит внутри LLVM, который находится за пределами TCB Verum.
Поэтому аттестация на этом проходе является *граничным маркером* (его полезная
нагрузка говорит «на этом этапе мы доверяем LLVM»), а не внутренним
доказательством закрытия.

## 2. Четыре статуса аттестации {#2-the-four-attestation-statuses}

`AttestationStatus` — это псевдоним типа для канонического перечисления
[`DischargeStatus`](./trusted-kernel.md), общего с манифестом `kernel_v0`.
Единый источник истины для всех манифестов Verum, отслеживающих закрытие
корректности.

У `DischargeStatus` четыре конструктора:

| Статус                  | Полезная нагрузка | Значение |
|-------------------------|-------------------|----------|
| `Discharged`            | —                 | Доказано внутренне ядром. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — напр. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Разрешено зарегистрированным внешним фреймворком. |
| `AdmittedWithIou`       | `{ iou }` — идентификатор поименованного, но неразрешённого обязательства. | Явно признанный пробел; не проходит чистый аудит. |
| `NotYetAttested`        | —                 | Аттестация не зафиксирована; доверие только по ревью кода. |

| Статус | Чисто для аудита | Значение |
|--------|:----------------:|----------|
| `Discharged` | Да | Проход несёт *закрытое ядром* доказательство симуляции. Соответствующее обязательство доказательства механизировано и повторно проверено доверенной базой. |
| `DischargedByFramework` | Да | Долговое обязательство (IOU) прохода **разрешено** проверенным внешним доказательством в зарегистрированном фреймворке (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Тройка цитирования `(lemma_path, framework, citation)` фиксирует конкретный внешний артефакт, который рецензент может проверить независимо. **Приемлемо для L4.** |
| `AdmittedWithIou { iou }` | Нет | Проход принят как допущение с *поименованным, но неразрешённым* IOU структурного свойства. Полезная нагрузка `iou` называет отсутствующую лемму — пробел зафиксирован явно, и без закреплённой внешней ссылки или доказательства в ядре такой статус неприемлем для L4. |
| `NotYetAttested` | Нет | У прохода *нет* аттестации — доверие только по ревью кода. |

### 2.1 Жизненный цикл закрытия {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (нет               (поименованное,     (разрешено цитируемым     (доказано,
    доказательства)    но неразрешённое    внешним                   проверено
                       IOU)                доказательством)          ядром)
   доверие по         честный пробел      приемлемое для L4         несущий паритет
   ревью кода         с недостающей       делегирование             с CompCert
                      леммой              доверия
```

Каждый переход уменьшает поверхность расширения доверия на один уровень.
Предикат `is_audit_clean()` возвращает `true` для двух крайних правых
состояний; оба приемлемы для *чистого* вердикта шлюза аудита на уровне L4.

Каждый проход в `verum_kernel::codegen_attestation::manifest()` имеет статус
`AdmittedWithIou` с конкретным IOU из литературы (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 и Wang-Wilke-Leroy
POPL 2020 §6) и соответствующим объявлением в
`core/verify/codegen_soundness/<tag>.vr`. Повышение до `DischargedByFramework`
требует фиксации каждой внешней цитаты в виде структурированной тройки
`(lemma_path, framework, citation)`.

В качестве рабочего примера записей `DischargedByFramework` манифест
`kernel_v0` фиксирует шесть правил, закрытых через внешние фреймворки —
`K-Pi-Form`, `K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` и `K-Sub` — со
ссылками на `mathlib4` / `lean4_stdlib`. См. [kernel_v0](./kernel-v0.md) §7.

## 3. Запись `PassAttestation` {#3-the-passattestation-record}

Каждая запись в `verum_kernel::codegen_attestation::manifest()` представляет
собой структуру `PassAttestation` из четырёх полей (при этом
`kernel_intrinsic` вычисляется через `pass.kernel_intrinsic_name()` и
включается в JSON-отчёт аудита):

| Поле                 | Роль |
|----------------------|------|
| `pass`               | Идентификатор `CodegenPassId` аттестуемого прохода кодогенерации (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant` | Однострочная формулировка наблюдаемого поведения, которое сохраняет проход. |
| `proof_obligation`   | Конкретная теорема симуляции или граничное обязательство, необходимое для закрытия инварианта. |
| `status`             | Статус аттестации (`AttestationStatus`, псевдоним для `DischargeStatus`). |

Поле `proof_obligation` задаёт формальную цель симуляции дословно в отчёте
аудита:

- **VBC Lowering**: для каждого корректно типизированного AST-терма `e` и
  контекста вычисления `K` выполняется `K[e] ⇓ v` тогда и только тогда, когда
  `lower(K)[lower(e)] ⇓ lower(v)` в операционной семантике VBC.
- **SSA Construction**: для каждой точки `alloca` `a`, поднятой в SSA-значение
  `v`, чтения, над которыми доминирует определяющая запись `a`, вычисляются в
  `store(v)` после `mem2reg`.
- **Register Allocation**: покрытие интервалов жизни каждого виртуального
  регистра согласуется с входным потоком данных в каждой точке программы.

Инварианты и обязательства выводятся в результатах аудита дословно, чтобы
аудиторы могли проверять их напрямую без пересказа.

## 4. Шлюз аудита — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` считывает
`verum_kernel::codegen_attestation::manifest()`, выполняет перекрёстную
проверку того, что для каждой не отложенной записи существуют и соответствующий
файл цитирования `core/verify/codegen_soundness/<tag>.vr`, и зарегистрированный
диспетчер интринсика `kernel_<tag>_preserves_semantics`, выводит текстовую или
JSON-сводку (`--format plain|json`) и записывает
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON-отчёт фиксирует `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`, `dispatchers_missing`,
`cross_check_passed` и полный массив по проходам (`pass`, `display_name`,
`kernel_intrinsic`, `semantic_invariant`, `proof_obligation`, `status`, `iou`).
Отсутствие файлов `.vr` с цитированием или диспетчеров ядра приводит к провалу
перекрёстной проверки.

## 5. Диаграмма делегирования доверия {#5-the-trust-delegation-diagram}

Слой аттестации кодогенерации расположен *между* доказательством `theorem T`
на стороне ядра и исполняемым бинарным файлом:

```text
   theorem T ─[ повторная проверка ядром ]─► доказательство принято
                                                  │
                                                  │ пользователь вызывает verum build
                                                  ▼
   байткод VBC программы T
                │
                │  шесть проходов кодогенерации, каждый несёт
                │  аттестацию сохранения семантики
                ▼
                ┌──────────────────────────────────────────────┐
                │  Discharged            → доказательство ядра │
                │  DischargedByFramework → цитируемое док-во   │
                │  AdmittedWithIou       → назван IOU          │
                │  NotYetAttested        → только ревью        │
                └──────────────────────────────────────────────┘
                │
                ▼
   исполняемый бинарный файл, операционально удовлетворяющий T
```

Бинарный файл полностью верифицирован тогда и только тогда, когда закрыт
*каждый* проход. В противном случае хроника аудита явно фиксирует пробел —
какие проходы закрыты, какие делегированы цитируемым фреймворкам, какие несут
IOU и какие доверены лишь по ревью, — сохраняя границу доверия перечислимой.

## 6. Почему это важно на практике {#6-why-this-matters-in-practice}

Без аттестации кодогенерации разрыв «ядро приняло `T`, но LLVM мог
скомпилировать её неверно» невидим в хронике аудита. Ошибка, скажем, в
построении SSA молча породила бы бинарный файл, нарушающий `T`, даже если
`verum verify` сообщает об успехе.

CompCert показал, что этот разрыв можно отслеживать и закрывать по отдельным
проходам для реалистичного компилятора C. Verum применяет ту же дисциплину
попроходной аттестации к конвейеру VBC → LLVM → машинный код.

Роль шлюза аудита — явный учёт границы доверия: аудиторы, читающие хронику
собранного Verum бинарного файла, видят, какие проходы имеют закрытые
доказательства, какие несут поименованные IOU, а какие опираются на ревью кода.

## 7. Связанные шлюзы аудита механизации {#7-the-mechanisation-roadmap}

Отслеживание механизации по областям находится в модулях
`verum_kernel::mechanisation_roadmap` и `verum_kernel::codegen_attestation` и
доступно через три флага аудита:

- `verum audit --htt-roadmap` — таблица покрытия механизации теории высших
  топосов Лурье (Lurie Higher Topos Theory: `Mechanised`, `Partial`,
  `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — таблица покрытия механизации локально
  представимых категорий Адамека — Росицкого (Adámek-Rosický).
- `verum audit --codegen-attestation` — трекер попроходной аттестации
  кодогенерации (настоящий шлюз).

## 8. Перекрёстные ссылки {#8-cross-references}

- [Доверенное ядро](./trusted-kernel.md) — слой закрытия в ядре, на котором
  строится аттестация кодогенерации.
- [Трёхъядерная архитектура](./two-kernel-architecture.md) — дифференциальная
  проверка ядра.
- [Башня отражения](./reflection-tower.md) — слой метакорректности.
- [Шлюзы корректности](./soundness-gates.md) — формализация на уровне
  предикатов.
- [Протокол аудита](../architecture-types/audit-protocol.md) — полный каталог
  шлюзов аудита.
- [Архитектура → кодогенерация](../architecture/codegen.md) — конвейер
  кодогенерации на уровне реализации.
- [Архитектура → байткод VBC](../architecture/vbc-bytecode.md) — входные
  данные для `VbcLowering`.
