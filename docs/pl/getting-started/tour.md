---
sidebar_position: 5
title: Przewodnik po języku
description: "Dziesięciominutowy przegląd języka Verum — typy, protokoły, typy uściślające, referencje, konteksty, współbieżność, weryfikacja i metaprogramowanie."
locale: "pl"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/pl/docs/getting-started/tour"
---

# Przewodnik po języku {#language-tour}

Dziesięć minut. Jedenaście kluczowych cech. Bez lania wody. Szybki przegląd
składni — każdy fragment to prawdziwy kod Verum, a nie pseudokod, choć kilka
późniejszych sekcji jest skróconych, aby skupić uwagę na jednej cesze.

## Wypróbuj w 30 sekund {#try-it-in-30-seconds}

Skopiuj ten samodzielny program do pliku `tour.vr` i uruchom `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Traktuj poniższe jedenaście sekcji jak mapę; podążaj za odnośnikiem do rozdziału na
końcu strony, aby zobaczyć pełną, działającą wersję każdej cechy.

## 1. Typy i funkcje {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` deklaruje typ rekordowy.
- Ciała funkcji są wyrażeniami; ostatnie wyrażenie jest zwracane.
- Brak średnika na końcu zwracanego wyrażenia.

## 2. Typy sumaryczne {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` deklaruje typ sumaryczny.
- `Heap<T>` to własnościowa alokacja na stercie. `Tree<T>` jest typem
  rekurencyjnym, dlatego wymaga pośredniości.
- `match` na typie sumarycznym z wieloznacznym wiązaniem pól `..`.

## 3. Typy generyczne i protokoły {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` definiuje interfejs (protokół).
- `implement<T: Bound> P for X { ... }` dostarcza implementację.
- `&Self` to typ odbiorcy; bez zbędnej adnotacji `self:`.

## 4. Typy uściślające {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT rozstrzyga uściślenie na wyniku
}
```

Predykaty uściślające są częścią typu. Są one sprawdzane na granicach, gdzie
wartości przepływają od typów nieograniczonych do uściślonych, i wymazywane
w czasie wykonania, gdy dowód się powiedzie. Router możliwości SMT
(`verum_smt::SmtBackendSwitcher`) wybiera backend — pojedynczy adapter lub
portfolio — na podstawie mieszanki teorii występujących w predykacie.

## 5. Trójpoziomowe referencje {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* docelowy narzut sprawdzenia CBGR < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — zweryfikowano przez kompilator */ }
fn escape (x: &unsafe T)  { /* 0 ns — wymagany ręczny dowód bezpieczeństwa */ }
```

Zacznij od `&T`. Profiluj. Gdy analiza ucieczki (escape analysis) udowodni,
że referencja nie może stać się wisząca, awansuj ją do `&checked T`. Używaj
`&unsafe T` tylko wtedy, gdy masz zobowiązanie, którego kompilator nie potrafi
zweryfikować, i jesteś gotów uzasadnić je poprzez inspekcję. Sprawdzenie CBGR
znajduje się w `verum_cbgr` z założonym budżetem `< 15 ns`.

## 6. Jawne konteksty {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Żadnych zmiennych globalnych. Żadnego `@Autowired`. Konteksty są deklarowane
w sygnaturze, propagowane przez graf wywołań i wymazywane po statycznym
rozwiązaniu.

## 7. Asynchroniczność i współbieżność strukturalna {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` oraz `.await`.
- `nursery { ... }` to zakres współbieżności strukturalnej: wszystkie uruchomione
  zadania są dołączane (join) lub anulowane przed powrotem z `nursery`.
- Konteksty przepływają automatycznie przez `spawn`.

## 8. Weryfikacja {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` to warunek końcowy (postcondition).
- `invariant` i `decreases` pozwalają na automatyczne rozstrzygnięcie pętli.
- `@verify(formal)` żąda weryfikacji na poziomie SMT. Verum udostępnia
  **13 strategii weryfikacji** wzdłuż monotonicznej drabiny — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` oraz `synthesize` — a także śledzoną audytem klapę bezpieczeństwa
  `assume` (inwentarze dowodów i aksjomatów można zbadać za pomocą
  `verum audit --proof-honesty`, a postulaty zewnętrzne za pomocą
  `verum audit --framework-axioms`). Zobacz
  [Weryfikacja stopniowa](/pl/docs/verification/gradual-verification).

## 9. Typy zależne i twierdzenia {#9-dependent-types-and-theorems}

Typy zależne pozwalają typom zależeć od wartości, a deklaracje `theorem`
umożliwiają wyrażanie i sprawdzanie własności algebraicznych tuż obok zwykłego
kodu:

```verum
/// Para zależna (typ Σ): wektor indeksowany długością.
type SizedVec is n: Int, data: [Int; n];

/// Funkcja zależna (typ Π): typ zwracany zależy od wartości argumentu.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Typy Σ (`n: Int, data: [Int; n]`) i typy Π (`[Int; n]`) współistnieją
  z typami uściślającymi oraz zwykłymi typami generycznymi.
- `requires` / `ensures` dołączają sprawdzane kontrakty bezpośrednio do funkcji
  i twierdzeń.
- `proof by ...` wywołuje wbudowane taktyki — w tym `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt` oraz taktyki dziedzinowe wyższego poziomu
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Zobacz
  [Katalog taktyk](/pl/docs/reference/tactics).

## 10. Metaprogramowanie {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` generuje deterministyczne implementacje protokołów dla
  `Clone`, `PartialEq`, `Eq`, `Hash`, a także (dla niepustych rekordów) `Ord`
  i `Default`. Zobacz [Implementacje derywowane](/pl/docs/language/meta/derives).
- `meta fn` wykonuje się w czasie kompilacji, używając tej samej składni i systemu
  typów Verum; `quote { ... }` konstruuje fragmenty AST w sposób higieniczny.
- Wbudowane metafunkcje czasu kompilacji (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) zawsze używają prefiksu `@`
  — nigdy `!` w stylu Rusta.

## 11. Zaufane jądro {#11-the-trusted-kernel}

Cała praca dowodowa — taktyki, rozstrzyganie SMT, redukcje kubiczne oraz
jawnie cytowane aksjomaty `@framework(id, "citation")` — wytwarza termy dowodowe
sprawdzane przez `verum_kernel`, jądro w stylu LCF będące **jedynym** zaufanym
elementem sprawdzającym w całym stosie Verum. Jest ono utrzymywane w ramach
budżetu audytowego pojedynczego recenzenta / pojedynczej sesji i zawiera
obszerny zestaw testów bibliotecznych utrwalający każdą regułę typowania.

```bash
$ verum audit --framework-axioms    # wypisz wszelkie postulowane aksjomaty zewnętrzne
$ cargo test -p verum_kernel        # uruchom ponownie zestaw testów zaufanego jądra
```

Błąd w dowolnym miejscu poza jądrem objawia się jako „odrzucono poprawny
program” lub „odtwarzanie certyfikatu nie powiodło się”, nigdy zaś jako
„zaakceptowano fałszywe twierdzenie”. Zobacz **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**.

## Głębiej: dowody formalne i kubiczna HoTT {#going-deeper-formal-proofs-cubical-hott}

Gdy opanujesz już codzienny język Verum (rekordy, protokoły, typy uściślające,
konteksty oraz kontrakty `requires` / `ensures`), możesz sięgnąć po głębsze
warstwy weryfikacji formalnej zawsze, gdy dana dziedzina tego wymaga:

- **[Dowody formalne](/pl/docs/verification/proofs)** — indukcja strukturalna,
  łańcuchy obliczeniowe (`calc`), kroki `have` / `show` oraz własne taktyki.
- **[Kubiczna i HoTT](/pl/docs/verification/cubical-hott)** — typy ścieżek
  (`HottPath<T>(a, b)`), `transport`, `hcomp` i obliczeniowa uniwalencja do
  rozumowania równościowego wyższego rzędu.
- **[Aksjomaty ramowe](/pl/docs/verification/framework-axioms)** — opatrzone
  cytowaniami zewnętrzne postulaty matematyczne audytowane poleceniem
  `verum audit --framework-axioms`.

## Co dalej {#where-to-next}

Każda z powyższych cech ma własny, poświęcony jej rozdział:

- **Model mentalny i kamień z Rosetty**: [/docs/getting-started/mental-model](/pl/docs/getting-started/mental-model)
- **Typy**: [/docs/language/types](/pl/docs/language/types)
- **Typy uściślające**: [/docs/language/refinement-types](/pl/docs/language/refinement-types)
- **Typy zależne**: [/docs/language/dependent-types](/pl/docs/language/dependent-types)
- **Referencje i pamięć**: [/docs/language/memory-model](/pl/docs/language/memory-model)
- **System kontekstów**: [/docs/language/context-system](/pl/docs/language/context-system)
- **Asynchroniczność**: [/docs/language/async-concurrency](/pl/docs/language/async-concurrency)
- **Weryfikacja stopniowa** (13 strategii + `assume`, dyspozycja 2-warstwowa): [/docs/verification/gradual-verification](/pl/docs/verification/gradual-verification)
- **Dowody formalne**: [/docs/verification/proofs](/pl/docs/verification/proofs)
- **Kubiczna i HoTT**: [/docs/verification/cubical-hott](/pl/docs/verification/cubical-hott)
- **Aksjomaty ramowe** (granica zaufania): [/docs/verification/framework-axioms](/pl/docs/verification/framework-axioms)
- **Zaufane jądro** (TCB w stylu LCF): [/docs/architecture/trusted-kernel](/pl/docs/architecture/trusted-kernel)
- **Metaprogramowanie**: [/docs/language/meta/overview](/pl/docs/language/meta/overview)
