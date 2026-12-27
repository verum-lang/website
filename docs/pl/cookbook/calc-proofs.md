---
title: "Pisanie małego dowodu za pomocą calc"
description: "Dowody równościowe, które czyta się jak algebrę — krok po kroku."
locale: "pl"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/pl/docs/cookbook/calc-proofs"
---

# Dowody `calc` {#calc-proofs}

Blok `calc` dowodzi równości lub relacji porządku, przedstawiając łańcuch kroków, z których każdy jest uzasadniony taktyką albo lematem. Czyta się go jak zadanie z algebry.

## Szybki start {#quick-start}

Udowodnij rozwinięcie dwumianu krok po kroku w bloku twierdzenia `calc` i sprawdź
tę tożsamość na konkretnych liczbach całkowitych w `fn main()`:

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

### Najprostszy łańcuch {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

Każde `==` to jeden krok. Blok `{ by ... }` uzasadnia przepisanie (można też zapisać postać przyrostkową `== target by justification`).

### Relacje mieszane {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Łańcuch może mieszać `==`, `<=`, `<`, `>=`, `>` (monotonicznie w jednym kierunku). Końcowa relacja ustanowiona przez łańcuch to **najsłabsza** użyta relacja.

### Z nazwanym lematem {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH` (lub `by induction_hypothesis`) odwołuje się do założenia indukcyjnego wewnątrz dowodu przez `induction`.

### Dowód sumy pierwszych n liczb {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### Nazwane taktyki {#named-tactics}

Typowe uzasadnienia `by` w krokach `calc`:

| Taktyka | Zastosowanie |
|---|---|
| `by auto` | uruchamia pełną drabinę automatycznej weryfikacji (trywialne, strukturalne i rozstrzyganie formalne) |
| `by omega` | liniowa arytmetyka liczb całkowitych |
| `by ring` | przepisywanie z aksjomatów pierścienia |
| `by field` | przepisywanie z aksjomatów ciała |
| `by simp [rules]` | przepisywanie upraszczające z opcjonalną listą lematów |
| `by arithmetic` | rozstrzyganie arytmetyki całkowitoliczbowej przez automatyczny dowodzący |
| `by unfold NAME` | rozwinięcie definicji `NAME` (albo gołe `by definition` / `by def` bez argumentu) |
| `by distributivity`, `by commutativity`, `by associativity` | prawa algebraiczne |
| `by precondition`, `by assumption` | zamknięcie kroku na podstawie warunków wstępnych lub założeń w zakresie |
| `by IH` | założenie indukcyjne (wewnątrz `induction`; alias: `by induction_hypothesis`) |
| `by <lemma_name>` | odwołanie do wcześniej udowodnionego lematu (skrót dla `by apply <lemma_name>`) |

### Dlaczego `calc`? {#why-calc}

W porównaniu z pojedynczym `by auto`:

- **Czytelność**: każdy krok dokumentuje *dlaczego* — przydatne podczas przeglądu kodu.
- **Odporność**: jeśli jeden krok zawiedzie, wiesz dokładnie, który krok zawiódł.
- **Kompozycyjność**: nazwane lematy stają się klockami wielokrotnego użytku.
- **Szybkość**: silnik weryfikacji formalnej rozstrzyga każdy krok osobno; małe lokalne kroki weryfikują się szybciej niż jeden monolityczny cel.

### Gdy `calc` nie wystarcza {#when-calc-isn-t-enough}

- Dowód wymaga rozbicia na przypadki → użyj `proof by cases x { case ... => ... }`.
- Wymaga indukcji → opakuj w `proof by induction x { case ... => calc { ... } }`.
- Wymaga faktów pośrednich → wprowadź je przez `have h: P by ...;` przed blokiem `calc`.
- Wymaga równości ścieżek lub rozumowania wyższego rzędu → łącz `by cubical`, strukturalne kroki dowodu albo jawne termy dowodowe (`proof = ...`).

### Zobacz też {#see-also}

- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — pełny DSL taktyk.
- **[Samouczek zweryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)**
  — niezmienniki pętli i weryfikacja formalna w praktyce.
