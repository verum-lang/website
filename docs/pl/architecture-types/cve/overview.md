---
sidebar_position: 1
title: "CVE — Konstruktywne / Weryfikowalne / Wykonywalne"
description: "Uniwersalna rama poprawności stosowana przez Verum do każdego zdania logicznego: typów, twierdzeń, kształtów architektonicznych i dowodów."
slug: "/pl/docs/architecture-types/cve"
locale: "pl"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Konstruktywne / Weryfikowalne / Wykonywalne {#cve-constructive-verifiable-executable}

## Samozastosowanie CVE w dokumencie {#document-cve-declarations}

Niniejsza strona sama w sobie jest artefaktem CVE-L0 podlegającym
dyscyplinie, którą dokumentuje. Zgodnie z
[§4.3 Zakończenie audytu](#purpose-disclosure) strona jawnie
deklaruje swój cel i progi, tak aby jej własny audyt się
zakończył:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // każde pojęcie zdefiniowane jawnie
        v_min: CveThresholdV.NamedCertification, // przechodzi budowanie witryny i bramki walidacyjne
        e_min: CveThresholdE.StructurallyReady,  // strona jest gotowa do wdrożenia i odczytu w witrynie
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulat prawa architektonicznego CVE
(niniejsza strona **formułuje** prawo; prawo jest **stosowane**
przez kolejne strony i operacjonalizowane przez
[pasmo CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **K**onstruktywne / **W**eryfikowalne / **W**ykonywalne (ang.
**C**onstructive / **V**erifiable / **E**xecutable) — to
uniwersalna rama poprawności, którą Verum stosuje do każdego
zdania logicznego, jakie system może przenosić. Nie jest to cecha
specyficzna dla Verum; jest to *metadyscyplina*, którą język
importuje, stosuje do siebie rekurencyjnie i wykorzystuje do
wyrażenia granicy zaufania każdego artefaktu w jednej, maszynowo
czytelnej postaci.

Motywująca intuicja jest następująca: w odniesieniu do każdego
twierdzenia wartego sformułowania warto zadać trzy pytania.

1. **Czy istnieje konstruktor?** — czy istnieje procedura, która
   wytwarza instancję tego, co jest postulowane (świadek, term
   dowodowy, wartość)?
2. **Czy istnieje sprawdzenie?** — czy istnieje efektywna
   procedura, która dla zadanego kandydata rozstrzyga, czy jest
   on rzeczywiście instancją?
3. **Czy to się wykonuje?** — czy konstruktor redukuje się do
   wykonywalnego kodu maszynowego, czy pozostaje artefaktem
   „na papierze"?

Te trzy pytania tworzą ortogonalne osie. Różne ich kombinacje
dają jakościowo odmienne statusy, ujęte w
[siedmiu kanonicznych symbolach CVE](./seven-symbols.md).

## 1. Dlaczego uniwersalna rama? {#1-why-a-universal-frame}

Zespoły inżynierskie rutynowo posługują się doraźną terminologią —
„to jest szkic", „zweryfikujemy to później", „działa, ale nie jest
udowodnione", „to zaślepka" — bez precyzyjnego odwzorowania prozy na
status możliwy do sprawdzenia maszynowo. Koszt tej dowolności
narasta:

- Funkcja będąca „szkicem" może zostać przywołana z kodu
  produkcyjnego, zanim ktokolwiek zauważy łańcuch zależności.
- Twierdzenie będące „zaślepką" może stanowić fundament deklaracji
  audytowej, zanim ktokolwiek zda sobie sprawę, że audyt sprowadza
  się do odwołania cyklicznego.
- Typ oznaczony jako „przestarzały" może zostać przywołany ze
  „zweryfikowanej" granicy bez wywołania oczywistej diagnostyki —
  weryfikator widzi typ, nie widzi oznaczenia przestarzałości i
  podpisuje deklarację.

CVE eliminuje tę dowolność, nadając każdemu artefaktowi jeden
kanoniczny status ze skończonego, wyczerpującego słownika. Nie ma
tu stanów typu „prawie zweryfikowane" ani „prawie twierdzenie".
Każdy artefakt znajduje się w dokładnie jednej konfiguracji CVE,
ujawnianej przez dokładnie jeden glif CVE, a glif ten stanowi część
zewnętrznie obserwowalnego interfejsu artefaktu.

### 1.1 Inżynieria wiedzy jako przedmiot {#knowledge-engineering}

CVE obejmuje klasę artefaktów szerszą niż jakakolwiek pojedyncza
dyscyplina: teorie i twierdzenia matematyczne, modele fizyczne i
predykcje, systemy programistyczne i specyfikacje, sieci neuronowe
i ich uczenie, akty prawne i ich stosowanie, normy i protokoły,
kursy i programy nauczania, struktury organizacyjne oraz **wszelkie
inne artefakty, w których wiedza jest wyrażana do użycia**. Klasa ta
jest otwarta: wraz z pojawianiem się nowych dyscyplin —
programowalnego prawa, nauki sprawdzalnej maszynowo, autonomicznych
ekosystemów agentowych, infrastruktur trwałości cywilizacyjnej —
każda z nich wymaga tej samej dyscypliny architektonicznej. CVE jest
uniwersalnym prawem architektonicznym mającym zastosowanie we
wszystkich tych dziedzinach.

### 1.2 Trzy erozje, które system wiedzy musi przetrwać {#three-erosions}

Każdy system wiedzy na poziomie CVE-L5 (poziom korpusu), którego
zadeklarowany cel obejmuje okres życia przekraczający jedno
pokolenie, doświadcza trzech klas erozji. Rama CVE na poziomie
CVE-L4 broni przed wszystkimi trzema jednocześnie, gdy jest
stosowana od CVE-L0 aż do CVE-L6:

1. **Erozja leksykalna.** Terminy zmieniają znaczenie. To, co w
   chwili napisania brzmi precyzyjnie, dekady później staje się
   dwuznaczne, wieloznaczne lub nieadekwatne. Dotyczy to
   twierdzeń matematycznych (zmiany konwencji metamatematycznych),
   aktów prawnych (ewolucja doktryny prawniczej), interfejsów
   programistycznych (niezgodności wersji), modeli naukowych
   (zmiany paradygmatów).

2. **Erozja instrumentalna.** Systemy weryfikacji, modele
   obliczeniowe, przyrządy pomiarowe i języki programowania
   następują po sobie. Dowód w jednym systemie po zmianie
   zestawu narzędzi wymaga ponownego wyprowadzenia. Program
   skompilowany dla jednego formatu wymaga przeniesienia; pomiar
   wykonany jednym przyrządem wymaga rekalibracji w kolejnej
   generacji. System wiedzy związany z konkretnymi
   implementacjami rozchodzi się ze swoim środowiskiem
   wykonawczym.

3. **Erozja rejestrowa.** Bez jawnego kryterium granica między
   asercją formalną, zasadą metodologiczną, obserwacją opisową a
   gestem retorycznym zaciera się. System wiedzy zapełnia się
   twierdzeniami o nierozróżnialnym statusie: co podlega
   sprawdzeniu, co przyjmuje się na wiarę, co jest wykonywalne, a
   co stanowi jedynie retoryczny dodatek?

Trójosiowe domknięcie CVE — konstruktywny świadek (chroni przed
nieuzasadnionymi twierdzeniami), weryfikowalne sprawdzenie (chroni
przed twierdzeniami nieprzeniknionymi), wykonywalna reprezentacja
(chroni przed twierdzeniami czysto werbalnymi) — zwalcza wszystkie
trzy erozje jednocześnie. Każdy korpus CVE-L5 zbudowany jako
domknięty w sensie CVE przetrwa pokolenia zmian narzędziowych;
każdy korpus CVE-L5 pozbawiony domknięcia CVE ulega rozkładowi w
tempie proporcjonalnym do brakujących osi.

### 1.3 Zasada w jednym zdaniu {#cve-principle}

Każdy artefakt wiedzy $A$ — twierdzenie, model teoretyczny,
program, prawo, protokół, architektura sieci neuronowej, symulacja,
specyfikacja, program edukacyjny, struktura organizacyjna — musi
jednocześnie spełniać trzy osie:

1. **Konstruktywność (C).** $A$ posiada jawnego świadka
   konstruktywnego: konkretny obiekt realizujący $A$ albo
   formalną procedurę wytwarzającą taki obiekt.
2. **Weryfikowalność (V).** $A$ posiada formalne sprawdzenie
   zadeklarowanych własności, wykonywalne mechanicznie — czy to
   dowód w systemie weryfikacji, zestaw testów o określonym
   pokryciu, formalna zgodność z kontraktem, czy przejście przez
   ustalony protokół certyfikacji.
3. **Wykonywalność (E).** $A$ posiada działającą reprezentację w
   sensie **gotowości strukturalnej do wykonania**: program
   gotowy do wdrożenia w odpowiednim środowisku; funktor
   działający między kategoriami; protokół możliwy do wdrożenia
   między stronami; instrukcję dla wykonawcy; prawo z procedurą
   stosowania; wytrenowany model gotowy na przyjmowanie danych
   wejściowych; scenariusz symulacji. Gotowość jako własność
   artefaktu, odrębna od faktu bieżącego wykonania oraz od
   kroniki wykonań minionych ex post — zobacz
   [trzy znaczenia osi E](./three-axes.md#three-senses).

Naruszenie którejkolwiek z osi **względem zadeklarowanego celu
artefaktu** (zobacz [zakończenie audytu](#purpose-disclosure))
kwalifikuje $A$ jako wadliwy i uruchamia jedno z trzech działań:
uzupełnienie brakującego składnika, obniżenie statusu lub
usunięcie. CVE ma charakter **architektoniczny**, a nie
dziedzinowy: nie jest wyprowadzone z wnętrza żadnej pojedynczej
domeny, lecz jest **wybrane** jako prawo konstrukcji.
Uzasadnienie jest operacyjne — stosowane konsekwentnie CVE chroni
dowolny system wiedzy przed trzema erozjami z §1.2, zapewnia
zgodność z ewolucją narzędzi i wspiera trwałość.

CVE jest **jednym** z możliwych praw architektonicznych inżynierii
wiedzy, nie jedynym możliwym do pomyślenia. Alternatywne
trójpodziały są wyobrażalne i mogą być racjonalne przy innych
celach. Zaletą CVE jest operacyjne domknięcie na trzech osiach
dobranych tak, aby obejmowały pełny cykl od konstrukcji artefaktu
przez jego weryfikację po wykonywalne użycie. Przyjęcie CVE oznacza
przyjęcie go ze względu na te własności, a nie jako dogmatu.
Ujawnienie substratu poznawczego (zobacz §4.1 poniżej) stanowi
element tej uczciwości operacyjnej.

## 2. Trzy osie w szczegółach {#2-the-three-axes-in-detail}

### 2.1 Konstruktywność (C) {#2-1-constructive-c}

Twierdzenie jest **konstruktywne**, gdy istnieje procedura
wytwarzająca instancję — wartość, term dowodowy, świadka — którą
system może operować jako obiektem pierwszej klasy.

| Tryb | Znaczenie | Przykład |
|---|---|---|
| **Obecny** | Konstruktor jest zrealizowany w języku; świadek jest obliczalny. | `fn id<T>(x: T) -> T { x }` — konstruktor dla polimorficznej identyczności. |
| **Częściowy** | Konstruktor jest *sformułowany*, lecz nie zrealizowany; typ świadka istnieje, ale żaden jego przedstawiciel nie jest wskazany. | `type Halts is (Program);` zadeklarowany bez konstruktywnego producenta świadka. |
| **Nieobecny** | Brak konstruktora, nawet częściowego; twierdzenie jest czysto opisowe. | „X jest trudnym problemem." |

Konstruktywność nie jest binarna; jest to deklaracja, że możesz
*wręczyć komuś* instancję. Twierdzenie udowodnione klasycznie przez
reductio ad absurdum bez konstrukcji świadka jest *mniej*
konstruktywne niż to udowodnione przez wskazanie świadka — nawet
jeśli oba są równie prawdziwe.

### 2.2 Weryfikowalność (V) {#2-2-verifiable-v}

Twierdzenie jest **weryfikowalne**, gdy istnieje efektywna
procedura (procedura decyzyjna, sprawdzacz typów, ponowny
sprawdzacz jądra lub odtwarzacz certyfikatów dowodowych), która
dla zadanego kandydata na świadka rozstrzyga, czy spełnia on
twierdzenie.

| Tryb | Znaczenie | Przykład |
|---|---|---|
| **Obecny** | System zawiera algorytmiczne sprawdzenie działające w ograniczonym czasie. | Typ uściślający `Int { self > 0 }` — silnik weryfikacji formalnej rozstrzyga o instancjach. |
| **Warunkowy** | Sprawdzenie jest efektywne wyłącznie przy podanych założeniach. | „Zatrzymywanie się na danych wejściowych powodujących zatrzymanie" — sprawdzalne tylko wtedy, gdy dane jest zatrzymanie. |
| **Nieobecny** | Brak sprawdzenia, nawet częściowego; twierdzenie jest orzekane bez procedury. | Postulat `[P]` cytowany z zewnętrznego korpusu (wewnętrzne V nieobecne, delegowane na zewnątrz). |

Weryfikowalność jest *substratem audytu*. Twierdzenie, które jest
konstruktywne, lecz nieweryfikowalne, nadal bywa użyteczne
(świadek istnieje), ale żadna strona trzecia nie może go
potwierdzić bez ponownego wyprowadzenia świadka od zera.

### 2.3 Wykonywalność (E) {#2-3-executable-e}

Twierdzenie jest **wykonywalne**, gdy konstruktor redukuje się do
kodu nadającego się do uruchomienia na maszynie docelowej — kodu
bajtowego, natywnego, jądra GPU — bez utraty własności orzekanej
przez twierdzenie.

| Tryb | Znaczenie | Przykład |
|---|---|---|
| **Obecny** | Konstruktor ekstrahuje się do wykonywalnego programu lub pliku binarnego z natywną prędkością (poziom parytetu). | Funkcja `@verify(formal)` z `@extract(verum)`. |
| **Trywialny** | Wykonywalność nie wchodzi w grę; twierdzenie jest definicją lub znacznikiem granicy. | Deklaracja `type X is …;`. |
| **Nieobecny** | Konstruktor istnieje w metateorii, lecz nie redukuje się do wykonywalnego kodu. | Wiele twierdzeń matematyki klasycznej, których dowody używają pewnika wyboru (AC). |

Wykonywalność sprawia, że weryfikacja *trafia* na produkcję.
Verum zdecydowanie preferuje dowody dodatnie na osiach C, V i E,
ponieważ to one dostarczają kod; rozumowanie wyłącznie klasyczne
jest dopuszczalne, ale oznaczane.

## 3. Ortogonalność trzech osi {#3-the-orthogonality-of-the-three-axes}

Te trzy osie są *niezależne*. Każda kombinacja obecności /
nieobecności na tych trzech osiach stanowi sensowny status, a
[siedem kanonicznych symboli CVE](./seven-symbols.md) obejmuje
dokładnie te kombinacje, które pojawiają się w praktyce. Kilka
przykładowych komórek:

| C | V | E | Glif | Nazwa statusu |
|---|---|---|---|---|
| obecny | obecny | obecny | `[T]` | **Theorem (Twierdzenie)** — pełne domknięcie; najsilniejsza deklaracja, jaką Verum może sformułować. |
| obecny | trywialny | obecny | `[D]` | **Definition (Definicja)** — granica wyznaczona arbitralnie; nic do udowodnienia. |
| war. | war. | war. | `[C]` | **Conditional (Warunkowe)** — udowodnione przy wymienionych hipotezach. |
| obecny | zewn. | obecny | `[P]` | **Postulate (Postulat)** — przyjęte przez odwołanie zewnętrzne. |
| częściowy | nieobecny | nieobecny | `[H]` | **Hypothesis (Hipoteza)** — spekulatywna, z planem dojrzewania. |
| nieobecny | nieobecny | nieobecny | `[I]` | **Interpretation (Interpretacja)** — wyłącznie opisowa; status przejściowy. |
| nd. | nd. | nd. | `[✗]` | **Retracted (Wycofane)** — wycofane, zachowane w rejestrze. |

Pełna tabela z interpretacją każdej komórki znajduje się w
[Siedem konfiguracji](./seven-configurations.md).

## 4. CVE stosuje się rekurencyjnie — do siebie samego {#4-cve-applies-recursively-to-itself}

CVE jest *samozastosowalne*. Sama rama CVE jest zdaniem logicznym,
wobec którego rama stawia te same trzy pytania:

- Czy rama jest **konstruktywna**? Tak — siedem symboli
  zrealizowano jako warianty typu Verum `type Lifecycle is …`;
  tabela konfiguracji jest zrealizowana jako
  `seven_configurations_closure_witness`.
- Czy rama jest **weryfikowalna**? Tak — manifest symboli CVE po
  stronie jądra oraz testy porównawcze między stronami sprawdzają
  zgodność wariantów względem powierzchni źródłowej Verum.
- Czy rama jest **wykonywalna**? Tak — każda bramka audytowa
  korzystająca ze statusów CVE jest uruchamialnym podpoleceniem
  `verum audit`.

Ta rekurencja nie jest ozdobnikiem. Jest to dyscyplina
**higieny artykulacji L6**: rama, która nie potrafi wyartykułować
samej siebie we własnym słowniku, jest z konstrukcji słabsza niż
artefakty, o których twierdzi, że je klasyfikuje. CVE przetrwa
samozastosowanie.

### 4.1 Ujawnienie substratu poznawczego {#substrate-disclosure}

CVE działa w określonym trybie poznawczym — na substracie
**analityczno-dekompozycyjnym**. Dekompozycja CVE opiera się na
konkretnym sposobie odczytywania artefaktu wiedzy: jedność $A$
rozkłada się na trzy rozróżnialne projekcje (C, V, E), a jego
dojrzałość odczytuje się jako jednoczesne spełnienie wszystkich
trzech. Operacje polegają na: rozróżnieniu projekcji, sprawdzeniu
każdej z osobna i złożeniu werdyktu. Jest to roboczy substrat
poznawczy tej zasady.

Tryb analityczno-dekompozycyjny **nie jest jedynym** sposobem
pracy z artefaktami wiedzy. Istnieją alternatywne substraty:
tryby **holistyczno-relacyjne** oceniają artefakt jako
nierozkładalny węzeł w sieci relacji (na przykład żywotność
zespołu rzemieślniczego, dojrzałość sieci zawodowej, trwałość
tradycji poprzez wielopokoleniową reprodukcję); tryby
**czynnościowo-centryczne** traktują samo działanie jako artefakt
(mistrzostwo rzemieślnicze, dyscypliny wykonawcze); tryby
**przekazujące tradycję** lokują tożsamość w wielopokoleniowej
reprodukcji.

Higiena operacyjna wymaga, aby rama **znała swój własny tryb** i
nie udawała uniwersalnie neutralnego aparatu. CVE nie pochłania
tych substratów; twierdzi jedynie, że jego dekompozycja jest
operacyjnie produktywna i ma zastosowanie do **każdego
artefaktu dopuszczającego jawną artykulację**. Artefakty
istniejące w trybie zasadniczej nieartykułowalności (żywe
doświadczenie mistrza, idiosynkratyczny styl, subtelne wyczucie
sytuacji) nie są objęte audytem CVE — stanowi to jawną granicę
stosowalności, czyli [rozróżnienie na strefę CVE i obszar poza
strefą CVE](#cve-zone).

Alternatywne substraty pozostają zgodne z CVE pod warunkiem
jawnego oznaczenia granicy: tam, gdzie ich obiekty przecinają
kontur artykułowalny, stosuje się CVE; poza nim obowiązują ich
własne kryteria dojrzałości. Zgodność, nie ustępstwo.

| Substrat | Tryb operacyjny | Kiedy stosuje się strefa CVE |
|---|---|---|
| **`AnalyticDecompositional`** | Artefakt rozkłada się na projekcje K/V/E, każda oceniana osobno, werdykt składany. | Domyślny dla `@arch_module(...)`; kanoniczny substrat CVE. |
| **`HolisticRelational`** | Artefakt oceniany jest jako nierozkładalny węzeł w sieci relacji. | Żywa tradycja, dojrzałość sieci zawodowej, zespół historyczny — CVE ujmuje wyłącznie *przekazywalny kontur artykułowalny*. |
| **`ActionCentric`** | Działanie JEST artefaktem (mistrzostwo rzemieślnicze, dyscypliny wykonawcze). | CVE ujmuje protokół + mierzalne znaczniki; nieartykułowalne mistrzostwo pozostaje poza strefą CVE. |
| **`TraditionTransmitting`** | Tożsamość artefaktu tkwi w wielopokoleniowej reprodukcji. | CVE ujmuje artykułowalne niezmienniki linii przekazu. |

Typ wyliczeniowy `CognitiveSubstrate` po stronie Verum
(`core/architecture/types.vr::CognitiveSubstrate`) udostępnia
wszystkie cztery. W cog-ach `[T]` w trybie ścisłym pominięcie
jawnej deklaracji substratu uruchamia
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
operacyjnie nieodróżnialne od pustej deklaracji uniwersalności.

#### Strefa CVE a obszar poza strefą CVE {#cve-zone}

CVE ujmuje **przekazywalny kontur artykułowalny** każdego
artefaktu — tę część, która przetrwa zmianę wykonawcy bez utraty
tożsamości. Istnieją aspekty mistrzostwa, których nie da się
przekazać przez instrukcję i które powstają wyłącznie w
indywidualnej pracy: estetyka rzemieślnika, oryginalne rozwiązanie
w nowej sytuacji, rozpoznawalna ręka. Nie są one **zewnętrzną
powłoką** otaczającą formalizowalne jądro ani **pozaformalną
istotą** praktyki — są **odrębnym obiektem**, z którym CVE z
konstrukcji nie pracuje, podobnie jak z każdym zjawiskiem
nieregularnie indywidualnym. Ich obecność jest uprawniona; po
prostu nie należą do strefy CVE konturu przekazywalnego i nie
podlegają audytowi CVE. Dojrzała praktyka **wyraźnie wie**, co z
niej jest przekazywane (strefa CVE), a co powstaje w indywidualnej
pracy mistrza (poza strefą CVE), i nie miesza tych rejestrów.

Krytyka CVE wobec *naiwnych* trybów czynnościowo-centrycznych lub
tradycjocentrycznych celuje w niezaadresowane naruszenia rejestru
L6: odwołania do „indywidualnej intuicji mistrza", „nieprzekazywalnego
doświadczenia", „jakości dostępnych tylko wtajemniczonym" —
naruszają one oś C (brak przekazywalnej procedury) oraz oś V
(brak sprawdzalnego kryterium). Dojrzała praktyka
czynnościowo-centryczna usuwa te odwołania poprzez jawne protokoły,
mierzalne znaczniki i procedury certyfikacji. Nie czyni to
praktyki mniej „głęboką" — czyni ją **weryfikowalnie
przekazywalną**.

### 4.2 Granica zakotwiczenia formalnego {#anchoring-disclosure}

> **Deklaracje sekcji.** `FormalAnchoring`:
> `CurryHowardLawvere` — ta sekcja JEST kanonicznym
> sformułowaniem zakotwiczenia CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definition
> (zakotwiczenie CHL jest tutaj definiowane; nie jest to
> twierdzenie do udowodnienia).

W tradycji podstaw matematyki trójosiowe domknięcie CVE ma
rozwinięte **zakotwiczenie formalne** — triadę
**Curry–Howard–Lawvere** (CHL):

| Oś CVE | Rejestr | Odpowiednik formalny |
|---|---|---|
| **C** — Konstruktywność | teoria typów | programy jako termy (interpretacja BHK: zdanie jest typem, dowód jest termem) |
| **V** — Weryfikowalność | logika formalna | zdania jako typy (Curry–Howard) |
| **E** — Wykonywalność | teoria kategorii | funktory jako transformacje (semantyka kategorialna Lawvere’a) |

**Korespondencja Curry’ego–Howarda** (CVE-L4): istnieje bijekcja
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
między dowodami w dedukcji naturalnej zdania $P$ a termami typu
$P$ w prosto typowanym rachunku lambda oraz analogicznie dla
bogatszych teorii typów. W systemach z typami zależnymi (Idris,
Lean 4, Agda, Coq) korespondencja ta jest operacyjna: sprawdzanie
typów realizuje weryfikację formalną poprzez tę bijekcję.

**Semantyka kategorialna Lawvere’a** (CVE-L4): dla każdego systemu
logicznego $\mathcal{L}$ istnieje kategoria $\mathsf{Syn}(\mathcal{L})$,
w której wyprowadzalność $\Gamma \vdash \varphi$ odpowiada
istnieniu morfizmów $\Gamma \to \varphi$. Funktor
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
przenosi wyprowadzenia kanonicznie między systemami.

**Fundamenty uniwalentne (Wojewodski)** (CVE-L4): w homotopijnej
teorii typów aksjomat uniwalencji $(A \simeq B) \simeq (A = B)$
utożsamia typy równoważne z typami równymi. W ramach tego
utożsamienia zdania, dowody i programy stają się trzema projekcjami
jednego obiektu; zgodność strukturalna trzech rejestrów CVE jest
zagwarantowana przez uniwalencję.

CHL jest **eponimicznym i najbardziej rozwiniętym** zakotwiczeniem.
**Nie** jest jednak jedynym poprawnym. Inne domeny mają własne
trójrejestry na różnych etapach formalizacji. Typ wyliczeniowy
`FormalAnchoring` w Verum czyni to jawnym:

| Zakotwiczenie | Trójrejestr | Etap formalizacji |
|---|---|---|
| **`CurryHowardLawvere`** | logika ↔ typy ↔ kategorie | Najbardziej rozwinięte; kanoniczne dla matematyki/inżynierii oprogramowania |
| **`AutomataTheory`** | gramatyki ↔ automaty ↔ języki | Dojrzałe, formalizowalne |
| **`ControlTheory`** | równania stanu ↔ funkcje przejścia ↔ realizacje | Dojrzałe w ujęciach klasycznych |
| **`DistributedProtocols`** | specyfikacje ↔ modele wykonania ↔ obserwowalne ślady | Aktywne badania |
| **`FunctionalSystems`** | synteza aferentna ↔ program działania ↔ akceptor wyniku | Biologia behawioralna, fizjologia poznawcza |
| **`InstitutionalDesign`** | struktura normatywna ↔ procedura decyzyjna ↔ ustabilizowane praktyki | Instytucje społeczne |
| **`CustomAnchoring(name)`** | rejestrowane przez użytkownika | Otwarty katalog |

CHL jest eponimem, **nie** jedynym poprawnym zakotwiczeniem. CVE
stosuje się w dwóch reżimach: **CVE metodologiczne** (przed
zakotwiczeniem formalnym w domenie) oraz **CVE formalnie
zakotwiczone** (po nim). Cog o statusie `[T]` Theorem pod
fundamentem nie-CHL (`CustomFoundation`) bez zadeklarowanego
`FormalAnchoring` (`core/architecture/types.vr::FormalAnchoring`)
wyzwala [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` w trybie ścisłym, `Warning` w przeciwnym razie; predykat
`check_anchoring_overextension` w
`crates/verum_kernel/src/arch_anti_pattern.rs`): artefakt po cichu
dziedziczy semantykę CHL, której nie spełnia.

Zakotwiczenie formalne **nie** twierdzi, że CVE stosuje się
wyłącznie tam, gdzie CHL daje się bezpośrednio wyprowadzić.
Zasada CVE obowiązuje **przed** ustanowieniem pełnego
zakotwiczenia formalnego w domenie oraz **po** nim. *Przed* — jako
dyscyplina metodologiczna z kryteriami C/V/E właściwymi dla
domeny. *Po* — jako formalne twierdzenie o potrójnym domknięciu, z
gwarancjami niezmienniczości względem narzędzi analogicznymi do
niezmienniczości Yonedy w matematyce kategorialnej. Rozróżnienie
tych dwóch reżimów jest zasadnicze: paradygmatu CHL nie należy
ekstrapolować na domeny, w których odpowiednia formalizacja nie
została jeszcze zbudowana.

### 4.3 Zakończenie audytu poprzez zadeklarowany `Purpose` {#purpose-disclosure}

Naiwny audyt CVE nie ma wbudowanego kryterium zakończenia: każda
inspekcja mogłaby ujawnić pewne ulepszenie, przez co audyt osuwa
się w nieskończone polerowanie. Reguła rozstrzygająca (uzupełnić /
obniżyć status / usunąć; zobacz
[siedem konfiguracji §10](./seven-configurations.md#deciding-rule))
odpowiada na pytanie, *co zrobić z wadliwym artefaktem*, ale nie
*kiedy audyt jest zakończony*. Bez jawnego kryterium zakończenia
audyt kręci się w nieskończoność — każda inspekcja znajduje
drobiazg do dopracowania, artefakt „poprawia się", lecz nigdy nie
domyka jako dojrzały, a zasoby audytowe spalają się w nieustannym
szlifowaniu. Jest to forma cichego rozkładu: audyt sprawia
wrażenie działania, ale nigdy się nie kończy.

Audyt domyka się względem **zadeklarowanego celu** (`Purpose`)
każdego artefaktu: roli, dla której jest budowany, wraz z jawnymi
progami na każdej z trzech osi. Deklaracja jest ustalana **przed**
rozpoczęciem prac:

- jaki **poziom osi C** jest wystarczający (pełny świadek
  konstruktywny / schemat konstrukcji z typowanymi parametrami /
  implementacja referencyjna w ograniczonej domenie);
- jaka **głębokość osi V** jest wymagana (pełna weryfikacja
  formalna / sprawdzanie typów plus zestaw testów o zadeklarowanym
  pokryciu / przejście nazwanej certyfikacji);
- jaka **forma osi E** musi zostać osiągnięta (gotowość
  strukturalna do wdrożenia w dowolnym środowisku zadeklarowanej
  klasy / gotowość w jednym konkretnym środowisku / reprezentacja
  funktorialna w jednej kategorii).

Rekord `Purpose` oraz typy wyliczeniowe progów
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) po stronie
Verum w `core/architecture/types.vr` (odzwierciedlone w
`crates/verum_kernel/src/arch.rs`) wyliczają poziomy dla
poszczególnych osi:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Gdy konfiguracja osiąga progi, audyt się zamyka — **nie podejmuje
się żadnych dalszych działań**, artefakt jest poprawny dla swojej
zadeklarowanej roli. Bez zadeklarowanego celu
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(predykat `check_boundless_audit` w
`crates/verum_kernel/src/arch_anti_pattern.rs`) uruchamia się z
poziomem `Error` w każdym cog-u mającym `strict: true`: audyt
staje się nieustanną krytyką zamiast kończącej się procedury.

Zakończenie poprzez zadeklarowany cel nie jest osłabieniem
rygoru — jest nośnym rozróżnieniem między **celowym audytem** a
**nieskończonym polerowaniem**, które dla systemów zupełnych w
sensie Turinga jest wykluczone przez twierdzenie Rice’a, a dla
wytrenowanych modeli — przez naturalną nieprzejrzystość
wysokowymiarowych wag.

#### Cztery funkcje każdej rundy audytu {#four-functions-of-every-audit-round}

Każda pełna runda audytu realizuje cztery operacyjnie odrębne
funkcje:

1. **Różnicowanie** — ustalenie, na której osi artefakt jest
   domknięty, a na której nie.
2. **Ukierunkowanie na cel** — porównanie zaobserwowanej
   konfiguracji z zadeklarowanymi progami.
3. **Przekład** — przełożenie zaobserwowanych defektów na jedno
   z trzech działań rozstrzygających:
   [uzupełnienie, obniżenie statusu, usunięcie](./seven-configurations.md#deciding-rule).
4. **Zakończenie** — wydanie werdyktu „audyt zakończony" albo
   „potrzebna kolejna runda" na podstawie porównania.

Pierwsze trzy działają w każdej rundzie; czwarta rozstrzyga, czy
odbędzie się kolejna runda. Bez jawnej funkcji kończącej pierwsze
trzy pracują na biegu jałowym. Audyt CVE, który nie dochodzi do
rozstrzygnięcia „zakończony" albo „niekompletny, wymagane jest
następujące działanie", nie jest audytem, lecz **nieustanną
krytyką**.

#### Czwarte rozstrzygnięcie — zachować bez zmian {#the-fourth-resolution-preserve-unchanged}

Reguła rozstrzygająca (odzwierciedlona w
[siedmiu konfiguracjach](./seven-configurations.md#deciding-rule))
stosuje trzy działania, gdy konfiguracja **nie osiąga**
zadeklarowanych progów. Gdy konfiguracja **osiąga** je, żadne z
trzech działań nie ma zastosowania: artefakt zostaje zachowany w
obecnej postaci, a audyt się zamyka. To czwarte rozstrzygnięcie —
**zachowanie bez zmian** — jest normalnym wynikiem pomyślnego
audytu; nie figuruje ono jako osobne działanie, ponieważ stanowi
*niezastosowanie* tamtych trzech, a nie czwartą alternatywę.

### 4.4 Stabilność w warunkach ewolucji narzędzi {#tool-stability}

CVE przetrwa pokolenia zmian narzędziowych dzięki trzem
nakładającym się zabezpieczeniom:

1. **Niezależność od narzędzi na każdej osi.**
   - **Oś C** nie jest związana z żadnym konkretnym paradygmatem
     konstruktywnym. BHK, teoria typów Martina-Löfa, kubiczna
     teoria typów, dowolny przyszły paradygmat konstruktywny —
     wszystkie spełniają wymóg jawnego świadka konstruktywnego.
   - **Oś V** nie jest związana z żadnym konkretnym systemem
     weryfikacji. Lean, Coq, Agda, Isabelle, frameworki testowe,
     procedury certyfikacji czy ich następcy dostarczają
     mechanicznej sprawdzalności.
   - **Oś E** nie jest związana z żadnym konkretnym modelem
     obliczeniowym. Maszyna Turinga, rachunek lambda, programy o
     strukturze monadycznej, obliczenia homotopijne, architektury
     neuronowe, wdrażalne protokoły, ustawy — każdy z nich
     zapewnia wykonywalną reprezentację w swojej domenie.

   Gdy zmienia się zestaw narzędzi, CVE **przekotwicza się** na
   nowe instrumenty. Zasada architektoniczna nie jest związana z
   konkretnymi implementacjami.

2. **Niezmienniczość Yonedy definicji uniwersalnych.** Pojęcia
   definiowane poprzez własności uniwersalne przenoszą się
   kanonicznie między kategoriami — to drugie zabezpieczenie.
   Zmiana nazewnictwa aparatu kategorialnego nie powoduje utraty
   znaczenia charakterystyk uniwersalnych.

3. **Metaubezpieczenie stratyfikacyjne.** Na poziomie CVE-L1
   (metajęzyk) każda przestrzeń systemów formalnych dostatecznie
   bogatych, by zakodować arytmetykę pierwotnie rekurencyjną,
   stratyfikuje się według siły formalizacji: systemy efektywne,
   fundamenty o dostatecznej zupełności, klasyfikatory,
   klasyfikatory maksymalne, hipotetyczna klasa absolutna.
   Istniejące twierdzenia limitacyjne (Gödla, Tarskiego, Lawvere’a
   i ich uogólnienia) pokazują: górna klasa absolutna jest pusta.
   Ta niezmienniczość warstw przetrwa zmiany konkretnych
   formalizmów — zmienia się wyłącznie system wewnątrz warstwy.

Łączny efekt tych trzech zabezpieczeń sprawia, że korpus zbudowany
jako domknięty w sensie CVE przetrwa pokolenia zmian narzędziowych
bez utraty treści. Korpus **niezbudowany** jako domknięty w sensie
CVE nie przetrwa ewolucji instrumentalnej; korpus zbudowany jako
domknięty w sensie CVE — przetrwa. Jest to nośny powód, by wybrać
CVE jako zasadę architektoniczną.

## 5. CVE i siedem warstw {#5-cve-and-the-seven-layers}

CVE ma strukturę warstwową. Te same trzy pytania dają różne
odpowiedzi, gdy zadaje się je na poziomie *obiektowym*, na
poziomie *meta*, czy na poziomie *meta-meta*. Verum stosuje
siedmiowarstwową stratyfikację:

| Warstwa | Przedmiot | Przykładowe pytanie |
|---|---|---|
| **L0** | Obiekt — kod, wartość, treść twierdzenia | „Czy `add(2, 3) = 5` jest C-V-E?" |
| **L1** | Dowód — term dowodowy lub certyfikat | „Czy dowód `add(2, 3) = 5` jest C-V-E?" |
| **L2** | Metoda dowodzenia — taktyka / strategia / silnik weryfikacji | „Czy użyta *taktyka* jest C-V-E?" |
| **L3** | Fundament metody dowodzenia — metateoria | „Czy ZFC + 2-inacc jest C-V-E?" |
| **L4** | Kształt architektoniczny niosący dowód | „Czy `Shape` tego cog-a jest C-V-E?" |
| **L5** | Przekazanie dowodu czytelnikowi | „Czy raport audytowy jest C-V-E?" |
| **L6** | Sama rama — CVE zastosowane do CVE | „Czy CVE jest C-V-E?" |

Każda bramka audytowa celuje w konkretną warstwę, a
`verum audit --bundle` zapisuje bieżące wyniki wykonania bramek
pod świeżym identyfikatorem uruchomienia
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Rozliczenie zobowiązania na danej warstwie wymaga dokładnych
dowodów dla tej właśnie warstwy, a nie wnioskowania ich z
podsumowania pakietu.

Pełne omówienie znajduje się w [Siedem warstw](./seven-layers.md).
Towarzyszące omówienie **zakazów rejestrowych L6** — konkretnych
pułapek antyfilozoficznych, których L6 zabrania — znajduje się w
[Higiena artykulacji](./articulation-hygiene.md).

## 6. Dlaczego ma to znaczenie w przeglądzie kodu {#6-why-this-matters-in-code-review}

Załóżmy, że przeglądasz PR. PR dodaje funkcję, która wywołuje
kod z modułu oznaczonego jako
`Lifecycle.Hypothesis(ConfidenceLevel.High)`. Recenzent zadaje
trzy pytania CVE:

- C: czy hipoteza ma konstruktor? — zazwyczaj nie, na tym właśnie
  polega hipoteza.
- V: czy istnieje sprawdzenie? — zazwyczaj nie.
- E: czy to się wykonuje? — zazwyczaj nie.

PR odwołuje się zatem do `[H]` z kontekstu, o którym typ funkcji
twierdzi, że wynosi co najmniej `[C]`. Reguła ATS-V
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
rozpoznaje ten wzorzec statycznie i odrzuca budowanie. Recenzent
nie musi *pamiętać*, że `Hypothesis` leży poniżej `Conditional` w
zbiorze częściowo uporządkowanym cyklu życia; faza architektoniczna
obsługuje to automatycznie.

Taki jest praktyczny zysk z CVE: każde pytanie w przeglądzie kodu,
które wcześniej wymagało wiedzy plemiennej, staje się stabilną
diagnostyką RFC o jednej kanonicznej nazwie.

## 7. CVE nie jest specyficzne dla Verum {#7-cve-is-not-verum-specific}

Trzy osie C / V / E są *metadyscypliną*. Mają zastosowanie do:

- **Matematyki** — konstruktywny dowód twierdzenia klasycznego
  jest C-dodatni; niekonstruktywny dowód istnienia jest C-nieobecny.
- **Inżynierii oprogramowania** — komentarz „TODO" jest
  C-nieobecny / V-nieobecny / E-nieobecny (kanoniczne `[I]`);
  test własnościowy przechodzący 1000 losowych danych wejściowych
  jest C-częściowy / V-częściowy / E-dodatni.
- **Dokumentacji** — przyjęty postulat poparty odwołaniem
  zewnętrznym jest C-obecny / V-zewnętrzny / E-obecny (kanoniczne
  `[P]`).
- **Projektowania architektonicznego** — ręcznie narysowany diagram
  jest C-częściowy / V-nieobecny / E-nieobecny; adnotacja `Shape`
  w ATS-V jest C-dodatnia / V-dodatnia (sprawdzacz
  architektoniczny jest procedurą decyzyjną) / E-trywialna
  (definicje się nie wykonują).

Wkładem Verum nie jest sama rama — rama jest starsza niż Verum —
lecz *mechanizacja* tej ramy: status CVE każdego artefaktu jest
wyliczany przez kompilator, ujawniany przez narzędzia i stanowi
element nośny sprawdzeń architektonicznych.

### 7.1 Granica rodowodu {#lineage-boundary}

CVE w Verum dziedziczy pięć linii formalnych z **zachodniej
tradycji matematyczno-inżynierskiej** podstaw i projektowania
systemów — linii, w której CHL (zobacz §4.2 powyżej) jest
najbardziej rozwinięte, a dyscypliny inżynierskie osiągają poziom
norm międzynarodowych z jawnym projektowaniem kontraktowym.

| Rodowód | Pokrywana oś | Wkład |
|---|---|---|
| **Program Hilberta** | V | wymagał pełnej weryfikowalności matematyki poprzez redukcję do skończonego zbioru reguł formalnych; podważony przez niezupełność Gödla, lecz wkład metodologiczny — jawna weryfikacja — stał się standardem każdego dojrzałego systemu formalnego |
| **Konstruktywizm Brouwera–Bishopa** | C | wymagał konstruktywnych świadków dla każdego twierdzenia egzystencjalnego; CVE dziedziczy prymat świadczenia konstruktywnego, lecz nie wymaga go wyłącznie (ruchy klasyczne są dopuszczalne pod warunkiem jawnego oznaczenia statusu) |
| **Korespondencja Curry’ego–Howarda** | C ↔ V | pierwszy systematyczny przykład domknięcia dwuosiowego; fundament systemów z typami zależnymi (Idris, Lean 4, Agda) |
| **Semantyka kategorialna Lawvere’a** | V ↔ E | drugi pomost: każdy system logiczny ma semantykę kategorialną; systematyczne wykorzystanie aparatu kategorialnego do wykonywalnej reprezentacji |
| **Fundamenty uniwalentne (Wojewodski)** | C ↔ V ↔ E | pierwsze systematyczne potrójne domknięcie w homotopijnej teorii typów; aksjomat uniwalencji gwarantuje zgodność strukturalną trzech rejestrów w kontekście uniwalentnym |

CVE dziedziczy również programy inżynierskie: **Hoare’a** (formalna
semantyka programów, kontrakty, niezmienniki — C i V w
oprogramowaniu); **język wzorców Alexandra** (protoformalna
realizacja wszystkich trzech osi w architekturze); **inżynierię
systemów** (ISO/IEC/IEEE 15288, model V, projektowanie oparte na
kontraktach — trzy osie na poziomie wielkich systemów);
**kryptograficzne dowody bezpieczeństwa** (model adwersarza, dowód
formalny, audyt implementacji — trzy osie w kryptografii). CVE
jest systematycznym uogólnieniem wszystkich tych programów —
prawem dziedziczącym najlepsze praktyki dyscyplin formalnych i
inżynierskich, a nie doktryną czy stanowiskiem filozoficznym.

Wybór zachodniego rodowodu matematyczno-inżynierskiego **nie jest
neutralny**: jest to linia, w której CHL wykrystalizowało się w
nowoczesnej postaci, a dyscypliny inżynierskie osiągnęły poziom
norm międzynarodowych z jawnym projektowaniem kontraktowym. Rodowód
jest *stwierdzeniem obecnej gotowości formalnej*, a nie
preferencją.

Równoległe tradycje ścisłej pracy z wiedzą istnieją w innych
kontekstach kulturowo-formalnych i pozostają otwartymi kierunkami:

- **Klasyczna logika indyjska (Njaja / Nyāya)** — formalna teoria
  wnioskowania przez pięcioczłonową sylogistykę, systematyczna
  typologia błędów rozumowania, *pramāṇy* (kryteria prawomocnego
  poznania).
- **Średniowieczna metodologia islamska (*kalām*, *uṣūl al-fiqh*)**
  — systematyczna praca nad podstawami, hierarchia źródeł,
  sformalizowana procedura uzgadniania precedensów; dojrzała
  taksonomia statusów równoległa do schematu siedmiu symboli.
- **Chińska kodyfikacja prawa** — systemowe kodeksy dynastii
  Tang/Song/Ming/Qing z jawną procedurą stosowania, dyscypliną
  precedensową i zintegrowanymi protokołami metaadministracyjnymi.
- **Buddyjska analiza pojęciowa** — tetralemma madhjamiki jako
  formalna procedura obalania, taksonomia dharm w abhidharmie,
  epistemologia Dignāgi–Dharmakīrtiego.
- **Sylogistyka starożytna i hellenistyczna** — logika
  perypatetycka / stoicka przekazywana przez komentatorów
  arabskich i łacińskich; częściowo wchłonięta w linię zachodnią,
  a częściowo zachowana jako linia równoległa.

Tradycje te **nie** są przywoływane jako zakotwiczenia
fundamentalne, ponieważ ich formalne odpowiedniości z osiami
K/V/E wymagają niezależnej systematycznej pracy, która nie została
jeszcze ukończona w niniejszej dokumentacji. Ustanowienie takich
odpowiedniości jest otwartym kierunkiem badawczym; CVE nie rości
sobie pretensji do wyłączności Zachodu, a równoległe zakotwiczenia
(zgodnie z §4.2) są mile widziane w miarę dojrzewania ich
formalizacji.

## 8. Jak czytać bazę kodu klasyfikowaną w CVE {#8-how-to-read-a-cve-classified-codebase}

Każdy cog Verum deklaruje swoje `Shape.lifecycle` jako jeden z
[siedmiu kanonicznych glifów](./seven-symbols.md). Rzut oka na
`@arch_module(lifecycle: …)` mówi ci, jaki jest status CVE
danego cog-a na pojedynczej warstwie (L4 — kształt
architektoniczny). Aby uzyskać pełny obraz siedmiowarstwowy, zbadaj
każde zobowiązanie i jego dowody. Polecenie `verum audit --bundle`
uruchamia skonfigurowane bramki i zapisuje bieżące wyniki
wykonania. Nie ustanawia ono dowodu siedmiowarstwowego:
`l4_load_bearing` ma wartość false, a starsze pliki per-bramka nie
są importowane jako powiązane dowody. Zobacz
[protokół audytu](../audit-protocol.md) oraz
[natywne odtwarzanie](../../tooling/native-proof-replay.md).

## 9. CVE w trzech zdaniach {#9-cve-in-three-sentences}

Jeśli ta strona jest za długa, oto jej jądro:

> Twierdzenie jest realne w stopniu, w jakim jest **konstruktywne**
> (ktoś potrafi wytworzyć świadka), **weryfikowalne** (procedura
> rozstrzyga o świadku) i **wykonywalne** (świadek redukuje się do
> uruchamialnego kodu). Każdy artefakt Verum nosi jeden z siedmiu
> kanonicznych statusów CVE, ujawniany jako glif i egzekwowany we
> wszystkich sprawdzeniach architektonicznych. Rama CVE jest
> rekurencyjnie samozastosowana — przetrwa klasyfikację przez samą
> siebie, co stanowi własność czyniącą ją odpowiednią na fundament,
> a nie konwencję.

Mechanikę techniczną opisują strony
[trzy osie](./three-axes.md), [siedem konfiguracji](./seven-configurations.md),
[siedem symboli](./seven-symbols.md), [siedem warstw](./seven-layers.md)
oraz [higiena artykulacji](./articulation-hygiene.md). Sposób, w jaki
CVE wpina się w prymityw `Lifecycle` systemu ATS-V, opisuje strona
[primitives/lifecycle](../primitives/lifecycle.md).
