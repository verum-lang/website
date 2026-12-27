---
title: Einen kleinen Beweis mit calc schreiben
description: Gleichungsbeweise, die sich wie Algebra lesen — Schritt für Schritt.
locale: "de"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/de/docs/cookbook/calc-proofs"
---

# `calc`-Beweise {#calc-proofs}

Ein `calc`-Block beweist eine Gleichheit oder Ordnungsrelation, indem er eine Kette von
Schritten zeigt, die jeweils durch eine Taktik oder ein Lemma begründet sind. Er liest sich wie eine Algebra-Aufgabe.

## Schnellstart {#quick-start}

Beweisen Sie die binomische Formel Schritt für Schritt in einem `calc`-Theoremblock
und prüfen Sie die Identität an konkreten ganzen Zahlen in `fn main()`:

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

### Die einfachste Kette {#the-simplest-chain}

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

Jedes `==` ist ein Schritt. Der Block `{ by ... }` begründet die Umformung (Sie können auch
die Postfix-Form `== target by justification` schreiben).

### Gemischte Relationen {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Eine Kette kann `==`, `<=`, `<`, `>=`, `>` mischen (monoton in eine
Richtung). Die resultierende Gesamtrelation der Kette ist die **lockerste** verwendete Relation.

### Mit einem benannten Lemma {#with-a-named-lemma}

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

`by IH` (oder `by induction_hypothesis`) verweist innerhalb eines
`induction`-Beweises auf die Induktionshypothese.

### Beweis für die Summe der ersten n Zahlen {#sum-of-first-n-proof}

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

### Benannte Taktiken {#named-tactics}

Häufige `by`-Begründungen in `calc`-Schritten:

| Taktik | Einsatz |
|---|---|
| `by auto` | die vollständige automatische Verifikationsleiter ausführen (triviale, strukturelle und formale Entladung) |
| `by omega` | lineare Ganzzahlarithmetik |
| `by ring` | Umformung nach Ringaxiomen |
| `by field` | Umformung nach Körperaxiomen |
| `by simp [rules]` | Vereinfachung durch Termersetzung mit optionaler Lemma-Liste |
| `by arithmetic` | Entladung von Ganzzahlarithmetik über den automatischen Beweiser |
| `by unfold NAME` | Definition von `NAME` entfalten (oder alleinstehendes `by definition` / `by def` ohne Argument) |
| `by distributivity`, `by commutativity`, `by associativity` | algebraische Gesetze |
| `by precondition`, `by assumption` | einen Schritt aus im Gültigkeitsbereich liegenden Vorbedingungen oder Hypothesen schließen |
| `by IH` | Induktionshypothese (innerhalb von `induction`; Alias: `by induction_hypothesis`) |
| `by <lemma_name>` | ein zuvor bewiesenes Lemma referenzieren (Kurzform für `by apply <lemma_name>`) |

### Warum `calc`? {#why-calc}

Im Vergleich zu einem einzelnen `by auto`:

- **Lesbar**: Jeder Schritt dokumentiert *warum* — hilfreich im Code-Review.
- **Robust**: Schlägt ein Schritt fehl, wissen Sie genau, welcher Schritt fehlgeschlagen ist.
- **Kompositional**: Benannte Lemmata werden zu wiederverwendbaren Bausteinen.
- **Schnell**: Die formale Verifikations-Engine entlädt jeden Schritt separat;
  kleine lokale Schritte verifizieren schneller als ein einziges monolithisches Beweisziel.

### Wenn `calc` nicht ausreicht {#when-calc-isn-t-enough}

- Der Beweis erfordert eine Fallunterscheidung → verwenden Sie `proof by cases x { case ... => ... }`.
- Erfordert Induktion → in `proof by induction x { case ... => calc { ... } }` einbetten.
- Erfordert Zwischenfakten → führen Sie diese vor dem `calc`-Block mit `have h: P by ...;` ein.
- Erfordert Pfadgleichheit oder Schlussfolgern höherer Ordnung → kombinieren Sie `by cubical`,
  strukturierte Beweisschritte oder explizite Beweisterme (`proof = ...`).

### Siehe auch {#see-also}

- **[Verifikation → Beweise](/de/docs/verification/proofs)** — vollständige Taktik-DSL.
- **[Tutorial: Verifizierte Datenstruktur](/de/docs/tutorials/verified-data-structure)**
  — Schleifeninvarianten und formale Verifikation in der Praxis.
