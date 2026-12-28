---
sidebar_position: 5
title: Dowody
description: "Dokumentacja Verum: Dowody."
locale: "pl"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/pl/docs/verification/proofs"
---

# Dowody {#proofs}

Gdy SMT nie jest w stanie rozstrzygnąć zobowiązania — ponieważ teoria jest
nierozstrzygalna, struktura kwantyfikatorów jest złożona lub niezmiennik
wymaga indukcji — należy zapisać **term dowodu**.

DSL dowodzenia w Verum jest inspirowany taktykami Coqa oraz dowodami w trybie
termów z Leana, ale jest bezpośrednio zintegrowany z językiem.

## Szybki start {#quick-start}

Zadeklaruj i zamknij `theorem` za pomocą `proof by auto` w tym samym pliku co
uruchamialna funkcja `fn main()`:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Twierdzenie, lemat, aksjomat {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — nazwany dowód używany w dalszej weryfikacji.
- **`lemma`** — lokalny pomocnik (to samo co `theorem`, o mniejszej widoczności).
- **`axiom`** — niesprawdzona asercja. Stosowana oszczędnie.
- **`corollary`** — lukier składniowy dla „wynika z X”.

## Wybór taktyki {#choosing-a-tactic}

| Kształt celu | Zalecana taktyka | Przykładowe użycie |
|---|---|---|
| Liniowa arytmetyka całkowitoliczbowa / nierówności | `omega` | `a <= b => 2 * a <= 2 * b`, granice tablic |
| Równości pierścieniowe / wielomianowe | `ring` | `a * (b + c) == a * b + a * c` |
| Uproszczenia algebraiczne i definicyjne | `simp` / `unfold` | Rozwijanie definicji czystych funkcji pomocniczych |
| Indukcja strukturalna po listach, drzewach, liczbach naturalnych | `induction x { ... }` | `reverse_reverse`, zachowanie długości |
| Rozumowanie równościowe krok po kroku | `calc { a == { by ... } b }` | Czytelne wielokrokowe wyprowadzenia algebraiczne |
| Ogólne teorie pierwszego rzędu / mieszane | `auto` / `smt` | Łączenie nierówności, tablic i lematów |
| Obalenie niemożliwej gałęzi | `contradiction` | Zamykanie nieosiągalnych gałęzi `match` |

## Taktyki {#tactics}

Produkcja gramatyczna `tactic_name` zawiera następujące nazwy:

### Procedury decyzyjne {#decision-procedures}

| Taktyka | Rola |
|---------|------|
| `auto`    | próbuje SMT + typowe procedury decyzyjne |
| `smt`     | przekazuje bezpośrednio do routera możliwości |
| `simp`    | przepisywanie upraszczające |
| `ring`    | przepisywanie według aksjomatów pierścienia (dla arytmetyki) |
| `field`   | przepisywanie według aksjomatów ciała |
| `omega`   | liniowa arytmetyka całkowitoliczbowa / wymierna |
| `blast`   | agresywne domykanie kongruencji + przepisywanie |
| `trivial` | rozstrzyga przez zwrotność / natychmiastowo |

### Struktura dowodu {#proof-structure}

| Taktyka | Rola |
|---------|------|
| `assumption`    | zamyka cel na podstawie hipotezy w zakresie |
| `contradiction` | wyprowadza fałsz ze zbioru hipotez |
| `induction x`   | indukcja strukturalna po `x` |
| `cases x`       | rozbicie na przypadki względem `x` |
| `rewrite lemma` / `rewrite < lemma` | przepisuje z użyciem lematu (opcjonalne `<` odwraca kierunek; opcjonalne `at h` celuje w hipotezę; `rw` to skrót) |
| `unfold name`   | rozwija definicję |
| `apply lemma`   | stosuje nazwany lemat |
| `exact term`    | zamyka za pomocą podanego termu |
| `intro` / `intros` | wprowadza hipotezy |

### Specyficzne dla Cubical / HoTT {#cubical-hott-specific}

| Taktyka | Rola |
|---------|------|
| `cubical`         | kieruje do normalizatora kubicznego |
| `category_simp`   | przepisania teorii kategorii |
| `category_law`    | automatycznie stosuje prawa kategoryjne do celu (`category_law<C>()`, bez argumentu nazwy prawa) |
| `descent_check`   | weryfikuje własność typu descent |

### Kombinatory {#combinators}

```
try { T } [else { T' }]      // spróbuj T, w razie niepowodzenia przejdź do T'
repeat { T }                 // zastosuj T do punktu stałego (ograniczone repeat(n) jest zarezerwowane w EBNF)
first { T1; T2; ... }        // próbuj wariantów po kolei, zatrzymaj po pierwszym sukcesie
all_goals { T }              // zastosuj T do każdego pozostałego celu
focus { T }                  // zastosuj T do bieżącego celu (focus(n) jest zarezerwowane w EBNF)
```

### Słowa kluczowe dowodów strukturalnych {#structured-proof-keywords}

```
have   h : T by ...          // wprowadź lokalne założenie wraz z dowodem
show   goal                  // wskaż, co dokładnie dowodzimy
suffices T by ...            // zredukuj do wykazania T
obtain (a, b) from ex        // rozpakuj kwantyfikator egzystencjalny
qed                          // zamknij bieżący cel (terminalne)
```

Taktyki użytkownika rozszerzają ten zbiór przez słowo kluczowe
deklaracji `tactic` (zob. **Rozszerzalność taktyk** poniżej).

## `calc` — rozumowanie równościowe {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Sprawdzanie maszynowe {#machine-checking}

Każdy term dowodu — niezależnie od tego, czy został napisany ręcznie,
wygenerowany przez taktykę, czy utworzony z certyfikatu SMT — trafia do
**`verum_kernel`**, zaufanego narzędzia sprawdzającego w stylu LCF. Jądro
ponownie weryfikuje term dowodu względem jego zadeklarowanego typu, stosując
regułę typowania dla każdego konstruktora `CoreTerm` — Var / Universe / Pi /
Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl / PathOver / HComp /
Transport / Glue / Refine / Quotient / QuotIntro / QuotElim / Inductive /
Elim / Axiom oraz operatory Diakrisis ε/α + modalne + kohezyjne (∫ ⊣ ♭ ⊣ ♯).
Pełna taksonomia reguł wylicza 38 nazwanych reguł jądra (`KernelRule` w
`proof_tree.rs::full_list()`); zob.
[zaufane jądro](/pl/docs/architecture/trusted-kernel), aby zapoznać się z pełną
listą i dokładnymi granicami egzekwowania (nazwane reguły `HComp` i `Glue`
zwracają obecnie `UnsupportedCubical`, a `replay_smt_cert` waliduje kopertę
certyfikatu oraz skrót zobowiązania przed zwróceniem
`Err(KernelError.UnsupportedSmtCertificate)` — certyfikaty SMT nie są
zaufane ani odtwarzane w jądrze). Przenośne odtwarzanie domkniętych
dowodów (`verum-native/1` oraz opcjonalne `verum-native-funext/1`) działa
poprzez podwójne narzędzia sprawdzające oparte na podstawieniu i NbE w
`verum_proof`, a ścisłe twierdzenia najwyższego poziomu (w tym hipotezy praw
zależnych rangi 2 wyłącznie na poziomie meta `fn<i: meta X>() -> E(...)`
instancjonowane przez `law(j)`) są elaborowane przez `verum_source_proof`.

Właśnie dlatego taktyki znajdują się *poza* zaufaną bazą obliczeniową
Verum — błędna taktyka albo nie zbuduje termu dowodu, albo zbuduje term źle
otypowany, który jądro odrzuci; nie jest w stanie przemycić fałszywego
twierdzenia przez bramkę.

`@verify(certified)` uruchamia dodatkowo walidację krzyżową za pomocą
ortogonalnej techniki weryfikacji (poprzez `solve_cross_validate` w
`verum_smt::portfolio_executor`) oraz sprawdzenia formacji w jądrze.
Zamknięte natywne certyfikaty dowodowe używają formatu
`.vproof` / `verum-native/1` sprawdzanego ponownie przez
`verum check-proof`. Zwróć uwagę, że `verum export` obsługuje `typed-ir`
oraz `owl2-fs` i odrzuca zewnętrzne formaty asystentów dowodzenia (Lean,
Coq, Agda, Dedukti, Metamath) z kodem wyjścia `106` przed zapisaniem
jakichkolwiek plików — zob. [Eksport dowodów](./proof-export.md). Zob.
**[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**,
aby poznać pełny zestaw reguł, oraz
**[Aksjomaty frameworka](/pl/docs/verification/framework-axioms)**, aby dowiedzieć
się, jak postulowane wyniki są audytowane w całym korpusie.

## Kod bajtowy przenoszący dowody {#proof-carrying-bytecode}

Format VBC (kod bajtowy Verum) opcjonalnie osadza certyfikaty dowodów obok
kodu bajtowego (poprzez `verum_smt::proof_carrying_code`). Odbiorca modułu może:

- zweryfikować dowody niezależnie (bez ponownego uruchamiania kompilatora);
- zaufać certyfikatowi i pominąć weryfikację;
- odrzucić moduł, jeśli certyfikat jest nieprawidłowy.

Umożliwia to dystrybucję zweryfikowanych bibliotek, których odbiorcy mogą
przeprowadzać audyt dowodów w trybie offline.

## Budowanie dowodu oddolnie {#building-a-proof-bottom-up}

1. Zacznij od `by auto` i sprawdź, jak daleko dotrze SMT.
2. Jeśli zawiedzie, przeanalizuj kontrprzykład.
3. Wprowadź lematy (`have h: T by ...`), które dekomponują problem.
4. Zastosuj indukcję tam, gdzie to konieczne.
5. Dotrzyj do `qed`.

Typowy przepływ pracy doświadczonego użytkownika: 60% zobowiązań to
`by auto`, 30% to `by induction X; auto`, a 10% wymaga prawdziwej pracy.

## Typowe wzorce {#common-patterns}

### Indukcja strukturalna na listach {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Analiza przypadków dla typów sumarycznych {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Dowód przez sprzeczność {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... wyprowadź sprzeczność ze sposobu zdefiniowania len()
        qed
    }
}
```

## Rozszerzalność taktyk {#tactic-extensibility}

Użytkownicy mogą definiować wielokrotnego użytku własne taktyki za pomocą
słowa kluczowego deklaracji `tactic` (`tactic_decl` w `grammar/verum.ebnf`).
Zwróć uwagę, że bezpośrednie wywołanie przeszukiwania dowodów dla własnych
nazwanych taktyk z `proof by custom_tactic()` nie jest jeszcze podłączone do
`verum verify` (zob. [DSL taktyk](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Zobacz **[DSL taktyk](./tactic-dsl.md)**, aby poznać sparametryzowane
taktyki, algebrę kombinatorów, prymitywy metaprogramowania oraz
standardową bibliotekę taktyk (`core.proof.tactics`).

## Zobacz także {#see-also}

- **[Stopniowalna weryfikacja](/pl/docs/verification/gradual-verification)**
  — kiedy sięgnąć po dowody; dwuwarstwowa dyspozycja strategii.
- **[Cubical i HoTT](/pl/docs/verification/cubical-hott)** — techniki
  dowodzenia dla typów ścieżek.
- **[Aksjomaty frameworka](/pl/docs/verification/framework-axioms)** —
  postulowanie wyników zewnętrznych (Lurie HTT, Connes, Petz, …) z jawnymi
  cytowaniami, konsumowanych przez `apply` wewnątrz ciał dowodów.
- **[Architektura → integracja SMT](/pl/docs/architecture/smt-integration)**
  — jak taktyki wywołują solwer.
- **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**
  — pętla sprawdzająca LCF, która ponownie weryfikuje każdy term dowodu
  emitowany przez taktyki; każda z 22 taktyk gramatycznych znajduje się poza
  TCB, ponieważ jedyną bramką jest sprawdzenie przez jądro.
