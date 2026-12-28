---
sidebar_position: 1
title: Z Rusta
description: "Mapowanie pojęcie po pojęciu dla programistów Rusta przechodzących na Verum."
locale: "pl"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/pl/docs/migrating/from-rust"
---

# Migracja z Rusta {#migrating-from-rust}

Programiści Rusta poczują się w Verum znajomo. Ogólne mapowanie
poniżej pozwala szybko zacząć pisać kod; niuanse oznaczono jako
**Różnice**.

:::tip{title="Pierwsze 5 błędów kompilatora, na które trafiają programiści Rusta"}
1. **Literał łańcuchowy jako `&Text` (`E400`):** `"hello"` ma posiadany typ `Text`; przekaż `&"hello"`, gdy funkcja oczekuje `&Text`.
2. **Makra Rusta z `!`:** w Verum nie ma składni makr z `!` — pisz `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` oraz `@derive(...)`.
3. **Zarezerwowane/niewiązalne krótkie słowa (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` nie mogą służyć jako nazwy zmiennych.
4. **Ścieżki używają `.`, a nie `::`:** pisz `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (nigdy `::` w kodzie źródłowym Verum).
5. **Kontrakty nie zawodzą przy `verum check`:** `verum check` sprawdza wyłącznie typy; uruchom `verum verify`, aby wywołać solwer SMT dla `requires`/`ensures`/uściśleń.
:::

## Szybki start {#quick-start}

Uruchom ten zwięzły przykład, aby zobaczyć bezpośrednie odpowiedniki konstrukcji z Rusta (`struct`, `impl`, `Vec`, `String` i `Option`) w Verum:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Szybkie zestawienie {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (tak samo) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (atomowe zliczanie referencji; brak osobnego nieatomowego `Rc`) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — funkcja + literał formatujący |
| `format!("x = {}", x)` | `f"x = {x}"` — literał, bez makra |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operator, bez makra |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (tak samo) |
| operator `?` | operator `?` (tak samo) |
| `async fn f() -> T` | `async fn f() -> T` (tak samo) |
| `.await` | `.await` (tak samo) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (podmoduł; zapis z kropką `module a.b;` deklaruje ścieżkę modułu bieżącego pliku) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` jest akceptowanym synonimem), `public(cog)`, `public(super)` |
| (brak odpowiednika) | `public(in path)` — ograniczenie do nazwanego poddrzewa |
| (brak odpowiednika) | `protected` — ograniczone do modułu definiującego przez mechanizm kontroli dostępu |
| `unsafe { ... }` | `unsafe { ... }` (tak samo) |
| `&T` | `&T` (ale sprawdzane przez CBGR) |
| `&'a T` | `&T` — CBGR sprawdza dereferencję; `'a` parsuje się, ale jest odrzucane |
| (brak odpowiednika) | `&checked T` — referencja o potwierdzonym bezpieczeństwie i zerowym koszcie |
| (brak odpowiednika) | `&unsafe T` — niesprawdzana referencja o zerowym koszcie |
| `*const T`, `*mut T` | `*const T`, `*mut T` (tak samo) |

Pisownia widoczności nie oznacza identycznych reguł dostępu jak w Ruście.
`public(super)` (`pub(super)`) przyznaje dostęp wyłącznie bezpośredniemu
modułowi nadrzędnemu. `internal` różni się od `public(cog)` i pozostaje
ograniczone do modułu definiującego; `protected` nie przyznaje dostępu
typom implementującym ani podmodułom w ramach kontroli dostępu. Ścieżki importu
źródeł i ładowania projektów różnią się także tym, jak zachowują ograniczone
deklaracje. Zobacz [Moduły → widoczność](/pl/docs/language/modules#visibility),
zanim użyjesz tych modyfikatorów jako granicy importu.

---

## Własność i pożyczanie {#ownership-borrowing}

Ten sam model podstawowy. Różnice:

**Brak adnotacji czasu życia w sygnaturach.** Sprawdzanie generacji w czasie
wykonania przez CBGR przejmuje to, co w Ruście statycznie śledziła analiza
czasów życia. Składnia jest nadal akceptowana — `fn f<'a>(x: &'a T)` parsuje się —
ale adnotacja czasu życia jest odrzucana i niczego nie ogranicza, więc nie jest
drogą ucieczki dla przypadku, którego CBGR nie potrafi wyrazić. Użyj `&checked T`,
gdy chcesz, aby kompilator odrzucił kod wymagający sprawdzenia w czasie wykonania.

**Trzy poziomy referencji.** `&T` jest sprawdzane przez CBGR (budżet projektowy < 15 ns,
zwykle kilka nanosekund na dereferencję — pojedyncze lokalne w linii cache porównanie
generacji+epoki). Analiza ucieczki (escape analysis) awansuje większość `&T` do
`&checked T` (koszt zerowy) w czasie kompilacji. Użyj `&checked T` **jawnie**,
gdy chcesz, aby kompilator odrzucił kod, który w przeciwnym razie wymusiłby
sprawdzenie w czasie wykonania. `&unsafe T` służy do FFI i prymitywów.

**Brak „walki z borrow checkerem”.** Większość rzeczy, które programista Rusta
musiał restrukturyzować pod kątem czasów życia, Verum akceptuje bezpośrednio —
niewielkim kosztem w czasie wykonania, który analiza ucieczki często eliminuje.

---

## Wyliczenia → typy sumaryczne {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Konstrukcja ma postać `Shape.Circle { radius: 1.0 }` (z kropką) —
konstruktory wariantów znajdują się w przestrzeni nazw typu.

---

## Cechy (traits) → protokoły {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Typy stowarzyszone to `type Item;`
(tak samo). Domyślne metody podaje się w ciele protokołu.

**Rozszerzanie protokołów**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Spójność (coherence)**: taka sama „zasada sierot” (orphan rule) jak w Ruście —
przynajmniej jeden z elementów (protokół albo typ) powinien należeć do kogu
dostarczającego implementację. Nakładające się implementacje bez `@specialize`
są twardymi błędami (`error<E405>`) w domyślnym trybie spójności `strict`,
natomiast nienakładające się implementacje osierocone emitują obecnie
ostrzeżenie `[coherence]`, zamiast przerywać kompilację. Traktuj to
ostrzeżenie jako błąd, który należy rozwiązać (użyj opakowania newtype podczas
łączenia obcych typów i protokołów).

---

## Obsługa błędów {#error-handling}

- `Result<T, E>` — identyczne API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — identyczne API.
- Typy sumaryczne błędów w stylu `thiserror`: zaimplementuj `Display` (oraz `Debug`)
  jawnie na swoim typie sumarycznym (na zwykłej ścieżce kompilacji wbudowane
  derywacje rozwijają `Clone`, `Hash`, `PartialEq`, `Eq` oraz `Ord`/`Default`
  na rekordach; `@derive(Debug, Display, Error)` emituje obecnie `W0507`).
- `anyhow::Error`: użyj `core.base.result.Error` (eksportowanego również jako
  `core.base.Error` — lekkiego typu ogólnego przechowującego `message: Text`)
  oraz własnych typowanych błędów tam, gdzie ma to znaczenie.

**`throws(E)`**: dla funkcji mogących rzucać konkretny typ błędu —
jak w Swift 6. Wewnątrz `throw E`, a `?` do propagacji.

**`try { } recover { } finally { }`**: strukturalna obsługa błędów.
Jak blok `match`, lecz na poziomie instrukcji, z gwarantowanym
sprzątaniem.

---

## Iteratory {#iterators}

Ten sam model mentalny. Każda kolekcja ma `.iter()`, `.iter_mut()`,
`.into_iter()`. Wszystkie kombinatory (`map`, `filter`, `fold` itd.)
są dostępne. Zobacz [stdlib → base → Iterator](/pl/docs/stdlib/base#iterator-and-adapters).

---

## Makra {#macros}

Bez `!`. Wszystko używa `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // wywołanie funkcji + literał formatujący
let s = f"hi {x}";             // Text przez literał formatujący
let xs = [1, 2, 3];            // literał listy, bez żadnego makra
@derive(Clone)
type Foo is { ... };            // atrybut
```

**Pisanie własnego makra proceduralnego**: `meta fn` + `quote { ... }`.
Zobacz [metaprogramowanie](/pl/docs/language/meta/overview).

---

## Asynchroniczność {#async}

- `async fn`, `.await`, `Future<Output = T>` — tak samo.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — bez makra, wyrażenie kluczowe.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (lub `channel<T>()` dla nieograniczonego).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → wbudowane `nursery { ... }` — w pełni
  strukturalna współbieżność.
- Brak opakowania `Pin<Box<Future>>` dla async-trait — protokoły wspierają
  metody asynchroniczne natywnie.

---

## No-std / systemy wbudowane {#no-std-embedded}

`Verum.toml` (akceptuje również `verum.toml`):

```toml
[language]
profile = "systems"          # zezwala na unsafe + surowe wskaźniki

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # albo użyj @cfg(runtime = "embedded") w kodzie
```

Zamiast `#![no_std]` zadeklaruj profil `systems` i oznacz kod wymagający
alokatora za pomocą `@cfg(runtime = "embedded")`. Biblioteka standardowa Verum
jest zunifikowana pod `core`; gdy aktywna jest wbudowana konfiguracja
środowiska uruchomieniowego, warstwy zależne od systemu operacyjnego są pomijane,
a kod wbudowany korzysta ze stosu lub niestandardowego alokatora.

---

## Kod niebezpieczny (`unsafe`) {#unsafe}

Bloki `unsafe { ... }`, `unsafe fn`, bloki `extern "C"` — taka sama
postać. Dodatkowo: `&unsafe T` jako jawny poziom referencji (nie musisz
otaczać jej blokiem `unsafe`, żeby ją przechowywać; potrzebujesz `unsafe`,
aby dokonać dereferencji).

---

## Weryfikacja — nowa część {#verification-the-new-part}

To racja bytu Verum. W Ruście nie ma odpowiednika.

**Typy uściślające**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

System typów odrzuca wywołujących, którzy nie potrafią udowodnić `b != 0`. Silnik
weryfikacji formalnej dowodzi tego tam, gdzie potrafi; analiza przepływu zawęża
typy wzdłuż przepływu sterowania; wszędzie tam, gdzie kompilator nie może tego
udowodnić, otrzymujesz szczegółową diagnostykę z kontrprzykładem.

**Kontrakty**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // weryfikowane statycznie
{ ... }
```

Przechodź stopniowo na wyższe poziomy:
1. Zacznij od `@verify(runtime)` — uściślenia jako asercje.
2. Dodawaj typy uściślające tam, gdzie niezmiennik ma znaczenie.
3. Awansuj do `@verify(formal)` — silnik weryfikacji formalnej dowodzi zobowiązań.
4. Przejdź do `@verify(thorough)` dla obowiązkowych sprawdzeń niezmienników/ramki/terminacji, `@verify(reliable)` dla niezależnej weryfikacji krzyżowej dwoma silnikami lub `@verify(certified)` dla eksportowalnych certyfikatów dowodu sprawdzanych przez jądro dowodzenia.

Zobacz [weryfikacja stopniowa](/pl/docs/verification/gradual-verification).

---

## Narzędzia {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (zestaw flag zgodny z libtest; patrz niżej) |
| `cargo bench` | `verum bench` (próbkowanie z budżetem czasu, punkty odniesienia) |
| makro `proptest!` | atrybut `@property fn(args)` — wbudowany, bez dodatkowej paczki |
| `cargo-llvm-cov` | `verum test --coverage` (instrumentuje liczniki funkcji; eksport na dysk / do `llvm-cov` nie jest jeszcze zaimplementowany) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (akceptuje również `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (akceptuje również `verum.lock`) |
| `rustup` | niepotrzebny — `verum` to pojedyncza samowystarczalna binarka |

---

## Testowanie {#testing}

Powierzchnia testowania w Verum jest wbudowana w binarkę `verum` — bez
osobnych paczek `proptest`, `criterion` ani `insta` do instalacji
(`verum test --coverage` dodaje też podstawową instrumentację liczników
funkcji, choć eksport na dysk / do `llvm-cov` nie jest jeszcze
zaimplementowany). Model mentalny przypomina w przybliżeniu libtest, z
natywnym testowaniem własności (property testing):

```rust
// Rust — osobne paczki
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — wbudowane
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Istotne różnice:

- **Brak `#[cfg(test)]`** — testy żyją w katalogu `tests/`, nigdy w kodzie głównym.
  Struktura oparta na plikach zastępuje szablon `mod tests`.
- **Brak bloku `proptest!`** — `@property` to zwykły atrybut na
  zwykłej funkcji. Typy uściślające zasilają generator, eliminując
  większość szablonowego kodu `Strategy`.
- **Wbudowana baza regresji** — zawodzące ziarna (seeds) zapisują się w
  `target/test/pbt-regressions.json` i są odtwarzane jako pierwsze; zatwierdź ten plik
  w repozytorium dla trwałego pokrycia w CI. Brak osobnego pliku jak `proptest-regressions/`.
- **Wbudowane punkty odniesienia (baselines)** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` są dostarczane z binarką.
  Formaty wyjściowe obejmują `table`, `json`, `csv` i `markdown`.
- **Formaty wyjściowe**: `--format pretty | terse | json | junit | tap | sarif`.
  Nie potrzeba adapterów `cargo2junit` ani `tap-junit`.

Pełna dokumentacja znajduje się w **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**;
przewodnik krok po kroku w **[Samouczki → Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough)**
odzwierciedla pętlę test-driven development, jakiej oczekiwałby programista Rusta.

---

## Najczęstsze początkowe trudności {#common-first-pain-points}

1. **„Dlaczego brak czasów życia?”** — CBGR obsługuje większość przypadków w czasie wykonania. Użyj
   `&checked T`, gdy chcesz, aby kompilator zagwarantował zerowy narzut.
2. **„Dlaczego konstruktor używa kropki?”** — Warianty i funkcje stowarzyszone
   znajdują się w przestrzeni nazw typu (`Shape.Circle { ... }`,
   `List.new()`). Spójnie w rekordach, typach sumarycznych i protokołach.
3. **„Gdzie jest `cargo add`?”** — `verum deps add <dep>`. Polecenia
   zależności znajdują się pod `deps` (`add` / `remove` / `update` /
   `list`), a polecenia rejestru pod `package` (`publish` /
   `search` / `install`).
4. **„Jak zapisać `Box<dyn Trait>`?”** — `Heap<dyn Protocol>`.
5. **„Gdzie jest `mem::replace` / `mem::take`?”** — `core.base.memory.replace`
   (także `core.intrinsics.memory.replace`) podmienia wartość w miejscu i
   zwraca poprzednią; `core.base.memory.take` podmienia wartość typu `Default`
   na `T.default()` i zwraca poprzednią. `Maybe<T>` udostępnia również
   `take(&mut self) -> Maybe<T>`. (Uwaga: `List.take(n)` nie jest z tym
   powiązane — zwraca pierwsze `n` elementów.)
6. **„Dlaczego `f"{x}"`, a nie `format!("{x}")`?”** — łańcuchy formatujące są
   literałami, a nie makrami. Kompilator waliduje je bezpośrednio.

---

## Zobacz także {#see-also}

- **[Przegląd języka](/pl/docs/getting-started/tour)** — 10-minutowy kurs przyspieszony.
- **[Zasady inżynierskie](/pl/docs/foundations/principles)** — dlaczego Verum podjęło
  inne decyzje projektowe.
- **[Spektrum weryfikacji](/pl/docs/verification/gradual-verification)**
  — funkcja, której Rust nie ma.
