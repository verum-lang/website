---
title: Códigos de diagnóstico
description: Los códigos de diagnóstico que es más probable que encuentre, qué significan y qué suele causarlos.
locale: "es"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/es/docs/reference/diagnostics"
---

# Códigos de diagnóstico {#diagnostic-codes}

Cada diagnóstico del compilador lleva un código estable:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Esta página cubre los códigos que es más probable que encuentre, no todos ellos:
el propio registro del compilador contiene muchos más, y `verum explain
<code>` imprime la descripción de cualquier código, figure aquí o no.

Los códigos se agrupan por categoría, y el rango numérico indica qué fase
rechazó el programa. Eso suele bastar para saber dónde buscar: un `E1xx`
significa que el compilador no pudo encontrar un nombre, por lo que el problema
es un `mount` o un error ortográfico; un `E4xx` significa que encontró todo y
los tipos no coinciden.

| Rango | Categoría | Fase |
|-------|-----------|------|
| `E0xx` | Análisis sintáctico | Análisis léxico y sintáctico |
| `E1xx` | Resolución de nombres | Vinculación de nombres a declaraciones |
| `E2xx` | Módulo | Resolución de `mount` y visibilidad |
| `E3xx` | Memoria | CBGR: movimientos, préstamos, tiempos de vida |
| `E4xx` | Tipo | Inferencia, unificación, protocolos |
| `E5xx` | Verificación | Contratos, refinamientos, SMT |
| `E6xx` | Contexto | El sistema de dependencias `using [...]` |
| `E7xx` | Asíncrono | *Futures*, tareas, cancelación |
| `E8xx` | FFI | Frontera foránea y ABI |
| `E9xx` | Interno | Errores del compilador — por favor, repórtelos |

## Los códigos de cuatro dígitos son un esquema distinto {#four-digit-codes-are-a-different-scheme}

Un código con CUATRO dígitos después de la `E` no sigue la tabla anterior, y
leerlo como si lo hiciera lo envía a la fase equivocada: `E0101` es un error de
**memoria**, no un error de análisis sintáctico.

    error<E0101>: use-after-free detected          ← memoria, no análisis sintáctico E0xx
    error<E0900>: denied lint: unstable intrinsic  ← lint, una categoría para la que la
                                                     tabla de tres dígitos no tiene ningún
                                                     rango

| Rango | Categoría | Códigos | Ejemplo |
|-------|-----------|---------|---------|
| `E00xx` | Análisis sintáctico / Interno | 11 | `E0001` se esperaba cuerpo de función o punto y coma |
| `E01xx` | Memoria | 3 | `E0101` uso después de liberación detectado |
| `E02xx` | Tipo | 5 | `E0203` el tipo de error del operando `?` no se convierte |
| `E03xx` | Tipo / Contexto / Verificación | 19 | `E0307` restricción avanzada de protocolo no satisfecha |
| `E04xx` | Módulo / Nombre / Análisis sintáctico / Tipo | 9 | `E0401` el arranque de la biblioteca estándar no pudo resolver una superficie de módulo |
| `E05xx` | Lint / Verificación | 2 | `E0500` lint denegado (general) |
| `E06xx` | Tipo | 2 | `E0601` patrones no exhaustivos |
| `E07xx` | Contexto / Interno | 3 | `E0700` la generación de código VBC recibió una forma de entrada incorrecta |
| `E08xx` | Contexto / Interno | 4 | `E0800` la monomorfización VBC recibió una forma de entrada incorrecta |
| `E09xx` | Lint | 7 | `E0900` lint denegado: intrínseco inestable |
| `E10xx` | Lint | 6 | `E1000` lint denegado: etapa sin usar |

## La familia de análisis sintáctico es hexadecimal {#the-parse-family-is-hexadecimal}

Cuarenta y ocho códigos llevan una LETRA donde esperaría un dígito — `E0A0` a
`E0E2`. No son errores tipográficos. La familia de análisis sintáctico está
numerada en HEXADECIMAL, y siempre lo ha estado: `E010` es el error de análisis
sintáctico 16, no el 10, y `E0E2` es el error de análisis sintáctico 226. Por
debajo de `E0A0` cada código se escribe solo con dígitos, por lo que nada en la
página delata la base — razón por la cual la familia se lee como decimal justo
hasta que deja de hacerlo.

Cada uno de los 48 es un error de análisis sintáctico, así que la fila `E0xx` de
la primera tabla sigue siendo el lugar correcto donde mirar.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Rango | Cantidad | Primero | Último |
|-------|----------|---------|--------|
| `E0Axx` | 13 | `E0A0` `throw` sin expresión | `E0AC` `yield` inválido |
| `E0Bxx` | 16 | `E0B0` argumentos de tipo genérico sin cerrar `>` | `E0BF` operador unario inválido |
| `E0Cxx` | 10 | `E0C0` literal etiquetado sin cadena | `E0C9` patrón `let` inválido |
| `E0Dxx` | 6 | `E0D0` separador final | `E0D5` parámetros de forma vacíos |
| `E0Exx` | 3 | `E0E0` palabra clave de Rust utilizada | `E0E2` sintaxis de macro de Rust |

El rango `E0Exx` es el rango de migración desde Rust y tiene exactamente tres
códigos: una palabra clave de Rust (`E0E0`), un nombre de tipo de Rust (`E0E1`) y
una llamada a macro `name!(...)` (`E0E2`). Son los únicos tres códigos de todo
el registro cuya descripción menciona a Rust.

El registro contiene 361 códigos en total: 202 de tres dígitos, 111 de cuatro
dígitos y 48 hexadecimales. Las secciones siguientes cubren las familias de tres
dígitos, que son las que encuentran los programas ordinarios; para cualquier
código de cualquiera de los tres esquemas, `verum explain <code>` imprime su
entrada, y para `E0E2` imprime toda la tabla de equivalencias de Rust a Verum.

## Análisis sintáctico — `E0xx` {#parse-e0xx}

| Código | Significado | ¿Se emite? |
|--------|-------------|------------|
| `E001` | literal de carácter sin terminar | sí |
| `E002` | secuencia de escape inválida | sí |
| `E003` | literal numérico inválido | sí |
| `E004` | literal de carácter vacío | sí |
| `E005` | sintaxis de interpolación inválida | sí |
| `E006` | token o carácter desconocido | sí |
| `E007` | literal flotante inválido | **no** |

`E007` es una entrada del registro sin sitio de emisión: un flotante mal formado
se informa mediante el código de literal entero o mediante `E001` en el token
que lo sigue. Se cita aquí porque el código existe y quien lo busque debe
saberlo, en lugar de preguntarse por qué nunca aparece.

Un error de análisis sintáctico que merece destacarse por separado, porque se
lee de forma extraña la primera vez: colocar un literal de registro directamente
como escrutando de un `match` hace que el analizador interprete la `{` del
literal como el cuerpo del `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // enlazar primero
match s { ... }
```

## Resolución de nombres — `E1xx` {#name-resolution-e1xx}

| Código | Significado | ¿Se emite? |
|--------|-------------|------------|
| `E100` | variable no definida | sí |
| `E101` | tipo no encontrado — no hay ninguna declaración con ese nombre en el ámbito | sí |
| `E102` | número incorrecto de argumentos para una función o método | sí |
| `E103` | campo no encontrado en el tipo | sí |
| `E104` | definición duplicada | **no** |
| `E105` | nombre ambiguo — podría referirse a varios protocolos, o haberse importado desde más de un módulo | sí |
| `E106` | marcador de posición de tipo sin resolver | sí |

`E104` no tiene sitio de emisión: una redeclaración se informa mediante los
códigos de tipo. `E106` faltaba en esta tabla y sí se emite: es el que obtiene
cuando un tipo es *referenciado pero nunca definido*, a diferencia de `E101`
(tipo no definido en un sitio de uso).

`E102` también cubre llamar a una función con muy pocos argumentos; el mensaje
indica la aridad:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` es el que conviene leer con atención cuando el nombre de un campo *parece*
correcto. Significa que el tipo no tiene tal campo; normalmente un cambio de
nombre que el sitio de llamada no siguió (`pre_release` frente a `prerelease`,
`peer_addr` frente a `peer`).

## Módulo — `E2xx` {#module-e2xx}

| Código | Significado | ¿Se emite? |
|--------|-------------|------------|
| `E200` | importación no encontrada | **no** — véase más abajo |
| `E201` | importación circular | sí |
| `E202` | error de visibilidad — el elemento nombrado no es visible desde este módulo | sí |
| `E203` | módulo no encontrado | **no** — véase más abajo |
| `E204` | dependencia circular de constantes | sí |

:::note{title="Las importaciones y módulos ausentes se notifican con E401 y E402"}
`E201` (importación circular), `E202` (error de visibilidad — que aplica la
privacidad de módulos y campos) y `E204` (dependencia circular de constantes)
se emiten activamente en el verificador de tipos.

`E200` y `E203` son entradas del registro sin sitios de emisión. Los módulos
ausentes y los símbolos importados inexistentes se notifican mediante los
códigos de tipo `E4xx`:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Si recibes `E402` por un módulo inexistente o `E401` por un símbolo ausente
en una sentencia `mount`, consulta la tabla `E4xx` más abajo: esos códigos
abarcan varios significados además de los errores de búsqueda de módulos.
:::

Si `E202` afecta a un [campo de registro](/es/docs/language/types#field-visibility),
use la fábrica pública o los métodos de acceso del tipo. Si el compilador indica que
faltan
[metadatos de visibilidad](/es/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility),
vuelva a compilar desde el código fuente el cog que declara el tipo.

## Memoria — `E3xx` {#memory-e3xx}

| Código | Significado |
|--------|-------------|
| `E310` | conflicto de préstamo; también uso después de movimiento, índice inválido y una referencia `&checked` que puede escapar |
| `E311` | campo ya prestado — no se puede prestar mientras un campo del mismo está prestado |
| `E312` | error de tiempo de vida |
| `E313` | no se puede mover un valor mientras está prestado |
| `E314` | conflicto de préstamo |
| `E302` | valor afín usado en un bucle |
| `E303` | valor lineal no consumido exactamente una vez |
| `E304` | valor afín usado más de una vez |
| `E305` | uso de un valor sin inicializar o parcialmente inicializado |
| `E306` | violación de capacidad |
| `E320` | asignación en pila excede el límite seguro |
| `E321` | recursión no acotada detectada |
| `E370` | violación de positividad en un tipo recursivo |

Véase [CBGR](../language/cbgr.md) para el modelo de referencias de tres niveles
que aplican estos diagnósticos.

## Tipo — `E4xx` {#type-e4xx}

Cuatro de estos conllevan más de un significado. La tabla ofrece la redacción
propia del registro, porque el segundo significado suele ser el que encontrará:

| Código | Significado |
|--------|-------------|
| `E400` | discordancia de tipos |
| `E401` | no se encuentra un nombre en el módulo nombrado; también una asignación o conversión inválida |
| `E402` | **módulo no encontrado**; también `Send` no implementado y aritmética mixta `Int`/`Float` |
| `E403` | tipo infinito (autorreferencial); también `Sync` no implementado y función no definida |
| `E404` | el tipo inferido no está completamente determinado — anótelo; también falta implementación de protocolo y campo o método desconocido |
| `E405` | método de protocolo no implementado |
| `E406` | fallo en la inferencia de tipos |
| `E407` | tipo recursivo sin indirección |
| `E408` | discordancia de aridad en argumento de valor dependiente |
| `E412` | el valor no es una función |
| `E413` | discordancia de parámetro genérico constante |
| `E414` | tipo ambiguo: no se puede inferir sin más contexto |
| `E415` | el nombre no es un tipo |
| `E416` | `?` usado fuera de una función |
| `E417` | ciclo entre definiciones de tipos |
| `E418` | el tipo existencial escapa de su ámbito |
| `E419` | cota existencial no satisfecha |
| `E420` | discordancia de *kind* |
| `E421` | discordancia de aridad en constructor de tipo |
| `E422` | no se puede resolver el tipo asociado |
| `E423` | tipo asociado ambiguo |
| `E424` | cota negativa violada |
| `E425` | solapamiento de especialización |
| `E426` | cota de orden superior (*higher-kinded*) no satisfecha |
| `E429` | un patrón refutable en una posición que debe coincidir siempre |

`E400` cubre discordancias de tipos en valores, permisos de referencia y propiedades invocables, así como errores de método faltante y receptor sin resolver al comprobar llamadas a métodos.

### `E429` — el patrón tiene que coincidir {#e429-the-pattern-has-to-match}

Tres posiciones enlazan exactamente una vez contra exactamente un valor, por lo
que un patrón usado allí debe coincidir siempre: un parámetro de función
(emparejado contra lo que pase el llamador), un `let` simple y la cláusula `let`
de una comprensión (enlazada una vez por fila).

```verum
let n = 5;
let 7 = n;                       // E429: un literal coincide con un valor entre muchos
let 1..=9 = n;                   // E429: un rango, misma objeción
let 1 | 2 = n;                   // E429: un patrón disyuntivo, una alternativa puede fallar

set{ y for x in xs let 7 = x }   // E429: la cláusula enlaza una vez por fila
```

El caso refutable tiene su propia forma — `let … else { … }` — y una
comprensión filtra con una cláusula `if` ANTES de enlazar:

```verum
let Maybe.Some(x) = v else { return; };            // correcto

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filtrar primero
     let pair = email.split_once(&"@").unwrap() }  // luego enlazar
```

:::caution{title="Un patrón de variante aún no se detecta"}
`let Maybe.Some(x) = v;` sin un `else` todavía se acepta y enlaza una carga útil
sin comprobar: leer un campo de `x` luego desreferencia nulo. Decidir la
refutabilidad para una variante requiere el tipo resuelto, y la comprobación que
lanza E429 opera sobre la sintaxis del patrón: un *newtype* de una sola
variante desestructurado por nombre (`let UserId(n) = id;`) siempre coincide y
debe seguir siendo válido. Hasta que esa mitad llegue, escriba `let … else`
siempre que el tipo tenga más de una variante.
:::

Un código con tres significados no puede consultarse del modo en que esta página
está pensada para usarse: se lee el mensaje, no el número. La sobrecarga es la
razón por la cual `E200`/`E203` arriba están inactivos: sus condiciones se
integraron en `E401`/`E402` y el espacio de nombres de módulo quedó sin uso.

Para `E400`, lea el mensaje para identificar qué información de tipos está disponible.

**El compilador no puede inferir el tipo del receptor.** En `item.consume()`, el
receptor es `item`. Compruebe su definición en busca de un error anterior. Si
falló una llamada en el inicializador, corrija esa llamada primero y vuelva a
comprobar. Si el receptor es un parámetro de clausura sin restricciones,
proporcione su tipo. Cuando el mensaje nombra un tipo concreto y un método
faltante, verifique la ortografía del método y los protocolos en ámbito.

**Una discordancia de tipos** nombra el tipo esperado y el tipo que produjo la
expresión. Los casos comunes incluyen los siguientes.

**Un contenedor no es su elemento.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Indexar devuelve el elemento (`let y: Int = xs[0];`) y `xs.len()` devuelve un
conteo. Una colección nunca sustituye a un entero. Véase
[Marcadores de coerción](../language/coercion-markers.md) para saber qué tipos
pueden sustituir a cuáles y por qué se excluyen los contenedores.

**Un tipo suma no es su carga útil.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Desenvuélvalo deliberadamente — `match`, `unwrap_or`, `?` — para que el caso
ausente tenga una respuesta.

**Un `Maybe` envuelto dos veces.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() YA es Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

La corrección consiste en devolver `xs.first()` directamente.

**Una llamada indirecta necesita una signatura resuelta.**

Cuando el compilador no puede determinar el tipo de una función almacenada, el
diagnóstico identifica un parámetro por su posición basada en uno o señala el
tipo de retorno. Compruebe los argumentos de tipo suministrados al construir o
llamar a la función. Para un tipo asociado sin resolver, compruebe qué
implementación de protocolo lo proporciona. Un límite de anidamiento o tamaño de
tipo significa que el compilador no pudo terminar de comprobar la signatura.

**El acceso a arreglos nativos necesita una disposición de almacenamiento conocida.**

Un arreglo fijo puede usar almacenamiento empaquetado o una representación de
lista. Para leer su longitud o acceder a un elemento, el compilador nativo debe
saber qué disposición llega a esa operación. Compruebe los valores de retorno en
cada rama y los argumentos pasados a la función nombrada en el diagnóstico.

Para un error dentro de una función, el número de instrucción VBC es una
posición basada en cero en el *bytecode* de la función. Un mensaje que menciona
la comprobación de parámetros señala en cambio la disposición del argumento
entrante. Incluya el nombre de la función y el diagnóstico completo al informar
de un fallo.

**Una cota de invocable está separada de sus propiedades observadas.**

Cuando las cotas de propiedades de un invocable discrepan, el diagnóstico muestra
tanto la cota requerida como la información disponible del cuerpo. Por ejemplo,
`bound: excludes {Async}` promete ejecución síncrona, mientras que
`bound: unrestricted` no ofrece tal promesa. `observed: unknown` significa que
no se ha establecido ningún conjunto finito de propiedades del cuerpo; no
significa que se sepa que la función sea asíncrona o síncrona. Una cota superior
como `bound: at most {Async}` permite esa propiedad sin afirmar que se haya
observado. Un `observed: {Async}` conocido se muestra con el prefijo `async fn`,
y un `observed: Pure` conocido no tiene ninguna propiedad asíncrona.

Estas anotaciones entre corchetes son evidencia diagnóstica, no sintaxis del
código fuente. Una función de retorno de llamada (*callback*) con propiedades
desconocidas sigue sin poder satisfacer una cota que excluye `Async`. Véase
[Funciones](../language/functions.md) para las anotaciones de invocables.

`E407` significa que un tipo se contiene a sí mismo sin indirección: un valor de
ese tipo necesitaría un tamaño infinito. Inserte `Heap<T>`, que coloca la
ocurrencia recursiva detrás de una asignación:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Tenga en cuenta que un *recorrido* recursivo sobre un árbol así necesita abrir el
`Heap` antes de pasar el hijo: pasar `left` donde se espera un `&Tree` produce
un `E400`, no un `E407`.

## Verificación — `E5xx` {#verification-e5xx}

| Código | Significado |
|--------|-------------|
| `E500` | contrato violado |
| `E501` | predicado de refinamiento inválido; también: una metafunción declarada pura tiene efectos secundarios |
| `E502` | una metafunción usa contextos de tiempo de ejecución, que no están disponibles en tiempo de compilación |
| `E503` | una función pura tiene efectos secundarios |
| `E504` | `.await` usado fuera de un contexto asíncrono |
| `E505` | función correcusiva no productiva |
| `E506` | un argumento meta viola su refinamiento |

`E501` **es** un rechazo de su programa, y este párrafo solía decir lo contrario:
que el solucionador había agotado su presupuesto. Esa era la redacción del
registro, no la del compilador. El código tiene exactamente dos sitios de
emisión y ninguno menciona un tiempo de espera agotado:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Buscar el código en sí con `grep` es el comando obvio y el equivocado:
`.code("E501")` y el mensaje que lleva se encuentran en líneas distintas, por lo
que una búsqueda orientada a líneas muestra el código sin el texto o el texto
sin el código. Los dos mensajes anteriores son los que construyen los sitios
de emisión.

Así que léalo como «el predicado en sí no es un refinamiento válido», o como una
violación de pureza en una metafunción. Véase
[Tipos de refinamiento](../language/refinement-types.md).

`E504` se corrigió en la misma revisión y por la misma razón. El registro lo
llama «poscondición no establecida»; su único productor en el comprobador de
tipos informa

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

que es lo que verá realmente el lector. Ese caso es invisible para la compuerta
de códigos de error del sitio, porque el mensaje se ensambla como
`format!("E504: {}", message)` con el texto suministrado desde otro lugar —
conviene saberlo si depende de esa compuerta para detectar esta clase de errores.

## Contexto — `E6xx` {#context-e6xx}

| Código | Significado | ¿Se emite? |
|--------|-------------|------------|
| `E600` | contexto no proporcionado | sí |
| `E601` | conflicto de contextos | **no** |
| `E602` | ciclo de contextos | **no** |
| `E603` | discordancia de contexto | sí |
| `E604` | contexto no permitido aquí | sí |
| `E605` | contexto no definido | sí |
| `E606` | el contexto no tiene tal método | sí |
| `E607` | subcontexto inválido | sí |
| `E608` | se usó un contexto excluido | sí |
| `E609` | violación transitiva de contexto negativo | sí |
| `E610` | protocolo sin contexto en una cláusula `using` | sí |
| `E611` | violación directa de contexto negativo | sí |
| `E612` | conflicto de alias de contexto | sí |
| `E613` | contexto usado pero no declarado en la signatura de la función | sí |

`E600` significa que una función declarada con `using [Database]` fue llamada
desde un ámbito sin `provide` para él. Véase
[Sistema de contextos](../language/context-system.md).

`E601` y `E602` están reservados en lugar de activos. Ambos solían emitirse,
pero para condiciones pertenecientes a otras categorías: `E601` informaba una
violación de visibilidad y `E602` un nombre ambiguo, ninguno de los cuales es un
error de contexto. Ahora informan bajo los códigos que ya los representaban,
[`E202`](#module-e2xx) y [`E105`](#name-resolution-e1xx), de modo que el
contrato de rangos con el que abre esta página (`E1xx` un nombre, `E6xx` el
sistema de contextos) también se cumple para ellos. Hoy nada emite `E601` ni
`E602`.

## Asíncrono — `E7xx`, FFI — `E8xx`, Interno — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Ninguno de estos nueve tiene un sitio de emisión"}
Cada código a continuación es una entrada del registro que ninguna parte del
compilador produce. Tres categorías enteras están reservadas en lugar de
activas.

| Código | Significado | ¿Se emite? |
|--------|-------------|------------|
| `E700` | *future* cancelado inesperadamente | no |
| `E701` | violación de frontera asíncrona | no |
| `E702` | error al unir tarea | no |
| `E800` | violación de FFI insegura | no |
| `E801` | discordancia de ABI | no |
| `E802` | desreferencia de puntero nulo en FFI | no |
| `E803` | tipo inválido para un operando constante de ensamblador en línea | sí |
| `E804` | el operando de salida de ensamblador en línea no es un *lvalue* | sí |
| `E808` | `provide` duplicado para un mismo contexto | sí |
| `E900` | error interno del compilador | no |
| `E901` | aserción del compilador fallida | no |
| `E902` | estado inesperado del compilador | no |

Se enumeran porque el registro los contiene y `verum --explain` responderá por
ellos, no porque un programa pueda provocar uno. Hoy en día, un mal uso
asíncrono o un error de FFI aflora como un error de tipo ordinario `E4xx`, y un
fallo interno como un pánico con traza de pila (*backtrace*) en lugar de un
diagnóstico codificado.

`make check-doc-error-codes` mantiene esto en catorce códigos citados pero no
emitidos, de modo que la lista no pueda crecer silenciosamente.
:::

Un `E9xx`, si alguna vez aparece, es un error del compilador y nunca un problema
de su programa. Repórtelo con la entrada más pequeña que lo reproduzca.

## Cómo leer un diagnóstico {#reading-a-diagnostic}

Tres hábitos resultan útiles:

1. **Comience por la expresión que falla primero.** Para una discordancia de
   tipos, compare `expected` con `found`. Puede que sea necesario cambiar la
   anotación o la expresión. Si una llamada a método posterior carece de tipo de
   receptor inferido, vuelva a comprobarla tras corregir la expresión anterior.
2. **Confíe en el acento circunflejo más que en la línea.** Las líneas de
   contexto se muestran para orientar; el `^^^^` marca la subexpresión que
   falló.
3. **Un `E1xx` antes de un `E4xx` suele explicarlo.** Un nombre que el
   compilador no pudo resolver degrada todo lo que depende de él posteriormente.
   Corrija el primer diagnóstico y vuelva a ejecutar antes de leer el resto.
