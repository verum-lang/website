---
sidebar_position: 14
title: "Поверхня для двох аудиторій"
description: "Кожен артефакт ATS-V одночасно формується для двох аудиторій: лаконічна ергономіка для розробника та вичерпна машиночитана поверхня для аудитора."
slug: "/uk/docs/architecture-types/dual-audience"
locale: "uk"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Поверхня для двох аудиторій {#dual-audience-surface}

ATS-V обслуговує дві аудиторії з істотно різними потребами:

- **Розробники** — потребують лаконічного, ергономічного синтаксису,
  однорядкового зворотного зв'язку та швидких ітерацій. Вони читають і
  пишуть код сотні разів на день.
- **Аудитори** — потребують вичерпного машиночитаного JSON,
  перелічуваних тверджень зі стабільними ідентифікаторами та звітів
  архівної якості. Вони переглядають той самий код на етапах погодження
  релізів із інтервалом у тижні або місяці.

Єдина поверхня анотацій, яка намагалася б задовольнити обидві потреби,
була б або надто громіздкою для щоденної роботи, або надто поверховою
для фінального погодження. ATS-V усуває цю асиметрію, формуючи *кожен
артефакт для обох аудиторій із одного джерела*. Ця сторінка описує
таку дисципліну.

## 1. Два подання одного Shape {#1-two-views-of-the-same-shape}

Ког оголошує свій `Shape` один раз. Інструментарій відображає `Shape` і
його виведену поверхню повноважень у двох поданнях:

### 1.1 Подання для розробника — вихідний код {#1-1-developer-view-the-source}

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

Саме цю анотацію розробник читає під час редагування. Кожне поле
іменоване, для пропущених необов'язкових полів діють неявні значення за
замовчуванням, а строгий режим перевіряє наявність CVE-замикання й
оголошень CVE-AH.

### 1.2 Подання для аудитора — JSON {#1-2-auditor-view-the-json}

Ілюстративна нормалізована JSON-проєкція того самого скомпільованого
`Shape` (актуальний JSON-контракт запиту повноважень для одного файлу
виводиться командою `verum arch query --at FILE --json` і
задокументований у
[контракті запитів ATS-V-2](./ats-v2-direction.md#what-ships-today)):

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

Саме цей JSON споживає аудитор. Кожне поле задано явно, кожне значення
за замовчуванням матеріалізовано, і кожен варіант супроводжується
відповідними метаданими (рангом, гліфом, стабільним тегом).

## 2. Два подання однієї діагностики {#2-two-views-of-the-same-diagnostic}

Наведені нижче ілюстративні подання показують інформацію, яку повинна
зберігати діагностика повноважень. Актуальний машиночитаний контракт
запитів до повноважень задокументовано в
[контракті запитів](./ats-v2-direction.md#what-ships-today).

### 2.1 Подання для розробника — повідомлення {#2-1-developer-view-the-message}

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

Компактно, з прив'язкою до позиції в коді, інструкцією з виправлення та
стабільним посиланням на документацію. Розробник виправляє проблему за
лічені секунди.

### 2.2 Подання для аудитора — JSON {#2-2-auditor-view-the-json}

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

Кожне поле є перелічуваним. Аудитори можуть фільтрувати за кодом, за
когом або за фазою, обчислювати дельти між ревізіями та архівувати JSON
як постійний запис.

## 3. Два подання одного гейту аудиту {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` формує обидва подання одночасно (використовуйте
`--format json`, щоб вивести корисне навантаження JSON-пакета
безпосередньо в `stdout`).

### 3.1 Подання для розробника — зведення {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Один рядок зведення поряд із рядками статусів проходження/провалу для
кожного гейту в описі PR.

### 3.2 Подання для аудитора — пакет звітів {#3-2-auditor-view-the-bundle}

`verum audit --bundle` записує `bundle.json` і запускає базові виконавці
гейтів у каталозі `target/audit-reports/`:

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
└── bundle.json           # агрегована квитанція виконання
```

Окремі прапорці аудиту (такі як `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck` і `--kernel-soundness`, який
генерує файли схем Coq і Lean у `kernel-soundness/`) при безпосередньому
виклику записують додаткові звіти до того самого каталогу.

Пакет містить квитанції поточного виконання, ідентифіковані за запуском
і гейтом. Файли окремих гейтів є самостійними діагностиками; пакет не
трактує їх як докази доведення, оскільки їм бракує точної прив'язки до
вхідних даних і конкретного запуску. Його поле `l4_load_bearing` має
значення `false`. Докладніше про межу довіри див. у
[протоколі аудиту](./audit-protocol.md).

## 4. Дисципліна — одне джерело, два рендеринги {#4-the-discipline-one-source-two-renderings}

Роботу поверхні для двох аудиторій забезпечують три принципи:

1. **Єдине джерело істини.** Обидва подання обчислюються з *того самого*
   скомпільованого `Shape` і рядково розв'язаних зведень виведення.
   Немає паралельних «формату розробника» й «формату аудитора», між
   якими можливий дрейф.
2. **Стабільні коди.** Кожна діагностика, кожен `Lifecycle`, кожне
   повноваження та кожен антипатерн несуть стабільний RFC-код або тег
   варіанта (`ATS-V-AP-001` .. `ATS-V-AP-046`). Коди переживають
   переписування тексту; інструментарій спирається на них як на постійні
   ідентифікатори.
3. **JSON із версіонуванням схеми.** Кожен машиночитаний звіт містить
   поле `schema_version` (або контракт лише на доповнення, як у
   `verum arch query --at <FILE> --json`). Зміни схеми версіонуються явно, а не
   ламають споживачів мовчки.

Результат: розробники читають стислий текст, аудитори читають
структурований JSON, і обидва подання описують *той самий* базовий
артефакт.

## 5. Рендерери {#5-the-renderers}

Компілятор і CLI відкривають обидві аудиторні поверхні поверх тих самих
типів ядра (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` та
`verum_compiler::arch_query::ArchQueryReport`):

- **Текстова поверхня / поверхня розробника** — діагностики компілятора,
  які видає `phase_ats_v`, канонічні текстові подання `Display` для
  повноважень (що напряму проходять зворотний цикл у `@arch_module(...)`),
  і вивід `--format plain` команд `verum arch check` / `catalog` / `explain`
  та `verum audit` (`verum arch query --at FILE` виводить звичайний текст за
  замовчуванням і використовує `--json`, а не `--format`, для виводу JSON).
- **JSON-поверхня / поверхня аудитора** — `--format json` у командах
  `verum audit` і `verum arch check` / `catalog` / `explain`, а також
  `verum arch query --at FILE --json`.

Обидві поверхні є чистими проєкціями скомпільованого `Shape`, виведених
рядків і структур порушень. Спільного змінюваного стану рендерингу
немає: коригування форматування в текстовому виводі не може змінити
JSON-схему, і навпаки.

## 6. Шаблони інтеграції з CI {#6-ci-integration-patterns}

Два рекомендовані шаблони CI, що використовують подвійну поверхню:

### 6.1 Опис PR отримує подання розробника {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

Опис PR отримує рядок зведення та вердикти за кожним гейтом. Рев'юери
бачать вердикт із першого погляду.

### 6.2 Хроніка аудиту отримує подання аудитора {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Структурований JSON архівується на кожен коміт. Хроніка аудиту утворює
хронологічний літопис вердиктів проєкту; аудитори порівнюють ревізії,
щоб бачити, як еволюціонували твердження проєкту.

## 7. Чому не один формат? {#7-why-not-a-single-format}

Природний проєктний інстинкт: *«чому б не мати один формат із
необов'язковими прапорцями докладності?»* На це є дві причини:

- **Різні споживачі.** Прапорець `--verbose` у виводі для розробника
  все одно даватиме текст; аудиторам потрібен JSON. Прапорець
  `--format json` у виводі аудитора не задовольнить розробників — JSON
  надто громіздкий для вбудованої діагностики.
- **Різні гарантії стабільності.** Текстовий формат оптимізовано під
  читабельність для людини, і він може переформатовуватися між релізами
  (типографіка, кольори, стиль вказівників на фрагменти коду). Формат
  JSON *зафіксовано схемою* — поля версіонуються або працюють у режимі
  лише доповнення й не можуть видалятися або перейменовуватися без
  підняття версії схеми.

Два формати навмисно розділено *за їхніми гарантіями стабільності*.
Подання розробника розвивається вільно; подання аудитора змінюється
виключно через явне версіонування схеми.

## 7.5. Межа CVE-зони {#7-5-the-cve-zone-boundary}

Поверхня для двох аудиторій механізує **передаваний артикульований
контур** кожного артефакту. Кожен артефакт знання має частину, що
витримує перенесення між виконавцями без втрати ідентичності
(**CVE-зона**), та частину, яка виникає лише в роботі індивідуального
майстра й не передається інструкцією (**поза CVE-зоною**); канонічне
розрізнення наведено в розділі
[CVE — CVE-зона проти поза CVE-зоною](./cve/overview.md#cve-zone).

| | CVE-зона | Поза CVE-зоною |
|---|----------|----------------|
| **Субстрат** | `AnalyticDecompositional` (за замовчуванням); плюс артикульований контур `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Неартикульована поверхня цих субстратів — естетичний смак, ідіосинкратичний стиль, унікальні рішення в безпрецедентних ситуаціях |
| **Що перевіряє ATS-V** | Дисципліна повноважень, життєвий цикл, CVE-замикання, оголошена мета (`purpose`), оголошений субстрат (`substrate`), оголошене заякорення (`anchoring`) | Нічого — ці аспекти є легітимними, але за побудовою перебувають поза аудитом ATS-V |
| **Передаваність** | Другий виконавець може відтворити артефакт з оголошеного `Shape` і задокументованої процедури | Відтворення вимагає роботи індивідуальної майстерності; не виводиться лише з самого артефакту |
| **Позиція зрілої практики** | Знає, що саме є передаваним (CVE-зона), а що прив'язане до майстерності (поза CVE-зоною), і не змішує реєстри | — |

Ремісничий ког, чий оголошений життєвий цикл — `[T]` Теорема, мусить
мати повністю замкнену CVE-зону (протокол, вимірювані маркери, поверхню
сертифікації). Аспекти, що лежать поза CVE-зоною (унікальне відчуття
часу майстром, неповторне естетичне калібрування), є **легітимними**,
проте не підлягають аудиту ATS-V. Поверхня для двох аудиторій відображає
лише CVE-зону — подання аудитора не є неповноцінним, коли опускає
неартикульовану майстерність; воно є коректно обмеженим.

Змішування двох реєстрів — заява про `[T]`, коли ідентичність артефакту
фактично перебуває поза CVE-зоною — спричиняє
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(якщо субстрат опущено) або
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(якщо артефакт негласно має статус `[I]` попри заяву про `[T]`).

## 8. Перехресні посилання {#8-cross-references}

- [Протокол аудиту](./audit-protocol.md) — виконавець гейтів, що
  генерує обидва подання.
- [Контракт запитів ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  машиночитаний контракт `verum arch query --at <FILE> --json`.
- [Огляд антипатернів](./anti-patterns/overview.md) — каталог із 46
  патернів, чиї діагностики формуються в обох поданнях.
- [Самозастосування](./self-application.md) — самоатестація ATS-V, яка
  також формується у двох поданнях.
- [Огляд CVE — розкриття когнітивного субстрату](./cve/overview.md#substrate-disclosure)
  — примітив специфікації, який окреслює межу CVE-зони.
