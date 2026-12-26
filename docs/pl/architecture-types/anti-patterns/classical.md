---
sidebar_position: 2
title: "Rdzeń uprawnień i kompozycji (AP-001 .. AP-010)"
description: "Pierwsze dziesięć antywzorców ATS-V: dyscyplina uprawnień, algebra kompozycji, porządek cyklu życia, dryf fundamentów, mieszanie rejestrów, przekraczanie granic transakcji i zasobów oraz kompletność domknięcia CVE."
slug: "/pl/docs/architecture-types/anti-patterns/classical"
locale: "pl"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Rdzeń uprawnień i kompozycji (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

Pasmo 1 obejmuje dziesięć podstawowych defektów architektonicznych, które
wynikają bezpośrednio z ośmiu [prymitywów ATS-V](../primitives/overview.md)
oraz dyscypliny [domknięcia CVE](../cve/overview.md). Wzorce z tego pasma
uruchamiają się podczas **arch-check** (dla pojedynczego komponentu `cog`)
lub **post-arch** (rozwiązywanie relacji między komponentami `cog`), a każdy
z nich ma dedykowane działanie naprawcze.

Ta strona pełni funkcję dokumentacji operacyjnej: każdy wpis podaje
predykat sprawdzany w `crates/verum_kernel/src/arch_anti_pattern.rs`,
uzasadnienie znaczenia, przykładowy komunikat diagnostyczny oraz kanoniczny
sposób naprawy.

Ogólną strukturę katalogu opisuje [Przegląd antywzorców](./overview.md).
Formalizację na poziomie predykatów przedstawia dokument
[weryfikacja → bramki poprawności](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Ważność:** błąd w trybie ścisłym, ostrzeżenie w trybie miękkim · **Faza:** arch-check · **Pasmo:** core

**Predykat.** Gdy zdefiniowano `@arch_module(requires: [...])`, zachodzi
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Pominięte
pole `requires` nie jest traktowane jako puste ograniczenie; jednak po
jawnym zadeklarowaniu `requires` ciało komponentu `cog` nie może wywoływać
żadnego uprawnienia spoza tej listy.

**Dlaczego to ma znaczenie.** Deklaracje uprawnień stanowią ścieżkę audytu
architektury: komponent `cog`, który *używa* czegoś, czego nie *zadeklarował*,
tworzy niezaudytowaną powierzchnię. Audytor czytający atrybut
`@arch_module` uznałby komponent `cog` za nieszkodliwy, czemu przeczyłoby
zachowanie w czasie wykonania.

**Diagnostyka.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Naprawa.** Dodaj wywnioskowane uprawnienia do listy `requires` albo usuń
ich użycie z ciała modułu.

```verum
// Przed — ciało używa odczytu bazy danych, atrybut deklaruje tylko odczyt loggera.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Po — deklaracja zgadza się z wywnioskowaną powierzchnią uprawnień.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Uprawnienia liniowe i afiniczne (oznaczone `@quantity(1)`) muszą zostać
skonsumowane w obrębie zakresu wydającego bez wycieku poza ten zakres.

**Dlaczego to ma znaczenie.** Uprawnienia liniowe modelują zasoby, których
nie wolno powielać (jednorazowy token, uchwyt pliku wymagający zamknięcia,
autoryzacja wymagająca wykorzystania). Dopuszczenie do ucieczki poza zakres
wydający łamie kontrakt krotności — wywołujący mógłby niechcący użyć
uprawnienia podwójnie.

**Diagnostyka.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Naprawa.** Skonsumuj uprawnienie w obrębie zakresu lub zmień
`@quantity(1)` na `@quantity(omega)`, jeśli powielanie jest dopuszczalne.

---

## AP-003 — DependencyCycle {#ap-003}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** core

**Predykat.** `acyclic(composes_with_graph)`. Komponent `cog` nie może
uczestniczyć w żadnym cyklu deklaracji `@arch_module(composes_with: [...])`.

**Dlaczego to ma znaczenie.** Kompozycja architektoniczna jest lasem, a nie
dowolnym grafem. Cykl oznacza, że architektura nie ma dobrze ufundowanego
porządku konstrukcji — komponenty `cog` zależą od siebie wzajemnie bez
przypadku bazowego. Często wskazuje to na brakującą granicę protokołu,
która powinna przerwać cykl.

**Wykrywanie.** Wyzwala się przy dowolnym cyklu obejmującym dany komponent
`cog` (pętla własna albo dwa lub więcej komponentów `cog` tworzących silnie
spójną składową). Sama osiągalność *jakiejś* cyklicznej składowej dalej w
grafie **nie** wyzwala błędu — sprawdzenie pyta, czy ten konkretny `cog`
uczestniczy w cyklu, a nie czy dociera do cyklu w dalszych zależnościach.

**Diagnostyka.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Naprawa.** Przerwij cykl, wprowadzając granicę opartą na protokole
(`type ... is protocol { ... }` używany przez oba komponenty `cog`) lub
wydzielając współdzielony obszar odpowiedzialności do trzeciego komponentu `cog`.

---

## AP-004 — TierMixing {#ap-004}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Zgodność poziomów wykonania (zgodnie z `tier_compatible_with` oraz jądrowym `verum_kernel::arch::Tier::compatible_with`):

- Kompozycje w ramach tego samego poziomu są zawsze zgodne.
- `MultiTier(allowed)` jest zgodny z każdym poziomem z listy `allowed`.
- Poziom `Check` jest niezgodny z każdym poziomem wykonawczym (`Interp`,
  `Aot`, `Gpu`), ponieważ służy wyłącznie do sprawdzania typów.
- Różne poziomy wykonawcze bez jawnego mostka poziomów są niezgodne.

**Dlaczego to ma znaczenie.** Poziom 0 (`Interp`), Poziom 1 (`Aot`) oraz
Poziom 2 (`Gpu`) mają odmienną semantykę wykonania, konwencje wywołań oraz
niezmienniki środowiska uruchomieniowego. Przekraczanie granic poziomów
bez jawnego mostka narusza izolację poziomów.

**Naprawa.** Zmień `at_tier` na `MultiTier` z uwzględnieniem wywoływanych
poziomów albo dodaj jawną adnotację `@bridge_tier(from: Tier.X, to: Tier.Y)`
(parsowaną przez `verum_kernel::arch_parse::parse_bridge_tier`) opisującą
granicę przejścia między poziomami.

---

## AP-005 — FoundationDrift {#ap-005}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** core

**Predykat.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Dwa komponenty `cog` mogą się komponować tylko wtedy, gdy ich fundamenty są
takie same lub jeden jest *bezpośrednio podciągnięty (subsumowany)* przez
drugi (wyłącznie inkluzje kanoniczne: `Mltt → Cic` oraz `Hott → Cubical`).
Kompozycja między paradygmatami wymaga jawnego mostka funktorowego
cytowanego przez `@framework(bridge_corpus, ...)` lub
`@arch_corpus(foundation_bridges: [...])`.

**Dlaczego to ma znaczenie.** Fundamenty niosą założenia dotyczące siły
metateoretycznej. Komponowanie komponentu `cog` opartego na HoTT z komponentem
opartym wyłącznie na ZFC miesza odmienne dyscypliny wznoszenia uniwersów
i kumulatywności; bez mostka twierdzeń udowodnionych w jednym fundamencie
nie można cytować w drugim.

**Naprawa.** Wyrównaj fundamenty (przenieś komponowany komponent `cog` do
tego samego fundamentu) albo dodaj deklarację mostka funktorowego, która
wiernie przekłada predykaty.

---

## AP-006 — RegisterMixing {#ap-006}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Zgodnie z CVE §6.7 (antyfilozoficzny niezmiennik L6) formalne twierdzenia
nie mogą powoływać się na źródła odwołujące się do autorytetu,
fenomenologiczne, tradycyjne, interpretacyjne ani ontologiczno-deklaratywne
jako uzasadnienie nośne. Taksonomia zakazanych rejestrów to
[`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Dlaczego to ma znaczenie.** Uzasadnienie nośne dowodu formalnego musi
być strukturalne, rozliczone przez jądro lub formalnie cytowane.
Odwołanie do autorytetu („X tak powiedział”) jest defektem architektonicznym
na poziomie dowodu: nie komponuje się w ramach dyscypliny cytowań
przechodnich.

**Naprawa.** Zastąp cytowanie z zakazanego rejestru odwołaniem
strukturalnym, rozliczonym przez jądro lub formalnie cytowanym.

---

## AP-007 — TxStraddling {#ap-007}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `forall tx : Affine. !crosses_async(tx)`. Transakcja
afiniczna (utrzymywana w ramach `@quantity(1)`) nie może wykraczać poza
swój zakres asynchroniczny.

**Dlaczego to ma znaczenie.** Transakcja utrzymywana przez punkt `await`
staje się niejednoznaczna — czy zawieszone zadanie nadal trzyma blokadę
transakcji? Różne środowiska asynchroniczne odpowiadają inaczej; reguła
architektoniczna eliminuje tę niejednoznaczność przez zakaz strukturalny.

**Naprawa.** Zatwierdź lub wycofaj transakcję przed punktem `await` albo
umieść blok niosący transakcję wewnątrz `nursery { ... }`, aby współbieżność
strukturalna wymusiła zakres.

---

## AP-008 — ResourceStraddling {#ap-008}

**Ważność:** błąd · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `forall h : LinearResource. !escapes_scope(h)`.
Uchwyty plików, połączenia z bazą danych, muteksy — każdy zasób liniowy
musi zostać zwolniony w obrębie swojego zakresu wydającego (jawnie zamknięty
albo zwolniony przy wyjściu z zakresu).

**Dlaczego to ma znaczenie.** Zasoby liniowe mają niezmienniki śledzone
przez system typów: zamknięty uchwyt pliku nie powinien nadawać się do
odczytu, zwolniony muteks nie powinien być trzymany dwukrotnie. Ucieczka
zasobu poza jego zakres oznacza wyciek tych niezmienników do kontekstu,
który nie potrafi ich egzekwować.

**Naprawa.** Użyj `defer resource.close()`, aby każda ścieżka wyjścia
zwalniała uchwyt w obrębie zakresu, albo jawnie zwróć własność
wywołującemu przez `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Ważność:** błąd · **Faza:** post-arch · **Pasmo:** core

**Predykat.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Artefakt wyższej rangi nie może cytować artefaktu o randze ściśle niższej
(naruszenie zachodzi zawsze, gdy `citing.lifecycle.rank() > cited.lifecycle.rank()`).
Hierarchia rang jest stała (zgodnie z `lifecycle_rank` oraz jądrowym `verum_kernel::arch::Lifecycle::rank`):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Dlaczego to ma znaczenie.** Cytowanie przenosi siłę nośną: twierdzenie
`Theorem` `[T]` cytujące hipotezę `Hypothesis` `[H]` jest co najwyżej tak
silne jak ta hipoteza. Dokumenty aspirujące do statusu dojrzałego korpusu
nie mogą po cichu osłabiać się przez cytowanie wsteczne.

**Diagnostyka.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Naprawa.** Doprowadź cytowany artefakt przynajmniej do rangi artefaktu
cytującego albo jawnie obniż rangę artefaktu cytującego.

---

## AP-010 — CveIncomplete {#ap-010}

**Ważność:** błąd w trybie ścisłym oraz dla `Lifecycle.Theorem` (niespełnione zobowiązanie) · **Faza:** arch-check · **Pasmo:** core

**Predykat.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
oraz bezwarunkowo
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Komponent `cog` spełniający którykolwiek z tych warunków musi zadeklarować
wszystkie trzy osie domknięcia CVE:

- **C** — świadek konstruktywny (funkcja lub ścieżka konstruktora).
- **V** — strategia weryfikacji (jeden z dziewięciu szczebli drabiny `@verify(...)`).
- **E** — artefakt wykonywalny (punkt wejścia lub polecenie audytu).

W `arch_anti_pattern.rs` funkcja `check_cve_incomplete` emituje `Error`, gdy
`strict: true` (zwracając `None` dla komponentów nieścisłych), a towarzyszące
sprawdzenie domknięcia AT-2 `check_theorem_cve_required_v` emituje
`CveIncomplete` o ważności `Error` dla `Lifecycle.Theorem(…)` niezależnie od
`strict` (zob. [Cykl życia §4.1](../primitives/lifecycle.md) oraz
[Domknięcie red-team](../red-team.md)). Ponieważ `AntiPatternCode.CveIncomplete`
jest klasyfikowane jako niespełnione zobowiązanie (`is_unmet_obligation()`),
zwykła kompilacja sygnalizuje je jako ostrzeżenie z tym samym stabilnym
kodem, podczas gdy `verum arch check --strict` oraz `verum audit` traktują
je jako błąd przerywający. Warto również zauważyć, że
`@arch_module(strict: true)` wymaga wszystkich trzech osi CVE już na etapie
parsowania (`ArchParseError.MissingRequired`).

**Dlaczego to ma znaczenie.** Domknięcie CVE stanowi operacyjny kontrakt
inżynierski: każde twierdzenie posiada świadka konstruktywnego, mechanizm
weryfikacji oraz artefakt wykonywalny. Brak którejkolwiek osi oznacza, że
twierdzenie nie komponuje się w dyscyplinie CVE.

**Naprawa.** Dodaj brakujące osie — w zapisie rekordowym:

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

albo jako płaskie pola `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (oba zapisy zasilają tę samą trójkę) — **lub**
obniż cykl życia do uczciwego statusu (`Definition` / `Conditional` /
`Postulate` / `Plan` / `Hypothesis`).

---

## Zobacz też {#see-also}

- [Przegląd katalogu antywzorców](./overview.md) — strona indeksowa z pełną
  tabelą 46 wpisów oraz pasmem uczciwości dowodowej (AP-041..AP-046).
- [Ontologia granic / cyklu życia / uprawnień + higiena artykulacji CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Antywzorce modalno-czasowe (AP-027..AP-032)](./mtac.md)
- [Trzyosiowe domknięcie CVE](../cve/overview.md)
- [Prymitywy ATS-V — uprawnienia, fundament, poziom, cykl życia](../primitives/overview.md)
