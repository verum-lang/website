---
sidebar_position: 3
title: Tipos
description: "Documentación de Verum: Tipos."
locale: "es"
canonicalId: "language/types"
canonicalSha256: "47f29671f9eab609"
slug: "/es/docs/language/types"
---

# Tipos {#types}

Verum dispone de una única forma de definición de tipos: `type T is ...`. Lo que sigue a `is` determina qué clase de tipo se obtiene.

## Primitivos {#primitives}

| Tipo | Descripción |
|------|-------------|
| `Bool` | `true` o `false` (1 byte) |
| `Int` | entero canónico con signo de 64 bits |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | enteros con signo de tamaño fijo |
| `UInt8..UInt128` | enteros sin signo de tamaño fijo |
| `ISize`, `USize` | del tamaño de un puntero de la plataforma |
| `Float` / `Float64` | IEEE 754 canónico de 64 bits |
| `Float32` | IEEE 754 de 32 bits — **según su declaración; véase la nota siguiente** |
| `Char` | valor escalar Unicode (4 bytes, U+0000..U+10FFFF) |
| `Text` | cadena UTF-8 (respaldada en el montículo, en `core.text`) |
| `Byte` | alias de `UInt8` |
| `()` | unitario (0 bytes) |
| `!` / `Never` | nunca (tipo vacío / fondo deshabitado) |
| `unknown` | tipo superior |

:::warning{title="`Float32` no reduce su precisión en el Nivel 0"}
Comprobado en el intérprete. Un `Float32` transporta el patrón de bits **f64** y despacha hacia los métodos de `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 = 0x3FF0000000000000
                                // la codificación de f64; la de f32 es 1065353216

let y: Float32 = 16777217.0;    // 2^24+1, no representable en f32
print(f"{y}");                  // 16777217 — un f32 real imprime 16777216

let small: Float32 = 1e-40;     // subnormal como f32
print(f"{small.is_normal()}");  // true — la respuesta para un DOUBLE
```

La anotación se comprueba y se propaga a través del sistema de tipos; lo que falta es el ancho en tiempo de ejecución. Todo método de `Float32` cuya respuesta difiera según el ancho —`to_bits`, `from_bits`, `is_normal`, `is_subnormal` y todo límite de redondeo— responde para 64 bits. Los métodos que coinciden en ambos anchos (`is_finite`, `is_nan`) son correctos, razón por la cual esto pasó inadvertido.
:::

## Tipo vacío {#empty-type}

El tipo `!` no tiene valores. Una expresión divergente puede usarse allí donde se espera cualquier tipo de resultado; esto no hace que `!` sea igual a ese tipo. Ni `()`, ni un valor `unknown`, ni un literal de registro pueden construirlo. Los alias preservan esta regla, mientras que la grafía de un tipo nominal no relacionado no otorga ningún comportamiento especial.

`core.math.logic.Void` es un alias de `!`. Su registro `Proof<P>` conserva un valor real de `P` como testigo; un entero arbitrario no demuestra una proposición arbitraria.

## Registros (tipos producto) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Literales de registro:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User   { id: my_id, email: em, age: 28 };
```

Un literal debe nombrar **todos** los campos que declara el tipo:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Esto se cumple dondequiera que aparezca el literal y cualquiera que sea la forma de su encabezado —`Point { … }`, `Self { … }` dentro de un bloque `implement`, un `let` con o sin anotación de tipo, o la posición de retorno de una función. Hasta hace poco solo se cumplía *en ocasiones*: una vinculación anotada y cualquier `Self { … }` se aceptaban con campos faltantes, y la ranura omitida se leía luego como un valor de tipo erróneo —un campo declarado `Int` imprimía `0.0`.

La actualización de registros rellena el resto a partir de una base, y es la única forma que puede nombrar un subconjunto:

```verum
let p2 = Point { x: 3.0, ..p };    // misma y que p
```

### Polimorfismo de filas {#row-polymorphism}

Los tipos registro pueden ser *extensibles*: especificar algunos campos y dejar abiertos los demás mediante una variable de fila al final. Las funciones polimórficas por filas operan sobre cualquier registro que contenga al menos los campos enumerados:

```verum
// Acepta cualquier registro con un campo `x: Int`, sin importar qué más
// contenga. La variable de fila `r` captura los campos restantes.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r se unifica con {y: Int}
get_x(p3d);  // OK — r se unifica con {y: Int, z: Int}
```

Varios campos conocidos + una variable de fila:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polimorfismo de filas anidado — cada registro interno puede llevar su propia variable de fila:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Un registro cerrado —sin variable de fila— exige una coincidencia exacta del conjunto de campos; el código polimórfico por filas está pensado para ser estrictamente más permisivo. Tenga en cuenta que actualmente la forma abierta *se analiza sintácticamente* sin *comprobarse*: hoy se acepta un registro al que le falten los campos nombrados. Véase [Polimorfismo de filas](/es/docs/language/row-polymorphism) para conocer el estado medido.

## Tipos suma (variantes) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

En una misma declaración se admiten variantes sin datos, con campos nombrados o con cargas útiles en forma de tupla.

Los campos nombrados de una variante tienen su propia visibilidad. Exportar un tipo suma no exporta sus campos privados. Fuera del módulo declarante, la construcción requiere acceso a todos los campos de la carga útil seleccionada. Los patrones pueden vincular los campos visibles y omitir el resto con `..`; nombrar explícitamente un campo privado se rechaza incluso con `_`. Las importaciones renombradas y los alias de tipos preservan la visibilidad de los campos de la declaración original.

Un constructor con carga útil de tupla copia un valor sin restricciones leído desde un lugar nombrado o una desreferenciación explícita. Una variable local afín o lineal transfiere su propiedad hacia la carga útil. Una carga útil de referencia conserva su tipo de referencia y apunta al valor original. Un valor recién calculado se convierte directamente en la carga útil.

La salida nativa aún presenta una limitación para cargas útiles de registro construidas a partir de una desreferenciación explícita. Con `Choice.Value(*borrowed)`, una mutación posterior del registro original puede alterar la carga útil.

Los constructores tienen espacio de nombres bajo el nombre del tipo:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Un constructor conserva su tipo suma declarante y sus argumentos de tipo. Por ejemplo, `Color.Red` tiene tipo `Color`; las cotas de protocolo se comprueban frente a ese tipo declarado. Construir un caso declarado o un registro de tupla puede asignar memoria y fallar, pero no invoca una retrollamada de usuario ni accede a estado externo. Está permitido en una `pure fn`. Las llamadas que calculan la carga útil conservan sus propias propiedades computacionales; envolver una llamada asíncrona o impura en un constructor no vuelve pura esa llamada. Una función que oculta por sombreado el nombre de un constructor conserva el propio contrato de la función.

Las declaraciones de tipos suma distintas siguen siendo tipos diferentes incluso cuando sus casos y cargas útiles coinciden, o cuando una declaración contiene todos los casos de otra. Convierta entre ellas construyendo explícitamente los casos de destino. Un [alias](#type-aliases) transparente conserva la declaración original; inspeccionar sus casos mediante concordancia de patrones no altera esa identidad.

## Tuplas {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

La coma construye una tupla de un solo elemento tanto en el valor `(42,)` como en el tipo `(Int,)`. Los paréntesis por sí solos agrupan la expresión o el tipo encerrado.

Un componente de tupla puede nombrar el valor utilizado para tipar un componente posterior. En `(key: Int, C.at(key))`, el método puro `C.at` selecciona el tipo del segundo componente. Un par `p` tiene `p.1: C.at(p.0)`. Desestructurar ambos componentes juntos preserva esa relación. Mezclar el primer componente de un par con el segundo componente de otro requiere evidencia de que sus índices coinciden.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Una escritura sobre `p.0` o un préstamo mutable del mismo invalidaría `p.1`. Reemplace el par completo cuando pueda descartarse su carga útil anterior. Un refinamiento en bruto como `(key: Int, Int where |value| value == key)` recibe actualmente un diagnóstico. Use una familia de tipos comprobada para una dependencia respecto a un valor anterior.

Seleccionar un campo afín de una tupla recién devuelta transfiere ese campo y descarta sus hermanos. Por ejemplo, `let sender = oneshot<Int>().0;` conserva el emisor. El receptor descartado cierra el canal antes de la siguiente sentencia. Llamar entonces a `sender.send(73)` devuelve `Result.Err(73)`.

Una declaración como `type Position is (Int, Int);` introduce un registro de tupla nombrado. Constrúyalo con `Position(12, 5)`. La expresión `(12, 5)` tiene el tipo anónimo `(Int, Int)`. Ambas formas admiten patrones posicionales. En un patrón como `(first, .., last)`, la última vinculación selecciona el último campo declarado, incluso cuando el producto está anidado dentro de un caso de un tipo suma.

## Arreglos y slices {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // arreglo de tamaño fijo
let zeros: [Int; 10] = [0; 10];                // elemento repetido
let ys: &[Int]       = &xs[..];                // slice (referencia que transporta longitud)
```

`[T; N]` es un tipo de **tamaño fijo**: `N` forma parte de él, de modo que `xs.len()` es una constante en tiempo de compilación y no puede cambiar bajo una vinculación.

Un arreglo fijo puede invocar métodos declarados sobre slices. Por ejemplo, `mac.finalize().to_list()` evalúa una vez un resumen en arreglo fijo y copia sus bytes a la lista. Un receptor compartido puede leer el arreglo original. Un método de slice mutable requiere un arreglo escribible o un valor de arreglo recién creado.

Un parámetro de tipo `[T; _]` deja la longitud sin especificar y conserva el tipo de elemento `T`. Con `pairs: &[(Int, Bool); _]`, un bucle `for pair in pairs` lee un `Int` de `pair.0` y un `Bool` de `pair.1`.

Una referencia a un arreglo **pierde el tamaño fijo al convertirse en un slice**. Las cuatro grafías siguientes producen la misma referencia que transporta longitud, por lo que una función que recibe `&[T]` acepta un arreglo directamente:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // referencia simple — pierde el tamaño fijo
total(&xs[..]);     // subslice explícito de rango completo
total(&xs[1..3]);   // una ventana más estrecha: longitud 2
```

Un rango sobre un arreglo, slice o `List<T>` toma prestados sus elementos. Tanto `xs[1..3]` como `&xs[1..3]` producen un `&[T]` compartido sobre los mismos dos elementos. Cuando `xs` es escribible, `&mut xs[1..3]` permite actualizar esos elementos. La vista toma prestado su almacenamiento de respaldo durante su tiempo de vida.

Escribir a través de un slice mutable actualiza el arreglo del llamador.

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys ahora es [0, 10, 20, 30]
```

### Devolución de un arreglo como lista {#returning-an-array-as-a-list}

Para una función o clausura con un resultado declarado `List<T>`, un arreglo numérico empaquetado devuelto directamente puede copiarse en una nueva lista. El retorno asigna almacenamiento de lista y copia cada elemento, de modo que el llamador puede hacer crecer el resultado con `push`. Un arreglo vacío produce una lista vacía que también puede crecer. La copia tarda un tiempo proporcional al número de elementos.

Esta conversión utiliza la declaración canónica `List` y su operación de construcción admitida. Un tipo de usuario con el mismo nombre, argumentos genéricos coincidentes o un marcador `ArrayCoercible` por sí solos no la autorizan.

Este soporte cubre las sentencias `return` explícitas y las expresiones finales para arreglos de bytes, enteros y punto flotante construidos localmente. El compilador debe poder seguir la construcción del arreglo y los traslados directos de valor hasta el retorno, incluso a través de bloques anidados simples. Una clausura utiliza su propio tipo de resultado declarado.

No se establece la conversión automática para parámetros de arreglo arbitrarios, resultados de otras llamadas a función ni valores seleccionados entre ramas y bucles. Una anotación de tipo de arreglo por sí sola no establece esta conversión. Devolver una lista existente preserva el almacenamiento de lista; declarar un tipo de lista en un argumento, campo de registro o variable local no habilita la misma conversión de retorno en esa otra ubicación.

### Búferes de bytes y FFI {#byte-buffers-and-ffi}

Un literal de arreglo de bytes tipado explícitamente como el siguiente crea un búfer empaquetado que contiene `N` bytes contiguos. Un `[0; N]` sin anotación utiliza almacenamiento general de lista. Anotar un valor devuelto por una llamada como `[Byte; N]` no copia por sí mismo ese valor en un búfer de bytes contiguo. El acceso a bytes crudos debe seguir el [contrato de búferes de bytes](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md) para la construcción real del búfer y el backend de destino.

```verum
let mut buf: [Byte; 128] = [0; 128];   // empaquetado, contiguo en la ABI
let ptr = buf.as_ptr();                 // apunta a buf[0], no a un encabezado
```

Para el búfer empaquetado anterior, `.as_ptr()` / `.as_mut_ptr()` devuelven la dirección del primer elemento, tanto si se invocan sobre el búfer como sobre un subslice. La aritmética de indexación se cumple: el puntero de `&buf[1..]` está exactamente un byte más allá del puntero de `&buf[..]`.

## Tipos de función {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Los **tipos** de función incluyen:

- un marcador `async` opcional,
- tipos de parámetros,
- tipo de retorno,
- cláusula de contexto `using [...]`,
- cuantificación de rango 2 / universal para tipos de rango superior:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (el llamador _no_
  elige `R`: la función debe funcionar para todo `R`).

El resultado de `async fn(A) -> B` es `B`: llamarla no construye un futuro implícito. Un invocable síncrono puede satisfacer un parámetro invocable asíncrono; lo inverso requiere que se establezca el contrato síncrono. Ninguna anotación promete pureza. `using [...]` describe dependencias de contexto en tiempo de ejecución, de manera separada de las propiedades computacionales inferidas. Los límites de errores tipados pertenecen a las declaraciones de función; `throws(E)` no es sintaxis de tipo invocable.

## Alias de tipos {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Los alias son transparentes: el compilador trata `UserId` y el `Int` refinado subyacente como el mismo tipo para la unificación.

Una llamada estática a través de un alias de tipo conserva los tipos de parámetros y las propiedades computacionales del método seleccionado. Una retrollamada síncrona puede llamar al mismo método síncrono mediante cualquiera de las dos grafías. Un constructor de carga útil alcanzado a través de un alias también comprueba los cómputos en sus argumentos.

Una fábrica genérica puede devolver un registro que contenga una retrollamada. Por ejemplo, `Rule<Int>.new(even)` puede almacenar la función nombrada `even` en un `Rule<Int>`. Una fábrica que almacena un argumento prestado también traslada su tiempo de vida al registro devuelto.

El ámbito del lenguaje incluye los alias de bajo nivel `Epoch` (`Int`), `u32` (`UInt32`) y `RawPtr` (`*mut Int`). Los parámetros de tipo declarados, las declaraciones de tipo locales y los tipos montados explícitamente pueden ocultar por sombreado estos nombres. Las declaraciones de archivo cualificadas conservan su propietario en lugar de sustituir un alias del lenguaje mediante un nombre corto coincidente.

La representación ABI de VBC de un puntero crudo es opaca. Su disposición en memoria por sí sola no establece propiedad ni un testigo tipado de copia/destrucción. Los metadatos de campo de origen conservan un tipo semántico únicamente cuando cada componente tiene una representación declarada; véase `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

> **Nota:** Las definiciones de tipo de nivel superior usan `is`, no `=`. La forma `=` está reservada para **vinculaciones de tipos asociados dentro de bloques `implement` / `protocol`** (p. ej., `type Item = WatchEvent<T>;` dentro de un `implement Iterator for Watch { … }`). Véase la [Referencia de la gramática — Definiciones de tipos](../reference/grammar-ebnf.md#2-4-type-definitions-unified-is-syntax) para consultar las reglas completas.

## Nuevos tipos (newtypes) {#newtypes}

Un nuevo tipo (newtype) es un tipo nominal distinto sobre una única carga útil:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` NO es asignable a `Fahrenheit` sin una conversión.
```

Los nuevos tipos utilizan la representación en tiempo de ejecución de su carga útil. Las copias de valor y la limpieza estructural siguen las reglas de propiedad declaradas de la carga útil; una carga útil afín o lineal no se vuelve copiable. Véase [copia de valores propios](./references.md#copying-owned-values).

La destrucción tipada rechaza actualmente una implementación explícita de `Drop` sobre un nuevo tipo transparente. No elude el destructor declarado descartando silenciosamente solo la carga útil.

## Tipo unitario {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Un tipo unitario nombrado ordinario tiene tamaño y paso cero y una alineación de un byte. Un tipo unitario genérico tiene la misma disposición en memoria para todo argumento de tipo.

## Tipos existenciales (opacos) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

El llamador ve _algún_ tipo que implementa `Iterator<Item = Int>` sin que el tipo concreto se filtre en la firma.

## Objetos dinámicos (de protocolo) {#dynamic-protocol-objects}

```verum
let shapes: List<dyn Drawable> = [Circle(1.0), Square(2.0)];
```

`dyn P` es un puntero polimórfico en tiempo de ejecución. `List<T>` se construye a partir de un arreglo literal con la sintaxis canónica `[a, b, c]` —sin macro `list!`, sin `List.from_array`; el compilador convierte el literal de arreglo en el límite de la vinculación `let`. Véase **[Protocolos](/es/docs/language/protocols)** para saber cuándo preferir una cota genérica.

## Genéricos {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Las cotas se escriben con `:` y se combinan con `+`. Las cotas negativas usan `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Véase **[Genéricos](/es/docs/language/generics)** para la sintaxis completa de parámetros de tipo.

## Tipos de refinamiento (vista previa) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Se cubren en **[Tipos de refinamiento](/es/docs/language/refinement-types)**.

## Tipos dependientes (vista previa) {#dependent-types-preview}

```verum
// Tipo sigma — vector indexado por longitud
type Vec is n: Int, data: [Int; n];

// Constructor de tipo de camino (HoTT cúbico): el tipo de caminos
// de `a` a `b` en el portador `A`.
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Se cubren en **[Tipos dependientes](/es/docs/language/dependent-types)**.

## Cláusulas where {#where-clauses}

Restricciones que resultan más naturales al final:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Tipos afines {#affine-types}

```verum
type affine Resource is { handle: Int, ... };
// Un valor `Resource` debe usarse exactamente cero o una vez — nunca
// duplicarse. El compilador lo hace cumplir.
```

## Tipos restringidos por capacidades {#capability-restricted-types}

Las referencias CBGR transportan un conjunto de capacidades monótonamente atenuante tomado de los ocho bits `READ | WRITE | EXECUTE | DELEGATE | REVOKE | BORROWED | MUTABLE | NO_ESCAPE`. Una referencia restringida por capacidades declara qué subconjunto transporta:

```verum
type DatabaseReadOnly is Database with [READ];
type DatabaseFull     is Database with [READ, WRITE];

fn analyse(db: Database with [READ]) -> Stats { ... }
```

Un conjunto de capacidades restringe qué métodos pueden invocarse sobre el valor; reducir el conjunto (`db.readonly()`) siempre está permitido, pero ampliarlo no —el compilador hace cumplir la atenuación monótona en cada conversión. Véase **[arquitectura → Detalles internos de CBGR](/es/docs/architecture/cbgr-internals#capability-bits)** para consultar la tabla completa de 8 bits.
