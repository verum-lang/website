---
sidebar_position: 16
title: Import z systemów zewnętrznych
description: "Dokumentacja Verum: Import z systemów zewnętrznych."
locale: "pl"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/pl/docs/tooling/foreign-import"
---

# `verum foreign-import` — Odczyt twierdzeń z Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` odczytuje plik źródłowy Coq, Lean 4, Mizar lub Isabelle
i emituje szkielet deklaracji Verum `.vr` dla każdego wyodrębnionego
twierdzenia, przypisany z powrotem do oryginalnego pliku źródłowego i wiersza
poprzez `@framework(<tag>, "<source>:<line>")`.

Szkielety twierdzeń (`theorem`), lematów (`lemma`) i wniosków (`corollary`)
są emitowane z zastępczym ciałem `proof by axiom;`. Następnie przekładasz
każdą zewnętrzną tezę (zachowaną w komentarzach) na zdanie w języku Verum i
zastępujesz `proof by axiom;` dowodem Verum — albo pozostawiasz deklarację
jako przyjętą i traktujesz system zewnętrzny jako granicę zaufania (trust
boundary). Tak czy inaczej **łańcuch cytowań zostaje zachowany**: polecenie
`verum audit --framework-axioms` uwidacznia w korpusie każdą deklarację
przypisaną do systemu zewnętrznego.

## Szybki start {#quick-start}

Zdefiniuj strukturę nagłówka `@repr(C)` zgodną z ABI języka C z polami bez znaku
o stałej szerokości (`UInt32`) i zweryfikuj wartości jej układu bezpośrednio w Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Model mentalny {#mental-model}

Korpus Verum oraz korpus zewnętrzny opisują te same twierdzenia z różnych
perspektyw fundamentalnych. Importowanie sprawia, że inwentarz twierdzeń
zewnętrznych staje się **osiągalny z poziomu kodu źródłowego Verum**: plik
Lean 4 `Mathlib.Algebra.Group.Basic` staje się plikiem `.vr` z jednym
szkieletem deklaracji Verum na każde wyodrębnione twierdzenie Lean, gotowym do
(a) przetłumaczenia i rozstrzygnięcia dowodem Verum albo (b) zachowania jako
przyjęcie z przypisaniem zewnętrznym z Lean jako jawną granicą zaufania.

## Podpolecenie {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Znacznik systemu `--from` {#from-system-tag}

Nazwy kanoniczne, akceptowane aliasy i emitowane znaczniki `@framework`:

| Nazwa kanoniczna | Aliasy | Rozszerzenie źródła | Emitowany znacznik `@framework` |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Jedynie te cztery systemy dostarczają importer tez (`verum foreign-import`
nie importuje plików źródłowych Agda, Dedukti ani Metamath).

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Edycja zaimportowanych deklaracji axiom"}
W gramatyce Verum (`axiom_decl`) deklaracja `axiom` kończy się
bezpośrednio średnikiem `;` i **nie** przyjmuje klauzuli `proof by` (tylko
deklaracje `theorem`, `lemma` i `corollary` mają ciała dowodów). Bieżący
generator szkieletów dopisuje `proof by axiom;` jednolicie do wszystkich
emitowanych deklaracji — w tym do szkieletów `public axiom` — i wspomina
o `@axiom` w wygenerowanym komentarzu nagłówkowym (Verum nie ma atrybutu
`@axiom`; `axiom` jest samodzielnym słowem kluczowym deklaracji). Podczas
kompilacji zaimportowanego pliku zawierającego wpisy `public axiom` usuń
końcową klauzulę `proof by axiom;`, aby każdy `axiom` kończył się
średnikiem `;`.
:::

Następnie przekładasz oryginalne tezy z Coq (zachowane w komentarzach) na
zdania w Verum i zastępujesz `proof by axiom;` w twierdzeniach i lematach
ciałem taktyki Verum.

### Import pliku Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr zawiera teraz po jednej szkieletowej
# deklaracji Verum na każdy wyodrębniony element z Mathlib, przypisanej
# przez @framework(lean_mathlib4, "<source>:<line>").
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

Importery wyodrębniają **tezy** (rodzaj deklaracji, nazwę, ścieżkę zakresu,
wiersz źródłowy i dosłowny tekst tezy zewnętrznej); ciała dowodów nie są
tłumaczone i są emitowane jako symbole zastępcze `proof by axiom;` (przy czym
elementy `Definition` / `def` są mapowane na nieprzezroczyste szkielety
`axiom`). Ekstrakcja na poziomie tez wypełnia korpus Verum inwentarzem
twierdzeń zewnętrznych; pełna translacja termów dowodowych nie jest
zaimplementowana.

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

## Powiązanie z `verum export` {#relationship-to-verum-export}

`verum foreign-import` to **jednokierunkowy przepływ importu tez** z
zewnętrznych plików Coq, Lean 4, Mizar i Isabelle do szkieletów Verum `.vr`:

```text
   źródło zewnętrzne              korpus Verum                    natywne sprawdzenie Verum
   (Coq / Lean 4 /                (szkielet .vr z                 (verum verify /
    Mizar / Isabelle)              przypisaniem @framework)        natywne odtwarzanie dowodu)
       │                              │                                │
       │  verum foreign-import        │  przetłumacz tezę i zastąp     │
       └────────────────────────────► │  `proof by axiom;` ──────────► │
```

Obecnie **nie** tworzy ono dwukierunkowej pętli z `verum export`. Polecenie
`verum export` włącza `typed-ir` oraz `owl2-fs` i **odmawia** obsługi
zewnętrznych celów dowodowych (`coq`, `lean`, `dedukti`, `agda` i `metamath`)
przed utworzeniem plików wyjściowych, ponieważ dokładna translacja dowodów
zachowująca treść tezy na te cele nie jest jeszcze zaimplementowana. Zobacz
**[Weryfikacja → eksport dowodów](/pl/docs/verification/proof-export)**, aby
poznać granice eksportu, oraz
**[Natywne odtwarzanie dowodów](/pl/docs/tooling/native-proof-replay)** dla
ponownego natywnego sprawdzania przetłumaczonych dowodów w Verum.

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
  — bieżące granice eksportu (`verum export` włącza `typed-ir` oraz `owl2-fs`
  i przed zapisem odmawia zewnętrznych celów dowodowych `coq`, `lean`,
  `dedukti`, `agda` i `metamath`).
- **[Weryfikacja → aksjomaty frameworkowe](/pl/docs/verification/framework-axioms)**
  — co oznacza przypisanie `@framework(...)` i jak konsumują je narzędzia
  audytu.
- **[Generator auto-paper](/pl/docs/tooling/auto-paper)** — każde
  zaimportowane twierdzenie pojawia się w wyrenderowanym artykule wraz z
  przypisaniem do systemu źródłowego.
- **[Weryfikacja → korpusy dowodów](/pl/docs/verification/proof-corpora)**
  — konwencje na poziomie korpusu (układ plików, przypisywanie, higiena).
