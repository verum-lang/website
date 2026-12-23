---
id: "page:/es/blog/ai-agents-tests-and-proofs"
slug: "/es/blog/ai-agents-tests-and-proofs"
title: "Cómo revisar un cambio de un agente de IA que da el resultado correcto para cada entrada"
description: "Cambia una condición y las ocho aserciones se cumplen. Si introduces el error en una aserción, la demostración sigue siendo válida. Reproduce ambos casos en Verum."
publishedAt: "2026-10-28"
authors: ["Equipo de Verum"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "es"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Cómo revisar un cambio de un agente de IA que da el resultado correcto para cada entrada {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog de ingeniería de Verum](/es/blog) · 3 / 3 · *Publicado el 2026-10-28 · Equipo de Verum*

Prueba este ejercicio de revisión de código con un agente de programación. Pregúntale si es seguro simplificar `if ready && requested` a `if requested`. A primera vista hay un argumento claro a favor. Una función auxiliar ya comprueba `ready` al calcular el resultado y las pruebas cubren todas las combinaciones de las tres entradas booleanas.

En el ejemplo que sigue, el programa modificado cumple las ocho aserciones. El verificador detecta una llamada que incumple el contrato de la función auxiliar para dos de esas entradas. Podemos reproducir los dos resultados y después invertir el experimento introduciendo un error en una sola aserción.

## La tabla completa de valores de retorno {#the-feedback-loop-can-validate-its-own-misunderstanding}

Guarda este [ejemplo de Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) en `contracted_transition.vr`. El punto de entrada del programa llama a `publish` una vez por cada combinación posible. Aquí la decisión de publicar se reduce a un valor booleano. Ningún mensaje sale del proceso.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Ejecuta los tres comandos por separado para que un fallo en uno de ellos no oculte el resultado del siguiente.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

El programa imprime `contracted-transition: all input cases passed`. El [informe de verificación](/es/docs/architecture/verification-pipeline) indica que se han demostrado los contratos de tres funciones y muestra `main: no obligations`. Ten presente esa última línea.

## Eliminar una condición {#more-execution-is-not-necessarily-more-discrimination}

Haz solo este cambio en `publish` y repite los tres comandos.

```diff
-    if ready && requested {
+    if requested {
```

El código supera `check`. El intérprete imprime exactamente el mismo mensaje. Según el informe de verificación, `finish` y `checked_finish` siguen pasando la comprobación. El fallo está en `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

¿Por qué falta `accepted` en el contraejemplo de una función con tres argumentos? Sustituyamos los dos valores que nos da el verificador.

| `accepted` | Recorrido original | Recorrido tras el cambio | Resultado en ambos casos |
|---|---|---|---|
| `false` | Se omite la llamada | `checked_finish(false, false)` | `false` |
| `true` | Se omite la llamada | `checked_finish(false, true)` | `false` |

Ambas llamadas incumplen `requires ready` antes de que importe el valor de `accepted`. Cuando el intérprete evalúa `ready && accepted` en `finish`, sigue obteniendo `false`. Es justo lo que esperan la tercera y la cuarta aserción. Añadir más filas a esta tabla no permitiría distinguir los recorridos por sus resultados.

¿Qué pasaría si el agente eliminara `requires ready` de las dos funciones auxiliares? Cambiaría lo que se permite a todo el código que las llama. También surgiría una nueva obligación de prueba. Para `finish(false, true)`, el cuerpo devuelve `false`, mientras que `ensures result == accepted` exige `true`. Un cambio de contrato merece una revisión aparte.

## Introducir el error en la prueba {#the-evaluator-itself-can-be-wrong}

Restablece la condición original. Cambia únicamente la última aserción de `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Esta vez el intérprete se detiene en la aserción. El verificador sigue indicando que se han demostrado los contratos de tres funciones y muestra `main: no obligations`. La aserción espera una respuesta equivocada. Ninguno de los contratos de las tres funciones ha cambiado.

Comparemos los resultados. Cada cambio parte del archivo original.

| Código fuente | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Original | Pasa | Se cumplen las ocho aserciones | Tres contratos demostrados |
| Se elimina `ready &&` | Pasa | Se cumplen las ocho aserciones | Se incumple la precondición de la llamada en `publish` |
| Se invierte la última aserción | Pasa | Falla la aserción en `main` | Tres contratos demostrados |

Estos dos pequeños cambios ponen a prueba el propio proceso de revisión. Si tus controles automáticos dejan pasar alguno de ellos, puedes identificar qué dato faltó observar.

## Examinar las pruebas de una sola declaración {#the-verum-workflow-we-want-to-make-ordinary}

Hay otra forma de examinar la llamada. Necesitas `jq` y un [proceso independiente de verificación nativa a partir del código fuente](/es/docs/tooling/native-proof-replay). Para conservar los tres informes, ejecuta el siguiente bloque en un directorio distinto para cada versión de `contracted_transition.vr`.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Con el archivo original, el resultado es `verified` y el campo `accepted` vale `true`. La función elegida tiene ocho combinaciones de entrada. El informe enumera cinco obligaciones de prueba. Tres son de tipo `function_contract`. Las dos entradas `body_call` describen la llamada de `publish` a `checked_finish` y la de `checked_finish` a `finish`. Son dos puntos de llamada en el código fuente. Las dos filas de nuestra tabla corresponden a entradas distintas que llegan al mismo punto de llamada.

Con la condición modificada, el resultado es `rejected`, el campo `accepted` vale `false` y el código de diagnóstico es `type_mismatch`. El mensaje señala la obligación `BodyCall` en `publish`. El código fuente ya había pasado `verum check`. En este caso, el verificador nativo detectó la incompatibilidad de tipos al comprobar una demostración.

El archivo con la aserción invertida sigue dando `verified`. Compara `source.sha256` y `source.span.sha256` en los informes completos. El hash del archivo cambió, mientras que el de la declaración elegida se mantuvo intacto. Es `main` quien llama a `publish`. Al verificar `publish` y las funciones auxiliares a las que se llega desde ella, quedan fuera de la comprobación las expectativas de quien la llama.

## Qué pedirle al agente {#what-exists-and-what-remains-to-build}

Los tres procesos de verificación terminaron con código 0, incluido el que rechazó la demostración. Conserva la solicitud y la respuesta completa junto con el código fuente exacto, la identificación de la herramienta y el código de salida. Comprueba la declaración elegida y el veredicto. Si una prueba negativa debía revelar una llamada incorrecta, exige el diagnóstico de esa llamada. Una construcción sintáctica no admitida o el agotamiento de los recursos dejan la cuestión abierta.

Para este cambio, pídele al agente que muestre cómo garantiza la condición que `ready` sea verdadero en el punto de llamada. La condición original lo garantiza. La simplificación propuesta no puede hacerlo. Cualquiera de las dos filas de la tabla del contraejemplo basta para explicar por qué conviene rechazar el cambio aunque coincidan todos los valores de retorno.

[El ejemplo de los puertos](/es/blog/verum-examined) permite comprobar si un contrato recoge el requisito completo. [El ejemplo de recuperación](/es/blog/architecture-as-types) muestra cómo dos reintentos pueden devolver el mismo número de versión mediante operaciones distintas.
