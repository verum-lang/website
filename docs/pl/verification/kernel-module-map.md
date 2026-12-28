---
sidebar_position: 5
title: "Mapa modułów jądra — inwentarz zaufanej infrastruktury"
description: "Każdy moduł w pakiecie verum_kernel, jego zadanie, zakres powierzonego mu zaufania oraz sposób wykorzystania przez bramki audytu."
slug: "/pl/docs/verification/kernel-module-map"
locale: "pl"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Mapa modułów jądra {#kernel-module-map}

Pakiet `verum_kernel` zawiera weryfikatory dowodów, mechanizmy wnioskowania,
rejestry metadanych oraz audyty diagnostyczne. Przynależność do tego pakietu nie
nadaje każdemu modułowi uprawnień dowodowych. Niniejsza mapa rozróżnia ich role;
przegląd zaufania musi śledzić konkretną ścieżkę dopuszczenia zastosowaną przez
dany certyfikat.

Przegląd architektury warstwowej znajduje się w dokumencie
[Zaufane jądro](./trusted-kernel.md). Bramki audytu korzystające z tych modułów
opisano w dokumencie
[Protokół audytu](../architecture-types/audit-protocol.md).

---

## Szybki start {#quick-start}

Sklasyfikuj warstwową granicę zaufania Verum pomiędzy nieredukowalnym rdzeniem jądra a warstwą audytu różnicowego:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Inspekcja kontekstu typowania w Verum {#inspecting-a-typing-context-in-verum}

W bibliotece standardowej typ `core.verify.kernel_soundness.judgment.Context` jest właścicielem uporządkowanej sekwencji powiązań nazw i typów. Pusty kontekst tworzy się za pomocą `Context.new()` i rozszerza przez `bind`. Gdy dwa powiązania współdzielą nazwę, `context_lookup` pożycza najnowszy typ. Brakująca nazwa daje `Maybe.None`. `context_length` zlicza każde powiązanie, włącznie z tymi przysłoniętymi. Funkcja `core_term_head` służy do inspekcji zewnętrznej postaci pożyczonego termu, podczas gdy kontekst zachowuje swój ładunek.

## 1. Warstwa zaufania A — nieredukowalny rdzeń {#1-trust-layer-a-the-irreducible-core}

Minimum, któremu trzeba zaufać w kwestii poprawności (soundness):

| Moduł | Rola |
|-------|------|
| `proof_checker` | Weryfikator Π/Σ/Id, typów indeksowano-indukcyjnych pierwszego rzędu oraz przezroczystego `Let` (17 reguł) oparty na podstawianiu: dwukierunkowe `infer` / `check`, obsługa uniwersów, `whnf` ograniczone paliwem (fuel) oraz podstawianie unikające przechwycenia zmiennych. |
| `proof_checker_nbe` | Weryfikator normalizacji przez ewaluację (NbE) wykorzystujący domknięcia oraz cytowanie indeksowane poziomami. Zob. [testowanie różnicowe](./two-kernel-architecture.md), aby zapoznać się ze sprawdzeniami zgodności dla dostarczonych sądów. |
| `proof_checker_meta` | Operacje podnoszenia uniwersów, w tym `shift_universes` i `shift_universes_in_context`. Przekształcenie termu nie dowodzi twierdzenia o samospójności. |
| `support` | Wspólna rodzina normalizatorów `CoreTerm` (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` na bazie sterownika ograniczonego przez `NORMALIZE_STEP_LIMIT`), unikające przechwycenia `substitute`, `definitional_eq` / `definitional_eq_with_axioms` oraz walidatory kopert `replay_smt_cert` / `replay_smt_cert_with_obligation` działające w trybie fail-closed (które walidują schemat/skrót koperty i zwracają `Err(KernelError::UnsupportedSmtCertificate)`). Operacje kofibracji i przedziałów znajdują się osobno w `cofibration.rs` oraz `interval.rs`. |
| `term` | Typ danych `CoreTerm` — reprezentacja termu dowodowego. 32 konstruktory obejmujące `Var` / `Constructor` / `Universe` / Π / Σ + konstrukcje kubiczne (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + typy uściślające + ilorazy (`Quotient` / `QuotIntro` / `QuotElim`) + typy indukcyjne (`Inductive` / `Elim`) + kopertę SMT (`SmtProof`) + aksjomaty ramowe + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Kontekst typowania (`Context`) + atrybucja aksjomatów ramowych (`FrameworkId`). Powierzchnia: `extend` / `lookup` / `depth`; każdy zarejestrowany aksjomat nosi identyfikator `FrameworkId`, dzięki czemu `verum audit --framework-axioms` może wyliczyć pełny zbiór zewnętrznego zaufania. |
| `errors` | `CheckError` / `KernelError` — powierzchnia błędów jądra. |
| `verdict` | Kanoniczny `VerificationVerdict`, w tym `StructuralOnly`. Agregacja zachowuje zobowiązania strukturalne; nie mogą one stać się rozliczonymi dowodami poprzez połączenie z niepowiązanymi zaakceptowanymi sądami. |
| `canonical_battery` | Kanoniczna bateria 24 certyfikatów — jedyne źródło prawdy współdzielone przez `verum audit --differential-kernel` (N-jądrowe w tym samym procesie) oraz `--differential-lean-checker` (Rust ↔ Lean). Każdy `CanonicalCert` przenosi własne `expected_outcome` (brak równoległej tabeli wyszukiwania). |
| `equivalence` | Alpha-równoważność nazwanej składni `CoreTerm`, porównująca nazwy związane według pozycji bindera, włącznie z przysłanianiem leksykalnym, przy zachowaniu tożsamości nazw wolnych. |
| `antichain` | Współdzielona kanonizacja (`minimal`) dla skończonych dystrybutywnych postaci normalnych krat używanych przez algebry przedziałów i kofibracji. |
| `record_telescope` | Nazwane operacje na rekordach elaborowane do zwykłych reguł Σ jądra poprzez uporządkowane podstawianie i plany częściowego zapisu. |

Przenośna natywna ścieżka dopuszczenia w `verum_proof` używa weryfikatorów opartych
na podstawianiu i normalizacji dla dokładnego sądu. Certyfikacja kodu źródłowego
dodaje do tej ścieżki parser oraz elaborator uwzględniający zakresy. Inne reguły
`CoreTerm`, adaptery solverów i manifesty rozruchowe mają odrębne zobowiązania
zaufania; powołanie się na natywny weryfikator nie dowodzi poprawności tych adapterów.

---

## 2. Warstwa zaufania B — warstwa różnicowa i rejestru {#2-trust-layer-b-the-differential-and-registry-layer}

| Moduł | Rola |
|-------|------|
| `differential` | Środowisko do testowania różnicowego jąder — uruchamia każdy certyfikat na każdym zarejestrowanym jądrze. |
| `differential_fuzz` | Fuzzer mutacyjny oparty na własnościach dla rejestru jąder (11-wariantowa gramatyka mutacji). |
| `kernel_registry` | Cecha rejestru N-jądrowego `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algorytm C) + agregator `verify_all` wytwarzający `AgreementVerdict`. |

Moduły te uwidaczniają zaufanie do *implementacji jądra* w czasie audytu
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Warstwa zaufania C — rejestr audytu i metapoprawność {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Moduł | Rola |
|-------|------|
| `zfc_self_recognition` | Rejestr audytu 7 reguł `KernelRuleId` + rozkład per reguła na ZFC + liczbę nieosiągalną. |
| `reflection_tower` | Zadeklarowane ślady i skończona diagnostyka refleksji; `StructuralOnly`, brak rozliczenia dowodu ([wieża refleksji](./reflection-tower.md)). |
| `reflection` | Prymitywy refleksji na metapoziomie (kodowanie Gödla, refleksja termów). |
| `godel_coding` | Numeracja Gödla do manipulacji dowodami na metapoziomie. |

Moduły te porządkują zamierzoną metateorię i jej diagnostykę. Skończona próbka,
zadeklarowany ślad kardynalny ani wpis bibliograficzny nie stanowią dowodu
wskazanego twierdzenia matematycznego. W szczególności rejestr ten nie ustanawia
obejścia twierdzeń Gödla o niezupełności.

---

## 4. System typów architektonicznych (ATS-V) {#4-architectural-type-system-ats-v}

| Moduł | Rola |
|-------|------|
| `arch` | Sześć prymitywów architektonicznych najwyższego poziomu — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (relacje kompozycji znajdują się w `arch_composition`, a klasyfikacja warstw MSFS w `MsfsStratum`). |
| `arch_parse` | Parser `@arch_module(...)` nazwanych argumentów → `Shape`. |
| `arch_phase` | Faza sprawdzania typów architektonicznych — faza sprawdzania typów architektonicznych wpięta w potok kompilatora. |
| `arch_anti_pattern` | Katalog 46 antywzorców (`ATS-V-AP-001`..`ATS-V-AP-046`) ze stabilnymi kodami błędów obejmującymi architekturę strukturalną, MTAC, higienę artykulacji oraz uczciwość dowodową. |
| `arch_composition` | Algebra kompozycji `Shape ⊗ Shape`. |
| `arch_corpus` | Niezmienniki korpusu między pakietami cog (wykrywanie cykli, przechodnia regresja cyklu życia). |
| `arch_mtac` | Prymitywy modalno-temporalnego rachunku architektonicznego (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Wykonywalne sondy kontrprzykładów — po jednej falsyfikowalnej sondzie `Shape` + `DiagnosticContext` dla każdego kodu z wykazu antywzorców. |
| `arch_rows` | Algebra wierszy zdolności ukierunkowana na wnioskowanie (krata bez elementu największego `⊤`, iloczyn proweniencji, kompozycja `carry(T)` oraz sprawdzenia przepływu domenowego). |
| `arch_counterfactual` | Silnik wnioskowania kontrfaktycznego + ekstrakcja metryk. |
| `arch_adjunction` | Analizator sprzężeń do refaktoryzacji (4 kanoniczne sprzężenia). |
| `arch_yoneda` | Weryfikator równoważności Yonedy zgodnie ze specyfikacją ATS-V §20.7. |
| `arch_capability_inference` | Ontologia uprawnień (capabilities) — mechanizm rozwiązywania wywołań prymitywów → `Capability`, zasilający `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Przechodnie przechodzenie grafu równorzędnych węzłów na potrzeby wieloskokowych sprawdzeń ATS-V (AP-019 FoundationDowngrade itd.). |

Dokumentacja powierzchniowa znajduje się w dziale
[Architektura jako typy](../architecture-types/index.md).

---

## 5. Cele weryfikacji i dyspozytory {#5-verification-goals-dispatchers}

| Moduł | Rola |
|-------|------|
| `verification_goal` | Zunifikowany typ `VerificationGoal` — jednolita powierzchnia weryfikacji obejmująca kontrakty funkcji, zdania twierdzeń oraz predykaty typów uściślających. |
| `separation_logic` | Prymitywy logiki separacji świadomej sterty — powierzchnia weryfikacji dla programów stanowych ([logika separacji](./separation-logic.md)). |
| `cert` | Niezaufana koperta solvera `SmtCertificate` (wersjonowana schematem, przenosząca nieprzejrzyste bajty śladu oraz skrót zobowiązania). `replay_smt_cert` waliduje metadane koperty i odrzuca wszystkie rozpoznane koperty błędem `KernelError::UnsupportedSmtCertificate`, ponieważ nieprzejrzystym śladom solvera brakuje sprawdzonej rekonstrukcji dowodu; automatyczne solvery nie są przez tę kopertę usuwane z TCB. |
| `intrinsic_dispatch` | Dyspozycja diagnostyki intrinseków. Wyliczone flagi i cytowania wytwarzają dowody strukturalne; nie dowodzą twierdzenia wskazanego przez adnotację. |
| `inductive` | Rejestracja typów indukcyjnych + przejście ścisłej dodatniości (`K-Pos`). |
| `infer` | Mechanizm wnioskowania o typach dla szerszej powierzchni jądra. |

---

## 6. Infrastruktura kategorialna i kubiczna {#6-categorical-and-cubical-infrastructure}

Znaczna część jądra dostarcza prymitywy ∞-kategorialne i kubiczne
wykorzystywane przez korpusy dowodowe. Każdy moduł odpowiada nazwanej
strukturze matematycznej:

| Moduł | Struktura matematyczna |
|-------|------------------------|
| `adjoint_functor` | Twierdzenie o funktorze sprzężonym (HTT 5.5.2.9 / Special AFT) — reguła algorytmiczna jądra V0 konstruująca pary sprzężone L ⊣ R z warunków zbioru rozwiązań. |
| `cartesian_fibration` | Rozwłóknienia kartezjańskie / kokartezjańskie (HTT 3.1) + prostowanie / rozprostowywanie (Straightening / Unstraightening, HTT 3.2.0.1) — algorytmiczne reguły jądra. |
| `cofibration` | Kubiczny rachunek kofibracji — zawieranie przedziałów i algebra formuł ścian. |
| `factorisation` | Systemy faktoryzacji w (∞,1)-kategoriach — algorytmiczna reguła jądra V0 (HTT 5.2.8). |
| `grothendieck` | ∞-konstrukcja Grothendiecka (HTT 5.1.4) — algorytmiczna reguła jądra. |
| `infinity_category` | Natywna infrastruktura (∞,n)-kategorialna jądra. |
| `infinity_topos` | Infrastruktura (∞,1)-toposów — algorytmiczna reguła jądra (Lurie HTT 6.1). |
| `interval` | Wolna algebra przedziałów De Morgana (`IntervalLiteral` / `IntervalExpr`), odrębna od kofibracji końcowych i termów uniwersów fibrujących. |
| `limits_colimits` | Granice i kogranice w (∞,1)-kategoriach — algorytmiczna reguła jądra (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bikategoria ułamków Pronka (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Podkategorie refleksyjne (HTT 5.2.7) — algorytmiczna reguła jądra. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Wyprowadzone ścisłe reguły `Glue` na ścianie całkowitej lub skończonym pokryciu częściowym (`GlueCover`), w tym wyspecjalizowana projekcja pól `Equiv<T, A>` i jednowspółrzędniowe podstawienie przedziałowe. |
| `truncation` | n-obcięcie τ_{≤n} dla (∞,1)-kategorii — algorytmiczna reguła jądra V0 (HTT 5.5.6). |
| `universe_ascent` | Reguła jądra spójności kategorialnej `K-Universe-Ascent` + `UniverseTier` — weryfikuje, czy aplikacje metaklasyfikatorów `M_stack(α)` poprawnie wznoszą się w hierarchii uniwersów. |
| `whitehead` | Kryterium Whiteheada dla (∞,n)-równoważności — algorytmiczna reguła jądra V0 (uogólnione HTT 1.2.4.3). |
| `yoneda` | Zanurzenie Yonedy + ∞-rozszerzenia Kana — algorytmiczne reguły jądra. |

Moduły te odwołują się do opublikowanej literatury matematycznej; ich zawartość
jest dopuszczana pod znacznikami `@framework(...)` widocznymi dla
[audytu aksjomatów ramowych](./framework-axioms.md).

---

## 7. Adaptery poprawności {#7-soundness-adapters}

| Moduł | Rola |
|-------|------|
| `axiom` | Konstruktor `CoreTerm::Axiom` — jedyna ścieżka od zewnętrznego cytowania do termu sprawdzalnego przez jądro. |
| `framework_citation` | `@framework(name, "...")` → warstwa danych `FrameworkCitation` + kolektor manifestów. |
| `accessibility` | Adámek-Rosický 1.26 — algorytmiczne domknięcie na λ-filtrowane kogranice kategorii κ-dostępnych (drugi nośny punkt zwrotny MSFS po konstrukcji Grothendiecka HTT 5.1.4; odblokowuje krok 4 β-części MSFS §6.1 oraz konstrukcję lematu 10.3 (ι, r) opartą na AR-AFT). |
| `foundation_profile` | Wyliczenie `FoundationProfile` — 10 wariantów obejmujących rodzinę ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), rodzinę MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` oraz `Cic`. Steruje klasyfikacją podstaw logicznych per korpus + filtrowaniem audytowym. |
| `foreign_system` | Wyliczenie `ForeignSystem` — jedyne źródło prawdy dla 7 zewnętrznych systemów dowodowych, do których Verum eksportuje lub względem których ponownie sprawdza (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Rejestruje jawnie przyjęte wyniki pomostowe w `BridgeAudit` dla odbiorców pomocniczych procedur konwersji dwukierunkowej i spójności. |
| `eps_mu` | Sprawdza warunki na dostarczonych termach artykulacji i urzeczywistnienia (enactment). Ogólny świadek τ pozostaje założeniem pomostowym. Inwentarz schematów pomija więc ogólną regułę typowania `K_Eps_Mu`. |
| `depth` | Świadkowie głębokości M-iteracji dla rodziny uściśleń — zarówno `m_depth` (o wartościach skończonych, Diakrisis T-2f*, używane przez bazowe `K-Refine`), jak i `m_depth_omega` (o wartościach porządkowych przez prefiks postaci normalnej Cantora poniżej ε₀, twierdzenie 136.T o stratyfikacji pozaskończonej, używane przez `K-Refine-omega`). |

### 7a. Podmoduł `soundness/` {#7a-the-soundness-submodule}

Podmoduł `soundness/` zawiera emitery modeli reguł dla zewnętrznych asystentów
dowodzenia. Są one odrębne od natywnej certyfikacji kodu źródłowego. Wygenerowany
model może przyjąć własne reguły typowania, postulować wynik albo dowieść
stwierdzenia o uproszczonej reprezentacji; sama akceptacja przez zewnętrzny
asystent dowodzenia nie ustanawia poprawności implementacji Verum ani
zgodności z oryginalnym twierdzeniem korpusu. W skład wchodzą moduły:

| Moduł | Rola |
|-------|------|
| `soundness::mod` | Jest właścicielem kanonicznego inwentarza statusów reguł, zarejestrowanych założeń IOU oraz sprawdzeń dryfu. Osobno rejestruje natywne odrzucenia i brakujące sądy modelu. |
| `soundness::lean` | Emituje obsługiwane abstrakcyjne schematy `Typing` oraz dowody ich konstruktorów w języku Lean. |
| `soundness::coq` | Emituje obsługiwane abstrakcyjne schematy `Typing` oraz dowody ich konstruktorów w języku Coq. |
| `soundness::isabelle` | Emituje dowód dla fragmentu strukturalnego obejmującego zmienne, uniwersa, funkcje zależne i pary zależne. |
| `soundness::agda` | Emituje inwentarz reguł w Cubical Agda. Artefakt rejestruje cytowania i pominięcia oraz nie dostarcza dowodów typowania. |
| `soundness::discharge_status` | Definiuje osobny `DischargeStatus` używany przez manifesty rozruchowe oraz manifesty poświadczania generacji kodu. |
| `soundness::kernel_v0_manifest` | Tabela weryfikatora manifestu `kernel_v0` (10 reguł rozruchowych: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Mechanizm rozwiązywania zależności. Raportuje `dependencies_resolved` osobno od `proof_status` i `unverified_theorems`; nie sprawdza typowania aplikacji dowodów. |
| `soundness::corpus_export` | Serializator korpusów w podziale na podstawy logiczne. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Translatory AST → wyrażenie / skrypt taktyk dla poszczególnych podstaw logicznych. |

`verum audit --trust-extension-report` klasyfikuje reguły w `canonical_rules()`
jako `Proved`, `UnverifiedFrameworkReference`, `Admitted`, `Unsupported` lub
`ModelUnavailable`. Klasyfikacja `Proved` dotyczy abstrakcyjnego schematu reguły.
[Aksjomaty ramowe](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Poświadczanie generacji kodu {#8-codegen-attestation}

| Moduł | Rola |
|-------|------|
| `codegen_attestation` | Manifest rozliczania w jądrze per przebieg generacji kodu (twierdzenia symulacyjne w stylu CompCert). |

Bramka audytu `verum audit --codegen-attestation` przechodzi przez
niezmiennik każdego przebiegu generacji kodu.

---

## 9. Infrastruktura taktyk i dowodów {#9-tactic-proof-infrastructure}

| Moduł | Rola |
|-------|------|
| `tactic_elaborator` | Elaboracja taktyk do termów dowodowych — łączy ciała dowodów Verum (bloki `proof { ... }`) z możliwymi do sprawdzenia przez jądro wartościami `Certificate` poprzez `CoreTerm`. |
| `tactics_industrial` | Infrastruktura taktyk klasy przemysłowej — produkcyjne taktyki (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) zamykające podcele za pomocą procedur decyzyjnych lub rekursji strukturalnej, **nie** przez delegację do SMT. |
| `proof_tree` | `KernelProofNode` + fundament odtwarzania drzew dowodowych na potrzeby konsumpcji w formatach natywnym dla Verum, kanonicznym oraz ALETHE. |
| `proof_view` | Interaktywny eksplorator stanu dowodu — bieżąca powierzchnia do krokowego przechodzenia przez drzewo wnioskowania jądra. |
| `mechanisation_roadmap` | Manifesty planu mechanizacji HTT + Adámek-Rosický — algorytmiczna reguła jądra V0 wyznaczająca trajektorię od cytowanych założeń (`admit`) do pełnych rozliczeń sprawdzanych przez jądro. |

---

## 10. Konwersje dwukierunkowe i międzyformatowe {#10-round-trip-cross-format}

| Moduł | Rola |
|-------|------|
| `round_trip` | Porównuje dostarczone termy poprzez operacje na formie strukturalnej i kanonicznej. `check_round_trip_v2` rejestruje używane założenia pomostowe. Inwentarz schematów pomija ogólną regułę typowania `K_Round_Trip`. |
| `cross_format_gate` | Międzyformatowa twarda bramka CI — macierz pokrycia śledząca, które dowody eksportują się do którego asystenta dowodzenia, ujawniająca luki w potoku audytu. |

Moduły te rejestrują sprawdzenia translacji i pokrycia. Publiczna granica
dopuszczenia [eksportu dowodów](./proof-export.md) pozostaje odrębna: stratny
eksport twierdzeń obcych jest odrzucany zamiast emitowania go jako certyfikatu.

---

## 11. Wydajność i pamięć podręczna {#11-performance-caching}

| Moduł | Rola |
|-------|------|
| `normalize_cache` | `NormalizeCache` — memoizacja oparta na DashMap dla `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` indeksowana stabilnym skrótem strukturalnym; szybka ścieżka `definitional_eq`. |
| `ordinal` | Natywna arytmetyka porządkowa dla jądra — postać normalna Cantora z rozszerzeniami o wielkie liczby kardynalne; wykorzystywana przez mechanizm głębokości modalnej (`depth::m_depth_omega`) oraz wieżę refleksji. |

---

## 12. Punkt wejścia biblioteki {#12-the-library-entry-point}

| Moduł | Rola |
|-------|------|
| `lib` | Plik `lib.rs` pakietu — reeksportuje publiczne API oraz kod integracyjny (stała `KERNEL_RULE_NAMES`, reeksport `KernelProofNode` w publicznym API, funkcja pomocnicza `record_inference` itd.). |

---

## 13. Podsumowanie liczby modułów {#13-module-count-summary}

```text
Warstwa A — nieredukowalny rdzeń i składnia rdzeniowa : 12 plików
Warstwa B — różnicowa / rejestru                     :  3 pliki (w tym KernelV0Kernel w kernel_registry.rs)
Warstwa C — metapoprawność                           :  4 pliki
ATS-V                                                : 14 plików (w tym arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Cele weryfikacji / dyspozytory                       :  6 plików
Infrastruktura kategorialna i kubiczna               : 19 plików (16 głównych + 3 pliki w total_glue/)
Adaptery poprawności                                 : 20 plików (8 głównych + 12 plików w soundness/)
Poświadczanie generacji kodu                         :  1 plik
Taktyki / drzewo dowodu                              :  5 plików
Konwersje dwukierunkowe / międzyformatowe            :  2 pliki
Wydajność / pamięć podręczna                         :  2 pliki
Punkt wejścia biblioteki                             :  1 plik (lib.rs)
                                                     ──────────
                                                       89 plików .rs łącznie
```

Nieredukowalny rdzeń warstwy A (`proof_checker.rs` + wspierający sterownik
`support.rs`, z którego każda reguła jądra korzysta na potrzeby normalizacji i
równości definicyjnej) stanowi bazę zaufaną czytelną dla audytora. Wszystko inne
albo odwołuje się do warstwy A, albo konsumuje jej wynik. Polecenie
`cargo test -p verum_kernel --lib` utrzymuje rozbudowany zestaw testów
bibliotecznych oraz testów integracyjnych na tej granicy.

---

## 14. Odsyłacze {#14-cross-references}

- [Zaufane jądro](./trusted-kernel.md) — trójwarstwowa architektura reguł.
- [Architektura trójjądrowa](./two-kernel-architecture.md) — warstwa B.
- [Wieża refleksji](./reflection-tower.md) — warstwa C.
- [Logika separacji](./separation-logic.md) — powierzchnia użytkownika modułu
  `separation_logic`.
- [Aksjomaty ramowe](./framework-axioms.md) — inwentarz cytowań wykorzystujący
  `framework_citation`.
- [Architektura jako typy](../architecture-types/index.md) — moduły `arch_*`.
- [Protokół audytu](../architecture-types/audit-protocol.md) — bramki
  wykorzystujące wszystko powyższe.
