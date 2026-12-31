---
sidebar_position: 5
title: concurrency
description: Procesy rachunku π i typy sesyjne — formalne podstawy współbieżności.
status: partial
status_detail: "Testy zgodności interpretera przechodzą dla core-tests/concurrency/{process,session}, obejmując termy rachunku pi, nazwy wolne, podstawianie unikające przechwytywania, alfa-równoważność, Clone/Eq, dualność Protocol sesyjnych, zgodność i równość strukturalną. Parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/pl/docs/stdlib/concurrency"
---

# `core.concurrency` — Algebra procesów i typy sesyjne {#core-concurrency-process-algebra-session-types}

Formalne modele obliczeń współbieżnych: **rachunek π** (dla
semantyki procesów) oraz **typy sesyjne** (dla ustrukturyzowanych
opisów protokołów). Oba moduły są odpowiednikami rdzeni
`verum_types::pi_calculus` oraz `verum_types::session_types`
kompilatora przeznaczonymi dla użytkownika, dając algebraiczne typy
danych do modelowania i wnioskowania o protokołach współbieżnych
bezpośrednio w Verum.

| Plik | Zawartość |
|---|---|
| `process.vr` | `Process` (rachunek π), inteligentne konstruktory, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (typy sesyjne), inteligentne konstruktory, `dual`, `compatible`, `protocols_equal` |

Współbieżność czasu wykonania (wątki, zadania, kanały) opisano w
[`async`](/pl/docs/stdlib/async) i [`sync`](/pl/docs/stdlib/sync).

## Wybór modułu współbieżności {#choosing-a-concurrency-module}

| Cel | Moduł | Co zapewnia |
|---|---|---|
| Uruchamianie zadań asynchronicznych, strukturalne anulowanie, kanały, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, kanały ograniczone/nieograniczone, `select` |
| Blokady wątków systemu operacyjnego, operacje atomowe, bariery, prymitywy wait-free | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Modelowanie i porównywanie współbieżnych procesów rachunku π | `core.concurrency.process` | Drzewo AST `Process`, `free_names`, podstawianie unikające przechwytywania `substitute`, `alpha_eq` |
| Specyfikowanie i weryfikowanie dwustronnych protokołów komunikacji | `core.concurrency.session` | Drzewo AST `Protocol` sesji, `dual`, `compatible`, strukturalne `protocols_equal` |

## Szybki start {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. α-równoważność w rachunku π ignoruje nazwy związanych kanałów
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Dualność typów sesyjnych weryfikuje komplementarne protokoły klient/serwer
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## Rachunek π — `process.vr` {#π-calculus-process-vr}

### Algebra termów `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — proces bezczynny
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — równoległość
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — ograniczenie nazwy
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — wysłanie na x wartości y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — odbiór na x, związanie z
    | Replicate { inner: Heap<Process> };                                // !P      — nieskończona replikacja
```

`Process` implementuje `PartialEq`, `Eq`, `Clone`, `Display` i `Debug`. Zwróć
uwagę, że `PartialEq` / `Eq` sprawdzają równość **strukturalną
(składniową)**: `(νx) P` oraz `(νy) P[x:=y]` są nierówne względem `==`.
Do α-równoważności użyj `alpha_eq`.

### Inteligentne konstruktory {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Nazwy wolne, podstawienie i α-równoważność {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // unikające przechwytywania
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-równoważność na poziomie de Bruijna
```

- `free_names` zbiera każdą nazwę kanału, komunikatu lub obiektu,
  która występuje poza zasięgiem otaczającego wiązania `Restrict` lub
  `Recv`.
- `substitute` zastępuje wolne wystąpienia `from` przez `to`,
  dokonując α-przemianowania każdego wiązania (`Restrict` lub `Recv`),
  które w przeciwnym razie przechwyciłoby `to`.
- `alpha_eq` porównuje dwa procesy z dokładnością do spójnego
  przemianowania nazw związanych, przechodząc oba drzewa równolegle z
  poziomami de Bruijna.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // strukturalne Eq porównuje zapisy nazw wiązanych dosłownie
```

### Reguła COMM {#comm-rule}

Charakterystyczna redukcja rachunku π:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Przekłada się bezpośrednio: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
redukuje się do `proc_par(p, substitute(q, "z", "y"))` dla pasujących
nazw kanałów.

---

## Typy sesyjne — `session.vr` {#session-types-session-vr}

Opisuj protokoły komunikacyjne na poziomie typów. Typ sesyjny to
kontrakt, którego przestrzeganie obiecuje punkt końcowy kanału.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — wyślij T, potem Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — odbierz T, potem Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — zaoferuj wybór
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — dokonaj wyboru
    | End;                                                    // koniec protokołu
```

`Protocol` implementuje `PartialEq`, `Eq`, `Clone`, `Display` i `Debug`.

### Inteligentne konstruktory {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualność i zgodność {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // zgodne wtw gdy protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Przykład — protokół logowania i zapytań {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Widok klienta
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // gałąź sukcesu
                 recv("ErrorCode", end())));       // gałąź porażki

// Widok serwera to dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Moduł `verum_types::session_types` kompilatora wykorzystuje tę algebrę
typów sesyjnych do analizy protokołów kanałów — statycznie wykrywając
zakleszczenia, pominięte uzgodnienia wstępne oraz niezgodności
protokołów.

---

## Dlaczego modele formalne znajdują się tutaj {#why-formal-models-live-here}

Rachunek π i typy sesyjne są **podstawami semantycznymi**, a nie
prymitywami czasu wykonania. Są udostępnione jako typy danych języka
Verum, aby można było:

- **Modelować** systemy współbieżne symbolicznie przed ich implementacją.
- **Weryfikować**, czy konkretna implementacja uściśla swoją specyfikację.
- **Tłumaczyć** pomiędzy systemami korzystającymi z różnych rachunków
  współbieżności (CSP ↔ rachunek π ↔ aktorzy).
- **Dowodzić własności** (wolności od zakleszczeń, braku użycia kanału po
  zamknięciu, postępu) przy użyciu algebry termów i standardowych
  technik bisymulacji.

## Typowe wzorce {#common-patterns}

### Protokół klient–serwer ze skończonym rozwinięciem {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Rozwinięty skończony prefiks serwera echa: odbierz Int, odeślij Int, powtórz.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Rozgałęzienie: „sukces albo porażka” {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` a `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — „zaoferuj drugiej stronie wybór;
  obsłużę wybraną przez nią gałąź” (wybór zewnętrzny).
- **`select(a, b)`** (`S₁ & S₂`) — „wybieram gałąź; druga strona
  obsłuży tę, którą wskażę” (wybór wewnętrzny).

`dual` zamienia `offer` ↔ `select` oraz `send` ↔ `recv`, dopasowując
odwrócenie kierunku, a `dual(dual(p)) == p`.

### Sprawdzanie liniowości {#linearity-checking}

Typy sesyjne kodują **liniowość** — każdy uchwyt kanału jest używany
dokładnie raz na krok przed przejściem do protokołu kontynuacji:

- Żaden kanał nie jest używany po `End`.
- Żaden kanał nie pozostaje niewykorzystany, dopóki istnieją pozostałe kroki.
- Brak podwójnego wysłania ani podwójnego odbioru na jednym uchwycie kroku.

## Interakcja ze środowiskiem wykonawczym {#interaction-with-the-runtime}

W czasie wykonania kod z typami sesyjnymi kompiluje się do zwykłych
operacji na kanałach — `send`, `recv` oraz dopasowania znaczników
`Select`/`Offer`. Typ sesyjny ulega **wymazaniu**; pozostaje typowany
protokół kanału bez narzutu wykraczającego poza zwykłą parę
(`Sender<T>`, `Receiver<T>`).

Warstwę czasu wykonania opisano w [`stdlib/async`](/pl/docs/stdlib/async),
a codzienne zastosowania w [cookbook/channels](/pl/docs/cookbook/channels).

## Formy rozszerzone {#extended-forms}

### Kongruencje rachunku π {#π-calculus-congruences}

Reguła COMM jest podstawową redukcją strukturalną; rozszerzają ją
standardowe kongruencje strukturalne:

```
P | 0 ≡ P                                (identyczność)
P | Q ≡ Q | P                            (przemienność)
(P | Q) | R ≡ P | (Q | R)                (łączność)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (ekstruzja zasięgu)
(νx)(νy)P ≡ (νy)(νx)P                    (przemienność ograniczeń)
!P ≡ P | !P                              (rozwinięcie replikacji)
```

Te kongruencje mają charakter definicyjny. `core.concurrency.process`
dostarcza algebrę termów, `free_names`, unikające przechwytywania
`substitute` oraz `alpha_eq`; na bazie tych prymitywów można budować
reduktory lub mechanizmy sprawdzania kongruencji przez dopasowanie wzorca
do `Process`.

### Binarne a wielostronne typy sesyjne {#binary-vs-multi-party-session-types}

`core.concurrency.session` modeluje **binarne** (dwustronne) typy
sesyjne, w których dualność jednej ze stron (`dual`) wyznacza zgodność.
Protokoły wielostronne (N-stronne) obsługuje się przez rzutowanie
globalnej specyfikacji protokołu na lokalne typy sesyjne przypisane do
poszczególnych ról.

## Status {#status}

| Plik | Status | Zestaw testów zgodności |
|---|---|---|
| `mod.vr` | **partial** | — (zbiorcze reeksporty) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Powiązania {#cross-references}

- **[async](/pl/docs/stdlib/async)** — implementacja kanałów czasu
  wykonania (`Sender`/`Receiver`).
- **[sync](/pl/docs/stdlib/sync)** — prymitywy synchronizacji niższego
  poziomu.
- **[logic](/pl/docs/stdlib/logic)** — logika liniowa, metateoria
  stanowiąca podstawę typów sesyjnych (typy sesyjne odpowiadają zdaniom
  logiki liniowej na mocy izomorfizmu Curry’ego–Howarda).
- **[control](/pl/docs/stdlib/control)** — ograniczone kontynuacje; mogą
  służyć do kodowania protokołów sesyjnych.
- **[cookbook/channels](/pl/docs/cookbook/channels)** — codzienne użycie
  kanałów.
- **[language/async-concurrency](/pl/docs/language/async-concurrency)** —
  warstwa językowa czasu wykonania.
