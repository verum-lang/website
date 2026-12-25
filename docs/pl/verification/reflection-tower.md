---
sidebar_position: 9
title: "Wieża refleksji — diagnostyka strukturalna"
description: "Inspekcja zadeklarowanych śladów uniwersów i skończonych próbek refleksji bez mylenia ich ze sprawdzonymi dowodami matematycznymi."
slug: "/pl/docs/verification/reflection-tower"
locale: "pl"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Wieża refleksji {#reflection-tower}

`verum audit --reflection-tower` bada zadeklarowane ślady reguł oraz skończone
próbki refleksji. Nie odtwarza dowodu spójności, stabilizacji
metaklasyfikacji, ograniczenia kardynalnego ani pustej warstwy absolutnej. Jego
status dowodu to `structural_only`, nawet gdy zachodzi każdy zaobserwowany
warunek strukturalny.

To rozróżnienie decyduje o tym, jak korzystać z raportu. Może on ujawnić
rozbieżności w metadanych i próbkowanych obliczeniach. Nie może ustanowić
twierdzenia uniwersalnego ze skończonego zbioru indeksów, zamienić cytatu w
dowód ani obejść twierdzeń Gödla o niezupełności.

## Co opisują etapy {#what-the-stages-describe}

Raport zachowuje cztery nazwane etapy z modelu refleksji:

| Konstruktor | Badane dane | Czego nie ustanawia |
|---|---|---|
| `Base` | Zadeklarowane aksjomaty dla poszczególnych reguł oraz ślad nieosiągalnej liczby kardynalnej. | Tego, że reguła jest wyprowadzalna z tych założeń. |
| `StableUnderUniverseAscent` | Próbkowane flagi świadków dla wybranych indeksów uniwersów. | Stabilizacji dla każdego indeksu ani równoważności leżących u podstaw teorii. |
| `BoundedByOneInaccessible` | Porównanie zadeklarowanych indeksów kardynalnych ze skonfigurowanym limitem. | Twierdzenia o względnej spójności dla całej wieży refleksyjnej. |
| `AbsoluteBoundaryEmpty` | Zapisany warunek brzegowy modelu oraz cytowanie. | Nieistnienia obiektu matematycznego spełniającego stwierdzenie źródłowe. |

Nazwy takie jak `ConstructiveMetaStabilisationWitness` i starsze pola
zawierające `discharge` należą do API modelu. Ich wartości logiczne są
obserwacjami, a nie mieszkaniami zdań nazwanych przez model. Towarzyszy im
jawnie autorytatywny status dowodu.

## Uruchomienie diagnostyki {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Polecenie zapisuje plik `target/audit-reports/reflection-tower.json`. Kończy się
niezerowym kodem wyjścia, ponieważ raport zawiera niezweryfikowane zobowiązania
dowodowe. Pozytywna obserwacja strukturalna nie sprawia, że ta bramka dowodowa
zostaje zaliczona.

Raport używa `schema_version: 4` i rozdziela następujące pola:

| Pole | Znaczenie |
|---|---|
| `proof_status` | `structural_only`: żaden dowód matematyczny nie został odtworzony przez ten audyt. |
| `load_bearing` | `false`: diagnostyka strukturalna nie rozstrzyga wymienionych zobowiązań. |
| `structurally_consistent` | Czy badane warunki strukturalne są ze sobą zgodne. |
| `structurally_positive_stage_count` | Liczba etapów z pozytywną diagnostyką. |
| `structurally_positive_sample_count` | Liczba próbkowanych indeksów z pozytywną diagnostyką. |
| `discharged_stage_count` | Zero; nie jest aliasem dla liczby pozytywnych etapów. |
| `constructive_discharged_count` | Zero; nie jest aliasem dla liczby pozytywnych próbek. |
| `base_footprint.declared_footprint_within_ceiling` | Czy zadeklarowany ślad mieści się w skonfigurowanym limicie. |

Każdy wpis w `stages` zawiera `diagnostic_holds`,
`proof_status: "structural_only"` oraz `discharges: false`. Wpisy w starszej
tablicy `constructive_discharges_at_sampled_indices` mają to samo rozdzielenie.
Odniesienia bibliograficzne i ścieżki źródłowe wskazują zamierzoną matematykę;
nie certyfikują jej tłumaczenia ani dowodu.

## Granica zaufania {#trust-boundary}

`VerificationVerdict::StructuralOnly` uniemożliwia agregacji traktowanie
pozytywnej diagnostyki jako dowodu. Zaakceptowany certyfikat dla jakiegoś
innego stwierdzenia nie może rozstrzygnąć tych pozostałych zobowiązań.

Aby ustanowić jedno z twierdzeń matematycznych, należy dostarczyć jego ścisłe
stwierdzenie formalne, wszystkie założenia oraz term dowodu sprawdzony względem
tego stwierdzenia. Natywna ścieżka dowodowa odtwarza sądy za pomocą narzędzi
sprawdzających podstawienie i normalizację w `verum_proof`. Certyfikacja na
poziomie kodu źródłowego wymaga również wiernej elaboracji wybranej deklaracji
źródłowej. Żadna z tych ścieżek nie wyprowadza zewnętrznego twierdzenia z flag
modelu refleksji.

Implementacja znajduje się w `crates/verum_kernel/src/reflection_tower.rs`;
serializacja CLI i zachowanie kodów wyjścia znajdują się w
`crates/verum_cli/src/commands/audit.rs`.

## Powiązana dokumentacja {#related-documentation}

- [Audyt uczciwości dowodów](./proof-honesty.md): kształt ciał dowodów i inwentarze świadectw.
- [Eksport dowodów](./proof-export.md): odpowiedniość źródeł i granice certyfikatów.
- [Mapa modułów jądra](./kernel-module-map.md): odrębne powierzchnie weryfikacji i audytu.
- [Protokół audytu](../architecture-types/audit-protocol.md): interpretacja raportów poszczególnych bramek.
