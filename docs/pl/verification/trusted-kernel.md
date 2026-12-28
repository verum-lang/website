---
sidebar_position: 4
title: Zaufane jądro
description: "Dokumentacja Verum: Zaufane jądro."
locale: "pl"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/pl/docs/verification/trusted-kernel"
---

# Zaufane jądro {#the-trusted-kernel}

Verum posiada niewielki mechanizm sprawdzający termy dowodowe oraz szerszą infrastrukturę
weryfikacyjną w tej samej skrzyni (crate). Ta strona opisuje minimalny
rachunek certyfikatów oraz otaczające go mechanizmy audytu. Zaakceptowany
certyfikat ustanawia formalne orzeczenie sprawdzone przez ten punkt wejścia,
z zastrzeżeniem jego implementacji i środowiska wykonania.

| Powierzchnia | Rola |
|---|---|
| `proof_checker` | Bezpośrednie sprawdzanie domkniętych certyfikatów typów zależnych i zwykłej indukcji |
| `proof_checker_nbe` | Alternatywny algorytm konwersji i sprawdzania dla tego samego fragmentu |
| `kernel_v0` oraz `KernelRuleId` | Opisy bootstrapu, manifesty reguł i zadeklarowane wymagania metateoretyczne |

[Granica architektury](../architecture/trusted-kernel.md) odróżnia
te elementy od szerszego rachunku `CoreTerm` i poświadczeń SMT.
[Profil systemu wiedzy](./knowledge-systems.md) opisuje odtwarzalne
dopuszczanie i użycie w systemie Noesis.

---

## Szybki start {#quick-start}

Przepuść ograniczony lemat o punkcie środkowym wraz z odpowiadającą mu funkcją wykonywalną przez potok zobowiązań dowodowych:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Dlaczego LCF i dlaczego tak małe {#1-why-lcf-and-why-so-small}

Ścieżka termów dowodowych podąża za zasadą małego zaufanego mechanizmu sprawdzającego,
centralną także dla systemów w stylu LCF i współczesnych asystentów dowodzenia. Konstrukcja
dowodu może być złożona; o akceptacji decydują jawne reguły sprawdzania.

1. Ustalony rachunek określa termy, orzeczenia i reguły konwersji.
2. Taktyki lub inne generatory proponują termy w tym rachunku.
3. Mechanizm sprawdzający waliduje każdy term względem jego pełnego deklarowanego typu.

Argument warunkowy jest precyzyjny: jeśli te reguły sprawdzania są poprawne,
a ich implementacja i wykonanie je zachowują, zaakceptowany term
ustanawia swoje formalne orzeczenie przy podanych założeniach. Argument ten
nie certyfikuje translacji kodu źródłowego ani nie zastępuje świadka solvera
natywną derywacją. Szersze ścieżki SMT i rejestru mają dodatkowe
zależności zaufania, opisane w [referencji granic jądra](../architecture/trusted-kernel.md).

Minimalny mechanizm sprawdzający celowo obsługuje mniejszy język niż
szerszy kompilator. Ułatwia to inspekcję jego kontraktu, ale nie
ustanawia przewagi pod względem rozmiaru ani poprawności nad innymi asystentami dowodzenia.
Termy typów uściślających, kubiczne, modalne oraz aksjomatów SMT nie stają się dopuszczalne
jedynie dlatego, że ich implementacje współdzielą skrzynię `verum_kernel`.

---

## 2. Warstwa A — `kernel_v0` (bootstrap po stronie Verum, 10 reguł) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` jest lustrzanym odbiciem mechanizmu sprawdzającego zaufanej bazy w **języku Verum**.
Znajduje się w `core/verify/kernel_v0/` i dostarcza:

- Kanoniczny manifest 10 reguł (jeden plik `.vr` na regułę w katalogu
  `rules/`).
- Lematy o poprawności w katalogu `lemmas/` (jeden plik na wyprowadzony lemat
  strukturalny: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Postaci orzeczeń dla poszczególnych reguł w `judgment.vr` (na najwyższym poziomie obok
  `context.vr` oraz `core_term.vr`).

Dziesięć reguł:

| Plik | Reguła | Co robi |
|------|--------|---------|
| `rules/k_var.vr` | `K-Var` | Wyszukiwanie zmiennej `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Formowanie uniwersum `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Formowanie typu Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Wprowadzenie λ-abstrakcji |
| `rules/k_app_elim.vr` | `K-App-Elim` | Eliminacja aplikacji |
| `rules/k_sub.vr` | `K-Sub` | Kumulatywność uniwersów |
| `rules/k_beta.vr` | `K-Beta` | β-konwersja `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-równoważność `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Ścisła pozytywność (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Dopuszczenie aksjomatu szkieletowego |

Model źródłowy udostępnia surowe termy języka obiektowego poprzez `core_term`.
Moduł `judgment` jest właścicielem prywatnych danych struktury `Derivation`. Funkcje
reguł sprawdzają konteksty oraz typy swoich przesłanek przed
skonstruowaniem wyniku. Funkcji `extend_context` używa się z derywacją, której
term jest typem. Wyszukiwanie zmiennej podnosi zapamiętany typ zmiennej wiązanej do
bieżącego kontekstu. Wprowadzenie uniwersum zwraca `None`, gdy kolejny
poziom uniwersum przekracza `Int.MAX`. Aplikacja podstawia argument
za zmienną wiązaną w kodziedzinie i odrzuca niereprezentowalny indeks. Konwersja odtwarza skierowane kroki świadka względem typu
przenoszonego przez oryginalną derywację.

`term_of` oraz `type_of` zwracają wartości opcjonalne. Świadek pozytywności
opisuje deklarację konstruktora i nie ma ani termu, ani typu.
Aksjomat szkieletowy (forward axiom) ma zadeklarowany typ i wymaga zapieczętowanej autoryzacji powiązanej
z kontekstem. Biblioteka źródłowa nie ma publicznego wystawcy takich
autoryzacji. Natywny mechanizm sprawdzania dowodów oraz audyt manifestu dostarczają
odrębnego świadectwa względem sprawdzania typów tych modułów źródłowych.

Bramka audytu `verum audit --kernel-v0-roster` przechodzi po
manifeście i potwierdza, że każda reguła ma odpowiadający jej plik
`.vr`. Rozbieżność między manifestem a systemem plików skutkuje błędem budowania.

`kernel_v0` jest celowo napisane w kodzie źródłowym Verum, a nie w
języku implementacji hosta.
Manifest utworzony w `core/verify/kernel_v0/` jest konsumowany przez
`KernelV0Kernel` — oparty na manifeście slot opakowujący w
[bramce jądra różnicowego](./two-kernel-architecture.md).
Slot ten kotwiczy strukturalne sprawdzanie typów, czystość audytu manifestu,
ślad metapoprawności oraz ścisłą dyspozycję funkcji wewnętrznych dla poszczególnych reguł;
przyszłe wersje mogą dodatkowo kompilować sam manifest
Verum do samohostowanego mechanizmu sprawdzającego.

---

## 3. Warstwa B — `proof_checker` (zaufana baza) {#3-layer-b-proofchecker-the-trusted-base}

Zaufana baza znajduje się w module `proof_checker` i
implementuje rozszerzony rachunek konstrukcji (Calculus of Constructions): funkcje
zależne (Π), pary zależne (Σ), intensjonalne typy identycznościowe
(Id), typy indukcyjne pierwszego rzędu oraz przezroczyste definicje lokalne wraz z
wyrażeniami poziomów polimorficznymi względem uniwersów.

Reguły sprawdzania są następujące:

| # | Reguła | Sygnatura (nieformalna) |
|---|--------|-------------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Dziedziny indeksów i pola konstruktorów są poprawnie uformowane; pola leżą w zadeklarowanym uniwersum; indeksy rekurencyjne i wynikowe sprawdzają się względem teleskopu indeksów |
| 15 | T-Construct | Konstruktor należy do kompletnej deklaracji; jego argumenty sprawdzają się względem pól zależnych i wyznaczają indeksy wynikowe |
| 16 | T-Induct | Motyw obejmuje wszystkie indeksy oraz wartość indeksowaną; każda gałąź sprawdza się względem wygenerowanego teleskopu, w tym hipotez indeksowanych rekurencyjnie |
| 17 | T-Let | Sprawdź wartość, a następnie sprawdź ciało z tą przezroczystą definicją w zakresie |

Równość definicyjna (T-Conv) sprawdza `α + β + η + level-eq + ι`,
gdzie `ι` to reguła β indukcji po ścieżkach `J(_, h, refl) → h` oraz
β-projekcja `fst(a, _) → a` / `snd(_, b) → b`. Zwykła indukcja redukuje się
na konstruktorze, wstawiając wywołania rekurencyjne tylko w zadeklarowanych polach rekurencyjnych.
Definicja lokalna rozwija się poprzez podstawienie bezpieczne względem przechwytywania zmiennych. Reguła η dla par zależnych
utożsamia `(fst(p), snd(p))` z `p` przy ich sprawdzonym wspólnym typie; nie
utożsamia zamienionych ani zduplikowanych składowych.

Język `Term` zawiera następujące warianty:

| Wariant | Przechowuje | Rola |
|---|---|---|
| `Var(i)` | indeks de Bruijna `i` | odwołanie do zmiennej wiązanej |
| `Universe(l)` | wyrażenie poziomu `l` | uniwersum; żyje w `Universe(succ l)` |
| `Pi(A, B)` | dziedzina + kodziedzina | zależny typ funkcyjny `Π x:A. B` |
| `Lam(A, b)` | ciało z adnotacją typu | typowana λ-abstrakcja |
| `App(f, x)` | funkcja + argument | aplikacja |
| `Sigma(A, B)` | dziedzina + kodziedzina | typ pary zależnej `Σ x:A. B` |
| `Pair(a, b)` | obie składowe | konstruktor pary `(a, b)` |
| `Fst(p)` | para | pierwsza projekcja |
| `Snd(p)` | para | druga projekcja |
| `Id { ty, lhs, rhs }` | nośnik + punkty końcowe | typ identycznościowy `Id(A, a, b)` |
| `Refl(value)` | wartość | dowód zwrotności `refl a` |
| `J { motive, base, scrutinee }` | predykat + przypadek bazowy + ścieżka | transport równości zależny od punktów końcowych |
| `IdElim { motive, base, scrutinee }` | motyw zależny od ścieżki + przypadek bazowy + ścieżka | bazowa indukcja identycznościowa (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | pełna deklaracja i teleskop indeksów | tożsamość typu danych indeksowanego |
| `Construct { data, constructor, args }` | deklaracja + indeks konstruktora + pola | aplikacja własnego konstruktora |
| `Induct { scrutinee, motive, cases }` | wartość + rodzina wynikowa + gałęzie | zwykła indukcja zależna |
| `Let { value, body }` | sprawdzona wartość + ciało wiążące indeks zero | przezroczysta definicja lokalna |

Tożsamość typu danych obejmuje pełną deklarację, nie tylko jego nazwę.
Pole konstruktora ma postać `Value(type)`, `Dependent(type)`, `Recursive` lub
`RecursiveAt(indices)`.
Typy `Value` korzystają z otaczającego kontekstu; typy `Dependent` dodatkowo widzą
jedno wiązanie dla każdego poprzedzającego pola, z najnowszym polem pod indeksem zero.
`Recursive` oznacza tę samą nieindeksowaną deklarację; `RecursiveAt` aplikuje
otaczającą rodzinę do indeksów w kontekście poprzedzających pól. Każdy konstruktor
dostarcza także swoich indeksów wynikowych w kontekście wszystkich swoich pól. Dziedziny indeksów
mogą zależeć od wcześniejszych indeksów. Konstrukcja sprawdza każdy argument i wyprowadza
wynik z tych indeksów; nie ufa deklarowanemu indeksowi wynikowemu.
Wszystkie typy pól muszą być
poprawnie uformowane w uniwersum deklaracji. Gałęzie wiążą każde pole w
kolejności deklaracji, a bezpośrednio po nim jego hipotezę indukcyjną, gdy
pole jest rekurencyjne. Późniejsze pola zależne odnoszą się do wartości pól, a nie do
wstawionych hipotez. Taka reprezentacja
sprawdza pozytywność przez konstrukcję i nie dopuszcza aliasów nazw wprzód.

Przezroczyste definicje lokalne zachowują swoje sprawdzone typy. Ponowne użycie definicji
sprawdza konwersję względem tego typu przed rozpatrzeniem jej ciała; oczekiwane
rodziny par zależnych nadal mogą wymagać sprawdzenia oryginalnego wprowadzenia.
Mechanizm sprawdzający oparty na podstawianiu utrzymuje acykliczne definicje i ich typy współdzielone w
ich oryginalnej ramce wiązań. Redukcja do słabej postaci głowowej rozwija definicję tylko wtedy, gdy
jej wartość jest potrzebna; konwersja śledzi każde dodatkowe wiązanie teleskopu. Pozwala to
uniknąć rozwijania całych bibliotek dowodów w każdym miejscu użycia, przy zachowaniu zakresu leksykalnego
oraz istniejącego budżetu redukcji. Mechanizm sprawdzający oparty na normalizacji
przechwytuje tylko przywoływane sloty środowiska, zachowując lokalne wiązania teleskopu.
Wnioskowanie dla lambdy sprawdza każdą dziedzinę po kolei i normalizuje końcową sygnaturę
zależną jednokrotnie, unikając wielokrotnej normalizacji przy każdym otaczającym wiązaniu.

Natywne dopuszczanie ogranicza rozmiar wejścia, liczbę węzłów logicznych oraz głębokość wiązań oddzielnie
od fizycznego zagnieżdżenia JSON. Odizolowany proces roboczy egzekwuje także budżety czasu CPU i czasu zegarowego
oraz próg zakończenia z powodu zużycia pamięci. Przekroczenie dowolnego budżetu zasobów skutkuje
nierozstrzygającą odmową, nigdy zaś zaakceptowanym dowodem ani kontrprzykładem.

### 3.0 Polimorfizm uniwersów — wyrażenia poziomów {#3-0-universe-polymorphism-level-expressions}

Uniwersa nie są płaską 32-bitową drabiną; nośnikiem jest
strukturalne wyrażenie `Level` obsługujące schematy polimorficzne
względem uniwersów. Poziom ma następujące postaci:

- **`Concrete(n)`** — domknięty poziom `Type@n` dla pewnej liczby naturalnej `n`.
- **`Var(u)`** — zmienna poziomu `Type@u`, używana przez schematy
  polimorficzne.
- **`Succ(l)`** — następnik `l + 1`.
- **`Max(a, b)`** — kres górny `max(a, b)` dwóch poziomów.
- **`Offset(l, n)`** — dokładne dodawanie `l + n`, przechowywane zwięźle zamiast
  alokowania jednego węzła następnika na jednostkę.

Równość poziomów wykorzystuje algebraiczną normalizację następników i maksimów.
Wyrażenia domknięte, których wartości mieszczą się w nośniku konkretnym, mogą zredukować się do
poziomu `Concrete`. Następnik wykraczający poza ten nośnik musi zachować swoją dokładną
strukturę symboliczną; nasycenie go do największego poziomu konkretnego
utożsamiłoby różne uniwersa. Bezpośredni mechanizm sprawdzający oraz mechanizm NbE współdzielą tę algebrę
poziomów, więc samo porównanie między nimi nie jest w stanie wykryć każdej usterki w niej występującej.
Niezależny referencyjny mechanizm sprawdzający w Lean również dekoduje i normalizuje zwięzłe
wyrażenia `Offset`. Jego mechanizmy kontrolne odtwarzania obejmują duże i zagnieżdżone przesunięcia,
wyciąganie wspólnego prefiksu, przepełnienie konkretne oraz zmienione ograniczenia poziomów. Oba
dekodery formatu przesyłowego odrzucają pola całkowitoliczbowe spoza zakresu oraz niejednoznaczne obiekty
konstruktorów. Zwięzła reprezentacja pozwala uniknąć pracy proporcjonalnej do przesunięcia liczbowego;
równość pozostaje konserwatywna dla wyrażeń symbolicznie różnych.

Wnioskowanie o konkretnych uniwersach nadal może odrzucić następnik, który nie może być
reprezentowany przez jego ograniczone API. Dokładna normalizacja symboliczna nie
ustanawia zupełności dla dowolnie dużych poziomów ani nie eliminuje limitów
zasobów. Dekoder akceptuje starsze poziomy liczbowe oraz obsługiwane
postaci strukturalne. Konsument, który nie implementuje `Offset`, musi odrzucić
ten konstruktor; nie wolno mu reinterpretować go jako nasyconego poziomu konkretnego.
Identyfikatory mechanizmu sprawdzającego i formatu certyfikatu należą do profilu weryfikacji.

Schemat polimorficzny `λ(A : Type@u). λ(x : A). x` przechodzi sprawdzanie typów pod typem
`Π(A : Type@u). Π(_ : A). A` dla każdej zmiennej poziomu `u` —
jądro nigdy nie musi konkretyzować `u`.

Maksymalnie nasycony `Concrete(MAX)` nie ma reprezentowalnego konkretnego
następnika, więc `Universe(Concrete(MAX))` jest odrzucane z błędem
`UniverseOverflow` zamiast zawinięcia do `Universe(Concrete(0))`, co
zachowuje ścisłą stratyfikację uniwersów.

Jądro udostępnia dwukierunkowe API: `infer` syntetyzuje
typ dla termu w kontekście; `check` weryfikuje, czy term ma
dany typ. Razem implementują pełną dyscyplinę sprawdzania typów
siedemnastu reguł.

### 3.1 Czego ta warstwa NIE robi {#3-1-what-this-layer-does-not-do}

Celowe ograniczenie zakresu. Zaufana baza NIE:

- Nie sprawdza typów uściślających (`Int { p }` wymaga SMT — jest to obsługiwane
  przez szerszą infrastrukturę, a nie przez zaufaną bazę).
- Nie rozstrzyga arbitralnych zdań ani równości wykraczających poza zaimplementowane reguły konwersji.
- Nie sprawdza typów prymitywów kubicznych (HComp / Transp / Glue) — te
  nadbudowują się nad zaufaną bazą poprzez zestaw reguł szerszego jądra.
- Nie dokonuje inspekcji aksjomatów cytowanych przez `@framework` (są to liście,
  którymi zajmuje się audyt grafu aplikacji).
- Nie obsługuje wzajemnie rekurencyjnych typów danych ani zagnieżdżonych czy funkcyjnych pól rekurencyjnych.
  Typy danych pierwszego rzędu oraz rodziny indeksowane, w tym wektory indeksowane długością,
  są obsługiwane bezpośrednio.
  Aksjomat `kernel_v0` nie rozszerza `proof_checker::Term`.

Kompromis ten jest zamierzony. Szersze jądro dopuszcza więcej programów
bezpośrednio; węższe jądro zmniejsza *powierzchnię, którą recenzent musi
poddawać audytowi*. Verum równoważy ten kompromis, uwzględniając Π / Σ /
Id oraz strukturalną indukcję pierwszego rzędu. Operacje kubiczne, uściślenia i
bogatsze sygnatury typów danych pozostają oddzielone od tego przenośnego fragmentu
certyfikatu. Ani manifest reguł, ani etykieta audytu nie dostarczają brakującego dowodu.

### 3.1a Konstrukcje wyprowadzalne w zaufanej bazie {#3-1a-derived-constructions-in-the-trusted-base}

Gdy Π / Σ / Id są w pełni sprawdzalne przez jądro, następujące konstrukcje są wyprowadzalne
bez dodawania żadnych kolejnych reguł:

- **Koniunkcja** jako `Σ x:A. B` (niezależne Σ)
- **Kwantyfikator egzystencjalny** jako `Σ x:A. P x` (zależne Σ)
- **Symetria** równości: `J(λx. Id(A, x, a), refl_a, p)` ma
  typ `Id(A, b, a)`, jeśli `p : Id(A, a, b)`
- **Przechodniość** jako zagnieżdżone `J`
- **Transport** wzdłuż ścieżki: `J(λx. P x, h, p)` przenosi
  `h : P a` do wartości typu `P b`
- **Kongruencja** funkcji `f`: motyw `λx. Id(B, f(a), f(x))` rozładowany
  przez `J` w `refl_(f(a))`

Te derywacje są sprawdzane przez jądro, gdy użytkownik je nazwie;
zaufana baza nie musi rozpoznawać ich składniowo.

Ekstensjonalność funkcji jest osobnym, jawnie wybieranym fundamentem.
[Profil `verum-native-funext/1`](/pl/docs/tooling/native-proof-replay#function-extensionality)
sprawdza uniwersalny dowód punktowy przed skonstruowaniem równości funkcji
zależnych. Domyślny profil intensjonalny oraz `Certificate::verify` odrzucają
tę dodatkową regułę. Jej term dowodowy pozostaje nieprzezroczysty; nie wprowadza ona refleksji
równości ani nieistotności dowodów (proof irrelevance).

### 3.2 Cykl życia `Certificate` w tej warstwie {#3-2-the-certificate-lifecycle-at-this-layer}

`Certificate` to strukturalny świadek konsumowany przez zaufaną
bazę — para `(term, claimed_type)`, gdzie `term` jest
termem dowodowym, a `claimed_type` typem, który według deklaracji term
zamieszkuje.

`verum check-proof file.vproof` wywołuje `Certificate::verify` na domkniętym
certyfikacie JSON. Jego pole `metadata` ma charakter diagnostyczny, a nie jest źródłem dodatkowych
aksjomatów. `verum audit --proof-term-library` testuje włączoną do repozytorium
kolekcję certyfikatów, w tym kontrole odrzucające.

Elaboracja ze źródła jest węższym interfejsem. `from_theorem_decl` odrzuca
parametry generyczne/wartości oraz klauzule `requires`; `from_fn_decl` oraz
`from_refined_type` odrzucają swoje postaci źródłowe. Pozostawia to dostępne jawne formalne
konstruowanie celów oraz sprawdzanie termów dowodowych bez roszczenia sobie wiernej
translacji AST. Zob. [granica między źródłem a celem](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` to inna ścieżka: skanuje moduły
projektu i wywołuje szerszą fasadę `KernelRecheck` dla wybranych
sprawdzeń uściśleń, uniwersów i spójności. Nie jest to zapewnienie, że
każde twierdzenie w tych modułach zostało przetłumaczone na ten minimalny rachunek.
Należy sprawdzać pominięte pliki oraz konkretny mechanizm sprawdzający wskazany w każdym raporcie.

---

## 4. Warstwa C — rejestr audytu `KernelRuleId` (7 reguł) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Trzecia warstwa *nie* jest mechanizmem sprawdzającym — jest **rejestrem audytu**
do wyliczania śladu metapoprawności. Znajduje się w module
`zfc_self_recognition`. Siedem kanonicznych reguł niesie jawny
rozkład na ZFC + liczby nieosiągalne:

| Znacznik | Cel |
|---|---|
| `K-Refine` | ścisłe co do głębokości wyodrębnianie (comprehension) |
| `K-Univ` | niesprzeczność uniwersów |
| `K-Pos` | ścisła pozytywność (Berardi 1998) |
| `K-Norm` | silna normalizacja |
| `K-FwAx` | dopuszczanie aksjomatów szkieletowych (tylko Prop) |
| `K-Adj-Unit` | tożsamość jedności α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | tożsamość kojedności α ⊣ ε |

Metoda `required_meta_theory()` każdej reguły zwraca zadeklarowane przez nią aksjomaty
ZFC (spośród 9 w `ZfcAxiom::full_list()`) wraz z liczbami
nieosiągalnymi (ze zbioru `InaccessibleLevel = { Kappa1, Kappa2 }`),
na których opiera się dana reguła:

| Reguła | Aksjomaty ZFC | Nieosiągalne | Cytowanie |
|--------|---------------|--------------|-----------|
| K-Refine | Wyodrębnianie, Zastępowanie, Regularność | — | Stratyfikacja głębokościowa nad wyodrębnianiem (Yanofsky 2003) |
| K-Univ | Zastępowanie, Para, Suma, Zbiór potęgowy | κ_1 + κ_2 | Model uniwersów Grothendiecka: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (nośnik dla klasyfikatora ∞-kategorii) |
| K-Pos | Regularność, Wyodrębnianie | — | Berardi 1998: niepozytywna rekurencja ⇒ ⊥; dowód blokujący używa ∈-indukcji (Regularność) |
| K-Norm | Regularność, Zastępowanie, Wyodrębnianie | κ_1 | Huber 2019 + warunek uboczny K-FwAx; pozaskończony model SN żyje w U_κ_1 |
| K-FwAx | Para, Suma, Wyodrębnianie | — | Dopuszczenie tylko dla Prop; Para+Suma budują zbiór aksjomatów, Wyodrębnianie bramkuje typ ciała |
| K-Adj-Unit | Zastępowanie, Para, Suma | κ_1 | Jedność α ⊣ ε (Diakrisis 108.T); (∞,1)-kategorialne sprzężenie modelowane w U_κ_1 |
| K-Adj-Counit | Zastępowanie, Para, Suma | κ_1 | Kojedność α ⊣ ε (Diakrisis 108.T); taki sam kształt sprzężenia jak jedność |

Biorąc sumę po wszystkich siedmiu regułach, jądro sięga po
**6 z 9 aksjomatów ZFC** — Parę, Sumę, Wyodrębnianie,
Zastępowanie, Regularność, Zbiór potęgowy — oraz **2 liczby kardynalne silnie
nieosiągalne** (κ_1 i κ_2). Ekstensjonalność, Nieskończoność oraz Wybór
nie są używane przez żadną bieżącą regułę jądra. Suma siedmiu reguł jest
zatem właściwym podzbiorem kanonicznej bazy „ZFC + 2 liczby nieosiągalne”,
co sprawia, że orzeczenie metapoprawności
(zob. [§4.1](#4-1-the-kernel-meta-soundness-predicate)) jest możliwe do utrzymania.

### 4.1 Predykat metapoprawności jądra {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` udostępnia predykat `kernel_meta_soundness_holds()`,
który przechodzi po `required_meta_theory()` każdej reguły jądra
i potwierdza, że każde wymaganie jest **ograniczone przez** ZFC + 2 liczby nieosiągalne
(inkluzja zbiorów, nie równość). Pełna baza dziewięciu aksjomatów + dwóch liczb nieosiągalnych
stanowi zapas, do którego zobowiązuje się jądro; rzeczywisty ślad sześciu aksjomatów
+ dwóch liczb nieosiągalnych jest tym, co raportuje akumulator audytu.

Jest to sprawdzenie polityki na zadeklarowanej tabeli wymagań. Nie
wyprowadza ono normalizacji, niesprzeczności ani poprawności semantycznej z tej tabeli.
Implementacja używa go jako bazowego warunku audytu dla
etapu `REF^0` [wieży refleksji](./reflection-tower.md). Warstwa
[Twierdzenia MSFS 9.6 / 8.2 / 5.1](./reflection-tower.md)
rozszerza ten mechanizm na wyższe etapy.

---

## 5. Wielojądrowa warstwa różnicowa {#5-the-multi-kernel-differential-layer}

Warstwa B ma alternatywny algorytm w `proof_checker_nbe` oraz
warstwę opakowującą opartą na manifeście w `KernelV0Kernel`. Ta ostatnia wywołuje najpierw
`Certificate::verify`, a następnie sprawdza deklaracje bootstrapu oraz politykę.
Współdzieli więc werdykt dla termu z bezpośrednim mechanizmem sprawdzającym i nie jest
niezależną trzecią implementacją podstawiania ani konwersji.
Implementacje bezpośrednia oraz NbE współdzielą także reprezentacje `Term`, `Level` i
błędów; niezależność ma charakter algorytmiczny i określony zakres.

Warstwa różnicowa jest opisana szczegółowo w
[Architekturze trójjądrowej](./two-kernel-architecture.md). W skrócie:

- `verum audit --differential-kernel` — uruchamia baterię kanonicznych
  certyfikatów (`verum_kernel::canonical_battery::canonical_battery()`,
  zbudowaną z wpisów `CanonicalCert::accept` / `CanonicalCert::reject`)
  przez wszystkie trzy jądra.
- `verum audit --differential-kernel-fuzz` — łączy w łańcuchy 1–3 mutacje
  na iterację na zestawie zalążków fuzzingu (certyfikaty ścieżki akceptującej z
  baterii kanonicznej + głębszy zalążek kombinatora K; zob.
  `verum_kernel::differential_fuzz::seed_certificates`), automatycznie
  minimalizuje każdą rozbieżność do minimalnego przypadku błędnego poprzez zachłanne
  usuwanie 1 elementu oraz uwidacznia instrumentację pokrycia dla mutacji, zalążków
  i długości łańcucha. Zob.
  [property-fuzz](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — ta sama bateria kanoniczna
  przez jądro w Rust oraz plik wykonywalny Lean ReferenceChecker; weryfikowana
  jest zgodność werdykt po werdykcie.
- *Syntetyczny* slot *zawsze akceptujący* jest zarejestrowany jako znacznik
  żywotności: test różnicowy jest niepustosłowny, ponieważ syntetyczny slot
  *powinien* nie zgadzać się z prawdziwymi jądrami na odrzucanych
  certyfikatach.

Zgodność jest użytecznym świadectwem regresyjnym dla przetestowanego fragmentu. Nie
wyklucza wspólnych usterek ani nie ustanawia zupełności dla wszystkich wejść.

---

## 6. Wzorzec rejestru jąder {#6-the-kernel-registry-pattern}

Trzy warstwy reguł + warstwa różnicowa + przyszłe samohostowane jądro
Verum współpracują poprzez **rejestr jąder**
(moduł `kernel_registry`). Rejestr udostępnia jednolity
trait `KernelChecker` (`name()` + `description()` +
`verify(cert) -> Result<(), CheckError>`), dzięki czemu potok audytu
może odpytywać każde zarejestrowane jądro bez rozróżniania, które jest które.

Werdykty poszczególnych jąder mają postać `Result<(), CheckError>` (akceptacja = `Ok`,
odrzucenie = `Err` z typowanym `CheckError`). Bramka różnicowa
wywołuje `KernelRegistry::verify_all(cert)`, które zwraca
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`,
gdzie `AgreementVerdict` ma cztery warianty: `Unanimous` (każde
jądro zaakceptowało), `UnanimousReject` (każde jądro odrzuciło),
`Disagreement { accepting, rejecting }` (jądra podzieliły się) lub
`Incomplete` (brak pełnej jednomyślnej decyzji).
Rozbieżność jest sygnałem do zbadania. Może ujawniać błąd implementacji,
niezgodność polityk lub różne limity ukończenia; raport musi
zachować powód zamiast zlewać każdą nieakceptację w fałszywość.

Dodanie nowego jądra jest więc addytywne — potok audytu
nie musi się zmieniać, gdy (np.) samohostowane jądro Verum
stanie się wykonalne; zmienia się tylko rejestracja w rejestrze.

---

## 7. Warstwa aksjomatów szkieletowych {#7-the-framework-axiom-layer}

Deklaracje aksjomatów szkieletowych wiążą założenia ze źródłami. Polecenie
`verum audit --framework-axioms` skanuje deklaracje projektu i
raportuje ich atrybucję szkieletową. Jego pokrycie obejmuje przeskanowane wejście;
kompletne przechodnie pokrycie zależności musi być sprawdzane osobno.

Cytowanie może wskazywać twierdzenie w innym korpusie, ale samo w sobie nie
dostarcza formalnego dowodu tego twierdzenia ani interpretacji w rachunku
Verum. Konsumenci powinni zachowywać zarówno cytowanie, jak i rodzaj świadectwa.
Minimalny język certyfikatów nie ma konstruktora aksjomatów szkieletowych;
założenia muszą być jawne w jego formalnym sformułowaniu albo korzystać z innego profilu.

---

## 8. Warstwa atestacji generacji kodu {#8-the-codegen-attestation-layer}

Dowód dotyczący programu na poziomie źródła oraz dowód, że jego skompilowany plik binarny
zachowuje to samo zachowanie, to różne zobowiązania.
`codegen_attestation` rejestruje przebiegi kompilatora oraz ich zadeklarowane niezmienniki
symulacji. Jego typ `DischargeStatus` odróżnia dowód strukturalny,
atrybucję szkieletową, nazwane otwarte zobowiązanie oraz brak atestacji.

Odwołanie do CompCert lub Vellvm nie konkretyzuje ich wyników dla
implementacji Verum. Zakończone twierdzenie o zachowaniu semantyki wymaga rzeczywistej
semantyki źródłowej/docelowej, zaimplementowanej transformacji oraz sprawdzonego
twierdzenia o symulacji łączącego obie. Polityka audytu może zaakceptować cytowany status;
konsumenci systemów wiedzy muszą odróżniać go od lokalnie odtworzonego dowodu.

---

## 9. Podsumowanie delegowania zaufania {#9-the-trust-delegation-summary}

Domknięty minimalny certyfikat jest sprawdzany względem zaimplementowanego rachunku,
jego dekodera oraz środowiska wykonania. Jego formalne sformułowanie musi również odpowiadać
zamierzonemu twierdzeniu. Są to zależności tej konkretnej ścieżki;
wyniki klasyfikacji MSFS oraz bibliografie szkieletowe nie stają się
dodatkowymi przesłankami dowodowymi tylko przez samą obecność w innej części skrzyni.

Szersze ścieżki weryfikacji zachowują własne zarejestrowane założenia oraz
zależności solvera i translacji. Wymogiem jest jawne pochodzenie (proweniencja),
a nie uniwersalna etykieta „zweryfikowane” współdzielona przez wszystkie ścieżki. Zob.
[profil integracji Noesis](./knowledge-systems.md) w celu zapoznania się z odpowiednim
kontraktem poświadczenia.

---

## 10. Odsyłacze {#10-cross-references}

- [Architektura trójjądrowa](./two-kernel-architecture.md) —
  warstwa różnicowa uruchamiająca Warstwę B względem `proof_checker_nbe`.
- [Wieża refleksji](./reflection-tower.md) — warstwa
  metapoprawności ugruntowana w MSFS ponad Warstwą C.
- [Aksjomaty szkieletowe](./framework-axioms.md) — inwentarz
  cytowań.
- [Bramki poprawności](./soundness-gates.md) — formalizacja na poziomie
  predykatów dla każdej bramki audytu.
- [Protokół audytu](../architecture-types/audit-protocol.md) —
  pełny katalog 52 bramek audytu (plus modyfikatory `--no-coord` oraz
  `--docker`; 28 wbudowanych implementacji traitu `AuditGate`
  zarejestrowanych w `AuditGateRegistry::with_builtin_gates`).
- [Architektura → zaufane jądro](../architecture/trusted-kernel.md)
  — odrębne granice rachunku, solvera i założeń.
- [Architektura → integracja SMT](../architecture/smt-integration.md)
  — punkty integracji do wymiany backendów.
