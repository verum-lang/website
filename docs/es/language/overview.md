---
sidebar_position: 1
title: Descripción general del lenguaje
description: "El mapa de la superficie del lenguaje Verum: estructura léxica, tipos, memoria, contextos, propiedades computacionales, metaprogramación y pruebas."
locale: "es"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/es/docs/language/overview"
---

# Referencia del lenguaje — Descripción general {#language-reference-overview}

Esta sección constituye la **descripción normativa** de la superficie del
lenguaje Verum. Donde esta sección y la
[referencia de la gramática](/es/docs/reference/grammar-ebnf) discrepen, prevalece
la gramática: todo lo documentado aquí corresponde a una producción de la
gramática.

Si es nuevo en Verum, lea
**[Modelo mental y Piedra de Rosetta](/es/docs/getting-started/mental-model)**
para obtener un mapa comparativo de 5 minutos de los cambios de paradigma
principales, o realice el recorrido práctico en
**[Primeros pasos → Recorrido](/es/docs/getting-started/tour)**. Vuelva aquí
siempre que necesite las reglas exactas detrás de una característica.

## Las siete capas concéntricas del lenguaje {#the-seven-concentric-layers-of-the-language}

La sintaxis concreta de Verum se apila en **siete** capas conceptuales (de la
Capa 0 a la Capa 6). Cada capa es ortogonal y aporta un tipo preciso de
significado.

| Capa | Nombre | Formas representativas |
|------|--------|------------------------|
| **6** | DSL de pruebas | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Meta | `meta fn`, `quote { … }`, macros con `@`, `@cfg`, empalmes |
| **4** | Contextos, Propiedades y Capacidades | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Memoria | copia por valor por defecto, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Tipos | refinamiento, dependientes, protocolo, HKT, genéricos |
| **1** | Expresiones | flujo de control, coincidencia de patrones, clausuras, comprensiones |
| **0** | Léxica | literales, identificadores, operadores, 3 palabras clave reservadas principales |

```mermaid
flowchart BT
    L0["Capa 0 — Léxica<br/><i>literales · identificadores · 3 palabras clave reservadas principales</i>"]
    L1["Capa 1 — Expresiones<br/><i>flujo de control · coincidencia de patrones · clausuras</i>"]
    L2["Capa 2 — Tipos<br/><i>refinamiento · dependientes · protocolo · HKT</i>"]
    L3["Capa 3 — Memoria<br/><i>copia por valor · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Capa 4 — Contextos, Propiedades y Capacidades<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Capa 5 — Meta<br/><i>meta fn · quote · macros con @ · @cfg</i>"]
    L6["Capa 6 — DSL de pruebas<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Puede escribir Verum productivo en cualquier capa. Las capas 0–1 ofrecen un
lenguaje de sistemas limpio, orientado a expresiones, con copia por valor por
defecto y sin peleas con el verificador de préstamos desde el primer día. Añada
la Capa 2 para obtener invariantes más sólidos, la Capa 3 para control de
referencias de costo cero y recursos `affine`/`linear`, y la Capa 4 para
inyección explícita de dependencias en tiempo de ejecución (`using [...]`) y
atenuación de capacidades (`with [...]`). Las capas 5–6 son opcionales: solo
paga por lo que utiliza.

## Elegir la abstracción adecuada {#choosing-the-right-abstraction}

| Necesidad | Construcción | Ejemplo de sintaxis |
|---|---|---|
| Campos de datos con nombre (struct) | Tipo de registro | `type User is { id: Int, name: Text };` |
| Conjunto cerrado de alternativas (enum / ADT) | Tipo suma | `type State is Idle \| Running(Int);` |
| Envoltorio de dominio distinto sin costo adicional | Newtype | `type UserId is (Int);` |
| Valor restringido por un predicado | Tipo de refinamiento | `type Port is Int { self >= 1 && self <= 65535 };` |
| Recurso que no puede duplicarse ni descartarse en silencio | Tipo `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Contrato de comportamiento polimórfico | Protocolo | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Inyección de dependencias en tiempo de ejecución (simulable, con ámbito) | Contexto + `using` / `provide` | `fn load() using [Database, Logger]` |
| Atenuación de métodos/autoridad en tiempo de compilación | Restricción de capacidad | `conn: Connection with [Read]` |

:::info{title="Contextos frente a Propiedades computacionales (sin efectos algebraicos)"}
Verum separa intencionalmente la **inyección de dependencias en tiempo de
ejecución** del **seguimiento de efectos secundarios en tiempo de compilación**,
y **no** utiliza efectos algebraicos:

| Mecanismo | Sintaxis | Qué modela | Fase |
|-----------|----------|------------|------|
| **Sistema de contextos** | `context`, `provide`, `using [...]` | Dependencias intercambiables en tiempo de ejecución (`Database`, `Logger`, `FileSystem`, `Clock`) | Tiempo de ejecución (DI explícita) |
| **Propiedades computacionales** | Inferidas automáticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); comprobadas por `pure fn` | Efectos secundarios observados en el cuerpo de una función y en las funciones que invoca | Tiempo de compilación (`0 ns`) |

Nunca confunda ambos mecanismos: `using [...]` enumera *qué servicios deben
proporcionarse en tiempo de ejecución*, mientras que las propiedades
computacionales describen *qué operaciones infiere el compilador que realiza
una función*.
:::

## Páginas en esta sección {#pages-in-this-section}

### Estructura léxica y sintáctica {#lexical-syntactic-structure}

- **[Sintaxis](/es/docs/language/syntax)** — la forma léxica y sintáctica de
  un programa en Verum: palabras clave, literales, operadores, rutas, contratos
  y elementos de nivel superior.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` y otras etiquetas con validación gramatical en tiempo de
  compilación.

### El sistema de tipos {#the-type-system}

- **[Tipos](/es/docs/language/types)** — gramática unificada `type ... is`:
  primitivos, registros, variantes, tuplas, arreglos, rebanadas, funciones,
  genéricos y tipos de capacidad.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — subtipado
  por predicados, comprobado por SMT en tiempo de compilación.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — tipos Σ,
  parámetros de función dependientes, tipos de camino cúbicos y familias de
  tipos indexadas por valores.
- **[Linealidad](/es/docs/language/linearity)** — tipos `linear` y `affine`
  para recursos de uso exactamente único y como máximo único, exigidos en tiempo
  de compilación con costo cero en tiempo de ejecución.
- **[Universos](/es/docs/language/universes)** — la jerarquía `Type(n)` /
  `Prop`, irrelevancia de pruebas, polimorfismo de universos y aritmética de
  niveles (`max`).
- **[Polimorfismo de filas](/es/docs/language/row-polymorphism)** — tipos
  registro abiertos `{ x: Int | r }` y límites actuales de implementación.
- **[Tipos tensor](/es/docs/language/tensor-types)** — tensores de CPU tipados
  por forma (`tensor<3, 224, 224> Float32`) con comprobación de forma y
  difusión (*broadcast*) en tiempo de compilación, junto con `Tensor<Float32>`
  dinámico con forma en tiempo de ejecución en `core.math.tensor`.
- **[Protocolos](/es/docs/language/protocols)** — las interfaces de Verum:
  métodos, tipos asociados, GAT, especialización y cotas negativas.
- **[Genéricos](/es/docs/language/generics)** — parámetros de tipo, cotas,
  anotaciones de género (kind), funciones de rango 2, HKT y polimorfismo de
  universos.
- **[Propiedades de tipos](/es/docs/language/type-properties)** — metadatos de
  tipos en tiempo de compilación: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Tipos de capacidad](/es/docs/language/capability-types)** —
  `Database with [Read]`, atenuación de control de acceso a nivel de tipo.

### Organización del código {#code-organisation}

- **[Funciones](/es/docs/language/functions)** — definiciones, modificadores
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), propiedades computacionales,
  generadores (`fn*`), `throws(...)`, `using [...]` y cláusulas de contrato
  (`requires`, `ensures`, `where ensures`).
- **[Patrones](/es/docs/language/patterns)** — la gramática completa de
  patrones: literales, comodines, variantes, registros, rebanadas, rangos,
  pruebas de tipo `is`, patrones o/y y patrones con guarda.
- **[Patrones activos](/es/docs/language/active-patterns)** — emparejadores de
  patrones definidos por el usuario: totales `Even()`, parametrizados
  `InRange(0, 100)()`, parciales `ParseInt()(n)`.
- **[Desestructuración](/es/docs/language/destructuring)** — patrones a la
  izquierda de `let`, asignación y parámetros; cadenas `let else` e `if let`.
- **[Comprensiones](/es/docs/language/comprehensions)** — comprensiones de
  lista, flujo, mapa, conjunto y generador con sintaxis de cláusula unificada.
- **[Cuantificadores](/es/docs/language/quantifiers)** — expresiones `forall` y
  `exists` para especificaciones y pruebas.
- **[Copatrones y coinducción](/es/docs/language/copatterns)** — funciones
  `cofix`, datos infinitos mediante observaciones y productividad.

### Memoria {#memory}

- **[Modelo de memoria](/es/docs/language/memory-model)** — copia por valor
  por defecto, `Heap<T>` / `Shared<T>`, propiedad `affine` / `linear`,
  profundidad de copia por valor y arquitectura del asignador.
- **[Referencias](/es/docs/language/references)** — el sistema de referencias
  de tres niveles `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/es/docs/language/cbgr)** — Referencias generacionales basadas en
  capacidades: la maquinaria en tiempo de ejecución detrás del Nivel 0.

### Módulos y contextos {#modules-contexts}

- **[Módulos](/es/docs/language/modules)** — `mount`, niveles de visibilidad,
  coherencia y cogs.
- **[Sistema de contextos](/es/docs/language/context-system)** — inyección de
  dependencias con `context`, `provide`, `layer` y `using [...]`: contextos
  negativos, condicionales, transformados y con alias; grupos de contextos.

### Cómputo {#computation}

- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`, `for await`,
  combinadores de flujo y concurrencia estructurada.
- **[Manejo de errores](/es/docs/language/error-handling)** — `Result<T, E>`,
  `throws(...)` tipado, `try` / `recover` / `finally`, `defer` / `errdefer` y
  `let else`.
- **[Metaprogramación](/es/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, empalme en N etapas, árboles de tokens y macros definidas por
  el usuario con prefijo `@`.
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — teoremas, lemas,
  tácticas, pruebas calculacionales y `by auto` / `by smt`.

### Fronteras {#boundaries}

- **[Atributos](/es/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` y el vocabulario completo de atributos.
- **[FFI](/es/docs/language/ffi)** — bloques `extern "C"` y fronteras
  `ffi { ... }` con contratos de acceso a memoria (`memory_effects`), seguridad
  entre hilos, protocolos de error y propiedad.

## Relación entre páginas y gramática {#relating-pages-to-grammar}

Cada página de esta sección corresponde a producciones de la
[referencia de la gramática](/es/docs/reference/grammar-ebnf):

| Característica | Página | Sección y producciones de la gramática |
|----------------|--------|----------------------------------------|
| Capa léxica | Sintaxis, Literales etiquetados | §1 (gramática léxica) |
| Tipos fundamentales | Tipos | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Predicados de refinamiento | Tipos de refinamiento | §2.3 (`type_refinement`) |
| Tipos Σ, parámetros dependientes, caminos | Tipos dependientes | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linealidad (`linear`, `affine`) | Linealidad | §2.3 (`linearity_qualifier`) |
| Jerarquía de universos | Universos | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polimorfismo de filas | Polimorfismo de filas | §2.8 (`record_type`) |
| Tipos y literales tensor | Tipos tensor | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protocolos | Protocolos | §2.3 (`protocol_def`), §2.5, §2.18 |
| Genéricos, cotas | Genéricos | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Tipos de capacidad | §2.8 (`capability_type`) |
| Funciones | Funciones | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Gramática de patrones | Patrones | §2.14 |
| Patrones activos | Patrones activos | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Cuantificadores | §2.19.9 |
| Comprensiones y flujos | Comprensiones | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Copatrones | Copatrones y coinducción | §2.4 (`copattern_body`) |
| Referencias de tres niveles | Referencias, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Módulos y visibilidad | Módulos | §2.1, §2.2 |
| Sistema de contextos | Sistema de contextos | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select | Asincronía y concurrencia | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Manejo de errores | §2.12.1, §2.13 |
| `meta fn`, `quote`, empalmes | Metaprogramación | §2.4, §2.12.0.1, §2.16 |
| Teoremas, tácticas, calc | DSL de pruebas | §2.19 |
| `@derive`, `@verify`, etc. | Atributos | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Vocabulario fundamental {#core-vocabulary}

| Término | Significado |
|---------|-------------|
| **Elemento (Item)** | Declaración de nivel superior: función, tipo, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` o elemento con atributos. |
| **Refinamiento** | Un predicado adjunto a un tipo (`Int { self >= 0 }`). Todo valor del tipo debe satisfacerlo; se verifica estáticamente mediante SMT cuando está verificado. |
| **Protocolo** | Una interfaz: un conjunto de firmas de métodos, tipos asociados, constantes y axiomas. Se implementa con `implement ... for ...`. |
| **Contexto** | Una dependencia tipada en tiempo de ejecución declarada mediante `context` e inyectada mediante `provide` / `using [...]`. Explícita; sin variables globales ocultas. |
| **Propiedad computacional** | Una clasificación de efectos secundarios inferida en tiempo de compilación (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) rastreada con costo de `0 ns` en tiempo de ejecución. Distinta del sistema de contextos. |
| **Capacidad** | Un permiso a nivel de tipo (`Database with [Read, Write]`) que restringe qué métodos pueden invocarse sobre un valor mediante atenuación monótona. |
| **Cog** | Un paquete — una unidad distribuible de código Verum con un manifiesto `verum.toml`. |
| **Nivel (Tier)** | Un nivel en el modelo de referencias de tres niveles: `&T` (Nivel 0), `&checked T` (Nivel 1), `&unsafe T` (Nivel 2). |
| **CBGR** | Referencias generacionales basadas en capacidades (Capability-Based Generational References) — el mecanismo predeterminado de seguridad de memoria de Verum (presupuesto de comprobación objetivo `< 15 ns`; elidido a `0 ns` cuando el análisis de escape promueve a `&checked T`). |
| **VBC** | Verum Bytecode — la representación intermedia unificada del lenguaje, interpretada directamente o reducida a código máquina nativo mediante LLVM. |
| **Etapa (Stage)** | Nivel de metaprogramación: `0` = tiempo de ejecución, `1` = `meta fn`, `N` = `meta(N) fn`. Cada `quote` apunta a la etapa `N − 1`. |
| **Axioma de marco (Framework axiom)** | Un resultado externo postulado mediante `@framework(identifier, "citation")`. Cada uso aparece en `verum audit --framework-axioms` — sin axiomas ocultos. |
| **Núcleo (Kernel)** | `verum_kernel` — el verificador de pruebas confiable de estilo LCF. Cada táctica, backend SMT y paso de elaboración produce un término de prueba que el núcleo vuelve a comprobar. **El único verificador en la base de cómputo confiable de Verum** además de la cadena de herramientas del anfitrión y los axiomas de marco registrados. |
| **TCB** | Base de cómputo confiable (Trusted Computing Base) — el conjunto de componentes cuyos errores podrían aceptar teoremas falsos: cadena de herramientas del anfitrión + `verum_kernel` + axiomas de marco registrados (enumerables mediante `verum audit --framework-axioms`). |

## Convenciones de lectura {#reading-conventions}

- Los bloques cercados `verum` son ilustrativos: algunos omiten declaraciones
  circundantes o cláusulas de contexto por brevedad. Los ejemplos completos se
  marcan con `// complete`.
- Los fragmentos de gramática (en EBNF) son extractos de la
  [referencia de la gramática](/es/docs/reference/grammar-ebnf).
- `→` indica la dirección de compilación o evaluación.
- `⊢` indica un juicio de comprobación de tipos.
- Las anotaciones de capa `(layer 2)` indican en qué punto de la pila de siete
  capas reside una característica.

## Tres formas de abordar esta sección {#three-ways-to-enter-the-section}

- **Lector orientado a sistemas**: comience por
  **[Modelo mental y Piedra de Rosetta](/es/docs/getting-started/mental-model)**
  → **[Sintaxis](/es/docs/language/syntax)** → **[Tipos](/es/docs/language/types)**
  → **[Modelo de memoria](/es/docs/language/memory-model)** → **[Referencias](/es/docs/language/references)**.
- **Lector orientado a teoría de tipos**: comience por
  **[Tipos](/es/docs/language/types)** → **[Tipos de refinamiento](/es/docs/language/refinement-types)**
  → **[Tipos dependientes](/es/docs/language/dependent-types)** → **[DSL de pruebas](/es/docs/language/proof-dsl)**.
- **Lector orientado a concurrencia**: comience por
  **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** →
  **[Sistema de contextos](/es/docs/language/context-system)** →
  **[Copatrones y coinducción](/es/docs/language/copatterns)**.

Las páginas contienen referencias cruzadas; no existe un orden lineal estricto.

## Un programa mínimo bien formado por capa {#a-smallest-well-formed-program-per-layer}

### Capas 0–1 — expresiones y funciones integradas {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` es una función integrada que no requiere contexto; las dependencias en
tiempo de ejecución (`Database`, `Logger`, `Clock`, …) se declaran
explícitamente en cláusulas `using [...]` — véase la Capa 4 más adelante.

### Añadir Capa 2 — tipos refinados {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Añadir Capa 3 — referencias {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Añadir Capa 4 — contextos y capacidades {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Aquí `using [FileSystem]` declara la dependencia en tiempo de ejecución
(sistema de contextos), `throws(IoError)` declara la frontera de error tipada y
el compilador infiere por separado propiedades computacionales en tiempo de
compilación (`IO`, `Fallible`) con sobrecarga cero en tiempo de ejecución.

### Añadir Capa 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Añadir Capa 6 — pruebas {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Todo programa — desde `print("hi")` hasta un sistema formalmente verificado —
es la composición de un subconjunto de estas siete capas. Apréndalas en el
orden que su proyecto necesite.

## ¿Listo? {#ready}

Repase el mapa rápido de sintaxis en
**[Modelo mental y Piedra de Rosetta](/es/docs/getting-started/mental-model)**,
o sumérjase directamente en **[Sintaxis](/es/docs/language/syntax)**.
