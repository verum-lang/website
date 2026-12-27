---
title: "Shared<T> i przerywanie cykli za pomocą Weak<T>"
description: "Sterta z wieloma właścicielami, zliczanie referencji, przerywanie cykli bez wycieków."
locale: "pl"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/pl/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` zapewnia wyłączną własność; `Shared<T>` umożliwia wielu
właścicieli poprzez atomowe zliczanie referencji. `Weak<T>` przerywa cykle.

## Szybki start {#quick-start}

Zmodyfikuj w miejscu wyłączny uchwyt `Shared<Int>` przez `get_mut()`,
a następnie sklonuj go, aby współdzielić własność tylko do odczytu między
uchwytami i odczytać `strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Kiedy sięgnąć po `Shared` {#when-to-reach-for-shared}

- Wiele zadań potrzebuje tych samych danych.
- Chcesz, aby dane zostały automatycznie zwolnione, gdy nikt się do nich nie odnosi.
- Nie możesz (lub nie chcesz) narzucić pojedynczego właściciela.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // zwiększa licznik silnych referencji do 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Wszystkie klony wskazują na ten sam ładunek danych. Ostatni silny właściciel
zwalnia ładunek. Słabe uchwyty mogą go przeżyć i utrzymywać alokację używaną
na potrzeby liczników referencji.

### Wyłączny dostęp przez `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Użyj `borrow()` (lub `get()`) do współdzielonego odczytu. Zapis przez
`get_mut()` wymaga mutowalnego uchwytu, dokładnie jednego silnego właściciela
oraz zera słabych uchwytów. `is_unique()` sprawdza jedynie licznik silnych
referencji.

Wewnętrznie w `core/base/memory.vr` metoda `get_mut()` pozyskuje atomowy stan
blokady na słowie licznika słabych referencji (`WEAK_COUNT_LOCKED`) za pomocą
compare-and-swap, sprawdzając jednocześnie `strong_count == 1`, co serializuje
ją względem współbieżnych wywołań `downgrade()`. Do mutacji typu
clone-on-write, gdy `T: Clone`, użyj `make_unique()`; aby przenieść `T` na
zewnątrz, gdy jesteś ostatnim silnym właścicielem, użyj `try_unwrap()`. Dla
wartości aktualizowanej współbieżnie przez wiele zadań współdziel raczej
licznik atomowy lub zsynchronizowany kontener.

### Cykle powodują wycieki bez `Weak` {#cycles-leak-without-weak}

Dzieci wskazujące na rodziców przez `Shared` tworzą cykl referencji, którego
ARC nie potrafi przerwać:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Rodzic jest właścicielem dziecka; dziecko jest właścicielem rodzica.
// Żaden licznik referencji nie spada do 0. Wyciek pamięci.
```

### Przerywanie cykli przez `Weak` {#break-with-weak}

Ten szkic deklaracji pokazuje krawędzie własności do dzieci oraz słabe
dowiązania do rodzica:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // bez własności
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Aktualizacja współdzielonego węzła wymaga jawnego API mutacji. Powyższa
topologia własności nie czyni mutacji przez sklonowany uchwyt poprawną;
`clone().get_mut().unwrap()` nie może uzyskać wyłącznego dostępu, dopóki
oryginalny silny uchwyt pozostaje żywy.

- `s.downgrade() -> Weak<T>` — tworzy uchwyt bez prawa własności.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — zwraca `Some`, jeśli cel nadal
  żyje; `None`, jeśli ostatni `Shared` został zwolniony.
- `Weak` nie utrzymuje alokacji przy życiu; cykle zawierające wyłącznie
  `Shared` + `Weak` zwalniają się poprawnie.

### Typowe przypadki {#typical-cases}

| Relacja | Wzorzec |
|---|---|
| Drzewo (rodzice są właścicielami dzieci) | rodzice `Shared`, dzieci wskaźnik zwrotny `Weak` |
| Obserwator | obserwowany przechowuje `List<Weak<Observer>>`; obserwatorzy przechowują `Shared<Subject>` (lub nic) |
| Pamięć podręczna ze słabymi referencjami do załadowanych wartości | `Map<Key, Weak<Value>>` |
| Graf ze współdzielonymi węzłami | `Shared<Mutex<GraphData>>` — centralne dane, całkowite unikanie cykli |

### Inspekcja liczników {#count-inspection}

```verum
let strong = s.strong_count();      // bieżąca liczba klonów Shared
let weak = s.weak_count();          // bieżąca liczba klonów Weak
```

### Bezpieczeństwo wątkowe {#thread-safety}

- `Shared<T>` jest `Send` i `Sync`, gdy `T: Send + Sync`.
- Klonowanie i zwalnianie są atomowe.
- **Wewnętrzna mutacja nadal wymaga synchronizacji** — opakuj w `Mutex<T>` /
  `RwLock<T>` lub użyj typów atomowych (`AtomicInt`, `AtomicU64`, `AtomicBool`,
  `AtomicPtr<T>`) przy zapisach z wielu zadań.

### Pułapka — przypadkowe utworzenie cyklu {#pitfall-accidentally-constructing-a-cycle}

Zawsze analizuj *oba kierunki*: jeśli `Shared<Parent>` przechowuje
`List<Shared<Child>>`, a `Shared<Child>` przechowuje `Shared<Parent>`, masz
cykl. Jedna z tych dwóch strzałek **musi** być typu `Weak`.

### Dlaczego nie ma osobnego jednowątkowego `Rc<T>`? {#why-no-separate-single-threaded-rc}

Verum udostępnia jeden uchwyt ze zliczaniem referencji, `Shared<T>`, z
licznikami atomowymi. Koszt to jedna operacja atomic-fetch-add przy `.clone()`
oraz jedna atomic-fetch-sub przy zwolnieniu — zazwyczaj 1–2 ns na nowoczesnych
procesorach, a niekonkurujące operacje atomowe na tej samej linii pamięci
podręcznej są niemal darmowe względem otaczającego ruchu pamięci.

W rzadkim przypadku, gdy koszt operacji atomowej ma znaczenie w ciasnej pętli
jednowątkowej, preferuj alternatywy inline — przekazuj referencje `&T`,
utrzymuj własność pod nadrzędnym `Heap<T>` albo użyj `Cow.Borrowed`. Model
kosztów jest wtedy jawny na granicy typu, zamiast być ukryty za równoległym
typem ze zliczaniem referencji.

### Zobacz także {#see-also}

- **[base → memory](/pl/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/pl/docs/stdlib/mem#shared-atomically-ref-counted)** —
  szczegóły implementacji.
- **[Stan współdzielony](/pl/docs/cookbook/shared-state)** — wzorce mutacji
  wielozadaniowych.
