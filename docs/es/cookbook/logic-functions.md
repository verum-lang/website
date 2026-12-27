---
title: "Predicados aptos para reflexión"
description: "Cómo escribir funciones puras que el solucionador pueda desplegar, y qué hacer cuando un predicado queda fuera del fragmento."
locale: "es"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/es/docs/cookbook/logic-functions"
---

# Predicados aptos para reflexión {#reflection-friendly-predicates}

Los tipos de refinamiento y los objetivos de teoremas resultan más útiles
cuando pueden invocar los predicados que tu programa ya define. Esto
funciona cuando el predicado se **refleja** — es decir, se convierte en
una definición SMT que el solucionador despliega. La reflexión es
automática: no hay ningún atributo que escribir. Lo que tú controlas es
si una función *califica*.

El mecanismo, el fragmento exacto traducido y el SMT-LIB emitido están
documentados en
**[Verificación → Reflexión de refinamientos](/es/docs/verification/refinement-reflection)**.
Esta página trata sobre cómo escribir código que caiga del lado correcto
de esa frontera.

## Inicio rápido {#quick-start}

Define predicados puros y sin contextos que califiquen para la reflexión de refinamientos SMT
y evalúalos directamente en tiempo de ejecución:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## La forma que califica {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Cuatro requisitos, todos comprobados mecánicamente:

- **Sin contextos** — sin contextos `using [...]`. Una función cuyo
  resultado pueda depender de estado inyectado no tiene un significado
  fijo que axiomatizar.
- **Parametrizada y con cuerpo** — una función sin parámetros es una
  constante más que una definición desplegable, y una declaración sin
  cuerpo no tiene nada que desplegar.
- **Plegable a una sola expresión** — el cuerpo es una única expresión, o
  un bloque terminado en una expresión final cuyas sentencias consisten en
  enlaces `let` lineales, reasignaciones simples `=` a variables locales,
  guardias de retorno temprano (`if c { return e; }`) y bucles `while` con
  número constante de iteraciones (desenrollados dentro de los límites
  acotados de sentencias y nodos del plegado).
- **Dentro del fragmento** — aritmética, operaciones bit a bit de 64 bits
  sobre enteros (`&`, `|`, `^`), comparaciones, conectivos booleanos,
  `if`/`else`, llamadas a otras funciones reflejadas, `match` sin guardias
  sobre variantes sin parámetros y con carga útil, conversiones de
  ampliación, acceso a campos de registros, acceso posicional a tuplas o
  newtypes (`a.0`), indexación (`xs[i]`) y llamadas a métodos de protocolo
  o de implementación.

Una función declarada `pure` (y que no sea `async`, generador, `extern` ni
`throws`) con parámetros y un cuerpo fuera de este fragmento no se
rechaza: recibe una **declaración opaca** `(declare-fun f …)` sin axioma
de definición, de modo que la congruencia (`f(x) == f(x)`) sigue siendo
válida y los objetivos que la nombran permanecen bien formados, aunque su
cuerpo no se despliegue. Las funciones no `pure`, sin parámetros, sin
cuerpo o con contextos se descartan por completo. Ese silencio es lo que
conviene vigilar.

Los enlaces `let` lineales y las guardias de retorno temprano se pliegan
automáticamente en la expresión final:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Predicados sobre registros {#predicates-over-records}

El acceso a campos se refleja, por lo que el predicado de un registro
testigo es una función normal:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Ambas se reflejan: la primera mediante una proyección de campo; la
segunda mediante esa proyección más una llamada a la primera.

## Predicados sobre receptores de protocolo {#predicates-over-protocol-receivers}

Las llamadas a métodos también se reflejan, incluidas las cadenas — el
tipo receptor de una llamada externa es el tipo de retorno de la interna:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Composición {#composing}

Compón con libertad; cada función reflejada es una definición
independiente y una función compuesta no es más que una llamada desde el
punto de vista del solucionador.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Mantén las hojas pequeñas. Una hoja que quede fuera del fragmento
arrastra consigo a quienes la llaman — véase más abajo.

## Cuando falla una hoja, se reporta el agregado {#when-a-leaf-fails-the-aggregate-is-reported}

El registro de reflexión se cierra bajo su grafo de llamadas: si una hoja
no es reflejable, toda función que la invoque también se descarta,
porque un bloque que mencione un símbolo no declarado hace que el
solucionador rechace todo el bloque. La advertencia nombra la **hoja**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Interprétalo como un puntero hacia `helper`, no como un veredicto sobre
`chain_predicate`. Haz que la hoja califique y el agregado la seguirá.

## Recursión {#recursion}

Los predicados recursivos **no** se reflejan actualmente: no hay una
codificación recursiva verificada con `decreases`, por lo que una
función que se llama a sí misma permanece sin interpretar. Por ello,
las propiedades estructurales sobre datos recursivos (ordenación de una
lista cons, equilibrio de un árbol) se expresan como métodos de protocolo
o campos de registro y se razonan mediante sus proyecciones.

Cuando lo que necesitas es la formulación recursiva, mantén la función
sin reflejar y declara lo que garantiza mediante cláusulas `requires` /
`ensures` explícitas en el teorema que la consume. Eso es honesto: la
obligación pasa a un lugar visible para el lector, en lugar de depender de
un despliegue que nunca ocurre.

## Cuando un objetivo no se cierra {#when-a-goal-will-not-close}

Pregunta al demostrador qué hizo:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

La traza nombra cada táctica, el objetivo al que se enfrentó, cómo se
instanció un lema y ambos lados de una unificación fallida. Dos fallos
parecen iguales desde fuera y son opuestos por dentro: un predicado que
nunca se reflejó (objetivo sin restricciones) y una premisa que
genuinamente no figura entre las hipótesis. Ejecuta con `VERUM_LOG=debug`
para ver qué puerta de reflexión descartó una función o la declaró opaca.

## Problemas frecuentes {#pitfalls}

- **La función en tiempo de ejecución y la definición son lo mismo.**
  Como la reflexión es automática y lee el cuerpo que escribiste, no
  pueden divergir — pero esto también significa que editar una `pure fn`
  edita un axioma. Trata esos cambios como modificaciones que afectan a
  las pruebas.
- **Predicados de orden superior.** Una función reflejada no puede
  recibir una función como argumento; especialízala.
- **Cuantificadores existenciales no acotados en posición negativa.**
  `!exists x: Int. P(x)` pide al solucionador demostrar la ausencia en
  todos los enteros; acota la búsqueda o aporta una prueba.
- **Aritmética no lineal bajo cuantificadores.** Escala la estrategia —
  véase **[verificación gradual](/es/docs/verification/gradual-verification)**
  para conocer la escala y el coste de cada peldaño.

## Véase también {#see-also}

- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — el fragmento, los géneros, el SMT-LIB emitido y la puerta de cierre.
- **[Honestidad de las pruebas](/es/docs/verification/proof-honesty)** —
  qué puede afirmar un veredicto y cómo debe indicar de dónde procede.
- **[proof](/es/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  los tipos de datos internos.
