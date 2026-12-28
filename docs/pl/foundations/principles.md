---
sidebar_position: 1
title: Zasady inżynierskie
description: "Zasady inżynierskie kształtujące każdą decyzję w Verum — płać tylko za to, czego używasz, uczciwość semantyczna, domknięcie trójosiowe, brak ukrytego środowiska wykonawczego oraz reguły sprawiające, że ten sam kod źródłowy obejmuje zarówno firmware mikrokontrolerów, jak i zweryfikowane korpusy twierdzeń."
locale: "pl"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/pl/docs/foundations/principles"
---

# Zasady inżynierskie {#engineering-principles}

Verum jest maksymalnie ekspresyjnym, wielozadaniowym językiem
systemowym. Jego zasady są sformułowane jako **ograniczenia** — prawa
inżynierskie, które wyznaczają wyraźną granicę i mają konkretne
konsekwencje w gramatyce, systemie typów, modelu pamięci, środowisku
wykonawczym oraz zestawie narzędzi. Żadna z nich nie jest kwestią
stylistycznego upodobania. Każda z nich sprawia, że język skaluje się
od oprogramowania wbudowanego, przez kod aplikacyjny i inżynierię
poprawności, aż po czystą matematykę — wszystko z jednego źródła.

Zasady te komponują się ze sobą. Usunięcie którejkolwiek zmienia
język; osłabienie którejkolwiek przesuwa grupę docelową. Przedstawiono
je tutaj w kolejności, w jakiej czytelnik spotyka je podczas pisania
kodu.

## Szybki start {#quick-start}

Uruchom niewielki moduł, który zestawia obok siebie główne zasady Verum — typy semantyczne, niezmienniki uściślające oraz zapożyczanie bez ukrytej magii:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Płać tylko za to, czego używasz {#1-pay-only-for-what-you-use}

Podstawowa dyscyplina kosztowa języka systemowego wyraża się pytaniem:
*ile kosztuje dana konstrukcja, gdy jej nie używam?* Odpowiedź Verum
brzmi: **zero, z samej konstrukcji, na każdej warstwie**.

- Funkcja bez adnotacji wykonuje ten sam kod maszynowy, jaki
  wykonałaby równoważna funkcja w C / Rust / Zig. Nie ma ukrytego
  sprawdzania w czasie wykonania, alokacji w tle, niejawnego mechanizmu
  wyjątków ani pauz odśmiecacza pamięci (GC).
- Typ uściślający kompiluje się do zobowiązania w czasie kompilacji
  i ulega wymazaniu w czasie wykonania. Środowisko wykonawcze widzi
  czysty typ bazowy.
- Deklaracja uprawnień kompiluje się do dyscypliny sprawdzania typów
  i ulega wymazaniu w czasie wykonania. Plik binarny nie niesie żadnych
  metadanych architektonicznych, chyba że jawnie się na to zdecydujesz.
- Klauzula `using [Logger]` jest rozwiązywana przez sprawdzanie typów
  wstrzykiwania zależności (DI) w czasie kompilacji; koszt w czasie
  wykonania to jedno wyszukanie dostawcy, rzędu nanosekund.
- Certyfikat dowodowy jest artefaktem czasu kompilacji; środowisko
  wykonawcze nigdy go nie widzi. Podniesienie poziomu z `@verify(formal)`
  do `@verify(certified)` zmienia koszt budowania, a nie kod wynikowy.

Ta dyscyplina ma charakter **nośny w zastosowaniach wbudowanych**.
Binarny obraz dla mikrokontrolera zbudowany w Verum nie zawiera
żadnego środowiska wykonawczego, którego programista sam nie dopisał.
Kompilacje freestanding / `no_std` (wybierane w konfiguracji profilu
docelowego oraz przez `@cfg(feature = "no_std")` lub
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` wewnątrz `core/`)
usuwają środowisko wykonawcze hosta; pozostaje tylko to, co programista
zaimportował. Ta sama dyscyplina skaluje się w górę:
długo działająca aplikacja zbudowana z `@verify(formal)` daje plik
binarny nierozróżnialny pod względem rozmiaru i kształtu od tej samej
aplikacji zbudowanej z `@verify(runtime)` — praca weryfikacyjna odbyła
się w czasie budowania i została wymazana.

**Antywzorzec:** Języki przemycające koszt czasu wykonania pod
przykrywką funkcji „domyślnie bezpiecznej”. „Darmowa” funkcja, której
koszt ujawnia się podczas działania pliku binarnego, nie jest darmowa.
Verum odrzuca mechanizmy, dla których nie można wykazać kosztu zerowego,
o ile nie zostaną jawnie wywołane.

**Konsekwencja:** Trzy poziomy referencji w Verum, drabina weryfikacji,
warstwa adnotacji architektury-jako-typów oraz system kontekstów są
celowo zaprojektowane tak, aby nieużywane poziomy nic nie kosztowały.
Kompilator nie może zaakceptować funkcji językowej, której kosztu
w czasie wykonania nie da się kontrolować w miejscu użycia.

## 2. Uczciwość semantyczna {#2-semantic-honesty}

Nazwy typów opisują **znaczenie**, a nie **implementację**. Lista to
`List`. Tekst to `Text`. Mapa to `Map`. Wartość alokowana na stercie to
`Heap`. Wartość współdzielona przez zliczanie referencji to `Shared`.
Żadna z tych nazw nie ujawnia strategii implementacji.

Ta dyscyplina sięga głęboko:

- `List<T>` jest listą — wywołujący polegają na semantyce
  uporządkowanego indeksowania i iteracji, a nie na ustalonym układzie
  składowania.
- `Map<K, V>` jest mapą — strategie haszowania lub drzewa pozostają
  ukryte za tą samą publiczną powierzchnią API.
- `Heap<T>` oznacza „ta wartość żyje na stercie”. Jeśli optymalizator
  potrafi dowieść, że alokacja na stercie jest zbędna, pomija ją.
- `Shared<T>` oznacza „ta wartość ma współdzieloną własność”.
  Mechanika zliczania referencji nie należy do słownictwa użytkownika.

**Antywzorzec:** `Vec` (wektor — konkretny wybór implementacyjny).
`String` (konkretny bufor bajtów UTF-8). `HashMap` (konkretna strategia
haszowania). `Box` (konkretna nazwa alokacji na stercie, która nie
uogólnia się na wbudowane wzorce pojedynczej alokacji ani konteksty
oparte na arenach).

**Konsekwencja:** Biblioteka standardowa Verum jest *wymienna* pod
względem implementacji. Cel kompilacji, na którym alokacja na stercie
jest zakazana, może dostarczyć `List` opartą na arenie, a kod
użytkownika pozostaje bez zmian. Cel, dla którego mapy haszujące są
zbyt kosztowne, może dostarczyć `Map` opartą na B-drzewie bez zmian
w źródłach. Użytkownik importujący `core.collections.{List, Map}` oraz
`core.text.Text` (lub korzystający z reeksportów w `core.prelude`)
pisze kod działający na każdym celu wspieranym przez bibliotekę
standardową.

## 3. Domknięcie trójosiowe — C / V / E {#3-three-axis-closure-c-v-e}

Wobec każdego twierdzenia wartego sformułowania warto zadać trzy
pytania:

- **Konstruktywność (C) — czy istnieje świadek?** Czy ktoś może
  wręczyć instancję tego, o czym mowa (wartość, term dowodu,
  element zamieszkujący typ)?
- **Weryfikowalność (V) — czy istnieje sprawdzenie?** Czy istnieje
  efektywna procedura, która dla kandydata na świadka rozstrzyga,
  czy spełnia on twierdzenie?
- **Wykonywalność (E) — czy to się uruchamia?** Czy świadek redukuje
  się do wykonywalnego kodu na maszynie docelowej?

Te trzy osie są *niezależne*. Różne kombinacje dają jakościowo
odmienne statusy. Taksonomia cyklu życia w Verum używa tych trzech osi
do klasyfikacji każdego artefaktu za pomocą siedmiu kanonicznych
symboli epistemicznych — Twierdzenie (`[T]`), Definicja (`[D]`),
Warunkowe (`[C]`), Postulat (`[P]`), Hipoteza (`[H]`), Interpretacja
(`[I]`) oraz Wycofane (`[✗]`) — reprezentowanych w
`core.architecture.types.Lifecycle` obok starszych wariantów
planowania i wycofania z użycia (`Plan` oraz `Obsolete`). Status stanowi
część zewnętrznie obserwowalnego interfejsu artefaktu, uwidacznianą
przez bramki audytowe i system typów, a nigdy nie jest degradowany do
zwykłego komentarza.

Oto **operacyjny cykl życia** każdego twierdzenia:

```text
Hipoteza → Postulat / Warunkowe → Twierdzenie
  [H]        [P]   /     [C]          [T]
```

Twierdzenie `[T]` nie może opierać się na Hipotezie `[H]`. Kompilator
przechodzi graf cytowań i odrzuca regresje. Podniesienie statusu jest
jawnym działaniem inżynierskim.

Dyscyplina trójosiowa *nie* jest specyficzna dla Verum. Jest to
uniwersalny wzorzec porządkujący:

- Matematykę (dowód konstruktywny jest C-dodatni; niekonstruktywny
  dowód istnienia jest C-nieobecny).
- Inżynierię oprogramowania (komentarz TODO jest C-nieobecny; test
  własności badający próbkowane wejścia jest C-częściowy / V-częściowy /
  E-dodatni).
- Dokumentację (cytowanie zewnętrznego źródła jest C-zewnętrzne /
  V-zewnętrzne / E-trywialne).
- Architekturę (odręczny diagram jest C-częściowy / V-nieobecny /
  E-nieobecny; typowana adnotacja `@arch_module(...)` jest C-dodatnia /
  V-dodatnia / E-trywialna).

Wkładem Verum jest *mechanizacja* tej dyscypliny: status C/V/E każdego
artefaktu jest wyliczany przez kompilator, eksponowany przez
narzędzia oraz stanowi element nośny bramek audytowych.
**Zobacz [Architektura jako typy → przegląd CVE](/pl/docs/architecture-types/cve).**

## 4. Weryfikacja jest spektrum {#4-verification-is-a-spectrum}

Język wymagający dowodów wszędzie wycenia się poza obszar inżynierii
systemowej. Język nieprzyjmujący dowodów nigdzie wycenia się poza
obszar systemów krytycznych dla bezpieczeństwa. Verum dopuszcza oba
skrajne końce oraz każdy poziom pomiędzy nimi, indeksowane ściśle
monotoniczną liczbą porządkową tak, aby siła każdego poziomu była
porównywalna.

Drabina weryfikacji prowadzi od asercji w czasie wykonania (`runtime`)
i statycznego sprawdzania na poziomie typów (`static`), przez
zautomatyzowaną weryfikację formalną (`fast`, `formal`, `thorough`,
`reliable`, `complexity_typed`), taktyki dostarczane przez użytkownika
oraz dowody sprawdzane przez jądro (`proof`), krzyżowo walidowane
uzgodnienie wielu backendów z eksportem certyfikatów (`certified`),
spójność operacyjną w dwukierunkowych mostach (`coherent`,
`coherent_static`, `coherent_runtime`), aż po syntezę programów
(`synthesize`). Każdy poziom jest **co najmniej tak silny** jak każdy
poziom słabszy — promocja funkcji nigdy nie osłabia gwarancji.

Dyscyplina obowiązuje na poziomie funkcji, modułu lub całego projektu.
Prototyp zaczyna od `runtime`. Scalona funkcjonalność wspina się do
`static` lub `formal`. Funkcja krytyczna dla bezpieczeństwa wspina się
do `certified`. Twierdzenie kluczowe dla poprawności projektu wspina się
do `proof` lub `coherent`. Każda promocja to zmiana jednego atrybutu;
ciało funkcji pozostaje nieruchome.

**Antywzorzec:** Binarny podział na „zweryfikowane” i „niezweryfikowane”.
Funkcja, która „nie kompiluje się w trybie zweryfikowanym”, ponieważ
weryfikacja jest głównym przypadkiem użycia języka. Verum nie ma trybu
zweryfikowanego — weryfikacja jest dobrowolna w każdym miejscu użycia,
a zwykły kod nie ponosi kosztów weryfikacji formalnej, dopóki o nie
nie poprosi.

**Konsekwencja:** Verum sprawdza się równie dobrze jako język
implementacji bootloadera mikrokontrolera (zero weryfikacji formalnej),
obsługi sieciowej (typy uściślające na parserze), prymitywów
kryptograficznych (`@verify(formal)` dla własności stałoczasowych),
księgi płatniczej (`@verify(certified)` dla niezmiennika podwójnego
zapisu) oraz badawczego korpusu twierdzeń (`@verify(proof)` w całym
module) — *w obrębie tego samego projektu*. **Zobacz [Weryfikacja →
weryfikacja stopniowa](/pl/docs/verification/gradual-verification).**

## 5. Brak ukrytego stanu, brak ukrytych zależności {#5-no-hidden-state-no-hidden-dependencies}

Każda zależność jest **jawna**. Funkcja potrzebująca `Database`
deklaruje `using [Database]`. Funkcja potrzebująca `Logger` deklaruje
`using [Logger]`. Funkcja potrzebująca bieżącego czasu deklaruje
`using [Clock]`. Wywołujący dostarczają pasujących dostawców za pomocą
instrukcji `provide` (takich jak `provide Database = prod;` lub
`provide Logger = sink in { ... }`); nic nie jest wstrzykiwane niejawnie.

Ta sama gramatyka `using [...]` napędza **DI w czasie wykonania** oraz
**metaprogramowanie w czasie kompilacji**:

- Czas wykonania (`core.context.standard`): `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`,
  `Tracer` — dostawcy podłączani jawnie przez `provide`.
- Czas kompilacji (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — uprawnienia dostarczane przez kompilator,
  deklarowane w miejscu wywołania metaprogramowania.

Jedna dyscyplina wyszukiwania, jeden model kosztów. Koszt w czasie
wykonania to wyszukanie dostawcy (nanosekundy); koszt w czasie
kompilacji wynosi zero. Nie ma zmiennych lokalnych dla wątku, stanu
otoczenia, globalnych singletonów ani zmiennych środowiskowych
czytanych niejawnie przez bibliotekę standardową.

**Antywzorzec:** Ukryte zmienne globalne (sprawdzenie „jeśli `LOG_LEVEL`
jest ustawione...” wewnątrz loggera), modyfikowana w locie biblioteka
standardowa (test cicho podmieniający zegar systemowy), niejawne
wyjątki (rzucenie wyjątku zmienia zachowanie funkcji bez zmiany jej
deklaracji). Verum odrzuca każde z tych rozwiązań — każda własność
obliczeniowa funkcji jest śledzona w czasie kompilacji, a każda
zależność stanowi część jej sygnatury.

**Konsekwencja:** Refaktoring jest mechaniczny. Przeniesienie funkcji
do innego kontekstu sprowadza się do pytania, jakich dostawców
udostępnia nowy kontekst; sygnatura funkcji mówi, czy przeniesienie
jest dopuszczalne. Testowanie jest mechaniczne: test podłącza takich
dostawców, jakich chce. Nie istnieje biblioteka standardowa dla
„trybu testowego” — każdy cel kompilacji buduje się z tą samą
biblioteką standardową.

## 6. Architektura jest typem {#6-architecture-is-a-type}

Intencja architektoniczna — *co wolno robić temu modułowi, od czego
zależy, jakie niezmienniki zachowuje, na jakim etapie dojrzałości się
znajduje, na jakich podstawach metateoretycznych się opiera* — jest
typowaną adnotacją egzekwowaną przez kompilator. Osiem prymitywów
(Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum,
Shape) pokrywa cały słownik; adnotacja `@arch_module(...)` niesie pełny
typ architektoniczny danego `cog`.

Eskalacja uprawnień, naruszenie granicy, regresja cyklu życia, dryf
fundamentów, mieszanie poziomów, mieszanie rejestrów, złamanie łączności
kompozycji, przechodnia regresja cytowań — każde z nich stanowi stabilną
diagnostykę emitowaną w czasie budowania, ze stabilnym kodem błędu
przetrwałym względem poprawek redakcyjnych. Diagnostyka jest
ustrukturyzowanym wyjściem, które mogą konsumować narzędzia niższego
rzędu.

To właśnie ta zasada pozwala Verum skalować się do **systemów
sfederowanych** bez utraty dyscypliny sprawdzającej się na pojedynczym
układzie wbudowanym. Federacja usług, z których każda ma własne
niezmienniki brzegowe i powierzchnię uprawnień, jest typem
architektonicznym walidowanym przez kompilator w skali całego projektu.
Dryf w adnotacji dowolnej usługi ujawnia się jako diagnostyka, a nie
jako incydent produkcyjny.

**Antywzorzec:** Architektura oparta na diagramach. Diagramy rozjeżdżają
się z kodem; to kod jest źródłem prawdy, a diagramy dokumentują stan
historyczny. Verum znosi przepaść między diagramem a kodem, czyniąc
diagram typowaną adnotacją: istnieje jedno źródło prawdy i jest ono
sprawdzane.

**Konsekwencja:** Przegląd kodu przy zmianie architektonicznej staje się
przeglądem różnicy pojedynczej adnotacji. Kompilator wykonuje przejście
grafu. Kronika audytowa rejestruje zmianę. **Zobacz
[Architektura jako typy](/pl/docs/architecture-types).**

## 7. Zaufana baza jest na tyle mała, by przeczytać ją na jednym posiedzeniu {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Historia poprawności Verum *nie* brzmi „automatyczny weryfikator tak
powiedział, zaufaj nam”. Zaufana baza jest **jawna, warstwowa
i audytowalna**:

- Czytelne ręcznie źródłowe jądro startowe w Verum — minimalne reguły
  wnioskowania, zorganizowane jako jeden plik na regułę, plus
  wspierający kontekst, osąd oraz rusztowanie poprawności. Recenzent
  może przeczytać je od początku do końca bez zewnętrznych zależności.
- Minimalny program sprawdzający dowody w zaufanej bazie, wykonujący
  bezpośrednie dopasowywanie reguł z jawnym podstawianiem. Recenzent
  również może przeczytać go w całości.
- Rejestr audytowy rozkładający ślad metateoretyczny każdej reguły jądra
  — na jakich aksjomatach teorii mnogości się opiera, jakich uniwersów
  Grothendiecka wymaga, jakie zewnętrzne cytowania dopuszcza.

Drugie jądro algorytmiczne — normalizacja przez ewaluację, strukturalnie
odmienna od pierwszego — działa równolegle. Testowanie różnicowe
(differential testing) oblewa audyt w chwili, gdy oba jądra nie zgadzają
się co do jakiegokolwiek certyfikatu. Fuzzing mutacyjny rozszerza
sprawdzenie różnicowe na dowolnie ukształtowane certyfikaty, których
kanoniczna lista nie pokrywa. Syntetyczna szpilka żywotności zawsze
akceptująca pilnuje, aby sprawdzenie różnicowe nie było puste
(vacuous).

Każde zewnętrzne cytowanie jest rejestrowane za pomocą ustrukturyzowanej
trójki (nazwa frameworku, ścieżka lematu, łańcuch cytowania).
Cytowanie niezarejestrowanego aksjomatu jest błędem kompilacji. Granica
zaufania jest *przeliczalna*: `verum audit --framework-axioms` wypisuje
każde zewnętrzne założenie, od którego zależy projekt.

**Antywzorzec:** Zaufana baza zbyt duża, by przeczytać ją na jednym
posiedzeniu. Granica „ufamy LLVM”, która jest udokumentowana, ale nie
wyliczona. System dowodzenia, którego cytowane aksjomaty stają się
niewidzialne, ponieważ stanowią część preludium biblioteki standardowej.
Verum odrzuca każde z nich — granicą zaufania jest to, co recenzenci
mogą zaudytować, a audyt wymaga wyliczenia.

**Konsekwencja:** Dodanie nowego aksjomatu ramowego jest nośną decyzją
inżynierską widoczną w kronice audytowej. Usunięcie cytowanego aksjomatu
stanowi mierzalną redukcję bazy zaufania. Podniesienie reguły przyjętej
z zobowiązaniem (admitted-with-IOU) do rozstrzygniętej przez framework
jest konkretną, przypisywalną poprawą. **Zobacz [Architektura →
zaufane jądro](/pl/docs/architecture/trusted-kernel).**

## 8. Jedno źródło, bez rozwidlenia na dialekty {#8-single-source-no-fork-between-dialects}

Kod źródłowy projektu Verum kompiluje się dla interpretera, celu AOT,
celu GPU, celu wbudowanego, audytu weryfikacyjnego, eksportu dowodów
oraz ekstrakcji programów — wszystko z tych samych plików `.vr`. Nie ma
„dialektu badawczego” i „dialektu produkcyjnego”, nie ma „trybu
sprawdzanego” i „trybu niesprawdzanego”, nie ma „trybu ścisłego”, który
wyłącza połowę języka.

Profile zawężają to, co emituje zestaw narzędzi (profil wbudowany
usuwa zależność od alokatora sterty; profil `no_std` usuwa bibliotekę
standardową), ale nie zmieniają języka źródłowego. Funkcja działająca
w profilu desktopowym kompiluje się identycznie w profilu wbudowanym,
jeśli nie zależy od funkcji ograniczonej przez profil.

Ta sama dyscyplina dotyczy poziomów weryfikacji: `@verify(runtime)`
i `@verify(certified)` to dwie wartości atrybutu; ciało funkcji jest
identyczne. Podniesienie poziomu weryfikacji jest czystą zmianą
atrybutu, a nie przepisaniem kodu.

**Antywzorzec:** Języki rozwidlające się na niekompatybilne dialekty
wzdłuż osi weryfikacji lub platformy docelowej. Języki wymagające
osobnego „języka specyfikacji” obok języka implementacji. Języki,
w których weryfikowalny podzbiór jest ściśle mniejszy od języka
implementacji i wymusza ponowną implementację, gdy funkcja zostaje
poddana weryfikacji. Verum odrzuca każde z nich.

**Konsekwencja:** Refaktoring funkcji od „dostarczonej bez weryfikacji”
do „dostarczonej z weryfikacją formalną” to promocja poziomu weryfikacji
plus ewentualnie deklaracja typu uściślającego. Ciało funkcji pozostaje
nieruchome. To samo działa w drugą stronę — degradacja funkcji (prototyp
badawczy wracający do szybkiego eksperymentu) jest zmianą pojedynczego
atrybutu.

## 9. Przyjazność dla audytu z samej konstrukcji {#9-audit-friendly-by-construction}

Każde twierdzenie wygłaszane przez Verum jest **mechanicznie
obserwowalne**. Bramki audytowe emitują ustrukturyzowany JSON —
wersjonowany schematem, przypięty do wersji jądra, nadający się do
archiwizacji. Porównaj dwa raporty między wydaniami, aby zobaczyć
dokładnie, co zmieniło się w postawie zaufania projektu.

Kategorie audytu zorganizowane są w pasmach — poprawność jądra,
typowanie architektoniczne, cytowania frameworków, higiena artykulacji,
międzyformatowy eksport dowodów, plany mechanizacji, narzędzia oraz
pojedynczy agregator pakietu dający nośny werdykt dla całego projektu.
Zielony pakiet jest ustrukturyzowanym zobowiązaniem, że *każde*
wymienione twierdzenie zostało mechanicznie zweryfikowane w chwili
audytu.

**Antywzorzec:** Twierdzenie „zaufaj mi, to jest zweryfikowane” bez
poparcia w ustrukturyzowanym artefakcie. Odznaka statusu, której
znaczenie zależy od tego, z którego uruchomienia CI pochodzi. Tryb
weryfikacji, w którym brak ostrzeżeń interpretuje się jako sukces. Verum
odrzuca każde z nich — zielony audyt jest ustrukturyzowanym artefaktem
o stabilnym schemacie i kształcie nadającym się do porównywania różnic.

**Konsekwencja:** Postawa weryfikacyjna projektu jest artefaktem
utrzymywalnym. Wdrożenie nowego współtwórcy obejmuje lekturę kroniki
audytowej, a nie przesłuchiwanie starszych inżynierów w sprawie
„rzeczywistej” granicy zaufania projektu. Audyty zgodności stają się
zautomatyzowaną operacją porównywania kroniki. **Zobacz
[Architektura jako typy → protokół audytu](/pl/docs/architecture-types/audit-protocol).**

## 10. Radykalna ekspresyjność tam, gdzie na siebie zarabia {#10-radical-expressiveness-where-it-earns-its-keep}

Powyższe zasady są ograniczeniami. Druga strona — to, co Verum *dopuszcza*
— opiera się na dyscyplinie „ekspresyjności tam, gdzie na siebie
zarabia”. Język dopuszcza:

- **Typy uściślające** w samym systemie typów, a nie jako osobna
  warstwa. `Int { self > 0 }` jest typem; funkcje na nim działają przez
  zwykłe wnioskowanie o typach; silnik weryfikacji zamyka predykaty
  w miejscach użycia; środowisko wykonawcze nigdy nie widzi uściślenia.
- **Typy zależne** z Σ, Π, typami identyczności oraz ścieżkami
  kubicznymi. Tablica indeksowana długością `[T; n]` (lub para zależna
  `type SizedVec is n: Int, data: [Int; n];`), której długość jest liczbą
  całkowitą na poziomie typów, komponuje się ze zwykłymi wywołaniami
  generycznymi. Ścieżka `Path<A>(a, b)` między dwiema wartościami jest
  pierwszoklasowym dowodem ich równości.
- **Typy liniowe i afiniczne** dla zasobów, które muszą zostać użyte
  dokładnie raz lub co najwyżej raz. Atrybuty wiązań `@quantity(0)`,
  `@quantity(1)` oraz `@quantity(omega)` wybierają krotności
  substrukturalne obok deklaracji typów `affine` bez opuszczania
  standardowej dyscypliny sprawdzania typów.
- **Polimorfizm wyższego rzędu** (`fn<R>(...)`) dla abstrakcji w stylu
  transduktorów oraz kodu przekształconego do CPS.
- **Polimorfizm wierszowy** dla rekordów typowanych strukturalnie oraz
  otwartych typów komunikatów używanych przez frameworki systemów
  rozproszonych.
- **Ilorazowe typy indukcyjne oraz wyższe typy indukcyjne (HIT)** do
  rozumowania o klasach równoważności, monadach wolnych i strukturach
  wyższych kategorii.
- **DSL taktyk z metaprogramowaniem** dla dowodów, których
  zautomatyzowany silnik weryfikacji nie potrafi zamknąć samodzielnie.
  Taktyki produkują termy jądra; jądro je sprawdza; nic nie ucieka
  poza granicę zaufania.
- **Ewaluacja w czasie kompilacji** poprzez ten sam system kontekstów,
  z którego korzysta czas wykonania. Metaprogramowanie ma dostęp do
  informacji o typach, dostępu do AST, przeszukiwania kodu i refleksji
  schematu.
- **Obniżanie do GPU** poprzez MLIR dla zadań o kształcie tensorowym,
  które wymagają równoległości wykraczającej poza warstwę SIMD procesora.

Każda funkcja podlega tej samej dyscyplinie co reszta języka: płać
tylko za to, czego używasz, brak ukrytego stanu, brak ukrytego środowiska
wykonawczego, mechanika ulega wymazaniu, chyba że jawnie o nią
poprosisz. Projekt, który nie potrzebuje ścieżek kubicznych, nie zobaczy
w skompilowanym pliku binarnym żadnej maszynerii ścieżek kubicznych.

## Jak zasady się składają {#how-the-principles-compose}

Zasady składają się w jedną spójną dyscyplinę:

- **Płać tylko za to, czego używasz** + **uczciwość semantyczna** →
  biblioteka standardowa wymienna pod względem implementacji między
  celami kompilacji bez zmiany miejsc wywołań.
- **Domknięcie trójosiowe** + **architektura jest typem** → taksonomia
  architektonicznego cyklu życia, w której status każdego `cog` jest
  widoczny dla kompilatora i eksponowany w raportach audytowych.
- **Weryfikacja jest spektrum** + **jedno źródło bez dialektów** →
  płynne przejście od prototypu do kodu zweryfikowanego bez
  przepisywania ciał funkcji.
- **Brak ukrytego stanu** + **zaufana baza wystarczająco mała do
  przeczytania** → granica zaufania, która jest przeliczalna
  i sprawdzalna od początku do końca.
- **Przyjazność dla audytu** + **architektura jest typem** → kroniki
  audytowe nadające się do porównywania różnic, w których każda zmiana
  architektoniczna zostawia ślad.
- **Płać tylko za to, czego używasz** + **radykalna ekspresyjność** →
  język dopuszczający typy zależne, ścieżki kubiczne, zasoby liniowe
  i metaprogramowanie bez narzucania kosztu prostym przypadkom użycia.

Usunięcie którejkolwiek z dziesięciu zmienia język. Osłabienie
którejkolwiek z dziesięciu przesuwa grupę docelową. To ich połączenie
czyni Verum jednym językiem źródłowym dla firmware’u mikrokontrolerów,
kodu aplikacyjnego, inżynierii poprawności oraz czystej matematyki.

## Dokąd udać się dalej {#where-to-go-next}

- [Przegląd języka w praktyce](/pl/docs/getting-started/tour) pokazuje
  tę dyscyplinę w kodzie.
- [Architektura jako typy](/pl/docs/architecture-types) to miejsce,
  w którym zasady domknięcia trójosiowego i „architektura jest typem”
  spotykają się w dużej skali.
- [Weryfikacja](/pl/docs/category/verification) to miejsce, w którym
  spektrum zostaje zrealizowane od początku do końca.
- [Referencja gramatyki](/pl/docs/reference/grammar-ebnf) to miejsce,
  w którym utrwalone są formy powierzchniowe.
- [Protokół audytu](/pl/docs/architecture-types/audit-protocol) to
  miejsce, w którym zoperacjonalizowano mechaniczną obserwowalność.
