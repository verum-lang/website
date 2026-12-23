---
id: "page:/es/blog/architecture-as-types"
slug: "/es/blog/architecture-as-types"
title: "¿Cuándo podemos dar por terminada una escritura?"
description: "Los tipos arquitectónicos de Verum pueden detectar accesos de red imprevistos. Para comprobar si la versión 42 sobrevive a un corte de luz, simulamos un fallo."
publishedAt: "2026-04-25"
authors: ["Equipo de Verum"]
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "es"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "81df8504bd808143"
---

# ¿Cuándo podemos dar por terminada una escritura? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog de ingeniería de Verum](/es/blog) · 2 / 3 · *Publicado el 2026-04-25 · Equipo de Verum*

El cliente ve «Versión 42 guardada». Actualiza la página y vuelve a leer la 42. El servidor se queda sin corriente. Cuando se restablece el servicio, el mismo cliente recibe la versión 41.

Un agente de IA ha reducido el tiempo de guardado. Ahora el servicio responde al cliente antes de que la base de datos confirme que la transacción ha quedado grabada de forma duradera. El código que atiende la petición y la prueba leen de la misma caché. La prueba también tarda menos.

## ¿Qué le prometimos al cliente? {#start-with-questions-the-system-must-answer}

Un solo cliente puede modificar el documento. En disco está la versión 41. El cliente envía el nuevo contenido con la clave de petición `k`. No hay más modificaciones. **Si el cliente recibe la confirmación de la versión 42, tras la recuperación un nuevo lector debe obtener exactamente los bytes enviados, con el número 42.** Suponemos que el sistema de almacenamiento conserva las transacciones confirmadas aunque se corte la corriente.

También puede agotarse el tiempo de espera. El cliente sigue sin saber si la transacción llegó a completarse. En nuestro servicio, si ya se completó, repetir la petición con la misma clave `k` y los mismos bytes debe devolver el mismo número de versión. El servicio debe rechazar esa clave si el contenido cambia.

## Qué ve el compilador {#what-the-compiler-actually-checks}

Los tipos arquitectónicos ayudan a separar el permiso de escritura de las garantías que ofrece quien escribe. El módulo de publicación necesita escribir en la base de datos de versiones. Para comprobar la declaración basta con este archivo `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

El sistema de tipos arquitectónicos de Verum (ATS-V) registra el requisito en el `Shape` del módulo. La [guía de referencia](/es/docs/architecture-types/primitives) y las [declaraciones de tipos](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) distinguen las capacidades que el módulo necesita de las que ofrece. Omitir `requires` deja esa restricción sin especificar. Escribir `requires = []` prohíbe expresamente todas las capacidades que se cotejan con esa lista.

Supongamos que una función auxiliar empieza a enviar avisos por HTTP. Durante la compilación, el [análisis arquitectónico](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) rastrea las operaciones reconocidas a través de llamadas locales y aprovecha los resúmenes disponibles de funciones importadas. Si detecta una petición HTTP saliente, con la lista anterior emitirá el aviso `CapabilityEscalation`. Una llamada a código externo puede pasar inadvertida. Para adelantar la respuesta bastan las mismas capacidades de siempre.

## Tres comprobaciones del módulo de publicación {#three-axes-three-different-obligations}

Probemos tres modificaciones por separado. A cada una le corresponde [una comprobación distinta](/es/docs/architecture-types/orthogonality).

| Modificación | Dónde buscar el fallo |
|---|---|
| Añadir peticiones HTTP salientes al módulo que escribe en la base de datos | ATS-V compara las capacidades inferidas con la lista explícita de `requires`. |
| Leer del almacenamiento en la función `pure fn` que calcula el número de versión | Las propiedades computacionales de la función revelan el conflicto entre `IO` y la pureza. |
| Llamar a una función que declara `using [Database]` sin aportar ni propagar ese contexto | El verificador de contextos busca un proveedor en el punto de llamada. |

Una implementación de prueba de `Database` puede aceptar todas las escrituras y olvidarlas al cerrarse. Aun así, puede superar las tres comprobaciones.

## ¿Qué acredita la evidencia? {#lifecycle-labels-must-follow-evidence}

Ejecuta `verum arch check publisher.vr --strict --format json`. Busca `example.publisher` en `modules`. Comprueba que `annotated` valga `true` y que `shape.requires` incluya el nombre de la base de datos. El comando valida la declaración. El ejemplo pasa aunque el archivo no contenga ninguna función que escriba datos.

Cambia solo `Lifecycle.Definition` por `Lifecycle.Theorem("1.0")` y repite el comando. Ahora falla con `CveIncomplete`. Faltan un testigo constructivo, una estrategia de verificación y un artefacto ejecutable. Incluso con esos campos completos queda una pregunta para quien revisa el código. ¿Qué proposición queda demostrada?

El contrato «si la respuesta indica éxito, la escritura está en la cola» podría cumplirse incluso con el error. El [proceso de verificación](/es/docs/architecture/verification-pipeline) trabaja con la poscondición que le damos. Para nuestro caso hay que relacionar la respuesta con el registro persistente de `k`, incluidos el número de versión y los bytes.

## Simular un fallo antes y después del *commit* {#architectural-analysis-has-a-model-boundary}

Una sola transacción guarda los bytes, actualiza la versión vigente y asocia `k` con 42. Detenemos la escritura en cada uno de estos puntos y simulamos la pérdida del estado volátil. Después leemos con una conexión nueva y la caché vacía.

| Momento del fallo | Resultado esperado |
|---|---|
| Antes del *commit*, con la 42 solo en memoria | Se recupera la 41. Si el cliente ya recibió la confirmación de la 42, hay un fallo. |
| Tras el *commit* duradero, antes de recibir la respuesta | Se recupera la 42. Repetir `k` devuelve la 42 sin crear la 43. |
| Tras recibir la confirmación | Se leen la versión 42 y los bytes originales sin repetir la petición. |

Como control negativo, envía la confirmación en el primer punto. La prueba debe fallar ahí. Reiniciar el proceso puede dejar intacta la caché de páginas del sistema operativo. Para simular un corte de luz hay que poder descartar las escrituras pendientes de volcado a disco.

## Cómo interpretar la auditoría {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Ejecuta por separado estos [comandos de auditoría](/es/docs/architecture-types/audit-protocol) desde el directorio del proyecto.

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

En `target/audit-reports/arch-corpus.json`, revisa `cogs` y los campos `annotated_mount_count` y `violations` de cada entrada. El análisis sigue los enlaces que logra resolver entre módulos anotados. Puede omitir archivos o anotaciones que no consiga analizar. Antes de dar por bueno un recuento de cero infracciones, busca el módulo de publicación y las dependencias previstas.

La opción `--bundle` puede producir `target/audit-reports/bundle.json` aunque el comando termine con error. Incluso si `execution_status` vale `completed`, revisa `checks_passed` y los errores de cada control en `gates`. El valor de `proof_status` es `no_bound_proof_evidence`. El informe no demuestra que el controlador de almacenamiento en producción cumpla la garantía de durabilidad.

## Dos puntos del código que conviene revisar {#the-direction-less-annotation-stronger-correspondence}

Pide al agente que señale la operación a partir de la cual se puede recuperar la versión 42 y la primera línea que permite confirmar el éxito al cliente. Después pídele que muestre cómo falla la prueba al invertir esos pasos.

El [artículo sobre los números de puerto](/es/blog/verum-examined) convierte un caso límite en un contrato. El [ejemplo del predictor KT](/es/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) muestra por qué la ventaja de unir dos secuencias concretas no se extiende a cualquier par de secuencias.
