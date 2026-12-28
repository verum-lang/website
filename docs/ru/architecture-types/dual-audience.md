---
sidebar_position: 14
title: "Поверхность для двух аудиторий"
description: "Каждый артефакт ATS-V одновременно формируется для двух аудиторий: лаконичная эргономика для разработчика и исчерпывающая машиночитаемая поверхность для аудитора."
slug: "/ru/docs/architecture-types/dual-audience"
locale: "ru"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Поверхность для двух аудиторий {#dual-audience-surface}

ATS-V обслуживает две аудитории с принципиально разными потребностями:

- **Разработчики** — хотят лаконичный, эргономичный синтаксис,
  однострочную обратную связь и быструю итерацию. Они читают и пишут
  код сотни раз в день.
- **Аудиторы** — хотят исчерпывающий, машиночитаемый JSON, перечислимые
  утверждения со стабильными идентификаторами и отчёты архивного
  качества. Они проверяют тот же код на контрольных точках приёмки с
  интервалом в недели или месяцы.

Единая поверхность аннотаций, отвечающая обоим требованиям сразу,
оказалась бы либо слишком многословной для ежедневной работы, либо
слишком бедной для приёмки. ATS-V устраняет эту асимметрию, формируя
*каждый артефакт для обеих аудиторий из одного и того же источника*. На
этой странице описана соответствующая дисциплина.

## 1. Два представления одной и той же Shape {#1-two-views-of-the-same-shape}

Каждый `cog` объявляет свою `Shape` один раз. Инструментарий отображает
эту `Shape` и её выведенную поверхность возможностей в двух представлениях:

### 1.1 Представление для разработчика — исходный код {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

Аннотация — это то, что разработчик читает при редактировании. Каждое
поле именовано, для пропущенных необязательных полей подразумеваются
значения по умолчанию, а строгий режим проверяет наличие замыкания CVE
и объявлений CVE-AH.

### 1.2 Представление для аудитора — JSON {#1-2-auditor-view-the-json}

Иллюстративная нормализованная JSON-проекция той же скомпилированной
`Shape` (актуальный JSON-контракт однофайлового запроса возможностей
формируется командой `verum arch query --at FILE --json` и документирован
в [контракте запросов ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

JSON — это то, что потребляет аудитор. Каждое поле задано явно, каждое
значение по умолчанию материализовано, а каждый вариант несёт связанные
с ним метаданные (ранг `rank`, глиф `cve_glyph`, стабильный тег `tag`).

## 2. Два представления одной и той же диагностики {#2-two-views-of-the-same-diagnostic}

Следующие иллюстративные представления показывают информацию, которую
должна сохранять диагностика возможностей. Актуальный машиночитаемый
запрос возможностей документирован в
[контракте запросов](./ats-v2-direction.md#what-ships-today).

### 2.1 Представление для разработчика — сообщение {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Компактно, с указанием диапазона в исходнике, рекомендацией по
исправлению и стабильной ссылкой на документацию. Разработчик
исправляет проблему за считаные секунды.

### 2.2 Представление для аудитора — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Каждое поле перечислимо. Аудиторы могут фильтровать по коду, по `cog`
или по фазе, вычислять дельты между ревизиями и архивировать JSON как
постоянную запись.

## 3. Два представления одного и того же шлюза аудита {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` одновременно формирует оба представления
(используйте `--format json`, чтобы вывести JSON-содержимое пакета
непосредственно в stdout).

### 3.1 Представление для разработчика — сводка {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Одна строка сводки наряду со строками прохождения/провала по каждому
шлюзу для описания PR.

### 3.2 Представление для аудитора — пакет отчётов {#3-2-auditor-view-the-bundle}

`verum audit --bundle` записывает `bundle.json` и вызывает базовые
исполнители шлюзов, сохраняя результаты в каталоге `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # агрегированная квитанция выполнения
```

Отдельные флаги аудита (такие как `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck` и `--kernel-soundness`, который
генерирует файлы схем Coq и Lean в каталоге `kernel-soundness/`) при
прямом вызове записывают дополнительные отчёты в тот же каталог.

Пакет отчётов содержит квитанции текущих выполнений, идентифицированные
по запуску и шлюзу. Файлы отдельных шлюзов являются независимыми
диагностиками; пакет не трактует их как свидетельства доказательств,
поскольку они не имеют точной привязки к входам и запуску. Его поле
`l4_load_bearing` равно `false`. Границу доверия см. в
[протоколе аудита](./audit-protocol.md).

## 4. Дисциплина — один источник, два представления {#4-the-discipline-one-source-two-renderings}

Работу поверхности для двух аудиторий обеспечивают три принципа:

1. **Единый источник истины.** Оба представления вычисляются из *одной
   и той же* скомпилированной `Shape` и сводок строчного вывода. Нет
   параллельных «формата для разработчика» и «формата для аудитора»,
   которые могли бы разойтись.
2. **Стабильные коды.** Каждая диагностика, каждый `Lifecycle`, каждая
   возможность и каждый антипаттерн снабжены стабильным RFC-кодом или
   тегом варианта (`ATS-V-AP-001` .. `ATS-V-AP-046`). Коды переживают
   переписывание текстовых описаний; инструментарий опирается на них
   как на постоянные идентификаторы.
3. **JSON с версионированной схемой.** Каждый машиночитаемый отчёт
   содержит поле `schema_version` (либо подчиняется контракту с
   расширением только добавлением, как в `verum arch query --at <FILE> --json`).
   Изменения схемы версионируются явно, а не ломают нижестоящих
   потребителей молча.

В итоге разработчики читают лаконичный текст, аудиторы читают
структурированный JSON, и оба представления описывают *один и тот же*
лежащий в основе артефакт.

## 5. Рендереры {#5-the-renderers}

Компилятор и CLI предоставляют обе поверхности поверх одних и тех же
типов ядра (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` и
`verum_compiler::arch_query::ArchQueryReport`):

- **Текстовая поверхность / поверхность для разработчика** — диагностики
  компилятора, выдаваемые `phase_ats_v`, канонические строковые
  представления `Display` для возможностей (которые напрямую пригодны
  для подстановки в `@arch_module(...)`), а также вывод `--format plain`
  команд `verum arch check` / `catalog` / `explain` и `verum audit`
  (`verum arch query --at FILE` по умолчанию печатает обычный текст и
  использует `--json`, а не `--format`, для вывода в JSON).
- **JSON-поверхность / поверхность для аудитора** — `--format json` в
  `verum audit` и `verum arch check` / `catalog` / `explain`, а также
  `verum arch query --at FILE --json`.

Обе поверхности представляют собой чистые проекции поверх
скомпилированной `Shape`, выведенных строк и структур нарушений.
Разделяемого изменяемого состояния рендеринга нет: правка форматирования
в текстовом выводе не может изменить JSON-схему, и наоборот.

## 6. Паттерны интеграции в CI {#6-ci-integration-patterns}

Два рекомендуемых паттерна CI, использующих двойную поверхность:

### 6.1 В описание PR попадает представление для разработчика {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

В описание PR попадает сводная строка и вердикты по каждому шлюзу.
Ревьюеры видят итоговый вердикт с первого взгляда.

### 6.2 В хронику аудита попадает представление для аудитора {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Структурированный JSON архивируется для каждого коммита. Хроника
аудита образует хронологическую запись вердиктов проекта; аудиторы
сравнивают ревизии, чтобы проследить эволюцию утверждений проекта.

## 7. Почему не один общий формат? {#7-why-not-a-single-format}

Естественный конструкторский импульс: *«почему бы не сделать единый
формат с необязательными флагами подробности?»* Две причины:

- **Разные потребители.** Флаг `--verbose` в выводе для разработчика
  всё равно выдавал бы текст; аудиторам нужен JSON. Флаг `--format json`
  в выводе для аудитора не устроил бы разработчиков: JSON слишком
  многословен для встроенных диагностик.
- **Разные гарантии стабильности.** Текстовый формат оптимизирован для
  человеческого чтения и может переформатироваться между релизами
  (типографика, цвета, стиль указателей диапазона). Формат JSON
  *зафиксирован схемой* — поля версионируются или расширяются только
  добавлением и не могут быть удалены или переименованы без повышения
  версии схемы.

Два формата намеренно различаются *по своим гарантиям стабильности*.
Представление для разработчика развивается свободно; представление для
аудитора развивается только с явным версионированием схемы.

## 7.5. Граница CVE-зоны {#7-5-the-cve-zone-boundary}

Поверхность для двух аудиторий механизирует **передаваемый
артикулируемый контур** каждого артефакта. У любого артефакта знания
есть часть, которая переносится между исполнителями без потери
идентичности (**CVE-зона**), и часть, которая возникает только в работе
индивидуального мастера и не передаётся инструкцией (**вне CVE-зоны**);
каноническое различение см. в разделе
[CVE — CVE-зона и область вне CVE-зоны](./cve/overview.md#cve-zone).

| | CVE-зона | Вне CVE-зоны |
|---|----------|------------------|
| **Субстрат** | `AnalyticDecompositional` (по умолчанию); плюс артикулируемый контур `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Неартикулируемая поверхность этих субстратов — эстетический вкус, идиосинкразический стиль, уникальные решения в беспрецедентных ситуациях |
| **Что проверяет ATS-V** | Дисциплина возможностей, жизненный цикл, замыкание CVE, объявленная цель, объявленный субстрат, объявленное якорение | Ничего — эти аспекты легитимны, но по построению находятся вне аудита ATS-V |
| **Передаваемость** | Второй исполнитель может воспроизвести артефакт по объявленной `Shape` и документированной процедуре | Воспроизведение требует работы индивидуального мастерства; невыводимо из одного только артефакта |
| **Позиция зрелой практики** | Знает, что передаваемо (CVE-зона), а что привязано к мастерству (вне CVE-зоны), и не смешивает эти регистры | — |

Ремесленный `cog`, чей объявленный жизненный цикл — `[T]` Theorem,
должен иметь полностью замкнутую CVE-зону (протокол, измеримые
маркеры, поверхность сертификации). Аспекты, лежащие вне CVE-зоны
(идиосинкразический тайминг мастера, уникальная эстетическая калибровка),
**легитимны**, но не подлежат аудиту ATS-V. Поверхность для двух
аудиторий отображает только CVE-зону — представление для аудитора не
является неполным, когда опускает неартикулируемое мастерство; оно
корректно ограничено.

Смешение двух регистров — заявление статуса `[T]`, когда идентичность
артефакта на деле находится вне CVE-зоны — вызывает
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(если субстрат опущен) или
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(если артефакт фактически является `[I]` вопреки заявке `[T]`).

## 8. Перекрёстные ссылки {#8-cross-references}

- [Протокол аудита](./audit-protocol.md) — исполнитель шлюзов,
  формирующий оба представления.
- [Контракт запросов ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  машиночитаемый контракт `verum arch query --at <FILE> --json`.
- [Обзор антипаттернов](./anti-patterns/overview.md) — каталог из
  46 паттернов, диагностики которого рендерятся в двух представлениях.
- [Самоприменение](./self-application.md) — самоаттестация ATS-V,
  также представленная для двух аудиторий.
- [Обзор CVE — раскрытие когнитивного субстрата](./cve/overview.md#substrate-disclosure)
  — примитив спецификации, ограничивающий CVE-зону.
