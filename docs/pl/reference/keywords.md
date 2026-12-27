---
sidebar_position: 2
title: Słowa kluczowe
description: "Kompletny trzypoziomowy opis słów kluczowych Verum: zastrzeżonych, niemożliwych do związania oraz kontekstowych."
locale: "pl"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/pl/docs/reference/keywords"
---

# Słowa kluczowe {#keywords}

Verum utrzymuje swoją podstawową gramatykę zwartą, dając jednocześnie codziennym identyfikatorom swobodę.
Zrozumienie, których słów można używać jako nazw zmiennych, sprowadza się do
**trzech poziomów**:

1. **Podstawowe słowa kluczowe zastrzeżone (3)** — `let`, `fn`, `is`. Zastrzeżone wszędzie.
2. **Odrzucane w pozycji wiązania (51 dodatkowych; łącznie 54 niemożliwe do związania)** —
   tokeny, których nie można związać jako zwykłej zmiennej w `let <name> = ...`,
   parametrach funkcji ani wiązaniach wzorców (`45` kolejnych słów kluczowych `E071` oraz
   `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Kontekstowe słowa kluczowe** — słowa mające specjalne znaczenie wyłącznie w określonych
   miejscach gramatyki i pozostające poprawnymi identyfikatorami poza nimi.

```verum
// Poziom 1 i Poziom 2 — odrzucane w pozycji wiązania
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Poziom 3 — kontekstowe słowa kluczowe użyteczne jako zwykłe zmienne
let protocol = 6;        // poprawne
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Dopasowywanie całych tokenów"}
Słowa kluczowe są dopasowywane jako całe tokeny. Każdy dłuższy identyfikator rozpoczynający się od
słowa kluczowego — taki jak `fn_pointer`, `is_valid`, `view_id` czy `match_count` — jest
zwykłym identyfikatorem wszędzie.
:::

---

## Szybki start {#quick-start}

Zobacz trzy podstawowe słowa kluczowe zastrzeżone w Verum (`let`, `fn`, `is`)
wraz z dopasowywaniem typów sumowych oraz identyfikatorami kontekstowymi
(`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Poziom 1 — Podstawowe słowa kluczowe zastrzeżone (3) {#tier-1-core-reserved-keywords-3}

Te trzy tokeny tworzą szkielet składni Verum i **nigdy** nie mogą
pojawiać się jako identyfikatory w żadnej pozycji:

| Słowo kluczowe | Rola |
|---|---|
| `let` | Wiązanie zmiennych i wzorców (`let x = ...;`). |
| `fn` | Definicja funkcji i generatorów (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Zunifikowany separator definicji typów (`type T is ...;`) oraz operator testowania wzorca (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // poprawne — dopasowywanie wyłącznie całych tokenów
let is_ready = true;        // poprawne
```

---

## Poziom 2 — Odrzucane w pozycji wiązania (51 dodatkowych; łącznie 54 niemożliwe do związania) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Obok `let`, `fn` i `is` aktywny parser
(`crates/verum_fast_parser/src/pattern.rs`) odrzuca **51 dodatkowych tokenów** w
pozycji wiązania zmiennych (`let <name> = ...`, parametry funkcji oraz
zdestrukturyzowane wiązania wzorców), co daje **łącznie 54 identyfikatory niemożliwe do związania**.

### 45 dodatkowych słów kluczowych `E071` {#45-additional-e071-keywords}

Próba związania któregokolwiek z poniższych 45 słów (lub 3 słów kluczowych Poziomu 1
powyżej — **łącznie 48 słów `E071`**) kończy się błędem
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Kategoria | Słowa kluczowe |
|---|---|
| **Sterowanie przepływem (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Wiązania, rzutowania i wzorce (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Deklaracje i widoczność (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asynchroniczność, błędy i sprzątanie (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Bezpieczeństwo, FFI i wstrzykiwanie (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Typy, liniowość i rekurencja (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Weryfikacja i etapowanie (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Codzienne angielskie słowa wywołujące E071"}
Zwróć uwagę na krótkie angielskie rzeczowniki i przymiotniki z powyższej tabeli podczas nazywania
zmiennych lub wiązań pętli: `view`, `checked`, `match`, `in`, `as`, `async`,
`move`, `type`, `where`, `with`, `try`, `mount`, `lift`, `quote`, `linear`,
`unknown` oraz wszystkie słowa kluczowe sterowania przepływem (`if`, `else`, `for`, `while`, `loop`,
`break`, `continue`, `return`) kończą się błędem `E071` w pozycji wiązania. Zmień ich nazwę,
używając opisowego rzeczownika lub przyrostka (na przykład `view_slice`, `is_checked`,
`entry`, `kind`).
:::

### 6 specjalnych tokenów wiązań, literałów i odbiorników {#6-special-binding-literal-and-receiver-tokens}

Sześć dodatkowych tokenów leksera nie może być wiązanych jako zwykłe zmienne, ponieważ
mają dedykowane znaczenia wzorca, literału lub odbiornika:

| Token | Dlaczego nie może wiązać zwykłej zmiennej |
|---|---|
| `mut` | Modyfikator wiązania mutowalnego (`let mut x = 1;`); wymaga identyfikatora po sobie. |
| `ref` | Modyfikator wiązania przez referencję (`let ref x = v;`); wymaga identyfikatora po sobie. |
| `true` | Literał logiczny; parsowany jako wzorzec literału zamiast wiązania zmiennej. |
| `false` | Literał logiczny; parsowany jako wzorzec literału zamiast wiązania zmiennej. |
| `self` | Wartość odbiornika metody oraz segment ścieżki bieżącego modułu; nie jest wzorcem wiązania `let`. |
| `Self` | Typ implementujący wewnątrz bloków `protocol` i `implement`; nie jest wzorcem wiązania `let`. |

```verum
// Wszystkie 6 zawodzą w zwykłej pozycji wiązania `let`:
// let mut = 1;     // oczekuje nazwy wiązania po `mut`
// let ref = 1;     // oczekuje nazwy wiązania po `ref`
// let true = 1;    // odrzucalny wzorzec literału (E429)
// let self = 1;    // nieoczekiwane `self` we wzorcu
// let Self = 1;    // nieoczekiwane `Self` we wzorcu
```

---

## Poziom 3 — Kontekstowe słowa kluczowe {#tier-3-contextual-keywords}

Kontekstowe słowa kluczowe przyjmują znaczenie słowa kluczowego wyłącznie w tych miejscach gramatyki,
które ich oczekują. Dzielą się na dwie grupy: dedykowane tokeny leksera dopuszczane przez parser
wzorców jako nazwy wiązań oraz identyfikatory kontekstowe wyłącznie na poziomie parsera, które są
zwykłymi tokenami `Ident` dla leksera.

### Kontekstowe słowa kluczowe leksera (58 tokenów) {#contextual-lexer-keywords-58-tokens}

Te 58 tokenów jest zadeklarowanych w `crates/verum_lexer/src/token.rs` i dopuszczonych
w pozycji wiązania przez `crates/verum_fast_parser/src/pattern.rs`:

| Grupa | Słowa kluczowe |
|---|---|
| **Widoczność (2)** | `internal`, `protected` |
| **Moduły i deklaracje (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modyfikatory i etapowanie (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asynchroniczność, strumienie i wyrażenia listowe (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Kontrakty i weryfikacja (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL dowodowy i kwantyfikatory (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Wbudowane taktyki dowodowe (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Zastrzeżenie w pozycji wyrażenia dla słów otwierających instrukcje i klauzule"}
Chociaż wszystkie powyższe 58 tokenów przechodzą parsowanie wzorców w `pattern.rs`, podzbiór
słów rozpoczynających deklaracje i klauzule — `await`, `axiom`, `corollary`, `implement`,
`lemma`, `module`, `provide`, `pure`, `theorem` oraz `using` — **nie** jest
parsowany jako zwykłe wyrażenia podstawowe, a `spawn`, `yield`, `forall` i
`exists` inicjują swoje formy wyrażeń, gdy pojawią się na początku wyrażenia.
Unikaj używania tych 14 słów jako nazw zmiennych lokalnych; codzienne
nazwy kontekstowe takie jak `protocol`, `context`, `meta`, `result`, `layer`,
`pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`, `select`,
`nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`, `proof`,
`ring`, `auto` i `requires` działają bezproblemowo zarówno jako wiązania, jak i wyrażenia.
:::

Uwagi na temat najważniejszych tokenów kontekstowych:

- **`cog`**: kanoniczne słowo kluczowe modułu głównego (`cog.math.Vector`, `public(cog)`).
  Lekser akceptuje również `crate` jako alias kompatybilności wytwarzający ten sam
  token `TokenKind::Cog`, choć `cog` jest kanoniczną pisownią Verum.
- **`link`**: akceptowany synonim dla `mount` w `mount_stmt`; w nowym kodzie
  preferuj `mount`.
- **`layer`**: grupuje instrukcje `provide` w komponowalne warstwy kontekstów
  (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: modyfikator typu wskaźnika do operacji wejścia/wyjścia mapowanych w pamięci (`*volatile UInt32`,
  `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: prefiksy wyrażeń listowych i strumieni
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); mogą być używane jako
  zwykłe identyfikatory zawsze, gdy nie następuje po nich `{` ani `[`.
- **`select`, `nursery`, `calc`**: formy wyrażeń, gdy następuje po nich `{` (lub
  opcje i `{`), a w przeciwnym razie zwykłe identyfikatory (np. `select(fd)`).
- **`result`**: odnosi się do wartości zwracanej wewnątrz warunków końcowych `ensures`, a poza nimi
  pozostaje poprawną nazwą zmiennej lokalnej.

### Identyfikatory kontekstowe wyłącznie na poziomie parsera {#parser-only-contextual-identifiers}

Te słowa są dla leksera **zwykłymi identyfikatorami** (`TokenKind::Ident`). Parser
sprawdza je po pisowni wyłącznie w jednej konkretnej pozycji składniowej, dzięki czemu są
całkowicie nieograniczonymi nazwami zmiennych, parametrów i funkcji wszędzie indziej:

| Słowo | Miejsce w gramatyce, w którym działa jako słowo kluczowe |
|---|---|
| `default` | Modyfikator elementu nadpisywalnego wewnątrz bloków `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Definicja typu koindukcyjnego w stylu rekordu (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Kontekstowy alias dla `implement` w statycznych typach protokołów (`fn f(x: impl Display)`). |
| `biased` | Wyrażenie `select` uporządkowane priorytetowo (`select biased { ... }`). |
| `on_cancel` | Obsługa anulowania dołączona do bloku `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Deklaracja własnej taktyki dowodowej (`tactic my_tactic(...) { ... }`). |
| `from` | Źródło przesłanki lub świadka w `obtain`, `corollary` oraz kontraktach twierdzeń. |
| `given` | Klauzula hipotezy w deklaracjach `theorem` i `lemma`. |
| `ghost` | Prefiks wymazywanej klauzuli kontraktu przeznaczonej wyłącznie dla dowodu w deklaracjach `theorem` i `lemma`. |
| `some` | Prefiks typu egzystencjalnego (`some I: Iterator<Item = Int>`). |
| `dyn` | Prefiks dynamicznego typu obiektu protokołu (`dyn Display`). |
| `universe` | Parametr poziomu uniwersum w typach generycznych (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Uniwersum typów (`Type`, `Type(0)`, `Type(u)`) i adnotacja rodzaju (`F: Type -> Type`). |
| `Prop` | Uniwersum zdań niezależnych od dowodu (`Prop : Type(1)`). |
| `Level` | Adnotacja rodzaju poziomu uniwersum (`u: Level`). |
| `max` | Maksimum poziomów uniwersów (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // zwykły identyfikator poza `implement`
let tactic = "greedy";  // zwykły identyfikator poza deklaracjami taktyk
let from = 0;           // zwykły identyfikator poza klauzulami dowodowymi
```

---

## Wbudowane tokeny wariantów preludium (4) {#built-in-prelude-variant-tokens-4}

Cztery wielkoliterowe nazwy wariantów z preludium są również leksowane jako dedykowane tokeny w
`crates/verum_lexer/src/token.rs`, aby wzorce i wyrażenia `Maybe<T>` oraz `Result<T, E>`
parsowały się bezpośrednio bez niejednoznaczności:

```
Some    None    Ok    Err
```

Łącznie wyliczenie `TokenKind` leksera definiuje **116** tokenów słów kluczowych i wariantów:
**3** podstawowe zastrzeżone + **51** dodatkowych niemożliwych do związania + **58** kontekstowych
słów kluczowych leksera + **4** tokeny wariantów preludium.

---

## Tokeny niebędące słowami kluczowymi {#tokens-that-are-not-keywords}

Kilka symboli i słów znanych z innych języków **nie** jest słowami kluczowymi w
Verum:

- **`!`**: token operatora (logiczne NIE w wyrażeniach) oraz typ pusty/dolny (never/bottom) w
  pozycji typu (`fn diverge() -> !`). Verum nie posiada makr z przyrostkiem `!`.
- **`null`**: nie jest słowem kluczowym. W bezpiecznym kodzie użyj `Maybe.None`, albo
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` dla surowych wskaźników.
- **`Pi`**: nie jest słowem kluczowym. Funkcje zależne zapisuje się jako zwykłe deklaracje `fn`
  (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: nieobsługiwane w wyrażeniach poziomów uniwersów (użyj `max(u, v)`).
- **`struct`, `enum`, `trait`**: nie są słowami kluczowymi Verum — Verum używa zunifikowanych
  definicji `type Name is ...;` (`type Point is { ... };`, `type Option<T> is None | Some(T);`,
  `type Display is protocol { ... };`).

---

## Dokumentacja gramatyki {#grammar-reference}

Autorytatywne produkcje słów kluczowych znajdują się w specyfikacji
[Gramatyka (EBNF)](/pl/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Zobacz także {#see-also}

- **[Gramatyka (EBNF)](/pl/docs/reference/grammar-ebnf)** — pełne produkcje leksykalne i składniowe.
- **[Składnia](/pl/docs/language/syntax)** — wprowadzenie do składni języka Verum.
- **[Operatory](/pl/docs/reference/operators)** — priorytety i łączność operatorów.
- **[Funkcje wbudowane](/pl/docs/reference/builtins)** — funkcje dostarczane przez kompilator bez `!`.
