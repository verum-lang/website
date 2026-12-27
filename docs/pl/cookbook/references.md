---
title: "Kiedy używać &checked T, &T i &unsafe T"
description: "Trzy poziomy referencji, jedna decyzja."
locale: "pl"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/pl/docs/cookbook/references"
---

# Poziomy referencji — schemat decyzyjny {#reference-tiers-a-decision-flowchart}

**Po kolei zadaj sobie następujące pytania:**

### 1. Czy zależy mi na 1,2–1,7 ns przy dereferencji? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Nie** → użyj `&T`. Domyślny wybór dla ponad 90% kodu.
- **Tak** → przejdź dalej.

### 2. Czy kompilator potrafi udowodnić, że referencja nigdy nie przeżyje swojego celu? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Tak, automatycznie** — analiza ucieczki (escape analysis) promuje `&T`
  do `&checked T`. Koszt: 0 ns. Nie musisz robić nic.
- **Tak, ale chcę mieć na to gwarancję** — poproś o `&checked T` jawnie.
  Jeśli analiza ucieczki nie potrafi udowodnić braku ucieczki, kompilator
  odmawia promocji zamiast po cichu wracać do sprawdzenia w czasie wykonania.
- **Nie, i jestem gotów udowodnić to samodzielnie** → `&unsafe T`.

### 3. W przeciwnym razie {#3-otherwise}

`&T`. Przy koszcie **1,2–1,7 ns** (znacznie poniżej celu 15 ns) sprawdzenie
jest praktycznie niezauważalne w niemal całym kodzie.

## Szybki start {#quick-start}

Używaj domyślnych referencji `&T` w zwykłych interfejsach API oraz jawnych
`&checked T` tam, gdzie chcesz uzyskać weryfikację ucieczki w czasie
kompilacji bez narzutu:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Porównanie trzech poziomów {#three-tier-comparison}

| Poziom | Składnia | Koszt dereferencji | Autorytet bezpieczeństwa | Typowe wyzwalacze / zastosowania |
|---|---|---|---|---|
| **Poziom 0** | `&T` / `&mut T` | ~1,2–1,7 ns (cel &lt; 15 ns) | Sprawdzanie generacji + epoki CBGR w czasie wykonania | Domyślny dla ponad 90% kodu; referencje przechowywane w kolekcjach, zwracane lub przekraczające nieprzezroczyste granice |
| **Poziom 1** | `&checked T` / `&checked mut T` | 0 ns | Analiza ucieczki w czasie kompilacji | Gorące pętle wewnętrzne i jądra numeryczne, gdzie chcesz błędu kompilacji przy przypadkowej ucieczce wypożyczenia |
| **Poziom 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Dowód `// SAFETY:` udokumentowany przez wywołującego | Granice FFI, własne alokatory w `core.mem` oraz zweryfikowane struktury danych bez blokad |

---

## Przypadek domyślny {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // dereferencja sprawdzana przez CBGR
}
```

W 95% przypadków właśnie tego potrzebujesz. Analiza ucieczki zazwyczaj
eliminuje to sprawdzenie podczas kompilacji AOT.

---

## Jawne `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Używaj `&checked T`, gdy:

- Funkcja znajduje się na ścieżce krytycznej wydajnościowo (co potwierdza profilowanie).
- Chcesz, aby kompilator odrzucał kod wymagający sprawdzeń w czasie wykonania.
- Wywołujący naturalnie utrzymuje referencję przez czas trwania wywołania
  (lokalnie na stosie, bez przechowywania w strukturach po drodze).

Gdy analiza ucieczki nie potrafi ustalić, że referencja `&checked T`
pozostaje w obrębie czasu życia swojego celu — na przykład gdy jest
zapisywana w mutowalnym polu, ucieka poza zakres lub przekracza
nieprzezroczystą granicę — kompilator odmawia promocji. Zachowaj w takich
miejscach `&T`, zmodyfikuj kod tak, aby uniknąć ucieczki wypożyczenia,
albo użyj `&unsafe T` z jawnym uzasadnieniem bezpieczeństwa. Zobacz
[narzędzia → LSP](/pl/docs/tooling/lsp#diagnostics), aby dowiedzieć się,
jak prezentowana jest diagnostyka kompilatora.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: wywołujący gwarantują, że dst.len() >= src.len(), a
    // obszary nie nakładają się na siebie.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Używaj `&unsafe T`, gdy:

- Piszesz warstwy FFI — wskaźniki pochodzą z kodu C.
- Implementujesz prymitywy w `core.mem`.
- Potrzebujesz zerowego narzutu ORAZ kompilator nie potrafi udowodnić
  bezpieczeństwa ORAZ potrafisz sformułować w komentarzu, dlaczego jest to
  bezpieczne.

Każde użycie `&unsafe T` musi być uzasadnione. Konwencja:

```verum
// SAFETY: <niezmiennik, na którym polegasz, oraz sposób jego zapewnienia>.
let out: &unsafe T = ...;
```

---

## Inspekcja promocji {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Poziom 0** = `&T` ze sprawdzeniem CBGR w czasie wykonania.
- **Poziom 1** = `&checked T` (jawne lub automatycznie wypromowane).
- **Poziom 2** = `&unsafe T`.

Niski współczynnik promocji w gorącej funkcji oznacza, że kompilator musiał
zachować sprawdzenie. Zbadaj przyczynę — typowe powody zgłaszane przez
`--escape` obejmują:

- Referencja ucieka poza zakres lub jest zapisywana w polu mutowalnym.
- Przekracza granicę `async/await` lub obsługi wyjątków.
- Jest przekazywana do funkcji zewnętrznej lub przez nieprzezroczystą
  granicę (domknięcia, obiekty protokołów).
- Alokacja nie dominuje wszystkich użyć lub pewność spada poniżej progu
  promocji.

---

## Idiomy {#idioms}

### Krótkotrwałe wypożyczenie w pętli {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item ma typ &Item, zostaje wypromowane
    process(item);
}
```

Niemal zawsze sprowadza się do bezkosztowego `&checked`.

### Przechowywana referencja → zamiast niej posiadaj wartość {#stored-reference-own-it-instead}

```verum
// Parsuje się, ale `'a` jest pomijane — niczego nie obiecuje
type Cache<'a> is { data: &'a Map<Key, Value> };

// Wyraź to, co masz na myśli: rekord posiada uchwyt ze zliczaniem referencji
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` przechowuje uchwyt na stercie ze zliczaniem referencji; `&T`
niesie 16-bajtowy `ThinRef` (wskaźnik + generacja + epoka/uprawnienia) lub
32-bajtowy `FatRef`. W przypadku długowiecznych rekordów posiadanie
`Shared<T>` przejrzyście wyraża granicę własności i pozwala uniknąć
utrzymywania referencji na Poziomie 0.

### Wywołania łańcuchowe {#chained-methods}

```verum
user.address.city.name       // każde `.` to dereferencja 1,2–1,7 ns, chyba że zostanie wypromowana
```

Optymalizator zazwyczaj scala sąsiednie sprawdzenia CBGR w jedną walidację
na początku łańcucha.

---

## Zobacz także {#see-also}

- **[Język → CBGR](/pl/docs/language/cbgr)** — jak działa sprawdzenie.
- **[Architektura → Wnętrze CBGR](/pl/docs/architecture/cbgr-internals)**
  — struktury danych, analiza ucieczki (escape analysis), algorytm promocji.
- **[Wydajność](/pl/docs/guides/performance)** — kiedy nawet 1,2–1,7 ns ma znaczenie.
