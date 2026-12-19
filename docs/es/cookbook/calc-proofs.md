---
title: "Cómo escribir una prueba breve con `calc`"
description: Demostraciones ecuacionales que se leen como álgebra, paso a paso.
locale: "es"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/es/docs/cookbook/calc-proofs"
---

# Demostraciones `calc` {#calc-proofs}

Un bloque `calc` demuestra una igualdad mostrando una cadena de pasos, cada uno
justificado por una táctica o un lema. Se lee como ejercicios de álgebra.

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

Cada `==` es un paso. `{ by … }` justifica la reescritura.

### Relaciones mixtas {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

Una cadena puede mezclar `==`, `<=`, `<`, `>=`, `>` (monótona en una
dirección). La relación final es la **más laxa** de la cadena.

### Con un lema con nombre {#with-a-named-lemma}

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

`by ih` hace referencia a la hipótesis inductiva, disponible cuando se está dentro de
`induction`.

### Demostración de la suma de los primeros n {#sum-of-first-n-proof}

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

### Tácticas con nombre {#named-tactics}

Tácticas `by` comunes:

| Táctica | Uso |
|---|---|
| `by auto` | prueba SMT + todo lo demás |
| `by omega` | aritmética entera lineal |
| `by ring` | reescritura por axiomas de anillo |
| `by simp [rules]` | reescritura por simplificación |
| `by arithmetic` | alias de `omega + ring` |
| `by def NAME` | despliega la definición de `NAME` |
| `by distributivity`, `by commutativity`, `by associativity` | leyes algebraicas |
| `by ih` | hipótesis inductiva (dentro de `induction`) |
| `by <lemma_name>` | referencia a un lema demostrado previamente |

### ¿Por qué `calc`? {#why-calc}

Frente a un único `by auto`:

- **Legible**: cada paso documenta el *porqué*, útil en la revisión de código.
- **Robusto**: si un paso falla, sabes exactamente cuál.
- **Composicional**: los lemas con nombre se convierten en bloques de construcción reutilizables.
- **Rápido**: SMT resuelve cada paso por separado; pasos pequeños son
  más rápidos que una gran meta única.

### Cuando `calc` no basta {#when-calc-isn-t-enough}

- La demostración requiere división por casos → usa `match` sobre el escrutado dentro
  del bloque de prueba.
- Requiere inducción → envuelve en `by induction x { case ... => calc { ... } }`.
- Usa extensionalidad de funciones → `by ext; calc { ... }`.
- Requiere razonamiento de orden superior → recurre a términos de prueba
  explícitos.

### Véase también {#see-also}

- **[Verificación → demostraciones](/es/docs/verification/proofs)** — DSL completo de
  tácticas.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — invariantes de bucle + verificación SMT en la práctica.
