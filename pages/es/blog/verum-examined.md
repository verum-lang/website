---
id: "page:/es/blog/verum-examined"
slug: "/es/blog/verum-examined"
title: "Verum, bajo examen: hacer comprobable la intención del programa"
description: "Los agentes de IA facilitan producir código, pruebas y explicaciones juntos. También facilitan que el mismo malentendido aparezca en los tres. Una explicación convincente y un conjunto de pruebas en verde"
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "es"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9026aa5a4b5bc8a"
---

# Verum, bajo examen: hacer comprobable la intención del programa {#verum-examined-making-program-intent-checkable}

*Publicado el 2026-04-17 · Equipo de Verum*

Los agentes de IA facilitan producir código, pruebas y explicaciones juntos. También facilitan que el mismo malentendido aparezca en los tres. Una explicación convincente y un conjunto de pruebas en verde pueden coincidir con una implementación mientras discrepan del requisito.

Verum es una plataforma de lenguaje en desarrollo en torno a una respuesta práctica: expresar una mayor parte de la intención de un programa en formas que las herramientas puedan comprobar y hacer explícita la solidez de cada resultado. La programación de sistemas, los contratos, las declaraciones de teoremas, el análisis arquitectónico y la reproducción de pruebas pertenecen a un flujo de trabajo conectado.

Esa es la dirección de la plataforma. No es una afirmación de que todo programa en Verum, operación de la biblioteca estándar, backend o corpus matemático ya esté verificado. Comprender Verum significa comprender tanto sus mecanismos como las fronteras entre ellos.

## Una superficie lingüística que expone la intención {#a-language-surface-that-exposes-intent}

Verum utiliza registros, variantes, protocolos, funciones, módulos y dependencias explícitas. Un registro se introduce con `type … is`, una implementación de protocolo con `implement` y una dependencia de módulo con `mount`. Los atributos en tiempo de compilación usan `@`; no existe un sufijo de invocación de macros al estilo de Rust.

La [gramática](https://github.com/verum-lang/verum/blob/main/grammar/verum.ebnf) es la referencia sintáctica. Es más precisa que el lema de que Verum solo tiene tres palabras clave: `let`, `fn` e `is` forman el vocabulario núcleo, pero hay palabras de control de flujo y otras adicionales reservadas en posiciones concretas. Una grafía familiar de otro lenguaje no es automáticamente Verum válido.

El principio de diseño es la honestidad semántica. Un nombre debe explicar un concepto; una anotación debe crear una obligación trazable; un diagnóstico debe indicar qué falló. Este es un estándar frente al cual debe probarse la implementación, no una garantía obtenida por nombrar el principio.

## Los tipos y contratos hacen inspeccionables los requisitos {#types-and-contracts-make-requirements-inspectable}

Un refinamiento añade un predicado a un tipo. Por ejemplo, un valor de puerto puede llevar consigo su rango permitido:

```verum
type Port is Int { 1 <= self && self <= 65535 };

fn preserve_port(port: Port) -> Port {
    port
}
```

El paso útil es trasladar el rango desde comentarios dispersos hacia una API. Que una obligación particular se descargue depende del modo de verificación, del fragmento de expresión soportado y de la ruta de prueba implicada. Un predicado arbitrario sobre una colección, una llamada externa o una función recursiva no se vuelve decidible por aparecer entre llaves.

Verum también cuenta con contratos `requires` y `ensures`, declaraciones de teoremas y tácticas como `omega`, `simp` y `auto`. Estos ofrecen distintas formas de expresar y descargar obligaciones. Los nombres de las tácticas describen una interfaz de usuario; no implican algoritmos ni completitud idénticos a los de tácticas con nombres similares en otro demostrador. Consulta [reflexión de refinamientos](/es/docs/verification/refinement-reflection) para conocer la conexión soportada entre cuerpos de funciones y expresiones lógicas.

Para código de sistemas, la interpretación aritmética importa. Un teorema sobre enteros matemáticos no establece automáticamente el comportamiento de una operación de máquina de ancho fijo. El desbordamiento, el signo, el truncamiento y el backend seleccionado deben figurar en la semántica relevante. Del mismo modo, una aserción sobre un montículo (heap) necesita semántica de propiedad y disposición en memoria, no solo una dirección entera.

## Los resultados de verificación tienen significados distintos {#verification-results-have-different-meanings}

Verum admite estrategias de verificación que incluyen `runtime`, `static`, `formal`, `thorough` y `certified`. La [tubería de verificación](/es/docs/architecture/verification-pipeline) describe su implementación y las rutas soportadas. La selección de estrategia es una petición para un tipo de comprobación; un nombre que suene más fuerte no es evidencia de que cada obligación solicitada fuera atendida.

Tres distinciones importan en la práctica:

| Resultado | Qué establece | Qué aún necesita evidencia |
|---|---|---|
| Un archivo fuente se analiza sintácticamente y pasa la verificación de tipos | El programa aceptado satisface las comprobaciones que se ejecutaron | Su comportamiento previsto, contratos omitidos y rutas de ejecución |
| Una táctica descarga una proposición | La meta declarada se deduce mediante esa ruta de búsqueda de prueba y sus supuestos | Un certificado reproducible y correspondencia con el requisito previsto |
| Un núcleo acepta un artefacto de prueba | La proposición codificada se deduce bajo ese núcleo y esa frontera de axiomas | Que la proposición modele la implementación y el artefacto desplegado |

El propio compilador hace esta distinción: [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) es metadato de verificación, no un certificado de núcleo reproducible. Una prueba de teorema escrita que falla es un error de compilación en la ruta de pruebas con SMT habilitado; una prueba admitida conlleva una advertencia de prueba incompleta. Esos resultados deben permanecer diferenciables en la política de publicación.

La reproducción externa proporciona otra frontera útil. Los modelos en Lean de Verum incluyen leyes exactas de probabilidad finita, transiciones de estado, relaciones de propiedad y codificaciones inyectivas. Algunos tienen adaptadores que comparan exportaciones nativas congeladas con el modelo. Ese es trabajo concreto de verificación, pero ni un formato de exportación ni una reproducción finita exitosa demuestran la corrección arbitraria del código fuente al código máquina. Consulta [comprobación diferencial de tres núcleos](/es/docs/architecture/three-kernel-differential) para una distinción relacionada: implementaciones independientes pueden exponer discrepancias, mientras que el acuerdo por sí solo no demuestra que una especificación compartida sea correcta.

## La seguridad de memoria tiene un modelo de costos explícito {#memory-safety-has-an-explicit-cost-model}

El vocabulario de referencias de Verum separa tres opciones:

| Forma de referencia | Disciplina prevista |
|---|---|
| `&T`, `&mut T` | Referencias generacionales basadas en capacidades (CBGR), con validación en tiempo de ejecución cuando sea necesario |
| `&checked T` | Una referencia cuyas condiciones de seguridad requeridas son establecidas por el análisis del compilador |
| `&unsafe T` | Responsabilidad explícita de la seguridad fuera de esas garantías automáticas |

Las identidades generacionales ayudan a detectar referencias obsoletas; las capacidades describen operaciones permitidas. El análisis del compilador puede eliminar comprobaciones cuando se establecen las condiciones necesarias. Esta es una compensación de ingeniería entre razonamiento estático, comprobación en tiempo de ejecución y fronteras inseguras explícitas.

No tiene sentido asignar un único costo universal en nanosegundos a una forma de referencia. El resultado depende del objetivo, la optimización, el patrón de acceso, la instrumentación y qué comprobaciones permanecen realmente. Tampoco la presencia de un tipo CBGR demuestra que toda intrínseca productora de punteros, llamada externa o reducción AOT preserve su representación. La [referencia de seguridad de memoria](/es/docs/language/cbgr) y las pruebas específicas de backend son los lugares adecuados para evaluar un uso concreto.

## Las dependencias, el cómputo y la arquitectura responden preguntas distintas {#dependencies-computation-and-architecture-answer-different-questions}

Una cláusula `using [...]` describe los proveedores de contexto que necesita una función. Las propiedades computacionales de una función describen aspectos de su cómputo. Las capacidades arquitectónicas describen operaciones y fronteras permitidas. Están relacionadas, pero una no puede sustituir a otra.

Por ejemplo, inyectar un proveedor de base de datos indica de dónde obtiene una operación una dependencia. No establece autorización, atomicidad transaccional ni cancelación segura. Una declaración arquitectónica puede hacer visibles esas obligaciones; un contrato o modelo de transición debe describir el comportamiento relevante; la implementación y sus rutas de fallo deben satisfacerlo.

El lenguaje y la biblioteca estándar contienen maquinaria de concurrencia, cancelación, supervisión y entorno de ejecución. Su existencia es útil, pero una declaración o estructura de datos en tiempo de ejecución no es una prueba de tolerancia a fallos. Un servicio aún necesita validación de planificación, agotamiento de recursos, E/S parcial, apagado y recuperación en su ruta de ejecución elegida. Consulta [arquitectura como tipos](/es/blog/architecture-as-types) para ver cómo deben interactuar las declaraciones y la evidencia.

## Una arquitectura de compilación, ejecuciones validadas por separado {#one-compilation-architecture-separately-validated-executions}

Verum es VBC-first: la tubería principal de compilación produce VBC (Verum Bytecode), que se interpreta o se reduce mediante el backend nativo. Compartir el front end reduce la maquinaria duplicada del lenguaje. No hace que la implementación del intérprete y la de AOT sean equivalentes por construcción.

Cada operación aún necesita una representación, despacho, comportamiento ante fallos e interacción con la plataforma coherentes. Las pruebas diferenciales, las comprobaciones de contrato de intrínsecas y los rechazos explícitos para operaciones no soportadas ayudan a detectar divergencias. Una prueba exitosa en el intérprete es evidencia sobre esa ejecución; una afirmación nativa necesita su propia ejecución o un argumento de correspondencia justificado. La [tubería de compilación](/es/docs/architecture/compilation-pipeline) explica esta división.

La biblioteca estándar está escrita en gran medida en Verum y llama a intrínsecas de tiempo de ejecución e interfaces de plataforma. El requisito estricto de **sin libc (zero-libc) se aplica a los artefactos AOT generados**, sujeto a la excepción documentada de la ABI del sistema de macOS. La CLI del anfitrión y el intérprete pueden usar bibliotecas base del sistema operativo y tienen un requisito aparte de portabilidad en sistemas limpios. La [referencia sin libc](/es/docs/architecture/no-libc-architecture) registra brechas de implementación y comprobaciones de artefactos; una política a nivel de código fuente no sustituye la inspección de un binario producido.

## Los paquetes y fundamentos necesitan una frontera de confianza auditable {#packages-and-foundations-need-an-auditable-trust-boundary}

Un `cog` es la unidad de paquete de Verum. Empaquetar código junto con metadatos de tipos, procedencia, firmas y artefactos de prueba forma parte de la dirección de la plataforma. Estas piezas establecen propiedades distintas: una firma puede autenticar un artefacto, mientras que una prueba concierne a una proposición. Ninguna establece la otra.

Del mismo modo, una anotación de marco registra una dependencia lógica; no demuestra las matemáticas citadas. Un corpus de pruebas debe exponer sus supuestos, enunciados de teoremas verificados, obligaciones sin resolver y resultados de reproducción. Soportar construcciones dependientes o cúbicas, perfiles de fundamentos arquitectónicos o un destino de exportación externo no certifica todo un marco matemático ni toda traducción entre fundamentos.

La pregunta relevante para un consumidor es específica: ¿qué enunciado se comprobó, bajo qué axiomas, mediante qué verificador y frente a qué artefacto? La [guía de corpus de pruebas](/es/docs/verification/proof-corpora) y la [discusión sobre el núcleo confiable](/es/docs/verification/trusted-kernel) de Verum deben leerse con esa pregunta en mente.

## La plataforma que estamos construyendo {#the-platform-we-are-building}

El objetivo es permitir que un desarrollador enuncie un invariante una sola vez y lo reutilice en la implementación, las pruebas, la demostración, la optimización y la distribución. Los agentes de IA pueden entonces proponer candidatos de código y prueba mientras obligaciones comprobadas mecánicamente restringen qué cuenta como completado.

Hacer que esto sea productivo requiere algo más que añadir sintaxis de teoremas. Requiere bibliotecas útiles de contratos, modelos exactos de efectos sobre el estado del programa, diagnósticos fiables, comprobación incremental asequible y correspondencia entre las pruebas y el código ejecutado. Esas son responsabilidades activas de implementación.

Verum debe ganarse la confianza haciendo que su evidencia sea inspeccionable y sus garantías faltantes visibles. El [recorrido por el lenguaje](/es/docs/getting-started/tour) presenta la superficie; [por qué una compilación en verde es insuficiente cuando los agentes escriben las pruebas](/es/blog/ai-agents-tests-and-proofs) explica el flujo de trabajo de verificación hacia el cual trabaja esta plataforma.
