---
sidebar_position: 22
title: "Typy ilościowe (Atkey QTT)"
description: "Dokumentacja Verum: Typy ilościowe (Atkey QTT)."
locale: "pl"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/pl/docs/verification/quantitative-types"
---

# Typy ilościowe — Atkey QTT w Verum {#quantitative-types-atkey-qtt-in-verum}

> Każdy binder w Verum może deklarować **ilość** `q ∈ {0, 1, ω}`
> kontrolującą, ile razy jego ciało może użyć związanej zmiennej.
> Trzy poziomy — *wymazany* (0), *liniowy* (1), *nieograniczony* (ω) —
> tworzą jeden system typów obejmujący indeksy fantomowe, śledzenie
> uprawnień, liniowość uchwytów plików oraz bezkosztowy stan widmowy (ghost state).


---

## Szybki start {#quick-start}

Modeluj własność zasobu jednokrotnego użycia, przenosząc wartość do funkcji konsumującej, która zwraca nowe pokwitowanie:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Trzy ilości {#1-the-three-quantities}

Ilościowa teoria typów Atkeya 2018 / McBride'a 2016 dzieli bindery na
trzy **klasy zasobów**:

| Ilość | Zapis powierzchniowy | Liczba użyć | Obecność w czasie wykonania | Zastosowanie |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | dokładnie 0 | wymazany | indeksy fantomowe, stan widmowy, parametry wyłącznie dla specyfikacji |
| `One` | `@quantity(1)` | dokładnie 1 | obecny w czasie wykonania | uchwyty plików, muteksy, uprawnienia, transakcje |
| `Many` | `@quantity(omega)` | dowolna (≥0) | obecny w czasie wykonania | standardowe ustawienie domyślne programowania funkcyjnego |

Domyślną wartością w jądrze Verum jest `Many` — bez jawnej adnotacji ilościowej
binder jest nieograniczony, dzięki czemu cały istniejący kod działa bez zmian.
Ilościowość jest *opcjonalna*; użytkownicy, którzy nie potrzebują liniowości,
nie ponoszą żadnego kosztu ergonomicznego.

---

## 2. Formy powierzchniowe {#2-surface-forms}

### 2.1 Atrybut typowany `@quantity(...)` {#2-1-quantity-typed-attribute}

Kanoniczną formą jest atrybut `@quantity(...)`, dołączany przed parametrem:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Trzy kształty powierzchniowe akceptowane przez parser atrybutu `@quantity`:

| Forma | Przykład | Obniżenie |
|---|---|---|
| Literał całkowity | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Identyfikator ścieżki | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | parsowane przez `Quantity.parse` |
| Literał tekstowy | `@quantity("omega")` | parsowane przez `Quantity.parse` |

Aliasy rozpoznawane przez `Quantity.parse`:

| Pisownia | Rozwiązuje się do |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Nieznane zapisy (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) są **odrzucane** przez `QuantityAttr::from_attribute`
(zwracając `Maybe.None`), zamiast być po cichu konwertowane na inną ilość.

### 2.2 Ścieżki odrzucenia {#2-2-reject-paths}

| Wejście | Wynik |
|---|---|
| `@quantity(2)` | odrzucone — `2` nie należy do `{0, 1, omega}` |
| `@quantity(affine)` | odrzucone — `affine` jest modyfikatorem *na poziomie typu* (zob. §6), a nie ilością bindera w Atkey QTT |
| `@quantity` (brak argumentów) | odrzucone — brak wymaganego argumentu |
| `@quantity(0, 1)` | odrzucone — wymagany jest dokładnie jeden argument |
| `@inline(0)` | obojętne — `from_attribute` zwraca `Maybe.None`, ponieważ nazwa atrybutu to nie `quantity` |

Każda z powyższych ścieżek odrzucenia jest pokryta zestawami testów parsera w
zestawie testów obsługi atrybutów kompilatora, więc dodanie nowego aliasu (lub
akceptacja nowego kształtu) wymaga zarówno zmiany w kodzie, jak i
towarzyszącego testu.

---

## 3. Przykłady praktyczne {#3-worked-examples}

### 3.1 Liniowość uchwytu pliku (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f użyte dokładnie raz — POPRAWNE
    bytes
}

// Zgłoszone przez narzędzie sprawdzające użycie QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f użyte dwukrotnie
    (a, b)
}

// Zgłoszone przez narzędzie sprawdzające użycie QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — nigdy nie odwołano się do f
}
```

### 3.2 Szerokość fantomowa (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width jest parametrem `meta` czasu kompilacji (automatycznie Quantity::Zero) —
    // używanym w typie, całkowicie wymazywanym z wygenerowanego kodu.
    sha256_of(buf)
}

// Zgłoszone przez narzędzie sprawdzające użycie QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width ma q=0
                                   // i nie może wystąpić w pozycji
                                   // na poziomie wartości (obliczeniowej).
}
```

### 3.3 Domyślne (q=ω) {#3-3-default-q-ω}

```verum
// Nieograniczone — równoważne brakowi adnotacji.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Domyślnie (brak adnotacji) również obowiązuje q=ω. Istniejące funkcje pozostają poprawne:
public fn id<T>(x: T) -> T { x }    // x ma niejawne q=ω
```

### 3.4 Mieszane ilości {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // wymazany
    @quantity(1) capability:      Capability, // liniowy
    @quantity(omega) message:     Message,    // nieograniczony
) -> NewState {
    consume(capability);                       // liniowy: użyty raz
    log(message);                              // ω: dowolna liczba razy
    log(message);                              // (nadal poprawne)
    next(message)                              // (i znowu)
}
```

---

## 4. Egzekwowanie i zachowanie frontendu {#4-enforcement-current-behavior-and-design}

:::warning{title="Rejestracja we frontendzie i ostrzegawcze sprawdzanie użycia"}

Atrybut `@quantity` jest zarejestrowany w tabeli znanych atrybutów parsera
(`crates/verum_fast_parser/src/attr_validation.rs`), dzięki czemu
`@quantity(...)` nie wyzwala ostrzeżenia o nieznanym atrybucie (`W0400`).
Granice egzekwowania są następujące:

- **Umiejscowienie docelowe nie jest ograniczone w `attr_validation.rs`.**
  Umieszczenie `@quantity(...)` przy elemencie niebędącym parametrem nie jest
  odrzucane przez walidację atrybutów.
- **Nierozpoznane argumenty cofają się do `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) zwraca
  `Maybe::None` dla nieznanej pisowni lub błędnej arności; gdy wnioskowanie
  typów wywołuje `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), parametr bez poprawnie
  sparsowanego `@quantity(...)` przyjmuje domyślnie wartość nieograniczoną
  (`Quantity::Omega`) bez zatrzymywania kompilacji.
- **Gołe formy numeryczne nie parsują się.** `@0` i `@1` kończą się błędem
  parsera `error<E013>: invalid attribute: missing attribute name after @`;
  należy użyć formy atrybutu `@quantity(...)`.
- **Sprawdzanie użycia w ciele emituje ostrzeżenia doradcze.** Po wnioskowaniu
  typów ciała funkcji (`crates/verum_types/src/infer/modules/function_scope.rs`) kompilator
  rejestruje parametry generyczne `meta` jako `Quantity::Zero`, a zwykłe
  parametry z `@quantity(...)`, przechodzi po instrukcjach i wyrażeniach
  końcowych (`walk_stmt_for_qtt_usage` oraz `qtt_walker::walk_expr`) i
  waliduje użycie za pomocą `verum_types::qtt_usage::check_usage`. Naruszenia
  (`OverUse`, `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`) są
  emitowane jako ostrzeżenia doradcze śledzenia, a nie twarde błędy kompilacji.
:::

Wewnętrznie `verum_types::ty::Quantity` reprezentuje `Zero`, `One`, `Omega`,
`AtMost(n)` oraz `Graded(n)` obok `Type::Quantified { inner, quantity }`.
Samodzielny moduł śledzenia użycia w `crates/verum_types/src/qtt_usage.rs`
realizuje model McBride'a 2016: kompozycja sekwencyjna sumuje zaobserwowane
liczby użyć w czasie wykonania, kompozycja rozgałęzień (`if` / `match`)
przyjmuje maksimum w najgorszym przypadku po wszystkich gałęziach, a
`assert_branches_agree` sprawdza, czy wiązania liniowe (`One`) są konsumowane
tę samą liczbę razy w każdej gałęzi.

---

## 5. Interakcja z innymi cechami systemu typów {#5-interaction-with-other-type-system-features}

### 5.1 Podtypy uściślające {#5-1-refinement-subtypes}

Ilościowość komponuje się z podtypami uściślającymi ortogonalnie — ilość
śledzi *liczbę użyć*, podczas gdy uściślenie śledzi *predykat wartości*. Oba
mogą dekorować ten sam binder:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

Sprawdzenie uściślenia (`K-Refine` w `verum_kernel`) oraz przejście użycia QTT
(`verum_types::qtt_usage`) działają na tym samym węźle AST bez wzajemnej
interakcji.

### 5.2 Uściślenie liniowego uprawnienia {#5-2-refinement-of-the-linear-capability}

Uprawnienie `q=1` z uściśleniem zawęża miejsce użycia jeszcze bardziej:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

Dyscyplina liniowa gwarantuje, że transakcja zostanie skonsumowana *dokładnie
raz* (brak podwójnego wydania); uściślenie gwarantuje, że stan na wejściu to
`TxState.Open`, a na wyjściu `TxState.Closed`. Połączenie w Verum dostarcza w jednym miejscu to,
co F\* i Liquid Haskell robią osobno.

### 5.3 Bezpieczeństwo pamięci CBGR {#5-3-cbgr-memory-safety}

Typy ilościowe uzupełniają CBGR (referencje generacyjne oparte na uprawnieniach)
na innej warstwie: CBGR wymusza *czasowe* bezpieczeństwo pamięci (brak użycia
po zwolnieniu); ilość wymusza dyscyplinę *zasobów* (użycie dokładnie raz).
Funkcja może przyjmować zarówno referencję CBGR, jak i wartość liniową:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 System kontekstów {#5-4-context-system}

Ilościowość jest **niezależna** od systemu kontekstów `using [...]`.
Liniowy binder może pochodzić z wywołania funkcji powiązanej z kontekstem:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Graf kontekstów czasu wykonania jest całkowicie oddzielony od grafu liniowości
binderów.

---

## 6. Różnica względem modyfikatorów poziomu typu `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum ma *dwie* powierzchnie związane z liniowością, które łatwo pomylić:

| Powierzchnia | Warstwa | Ziarnistość | Co śledzi |
|---|---|---|---|
| `type affine Foo is { ... };` (lub `type linear`) | deklaracja typu | na typ | wartości typu `Foo` można skonsumować co najwyżej raz / dokładnie raz |
| `fn f(@quantity(1) x: T)` | na binder | na parametr | to konkretne wiązanie `x` jest dokładnie-raz |

Modyfikator poziomu typu (`type affine Foo` lub `type linear Foo`) ogranicza
*kontrakt destrukcji typu* — każda wartość typu afinicznego nosi tę samą
regułę „co najwyżej raz” przez cały czas swojego życia.

Ilość poziomu bindera (`@quantity(N)` zgodnie z niniejszą stroną) ogranicza
*to konkretne miejsce użycia* — różne parametry tej samej funkcji mogą mieć
różne ilości, nawet jeśli ich typy są identyczne.

Te dwie powierzchnie są **ortogonalne** — funkcja może przyjmować argument
typu afinicznego z `q=ω` (funkcja używa wartości swobodnie; *wywołujący* nadal
musi spełnić globalną regułę „co najwyżej raz”) albo typ nieafiniczny z `q=1`
(to konkretne wystąpienie w tej funkcji jest liniowe; inne miejsca wywołania
wartości tego typu nie są ograniczone).

---

## 7. Przepływ pracy CLI {#7-cli-workflow}

```bash
verum check                          # parsuje @quantity(...) i uruchamia przejście użycia QTT po wnioskowaniu
verum verify                         # uruchamia formalną weryfikację kontraktów i uściśleń w projekcie
verum verify src/main.vr             # weryfikuje pojedynczy plik .vr
verum audit --epsilon                # @enact (Actic) jest niezależne od ilościowości
```

`verum audit --kernel-rules` wylicza 38 reguł wnioskowania zaimplementowanych
przez `verum_kernel`; sprawdzanie użycia ilościowego znajduje się w
`verum_types::qtt_usage` jako przebieg sprawdzania typów, a nie jako odrębna
reguła wnioskowania jądra.

---

## 8. Lista lektur {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — rachunek QTT, za którym podąża powierzchnia Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — operacyjne traktowanie
  `q ∈ {0, 1, ω}` oraz reguły wiązania wzorców używane przy egzekwowaniu
  liniowości na poziomie ciała.
- Atkey i Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interakcja z typami zależnymi.
- Mai, Y. 2017. *On Strict Linearity.* — dyscyplina liniowości
  (ściśle q=1, bez rozluźniania do afiniczności), którą Verum przyjmuje
  domyślnie.

---

## 9. Dalsza lektura o Verum {#9-further-verum-reading}

- [Zaufane jądro](trusted-kernel.md) — warstwa niezmienników poziomu jądra,
  która integruje się ze sprawdzaniem ilości na poziomie ciała.
- [Refleksja uściśleń](refinement-reflection.md) — podtypy uściślające
  łączą się ortogonalnie z ilościowością.
- [CBGR](../language/cbgr.md) — bezpieczeństwo pamięci w czasie wykonania;
  uzupełnia ilościowość na innej warstwie.
