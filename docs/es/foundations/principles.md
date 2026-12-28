---
sidebar_position: 1
title: Principios de ingeniería
description: Los principios de ingeniería que moldean cada decisión en Verum — pagar solo por lo que se usa, honestidad semántica, cierre en tres ejes, sin runtime oculto y los principios que permiten que una sola fuente abarque desde firmware de microcontroladores hasta corpus de teoremas verificados.
locale: "es"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/es/docs/foundations/principles"
---

# Principios de ingeniería {#engineering-principles}

Verum es un lenguaje de sistemas de máxima expresividad y propósito
general. Sus principios se formulan como **restricciones** — leyes de
ingeniería que trazan una línea y tienen consecuencias concretas en la
gramática, el sistema de tipos, el modelo de memoria, el runtime y la
cadena de herramientas. Ninguno es una preferencia estilística. Cada uno
permite que el lenguaje escale desde firmware embebido hasta código de
aplicación, ingeniería de corrección y matemática pura — todo desde el
mismo código fuente.

Los principios se componen entre sí. Quitar cualquiera cambia el
lenguaje; debilitar cualquiera desplaza su público. Se presentan en el
orden en que el lector los encuentra al escribir código.

## Inicio rápido {#quick-start}

Ejecuta un módulo pequeño que reúne los principios fundamentales de Verum — tipos semánticos, invariantes de refinamiento y préstamo sin magia — uno junto al otro:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Paga solo por lo que usas {#1-pay-only-for-what-you-use}

La disciplina de costes que define a un lenguaje de sistemas es: *¿qué
cuesta esta construcción cuando no la uso?* La respuesta de Verum es
**cero, por construcción, en cada capa**.

- Una función sin anotaciones ejecuta el mismo código máquina que la
  función equivalente en C, Rust o Zig. No hay comprobaciones de runtime
  ocultas, ni asignaciones en la sombra, ni maquinaria implícita de
  excepciones ni pausas de recolector de basura.
- Un tipo de refinamiento compila a una obligación en tiempo de
  compilación y se borra en tiempo de ejecución. El runtime ve el tipo
  subyacente desnudo.
- Una declaración de capacidades compila a disciplina del comprobador de
  tipos y se borra en tiempo de ejecución. El binario no transporta
  metadatos arquitectónicos salvo que lo solicites explícitamente.
- Una cláusula `using [Logger]` se resuelve mediante comprobación de
  tipos de inyección de dependencias en compilación; el coste en
  ejecución es una única consulta de proveedor del orden de
  nanosegundos.
- Un certificado de prueba es un artefacto de tiempo de compilación; el
  runtime nunca lo ve. Promover de `@verify(formal)` a
  `@verify(certified)` cambia el coste de compilación, no el del
  binario.

Esta disciplina es **fundamental para sistemas embebidos**. Un binario
de microcontrolador construido con Verum no incluye ningún runtime que
el desarrollador no haya escrito. Las compilaciones freestanding / `no_std` (seleccionadas
mediante la configuración de perfil de destino y `@cfg(feature = "no_std")`, o
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` dentro de `core/`)
eliminan el runtime del host; solo permanece lo importado por el
desarrollador. La misma disciplina escala hacia arriba: una aplicación
compilada con `@verify(formal)` produce un binario indistinguible en
tamaño y forma del compilado con `@verify(runtime)` — el trabajo de
verificación ocurrió en compilación y se borró.

**Antipatrón:** Lenguajes que introducen costes de ejecución ocultos en
una característica «segura por defecto». Una característica «gratuita»
cuyo coste aparece cuando se ejecuta el binario no es gratuita. Verum
rechaza características cuyo coste no pueda demostrarse nulo cuando no
se invocan explícitamente.

**Consecuencia:** Los tres niveles de referencia de Verum, la escalera
de verificación, la superficie de anotaciones Architecture-as-Types y el
sistema de contextos están diseñados explícitamente para que los niveles
no usados no cuesten nada. El compilador no acepta características cuyo
coste en ejecución no pueda controlarse en cada punto de uso.

## 2. Honestidad semántica {#2-semantic-honesty}

Los nombres de tipos describen **significado**, no **implementación**.
Una lista es `List`. El texto es `Text`. Un mapa es `Map`. Un valor
asignado en el heap es `Heap`. Un valor compartido con conteo de
referencias es `Shared`. Ninguno de estos nombres filtra la estrategia
de implementación.

La disciplina es profunda:

- `List<T>` es una lista — los llamadores dependen de la semántica de
  indexación ordenada e iteración, no de una disposición fija en memoria.
- `Map<K, V>` es un mapa — las estrategias basadas en tablas hash o
  árboles quedan ocultas tras la misma superficie pública.
- `Heap<T>` significa «este valor vive en el heap». Si el optimizador
  demuestra que la asignación en el heap es innecesaria, la elide.
- `Shared<T>` significa «este valor tiene propiedad compartida». La
  mecánica del conteo de referencias no forma parte del vocabulario del
  usuario.

**Antipatrón:** `Vec` (vector — una decisión concreta de
implementación). `String` (un búfer concreto de bytes UTF-8). `HashMap`
(una estrategia concreta de hashing). `Box` (un nombre para asignación
en el heap que no generaliza a asignaciones únicas embebidas ni a
contextos basados en arenas).

**Consecuencia:** La biblioteca estándar de Verum es *intercambiable*
por implementación. Un destino donde está prohibida la asignación en el
heap puede ofrecer una `List` respaldada por arena sin que cambie el
código del usuario. Un destino donde las tablas hash resultan costosas
puede ofrecer un `Map` respaldado por árbol B sin tocar el código fuente.
Quien importa `core.collections.{List, Map}` y `core.text.Text` (o usa
las reexportaciones de `core.prelude`) escribe código que funciona en
cualquier destino soportado por la biblioteca estándar.

## 3. Cierre en tres ejes — C / V / E {#3-three-axis-closure-c-v-e}

Toda afirmación que merezca la pena formular merece tres preguntas:

- **Constructiva (C) — ¿existe un testigo?** ¿Puede alguien entregarte
  una instancia concreta de lo afirmado (un valor, un término de prueba,
  un habitante del tipo)?
- **Verificable (V) — ¿existe una comprobación?** ¿Existe un
  procedimiento efectivo que, dado un testigo candidato, decida si
  satisface la afirmación?
- **Ejecutable (E) — ¿se ejecuta?** ¿Se reduce el testigo a código
  ejecutable en una máquina destino?

Los tres ejes son *independientes*. Distintas combinaciones producen
estados cualitativamente diferentes. La taxonomía de ciclo de vida de
Verum clasifica cada artefacto en los siete símbolos epistémicos
canónicos — Theorem (`[T]`), Definition (`[D]`), Conditional (`[C]`),
Postulate (`[P]`), Hypothesis (`[H]`), Interpretation (`[I]`) y
Retracted (`[✗]`) — representados en `core.architecture.types.Lifecycle`
junto con las variantes heredadas de planificación y obsolescencia
(`Plan` y `Obsolete`). El estado forma parte de la interfaz observable
del artefacto, expuesto por los portones de auditoría y el sistema de
tipos, nunca relegado a un comentario.

Este es el **ciclo de vida operacional** de toda afirmación:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Un teorema `[T]` no puede apoyarse en una hipótesis `[H]`. El compilador
recorre el grafo de citas y rechaza regresiones. Promover un estado es
una acción de ingeniería explícita.

La disciplina de tres ejes *no* es exclusiva de Verum. Es un patrón
universal que organiza:

- Matemáticas (una prueba constructiva es C-positiva; una prueba no
  constructiva de existencia es C-ausente).
- Ingeniería de software (un comentario TODO es C-ausente; una prueba de
  propiedades sobre entradas muestreadas es C-parcial / V-parcial /
  E-positiva).
- Documentación (una cita a una fuente externa es C-externa / V-externa
  / E-trivial).
- Arquitectura (un diagrama dibujado a mano es C-parcial / V-ausente /
  E-ausente; una anotación tipada `@arch_module(...)` es C-positiva /
  V-positiva / E-trivial).

La aportación de Verum es la *mecanización* de esta disciplina: el
compilador calcula el estado C/V/E de cada artefacto, las herramientas
lo exponen y los portones de auditoría lo hacen vinculante. **Véase
[Architecture-as-Types → visión general de
CVE](/es/docs/architecture-types/cve).**

## 4. La verificación es un espectro {#4-verification-is-a-spectrum}

Un lenguaje que exige pruebas en todas partes queda fuera de la
ingeniería de sistemas. Un lenguaje que no admite pruebas en ninguna
parte queda fuera de los sistemas críticos de seguridad. Verum admite
ambos extremos y todos los niveles intermedios, ordenados por un ordinal
estrictamente monótono para que la fuerza de cada nivel sea comparable.

La escalera de verificación va desde aserciones en ejecución (`runtime`)
y comprobaciones estáticas de tipos (`static`) hasta verificación formal
automatizada (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), tácticas definidas por el usuario y pruebas
comprobadas por el núcleo (`proof`), acuerdo cruzado entre múltiples
backends con exportación de certificados (`certified`), coherencia
operacional bajo puentes bidireccionales (`coherent`, `coherent_static`,
`coherent_runtime`) y síntesis de programas (`synthesize`). Cada nivel
es **al menos tan fuerte** como todo nivel más débil — promover una
función nunca debilita una garantía.

La disciplina es por función, módulo o proyecto. Un prototipo empieza en
`runtime`. Una funcionalidad integrada sube a `static` o `formal`. Una
función crítica sube a `certified`. Un teorema central para la
corrección del proyecto sube a `proof` o `coherent`. Cada promoción es
un único cambio de atributo; el cuerpo de la función no se mueve.

**Antipatrón:** Una distinción binaria entre «verificado» y «no
verificado». Una función que «no compila en modo verificado» porque la
verificación es el caso de uso central del lenguaje. Verum no tiene un
modo verificado separado — la verificación es optativa por punto de uso,
y el código corriente no paga coste formal salvo que lo solicite.

**Consecuencia:** Verum resulta cómodo como lenguaje de implementación
para un cargador de arranque de microcontrolador (sin verificación
formal), un manejador de red (tipos de refinamiento en el parser),
primitivas criptográficas (`@verify(formal)` en propiedades de tiempo
constante), un libro contable de pagos (`@verify(certified)` en el
invariante de partida doble) y un corpus de teoremas de investigación
(`@verify(proof)` en todo el módulo) — *en el mismo proyecto*. **Véase
[Verificación → verificación
gradual](/es/docs/verification/gradual-verification).**

## 5. Sin estado oculto, sin dependencias ocultas {#5-no-hidden-state-no-hidden-dependencies}

Toda dependencia es **explícita**. Una función que necesita una
`Database` declara `using [Database]`. Una función que necesita un
`Logger` declara `using [Logger]`. Una función que necesita la hora
actual declara `using [Clock]`. Quienes llaman suministran proveedores
compatibles mediante sentencias `provide` (como
`provide Database = prod;` o `provide Logger = sink in { ... }`); nada
se inyecta implícitamente.

La misma gramática `using [...]` impulsa la **inyección en tiempo de
ejecución** y la **metaprogramación en compilación**:

- Tiempo de ejecución (`core.context.standard`): `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`, `Tracer`
  — proveedores cableados explícitamente con `provide`.
- Tiempo de compilación (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — capacidades provistas por el compilador
  en el punto de llamada de metaprogramación.

Una disciplina de consulta, un modelo de costes. El coste en tiempo de
ejecución es una consulta de proveedor (nanosegundos); el coste en
tiempo de compilación es cero en ejecución. No hay variables locales de
hilo implícitas, ni estado ambiental, ni singletons globales ni
variables de entorno leídas silenciosamente por la biblioteca estándar.

**Antipatrón:** Globales ocultos (una comprobación «si `LOG_LEVEL` está
definida...» dentro de un logger), biblioteca estándar parcheada en
pruebas (un test que sobrescribe silenciosamente el reloj del sistema) o
excepciones implícitas (lanzar cambia el comportamiento sin cambiar la
firma). Verum rechaza todo ello — cada propiedad computacional de una
función se rastrea en tiempo de compilación y cada dependencia forma
parte de su firma.

**Consecuencia:** La refactorización es mecánica. Mover una función a
otro contexto consiste en verificar qué proveedores expone el nuevo
contexto; la firma indica de inmediato si el movimiento es admisible.
Probar también es mecánico: la prueba cablea exactamente los proveedores
deseados. No existe una biblioteca estándar «en modo de pruebas» — cada
destino compila con la misma biblioteca estándar.

## 6. La arquitectura es un tipo {#6-architecture-is-a-type}

La intención arquitectónica — *qué puede hacer este módulo, de qué
depende, qué invariantes preserva, en qué etapa de madurez se encuentra,
sobre qué fundamento metateórico descansa* — es una anotación tipada que
el compilador hace cumplir. Ocho primitivas (Capability, Boundary,
Composition, Lifecycle, Foundation, Tier, Stratum, Shape) cubren el
vocabulario; una anotación `@arch_module(...)` porta el tipo
arquitectónico completo de un cog.

Escalada de capacidades, violación de frontera, regresión de ciclo de
vida, deriva de fundamento, mezcla de niveles de ejecución, mezcla de
registros, ruptura de asociatividad de composición y regresión
transitiva de citas — cada caso es un diagnóstico estable emitido en
compilación, con un código de error fijo que sobrevive a reescrituras de
prosa. El diagnóstico es salida estructurada utilizable por herramientas
posteriores.

Este principio permite que Verum escale a **sistemas federados** sin
perder la disciplina que lo hace funcionar en un único chip embebido.
Una federación de servicios, cada uno con sus invariantes de frontera y
su superficie de capacidades, es un tipo arquitectónico validado por el
compilador en todo el proyecto. Cualquier deriva en la anotación de un
servicio aparece como diagnóstico y no como incidente en producción.

**Antipatrón:** Arquitectura mediante diagramas. Los diagramas divergen
del código; el código es la fuente de verdad y los diagramas documentan
un estado histórico. Verum cierra esa brecha convirtiendo el diagrama en
una anotación tipada: hay una sola fuente de verdad y está verificada.

**Consecuencia:** Revisar un cambio arquitectónico se convierte en
revisar el diff de una única anotación. El compilador recorre el grafo.
La crónica de auditoría registra el cambio. **Véase
[Architecture-as-Types](/es/docs/architecture-types).**

## 7. La base de confianza es lo bastante pequeña para leerse de una sentada {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

La garantía de corrección de Verum *no* es «el verificador automatizado
dijo que sí, confía en nosotros». La base de confianza es **explícita,
estratificada y auditable**:

- Un núcleo de arranque legible a mano en fuente Verum — reglas de
  inferencia mínimas, organizadas como un archivo por regla, junto con
  el andamiaje de contexto, juicios y corrección. Un revisor puede
  leerlo de principio a fin sin dependencias externas.
- Un comprobador mínimo de pruebas en la base de confianza que realiza
  coincidencia directa de reglas con sustitución explícita, igualmente
  legible de principio a fin.
- Un registro de auditoría que descompone la huella metateórica de cada
  regla del núcleo — en qué axiomas de teoría de conjuntos se apoya, qué
  universos de Grothendieck requiere y qué citas externas admite.

Un segundo núcleo algorítmico — normalización por evaluación,
estructuralmente distinto del primero — se ejecuta en paralelo. Las
pruebas diferenciales hacen fallar la auditoría en cuanto ambos
discrepan en cualquier certificado. El fuzzing por mutación amplía esa
comprobación diferencial a certificados de forma arbitraria fuera del
catálogo canónico. Un pin sintético de aceptación incondicional garantiza
que la comprobación diferencial nunca sea vacua.

Cada cita externa se registra con una terna estructurada (nombre del
marco, ruta del lema, cadena de cita). Citar un axioma no registrado es
un error de compilación. La frontera de confianza es *enumerable*:
`verum audit --framework-axioms` lista cada supuesto externo del que
depende el proyecto.

**Antipatrón:** Una base de confianza demasiado grande para leerse en
una sesión. Una frontera genérica de «confiamos en LLVM» mencionada pero
no enumerada. Un sistema de pruebas cuyos axiomas citados se vuelven
invisibles al quedar ocultos en el preludio estándar. Verum rechaza todo
ello — la frontera de confianza es lo que los revisores pueden auditar,
y auditar exige enumeración.

**Consecuencia:** Añadir un nuevo axioma de marco es una decisión de
ingeniería visible en la crónica de auditoría. Eliminar un axioma citado
reduce de forma medible la base de confianza. Promover una regla
admitida con obligación pendiente a descargada por el marco constituye
una mejora concreta y atribuible. **Véase [Arquitectura → núcleo
confiable](/es/docs/architecture/trusted-kernel).**

## 8. Una única fuente, sin bifurcación entre dialectos {#8-single-source-no-fork-between-dialects}

El código fuente de un proyecto Verum compila para el intérprete, el
destino AOT, el destino GPU, el destino embebido, la auditoría de
verificación, la exportación de pruebas y la extracción de programas —
todo desde los mismos archivos `.vr`. No existe «dialecto de
investigación» frente a «dialecto de producción», ni «modo verificado»
frente a «modo sin verificar», ni «modo estricto» que desactive media
lengua.

Los perfiles acotan lo que emite la cadena de herramientas (un perfil
embebido elimina la dependencia del asignador de heap; un perfil
`no_std` elimina la biblioteca estándar), pero no cambian el lenguaje
fuente. Una función que funciona en el perfil de escritorio compila de
forma idéntica en el perfil embebido si no depende de una característica
restringida por el perfil.

La misma disciplina rige los niveles de verificación: `@verify(runtime)`
y `@verify(certified)` son dos valores de atributo; el cuerpo de la
función es idéntico. Promover el nivel de verificación es un cambio puro
de atributo, no una reescritura.

**Antipatrón:** Lenguajes que se bifurcan en dialectos incompatibles
según verificación o plataforma destino. Lenguajes que exigen un
«lenguaje de especificación» separado del de implementación. Lenguajes
donde el subconjunto verificable es estrictamente menor que el de
implementación y obliga a reescribir la función al verificarla. Verum
rechaza todo ello.

**Consecuencia:** Refactorizar una función de «desplegada sin
verificación» a «desplegada con verificación formal» consiste en elevar
el nivel de verificación y añadir, si procede, tipos de refinamiento. El
cuerpo no se toca. Lo mismo ocurre a la inversa — bajar el nivel para un
experimento rápido es un único cambio de atributo.

## 9. Auditable por construcción {#9-audit-friendly-by-construction}

Toda afirmación que hace Verum es **mecánicamente observable**. Los
portones de auditoría emiten JSON estructurado — con versión de esquema,
fijado a una versión del núcleo y apto para archivo. Compara dos
informes entre versiones para ver exactamente qué cambió en la postura
de confianza del proyecto.

Las categorías de auditoría se organizan en bandas — corrección del
núcleo, tipado arquitectónico, citas de marcos, higiene de articulación,
exportación de pruebas entre formatos, planes de mecanización,
herramientas y un agregador único que emite un veredicto vinculante para
todo el proyecto. Un paquete en verde es un compromiso estructurado de
que *cada* afirmación listada se verificó mecánicamente al ejecutar la
auditoría.

**Antipatrón:** Una afirmación de «confía en mí, está verificado» sin un
artefacto estructurado que la respalde. Una insignia cuyo significado
depende de qué ejecución de CI la generó. Un modo de verificación donde
la ausencia de advertencias se interpreta como éxito. Verum rechaza todo
ello — una auditoría en verde es un artefacto estructurado con esquema
estable y forma comparable.

**Consecuencia:** La postura de verificación de un proyecto es un
artefacto mantenible. Incorporar a un nuevo colaborador incluye leer la
crónica de auditoría en lugar de interrogar a ingenieros veteranos sobre
la frontera «real» de confianza. Las auditorías de cumplimiento pasan a
ser una comparación automatizada de crónicas. **Véase
[Architecture-as-Types → protocolo de
auditoría](/es/docs/architecture-types/audit-protocol).**

## 10. Expresividad radical donde se gana su lugar {#10-radical-expressiveness-where-it-earns-its-keep}

Los principios anteriores son restricciones. La contrapartida — lo que
Verum *sí* admite — sigue la disciplina de «expresividad donde se gana
su lugar». El lenguaje admite:

- **Tipos de refinamiento** dentro del sistema de tipos, no como una
  capa aparte. `Int { self > 0 }` es un tipo; las funciones sobre él
  funcionan con la inferencia normal; el motor de verificación descarga
  los predicados en los puntos de uso; el runtime nunca ve el
  refinamiento.
- **Tipos dependientes** con Σ, Π, tipos de identidad y caminos cúbicos.
  Un arreglo indexado por longitud `[T; n]` (o un par dependiente
  `type SizedVec is n: Int, data: [Int; n];`) cuya
  longitud es un entero a nivel de tipo se compone con llamadas
  genéricas ordinarias. Un camino `Path<A>(a, b)` entre dos valores es
  una prueba de primera clase de su igualdad.
- **Tipos lineales y afines** para recursos que deben usarse exactamente
  una vez o a lo sumo una vez. Los atributos de ligadura `@quantity(0)`,
  `@quantity(1)` y `@quantity(omega)` seleccionan cantidades
  subestructurales junto con declaraciones `affine` sin abandonar la
  disciplina estándar de comprobación de tipos.
- **Polimorfismo de rango superior** (`fn<R>(...)`) para abstracciones
  estilo transductor y código transformado en CPS.
- **Polimorfismo de filas** para registros tipados estructuralmente y
  tipos de mensajes abiertos propios de sistemas distribuidos.
- **Tipos inductivos cociente y HITs** para razonar sobre clases de
  equivalencia, mónadas libres y estructuras categóricas superiores.
- **DSL de tácticas con metaprogramación** para pruebas que el motor de
  verificación automatizado no puede cerrar por sí solo. Las tácticas
  producen términos del núcleo; el núcleo los comprueba; nada escapa a
  la frontera de confianza.
- **Evaluación en tiempo de compilación** mediante el mismo sistema de
  contextos que el runtime. La metaprogramación accede a información de
  tipos, acceso al AST, búsqueda de código y reflexión de esquemas.
- **Bajada a GPU** mediante MLIR para cargas tensoriales que necesitan
  paralelismo más allá del que proporciona la capa SIMD de la CPU.

Cada característica se rige por la misma disciplina que el resto del
lenguaje: pagar solo por lo que se usa, sin estado oculto, sin runtime
oculto; la maquinaria se borra salvo que la pidas explícitamente. Un
proyecto que no necesite caminos cúbicos no incluye maquinaria de
caminos cúbicos en su binario compilado.

## Cómo se componen los principios {#how-the-principles-compose}

Los principios se componen en una única disciplina coherente:

- **Pagar solo por lo que se usa** + **honestidad semántica** → una
  biblioteca estándar intercambiable por destino sin alterar los puntos
  de llamada.
- **Cierre en tres ejes** + **la arquitectura es un tipo** → una
  taxonomía de ciclo de vida arquitectónico donde el estado de cada cog
  es visible para el compilador y figura en los informes de auditoría.
- **La verificación es un espectro** + **una única fuente sin dialectos**
  → migración fluida de prototipo a código verificado sin reescribir los
  cuerpos.
- **Sin estado oculto** + **base de confianza legible** → una frontera de
  confianza enumerable y comprobable de principio a fin.
- **Auditable por construcción** + **la arquitectura es un tipo** →
  crónicas de auditoría comparables en las que cada cambio
  arquitectónico deja traza.
- **Pagar solo por lo que se usa** + **expresividad radical** → un
  lenguaje que admite tipos dependientes, caminos cúbicos, recursos
  lineales y metaprogramación sin imponer coste al caso sencillo.

Eliminar cualquiera de los diez cambia el lenguaje. Debilitar cualquiera
desplaza su público. Su combinación es lo que hace de Verum un único
lenguaje fuente para firmware embebido, código de aplicación, ingeniería
de corrección y matemática pura.

## Adónde ir después {#where-to-go-next}

- El [recorrido por el lenguaje](/es/docs/getting-started/tour) muestra
  esta disciplina en código.
- [Architecture-as-Types](/es/docs/architecture-types) muestra dónde se
  encuentran a escala el cierre en tres ejes y «la arquitectura es un
  tipo».
- [Verificación](/es/docs/category/verification) desarrolla el espectro
  de principio a fin.
- La [referencia gramatical](/es/docs/reference/grammar-ebnf) fija las
  formas superficiales del lenguaje.
- El [protocolo de auditoría](/es/docs/architecture-types/audit-protocol)
  operacionaliza la observabilidad mecánica.
