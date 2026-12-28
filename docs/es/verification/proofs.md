---
sidebar_position: 5
title: Pruebas
description: "Documentación de Verum: Pruebas."
locale: "es"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/es/docs/verification/proofs"
---

# Pruebas {#proofs}

Cuando el SMT no puede descargar una obligación —porque la teoría es
indecidible, la estructura de cuantificadores es compleja o el invariante
requiere inducción—, se escribe un **término de prueba**.

El DSL de pruebas de Verum está inspirado en las tácticas de Coq y las pruebas
en modo término de Lean, pero integrado directamente en el lenguaje.

## Inicio rápido {#quick-start}

Declara y descarga un `theorem` con `proof by auto` en el mismo archivo que una
función ejecutable `fn main()`:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Teorema, lema, axioma {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — una prueba nombrada utilizada en verificaciones posteriores.
- **`lemma`** — un auxiliar local (igual que `theorem`, con menor visibilidad).
- **`axiom`** — una aserción sin comprobar. Se usa con moderación.
- **`corollary`** — azúcar sintáctico para «se sigue de X».

## Elegir una táctica {#choosing-a-tactic}

| Forma del objetivo | Táctica recomendada | Ejemplo de uso |
|---|---|---|
| Aritmética lineal entera / desigualdades | `omega` | `a <= b => 2 * a <= 2 * b`, límites de arreglos |
| Igualdades de anillos / polinomios | `ring` | `a * (b + c) == a * b + a * c` |
| Simplificación algebraica y definicional | `simp` / `unfold` | Desplegar definiciones auxiliares puras |
| Recursión estructural sobre listas, árboles, naturales | `induction x { ... }` | `reverse_reverse`, preservación de longitud |
| Razonamiento ecuacional paso a paso | `calc { a == { by ... } b }` | Derivaciones algebraicas legibles en múltiples pasos |
| Teorías generales de primer orden / mixtas | `auto` / `smt` | Combinar desigualdades, arreglos y lemas |
| Refutar una rama imposible | `contradiction` | Descargar ramas `match` inalcanzables |

## Tácticas {#tactics}

La producción `tactic_name` de la gramática enumera estos nombres:

### Procedimientos de decisión {#decision-procedures}

| Táctica | Función |
|--------|------|
| `auto`    | intenta SMT + procedimientos de decisión comunes |
| `smt`     | despacha directamente al enrutador de capacidades |
| `simp`    | reescritura por simplificación |
| `ring`    | reescritura mediante axiomas de anillo (para aritmética) |
| `field`   | reescritura mediante axiomas de cuerpo |
| `omega`   | aritmética lineal entera / racional |
| `blast`   | cierre de congruencia agresivo + reescritura |
| `trivial` | descarga por reflexividad / inmediata |

### Estructura de la prueba {#proof-structure}

| Táctica | Función |
|--------|------|
| `assumption`    | cierra el objetivo a partir de una hipótesis en ámbito |
| `contradiction` | deriva falso del conjunto de hipótesis |
| `induction x`   | inducción estructural sobre `x` |
| `cases x`       | análisis de casos sobre `x` |
| `rewrite lemma` / `rewrite < lemma` | reescribe usando un lema (`<` opcional invierte la dirección; `at h` opcional apunta a una hipótesis; `rw` es abreviatura) |
| `unfold name`   | despliega una definición |
| `apply lemma`   | aplica un lema nombrado |
| `exact term`    | cierra con el término dado |
| `intro` / `intros` | introduce hipótesis |

### Específicas de Cubical / HoTT {#cubical-hott-specific}

| Táctica | Función |
|--------|------|
| `cubical`         | enruta al normalizador cúbico |
| `category_simp`   | reescrituras de teoría de categorías |
| `category_law`    | aplica leyes categóricas automáticamente sobre el objetivo (`category_law<C>()`, sin argumento de nombre de ley) |
| `descent_check`   | verifica una propiedad de estilo descenso |

### Combinadores {#combinators}

```
try { T } [else { T' }]      // intenta T, recurre a T' si falla
repeat { T }                 // aplica T hasta punto fijo (repeat(n) acotado está reservado en EBNF)
first { T1; T2; ... }        // intenta alternativas en orden, se detiene en el primer éxito
all_goals { T }              // aplica T a cada objetivo restante
focus { T }                  // aplica T al objetivo enfocado (focus(n) está reservado en EBNF)
```

### Palabras clave de prueba estructurada {#structured-proof-keywords}

```
have   h : T by ...          // introduce una suposición local con prueba
show   goal                  // afirma lo que se está demostrando
suffices T by ...            // reduce a demostrar T
obtain (a, b) from ex        // desestructura un existencial
qed                          // cierra el objetivo actual (terminal)
```

Las tácticas de usuario amplían este conjunto mediante la palabra clave de
declaración `tactic` (véase **Extensibilidad de tácticas** más abajo).

## `calc` — razonamiento ecuacional {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Comprobación automática {#machine-checking}

Cada término de prueba —ya sea escrito a mano, producido por una táctica
o generado a partir de un certificado SMT— llega a **`verum_kernel`**,
el verificador confiable de estilo LCF. El núcleo vuelve a comprobar el término de prueba
frente a su tipo declarado usando una regla de tipado por cada constructor de `CoreTerm`
— Var / Universe / Pi / Lam / App / Sigma / Pair /
Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue /
Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim /
Axiom más los operadores de Diakrisis ε/α + modales + cohesivos (∫ ⊣ ♭ ⊣ ♯).
La taxonomía completa de reglas enumera 38 reglas de núcleo nombradas
(`KernelRule` en `proof_tree.rs::full_list()`); consulte
[núcleo confiable](/es/docs/architecture/trusted-kernel) para ver la
lista completa y los límites exactos de comprobación (`HComp` y `Glue` con
nombre devuelven actualmente `UnsupportedCubical`, y `replay_smt_cert` valida
la envoltura del certificado y el hash de la obligación antes de devolver
`Err(KernelError.UnsupportedSmtCertificate)` — los certificados SMT no se
confían ni se reproducen en el núcleo). La reproducción portable de pruebas
cerradas (`verum-native/1` y la opción `verum-native-funext/1`) se ejecuta
mediante los verificadores duales de sustitución y NbE de `verum_proof`, y los
teoremas de nivel superior exactos (incluidas las hipótesis de leyes
dependientes de rango 2 solo con metaparámetros `fn<i: meta X>() -> E(...)`
instanciadas mediante `law(j)`) se elaboran a través de `verum_source_proof`.

Esta es la razón por la que las tácticas están *fuera* de la base de cómputo confiable de Verum:
una táctica con errores o bien falla al construir un término de prueba o construye uno
mal tipado que el núcleo rechaza; no puede colar un teorema
falso más allá de la puerta.

`@verify(certified)` ejecuta además una validación cruzada mediante una
técnica de verificación ortogonal (a través de `solve_cross_validate` en
`verum_smt::portfolio_executor`) y comprobaciones de formación del núcleo. Los
certificados de prueba nativos cerrados usan el formato `.vproof` /
`verum-native/1` recomprobado mediante `verum check-proof`. Ten en cuenta que
`verum export` admite `typed-ir` y `owl2-fs` y rechaza los formatos de
asistentes de pruebas externos (Lean, Coq, Agda, Dedukti, Metamath) con código
de salida `106` antes de escribir ningún archivo — véase
[Exportación de pruebas](./proof-export.md). Consulte
**[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
para conocer el conjunto completo de reglas y
**[Axiomas del marco](/es/docs/verification/framework-axioms)** para saber cómo
se auditan los resultados postulados a lo largo de un corpus.

## Bytecode portador de pruebas {#proof-carrying-bytecode}

El formato VBC de Verum incrusta opcionalmente certificados de prueba junto con el
bytecode (mediante `verum_smt::proof_carrying_code`). Un consumidor del
módulo puede:

- verificar las pruebas de forma independiente (sin volver a ejecutar el compilador);
- confiar en el certificado y omitir la verificación;
- rechazar el módulo si el certificado no es válido.

Esto permite distribuir bibliotecas verificadas cuyos consumidores pueden
auditar las pruebas sin conexión.

## Construcción de una prueba de abajo hacia arriba {#building-a-proof-bottom-up}

1. Comience con `by auto` y observe hasta dónde llega el SMT.
2. Si falla, examine el contraejemplo.
3. Introduzca lemas (`have h: T by ...`) que descompongan el problema.
4. Aplique inducción donde sea necesario.
5. Alcance `qed`.

Flujo de trabajo típico de un usuario experimentado: el 60 % de las obligaciones se resuelven con `by auto`,
el 30 % con `by induction X; auto` y el 10 % requiere trabajo real.

## Patrones comunes {#common-patterns}

### Inducción estructural sobre listas {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Análisis de casos sobre tipos suma {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Contradicción {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... derivar absurdo a partir de cómo se define len()
        qed
    }
}
```

## Extensibilidad de tácticas {#tactic-extensibility}

Los usuarios pueden definir tácticas personalizadas reutilizables con la palabra
clave de declaración `tactic` (`grammar/verum.ebnf` `tactic_decl`). Ten en cuenta que el
despacho directo de búsqueda de pruebas para tácticas personalizadas nombradas desde `proof by custom_tactic()`
aún no está conectado en `verum verify` (véase
[DSL de tácticas](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Consulte **[DSL de tácticas](./tactic-dsl.md)** para tácticas parametrizadas,
álgebra de combinadores, primitivas de metaprogramación y la biblioteca estándar
de tácticas (`core.proof.tactics`).

## Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification)**
  — cuándo recurrir a las pruebas; el despacho de estrategias en dos capas.
- **[Cubical y HoTT](/es/docs/verification/cubical-hott)** — técnicas de
  prueba para tipos de camino.
- **[Axiomas del marco](/es/docs/verification/framework-axioms)** —
  postulación de resultados externos (Lurie HTT, Connes, Petz, …) con
  citas explícitas, consumidos mediante `apply` dentro de cuerpos de prueba.
- **[Arquitectura → integración con SMT](/es/docs/architecture/smt-integration)**
  — cómo invocan las tácticas al solucionador.
- **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
  — el bucle de comprobación LCF que vuelve a verificar cada término de prueba que
  emiten las tácticas; cada una de las 22 tácticas de la gramática está fuera de la TCB
  porque la comprobación del núcleo es la única puerta.
