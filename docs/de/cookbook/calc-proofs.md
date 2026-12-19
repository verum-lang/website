---
title: Einen kleinen Beweis mit `calc` schreiben
description: Gleichungsbeweise, die sich wie Algebra lesen — Schritt für Schritt.
locale: "de"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/de/docs/cookbook/calc-proofs"
---

# `calc`-Beweise {#calc-proofs}

Ein `calc`-Block beweist eine Gleichheit, indem er eine Kette von Schritten zeigt,
die jeweils durch eine Taktik oder ein Lemma begründet sind. Er liest sich wie eine Algebra-Aufgabe.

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

Jedes `==` ist ein Schritt. Das `{ by … }` begründet die Umformung.

### Gemischte Relationen {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

Eine Kette kann `==`, `<=`, `<`, `>=`, `>` mischen (monoton in eine
Richtung). Die Gesamtrelation ist die **lockerste** in der Kette.

### Mit einem benannten Lemma {#with-a-named-lemma}

```verum
lemma reverse_reverse<T>(xs: List<T>): xs.reversed().reversed() == xs {
    proof by induction xs {
        case []            => qed
        case [head, ..tail] => {
            calc {
                [head, ..tail].reversed().reversed()
              == { by unfold reversed }        (tail.reversed().concat([head])).reversed()
              == { by reverse_append_lemma} [head].concat(tail.reversed().reversed())
              == { by ih }                  [head].concat(tail)
              == { by unfold concat }          [head, ..tail]
            };
            qed
        }
    }
}
```

`by ih` verweist auf die Induktionshypothese — verfügbar innerhalb von
`induction`.

### Beweis für die Summe der ersten n Zahlen {#sum-of-first-n-proof}

```verum
lemma sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum(0..=0)
              == { by unfold sum }    0
              == { by arithmetic } 0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum }    sum(0..=k) + (k+1)
              == { by ih }         k*(k+1)/2 + (k+1)
              == { by ring }       (k+1)*(k+2)/2
              == { by arithmetic } (k+1) * ((k+1) + 1) / 2
            }
        }
    }
}
```

### Benannte Taktiken {#named-tactics}

Häufige `by`-Taktiken:

| Taktik | Einsatz |
|---|---|
| `by auto` | SMT + alles andere versuchen |
| `by omega` | lineare Ganzzahlarithmetik |
| `by ring` | Umformung nach Ringaxiomen |
| `by simp [rules]` | Vereinfachung durch Termersetzung |
| `by arithmetic` | Alias für `omega + ring` |
| `by def NAME` | Definition von `NAME` entfalten |
| `by distributivity`, `by commutativity`, `by associativity` | algebraische Gesetze |
| `by ih` | Induktionshypothese (innerhalb von `induction`) |
| `by <lemma_name>` | ein zuvor bewiesenes Lemma referenzieren |

### Warum `calc`? {#why-calc}

Im Vergleich zu einem einzelnen `by auto`:

- **Lesbar**: Jeder Schritt dokumentiert *warum* — hilfreich im Code-Review.
- **Robust**: Schlägt ein Schritt fehl, wissen Sie genau, welcher.
- **Kompositional**: Benannte Lemmata werden zu wiederverwendbaren Bausteinen.
- **Schnell**: SMT löst jeden Schritt separat; kleine Schritte sind
  schneller als ein einziges großes Beweisziel.

### Wenn `calc` nicht ausreicht {#when-calc-isn-t-enough}

- Der Beweis erfordert eine Fallunterscheidung → verwenden Sie `match` auf dem Prüfausdruck im
  Beweisblock.
- Erfordert Induktion → in `by induction x { case ... => calc { ... } }` einbetten.
- Nutzt Funktionsextensionalität → `by ext; calc { ... }`.
- Erfordert Schlussfolgern höherer Ordnung → auf explizite Beweisterme
  zurückgreifen.

### Siehe auch {#see-also}

- **[Verifikation → Beweise](/de/docs/verification/proofs)** — vollständige Taktik-DSL.
- **[Tutorial: Verifizierte Datenstruktur](/de/docs/tutorials/verified-data-structure)**
  — Schleifeninvarianten + SMT-Verifikation in der Praxis.
