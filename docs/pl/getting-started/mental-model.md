---
sidebar_position: 3
title: Model mentalny i kamień z Rosetty
description: "Przechodząc z Rust, TypeScript, Go lub C++ — porównawcza mapa składni oraz pięć kluczowych zmian paradygmatu w Verum."
locale: "pl"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/pl/docs/getting-started/mental-model"
---

# Model mentalny i kamień z Rosetty {#mental-model-rosetta-stone}

Jeśli piszesz już w językach Rust, TypeScript, Go lub C++, znasz niemal cały
przepływ sterowania oraz modelowanie danych w Verum. Najszybszym sposobem na
osiągnięcie produktywności jest jednorazowe odwzorowanie składni powierzchniowej
i zrozumienie pięciu miejsc, w których Verum świadomie podejmuje inny
kompromis projektowy.

## Szybki start {#quick-start}

Zobacz w jednym uruchamialnym programie ujednoliconą składnię `type ... is` w Verum
(nowy typ, rekord, typ sumaryczny), kolekcje semantyczne (`List`, `Text`), test
wzorca `is` oraz interpolację napisów `f"..."`:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Porównawcza mapa składni (kamień z Rosetty) {#side-by-side-syntax-rosetta-stone}

Verum używa **jednej ujednoliconej formy `type ... is`** dla rekordów, typów
sumarycznych, nowych typów (newtype), uściśleń i protokołów, **nazw
semantycznych** dla podstawowych kolekcji (`List`, `Map`, `Text`), **braku
makr z sufiksem `!`** oraz **konstrukcji czasu kompilacji z prefiksem `@`**.

| Pojęcie | Rust | TypeScript | Go | Verum |
|---------|------|------------|----|-------|
| Rekord / struktura | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Typ sumaryczny / unia z tagiem | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struktura z tagiem / interfejs | `type Opt<T> is None \| Some(T);` |
| Protokół / trait / interfejs | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Blok implementacji | `impl Show for Point { ... }` | `class Point implements Show { ... }` | niejawny odbiorca `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Typy generyczne i ograniczenia | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listy, mapy i tekst | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Alokacja na stercie | `Box::new(x)` | automatyczne GC | automatyczne GC / `&T{}` | `Heap.new(x)` |
| Interpolacja napisów | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Wartości opcjonalne i zawodne | `Option<T>`, `Result<T, E>` | `T \| null`, wyjątki | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Importy i korzeń pakietu | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Widoczność | `pub fn`, `pub(crate)` | `export function` | wielka litera `Exported` | `public fn`, `public(cog)` |
| Atrybuty czasu kompilacji | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | dekoratory / wtyczki budowania | tagi struktur / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Wypisywanie i asercje | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Przechodząc z C++"}
Odwzoruj `struct` oraz `std::variant` na `type ... is`, `std::vector` / `std::unordered_map` / `std::string` na `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` na `Heap<T>`, a `concept` z C++20 na `protocol`. Czyszczenie przy wyjściu z zakresu korzysta z jawnych instrukcji `defer` oraz `errdefer`; bezpieczne referencje używają domyślnie sprawdzanego generacyjnie `&T`, natomiast surowe wskaźniki (`*const T`, `*mut T`) pozostają dostępne wewnątrz bloków `unsafe` w profilu `systems`.
:::

## Pięć zmian paradygmatu {#the-five-paradigm-shifts}

### 1. Domyślne kopiowanie, opcjonalne `affine` i `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Zwykłe wartości w Verum są **nieograniczone (unrestricted)** — przekazywanie
rekordu lub liczby nie wywołuje od pierwszego dnia walki z borrow-checkerem.
Gdy typ modeluje rzeczywisty zasób jednorazowego użycia, taki jak deskryptor
pliku, strażnik blokady, gniazdo czy transakcja bazodanowa, włącz reguły
substrukturalne w samej deklaracji `type`:

```verum
type Point is { x: Float, y: Float };          // nieograniczony: kopiuj i używaj swobodnie
type affine FileHandle is { fd: Int };         // co najwyżej raz: tylko przenoszenie, można porzucić
type linear Transaction is { tx_id: Int };     // dokładnie raz: musi zostać skonsumowany
```

- **`affine`** zapobiega przypadkowemu powieleniu (jak typy typu move-only
  w Rust), pozwalając jednocześnie na porzucenie (drop) wartości.
- **`linear`** idzie o krok dalej: kompilator odrzuca każdą ścieżkę sterowania,
  która porzuca wartość bez przekazania jej do funkcji konsumującej, takiej jak
  `commit(tx)` lub `rollback(tx)`.
- Liniowość propaguje się automatycznie przez zawierające je rekordy i typy
  sumaryczne, a pożyczanie (`&handle`) nigdy nie konsumuje właściciela.

Zobacz [Typy liniowe i afiniczne](/pl/docs/language/linearity) oraz
[Model pamięci](/pl/docs/language/memory-model).

### 2. Trzypoziomowe referencje (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Bezpieczeństwo pamięci w Verum opiera się na **CBGR (referencje generacyjne
oparte na uprawnieniach)** zamiast obowiązkowych adnotacji czasu życia w każdej
sygnaturze. Sam wybierasz, jak silne sprawdzenia niesie każda referencja:

| Poziom | Składnia | Docelowy narzut | Sposób zapewnienia bezpieczeństwa |
|--------|----------|-----------------|-----------------------------------|
| Poziom 0 (domyślny) | `&T`, `&mut T` | `< 15 ns` | Sprawdzenie generacji przy dereferencji; nie wymaga adnotacji czasu życia. |
| Poziom 1 | `&checked T` | `0 ns` | Analiza ucieczki (escape analysis) dowodzi statycznie, że obiekt wskazywany przeżywa referencję. |
| Poziom 2 | `&unsafe T` | `0 ns` | Wymagany ręczny dowód bezpieczeństwa wewnątrz kodu `unsafe` (profil `systems`). |

Najpierw pisz zwykłe `&T`. Gdy profilowanie wskaże gorącą pętlę wewnętrzną,
awansuj udowodnione referencje do `&checked T` bez przepisywania struktur
danych pod parametry czasu życia, a `&unsafe T` zachowaj na niskopoziomowe
granice FFI lub alokatorów.

Zobacz [Referencje i CBGR](/pl/docs/language/references) oraz
[Wnętrze CBGR](/pl/docs/architecture/cbgr-internals).

### 3. Konteksty (`using [...]`) a własności obliczeniowe {#3-contexts-using-vs-computational-properties}

Verum rozdziela **wstrzykiwanie zależności w czasie wykonania** od
**śledzenia efektów ubocznych w czasie kompilacji** na dwa odrębne mechanizmy:

| Mechanizm | Składnia | Co śledzi | Faza |
|-----------|----------|-----------|------|
| **System kontekstów** | `context`, `provide`, `using [...]` | Wymienne zależności czasu wykonania (`Database`, `Logger`, `Clock`, `FileSystem`, własne usługi) | Czas wykonania (jawne DI) |
| **Własności obliczeniowe** | Wnioskowane automatycznie (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Efekty uboczne obserwowane w ciele funkcji i funkcjach przez nią wywoływanych | Czas kompilacji (`0 ns` kosztu w czasie wykonania) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Wywołujący dostarcza konkretną implementację poprzez `provide` (na przykład
prawdziwy logger strukturalny na produkcji albo szpiega w pamięci w teście
jednostkowym). Wbudowane operacje kompilatora, takie jak `print`, `assert`
i `panic`, nie wymagają klauzuli `using [...]`.

:::info{title="Dlaczego Verum nie ma efektów algebraicznych"}
Verum celowo **nie** posiada efektów algebraicznych ani wznawialnych
ograniczonych kontynuacji (delimited continuations) i nigdy nie określa
własności obliczeniowych mianem „efektów”. Rozdzielenie jawnego DI w czasie
wykonania (`using [...]`) od wnioskowanych własności obliczeniowych utrzymuje
przewidywalność stosów wywołań dla natywnej generacji kodu AOT, eliminuje
ukryte nielokalne skoki sterowania oraz daje zespołom prosty model mentalny:
`using [...]` wymienia, *jakie usługi muszą zostać dostarczone*, podczas gdy
własności obliczeniowe opisują, *co funkcja robi*.
:::

Zobacz [System kontekstów](/pl/docs/language/context-system).

### 4. Stopniowa weryfikacja (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Weryfikacja w Verum jest opcjonalna dla każdego typu i każdej funkcji. Nie
potrzebujesz dowodów formalnych, aby zacząć dostarczać kod:

1. **Szybkie sprawdzanie typów (`verum check`)** — iteruj za pomocą zwykłych
   rekordów, typów sumarycznych i protokołów.
2. **Dodanie uściśleń i kontraktów (`verum verify`)** — ograniczaj niezmienniki
   dziedzinowe uściśleniami `{ self > 0 }` lub klauzulami `requires` / `ensures`
   i rozstrzygaj je przez potok SMT Verum tam, gdzie poprawność ma znaczenie.
3. **Wybór poziomu wykonania (`verum run --tier`)** — uruchom natychmiast w
   interpreterze kodu bajtowego VBC (Poziom 0) albo skompiluj do natywnego kodu
   maszynowego przez LLVM AOT (Poziom 1):

```bash
verum check app.vr                     # szybkie sprawdzanie typów
verum verify app.vr                    # rozstrzyganie uściśleń i kontraktów przez SMT
verum run --tier interpret app.vr      # Poziom 0: interpreter VBC (skrót: --interp)
verum run --tier aot app.vr            # Poziom 1: natywny plik binarny LLVM (skrót: --aot)
```

Zacznij od sprawdzeń w czasie wykonania w profilu `application`, awansuj
krytyczne moduły do `@verify(static)` lub `@verify(formal)`, a do
`@verify(certified)` eskaluj tylko na granicach uzasadniających certyfikaty
dowodowe.

Zobacz [Stopniowa weryfikacja](/pl/docs/verification/gradual-verification) oraz
[Poziomy wykonania](/pl/docs/architecture/runtime-tiers).

### 5. Pułapka 54 słów kluczowych niemożliwych do związania {#5-the-54-unbindable-keywords-gotcha}

Specyfikacja języka Verum rezerwuje tylko **3 słowa kluczowe rdzenia** (`let`,
`fn`, `is`), utrzymując większość słownictwa gramatyki jako kontekstową. W
praktyce jednak parser obecnie odrzuca **54** tokeny słów kluczowych na
pozycjach wiązania zmiennych.

Wiązanie codziennych angielskich słów, takich jak `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally` lub słów sterujących
przepływem (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`),
powoduje błąd `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Ponadto `mut`, `ref`, `self`, `Self`, `true` oraz `false` nie mogą być używane
jako nazwy zmiennych. Za każdym razem, gdy trafisz na `E071`, zmień nazwę
wiązania na bardziej konkretny rzeczownik lub dodaj końcowe podkreślenie (`view_`).

Zobacz [Referencję słów kluczowych](/pl/docs/reference/keywords) dla pełnej
klasyfikacji gramatycznej oraz [Diagnostykę](/pl/docs/reference/diagnostics)
dla objaśnień błędów.

## Co dalej {#where-to-go-next}

- **[Twoja pierwsza godzina](/pl/docs/getting-started/first-hour)** — otwórz
  Studio, uruchom program i skrypt oraz zweryfikuj ograniczony kontrakt od
  końca do końca.
- **[Hello, World](/pl/docs/getting-started/hello-world)** — wygeneruj projekt
  za pomocą `verum new`, udowodnij typ uściślający i uruchom testy.
- **[Przewodnik po języku](/pl/docs/getting-started/tour)** — przegląd typów,
  protokołów, kontekstów, współbieżności, weryfikacji i metaprogramowania.
- **Przewodniki migracji z innych języków:**
  - [Migracja z Rust](/pl/docs/migrating/from-rust)
  - [Migracja z TypeScript](/pl/docs/migrating/from-typescript)
  - [Migracja z Go](/pl/docs/migrating/from-go)
- **[Przegląd biblioteki standardowej](/pl/docs/stdlib/overview)** — poznaj
  moduły kolekcji, I/O, sieci, współbieżności i weryfikacji.
