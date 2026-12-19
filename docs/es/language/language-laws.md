---
sidebar_position: 34
title: Leyes del lenguaje
description: "Reglas de buena formación que vuelven inexpresables clases enteras de defectos: horizonte de visibilidad de constructores y claridad en la igualdad booleana."
locale: "es"
canonicalId: "language/language-laws"
canonicalSha256: "5d32b3ddcc851c82"
slug: "/es/docs/language/language-laws"
---

# Leyes del lenguaje {#language-laws}

La filosofía de diseño de Verum es que las garantías más valiosas son aquellas
que el lenguaje vuelve **inexpresables de violar** — no detectadas por un
linter, no reparadas por el compilador, sino simplemente ajenas al lenguaje.
Esta página documenta las *leyes del lenguaje*: reglas de buena formación
superpuestas a la gramática. Una ley nunca altera la precedencia ni el
análisis sintáctico — solo rechaza programas cuyo significado sería
silenciosamente sorprendente.

Las leyes se despliegan en tres etapas: **warn** (la predeterminada — las
infracciones compilan con un diagnóstico), **strict** (`VERUM_LANGUAGE_LAWS=strict` —
las infracciones son errores) y, con el tiempo, estricto de forma
predeterminada con una vía de escape documentada para código heredado.
`VERUM_LANGUAGE_LAWS=legacy` las silencia por completo.

:::caution{title="El modo es únicamente una variable de entorno"}
No existe la bandera `--language-laws`. `verum check --language-laws=strict`
termina con `error: unexpected argument '--language-laws' found`; la variable
se lee una vez por proceso, así que establézcala en el comando:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn significa que el programa sigue compilando, y la resolución cuestionable
sigue produciéndose.** Ese es el propósito de la etapa, y conviene verlo antes
de leer las leyes que siguen. Este archivo no declara nada y menciona un
constructor que pertenece a un tipo de la biblioteca estándar que nunca
monta:

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Observe qué hace y qué no hace el modo estricto: retira la resolución fuera
del horizonte, por lo que el nombre se queda sin nada a lo que enlazarse y el
rechazo llega como una **variable sin enlazar** común (`unbound variable`).
No llega como `E430`, y no incluye la ayuda «califíquelo o móntelo» de la ley.
Acuda al texto de la advertencia cuando necesite saber *por qué* un nombre
quedó sin enlazar bajo el modo estricto.

## Ley 1 — Horizonte de visibilidad de constructores {#law-1-constructor-visibility-horizon}

Un constructor de variante desnudo (sin calificar) solo es válido cuando su
tipo suma propietario está en el *horizonte de montaje* (*mount horizon*) del
archivo:

* el tipo está **declarado en el mismo archivo**, o
* el tipo está **nombrado por un `mount` explícito** del archivo (directamente
  o mediante una lista entre llaves — montar un nombre de variante introduce
  su tipo propietario en el horizonte), o
* el tipo es uno de los tres **portadores del preludio**: `Maybe`, `Result`,
  `Ordering` — cuyos constructores (`Some`, `None`, `Ok`, `Err`, `Less`,
  `Equal`, `Greater`) están disponibles sin calificar en todas partes.

Fuera del horizonte, escriba el constructor calificado: `Type.Variant`.
Los montajes globales (`mount m.*`) importan tipos y funciones, pero **no**
amplían el horizonte de constructores desnudos.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // en horizonte: montado explícitamente
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // calificado: siempre legal
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: constructor desnudo fuera del
                                // horizonte de montaje de su tipo — escriba
                                // `SomeOtherEnum.StrayCase` o móntelo.
                                // Es una ADVERTENCIA en la etapa predeterminada:
                                // esta función compila y `StrayCase` se enlaza
                                // con lo que haya elegido la resolución de
                                // propietario. Solo es error bajo
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Por qué {#why}

Dos módulos de biblioteca distintos pueden reutilizar legítimamente las
mismas grafías de variantes (`UoInsert` como operación de gancho de
actualización *y* como evento de auditoría; una docena de tipos con una
variante llamada `IoError`). Sin una regla de horizonte, resolver un
constructor desnudo exige heurísticas globales de desempate — y cualquier
heurística elige a veces al propietario equivocado *en silencio*, construyendo
un valor del tipo equivocado o con la etiqueta equivocada. El horizonte
convierte al propietario en un **hecho local y determinista del archivo**: o
bien exactamente un tipo montado declara el nombre, o el programa lo indica
explícitamente.

Diagnósticos: `E430` (fuera de horizonte, con una lista de posibles
propietarios) y `E431` (dos tipos en el horizonte declaran el mismo constructor —
califique para desambiguar).

:::warning{title="`E431` aún no existe"}
`E431` no figura en ninguna entrada del registro ni en ningún punto de emisión,
mientras que `E430` y `E432` — nombrados en ese mismo lugar del registro — sí
están ambos presentes.

La situación que describe no se diagnostica en absoluto y se resuelve
silenciosamente según el orden en el código fuente:

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // compila limpio; se enlaza con B, el ÚLTIMO declarante
```

Pasar esa `x` a una función que espera `A` se rechaza; pasarla a una que
espera `B` se acepta. Intercambie las dos declaraciones y la respuesta se
intercambia con ellas.

Hasta que llegue el diagnóstico, califique el constructor — `A.Pending` —
cuando más de un tipo en el horizonte declare el nombre. La regla que enuncia
esta página es la prevista; el compilador aún no la hace cumplir.
:::

## Ley 2 — Claridad en la igualdad booleana {#law-2-boolean-equality-clarity}

Dentro de una cadena desnuda de `&&` / `||`, un `==` o `!=` cuyos **dos
operandos son `Bool`** debe ir entre paréntesis cuando su conjunción o
disyunción hermana también sea un átomo booleano:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // explícito: correcto
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: se analiza como `a && (a == a)`,
                                // que es simplemente `a` — con operandos
                                // Bool AMBAS lecturas pasan el tipado, así
                                // que el error de análisis es silencioso
{
    a
}
```

Las comparaciones ordinarias no se ven afectadas — `x == a || x == b` y
`n >= 0 && flag == true` permanecen exactamente igual.

### Por qué {#why-1}

`==` enlaza con mayor fuerza que `&&` en Verum, como en la mayoría de los
lenguajes, y eso no va a cambiar — un cambio de precedencia volvería a analizar
en silencio programas existentes, el único riesgo de migración peor que
cualquier error. El problema es más acotado: cuando los operandos son
booleanos, *ambas* lecturas superan la comprobación de tipos, por lo que nada
avisa de que el programa significa algo distinto de lo que dice. En cláusulas
`requires`/`ensures` este es el peor modo de fallo posible — una ley booleana
mal enunciada puede convertirse en una tautología y *probarse de forma vacua*.
La ley convierte esa divergencia silenciosa en `E432`, que imprime el análisis
real junto a ambas lecturas entre paréntesis.

## Ley 3 — Enlace irrefutable {#law-3-irrefutable-binding}

Tres posiciones enlazan exactamente una vez contra exactamente un valor, por
lo que cualquier patrón usado en ellas debe coincidir siempre: un **parámetro
de función** (emparejado contra lo que pase quien llama), un **`let`** normal
y la **cláusula `let` de una comprensión** (enlazada una vez por fila).

```verum
let n = 5;
let 7 = n;                       // E429: un literal coincide con un valor de muchos
let 1..=9 = n;                   // E429: un rango, misma objeción
let 1 | 2 = n;                   // E429: una alternativa puede fallar

set{ y for x in xs let 7 = x }   // E429: la cláusula enlaza una vez por fila
```

El caso refutable tiene su propia producción — `let … else { … }` — y una
comprensión filtra con una cláusula `if` *antes* de enlazar:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Por qué {#why-2}

Un patrón que no coincide no enlaza nada, y nada lo advierte. El caso del
parámetro se midió primero: `fn handle(Event.Keypress(code): Event)` llamada
con `Event.Click(999)` devolvió un identificador de variante sin procesar desde
una función declarada para devolver `Int` — ni un pánico, ni la carga útil,
un valor erróneo del tipo erróneo. El caso de la comprensión es peor, porque su
reducción es un enlace incondicional sin prueba de coincidencia: el enlace
contiene una ranura de carga útil sin comprobar y la primera lectura de campo
sobre él desreferencia nulo.

A diferencia de las Leyes 1 y 2, esta no tiene etapas — E429 es un error en
las tres posiciones, sin modo de advertencia, porque no existe ninguna lectura
bajo la cual el programa estuviera destinado a funcionar.

:::caution{title="La mitad de variantes aún no se hace cumplir"}
`let Maybe.Some(x) = v;` sin un `else` sigue aceptándose y sigue enlazando una
carga útil sin comprobar. Decidir la refutabilidad de una variante necesita el
tipo resuelto — `let UserId(n) = id;` sobre un *newtype* de una sola variante
siempre coincide y debe seguir siendo legal — mientras que la comprobación que
lanza E429 solo lee la sintaxis del patrón. El árbol no contiene ningún
`let Type.Variant(…)` calificado sin `else` en absoluto, y los cinco lugares
que desestructuran uno ya usan `let … else`. El censo ocupa una línea, y el
número que imprime es el que importa:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Cinco líneas a stderr y `0` — ninguna de ellas sin un `else`. Escríbalo de
ese modo siempre que el tipo tenga más de una variante.
:::

## Interacción con la verificación {#interaction-with-verification}

Las Leyes 1 y 2 existen en primer lugar para la superficie de pruebas. Un
`ensures` vacuo es peor que uno que falla; un constructor enlazado al
propietario equivocado genera una obligación sobre el tipo equivocado. Bajo
`@verify(thorough)` y el perfil determinista, el modo estricto de estas leyes
queda implícito. La Ley 3 no necesita etapas — un enlace que no ocurrió no
puede portar una obligación de prueba sobre su propio valor.
