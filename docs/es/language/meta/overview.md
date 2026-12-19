---
sidebar_position: 1
title: Metaprogramación
description: "El sistema de metaprogramación de Verum: un único lenguaje usado en tiempo de compilación y de ejecución, que unifica atributos, derivaciones, macros, citas, manejadores de literales y reflexión en tiempo de compilación."
locale: "es"
canonicalId: "language/meta/overview"
canonicalSha256: "55efc339007ea158"
slug: "/es/docs/language/meta/overview"
---

# Metaprogramación {#metaprogramming}

La metaprogramación en Verum no es un dialecto separado. **El lenguaje que
usa en tiempo de compilación es el mismo lenguaje que usa en tiempo de
ejecución**, con el mismo sistema de tipos, la misma resolución de módulos,
los mismos contextos y las mismas herramientas —simplemente ejecutado en una
etapa anterior. No existe una segunda gramática, ni una división entre
`macro_rules!` y código procedimental, ni una cuasi-cita que se analice de
forma distinta a las expresiones ordinarias.

Esta página es el mapa del subsistema. Toda forma superficial en Verum que
se ejecuta en tiempo de compilación —`@attribute`, `@derive`,
`@sql_query(...)`, `sql#"..."`, `120_px`, `f"..."`, `@cfg(...)`, `@const`,
funciones `meta fn` personalizadas y tácticas de prueba— se resuelve mediante
la maquinaria aquí descrita. Las páginas más detalladas profundizan en cada
componente.

La evaluación en tiempo de compilación admite un subconjunto de formas de
expresión; que la sintaxis sea aceptada no implica soporte en el evaluador.
Los paréntesis preservan el cómputo. Una evaluación no admitida produce un
diagnóstico, no una cita implícita: use `quote { ... }` cuando el resultado
deba ser sintaxis en lugar de un valor evaluado. Las declaraciones `meta`
con parámetros genéricos no instanciados no se ejecutan por el mero hecho de
carecer de parámetros de valor.

## Qué le ofrece Verum en tiempo de compilación {#what-compile-time-verum-gives-you}

Cuatro capacidades, en orden creciente de expresividad:

1. **Evaluación en tiempo de compilación** — `@const`, plegado de constantes,
   aritmética en tiempo de compilación. Valores calculados durante la
   compilación e incorporados en la salida.
2. **Generación de código** — macros de atributo, derivaciones, macros de tipo
   función, macros declarativas. Convierten una declaración o un árbol de
   tokens de entrada en código fuente generado.
3. **Reflexión en tiempo de compilación** — inspeccione tipos, campos,
   variantes, implementaciones de protocolos, atributos, el manifiesto del
   proyecto y el grafo de dependencias. Guíe la generación de código a partir
   de lo que ya existe.
4. **Extensión de literales** — literales etiquetados (`sql#"..."`,
   `rx#"..."`), con sufijo (`120_px`, `100_ms`), de interpolación
   (`sql"... {id}"`) y adaptativos al contexto, todos construidos sobre la
   misma primitiva.

Las cuatro se ejecutan en un entorno en tiempo de compilación determinista y
aislado (*sandbox*), con requisitos de capacidad explícitos declarados
mediante la misma cláusula `using [...]` que usa para la inyección de
dependencias en tiempo de ejecución.

## Modelo mental en una imagen {#mental-model-in-one-picture}

```
código fuente (.vr)
    │
    │  pasada 1: analiza cada archivo, registra cada ítem
    ▼
registro meta  ────────┐
    │                  │
    │  pasada 2:       │  macros invocadas con:
    │  expande macros  │  • información completa de tipos
    │                  │  • AST de lo que anotan
    │  ◄───────────────┘  • contexto de higiene
    ▼
AST expandido
    │
    │  pasada 3: comprobación de tipos, CBGR, contextos, verificación
    ▼
bytecode VBC → intérprete / AOT
```

La arquitectura multipasada resuelve el problema del huevo y la gallina: las
macros necesitan tipos que inspeccionar; los tipos necesitan que las macros
se expandan primero. Verum lo evita **registrando todo antes de expandir
nada**, de modo que ambas pasadas ven una imagen coherente del programa.
Véase [Modelo de compilación](./compilation-model) para conocer los detalles.

## Las formas superficiales, de un vistazo {#the-surface-forms-at-a-glance}

### Atributos — invocaciones en tiempo de compilación {#attributes-compile-time-invocations}

Toda construcción con prefijo `@` en Verum es una invocación de atributo,
despachada a una función `meta` registrada:

```verum
@derive(Clone, Debug, Serialize)
@verify(formal)
@repr(C)
pub type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — sintetiza un `implement P for T`. Véase
  [Derivaciones](./derives) para las derivaciones incluidas y cómo escribir
  las suyas propias.
- `@verify(strategy)` — establece la estrategia de verificación para el ítem
  anotado.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` — controla la
  disposición en memoria.
- `@cfg(feature = "x")` — compilación condicional.
- `@differentiable` — instrumentación de diferenciación automática.
- `@specialize(shape = [...])` — genera variantes especializadas por forma.
- Se incluyen más de cuarenta atributos estándar; cada uno de ellos es una
  `meta fn` que usted mismo podría haber escrito.

### `meta fn` — el caballo de batalla {#meta-fn-the-workhorse}

Una `meta fn` es una función en tiempo de compilación. Sus entradas pueden ser
árboles de tokens o nodos de AST tipados; su salida es un flujo de tokens
(`TokenStream`) para empalmar de vuelta en el programa.

```verum
meta fn square<T: Numeric>() -> TokenStream
    using [TypeInfo]
{
    let name = TypeInfo.simple_name_of<T>();
    quote {
        pub fn ${Ident.from(&f"square_{name.to_lower()}")}(x: ${lift_type(&TypeInfo.name_of<T>())})
            -> ${lift_type(&TypeInfo.name_of<T>())}
        {
            x * x
        }
    }
}
```

Una `meta fn` sigue todas las reglas de una función ordinaria de Verum:
contextos declarados, parámetros tipados, cotas genéricas y refinamientos.
Las únicas diferencias son que se ejecuta en la etapa 1 (tiempo de
compilación) y que su cuerpo está sujeto al [sandbox meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — construcción estructurada de AST {#quote-structured-ast-construction}

La cuasi-cita de Verum. Los tokens dentro de las llaves son el AST de salida;
los operadores de empalme (`splice`) acceden a valores de tiempo `meta`:

```verum
quote {
    pub fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` empalma un valor dentro de la sintaxis citada. Para código que
  construye tokens a partir de nombres, literales y flujos existentes, véanse
  los [constructores de flujos de tokens](./quote-and-hygiene#building-token-streams).
- `$var` es la abreviatura de `${var}` cuando `var` es un identificador.
- `$[for x in xs { ... }]` itera.
- `$(stage N){ expr }` evalúa en una etapa específica.
- `$$var` cruza una frontera de etapa (avanzado; véase [Citación multietapa](./staging)).
- `lift(value)` es azúcar sintáctico para empalmar un valor citable.

Referencia completa: [Citas e higiene](./quote-and-hygiene).

### Flujos de tokens y nodos AST {#token-streams-and-ast-nodes}

La cara imperativa de lo mismo. Cuando una macro necesita inspeccionar su
entrada estructuralmente (se le dio una función y la macro necesita conocer
su tipo de retorno), recibe un nodo de AST tipado (`FnAst`, `TypeAst`,
`ExprAst`, …) en lugar de un `TokenStream` sin procesar. La API completa está
documentada en la página [API de flujo de tokens](./token-api).

### Manejadores de literales {#literal-handlers}

Los literales etiquetados (`sql#"..."`, `rx#"..."`), con sufijo (`120_px`,
`2_MiB`) e interpolados (`sql#"SELECT * FROM t WHERE id = {x}"`) son
simplemente funciones `meta` registradas para una forma literal. Puede añadir
otros nuevos; los estándar se incluyen como módulos ordinarios `core.tagged.*`.
Véase [Manejadores de literales](./literal-handlers) para la taxonomía completa.

### Los cuatro tipos de macros {#the-four-macro-kinds}

Verum proporciona cuatro formas superficiales para las macros: derivación,
atributo, tipo función y declarativa. Difieren en dónde aparecen
sintácticamente, qué entradas reciben y qué forma de salida se espera. La
página dedicada [Tipos de macros](./macro-kinds) cubre cada una en
profundidad; la versión en un párrafo:

- **Derivación** — `@derive(P)` en un tipo; recibe el AST del tipo; emite
  bloques `implement`.
- **Atributo** — `@name(args)` en cualquier ítem; recibe el AST del ítem;
  emite ítems transformados o envueltos.
- **Tipo función** — `@name(tokens)` en posición de expresión; recibe tokens
  arbitrarios; emite una expresión o un bloque. Verum usa el mismo prefijo `@`
  que los atributos —no existe ningún sufijo `!` al estilo de Rust en
  ninguna parte de la sintaxis superficial (véase EBNF §2.20.6).
- **Declarativa** — forma de reglas por patrón `macro vec3 { ... }`; recibe
  tokens emparejados por patrón; emite tokens sustituidos por patrón. La más
  rápida de expandir y la más restringida en potencia.

## Los catorce contextos en tiempo de compilación {#the-fourteen-compile-time-contexts}

Las capacidades de cada función `meta` se declaran con `using [...]` usando la
misma sintaxis que los contextos en tiempo de ejecución. Se incluyen catorce
metacontextos en tiempo de compilación con el lenguaje:

| Contexto        | Rol principal                                                        |
|-----------------|----------------------------------------------------------------------|
| `TypeInfo`      | Reflexión de tipos: nombre, campos, variantes, tamaño, alineación    |
| `AstAccess`     | Inspección y emisión de AST; manipulación de tokens                  |
| `CompileDiag`   | Errores, advertencias, notas, ayuda, diagnósticos estructurados      |
| `Hygiene`       | `gensym`, intervalos de invocación y definición, gestión de marcas   |
| `BuildAssets`   | Lecturas de archivos en ámbito del proyecto (`load_text`, `load_bytes`) |
| `MetaRuntime`   | Config. de compilación (SO/arq. destino, banderas, límites)          |
| `MacroState`    | Caché entre invocaciones, estado por compilación                     |
| `SourceMap`     | Manipulación de intervalos (`Span`), seguimiento de procedencia      |
| `StageInfo`     | Etapa `meta` actual, etapa destino, info. de cruce entre etapas      |
| `ProjectInfo`   | Campos del manifiesto, miembros del espacio de trabajo, features     |
| `CodeSearch`    | Buscar definiciones / invocadores / usos por patrón                  |
| `Schema`        | Validación estructural del código generado                           |
| `DepGraph`      | Grafo de dependencias entre ítems                                    |
| `MetaBench`     | Microbenchmarking de expansiones de macros                           |

Cada uno es un protocolo tipado con métodos documentados. Use el conjunto
mínimo que necesite; el linter advierte (`ML605 unused meta context`) sobre
los contextos declarados pero nunca usados. La superficie completa de la API
se encuentra en **[stdlib → meta](/es/docs/stdlib/meta)**.

## Higiene, en una frase {#hygiene-in-one-sentence}

Los identificadores introducidos dentro de un `quote { ... }` no pueden
resolverse accidentalmente a vinculaciones del ámbito del invocador, y los
identificadores *empalmados* en una cita conservan su sitio de vinculación
original. La regla completa —marcas, contextos sintácticos, válvulas de
escape para captura explícita— se encuentra en la página
[Citas e higiene](./quote-and-hygiene).

## Citación multietapa, en un párrafo {#staging-in-one-paragraph}

Una `meta fn` ordinaria está en la etapa 1; su cuerpo puede contener bloques
`quote { ... }` dirigidos a la etapa 0 (el programa propiamente dicho).
Cuando necesite una función `meta` que produzca otra función `meta` —para
bibliotecas que generan bibliotecas, especialización por etapas o generación
de tácticas— recurra a `meta(2)` con `quote(2) { ... }` anidado. Las
referencias entre etapas requieren `lift(value)` o `$(stage N){ expr }`.
Detalles: [Citación multietapa](./staging).

## El sandbox meta, en un párrafo {#the-meta-sandbox-in-one-paragraph}

Cada `meta fn` se ejecuta en un sandbox que rechaza E/S, reloj, números
aleatorios, creación de procesos y variables globales mutables. La única
operación «externa» permitida es leer archivos dentro del proyecto mediante el
contexto `BuildAssets`. El sandbox garantiza que la compilación sea una
función pura de sus entradas, lo cual a su vez hace posible los `cogs`
portadores de pruebas, la caché de compilación incremental y las compilaciones
reproducibles. Detalles: [Modelo de compilación → sandbox](./compilation-model#the-meta-sandbox).

## Cuándo recurrir a cada herramienta {#when-to-reach-for-what}

| Problema                                                  | Herramienta                                              |
|-----------------------------------------------------------|----------------------------------------------------------|
| Añadir `Clone` / `Debug` a un tipo                        | `@derive(...)`                                           |
| Generar getters / setters                                 | derivación personalizada (`@proc_macro_derive(Accessors)`) |
| Trazar cada llamada a una función                         | macro de atributo (`@traced`)                            |
| Incorporar cálculo en tiempo de compilación en constante  | `@const(expr)` o una `meta fn` breve                     |
| Introducir un literal tipado de SQL / regex / URI         | manejador de literales etiquetados                       |
| Introducir un literal numérico con unidades               | manejador de literales con sufijo                        |
| Escapar valores interpolados automáticamente (SQL, HTML)  | manejador de interpolación                               |
| Transformar sintaxis por patrones en sintaxis más simple  | macro declarativa (`macro name { rule => ... }`)         |
| Construir un DSL que requiera reflexión de tipos          | macro de tipo función con `TypeInfo`                     |
| Generar código desde un archivo de esquema externo        | macro de atributo con `BuildAssets` + `Schema`           |
| Distribuir biblioteca que exporta protocolos derivables   | `@meta_macro(derive = "...")` + publicar                 |
| Producir una función `meta` desde otra función `meta`     | `meta(2) fn ... -> quote(2) { ... }`                     |

## Un ejemplo pequeño completo {#a-complete-small-example}

Un `@derive(UrlLike)` que sintetiza `to_url_query()` y `from_url_query()`
para un tipo registro, mapeando cada campo mediante el protocolo `UrlEncode`:

```verum
@proc_macro_derive(UrlLike)
pub meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            &f"@derive(UrlLike) requires at least one field on {name}",
            Span.current()
        );
        return TokenStream.empty();
    }

    let tmp = Hygiene.gensym("parts");

    quote {
        implement UrlLike for ${name} {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for f in fields.iter() {
                    $tmp.push(&f"{${lift(f.name.to_text())}}={percent_encode(&self.${f.name}.to_text())}");
                }]
                $tmp.join(&"&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_url_query(q)?;
                Result.Ok(Self {
                    $[for f in fields.iter() {
                        ${f.name}: map.get(${lift(f.name.to_text())})
                            .ok_or(UrlError.missing(${lift(f.name.to_text())}))
                            .and_then(|v| percent_decode(v))?,
                    }]
                })
            }
        }
    }
}
```

`percent_encode` / `percent_decode` son funciones LIBRES en `core.net.url`,
no métodos de `Text` —no existe `url_encode` ni `url_decode`.
`percent_decode` devuelve un `Result<Text, UrlError>`, razón por la cual la
rama de decodificación pasa por `and_then` en lugar de un segundo `?` sobre la
búsqueda en el mapa.

Uso:

```verum
@derive(UrlLike)
type SearchRequest is { q: Text, page: Int, per_page: Int };

let r = SearchRequest { q: "verum", page: 1, per_page: 20 };
let qs = r.to_url_query();           // "q=verum&page=1&per_page=20"
let back = SearchRequest.from_url_query(&qs)?;
```

Todo lo visto en esta página —higiene, `TypeInfo`, `CompileDiag`, empalme en
citas, iteración de campos, diagnósticos sensibles al escape— funciona en esta
única función `meta` de 30 líneas.

## Observabilidad {#observability}

- `verum expand-macros [--filter "@name"] [--show-hygiene] [--stages]`
  — **no implementado**; véase la nota a continuación.

:::warning{title="`verum expand-macros` no existe"}
`verum expand-macros --help` responde
`error: unexpected argument` (error: argumento inesperado), y el nombre no
aparece en ningún lugar de `verum --help`. Hoy en día no existe ningún
comando para volcar la expansión de macros —ni bajo este nombre ni bajo
`expand`.
:::
- Los diagnósticos de `CompileDiag` participan en la canalización estándar
  de errores (`verum build`, LSP, CI).
- El tiempo y uso de memoria de cada invocación `meta` son visibles con
  `verum build --timings` y se envían a `MetaBench` si se solicita.

## Lecturas adicionales {#further-reading}

El resto de la sección de metaprogramación:

- **[Modelo de compilación](./compilation-model)** — arquitectura multipasada,
  sandbox, garantías de determinismo, presupuestos.
- **[Tipos de macros](./macro-kinds)** — las cuatro formas superficiales,
  cuándo elegir cada una, reglas de composición.
- **[Citas e higiene](./quote-and-hygiene)** — `quote { ... }`, operadores de
  empalme, higiene basada en marcas, atributos de captura.
- **[Citación multietapa](./staging)** — citas en múltiples etapas, `lift`,
  referencias entre etapas, escape `$$`.
- **[API de flujo de tokens](./token-api)** — `TokenStream`, `Ident`,
  `Literal`, `FnAst`, `TypeAst`, `CompileDiag`, `Span`.
- **[Catálogo de derivaciones](./derives)** — las nueve derivaciones
  incluidas con la semántica exacta del código generado.
- **[Manejadores de literales](./literal-handlers)** — literales etiquetados,
  con sufijo, de interpolación y adaptativos al contexto.
- **[Códigos de error](./error-codes)** — cada `M4xx`, `M5xx`, `ML6xx` y
  `E4xxx` emitido por el subsistema `meta`.

Y en secciones relacionadas:

- **[Atributos](/es/docs/language/attributes)** — la referencia de atributos
  orientada al usuario.
- **[Referencia → funciones meta](/es/docs/reference/meta-functions)** — las
  funciones integradas con prefijo `@` (`@const`, `@cfg`, `@stringify`, …).
- **[Referencia → registro de atributos](/es/docs/reference/attribute-registry)**
  — cada `@` estándar con su destino y semántica.
- **[stdlib → meta](/es/docs/stdlib/meta)** — la superficie de API de cada
  metacontexto.
- **[Recetario → escribir una derivación](/es/docs/cookbook/write-a-derive)**
  — guía práctica orientada a tareas.
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — cómo el sistema de
  tácticas se compone con `meta`.
