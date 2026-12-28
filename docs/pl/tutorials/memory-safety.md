---
sidebar_position: 10
title: "Bezpieczeństwo pamięci (CBGR)"
description: Zbuduj listę dwukierunkową na trzy sposoby, aby zrozumieć referencje Poziomu 0, Poziomu 1 i Poziomu 2.
locale: "pl"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/pl/docs/tutorials/memory-safety"
---

# Samouczek: Bezpieczeństwo pamięci z CBGR {#tutorial-memory-safety-with-cbgr}

CBGR (referencje generacyjne oparte na uprawnieniach) — Capability-Based Generational References — to system bezpieczeństwa pamięci
języka Verum. Zamiast pojedynczego modelu własności (jak w Ruście) czy
odśmiecacza pamięci (jak w Go), CBGR oferuje **trzy poziomy referencji**
o różnych kompromisach między kosztem a bezpieczeństwem.

Ten samouczek prowadzi przez niewielki projekt: **listę dwukierunkową
(DLL)** zaimplementowaną na trzy sposoby, po jednym na każdy poziom. Na końcu zobaczysz,
kiedy dany poziom jest właściwy i jak kompilator automatycznie awansuje
referencje między nimi.

**Czas: 45 minut.**

**Wymagania wstępne:** [Hello, World](/pl/docs/getting-started/hello-world),
podstawowa znajomość `&T`.

## Przegląd poziomów referencji {#the-reference-tiers-at-a-glance}

| Poziom   | Składnia        | Koszt w czasie wykonania                  | Niezmiennik zapewnia               |
|----------|-----------------|-------------------------------------------|------------------------------------|
| Poziom 0 | `&T`            | cel projektowy < 15 ns                    | Licznik generacji CBGR             |
| Poziom 1 | `&checked T`    | 0 ns                                      | Analiza ucieczki kompilatora       |
| Poziom 2 | `&unsafe T`     | 0 ns                                      | Ty, przez komentarz `// SAFETY: …` |

Zobacz [language/references](/pl/docs/language/references) jako
dokumentację normatywną.

## Krok 1 — Konfiguracja projektu {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Utwórz `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // poziom 0 — zwykłe &T w całym kodzie
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Lista dwukierunkowa ma *dwa* dowiązania na węzeł (w przód i wstecz) — to
klasyczny przykład, w którym grafy wskaźników o pojedynczym właścicielu stają się niewygodne.
Przechowywanie węzłów w bazowej liście `List<Node<T>>` z dowiązaniami indeksowymi utrzymuje pojedynczą,
jednoznaczną własność, podczas gdy każde przechodzenie po liście zwraca zwykłe referencje `&Node<T>`
i `&T` Poziomu 0.

## Krok 2 — Poziom 0: zarządzana lista DLL {#step-2-tier-0-the-managed-dll}

Zaimplementuj domyślną strukturę `DllT0` w `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Połącz moduły w `src/main.vr`, aby projekt się budował i uruchamiał:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Uruchom:

```bash
$ verum run
len = 3, sum = 60
```

Każde `&self` i każde `&Node<T>` w `node_iter` jest **referencją Poziomu 0**
— strzeżoną przez sprawdzenie generacji i epoki CBGR (o celu projektowym < 15 ns).
Przy przechodzeniu po liście DLL chroni cię to przed użyciem po zwolnieniu (use-after-free)
oraz unieważnieniem referencji, pozwalając uniknąć ręcznych adnotacji czasu życia.

### Sprawdź wygenerowany kod {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Każda referencja, której lokalność analiza potrafi udowodnić, jest **awansowana do Poziomu 1**
za darmo; te, które pozostawia na Poziomie 0, są opatrzone powodem, dla którego nie mogły zostać awansowane
— tutaj uciekają poza zakres. Raport jest generowany dla każdej funkcji i działa
na całym projekcie, a nie na pojedynczym pliku.

## Krok 3 — Poziom 1: jawne `&checked` {#step-3-tier-1-explicit-checked}

Czasem chcesz jawnie wymusić Poziom 1, aby uwidocznić wynik
analizy ucieczki (escape analysis):

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` wymaga, aby analiza ucieczki (escape analysis) kompilatora udowodniła,
że referencja nie może uciec ze swojego zakresu. Jeśli analiza ucieczki nie potrafi udowodnić
lokalności, kompilacja kończy się błędem diagnostycznym; uruchom `verum analyze --escape`,
aby sprawdzić, dlaczego referencja pozostała na Poziomie 0.

## Krok 4 — Poziom 2: `&unsafe` i surowe wskaźniki dla ścieżki C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Aby uzyskać układ DLL kompilujący się do struktury zgodnej z C-ABI, zejdź do
surowych wskaźników (`*mut T`) oraz referencji `&unsafe` Poziomu 2:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: wywoływane z wyłącznym dostępem do `self`; żadne zewnętrzne wskaźniki
    //         nie aliasują `self.head`; zaalokowane węzły są zwalniane w `Drop` przez `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: każdy węzeł na liście został zaalokowany przez `cbgr_alloc` oraz
            //         zainicjalizowany za pomocą `ptr_write`; `RawDll` posiada każdy węzeł
            //         na wyłączność, więc jego odczytanie uruchamia destruktor typu `T` przed
            //         zwolnieniem bloku pamięci przez `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Referencje `&unsafe T` / `&unsafe mut T` Poziomu 2 oraz surowe wskaźniki `*const T` / `*mut T`
nie ponoszą żadnego kosztu sprawdzeń CBGR w czasie wykonania. Każda dereferencja wymaga bloku
`unsafe` lub funkcji `unsafe fn`, a niezmiennik bezpieczeństwa dokumentujesz
komentarzami `// SAFETY:`.

Użyj Poziomu 2, gdy:

- Potrzebujesz konkretnego układu pamięci (`@repr(C)`) dla FFI.
- Implementujesz niskopoziomową strukturę danych (np. kolejkę bez blokad — lock-free),
  w której narzut sprawdzenia CBGR jest dokładnie tym, co chcesz *wyeliminować*.
- Jesteś właścicielem dowodu bezpieczeństwa i potrafisz go precyzyjnie sformułować.

## Krok 5 — Kiedy kompilator awansuje automatycznie {#step-5-when-the-compiler-promotes-automatically}

Przebieg CBGR w kompilatorze wykonuje analizę ucieczki (escape analysis) dla każdego `&T`. Jeśli
referencja nie może uciec z zakresu otaczającej funkcji, jest po cichu
awansowana do Poziomu 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automatycznie Poziom 1
    *r
}                            // r nie może uciec — 0 ns
```

w zestawieniu z:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // ucieczka — ale przez przeniesienie (move), nie zapożyczenie
}
```

albo:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // ODRZUCONE — &x ucieka, x jest niszczone
}                            // kompilator to wyłapuje
```

Kompilator wypisuje powody awansu/odrzucenia przez
`verum analyze --escape`.

## Krok 6 — Budowanie i testy wydajnościowe {#step-6-build-and-benchmark}

Połącz wszystkie trzy poziomy w pliku `src/main.vr` wraz z testem jednostkowym i
testem wydajnościowym (benchmarkiem), aby polecenia `verum run`, `verum test` oraz
`verum bench` przetestowały Poziom 0, Poziom 1 (`sum_t1`) i Poziom 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` ma wyłączną własność w `main`; węzły są zwalniane przez `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Skonfiguruj politykę CBGR projektu w `verum.toml` w sekcji `[runtime]`
lub nadpisz ją z wiersza poleceń flagą `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Porównaj trzy bezpieczne tryby za pomocą `verum build` oraz `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` utrzymuje każde `&T` na Poziomie 0 z walidacją CBGR w czasie wykonania
  (zaprojektowane dla pułapu sprawdzenia < 15 ns).
- `mixed` (tryb domyślny) automatycznie awansuje referencje o udowodnionym braku ucieczki
  do Poziomu 1 (`0 ns`), pozostawiając referencje uciekające na Poziomie 0.
- `checked` wymaga, aby analiza ucieczki udowodniła bezpieczeństwo każdego `&T`
  w czasie kompilacji, i odrzuca referencje, których nie da się awansować.

## Czego się nauczyłeś {#what-you-learned}

- **Poziom 0** (`&T`) jest domyślny — walidacja generacji/epoki CBGR w czasie wykonania
  (cel projektowy < 15 ns), odpowiednia dla ogólnego kodu bez
  ręcznych adnotacji czasu życia.
- **Poziom 1** (`&checked T`) to forma, do której **kompiluje się** Poziom 0, gdy
  analiza ucieczki kończy się sukcesem. Jawnej postaci używaj, gdy chcesz
  zagwarantować zerowy koszt w sygnaturze funkcji.
- **Poziom 2** (`&unsafe T`) oraz surowe wskaźniki (`*const T` / `*mut T`) są
  przeznaczone dla FFI i kodu niskopoziomowego, który sam odpowiada za swój dowód bezpieczeństwa.
- **Przebieg CBGR** w kompilatorze awansuje referencje tam, gdzie to bezpieczne, i raportuje
  wynik przez `verum analyze --escape`.
- Pole manifestu `[runtime].cbgr_mode` oraz flagi CLI `--refs` / `--cbgr`
  wybierają politykę dla pojedynczego budowania lub uruchomienia testu wydajnościowego.

## Dalsza lektura {#further-reading}

- **[language/memory-model](/pl/docs/language/memory-model)** —
  opis modelu własności.
- **[language/references](/pl/docs/language/references)** — pełna
  gramatyka i semantyka referencji.
- **[language/cbgr](/pl/docs/language/cbgr)** — mechanizm CBGR.
- **[architecture/cbgr-internals](/pl/docs/architecture/cbgr-internals)** —
  układ `ThinRef` / `FatRef`, semantyka licznika generacji.
- **[cookbook/references](/pl/docs/cookbook/references)** — zadaniowe
  receptury dotyczące referencji.
- **[cookbook/arenas](/pl/docs/cookbook/arenas)** — bajtowe areny alokacji liniowej (bump arenas)
  z porcjowym wzrostem przypiętym w pamięci i resetem generacji O(1), jako alternatywa dla
  alokacji pojedynczych węzłów na stercie.
- **[cookbook/shared-ownership](/pl/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
