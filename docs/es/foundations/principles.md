---
sidebar_position: 1
title: Principios de ingeniería
description: "Los principios de ingeniería que dan forma a cada decisión en Verum: pagar solo por lo que se usa, honestidad semántica, cierre en tres ejes, ausencia de entorno de ejecución oculto y los principios que permiten que una misma fuente abarque desde firmware de microcontroladores hasta corpus de teoremas verificados."
locale: "es"
canonicalId: "foundations/principles"
canonicalSha256: "ef29d40bbe8675e8"
slug: "/es/docs/foundations/principles"
---

# Principios de ingeniería {#engineering-principles}

Verum es un lenguaje de sistemas multipropósito y máximamente expresivo.
Sus principios se enuncian como **restricciones** — leyes de ingeniería
que trazan una línea y tienen una consecuencia concreta en la gramática,
el sistema de tipos, el modelo de memoria, el entorno de ejecución y la cadena de herramientas.
Ninguno de ellos es una preferencia estilística. Cada uno es lo que hace que
el lenguaje escale entre firmware embebido, código de aplicación,
ingeniería de corrección y matemática pura — todo desde el
mismo código fuente.

Los principios se componen. Eliminar cualquiera de ellos cambia el
lenguaje; debilitar cualquiera de ellos desplaza a la audiencia. Se
enuncian aquí en el orden en que un lector los encuentra mientras
escribe código.

## 1. Pague solo por lo que usa {#1-pay-only-for-what-you-use}

La disciplina de costos definitoria de un lenguaje de sistemas es *¿qué cuesta
esta construcción cuando no la uso?* La respuesta de Verum es
**cero, por construcción, en cada capa**.

- Una función sin anotaciones ejecuta el mismo código máquina que
  ejecutaría la función equivalente en C / Rust / Zig. No hay
  comprobación oculta en tiempo de ejecución, ni asignación en la sombra, ni maquinaria
  implícita de excepciones, ni pausa de recolector de basura.
- Un tipo de refinamiento compila a una obligación en tiempo de compilación y
  se borra en tiempo de ejecución. El entorno de ejecución ve el tipo subyacente desnudo.
- Una declaración de capacidad compila a disciplina del verificador de tipos
  y se borra en tiempo de ejecución. El binario no transporta metadatos
  arquitectónicos salvo que opte explícitamente por ello.
- Una cláusula `using [Logger]` se resuelve mediante verificación de tipos de inyección
  de dependencias (DI) en tiempo de compilación; el costo en tiempo de ejecución es una búsqueda de proveedor, del
  orden de nanosegundos.
- Un certificado de prueba es un artefacto de tiempo de compilación; el
  entorno de ejecución nunca lo ve. Promover de `@verify(formal)` a
  `@verify(certified)` cambia el costo de la compilación, no el del
  binario.

Esta disciplina es **fundamental para el uso embebido**. Un
binario de microcontrolador compilado con Verum no transporta ningún entorno de ejecución que
el desarrollador no haya escrito. El perfil `@no_std` elimina incluso
la biblioteca estándar; lo que queda es lo que el desarrollador
importó. La misma disciplina escala hacia arriba: una aplicación de larga
duración compilada con `@verify(formal)` produce un binario
indistinguible en tamaño y forma de la misma aplicación
compilada con `@verify(runtime)` — el trabajo de verificación ocurrió en
tiempo de compilación y se borró.

**Antipatrón:** Lenguajes que introducen de contrabando costos en tiempo de ejecución en una
característica «segura por defecto». Una característica «gratuita» cuyo costo aparece
cuando se ejecuta el binario no es gratuita. Verum rechaza características que
no puedan demostrar que cuestan cero salvo cuando se invocan explícitamente.

**Consecuencia:** Los tres niveles de referencia de Verum, la escalera de
verificación, la superficie de anotación de arquitectura-como-tipos y el
sistema de contextos están todos diseñados explícitamente para que los niveles
no utilizados no cuesten nada. El compilador no puede aceptar una característica cuyo
costo en tiempo de ejecución no pueda controlarse por sitio de uso.

## 2. Honestidad semántica {#2-semantic-honesty}

Los nombres de tipos describen **significado**, no **implementación**. Una lista
es una `List`. El texto es `Text`. Un mapa es un `Map`. Un valor asignado en
el montículo es un `Heap`. Un valor compartido con conteo de referencias es un
`Shared`. Ninguno de estos nombres filtra la estrategia de
implementación.

La disciplina cala hondo:

- `List<T>` es una lista — la implementación puede ser un búfer
  contiguo, una cuerda por bloques (rope) o un árbol B, según los
  pases de optimización insertados. El código de usuario nunca depende de la
  representación.
- `Map<K, V>` es un mapa — tabla hash, árbol B, robin-hood, todos
  ocultos tras la misma superficie.
- `Heap<T>` significa «este valor vive en el montículo». Si el optimizador
  puede demostrar que la asignación en el montículo es innecesaria, la elide.
- `Shared<T>` significa «este valor tiene propiedad compartida». La
  mecánica de conteo de referencias no forma parte del vocabulario del
  usuario.

**Antipatrón:** `Vec` (vector — una elección de implementación
específica). `String` (un búfer de bytes UTF-8 específico). `HashMap` (una
estrategia de hash específica). `Box` (un nombre específico para
asignación en el montículo que no generaliza a patrones embebidos de
asignación única o contextos basados en arenas).

**Consecuencia:** La biblioteca estándar de Verum es *intercambiable* por
implementación. Un destino donde la asignación en el montículo está prohibida puede
proporcionar una `List` respaldada por arena y el código del usuario no
cambia. Un destino donde los mapas hash son demasiado costosos puede proporcionar
un `Map` respaldado por árbol B sin cambios en el código fuente. Un usuario que importa
`core.collections.{List, Map, Text}` escribe código que se ejecuta en
cualquier destino soportado por la biblioteca estándar.

## 3. Cierre en tres ejes — C / V / E {#3-three-axis-closure-c-v-e}

Toda afirmación que vale la pena hacer merece que se le hagan tres preguntas:

- **Constructiva (C) — ¿hay un testigo?** ¿Puede alguien entregarle
  una instancia de aquello que se afirma (un valor, un término de
  prueba, un habitante del tipo)?
- **Verificable (V) — ¿hay una comprobación?** ¿Existe un procedimiento
  efectivo que, dado un testigo candidato, decida si
  satisface la afirmación?
- **Ejecutable (E) — ¿se ejecuta?** ¿Se reduce el testigo a
  código ejecutable en una máquina destino?

Los tres ejes son *independientes*. Diferentes combinaciones
producen estados cualitativamente distintos. La taxonomía del ciclo de vida
de Verum utiliza los tres ejes para asignar cada artefacto en la base de
código a uno de siete estados canónicos — Theorem,
Definition, Conditional, Postulate, Hypothesis, Interpretation,
Retracted. El estado forma parte de la interfaz observable
externamente del artefacto, expuesto mediante puertas de auditoría y el
sistema de tipos, nunca degradado a un comentario.

Este es el **ciclo de vida operacional** de cada afirmación:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Un Theorem `[T]` no puede descansar sobre una Hypothesis `[H]`. El compilador
recorre el grafo de citas y rechaza regresiones. Promover un
estado es una acción explícita de ingeniería.

La disciplina de tres ejes *no* es específica de Verum. Es un
patrón universal que organiza:

- Matemáticas (una prueba constructiva es C-positiva; una prueba de
  existencia no constructiva es C-ausente).
- Ingeniería de software (un comentario TODO es C-ausente; una prueba de
  propiedades que supera 1000 entradas es C-parcial / V-parcial /
  E-positiva).
- Documentación (una cita a una fuente externa es
  C-externa / V-externa / E-trivial).
- Arquitectura (un diagrama dibujado a mano es C-parcial / V-ausente /
  E-ausente; una anotación tipada `@arch_module(...)` es
  C-positiva / V-positiva / E-trivial).

La contribución de Verum es la *mecanización* de la disciplina:
el estado C/V/E de cada artefacto es calculado por el compilador,
expuesto por las herramientas y fundamental en las puertas de auditoría.
**Consulte [Arquitectura-como-Tipos → Descripción general de CVE](/es/docs/architecture-types/cve).**

## 4. La verificación es un espectro {#4-verification-is-a-spectrum}

Un lenguaje que exige pruebas en todas partes queda fuera del alcance del
espacio de ingeniería de sistemas. Un lenguaje que no admite pruebas
en ninguna parte queda fuera del espacio crítico para la seguridad. Verum
admite ambos extremos y todos los niveles intermedios, indexados por un ordinal
estrictamente monótono para que la fuerza de cada nivel sea comparable.

La escalera de verificación va desde aserciones en tiempo de ejecución pasando por
comprobaciones estáticas a nivel de tipos, SMT de un solo solucionador, SMT en portafolio,
tácticas suministradas por el usuario con reverificación del núcleo, especificaciones
obligatorias (`decreases` / `invariant` / `frame`), acuerdo multi-solucionador con
validación cruzada, exportación de certificados con reverificación del núcleo,
coherencia operacional bajo puentes bidireccionales y
síntesis. Cada nivel es **al menos tan fuerte** como todo nivel más
débil — promover una función nunca debilita una garantía.

La disciplina es por función, por módulo o por proyecto. Un
prototipo comienza en `runtime`. Una característica fusionada sube a
`static` o `formal`. Una función crítica para la seguridad sube a
`certified`. Un teorema central para la historia de corrección del proyecto
sube a `proof` o `coherent`. Cada ascenso es un cambio de un
atributo; el cuerpo de la función no se mueve.

**Antipatrón:** Una distinción binaria entre «verificado» y «no verificado».
Una función que «no compila en modo verificado» porque la verificación es el caso de uso central del lenguaje.
Verum no tiene modo verificado — la verificación es opcional por sitio de
llamada, y el valor por defecto sin anotar es en el que vive la mayoría de los usuarios.

**Consecuencia:** Verum se siente cómodo como lenguaje de implementación
para un gestor de arranque de microcontrolador (cero verificación),
un manejador de red (tipos de refinamiento en el analizador sintáctico),
primitivas criptográficas (`@verify(formal)` en las propiedades de
tiempo constante), un libro mayor de pagos
(`@verify(certified)` en el invariante de doble entrada) y un
corpus de teoremas de investigación (`@verify(proof)` en todo el
módulo) — *en el mismo proyecto*. **Consulte [Verificación →
verificación gradual](/es/docs/verification/gradual-verification).**

## 5. Sin estado oculto, sin efectos ocultos {#5-no-hidden-state-no-hidden-effects}

Toda dependencia es **explícita**. Una función que necesita una
`Database` declara `using [Database]`. Una función que necesita un
`Logger` declara `using [Logger]`. Una función que necesita la
hora actual declara `using [Clock]`. Los llamadores deben suministrar
proveedores coincidentes mediante un bloque `provide { ... }`; nada se
inyecta implícitamente.

La misma gramática `using [...]` impulsa la **DI en tiempo de ejecución** y
**`meta` en tiempo de compilación**:

- Tiempo de ejecución: `Database`, `Logger`, `Clock`, `FileSystem`, `Random`
  — proveedores cableados en la raíz de la aplicación.
- Tiempo de compilación: `TypeInfo`, `AstAccess`, `CodeSearch`, `Schema`,
  `DepGraph`, `Hygiene` — proveedores cableados en el sitio de llamada de
  metaprogramación.

Una disciplina de búsqueda, un modelo de costos. El costo en tiempo de ejecución es una
búsqueda de proveedor (nanosegundos); el costo en tiempo de compilación es cero.
No hay variables locales de hilo, ni estado ambiental, ni singletons
globales, ni variables de entorno leídas implícitamente por la
biblioteca estándar.

**Antipatrón:** Globales ocultos (una comprobación de «si `LOG_LEVEL` está definido...»
dentro de un registrador), biblioteca estándar parcheada en caliente (una prueba que
reescribe silenciosamente el reloj del sistema), excepciones implícitas
(lanzar cambia la firma de la función sin cambiar la
declaración). Verum rechaza cada uno de estos — cada efecto que una
función tiene forma parte de su tipo, cada dependencia forma parte de
su firma.

**Consecuencia:** La refactorización es mecánica. Mover una función a
un contexto diferente es cuestión de qué proveedores expone el nuevo
contexto; la firma de la función le indica si el traslado es
admisible. Las pruebas son mecánicas: la prueba conecta
los proveedores que desea. No hay una stdlib en «modo prueba» — cada
destino compila con la misma biblioteca estándar.

## 6. La arquitectura es un tipo {#6-architecture-is-a-type}

La intención arquitectónica — *qué puede hacer este módulo, de qué
depende, qué invariantes preserva, en qué etapa de madurez
se encuentra, sobre qué fundamento metateórico descansa* — es una
anotación tipada que el compilador hace cumplir. Ocho
primitivas (`Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `Stratum`, `Shape`) cubren el vocabulario; una
anotación `@arch_module(...)` porta el tipo arquitectónico completo
de un `cog`.

La escalada de capacidades, la violación de fronteras, la regresión del ciclo de vida,
la deriva de fundamentos, la mezcla de niveles, la mezcla de registros, la ruptura de asociatividad
de composición, la regresión transitiva de citas — cada una es un
diagnóstico estable emitido en tiempo de compilación, con un código de error
estable que sobrevive a reescrituras en prosa. El diagnóstico es una salida
estructurada que las herramientas aguas abajo pueden consumir.

Este es el principio que hace que Verum escale a **sistemas
federados** sin perder la disciplina que lo hace funcionar en un
único chip embebido. Una federación de servicios, cada uno con sus
propios invariantes de frontera y superficie de capacidades, es un
tipo arquitectónico que el compilador valida en todo el proyecto. Una deriva
en la anotación de cualquier servicio emerge como un diagnóstico, no como un
incidente en producción.

**Antipatrón:** Arquitectura mediante diagramas. Los diagramas divergen del
código; el código es la fuente de verdad, y los diagramas documentan un
estado histórico. Verum colapsa la brecha entre diagrama y código al
convertir el diagrama en una anotación tipada: hay una única fuente de
verdad, y se comprueba.

**Consecuencia:** La revisión de código de un cambio arquitectónico se convierte en
la revisión de una única diferencia de anotación. El compilador realiza el
recorrido del grafo. La crónica de auditoría registra el cambio. **Consulte
[Arquitectura-como-Tipos](/es/docs/architecture-types).**

## 7. La base confiable es lo bastante pequeña para leerse de una sentada {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

La historia de corrección de Verum *no* es «el solucionador SMT lo dijo,
confíe en nosotros». La base confiable es **explícita, estratificada y
auditable**:

- Un núcleo de arranque en código fuente Verum legible a mano — reglas de
  inferencia mínimas, organizadas como un archivo por regla, más el
  contexto de soporte, el juicio y el andamiaje de solidez. Un
  revisor puede leerlo de principio a fin sin dependencias externas.
- Un verificador de pruebas mínimo de base confiable, que realiza coincidencia directa
  de reglas con sustitución explícita. Un revisor también puede leer
  este de principio a fin.
- Un registro de auditoría que descompone la huella metateórica de cada regla
  del núcleo — sobre qué axiomas de teoría de conjuntos
  descansa, qué universos de Grothendieck requiere, qué
  citas externas admite.

Un segundo núcleo algorítmico — normalización por evaluación,
estructuralmente distinto del primero — se ejecuta en paralelo.
Las pruebas diferenciales hacen fallar la auditoría en el momento en que ambos
discrepan sobre cualquier certificado. El fuzzing por mutación extiende la
comprobación diferencial a certificados de forma arbitraria que la
lista canónica no cubre. Un testigo sintético de vivacidad de aceptación continua
mantiene no vacua la comprobación diferencial.

Cada cita externa se registra con una terna estructurada
(nombre del marco, ruta del lema, cadena de cita). Citar un
axioma no registrado es un error de compilación. La frontera de confianza es
*enumerable*: `verum audit --framework-axioms` lista cada
suposición externa de la que depende el proyecto.

**Antipatrón:** Una base confiable demasiado grande para leerla de una
sentada. Una frontera de «confiamos en LLVM» que está documentada pero no
enumerada. Un sistema de pruebas cuyos axiomas citados se vuelven invisibles
porque forman parte del preludio de la biblioteca estándar. Verum
rechaza cada uno — la frontera de confianza es lo que los revisores pueden auditar,
y la auditoría requiere enumeración.

**Consecuencia:** Añadir un nuevo axioma de marco es una decisión de
ingeniería fundamental visible en la crónica de auditoría. Eliminar un
axioma citado es una reducción medible de la base de confianza. Promover una
regla admitida-con-pagaré (admitted-with-IOU) a descargada-por-marco es una
mejora concreta y atribuible. **Consulte [Verificación →
núcleo confiable](/es/docs/verification/trusted-kernel).**

## 8. Un solo código fuente, sin bifurcación entre dialectos {#8-single-source-no-fork-between-dialects}

El código fuente de un proyecto Verum compila para el intérprete, el destino
AOT, el destino GPU, el destino embebido, la auditoría de verificación,
la exportación de pruebas y la extracción de programas — todo desde
los mismos archivos `.vr`. No hay «dialecto de investigación» frente a
«dialecto de producción», ni «modo verificado» frente a «modo no verificado», ni
«modo estricto» que desactive la mitad del lenguaje.

Los perfiles reducen lo que emite la cadena de herramientas (un perfil embebido
elimina la dependencia del asignador de montículo; un perfil `@no_std`
elimina la biblioteca estándar), pero no cambian el lenguaje
fuente. Una función que funciona en el perfil de escritorio compila
idénticamente en el perfil embebido si no depende de una
característica restringida por el perfil.

La misma disciplina se aplica a los niveles de verificación:
`@verify(runtime)` y `@verify(certified)` son dos valores de
atributo; el cuerpo de la función es idéntico. Promover un
nivel de verificación es un cambio puro de atributo, no una reescritura.

**Antipatrón:** Lenguajes que se bifurcan en dialectos incompatibles
a lo largo del eje de verificación o de destino de plataforma. Lenguajes que
requieren un «lenguaje de especificación» separado junto al
lenguaje de implementación. Lenguajes donde el subconjunto verificado es
estrictamente menor que el lenguaje de implementación y obliga a
reimplementar cuando una función pasa a verificarse. Verum rechaza
cada uno.

**Consecuencia:** Refactorizar una función de «desplegada sin
verificación» a «desplegada con verificación formal» es una
promoción de nivel de verificación más, posiblemente, una declaración de tipo de
refinamiento. El cuerpo de la función no se mueve. Lo mismo aplica
en sentido inverso — degradar una función (un prototipo de investigación que regresa
a un experimento rápido) es un cambio de un único atributo.

## 9. Auditable por construcción {#9-audit-friendly-by-construction}

Toda afirmación que Verum realiza es **observable mecánicamente**. Las
puertas de auditoría emiten JSON estructurado — versionado por esquema, fijado a
una versión del núcleo, apto para archivo. Compare dos informes entre
versiones para ver exactamente qué cambió en la postura de
confianza del proyecto.

Las categorías de auditoría se organizan en bandas — solidez del núcleo,
tipado arquitectónico, citas de marcos, higiene de articulación,
exportación de pruebas entre formatos, hojas de ruta de mecanización, herramientas y
un único agregador de paquetes que produce un veredicto fundamental a nivel
de todo el proyecto. Un paquete en verde es un compromiso estructurado de
que *cada* afirmación listada está verificada mecánicamente en el momento
de la auditoría.

**Antipatrón:** Una afirmación de «confía en mí, está verificado» que ningún
artefacto estructurado respalda. Una insignia de estado cuyo significado depende
de en qué ejecución de CI salió. Un modo de verificación cuya ausencia
de advertencias se interpreta como éxito. Verum rechaza cada uno — una
auditoría en verde es un artefacto estructurado con un esquema estable y una
forma comparable mediante diff.

**Consecuencia:** La postura de verificación de un proyecto es un
artefacto mantenible. Incorporar a un nuevo colaborador incluye
leer la crónica de auditoría, no interrogar a ingenieros sénior
sobre la frontera de confianza «real» del proyecto. Las auditorías de cumplimiento
se convierten en una operación automatizada de comparación de la crónica. **Consulte
[Arquitectura-como-Tipos → protocolo de
auditoría](/es/docs/architecture-types/audit-protocol).**

## 10. Expresividad radical donde se gana su lugar {#10-radical-expressiveness-where-it-earns-its-keep}

Los principios anteriores son restricciones. La otra cara — lo que Verum
*sí* admite — está construida alrededor de la disciplina de «expresividad
donde se gana su lugar». El lenguaje admite:

- **Tipos de refinamiento** en el sistema de tipos, no como una capa
  separada. `Int { self > 0 }` es un tipo; las funciones sobre él funcionan
  mediante inferencia de tipos normal; la capa SMT descarga los
  predicados en los sitios de uso; el entorno de ejecución nunca ve el
  refinamiento.
- **Tipos dependientes** con Σ, Π, tipos identidad y caminos
  cúbicos. Un `Vec<T, n: Int>` cuya longitud es un entero a nivel de
  tipos se compone con sitios normales de llamada a funciones genéricas. Un
  camino `Path<A>(a, b)` entre dos valores es una prueba de primera clase
  de su igualdad.
- **Tipos lineales y afines** para recursos que deben usarse
  exactamente una vez o a lo sumo una vez. El atributo `@quantity(0|1|omega)`
  en un enlace selecciona la cantidad subestructural
  sin salir de la disciplina estándar de verificación de tipos.
- **Polimorfismo de rango superior** (`fn<R>(...)`) para
  abstracciones estilo transductor y código transformado a CPS.
- **Polimorfismo de filas** para registros tipados estructuralmente y los
  tipos de mensajes abiertos que usan los marcos de sistemas distribuidos.
- **Tipos inductivos cociente y HITs** para razonar sobre
  clases de equivalencia, mónadas libres y estructuras de categorías
  superiores.
- **DSL de tácticas con metaprogramación** para pruebas que la capa SMT
  no puede cerrar. Las tácticas producen términos del núcleo; el núcleo los
  verifica; nada escapa de la frontera de confianza.
- **Evaluación en tiempo de compilación** a través del mismo sistema de contextos
  que usa el entorno de ejecución. La metaprogramación tiene acceso a información
  de tipos, acceso al AST, búsqueda de código, reflexión de esquemas.
- **Reducción a GPU** mediante MLIR para trabajo con forma tensorial que
  necesita paralelismo más allá de lo que proporciona la capa SIMD de la
  CPU.

Cada característica está condicionada por la misma disciplina que el resto del
lenguaje: pague solo por lo que usa, sin estado oculto, sin entorno de ejecución
oculto, la maquinaria se borra salvo que la solicite explícitamente. Un
proyecto que no necesita caminos cúbicos no ve ninguna maquinaria de caminos
cúbicos en su binario compilado.

## Cómo se componen los principios {#how-the-principles-compose}

Los principios se componen en una única disciplina coherente:

- **Pague solo por lo que usa** + **honestidad semántica** → una biblioteca
  estándar cuya implementación es intercambiable por destino sin
  cambiar los sitios de llamada.
- **Cierre en tres ejes** + **la arquitectura es un tipo** → una
  taxonomía arquitectónica del ciclo de vida donde el estado de cada `cog` es
  visible para el compilador y se expone en informes de auditoría.
- **La verificación es un espectro** + **un solo código fuente sin
  dialectos** → migración fluida de prototipo a código verificado
  sin reescribir cuerpos.
- **Sin estado oculto** + **base confiable lo bastante pequeña para leer** →
  una frontera de confianza enumerable y verificable de extremo a extremo.
- **Auditable** + **la arquitectura es un tipo** → crónicas de
  auditoría comparables mediante diff donde cada cambio arquitectónico deja un
  rastro.
- **Pague solo por lo que usa** + **expresividad radical** → un
  lenguaje que admite tipos dependientes, caminos cúbicos, recursos
  lineales y metaprogramación sin imponer el costo al
  caso de uso sencillo.

Eliminar cualquiera de los diez cambia el lenguaje. Debilitar cualquiera de
los diez desplaza a la audiencia. La combinación es lo que hace de
Verum un lenguaje de fuente única que abarca firmware embebido,
código de aplicación, ingeniería de corrección y matemática
pura.

## A dónde ir después {#where-to-go-next}

- El [recorrido por el lenguaje](/es/docs/getting-started/tour) muestra la
  disciplina en código.
- [Arquitectura-como-Tipos](/es/docs/architecture-types) es donde
  el cierre en tres ejes y el principio de «la arquitectura es un tipo»
  se encuentran a escala.
- [Verificación](/es/docs/category/verification) es donde el
  espectro se materializa de extremo a extremo.
- La [referencia de gramática](/es/docs/reference/grammar-ebnf) es
  donde se fijan las formas superficiales.
- El [protocolo de auditoría](/es/docs/architecture-types/audit-protocol)
  es donde se operacionaliza la observabilidad mecánica.
