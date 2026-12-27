---
sidebar_position: 7
title: Słownik pojęć
description: "Dokumentacja Verum: Słownik pojęć."
locale: "pl"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/pl/docs/reference/glossary"
---

# Słownik pojęć {#glossary}

Terminy pojawiające się w całej dokumentacji języka Verum wraz z ich precyzyjnymi
znaczeniami.

## Szybki start {#quick-start}

Zobacz cztery podstawowe pojęcia Verum razem w jednym uruchamialnym fragmencie
kodu: typ uściślony (`Score`), typ sumaryczny (`Outcome`), testowanie wzorców
(`is`) oraz czystą funkcję oceniającą:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Typ afiniczny** (*Affine type*) — Typ, którego wartości mogą zostać użyte co najwyżej raz;
kompilator zabrania duplikowania, ale dopuszcza odrzucenie wartości. Deklarowany za pomocą
`type affine T is ...`.

**AOT** — Kompilacja Ahead-of-Time (przed uruchomieniem). Backend LLVM języka Verum,
który wytwarza natywne pliki wykonywalne. Poziom 1 dwupoziomowego modelu wykonywania.

**Aliasing** — Wiele referencji wskazujących na tę samą wartość. Zasady Verum:
dowolna liczba referencji niemutowalnych (`&T`) albo dokładnie jedna referencja mutowalna (`&mut T`).

**Atrybut** (*Attribute*) — Adnotacja czasu kompilacji zapisywana z prefiksem `@`, taka
jak `@derive(Clone)` lub `@verify(formal)`.

## C {#c}

**Uprawnienie / zdolność** (*Capability*) — (1) W systemie kontekstów: zadeklarowana zależność czasu wykonania lub uprawnienie (takie jak `Database` lub `Database with [Read]`) dostarczane przez `provide` i żądane przez `using [...]`. (2) W CBGR: jeden z ośmiu bitów określających dozwolone operacje na referencji (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`), podlegający monotonicznemu osłabianiu (attenuation).

**CBGR** — Referencje generacyjne oparte na uprawnieniach (*Capability-Based Generational References*). Domyślny mechanizm bezpieczeństwa pamięci w Verum, zakładający narzut sprawdzenia w czasie wykonania `< 15 ns` na dereferencję.

**Cog** — Pakiet Verum. Dystrybuowalne archiwum zawierające VBC,
metadane oraz opcjonalne certyfikaty dowodowe.

**Własność obliczeniowa** (*Computational property*) — Wnioskowana przez sprawdzacz typów klasyfikacja skutków ubocznych czasu kompilacji (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`) o zerowym narzucie w czasie wykonania. Odrębna od kontekstów czasu wykonania (`using [...]`); Verum nie posiada efektów algebraicznych.

**Kontekst** (*Context*) — Deklarowany interfejs zależności czasu wykonania żądany przez `using [...]` i dostarczany przez `provide`. Zastępuje zmienne globalne oraz zmienne lokalne wątku.

**Kontrakt** (*Contract*) — Specyfikacja funkcji lub pętli: `requires`, `ensures` (lub `where ensures`), `invariant` pętli oraz `decreases`.

**Kubiczna teoria typów** (*Cubical*) — Kubiczna teoria typów. Fundament Verum dla typów ścieżek
i wyższych typów indukcyjnych z obliczeniową univalencją.

## D {#d}

**Typ zależny** (*Dependent type*) — Typ zależny od wartości. Typy Π (typy
funkcji, których wynik zależy od argumentu), typy Σ (pary, których
drugi element zależy od pierwszego), typy ścieżek.

**Derive** — Automatyczne generowanie implementacji protokołów za pomocą
`@derive(P)`.

## E {#e}

**Epoka** (*Epoch*) — Dodatkowa wersja sprawdzana względem metadanych alokacji w
migawkach referencji CBGR. Epoki postępują poprzez jawne operacje, a nie
okresowy zegar. Wyczerpanie licznika generacji alokacji jest obsługiwane osobno. Zobacz
[Zarządzanie pamięcią](/pl/docs/stdlib/mem).

**Analiza ucieczki** (*Escape analysis*) — Wnioskowanie w czasie kompilacji o tym, czy referencja może
przeżyć zakres, który ją utworzył. Służy do promowania `&T` do `&checked T`.

**Tryb wykonania** (*Execution mode*) — Interpreter (bezpośrednia interpretacja VBC,
natychmiastowy start) lub AOT (obniżanie VBC przez LLVM dla CPU albo
MLIR dla kodu `@device(gpu)`). Verum nie posiada poziomu JIT.
Zobacz **[Poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers)**.

**Poziom wykonania** (*Execution tier*) — Jeden z dwóch poziomów kompilacji i wykonania w Verum: **Poziom 0** (bezpośredni interpreter kodu bajtowego VBC) oraz **Poziom 1** (natywna kompilacja AOT przez LLVM). Niezależny od poziomu referencji. Zobacz **[Poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — 32-bajtowa referencja dla typów bez znanego rozmiaru (wycinki, `dyn`).

**FFI** — Interfejs funkcji obcych (*Foreign Function Interface*). Bloki
`ffi Name { ... }` niosące kontrakty oraz deklaracje `@extern(...)` obsługujące
konwencje wywołania `"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`,
`"interrupt"` i `"naked"`. Zobacz **[Język → FFI](/pl/docs/language/ffi)**.

## G {#g}

**Generacja** (*Generation*) — 32-bitowy licznik w nagłówku CBGR alokacji,
inkrementowany przy zwalnianiu pamięci. Referencja z nieaktualną generacją jest odrzucana.

**Typ generyczny** (*Generic*) — Typ lub funkcja parametryzowana typami, wartościami stałymi,
czasami życia, rodzajami lub kontekstami.

## H {#h}

**HIT** — Wyższy typ indukcyjny (*Higher-Inductive Type*). Typ sumaryczny z konstruktorami ścieżek —
czyli konstruktorami wytwarzającymi równości, a nie tylko wartości.

**HoTT** — Homotopijna teoria typów (*Homotopy Type Theory*). Rodzina teorii typów, w których
typy ścieżek i univalencja są bytami pierwszoklasowymi. Verum implementuje jej fragment kubiczny.

## I {#i}

**Kompilacja przyrostowa** (*Incremental compilation*) — Ponowna kompilacja wyłącznie tych funkcji, których
kod źródłowy lub zależności uległy zmianie. Domyślny tryb Verum.

**Niezmiennik** (*Invariant*) — Własność spełniona w każdej iteracji pętli,
deklarowana za pomocą klauzuli `invariant`.

**`is`** — Zastrzeżone słowo kluczowe. Używane w `type T is ...` oraz jako operator
dopasowania wzorca / testu typu.

## L {#l}

**Typ liniowy** (*Linear type*) — Typ, którego wartości muszą zostać użyte dokładnie raz.
Silniejszy niż typ afiniczny.

**LSP** — Language Server Protocol. `verum lsp` implementuje standard LSP 3.17.

## M {#m}

**Metafunkcja** (*Meta function*) — `meta fn` — funkcja wykonywana w czasie kompilacji.

**Moduł** (*Module*) — Plik `.vr` lub katalog zawierający `mod.vr`. Importowany za pomocą
`mount`.

## N {#n}

**Żłobek** (*Nursery*) — Zakres współbieżności strukturalnej. Jest właścicielem zbioru zadań; nie
kończy działania, dopóki wszystkie zadania nie zostaną połączone lub anulowane.

## O {#o}

**Zobowiązanie** (*Obligation*) — Warunek dowodowy generowany przez weryfikator,
taki jak „udowodnij, że `xs[i]` mieści się w granicach” lub „udowodnij, że warunek końcowy jest spełniony”.

**Reguła sieroca** (*Orphan rule*) — Spójność implementacji protokołów między pakietami cog:
`implement P for T` jest poprawne tylko wtedy, gdy `P` albo `T` pochodzi z definiującego
pakietu cog.

## P {#p}

**Typ ścieżki** (*Path type*) — `Path<A>(a, b)` — dowód, że `a` i `b` są równe
w typie `A`, traktowany jako dane, które można transportować.

**Portfolio (weryfikacja)** — Równoległe uruchamianie wielu adapterów solverów dla
tego samego zobowiązania i ich wzajemna walidacja krzyżowa.

**Protokół** (*Protocol*) — Nazwa w Verum dla tego, co inne języki nazywają cechą (trait)
lub interfejsem. Deklarowany jako `type P is protocol { ... };`.

## R {#r}

**Poziom referencji** (*Reference tier*) — Jeden z trzech poziomów bezpieczeństwa referencji CBGR w Verum: **Poziom 0** (`&T` / `&mut T`, domyślna zarządzana referencja CBGR o zakładanym budżecie walidacji `< 15 ns`), **Poziom 1** (`&checked T` / `&checked mut T`, udowodniona przez kompilator referencja bezpieczna pod kątem ucieczki ze sprawdzeniem w czasie wykonania `0 ns`) oraz **Poziom 2** (`&unsafe T` / `&unsafe mut T`, niesprawdzana referencja z zerowym narzutem `0 ns`, wymagająca ręcznego dowodu bezpieczeństwa). Niezależny od poziomu wykonania.

**Typ uściślający** (*Refinement type*) — Typ wraz z predykatem, który każda wartość musi
spełniać: `Int { self > 0 }`.

**Refleksja uściśleń** (*Refinement reflection*) — Rozszerzanie słownika uściśleń poprzez
udostępnianie czystych predykatów użytkownika jako definicji SMT.

## S {#s}

**Uczciwość semantyczna** (*Semantic honesty*) — Zasada Verum mówiąca, że nazwy typów opisują znaczenie,
a nie implementację: `List` (nie `Vec`), `Text` (nie `String`).

**SMT** — Spełnialność modulo teorie (*Satisfiability Modulo Theories*). Klasa solverów, do których
kieruje zapytania backend weryfikacyjny Verum. Na poziomie języka Verum nie wiąże się
z konkretnym solverem SMT; implementacja przekazuje zobowiązania do
adapterów solverów za routerem zdolności.

**SSA** — Postać statycznego pojedynczego przypisania (*Static single assignment form*). Wykorzystywana przez analizę CBGR.

**Współbieżność strukturalna** (*Structured concurrency*) — Współbieżność zorganizowana w leksykalne zakresy
(żłobki), które zarządzają czasami życia swoich zadań.

## T {#t}

**Zadanie** (*Task*) — Jednostka wykonania asynchronicznego. Uruchamiana za pomocą `spawn`; łączona poprzez
`JoinHandle`.

**Twierdzenie** (*Theorem*) — Udowodnione stwierdzenie deklarowane słowem kluczowym `theorem`.

**Interoperacyjność teorii** (*Theory interop*) — `core.theory_interop`, moduł biblioteki
standardowej ukierunkowany na zastosowania badawcze, który organizuje formalnie reprezentowane teorie jako
obiekty w ∞-toposie, tłumaczy między nimi za pomocą rozszerzeń Kana
i weryfikuje spójność poprzez warunki zstępowania (descent conditions).

**ThinRef** — 16-bajtowa referencja dla typów o znanym rozmiarze.

**Poziom** (*Tier*) — Zobacz „Poziom wykonania” oraz „Poziom referencji”.

**Transport** — Przenoszenie wartości wzdłuż ścieżki na poziomie typów. Kluczowa operacja
w kubicznej teorii typów.

## U {#u}

**Univalencja** (*Univalence*) — Aksjomat „równoważność typów jest równością typów”. Verum
implementuje go obliczeniowo w swoim fragmencie kubicznym.

## V {#v}

**V-LLSI** — Verum Low-Level System Interface. Warstwa jądra bez FFI.

**VBC** — Kod bajtowy Verum (*Verum ByteCode*). Zunifikowana reprezentacja pośrednia
kompilatora. Każdy poziom działa na VBC.

**VCS** — Zestaw testów zgodności Verum (*Verum Conformance Suite*). Kompleksowy zestaw testów
języka w katalogu `vcs/`.
