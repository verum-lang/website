---
sidebar_position: 16
title: Import z systemów zewnętrznych
description: "Dokumentacja Verum: Import z systemów zewnętrznych."
locale: "pl"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/pl/docs/tooling/foreign-import"
---

# `verum foreign-import` — Odczyt twierdzeń z Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` jest **odwrotnością eksportu międzyformatowego**.
Odczytuje plik źródłowy Coq / Lean4 / Mizar / Isabelle i emituje szkielet
Verum `.vr` zawierający jedną deklarację z ciałem `@axiom` na każde
zaimportowane twierdzenie, przypisaną z powrotem do oryginalnego źródła
poprzez `@framework(<system>, "<source>:<line>")`.

Użytkownik albo taktyka LLM wypełnia następnie ciało dowodu za pomocą taktyk
Verum, albo pozostawia `@axiom` i traktuje system zewnętrzny jako granicę
zaufania (trust boundary). Tak czy inaczej **łańcuch cytowań zostaje
zachowany**: polecenie `verum audit --framework-axioms` uwidacznia w korpusie
każde twierdzenie przypisane do systemu zewnętrznego.

## Model mentalny {#mental-model}

Korpus Verum oraz korpus zewnętrzny opisują te same twierdzenia z różnych
perspektyw fundamentalnych. Importowanie sprawia, że korpus zewnętrzny staje się
**osiągalny z poziomu kodu źródłowego Verum**: plik Lean4
`Mathlib.Algebra.Group.Basic` staje się plikiem `.vr` z jednym szkieletem
twierdzenia Verum na każde twierdzenie Lean, gotowym do (a) udowodnienia
taktyką Verum lub (b) przyjęcia poprzez `@axiom` przy zachowaniu Lean jako
granicy zaufania.

## Podpolecenie {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Znacznik systemu `--from` {#from-system-tag}

Nazwy kanoniczne oraz aliasy:

| Nazwa kanoniczna | Aliasy | Rozszerzenie źródła |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Format | Wyjście |
|---|---|
| `skeleton` (domyślny) | Kompletne źródło `.vr`, które można skopiować do swojego projektu. |
| `json` | Ustrukturyzowany ładunek dla narzędzi — każde zaimportowane twierdzenie zawiera pola `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Czytelne dla człowieka zestawienie liczby oraz lista nazw. |

### `--out` {#out}

Bez flagi `--out` wyjście trafia na standardowe wyjście (`stdout`). Z flagą
`--out <PATH>` jest zapisywane na dysk.

## Przykłady {#examples}

### Import pliku Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Następnie przekładasz oryginalne tezy z Coq (zachowane w komentarzach) na
zdania w Verum i zastępujesz `proof by axiom` ciałem taktyki Verum.

### Import pliku Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr zawiera teraz po jednej deklaracji
# Verum z ciałem `@axiom` na każde twierdzenie z Mathlib, przypisanej
# z powrotem do oryginalnych numerów wierszy.
```

### Wyjście JSON dla narzędzi {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Wyjście podsumowujące {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Kontrakt ekstrakcji dla poszczególnych systemów {#per-system-extraction-contract}

Importery wyodrębniają **tezy** (sygnaturę + zdanie); ciała dowodów są
przyjmowane jako `@axiom`. Ekstrakcja na poziomie tez wypełnia korpus Verum
inwentarzem twierdzeń zewnętrznych; pełna translacja termów dowodowych nie
jest jeszcze zaimplementowana.

### Coq {#coq}

Rozpoznaje słowa kluczowe najwyższego poziomu `Theorem` / `Lemma` /
`Corollary` / `Axiom` / `Definition`. Teza rozciąga się od dwukropka `:` po
nazwie aż do kończącej kropki `.` (terminatora instrukcji w Coq). Komentarze
`(* ... *)` są usuwane przed ekstrakcją.

### Lean 4 {#lean-4}

Rozpoznaje `theorem` / `lemma` / `axiom` / `def`. Teza rozciąga się od
dwukropka `:` po nazwie aż do `:=` (separatora dowodu). Zatrzymuje się na końcu
wiersza, jeśli brakuje `:=` (aksjomaty). Komentarze wierszowe `-- ...` są
usuwane przed ekstrakcją.

### Mizar {#mizar}

Rozpoznaje `theorem` / `definition`. Teza rozciąga się do następnego średnika
`;` (terminatora instrukcji w Mizarze). Komentarze wierszowe `:: ...` są
usuwane przed ekstrakcją.

### Isabelle/HOL {#isabelle-hol}

Rozpoznaje `theorem` / `lemma` / `axiomatization`. Teza rozciąga się aż do
następnego słowa kluczowego `proof` / `by` / `apply` (gdzie zaczyna się ciało
dowodu). Komentarze blokowe `(* ... *)` są usuwane przed ekstrakcją.

## Kontrakt walidacji — `verum foreign-import` {#validation-contract}

| Reguła | Błąd |
|---|---|
| `--from` spoza listy kanonicznej / aliasów | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` inne niż `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Plik źródłowy nie istnieje | Błąd I/O wypisywany na `stderr`, niezerowy kod wyjścia. |

## Koperta odtwarzalności {#reproducibility-envelope}

Przypisanie `@framework(<system>, "<source>:<line>")` przechodzi dalej do
potoku audytu Verum: polecenie `verum audit --framework-axioms` wypisuje
wszystkie zaimportowane twierdzenia pogrupowane według systemu źródłowego,
dzięki czemu recenzenci widzą dokładnie, które twierdzenia Verum deleguje do
którego zewnętrznego fundamentu. W połączeniu z generatorem auto-paper Twoje
publikowane artefakty cytują źródło z systemu zewnętrznego jako pełnoprawną
granicę zaufania.

## Dwukierunkowa odtwarzalność {#bidirectional-reproducibility}

Razem z poleceniem `verum export` komenda ta domyka pętlę niezależną od
fundamentu logicznego:

```text
   źródło zewnętrzne              korpus Verum                    cel zewnętrzny
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  ciało dowodu po stronie Verum
                                      │  (lub zachowane jako @axiom)
```

Twierdzenie udowodnione w Verum można wyeksportować do Lean; twierdzenie
udowodnione w Lean można zaimportować do Verum i (ponownie) udowodnić przez
jądro Verum. Rozbieżność na dowolnym etapie oznacza błąd gdzieś w łańcuchu —
**międzysystemowe sprawdzanie spójności** wykorzystuje tożsamość podróży w obie
strony (round-trip), aby wykrywać błędy w jądrze dowolnego z tych systemów.

## Użycie w CI {#ci-usage}

```bash
# Codzienny import Mathlib: pobierz najnowszą wersję Mathlib, wygeneruj ponownie
# szkielety aksjomatów Verum, uruchom `verum audit --framework-axioms`, aby zobaczyć
# różnicę względem wczorajszego importu.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Odsyłacze {#cross-references}

- **[Weryfikacja → eksport dowodów](/pl/docs/verification/proof-export)**
  — kierunek odwrotny (Verum → system zewnętrzny).
- **[Weryfikacja → aksjomaty frameworkowe](/pl/docs/verification/framework-axioms)**
  — co oznacza przypisanie `@framework(...)` i jak konsumują je narzędzia
  audytu.
- **[Generator auto-paper](/pl/docs/tooling/auto-paper)** — każde
  zaimportowane twierdzenie pojawia się w wyrenderowanym artykule wraz z
  przypisaniem do systemu źródłowego.
- **[Weryfikacja → korpusy dowodów](/pl/docs/verification/proof-corpora)**
  — konwencje na poziomie korpusu (układ plików, przypisywanie, higiena).
