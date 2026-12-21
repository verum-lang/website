---
sidebar_position: 12
title: "Архітектурні спряження"
description: "Чотири канонічні спряження, які аналізатор розпізнає в архітектурних рефакторингах: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/uk/docs/architecture-types/adjunctions"
locale: "uk"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Архітектурні спряження {#architectural-adjunctions}

**Спряження** (adjunction) в архітектурному сенсі — це пара функторів
рефакторингу `(F, G)` з `F: Old → New` ⊣ `G: New → Old` — пряме
перетворення в парі зі своїм оберненим аналогом і явним свідком того,
які твердження зберігаються та набуваються. Аналізатор спряжень ATS-V
розпізнає чотири канонічні пари за формами модуля «до» і «після» (а також
користувацькі оголошені спряження) та перевіряє заяви про збереження і
приріст щодо обох форм.

Аналізатор реалізовано на боці ядра у
`crates/verum_kernel/src/arch_adjunction.rs` із дзеркалом даних на боці
Verum у `core/architecture/adjunction.vr`, а запускається він перевіркою
аудиту `verum audit --adjunctions`.

## 1. Чотири канонічні спряження {#1-the-four-canonical-adjunctions}

| Лівий спряжений (`Forward`) | Правий спряжений (`Backward`) | Розпізнавач дельти форми (у напрямку `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` за незмінних `foundation` і `stratum` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Коли `direction` має значення `RefactoringDirection.Backward`, класифікатор
міняє місцями `(before_shape, after_shape)` перед запуском розпізнавачів,
щоб обидві гілки спряженої пари відображалися на той самий варіант
`CanonicalAdjunction`. Розпізнавачі перевіряються в порядку пріоритету:
`StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`,
`SpecialiseGeneralise` і насамкінець `CustomAdjunction(name)`, якщо
жодна з чотирьох канонічних дельт не збігається.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Покриття збереження та приросту {#2-preservation-and-gain-coverage}

Кожен `Refactoring` поєднує значення `ModuleShape` «до» і «після» зі
свідком `AdjunctionWitness` (із `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Для кожного рефакторингу `analyze_refactoring` виконує чотири перевірки:

1. **Класифікація** — аналізує дельту форми «до»/«після», щоб обрати
   `CanonicalAdjunction` (або користувацький тег).
2. **Перевірка спряженої пари** — перевіряє структурну дзеркальну рівність
   `(forward_name, backward_name)` за допомогою `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Невдача дає `AdjunctionVerdict.BrokenAdjointPair`.
3. **Покриття збереження (`PreservedCoverage`)** — перевіряє кожне
   `ArchProposition` у `witness.preserved` відносно `before_shape` та
   `after_shape`:
   - `FoundationStable` вимагає `before.foundation == after.foundation`.
   - `PublicApiUnchanged` вимагає `before.exposes == after.exposes`.
   - `HasCapability` і користувацькі твердження вимагають, щоб твердження
     виконувалося в обох формах (`held_before && held_after`).
   Якщо будь-яке заявлене збережене твердження не виконується, вердикт —
   `AdjunctionVerdict.PreservationFailure`.
4. **Покриття приросту (`GainedCoverage`)** — перевіряє кожне `ArchProposition`
   у `witness.gained`, вимагаючи `!held_before && held_after`. Якщо будь-який
   заявлений приріст уже був істинним раніше або не виконується після,
   вердикт — `AdjunctionVerdict.GainClaimFailure`.

Коли всі перевірки пройдено, вердикт — `AdjunctionVerdict.Accepted` із
порожнім списком `diagnostics`.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Спряження Inline / Extract відстежує зменшення степеня композиції:

- **Inline** (`Forward`) — поглинає допоміжні коги у викликач так, що
  `after.composes_with` зменшується (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — виносить логіку в допоміжні коги так, що
  `composes_with` знову зростає до списку виокремлених партнерів.

**Типовий свідок**: `forward_name: "inline"`, `backward_name: "extract"`,
із `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Робочий приклад**:

```verum
// ДО — викликач компонується з my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// ПІСЛЯ — допоміжний модуль вбудовано в my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Оскільки `composes_with` зменшився з одного партнера до нуля, тоді як
`foundation` та `exposes` залишилися незмінними, аналізатор класифікує
крок як `InlineExtract` (`inline_extract`) і повертає `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Спряження Specialise / Generalise відстежує звуження інтерфейсу за
стабільних фундаменту й страти:

- **Specialise** (`Forward`) — зберігає або звужує `exposes`
  (`after.exposes.len() <= before.exposes.len()`), тоді як `foundation` і
  `stratum` залишаються незмінними (а кількість елементів `preserves` /
  `composes_with` не запускає розпізнавач вищого пріоритету).
- **Generalise** (`Backward`) — розширює `exposes` назад до загальнішої
  поверхні повноважень за тих самих `foundation` і `stratum`.

Оскільки `SpecialiseGeneralise` іде після `StrengthenWeaken`,
`DecomposeCompose` та `InlineExtract` у пріоритеті класифікатора, крок,
який також змінює `preserves` або `composes_with`, класифікується за
конкретнішою структурною дельтою.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Спряження Decompose / Compose відстежує розбиття та об'єднання модулів:

- **Decompose** (`Forward`) — розбиває ког на підкоги так, що
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — об'єднує підкоги назад разом, обертаючи
  збільшення степеня композиції.

Під час виконання гілки `Backward` (Compose) класифікатор міняє місцями
`(before_shape, after_shape)` перед перевіркою дельти форми, тому як
розбиття, так і його обернене об'єднання класифікуються як
`DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Спряження Strengthen / Weaken відстежує оголошені інваріанти меж у
`ModuleShape.preserves`:

- **Strengthen** (`Forward`) — додає один або кілька записів
  `BoundaryInvariant` до `preserves` (`after.preserves.len() > before.preserves.len()`,
  наприклад, додавання `BoundaryInvariant.AllOrNothing` або
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — прибирає оголошені інваріанти з `preserves`.

`StrengthenWeaken` має найвищий пріоритет у `classify_refactoring`.
Як і інші три канонічні пари, воно оцінюється через той самий
чотириваріантний `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): послаблення форми із заявою
незбереженого твердження у `witness.preserved` дає `PreservationFailure`.

## 7. Вивід аудиторської перевірки {#7-the-audit-gate-output}

Команда `verum audit --adjunctions` запускає верифікаційну батарею із шести
записів, що охоплює кожен із чотирьох канонічних розпізнавачів
(`inline_extract`, `specialise_generalise`, `decompose_compose`,
`strengthen_weaken`), негативний контроль (`preservation_failure_pin`, де
`foundation` дрейфує з `ZfcTwoInacc` до `Hott` за `FoundationStable` і
МУСИТЬ видати `preservation_failure`) та двокроковий маркер композиції
ланцюжка (`chain_composition`). Вона записує
`target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Команда завершується успішно (`load_bearing: true`) тоді й лише тоді, коли
кожен маркер у батареї відповідає очікуваній канонічній класифікації або
вердикту, включно з негативним контролем `preservation_failure_pin`. Якщо
будь-який маркер провалюється, команда завершується з ненульовим кодом виходу.

## 8. Ланцюжки спряжень {#8-adjunction-chains}

Спряження компонуються послідовно: якщо `F ⊣ G` і `F' ⊣ G'`, то
`(F ∘ F') ⊣ (G' ∘ G)`. Багатокрокова послідовність представлена типом
`RefactoringChain` і аналізується функцією `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` дорівнює `true` тоді й лише тоді, коли `step_analyses`
**непорожній** і вердикт кожного кроку є `AdjunctionVerdict.Accepted`.
Порожні ланцюжки відхиляються (`empty_chain_rejected_pin`), щоб відсутність
кроків не могла пройти як коректний ланцюжок.

## 9. Чому це важливо {#9-why-this-matters}

Оформлення рефакторингів як явних типізованих перетворень перетворює
архітектурні зміни на перевірювані артефакти:

1. **Заяви про збереження перевіряються на формах.** Рефакторинг, який
   заявляє `FoundationStable` або `PublicApiUnchanged`, водночас допускаючи
   дрейф поля `foundation` чи поверхні `exposes` модуля, зазнає невдачі з
   вердиктом `PreservationFailure`.
2. **Заяви про приріст не можуть бути вакуозними.** Рефакторинг, який
   заявляє набуття повноваження (`HasCapability`), проходить перевірку лише
   тоді, коли повноваження було відсутнім до і присутнім після; інакше він
   зазнає невдачі з `GainClaimFailure`.
3. **Односторонні зміни позначаються.** Рефакторинги, оголошені без
   відповідної спряженої пари, виявляються як
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Перехресні посилання {#10-cross-references}

- [Контрфактичні міркування](./counterfactual.md) — неруйнівне оцінювання
  архітектурних тверджень на альтернативних формах.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` та
  модально-часові примітиви, спільні з аналізатором спряжень.
- [Протокол аудиту](./audit-protocol.md) — виконавець перевірки
  `--adjunctions`.
- [Огляд антипатернів](./anti-patterns/overview.md) — каталог із 46
  патернів, включно з `AP-029 MissedAdjoint`.
