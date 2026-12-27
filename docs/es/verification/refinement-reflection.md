---
sidebar_position: 2
title: Reflexión de refinamientos
description: "Las funciones puras se convierten en definiciones SMT, para que los refinamientos y teoremas puedan hablar en el vocabulario que su programa ya utiliza."
locale: "es"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/es/docs/verification/refinement-reflection"
---

# Reflexión de refinamientos {#refinement-reflection}

Los predicados de refinamiento y los objetivos de teoremas pueden invocar sus propias funciones,
pero el motor de verificación solo sabe qué *significa* una llamada si la función ha sido
**reflejada** en la lógica SMT. La reflexión es el mecanismo por el cual Verum amplía el
vocabulario de refinamiento con los predicados que un programa ya define.

Esta página explica qué se refleja, en qué se convierte una función reflejada
y dónde se sitúa la frontera de reflexión.

## Inicio rápido {#quick-start}

Defina un predicado puro y libre de contextos (`is_even`) y úselo directamente
dentro de una poscondición `@verify(formal)` (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## El problema {#the-problem}

El lenguaje de refinamiento es decidible a propósito: aritmética, booleanos,
comparaciones. Por eso `self.len() > 0` no necesita anotaciones adicionales.

Los invariantes realistas necesitan predicados de dominio. ¿Está completo un testigo? ¿Está
balanceado un árbol? ¿Cumple una configuración sus condiciones de capa?
Estos son suyos; el motor de verificación no los conoce a menos que se le indiquen.

Importa *cómo* se le indican. Un `p(w)` no reflejado llega al motor de verificación como una
aplicación opaca sin axioma definitorio: los objetivos que lo mencionan no son
ni verdaderos ni falsos, quedan sin restricciones —lo cual se manifiesta como un
objetivo no demostrado incluso cuando el hecho está disponible literalmente como hipótesis.

## Qué se refleja {#what-gets-reflected}

La reflexión es automática —no hay ningún atributo que escribir. Cada
función del módulo se ofrece al reflector, y una recibe un axioma definitorio
cuando es:

- **Libre de contextos** — no declara contextos (`using [...]` vuelve inelegible a una función;
  su resultado puede depender del estado inyectado).
- **Parametrizada y con cuerpo** — las funciones nularias son constantes en lugar de
  definiciones desplegadas, y las declaraciones sin cuerpo no tienen nada que
  desplegar.
- **Plegable en una sola expresión** — el cuerpo es una única expresión, o un
  bloque terminado en una expresión final cuyas sentencias consisten en enlaces `let`,
  reasignaciones simples con `=` a variables introducidas localmente,
  guardas de retorno temprano (`if c { return e; }`) y bucles `while` con número
  constante de iteraciones (desenrollados dentro de los presupuestos del plegado de
  256 sentencias y el conteo de nodos `VERUM_FOLD_TERM_BUDGET`, con un valor
  predeterminado de 200 000 nodos).
- **Expresable** — el cuerpo plegado se traduce al fragmento SMT-LIB que figura
  más abajo.

Cuando una función declarada `pure` (y que no es `async`, generadora, `extern` ni
`throws`) tiene un cuerpo que no puede plegarse ni traducirse —por ejemplo, un
bucle con un límite dinámico o un operador no admitido—, la reflexión emite una
**declaración opaca** `(declare-fun f (S…) R)` sin axioma definitorio.
Eso preserva la congruencia (`f(x) == f(x)`) y mantiene bien formados los objetivos
que nombran `f` sin arriesgar un axioma no sólido. Las funciones no `pure`, nularias,
sin cuerpo o que portan contextos se rechazan por completo. Nunca se emite ningún
axioma incorrecto: el traductor rechaza o permanece opaco antes que aproximar.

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
| `& \| ^` sobre enteros | ida y vuelta `int2bv` / `bv2nat` de 64 bits con signo |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` sobre variantes nularias | cadena `ite` de derecha a izquierda protegida por `(= k path_K.A)` |
| `match r { K.A(x) => … }` ligando una carga útil | protegida por `(Verum!is!K!A r)`, con `x` ligado a `(Verum!payload!K!A!0 r)` |
| `let x = e; …` y reasignación local simple `x = e;` | sustituido en lo que sigue |
| `if c { return t; } rest` | `(ite c t rest)` |
| bucle `while` con número constante de iteraciones | desenrollado mediante plegado de constantes de la condición frente a los enlaces actuales |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (acceso posicional en tupla o *newtype*) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indexación) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, incluidas cadenas | `(Verum!method!P!method p args…)` |
| `e as T` (conversión de ensanchamiento) | traduce `e` directamente |

Un constructor que lleva carga útil no es una constante, por lo que su rama no puede
probar igualdad con una. Recibe un **discriminante** —un predicado sobre el
escrutinio— y cada posición de carga útil recibe una **proyección**, junto con
tres hechos: algún constructor se cumple, no se cumplen dos a la vez y el
discriminante de un constructor nulario es exactamente la igualdad con su
constante. Ese último hecho es lo que permite que un `match` que mezcla ambos tipos de rama
concuerde consigo mismo.

Las filas de registro, acceso posicional, indexación y método son las que permiten que un predicado
sobre un **testigo registro**, un ***newtype*** o un **receptor de protocolo** se refleje en absoluto.
Descienden a símbolos de proyección no interpretados sobre el género (*sort*) del receptor: el motor
de verificación no aprende nada sobre el *valor* del campo, solo que un mismo receptor siempre
proyecta al mismo valor —que es exactamente lo que un cuerpo de conjunción de campos y una
hipótesis sobre el mismo receptor necesitan para encontrarse.

Cualquier cosa fuera de este fragmento —bucles `while` cuyo número de iteraciones no es
constante, asignaciones compuestas (`+=`), escrituras en campos o índices,
patrones `let` desestructurantes, ramas `match` con guardas, un `if` cuyo bloque
hace algo más que devolver un único valor, o un cuerpo que supera los presupuestos de plegado—
recurre a una declaración opaca (para funciones `pure`) o rechaza la reflexión
en lugar de maltraducirse. Ejecute con `VERUM_LOG=debug` para
ver qué puerta alcanzó una función:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Las filas de `let`, reasignación local y guarda son sustituciones en un cuerpo en el que el motor
de verificación luego confía, por lo que su ORDEN forma parte del contrato: una guarda se pliega con
los enlaces escritos antes de ella y ninguno de los posteriores, porque un
enlace que sigue a una guarda solo se alcanza cuando la guarda no se
disparó —que es exactamente la rama `else` en la que esa guarda se convierte.

## Géneros (sorts) {#sorts}

Una signatura reflejada debe nombrar los mismos géneros que nombra el lado del objetivo, o
ambos emitirán símbolos en conflicto y el motor de verificación los tratará como
no relacionados. Por ello, ambos traductores responden desde una única autoridad:

| Tipo Verum | Género (sort) |
|---|---|
| `Int` y la familia de enteros | `Int` |
| familia `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | el género de `T` — los tres niveles de referencia transportan los hechos de su referente |
| tipos refinados `T{ ... }` | el género de `T` |
| un registro, variante, *newtype* o instanciación genérica (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, no interpretado |
| una constante de variante `K.A` | `Verum!K` — el mismo género que portan sus parámetros |
| el propio parámetro de tipo simple `T` de la función en `fn f<T>(x: T)` | `Int` |
| cualquier otro tipo estructural sin nombre | `Verum!<Tag>` — etiqueta de forma compartida con el traductor de objetivos |

Un tipo que el programa declara es opaco **bajo su propio nombre**, nunca un
escalar. Esa distinción es estructuralmente esencial: sustituir un
registro por `Int` convierte una proyección en aritmética sin significado, y un
motor de descarga puede entonces «demostrar» cosas no relacionadas sobre él. Las
instanciaciones genéricas como `Hash<32>` o `List<Authority>` comparten el género
opaco de su constructor base (`Verum!Hash`, `Verum!List`) de modo que las proyecciones
de campos y métodos se resuelvan entre instanciaciones.

El propio parámetro de tipo simple de una función (`T` en `fn ident<T>(x: T) -> T`)
es la otra mitad: representa el tipo del invocador en lugar de un tipo nominal
declarado en el módulo, por lo que tanto la signatura reflejada como el lado del
objetivo lo asignan a `Int` para que ambos coincidan en cada punto de llamada.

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
Una función `pure` opaca emite únicamente su línea `(declare-fun …)` y las líneas
`(declare-sort …)` requeridas, sin axioma `(assert (forall …))`.

## La puerta de clausura {#the-closure-gate}

Un cuerpo que nombra un símbolo que el bloque nunca declara hace que el motor de
verificación rechace el bloque **completo** —cada reflexión del módulo, no solo
la infractora. Por lo tanto, el registro se cierra bajo su grafo de
llamadas: una entrada cuyo cuerpo referencia algo ni declarado ni
reflejado se descarta, iterando hasta un punto fijo porque descartar una
entrada puede exponer a sus invocadores.

Cada descarte se informa, nunca es silencioso:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Leer esta advertencia como «el agregado no es reflejable» es la conclusión
equivocada: nombra la *hoja* que falló. Haga reflejable la hoja
(o márquela como `pure` para que reciba una declaración opaca) y el
agregado le seguirá.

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

## Frontera de reflexión {#current-boundary}

La reflexión es **no recursiva**: una función cuyo cuerpo se llama a
sí misma no se despliega, y no existe una codificación recursiva
comprobada por `decreases`. Por lo tanto, los predicados estructurales sobre datos recursivos (balance de árboles,
ordenamiento de una lista cons) se enuncian como métodos de protocolo o
campos de registro y se razonan mediante sus proyecciones, en lugar de
desplegarse.

Los bucles con número no constante de iteraciones, las ramas `match` con guardas,
las asignaciones compuestas, las escrituras en campos o índices y las conversiones
de estrechamiento de enteros quedan igualmente fuera del fragmento desplegado.
Donde un predicado los necesite, mantenga la función sin reflejar (u opaca bajo
`pure`) y enuncie los hechos que garantiza como contratos explícitos `requires` /
`ensures` en la función o teorema que la utiliza.

## Relacionado {#related}

- **[Verificación gradual](/es/docs/verification/gradual-verification)** —
  las trece estrategias y dónde se sitúa la capa SMT en la escala.
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — cómo el enrutamiento
  de verificación despacha una obligación y por qué.
- **[Honestidad de pruebas](/es/docs/verification/proof-honesty)** — qué tiene permitido
  afirmar un veredicto y cómo debe indicar de dónde proviene.
