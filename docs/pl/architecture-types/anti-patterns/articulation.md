---
sidebar_position: 3
title: "Ontologia granic / cyklu życia / uprawnień + higiena artykulacji CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Antywzorce ontologii granic, cyklu życia i uprawnień (AP-011..AP-026) oraz pasmo higieny artykulacji CVE (AP-033..AP-040): dopuszczalność warstw, niezmienniki graniczne, deklaracje komunikatów, uwierzytelnianie, determinizm, odmiany uprawnień, przechodniość cyklu życia, dryf deklaracji, wyrównanie fundamentów oraz dyscyplina artykulacji CVE."
slug: "/pl/docs/architecture-types/anti-patterns/articulation"
locale: "pl"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontologia granic / cyklu życia / uprawnień + higiena artykulacji CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Ta strona opisuje **24 antywzorce** pochodzące z dwóch pasm:

- **AP-011..AP-026 (16 wzorców)** — ontologia granic, cyklu życia oraz
  uprawnień. Obejmują one **ontologię uprawnień** (odmiany liniowe /
  afiniczne / relewantne / nieograniczone), **dyscyplinę graniczną**
  (deklaracje komunikatów, uwierzytelnianie, niezmienniki) oraz
  **przechodniość cyklu życia i fundamentów** (przechodnie łańcuchy
  cytowań, dryf między deklaracją a ciałem, spójność fundamentu z
  treścią).
- **AP-033..AP-040 (8 wzorców)** — higiena artykulacji CVE. Obejmują
  one sposób, w jaki komponenty `cog` *artykułują* swoje rozliczenie
  Konstruktywne / Weryfikowalne / Wykonywalne (CVE): użycie wycofanego
  cytowania, hipoteza bez planu dojrzewania, interpretacja w dojrzałym
  korpusie, podszywanie się pod obserwatora, nieograniczony audyt,
  niejawny substrat, nadmierne rozciągnięcie kotwiczenia oraz
  samoodniesienie bez jawnego świadka operatorowego.

Wzorce na tej stronie uruchamiają się na etapie **arch-check**
(predykaty dla pojedynczego komponentu `cog` nad `Shape` i
[`DiagnosticContext`](../../reference/glossary)) albo na etapie **post-arch**
(predykaty przechodnie przemierzające graf komponentów `cog`).

Każdy wpis parafrazuje predykat egzekwowany w
`crates/verum_kernel/src/arch_anti_pattern.rs`. Pełny indeks 46-wzorcowego
katalogu znajdziesz w dokumentach [Przegląd antywzorców](./overview.md) oraz
[Indeks katalogu](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `Shape.stratum ≠ MsfsStratum.LAbs`. Komponent `cog`
deklarujący `stratum: MsfsStratum.LAbs` narusza AFN-T α (twierdzenie MSFS 5.1):
warstwa fundamentu absolutnego jest z konstrukcji jednostajnie pusta.

**Dlaczego to ma znaczenie.** `LAbs` jest w hierarchii MSFS znacznikiem
„poza hierarchią”; komponent `cog`, który *deklaruje* przynależność do
`LAbs`, twierdzi coś, czemu przeczy AFN-T α. Sprawdzenie chroni
[wieżę refleksji](../../verification/reflection-tower) przed cichym
uszkodzeniem warstw.

**Naprawa.** Zmień warstwę na jedną z `{LFnd, LCls, LClsTop}` zgodnie z
rzeczywistym położeniem komponentu `cog` w przestrzeni moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Każdy
zadeklarowany w `preserves` niezmiennik `BoundaryInvariant` (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) musi być zachowany przez
implementację komponentu `cog`.

**Dlaczego to ma znaczenie.** Niezmienniki graniczne są kontraktem, który
wiąże obie strony. Granica, która *deklaruje* `AllOrNothing`, ale
dopuszcza ruch w stanie częściowym, ma niepoprawną semantykę transakcyjną
— odbiorcy w dół łańcucha polegają na dotrzymaniu tego kontraktu.

**Naprawa.** Usuń niezmiennik z `preserves` (przyznając się do
złagodzonego kontraktu) albo przebuduj ciało modułu tak, aby go
dotrzymywało (na przykład otaczając aktualizacje stanu koordynatorem lub
zatwierdzaniem dwufazowym).

---

## AP-013 — DanglingMessageType {#ap-013}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `DiagnosticContext.dangling_message_types.is_empty()`.
Każdy między­modułowy typ komunikatu wysyłany lub odbierany przez ciało
komponentu `cog` musi być zadeklarowany na liście `messages_in` lub
`messages_out` granicy.

**Dlaczego to ma znaczenie.** Niezadeklarowany ruch międzymodułowy
powoduje cichy dryf schematów: odbiorcy nie mogą zweryfikować tego, co
przekracza granicę, a audytor nie może sprawdzić zgodności między
nadawcą a odbiorcą.

**Naprawa.** Dodaj każdy typ przekraczający granicę do listy
`messages_in` / `messages_out` granicy jako zadeklarowany `MessageType`
(na przykład `MessageType.TypedMessage(name, schema_hash)` w
`core.architecture.types`) powiązany z typowanym kodowaniem `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` lub `MsgPack`;
unikaj nieuzasadnionego `RawBytes`).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (sprawdzane przez
`DiagnosticContext.network_boundaries_without_auth`). Każda granica
sieciowa musi deklarować `BoundaryInvariant.AuthenticatedFirst`.

**Dlaczego to ma znaczenie.** Ruch sieciowy bez zasady
uwierzytelnienia-przed-przetwarzaniem dopuszcza nieuwierzytelnione
polecenia przez granice zaufania. Sprawdzenie czyni uwierzytelnianie
partnera przed przetwarzaniem ładunku jawnym wymaganiem architektonicznym.

**Naprawa.** Dodaj `BoundaryInvariant.AuthenticatedFirst` do listy
`invariants` granicy i podłącz odpowiedni mechanizm uwierzytelniania
(mTLS, certyfikaty klienckie TLS, tokeny OAuth2 bearer lub tożsamości
SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `DiagnosticContext.deterministic_violations.is_empty()`.
Żadna funkcja oznaczona adnotacją `@deterministic` nie może wywoływać
prymitywów niedeterministycznych (czasu systemowego, generatora liczb
losowych, znacznika czasu `mtime` systemu plików ani kolejności sieciowej).

**Dlaczego to ma znaczenie.** Funkcje `@deterministic` wspierają
weryfikację przez odtwarzanie oraz deterministyczne testy symulacyjne
(DST): ich wynik musi być czystą funkcją danych wejściowych i ziarna
we wszystkich uruchomieniach, hostach i domenach zegara.

**Naprawa.** Usuń adnotację `@deterministic` albo wstrzyknij
niedeterministyczną zależność jawnie jako
[kontekst](../../language/context-system) (`using [Clock, Rng]`) lub
parametr i dostarczaj w testach implementację deterministyczną.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (sprawdzane przez
`DiagnosticContext.linear_capability_duplications`). Uprawnienie liniowe
(`@quantity(1)`) może zostać skonsumowane co najwyżej raz na wiązanie.

**Dlaczego to ma znaczenie.** Liniowość oznacza krotność równą 1; dwukrotne
użycie uprawnienia liniowego jest równoważne wytworzeniu nowego
uprawnienia i narusza dyscyplinę logiki podstrukturalnej stanowiącej
podstawę rozliczania zasobów w ATS-V.

**Naprawa.** Skonsumuj uprawnienie jeden raz, podnieś wiązanie z
`@quantity(1)` do `@quantity(omega)`, gdy powielanie jest dopuszczalne,
albo użyj jawnego kombinatora podziału, jeśli zasób wspiera partycjonowanie.

---

## AP-017 — OrphanCapability {#ap-017}

**Ważność:** ostrzeżenie · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (sprawdzane przez
`DiagnosticContext.relevant_capability_orphans`). Uprawnienie relewantne
zadeklarowane w `requires` musi zostać wykorzystane co najmniej raz w
ciele komponentu `cog`.

**Dlaczego to ma znaczenie.** Uprawnienia relewantne niosą kontrakt
„co najmniej raz”. Nieużywane uprawnienie relewantne sygnalizuje martwy
kod albo nieaktualną deklarację `requires`, która zawyża rzeczywiste
potrzeby komponentu `cog`.

**Naprawa.** Usuń osierocone uprawnienie z `requires` albo dodaj
brakujące miejsce jego konsumpcji w ciele modułu.

---

## AP-018 — MissingHandoff {#ap-018}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** Dla każdej kompozycji `A ⊗ B` zachodzi `B.requires ⊆ A.exposes`
(sprawdzane przez `DiagnosticContext.composition_handoff_gaps`). Każde
uprawnienie wymagane przez partnerski komponent `cog` z `composes_with`
musi być udostępnione w przekazaniu.

**Dlaczego to ma znaczenie.** Kompozycja `A ⊗ B` nie może przejść
kontroli typów, gdy partner wymaga uprawnień, których komponent wysyłający
nie udostępnia; nieodnotowane przekazania ukrywają przepływ uprawnień
przed audytorem.

**Naprawa.** Dodaj brakujące uprawnienie do `exposes` albo usuń partnera
z `composes_with` i poprowadź komunikację przez pośredni komponent `cog`,
który realizuje przekazanie.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (sprawdzane przez `DiagnosticContext.foundation_downgrades`).
Łańcuch dowodowy — bezpośredni lub przechodni — nie może po cichu
degradować fundamentu między krokami bez jawnego mostka funktorowego.

**Dlaczego to ma znaczenie.** Komponowanie z partnerem o ściśle słabszym
fundamencie po cichu degraduje dowody nośne. W przypadku przechodnim
wieloskokowy łańcuch, taki jak `Cubical → HoTT → ZFC`, może lokalnie
wyglądać wiarygodnie, a mimo to obniżać fundament w ujęciu całościowym.

**Implementacja.** Sprawdzenie działa zarówno na bezpośredniej powierzchni
krawędzi jednoskokowych, jak i w warstwie przechodniej wspieranej przez
`verum_kernel::arch_transitive::for_each_transitive_peer`. Naruszenia
pośrednie pojawiają się w `PhaseInputs.foundation_downgrades` z
`depth ≥ 2`; sprawdzający AP-019 konsumuje oba źródła. Zobacz
[Protokół audytu → Warstwa przechodniego rozwiązywania partnerów](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Naprawa.** Dodaj mostek funktorowy cytowany przez
`@framework(bridge_corpus, ...)` lub `@arch_corpus(foundation_bridges: [...])`
albo wyrównaj cały łańcuch dowodowy do zgodnego fundamentu.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (sprawdzane przez
`DiagnosticContext.time_bound_leaks`). Uprawnienie `Capability.TimeBound`
nie może zostać użyte po upływie zadeklarowanego czasu życia (TTL).

**Dlaczego to ma znaczenie.** Użycie uprawnienia ograniczonego czasowo po
jego zadeklarowanym wygaśnięciu jest odpowiednikiem błędu use-after-free
w świecie czasu życia uprawnień: wystawca założył, że prawo wygaśnie
przed wykonaniem miejsca wywołania.

**Naprawa.** Zawęź zakres wydający lub dostosuj TTL tak, aby obejmował
okno użycia, albo wydziel spóźnioną operację do osobnego komponentu `cog`,
który pozyskuje świeże uprawnienie ograniczone czasowo.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Ważność:** ostrzeżenie · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (sprawdzane przez
`DiagnosticContext.persistence_mismatches`). Deklaracja
`Capability.Persist` musi odpowiadać operacjom o semantyce trwałej.

**Dlaczego to ma znaczenie.** Deklarowanie
`Capability.Persist(PersistenceMedium.Disk(path))` (lub
`capability_persist_disk(path)`) dla zapisu do bufora w pamięci zawyża
gwarancję trwałości: kronika audytu odnotowuje trwałe utrwalenie, mimo że
stan znika po zakończeniu procesu.

**Naprawa.** Dodaj barierę trwałości (`fsync`, zatwierdzenie w bazie danych
lub dopisanie do trwałego dziennika) do operacji albo zastąp `Persist`
nietrwałym uprawnieniem, takim jak `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Wieloskokowe łańcuchy eskalacji uprawnień (takie jak
`Escalate → Persist → Network`) przez pośrednie komponenty `cog` bez
jawnego uzasadnienia na każdym skoku są odrzucane.

**Dlaczego to ma znaczenie.** Pranie uprawnień (capability laundering) to
architektoniczny odpowiednik wieloskokowej eskalacji przywilejów:
efektywne uprawnienie wykonywane na końcu łańcucha przekracza to, co
jawnie uzasadnia którakolwiek pojedyncza deklaracja.

**Naprawa.** Uczyń każdy skok podnoszący przywileje jawnym na listach
`composes_with` / `exposes` komponentu wysyłającego oraz liście `requires`
komponentu odbierającego albo zwiń łańcuch w jedno miejsce eskalacji
podlegające przeglądowi.

---

## AP-023 — FoundationForgery {#ap-023}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` musi być zgodne z korpusem aksjomatów cytowanym przez
deklaracje `@framework(...)` wewnątrz komponentu `cog`.

**Dlaczego to ma znaczenie.** Komponent `cog` deklarujący
`foundation: Foundation.Hott`, ale cytujący aksjomaty wymagające ZFC,
importuje założenia z niewłaściwego uniwersum metateoretycznego, czyniąc
lokalny korpus dowodowy niespójnym.

**Naprawa.** Wyrównaj cytowany korpus z zadeklarowanym fundamentem, zmień
`Shape.foundation`, aby pasował do cytowanego korpusu, albo wstaw jawny
mostek fundamentów.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** ontology

**Predykat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Komponent `cog` nie może
przechodnio cytować artefaktu o ściśle niższej randze cyklu życia
(naruszenie zachodzi, gdy dowolny osiągalny końcowy komponent `cog`
spełnia `lc.rank() < self_rank`). Podnosi to
[AP-009 LifecycleRegression](./classical.md#ap-009) do łańcuchów
wieloskokowych.

**Dlaczego to ma znaczenie.** Twierdzenie `[T]` cytujące warunkowe `[C]`,
które z kolei cytuje hipotezę `[H]` lub interpretację `[I]`, nadal
opiera się na nieudowodnionych fundamentach, nawet jeśli bezpośrednie
cytowanie wygląda niewinnie.

**Implementacja.** Sprawdzane przez
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
przechodzący w głąb rejestr `Session.arch_shape_registry` z ochroną przed
cyklami i limitem `MAX_TRANSITIVE_DEPTH = 32`. Regresje na głębokości 1
są wychwytywane przez AP-009; łańcuchy wieloskokowe (`depth ≥ 2`) trafiają
do `PhaseInputs.transitive_lifecycle_regressions` z zachowaną ścieżką
pośrednich komponentów `cog`.

**Naprawa.** Doprowadź każde ogniwo łańcucha co najmniej do rangi
artefaktu cytującego albo wycofaj / obniż rangę zależności cytującej.

---

## AP-025 — DeclarationDrift {#ap-025}

**Ważność:** ostrzeżenie (błąd dla niepoprawnych wpisów `consumes` w AT-5) · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `Shape == infer_shape(body(cog))` (sprawdzane przez
`DiagnosticContext.declaration_drift`), a każdy wpis w `Shape.consumes`
musi pasować do wzorca `<resource>/<positive_int> <unit>`, gdzie
`unit ∈ {bytes, ops, ms, ns}` (sprawdzane przez `check_consumes_format_v`,
emitujące `AP-025` z ważnością `Error`).

**Dlaczego to ma znaczenie.** Dryf deklaracji oznacza, że odcisk palca
`@arch_module(...)` nie zgadza się z tym, co faktycznie robi ciało modułu
— albo pomija używane uprawnienia (ukryta powierzchnia), albo deklaruje
nieużywane (nieaktualny ślad). Dowolne ciągi znaków w `consumes` psują
również dalsze rozliczanie zasobów.

**Naprawa.** Zaktualizuj `@arch_module(...)`, aby odpowiadało wywnioskowanemu
kształtowi (albo dostosuj ciało do deklaracji) i przepisz każdy wpis
`consumes` do postaci kanonicznej (na przykład `"randomness/16384 bytes"`
lub `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** ontology

**Predykat.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Każda konstrukcja specyficzna
dla fundamentu użyta w ciele musi należeć do fundamentu zadeklarowanego
dla komponentu `cog` albo do fundamentu bezpośrednio przezeń
podciągniętego (identyczność, `Mltt → Cic`, `Hott → Cubical`).

**Dlaczego to ma znaczenie.** Podczas gdy AP-023 sprawdza fałszowanie
fundamentu na poziomie relacji między deklaracją a korpusem, AP-026
wychwytuje konstrukcje z obcego fundamentu wewnątrz samego ciała modułu
(takie jak eliminatory właściwe wyłącznie dla CIC wewnątrz komponentu
`cog` zadeklarowanego jako HoTT bez mostka).

**Naprawa.** Wstaw mostek fundamentów dla danej konstrukcji, zmień
`Shape.foundation` na fundament, który ją podciąga, albo przepisz ciało
z użyciem konstrukcji natywnych dla zadeklarowanego fundamentu.

---


## Pasmo higieny artykulacji CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Pasmo higieny artykulacji CVE operacjonalizuje nośne pojęcia
[architektury CVE](../cve/overview.md):
[trzy znaczenia osi E](../cve/three-axes.md#three-senses),
[dyscyplinę artykulacji siedmiu symboli](../cve/seven-symbols.md),
[ujawnienie substratu poznawczego](../cve/overview.md#substrate-disclosure),
[granicę formalnego kotwiczenia](../cve/overview.md#anchoring-disclosure),
[terminację audytu przez zadeklarowany cel](../cve/overview.md#purpose-disclosure),
dyscyplinę rejestru L6 oraz regułę operatora i punktu stałego dla
samoodniesienia. AP-040 egzekwuje
[niezmiennik rewizji architektonicznej **R4**](../cve/architectural-revisions.md).

Wzorce z tego pasma uruchamiają się na etapie **arch-check**
(predykaty dla pojedynczego komponentu `cog` badające `Shape.lifecycle`
oraz `Shape.declarations`) albo na etapie **post-arch** (sprawdzenia
grafu i kroniki).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** cve-ah

**Predykat.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Żaden aktywny (niewycofany)
komponent `cog` nie może cytować wycofanego komponentu `[✗]`
`Lifecycle.Retracted`.

**Dlaczego to ma znaczenie.** W odróżnieniu od
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 uruchamia się
ogólnie przy regresji rangi, natomiast AP-033 uruchamia się specjalnie dla
cytowania `[✗]` niezależnie od rangi cytującego. Pole przyczyny wycofania
ma charakter nośny — ciche cytowanie niweczy rolę negatywnego przykładu w
kronice audytu zgodnie ze
[specyfikacją cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Naprawa.** Usuń cytowanie albo przeprowadź migrację do artefaktu
zastępczego wskazanego w rekordzie wycofania.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Ważność:** błąd w trybie ścisłym, inaczej ostrzeżenie · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
hipoteza `[H]` niesie strukturalne zobowiązanie do artykułowanej ścieżki
dojrzewania. Bez `@plan(...)` komponent `cog` degraduje się operacyjnie
do interpretacji `[I]` — nieujawnionego naruszyciela CVE.

**Naprawa.** Dodaj `@plan(target: "...", milestones: [...])` do komponentu
`cog` albo jawnie obniż status do `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
dojrzałe lub ścisłe korpusy nie mogą zawierać żadnych wpisów `[I]`.
Status `[I]` oznacza nieobecność wszystkich trzech osi CVE bez planu
formalizacji. Zamknij każde `[I]`, udowadniając je (`[T]`/`[C]`),
obniżając do `[H]` z `@plan(...)` albo usuwając komponent `cog`.

**Naprawa.** Zastosuj jedną z trzech powyższych transformacji zamiast
pozostawiać wpisy `[I]` w ścisłych lub dojrzałych korpusach.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** cve-ah

**Predykat.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Każda emisja oznaczona obserwatorem w kronice audytu musi mieć rejestr
asercji zgodny z zadeklarowaną rolą obserwatora.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
kolizja rejestrów między rolami obserwatorów (na przykład asercja
`EndUser` dołączona do twierdzenia o kształcie architektonicznym w
rejestrze `Auditor` lub `Architect`) wprowadza cichy defekt do kroniki
audytu. W odróżnieniu od [AP-029 MissedAdjoint](./mtac.md#ap-029):
AP-029 wykrywa niesparowane refaktoryzacje; AP-036 wykrywa niezgodności
obserwatora i rejestru w tekście kroniki.

**Naprawa.** Zawęź rolę obserwatora do takiej, która odpowiada treści
asercji, albo doprecyzuj asercję, wskazując warstwę, której dotyczy.
Jest to kryterium przeglądu artykulacji; `verum audit --bundle` nie
ustanawia uniwersalnego dowodu L6 dla tej własności.

---

## AP-037 — BoundlessAudit {#ap-037}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §14.6](../audit-protocol.md#purpose-termination),
audyt zatrzymuje się względem zadeklarowanego celu `Purpose`. Bez niego
protokół nie ma kryterium stopu i wyradza się w otwarte bez końca
szlifowanie.

**Naprawa.** Dodaj `Purpose` wewnątrz `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // lub TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // lub FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // lub DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
deklarowanie substratu poznawczego należy do higieny operacyjnej — CVE
ujawnia swój tryb analityczny zamiast przedstawiać się jako neutralna,
uniwersalna aparatura.

**Naprawa.** Dodaj `substrate` do `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... lub HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Ważność:** błąd w trybie ścisłym, inaczej ostrzeżenie · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Dziedzina CHL to `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` znajduje się **poza** dziedziną CHL.

**Dlaczego to ma znaczenie.** Zgodnie ze
[specyfikacją cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
rozszerzenie prawa CVE poza kotwiczenie Curry–Howard–Lawvere (teoria
automatów, teoria sterowania, protokoły rozproszone, systemy
funkcjonalne, projektowanie instytucjonalne) wymaga jawnej deklaracji,
aby artefakt nie dziedziczył po cichu semantyki CHL, której nie spełnia.

**Naprawa.** Podaj `anchoring` wewnątrz `ShapeDeclarations` zawsze, gdy
komponent `cog` ze statusem `Lifecycle.Theorem(...)` działa w oparciu o
niestandardowy fundament spoza CHL. Ponieważ
`verum_kernel::arch_parse::parse_foundation` akceptuje obecnie w
`@arch_module(foundation: ...)` wyłącznie sześć kanonicznych wariantów
CHL (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) i odrzuca
`CustomFoundation(...)` z błędem `ArchParseError.UnknownVariant`,
niestandardowy fundament konstruuje się programowo na `ModuleShape`
(albo cytuje przez `@framework(<corpus>, "<citation>")` obok deklaracji
atrybutu):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... lub ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Gdy używasz `@arch_module(...)` w module, którego zewnętrzny korpus leży
poza CHL, dołącz `@framework(dfa_corpus, "...")` oraz zadeklaruj
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
bezpośrednio w atrybucie.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Ważność:** błąd w trybie ścisłym, inaczej ostrzeżenie · **Faza:** arch-check · **Pasmo:** cve-ah

**Predykat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
gdzie `self_path` jest w pełni kwalifikowaną ścieżką modułu komponentu
`cog` (`DiagnosticContext.self_module_path`; wykrywanie jest pomijane,
gdy ścieżka jest pusta).

**Dlaczego to ma znaczenie.** Zgodnie z higieną artykulacji
[specyfikacji cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
każde twierdzenie o samoodniesieniu (self-X) musi zostać przeartykułowane
jako `(operator T_X, punkt stały Fix(T_X))` z cytowanym twierdzeniem z
klasy punktów stałych. Goła asercja self-X (komponent `cog` cytujący
siebie w `composes_with` lub wskazujący własną ścieżkę w uprawnieniu)
nie daje się odróżnić od niepoprawnej konstrukcji kołowej bez tego
świadka. AP-040 egzekwuje
[niezmiennik rewizji architektonicznej **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Zakres wykrywania.** Sprawdzenie bada trzy powierzchnie tekstowe:

1. `shape.composes_with` — bezpośrednie autocytowanie.
2. `shape.exposes` oraz `shape.requires` — znaczniki zasobów `Read`/`Write`
   oraz znaczniki `CustomCapability`, których tekst docelowy zawiera
   `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     zadeklarowane przez `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` zadeklarowane
     przez komponent `cog`, którego ścieżka pasuje do `<self>`.
3. Sprawdzenie działa na **poziomie tekstowym**, a nie semantycznym;
   cykle wielokomponentowe są wykrywane przez
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Naprawa.** Dodaj `declarations.self_reference: Maybe.Some(...)` do
`@arch_module(...)`, korzystając z jednego z inteligentnych konstruktorów
`FixpointClass` z `core.architecture.types` (parsowanych przez
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // lub fixpoint_class_tarski() / fixpoint_class_adamek()
            // lub fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` to rekord `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`,
którego inteligentne konstruktory wybierają twierdzenie rozliczające
istnienie (oraz jedyność tam, gdzie ma zastosowanie) punktu `Fix(T_X)`:

| Inteligentny konstruktor | `FixpointTheorem` | Kategoria i klasa endomorfizmów |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Twierdzenie cytowane przez użytkownika (wymaga `@framework(...)`) |

Komponent `cog` operatora musi mieć cykl życia ≥ `Conditional` i
rozliczać cytowane zobowiązanie klasy punktów stałych.

**Przepracowany przykład.** Komponent `cog` poprawki konstytucyjnej bez
świadka oraz ze świadkiem:

```verum
// Wyzwala AP-040 w trybie ścisłym:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // pominięto declarations
)
module synarc.governance.constitution;
```

```verum
// Dopuszczony (konstytucja jako punkt stały operatora poprawek):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Druga postać przeartykułowuje gołe samoodniesienie jako jedyny punkt
stały `synarc.governance.amendment_operator` na mocy twierdzenia Banacha
o punkcie stałym. Komponent `cog` operatora poprawek rozlicza ograniczenie
współczynnika kontrakcji; AP-040 dopuszcza komponent `cog`, ponieważ
świadek jest obecny.

---

## Zobacz też {#see-also}

- [Przegląd katalogu antywzorców](./overview.md) — strona indeksowa z
  pełną tabelą 46 wpisów oraz pasmem uczciwości dowodowej (AP-041..AP-046).
- [Rdzeń uprawnień i kompozycji (AP-001..AP-010)](./classical.md)
- [Antywzorce modalno-czasowe (AP-027..AP-032)](./mtac.md)
- [Wieża refleksji](../../verification/reflection-tower) — twierdzenie
  MSFS 5.1 stanowiące podstawę dla AP-011 (`LAbs`).
- [Trójpoziomowy model referencji](../../language/memory-model) — dyscyplina
  podstrukturalna powiązana z AP-016 `CapabilityDuplication`.
- [Przegląd CVE](../cve/overview.md) — prymitywy operacjonalizowane przez
  pasmo CVE-AH (AP-033..AP-040).
- [Protokół audytu — terminacja przez cel Purpose](../audit-protocol.md#purpose-termination)
  — dyscyplina terminacji dla AP-037.
- [Higiena artykulacji — samoodniesienie](../cve/articulation-hygiene.md#self-reference-spec)
  — dyscyplina operatora i punktu stałego leżąca u podstaw AP-040.
- [Kronika rewizji architektonicznych — domknięcie R4](../cve/architectural-revisions.md)
  — niezmiennik egzekwowany przez AP-040.
