---
sidebar_position: 2
title: Modelo de compilación
description: "Cómo planifica la metaprogramación el compilador de Verum: arquitectura multipasada, entorno aislado meta y garantías de determinismo."
locale: "es"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "286138f115111709"
slug: "/es/docs/language/meta/compilation-model"
---

# El modelo de compilación de la metaprogramación {#the-metaprogramming-compilation-model}

La metaprogramación no es un añadido posterior en Verum; el compilador está
diseñado alrededor de ella. Esta página es la explicación fundamental de
**cómo** se ejecuta el código en tiempo de compilación, **cuándo** se ejecuta, **qué** tiene
permitido hacer y **por qué** existen estas restricciones. Si quieres
escribir una macro, una derivación o un manejador de literales, deberías leer esta
página antes que cualquier otra en la sección de metaprogramación.

## El problema del huevo y la gallina {#the-chicken-and-egg-problem}

Una canalización de compilación ingenua se ve así:

1. Analizar sintácticamente todo el archivo fuente.
2. Resolver cada identificador contra una tabla de símbolos completamente poblada.
3. Verificar los tipos de cada expresión.
4. Expandir macros… espera.

Si la expansión de macros es lo último, ¿cómo puede el paso 2 resolver una llamada a una macro
que aún no se ha expandido? Si la expansión de macros es lo primero, ¿cómo puede
la macro inspeccionar los tipos a partir de los cuales necesita generar código?

Verum resuelve esto con un **modelo de compilación multipasada** que
invierte el orden habitual y ejecuta el registro entre archivos antes de cualquier
verificación de tipos por función. El orden es:

### Pasada 1 — Análisis sintáctico + Registro {#pass-1-parse-register}

Cada archivo del `cog` (y sus dependencias transitivas) se analiza sintácticamente en
paralelo. Cada trabajador de la pasada 1:

- Construye el AST para su archivo.
- Recorre las declaraciones de nivel superior y registra cada `type`,
  `fn`, `meta fn`, `context`, `protocol` y `@meta_macro` en un
  **registro meta** indexado por ruta completamente cualificada.
- Registra la lista de atributos, los parámetros genéricos y la firma de cada elemento — pero *no* su cuerpo.
- Registra qué invocaciones de `@-attribute` aparecen en el archivo y
  cuáles son sus argumentos.

Al final de la pasada 1, el compilador conoce cada nombre que el programa
define, cada macro que necesitará invocar y dónde aparece cada
invocación — pero aún no lo que hace ningún cuerpo de función.

### Pasada 2 — Expansión de macros {#pass-2-expand-macros}

El registro meta de la pasada 1 es ahora el oráculo de resolución durante la
expansión. Para cada invocación de `@-attribute` en el programa:

1. Busca la `meta fn` de la macro en el registro.
2. Analiza los argumentos de la invocación como árboles de tokens.
3. Ejecuta la función meta en el **entorno aislado meta** (*meta sandbox*, véase abajo) con
   esos tokens como entrada.
4. Recibe un `TokenStream` como salida.
5. Inserta la salida de vuelta en el AST en el lugar de la invocación
   original.

La expansión ocurre de abajo hacia arriba cuando está anidada y se itera hasta alcanzar un punto fijo
cuando la salida de una macro contiene más invocaciones de macros. El
compilador aplica una profundidad máxima de expansión para evitar recursión
descontrolada; consulta **Presupuesto en tiempo de compilación** más abajo.

### Pasada 3 — Análisis semántico {#pass-3-semantic-analysis}

Solo después de que cada macro se ha expandido, el compilador ejecuta la inferencia de
tipos, la verificación de refinamientos, el análisis CBGR, la verificación de contextos y
el resto de la canalización semántica sobre el **AST completamente expandido**.
Todo lo que el programador ve en mensajes de error, todo lo que el LSP
muestra en descripciones flotantes, opera sobre esta forma expandida.

### Por qué importa este orden {#why-this-order-matters}

- **La resolución de nombres entre archivos funciona** sin un sistema de compilación
  separado: una macro en el archivo *A* puede referenciar un tipo definido en el archivo
  *B* porque la pasada 1 registró los tipos de *B* antes de que la pasada 2 expandiera
  las invocaciones de macros de *A*.
- **La información de tipos disponible para las macros** es precisa: `TypeInfo.
  fields_of<T>()` dentro de una derivación ve los campos que el programador
  declaró, no algún marcador de posición a medio formar.
- **Los errores culpan a la ubicación correcta**: un error de tipo dentro de un
  cuerpo de función generado apunta a la línea de `quote { ... }` que
  lo produjo, no al sitio de llamada. La maquinaria de mapeo de tramos (*span-mapping*)
  rastrea la procedencia a través de cada inserción.

### Resolución entre archivos en la práctica {#cross-file-resolution-in-practice}

```verum
// archivo: domain/user.vr
pub type User is { id: Int, name: Text, email: Text };

// archivo: api/endpoints.vr
mount domain.user;

@derive(Serialize, Deserialize)       // la pasada 1 registra @derive,
pub type UserDto is User;             // la pasada 1 registra UserDto,
                                      // la pasada 2 expande @derive usando
                                      // tanto los campos de User (del
                                      // archivo domain/user.vr) como la
                                      // declaración de UserDto
```

Un compilador de una sola pasada necesitaría que el programador ordenara manualmente
los archivos o declarara tipos por adelantado manualmente. Verum no hace ni lo uno ni lo otro.

## El entorno aislado meta {#the-meta-sandbox}

Una `meta fn` se ejecuta dentro del compilador. Si una función meta pudiera realizar
E/S de red, leer el reloj o lanzar subprocesos arbitrarios, la
salida del compilador dejaría de ser una función pura de sus entradas — dos
compilaciones del mismo código fuente en dos máquinas podrían producir binarios
diferentes. Eso es inaceptable para un lenguaje cuyo modelo de distribución de `cog`
depende de compilación determinista y artefactos portadores de pruebas.

Verum aplica un **entorno aislado** (*sandbox*) en cada función meta. El entorno aislado se
aplica en **tres capas**: analizador sintáctico, intérprete y verificador de tipos.
Escapar de una capa no basta para violarlo.

### Qué permite el entorno aislado {#what-the-sandbox-allows}

| Categoría             | Operaciones permitidas                                               |
|-----------------------|----------------------------------------------------------------------|
| Aritmética            | Todos los operadores, todos los tipos numéricos                      |
| Colecciones           | `List`, `Map`, `Set`, `Text` — APIs completas                        |
| Cita (*Quoting*)      | `quote { ... }`, `unquote`, manipulación de árboles de tokens        |
| Reflexión             | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`      |
| Diagnósticos          | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `abort`       |
| Higiene               | `Hygiene.gensym`, `call_site`, `def_site`                            |
| Activos de compilación | `BuildAssets.load_text`, `load_bytes` — *acotado al directorio del proyecto* |
| Caché                 | `MacroState.cache_get` / `cache_put` — indexado por huella de entrada |
| Cómputo paralelo      | `meta async fn` para trabajo paralelo en tiempo de compilación limitado por CPU |

### Qué prohíbe el entorno aislado {#what-the-sandbox-forbids}

| Categoría             | Operaciones prohibidas                                               |
|-----------------------|----------------------------------------------------------------------|
| E/S de red            | `tcp_connect`, `http.get`, `udp_bind`, cualquier cosa que cruce un socket |
| E/S de archivos (fuera) | Cualquier ruta fuera del directorio del proyecto o sus raíces de activos declaradas |
| Reloj / aleatoriedad  | `Clock.now`, `Random.next`, `Time.monotonic` — no determinista       |
| Lanzamiento de procesos | `Process.spawn`, `Command.run`, FFI hacia `execve`                   |
| Globales mutables     | No existen para empezar; cualquier intento de sintetizar uno es atrapado |
| Creación de hilos     | `spawn` simple se rechaza; solo `meta async fn` está permitido, y solo para trabajo paralelo limitado por CPU |

El entorno aislado **no es una comprobación de permisos en tiempo de ejecución**. Las operaciones
prohibidas se *rechazan estáticamente* — la primera vez que el cuerpo de una función meta
referencia una, el analizador sintáctico o el intérprete lanza un
`SandboxError` que señala la llamada prohibida y apunta a la
alternativa autorizada.

### Garantías de determinismo {#determinism-guarantees}

Dado el entorno aislado, se cumplen las siguientes garantías:

1. **Salida determinada por la entrada.** Una función meta llamada con las mismas
   entradas de árbol de tokens y el mismo contenido de `BuildAssets` produce la
   misma salida, bit a bit, en cada compilación y cada máquina.
2. **Almacenable en caché.** La caché de compilación incremental puede calcular la huella de las
   entradas de una función meta y reutilizar su salida previa al pie de la letra.
   `MacroState.cache_put` es una caché *explícita* que la `meta fn`
   controla; el compilador también mantiene una caché *implícita* indexada por la
   huella completa de entrada.
3. **Compilaciones reproducibles.** Dos compilaciones del mismo `cog` en dos
   máquinas distintas (o con dos días de diferencia en la misma máquina) producen
   salida de VBC (Verum Bytecode) idéntica. Los certificados de prueba, desplazamientos de bytes y
   metadatos incrustados coinciden todos.
4. **Seguro para distribuir.** Debido a que la carga útil VBC de un `cog` es una función
   pura de su código fuente, un consumidor del `cog` puede validar el certificado
   de prueba frente al código fuente sin confiar en la máquina de compilación del
   autor.

### `BuildAssets` — la excepción estrecha de E/S de archivos {#buildassets-the-narrow-file-i-o-exception}

Las lecturas de archivos son un caso especial. Un script de compilación que carga `VERSION` o
incrusta un esquema es un patrón legítimo y común. El contexto `BuildAssets`
expone una API acotada de E/S de archivos:

```verum
meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(&f"failed to read VERSION: {e}", Span.current());
            TokenStream.empty()
        }
    }
}
```

Semántica:

- Las rutas siempre se resuelven respecto a la raíz del manifiesto del `cog` o
  respecto a un directorio listado explícitamente en la sección `[assets]` de
  `verum.toml`. Las rutas absolutas y las rutas con segmentos `..` se
  rechazan.
- Las lecturas se registran en el grafo de dependencias de la compilación. Editar un
  activo invalida cada macro que usa `BuildAssets` y lo leyó.
- No existe API de escritura. Las funciones meta no pueden modificar el sistema de archivos.

## Funciones meta asíncronas {#meta-async-functions}

Una `meta async fn` es la única forma de ejecutar trabajo en paralelo en tiempo de
compilación. Está pensada para cómputos meta **limitados por CPU** que pueden
descomponerse — ejecutar cincuenta derivaciones independientes para cincuenta tipos, por
ejemplo, o analizar cincuenta esquemas GraphQL.

```verum
meta async fn generate_all<T: TypeList>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let types = T.enumerate();
    let streams = types.iter()
        .par_map(|t| generate_one(t).await)   // ejecuta trabajo meta en paralelo
        .collect();
    TokenStream.concat(streams)
}
```

Las reglas del entorno aislado no se relajan dentro de `meta async`. En particular,
`meta async fn` **no puede** usarse para hacer E/S concurrentemente — porque
no puede hacer E/S en absoluto. El compilador lo hace cumplir a nivel de tipos:
dentro de una función meta, `Http`, `FileSystem`, `Database` y otros
contextos de tiempo de ejecución no están en ámbito.

## El linter meta {#the-meta-linter}

Más allá del entorno aislado estricto, una pasada de análisis estático advierte sobre patrones
que están *permitidos pero son sospechosos*. Ejemplos:

- Una macro de derivación que lee un campo privado del tipo para el que deriva.
  Normalmente es un error en la derivación.
- Una función meta que se expande recursivamente a sí misma sin un caso base.
  El compilador aplica un límite de profundidad de todos modos, pero el lint
  lo detecta antes.
- Una macro de atributo cuya salida contiene una `@-invocation` que
  no puede resolverse en la etapa actual.
- Una `meta fn` que es observablemente no determinista a pesar del
  entorno aislado — p. ej., depender del orden de iteración de un `Map` con una
  clave sin tipo.

Los hallazgos del linter son visibles en la salida de `verum build` y en el LSP.
El conjunto activo se configura bajo `[meta.linter]` en
`verum.toml`; las comprobaciones individuales pueden silenciarse con
atributos `@allow(...)` en el sitio de declaración de la función meta.
Consulta la página de [Diagnósticos](./error-codes) para la lista
autoritativa de categorías de diagnóstico.

## Observabilidad — `--show-expansions` {#observability-show-expansions}

:::note{title="No implementado"}

`--show-expansions` no es una bandera que `verum build` o `verum check`
acepten hoy — ambos responden `error: unexpected argument
'--show-expansions' found`. La sección siguiente describe la herramienta
prevista.

:::

El código en tiempo de compilación está oculto por naturaleza para los depuradores de tiempo de ejecución.
Pasar `--show-expansions` a `verum build` (o `verum check`)
vuelca el código fuente posterior a la expansión para cada invocación de macro en la
compilación, con tokens generados marcados por un comentario
`/* generated by @derive(Clone) at src/user.vr:3 */` que
rastrea de vuelta a la invocación.

La misma información está disponible interactivamente a través del LSP —
pasa el cursor sobre una invocación de macro para ver su expansión en línea en el
editor.

## Presupuesto en tiempo de compilación {#compilation-time-budget}

La metaprogramación tiene un costo, y el costo es visible. Se aplican cuatro
límites:

- **Límite de tiempo** — una sola invocación de función meta recibe un
  presupuesto predeterminado de 10 segundos.
- **Límite de memoria** — el heap de una sola función meta tiene un tope de
  256 MB por defecto.
- **Límite de profundidad** — la recursión de funciones meta tiene un tope predeterminado
  de 256 llamadas de profundidad.
- **Comprobación de determinismo** — si la caché de compilación incremental
  alguna vez informa que dos invocaciones con huellas idénticas
  produjeron salidas diferentes, la compilación aborta en lugar de almacenar
  el resultado en caché. Esta es una red de seguridad; alcanzarla indica un
  error del compilador.

Cada límite es ajustable por función con un atributo meta
aplicado a la propia función meta:

```verum
@meta[recursion_limit = 1000]
meta fn deep_walker(node: AstNode) -> TokenStream { ... }

@meta[timeout = 60_000]        // 60 segundos
@meta[memory   = 1024]         // 1 GB
meta fn heavy_codegen(schema: Text) -> TokenStream { ... }
```

Elevar estos límites en producción rara vez es la respuesta correcta;
normalmente significa que la macro debería almacenar resultados intermedios en caché mediante
`MacroState.cache_*` o dividirse en varias invocaciones más pequeñas.
Cuando se alcanza un límite, el diagnóstico identifica la función meta
infractora, su presupuesto configurado y el punto en el que el presupuesto
se agotó.

## Véase también {#see-also}

- **[Tipos de macros](./macro-kinds)** — de derivación, de atributo, tipo función,
  declarativas — las cuatro formas superficiales y cuándo usar cada una.
- **[Quote e higiene](./quote-and-hygiene)** — cómo `quote { ... }`
  construye árboles de tokens y cómo el modelo de higiene evita la captura.
- **[Escalonamiento](./staging)** — citas en N etapas, `lift`, referencias entre
  etapas.
- **[API de flujos de tokens](./token-api)** — los tipos `TokenStream`, `Ident`,
  `Literal` y `Span` que manipulan las funciones meta.
- **[Códigos de error](./error-codes)** — cada código M4xx, M5xx, ML6xx
  emitido por el subsistema meta.
