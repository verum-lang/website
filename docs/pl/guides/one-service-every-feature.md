---
sidebar_position: 8
title: Jedna usługa, każda funkcja
description: Rejestr pakietów zbudowany z wykorzystaniem funkcji, które Verum posiada, a których brakuje większości języków — gdzie każda z nich uzasadnia swoje miejsce konkretną regułą.
locale: "pl"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/pl/docs/guides/one-service-every-feature"
---

# Jedna usługa, każda funkcja {#one-service-every-feature}

Rejestr pakietów to dobre miejsce, aby zobaczyć, do czego służy Verum. Rządzą
nim reguły, które mają znaczenie i dają się prosto sformułować: opublikowana
wersja nigdy nie cofa się wstecz, token przesyłania można zużyć tylko raz,
podpis musi zostać odnotowany, a czas jest daną wejściową, nie zaś ukrytym
faktem z otoczenia. Każda z poniższych reguł jest wyrażona w systemie typów
albo udowodniona przez kompilator, a każda sekcja pokazuje, ile kosztowałoby
obejście tego w inny sposób.

Nie ma tu nic życzeniowego — poniższe fragmenty są skupionymi wycinkami ze
skompilowanej, uruchamialnej usługi rejestru pakietów, z pominięciem
szablonowego kodu pamięci masowej i funkcji pomocniczych tam, gdzie nie
dotyczą prezentowanej funkcjonalności.

## Niezmiennik mieszka w typie {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

*Typ uściślający* niesie swój predykat. `Component` nie jest „typem `Int`,
który sprawdzamy w konstruktorze” — jest zbiorem liczb całkowitych nieujemnych,
o czym kompilator wie w każdym miejscu użycia tego typu.

Alternatywą jest inteligentny konstruktor uzupełniony komentarzem, przez co
niezmiennik trzeba odtwarzać w każdym miejscu użycia, bo typ o nim zapomina.

## Główna reguła jest udowodniona, nie przetestowana {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

Warunek `ensures` jest rozstrzygany przez silnik weryfikacji formalnej dla
**wszystkich** danych wejściowych. Zestaw testów jedynie próbuje wybrane
przypadki; tutaj tego ograniczenia nie ma.

Obie funkcje przenoszą fakty na poziomie rekordu przez granicę dowodu:

- `rank` przyjmuje rekord, którego *pola* niosą uściślenia (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). Weryfikator propaguje uściślenie każdego
  pola do kontekstu dowodu, dzięki czemu nieujemność kombinacji liniowej zostaje
  udowodniona bez powtarzania ograniczeń w `requires`.
- `bump_patch` zwraca literał rekordu i określa warunek końcowy na polu
  `result`. Jawne inicjalizatory `field: value` w zwracanym literale rekordu
  wiążą każde pole `result` bezpośrednio, więc `result.patch > v.patch` również
  rozstrzyga się statycznie.

Gdy warunek końcowy nie zachodzi, kompilator nie ogranicza się do odmowy —
zwraca konkretne wartości, które go łamią:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Taka jest różnica między komunikatem „twój dowód zawiódł” a „oto twój
kontrprzykład”.

## Zużycie tokenu jest własnością czasu kompilacji {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Ponowne użycie tokenu publikacji to atak na łańcuch dostaw. Modyfikator `affine`
czyni drugie użycie **błędem kompilacji**, wykrywanym w miejscu popełnienia
pomyłki — zamiast ograniczeniem unikalności odkrywanym dopiero po drugiej stronie
wywołania sieciowego, gdy drugie żądanie zdążyło już zostać przyjęte.

## Utrata rekordu audytu również jest błędem kompilacji {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum rozdziela dwa zobowiązania, które większość języków łączy w jedno:

| Modyfikator | Zobowiązanie | Porzucenie wartości |
|---|---|---|
| `affine` | co najwyżej raz | dozwolone — klient zrezygnował |
| `linear` | dokładnie raz | **odrzucone** — rekord zostałby utracony |

```
error<E303>: linear value `r` must be consumed exactly once
```

Semantyka przenoszenia w języku Rust daje pierwszy wiersz. Drugi — wartość,
której nie wolno po cichu porzucić — jest tym, czego wymaga dziennik
przejrzystości, i stanowi zupełnie inną gwarancję.

## Kompilator sam rozstrzyga, co jest czyste {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Własności obliczeniowe — w tym `Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Spawns`, `Divergent` oraz `FFI` — są **wywnioskowane z ciała funkcji**. Słowo
`pure` nie jest obietnicą przyjmowaną przez kompilator na wiarę; jest
twierdzeniem, które kompilator sprawdza:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Zwróć uwagę na to, co *nie jest* odrzucane: funkcja `pure fn` może przypisywać
wartości do własnych zmiennych lokalnych. Pętla gromadząca wynik w `let mut acc`
jest równie czysta jak operacja `fold`, z której mogłaby powstać, ponieważ
żaden wywołujący nie jest w stanie tego zaobserwować. Własności obliczeniowe
śledzą obserwowalne skutki uboczne, a nie mutowalność składniową.

W języku Haskell takie warstwowanie buduje się ręcznie za pomocą transformatorów
monad. Tutaj jest ono wywnioskowane, a adnotacja jest sprawdzana względem
wyniku wnioskowania.

## Czas jest daną wejściową, a nie ukrytym faktem otoczenia {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

Klauzula `using [Clock]` jest częścią sygnatury: czytelnik widzi, jakich
możliwości z otoczenia wymaga funkcja, a test dostarcza stały zegar bez
ingerencji w testowany kod.

To wstrzykiwanie zależności jako konstrukcja językowa, a nie zewnętrzny
framework. Bez kontenera DI, bez zmiennych globalnych, bez refleksji — a
wymaganie pozostaje widoczne w typie.

## Rozmiar jest częścią typu {#a-size-is-part-of-the-type}

Rejestr przechowuje skróty. Pełny skrót ma 32 bajty, a podgląd wyświetlany
użytkownikowi ma 8 bajtów — pomylenie ich prowadzi do klasy błędów, w których
dwa pakiety dzielą ten sam adres.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Przekazanie krótszego skrótu tam, gdzie wymagany jest dłuższy, kończy się
błędem kompilacji, w którym kompilator wskazuje konkretne szerokości:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Nie asercją w czasie wykonania, nie komentarzem nad stałą ani konwencją przy
przeglądzie kodu. C++ osiąga to za pomocą szablonów kosztem czytelności
diagnostyki; większość języków nie osiąga tego wcale.

## Twierdzenie o projekcie staje się deklaracją {#a-claim-about-the-design-is-a-declaration}

Klauzule `requires` i `ensures` opisują to, co obiecuje jedna funkcja. Nie
potrafią jednak wyrazić tego, co gwarantuje cały projekt — „ponowna publikacja
nigdy nie może cofnąć pakietu wstecz” to własność *relacji* między dwiema
operacjami i nie istnieje pojedyncza funkcja, do której można by ją przypiąć.

W większości języków takie twierdzenie trafia do dokumentu projektowego i z
czasem się rozjeżdża. Tutaj jest deklaracją rozstrzyganą przez kompilator:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Druga deklaracja to reguła, przy której rejestry popełniają błąd, pakując wersję
w liczbę całkowitą ze zbyt małym zapasem: `1.2.1000` nie może wyprzedzić `1.3.0`.
Jako twierdzenie szerokość pola staje się *udowodnioną* własnością kodowania,
a nie komentarzem przy stałej — zmiana `1000` w funkcji `rank` zatrzyma
kompilację.

Dowód, który nie może zawieść, niczego nie dowodzi, więc oto kontrola
negatywna. Poszerzenie ograniczenia do `patch < 2000` dopuszcza `patch = 1500`,
twierdzenie przestaje być prawdziwe i zostaje odrzucone:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Twierdzenia są rozstrzygane w czasie kompilacji. Nic nie uruchamia ich w
runtime; uruchamiany jest zwykły kod, który opiera się na tym, co dowiodły.

## Trzy poziomy referencji, wybierane na użycie {#three-tiers-of-reference-chosen-per-use}

Mirror rejestru wydaje bajty pakietów. Kopiowanie ich przy każdym żądaniu jest
marnotrawstwem, a wydawanie surowych wskaźników jest źródłem luk CVE. Większość
języków rozstrzyga ten dylemat raz dla całego programu:

- odśmiecacz pamięci — bezpiecznie, ale płacisz przy każdej alokacji na zawsze;
- C — za darmo, a argument o bezpieczeństwie żyje wyłącznie w konwencji code review;
- Rust — za darmo i bezpiecznie, ale czas życia musi dać się udowodnić na każdym
  kroku, więc kształty, których nie sposób udowodnić, nie dają się wyrazić.

Verum czyni z tego decyzję na poziomie pojedynczej referencji, z bezpieczną
wartością domyślną:

```verum
type Blob is { name: Text, size: Int };

// poziom 0 — nic nie trzeba dopisywać, a referencja jest sprawdzana generacyjnie
pure fn describe(b: &Blob) -> Text { b.name }

// poziom 1 — ten sam dostęp ze sprawdzeniem usuniętym PRZEZ DOWÓD
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Poziom | Składnia | Koszt | Kto gwarantuje poprawność |
|---|---|---|---|
| 0 | `&T` | budżet `< 15 ns` | środowisko wykonawcze — porównanie generacji przy dereferencji |
| 1 | `&checked T` | 0 | kompilator — udowodniła to analiza ucieczki |
| 2 | `&unsafe T` | 0 | programista, z jawnym uzasadnieniem w kodzie |

`&checked` jest mocniejszym stwierdzeniem niż `&T`, a nie słabszym: referencji,
której kompilator nie potrafi udowodnić, **nie da się w ten sposób zapisać**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Zbiór poziomów jest ponadto zamknięty — `&totallyfake T` to błąd parsowania,
a nie nieznany modyfikator zignorowany po cichu.

Najważniejszy jest kierunek ciężaru dowodu. Poziom 0 otrzymujesz, nie pisząc
niczego ekstra, więc przypadek nieprzemyślany z góry jest bezpieczny, a zejście
na tańszy poziom jest świadome, lokalne i widoczne dla czytelnika.

## Co się na to składa {#what-this-adds-up-to}

Każda z powyższych funkcji coś zastąpiła: komentarz walidacyjny, wyrywkowy test,
ograniczenie bazodanowe, konwencję przeglądu kodu, framework do mockowania czy
zmienną globalną. O to właśnie chodzi — nie o to, że język ma wiele funkcji,
lecz o to, że każda z nich przejmuje zadanie, z którym alternatywa radziła sobie
słabo.
