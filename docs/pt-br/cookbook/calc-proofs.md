---
title: "Escrevendo uma pequena prova com calc"
description: "Provas equacionais que se leem como álgebra — passo a passo."
locale: "pt-br"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/pt-br/docs/cookbook/calc-proofs"
---

# Provas com `calc` {#calc-proofs}

Um bloco `calc` prova uma relação de igualdade ou ordem mostrando uma cadeia de
passos, cada um justificado por uma tática ou lema. Lê-se como tarefa de álgebra.

## Início rápido {#quick-start}

Prove a expansão binomial passo a passo em um bloco de teorema `calc` e
verifique a identidade com inteiros concretos em `fn main()`:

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

### A cadeia mais simples {#the-simplest-chain}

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

Cada `==` é um passo. O bloco `{ by ... }` justifica a reescrita (você também
pode escrever a forma pós-fixa `== target by justification`).

### Relações mistas {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Uma cadeia pode misturar `==`, `<=`, `<`, `>=`, `>` (monotônica em uma direção).
A relação final estabelecida pela cadeia é a relação **mais fraca** utilizada.

### Com um lema nomeado {#with-a-named-lemma}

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

`by IH` (ou `by induction_hypothesis`) referencia a hipótese indutiva
dentro de uma prova por `induction`.

### Prova da soma dos primeiros n {#sum-of-first-n-proof}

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

### Táticas nomeadas {#named-tactics}

Justificativas `by` comuns em passos `calc`:

| Tática | Uso |
|---|---|
| `by auto` | executa toda a escada de verificação automatizada (despacho trivial, estrutural e formal) |
| `by omega` | aritmética inteira linear |
| `by ring` | reescrita por axiomas de anel |
| `by field` | reescrita por axiomas de corpo |
| `by simp [rules]` | reescrita por simplificação com lista opcional de lemas |
| `by arithmetic` | despacho de aritmética inteira pelo provador automatizado |
| `by unfold NAME` | expande a definição de `NAME` (ou `by definition` / `by def` simples sem argumento) |
| `by distributivity`, `by commutativity`, `by associativity` | leis algébricas |
| `by precondition`, `by assumption` | fecha um passo a partir de pré-condições ou hipóteses no escopo |
| `by IH` | hipótese indutiva (dentro de `induction`; apelido: `by induction_hypothesis`) |
| `by <lemma_name>` | referencia um lema provado anteriormente (atalho para `by apply <lemma_name>`) |

### Por que `calc`? {#why-calc}

Comparado a um único `by auto`:

- **Legível**: cada passo documenta *o porquê* — útil em revisão de código.
- **Robusto**: se um passo falhar, você sabe exatamente qual passo falhou.
- **Composicional**: lemas nomeados tornam-se blocos de construção reutilizáveis.
- **Rápido**: o motor de verificação formal despacha cada passo separadamente;
  pequenos passos locais verificam mais rápido do que um único objetivo monolítico.

### Quando `calc` não basta {#when-calc-isn-t-enough}

- A prova requer análise de casos → use `proof by cases x { case ... => ... }`.
- Requer indução → envolva em `proof by induction x { case ... => calc { ... } }`.
- Requer fatos intermediários → introduza-os com `have h: P by ...;` antes
  do bloco `calc`.
- Requer igualdade de caminhos ou raciocínio de ordem superior → combine `by cubical`,
  passos de prova estruturados ou termos de prova explícitos (`proof = ...`).

### Veja também {#see-also}

- **[Verificação → provas](/pt-br/docs/verification/proofs)** — DSL completa de
  táticas.
- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)**
  — invariantes de laço e verificação formal na prática.
