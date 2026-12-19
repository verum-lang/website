---
sidebar_position: 1
title: Introducción
description: Explora la plataforma del lenguaje Verum —lenguaje, ejecución, bibliotecas, herramientas y verificación— y elige un punto de partida.
slug: "/es/docs/intro"
locale: "es"
canonicalId: "intro"
canonicalSha256: "5381eb992a1f48c5"
---

# La plataforma del lenguaje Verum {#the-verum-language-platform}

**Verum reúne un lenguaje de sistemas, un motor de ejecución, una biblioteca estándar,
herramientas de desarrollo e infraestructura de verificación en una sola plataforma.** Su
pregunta central de diseño es cómo hacer que los tipos, la memoria, las dependencias,
los contratos y la arquitectura cooperen a lo largo de toda la vida de un programa.

Puedes empezar con funciones ordinarias, registros y concordancia de patrones.
Los refinamientos expresan restricciones sobre los valores; los contextos nombran las dependencias;
los contratos y las pruebas te permiten enunciar y comprobar propiedades más sólidas. La
ambición de la plataforma es conectar estas capas lo suficientemente cerca como para que cualquier
afirmación sobre un sistema pueda rastrearse tanto hasta su implementación como hasta su
validación.

## Elige un punto de partida {#choose-a-starting-point}

| Tu objetivo | Empieza aquí | Continúa con |
|-------------|--------------|--------------|
| Ejecutar un programa | [Instalación](/es/docs/getting-started/installation) | [Tu primera hora](/es/docs/getting-started/first-hour) |
| Aprender la sintaxis | [Recorrido por el lenguaje](/es/docs/getting-started/tour) | [Referencia del lenguaje](/es/docs/language/overview) |
| Construir una aplicación | [Estructura del proyecto](/es/docs/getting-started/project-structure) | [Biblioteca estándar](/es/docs/stdlib/overview) |
| Añadir comprobaciones de corrección | [Tipos de refinamiento](/es/docs/language/refinement-types) | [Contratos](/es/docs/verification/contracts) |
| Comprender la ejecución | [Niveles de ejecución](/es/docs/architecture/runtime-tiers) | [Canalización de compilación](/es/docs/architecture/compilation-pipeline) |
| Investigar un diagnóstico | [Diagnósticos](/es/docs/reference/diagnostics) | [Referencia de la CLI](/es/docs/reference/cli-commands) |

## Cómo encajan las capas {#how-the-layers-fit-together}

### Lenguaje y datos {#language-and-data}

Los registros, los tipos suma y la concordancia exhaustiva modelan tu dominio. Los protocolos
y los genéricos expresan comportamiento reutilizable. `List`, `Map`, `Set` y `Text`
proporcionan un vocabulario común de colecciones, mientras que `Result` y `Maybe`
representan operaciones falibles y valores opcionales.

Empieza con [tipos](/es/docs/language/types) y luego explora
[protocolos](/es/docs/language/protocols) y
[genéricos](/es/docs/language/generics). Los nombres de tipo cualificados identifican el
módulo al que pertenece una declaración; dos registros con campos idénticos pueden
seguir siendo tipos diferentes.

### Ejecución y memoria {#execution-and-memory}

El compilador rebaja el código fuente a bytecode de Verum. El intérprete ejecuta
ese bytecode directamente, mientras que LLVM AOT lo compila a un programa nativo.
Usa modos explícitos al comparar el comportamiento:

```bash
verum run --tier interpret events.vr
verum run --tier aot events.vr
```

Los modos comparten el lenguaje y la representación intermedia, pero su
cobertura de implementación debe evaluarse para la carga de trabajo que utilices.
La [guía del entorno de ejecución](/es/docs/architecture/runtime-tiers) explica la
selección de modos y sus limitaciones.

Los calificadores de referencia describen la política de acceso y comprobación. Son
independientes del modo de ejecución y de la propiedad o liberación de recursos.
Lee la [guía de referencias](/es/docs/language/references) antes de depender de un
calificador de referencia para expresar una garantía de tiempo de vida.

### Dependencias, concurrencia y bibliotecas {#dependencies-concurrency-and-libraries}

La cláusula `using [...]` de una función nombra los contextos que necesita. Esto hace que
dependencias como el registro de eventos y los relojes formen parte de su interfaz. Consulta el
[sistema de contextos](/es/docs/language/context-system).

Las API asíncronas también tienen contratos de ejecución. En la implementación actual,
llamar a una función asíncrona inicia su cuerpo de forma inmediata; no asumas que
pasar un resultado ya calculado a un envoltorio de tiempo de espera o cancelación
vuelva interrumpible la operación original. La
[guía de asincronía](/es/docs/language/async-concurrency) explica los límites de las operaciones.

La [biblioteca estándar](/es/docs/stdlib/overview) abarca colecciones fundamentales,
E/S, concurrencia y módulos de aplicación. Usa la referencia y el estado documentado
de cada módulo para evaluar su API y las rutas soportadas.

### Contratos, pruebas y arquitectura {#contracts-proofs-and-architecture}

Los refinamientos colocan predicados sobre los tipos. Los contratos expresan requisitos y
poscondiciones. La configuración de verificación determina si una obligación se
comprueba durante la ejecución, se descarga estáticamente o va acompañada de un
certificado. Las comprobaciones en tiempo de ejecución tienen un coste en tiempo de ejecución; las garantías de las pruebas dependen
de la propiedad, las construcciones soportadas y las suposiciones declaradas.

Lee [contratos](/es/docs/verification/contracts) para propiedades a nivel de aplicación,
[pruebas](/es/docs/verification/proofs) para el trabajo explícito con pruebas
y el [núcleo confiable](/es/docs/architecture/trusted-kernel) para conocer la
frontera de comprobación. La verificación de una propiedad no certifica por sí sola
el compilador, las bibliotecas ni el entorno de despliegue.

[Arquitectura como tipos](/es/docs/architecture-types) extiende la misma idea
a las capacidades, dependencias e invariantes de frontera. Las afirmaciones arquitectónicas
y su estado de ciclo de vida hacen que la estructura prevista sea inspeccionable.

### Herramientas y el ciclo de desarrollo {#tools-and-the-development-loop}

La CLI reúne la compilación y la ejecución junto con comandos para
formatear, probar y analizar. La integración con el editor utiliza el servidor
de lenguaje. Empieza con las [herramientas de la CLI](/es/docs/tooling/cli),
el [soporte para editores](/es/docs/tooling/lsp) o la
[referencia de comandos](/es/docs/reference/cli-commands).

## Implementación actual {#current-implementation}

**Limitaciones conocidas:** la cobertura del intérprete y de AOT nativo
no son intercambiables. La destrucción nativa de recursos y algunas
combinaciones de tipos genéricos e invocables importados aún presentan brechas abiertas
de corrección. La presencia de una API, una comprobación de tipos exitosa o una ejecución aprobada
en el intérprete no demuestran que el mismo programa esté listo para un
despliegue nativo. Consulta la [guía de ejecución](/es/docs/architecture/runtime-tiers)
y [referencias](/es/docs/language/references) para conocer los contratos afectados.

Para una evaluación concreta, registra la versión de la cadena de herramientas, el destino,
el modo de ejecución y la configuración; ejercita las rutas de éxito y de fallo del programa
en esa configuración. Comprueba la salida observable y el comportamiento de los recursos,
además del código de salida del proceso. Conserva esas comprobaciones junto con la
aplicación para poder evaluar los cambios en la cadena de herramientas frente a los
mismos requisitos.

La fiabilidad industrial es el objetivo de ingeniería de la plataforma. La disponibilidad operativa es
una propiedad de una configuración soportada y de una carga de trabajo validada, con
límites explícitos y evidencia que respalde las garantías de las que dependes.
