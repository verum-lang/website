---
sidebar_position: 13
title: "regions — rachunek regionów Tofte'a-Talpina"
description: "Algebraiczne typy danych i funkcje sprawdzania ucieczki do modelowania regionów Tofte'a-Talpina, środowisk czasów życia oraz zbiorów regionów."
status: partial
status_detail: "Pierścień 5 (domain). core-tests/security/regions przechodzi w interpreterze; generacyjne areny czasu wykonania znajdują się w core.mem.arena, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/pl/docs/stdlib/security/regions"
---

# `core.security.regions` — rachunek regionów {#core-security-regions-region-calculus}

**Pierścień 5 (`domain`) — Algebraiczny model rachunku regionów Tofte'a-Talpina**

## Czym naprawdę jest ten moduł? {#what-is-this-module-really}

Ten moduł **nie** jest alokatorem regionów w czasie wykonania ani
automatycznym przebiegiem kompilatora. Jest to samodzielny **zestaw narzędzi algebraicznych**
złożony ze zwykłych typów danych Verum i czystych funkcji, które pozwalają *modelować*
czasy życia Tofte'a-Talpina, zbiory regionów, środowiska czasów życia oraz
sprawdzanie poprawności ucieczki w sposób programistyczny.

Rzeczywisty alokator ze wskaźnikiem podbijanym (bump-pointer) w czasie wykonania znajduje się w
**[`core.mem.arena`](/pl/docs/stdlib/mem)** (`GenerationalArena`), natomiast
pula aren przypisana do żądania w Weft znajduje się w
[`core.net.weft.arena_pool`](/pl/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` jest towarzyszącym modelem algebraicznym
— przydatnym w analizach, testach, językach DSL oraz własnych narzędziach weryfikacyjnych, które
operują na zbiorach regionów jako jawnych wartościach.

### Dwie rzeczy, które bywają nazywane „regionami" {#two-things-that-both-get-called-regions}

| Pojęcie | Gdzie | Czym jest |
|---|---|---|
| **Generacyjna arena w czasie wykonania** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Działający alokator ze wskaźnikiem podbijanym i masowym unieważnianiem w czasie O(1) przez podbicie generacji. Używany w czasie wykonania. |
| **Model rachunku regionów** | `core.security.regions` (ten moduł) | Algebra Tofte'a-Talpina jako zwykłe typy danych czasu wykonania: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` oraz `check_no_escape`. |

Jeśli piszesz zwykły kod aplikacyjny i potrzebujesz zakresu
alokowanego na arenie, użyj alokatorów czasu wykonania w
[`core.mem.arena`](/pl/docs/stdlib/mem) lub
[`arena_pool` w Weft](/pl/docs/stdlib/net/weft/overview).

Jeśli budujesz analizator statyczny, DSL lub zestaw testowy, który modeluje
wartości typowane regionami i jawnie sprawdza warunki ucieczki, ten
moduł dostarcza odpowiednich struktur danych.

## Szybki start {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Środowisko wywołującego zaczyna z regionami ρ oraz σ, a następnie wchodzi do wewnętrznego regionu τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Wartość złożona zależy zarówno od ρ, jak i od τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Bezpieczne wewnątrz inner_env (τ wciąż żyje), ale odrzucone przy powrocie do outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Rachunek Tofte'a-Talpina — przypomnienie w 30 sekund {#tofte-talpin-calculus-30-second-refresher}

W rachunku regionów każda alokacja jest oznaczona nazwą *regionu*,
a referencje nigdy nie mogą przeżyć regionu będącego właścicielem ich celu.
Pierwotnie wprowadzony przez Tofte'a i Talpina (1997) dla języka ML, klasyczny
rachunek opiera się na trzech pojęciach:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ zostaje tu zwolniony
```

1. **Czasy życia (lifetimes)** — symboliczne nazwy regionów (`ρ`, `σ`, …).
2. **Zbiory regionów** — regiony, od których zależy dany typ.
3. **Sprawdzanie ucieczki** — zwracana wartość, której typ zależy od regionu `ρ`,
   jest poprawna tylko wtedy, gdy środowisko wywołującego zawiera `ρ`.

`core.security.regions` reprezentuje każde z tych pojęć jako zwykłe
typy Verum. Sam język Verum **nie** udostępnia składni `letregion` ani
wymuszanego przez kompilator przebiegu regionów `@lifetime`; wywołania `check_no_escape`
są jawnymi wywołaniami bibliotecznymi wykonywanymi przez twój kod analizy.

---

## API {#api}

Wszystkie cztery typy rekordowe (`Lifetime`, `LifetimeSet`, `LifetimeEnv` oraz
`LifetimeType`) oraz `EscapeVerdict.Escape` udostępniają swoje pola jako `public`,
obok poniższych konstruktorów oraz funkcji pomocniczych do operacji na zbiorach.

### Czasy życia i zbiory regionów {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Abstrakcyjny region — nazwany czas życia.
public type Lifetime is { public name: Text };

/// Konstruuje czas życia na podstawie jego nazwy.
public fn region(name: Text) -> Lifetime;

/// Zbiór regionów oparty na List<Lifetime>.
/// `region_set_union` i `region_env_push` zachowują kolejność wstawiania oraz usuwają duplikaty po nazwie.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Środowiska czasów życia — „które regiony są obecnie w zasięgu" {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Umieszcza nowy region w zasięgu — modeluje wejście do zakresu regionu.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Wartości typowane czasem życia {#lifetime-typed-values}

```verum
/// Typ sparowany ze zbiorem regionów, od których zależy.
/// `payload` jest czytelną reprezentacją tekstową ("List<Int>", "Tree"),
/// przechowywaną jako Text, aby model pozostał niezależny od analizowanego systemu typów.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Sprawdzanie ucieczki — bramka poprawności {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Zwraca Ok wtedy i tylko wtedy, gdy każdy region, od którego zależy typ,
/// znajduje się w środowisku wywołującego. Escape raportuje naruszający
/// region oraz typ, który wyniósłby go poza zasięg.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Połącz `region_env_push` z `region_set_union` (jak pokazano w sekcji [Szybki start](#quick-start)), aby modelować wchodzenie i wychodzenie z zagnieżdżonych zakresów, lub oblicz zbiór regionów typu produktowego jako sumę zbiorów regionów jego składowych.

---

## Kiedy używać tego bezpośrednio? {#when-do-i-use-this-directly}

Kod aplikacyjny rzadko wywołuje `core.security.regions` bezpośrednio.
Uzasadnione bezpośrednie zastosowania obejmują:

- **Tworzenie narzędzia analitycznego lub weryfikacyjnego**, które modeluje
  ucieczki regionów — obliczanie wartości `LifetimeType` i odpytywanie `check_no_escape`.
- **Implementację DSL**, który śledzi abstrakcyjne zakresy regionów w przestrzeni
  użytkownika.
- **Prace edukacyjne lub z zakresu metod formalnych** — eksperymentowanie z
  predykatami ucieczki Tofte'a-Talpina w Verum.

Do codziennej alokacji w zakresie opartej na arenie użyj
[`core.mem.arena`](/pl/docs/stdlib/mem) (`GenerationalArena`) lub
[`core.net.weft.arena_pool`](/pl/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Związek z CBGR i arenami pamięci {#relationship-to-cbgr-and-memory-arenas}

Rzeczywiste mechanizmy bezpieczeństwa pamięci Verum to trzy poziomy referencji CBGR (referencji generacyjnych opartych na uprawnieniach)
oraz generacyjne areny w czasie wykonania — oddzielne od tego modułu algebraicznego:

| Mechanizm | Koszt na dereferencję | Gwarancja |
|---|---|---|
| Domyślne [CBGR](/pl/docs/language/cbgr) (`&T`) | < 15 ns budżetu projektowego (zwykle 1–2 ns) | Bezpieczeństwo oparte na generacji i epoce w czasie wykonania dla dowolnych czasów życia |
| Awansowane `&checked T` | 0 ns | Brak ucieczki udowodniony w czasie kompilacji przez analizę ucieczki (escape analysis) |
| Surowe `&unsafe T` | 0 ns | Bezpieczeństwo deklarowane przez wywołującego; jawna furtka bezpieczeństwa |
| `core.mem.arena.GenerationalArena` | Masowy reset O(1) | Arena ze wskaźnikiem podbijanym weryfikowana generacyjnie w czasie wykonania |
| `core.security.regions` (ten moduł) | Jawne wywołanie | Biblioteczny model danych Tofte'a-Talpina; nie jest wymuszany niejawnie przez kompilator |

Tokeny czasu życia, takie jak `'a`, są parsowane w sygnaturach funkcji dla
czytelności lub migracji, ale kompilator je odrzuca i nie
wywołują one sprawdzania regionów. Nie polegaj na samej składni czasów życia ani na
typach `core.security.regions` w celu zapobiegania wiszącym referencjom —
polegaj na `&T`, `&checked T` oraz arenach generacyjnych.

---

## Aspekt bezpieczeństwa — dlaczego regiony znajdują się w `core.security` {#security-angle-why-regions-live-in-core-security}

Areny o ograniczonym zakresie oraz wnioskowanie o ucieczce adresują powracającą klasę
wycieków wynikających z ponownego użycia pamięci:

1. **Czyszczenie lokalne dla zakresu.** Zresetowanie przypisanej do żądania
   areny `GenerationalArena` zwiększa jej generację, dzięki czemu nieaktualne uchwyty nie przechodzą
   sprawdzania generacji zamiast odczytywać pamięć innego żądania.
2. **Jawne modelowanie ucieczki.** Narzędzia zbudowane na `core.security.regions`
   mogą sprawdzać, czy wartość oznaczona regionami o zasięgu żądania
   przekroczyłaby granicę dłużej żyjącego środowiska przed dopuszczeniem takiego przepływu.
3. **Wyraźny podział odpowiedzialności.** Areny czasu wykonania realizują alokację
   i unieważnianie; `core.security.regions` dostarcza abstrakcyjny
   predykat ucieczki obok [`core.security.labels`](/pl/docs/stdlib/security/labels).

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/regions.vr` | Model algebraiczny Tofte'a-Talpina (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Powiązane moduły {#related-modules}

- [`core.mem.arena`](/pl/docs/stdlib/mem) — alokator ze wskaźnikiem podbijanym
  w czasie wykonania (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/pl/docs/stdlib/net/weft/overview) — pula aren
  na żądanie oparta na `GenerationalArena`.
- [`labels`](/pl/docs/stdlib/security/labels) — etykiety klasyfikacji
  w czasie wykonania oraz jawne porównania przepływu, oddzielne od regionów pamięci.
- [`language/cbgr`](/pl/docs/language/cbgr) — trójpoziomowy model
  bezpieczeństwa referencji.

## Bibliografia {#references}

- Tofte i Talpin, „Region-based memory management" (1997) —
  oryginalna publikacja.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, „Region-based
  memory management in Cyclone" (2002) — system regionów w języku Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, „A retrospective on
  region-based memory management" (2004).
