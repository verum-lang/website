---
sidebar_position: 13
title: "Protokół audytu — uruchamianie bramek"
description: "Jak uruchamiać, interpretować i archiwizować architektoniczne bramki audytu. Agregator pakietu, semantyka poszczególnych bramek oraz podwójna powierzchnia werdyktu."
slug: "/pl/docs/architecture-types/audit-protocol"
locale: "pl"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Protokół audytu — uruchamianie bramek {#audit-protocol-running-the-gates}

Maszyneria czasu kompilacji ATS-V emituje diagnostyki; **protokół
audytu** to przepływ pracy w czasie uruchomienia, który przekształca
te diagnostyki w raporty archiwalne nadające się do zatwierdzenia.
Protokół obraca się wokół pojedynczej powierzchni CLI (`verum audit ...`)
z niewielkim zestawem bramek składających się w najwyższego poziomu
**agregator pakietu**.

Ta strona dokumentuje:

1. Katalog bramek audytu i to, co każda z nich weryfikuje.
2. Agregator pakietu oraz zakres jego materiału dowodowego.
3. Jak czytać wyjścia JSON, archiwizować je i integrować w CI.
4. Podwójną powierzchnię werdyktu (podsumowanie dla programisty +
   szczegóły dla audytora).

## 0. Zakończenie poprzez zadeklarowany Purpose {#purpose-termination}

Naiwny audyt nie ma wbudowanego kryterium zakończenia: każda inspekcja
może ujawnić jakieś uściślenie i protokół dryfuje w stronę
nieskończonego szlifowania. Zgodnie z
[CVE — zakończenie audytu przez zadeklarowany Purpose](./cve/overview.md#purpose-disclosure),
audyt zamyka się względem **zadeklarowanego celu (purpose)** każdego
artefaktu: roli, dla której został zbudowany, wraz z jawnymi progami na
osiach K/V/E.

Pole `Shape.declarations.purpose: Maybe<Purpose>` po stronie Verum
przenosi tę deklarację:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

Audyt jest **zakończony**, gdy konfiguracja każdego artefaktu spełnia
jego zadeklarowane progi. Wywołanie w trybie ścisłym dla `Shape` bez
zadeklarowanego `Purpose` to kanoniczna kolizja rejestrów
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037):
audyt nie ma kryterium zakończenia i wyradza się w nieustającą krytykę.

**Cztery funkcje każdej rundy audytu** (zgodnie z
[CVE — zakończenie audytu przez zadeklarowany Purpose](./cve/overview.md#purpose-disclosure)):

1. **Różnicująca** — określa, na której osi artefakt jest domknięty,
   a na której nie.
2. **Ukierunkowująca na cel** — porównuje obserwowaną konfigurację ze
   zadeklarowanymi progami.
3. **Przekładająca** — zamienia zaobserwowane defekty na jedno z trzech
   działań: uzupełnienie (Akcja A), degradację (Akcja B) lub usunięcie
   (Akcja C).
4. **Kończąca** — wydaje werdykt „audyt zakończony” lub „wymagana kolejna
   runda”.

Czwarta funkcja jest tym, co odróżnia audyt od nieustającej krytyki.
Bez jawnej funkcji kończącej trzy pierwsze pracują na biegu jałowym.

## 1. Katalog bramek audytu — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` udostępnia każdą bramkę jako flagę. Flagi bramek są
rozsyłane przez wzajemnie wykluczający się łańcuch `if / else if`
(jedna bramka na wywołanie; z bramką łączą się wyłącznie flagi
modyfikujące, takie jak `--format`, `--backend`, `--strict`, `--docker`,
`--no-coord`, `--details` oraz `--direct-only`). Katalog porządkuje
swoje bramki w osiem pasm:

### 1.1 Pasmo poprawności jądra {#1-1-kernel-soundness-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--kernel-rules` | Listę reguł wnioskowania zaufanej bazy (jeden wiersz na regułę z cytowaniem) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Ponownie sprawdza każde twierdzenie w projekcie względem zaufanej bazy | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Abstrakcyjny inwentarz reguł, pokrycie dla poszczególnych backendów oraz pliki schematów Lean / Coq | `kernel-soundness/` (wiele plików) |
| `--trust-extension-report` | Migawka dla każdej reguły klasyfikująca wszystkie reguły jądra według statusu rozliczenia / cytowania | `trust-extension/report.json` |
| `--external-prover-replay` | Przepuszcza katalog schematów poprawności jądra przez Lake (Lean 4), `coqc` (Coq/Rocq) oraz Isabelle; obsługuje `--backend` i `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Zgodność certyfikat po certyfikacie między Rust ↔ Lean `ReferenceChecker` na kanonicznej baterii | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Manifest samohostującego się `kernel_v0` w Verum względem systemu plików | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Rejestr operacji wewnętrznych jądra — każdy wpis dyspozycji `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inwentarz dowodów operacji wewnętrznych; status strukturalny i zerowa liczba rozliczeń dowodowych | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Zgodność trzech slotów jądra (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer własności mutacji nad rejestrem jądra | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Zadeklarowane ślady i skończoną diagnostykę refleksji, bez odtwarzania twierdzeń | `reflection-tower.json` |
| `--codegen-attestation` | Status rozliczenia w jądrze dla poszczególnych przebiegów codegen (6 przebiegów codegen) | `codegen-attestation.json` |

### 1.2 Pasmo ATS-V (typy architektoniczne) {#1-2-ats-v-architectural-types-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--arch-discharges` | 46-wzorcowy katalog antywzorców oraz 20 operacji wewnętrznych jądra ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Gęstość adnotacji + raport brakujących `Shape` | `arch-coverage.json` |
| `--arch-corpus` | Inwentarz zaadnotowanych cogów według `Lifecycle` | `arch-corpus.json` |
| `--counterfactual` | Nieniszcząca bateria scenariuszy nad `Shape` | `counterfactual.json` |
| `--adjunctions` | Wykrywanie sprzężeń architektonicznych (4 kanoniczne pary) | `adjunctions.json` |
| `--yoneda` | Narzędzie sprawdzające równoważność Yonedy zgodnie ze specyfikacją §20.7 | `yoneda.json` |

### 1.3 Pasmo aksjomatów frameworków i cytowań {#1-3-framework-axiom-citation-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--framework-axioms` | Wykaz cytowań — każdy znacznik `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Wykrywa pary cytowań, których dowody są wzajemnie niespójne | stdout (`--format plain\|json`) |
| `--framework-soundness` | Klasyfikator metadanych cytowań po stronie korpusu; odniesienia nie certyfikują dowodów | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Inwentarz fundamentów według cogów (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Wyliczenie znaczników `@accessibility(λ)` Diakrisis Axi-4 | stdout (`--format plain\|json`) |
| `--soundness-iou` | Nierozwiązane reguły według kategorii, z osobnymi zliczeniami dla przyjęć bez dowodu, niezweryfikowanych odniesień, nieobsługiwanych operacji oraz brakujących osądów modelowych | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Przeszukiwacz grafu zastosowań (apply-graph) dla wpływu na twierdzenia potomne | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Rozwiązywanie zależności, osobno raportowane niezweryfikowane zobowiązania twierdzeń | `apply-graph.json` |
| `--bridge-discharge` | Odtwarzanie miejsc wywołania `apply kernel_*_strict(...)` z ciała dowodu przez `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Przyjęcia bez dowodu znaczników mostów + ich weksle (IOU) cytowań | stdout (`--format plain\|json`) |

### 1.4 Pasmo higieny i spójności {#1-4-hygiene-coherence-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--hygiene` | Sprawdzenie higieny artykulacji: każde self-X faktoryzuje się jako `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Przechodzi po wolnych funkcjach najwyższego poziomu i odrzuca niesfaktoryzowane surowe wystąpienia `self` (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Wyliczenie współrzędnych MSFS dla każdego coga (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Spójność współrzędnych MSFS między cogami (bramka supremum cytowanych współrzędnych) | stdout (`--format plain\|json`) |
| `--no-coord` | Modyfikator dla zwykłego `verum audit` pomijający domyślny audyt współrzędnych dla poszczególnych twierdzeń | modyfikator dla zwykłego `verum audit` |
| `--coherent` | Spójność operacyjna: dwukierunkowe werdykty certyfikatów α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Audyt wykonania po stronie ε (dualność Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Syntaktyczna klasyfikacja ciał dowodów w 9 kategoriach (bez odtwarzania dowodów); łączy się z `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Pasmo międzyformatowe i eksportu {#1-5-cross-format-export-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--round-trip` | Klasyfikacja statusu round-trip dualności 108.T AC/OC (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Emisja Coq (`.v`) i Lean 4 (`.lean`) dla poszczególnych twierdzeń sprawdzana przez `coqc` / `lean` (obsługuje `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Twarda bramka CI międzyformatowa dla wymaganych backendów zewnętrznych (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Graf klasyfikacji ontologii OWL 2 FS dla korpusu | stdout (`--format plain\|json`) |

### 1.6 Pasmo mechanizacji i pokrycia {#16-roadmap-coverage-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--htt-roadmap` | Pokrycie mechanizacji Higher Topos Theory Lurie’ego (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Pokrycie mechanizacji kategorii lokalnie prezentowalnych i dostępnych Adámka–Rosického (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Status podłączenia pól manifestu `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Topologia klasyfikacji Multi-Level Security (MLS) (klasyfikowane funkcje/parametry, granice `@declassify`, konteksty ujść) | `mls-coverage.json` |
| `--verify-ladder` | Wyliczenie drabiny strategii weryfikacji dla każdego coga | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Sprawdzenie monotoniczności liczby porządkowej ν na drabinie weryfikacji | stdout (`--format plain\|json`) |

### 1.7 Pasmo po stronie narzędziowej {#1-7-tooling-side-band}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--proof-term-library` | Inwentarz kanonicznych przykładów termów dowodowych | `proof-term-library.json` |
| `--signatures` | Audyt podpisów pochodzenia round-trip między formatami | `signatures.json` |
| `--attribute-registry` | Eksport rejestru atrybutów kompilatora (`name`, `category`, `doc`) | `attribute-registry.json` (z `--format json`) |
| `--stdlib-layers` | Klasyfikacja warstw wbudowanej biblioteki standardowej (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Audyt poświadczeń twierdzeń i integralności wbudowanego archiwum dowodów VBC | `proof-archive.{md,json}` |
| `--docker` | Modyfikator backendu kontenerowego dla `--cross-format-roundtrip` (uruchamia `coqc` / `lean` w kanonicznych obrazach) | modyfikator dla `--cross-format-roundtrip` |

### 1.8 Agregator {#1-8-aggregator}

| Flaga | Weryfikuje | Wyjście |
|------|----------|--------|
| `--bundle` | Bieżącą diagnostykę wykonania bramek wraz z tożsamością uruchomienia i pliku wykonywalnego; bez zagregowanego twierdzenia dowodowego | `bundle.json` |

Poświadczenia powiązane z uruchomieniem mają odrębne tożsamości wywołania
nawet wtedy, gdy dane wejściowe nie uległy zmianie. Deterministyczne
wyniki semantyczne nie czynią dwóch wykonań tym samym uruchomieniem.

## 2. Agregator pakietu {#2-the-bundle-aggregator}

`verum audit --bundle` orkiestruje skonfigurowane bramki audytu
i rejestruje wyniki ich wykonania pod świeżym identyfikatorem uruchomienia
oraz skrótem pliku wykonywalnego. Nie importuje starszych plików raportów,
których wejścia i wywołanie nie są powiązane. `checks_passed` raportuje
wykonanie skonfigurowanych bramek; `l4_load_bearing` ma wartość `false`.
Pakiet nie jest materiałem dowodowym ani niejawnym odtworzeniem każdego
twierdzenia w repozytorium. Zobacz
[odtwarzanie natywne](../tooling/native-proof-replay.md), aby zapoznać się
z poświadczeniami dowodowymi dla konkretnego uruchomienia.

Znaczenie sukcesu jest specyficzne dla każdej bramki. Rozwiązywanie
zależności, spójność metadanych, skończone próbki diagnostyczne oraz
odtwarzanie certyfikatów odpowiadają na różne pytania. Pozytywny wynik
w jednej z nich nie rozlicza niezweryfikowanego zobowiązania w innej.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` utrzymuje to rozróżnienie podczas
agregacji werdyktów.

W przypadku przepływu pracy dopuszczania dowodów należy zarchiwizować
dokładne zdanie źródłowe, jego jawne założenia, poświadczenie elaboracji
oraz wynik natywnego certyfikatu. Zielony audyt architektoniczny ani
udana zewnętrzna kompilacja wygenerowanego szkieletu nie mogą zastąpić
tych artefaktów.

## 3. Semantyka poszczególnych bramek {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — bramka katalogowa {#3-1-arch-discharges-the-catalog-gate}

Wywołuje 20 operacji wewnętrznych rozliczających jądra ATS-V (8 bazowych,
4 powierzchniowe, 4 silnika operacyjnego oraz 4 domknięcia adwersarialnego)
i wylicza wszystkie 46 wpisów z [46-wzorcowego katalogu](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) wraz ze stabilnymi kodami RFC i adresami URL
dokumentacji, zapisując `target/audit-reports/arch-discharges.json`. Bramka
kończy się niezerowym kodem wyjścia, jeśli dowolna z wymienionych operacji
wewnętrznych nie zostanie rozliczona.

Sprawdzanie antywzorców dla pojedynczych cogów działa w `phase_ats_v` podczas
kompilacji oraz w całym korpusie w ramach `--arch-corpus`. ATS-V **nie** ma
atrybutu tłumiącego ani globalnego nadpisania tłumienia: zamierzone przekroczenia
deklaruje się za pomocą typowanych mostów lub świadków (zobacz
[Jawne mosty i świadkowie](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — nieniszcząca bateria scenariuszy {#3-2-counterfactual-non-destructive-scenario-battery}

Bramka kontrfaktyczna uruchamia syntetyczną baterię obejmującą pełny
iloczyn kartezjański kanonicznego
[`ArchProposition`](./mtac.md)
z [11-metrykowym zestawem bazowym `ArchMetric`](./counterfactual.md).
Każdy wpis baterii stawia pytanie:

> *Mając dany taki `Shape`, jeśli zmienimy jeden prymityw, czy
> niezmiennik nadal zachodzi?*

Bramka CLI uruchamia stałą 5-wpisową baterię szpilek, która celowo testuje
wszystkie cztery wyniki `InvariantStatus` (`HoldsBoth` we wpisie 1,
`HoldsNeither` we wpisach 2 i 3, `HoldsAltOnly` we wpisie 4 oraz
`HoldsBaseOnly` we wpisie 5), przechodząc (`load_bearing: true`) wtedy i
tylko wtedy, gdy każdy wpis pasuje do swojego `expected_status`
(`pin_ok: true`).

Wyjściowy JSON zawiera zaobserwowany i oczekiwany `InvariantStatus` dla
każdego wpisu baterii (cztery warianty: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`), dzięki czemu audytorzy mogą potwierdzić,
że wszystkie cztery gałęzie pozostają aktywne, bez ponownego uruchamiania
bramki.

### 3.3 `--differential-kernel` — zgodność trzech slotów jądra {#3-3-differential-kernel-two-kernel-agreement}

Uruchamia kanoniczną baterię certyfikatów przez **3-slotowy** rejestr
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algorytm A) — dwukierunkowe sprawdzanie typów
   z jawnym podstawianiem + WHNF (`verum_proof::proof_checker`,
   reeksportowane w `verum_kernel::proof_checker`), zaufana baza w stylu LCF.
2. **`proof_checker_nbe`** (Algorytm B) — niezależna normalizacja przez
   ewaluację (normalisation by evaluation) z domknięciami + cytowaniem
   indeksowanym poziomami (`verum_proof::proof_checker_nbe`, reeksportowane w
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — opakowanie sprawdzające spójność metadanych
   bootstrapu nad Algorytmem A
   (`verum_kernel::kernel_registry::KernelV0Kernel`), sprawdzające akceptację
   certyfikatu oraz czystość manifestu, ograniczony ślad fundamentalny i
   dyspozycję ścisłych operacji wewnętrznych (nie jest to niezależna
   implementacja sprawdzania termów).

Dla każdego certyfikatu bramka emituje `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (znacznik JSON `"unanimous_accept"`) — wszystkie zarejestrowane
  jądra akceptują certyfikat.
- `UnanimousReject` (znacznik JSON `"unanimous_reject"`) — wszystkie
  zarejestrowane jądra odrzucają (zamierzona kontrola negatywna).
- `Disagreement` (znacznik JSON `"disagreement"`) — jądra się nie zgadzają,
  wymieniając nazwy jąder `accepting` oraz `rejecting` (powoduje
  niepowodzenie bramki; wskazuje na błąd rozbieżności mechanizmu sprawdzającego).
- `Incomplete` (znacznik JSON `"incomplete"`) — mechanizm sprawdzający nie
  zakończył pracy operacyjnie lub uruchomiono mniej niż dwa odrębne jądra.

Zgodność dotyczy dostarczonych certyfikatów. Nie oznacza to, że każde
twierdzenie źródłowe zostało poddane elaboracji i sprawdzone, ani nie
stanowi dowodu poprawności samych mechanizmów sprawdzających.
Niezgodność powoduje niepowodzenie audytu.

### 3.4 `--differential-kernel-fuzz` — fuzzing własności mutacji {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Nałożony na `--differential-kernel`. Pobiera wykaz kanonicznych
certyfikatów, stosuje 11-wariantową gramatykę mutacji (podniesienia
uniwersów, zamiany podtermów, przepisania wiązań, wstrzyknięcia
aplikacji, ...) i przepuszcza każdego mutanta przez każde jądro.
Niezmiennik własności: każdy mutant daje jednomyślną zgodność między
jądrami. Jakakolwiek niezgodność jest błędem jądra.

Kampania jest ograniczona (domyślnie 500 iteracji, deterministyczne
ziarno xorshift64*), aby niezgodności były powtarzalne między
uruchomieniami.

### 3.5 `--reflection-tower` — diagnostyka strukturalna {#3-5-reflection-tower-structural-diagnostics}

Bada cztery nazwane etapy modelu: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` oraz
`AbsoluteBoundaryEmpty`. Ich dane składają się z zadeklarowanych śladów
reguł, skończonych próbek świadków i cytowań.

Raport zawiera `proof_status: "structural_only"` oraz
`load_bearing: false`. Dodatnie liczby etapów i próbek pozostają dostępne
jako diagnostyka; obie liczby rozliczeń dowodowych wynoszą zero.
Polecenie kończy się niezerowym kodem wyjścia, ponieważ żaden dowód
nazwanych zobowiązań matematycznych nie został odtworzony.

Porównywanie zadeklarowanych indeksów kardynalnych nie ustanawia
ograniczenia spójności. Sprawdzenie skończenie wielu indeksów uniwersów
nie ustanawia uniwersalnej stabilizacji. Zobacz
[Wieża refleksji](../verification/reflection-tower.md), aby zapoznać się
z pełnym kontraktem pól.

### 3.6 `--codegen-attestation` — status rozliczenia dla poszczególnych przebiegów {#3-6-codegen-attestation-per-pass-discharge-status}

Potok generowania kodu (codegen) Verum to łańcuch przebiegów
(obniżanie do VBC, budowa SSA, alokacja rejestrów, liniowa alokacja
rejestrów, emisja LLVM, emisja kodu maszynowego). Każdy przebieg ma
opublikowany niezmiennik poprawności (np. „alokacja rejestrów zachowuje
semantykę programu”). Bramka atestacji codegen raportuje dla każdego
przebiegu:

- `Discharged` — niezmiennik ma opublikowany dowód wewnętrzny dla
  Verum.
- `DischargedByFramework` — niezmiennik jest rozwiązany przez cytowany
  dowód nadrzędny w zarejestrowanym frameworku `(lemma_path, framework,
  citation)`.
- `AdmittedWithIou` — niezmiennik jest przyjęty bez dowodu z nazwanym,
  lecz nierozwiązanym wekslem (IOU) cytującym opublikowaną literaturę
  zewnętrzną (CompCert, Vellvm, CompCertELF, ...) oraz odpowiadającą
  deklaracją `core/verify/codegen_soundness/<tag>.vr`.
- `NotYetAttested` — niezmiennik jest zaufany wyłącznie na podstawie
  przeglądu kodu, bez zarejestrowanej atestacji.

Wszystkie sześć przebiegów w `verum_kernel::codegen_attestation::manifest()`
nosi `AdmittedWithIou` z cytowaniami z literatury i pasującymi
deklaracjami `.vr`; poszczególne wpisy przechodzą do
`DischargedByFramework` lub `Discharged` w miarę mechanizacji ich
dowodów symulacyjnych.

### 3.7 `--framework-axioms` — wykaz cytowań {#3-7-framework-axioms-citation-roster}

Przechodzi każdy znacznik `@framework(name, "citation")` na aksjomatach,
twierdzeniach i lematach; grupuje według frameworka; emituje
ustrukturyzowany inwentarz. *To jest* zewnętrzna granica zaufania
projektu.

Audytorzy czytający inwentarz powinni móc wyliczyć, według cytowań,
dokładnie od których zewnętrznych korpusów zależy poprawność dowodowa
projektu. Niezgodności fundamentów i cytowań są wychwytywane przez
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(zadeklarowany fundament stoi w sprzeczności z cytowanym korpusem `@framework`)
oraz [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(ciało kodu używa konstrukcji z obcego fundamentu bez mostka), natomiast
`--coord-consistency` oznacza zweryfikowane twierdzenia, którym brakuje
cytowań `@framework(...)`.

### 3.8 `--kernel-soundness` — zewnętrzne modele reguł {#3-8-kernel-soundness-external-rule-models}

Emituje pliki modeli reguł w katalogu
`target/audit-reports/kernel-soundness/`. Te modele i ich założenia
muszą być przeglądane osobno. Zaakceptowanie wygenerowanej definicji lub
aksjomatyzacji przez zewnętrznego asystenta nie dowodzi, że wiernie
reprezentuje ona implementację Verum ani twierdzenie źródłowe.
Ten audyt różni się od publicznego polecenia `verum export`, które
odrzuca nieobsługiwane eksporty obcych twierdzeń. Zobacz
[Eksport dowodów](../verification/proof-export.md).

## 4. Schemat JSON {#4-json-schema}

Wersje schematów należą do poszczególnych typów raportów. Odbiorcy muszą
dokonywać dyspozycji na podstawie rodzaju raportu i jego obsługiwanej
wersji, a nie zakładać, że wszystkie polecenia audytu współdzielą jeden
schemat.

| Raport | Wersja | Pola autorytetu dowodowego |
|---|---|---|
| `--proof-honesty` | `3` | Klasyfikacja syntaktyczna w dziewięciu kategoriach ciał dowodów (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); brak wyniku odtwarzania dowodów. Uczciwość specyfikacji (`ARH-001` puste/domyślne zdanie `true`, `ARH-002` pusty warunek końcowy/tautologia, `ARH-003` powtarzanie założeń `ensures ⊆ requires`, `ARH-004` sprzeczny warunek początkowy) jest wymuszana osobno w `crates/verum_verification/src/contract_honesty.rs` z przechodzeniem o ograniczonej głębokości (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` zlicza wyprowadzenia abstrakcyjnych schematów typowania. `external_replay` ma wartość `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` oraz `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Klasyfikacje reguł, nierozwiązane cytowania i powody. |
| `--soundness-iou` | `3` | Osobne sumy i wiersze dla każdego rodzaju nierozwiązanej reguły. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, dodatnie zliczenia diagnostyczne oraz osobne zerowe zliczenia rozliczeń. |

Raport `apply-graph` udostępnia `dependencies_resolved` dla każdego
twierdzenia osobno od `proof_status` oraz sumy `unverified_theorems`.
Nieznane schematy wymagają jawnego adaptera; nie należy po cichu
interpretować brakującego statusu dowodu jako pomyślnej certyfikacji.

W raportach operacji wewnętrznych pola `computed`, `cited` oraz
`needs_structural_args` opisują pochodzenie dowodu. W raportach
refleksji `diagnostic_holds` opisuje obserwację, a `discharges: false`
określa jej ograniczenie dowodowe. Zachowuj te rozróżnienia w panelach
i archiwach.

## 5. Integracja z CI {#5-ci-integration}

Typowy potok CI uruchamia `verum audit --bundle` na każdym PR
oraz na wierzchołku gałęzi głównej:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Dwa wzorce warte ustanowienia:

1. **Archiwizuj każdy `bundle.json` na gałęzi main.** Pliki `bundle.json`
   tworzą *kronikę audytu* projektu — uporządkowany chronologicznie
   zapis werdyktu każdej rewizji. Audytorzy przeglądają kronikę, a nie
   tylko najnowszą migawkę.
2. **Porównuj werdykty poszczególnych bramek między PR-ami.** PR, który
   przełącza `arch-discharges` z `ok` na `violations`, niesie więcej
   informacji niż bezwzględna liczba naruszeń. CI powinno uwidaczniać
   różnice (delty).

## 6. Podwójna powierzchnia werdyktu {#6-the-dual-verdict-surface}

Zwykłe wyjście tekstowe daje zwięzłe podsumowanie dla programisty; JSON
zachowuje szczegółowe obserwacje do przeglądu i archiwizacji. Oba muszą
zachować zakres wyniku. Interfejs użytkownika nie może zamieniać
`structural_only` w odznakę „zweryfikowano” tylko dlatego, że wszystkie
flagi diagnostyczne są dodatnie.

## 7. Co oznacza „load-bearing” {#7-what-load-bearing-means}

Interpretuj `load_bearing` zgodnie z kontraktem raportu, który je
wytworzył. Sprawdzenie spójności architektonicznej nie jest dowodem
każdego twierdzenia w projekcie. Pomyślne natywne odtwarzanie ustanawia
konkretny osąd formalny przy zadeklarowanych założeniach; zgodność ze
źródłem stanowi odrębną część certyfikacji na poziomie źródła.

Audyty operacji wewnętrznych, refleksji oraz grafu zastosowań nie niosą
termów dowodowych wymaganych dla nazwanych w nich zobowiązań
matematycznych. Ich obserwacje strukturalne pozostają użyteczne, lecz
nie mogą uzyskać autorytetu dowodowego poprzez podsumowanie pakietu,
cytowanie ani pomyślne sprawdzenie innego zdania.

## 8. Szpilki żywotności — audyt samego audytu {#8-liveness-pins-the-audit-s-audit}

Naturalne pytanie: *„skąd mam wiedzieć, że bramki audytu nie przechodzą
po cichu?”* Odpowiedzią Verum są **szpilki żywotności (liveness pins)** —
syntetyczne dane wejściowe zaprojektowane tak, aby *nie przeszły* bramki.
Każda bramka jest dostarczana z co najmniej jedną szpilką żywotności:

- Zestaw testów jednostkowych `verum_kernel` (`crates/verum_kernel/src/kernel_registry.rs`)
  przypina syntetyczne `AlwaysAcceptKernel` obok rzeczywistych jąder,
  dzięki czemu każda regresja cichej akceptacji w `KernelRegistry::verify_all`
  powoduje błąd CI (podczas gdy bramka CLI `--differential-kernel` uruchamia
  `KernelRegistry::default()` z trzema rzeczywistymi slotami: `proof_checker`,
  `proof_checker_nbe` oraz `kernel_v0`).

Te kontrole negatywne wykrywają cichą akceptację oraz uszkodzoną
diagnostykę w badanych przypadkach. Wzmacniają materiał testowy, lecz nie
stanowią dowodu poprawności mechanizmu sprawdzającego ani nie
certyfikują nieprzetestowanych deklaracji korpusu.

## 9. Adwersarialne mechanizmy wewnętrzne diagnostyki {#9-adversarial-diagnostic-intrinsics}

Rejestr operacji wewnętrznych obejmuje sprawdzenia adresujące wzorce
ataku na deklaratywną powierzchnię ATS-V. Ich wyniki są diagnostyką
strukturalną, a nie dowodami zaadnotowanych deklaracji aksjomatów.
Zobacz [modelowanie zagrożeń adwersarialnych](./red-team.md), aby
poznać katalog ataków:

| Operacja wewnętrzna | Wzorzec | Cel diagnostyczny |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Każde `Capability.CustomCapability(tag)` musi mieć zarejestrowany `tag` przed przejściem fazy ATS-V. Blokuje wstrzykiwanie fałszywych uprawnień wysokiego poziomu. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` wymaga pełnego domknięcia CVE niezależnie od flagi `strict` — status Theorem semantycznie implikuje CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Werdykt równoważności Yonedy jest wiążący tylko wtedy, gdy lista `agreements` obejmuje pełny kanoniczny wykaz 5 obserwatorów. Blokuje fabrykowanie z udziałem pojedynczego obserwatora. |
| `kernel_arch_consumes_format_check`                | AT-5   | Wpisy pola `consumes` muszą pasować do `<resource>/<positive_int> <unit>`. Naruszenia formatu ujawniają się jako AP-025 DeclarationDrift. |

AT-4 (trawersowanie ścieżek kompozycji przy rozwiązywaniu `composes_with`)
jest delegowane do ładowarki modułów; zostało udokumentowane dla
kompletności w [modelowaniu zagrożeń adwersarialnych](./red-team.md).

Te nazwy mają deklaracje w Verum oraz odpowiadające gałęzie
`dispatch_intrinsic`. Sprawdzenia zgodności między stronami, w tym
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, potrafią wykryć
dryf między tymi rejestrami. Zgodność nie dostarcza dowodu zaadnotowanego
twierdzenia: jego zdanie, przesłanki i term dowodowy nadal wymagają
faktycznej weryfikacji.

## 10. Warstwa przechodniego rozwiązywania partnerów {#10-the-transitive-peer-resolution-layer}

Większość sprawdzeń ATS-V ma charakter *lokalny* — badają zadeklarowany
kształt pojedynczego coga względem jego własnego ciała. Dwa sprawdzenia
działają na poziomie *między cogami*: AP-019 `FoundationDowngrade` oraz
AP-024 `TransitiveLifecycleRegression`. Oba przechodzą graf
`composes_with`, lecz ich przejścia różnią się od sprawdzeń lokalnych
na dwa sposoby:

1. **Graf budowany jest przyrostowo.** Parsowany kształt `@arch_module(...)`
   każdego coga jest rejestrowany w trakcie kompilacji, tworząc rejestr
   partnerów o zakresie sesji. Niezarejestrowany partner w momencie
   uruchomienia mechanizmu rozwiązującego jest po cichu pomijany (brak
   fałszywego alarmu). Architektura jednoprzebiegowa zostaje zachowana.
2. **Przejście jest świadome głębokości.** Bezpośredni dryf o jeden skok
   jest już wyłapywany przez standardowe sprawdzenie rozwiązywania
   partnerów. Warstwa przechodnia idzie *głębiej* — wyłącznie na
   głębokość `≥ 2` — dzięki czemu wytwarza ściśle odmienną klasę
   diagnostyki.

### 10.1 Przechodni przeszukiwacz (walker) {#10-1-the-transitive-walker}

Przeszukiwacz w głąb (depth-first walker) iteruje po grafie partnerów od
początkowego coga, odwiedzając każdy osiągalny cog z zapobieganiem
cyklom oraz bezpiecznikiem głębokości wynoszącym **32** skoki
(wystarczającym dla każdego zaobserwowanego grafu z rzeczywistego świata).
Każda wizyta niesie przebytą ścieżkę `path`, kształt odwiedzonego coga
`shape` oraz bieżącą głębokość `depth`; wywołujący filtrują po
`depth ≥ 2`, aby wyizolować klasę przechodnią.

Z przeszukiwacza korzystają dwa adaptery polityk:

- `resolve_transitive_lifecycle_regressions` — raportuje każdego
  osiągalnego partnera, którego `Lifecycle.rank()` jest ostro **mniejsze niż**
  ranga coga początkowego (`Theorem(6) > ... > Retracted(0)`), zwracając
  krotkę `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — raportuje każdego
  osiągalnego partnera, którego `foundation` jest różne od fundamentu coga
  początkowego i wzajemnie z nim nieobejmowane, zwracając krotkę `(peer,
  peer_foundation, self_foundation)`.

Oba adaptery są *czystymi funkcjami* nad migawką rejestru partnerów —
można je wielokrotnie uruchamiać, są deterministyczne i idempotentne.

### 10.2 Wpięcie w potok audytu {#10-2-wiring-into-the-audit-pipeline}

Faza ATS-V każdego coga wywołuje oba adaptery względem sesyjnego
rejestru partnerów, wypełniając dwa nowe pola kontekstu diagnostycznego.
Standardowe emitery AP-019 i AP-024 konsumują je następnie obok ustaleń
dla krawędzi bezpośrednich, dzięki czemu raport audytu pojedynczego coga
zawiera zarówno naruszenia bezpośrednie, jak i przechodnie.

Szybka ścieżka dla pojedynczego atrybutu (używana, gdy nie jest dostępny
żaden rejestr partnerów) pozostawia te pola puste: twierdzenia między
cogami są obsługiwane wyłącznie w punkcie wejścia świadomym rejestru,
który wykonuje migawkę grafu partnerów przed rozwiązaniem.

### 10.3 Weryfikacja warstwy {#10-3-verifying-the-layer}

Zestaw testów przypięć między stronami zawiera cztery przypięcia poświęcone tej
warstwie; pełny kontrakt znajduje się w [Testy przypięcia między stronami §7](./cross-side-pin#7-transitive-peer-walker-pins).

Należy pamiętać, że `verum audit --arch-discharges` wywołuje 20 statycznych
`arch_intrinsics` i wylicza `AntiPatternCode::full_list()` bez przechodzenia
grafów poszczególnych cogów; przechodnie rozwiązywanie cyklu życia i fundamentów
działa poprzez `verum_kernel::arch_transitive` podczas świadomych sesji
przebiegów kompilacji (`phase_ats_v`), natomiast `verum audit --arch-corpus`
raportuje podsumowania naruszeń dla poszczególnych cogów
(`{"code", "name", "summary"}`) na sparsowanym korpusie.

### 10.4 Ponowne użycie przeszukiwacza {#10-4-reusing-the-walker}

Antywzorce między cogami wymagające przechodzenia świadomego głębokości
mogą współdzielić tego przeszukiwacza, dzięki czemu zapobieganie cyklom
oraz ograniczenie głębokości do 32 skoków pozostają jednolite w całym
katalogu audytu:

- AP-018 `MissingHandoff` — bada krawędzie bezpośrednie pod kątem wymaganych
  uprawnień partnerów brakujących w `exposes`; przechodnie przekazywanie
  uprawnień przez cogi pośrednie znajduje się poza jego sprawdzeniem krawędzi
  bezpośrednich.
- AP-022 `CapabilityLaundering` — wykonuje własny wieloskokowy przebieg
  po łańcuchu przywilejów zamiast współdzielić przechodniego
  przeszukiwacza partnerów.

Adaptery, które potrzebują jedynie *pierwszego* naruszenia, mogą
zastosować wczesne przerwanie przejścia — to użyteczna optymalizacja dla
grafów partnerów o wysokim stopniu wyjściowym.

## 11. Odsyłacze krzyżowe {#11-cross-references}

- [Przegląd antywzorców](./anti-patterns/overview.md) —
  46-wzorcowy katalog konsumowany przez bramkę `--arch-discharges`.
- [Modelowanie zagrożeń adwersarialnych](./red-team.md) — szczegółowy
  opis wektorów ataku AT-1..AT-10 oraz ich domknięć.
- [Testy przypięcia między stronami](./cross-side-pin.md) — dyscyplina
  zgodności jądro ↔ Verum zapobiegająca dryfowi w katalogu rozliczeń.
- [Powierzchnia operacjonalizacji](./operationalisation.md) — pomocniki
  czystych danych cytowane przez raporty audytu.
- [Wnioskowanie kontrfaktyczne](./counterfactual.md) — silnik leżący
  u podstaw bramki `--counterfactual`.
- [Sprzężenia](./adjunctions.md) — mechanizm rozpoznający dla bramki
  `--adjunctions`.
- [Weryfikacja → bramki poprawności](../verification/soundness-gates.md) —
  formalizacja każdej bramki na poziomie predykatów.
- [Weryfikacja → zaufane jądro](../verification/trusted-kernel.md) —
  zaufana baza, względem której weryfikują bramki `--kernel-recheck`
  i `--differential-kernel`.
- [Narzędzia → CLI](../tooling/cli.md) — pełna powierzchnia CLI
  `verum audit`.
