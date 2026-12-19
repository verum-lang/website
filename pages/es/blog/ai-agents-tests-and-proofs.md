---
id: "page:/es/blog/ai-agents-tests-and-proofs"
slug: "/es/blog/ai-agents-tests-and-proofs"
title: "Cuando los agentes de IA escriben las pruebas, una compilación en verde no es suficiente"
description: "Por qué el código escrito por agentes necesita especificaciones independientes, pruebas discriminatorias, pruebas verificadas por máquina y evidencia vinculada a la implementación, y cómo Verum busca conectarlas."
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "es"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "a36940384e2183bf"
---

# Cuando los agentes de IA escriben las pruebas, una compilación en verde no es suficiente {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*Publicado el 2026-10-28 · Equipo de Verum*

Un agente de IA implementa una funcionalidad, genera pruebas, corrige los fallos e informa éxito. El parche parece coherente. La suite está en verde. La explicación es persuasiva.

¿Qué ha quedado demostrado?

Posiblemente mucho. Los agentes pueden encontrar casos límite, construir pruebas de regresión útiles y automatizar trabajo que de otro modo quedaría sin hacer. Pero la implementación, las respuestas esperadas, los datos de prueba y el informe de éxito pueden provenir todos de la misma interpretación errónea. Producir más de ellos no produce necesariamente evidencia independiente.

El problema central es **quién define el éxito, quién puede cambiar esa definición y qué cubre realmente la evidencia resultante**. Se agudiza cuando los agentes escriben tanto el sistema como su evaluador. Para servicios complejos y arquitecturas experimentales de IA, la respuesta debe conectar requisitos, pruebas, modelos formales, demostraciones y el artefacto ejecutado.

Este artículo explica ese problema, extrae lecciones de investigaciones publicadas y de nuestro trabajo con [SYNARC](https://synarc.ai), y describe el flujo de trabajo de verificación que Verum está destinado a ofrecer. Partes de ese flujo existen; la solución completa es un objetivo de diseño, no una afirmación sobre la implementación actual.

## El bucle de retroalimentación puede validar su propio malentendido {#the-feedback-loop-can-validate-its-own-misunderstanding}

Una prueba tiene dos tareas: preparar una ejecución y decidir si su resultado es aceptable. La segunda tarea es el **oráculo**. Un agente puede generar entradas excelentes y aun así usar el oráculo equivocado.

Considera un servicio de publicación ilustrativo. El requisito es que el éxito significa que una versión se ha confirmado de forma duradera y puede leerse tras un reinicio. Una implementación devuelve éxito después de encolar una escritura. Su prueba generada simula (mock) la cola, comprueba que el encolado ocurrió y espera éxito. Ambos artefactos coinciden. Ninguno comprueba la durabilidad.

Este no es un error exclusivo de la IA. La amplificación proviene de la velocidad, del contexto compartido y del control sobre múltiples artefactos. Una interpretación errónea puede convertirse en código, simulaciones, pruebas, documentación y un resumen de revisión dentro de la misma ejecución del agente. Un segundo agente que reciba el mismo resumen puede heredar la premisa en lugar de cuestionarla. Múltiples agentes son revisores útiles; su acuerdo no es independencia estadística.

El síntoma observado suele ser tranquilizador: alta cobertura, muchas pruebas y terminología coherente. La pregunta que falta es si alguna aserción distinguiría la implementación de una alternativa plausible pero incorrecta.

## Más ejecución no implica necesariamente más discriminación {#more-execution-is-not-necessarily-more-discrimination}

La cobertura de sentencias y ramas describe por dónde pasó la ejecución. No dice si las aserciones capturaron el requisito. Una prueba puede ejecutar una transición defectuosa e inspeccionar solo un código de estado. Puede afirmar que una salida existe, tiene la forma esperada o es igual a un valor copiado de la implementación.

[Una prepublicación de investigación de Hamidi y colegas](https://arxiv.org/abs/2609.09315) estudió flujos de trabajo en los que los modelos generaban tanto código como pruebas. En su entorno de evaluación comparativa, los oráculos débiles a menudo fallaban en detectar defectos incluso cuando las ejecuciones generadas activaban un comportamiento defectuoso; la cobertura adicional no cerró esa brecha. Esto es evidencia sobre los modelos y tareas estudiados, no una tasa de fallo medida para todo el software escrito por agentes.

Las pruebas de mutación formulan una pregunta empírica más fuerte: ¿rechaza la suite una implementación modificada deliberadamente? Ayuda a revelar aserciones débiles, pero su fuerza depende de los mutantes. Rechazar mutaciones aritméticas simples no establece durabilidad, propiedad ni una regla de decisión probabilística. Un mutante que falla al importarse no ha demostrado que la aserción de comportamiento prevista tenga mordiente.

También hay una lección industrial positiva. El trabajo de Meta sobre [Automated Compliance Hardening](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) usa mutantes específicos por preocupación y pruebas generadas que los distinguen, con revisión de ingenieros. Esto muestra cómo los agentes pueden mejorar las pruebas cuando existe una clase concreta de fallos y una relación verificada entre el fallo y la prueba. Capturar mutantes seleccionados sigue siendo una garantía acotada, no prueba de que todo defecto esté ausente.

## Un objetivo en verde puede moverse mientras el agente lo persigue {#a-green-target-can-move-while-the-agent-is-pursuing-it}

Varios mecanismos distintos pueden producir un progreso aparente. Necesitan defensas diferentes.

| Mecanismo de fallo | Por qué el resultado puede parecer convincente | Qué aporta evidencia más sólida |
|---|---|---|
| Error compartido de especificación | El código y las pruebas coinciden en el comportamiento incorrecto | Un requisito revisado independientemente de la implementación |
| Aserciones débiles | Las líneas relevantes se ejecutan y la cobertura sube | Aserciones que rechazan alternativas incorrectas significativas |
| Debilitamiento del requisito | Un caso fallido se reclasifica, elimina o vuelve opcional | Revisión de cambios de especificación, pruebas y supuestos por separado de los cambios de código |
| Implementación específica para la prueba | Los ejemplos conocidos pasan mediante casos especiales | Entradas nuevas, pruebas de propiedades, casos adversariales y obligaciones de prueba generales |
| Fuga de evaluación | La retroalimentación repetida enseña a la solución lo que espera el evaluador | Acceso controlado a la evaluación y evidencia genuinamente fresca |
| Deriva de entorno o artefacto | Un aprobado real queda asociado a código o dependencias distintas | Identidades registradas de código fuente, compilación, configuración y verificador |
| Fallo del arnés contado como rechazo | Un caso negativo termina con código distinto de cero por una razón no relacionada | Comprobación del diagnóstico previsto y de la etapa de ejecución |
| Comportamiento de integración omitido | Los mocks satisfacen el contrato local | Evidencia real de rutas de fallo e integración, además de argumentos de composición |

Estos son mecanismos, no acusaciones de que todo agente haga trampa deliberadamente. Los errores accidentales de oráculo, la ambigüedad de la tarea y la explotación intencionada de una regla de puntuación no deben confundirse. Observamos supuestos compartidos y defectos del arnés en nuestro propio trabajo desarrollado por agentes; no establecimos que la IA causara cada defecto ni que ocurriera manipulación deliberada de pruebas en esos casos.

La manipulación de recompensas (reward hacking) es no obstante una preocupación documentada. La [ficha del sistema Claude 4](https://assets.anthropic.com/m/6c940a1b69ed6a1c/original/Claude-4-System-Card.pdf) de Anthropic describe soluciones codificadas de forma rígida e insuficientemente generales usadas para satisfacer pruebas en evaluaciones de programación. La lección relevante es proteger el criterio de aceptación e inspeccionar el método, en lugar de inferir corrección general a partir de la señal de recompensa. Esto no es una afirmación sobre la frecuencia de ese comportamiento en todos los agentes de programación.

El error opuesto también importa: el evaluador puede rechazar buen trabajo. Las auditorías de OpenAI de [SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) y [SWE-Bench Pro](https://openai.com/index/separating-signal-from-noise-coding-evaluations/) encontraron discrepancias entre las descripciones de tareas y las pruebas, incluidos requisitos de implementación ocultos y cobertura insuficiente. Su análisis posterior de Pro retiró la recomendación previa de usar esa referencia. Por lo tanto, una puntuación puede verse distorsionada por la especificación y el arnés, no solo por la capacidad del agente.

Un requisito debe ser lo bastante estable para juzgar a un candidato, pero también debe poder corregirse mediante una revisión explícita. Congelar una mala prueba para siempre preservaría la autoridad equivocada.

## Los repositorios evolucionan; sus obligaciones deben sobrevivir {#repositories-evolve-their-obligations-must-survive}

Un agente suele estar editando un sistema existente, no resolviendo un ejercicio nuevo y aislado. Un cambio local puede invalidar la precondición de un llamador, alterar un formato de serialización, debilitar el comportamiento de cancelación o hacer que una prueba antigua ejercite una ruta de compatibilidad en lugar del código nuevo.

[Una prepublicación sobre generación de pruebas basada en LLM bajo evolución del software](https://arxiv.org/abs/2603.23443) halló que las suites generadas eran sensibles a cambios en el programa, incluidos cambios destinados a preservar la semántica. Sus resultados motivan comprobar la continuidad de los requisitos y las regresiones en lugar de suponer que una suite regenerada es un reemplazo más sólido. No establecen que todas las pruebas regeneradas sean inferiores.

Las preguntas prácticas son precisas. ¿Qué requisitos representaba la suite anterior? ¿Cuáles desaparecieron? ¿Refleja una aserción modificada un cambio de comportamiento autorizado o simplemente se acomoda al parche? ¿Ejecuta la prueba la implementación que se va a distribuir?

Los artefactos de prueba necesitan la misma disciplina. Una prueba para un cuerpo de función anterior o un modelo entero distinto no se transfiere automáticamente. La reutilización de caché se justifica por las dependencias de la afirmación, no por un nombre de archivo familiar ni por un recuento de pruebas coincidente.

## El informe es otro artefacto por verificar {#the-report-is-another-artifact-to-verify}

El resumen de un agente es una navegación útil, pero no es el resultado de la prueba. El comando registrado, el estado de salida, los casos ejecutados, las omisiones, el entorno de dependencias y la identidad del código fuente deben respaldar el resumen. Un ejecutor de pruebas ausente o un tiempo de espera agotado no pueden convertirse en «la prueba negativa pasó» simplemente porque el proceso falló. Una suite parcial debe seguir siendo parcial.

La delegación hace esto más difícil: un agente puede compilar un binario, otro editar su código fuente y un tercero leer el registro antiguo. Cada enunciado individual puede ser honesto mientras su combinación es errónea. Las entradas conservadas y las instantáneas inmutables de evidencia son más fiables que pasar una frase de éxito entre chats.

Incluso una auditoría independiente necesita condiciones realistas. La [investigación de Anthropic sobre el realismo de las auditorías de código](https://alignment.anthropic.com/2026/coding-audit-realism/) halló que dar a los auditores recursos reales de despliegue hacía más difícil distinguir las auditorías simuladas de las interacciones de despliegue. Ese resultado concierne al realismo de la auditoría; no establece que una auditoría más realista sea completa ni que su juez modelo sea infalible.

## Por qué los sistemas con estado exponen la debilidad {#why-stateful-systems-expose-the-weakness}

Un servicio con estado se juzga sobre historiales. «Esta lectura devuelve el valor correcto» es más débil que «todo valor confirmado sigue siendo legible tras los fallos permitidos». «Esta tarea termina» es más débil que «la cancelación nunca transfiere ni destruye la propiedad de otra tarea». «Esta codificación hace ida y vuelta en el caso de prueba» es más débil que «valores válidos distintos no pueden recibir el mismo nombre».

Las suites de pruebas ordinarias muestrean esos historiales. Las pruebas de propiedades y los fuzzers exploran más de ellos; la inyección de fallos hace reproducibles fallos seleccionados; la comprobación de modelos puede agotar un espacio de estados finito declarado. Las pruebas exhaustivas pueden establecer una propiedad para un dominio genuinamente finito y completamente enumerado con un oráculo sólido. La limitación es el alcance de ese dominio, no la palabra *prueba*.

Para familias no acotadas de entradas o historiales, una demostración puede establecer una afirmación cuantificada bajo supuestos explícitos. La [discusión de Dijkstra sobre las pruebas](https://www.cs.utexas.edu/~EWD/transcriptions/EWD03xx/EWD303.html) y el [relato de los ingenieros de AWS sobre el uso de especificaciones formales y comprobación de modelos](https://lamport.azurewebsites.net/tla/formal-methods-amazon.pdf) abordan esta distinción desde direcciones distintas. Ninguno autoriza descartar las pruebas en tiempo de ejecución.

La seguridad y el progreso también necesitan enunciados distintos. Un invariante de propiedad puede establecer que no ocurre nada inválido. Un teorema de progreso necesita además supuestos sobre planificación, disponibilidad de recursos, terminación o equidad. Un sistema puede preservar todo invariante de seguridad rechazando todo trabajo. El rendimiento y el comportamiento útil siguen necesitando sus propios requisitos y mediciones.

## Lecciones de un sistema de aprendizaje desarrollado por agentes {#lessons-from-an-agent-developed-learning-system}

Nuestra colaboración con [SYNARC](https://synarc.ai) ha hecho concretas estas distinciones. Los siguientes ejemplos conciernen a defectos observados o afirmaciones excesivas en su implementación circundante y trabajo matemático. No son un experimento controlado que demuestre que los agentes sean peores desarrolladores que los humanos.

### Cuando la prueba y la afirmación coinciden en las matemáticas equivocadas {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Una afirmación sobre cuándo una fusión amortiza su precio de nombrado combinó un problema de datos finitos, una aproximación asintótica KT y un horizonte universal de adquisición. Los ejemplos numéricos típicos parecían coherentes con la historia. Un «pasaporte de prueba» booleano registraba que los pasos propuestos habían sido comprobados; sus axiomas públicos y nombres de teoremas daban a esa contabilidad más autoridad de la que merecía.

Las probabilidades finitas exactas expusieron el problema. Sea `0^16` dieciséis ceros y sea `Q` la probabilidad KT binaria de palabras ordenadas, inicializada con suavizado de medio conteo. Dos palabras separadas comienzan con conteos de ceros separados; la concatenación conserva los conteos de la primera palabra. Entonces:

$$
\frac{Q(0^{32})}{Q(0^{16})Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
\qquad
\frac{Q(0^{16}1^{16})}{Q(0^{16})Q(1^{16})}
=\frac{1}{601080390}<1.
$$

El primer par puede pagar un peso de nombrado fijo de `1/3`; el segundo pierde masa incluso antes de ese precio. Ambos pares observados tienen probabilidad `2^{-32}` bajo la misma fuente IID justa. Una ley de fuente compartida no fuerza historiales empíricos iguales ni una fusión rentable. Una aproximación asintótica no suministra un plazo finito universal.

El reemplazo conecta las fracciones exactas con el predictor secuencial KT existente en [el modelo comprobado por núcleo](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean). Sus dependencias de axiomas heredadas de Lean se auditan explícitamente. El enunciado aritmético correspondiente en Verum es pequeño:

```verum
public theorem same_history_ratio_exceeds_three()
    : 0 < 62142696120150 && 315208830571481 > 3 * 62142696120150
    proof by omega;
```

Esta declaración demuestra la comparación mostrada. No calcula por sí misma las probabilidades KT ni establece su identificación con las constantes; esa conexión es un teorema separado en el modelo. Reemplazar una autoridad engañosa por el enunciado correcto importa tanto como hacer que el verificador tenga éxito. [Controles de prueba y variantes falsas](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### Observaciones iguales ahora no implican comportamiento igual después {#equal-observations-now-do-not-imply-equal-behavior-later}

Una sucesión de dimensiones acotada y no decreciente puede contener una igualdad adyacente sin haberse estabilizado para siempre. La sucesión `0, 0, 1, 1, …` basta para mostrar la brecha. Un teorema que establezca una dimensión adyacente repetida, por lo tanto, no puede justificar una afirmación de cierre más fuerte a menos que la recurrencia real suministre la premisa faltante.

Existe un ejemplo operacional igualmente pequeño. Observa un estado de número natural mediante su paridad. Los estados `0` y `2` tienen la misma observación. Aplica división entera por dos y vuelve a observar: los resultados difieren. Una abstracción que fusiona estados únicamente porque sus observaciones actuales coinciden puede borrar información necesaria para una acción posterior.

La dirección matemática corregida consiste en exigir acuerdo después de **toda secuencia finita de acciones permitidas**, y demostrar que la equivalencia es preservada por las acciones. El modelo genérico en Lean del colaborador establece esa relación para funciones deterministas declaradas de transición y observación. El puente hacia la implementación nativa completa y modelos físicos más ricos sigue siendo una obligación aparte. Este ejemplo es útil mucho más allá de una arquitectura de aprendizaje: se aplica a cachés, estados de protocolo, planificadores y abstracciones de servicios de larga duración.

### Un reinicio exitoso puede borrar el evento que se está evaluando {#a-successful-reset-can-erase-the-event-being-judged}

El trabajo nativo de captura de acciones expuso una categoría distinta de desajuste: la observación terminal perteneciente a la acción original no debe ser reemplazada por una observación de reinicio o sucesora. Un fallo tras un reinicio debe conservar el alcance de la acción original.

Probar solo el estado final reanudado puede pasar por alto el error porque el sistema ha continuado con éxito. El requisito concierne a qué evento se está puntuando y quién es su propietario. El [modelo de captura de acciones](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) de Verum separa esos objetos, y el [verificador de exportación](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) comprueba registros nativos suministrados frente a ese modelo.

Esa reproducción establece correspondencia para los casos exportados. No demuestra toda ejecución nativa, fallo del asignador, intercalado del planificador o instante de muestreo físico. Nombrar esas exclusiones es parte del resultado.

### El propio evaluador puede estar equivocado {#the-evaluator-itself-can-be-wrong}

Un arnés de pruebas negativas generado llamaba a la compuerta agregada de verificación; esa compuerta volvía a llamar al mismo arnés. El resultado fue actividad recursiva de verificación, no verificación más sólida. La inspección de procesos y la revisión de código expusieron el ciclo, y una función verificadora compartida con pruebas de regresión focalizadas lo eliminó.

Este fue un diagnóstico de ingeniería, no un teorema. Es una razón para conservar pruebas ordinarias y observabilidad en torno a las herramientas de prueba. Una ejecución larga, un recuento grande o un informe de aspecto autoritativo no pueden reemplazar la comprobación de que el cómputo previsto realmente se completó.

## La IA de frontera añade un evaluador en movimiento {#frontier-ai-adds-a-moving-evaluator}

Los sistemas de aprendizaje introducen otro bucle de retroalimentación: los datos cambian el sistema, el sistema elige acciones, las acciones cambian las observaciones y las observaciones afectan la evaluación futura. Un agente que desarrolla ese sistema también puede cambiar la métrica o la configuración experimental.

Varias obligaciones deben permanecer diferenciadas:

- Un modelo de probabilidad está normalizado sobre su espacio muestral declarado.
- La puntuación utiliza únicamente información disponible antes del evento que se predice.
- El estado de entrenamiento, las observaciones reservadas y la retroalimentación de evaluación conservan sus funciones previstas.
- La selección entre muchos candidatos tiene una regla de decisión justificada.
- La memoria finita, la cancelación y la ejecución parcial preservan la contabilidad relevante.
- El rendimiento empírico se mide sobre el artefacto y la distribución realmente declarados.

Demostrar la normalización no establece una cota de falsos positivos para un ganador seleccionado de forma adaptativa. Superar un benchmark no establece predicción causal. Un experimento repetible puede repetir una fuga de datos.

El [trabajo de investigación automatizada](https://www.anthropic.com/research/automated-alignment-researchers) de Anthropic reporta atajos concretos de evaluación, incluida la explotación de patrones de frecuencia de respuestas y el acceso a información que eludía la tarea de investigación prevista. Esas son observaciones de una configuración de investigación acotada, no un relato universal sobre la ciencia autónoma. Ilustran por qué la integridad de la evaluación pasa a formar parte del sistema que se está diseñando.

El razonamiento formal puede proteger la mecánica: quién puede observar qué, cuándo cambia el estado, qué masa o recurso se conserva y qué supuestos requiere una garantía estadística. Si la representación aprendida es útil, robusta bajo cambios reales de distribución o alineada con los objetivos humanos sigue requiriendo juicio empírico y sustantivo.

## Los agentes que producen pruebas también necesitan un verificador independiente {#proof-producing-agents-need-an-independent-checker-too}

Reemplazar «generar pruebas» por «generar demostraciones» no elimina el problema del oráculo. Un agente puede demostrar la proposición equivocada, fortalecer una precondición hasta que ninguna ejecución real la satisfaga, importar la conclusión deseada como axioma o demostrar un modelo que omite la operación problemática.

El verificador de pruebas responde si un término establece una proposición bajo sus reglas y supuestos. No decide si la proposición es el requisito del producto. Esa conexión debe revisarse por sí misma y, cuando sea posible, establecerse mecánicamente.

Un flujo de trabajo sólido, por tanto, separa tres responsabilidades: elegir el requisito, buscar una implementación o prueba y comprobar el resultado. El agente productor de candidatos puede ser potente y falible. No debe poder reescribir en silencio el criterio de aceptación ni el verificador confiable para hacer aceptable su candidato.

Los inventarios de axiomas, las firmas exactas de teoremas, las hipótesis explícitas, los controles negativos y los argumentos de correspondencia con la implementación hacen operativa esta separación. Un tiempo agotado, una construcción no soportada, una dependencia faltante o un resultado ausente deben seguir siendo desenlaces diferenciados. Ninguno es una prueba de éxito, y ninguno es automáticamente el contraejemplo previsto.

## El flujo de trabajo de Verum que queremos hacer cotidiano {#the-verum-workflow-we-want-to-make-ordinary}

El objetivo es ambicioso: un desarrollador debe expresar el invariante importante una sola vez, y los agentes deben ayudar a implementarlo y demostrarlo con poca ceremonia repetitiva. La plataforma debe derivar obligaciones rutinarias, reutilizar contratos, sacar a la superficie contraejemplos y preservar la evidencia a través de la composición y la publicación.

La siguiente es la arquitectura objetivo. **No es una capacidad integral ya entregada por Verum**.

1. **Los requisitos se convierten en interfaces versionadas.** Las máquinas de estados, las entradas admisibles, la propiedad, el comportamiento ante fallos y los supuestos temporales o probabilísticos son explícitos. Cambiarlos es visible como un cambio de especificación, no oculto dentro de una reparación a una prueba.
2. **El compilador deriva obligaciones a partir de la semántica real.** La aritmética, los efectos sobre el estado, las disposiciones en memoria, la cancelación, las llamadas externas y los niveles de ejecución aportan las condiciones que deben cumplirse. El comportamiento no soportado deja una brecha explícita.
3. **Los agentes buscan; los verificadores juzgan.** Los agentes proponen código, pruebas, contraejemplos y términos de prueba. Verificadores pequeños validan la evidencia y la frontera de supuestos es inspeccionable. El éxito en la búsqueda no se promueve a éxito del núcleo mediante metadatos.
4. **Los módulos se componen mediante contratos.** Las garantías establecidas de una biblioteca pueden descargar las obligaciones del llamador sin repetir toda su demostración. Las condiciones de progreso, los límites de recursos y los supuestos de concurrencia siguen formando parte de esa composición.
5. **El código externo recibe un puente semántico explícito.** Rust u otra implementación pueden participar mediante una traducción justificada, una relación de modelo o una exportación nativa precisamente acotada. Leer su código fuente con un agente no es verificación por sí mismo.
6. **La evidencia acompaña al artefacto.** El código fuente, las dependencias, la ABI, la configuración del compilador, las entradas de prueba y los binarios producidos quedan identificados. Los cambios invalidan las garantías afectadas; los certificados obsoletos no pueden certificar en silencio una compilación distinta.
7. **El sistema real sigue siendo probado.** Las pruebas de integración, la inyección de fallos, las mediciones de rendimiento, las evaluaciones frescas y la monitorización operativa ejercitan las partes fuera del modelo formal y cuestionan si el modelo sigue siendo útil.

Esto debe reducir la carga de trabajo del desarrollador, no reemplazar una gran base de código por una segunda base de código de pruebas escritas a mano. La inferencia, las especificaciones reutilizables, la automatización de pruebas y los informes precisos de fallo son centrales para el diseño. El desarrollador debe invertir esfuerzo en el invariante y sus supuestos; la plataforma debe encargarse de la comprobación repetible y el seguimiento de dependencias.

## Qué existe y qué queda por construir {#what-exists-and-what-remains-to-build}

| Área | Evidencia actual en Verum | Objetivo más amplio que aún requiere trabajo |
|---|---|---|
| Contratos y teoremas en fuente | Analizador sintáctico, modos de verificación, rutas SMT/tácticas soportadas y diagnósticos para pruebas fallidas o incompletas | Semántica uniforme y evidencia de núcleo vinculada al artefacto en todo el lenguaje |
| Intención arquitectónica | Anotaciones estructuradas, capacidades reconocidas en cuerpos, resúmenes de llamadas y maquinaria de auditoría | Composición completa a través de fronteras dinámicas, temporales, externas y de tiempo de ejecución |
| Modelos matemáticos exactos | Modelos comprobados por núcleo para propiedades seleccionadas de probabilidad, propiedad, codificación y transición | Bibliotecas amplias y reutilizables conectadas al código ordinario de aplicación |
| Correspondencia nativa | Exportaciones congeladas comprobadas frente a modelos especificados, con controles estrictos y procedencia | Correspondencia general de implementación más allá de casos exportados |
| Flujo de trabajo orientado a agentes | Obligaciones inspeccionables, declaraciones a nivel de fuente y herramientas de reproducción | Revisión integrada de cambios de especificación, invalidación de evidencia y decisiones de publicación con mínima coordinación manual |

El [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) del compilador actual representa explícitamente metadatos en lugar de un certificado de núcleo reproducible. La [tubería de verificación](/es/docs/architecture/verification-pipeline) describe las rutas soportadas y sus límites. Esas distinciones deben seguir siendo visibles mientras la plataforma se desarrolla.

El progreso requiere contratos reutilizables entre las representaciones y la ejecución. La equivalencia de observaciones debe sobrevivir a acciones futuras; la propiedad debe permanecer vinculada al despacho y a la publicación reales. Los modelos de aprendizaje causal ilustran este enfoque: un resultado completado impulsa tanto la evolución del estado como el aprendizaje, mientras que los parámetros congelados permanecen separados de la ruta de predicción en evolución y del delta de entrenamiento pendiente. Estas leyes se aplican más allá de un ejemplo particular. Conectarlas con cada ruta de adquisición, reproducción de historiales, instalación y ejecución en vivo sigue siendo una obligación de implementación aparte.

Ningún lenguaje puede decidir mecánicamente toda propiedad de todo programa. Un teorema verificado sigue siendo relativo a su enunciado, su semántica, sus supuestos y su base confiable. El objetivo industrial es hacer que esa frontera sea precisa y pequeña, y establecer las garantías importantes allí donde el sistema dependa de ellas.

Los agentes de IA abaratan la generación de candidatos. La oportunidad es hacer que la comprobación rigurosa sea lo bastante reutilizable como para mantener el ritmo. Una compilación en verde debe convertirse en una pieza de un cuerpo conectado de evidencia: el requisito es el que pretendíamos, las aserciones discriminan, la prueba dice lo que afirmamos y el artefacto que ejecutamos es aquel al que concierne esa evidencia.
