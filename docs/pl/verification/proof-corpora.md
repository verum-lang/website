---
sidebar_position: 8
title: "Korpusy dowodów"
description: "Jak w Verum organizuje się wielkoskalowe korpusy dowodów — układ projektu, stratyfikacja, śledzenie statusu i bramki CI przed wydaniem."
locale: "pl"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/pl/docs/verification/proof-corpora"
---

# Korpusy dowodów {#proof-corpora}

Infrastruktura weryfikacyjna Verum — warstwowe rozdysponowanie `@verify(...)`,
przypisywanie aksjomatów przez `@framework(name, "citation")`, oparte na LCF
jądro `verum_kernel`, polecenia `verum audit --framework-axioms`,
`verum audit --proof-honesty` oraz `verum check-proof` — została zaprojektowana
do obsługi **dowolnego** wielkoskalowego korpusu dowodów.

Ta strona opisuje, jak wygląda korpus dowodów w Verum: jego układ
paczki (cog), sposób stratyfikacji twierdzeń według zaufania, inwentarze
audytowe wymuszane w CI oraz przepływ publikacji utrzymujący jawność i
odtwarzalność każdego zaufanego założenia i certyfikatu.

## Szybki start {#quick-start}

Uruchom minimalny plik stratyfikowanego korpusu zawierający lemat bazowy oraz wyprowadzone twierdzenie weryfikowane łącznie:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Czym jest korpus dowodów {#what-a-proof-corpus-is}

Korpus dowodów to zewnętrzny projekt — cog w rejestrze pakietów
Verum — który:

1. Deklaruje zbiór elementów `theorem`, `lemma`, `corollary` oraz
   `axiom` obejmujących określoną dziedzinę matematyczną lub naukową.
2. Stratyfikuje swoje deklaracje za pomocą znaczników `@framework(name, …)`,
   dzięki czemu granica zaufania jest wyliczalna przez
   `verum audit --framework-axioms` i sprawdzana pod kątem wzajemnej spójności
   przez `verum audit --framework-conflicts`.
3. Wybiera strategię `@verify(certified)` dla twierdzeń bramkowanych przed
   wydaniem oraz niższe strategie (`fast` / `static` / `formal` /
   `proof` / `thorough`) dla wewnętrznych lematów.
4. Odtwarza natywne certyfikaty dowodów (`verum-native/1`, `.vproof`)
   przez zaufane jądro (`verum check-proof`), utrzymując jawność każdego
   dopuszczonego założenia i powiązania ze źródłem.

Korpus nie jest rozszerzeniem biblioteki standardowej — jest *odbiorcą* Verum.
Biblioteka standardowa Verum dostarcza prymitywy (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); korpusy
składają je w biblioteki twierdzeń dla konkretnych dyscyplin.

## Typowy układ projektu {#typical-layout}

Korpus dowodów Verum to zwykły cog z dodatkowymi konwencjami
organizacyjnymi:

- plik `Verum.toml` z manifestem profilu badawczego (limity czasu,
  domyślne ustawienia `[verify]` i nazwane profile, dozwolony zbiór aksjomatów szkieletowych);
- katalog `src/` podzielony na warstwowe podkatalogi, od podstaw ku
  coraz wyżej stratyfikowanym treściom. Typowe nazwy warstw używane przez
  korpusy fizyczne / kategorialne:
    - **foundations** — atomowe typy korpusu, niezmienniki, równania
      bilansowe;
    - **combinatorial** — treści przeliczeniowe lub skończenie strukturalne
      podbudowujące warstwę analityczną;
    - **analytical** — wykładniki, asymptotyka, zbieżność (Banacha lub
      silniejsza);
    - **statistical** — entropia, metryka, treści teorii informacji;
    - **categorical** — witryna Grothendiecka, modalności kohezywne,
      domknięcie ∞-toposu (warunkowe względem szkieletu);
    - **hott** — autoreferencja w stylu punktu stałego Lawvere'a, twierdzenia
      o wartościach ścieżkowych, wnioskowanie o identyczności właściwe dla HoTT;
    - **core_theorems** — wyniki najwyższego poziomu, wokół których
      zorganizowany jest korpus;
    - **fundamental_closures** — główne twierdzenia bramkowane przy wydaniu,
      na które powołują się odbiorcy;
- drzewo `tests/` z testami regresyjnymi, krzyżowymi sprawdzeniami referencji
  numerycznych oraz kontrolami negatywnymi weryfikującymi, że zmienione konkluzje
  są odrzucane;
- drzewo `certificates/` przechowujące natywne certyfikaty `.vproof` sprawdzane
  przez `verum check-proof` (plus wszelkie eksporty typed-IR lub ontologii OWL 2
  wygenerowane przez `verum export --to typed-ir` lub
  `verum export --to owl2-fs`);
- maszynowo generowane raporty audytowe emitowane przez `verum audit` oraz
  `verum verify --ladder --ladder-format json`.

Każdy korpus przestrzegający tego układu kwalifikuje się do opisanego
poniżej traktowania przez bramki wydania w CI.

## Stratyfikacja {#stratification}

Korpusy łączące treści ścisłego rdzenia z treściami warunkowymi względem szkieletu
dzielą twierdzenia na cztery poziomy:

| Warstwa                       | Opis |
|-------------------------------|------|
| **Ścisły rdzeń**              | Dowodliwy od pierwszych zasad w ramach teorii typów zależnych / uściślających / kubicznych Verum. Najwyższy poziom rygoru; brak znaczników `@framework` na samym twierdzeniu. |
| **Warunkowa względem szkieletu** | Opiera się na postulowanych wynikach z zewnętrznych szkieletów matematycznych (np. Lurie HTT, Schreiber DCCT, rekonstrukcja Connesa, klasyfikacja Petza, teoria katastrof Arnolda–Mathera, koherencja Baeza–Dolana). Każda taka zależność jest deklarowana przez `@framework(name, "citation")`. |
| **Stratyfikowana / interpretacyjna** | Treści o mieszanym rygorze — częściowo ścisłe, częściowo interpretacyjne; wyraźnie oddzielone od certyfikowanego rdzenia. |
| **Różne**                     | Notatki historyczne, wnioski poboczne, rozwinięcia definicyjne. |

Znaczniki `@framework` czynią warstwy sprawdzalnymi maszynowo:
`verum audit --framework-axioms` wylicza każdą deklarację warunkową względem
szkieletu w korpusie wraz z jej cytowaniami, a
`verum audit --framework-conflicts` odrzuca niezgodne kombinacje
podstaw (takie jak UIP zestawione z uniwolencyjnością).

## Dlaczego każda funkcja Verum ma znaczenie dla korpusu {#why-every-verum-feature-matters-for-a-corpus}

| Funkcja Verum           | Miejsce użycia w korpusie |
|-------------------------|---------------------------|
| **Typy uściślające**    | `type FiniteDim is Dimension { self == 7 };` utrwala ograniczenie dziedzinowe na poziomie typu — silnik weryfikacji rozstrzyga zgodność w każdym miejscu wywołania bez sprawdzeń w czasie wykonania. |
| **Zależne Σ / Π**       | Tablice indeksowane długością (np. operatorów Krausa); typy Π dla konstrukcji wieżowych; typy Σ dla danych trójki spektralnej. |
| **Kubiczne HoTT**       | Twierdzenia o wartościach ścieżkowych (`Path<A>(ρ*, φ(ρ*))` jest obliczeniowe, nie aksjomatyczne). Metaargumenty trudnych problemów (dodatniość Gödla–Lawvere'a) wymagają typów ścieżek. |
| **`@framework(...)`**   | Każde cytowanie z Lurie / Schreibera / Connesa / Petza / Arnolda–Mathera / Baeza–Dolana jest typowanym atrybutem. `verum audit --framework-axioms` wylicza dokładny zbiór. |
| **`verum verify`**      | Rozstrzyga zobowiązania uściśleń i `ensures` poprzez router możliwości weryfikacji oraz ewaluuje adnotacje `@verify(...)` na 13-stopniowej drabinie (`--ladder`). Kontrprzykłady pojawiają się automatycznie w diagnostyce, gdy krok zawiedzie. |
| **`verum check-proof`** | Odtwarza domknięte certyfikaty `.vproof` przez `verum_kernel`, w tym metasprawdzenia podnoszenia uniwersów (`--meta-mode`). |
| **`verum export`**      | Emituje wersjonowany typowany IR (`--to typed-ir`) oraz ontologie OWL 2 Functional Syntax (`--to owl2-fs`). Zewnętrzne cele dowodowe (`coq`, `lean`, `dedukti`, `agda`, `metamath`) są odrzucane do czasu włączenia dokładnego tłumaczenia dowodów zachowującego treść twierdzenia; zobacz **[Eksport dowodów](./proof-export.md)**. |
| **`verum audit`**       | Audytor bramek wydania. Wylicza aksjomaty szkieletowe (`--framework-axioms`), wykrywa konflikty podstaw (`--framework-conflicts`), sprawdza składniowe kształty ciał dowodów (`--proof-honesty`) oraz sprawdza monotoniczność drabiny `@verify(...)` (`--verify-ladder`). |

## Śledzenie statusu {#status-tracking}

Korpusy śledzą status twierdzeń bezpośrednio z maszynowo czytelnego wyjścia CLI
zamiast ręcznie utrzymywanych tabel:

- `verum audit --framework-axioms --format json` — każda zależność
  `@framework` i cytowanie;
- `verum audit --proof-honesty --format json` — klasyfikacja składniowa
  każdego elementu najwyższego poziomu `axiom`, `theorem`, `lemma` i `corollary`
  (wraz z diagnostyką parsowania i źródeł);
- `verum verify --ladder --ladder-format json` — werdykty rozdysponowania
  `@verify(strategy)` dla każdej deklaracji na drabinie weryfikacji.

Skrypt CI korpusu porównuje te raporty JSON z zatwierdzonymi
liniami bazowymi, dzięki czemu regresje — takie jak spadek twierdzenia ze ścisłego
rdzenia do zgrubniejszej strategii `@verify(...)`, ciche pojawienie się nowej
zależności `@framework` czy nieoczekiwane `axiom` lub `admit` — jawnie przerywają budowanie.

## Integracja bramek wydania w CI {#release-gate-ci-integration}

Typowy potok CI dla korpusu dowodów w Verum uruchamia cztery bramki:

1. **Parsowanie + sprawdzanie typów** — `verum check`. Kończy się błędem przy
   dowolnym błędzie składniowym lub typowym.
2. **Pełna weryfikacja** — `verum verify --mode proof` (oraz
   `verum verify --ladder --ladder-format json`, aby wymusić zadeklarowaną
   strategię `@verify(...)` na deklarację). Kończy się błędem przy dowolnym
   nieudowodnionym zobowiązaniu lub niepowodzeniu weryfikacji.
3. **Audyt aksjomatów szkieletowych i konfliktów** —
   `verum audit --framework-axioms --format json` oraz
   `verum audit --framework-conflicts`. Wynik jest porównywany z
   zatwierdzoną linią bazową; CI zawodzi, jeśli zbiór zaufanych aksjomatów dryfuje
   lub wprowadza niezgodną parę podstaw.
4. **Inwentarz rzetelności dowodów + odtwarzanie certyfikatów** —
   `verum audit --proof-honesty --format json` w celu oznaczenia brakujących ciał
   dowodów, dopuszczeń lub pustych kontraktów, w parze z
   `verum check-proof` na zatwierdzonych w korpusie certyfikatach `.vproof`
   oraz testami kontroli negatywnych potwierdzającymi, że zmienione konkluzje są
   odrzucane.

Duże korpusy mogą włączyć pamięć podręczną skrótów domknięcia na twierdzenie
(`verum verify --closure-cache`) lub współdzieloną rozproszoną pamięć podręczną
weryfikacji (`verum verify --distributed-cache <URL>`), aby ponownie wykorzystywać
zweryfikowane wyniki między uruchomieniami CI.

## Publikacja i ponowne sprawdzanie {#publication-and-re-check}

Korpus jest publikowany w postaci trzech artefaktów:

1. **Źródła Verum** (sam cog). Każdy posiadacz zestawu narzędzi Verum
   może ponownie uruchomić `verum check` i `verum verify` oraz odtworzyć
   dokładnie te same werdykty weryfikacji.
2. **Natywne certyfikaty dowodów** (drzewo `certificates/` z artefaktami
   `.vproof` / `verum-native/1`). Recenzenci mogą je odtworzyć przez
   `verum check-proof` (w tym `--meta-mode`) oraz krzyżowo sprawdzić
   towarzyszące eksporty `typed-ir` lub `owl2-fs`.
3. **Raporty audytowe** (z `verum audit --framework-axioms
   --format json` oraz `verum audit --proof-honesty --format json`).
   Każdy czytający od razu widzi pełną granicę zaufania i inwentarz
   deklaracji.

To połączenie sprawia, że każde twierdzenie pozostaje sprawdzalne w potoku
weryfikacji Verum, w zaufanym narzędziu sprawdzającym jądra oraz w
przeglądalnym przez człowieka inwentarzu aksjomatów.

## Postęp promocji: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

Polecenie `verum audit --proof-honesty` dostarcza **wyłącznie składniowy** inwentarz
(`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`), który klasyfikuje każdy element najwyższego poziomu
`axiom`, `theorem`, `lemma` i `corollary` do dziewięciu kategorii
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) i wypisuje zwykły tekst lub JSON (`--format json`) na
standardowe wyjście. Ponieważ analizuje składnię zamiast odtwarzać certyfikaty,
używaj go do organizacji przeglądu, a nie jako autorytetu dowodowego.

Promowanie postulowanego `axiom` do pełnoprawnego `theorem` wymaga:

1. **Wyrażenia twierdzenia matematycznego w całości** — zachowania jego
   kwantyfikatorów, zakresu i jawnych założeń zamiast redukowania go do
   pustego `ensures true` lub sprawdzenia akcesora logicznego.
2. **Zdefiniowania formalnych nośników i relacji** — powiązania termów
   twierdzenia z interfejsami dostarczanymi w `core.math.*` (lub własnych
   modułach podstawowych korpusu) za pomocą rzeczywistych niezmienników.
3. **Skonstruowania sprawdzonego termu dowodowego dokładnie tego zdania** —
   zachowania każdej pozostałej przesłanki widocznej w sygnaturze twierdzenia i
   rozstrzygnięcia dowodu bez cichych dopuszczeń.
4. **Zweryfikowania przez odtwarzanie certyfikatów i kontrole negatywne** —
   odtworzenia certyfikatu w jądrze oraz potwierdzenia, że istotnie
   zmienione konkluzje lub osłabione przesłanki są odrzucane.

Zobacz **[Audyt rzetelności dowodów](./proof-honesty.md)**, aby poznać mechanizm
przechodzenia audytora, wszystkie dziewięć kategorii klasyfikacji, schemat JSON v3
oraz granicę między inwentarzami składniowymi a odtwarzaniem certyfikatów.

## Zobacz też {#see-also}

- **[Zaufane jądro](./trusted-kernel.md)** — rdzeń LCF, przez który
  przechodzą certyfikaty każdego korpusu.
- **[Aksjomaty szkieletowe](./framework-axioms.md)** — jak
  `@framework(name, "citation")` uwidacznia stratyfikację.
- **[Eksport dowodów](./proof-export.md)** — dopuszczone cele eksportu,
  natywne formaty certyfikatów oraz warunki eksportu do zewnętrznych systemów dowodzenia.
- **[Audyt rzetelności dowodów](./proof-honesty.md)** —
  mechanizm `verum audit --proof-honesty`, klasyfikacja dziewięciokategorialna oraz
  dyscyplina promocji `axiom` → `theorem`.
- **[Przepływ pracy w CLI](./cli-workflow.md)** — dokumentacja poleceń `verum audit`,
  `verum verify`, `verum check-proof` i `verum export`.
