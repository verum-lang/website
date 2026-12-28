---
sidebar_position: 5
title: "CVE — siedem warstw (L0 .. L6)"
description: "Te same trzy pytania CVE dają różne odpowiedzi na warstwach obiektu, dowodu, metody, fundamentu, kształtu, komunikacji i ramy. Siedmiowarstwowa stratyfikacja porządkuje bramki audytowe Verum."
slug: "/pl/docs/architecture-types/cve/seven-layers"
locale: "pl"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — siedem warstw (L0 .. L6) {#cve-seven-layers-l0-l6}

## Samozastosowanie CVE w dokumencie {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definicja stratyfikacji siedmiowarstwowej
(warstwy są zdefiniowane tutaj; rewizja przebiega przez
[kronikę rewizji architektonicznych](./architectural-revisions.md)).

Rama CVE stawia trzy pytania: *konstruktywne? weryfikowalne?
wykonalne?* Zadawanie tych pytań *temu samemu artefaktowi* na
różnych warstwach abstrakcji daje różne odpowiedzi — a warstwy
muszą być rozdzielone, aby uniknąć błędów kategorialnych.

Stratyfikacja ma znaczenie operacyjne: sprawdzenie domknięcia CVE
na jednej warstwie używa jednego zestawu narzędzi, a na innej —
innego. **Mieszanie warstw** jest typowym źródłem nieuchwytnych
defektów, które kryją się w niejasności co do tego, *na jakim
poziomie* żyje dane twierdzenie. Siedmiowarstwowy zestaw jest
**zestawem roboczym**, który zapewnia czyste rozgraniczenie między
typami artefaktów obsługiwanych przez każde narzędzie operacyjne;
zbyt zgrubne stratyfikacje mieszają klasy narzędzi wewnątrz jednej
warstwy, zbyt drobne generują duplikaty międzywarstwowe. Wybór ma
charakter operacyjny, a nie dogmatyczny; rewizja liczby warstw
jest rejestrowana w
[kronice rewizji architektonicznych](./architectural-revisions.md),
gdy systematyczne obserwacje wykażą, że obecna stratyfikacja
generuje przecieki międzywarstwowe lub duplikację narzędzi.

Verum stratyfikuje stosowanie CVE na **siedem warstw**, od L0 do
L6. Każda bramka audytowa celuje w konkretną warstwę;
`verum audit --bundle` orkiestruje skonfigurowane bramki i
rejestruje diagnostykę wykonania poszczególnych bramek bez
zlewania zobowiązań swoistych dla warstw (zob. §9 poniżej).

Niniejsza strona przedstawia siedem warstw, to, o co pyta każda
warstwa, oraz to, która bramka audytowa działa na każdej warstwie.

## 1. Siedem warstw w skrócie {#1-the-seven-layers-at-a-glance}

| Warstwa | Przedmiot pytania CVE | Przykładowe pytanie |
|---|---|---|
| **L0** | Sam obiekt — kod, wartość, treść twierdzenia | „Czy `add(2, 3) = 5` jest C-V-E?” |
| **L1** | Dowód — term dowodowy lub certyfikat | „Czy *dowód* `add(2, 3) = 5` jest C-V-E?” |
| **L2** | Metoda dowodowa — taktyka / strategia weryfikacji | „Czy użyta *taktyka* jest C-V-E?” |
| **L3** | Fundament metody dowodowej — metateoria | „Czy ZFC + 2-inacc jest C-V-E?” |
| **L4** | Kształt architektoniczny niosący dowód | „Czy `Shape` modułu `cog` jest C-V-E?” |
| **L5** | Komunikacja dowodu czytelnikowi | „Czy raport z audytu jest C-V-E?” |
| **L6** | Sama rama — CVE zastosowane do CVE | „Czy CVE jest C-V-E?” |

Każda bramka audytowa ma swoją warstwę. Łączenie werdyktu bramki z
bramkami na różnych warstwach bez normalizacji jest błędem
kategorialnym.

## 2. L0 — obiekt {#2-l0-the-object}

**Przedmiot:** artefakt, którego poprawność jest przedmiotem oceny —
ciało funkcji, wartość, treść twierdzenia, stała konfiguracyjna.

**Pytanie C:** czy artefakt ma konstruktor — czy istnieje
procedura, która go wytwarza?

**Pytanie V:** czy artefakt ma sprawdzenie — czy istnieje
procedura, która go weryfikuje?

**Pytanie E:** czy artefakt redukuje się do uruchamialnego kodu?

**Bramka audytowa na tej warstwie:** `verum check` oraz `verum verify`
działają na L0. Kontroler typów potwierdza C; silnik weryfikacji
formalnej sprawdza V; kompilator AOT potwierdza E.

**Przykład:** funkcja `@verify(formal)` w module `cog` przetwarzającym
płatności. L0 pyta: *czy ta funkcja jest zdefiniowana konstruktywnie,
sprawdzalna formalnie i kompilowalna AOT?* Kompilator odpowiada na
wszystkie trzy pytania.

## 3. L1 — dowód {#3-l1-the-proof}

**Przedmiot:** nie sam artefakt, lecz jego dowód — term dowodowy,
certyfikat dowodu, świadek uwolnienia z jądra.

**Pytanie C:** czy dowód ma konstruktywny term dowodowy?

**Pytanie V:** czy term dowodowy nadaje się do ponownego sprawdzenia?

**Pytanie E:** czy term dowodowy redukuje się do (zwykle pustego
operacyjnie, no-op) artefaktu obliczeniowego?

**Bramka audytowa na tej warstwie:** `verum audit --kernel-recheck`
przechodzi przez każdy element nadający się do ponownego
sprawdzenia przez jądro w zbiorze modułów projektu i ponownie
sprawdza jego term dowodowy względem zaufanej bazy.

**Dlaczego ta warstwa jest odrębna od L0:** funkcja może być
poprawna (L0) bez dołączonego jawnego dowodu (L1). Funkcja może
mieć dowód (C-dodatni na L1), którego jądro nie sprawdza ponownie
(V-nieobecny na L1).

## 4. L2 — metoda dowodowa {#4-l2-the-proof-method}

**Przedmiot:** *jak* dowód został wytworzony — taktyka, zaplecze
weryfikacyjne lub przeszukiwanie syntezy.

**Pytanie C:** czy taktyka jest konstruktywna?

**Pytanie V:** czy wynik taktyki da się ponownie sprawdzić
niezależnie od konkretnego silnika przeszukiwania?

**Pytanie E:** czy taktyka się wykonuje?

**Bramka audytowa na tej warstwie:** `verum audit --kernel-soundness`
sprawdza dryf listy reguł i emituje abstrakcyjne pliki modelu reguł
dla **Coq** (`kernel_soundness.v`) oraz **Lean 4**
(`KernelSoundness.lean`) w katalogu
`target/audit-reports/kernel-soundness/` (osobna flaga
`--external-prover-replay` napędza zewnętrzne dowodniki);
`verum smt-stats` odczytuje telemetrię trasowania sesji
(`smt-stats.json`) zapisywaną przez `verum build` (podpolecenia
`check` i `verify` nie wywołują obecnie `smt_stats::persist_stats`)
i raportuje liczbę celów, wyniki, zanonimizowane rozdysponowanie
strategii (`Single-engine routing`, `Parallel (thorough)`,
`Cross-validated`) oraz rozbicie według teorii.

**Dlaczego ta warstwa jest odrębna od L1:** certyfikat dowodu (L1)
może nadawać się do ponownego sprawdzenia (V-dodatni na L1)
niezależnie od tego, czy pierwotne zaplecze weryfikacyjne (E-dodatnie
na L2) jest nadal dostępne. Jeśli zaplecze przeszukiwania ulegnie
zmianie, werdykt L1 pozostaje nienaruszony, podczas gdy werdykt L2
się zmienia.

## 5. L3 — metateoria {#5-l3-the-meta-theory}

**Przedmiot:** baza metateoretyczna, w której metoda dowodowa jest
poprawna — ZFC, ZFC + N nieosiągalnych, HoTT itd.

**Pytanie C:** czy sama metateoria jest konstruktywna (na przykład
CIC) czy klasyczna (na przykład ZFC + LEM)?

**Pytanie V:** czy niesprzeczność metateorii jest dowodliwa w
silniejszym systemie?

**Pytanie E:** czy metateoria dopuszcza ekstrakcję programów?

**Bramka audytowa na tej warstwie:** `verum audit --reflection-tower`
bada cztery nazwane etapy refleksji (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) i emituje diagnostykę strukturalną
(`proof_status: "structural_only"`, `load_bearing: false`, zero
uwolnień dowodowych — dowody twierdzeń wymagają odtwarzania
związanego z treścią twierdzenia).
`verum audit --framework-axioms` wylicza każde cytowanie
`@framework(...)` do zewnętrznych korpusów.

**Dlaczego ta warstwa jest odrębna od L2:** taktyka (L2) może
używać LEM wewnętrznie; poprawność LEM jest pytaniem L3 (czy
metateoria ją dopuszcza?), a nie pytaniem L2 (czy taktyka się
wykonuje?).

## 6. L4 — kształt architektoniczny {#6-l4-the-architectural-shape}

**Przedmiot:** `Shape` z `@arch_module(...)` modułu `cog` — jego
uprawnienia, cykl życia, fundament, poziom, warstwa (stratum) i
deklaracje CVE.

**Pytanie C:** czy `Shape` jest zrealizowany konstruktywnie?

**Pytanie V:** czy architektoniczny kontroler typów dopuszcza
`Shape` względem ciała modułu?

**Pytanie E:** czy `Shape` ulega czystemu wymazaniu w czasie
kompilacji bez artefaktów czasu wykonania?

**Bramki audytowe na tej warstwie:**

- `verum audit --arch-discharges` wywołuje 20 prymitywów
  wewnętrznych (intrinsics) jądra ATS-V w `audit.rs`
  (odpowiadających 28-elementowemu wykazowi `ARCH_CLAIMS` oraz
  46-wzorcowemu katalogowi `AP-001`..`AP-046`).
- `verum audit --arch-corpus` oraz faza kompilatora `phase_ats_v`
  sprawdzają adnotowane moduły `cog` w całym projekcie względem
  podłączonego podzbioru 46-wzorcowego katalogu (deklaracje dla
  poszczególnych cogów, wywnioskowane uprawnienia, cykle krawędzi
  `mount`, sprawdzenia fundamentów/cyklu życia sąsiednich modułów
  oraz reguły uczciwości dowodowej; niepodłączone predykaty jądra
  pozostają testowane przez `arch_probe` i testy jądra).
- `verum audit --counterfactual` uruchamia pięciopunktową baterię
  poprawności kontrfaktycznej nad 11-metryczną linią bazową.
- `verum audit --adjunctions` weryfikuje cztery kanoniczne
  rozpoznawacze adiunkcji refaktoryzacyjnych.

**Dlaczego L4 jest odrębne:** L4 to miejsce, w którym zobowiązania
architektoniczne spotykają się z ciałem modułu `cog`. Przejście
sprawdzeń strukturalnych L4 potwierdza, że zadeklarowane kształty i
predykaty antywzorców są ze sobą zgodne — nie uwalnia jednak
zobowiązań dowodowych twierdzeń L0/L1, a `verum audit --bundle`
jawnie ustawia `l4_load_bearing: false` (zob. §9 poniżej).

## 7. L5 — komunikacja {#7-l5-the-communication}

**Przedmiot:** sposób zakomunikowania werdyktu czytelnikowi —
wyjście JSON audytu, tekst podpowiedzi LSP przy najechaniu,
komunikat diagnostyczny.

**Pytanie C:** czy raport daje się wytworzyć konstruktywnie?

**Pytanie V:** czy raport jest spójny wewnętrznie (poprawny
względem schematu, z powiązanymi krzyżowo polami)?

**Pytanie E:** czy raport jest wykonywalny w tym sensie, że daje się
przetworzyć przez dalsze narzędzia?

**Bramka audytowa na tej warstwie:** każda podkomenda audytu
emituje wersjonowany raport JSON w katalogu `target/audit-reports/`;
dalsi odbiorcy rozstrzygają na podstawie jawnych pól
`schema_version` oraz pól autorytetu dowodowego każdego raportu.

**Dlaczego ta warstwa ma znaczenie:** projekt może przejść
sprawdzenia L4, a mimo to wytwarzać niespójny JSON audytu
(brakujące pola, zgubione kwalifikatory zakresu). L5 wyłapuje błędy
raportowania i schematu, a nie błędy na poziomie obiektu.

## 8. L6 — sama rama {#9-l6--the-frame-itself}

**Przedmiot:** CVE zastosowane do CVE. *Czy rama CVE jest C-V-E?*

**Pytanie C:** czy ramę można zrealizować w kodzie? (Tak —
wyliczenie `Lifecycle` w Verum, dyspozytor audytu, program
uruchamiający bramki.)

**Pytanie V:** czy rama dopuszcza ponowne sprawdzenie? (Tak —
testy przypięcia międzystronnego sprawdzają zgodność wariantów,
glifów i funkcji pomocniczych między `core/architecture/*.vr` a
`crates/verum_kernel/src/arch*.rs`.)

**Pytanie E:** czy rama się wykonuje? (Tak — każda bramka
audytowa jest uruchamialną podkomendą.)

**Zarządzanie na tej warstwie:** zakazy rejestrowe L6 służą jako
kryteria przeglądu artykulacji nad twierdzeniami i kronikami
audytu, uzupełnione na poziomie systemu typów przez pasmo higieny
artykulacji CVE (`AP-033`..`AP-040`). `verum audit --bundle`
uruchamia skonfigurowaną diagnostykę wykonania (`l4_load_bearing:
false`) i nie implementuje zautomatyzowanego uniwersalnego dowodu
samozastosowania L6 (zob.
[Higiena artykulacji §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. Deklaracja nośności warstwy L4 {#9-the-l4-load-bearing-claim}

Siedem warstw opisuje odrębne zobowiązania; pomyślne zakończenie
procesu nie uwalnia ich automatycznie. `verum audit --bundle`
emituje diagnostykę wykonania związaną z uruchomieniem i ustawia
`l4_load_bearing` na `false`. Nie importuje ono ani historycznych
artefaktów jako bieżących dowodów, ani nie dowodzi uniwersalnego
twierdzenia o wszystkich warstwach korpusu. Dopuszczenie dowodu
wymaga dokładnej treści twierdzenia, założeń oraz sprawdzonego
świadka dla każdego zobowiązania. Zob.
[natywne odtwarzanie dowodów](../../tooling/native-proof-replay.md).

## 10. Dlaczego w ogóle stratyfikacja? {#10-why-a-stratification-at-all}

Naturalny zarzut: *„skoro każda warstwa zadaje te same trzy pytania,
dlaczego tego nie spłaszczyć?”* Powody są następujące:

1. **Różne werdykty na różnych warstwach.** Funkcja może być
   poprawna na L0 (ciało jest poprawne), a jednocześnie nie posiadać
   ponownie sprawdzonego certyfikatu dowodu na L1. Spłaszczenie
   zatarłoby to rozróżnienie.
2. **Różne bramki na różnych warstwach.** Dane wejściowe i
   wyjściowe każdej bramki są swoiste dla warstwy. Spłaszczona rama
   nie wiedziałaby, jak połączyć `--kernel-recheck` (L1) z
   `--arch-discharges` (L4).
3. **Różna odpowiedzialność na różnych warstwach.** L0 jest
   odpowiedzialnością programisty; L1 — weryfikatora; L3 —
   metateorii; L6 — projektanta ramy. Spłaszczenie zmieszałoby te
   odpowiedzialności.

Jak odnotowano we wprowadzeniu i zapisano w
[Defekcie 6 kroniki rewizji architektonicznych](./architectural-revisions.md#first-entry),
siedmiowarstwowa stratyfikacja jest operacyjnym **zestawem
roboczym**, a nie dogmatem: utrzymuje te klasy narzędzi i
odpowiedzialności w czystym rozdzieleniu, a liczba warstw pozostaje
rewidowalna poprzez kronikę, jeśli zaobserwuje się systematyczne
przecieki międzywarstwowe lub duplikację narzędzi.

## 11. Odwzorowanie na uniwersalną stratyfikację architektury CVE {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Deklaracje sekcji.** `FormalAnchoring`: `CurryHowardLawvere` —
> stratyfikacja uniwersalna jest ujęta w kategoriach CHL.
> `Substrate`: `AnalyticDecompositional`. `Lifecycle`: `[D]` Definicja
> (definiuje odwzorowanie; nie jest twierdzeniem).

Siedem warstw Verum powyżej stanowi **operacyjne uściślenie**
uniwersalnej siedmiowarstwowej stratyfikacji architektury CVE.
Stratyfikacja uniwersalna, stosowalna do każdego systemu wiedzy
(teorii matematycznych, korpusów naukowych, systemów prawnych,
architektur neuronowych), rozróżnia siedem klas obiektów według
poziomu abstrakcji:

| Uniwersalna warstwa CVE | Klasa obiektów | Co tu mieszka |
|---|---|---|
| **CVE-L0 — Obiekt** | konkretne twierdzenia o treści przedmiotowej | twierdzenia, definicje, programy wykonywalne ze sprawdzonymi specyfikacjami, modele fizyczne o określonych przewidywaniach, obowiązujące ustawy, wytrenowane modele o ustalonych wagach |
| **CVE-L1 — Metajęzyk** | twierdzenia O obiektach L0 | metatwierdzenia (Gödel, Tarski, Lawvere), klasyfikacje systemów formalnych, twierdzenia o niemożliwości (no-go), twierdzenia o granicach uczenia algorytmicznego |
| **CVE-L2 — Metodologiczna** | protokoły wytwarzania L0/L1 | [siedmiosymbolowa taksonomia statusów](./seven-symbols.md), higiena artykulacji, dyscyplina zadeklarowanego celu, protokoły przeglądu kodu, standardy recenzji naukowej |
| **CVE-L3 — Metametodologiczna** | dyscyplina budowania L2 | procedura rewizji architektury, kronika rewizji, specyfikacje antycypacyjne dla jeszcze nieistniejących dyscyplin |
| **CVE-L4 — Architektoniczna** | formalne zakotwiczenie samego CVE | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), niezmienniczość Yonedy, równoległe zakotwiczenia dziedzinowe (teoria automatów, teoria sterowania, protokoły rozproszone, układy funkcjonalne, projektowanie instytucjonalne) |
| **CVE-L5 — Strukturalna** | niezmienniki poziomu korpusu | odtwarzalność, antykruchość, minimalność, dostęp warstwowy, kronika audytu jako własność korpusu |
| **CVE-L6 — Antyfilozoficzna** | strukturalne zakazy rejestrowe | onto-deklaracje, odwołania tradycyjne jako uzasadnienia, odwołania fenomenologiczne, odwołania autorytatywne, gesty interpretacyjne (zob. [higiena artykulacji](./articulation-hygiene.md)) |

Obie stratyfikacje są **zgodnymi uściśleniami** tego samego prawa
architektonicznego:

| Warstwa Verum | Uniwersalna warstwa CVE, wewnątrz której działa | Relacja |
|---|---|---|
| Verum L0 (obiekt — kod, wartość, treść twierdzenia) | CVE-L0 | uściślenie konkretnego twierdzenia |
| Verum L1 (term dowodowy / certyfikat) | CVE-L0 | uściślenie konkretnego twierdzenia (dowód również jest obiektem) |
| Verum L2 (metoda dowodowa — taktyka / strategia weryfikacji) | CVE-L2 (metodologiczna) | taktyka Verum JEST protokołem metodologicznym |
| Verum L3 (metateoria) | CVE-L4 (architektoniczna) | metateoria jest częścią formalnego zakotwiczenia |
| Verum L4 (kształt architektoniczny) | CVE-L4 (architektoniczna) | zbieżność nazw: kształt Verum jest zoperacjonalizowanym prawem architektonicznym |
| Verum L5 (raport audytu) | CVE-L5 (strukturalna) | raport JEST artefaktem strukturalnym poziomu korpusu |
| Verum L6 (sama rama) | CVE-L6 (antyfilozoficzna) | zbieżność nazw: samozastosowanie CVE do siebie samego |

Obie stratyfikacje zbiegają się na warstwie L4 jako warstwie
*kształtu architektonicznego*; diagnostyka architektoniczna
poszczególnych bramek raportuje sprawdzenia kształtu L4 oddzielnie
od odtwarzania dowodów L0/L1, a `verum audit --bundle` zachowuje
`l4_load_bearing: false`, aby podsumowań diagnostycznych nigdy nie
mylono z dowodami formalnymi. Rozbieżności w innych miejscach są
konwencjami prezentacyjnymi, a nie niezgodnością architektoniczną.

W większości prac inżynierskich nad Verum słownictwem operacyjnym
jest stratyfikacja lokalna; w międzydziedzinowych pracach nad
architekturą CVE (na przykład przy stosowaniu CVE do systemu wiedzy
spoza Verum) kanoniczne jest odwzorowanie uniwersalne.

## 12. Własne podwarstwy L0..L7 systemu ATS-V — wyjaśnienie {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V używa *wewnętrznych podwarstw* L0..L7 (na przykład L0 —
prymitywy architektoniczne, L1 — adnotacje poziomu `cog`, L2 —
sprawdzenia między modułami `cog`, L3 — wzorce katalogowe, ...),
aby uporządkować własną implementację. Te podwarstwy żyją *w
całości wewnątrz* CVE-L4 — stanowią granularność poziomu
implementacyjnego dla warstwy kształtu architektonicznego.

Konflikt nazw rozstrzyga się przez prefiks:

- Gdy mowa o uniwersalnej ramie CVE, poprzedzaj prefiksem
  `CVE-Ln`: CVE-L0, CVE-L4, CVE-L6.
- Gdy mowa o stosie weryfikacji Verum (podstawowa stratyfikacja
  niniejszej strony), poprzedzaj prefiksem `Verum-Ln`: Verum-L0,
  Verum-L4 (odpowiada CVE-L4 także z nazwy).
- Gdy mowa o wewnętrznej organizacji ATS-V (podwarstwach wewnątrz
  Verum-L4 = CVE-L4), poprzedzaj prefiksem `ATS-V-Ln`: ATS-V-L0,
  ATS-V-L4.

Dokumentacja mieszająca te konwencje bez prefiksu kwalifikuje się
do sprawdzenia higieny artykulacji L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
w paśmie higieny artykulacji CVE (`CveAh`).

## 13. Odsyłacze krzyżowe {#13-cross-references}

Znaczniki relacji zgodnie z konwencją wprowadzoną w
[three-axes §5](./three-axes.md#5-cross-references):

- *rama:* [Przegląd CVE](./overview.md) — uniwersalne prawo
  architektoniczne CVE.
- *rama:* [Trzy osie](./three-axes.md) — osie C/V/E, które ta
  stratyfikacja porządkuje.
- *uściślenie:* [Siedem konfiguracji](./seven-configurations.md)
  — tablica prawdy specjalizująca te same osie.
- *uściślenie:* [Siedem kanonicznych symboli](./seven-symbols.md)
  — taksonomia glifów specjalizująca te same osie.
- *specjalizacja:* [Higiena artykulacji](./articulation-hygiene.md)
  — dyscyplina zakazów rejestrowych CVE-L6 na najwyższej warstwie.
- *operacjonalizacja:* [Protokół audytu](../audit-protocol.md)
  — mechanizm uruchamiania bramek łączący diagnostykę z różnych
  warstw.
