---
sidebar_position: 1
title: Visión general del lenguaje
description: El mapa de la superficie del lenguaje Verum — léxico, tipos, efectos, memoria y más.
locale: "es"
canonicalId: "language/overview"
canonicalSha256: "b7fe269e657952b3"
slug: "/es/docs/language/overview"
---

# Referencia del lenguaje — Visión general {#language-reference-overview}

Esta sección constituye la **descripción normativa** de la superficie del
lenguaje Verum. Cuando esta sección y la
[referencia gramatical](/es/docs/reference/grammar-ebnf) discrepan, prevalece la
gramática — aunque no deberían discrepar. Todo lo documentado aquí cuenta con
una producción en la gramática.

Si buscas un recorrido rápido, lee
[Primeros pasos → Recorrido](/es/docs/getting-started/tour). Si buscas los
mecanismos detrás de una característica, este es el lugar indicado.

## Las capas concéntricas del lenguaje {#the-concentric-layers-of-the-language}

La sintaxis concreta de Verum se apila en seis capas conceptuales. Cada capa es
independiente, y cada capa añade un tipo preciso de significado.

| Capa  | Nombre                      | Formas representativas                                     |
|-------|-----------------------------|------------------------------------------------------------|
| **6** | Proof DSL                   | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`   |
| **5** | Meta                        | `meta fn`, `quote { … }`, macros `@`, `@cfg`, empalmes     |
| **4** | Contextos y capacidades     | `using [...]`, `with [...]`, `throws`, `@verify`           |
| **3** | Memoria                     | `&T`, `&checked T`, `&unsafe T`, CBGR                      |
| **2** | Tipos                       | refinamiento, dependientes, protocolo, HKT, genéricos      |
| **1** | Expresiones                 | flujo de control, coincidencia de patrones, clausuras, comprensiones |
| **0** | Léxico                      | literales, identificadores, operadores, 3 palabras clave reservadas |

```mermaid
flowchart BT
    L0["Capa 0 — Léxico<br/><i>literales · identificadores · 3 palabras clave reservadas</i>"]
    L1["Capa 1 — Expresiones<br/><i>flujo de control · coincidencia de patrones · clausuras</i>"]
    L2["Capa 2 — Tipos<br/><i>refinamiento · dependientes · protocolo · HKT</i>"]
    L3["Capa 3 — Memoria<br/><i>&T · &checked T · &unsafe T · CBGR</i>"]
    L4["Capa 4 — Contextos y capacidades<br/><i>using · with · throws · @verify</i>"]
    L5["Capa 5 — Meta<br/><i>meta fn · quote · macros @ · @cfg</i>"]
    L6["Capa 6 — Proof DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Puedes escribir Verum en cualquier capa. Las capas 0–1 por sí solas te ofrecen
un lenguaje de sistemas limpio y orientado a expresiones. Añade la capa 2 para
contar con tipos más sólidos. Añade la capa 4 para requisitos explícitos de
contexto y capacidades. Las dos capas superiores son opcionales — solo pagas por
lo que utilizas.

## Páginas de esta sección {#pages-in-this-section}

### Estructura léxica y sintáctica {#lexical-syntactic-structure}

- **[Sintaxis](/es/docs/language/syntax)** — la forma léxica y sintáctica de un
  programa Verum. Palabras clave, literales, operadores, elementos de nivel
  superior.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` y unas ~40 etiquetas más con validación en tiempo de
  compilación.

### El sistema de tipos {#the-type-system}

- **[Tipos](/es/docs/language/types)** — la gramática de tipos: primitivos,
  registros, variantes, tuplas, funciones, genéricos.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — subtipado
  por predicados, comprobado mediante SMT en tiempo de compilación.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — Σ, Π, tipos de
  ruta, refinamientos de índice, genéricos dependientes de valores.
- **[Linealidad](/es/docs/language/linearity)** — tipos `linear` y `affine` para
  recursos de uso exactamente único o como máximo único, aplicados en tiempo de
  compilación sin coste en tiempo de ejecución.
- **[Universos](/es/docs/language/universes)** — la jerarquía `Type(n)` /
  `Prop`, irrelevancia de pruebas, polimorfismo de universos, aritmética de
  niveles (`max`, `imax`).
- **[Polimorfismo de filas](/es/docs/language/row-polymorphism)** — los tipos
  registro abiertos `{ x: Int | r }` se analizan sintácticamente hoy en día pero
  aún no restringen; el predicado de ausencia (*lacks*) y la expansión con
  barra vertical no están implementados. Consulta la tabla de estado antes de
  construir sobre ello.
- **[Tipos tensor](/es/docs/language/tensor-types)** — arreglos
  multidimensionales tipados por forma (`Tensor<Float32, [3, H, W]>`) con
  comprobación de formas en tiempo de compilación y cero sobrecarga en tiempo
  de ejecución para la forma.
- **[Protocolos](/es/docs/language/protocols)** — las interfaces de Verum.
  Métodos, tipos asociados, GAT, especialización, cotas negativas.
- **[Genéricos](/es/docs/language/generics)** — parámetros de tipo, cotas,
  anotaciones de clase (*kind*), funciones de rango 2, HKT, polimorfismo de
  universos.
- **[Propiedades de tipo](/es/docs/language/type-properties)** — metadatos de
  tipo en tiempo de compilación: `T.size`, `T.alignment`, `T.name`.
- **[Tipos de capacidad](/es/docs/language/capability-types)** —
  `Database with [Read]`, atenuación de control de acceso a nivel de tipo.

### Organización del código {#code-organisation}

- **[Funciones](/es/docs/language/functions)** — definiciones, modificadores
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), generadores (`fn*`), `throws`,
  `using`, `where ensures`.
- **[Patrones](/es/docs/language/patterns)** — la gramática completa de
  patrones. Literales, comodines, variantes, registros, porciones (*slices*),
  rangos, pruebas de tipo `is`, patrones *or*/*and*, patrones con guarda.
- **[Patrones activos](/es/docs/language/active-patterns)** — comparadores de
  patrones definidos por el usuario: totales `Even()`, parametrizados
  `InRange(0, 100)()`, parciales `ParseInt()(n)`.
- **[Desestructuración](/es/docs/language/destructuring)** — patrones a la
  izquierda de `let`, asignación, parámetros; `let else`, cadenas `if let`.
- **[Comprensiones](/es/docs/language/comprehensions)** — de lista, flujo, mapa,
  conjunto, generador. Sintaxis unificada de cláusulas.
- **[Cuantificadores](/es/docs/language/quantifiers)** — expresiones `forall` y
  `exists` para especificaciones y pruebas.
- **[Copatrones y coinducción](/es/docs/language/copatterns)** — funciones
  `cofix`, datos infinitos mediante observaciones, productividad.

### Memoria {#memory}

- **[Modelo de memoria](/es/docs/language/memory-model)** — propiedad,
  movimientos, préstamos, tiempos de vida, etiquetas de generación.
- **[Referencias](/es/docs/language/references)** — el sistema de referencias de
  tres niveles `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/es/docs/language/cbgr)** — Referencias generacionales basadas en
  capacidades: la maquinaria en tiempo de ejecución detrás del Nivel 0.

### Módulos y contextos {#modules-contexts}

- **[Módulos](/es/docs/language/modules)** — `mount`, niveles de visibilidad,
  coherencia, *cogs*.
- **[Sistema de contextos](/es/docs/language/context-system)** — inyección de
  dependencias `using [...]`; contextos negativos, condicionales, transformados,
  con nombre; grupos de contextos.

### Cómputo {#computation}

- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** —
  `async` / `await`, `select`, `nursery`, `spawn`, `yield`, `for await`,
  combinadores de flujos, concurrencia estructurada.
- **[Manejo de errores](/es/docs/language/error-handling)** — `Result`,
  `throws` tipado, `try`/`recover`/`finally`, `defer` / `errdefer`, `let else`.
- **[Metaprogramación](/es/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, empalme en N etapas, árboles de tokens, macros definidas por
  el usuario mediante prefijo `@`.
- **[Proof DSL](/es/docs/language/proof-dsl)** — teoremas, lemas, tácticas,
  pruebas calculacionales, `by auto` / `by smt`.

### Fronteras {#boundaries}

- **[Atributos](/es/docs/language/attributes)** — `@derive`, `@verify`, `@repr`,
  `@cfg`, `@specialize` y el vocabulario completo de atributos.
- **[FFI](/es/docs/language/ffi)** — bloques `extern "C"`, `ffi { ... }` con
  efectos de memoria, seguridad de hilos, protocolos de error, propiedad.

## Relación entre páginas y gramática {#relating-pages-to-grammar}

Cada página de esta sección está emparejada con una o más producciones de la
gramática. Para saltos rápidos:

| Característica                        | Página                      | Sección de la gramática          |
|---------------------------------------|-----------------------------|----------------------------------|
| Capa léxica                           | Sintaxis, Literales etiquetados | §1 (gramática léxica)        |
| Tipos fundamentales                   | Tipos                       | §2.3, 2.8                        |
| Predicados de refinamiento            | Tipos de refinamiento       | §2.3 (type_refinement)           |
| Tipos Σ / Π / ruta                    | Tipos dependientes          | §2.3 (sigma_bindings, path_type, pi_type) |
| Linealidad (`linear`, `affine`)       | Linealidad                  | §2.4 (linearity_qualifier)       |
| Jerarquía de universos                | Universos                   | §2.7 (universe_type, universe_level_expr) |
| Polimorfismo de filas                 | Polimorfismo de filas       | §2.5 (record_type, row_extension) |
| Tipos tensor                          | Tipos tensor                | §2.7 (tensor_type_expr)          |
| Protocolos                            | Protocolos                  | §2.5 + 2.18                      |
| Genéricos, cotas                      | Genéricos                   | §2.4 + 2.4.x                     |
| `T with [Read]`                       | Tipos de capacidad          | §2.8 (capability_type)           |
| Funciones                             | Funciones                   | §2.4                             |
| Gramática de patrones                 | Patrones                    | §2.14                            |
| Patrones activos                      | Patrones activos            | §2.14 + 2.14.1                   |
| `forall` / `exists`                   | Cuantificadores             | §2.19.9                          |
| Comprensiones y flujos                | Comprensiones               | §2.10, 2.11                      |
| Copatrones                            | Copatrones                  | §2.4 (copattern_body)            |
| Referencias de tres niveles           | Referencias, CBGR           | §2.8 (managed/checked/unsafe ref)|
| Módulos y visibilidad                 | Módulos                     | §2.1, 2.2                        |
| Sistema de contextos                  | Sistema de contextos        | §2.4, 2.6                        |
| Async, nursery, select                | Asincronía y concurrencia   | §2.12.1, 2.12.2, 2.12.3          |
| `try` / `recover` / `finally`         | Manejo de errores           | §2.12.1, 2.13                    |
| `meta fn`, `quote`, empalmes          | Metaprogramación            | §2.4, 2.12.0.1, 2.16             |
| Teoremas, tácticas, calc              | Proof DSL                   | §2.19                            |
| `@derive`, `@verify`, etc.            | Atributos                   | §2.1 (attribute_item)            |
| FFI                                   | FFI                         | §2.7                             |

## Vocabulario esencial {#core-vocabulary}

| Término       | Significado                                                                                                 |
|---------------|-------------------------------------------------------------------------------------------------------------|
| **Elemento (*Item*)** | Declaración de nivel superior: función, tipo, `implement`, constante, módulo, contexto, protocolo, FFI, implementación de un atributo. |
| **Refinamiento** | Predicado adjunto a un tipo. Todo valor del tipo debe satisfacerlo; verificado por SMT en tiempo de compilación. |
| **Protocolo**  | Una interfaz: un conjunto de firmas de métodos y tipos asociados. Se implementa mediante `implement ... for ...`. |
| **Contexto**   | Una capacidad tipada inyectada en una función mediante `using [...]`. Explícita; sin globales ocultas.      |
| **Capacidad**  | Un permiso a nivel de tipo: `T with [Read, Write]` restringe lo que puede hacerse con `T`.                  |
| **Cog**        | Un paquete — una unidad distribuible de código Verum con un manifiesto `verum.toml`.                      |
| **Nivel (*Tier*)** | Un escalón en el modelo de referencias de tres niveles: `&T` (Nivel 0), `&checked T` (Nivel 1), `&unsafe T` (Nivel 2). |
| **CBGR**       | Referencias generacionales basadas en capacidades — el mecanismo predeterminado de seguridad de memoria. 1,2–1,7 ns por comprobación (medido en una máquina con carga, por lo que es un piso; objetivo ≤ 15 ns). |
| **VBC**        | Verum Bytecode — la representación intermedia unificada del lenguaje, interpretada o compilada a código nativo mediante LLVM. |
| **Etapa**      | Nivel de metaprogramación: 0 = tiempo de ejecución, 1 = primer meta, N = meta-meta-… Cada `quote` apunta a la etapa N − 1. |
| **Axioma de marco (*Framework axiom*)** | Un resultado externo postulado mediante `@framework(identifier, "citation")`. Todo uso aparece en `verum audit --framework-axioms` — sin axiomas ocultos. |
| **Núcleo (*Kernel*)** | `verum_kernel` — el verificador confiable de estilo LCF. Cada táctica, backend SMT y paso de elaboración produce un término de prueba que el núcleo vuelve a comprobar. **El único miembro de la base de cómputo confiable de Verum** además de la cadena de herramientas de Rust y los axiomas registrados. |
| **TCB**        | Base de cómputo confiable (*Trusted Computing Base*) — el conjunto de componentes cuyos fallos pueden aceptar teoremas falsos. Para Verum: cadena de herramientas de Rust + `verum_kernel` + axiomas de marco registrados. Enumerable mediante `verum audit --framework-axioms`. |

## Convenciones de lectura {#reading-conventions}

- Los bloques cercados `verum` son ilustrativos — algunos pueden omitir cláusulas
  de contexto o refinamientos en aras de la claridad. Los ejemplos completos se
  marcan con `// complete` en el comentario del código.
- Los fragmentos de gramática (en EBNF) son fragmentos literales de la
  [referencia gramatical](/es/docs/reference/grammar-ebnf).
- `→` indica dirección de compilación o evaluación.
- `⊢` indica un juicio de comprobación de tipos.
- Las anotaciones de capa `(layer 2)` en una característica indican en qué lugar
  de la pila de seis capas reside.

## Tres formas de abordar la sección {#three-ways-to-enter-the-section}

- **Lector orientado a sistemas**: comienza con
  **[Sintaxis](/es/docs/language/syntax)** → **[Tipos](/es/docs/language/types)**
  → **[Modelo de memoria](/es/docs/language/memory-model)** →
  **[Referencias](/es/docs/language/references)**.
- **Lector orientado a teoría de tipos**: comienza con
  **[Tipos](/es/docs/language/types)** →
  **[Tipos de refinamiento](/es/docs/language/refinement-types)** →
  **[Tipos dependientes](/es/docs/language/dependent-types)** →
  **[Proof DSL](/es/docs/language/proof-dsl)**.
- **Lector orientado a concurrencia**: comienza con
  **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** →
  **[Sistema de contextos](/es/docs/language/context-system)** →
  **[Copatrones y coinducción](/es/docs/language/copatterns)**.

Las páginas se referencian entre sí; no existe un orden lineal estricto.

## Un programa mínimo bien formado por capa {#a-smallest-well-formed-program-per-layer}

### Solo capas 0–1 — una expresión {#layer-0-1-only-an-expression}

```verum
fn main() {
    print("hello, world");
}
```

`print` es una función incorporada que no requiere un contexto; los efectos
definidos por el usuario (`Database`, `Logger`, `Clock`, …) aparecerían en
cláusulas `using [...]` — consulta la capa 4 más abajo.

### Añadir capa 2 — tipos refinados {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Añadir capa 3 — referencias {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Añadir capa 4 — efectos {#add-layer-4-effects}

```verum
fn read_config(path: &Path) -> IoResult<Config>
    using [FileSystem]
    where throws(IoError)
{
    let text = fs.read_to_string(path)?;
    Config.parse(&text)
}
```

### Añadir capa 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream {
    let fields = @type_fields<T>();
    quote {
        implement Serialize for $T {
            fn write(&self, out: &mut Writer) {
                $[for f in fields { out.write(self.${f.name}); }]
            }
        }
    }
}
```

### Añadir capa 6 — prueba {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Todo programa — desde `print("hi")` hasta un libro mayor certificado — es la
composición de un subconjunto de estas seis capas. Domínalas en cualquier orden;
vuelve a las demás cuando el problema lo exija.

## ¿Listo? {#ready}

Comienza con **[Sintaxis](/es/docs/language/syntax)**.
