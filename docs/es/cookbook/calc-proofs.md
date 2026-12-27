---
title: "Cómo escribir una prueba breve con calc"
description: Demostraciones ecuacionales que se leen como álgebra, paso a paso.
locale: "es"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/es/docs/cookbook/calc-proofs"
---

# Demostraciones `calc` {#calc-proofs}

Un bloque `calc` demuestra una igualdad o una relación de orden mostrando una
cadena de pasos, cada uno justificado por una táctica o un lema. Se lee como
ejercicios de álgebra.

## Inicio rápido {#quick-start}

Demuestra el desarrollo del binomio paso a paso en un bloque de teorema `calc` y comprueba
la identidad sobre enteros concretos en `fn main()`:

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

### La cadena más simple {#the-simplest-chain}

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

Cada `==` es un paso. El bloque `{ by ... }` justifica la reescritura (también
puedes escribir la forma postfija `== target by justification`).

### Relaciones mixtas {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Una cadena puede mezclar `==`, `<=`, `<`, `>=`, `>` (monótona en una
dirección). La relación final establecida por la cadena es la **más laxa**
utilizada.

### Con un lema con nombre {#with-a-named-lemma}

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

`by IH` (o `by induction_hypothesis`) hace referencia a la hipótesis inductiva
dentro de una demostración por `induction`.

### Demostración de la suma de los primeros n {#sum-of-first-n-proof}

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

### Tácticas con nombre {#named-tactics}

Justificaciones `by` comunes en los pasos de `calc`:

| Táctica | Uso |
|---|---|
| `by auto` | ejecuta toda la escalera de verificación automatizada (descarga trivial, estructural y formal) |
| `by omega` | aritmética entera lineal |
| `by ring` | reescritura por axiomas de anillo |
| `by field` | reescritura por axiomas de cuerpo |
| `by simp [rules]` | reescritura por simplificación con lista opcional de lemas |
| `by arithmetic` | descarga de aritmética entera mediante el demostrador automatizado |
| `by unfold NAME` | despliega la definición de `NAME` (o simplemente `by definition` / `by def` sin argumento) |
| `by distributivity`, `by commutativity`, `by associativity` | leyes algebraicas |
| `by precondition`, `by assumption` | cierra un paso a partir de precondiciones o hipótesis en alcance |
| `by IH` | hipótesis inductiva (dentro de `induction`; alias: `by induction_hypothesis`) |
| `by <lemma_name>` | referencia a un lema demostrado previamente (abreviatura de `by apply <lemma_name>`) |

### ¿Por qué `calc`? {#why-calc}

Frente a un único `by auto`:

- **Legible**: cada paso documenta el *porqué* — útil en la revisión de código.
- **Robusto**: si un paso falla, sabes exactamente qué paso falló.
- **Composicional**: los lemas con nombre se convierten en bloques de construcción reutilizables.
- **Rápido**: el motor de verificación formal descarga cada paso por separado;
  los pasos locales pequeños se verifican más rápido que un único objetivo monolítico.

### Cuando `calc` no basta {#when-calc-isn-t-enough}

- La demostración requiere división por casos → usa `proof by cases x { case ... => ... }`.
- Requiere inducción → envuelve en `proof by induction x { case ... => calc { ... } }`.
- Requiere hechos intermedios → introdúcelos con `have h: P by ...;` antes
  del bloque `calc`.
- Requiere igualdad de caminos o razonamiento de orden superior → combina `by cubical`,
  pasos de demostración estructurados o términos de prueba explícitos (`proof = ...`).

### Véase también {#see-also}

- **[Verificación → demostraciones](/es/docs/verification/proofs)** — DSL completo de
  tácticas.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — invariantes de bucle y verificación formal en la práctica.
