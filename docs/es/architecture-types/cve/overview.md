---
sidebar_position: 1
title: "CVE — Constructivo / Verificable / Ejecutable"
description: "El marco universal de corrección que Verum aplica a toda proposición: tipos, teoremas, formas arquitectónicas y pruebas por igual."
slug: "/es/docs/architecture-types/cve"
locale: "es"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Constructivo / Verificable / Ejecutable {#cve-constructive-verifiable-executable}

## Autoaplicación CVE del documento {#document-cve-declarations}

Esta página es en sí misma un artefacto CVE-L0 sujeto a la disciplina
que documenta. Según la [§4.3 terminación de la auditoría](#purpose-disclosure),
la página declara explícitamente su propósito y sus umbrales para que su
propia auditoría termine:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // every concept defined explicitly
        v_min: CveThresholdV.NamedCertification, // passes the website build and validation gates
        e_min: CveThresholdE.StructurallyReady,  // page is read-deployable on the website
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulado de la ley arquitectónica CVE
(esta página **enuncia** la ley; la ley es **aplicada** por
las páginas posteriores y operacionalizada por la
[banda CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**onstructivo / **V**erificable / **E**jecutable — es
el marco universal de corrección que Verum aplica a toda
proposición que el sistema puede portar. No es una característica
específica de Verum; es una *metadisciplina* que el lenguaje importa, aplica
recursivamente sobre sí mismo y utiliza para expresar la frontera de confianza de
cada artefacto en una forma única y legible por máquina.

La intuición motivadora es la siguiente: ante cualquier afirmación que valga la pena hacer, vale la pena
formular tres preguntas al respecto.

1. **¿Existe un constructor?** — ¿existe un procedimiento que
   produzca una instancia de aquello que se afirma (un testigo, un
   término de prueba, un valor)?
2. **¿Existe una comprobación?** — ¿existe un procedimiento efectivo que,
   dado un candidato, decida si es realmente una instancia?
3. **¿Se ejecuta?** — ¿se reduce el constructor a código máquina
   ejecutable, o permanece como un artefacto de lápiz y papel?

Las tres preguntas forman ejes ortogonales. Distintas combinaciones
producen estados cualitativamente diferentes, recogidos por los
[siete símbolos canónicos de CVE](./seven-symbols.md).

## 1. ¿Por qué un marco universal? {#1-why-a-universal-frame}

Los equipos de ingeniería utilizan habitualmente terminología ad hoc — «esto es un
borrador», «lo verificaremos más adelante», «funciona pero no está demostrado»,
«es un stub» — sin una correspondencia precisa entre la prosa y un
estado comprobable por máquina. El coste de esta holgura se acumula:

- Una función en «borrador» puede citarse desde código de producción sin que
  nadie advierta la cadena de dependencias.
- Un teorema «stub» puede constituir el fundamento de una afirmación de auditoría sin que
  nadie advierta que la auditoría se reduce a una referencia circular.
- Un tipo «obsoleto» puede ser referenciado desde una frontera «verificada»
  sin producir un diagnóstico evidente: el verificador ve el
  tipo, no ve la obsolescencia y firma la afirmación.

CVE elimina esta holgura asignando a cada artefacto un único
estado canónico tomado de un vocabulario finito y exhaustivo. No
existe «casi verificado» ni «casi un teorema». Todo artefacto se encuentra
en exactamente una configuración CVE, expuesta mediante exactamente un glifo
CVE, y ese glifo forma parte de la interfaz externamente observable del
artefacto.

### 1.1 La ingeniería del conocimiento como objeto {#knowledge-engineering}

CVE aborda una clase de artefactos más amplia que cualquier disciplina
individual: teorías y teoremas matemáticos, modelos físicos
y predicciones, sistemas de software y especificaciones, redes
neuronales y su entrenamiento, actos jurídicos y su aplicación,
estándares y protocolos, cursos y currículos, estructuras
organizativas y **cualquier otro artefacto en el que el conocimiento se
exprese para su uso**. La clase es abierta: a medida que surgen nuevas
disciplinas — derecho programable, ciencia comprobable por máquina, ecosistemas
de agentes autónomos, infraestructuras de durabilidad civilizatoria —
cada una requiere la misma disciplina arquitectónica. CVE es la
ley arquitectónica universal aplicable a todas ellas.

### 1.2 Las tres erosiones a las que debe sobrevivir un sistema de conocimiento {#three-erosions}

Todo sistema de conocimiento en CVE-L5 (nivel de corpus) cuyo propósito
declarado incluya una vida útil superior a una generación experimenta
tres clases de erosión. El marco CVE en CVE-L4 defiende
simultáneamente contra las tres cuando se aplica de CVE-L0
a CVE-L6:

1. **Erosión léxica.** Los términos cambian de significado. Lo que se lee
   con precisión en el momento de su autoría se vuelve ambiguo,
   polivalente o inaplicable décadas después. Esto afecta a
   teoremas matemáticos (cambios en la convención metamatemática),
   actos jurídicos (evolución de la doctrina jurídica),
   interfaces de software (incompatibilidades de versión) y modelos
   científicos (cambios de paradigma).

2. **Erosión instrumental.** Los sistemas de verificación, los modelos
   computacionales, los instrumentos de medición y los lenguajes de programación
   se suceden unos a otros. Una prueba en un sistema, cuando cambia la cadena de
   herramientas, requiere ser rederivada. Un programa compilado para un
   formato requiere portarse; una medición tomada con un
   instrumento requiere recalibración en la generación siguiente. Un
   sistema de conocimiento ligado a implementaciones específicas diverge
   de su entorno de ejecución.

3. **Erosión de registro.** Sin un criterio explícito, la
   frontera entre aserción formal, principio metodológico,
   observación descriptiva y gesto retórico se difumina. El
   sistema de conocimiento se llena de aserciones cuyo estado es
   indistinguible: ¿qué es comprobable?, ¿qué se acepta por fe?,
   ¿qué es ejecutable?, ¿qué es mero acompañamiento retórico?

La clausura tri-axial de CVE — testigo constructivo (defiende contra
afirmaciones infundadas), comprobación verificable (defiende contra
afirmaciones inescrutables), representación ejecutable (defiende contra
afirmaciones puramente verbales) — derrota las tres erosiones
simultáneamente. Todo corpus CVE-L5 construido con clausura CVE sobrevive
generaciones de cambio de herramientas; todo corpus CVE-L5 sin clausura CVE
se disuelve por erosión a una tasa proporcional a los ejes
ausentes.

### 1.3 El principio en una frase {#cve-principle}

Todo artefacto de conocimiento $A$ — teorema, modelo teórico,
programa, ley, protocolo, arquitectura de red neuronal, simulación,
especificación, programa educativo, estructura organizativa
— debe satisfacer simultáneamente tres ejes:

1. **Constructividad (C).** $A$ posee un testigo constructivo
   explícito: un objeto concreto que realiza $A$, o un procedimiento
   formal que produce tal objeto.
2. **Verificabilidad (V).** $A$ posee una comprobación formal de sus
   propiedades declaradas, ejecutable mecánicamente — ya sea una prueba
   en un sistema de verificación, una batería de pruebas con cobertura
   declarada, conformidad con un contrato formal o el paso por un
   protocolo de certificación estipulado.
3. **Ejecutabilidad (E).** $A$ posee una representación operativa en
   el sentido de **disposición estructural para la ejecución**: un
   programa desplegable en un entorno adecuado; un funtor
   que actúa entre categorías; un protocolo desplegable entre
   partes; una instrucción para un ejecutor; una ley con un
   procedimiento de aplicación; un modelo entrenado listo para aceptar
   entradas; un escenario de simulación. Disposición como propiedad del
   artefacto, distinta del hecho de la ejecución presente
   y de la crónica a posteriori de ejecuciones pasadas — véanse
   los [tres sentidos de E](./three-axes.md#three-senses).

La violación de cualquier eje **en relación con el propósito declarado del
artefacto** (véase [terminación de la auditoría](#purpose-disclosure))
califica a $A$ como defectuoso y desencadena una de tres acciones:
reposición del componente faltante, degradación de estado o
eliminación. CVE es **arquitectónico**, no específico de una
materia: no se deriva desde el interior de un único dominio, sino que se
**elige** como ley de construcción. La justificación es
operacional: cuando se aplica de forma coherente, CVE protege cualquier
sistema de conocimiento frente a las tres erosiones de la §1.2, garantiza la
compatibilidad con la evolución de las herramientas y respalda la
durabilidad.

CVE es **una** ley arquitectónica posible de la ingeniería del
conocimiento, no la única concebible. Son imaginables triparticiones
alternativas y pueden resultar racionales bajo objetivos
distintos. La ventaja de CVE es la clausura operacional sobre
tres ejes elegidos de modo que cubran el ciclo completo desde la
construcción del artefacto, pasando por su verificación, hasta su
uso ejecutable. Adoptar CVE es adoptarlo por estas
propiedades, no como dogma. Declarar el sustrato cognitivo
(véase la §4.1 más abajo) forma parte de esa honestidad operacional.

## 2. Los tres ejes en detalle {#2-the-three-axes-in-detail}

### 2.1 Constructivo (C) {#2-1-constructive-c}

Una afirmación es **constructiva** cuando existe un procedimiento que produce
una instancia — un valor, un término de prueba, un testigo — que el sistema
puede manipular como objeto de primera clase.

| Modo | Significado | Ejemplo |
|---|---|---|
| **Presente** | Un constructor está realizado en el lenguaje; el testigo es computable. | `fn id<T>(x: T) -> T { x }` — un constructor para la identidad polimórfica. |
| **Parcial** | Un constructor está *formulado* pero no realizado; el tipo testigo existe pero no se exhibe ningún habitante. | `type Halts is (Program);` declarado sin un productor constructivo de testigo. |
| **Ausente** | Sin constructor, ni siquiera parcial; la afirmación es puramente descriptiva. | «X es un problema difícil». |

La constructividad no es binaria; es la afirmación de que se puede
*entregar a alguien* una instancia. Un teorema demostrado por reducción al absurdo clásica
sin construcción de testigo es *menos* constructivo que uno
demostrado exhibiendo el testigo — aunque ambos sean igualmente verdaderos.

### 2.2 Verificable (V) {#2-2-verifiable-v}

Una afirmación es **verificable** cuando existe un procedimiento efectivo
(procedimiento de decisión, comprobador de tipos, recomprobador del núcleo o
reproducción de certificados de prueba) que, dado un testigo candidato,
decide si satisface la afirmación.

| Modo | Significado | Ejemplo |
|---|---|---|
| **Presente** | El sistema porta una comprobación algorítmica que se ejecuta en tiempo acotado. | Tipo de refinamiento `Int { self > 0 }` — el motor de verificación formal decide las instancias. |
| **Condicional** | La comprobación es efectiva únicamente bajo supuestos declarados. | «Detención sobre entradas terminantes» — comprobable solo si se da la terminación. |
| **Ausente** | Sin comprobación, ni siquiera parcial; la afirmación se asevera sin procedimiento. | Un Postulado `[P]` citado de un corpus externo (V interno ausente, delegado externamente). |

La verificabilidad es el *sustrato de auditoría*. Una afirmación constructiva
pero no verificable aún puede ser útil (el testigo existe), pero
ningún tercero puede confirmarla sin rederivar el testigo desde
cero.

### 2.3 Ejecutable (E) {#2-3-executable-e}

Una afirmación es **ejecutable** cuando el constructor se reduce a código
ejecutable en una máquina destino — bytecode, nativo, núcleo de GPU — sin
perder la propiedad que la afirmación asevera.

| Modo | Significado | Ejemplo |
|---|---|---|
| **Presente** | El constructor se extrae a un programa o binario ejecutable a velocidad nativa (el umbral de paridad). | Una función `@verify(formal)` con `@extract(verum)`. |
| **Trivial** | La ejecutabilidad no está en cuestión; la afirmación es una definición o un marcador de frontera. | Una declaración `type X is …;`. |
| **Ausente** | El constructor existe en la metateoría pero no se reduce a código ejecutable. | Muchos teoremas de matemática clásica cuyas pruebas usan AC. |

La ejecutabilidad es lo que hace que la verificación *aterrice* en producción.
Verum prefiere decididamente pruebas positivas en C, V y E porque
son las que entregan código en producción; el razonamiento únicamente clásico se
permite, pero queda marcado.

## 3. La ortogonalidad de los tres ejes {#3-the-orthogonality-of-the-three-axes}

Los tres ejes son *independientes*. Toda combinación de presente /
ausente entre los tres constituye un estado significativo, y los
[siete símbolos canónicos de CVE](./seven-symbols.md) cubren exactamente las
combinaciones que surgen en la práctica. Algunas celdas ilustrativas:

| C | V | E | Glifo | Nombre del estado |
|---|---|---|---|---|
| presente | presente | presente | `[T]` | **Teorema** — clausura completa; la afirmación más fuerte que Verum puede hacer. |
| presente | trivial | presente | `[D]` | **Definición** — una frontera fijada por estipulación; nada que demostrar. |
| cond. | cond. | cond. | `[C]` | **Condicional** — demostrado bajo hipótesis enumeradas. |
| presente | ext. | presente | `[P]` | **Postulado** — aceptado mediante cita externa. |
| parcial | ausente | ausente | `[H]` | **Hipótesis** — especulativa, con un plan de maduración. |
| ausente | ausente | ausente | `[I]` | **Interpretación** — solo descriptiva; estado transicional. |
| n/a | n/a | n/a | `[✗]` | **Retractado** — retirado, conservado para registro. |

La tabla completa con la interpretación de cada celda se encuentra en
[Siete configuraciones](./seven-configurations.md).

## 4. CVE se aplica recursivamente — a sí mismo {#4-cve-applies-recursively-to-itself}

CVE es *autoaplicable*. El marco CVE es en sí mismo una proposición
sobre la cual el propio marco formula las mismas tres preguntas:

- ¿Es el marco **constructivo**? Sí — los siete símbolos se
  realizan como variantes de un tipo Verum `type Lifecycle is …`; la
  tabla de configuraciones se realiza como
  `seven_configurations_closure_witness`.
- ¿Es el marco **verificable**? Sí — el manifiesto en el lado del núcleo
  de los símbolos CVE y las pruebas de anclaje entre lados comprueban la
  paridad de variantes frente a la superficie fuente de Verum.
- ¿Es el marco **ejecutable**? Sí — cada compuerta de auditoría que
  consume estados CVE es un subcomando ejecutable de `verum audit`.

Esta recursión no es decorativa. Es la disciplina de
**higiene de articulación L6**: un marco que no puede articularse a sí
mismo en su propio vocabulario es, por construcción, más débil que los
artefactos que pretende clasificar. CVE sobrevive a la autoaplicación.

### 4.1 Declaración del sustrato cognitivo {#substrate-disclosure}

CVE opera bajo un modo cognitivo específico: el sustrato
**analítico-descomposicional**. La descomposición CVE
se apoya en una forma concreta de leer un artefacto de conocimiento: la
unidad de $A$ se descompone en tres proyecciones distinguibles
(C, V, E), y su madurez se lee como la satisfacción simultánea
de las tres. Las operaciones son: diferenciar
las proyecciones, comprobar cada una por separado y ensamblar el
veredicto. Este es el sustrato cognitivo operativo del
principio.

El modo analítico-descomposicional **no es la única** manera de
trabajar con artefactos de conocimiento. Existen sustratos alternativos:
los modos **holístico-relacionales** evalúan un artefacto como un
nodo no descomponible en una red de relaciones (por ejemplo,
la vitalidad de un conjunto artesanal, la madurez de una red
profesional, la durabilidad de una tradición mediante su reproducción
multigeneracional); los modos **centrados en la acción** tratan la acción misma
como el artefacto (maestría artesanal, disciplinas de ejecución);
los modos **transmisores de tradición** sitúan la identidad en la
reproducción multigeneracional.

La higiene operacional exige que el marco **conozca su propio
modo** y no se haga pasar por un aparato universal-neutral.
CVE no subsume estos sustratos; afirma únicamente que su
descomposición es operacionalmente productiva y aplicable a
**todo artefacto que admita articulación explícita**. Los artefactos
que existen en un modo de no articulabilidad por principio (la
experiencia viva de un maestro, un estilo idiosincrásico, un fino
sentido de situación) no quedan cubiertos por la auditoría CVE — esa es una
frontera explícita de aplicabilidad, la
[distinción entre zona CVE y fuera de la zona CVE](#cve-zone).

Los sustratos alternativos siguen siendo compatibles con CVE bajo un
marcado explícito de fronteras: donde sus objetos intersecan el
contorno articulable, se aplica CVE; más allá de ello, rigen sus propios
criterios de madurez. Compatibilidad, no concesión.

| Sustrato | Modo operacional | Cuándo se aplica la zona CVE |
|---|---|---|
| **`AnalyticDecompositional`** | El artefacto se descompone en proyecciones K/V/E, cada una evaluada por separado, y el veredicto se ensambla. | Por defecto para `@arch_module(...)`; el sustrato CVE canónico. |
| **`HolisticRelational`** | El artefacto se evalúa como un nodo no descomponible en una red de relaciones. | Tradición viva, madurez de una red profesional, conjunto histórico — CVE captura solo el *contorno articulable transmisible*. |
| **`ActionCentric`** | La acción ES el artefacto (maestría artesanal, disciplinas de ejecución). | CVE captura el protocolo + marcadores medibles; la maestría no articulable queda fuera de la zona CVE. |
| **`TraditionTransmitting`** | La identidad del artefacto reside en la reproducción multigeneracional. | CVE captura los invariantes articulables del linaje de transmisión. |

El enum `CognitiveSubstrate` en el lado de Verum
(`core/architecture/types.vr::CognitiveSubstrate`) expone los cuatro. En
cogs `[T]` en modo estricto, omitir una declaración explícita de sustrato
desencadena
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
operacionalmente indistinguible de una afirmación vacua de universalidad.

#### Zona CVE frente a fuera de la zona CVE {#cve-zone}

CVE captura el **contorno articulable transmisible** de cada
artefacto: la parte que sobrevive al cambio de ejecutor sin
pérdida de identidad. Existen aspectos de la maestría que no son
transmisibles por instrucción y surgen únicamente mediante el trabajo
individual: la estética de un artesano, una solución original en una situación
inédita, una mano reconocible. Estos **no** son una envoltura
externa alrededor de un núcleo formalizable y **no** son una
esencia extraformal de la práctica: son un **objeto
separado** con el que CVE no trabaja por construcción, al igual
que con cualquier fenómeno no regularmente individual. Su presencia es
legítima; simplemente no caen en la zona CVE del
contorno transmisible y no están sujetos a auditoría CVE. Una práctica
madura **sabe con claridad** qué parte de sí se transmite
(zona CVE) y qué parte surge en la obra individual del maestro (fuera de la
zona CVE), y no confunde los registros.

La crítica de CVE a los modos *ingenuos* centrados en la acción o en la
tradición apunta a violaciones de registro L6 no atendidas: apelaciones a
«la intuición individual del maestro», «experiencia intransmisible»,
«cualidades accesibles solo a los iniciados» —
estas violan el eje C (sin procedimiento transmisible) y el eje V
(sin criterio comprobable). Una práctica madura centrada en la acción
elimina estas apelaciones mediante protocolos explícitos, marcadores
medibles y procedimientos de certificación. Esto no hace que la
práctica sea menos «profunda»: la hace **verificablemente transmisible**.

### 4.2 Frontera de anclaje formal {#anchoring-disclosure}

> **Declaraciones de sección.** `FormalAnchoring`:
> `CurryHowardLawvere` — esta sección ES la formulación canónica
> del anclaje CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definición (el anclaje CHL
> se define aquí; no es un teorema por demostrar).

En la tradición de fundamentos matemáticos, la clausura tri-axial de CVE
posee un **anclaje formal** desarrollado — la tríada
**Curry-Howard-Lawvere** (CHL):

| Eje CVE | Registro | Correspondencia formal |
|---|---|---|
| **C** — Constructividad | teoría de tipos | programas como términos (interpretación BHK: una proposición es un tipo, una prueba es un término) |
| **V** — Verificabilidad | lógica formal | proposiciones como tipos (Curry-Howard) |
| **E** — Ejecutabilidad | teoría de categorías | funtores como transformaciones (semántica categórica de Lawvere) |

**Correspondencia de Curry-Howard** (CVE-L4): existe una
biyección $\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
entre pruebas en deducción natural de la proposición $P$ y términos
de tipo $P$ en el cálculo lambda simplemente tipado, y de forma análoga para
teorías de tipos más ricas. En sistemas con tipos dependientes (Idris,
Lean 4, Agda, Coq) la correspondencia es operacional:
la comprobación de tipos implementa la verificación formal mediante esta
biyección.

**Semántica categórica de Lawvere** (CVE-L4): para cada sistema
lógico $\mathcal{L}$ existe una categoría $\mathsf{Syn}(\mathcal{L})$
en la que la derivabilidad $\Gamma \vdash \varphi$ corresponde a la
existencia de morfismos $\Gamma \to \varphi$. Un funtor
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
transporta derivaciones canónicamente entre sistemas.

**Fundamentos univalentes (Voevodsky)** (CVE-L4): en teoría homotópica
de tipos, el axioma de univalencia $(A \simeq B) \simeq (A = B)$
identifica tipos equivalentes con tipos iguales. Bajo esta
identificación, proposiciones, pruebas y programas se convierten en
tres proyecciones de un mismo objeto; la compatibilidad estructural de
los tres registros CVE queda garantizada por la univalencia.

CHL es el anclaje **epónimo y más desarrollado**. **No**
es el único válido. Otros dominios tienen sus propios
trirregistros en distintos grados de formalización. El enum
`FormalAnchoring` de Verum lo hace explícito:

| Anclaje | Trirregistro | Etapa de formalización |
|---|---|---|
| **`CurryHowardLawvere`** | lógica ↔ tipos ↔ categorías | El más desarrollado; canónico para matemáticas/IS |
| **`AutomataTheory`** | gramáticas ↔ autómatas ↔ lenguajes | Maduro, formalizable |
| **`ControlTheory`** | ecuaciones de estado ↔ funciones de transferencia ↔ realizaciones | Maduro en contextos clásicos |
| **`DistributedProtocols`** | especificaciones ↔ modelos de ejecución ↔ trazas observables | Investigación activa |
| **`FunctionalSystems`** | síntesis aferente ↔ programa de acción ↔ aceptor de resultados | Biología conductual, fisiología cognitiva |
| **`InstitutionalDesign`** | estructura normativa ↔ procedimiento de decisión ↔ prácticas estabilizadas | Instituciones sociales |
| **`CustomAnchoring(name)`** | registrado por el usuario | Catálogo abierto |

CHL es el epónimo, **no** el único anclaje válido. CVE se aplica
en dos regímenes: **CVE metodológico** (antes del anclaje formal en
un dominio) y **CVE formal anclado** (después). Un cog `[T]` Teorema
bajo un fundamento distinto de CHL (`CustomFoundation`) sin un
`FormalAnchoring` declarado
(`core/architecture/types.vr::FormalAnchoring`) desencadena
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` en modo estricto, `Warning` en caso contrario; predicado
`check_anchoring_overextension` en
`crates/verum_kernel/src/arch_anti_pattern.rs`):
el artefacto hereda silenciosamente una semántica CHL que no satisface.

El anclaje formal **no** afirma que CVE se aplique únicamente donde
CHL sea directamente derivable. El principio CVE se aplica **antes**
y **después** de establecer un anclaje formal completo en un
dominio. *Antes*, como disciplina metodológica con
criterios C/V/E específicos del dominio. *Después*, como teorema formal
sobre la clausura triple, con garantías de invariancia respecto a la cadena de herramientas
análogas a la invariancia de Yoneda en matemáticas categóricas.
Distinguir ambos regímenes es esencial: el paradigma CHL
no debe extrapolarse a dominios en los que la
formalización correspondiente aún no se ha construido.

### 4.3 Terminación de la auditoría mediante el Purpose declarado {#purpose-disclosure}

Una auditoría CVE ingenua no posee criterio de terminación incorporado: cada
inspección podría revelar un refinamiento, y la auditoría deriva hacia un
pulido infinito. La regla de decisión (reponer / degradar /
eliminar; véase [seven-configurations §10](./seven-configurations.md#deciding-rule))
responde *qué hacer con un artefacto defectuoso*, pero no *cuándo
ha concluido la auditoría*. Sin un criterio de terminación explícito,
la auditoría entra en un bucle infinito: cada inspección halla un
refinamiento, el artefacto «mejora» pero nunca se cierra como
maduro, y los recursos de auditoría se consumen en un pulido perenne. Esta
es una forma de deterioro silencioso: la auditoría parece estar funcionando,
pero nunca termina.

La auditoría se cierra en relación con el **propósito declarado** de cada
artefacto: el rol para el cual se construye, con umbrales explícitos
en cada uno de los tres ejes. La declaración se fija
**antes** de que comience el trabajo:

- qué **nivel del eje C** basta (testigo constructivo
  completo / esquema de construcción con parámetros tipados /
  implementación de referencia en un dominio acotado);
- qué **profundidad del eje V** se requiere (verificación formal
  completa / comprobación de tipos más batería de pruebas con cobertura
  declarada / superación de una certificación nombrada);
- qué **forma del eje E** debe alcanzarse (disposición estructural
  para despliegue en cualquier entorno de la clase declarada /
  disposición en un entorno específico / representación
  funtorial en una categoría).

El registro `Purpose` y los enums de umbral (`CveThresholdK`,
`CveThresholdV`, `CveThresholdE`) del lado de Verum en
`core/architecture/types.vr` (reflejados en
`crates/verum_kernel/src/arch.rs`) enumeran los niveles por eje:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Cuando la configuración alcanza los umbrales, la auditoría se cierra —
**no se toma ninguna acción adicional**, el artefacto es sólido para su
rol declarado. Sin un propósito declarado,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(predicado `check_boundless_audit` en
`crates/verum_kernel/src/arch_anti_pattern.rs`) se dispara con
severidad `Error` sobre cualquier cog con `strict: true`: la auditoría
se convierte en crítica perenne en lugar de un procedimiento terminante.

La terminación mediante propósito declarado no es una relajación del
rigor: es la distinción portante entre una **auditoría con
propósito** y un **pulido infinito** que, para sistemas
Turing-completos, queda prohibido por el teorema de Rice y, para modelos entrenados,
queda prohibido por la opacidad natural de los pesos de alta dimensión.

#### Cuatro funciones de cada ronda de auditoría {#four-functions-of-every-audit-round}

Cada ronda completa de auditoría ejecuta cuatro funciones operacionalmente distintas:

1. **Diferenciación** — determinar en qué eje el artefacto
   está cerrado y en cuál no.
2. **Orientación a objetivos** — comparar la configuración observada frente a
   los umbrales declarados.
3. **Traducción** — convertir los defectos observados en una de las
   tres acciones de decisión:
   [reponer, degradar, eliminar](./seven-configurations.md#deciding-rule).
4. **Terminación** — emitir «auditoría completa» o «se requiere otra
   ronda» según la comparación.

Las tres primeras operan en cada ronda; la cuarta determina
si habrá una ronda siguiente. Sin una función de terminación explícita,
las tres primeras giran en vacío. Una auditoría CVE que no
llega a «completa» o «incompleta, se requiere la siguiente acción»
no es una auditoría, sino **crítica perenne**.

#### La cuarta resolución — preservar sin cambios {#the-fourth-resolution-preserve-unchanged}

La regla de decisión (reflejada en
[seven-configurations](./seven-configurations.md#deciding-rule))
aplica las tres acciones cuando la configuración **no alcanza**
los umbrales declarados. Cuando la configuración **sí los alcanza**,
ninguna de las tres acciones se aplica: el artefacto se
preserva en su forma actual y la auditoría se cierra. Esta
cuarta resolución — **preservación sin cambios** — es el
resultado normal de una auditoría exitosa; no se enumera como una
acción separada porque es la *no aplicación* de las
tres, no una cuarta alternativa.

### 4.4 Estabilidad ante la evolución de las herramientas {#tool-stability}

CVE sobrevive a generaciones de cambios en las herramientas mediante tres
salvaguardas superpuestas:

1. **Invariancia por eje respecto a las herramientas.**
   - El **Eje C** no está atado a ningún paradigma constructivo
     específico. BHK, la teoría de tipos de Martin-Löf, la teoría cúbica de
     tipos, cualquier paradigma constructivo futuro — todos satisfacen
     el requisito de un testigo constructivo explícito.
   - El **Eje V** no está atado a un sistema de verificación
     específico. Lean, Coq, Agda, Isabelle, marcos de pruebas,
     procedimientos de certificación o sus sucesores ofrecen todos
     comprobabilidad mecánica.
   - El **Eje E** no está atado a un modelo computacional
     específico. Máquina de Turing, cálculo lambda, programas estructurados
     monádicamente, computación homotópica, arquitecturas
     neuronales, protocolos desplegables, estatutos — cada uno
     aporta una representación ejecutable en su dominio.

   Cuando cambia la cadena de herramientas, CVE se **reancla** sobre los nuevos
   instrumentos. El principio arquitectónico no está atado a
   implementaciones específicas.

2. **Invariancia de Yoneda de las definiciones universales.** Los conceptos
   definidos mediante propiedades universales se transportan canónicamente
   entre categorías: esta es la segunda salvaguarda. Renombrar
   el aparato categórico no hace perder el significado de las
   caracterizaciones universales.

3. **Metaseguro de estratificación.** En CVE-L1 (metalenguaje)
   todo espacio de sistemas formales lo bastante rico como para codificar
   la aritmética recursiva primitiva se estratifica por potencia de
   formalización: sistemas efectivos, fundamentos de completitud
   suficiente, clasificadores, clasificadores maximales, una hipotética
   clase absoluta. Los teoremas de imposibilidad existentes
   (Gödel, Tarski, Lawvere y sus
   generalizaciones) muestran que la clase absoluta superior es vacía.
   Esta invariancia de estrato sobrevive a cambios en los formalismos
   concretos: solo cambia el sistema dentro de un estrato.

El efecto compuesto de las tres salvaguardas es que un corpus
construido con clausura CVE sobrevive generaciones de cambio de herramientas
sin pérdida de contenido. Un corpus **no** construido con clausura CVE
no sobrevive a la evolución instrumental; uno construido con clausura CVE
sí lo hace. Esta es la razón portante para elegir CVE como
principio arquitectónico.

## 5. CVE y las siete capas {#5-cve-and-the-seven-layers}

CVE es estratificado. Las mismas tres preguntas arrojan respuestas diferentes
cuando se formulan en el nivel de *objeto* frente al *metanivel* frente al
*metanivel de orden superior*. Verum utiliza una estratificación de siete capas:

| Capa | Sujeto | Ejemplo de pregunta |
|---|---|---|
| **L0** | El objeto — código, valor, enunciado del teorema | «¿Es `add(2, 3) = 5` C-V-E?» |
| **L1** | La prueba — el término de prueba o certificado | «¿Es la prueba de `add(2, 3) = 5` C-V-E?» |
| **L2** | El método de prueba — la táctica / estrategia / motor de verificación | «¿Es la *táctica* empleada C-V-E?» |
| **L3** | El fundamento del método de prueba — la metateoría | «¿Es ZFC + 2-inacc C-V-E?» |
| **L4** | La forma arquitectónica que porta la prueba | «¿Es la `Shape` del cog C-V-E?» |
| **L5** | La comunicación de la prueba a un lector | «¿Es el informe de auditoría C-V-E?» |
| **L6** | El marco mismo — CVE aplicado a CVE | «¿Es CVE C-V-E?» |

Cada compuerta de auditoría apunta a una capa específica, y
`verum audit --bundle` registra los resultados actuales de ejecución de
las compuertas bajo un nuevo identificador de ejecución
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Descargar una obligación en una capa dada requiere la evidencia exacta
para esa capa en lugar de inferirla a partir de un resumen de paquete.

La discusión completa se encuentra en [Siete capas](./seven-layers.md). Una
discusión complementaria sobre las **prohibiciones de registro L6** — las
trampas antifilosóficas específicas que L6 prohíbe — se encuentra en
[Higiene de articulación](./articulation-hygiene.md).

## 6. Por qué esto importa en la revisión de código {#6-why-this-matters-in-code-review}

Suponga que está revisando un PR. El PR añade una función que invoca
un módulo marcado como `Lifecycle.Hypothesis(ConfidenceLevel.High)`. El
revisor formula tres preguntas CVE:

- C: ¿tiene la hipótesis un constructor? — normalmente no; eso es
  lo que la convierte en hipótesis.
- V: ¿existe una comprobación? — normalmente no.
- E: ¿se ejecuta? — normalmente no.

El PR está, por tanto, citando `[H]` desde un contexto que el tipo de la
función afirma que es al menos `[C]`. El detector
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) de ATS-V
reconoce este patrón estáticamente y rechaza la compilación. El
revisor no necesita *recordar* que `Hypothesis` está por debajo de
`Conditional` en el conjunto parcialmente ordenado del ciclo de vida;
la fase arquitectónica lo gestiona automáticamente.

Este es el beneficio práctico de CVE: toda pregunta de revisión de código
que antes requería conocimiento tribal se convierte en un diagnóstico RFC
estable con un único nombre canónico.

## 7. CVE no es específico de Verum {#7-cve-is-not-verum-specific}

Los tres ejes C / V / E son una *metadisciplina*. Se aplican a:

- **Matemáticas** — una prueba constructiva de un teorema clásico
  es C-positiva; una prueba de existencia no constructiva es C-ausente.
- **Ingeniería de software** — un comentario «TODO» es C-ausente /
  V-ausente / E-ausente (`[I]` canónico); una prueba basada en propiedades que
  supera 1000 entradas aleatorias es C-parcial / V-parcial / E-positiva.
- **Documentación** — un postulado aceptado respaldado por una cita
  externa es C-presente / V-externo / E-presente (`[P]` canónico).
- **Diseño arquitectónico** — un diagrama dibujado a mano es C-parcial /
  V-ausente / E-ausente; una anotación `Shape` de ATS-V es C-positiva /
  V-positiva (el comprobador arquitectónico es el procedimiento de
  decisión) / E-trivial (las definiciones no se ejecutan).

La contribución de Verum no es el marco — el marco es más antiguo
que Verum — sino la *mecanización* del marco: el estado CVE de cada
artefacto es calculado por el compilador, expuesto por las
herramientas y portante en las comprobaciones arquitectónicas.

### 7.1 Frontera de linaje {#lineage-boundary}

El CVE de Verum hereda cinco líneas formales de la **tradición
matemático-ingenieril occidental** de fundamentos y diseño de
sistemas: la línea en la que CHL (véase la §4.2 arriba) está más desarrollado
y las disciplinas de ingeniería alcanzan el nivel de estándares
internacionales con diseño contractual explícito.

| Linaje | Eje cubierto | Contribución |
|---|---|---|
| **Programa de Hilbert** | V | exigía la verificabilidad completa de las matemáticas mediante reducción a un conjunto finito de reglas formales; cuestionado por la incompletitud de Gödel, pero la contribución metodológica — verificación explícita — se convirtió en el estándar de todo sistema formal maduro |
| **Constructivismo de Brouwer–Bishop** | C | exigía testigos constructivos para toda afirmación existencial; CVE hereda la primacía del testimonio constructivo, aunque no lo exige en exclusiva (los pasos clásicos son admisibles bajo marcado explícito de estado) |
| **Correspondencia de Curry–Howard** | C ↔ V | primer ejemplo sistemático de clausura biaxial; fundamento de los sistemas de tipos dependientes (Idris, Lean 4, Agda) |
| **Semántica categórica de Lawvere** | V ↔ E | segundo puente: cada sistema lógico tiene una semántica categórica; uso sistemático del aparato categórico para la representación ejecutable |
| **Fundamentos univalentes (Voevodsky)** | C ↔ V ↔ E | primera clausura triple sistemática en teoría homotópica de tipos; el axioma de univalencia garantiza la compatibilidad estructural de tres registros en el contexto univalente |

CVE también hereda programas de ingeniería: **Hoare** (semántica
formal de programas, contratos, invariantes — C y V en software);
**el lenguaje de patrones de Alexander** (realización protoformal de
los tres ejes en arquitectura); **ingeniería de sistemas**
(ISO/IEC/IEEE 15288, modelo en V, diseño basado en contratos — tres
ejes al nivel de grandes sistemas); **pruebas de seguridad
criptográfica** (modelo de adversario, prueba formal, auditoría de implementación —
tres ejes en criptografía). CVE es la generalización sistemática
de todos estos programas: una ley que hereda las
mejores prácticas de las disciplinas formales y de ingeniería, no una
doctrina ni una postura filosófica.

La elección del linaje matemático-ingenieril occidental **no es
neutral**: es la línea en la que CHL ha cristalizado en su forma
moderna y las disciplinas de ingeniería han alcanzado el nivel de
estándares internacionales con diseño contractual explícito.
El linaje es una *constatación de la disposición formal actual*,
no una preferencia.

Existen tradiciones paralelas de trabajo estricto sobre el conocimiento en otros
contextos cultural-formales y permanecen como direcciones abiertas:

- **Lógica clásica india (Nyāya)** — teoría formal de la inferencia
  mediante silogística de cinco miembros, tipología sistemática de
  errores de razonamiento, los *pramāṇas* (criterios de cognición
  válida).
- **Metodología islámica medieval (kalām, uṣūl al-fiqh)** —
  trabajo sistemático de fundamentos, jerarquía de fuentes, procedimiento
  formalizado para conciliar precedentes; taxonomía madura de estados
  paralela al esquema de siete símbolos.
- **Codificación china del derecho** — códigos sistémicos Tang/Song/Ming/Qing
  con procedimiento explícito de aplicación, disciplina
  precedencial y protocolos metaadministrativos integrados.
- **Análisis conceptual budista** — tetralema Mādhyamika como
  procedimiento formal de refutación, taxonomía abhidharma de dharmas y
  epistemología de Dignāga–Dharmakīrti.
- **Silogística antigua y helenística** — lógica peripatética /
  estoica transmitida a través de comentaristas árabes y latinos;
  parcialmente absorbida en la línea occidental y parcialmente
  preservada como linaje paralelo.

Estas tradiciones **no** se citan como anclajes fundacionales
porque sus correspondencias formales con los ejes K/V/E
requieren un trabajo sistemático independiente aún no completado en esta
documentación. Establecer tales correspondencias es una dirección abierta
de investigación; CVE no reivindica exclusividad occidental, y
los anclajes paralelos (según la §4.2) son bienvenidos a medida que madure
su formalización.

## 8. Cómo leer una base de código clasificada con CVE {#8-how-to-read-a-cve-classified-codebase}

Todo cog de Verum declara su `Shape.lifecycle` como uno de los
[siete glifos canónicos](./seven-symbols.md). Un vistazo a
`@arch_module(lifecycle: …)` indica el estado CVE del cog en una
sola capa (L4 — la forma arquitectónica). Para obtener la imagen completa de
siete capas, inspeccione cada obligación y su evidencia. El comando
`verum audit --bundle` ejecuta las compuertas configuradas y registra los resultados actuales de
ejecución. No establece una prueba de siete capas: `l4_load_bearing` es falso,
y los archivos heredados por compuerta no se importan como evidencia vinculada. Véanse el
[protocolo de auditoría](../audit-protocol.md) y la
[reproducción nativa](../../tooling/native-proof-replay.md).

## 9. CVE en tres frases {#9-cve-in-three-sentences}

Si esta página resulta demasiado larga, he aquí el núcleo:

> Una afirmación es real en la medida en que es **constructiva**
> (alguien puede producir un testigo), **verificable** (un procedimiento
> decide sobre el testigo) y **ejecutable** (el testigo se reduce a
> código ejecutable). Todo artefacto de Verum porta uno de siete
> estados CVE canónicos, expuesto como glifo y aplicado en todas las
> comprobaciones arquitectónicas. El marco CVE se autoaplica
> recursivamente: sobrevive a ser clasificado por sí mismo, que es la
> propiedad que lo hace adecuado como fundamento y no como mera
> convención.

Para la mecánica técnica véanse
[tres ejes](./three-axes.md), [siete configuraciones](./seven-configurations.md),
[siete símbolos](./seven-symbols.md), [siete capas](./seven-layers.md),
[higiene de articulación](./articulation-hygiene.md). Para el modo en que
CVE se conecta con la primitiva `Lifecycle` de ATS-V véase
[primitives/lifecycle](../primitives/lifecycle.md).
