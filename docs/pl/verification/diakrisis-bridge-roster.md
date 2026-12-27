---
sidebar_position: 7
title: Rejestr mostów Diakrisis
description: "Powierzchnia granicy zaufania — jawne, nazwane dopuszczenia (admits) wprowadzające do jądra Verum wyniki teorii typów zablokowane na poziomie preprintu."
locale: "pl"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/pl/docs/verification/diakrisis-bridge-roster"
---

# Rejestr mostów Diakrisis {#diakrisis-bridge-roster}

Mechanizm **mostu Diakrisis** sprawia, że zależności od preprintów
w jądrze Verum są **jawne na powierzchni jądra**, zamiast pozostawać
ukryte po cichu w ciałach dowodów. Każde dopuszczenie mostowe (bridge
admit) wskazuje z nazwy konkretny wynik Diakrisis (numer paragrafu +
numer twierdzenia) i jest ujawniane poprzez ślad audytowy
[`BridgeAudit`](#bridgeaudit-api).

## Szybki start {#quick-start}

Zamodeluj rekord rejestru mostów łączący każdy identyfikator mostu z jego werdyktem rozstrzygnięcia:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Dlaczego mosty? {#why-bridges}

Gdy jądro dowodzenia napotyka zobowiązanie z zakresu teorii typów
wykraczające poza jego rozstrzygalny fragment, binarny wybór między
**odrzuceniem** (dowód kończy się niepowodzeniem) a **cichym
dopuszczeniem** (niejawne założenie rozstrzyga cel) jest niezadowalający
dla audytowalnego asystenta dowodzenia.

Nazwane dopuszczenia mostowe zapewniają trzecią opcję: jądro zapisuje,
KTÓRY wynik Diakrisis jest dopuszczany, klasyfikuje jego algorytmiczny
reżim rozstrzygalności, tworzy ustrukturyzowany ślad audytowy i ujawnia
tę zależność dalszym audytorom poprzez `verum audit --bridge-admits`.

## Rejestr {#roster}

Pełny wykaz dopuszczeń mostowych w
`verum_kernel::diakrisis_bridge::BridgeId` respektuje trychotomię
rozstrzygalności Diakrisis §16 (`DecidableOnDConv`,
`UndecidableRequiresWitness` oraz `ConditionalAxiom`):

| `BridgeId` | Łańcuch audytowy | Reżim rozstrzygalności | Wynik Diakrisis | Konsument w jądrze |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Twierdzenia 16.5 i 16.10 (konfluencja przepisywania modalnego na `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Twierdzenia 16.5 i 16.10 (kanoniczny reprezentant ilorazu ograniczony do `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Twierdzenie 16.7 (nierozstrzygalność ogólnej `~_gauge`) + Twierdzenie 16.6 (sprawdzanie świadka `Σ₁`) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Twierdzenie 14.3 (potrójne sprzężenie kohezyjne `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Stwierdzenie 5.1 [C] / MSFS `(O-AC2)` / Aksjomat A-3 (świadek `τ` dla `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemat 131.L4 (rozszerzone odbicie Drake'a powyżej `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Konfluencja przepisywania modalnego {#diakrisis-16-10-confluence-of-modal-rewrite}

**Stwierdzenie** (preprint, parafraza): układ przepisywania nad
operatorami modalnymi `Box`, `Diamond`, `Shape`, `Flat`, `Sharp`
(modalności kohezyjne) jest konfluentny i kanonizowalny na fragmencie
zbieżnym `D_conv` (Definicja 16.3a, Twierdzenia 16.5 i 16.10). Dwie różne
redukcje termu zawierającego modalności w `D_conv` schodzą się do
wspólnego dalszego reduktu.

**Dlaczego zablokowane na poziomie preprintu**: dowód opiera się na
interakcji potrójnego sprzężenia kohezyjnego `(∫ ⊣ ♭ ⊣ ♯)`
z koniecznościowaniem `Box`/`Diamond`, dla której brakuje w jądrze
strukturalnego algorytmu wspólnego reduktu. Preprint Diakrisis zawiera
dowód; jądro rejestruje jawne dopuszczenie mostowe, dopóki algorytm
strukturalny pozostaje zewnętrzny.

**Gdzie wywoływane**: `verum_kernel::round_trip::canonical_form` —
gdy budżet iteracji (`CANONICALIZE_ITERATION_BUDGET = 64`) zostanie
wyczerpany, `admit_confluence_of_modal_rewrite` rejestruje
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Ścieżka awansu**: zastąpienie ciała
`admit_confluence_of_modal_rewrite` obliczaniem strukturalnego
wspólnego reduktu przenosi wcześniej dopuszczone miejsca wywołania
z `audit = {diakrisis-16.10}` do `audit = {}`, monotonicznie zawężając
granicę zaufania.

### Diakrisis 16.10 (`D_conv`) — Kanoniczny reprezentant ilorazu {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Stwierdzenie**: rozstrzygalny wybór kanonicznego reprezentanta dla
`Quotient(base, equiv)` **ściśle ograniczony do fragmentu zbieżnego
`D_conv`** (Definicja 16.3a, Twierdzenia 16.5 i 16.10).

**Ważna granica**: ten most NIE MOŻE cytować Twierdzenia 16.7.
Twierdzenie 16.7 dowodzi czegoś przeciwnego — że ogólna równoważność
`~_gauge` jest algorytmicznie nierozstrzygalna nawet dla teorii
skończenie aksjomatyzowanych (poprzez wynik Novikova–Boone'a /
Adiana–Rabina). Ogólne prezentacje skończenie aksjomatyzowane oraz
rekurencyjnie przeliczalne są odrzucane z błędem
`QuotientSelectionError::UndecidableOutsideDConv` bez modyfikowania
`BridgeAudit`.

**Warunki wstępne (`ConvergentFragmentCert`)**: `check_d_conv_membership`
oraz `admit_quotient_canonical_representative` weryfikują wszystkie trzy
wymagania Definicji 16.3a przed zarejestrowaniem
`diakrisis-16.10-dconv`:

1. `presentation` to `EquationalPresentation::GroundCongruenceClosure`
   lub certyfikowane `EquationalPresentation::ConvergentTrs` (reguły
   zorientowane, niepusty certyfikat konfluencji oraz dobrze ufundowana
   miara terminacji) — nigdy `GeneralFinitelyAxiomatized` ani
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` jest niepustym skończonym szkieletem
   obiektów dla `Syn_fin(α)`.
3. `gauge_orbit_bound` jest dodatnim skończonym górnym ograniczeniem
   dla `|Orb_D(α)|`.

**Gdzie wywoływane**: `admit_quotient_canonical_representative` oraz
ujednolicony punkt wejścia `select_quotient_representative` pod
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Świadek ogólnej równoważności cechowania {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Stwierdzenie**: poza `D_conv` ogólna równoważność `~_gauge` jest
algorytmicznie nierozstrzygalna (Twierdzenie 16.7) i co najwyżej `Σ₁`
półrozstrzygalna poprzez weryfikację jawnego skończonego certyfikatu
równoważności (Twierdzenie 16.6).

**Walidacja (`GaugeEquivalenceWitness`)**: wywołujący spoza `D_conv`
dostarczają `GaugeEquivalenceWitness` przenoszący końce `(lhs, rhs)`,
niepuste `forward_morphism` / `inverse_morphism` oraz odwracalne
świadki 2-komórek `left_round_trip_cell` / `right_round_trip_cell`
(odrzucając nieudowodnione formacje `CoreTerm::PathTy` oraz niezgodne
końce `Refl(_)` poprzez `QuotientSelectionError::InvalidGaugeWitness`
bez modyfikowania `BridgeAudit`).

**Gdzie wywoływane**: `admit_general_gauge_equivalence_with_witness` oraz
`select_quotient_representative` pod
`QuotientSelectionGate::ExplicitGaugeWitness`, rejestrując
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Jednostka i kojednostka sprzężenia kohezyjnego {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Stwierdzenie**: naturalność jednostki/kojednostki dla potrójnego
sprzężenia kohezyjnego `(∫ ⊣ ♭ ⊣ ♯)`.

**Dlaczego zablokowane na poziomie preprintu**: wymagane do redukcji
`Flat(Sharp(x))` oraz `Sharp(Flat(x))` po odpowiedniej stronie
sprzężenia. Diakrisis 14.3 zawiera dowód.

**Gdzie wywoływane**: `admit_cohesive_adjunction_unit_counit`
(niepodłączone w `canonical_form`; zarezerwowane dla przepisań
sprzężenia kohezyjnego).

### Diakrisis A-3 — Świadek τ dla reguły K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Stwierdzenie**: konstrukcja świadka `τ` dla `σ_α / π_α` w regule
naturalności `K-Eps-Mu` (Stwierdzenie 5.1 [C] / MSFS `(O-AC2)` /
Aksjomat A-3). Konkretnie: dla danego 2-funktora `M` i artykulacji `α`
skonstruuj równoważność naturalną `τ : ε ∘ M ≃ A ∘ ε`.

**Dlaczego zablokowane na poziomie preprintu**: świadkiem jest morfizm
`Code_S` połączony z naturalnością `Perform_{ε_math}` poprzez Aksjomat
A-3. Preprint zawiera pełną konstrukcję; mechanizacja w jądrze oczekuje
na realizację.

**Gdzie wywoływane**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
rejestruje `EpsMuTauWitness` (`diakrisis-A-3`) dla nieidentycznościowych
kanonicznych kwadratów naturalności po akceptacji przez rozstrzygalne
bramki strukturalne.

**Pokrycie rozstrzygalnych bramek**: bramki zachowania głębokości,
zachowania zmiennych wolnych oraz niezmienniczości β-normalizacji są
rozstrzygalne i nie wywołują mostu — obejmują one rdzeniowy fragment
rozstrzygalny oraz podprzypadki identycznościowe `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Rozszerzone odbicie Drake'a {#diakrisis-131-l4-extended-drake-reflection}

**Stwierdzenie**: odbicie Drake'a `κ_n → κ_n` na dowolnych poziomach
nieosiągalnych `n ≥ 3`, poza ciasnym ograniczeniem `κ_2` z Twierdzenia
134.T.

**Dlaczego zablokowane na poziomie preprintu**: Twierdzenie 134.T
ustanawia, że uniwersum `κ_2` jest wystarczające dla modelu `(∞,2)`-stosu;
Lemat 131.L4 rozszerza domknięcie odbicia Drake'a na wyższe poziomy wieży
`κ` poprzez wielokrokowy argument wznoszenia, który pozostaje
niezmechanizowany w jądrze.

**Gdzie wywoływane**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
dopuszcza to dla dowolnego wzniesienia obejmującego `KappaN(n)` z
`n ≥ 3` lub wielokrokowych skoków `κ_s → κ_t` przy `t > s + 1`.

## Interfejs BridgeAudit {#bridgeaudit-api}

Śladem audytowym jest `verum_kernel::diakrisis_bridge::BridgeAudit`.
Jego powierzchnia:

`BridgeAudit` jest nieprzezroczystym kolektorem audytowym z następującymi
operacjami:

| Operacja        | Efekt |
|-----------------|-------|
| `new()`         | Tworzy pusty audyt. |
| `record(bridge, context)` | Rejestruje, że `bridge` został dopuszczony w `context`. Idempotentna względem par `(bridge, context)`. |
| `admits()`      | Zwraca zarejestrowane wpisy `BridgeAdmit` w kolejności wstawiania. |
| `is_decidable()`| Zwraca `true` wtedy i tylko wtedy, gdy ślad audytowy jest pusty (nie zarejestrowano żadnych dopuszczeń mostowych). |
| `bridges()`     | Zwraca posortowane, zdeduplikowane identyfikatory `as_audit_str()` zarejestrowane w tym śladzie audytowym. |

**Niezmiennik idempotentności**: `record(bridge, ctx)` jest idempotentna
względem par `(bridge, context)`. Ten sam most wywołany z tego samego
miejsca wywołania zostaje zapisany raz.

**Niezmiennik rozstrzygalności**: `audit.is_decidable() ==
audit.admits().is_empty()`. Przebieg kończący się w ramach fragmentu
rozstrzygalnego pozostawia audyt pusty.

## Niezmiennik ścisłego wzmocnienia {#strict-stronger-invariant}

Każdy sprawdzacz rozszerzony o mosty jest **ściśle silniejszy** niż
rdzeniowy fragment rozstrzygalny:

> ∀ para `p` zaakceptowana przez rdzeniowy sprawdzacz rozstrzygalny, `p`
> jest również akceptowana przez sprawdzacz rozszerzony o mosty
> z pustym audytem (`audit.is_decidable() == true`).

Pary wymagające dopuszczenia mostowego generują **niepuste ślady
audytowe**. Granica zaufania zawęża się monotonicznie w miarę jak mosty
są zastępowane przez algorytmy strukturalne w jądrze.

## Przepływ pracy audytora {#auditor-workflow}

Zewnętrzni audytorzy używają `verum audit --bridge-admits` (JSON
w wersji schematu 1) do wyliczenia każdego twierdzenia w korpusie,
które polega na dopuszczeniu mostowym. Czysty przebieg raportuje:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Niepusty ślad zależności:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Granica eksportu obcych dowodów {#foreign-proof-export-boundary}

`verum export` obecnie **odrzuca** obce cele dowodowe (`lean`, `coq`,
`agda`, `dedukti` i `metamath`) przed utworzeniem lub modyfikacją plików
wyjściowych (kod wyjścia `106`), ponieważ dokładne tłumaczenie projektów z
zachowaniem zdań nie jest jeszcze włączone. Zobacz
[Eksport dowodów](proof-export.md), aby poznać wymagania dopuszczenia oraz
obecnie włączone cele (`typed-ir` i `owl2-fs`).

Wewnątrz komponentów renderujących `verum_codegen::proof_export` dopuszczenia
mostowe są reprezentowane jako jawne założenia na poziomie celu zamiast ukrytych
wyprowadzeń:

| Renderer docelowy | Reprezentacja dopuszczenia mostowego |
|---|---|
| Lean 4   | `axiom diakrisis_16_10 : ...` |
| Coq      | `Axiom diakrisis_16_10 : ...` |
| Agda     | `postulate diakrisis-16-10 : ...` |
| Dedukti  | `diakrisis_16_10 : ...` (symbol bez ciała) |
| Metamath | `$a` zdanie aksjomatyczne przy odpowiedniej etykiecie |

Dopóki eksport obcych dowodów nie spełni wymogu pełnego zachowania zdań i
odtworzenia w docelowym sprawdzaczu, `verum audit --bridge-admits` pozostaje
autorytatywnym śladem audytowym dla założeń mostowych.

## Awansowanie mostu do algorytmu strukturalnego {#v3-promotion-roadmap}

Gdy most Diakrisis staje się możliwy do zmechanizowania, jego awans do
algorytmu w jądrze jest zmianą lokalną:

1. Zastąp ciało `admit_<bridge>` algorytmem strukturalnym.
2. Maszyneria `BridgeAudit` pozostaje niezmieniona — każde miejsce
   wywołania, które wcześniej rejestrowało dopuszczenie, kończy się bez
   wywołania `audit.record`.
3. Przebieg `verum audit --bridge-admits` raportuje `0` dla
   rozstrzygniętego mostu.
4. Dalsze ślady audytowe oraz ewentualny przyszły eksporter obcych dowodów
   nie niosą już założenia mostowego dla tej reguły.

Granica zaufania zawęża się monotonicznie.

## Raporty audytowe {#audit-reports}

Audyt dopuszczeń mostowych emituje na standardowe wyjście JSON nadający się do
parsowania maszynowego (`schema_version: 1`), gdy zostanie wywołany z
`--format json` (z możliwością przekierowania do pliku takiego jak
`audit-reports/bridge-admits.json`). Przykład:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Użycie w CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Porównaj z punktem odniesienia; zakończ błędem, jeśli liczba któregokolwiek mostu wzrosła.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Zobacz także {#see-also}

- [Zaufane jądro](trusted-kernel.md) — dokumentacja referencyjna reguł K rdzenia
- [Uczciwość dowodów](proof-honesty.md) — audyt ciał twierdzeń w całym korpusie
- [Eksport dowodów](proof-export.md) — włączone cele eksportu, odrzucanie obcych celów dowodowych oraz granice certyfikatów
- [Aksjomaty ramowe](framework-axioms.md) — atrybucja `@framework(name, "citation")`
