---
sidebar_position: 2
title: Reflexión de refinamientos
description: "Las funciones puras se convierten en definiciones SMT, para que los refinamientos y teoremas puedan hablar en el vocabulario que su programa ya utiliza."
locale: "es"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "7f76ea8b58aa56e3"
slug: "/es/docs/verification/refinement-reflection"
---

# Reflexión de refinamientos {#refinement-reflection}

Los predicados de refinamiento y los objetivos de teoremas pueden invocar sus propias funciones,
pero el solucionador solo sabe qué *significa* una llamada si la función ha sido
**reflejada** en la lógica SMT. La reflexión es el mecanismo por el cual Verum amplía el
vocabulario de refinamiento con los predicados que un programa ya define.

Esta página explica qué se refleja, en qué se convierte una función reflejada
y dónde se sitúa actualmente la frontera.

## El problema {#the-problem}

El lenguaje de refinamiento es decidible a propósito: aritmética, booleanos,
comparaciones. Por eso `self.len() > 0` no requiere heroicidades.

Los invariantes realistas necesitan predicados de dominio. ¿Está completo un testigo? ¿Está
balanceado un árbol? ¿Cumple una configuración sus condiciones de capa?
Estos son suyos; el solucionador no los conoce a menos que se le indiquen.

Importa *cómo* se le indican. Un `p(w)` no reflejado llega al solucionador como una
aplicación opaca sin axioma definitorio: los objetivos que lo mencionan no son
ni verdaderos ni falsos, quedan sin restricciones —lo cual se manifiesta como un
objetivo no demostrado incluso cuando el hecho está disponible literalmente como hipótesis.

## Qué se refleja {#what-gets-reflected}

La reflexión es automática —no hay ningún atributo que escribir. Cada
función del módulo se ofrece al reflector, y una es admitida
cuando es:

- **Pura** — no declara contextos (`using [...]` vuelve inelegible a una función;
  su resultado puede depender del estado inyectado).
- **Lineal (sin bifurcaciones complejas)** — el cuerpo es una única expresión, o un bloque construido con
  enlaces `let` y guardas de retorno temprano que terminan en una expresión final.
  Cualquier otra cosa —un bucle, un `match` con patrones de carga útil, una mutación—
  rechaza toda la reflexión en lugar de reflejar una parte de ella.
- **Parametrizada** — las funciones nularias son constantes, no definiciones que
  merezca la pena desplegar.
- **Expresable** — el cuerpo se traduce al fragmento SMT que figura más abajo.

Una función que falla en cualquiera de estos puntos simplemente no se refleja: permanece como un
símbolo no interpretado. Nunca se emite ningún axioma incorrecto —el
traductor rechaza antes que aproximar.

```verum
// Reflejada: pura, una expresión, parametrizada.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Reflejada: los enlaces `let` se pliegan en la expresión final.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Reflejada: las guardas de retorno temprano se convierten en `if … else` anidados, que es
// como se escribe una comparación lexicográfica.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Reflejada: acceso a campo sobre un testigo registro.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Reflejada: un agregado sobre otras funciones reflejadas.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Qué expresa el traductor {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` cubre:

| Verum | SMT-LIB |
|---|---|
| literales enteros / booleanos / flotantes | `42`, `true`, `3.5` |
| parámetros y variables | símbolos simples |
| `+ - * / %` | `+ - * div mod` |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` sobre variantes nularias | cadena `ite` de derecha a izquierda protegida por `(= k path_K.A)` |
| `match r { K.A(x) => … }` ligando una carga útil | protegida por `(Verum!is!K!A r)`, con `x` ligado a `(Verum!payload!K!A!0 r)` |
| `let x = e; …` | sustituido en lo que sigue |
| `if c { return t; } rest` | `(ite c t rest)` |
| `w.field` | `(Verum!proj!W!field w)` |
| `p.method(args)`, incluidas cadenas | `(Verum!method!P!method p args…)` |

Un constructor que lleva carga útil no es una constante, por lo que su rama no puede
probar igualdad con una. Recibe un **discriminante** —un predicado sobre el
escrutinio— y cada posición de carga útil recibe una **proyección**, junto con
tres hechos: algún constructor se cumple, no se cumplen dos a la vez y el
discriminante de un constructor nulario es exactamente la igualdad con su
constante. Ese último hecho es lo que permite que un `match` que mezcla ambos tipos de rama
concuerde consigo mismo.

Las filas de registros de abajo son las que permiten que un predicado sobre un **testigo
registro** o un **receptor de protocolo** se refleje en absoluto. Ambos descienden a símbolos
de proyección no interpretados sobre el género (sort) del receptor: el solucionador no aprende nada
sobre el *valor* del campo, solo que un mismo receptor siempre proyecta al
mismo valor —que es exactamente lo que un cuerpo de conjunción de campos y una
hipótesis sobre el mismo receptor necesitan para encontrarse.

Cualquier otra cosa —bucles, ramas `match` con guardas, un `if` cuyo bloque hace
algo más que devolver un único valor, un patrón resto `..`— hace que la función
no se refleje en lugar de maltraducirse. Ejecute con `VERUM_LOG=debug` para
ver qué puerta falló una función:

```text
reflection declined `a_guard`: body does not translate: field access
on a value whose named type is unknown to reflection: .None
```

Las filas de `let` y guarda son sustituciones en un cuerpo en el que el solucionador luego
confía, por lo que su ORDEN forma parte del contrato: una guarda se pliega con
los enlaces escritos antes de ella y ninguno de los posteriores, porque un
enlace que sigue a una guarda solo se alcanza cuando la guarda no se
disparó —que es exactamente la rama `else` en la que esa guarda se convierte.

## Géneros (sorts) {#sorts}

Una signatura reflejada debe nombrar los mismos géneros que nombra el lado del objetivo, o
ambos emitirán símbolos en conflicto y el solucionador los tratará como
no relacionados. Por ello, ambos traductores responden desde una única autoridad:

| Tipo Verum | Género (sort) |
|---|---|
| `Int` y la familia de enteros | `Int` |
| familia `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T` | el género de `T` — una referencia transporta los hechos de su referente |
| un tipo registro o tipo variante declarado en el programa | `Verum!<Name>`, no interpretado |
| una CONSTANTE de variante `K.A` | `Verum!K` — el mismo género que portan sus parámetros |
| cualquier otra cosa, incluido un genérico como `List<T>` | `Int` |

Un tipo que el programa declara es opaco **bajo su propio nombre**, nunca un
escalar. Esa distinción es estructuralmente esencial: sustituir un
registro por `Int` convierte una proyección en aritmética sin significado, y un
solucionador puede entonces «demostrar» cosas sobre él.

La última fila es la otra mitad. `List<Authority>` no es un nombre del que el
verificador conozca la forma, y todo genérico colapsaría en el
mismo género opaco si recibiera uno —así que permanece como `Int`, que es lo que el
lado del objetivo asigna a tal valor, y ambos coinciden.

Los tipos que un módulo MONTA cuentan como declarados: las formas provienen de cada
módulo que cargó la comprobación, no solo del archivo que se está verificando.

## En qué se convierte una función reflejada {#what-a-reflected-function-becomes}

Dos líneas por función, más las declaraciones que su cuerpo necesite:

```smt2
; declaraciones de las que depende el cuerpo
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; la función en sí
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Las declaraciones de géneros se emiten antes que las funciones que los usan, y las
declaraciones idénticas procedentes de varias funciones se emiten una sola vez.

## La puerta de clausura {#the-closure-gate}

Un cuerpo que nombra un símbolo que el bloque nunca declara hace que el solucionador
rechace el bloque **completo** —cada reflexión del módulo, no solo
la infractora. Por lo tanto, el registro se cierra bajo su grafo de
llamadas: una entrada cuyo cuerpo referencia algo ni declarado ni
reflejado se descarta, iterando hasta un punto fijo porque descartar una
entrada puede exponer a sus invocadores.

Cada descarte se informa, nunca es silencioso:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Leer esta advertencia como «el agregado no es reflejable» es la conclusión
equivocada: nombra la *hoja* que falló. Haga reflejable la hoja
y el agregado le seguirá.

## Ver qué ocurrió {#seeing-what-happened}

Cuando un objetivo no cierra, el demostrador se explica a sí mismo:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

La traza nombra la táctica, el objetivo al que se enfrentó, cómo se
instanció un lema y —cuando la unificación falla— ambos lados del fallo.
Consulte **[Honestidad de pruebas](/es/docs/verification/proof-honesty)** para ver la
disciplina más amplia a la que esto pertenece.

## Frontera actual {#current-boundary}

La reflexión hoy es **no recursiva**: una función cuyo cuerpo se llama a
sí misma no es admitida, y no existe una codificación recursiva
comprobada por `decreases`. Por lo tanto, los predicados estructurales sobre datos recursivos (balance de árboles,
ordenamiento de una lista cons) se enuncian como métodos de protocolo o
campos de registro y se razonan mediante sus proyecciones, en lugar de
desplegarse.

Los cuerpos con múltiples sentencias, bucles y patrones de variantes con carga útil quedan
igualmente fuera del fragmento. Donde un predicado los necesite, la forma
honesta es mantener la función sin reflejar y enunciar los hechos que
garantiza como `requires` / `ensures` explícitos en el teorema que la
utiliza.

## Relacionado {#related}

- **[Verificación gradual](/es/docs/verification/gradual-verification)** —
  las trece estrategias y dónde se sitúa la capa SMT en la escala.
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — qué solucionador
  recibe una obligación y por qué.
- **[Honestidad de pruebas](/es/docs/verification/proof-honesty)** — qué tiene permitido
  afirmar un veredicto y cómo debe indicar de dónde proviene.
