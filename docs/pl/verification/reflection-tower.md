---
sidebar_position: 9
title: "Wieża refleksji — diagnostyka strukturalna"
description: "Inspekcja zadeklarowanych śladów uniwersów i skończonych próbek refleksji za pomocą verum audit --reflection-tower bez mylenia ich ze sprawdzonymi dowodami matematycznymi."
slug: "/pl/docs/verification/reflection-tower"
locale: "pl"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Wieża refleksji {#reflection-tower}

`verum audit --reflection-tower` bada zadeklarowane ślady reguł jądra, cztery
nazwane deskryptory etapów refleksji oraz skończone próbki skalarne po
indeksach uniwersów. **Nie** odtwarza dowodu spójności, stabilizacji
metaklasyfikacji, ograniczenia kardynalnego ani pustej warstwy absolutnej.
Jego `proof_status` ma zawsze wartość `structural_only`, a `load_bearing` ma
zawsze wartość `false`, nawet wtedy, gdy zachodzi każda zaobserwowana
diagnostyka strukturalna.

:::caution{title="Jako bramka dowodowa zawsze kończy się kodem niezerowym"}
Ponieważ ten audyt nie odtwarza żadnego twierdzenia matematycznego, `verum audit
--reflection-tower` kończy działanie z kodem wyjścia `1` po zapisaniu pliku
`target/audit-reports/reflection-tower.json`. Pozytywna diagnostyka strukturalna
nie może przekształcić raportu `structural_only` w zaliczoną bramkę dowodową.
:::

To rozróżnienie decyduje o tym, jak korzystać z raportu. Ujawnia on rozjazd
metadanych, naruszenia pułapu śladu oraz regresje w próbkowanych obliczeniach
skalarnych. Nie może ustanowić twierdzenia uniwersalnego ze skończonego zbioru
indeksów, zamienić cytatu bibliograficznego w dowód ani obejść twierdzeń
Gödla o niezupełności.

## Szybki start {#quick-start}

Zamodeluj ograniczone przejście stabilności punktu stałego śledzone na kolejnych etapach wieży refleksji:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Wywołanie polecenia {#command-invocation}

```bash
# Czytelna dla człowieka tabela diagnostyczna (zapisuje także raport JSON)
verum audit --reflection-tower

# Czytelny dla maszyn JSON schematu v4 na stdout (zapisuje także raport JSON)
verum audit --reflection-tower --format json
```

Oba tryby zapisują pełny ładunek JSON w wersji `schema_version: 4` do pliku
`target/audit-reports/reflection-tower.json` względem katalogu manifestu
projektu, wypisują sformatowany raport na standardowe wyjście, a następnie
kończą działanie niezerowym kodem wyjścia z komunikatem diagnostycznym
wskazującym ścieżkę tego raportu.

## Co opisują cztery etapy {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` zachowuje cztery nazwane
deskryptory etapów w porządku kanonicznym, z których każdy jest powiązany z
historycznym znacznikiem `MsfsCitation` oraz ścieżką w korpusie:

| Konstruktor | Nazwa etapu | Znacznik etapu | Znacznik cytowania | Badane dane strukturalne | Czego nie ustanawia |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Zadeklarowane aksjomaty ZFC dla poszczególnych reguł oraz ślad liczb nieosiągalnych (`kernel_meta_soundness_holds()`). | Tego, że reguły jądra są wyprowadzalne lub semantycznie poprawne z tych założeń. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Ponownie wykorzystuje flagę śladu bazowego wraz z próbkowanymi deskryptorami indeksów (`k ∈ {0, 1, 2, 3, 7, 42}`) i skończonym obchodem stabilności (`k ∈ 0..=10`). | Stabilizacji dla każdego indeksu uniwersum ani równoważności kategorialnej leżących u podstaw teorii. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Porównuje `max_inaccessible_required()` w 7-regułowym rejestrze ze skonfigurowanym limitem (`<= 3`). | Twierdzenia o względnej spójności dla całej wieży refleksyjnej. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Zapisuje stałą flagę brzegową modelu (`true`) oraz historyczną ścieżkę cytowania. | Nieistnienia obiektu matematycznego spełniającego stwierdzenie źródłowe. |

Historyczne nazwy API, takie jak `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` oraz pola zawierające `discharge`, są zachowane dla
zgodności z konsumentami. Ich wartości logiczne są obserwacjami skalarnymi,
a nie mieszkańcami zdań nazwanych przez model. W każdym wpisie etapu oraz
próbki towarzyszą im jawnie autorytatywne pola `proof_status: "structural_only"`
oraz `discharges: false`.

## Próbkowane indeksy i skończony obchód stabilności {#sampled-indices-and-finite-stability-walk}

Gdy `build_tower_report()` konstruuje `ReflectionTowerReport`, wylicza
`discharge_at_universe_index(k)` dla sześciu powtarzalnych indeksów uniwersów:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Dla każdego próbkowanego indeksu `k`:

1. `synthesize_witness(k)` buduje `ConstructiveMetaStabilisationWitness` z
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` oraz
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` wylicza dwie diagnostyki skalarne:
   `kernel_truncate_to_level(k, 0)` oraz
   `kernel_straightening_equivalence(k)`.
3. Dla `k = 0` wartość `diagnostic_holds` równa się `base_discharges()`. Dla
   `k >= 1` wartość `diagnostic_holds` wymaga spełnienia flag świadka oraz
   obu rozstrzygnięć funkcji wewnętrznych.

Równolegle `walk_stability_up_to(10)` porównuje indeksy `k = 1..=10` z
deskryptorem `k = 1`, aby sprawdzić, czy flagi skalarne pozostają niezmiennicze
w tym skończonym przedziale.

## Osadzony podblok `base_footprint` {#embedded-basefootprint-sub-block}

Raport JSON osadza zadeklarowany 7-regułowy ślad `KernelRuleId` z
`verum_kernel::zfc_self_recognition` pod kluczem `base_footprint`:

| Reguła (`KernelRuleId`) | Zadeklarowane aksjomaty ZFC | Zadeklarowane liczby nieosiągalne |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

We wszystkich siedmiu regułach suma pokrywa sześć z dziewięciu aksjomatów ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
oraz dwa poziomy nieosiągalne (`κ_1`, `κ_2`), co daje
`max_inaccessible_required: 2` (w ramach limitu `3`).

## Przykładowe wyjście tekstowe {#sample-plain-text-output}

Uruchomienie `verum audit --reflection-tower` wypisuje tabelę etapów,
próbkowane obserwacje liczbowe, podsumowanie oraz ścieżkę raportu:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Zwróć uwagę na celowe rozdzielenie w wierszu podsumowania: wszystkie cztery
etapy i sześć próbek zgłaszają `✓ yes` dla swoich diagnostyk strukturalnych,
podczas gdy `Stages discharged: 0/4` i `Constructive discharges held: 0/6`
potwierdzają zero odtworzonych dowodów.

## Schemat JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` zapisuje następujący schemat
zarówno na stdout, jak i do `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Dokumentacja pól schematu {#schema-field-reference}

| Pole | Wartość / Typ | Znaczenie |
|---|---|---|
| `schema_version` | `4` | Bieżąca wersja schematu raportu. |
| `discipline` | `"reflection_structure_inspection"` | Identyfikuje dyscyplinę audytu. |
| `proof_status` | `"structural_only"` | Żaden dowód matematyczny nie został odtworzony przez ten audyt. |
| `load_bearing` | `false` | Diagnostyki strukturalne nie zwalniają ze wskazanych zobowiązań dowodowych. |
| `structurally_consistent` | `bool` | `true` wtedy i tylko wtedy, gdy zachodzą wszystkie cztery diagnostyki etapów, wszystkie sześć próbkowanych indeksów oraz `walk_stability_up_to(10)` nie zgłasza rozbieżności. |
| `structurally_positive_stage_count` | `0..=4` | Liczba etapów z `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Liczba próbkowanych indeksów z `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Liczba etapów z domkniętym dowodem; nigdy nie jest aliasem dla `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Liczba próbek z domkniętym dowodem; nigdy nie jest aliasem dla `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Największy zadeklarowany indeks nieosiągalny w `KernelRuleId::full_list()`. |
| `stages[]` | tablica 4 obiektów | Każdy zawiera `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` oraz `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | tablica 6 obiektów | Dla każdego indeksu (`0, 1, 2, 3, 7, 42`): flagi świadka, wartości logiczne funkcji wewnętrznych, `diagnostic_holds`, `proof_status: "structural_only"` oraz `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Czy suma wszystkich 7 zadeklarowanych śladów reguł mieści się w ZFC + 2 liczby nieosiągalne. |
| `base_footprint.rules[]` | tablica 7 obiektów | Dla każdej reguły: lista aksjomatów ZFC, lista liczb nieosiągalnych, cytowanie oraz sprawdzenie pułapu. |

## Praktyczne przykłady interpretacji {#worked-interpretation-examples}

### 1. Rozróżnianie spójności strukturalnej od domknięcia dowodu w CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Potok CI badający `target/audit-reports/reflection-tower.json` powinien
odczytywać kondycję strukturalną i autorytet dowodowy z osobnych pól:

- `structurally_consistent == true` oraz
  `base_footprint.declared_footprint_within_ceiling == true` potwierdzają, że
  zadeklarowany ślad 7 reguł mieści się w `ZFC + 2·κ`, zachodzi porównanie
  pułapu `max_inaccessible_required <= 3`, a sześć próbkowanych indeksów wraz
  z obchodem stabilności `0..=10` pozostaje wewnętrznie spójnych.
- `proof_status == "structural_only"`, `load_bearing == false` oraz
  `discharged_stage_count == 0` potwierdzają, że kod wyjścia `1` jest
  oczekiwany dla bramki dopuszczającej dowody: uruchomienie tego polecenia
  nie udowodniło żadnego twierdzenia o refleksji.

### 2. Diagnozowanie przekroczenia pułapu śladu lub regresji funkcji wewnętrznej {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Jeśli `structurally_consistent` spadnie do `false`, zbadaj raport od góry w dół:

1. Sprawdź `base_footprint.declared_footprint_within_ceiling` oraz każdy wpis
   reguły w `base_footprint.rules[]`. Nowo dodana reguła przekraczająca pułap
   `ZFC + 2·κ` przełącza `REF^0` (`base_discharges()`) oraz `REF^≥1` na
   `diagnostic_holds: false`.
2. Sprawdź `max_inaccessible_required`. Przekroczenie wartości `3` przełącza
   `REF^ω` (`omega_bounded_discharges()`) na `diagnostic_holds: false`.
3. Sprawdź `constructive_discharges_at_sampled_indices[]` pod kątem
   `kernel_truncate_to_level_holds: false` lub
   `kernel_straightening_equivalence_holds: false`, co wskazuje na zmianę w
   `verum_kernel::intrinsic_dispatch`, a nie na naruszenie pułapu śladu.

### 3. Dlaczego dla `k = 0` zachodzi `b_* = false`, gdy `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Dla `k = 0` flagi świadka `b_pi_inf_inf_plus_1_equivalent` oraz
`b_universe_ascent_with_theory_idempotence` mają z definicji wartość `false`,
ponieważ konwencja deskryptora włącza gałąź dla indeksów dodatnich dopiero
od `k >= 1`. Wiersz dla `k = 0` nadal zgłasza `diagnostic_holds: true`, gdy
zachodzi `base_discharges()`.

## Granica zaufania {#trust-boundary}

`VerificationVerdict::StructuralOnly` uniemożliwia agregacji audytów
(takiej jak `verum audit --bundle`) promowanie pozytywnych diagnostyk
strukturalnych do rangi domkniętych dowodów. Zaakceptowany natywny certyfikat
dla innego, niepowiązanego twierdzenia nie może zamknąć tych pozostałych
zobowiązań refleksyjnych.

Aby ustanowić którekolwiek z nazwanych twierdzeń matematycznych, należy
dostarczyć jego dokładne sformułowanie formalne, wszystkie założenia oraz
term dowodowy sprawdzony względem tego sformułowania. Natywna ścieżka
dowodowa odtwarza domknięte orzeczenia za pomocą mechanizmów sprawdzania
podstawień i normalizacji w `verum_proof`. Certyfikacja na poziomie kodu
źródłowego wymaga ponadto wiernej elaboracji wybranej deklaracji źródłowej.
Żadna z tych ścieżek nie wyprowadza zewnętrznego metatwierdzenia z flag
modelu refleksji.

Model diagnostyczny znajduje się w `crates/verum_kernel/src/reflection_tower.rs`
(korzystając z `crates/verum_kernel/src/zfc_self_recognition.rs`); serializacja
CLI, emisja raportu oraz zachowanie kodu wyjścia znajdują się w
`crates/verum_cli/src/commands/audit.rs`.

## Powiązana dokumentacja {#related-documentation}

- [Audyt uczciwości dowodów](./proof-honesty.md): kształt ciał dowodów oraz inwentarze świadectw.
- [Eksport dowodów](./proof-export.md): zgodność ze źródłem oraz granice certyfikatów.
- [Zaufane jądro](./trusted-kernel.md): rejestr śladów 7 reguł Warstwy C oraz predykat metapoprawności.
- [Mapa modułów jądra](./kernel-module-map.md): odrębne powierzchnie weryfikacji i audytu.
- [Protokół audytu](../architecture-types/audit-protocol.md): interpretacja raportów poszczególnych bramek.
