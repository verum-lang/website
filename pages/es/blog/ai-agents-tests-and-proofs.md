---
id: "page:/es/blog/ai-agents-tests-and-proofs"
slug: "/es/blog/ai-agents-tests-and-proofs"
title: "Agentes de IA, ocho respuestas correctas y un contrato incumplido"
description: "Cómo revisar un cambio propuesto por un agente de IA en Verum. Seguimos una llamada, buscamos entradas admisibles y comprobamos qué demuestra el certificado."
publishedAt: "2026-10-28"
authors: ["Equipo de Verum"]
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "es"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "8f6db5bc9710b8e0"
---

# Agentes de IA, ocho respuestas correctas y un contrato incumplido {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog de ingeniería de Verum](/es/blog) · 3 / 3 · *Publicado el 2026-10-28 · Equipo de Verum*

Pide a un agente de programación que pruebe todas las combinaciones de una función con tres parámetros booleanos. Puede construir la tabla de verdad completa, contrastar cada casilla con una especificación escrita por otra persona y aun así pasar por alto un error.

Vamos a revisar [un pequeño ejemplo de Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr). ¿Qué le pedirías al agente que registrara **además del valor de retorno**?

## Lo que falta en una tabla de verdad impecable {#the-feedback-loop-can-validate-its-own-misunderstanding}

La función `publish(ready, requested, accepted)` debe devolver verdadero si y solo si los tres argumentos son verdaderos. Si se cumple `ready && requested`, llama a `checked_finish(ready, accepted)`. En caso contrario devuelve falso. La función auxiliar llama a `finish`, cuyo cuerpo calcula `ready && accepted`. Ambas funciones auxiliares exigen que se cumpla `ready`.

Imagina que alguien simplifica la condición de la rama y deja solo `requested`. Alega que `finish` ya comprueba si todo está listo. Desarrolla las expresiones booleanas en papel y verás que tiene razón en cuanto a los resultados. El cambio también permite invocar una función auxiliar fuera del dominio que declara.

## Cambia una condición y sigue la llamada {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

Tomemos `(false, true, true)`. La versión original devuelve falso de inmediato. La modificada llama a `checked_finish(false, true)`. Al evaluar los cuerpos como fórmulas booleanas seguimos obteniendo falso. Una ejecución que compruebe las precondiciones puede detenerse en la llamada.

Pide al agente una prueba que distinga ambos recorridos. Una traza puede registrar si se ejecutó la función auxiliar. Podemos ir más allá y preguntar si toda llamada alcanzable satisface su precondición. Las [pruebas de verificación del código fuente](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs) examinan aquí cinco obligaciones, un contrato por función y una precondición en cada uno de los dos puntos de llamada. Enumerar las salidas deja fuera esta segunda dimensión.

## ¿Quién puede cambiar el criterio de aceptación? {#a-green-target-can-move-while-the-agent-is-pursuing-it}

El agente podría eliminar `requires ready` para que la comprobación pasara. Con ello concede un nuevo permiso a todos los que llaman a la función. Una futura implementación de `finish` podría contar con que todo está listo al abrir un recurso. Quien se responsabiliza del contrato debe decidir si conviene ampliar el dominio y revisar todas las implementaciones que dependen de él.

Pedimos que los cambios del contrato se presenten por separado. Un par de líneas sobre lo que ahora se permite a quien llama suelen revelar más que una página de pruebas generadas.

## Conserva un fallo que puedas reproducir tras una refactorización {#repositories-evolve-their-obligations-must-survive}

Guarda la entrada original y explica por qué importaba. Si se integra el cuerpo de la función auxiliar en el punto de llamada, comprobar su nombre pierde sentido. Quizá siga vigente la regla «solo se publica cuando todo está listo». Para justificar esa redacción, identifica la operación que publica los datos. El ejemplo booleano carece de almacenamiento y de garantías de durabilidad.

## Examina las pruebas que respaldan el informe {#the-report-is-another-artifact-to-verify}

En un control negativo importa dónde se produjo el rechazo. Si falta una importación, el proceso puede terminar con error antes de que el verificador llegue a la llamada. Conserva el código fuente exacto, la declaración elegida, la identidad de la herramienta, el comando, el código de salida y la respuesta íntegra. Otra persona debería poder repetir la ejecución y encontrar la misma obligación.

## Un reinicio deja la diferencia a la vista {#why-stateful-systems-expose-the-weakness}

Supongamos que un servicio promete conservar una versión confirmada tras un reinicio. Pausa la escritura entre la entrada en cola y la persistencia de los datos. Si el servicio confirma la versión, detén el proceso, vuelve a abrir el almacén y lee esa versión por su identificador. Comprobar únicamente la entrada en cola ocultaría la pérdida. Un servicio que jamás confirma nada también esquivaría esta comprobación de durabilidad. Hace falta un requisito de progreso que indique cuándo un servicio en buen estado debe responder al cliente.

## Lo que aprendimos con SYNARC {#lessons-from-an-agent-developed-learning-system}

Al colaborar con [SYNARC](https://synarc.ai) nos encontramos con el mismo problema al revisar un sistema que aprende. Tres ejemplos breves muestran cómo cambia la conclusión según lo que se observe.

### ¿Cuándo compensa unir dos historiales? {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

El predictor binario de Krichevsky–Trofimov (KT) inicia el contador de cada símbolo en ½. Llamemos `Q` a la probabilidad que asigna a una secuencia ordenada de símbolos. Al codificar dos palabras por separado se reinician los contadores entre ambas. Al unirlas se conservan las frecuencias de la primera.

Con un peso fijo de un tercio, la unión compensa si la probabilidad de la palabra conjunta dividida por el producto de las dos probabilidades separadas supera tres. Consideremos dieciséis ceros seguidos de otros dieciséis ceros o de dieciséis unos. El [modelo en Lean](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean) deduce ambos cocientes del predictor secuencial.

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

En lanzamientos independientes de una moneda equilibrada, cada secuencia completa tiene probabilidad `2⁻³²`. La primera recupera el coste. La segunda pierde incluso antes de pagarlo. Esa pérdida se mantiene para dos series opuestas de cualquier longitud positiva `n`. Tras `j` unos, la probabilidad del siguiente uno tiene el mismo numerador `j + 1/2` en ambos predictores, pero al unir las series el denominador vale `n + j + 1` en vez de `j + 1`. Cada factor es menor. Compartir la distribución de origen no garantiza que la unión resulte rentable al alcanzar una longitud determinada.

Demostrar que la primera fracción supera tres solo resuelve la parte aritmética. El vínculo con el predictor cuenta con sus propias [comprobaciones y variantes falsas](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### Una acción posterior separa observaciones idénticas {#equal-observations-now-do-not-imply-equal-behavior-later}

Si solo observamos la paridad, los estados 0 y 2 parecen idénticos. Aplicamos la división entera por dos y volvemos a observar. Ahora uno es par y el otro impar. Antes de unir estados, comprueba si cada acción permitida conserva la equivalencia propuesta. Para transiciones deterministas, esa condición y la coincidencia de las observaciones actuales permiten demostrar por inducción que coincidirán a lo largo de cualquier secuencia finita de acciones.

### Un reinicio puede borrar el evento evaluado {#a-successful-reset-can-erase-the-event-being-judged}

Una acción termina un episodio. El reinicio entrega la primera observación del siguiente. ¿Con cuál entrenamos al predictor para la acción original? El [modelo de captura de acciones](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) las guarda en campos separados. Un reinicio satisfactorio no reemplaza una observación final ausente.

### Evalúa al verificador omitiendo un registro a propósito {#the-evaluator-itself-can-be-wrong}

El [verificador de exportaciones](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) compara los registros recibidos con el modelo. ¿Cuáles llegaron hasta él? Si el productor omite por completo un episodio fallido, el archivo puede conservar su coherencia interna. Para detectar la omisión, contrasta la exportación con un registro independiente de acciones enviadas. La coincidencia de los casos recibidos no dice nada del que falta.

## Fija la predicción antes de revelar el resultado {#frontier-ai-adds-a-moving-evaluator}

Para un predictor adaptativo, guarda la predicción y la versión del estado que la produjo antes de mostrarle la siguiente observación. Puntúa la predicción guardada y permite la actualización después. Como control, cambia solo la observación futura, manteniendo fijos el historial previo y los valores aleatorios. Si cambia la predicción anterior, investiga cómo llegó información del futuro al pasado. Una buena puntuación reproducible también puede reproducir una fuga de información.

## Qué puede establecer un verificador de demostraciones {#proof-producing-agents-need-an-independent-checker-too}

Queremos deducir `x < 8` de `x == 7`. Cambia la conclusión por `x == 8`. La asignación `x = 7` satisface la premisa y refuta la nueva afirmación. Es un **modelo de la premisa y la negación de la conclusión**. Un certificado de demostración contiene una derivación de un juicio concreto. Un verificador puede validarla bajo los supuestos declarados.

Ahora haz que la premisa sea contradictoria. Ambas implicaciones son verdaderas, aunque ninguna describe una llamada posible. Por eso pedimos por separado un testigo que satisfaga las precondiciones.

## Encarga al agente una tarea reproducible en Verum {#the-verum-workflow-we-want-to-make-ordinary}

Guarda el ejemplo enlazado en `contracted_transition.vr`. Con `jq` y `verum-source-replay` en `PATH`, ejecuta estos comandos en el mismo directorio. Se conservan tanto la solicitud como la respuesta completa para revisarlas.

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. Sigue la [guía de verificación nativa](/es/docs/tooling/native-proof-replay). Coloca el ejemplo completo en el campo `source` de la solicitud JSON, elige `verum-source-finite/1` e indica `publish` en `declaration`. Envía la solicitud por la entrada estándar de `verum-source-replay --worker`. En nuestra ejecución, el campo `status` de la respuesta JSON contenía `verified` y había cinco entradas en `implementation.obligations`. Examina los intervalos de código de las llamadas.
2. Modifica la condición de la rama. **El proceso terminó con código 0 en ambas ejecuciones.** Tras el cambio, `status` pasó a `rejected`, `diagnostic.code` indicó `type_mismatch` y `diagnostic.message` señaló la obligación `BodyCall` dentro de `publish`. Si la sintaxis está fuera del perfil o se agota el presupuesto de recursos, el experimento queda sin resolver.
3. Selecciona `finish` y usa `--check-requires`. Consulta `implementation.requires_evidence.status`. Obtuvimos `inhabited` con un testigo que cumplía `ready = true`. Las [pruebas del proceso de verificación](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs) también muestran una implicación demostrada con `a && !a` y estado `empty`. Si no hay precondición se obtiene `unconditional`. Con `inconclusive` sigue abierta la cuestión de si existen entradas válidas.
4. Vuelve a comprobar el certificado de forma independiente frente al enunciado esperado. La prueba de regresión elimina una demostración auxiliar y exige que ambos procedimientos nativos rechacen el conjunto modificado.

## Qué conclusión respaldaríamos {#what-exists-and-what-remains-to-build}

El compilador registra metadatos de verificación en [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs). El [proceso de verificación](/es/docs/architecture/verification-pipeline) y la comprobación a partir del código fuente aportan evidencias distintas. Aquí aceptaríamos una afirmación comprobada sobre las funciones traducidas y sus llamadas. Seguiríamos pidiendo al equipo del servicio que hiciera el experimento del reinicio con el binario que va a distribuir.

En las entregas anteriores vimos [cómo expresar la intención de un programa en Verum](/es/blog/verum-examined) y [cómo describir la arquitectura con tipos](/es/blog/architecture-as-types).
