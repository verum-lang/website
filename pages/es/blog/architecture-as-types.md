---
id: "page:/es/blog/architecture-as-types"
slug: "/es/blog/architecture-as-types"
title: "Arquitectura como tipos: contratos que sobreviven a cambios escritos por agentes"
description: "Un módulo puede seguir estando bien tipado mientras viola la razón por la que existe. Una capa de persistencia puede adquirir una dependencia de red inesperada. Un manejador de peticiones puede devolver éxito antes de que su transacción sea duradera"
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "es"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "4282245282e5d85f"
---

# Arquitectura como tipos: contratos que sobreviven a cambios escritos por agentes {#architecture-as-types-contracts-that-survive-agent-written-changes}

*Publicado el 2026-04-25 · Equipo de Verum*

Un módulo puede seguir estando bien tipado mientras viola la razón por la que existe. Una capa de persistencia puede adquirir una dependencia de red inesperada. Un manejador de peticiones puede devolver éxito antes de que su transacción sea duradera. Una refactorización puede preservar la salida de hoy mientras cambia lo que observa una acción posterior.

Estos son requisitos arquitectónicos. Mantenerlos solo en prosa hace que sea fácil pasarlos por alto, especialmente cuando un agente de IA edita una pequeña parte de un sistema más grande con un contexto incompleto. El Sistema de Tipos Arquitectónicos de Verum, ATS-V, da a esos requisitos una superficie estructurada y la conecta con el análisis y las auditorías del compilador.

La distinción es esencial: **una declaración registra una afirmación; el análisis y la evidencia determinan qué respalda esa afirmación**. Una anotación no puede hacer que un módulo sea correcto simplemente llamándolo teorema.

## Empieza por las preguntas que el sistema debe responder {#start-with-questions-the-system-must-answer}

La arquitectura se vuelve útil para las herramientas cuando se expresa como restricciones concretas. ¿Qué operaciones puede realizar un módulo? ¿Qué recursos pueden cruzar su frontera? ¿Qué debe suministrar quien lo invoca? ¿Qué estados de fallo están permitidos? ¿De qué supuestos depende una prueba?

ATS-V agrupa esta información en un `Shape`. Su vocabulario incluye los siguientes conceptos:

| Concepto | Pregunta de ingeniería |
|---|---|
| Capability | ¿Qué operaciones y recursos están permitidos? |
| Boundary | ¿Qué puede cruzar el borde de un módulo y bajo qué condiciones? |
| Composition | ¿Qué componentes pueden conectarse? |
| Lifecycle | ¿Qué tipo de afirmación se está haciendo y qué tan madura es su evidencia? |
| Foundation | ¿Qué supuestos lógicos o perfil de marco se declaran? |
| Tier | ¿Qué entorno de ejecución se pretende usar? |
| Stratum | ¿Qué clasificación formal se declara? |
| Shape | ¿Cómo se combinan estas declaraciones para el análisis? |

La [referencia de primitivas](/es/docs/architecture-types/primitives) describe los portadores. Las [declaraciones fuente](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) definen la API real. Un vocabulario estructurado hace que los requisitos sean inspeccionables; no convierte en decidible cada propiedad expresada en ese vocabulario.

Una pequeña declaración puede empezar de forma modesta:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition("1.0"),
)
module example.policy;
```

Esto declara un perfil de fundamento, un estrato y un ciclo de vida. No aporta una demostración matemática de un fundamento ni certifica un protocolo de pagos. `Definition` es deliberado: adjuntar `Lifecycle.Theorem(...)` sin la evidencia correspondiente haría una afirmación más fuerte, no crearía esa evidencia.

## Qué comprueba realmente el compilador {#what-the-compiler-actually-checks}

La [fase arquitectónica](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) procesa anotaciones `@arch_module` y emite diagnósticos desde el verificador arquitectónico. También extrae hechos de capacidades reconocidos a partir de los cuerpos de las funciones y los propaga mediante resúmenes de llamadas. Por ello, los grafos de llamadas locales y los resúmenes importados disponibles aportan información más allá del texto de la anotación.

Esta es una dirección importante: las declaraciones deben restringir el comportamiento inferido, en lugar de inventar hechos sobre él. Su cobertura sigue dependiendo de lo que el extractor reconozca, de qué resúmenes estén disponibles y de cómo se representen las llamadas y fronteras. Una lista de capacidades no es un entorno aislado (sandbox) del sistema operativo, y la inferencia estática no es evidencia de que una función externa arbitraria obedezca esa lista.

La severidad de los diagnósticos también importa. El compilador mantiene una afirmación arquitectónica falsa como error cuando el verificador puede demostrar la contradicción. Algunas **obligaciones incumplidas son advertencias**, delegando el juicio estricto a la auditoría arquitectónica y a su política de CI. Los módulos sin anotar no se someten automáticamente a las mismas comprobaciones de declaración. Por lo tanto, una compilación ordinaria exitosa no puede interpretarse como una certificación arquitectónica completa.

Esta separación puede respaldar la adopción gradual sin hacer desaparecer la evidencia faltante. Un equipo debe decidir qué obligaciones bloquean una versión y exigir las comprobaciones correspondientes. Una advertencia que nadie consume es una obligación abierta, incluso cuando la aplicación compila.

## Tres ejes, tres obligaciones distintas {#three-axes-three-different-obligations}

Las capacidades, las propiedades de función y los proveedores de contexto son fáciles de confundir porque todos pueden aparecer cerca de la declaración de una función. Responden preguntas distintas:

| Eje | Pregunta | Ejemplo de una garantía faltante |
|---|---|---|
| Capacidad arquitectónica | ¿Está permitida esta operación aquí? | El permiso para escribir no establece atomicidad |
| Propiedad de función | ¿Qué tipo de cómputo realiza el cuerpo? | Ser pura no establece que una fórmula sea correcta |
| Dependencia de contexto | ¿Qué proveedor debe suministrarse? | Recibir un proveedor de base de datos no establece autorización |

La [referencia de ortogonalidad](/es/docs/architecture-types/orthogonality) explica la distinción. Un diseño robusto usa los ejes en conjunto y añade los contratos que estos no expresan.

Considera una publicación duradera. Declarar acceso a una base de datos y a un almacenamiento de objetos no demuestra que una versión publicada sea legible tras un fallo. El diseño necesita estados para preparación, instalación duradera, confirmación (commit) y visibilidad de lectura. Debe especificar quién es propietario de los datos provisionales, qué transiciones pueden reintentarse y qué ocurre si llega una cancelación entre pasos.

Esa máquina de estados aporta obligaciones que una declaración de capacidad por sí sola no puede expresar. Las pruebas pueden ejercitar caídas en fronteras seleccionadas; una prueba de transición puede establecer un invariante a lo largo de todas las transiciones modeladas; una comprobación de correspondencia nativa puede establecer qué operaciones implementadas las realizan. Cada una responde a una parte distinta del requisito de publicación.

## Las etiquetas de ciclo de vida deben seguir a la evidencia {#lifecycle-labels-must-follow-evidence}

El vocabulario de ciclo de vida de ATS-V distingue definiciones, hipótesis, resultados condicionales, postulados, interpretaciones, teoremas y afirmaciones retractadas. La clasificación asociada Constructivo / Verificable / Ejecutable ayuda a organizar la evidencia esperada en distintos niveles.

Estas etiquetas son útiles solo cuando su interpretación es explícita. Un postulado amplía la frontera de supuestos. Un teorema condicional conserva sus hipótesis. Una definición introduce un objeto. Un testigo ejecutable demuestra un caso. Ninguno se convierte en un teorema matemático universal mediante un cambio de metadatos.

Un modo de fallo concreto es un registro de banderas booleanas como «lema de capital verificado» y «umbral verificado». Demostrar que la conjunción de esas banderas implica una de ellas es lógicamente válido. No dice nada sobre si el lema de capital o el umbral nombrados son verdaderos. La prueba ha certificado la estructura booleana del registro, mientras que un lector puede dar erróneamente crédito a las matemáticas subyacentes.

El remedio consiste en conectar los objetos matemáticos y las proposiciones reales con la evidencia. El [ejemplo finito de KT](/es/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) muestra por qué esto importa en un corpus desarrollado por agentes. Los metadatos de ciclo de vida deben exponer esa distinción, no ocultarla.

## El análisis arquitectónico tiene una frontera de modelo {#architectural-analysis-has-a-model-boundary}

ATS-V incluye análisis para defectos arquitectónicos y maquinaria adicional para relaciones temporales, contrafactuales y de refactorización. Son formas útiles de formular preguntas precisas sobre un modelo declarado.

Un registro temporal puede representar un observador, un evento o un ordenamiento. No establece que un evento en producción ocurriera en el instante físico registrado. Un evaluador contrafactual puede comparar alternativas modeladas. No ejecuta cada despliegue alternativo. Un analizador puede reconocer un patrón de refactorización y sus obligaciones declaradas de preservación. Reconocer el patrón no es una prueba de que un código fuente arbitrario preserve todo el comportamiento observable.

Esta frontera es particularmente importante para los agentes de IA. Un agente puede producir metadatos plausibles para todos estos conceptos. El resultado importante es la evidencia obtenida del modelo verificado y su conexión con la implementación, no el volumen de anotaciones generadas.

Para sistemas con estado, la preservación suele tener una forma temporal: los estados equivalentes deben seguir siendo equivalentes después de cada acción permitida. La igualdad de salida en el instante actual es más débil. Esos requisitos pertenecen a la semántica de transición y a las obligaciones de prueba, junto con las declaraciones arquitectónicas que los hacen descubribles.

## Los informes de auditoría son evidencia estructurada, no un veredicto general {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Comandos como `verum audit --bundle` recopilan resultados de las compuertas configuradas. Un consumidor debe inspeccionar qué compuertas se ejecutaron, qué comprobaron, qué artefactos utilizaron y qué resultados faltaron, no estuvieron disponibles o fueron condicionales. Un resumen booleano no puede ampliar el alcance de las comprobaciones subyacentes.

Un registro de auditoría útil conecta:

1. El requisito declarado y su enunciado formal.
2. Los supuestos, la semántica respaldada y las obligaciones sin resolver.
3. Las identidades del código fuente, las dependencias, la configuración y los artefactos.
4. El verificador, su resultado y cualquier prueba reproducible.
5. La correspondencia con la implementación y la evidencia en tiempo de ejecución cuando sea necesario.

Esta es una disciplina de revisión, no una promesa de que toda exportación de auditoría actual ya proporcione esa cadena completa. El [protocolo de auditoría](/es/docs/architecture-types/audit-protocol) y la [tubería de verificación](/es/docs/architecture/verification-pipeline) describen utilidades individuales. La política de publicación debe basarse en su alcance real.

Una firma puede preservar la procedencia de un informe sin hacer verdaderas sus afirmaciones. Repetir la misma comprobación puede confirmar la reproducibilidad sin añadir una especificación independiente. Ejecutar varios agentes puede mejorar la revisión mientras deja intacto un supuesto compartido. La independencia proviene de la evidencia y del método, no simplemente del número de participantes.

## La dirección: menos anotaciones, correspondencia más sólida {#the-direction-less-annotation-stronger-correspondence}

La experiencia de desarrollo deseada consiste en enunciar la intención arquitectónica en una frontera significativa y hacer que la plataforma derive las obligaciones rutinarias. Los resúmenes del grafo de llamadas deben componerse; los contratos reutilizables deben evitar código repetitivo; los cambios deben invalidar solo la evidencia a la que afectan; los diagnósticos deben mostrar un contraejemplo o la premisa exacta que falta.

Para un cambio escrito por un agente, la revisión debe facilitar ver si el agente modificó la implementación, debilitó el requisito, añadió un supuesto o eludió una comprobación. Son operaciones distintas y deben permanecer diferenciables incluso cuando todas producen código sintácticamente válido.

Verum cuenta con piezas de este flujo de trabajo: declaraciones arquitectónicas estructuradas, análisis de cuerpos, comprobación de contratos y teoremas, metadatos explícitos de prueba y reproducción externa acotada. La inferencia completa a través de fronteras arbitrarias de lenguaje y código externo, la correspondencia temporal integral y una cadena automática de pruebas vinculada al artefacto siguen siendo objetivos más amplios.

La arquitectura como tipos tiene éxito cuando un requisito sigue siendo exigible a través de una refactorización ordinaria, un parche generado, una transformación del compilador y una publicación. Los diagramas, las discusiones de diseño, las pruebas y el criterio operativo siguen importando. La contribución del lenguaje es hacer que una mayor parte de sus conclusiones sea precisa, reutilizable y difícil de descartar en silencio.
