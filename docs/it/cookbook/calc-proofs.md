---
title: "Scrivere una breve dimostrazione con calc"
description: "Dimostrazioni equazionali che si leggono come algebra — passo dopo passo."
locale: "it"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/it/docs/cookbook/calc-proofs"
---

# Dimostrazioni `calc` {#calc-proofs}

Un blocco `calc` dimostra un'uguaglianza o una relazione d'ordine mostrando
una catena di passaggi, ciascuno giustificato da una tattica o da un lemma.
Si legge come un esercizio di algebra.

## Avvio rapido {#quick-start}

Dimostra passo dopo passo lo sviluppo del binomio in un blocco di teorema `calc`
e verifica l'identità su interi concreti in `fn main()`:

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

### La catena più semplice {#the-simplest-chain}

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

Ogni `==` è un passaggio. Il blocco `{ by ... }` giustifica la riscrittura
(puoi anche scrivere la forma postfissa `== target by justification`).

### Relazioni miste {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Una catena può mescolare `==`, `<=`, `<`, `>=`, `>` (monotona in un'unica
direzione). La relazione finale stabilita dalla catena è la relazione
**più debole** tra quelle utilizzate.

### Con un lemma con nome {#with-a-named-lemma}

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

`by IH` (o `by induction_hypothesis`) fa riferimento all'ipotesi induttiva
all'interno di una dimostrazione per `induction`.

### Dimostrazione della somma dei primi n interi {#sum-of-first-n-proof}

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

### Tattiche con nome {#named-tactics}

Giustificazioni `by` comuni nei passaggi di `calc`:

| Tattica | Uso |
|---|---|
| `by auto` | esegue l'intera scala di verifica automatica (chiusura banale, strutturale e formale) |
| `by omega` | aritmetica intera lineare |
| `by ring` | riscrittura tramite assiomi di anello |
| `by field` | riscrittura tramite assiomi di campo |
| `by simp [rules]` | riscrittura di semplificazione con elenco opzionale di lemmi |
| `by arithmetic` | chiusura di aritmetica intera tramite il dimostratore automatico |
| `by unfold NAME` | espande la definizione di `NAME` (oppure `by definition` / `by def` senza argomento) |
| `by distributivity`, `by commutativity`, `by associativity` | leggi algebriche |
| `by precondition`, `by assumption` | chiude un passaggio dalle precondizioni o ipotesi nello scope |
| `by IH` | ipotesi induttiva (dentro `induction`; alias: `by induction_hypothesis`) |
| `by <lemma_name>` | richiama un lemma dimostrato in precedenza (abbreviazione per `by apply <lemma_name>`) |

### Perché `calc`? {#why-calc}

Rispetto a un singolo `by auto`:

- **Leggibile**: ogni passaggio documenta il *perché* — utile nella code review.
- **Robusto**: se un passaggio fallisce, sai esattamente quale passaggio ha fallito.
- **Componibile**: i lemmi con nome diventano mattoni riutilizzabili.
- **Veloce**: il motore di verifica formale chiude ciascun passaggio
  separatamente; piccoli passaggi locali si verificano più velocemente di un
  unico goal monolitico.

### Quando `calc` non basta {#when-calc-isn-t-enough}

- La dimostrazione richiede analisi per casi → usa `proof by cases x { case ... => ... }`.
- Richiede induzione → racchiudi in `proof by induction x { case ... => calc { ... } }`.
- Richiede fatti intermedi → introducili con `have h: P by ...;` prima del
  blocco `calc`.
- Richiede uguaglianza di cammini o ragionamento di ordine superiore →
  combina `by cubical`, passaggi di prova strutturati o termini di prova
  espliciti (`proof = ...`).

### Vedi anche {#see-also}

- **[Verifica → dimostrazioni](/it/docs/verification/proofs)** — DSL
  completo delle tattiche.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — invarianti di ciclo e verifica formale nella pratica.
