---
sidebar_position: 14
title: "Ekstrakcja programów"
description: "Podnoszenie konstruktywnych dowodów w duchu korespondencji Curry'ego-Howarda do wykonywalnego kodu (Verum / OCaml / Lean / Coq), z natywnymi wrapperami wiązań przez realize=."
locale: "pl"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/pl/docs/verification/program-extraction"
---

# Ekstrakcja programów {#program-extraction}

Polecenie `verum extract` przechodzi po wszystkich znacznikach `@extract` / `@extract_witness` /
`@extract_contract` w projekcie i emituje
**zawartość obliczeniową** każdej oznaczonej deklaracji jako wykonywalny
kod w języku docelowym. Stanowi ono operacyjne dopełnienie `verum
export` (które eksportuje `typed-ir` oraz `owl2-fs`, odrzucając
zewnętrzne formaty certyfikatów asystentów dowodzenia z kodem wyjścia
`106`; zobacz [Eksport dowodów](./proof-export.md)).

## Szybki start {#quick-start}

Wyekstrahuj wykonywalny kod bezpośrednio z formalnie zweryfikowanej funkcji
czystej, której zobowiązania dowodowe są wymazywane w czasie wykonania:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Podstawy teoretyczne — korespondencja Curry'ego-Howarda {#1-theoretical-underpinning-the-curry-howard-correspondence}

Fundamentem nadającym sens ekstrakcji jest właściwe teorii typów
utożsamienie *dowodów* z *programami*:

```text
                  Strona logiczna              Strona obliczeniowa
      ----------------------------       ------------------------------
      Zdanie              A              Typ                       A
      Dowód A             a : A          Term typu A               a : A
      Implikacja          A → B          Typ funkcyjny             A → B
      Koniunkcja          A ∧ B          Typ produktowy            A × B
      Alternatywa         A ∨ B          Typ sumaryczny            A + B
      Kwantyfikator og.   ∀ x:A. P(x)    Funkcja zależna      Π x:A. P(x)
      Kwantyfikator egz.  ∃ x:A. P(x)    Para zależna         Σ x:A. P(x)
      Negacja             ¬A             Funkcja w ⊥               A → Empty
      Równość (HoTT)      a = b          Typ ścieżki               Path<A>(a,b)
      Uściślenie          {x:A | P(x)}   Sigma nad Bool       Σ x:A. P(x)
```

Dowód twierdzenia `∀x. ∃y. P(x, y)` jest zatem funkcją, która dla dowolnego
`x` wytwarza zarówno wartość `y`, jak i świadectwo, że zachodzi `P(x, y)`.
*Zawartością obliczeniową* jest sama funkcja `λ x → y`; wszystko
inne to dowód dla weryfikatora.

`verum extract` oznacza rodzaj ekstrakcji w wyemitowanym komentarzu
nagłówkowym (`@extract` / `@extract_witness` / `@extract_contract`) i emituje
szkielet dla wybranego celu. (W obecnym emiterze wszystkie trzy znaczniki
korzystają z tego samego obniżania ciała `emit_scaffold` i nie syntezują
asercji kontraktu czasu wykonania dla `@extract_contract` ani nie ekstrahują
ciała dowodu dla `@extract_witness`.)

### Dlaczego ma to znaczenie w praktyce {#why-this-matters-in-practice}

- Kod trafiający na produkcję został *już udowodniony jako poprawny* w
  weryfikatorze Verum. Ekstrakcja nie jest osobnym krokiem dowodowym —
  to rzut zweryfikowanego termu na wykonywalną powierzchnię.
- Wyekstrahowany kod nie zależy od Verum w czasie wykonania; można go
  wdrożyć w dowolnym środowisku kompilującym OCaml / Lean / Coq
  lub bezpośrednio uruchamiającym Verum.
- Powierzchnia potencjalnych błędów zawęża się do *obniżacza (lowerer)*, *kompilatora
  docelowego* oraz *środowiska uruchomieniowego* — z których żadne nie należy do TCB dowodów.

## 2. Trzy tryby ekstrakcji {#2-the-three-extraction-modes}

| Znacznik | Co jest emitowane | Typowe zastosowanie |
|----------|-------------------|---------------------|
| `@extract` | ciało deklaracji (obniżony czysty rdzeń lub szkielet) | konkretne algorytmy ze zweryfikowanymi warunkami wstępnymi i końcowymi |
| `@extract_witness` | wyrażenie zdania deklaracji (oznaczone jako `@extract_witness` w nagłówku) | konstruktywne specyfikacje istnienia |
| `@extract_contract` | ciało deklaracji oznaczone jako `@extract_contract` w nagłówku (synteza asercji kontraktu czasu wykonania nie jest jeszcze emitowana) | deklaracje graniczne oznaczone do zachowania kontraktu |

Każdy znacznik przyjmuje:

- Opcjonalny argument pozycyjny **target**: `verum` (domyślnie), `ocaml`,
  `lean` lub `coq`.
- Opcjonalny argument nazwany **`realize="<fn_name>"`**, który deleguje wykonanie do
  ręcznie napisanej funkcji natywnej zamiast syntezować ciało.

Pojedyncza deklaracja może posiadać wiele znaczników `@extract`; wszystkie cele
zapisują do jednego płaskiego katalogu wyjściowego (`extracted/<decl>.<ext>`).

### 2.1 `@extract` — pełna ekstrakcja ciała {#2-1-extract-full-body-extraction}

Użyj tego trybu, gdy funkcja lub twierdzenie ma istotną
zawartość obliczeniową, którą chcesz otrzymać jako wykonywalny kod:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Po uruchomieniu `verum extract`, `extracted/factorial.vr` emituje docelowy
szkielet Verum. Dla celów innych niż Verum (`ocaml`, `lean`, `coq`),
`emit_scaffold` emituje obecnie zeroargumentowe szkielety jednostkowe
(`let factorial () = …`, `def factorial : Unit := …`,
`Definition factorial := … .`) bez obniżania list parametrów ani typów
zwracanych, więc sparametryzowane deklaracje wymagają podpięcia parametrów
przed kompilacją w `dune`, `lake` lub `coqc`.

### 2.2 `@extract_witness` — ekstrakcja samego świadka {#2-2-extractwitness-witness-only-extraction}

Użyj do oznaczania twierdzeń konstruktywnych do ekstrakcji świadka. W
obecnym emiterze `collect_extract_requests` obniża wyrażenie `proposition`
twierdzenia do zeroargumentowego szkieletu oznaczonego `@extract_witness`,
zamiast syntezować wykonywalnego świadka z ciała `proof`:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — ekstrakcja z zachowaniem kontraktu {#2-3-extractcontract-contract-preserving-extraction}

Oznacza deklarację, której uściślenie ma być sprawdzane na granicy FFI
lub słabiej typowanej granicy:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

W obecnym emiterze (`emit_scaffold`) `@extract_contract` zapisuje rodzaj
znacznika w komentarzu nagłówkowym pliku i emituje ten sam obniżony
szkielet ciała co `@extract` — automatyczne wstrzykiwanie asercji czasu
wykonania nie jest jeszcze generowane.

## 3. Cele i konwencje poszczególnych celów {#3-targets-and-per-target-conventions}

| Cel | Rozszerzenie | Komentarz | Składnia bloku | Kształt modułu |
|-----|--------------|-----------|----------------|----------------|
| `verum` | `.vr` | `//` | `{ … }` | ponowne sprawdzenie przez `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Ścieżki wyjściowe domyślnie kierują do `<project>/extracted/<decl-name>.<ext>`;
można je nadpisać flagą `--output <dir>`.

### 3.1 Macierz pokrycia {#3-1-coverage-matrix}

Obniżacze dla OCaml / Lean / Coq mają *celowo częściowe pokrycie* —
tłumaczą idiomatycznie rdzeń czysto funkcyjny i wycofują się do
szkieletu komentarza z metadanymi dla kształtów spoza swojego słownika.
Cel `verum` jest strukturalny (sygnatura + ciało dosłownie) i
pokrywa wszystko, co akceptuje `verum check`.

| Konstrukcja | Verum | OCaml | Lean 4 | Coq |
|-------------|:-----:|:-----:|:------:|:---:|
| Literały (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Zmienne / ścieżki | ✓ | ✓ (przekształcone) | ✓ | ✓ |
| Operatory binarne (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Porównania (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bitowe (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / itp. | `&&&` / `\|\|\|` | ✗ (tylko prefiksowe) |
| Logiczne && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Konkatenacja `++` | ✓ | `@` | `++` | `++` |
| Jednoargumentowe `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Wywołania funkcji | ✓ | ✓ | ✓ | ✓ |
| Wywołania metod `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Dostęp do pól `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Potok `\|>` | ✓ | ✓ (natywnie) | ✓ (natywnie) | `(f x)` (przepisanie) |
| Krotki `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| Indeks krotki `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Indeksowanie `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (wymagana wartość domyślna) |
| NullCoalesce `a ?? b` | ✓ | dopasowanie do Option | dopasowanie do `some` | dopasowanie do `Some` |
| Wyrażenia `match` | ✓ | ✓ | ✓ | ✓ |
| Domknięcia `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Strażniki gałęzi `match` | ✓ | ✗ | ✗ | ✗ |
| Domknięcia z `async` / `move` / kontekstem | ✓ | ✗ | ✗ | ✗ |
| Metody generyczne z `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutacja, async, await | ✓ | ✗ | ✗ | ✗ |
| Wzorce rekordowe / wycinki / zakresy | ✓ | ✗ | ✗ | ✗ |

Gdy podkonstrukcja nie jest obsługiwana, obniżacz zwraca `None`, a
emiter przechodzi do komentarza z metadanymi zawierającego
oryginalne źródło Verum do ręcznego przetłumaczenia:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Utrzymuje to poprawność strukturalną pliku (kompiluje się jako zaślepka)
bez cichego emitowania błędnego kodu.

### 3.2 Przekształcanie nazw identyfikatorów {#3-2-identifier-mangling}

OCaml ma ostrzejsze reguły dotyczące identyfikatorów niż Verum:

- Identyfikatory Verum złożone ze znaków alfanumerycznych i podkreśleń — są już
  poprawne w OCamlu.
- Nazwy Verum zaczynające się od cyfry otrzymują prefiks `_`
  (np. `1foo` → `_1foo`).
- Znaki inne niż alfanumeryczne w nazwach zdefiniowanych przez użytkownika mapowane są na `_`
  (np. `plus.comm` → `plus_comm`).
- Najwyższego poziomu nazwy wiązań OCaml (`mangle_ocaml_ident`) dodają prefiks `_`
  przed początkową wielką literą ASCII i zamieniają ją na małą (np. `Foo` → `_foo`),
  natomiast `ocaml_lower::mangle_ident` na poziomie wyrażeń zachowuje konstruktory
  wariantów rozpoczynające się wielką literą.

Emitery Lean i Coq nie przekształcają identyfikatorów.

### 3.3 Sekwencje ucieczki w napisach {#3-3-string-escaping}

Przestrzegane są konwencje cudzysłowów i sekwencji ucieczki właściwe dla każdego celu:

| Cel | `"` | `\` | znak nowej linii | znaki spoza ASCII |
|-----|-----|-----|------------------|-------------------|
| OCaml | `\"` | `\\` | `\n` | przekazywane bezpośrednio (UTF-8) |
| Lean | `\"` | `\\` | `\n` | przekazywane bezpośrednio (UTF-8) |
| Coq | `""` | przekazywane bezpośrednio | przekazywane bezpośrednio | przekazywane bezpośrednio |

## 4. Dyrektywa `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` pomija ścieżkę syntezy ciała: zamiast obniżać term dowodowy,
emiter generuje cienki wrapper, który deleguje wywołanie do wskazanej
funkcji natywnej. Zweryfikowana sygnatura powierzchniowa zostaje zachowana;
ciało staje się pojedynczym wywołaniem delegującym.

To kanoniczny wzorzec wiązania zweryfikowanej specyfikacji
z funkcją wbudowaną środowiska uruchomieniowego, wrapperem wywołania systemowego lub ręcznie napisanym
prymitywem SIMD/asemblerowym — bez utraty sprawdzonych dowodowo typów na granicy.

### 4.1 Kiedy jej używać {#4-1-when-to-use-it}

- Dowód ujmuje *kontrakt* prymitywu, który istnieje już w innym
  środowisku uruchomieniowym (libc, OpenSSL, funkcja wbudowana sprzętu).
- Ciało w Verum jest atrapą lub pseudokodem, który nie jest docelową
  ścieżką wykonania w czasie rzeczywistym.
- Chcesz, aby weryfikator wymuszał uściślenie w miejscu wywołania,
  podczas gdy faktyczne obliczenia muszą trafiać do ręcznie dostrojonej implementacji.

### 4.2 Kształty wrapperów dla poszczególnych celów {#4-2-per-target-wrapper-shapes}

| Cel | Wrapper |
|-----|---------|
| Verum | `@extracted public fn name(...) { native_fn() }` |
| OCaml | `let name () = native_fn ()` |
| Lean | `def name : Unit := native_fn ()` |
| Coq | `Definition name := native_fn tt.` |

### 4.3 Praktyczny przykład — natywne wiązanie `realize` {#4-3-worked-example-x25519-binding}

```verum
// Ilustracyjne wiązanie `@extract(ocaml, realize = ...)` dla wrappera
// mnożenia skalarnego X25519 (w bibliotece standardowej `core/security/ecc/x25519.vr`
// wiąże się bezpośrednio przez `@intrinsic("verum.x25519.scalar_mult")`, a nie
// `@extract`). Jawne podanie `ocaml` wybiera wyjście `.ml`; pominięcie
// celu skutkuje wartością domyślną `verum` (`.vr`).

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Ciało jest atrapą — wiązanie realize przejmuje kontrolę
    // w czasie ekstrakcji. Weryfikator nadal sprawdza typy
    // powierzchniowe, więc wywołujący dostają sygnaturę sprawdzoną dowodowo
    // bez ponoszenia kosztów referencyjnego portu w Verum.
    ...
}
```

Po wykonaniu `verum extract` wynikowy kod OCaml ma postać:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Możesz połączyć jawny cel z `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Wiele celów, jedno wiązanie {#4-4-multiple-targets-one-binding}

Nakładaj znaczniki `@extract`, aby rozprowadzić pojedyncze wiązanie realize na
różne rodziny celów:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Przepływ pracy w CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argument | Znaczenie |
|----------|-----------|
| (brak argumentów) | przejdź wszystkie `.vr` w katalogu manifestu |
| `<file.vr>` | przeskanuj wyłącznie wskazany plik |
| `--output <dir>` | zapisz do `<dir>/` (domyślnie `extracted/`) |

Kody wyjścia:

- `0` — wykonano do końca (w tym gdy nie znaleziono znaczników lub gdy
  pojedyncze nieparsowalne pliki są zliczane jako `skipped`).
- niezerowy — błąd we/wy lub twardy błąd argumentów CLI.

`discover_vr_files` przechodzi drzewo projektu za pomocą `walkdir::WalkDir`
(w kolejności systemu plików, bez sortowania) i zapisuje po jednym pliku
na wyekstrahowaną deklarację do `<output>/<decl>.<ext>`.

## 6. Ślad audytowy i granica zaufania {#6-audit-trail-and-trusted-boundary}

Każdy wyemitowany plik zawiera nagłówek wskazujący:

1. Rodzaj ekstrakcji (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. Cel.
3. Plik źródłowy `.vr`, z którego pochodzi deklaracja.
4. Czy aktywne jest wiązanie `realize=` oraz nazwę powiązanej funkcji
   natywnej.
5. Czy obniżenie ciała powiodło się, czy wycofało do
   szkieletu komentarza z metadanymi.

Te pięć wierszy jest stabilnych, czytelnych maszynowo i zaprojektowanych tak, aby
audytorzy mogli je łatwo wyszukiwać za pomocą `grep`:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Wiązania `realize` należą do granicy zaufania — weryfikator
udowodnił *powierzchnię*, a nie natywną implementację. Śledź je
jawnie w audycie łańcucha dostaw.

## 7. Porównanie — extract a export {#7-comparison-extract-vs-export}

| Oś | `verum extract` | `verum export` |
|----|-----------------|----------------|
| Wynik | wykonywalny kod / szkielety | wersjonowany typowany IR (`typed-ir`) lub ontologia OWL 2 Functional Syntax (`owl2-fs`) |
| Domyślny cel | Verum (nadający się do ponownego sprawdzenia) | brak (trzeba podać `--to`) |
| Obsługiwane cele | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (formaty zewnętrznych asystentów dowodzenia `dedukti`, `coq`, `lean`, `agda`, `metamath` są odrzucane z kodem wyjścia `106` przed zapisem) |
| Sterownik na deklarację | typowane atrybuty `@extract*` | pojedynczy sprawdzony plik (`typed-ir`) lub atrybuty `@owl2_*` projektu (`owl2-fs`) |
| Domyślna ścieżka wyjściowa | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) lub `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Obsługa `realize=` | tak | nie |

Używaj `verum extract`, gdy chcesz uzyskać **wykonywalny kod** wyprowadzony ze
zweryfikowanych deklaracji. Używaj `verum export --to typed-ir` lub
`--to owl2-fs` dla artefaktów typowanego AST lub ontologii OWL 2; dla
sprawdzonych natywnych certyfikatów dowodowych (`verum-native/1` / `.vproof`)
zobacz [Eksport dowodów](./proof-export.md) oraz
[Odtwarzanie dowodów natywnych](../tooling/native-proof-replay.md).

## 8. Typowe wzorce i recepty {#8-common-patterns-and-recipes}

### 8.1 Ekstrakcja wielodocelowa {#8-1-multi-target-extraction}

Emituj tę samą zweryfikowaną definicję do wielu języków docelowych,
nakładając znaczniki `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Potok CI (po podpięciu sygnatur parametrów do dowolnych szkieletów jednostkowych innych niż Verum):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Oznaczanie eksportów FFI za pomocą `@extract_contract` {#82-refinement-preserving-ffi-export}

Oznacz deklaracje graniczne za pomocą `@extract_contract`, aby dalsze przeglądy
i narzędzia wiedziały, że uściślenie niesie kontrakt (pamiętając, że obecny
`emit_scaffold` zapisuje `@extract_contract` w komentarzu nagłówkowym bez
syntezowania jeszcze asercji czasu wykonania):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Zweryfikowana specyfikacja, ręcznie dostrojona implementacja {#8-3-verified-spec-hand-tuned-implementation}

Przypnij zweryfikowaną powierzchnię do ręcznie dostrojonej procedury bez utraty
sygnatury sprawdzonej dowodowo:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Ciało Verum dowodzi warunku końcowego; wiązanie realize
    // kieruje wywołania w czasie wykonania do prymitywu SIMD.
    ...
}
```

### 8.4 Selektywna ekstrakcja {#8-4-selective-extraction}

Przetwarzaj tylko jeden plik:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Przydatne w szybkich wewnętrznych pętlach CI, gdzie skanowanie całego projektu byłoby
nadmiarowe.

## 9. Typowe pułapki {#9-common-pitfalls}

- **Wycofanie obniżacza to nie błąd.** Szkielet komentarza z metadanymi
  w wyjściu OCaml/Lean/Coq oznacza, że konstrukcja wyszła poza
  podzbiór o częściowym pokryciu; zweryfikowane źródło Verum jest zachowane
  w komentarzu. Przetłumacz je ręcznie albo pozostań przy celu Verum.
- **`realize=` całkowicie pomija obniżanie ciała.** Jeśli ustawisz
  `realize="..."`, ciało jest bezwarunkowo zastępowane wrapperem
  delegującym — obniżacz nigdy nie jest wywoływany. Używaj tej opcji,
  gdy świadomie *chcesz* zastosować wiązanie.
- **Składnia docelowa jest idiomatyczna dla celu, nie dosłownie z Verum.**
  `Eq` obniża się do `=` w OCamlu, `==` w Leanie (rozstrzygalna równość
  czasu wykonania), `=?` w Coqu (równość boolowska mathcomp). Przed poleganiem
  na konkretnej postaci zapoznaj się z tabelą pokrycia w sekcji §3.1.
- **Przekształcone identyfikatory (wyłącznie OCaml).** Wyjście najwyższego
  poziomu dla OCaml przekształca `plus.comm` na `plus_comm` oraz nazwy
  zaczynające się wielką literą `Foo` na `_foo`. Emitery Lean i Coq
  zachowują nazwy identyfikatorów Verum dosłownie, bez przekształcania.
- **Strażniki w `match` powodują wycofanie.** Gałąź `match` ze strażnikiem `when`
  zwraca `None` z obniżacza (łagodne wycofanie). Przebuduj kod na zagnieżdżone `if`
  wewnątrz ciała, aby częściowy obniżacz mógł go obsłużyć.

## 10. Zobacz też {#10-see-also}

- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry#program-extraction)** — pełna tabela atrybutów.
- **[Dokumentacja → Polecenia CLI](/pl/docs/reference/cli-commands#verum-extract-file-output-dir)** — opis flag.
- **[Weryfikacja → Eksport dowodów](/pl/docs/verification/proof-export)** — eksportowanie *certyfikatów dowodów* (zamiast zawartości programu).
- **[Weryfikacja → Przepływ pracy w CLI](/pl/docs/verification/cli-workflow)** — pełny interfejs CLI weryfikacji.
- **[Język → Atrybuty](/pl/docs/language/attributes)** — przewodnik użycia atrybutów.
