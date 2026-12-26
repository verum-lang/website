---
sidebar_position: 1
title: Introducción
description: Explora la plataforma del lenguaje Verum —lenguaje, ejecución, bibliotecas, herramientas y verificación— y elige un punto de partida.
slug: "/es/docs/intro"
locale: "es"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# La plataforma del lenguaje Verum {#the-verum-language-platform}

**Verum reúne en una sola plataforma un lenguaje de sistemas, un motor de
ejecución, una biblioteca estándar, herramientas de desarrollo e
infraestructura de verificación.** Su pregunta central de diseño es cómo
lograr que los tipos, la memoria, las dependencias, los contratos y la
arquitectura cooperen a lo largo de toda la vida de un programa.

Puedes comenzar con funciones ordinarias, registros y coincidencia de
patrones. Los refinamientos expresan restricciones sobre los valores; los
contextos nombran dependencias; los contratos y las pruebas te permiten
enunciar y comprobar propiedades más fuertes. La ambición de la plataforma
es conectar estas capas con la suficiente estrechez como para que cualquier
afirmación sobre un sistema pueda rastrearse tanto hasta su implementación
como hasta su validación.

## Verum en 30 segundos {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Guarda esto como `order.vr` y ejecuta `verum run --interp order.vr`
(`--interp` es la forma abreviada de `--tier interpret`, que imprime
`Order 1 paid: 42`) o `verum verify order.vr` para descargar
estáticamente los refinamientos `Positive`. Una única forma unificada
`type ... is` abarca tipos de refinamiento, registros y tipos suma;
`implement` adjunta métodos; `match` verifica exhaustividad;
`print(f"...")` formatea y escribe la salida sin sintaxis de macros.

## Elige un punto de partida {#choose-a-starting-point}

| Tu objetivo | Comienza aquí | Continúa con |
|-------------|---------------|--------------|
| Venir de Rust, TypeScript, Go o C++ | [Modelo mental y piedra de Rosetta](/es/docs/getting-started/mental-model) | [Guías de migración](/es/docs/migrating/from-rust) |
| Ejecutar un programa | [Instalación](/es/docs/getting-started/installation) | [Tu primera hora](/es/docs/getting-started/first-hour) |
| Aprender la sintaxis | [Recorrido por el lenguaje](/es/docs/getting-started/tour) | [Referencia del lenguaje](/es/docs/language/overview) |
| Construir una aplicación | [Estructura del proyecto](/es/docs/getting-started/project-structure) | [Biblioteca estándar](/es/docs/stdlib/overview) |
| Añadir comprobaciones de corrección | [Tipos de refinamiento](/es/docs/language/refinement-types) | [Contratos](/es/docs/verification/contracts) |
| Entender la ejecución | [Niveles de ejecución](/es/docs/architecture/runtime-tiers) | [Pipeline de compilación](/es/docs/architecture/compilation-pipeline) |
| Investigar un diagnóstico | [Diagnósticos](/es/docs/reference/diagnostics) | [Referencia de la CLI](/es/docs/reference/cli-commands) |

## Cómo encajan las capas {#how-the-layers-fit-together}

### Lenguaje y datos {#language-and-data}

Los registros, los tipos suma y la coincidencia de patrones exhaustiva
modelan tu dominio. Los protocolos y los genéricos expresan comportamiento
reutilizable. `List`, `Map`, `Set` y `Text` proporcionan un vocabulario
común de colecciones, mientras que `Result` y `Maybe` representan
operaciones falibles y valores opcionales.

Comienza con [tipos](/es/docs/language/types) y luego explora
[protocolos](/es/docs/language/protocols) y
[genéricos](/es/docs/language/generics). Los nombres de tipo calificados
identifican el módulo propietario de una declaración; dos registros con
campos idénticos pueden seguir siendo tipos distintos.

### Ejecución y memoria {#execution-and-memory}

El compilador reduce el código fuente a bytecode de Verum. El intérprete
ejecuta ese bytecode directamente, mientras que LLVM AOT lo compila a un
programa nativo. Usa modos explícitos al comparar el comportamiento:

```bash
verum run --tier interpret events.vr   # forma abreviada: verum run --interp events.vr
verum run --tier aot events.vr         # forma abreviada: verum run --aot events.vr
```

`--interp` y `--aot` son formas abreviadas de `--tier interpret` y
`--tier aot`. Los modos comparten el lenguaje y la representación intermedia,
pero la cobertura de su implementación debe evaluarse para la carga de trabajo que
utilices. La [guía de ejecución](/es/docs/architecture/runtime-tiers)
explica la selección de modos y sus limitaciones.

Los calificadores de referencia describen la política de acceso y
comprobación. Son independientes del modo de ejecución y de la propiedad o
liberación de recursos. Lee la
[guía de referencias](/es/docs/language/references) antes de depender de un
calificador de referencia para expresar una garantía de tiempo de vida.

### Dependencias, concurrencia y bibliotecas {#dependencies-concurrency-and-libraries}

La cláusula `using [...]` de una función nombra los contextos que necesita.
Esto convierte dependencias como el registro de eventos y los relojes en
parte de su interfaz. Consulta el
[sistema de contextos](/es/docs/language/context-system).

Las API asíncronas también tienen contratos de ejecución. En la
implementación actual, llamar a una función asíncrona inicia su cuerpo de
forma inmediata; no asumas que pasar un resultado ya calculado a un
envoltorio de tiempo límite o cancelación haga interrumpible la operación
original. La [guía de asincronía](/es/docs/language/async-concurrency)
explica los límites de las operaciones.

La [biblioteca estándar](/es/docs/stdlib/overview) abarca colecciones
fundamentales, E/S, concurrencia y módulos de aplicación. Usa la referencia
de cada módulo y su estado documentado para evaluar su API y las rutas
admitidas.

### Contratos, pruebas y arquitectura {#contracts-proofs-and-architecture}

Los refinamientos colocan predicados sobre los tipos. Los contratos
expresan requisitos y poscondiciones. La configuración de verificación
determina si una obligación se comprueba durante la ejecución, se descarga
estáticamente o se acompaña de un certificado. Las comprobaciones en tiempo
de ejecución tienen un costo en tiempo de ejecución; las garantías de
prueba dependen de la propiedad, las construcciones admitidas y las
suposiciones declaradas.

Lee [contratos](/es/docs/verification/contracts) para propiedades a nivel
de aplicación, [pruebas](/es/docs/verification/proofs) para trabajo
explícito de demostración, y el
[núcleo confiable](/es/docs/architecture/trusted-kernel) para conocer el
límite de comprobación. La verificación de una propiedad no certifica por
sí sola al compilador, las bibliotecas ni el entorno de despliegue.

[La arquitectura como tipos](/es/docs/architecture-types) extiende la misma
idea a capacidades, dependencias e invariantes de frontera. Las
afirmaciones arquitectónicas y su estado de ciclo de vida hacen
inspeccionable la estructura prevista.

### Herramientas y ciclo de desarrollo {#tools-and-the-development-loop}

La CLI unifica la compilación y la ejecución junto con comandos para
formateo, pruebas y análisis. Para un espacio de trabajo local integrado
con un editor, vista de arquitectura del código fuente y resultados de
ejecución vinculados al código fuente, inicia **Verum Studio** con
`verum studio .` (consulta la [descripción general de Studio](/es/studio)
y el [manual de Studio](/es/docs/tooling/studio)). La integración con
editores utiliza el servidor de lenguaje. Comienza con las
[herramientas de CLI](/es/docs/tooling/cli), el
[soporte para editores](/es/docs/tooling/lsp) o la
[referencia de comandos](/es/docs/reference/cli-commands).

## Implementación actual {#current-implementation}

**Limitaciones conocidas:** la cobertura del intérprete y la de AOT nativo
no son intercambiables. La destrucción nativa de recursos y algunas
combinaciones de tipos genéricos importados y tipos invocables aún presentan
brechas abiertas de corrección. La presencia de una API, una comprobación
de tipos exitosa o una ejecución aprobada en el intérprete no demuestran
que el mismo programa esté listo para un despliegue nativo. Consulta la
[guía de ejecución](/es/docs/architecture/runtime-tiers) y las
[referencias](/es/docs/language/references) para conocer los contratos
afectados.

Para una evaluación concreta, registra la versión de la cadena de
herramientas, el destino, el modo de ejecución y la configuración; ejercita
las rutas de éxito y de fallo del programa en esa configuración. Verifica
tanto la salida observable y el comportamiento de los recursos como el
código de salida del proceso. Mantén esas comprobaciones junto con la
aplicación para poder evaluar cambios en la cadena de herramientas frente a
los mismos requisitos.

La fiabilidad industrial es el objetivo de ingeniería de la plataforma. La
preparación es una propiedad de una configuración admitida y una carga de
trabajo validada, con límites explícitos y evidencia detrás de las
garantías de las que dependes.
