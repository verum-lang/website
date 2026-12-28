---
sidebar_position: 7
title: "CVE — kronika rewizji architektonicznych"
description: "Kronika autoaplikacji z §20.4 — jak specyfikacja architektury CVE ewoluuje pod wpływem krytyki, jak rejestrowane są defekty oraz jak rewizje trafiają na poziom L4 lub L2 zgodnie z zakresem."
slug: "/pl/docs/architecture-types/cve/architectural-revisions"
locale: "pl"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — kronika rewizji architektonicznych {#cve-architectural-revisions-chronicle}

## Autoaplikacja CVE dokumentu {#document-cve-declarations}

Niniejsza strona jest L4-autoaplikatywna z konstrukcji: dokumentuje
procedurę, według której ewoluuje prawo architektoniczne CVE-L4,
a sama procedura działa na tym właśnie dokumencie.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // każdy rekord defektu ma schemat z §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Twierdzenie (własny §1 kroniki dowodzi
domknięcia CVE artefaktu kroniki — zob. §1 poniżej). Deklaracja
`self_reference` jest różna od `Maybe.None`, ponieważ ten dokument
**jest** punktem stałym operatora pod działaniem samego siebie.

Prawo architektoniczne CVE-L4 bez jawnego mechanizmu rewizji
staje się dogmatem w tempie, w jakim ewoluuje jego macierzysty
system wiedzy. Aby zapobiec skostnieniu, architektura CVE
zawiera **jawną procedurę rewizji** na poziomie CVE-L4,
symetryczną względem kroniki audytu na poziomie CVE-L5 (zgodnie z
[siedmioma warstwami](./seven-layers.md)), lecz działającą na samym
prawie architektonicznym.
Defekty są zgłaszane wobec architektury, klasyfikowane według
rodzaju i rozwiązywane na właściwej warstwie:

- **Rewizja L4 (L4-revision)** — modyfikacja samego prawa
  architektonicznego (przepisanie sekcji, dodanie prymitywu
  doprecyzowującego, przeformułowanie osi).
- **Doprecyzowanie L2 (L2-refinement)** — doprecyzowanie warstwy
  metodologicznej stosowania bez naruszania prawa
  architektonicznego (dodanie sprawdzenia antywzorca, rozliczenia
  jądra, dwustronnego testu spójności, doprecyzowanie kryteriów
  dziedzinowych dla danej osi).

Niniejsza strona dokumentuje strukturę kroniki, rekord
`ArchitecturalDefect` po stronie Verum, który ją operacjonalizuje,
autoaplikację przy pierwszej rewizji (siedem defektów
poprzedniej architektury, wszystkie rozwiązane na poziomie L4 —
zob. §4 poniżej) oraz drugą rewizję (operacjonalizację higieny
artykulacji z §16 jako typowanej właściwości deklarowanej,
zamykającą [otwarty niezmiennik 4](#open-invariant-4) — zob. §7
poniżej).

## 1. Kronika jako artefakt domknięty w CVE {#1-the-chronicle-as-a-cve-closed-artefact}

Kronika rewizji architektonicznych sama podlega domknięciu CVE:

- **K (Konstruktywność)** — format rekordu jest w pełni
  wyspecyfikowany (zob. §3 poniżej) i odzwierciedlony w rekordzie
  `ArchitecturalDefect` po stronie Verum.
- **V (Weryfikowalność)** — każda zarejestrowana rewizja jest
  walidowana względem trzech nośnych kryteriów autoaudytu prawa
  architektonicznego:
  1. **Produktywność.** Czy stosowanie zasady daje artefakty
     przechodzące audyt CVE? Jeśli korpusy budowane zgodnie z
     CVE systematycznie dostarczają artefakty o dojrzałości
     `[T]`, zasada wykazuje produktywność. Jeśli systemy
     deklarujące wierność CVE zapełniają się naruszeniami `[I]`,
     zasada nie jest w istocie stosowana albo została źle
     wyspecyfikowana.
  2. **Antykruchość wobec krytyki.** Seria niezależnych audytów i
     prób obalenia, zapisanych w niniejszej kronice, musi
     pozostawiać architekturę albo niezmienioną, albo
     doprecyzowaną bez niszczenia rdzenia nośnego. Jeśli każda
     krytyka niszczy istotną część, zasada jest niestabilna.
  3. **Minimalność stratyfikacji.** Siedem warstw i trzy osie
     muszą zapewniać czyste rozdzielenie artefaktów bez
     przecieków międzywarstwowych. Jeśli defekty systematycznie
     nie dają się zlokalizować na pojedynczej warstwie, zasada
     zawiera nadmiarowe lub brakujące kategorie.
- **E (Wykonywalność)** — procedura rozwiązywania jest
  wykonywalna poprzez dyspozytor metametodologiczny L3: defekty
  sklasyfikowane jako rewizja L4 modyfikują prawo
  architektoniczne; defekty sklasyfikowane jako doprecyzowanie
  L2 modyfikują warstwę metodologiczną bez naruszania L4. Zestaw
  [`AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  (`core.architecture.anti_patterns.AntiPatternCode`) oraz
  rekord [`ArchitecturalDefect`](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) po stronie
  Verum czynią procedurę podatną na przetwarzanie maszynowe.

To domyka rekursję prawa architektonicznego: jego ewolucją rządzi
ono samo, bez odwoływania się do zewnętrznego autorytetu.

Weryfikacja prawa architektonicznego należy do innego poziomu niż
weryfikacja twierdzeń poziomu obiektowego. Twierdzenia poziomu
obiektowego (twierdzenia, programy, akty prawne) podlegają
pełnemu domknięciu CVE⁺. Prawa architektoniczne — prawa,
**względem których** mierzone jest domknięcie innych artefaktów —
podlegają **weryfikacji operacyjnej**, a nie weryfikacji
formalnej: powyższym kryteriom 1–3. Nie jest to wyjątek ani
luka; jest to poprawna **autolokalizacja** architektury na jej
własnej warstwie (L4). Wewnątrz L4 obowiązują inne kryteria
dojrzałości: produktywność operacyjna, niezmienniczość
narzędziowa, zdolność do generowania dojrzałych systemów.
Architektura CVE spełnia te kryteria.

Taka weryfikacja operacyjna jest typowa dla praw
architektonicznych (na przykład norma ISO/IEC/IEEE 15288 jest
weryfikowana poprzez praktykę przemysłową, a nie twierdzenie).
Przyszła formalizacja CVE jako twierdzenia L0 w dostatecznie
bogatej metakategorii jest możliwa (twierdzenie teorii kategorii
o morfizmach między kategoriami artefaktów wiedzy). Taka
formalizacja podniosłaby CVE z L4 do L0 w bogatszym systemie, nie
znosząc jej roli na poziomie L4 w systemie pierwotnym. Jest to
typowy wzorzec: metatwierdzenia jednego systemu stają się
obiektami w systemie bogatszym.

## 2. Klasyfikacja rodzajów defektów {#defect-kinds}

Każdy zarejestrowany defekt ma jeden z czterech kanonicznych
rodzajów (`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Rodzaj | Wariant | Semantyka |
|---|---|---|
| **Fałszywe odrzucenie** | `DefectKind.FalseRejection` | Zasada systematycznie odrzuca artefakty, które praktyka wykazała jako dojrzałe i trwałe. Dowód, że predykaty zasady są zbyt restrykcyjne. |
| **Fałszywa akceptacja** | `DefectKind.FalseAcceptance` | Zasada systematycznie dopuszcza do statusu dojrzałości artefakty, które następnie okazały się niestabilne. Dowód, że predykaty zasady są zbyt mało restrykcyjne. |
| **Przeciek międzywarstwowy** | `DefectKind.InterLayerLeak` | Defekt niedający się zlokalizować na pojedynczej warstwie siedmiowarstwowej stratyfikacji — dowód, że obecna stratyfikacja jest zbyt zgrubna, zbyt drobna lub błędnie podzielona. |
| **Inny** | `DefectKind.OtherDefect(reason)` | Defekty spoza trzech kanonicznych rodzajów; zawiera opis w formie swobodnego tekstu na potrzeby klasyfikacji wstępnej. |

Rodzaj determinuje ścieżkę rozwiązania. Defekty fałszywego
odrzucenia i fałszywej akceptacji zazwyczaj rozwiązuje się na
poziomie L4 (predykat jest błędny); defekty przecieku
międzywarstwowego zazwyczaj rozwiązuje się na poziomie L2
(odczyt granic warstw przez warstwę metodologiczną jest błędny),
lecz mogą zostać eskalowane do L4, jeśli sama stratyfikacja
wymaga rewizji.

## 3. Rekord `ArchitecturalDefect` {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // krótki identyfikator
    arch_version: Text,          // wersja architektury, której dotyczy zgłoszenie
    submitted_on: Text,          // data bezwzględna (format ISO)
    submitter: Text,             // identyfikator zgłaszającego
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // wskazanie konkretnego artefaktu
                                 // demonstrującego defekt
    application_context: Text,   // dziedzina i zadanie, w którym
                                 // defekt się ujawnił
    observed_result: Text,       // co się wydarzyło
    expected_result: Text,       // co byłoby poprawne
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Odpowiednikiem po stronie Rusta jest
`verum_kernel::arch::ArchitecturalDefect`, przypięty przez
`pin_architectural_defect_format` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. Pierwszy wpis w kronice — autoaplikacja {#first-entry}

Własna procedura rewizji architektury została po raz pierwszy
zastosowana do samej architektury. Zarejestrowano siedem defektów
wobec poprzedniej rewizji (v0.3) i rozwiązano je w ramach
niniejszej kroniki, tworząc wersję v0.4. Pierwszy defekt
przedstawiono w pełnej formie rekordu, aby zilustrować tę
dyscyplinę; pozostałych sześć podano w formie skróconej (pełne
pola rekordu zgodnie z §3 powyżej można w każdym przypadku
odtworzyć na podstawie skróconego opisu).

### Defekt 1 — Rozmycie semantyczne na osi E {#defect-1-semantic-blur-on-the-e-axis}

**Rekord (CVE-L4).**

| Pole | Wartość |
|---|---|
| **Krótka nazwa** | Rozmycie semantyczne na osi E |
| **Wersja architektury** | v0.3 |
| **Rodzaj** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Artefakt-świadek** | §2.3 poprzedniej rewizji; samo sformułowanie „reprezentacja działająca” bez rozróżnienia znaczeń |
| **Kontekst zastosowania** | Audyt CVE programów z historią wykonań, lecz bez bieżącej gotowości strukturalnej do ponownego wdrożenia |
| **Zaobserwowany wynik** | Artefakt uzyskiwał status „E-domknięty” na mocy przeszłego wykonania, mimo że w obecnej postaci nie nadawał się do wdrożenia — formalna oś E nie odzwierciedlała faktycznego stanu operacyjnego |
| **Oczekiwany wynik** | Oś E wymaga **gotowości strukturalnej do wdrożenia**, odróżnionej od faktu bieżącego wykonania oraz od kroniki przeszłego użycia |
| **Proponowane rozwiązanie** | `Resolution.L4Revision` — wprowadzenie jawnego rozróżnienia trzech znaczeń, ustalenie `StructuralReadiness` jako kanonicznego odczytu osi E |
| **Wdrożone rozwiązanie** | Nowa sekcja rozróżniająca `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; propagacja do sformułowania zasady, reguły rozstrzygającej, formatu rekordu audytu oraz głównego wyniku; nowy typ `ExecutabilitySense` po obu stronach; test poprawności `executability_sense_canonical_unique` wymusza jedyny odczyt kanoniczny; gwarantuje, że trzy znaczenia nie mogą zostać po cichu pomylone podczas audytu |

**Operacjonalizacja (CVE-L0).**

- typ wyliczeniowy [`ExecutabilitySense`](./three-axes.md#three-senses) z
  trzema wariantami w `core/architecture/types.vr`;
- test poprawności `executability_sense_canonical_unique` w
  `core/architecture/types.vr`;
- pole `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` w
  `core/architecture/types.vr`;
- format rekordu audytu jawnie przenosi `e_sense`.

### Defekt 2 — Brak kryterium zakończenia audytu {#defect-2-audit-termination-missing}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — brakujący element operacyjny.

**Świadek.** Reguła rozstrzygająca z §3.3 poprzedniej rewizji
ustalała działania wobec wadliwego artefaktu (uzupełnienie,
obniżenie rangi, usunięcie), lecz nie zawierała kryterium
zamknięcia samej procedury audytu.

**Zaobserwowane.** Audyt CVE dryfował w stronę niekończącego się
polerowania bez punktu zatrzymania — antywzorzec *bezgranicznego
audytu*.

**Rozwiązanie.** `Resolution.L4Revision` — wprowadzenie jawnego
[kryterium zakończenia audytu poprzez zadeklarowany cel](./overview.md#purpose-disclosure):
audyt zamyka się, gdy konfiguracja artefaktu spełnia progi
zadeklarowane w jego `Purpose`. Format rekordu audytu zyskał pola
`Purpose` oraz `audit_complete?`; reguła rozstrzygająca precyzuje,
że żadne z trzech działań nie ma zastosowania, gdy cel jest
spełniony ([czwarte rozstrzygnięcie](./seven-configurations.md#deciding-rule):
zachowanie bez zmian).

**Operacjonalizacja (CVE-L0).**

- nowe typy `Purpose`, `CveThresholdK`, `CveThresholdV` oraz
  `CveThresholdE` w `core/architecture/types.vr` i
  `crates/verum_kernel/src/arch.rs`;
- pole `ShapeDeclarations.purpose: Maybe<Purpose>` w
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  zgłasza błąd o poziomie `Error` dla każdego cogu ze `strict: true`
  bez zadeklarowanego `Purpose` — predykat `check_boundless_audit` w
  `crates/verum_kernel/src/arch_anti_pattern.rs` (obecnie sprawdza
  `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` są parsowane i
  przechowywane w `ShapeDeclarations` dla dalszych konsumentów audytu).

### Defekt 3 — Niejawny uniwersalizm poznawczo-metodologiczny {#defect-3-implicit-cognitive-methodological-universalism}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.FalseRejection` — zasada systematycznie
odrzucała dojrzałe artefakty w strefach wykraczających poza
analityczną artykułowalność (żywe doświadczenie mistrza,
idiosynkratyczny styl, praktyki holistyczno-relacyjne).

**Świadek.** §1 poprzedniej rewizji nie deklarował własnego
substratu; przedstawiał się jako uniwersalno-neutralny aparat bez
ograniczonej strefy.

**Zaobserwowane.** Artefakty w strefach mistrzostwa
niepodlegającego artykulacji były formalnie klasyfikowane jako
naruszenia `[I]`, mimo że są dojrzałe w swoim własnym substracie
(inny tryb oceny dojrzałości niż analityczno-dekompozycyjny tryb
CVE).

**Rozwiązanie.** `Resolution.L4Revision` — jawne zadeklarowanie
[substratu analityczno-dekompozycyjnego](./overview.md#substrate-disclosure);
potwierdzenie równoprawności alternatywnych substratów;
ograniczenie strefy CVE do *artykułowalnego konturu* każdego
artefaktu; uczynienie granicy [strefa CVE vs poza strefą CVE](./overview.md#cve-zone)
jawną.

**Operacjonalizacja (CVE-L0).**

- nowy typ `CognitiveSubstrate` z czterema wariantami
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) w
  `core/architecture/types.vr` i
  `crates/verum_kernel/src/arch.rs`;
- pole `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` w
  `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  zgłasza błąd o poziomie `Error` dla cogu `[T]` w trybie ścisłym
  bez zadeklarowanego substratu — predykat `check_implicit_substrate`
  w `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defekt 4 — Nadmierna ekstrapolacja Curry'ego-Howarda-Lawvere'a {#defect-4-curry-howard-lawvere-over-extrapolation}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Świadek.** §4 poprzedniej rewizji nosił tytuł „Podstawa formalna”
(nie „zakotwiczenie”); sugerował, że CHL jest uniwersalnym
zakotwiczeniem CVE, a nie najbardziej rozwiniętym spośród kilku
równoległych zakotwiczeń.

**Zaobserwowane.** Dziedziny bez formalizacji CHL (teoria
sterowania, protokoły rozproszone, projektowanie instytucjonalne)
po cichu dziedziczyły semantykę CHL, której nie spełniały; ich
własne zakotwiczenia dziedzinowe pozostawały nierozpoznane.

**Rozwiązanie.** `Resolution.L4Revision` — zmiana tytułu §4 na
„Zakotwiczenie formalne”; dodanie §4.5 z równoległymi
zakotwiczeniami dziedzinowymi (teoria automatów, teoria sterowania,
protokoły rozproszone, systemy funkcjonalne, projektowanie
instytucjonalne); rozróżnienie *CVE metodologicznego* (przed
zakotwiczeniem formalnym) od *CVE zakotwiczonego formalnie* (po).

**Operacjonalizacja (CVE-L0).**

- nowy typ `FormalAnchoring` z siedmioma wariantami w
  `core/architecture/types.vr` i
  `crates/verum_kernel/src/arch.rs`;
- pole `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` w
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  uruchamia się dla każdego cogu `[T]` w ramach fundamentu
  niebędącego CHL (`CustomFoundation`) bez zadeklarowanego
  zakotwiczenia (`Error` w trybie ścisłym, `Warning` w pozostałych
  przypadkach) — predykat `check_anchoring_overextension` w
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defekt 5 — Kulturowo partykularna linia rozwojowa {#defect-5-culturally-particular-lineage}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.FalseRejection` — niecytowanie dojrzałych
równoległych tradycji ścisłej pracy nad wiedzą.

**Świadek.** §19 poprzedniej rewizji wymieniał pięć zachodnich
linii fundamentalnych bez deklarowania ich lokalizacji
kulturowej.

**Zaobserwowane.** Równoległe tradycje (klasyczna indyjska njaja,
średniowieczny islamski kalam / usul al-fikh, chińska kodyfikacja
prawa, buddyjska analiza pojęciowa w nurcie madhjamaki /
Dignagi–Dharmakirtiego, hellenistyczna sylogistyka) były po cichu
pomijane w linii rozwojowej, jak gdyby nie istniały lub miały
niższą rangę.

**Rozwiązanie.** `Resolution.L4Revision` — ujęcie wyboru jako
stwierdzenia *bieżącej gotowości formalnej* (zachodniej linii
matematyczno-inżynierskiej, w której wykrystalizowało się CHL), a nie
preferencji; zarejestrowanie
[tradycji równoległych](./overview.md#lineage-boundary) jako
otwartego kierunku badań; **brak** roszczenia o wyjątkowości
Zachodu; otwartość na równoległe zakotwiczenia w miarę dojrzewania
ich formalizacji.

**Operacjonalizacja (CVE-L0).**

- [sekcja granicy linii rozwojowej](./overview.md#lineage-boundary)
  dokumentuje ten wybór oraz kierunki otwarte;
- wariant `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, odzwierciedlony przez
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)
  obsługuje rejestrowane przez użytkownika zakotwiczenia z
  dowolnej tradycji.

### Defekt 6 — Dogmatyzm stratyfikacji {#defect-6-stratification-dogma}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Świadek.** §6 poprzedniej rewizji nazywał siedem warstw
„zbiorem minimalnym”, sugerując, że jest to jedyna poprawna
stratyfikacja.

**Zaobserwowane.** Grubsze lub drobniejsze stratyfikacje były
odrzucane bez zbadania; zmiana liczby warstw nie była uznawana
za dopuszczalną.

**Rozwiązanie.** `Resolution.L4Revision` — przeformułowanie siedmiu
warstw jako **zbioru roboczego** z jawną możliwością rewizji
poprzez niniejszą kronikę, gdy systematyczne obserwacje wykażą
przecieki międzywarstwowe lub duplikację narzędzi. Jawne
podkreślenie, że wybór ten ma charakter operacyjny, a nie
dogmatyczny.

**Operacjonalizacja (CVE-L0).**

- [wprowadzenie do siedmiu warstw](./seven-layers.md) ujmuje
  stratyfikację jako zbiór roboczy;
- kronika jest kanonicznym mechanizmem rewizji liczby warstw,
  gdy jest to uzasadnione.

### Defekt 7 — Predykcyjne nadinwestowanie w specyfikację przyszłych praktyk {#defect-7-predictive-over-investment-in-future-practices-specification}

**Rekord (CVE-L4).**

**Rodzaj.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Świadek.** §21 poprzedniej rewizji używał trybu oznajmującego
(„AGI X będzie wymagać domknięcia CVE Y”), co wiązało ważność CVE
z realizacją konkretnych scenariuszy.

**Zaobserwowane.** Omawianie przyszłych praktyk było odczytywane
jako predykcja; gdyby dany scenariusz się nie urzeczywistnił,
stosowalność CVE sprawiała wrażenie podważonej.

**Rozwiązanie.** `Resolution.L4Revision` — przeformułowanie §21 w
**trybie warunkowym**: „jeśli powstanie dziedzina X, jej
domknięcie CVE wymaga Y”. Specyfikacja funkcjonuje jako
metodologiczne stwierdzenie L3 o tym, co *byłoby wymagane* dla
jeszcze nieistniejącej dyscypliny, a nie jako prognoza, że ta
dyscyplina zaistnieje.

**Operacjonalizacja (CVE-L0).** Brak na poziomie systemu typów —
dyscyplina trybu warunkowego jest konwencją pisarską specyfikacji,
a nie sprawdzalnym predykatem nad kodem użytkownika. Śledzone jako
[otwarty niezmiennik 6](#finding-r6) w §7 poniżej.

### Werdykt podsumowujący pierwszą rewizję {#summary-verdict-of-the-first-revision}

Wszystkie siedem defektów zostało rozwiązanych na poziomie **L4
(rewizja architektoniczna)** — dotyczyły one samego prawa
architektonicznego, a nie metodologii jego stosowania w
jakiejkolwiek konkretnej dziedzinie. **Rdzeń nośny** — potrójne
domknięcie K/V/E, siedmiowarstwowa stratyfikacja, protokół audytu,
taksonomia statusów — został zachowany bez zmian. Rewizja
**rozszerzyła jawną samoświadomość** dokumentu:

- własny substrat poznawczy (analityczno-dekompozycyjny);
- granica zakotwiczenia formalnego (CHL jako zakotwiczenie
  eponimiczne, uznanie zakotwiczeń równoległych);
- lokalizacja kulturowa linii rozwojowej (zachodnia tradycja
  matematyczno-inżynierska jako stwierdzenie faktu, nie
  preferencja);
- operacyjność stratyfikacji (siedem warstw jako zbiór roboczy);
- kryterium zakończenia audytu (zadeklarowany cel);
- status trybu warunkowego dla specyfikacji antycypacyjnych.

Rdzeń nie był składany na nowo. Jest to **pierwsza publiczna
demonstracja** kroniki rewizji architektonicznych w działaniu na
własnym materiale architektury — przejście od autoaplikacji L4
jako opisu do autoaplikacji L4 jako obserwowalnego działania.

Operacjonalizacja poprawek tych siedmiu defektów po stronie Verum
znajduje się w dwóch warstwach:

- **Warstwa systemu typów** — typy w `core/architecture/types.vr`
  (odzwierciedlone w `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Warstwa antywzorców** — wpisy `AP-037`, `AP-038`, `AP-039`
  kanonicznego zestawu 46 wzorców dla ujawniania celu, substratu i
  zakotwiczenia (`AP-033`..`AP-036` obejmują higienę cytowań,
  dojrzewanie hipotez, interpretację w dojrzałym korpusie oraz
  podszywanie się pod obserwatora, a `AP-040` zamyka otwarty
  niezmiennik 4 w §7 poniżej).

## 5. Jak rejestrowany jest nowy defekt {#5-how-a-new-defect-gets-registered}

Procedura odzwierciedla §20.4 specyfikacji:

1. **Zaobserwuj.** Recenzent lub zewnętrzny badacz wykazuje
   przypadek, w którym zasada architektury (a) systematycznie
   odrzuca artefakt, który praktyka wykazała jako dojrzały, (b)
   dopuszcza do statusu dojrzałości artefakt, który następnie
   okazał się niestabilny, albo (c) generuje przeciek
   międzywarstwowy nierozwiązywalny przy obecnej stratyfikacji.
2. **Udokumentuj.** Wypełnij rekord `ArchitecturalDefect`, podając
   artefakt-świadka, kontekst zastosowania oraz zaobserwowany i
   oczekiwany wynik.
3. **Sklasyfikuj wstępnie.** Przegląd metametodologiczny L3
   klasyfikuje defekt: czy leży on w samym prawie architektonicznym
   (wymagana rewizja L4), czy w metodologii jego stosowania
   (wystarczające doprecyzowanie L2)? Werdykt zapisuje pole
   `proposed_resolution`.
4. **Rozwiąż.** Rewizje L4 trafiają do nowej publicznej wersji
   dokumentu architektury. Doprecyzowania L2 trafiają do warstwy
   metodologicznej (dokumentacji `architecture-types/*.md` w tym
   serwisie, predykatów `check_*` w `verum_kernel` itd.) bez
   naruszania tekstu specyfikacji.
5. **Przypnij.** Każde rozwiązanie jest przypinane dwustronnym
   testem spójności (jądro ↔ Verum), który zapobiega cichemu
   rozejściu się tekstu architektury i implementacji operacyjnej.

## 6. Autoaplikacja — kronika kroniki {#6-self-application-the-chronicle-s-chronicle}

Kronika rewizji architektonicznych sama jest artefaktem
architektonicznym podlegającym ewolucji. Dwustronny test
[`pin_architectural_defect_format`](../cross-side-pin.md)
weryfikuje, że kanoniczny format pozostaje stabilny między
wersjami; sam format podlega rewizji na poziomie L4, lecz wyłącznie
poprzez udokumentowany wpis w kronice.

To domyka rekursję: mechanizm ewolucji architektury ewoluuje
poprzez samego siebie, z udokumentowaną procedurą i bez
zewnętrznego autorytetu. Wyłaniającą się własnością jest
**antykruchość wobec krytyki** — każdy opublikowany audyt, każda
analiza ataku adwersarialnego, każda zewnętrzna recenzja wraca do
kroniki i wzmacnia architekturę, zamiast ją wypierać.

## 7. Otwarte niezmienniki i uznane ograniczenia {#7-open-invariants}

Procedura rewizji architektonicznych działa na śledzonym zbiorze
**otwartych niezmienników** — jawnych ograniczeń i rozwiązanych
ustaleń zapisywanych obok bieżącego sformułowania, z których każde
ma przypisaną konkretną dyspozycję.

### Otwarty niezmiennik 1 — brzmienie osi V dla postulatu `[P]` {#open-invariant-1}

§3.5 specyfikacji opisuje `[P]` jako „C przyjęte, V nieobecne, E
przyjęte”, podczas gdy odczyt operacyjny (odzwierciedlony w
`Lifecycle.Postulate(citation)` /
`verum_kernel::arch::Lifecycle::Postulate` i oddany w
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
traktuje oś V jako **oddelegowaną do zewnętrznej zaufanej bazy**,
a nie nieobecną. Oba odczyty zgadzają się operacyjnie — cytowanie
JEST zewnętrznym V — natomiast brzmienie różni się między
„nieobecne wewnętrznie” a „zewnętrzne”. **Rozstrzygnięcie:**
dokumentacja konsekwentnie używa określenia „zewnętrzne V”;
semantyka operacyjna jest jednoznaczna.

### Otwarty niezmiennik 2 — „trywialna wykonywalność” osi E dla definicji {#open-invariant-2}

§3.5 specyfikacji opisuje `[D]` jako „E obecne”; `seven-symbols.md`
oddaje to jako „wykonywalne w sensie trywialnym — definicje
redukują się do samych siebie”. Oba sformułowania są równoważne:
świadkiem E definicji jest sam typ. **Rozstrzygnięcie:** spójne
między specyfikacją a implementacją; brak defektu.

### Otwarty niezmiennik 3 — sformułowanie roszczenia uniwersalności vs strefa ograniczona substratem {#open-invariant-3}

§22 specyfikacji ogłasza CVE „uniwersalnym prawem architektonicznym
inżynierii wiedzy”; §1.5 specyfikacji ogranicza strefę CVE do
substratu analityczno-dekompozycyjnego. **Rozstrzygnięcie:**
„uniwersalne” w §22 specyfikacji należy czytać jako „stosowalne do
każdego artefaktu dopuszczającego jawną artykulację”; mistrzostwo
niepodlegające artykulacji znajduje się z konstrukcji poza strefą
CVE. Granica jest zoperacjonalizowana przez
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
i ujawniana poprzez
[ujawnienie substratu](./overview.md#substrate-disclosure). Brak
defektu; ograniczenie jest jawne.

### Otwarty niezmiennik 4 — dyscyplina samoodniesienia w higienie artykulacji (rozwiązany) {#open-invariant-4}

**Tło:** §16 specyfikacji formalizuje zasadę „nigdy self-X, zawsze
operator + punkt stały” jako regułę higieny artykulacji.
Pierwotnie `AP-006 RegisterMixing` oraz
`AP-036 ObserverImpersonation` obejmowały kolizje rejestrów, bez
dedykowanego sprawdzenia uruchamianego dla samoodnoszącego się
`Shape` pomijającego świadka operatora.

**Rozstrzygnięcie:** Otwarty niezmiennik 4 zostaje zamknięty przez
typy pierwszej klasy oraz dedykowany antywzorzec po obu stronach:

1. **`FixpointClass`** — klasyfikator własności uniwersalnej
   twierdzenia o punkcie stałym, rekord
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   z trzema składowymi typami wyliczeniowymi (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) i czterema inteligentnymi
   konstruktorami (`fixpoint_class_banach`,
   `fixpoint_class_tarski`, `fixpoint_class_adamek`,
   `fixpoint_class_custom_fixpoint`). Zob.
   [higiena artykulacji §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — rekord `{ operator, fixed_point,
   fixpoint_class }` pakujący parę operator + punkt stały jako
   deklarowaną właściwość pierwszej klasy.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — pakuje świadka obok `purpose`, `substrate`, `anchoring` oraz
   `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — predykat jądra
   (`check_self_reference_without_operator`), który uruchamia się
   (`Error` w trybie ścisłym, `Warning` w pozostałych przypadkach),
   gdy podano `ctx.self_module_path`, a `Shape` cogu wykazuje
   wzorzec self-X (`self_path` w `composes_with`, znacznikach
   zasobów `Read`/`Write` albo znacznikach `CustomCapability` w
   `exposes`/`requires`), podczas gdy `declarations.self_reference`
   ma wartość `Maybe.None`. (Gdy `ctx.self_module_path` jest puste,
   predykat zwraca `None`; podłączenie `self_module_path` w
   `phase_ats_v`, `verum arch check` oraz `verum audit --arch-corpus`
   jest śledzone niezależnie od predykatu jądra i sondy.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   pomost rozliczenia jądra w `core/architecture/anti_patterns.vr`.

Zamknięcie podnosi §16 z rangi nieformalnego protokołu przeglądu do
typowanej właściwości architektonicznej L4 w katalogu jądra i zestawie
sond. Zob.:

- [wpis `AP-040`](../anti-patterns/articulation.md#ap-040) w celu
  zapoznania się z predykatem, zakresem detekcji i przepisem
  naprawczym.
- [Higiena artykulacji §8](./articulation-hygiene.md#self-reference-spec)
  w celu poznania dyscypliny operator + punkt stały oraz
  przepracowanych przykładów.
- Strona jądra: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` oraz
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Dwustronne testy spójności: `pin_fixpoint_class_four_canonical`
  oraz `pin_self_reference_witness_format` w
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Otwarty niezmiennik 5 — odtwarzalność L5 bez jawnego predykatu {#open-invariant-5}

§6.6 specyfikacji wymienia „odtwarzalność” (regenerability —
możliwość odtworzenia korpusu z prymitywów + reguł wnioskowania)
jako nośną właściwość L5. `verum audit --bundle` emituje
diagnostykę wykonania (`l4_load_bearing: false`) i nie ewaluuje
predykatu dla **odtwarzalności całego korpusu**. **Rozstrzygnięcie:**
odłożone. Przekształcenie odtwarzalności w wykonywalny predykat
wymaga jednoznacznego określenia zbioru prymitywów i reguł
wnioskowania; pozostaje to śledzone jako `ArchitecturalDefect` z
`kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
oraz `proposed_resolution: Resolution.L2Refinement`.

### Otwarty niezmiennik 6 — konwencja trybu warunkowego dla scenariuszy {#finding-r6}

§21 specyfikacji stosuje tryb warunkowy zgodnie z Defektem 7 powyżej
(„jeśli powstanie dziedzina X, jej domknięcie CVE wymaga Y”).
Kompilator nie wymusza trybu gramatycznego w dokumentacji opisowej;
autor piszący predykcje w trybie oznajmującym narusza konwencję
pisania specyfikacji bez wywołania antywzorca. **Rozstrzygnięcie:**
celowe. Dyscyplina trybu warunkowego z §21 jest konwencją
redakcyjną dla specyfikacji, a nie sprawdzalnym predykatem
architektonicznym nad kodem użytkownika.

Tych sześć pozycji tworzy **powierzchnię otwartych niezmienników**
architektury. Dojrzałe systemy wiedzy utrzymują jawną kronikę
ataków, defektów i reakcji — jednolicie stanowiącą instancję jednej
zasady: **utrwalaj historię krytyki wobec artefaktu oraz odpowiedzi
na nią**.

## 8. Odsyłacze krzyżowe {#8-cross-references}

Znaczniki relacji zgodnie z konwencją wprowadzoną w
[three-axes §5](./three-axes.md#5-cross-references):

- *rama:* [Przegląd CVE](./overview.md) — uniwersalne prawo
  architektoniczne CVE (niniejsza strona dokumentuje jego ewolucję).
- *doprecyzowanie:* [Higiena artykulacji](./articulation-hygiene.md)
  — dyscyplina zakazów rejestrowych L6 operacjonalizowana przez
  pasmo CVE-AH.
- *operacjonalizacja:* [Katalog antywzorców — pasmo higieny artykulacji CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — osiem konkretnych antywzorców implementujących nośne prymitywy
  architektury (higiena cytowań, dojrzewanie hipotez, interpretacja
  w dojrzałym korpusie, podszywanie się pod obserwatora,
  bezgraniczny audyt, niejawny substrat, nadmierne rozciągnięcie
  zakotwiczenia, samoodniesienie bez operatora+punktu stałego).
- *operacjonalizacja:* [Modelowanie zagrożeń adwersarialnych — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — domknięcia wektorów ataku przeciwko prymitywom CVE-AH.
- *pin:* [Dyscyplina dwustronnych testów spójności](../cross-side-pin.md)
  — niezmiennik utrzymujący spójność między specyfikacją,
  powierzchnią Verum a implementacją jądra.
