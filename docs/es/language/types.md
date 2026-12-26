---
sidebar_position: 3
title: Tipos
description: Sistema de tipos unificado de Verum — primitivos, registros, tipos suma, tuplas, arreglos, slices, funciones, genéricos, refinamientos, tipos dependientes y tipos con capacidades.
locale: "es"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/es/docs/language/types"
---

# Tipos {#types}

Verum tiene una única forma de definición de tipos: `type Name is ...;`. Lo que
sigue a `is` determina qué clase de tipo se define — un registro, un tipo
suma, un newtype, un alias de tipo, un refinamiento, un par dependiente o un protocolo:

```verum
type Point is { x: Float, y: Float };                     // registro
type Shape is Circle { radius: Float } | Point;           // tipo suma
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // refinamiento
type Show is protocol { fn show(&self) -> Text; };        // protocolo
```

Todos los tipos semánticos de colecciones y cadenas utilizan nombres que revelan la intención —
`List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`, `Result<T, E>`
y `Heap<T>` — en lugar de nombres ligados a la implementación.

## Primitivos {#primitives}

| Tipo | Descripción |
|------|-------------|
| `Bool` | `true` o `false` (1 byte) |
| `Int` | entero canónico con signo de 64 bits |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | enteros con signo de tamaño fijo |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | enteros sin signo de tamaño fijo |
| `ISize`, `USize` | enteros del tamaño de puntero de la plataforma |
| `Float` / `Float64` | punto flotante IEEE 754 canónico de 64 bits |
| `Float32` | punto flotante IEEE 754 de 32 bits (véase la nota sobre el Nivel 0 más abajo) |
| `Char` | valor escalar Unicode (4 bytes, U+0000..U+10FFFF) |
| `Text` | cadena UTF-8 (en `core.text`) |
| `Byte` | alias de `UInt8` |
| `()` | unidad (0 bytes) |
| `!` / `Never` | never (tipo inferior deshabitado) |
| `unknown` | tipo superior (debe acotarse antes de su uso) |

:::warning{title="`Float32` no reduce su ancho en el Nivel 0"}
En el intérprete VBC (Verum Bytecode) de Nivel 0, un valor `Float32` conserva un patrón
de bits `f64` y despacha a los métodos de `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (codificación f64; en f32 es 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, no representable en f32
print(f"{y}");                  // 16777217 (el f32 real redondea a 16777216)

let small: Float32 = 1e-40;     // subnormal como f32
print(f"{small.is_normal()}");  // true (evaluado en el rango f64)
```

El sistema de tipos verifica la anotación `Float32`, pero el Nivel 0
mantiene almacenamiento en tiempo de ejecución de 64 bits. Todo método de `Float32` cuya respuesta
dependa del ancho de bits (`to_bits`, `from_bits`, `is_normal`,
`is_subnormal` y límites de redondeo) se evalúa con precisión de 64 bits
en el intérprete, mientras que las comprobaciones independientes del ancho (`is_finite`, `is_nan`)
coinciden en ambos anchos.
:::

## Tipo vacío {#empty-type}

El tipo `!` no tiene valores. Una expresión divergente puede usarse donde se espere cualquier
tipo de resultado; esto no hace que `!` sea igual a ese tipo.
Ni `()`, ni un valor `unknown`, ni un literal de registro pueden construirlo.
Los alias preservan esta regla, mientras que la grafía de un tipo nominal no relacionado
no otorga ningún comportamiento especial.

`core.math.logic.Void` es un alias de `!`. Su registro `Proof<P>` conserva
un valor real de `P` como testigo; un entero arbitrario no
demuestra una proposición arbitraria.

## Registros (tipos producto) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Literales de registro:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Un literal de registro debe nombrar **cada** campo que el tipo declara:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Esta regla rige en cualquier lugar donde aparezca un literal de registro e independientemente de
cómo se escriba su cabecera — `Point { … }`, `Self { … }` dentro de un
bloque `implement`, una vinculación `let` anotada o una expresión de retorno
de función.

La actualización de registro rellena los campos restantes a partir de un valor base y es la
única forma que puede nombrar un subconjunto de campos:

```verum
let p2 = Point { x: 3.0, ..p };    // copia y desde p
```

### Visibilidad de los campos {#field-visibility}

Al exportar un registro, los campos sin modificador siguen siendo privados para el
módulo que los declara. Para permitir el acceso directo desde otros módulos, declare
el campo como `public`. También puede ofrecer una fábrica y métodos de acceso
públicos. Los ejemplos anteriores usan los campos dentro del módulo que los declara.

Leer, escribir o nombrar un campo en un patrón exige acceso a ese campo. La
construcción exige acceso a todos los campos, incluidos los que provienen de
`..base` o tienen valores predeterminados. Puede pasar o tomar prestado un valor de
su tipo nominal sin acceder a sus campos privados.

La conversión a un registro estructural cerrado no puede exponer campos privados. La
conversión inversa al tipo nominal exige permiso para construirlo, aunque coincidan
los nombres y tipos de los campos.

### Polimorfismo de filas {#row-polymorphism}

Los tipos registro pueden ser *extensibles* — especificar los campos conocidos y dejar el
resto abierto mediante una variable de fila final. Las funciones polimórficas en filas operan
con cualquier registro que tenga al menos los campos enumerados:

```verum
// Acepta cualquier registro con un campo `x: Int`, sin importar qué más
// contenga. La variable de fila `r` captura los campos restantes.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r se unifica con { y: Int }
get_x(p3d);  // OK — r se unifica con { y: Int, z: Int }
```

Múltiples campos conocidos más una variable de fila:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polimorfismo de filas anidado — cada registro interno puede llevar su propia variable de
fila:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Un registro cerrado — sin variable de fila — exige una coincidencia exacta en el
conjunto de campos; el código polimórfico en filas está diseñado para ser estrictamente más
permisivo. Tenga en cuenta que actualmente la forma abierta *se analiza sintácticamente* sin hacer cumplir
la restricción de presencia de campos: un registro al que le falten los campos nombrados aún no
es rechazado. Consulte **[Polimorfismo de filas](/es/docs/language/row-polymorphism)**
para conocer el estado actual.

## Tipos suma (variantes) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Las variantes sin carga útil, con campos nombrados o con cargas útiles de tupla se
admiten todas en la misma declaración.

Los campos nombrados de las variantes tienen su propia visibilidad. Exportar un tipo suma
no exporta sus campos privados. Fuera del módulo declarante,
la construcción requiere acceso a cada campo de la carga útil seleccionada.
Los patrones pueden vincular campos visibles y omitir el resto con `..`; nombrar
explícitamente un campo privado se rechaza incluso con `_`. Las importaciones renombradas y
los alias de tipo preservan la visibilidad de campos de la declaración original.

Un constructor con carga útil de tupla copia un valor sin restricciones leído desde un
lugar nombrado o una desreferencia explícita. Una variable local afín o lineal transfiere
su propiedad a la carga útil. Una carga útil de referencia conserva su tipo de
referencia y apunta al valor original. Un valor recién calculado se convierte
directamente en la carga útil.

La salida nativa aún presenta una limitación para cargas útiles de registro construidas
a partir de una desreferencia explícita: con `Choice.Value(*borrowed)`, una mutación
posterior del registro original puede alterar la carga útil.

Los constructores están agrupados bajo el espacio de nombres del tipo:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Un constructor conserva su tipo suma declarante y sus argumentos de tipo. Por
ejemplo, `Color.Red` tiene tipo `Color`; las cotas de protocolo se comprueban
respecto a ese tipo declarado. Construir un caso declarado o un registro de tupla
puede asignar memoria y fallar, pero no invoca una retrollamada de usuario ni accede a
estado externo, por lo que está permitido en una `pure fn`. Las llamadas que calculan
la carga útil conservan sus propias propiedades computacionales; envolver una llamada
asíncrona o impura en un constructor no vuelve pura esa llamada. Una función que oculta
el nombre de un constructor conserva el propio contrato de la función.

Las declaraciones suma distintas siguen siendo tipos diferentes incluso cuando sus casos
y cargas útiles coinciden, o cuando una declaración contiene todos los casos de
otra. Convierta entre ellas construyendo explícitamente los casos de
destino. Un [alias](#type-aliases) transparente conserva la declaración
original; inspeccionar sus casos mediante coincidencia de patrones no cambia
esa identidad.

## Tuplas {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

La coma final construye una tupla de un elemento tanto en el valor
`(42,)` como en el tipo `(Int,)`. Los paréntesis por sí solos agrupan la
expresión o el tipo encerrado.

Un componente de tupla puede nombrar el valor utilizado para tipar un componente posterior. En
`(key: Int, C.at(key))`, el método puro `C.at` selecciona el tipo del
segundo componente. Un par `p` tiene `p.1: C.at(p.0)`. Desestructurar ambos
componentes juntos preserva esa relación. Mezclar el primer
componente de un par con el segundo componente de otro requiere
evidencia de que sus índices coinciden.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Escribir en `p.0` o tomar un préstamo mutable de él invalidaría `p.1`.
Reemplace el par completo cuando su carga útil anterior pueda descartarse. Un
refinamiento sin procesar como `(key: Int, Int where |value| value == key)` recibe
un diagnóstico; use una familia de tipos verificada para una dependencia respecto a un valor
anterior.

Seleccionar un campo afín de una tupla recién devuelta transfiere ese
campo y descarta sus hermanos. Por ejemplo,
`let sender = oneshot<Int>().0;` conserva el emisor; el receptor descartado
cierra el canal antes de la siguiente sentencia, y llamar a
`sender.send(73)` devuelve entonces `Result.Err(73)`.

Una declaración como `type Position is (Int, Int);` introduce un
registro de tupla nombrado. Constrúyalo con `Position(12, 5)`. La expresión
`(12, 5)` tiene el tipo anónimo `(Int, Int)`. Ambas formas admiten
patrones posicionales. En un patrón como `(first, .., last)`, la última
vinculación selecciona el último campo declarado, incluso cuando el producto está
anidado dentro de un caso suma.

## Arreglos y slices {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // arreglo de tamaño fijo
let zeros: [Int; 10] = [0; 10];                // elemento repetido
let ys: &[Int]       = &xs[..];                // slice (referencia con longitud)
```

`[T; N]` es un tipo de **tamaño fijo**: `N` forma parte de él, por lo que `xs.len()` es una
constante en tiempo de compilación y no puede cambiar bajo una vinculación.

Un arreglo fijo puede invocar métodos declarados sobre slices. Por ejemplo,
`mac.finalize().to_list()` evalúa una vez un resumen de arreglo fijo y
copia sus bytes en la lista. Un receptor compartido puede leer el arreglo
original; un método mutable de slice requiere un arreglo escribible o un valor
de arreglo reciente.

Un parámetro de tipo `[T; _]` deja la longitud sin especificar mientras
conserva el tipo de elemento `T`. Con `pairs: &[(Int, Bool); _]`, un bucle
`for pair in pairs` lee un `Int` de `pair.0` y un `Bool` de
`pair.1`.

Una referencia a un arreglo **se generaliza a un slice**. Las tres grafías
siguientes producen una referencia de slice que porta su longitud, por lo que una función que recibe
`&[T]` acepta un arreglo directamente:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // referencia directa — se generaliza a longitud 5
total(&xs[..]);     // subslice explícito de rango completo — longitud 5
total(&xs[1..3]);   // ventana más estrecha — longitud 2
```

Un rango sobre un arreglo, slice o `List<T>` toma prestados sus elementos. Tanto
`xs[1..3]` como `&xs[1..3]` producen un `&[T]` compartido sobre los mismos dos
elementos. Cuando `xs` es escribible, `&mut xs[1..3]` permite actualizar esos
elementos. La vista toma prestado su almacenamiento de respaldo durante su tiempo de vida.

Escribir a través de un slice mutable actualiza el arreglo del llamador:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys ahora es [0, 10, 20, 30]
```

### Devolver un arreglo como lista {#returning-an-array-as-a-list}

Para una función o clausura con un resultado declarado `List<T>`, un arreglo numérico
empaquetado devuelto directamente puede copiarse en una nueva lista. El retorno
asigna almacenamiento de lista y copia cada elemento, de modo que el llamador pueda hacer crecer
el resultado con `push`. Un arreglo vacío produce una lista vacía que también puede
crecer. La copia toma un tiempo proporcional al número de elementos.

Esta conversión utiliza la declaración canónica `List` y su operación de construcción
soportada. Un tipo de usuario con el mismo nombre, argumentos genéricos coincidentes
o un marcador `ArrayCoercible` por sí solos no la autorizan.

Este soporte cubre `return` explícitos y expresiones finales para arreglos de bytes,
enteros y punto flotante construidos localmente. El compilador debe
ser capaz de seguir la construcción del arreglo y los traslados directos de valor hasta el
retorno, incluso a través de bloques anidados simples. Una clausura utiliza su propio
tipo de resultado declarado.

La conversión automática no se establece para parámetros de arreglo arbitrarios,
resultados de llamadas a otras funciones o valores seleccionados a través de ramas
y bucles. Una anotación de tipo de arreglo por sí sola no establece esta
conversión. Devolver una lista existente preserva el almacenamiento de lista; declarar
un tipo de lista en un argumento, campo de registro o variable local no
habilita la misma conversión de retorno en esa otra ubicación.

### Búferes de bytes y FFI {#byte-buffers-and-ffi}

Un literal de arreglo de bytes tipado explícitamente crea un búfer empaquetado
que contiene `N` bytes contiguos. Un `[0; N]` sin anotar utiliza almacenamiento general
de lista. Anotar un valor devuelto por una llamada como `[Byte; N]` no
copia por sí mismo ese valor en un búfer de bytes contiguo. El acceso a bytes sin procesar
debe seguir el
**[contrato de búferes de bytes para FFI](/es/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
para la construcción real del búfer y el backend de destino.

```verum
let mut buf: [Byte; 128] = [0; 128];   // empaquetado, contiguo según la ABI
let ptr = buf.as_ptr();                 // apunta a buf[0], no a una cabecera
```

Para el búfer empaquetado anterior, `.as_ptr()` y `.as_mut_ptr()` devuelven la
dirección del primer elemento, ya sea que se invoquen sobre el búfer o sobre un
subslice. La aritmética de indexación se mantiene: el puntero de `&buf[1..]` está
exactamente un byte después del puntero de `&buf[..]`.

## Tipos de función {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Los **tipos** de función incluyen:

- un marcador opcional `async` o `pure`,
- tipos de parámetro (opcionalmente nombrados para firmas dependientes),
- tipo de retorno,
- cláusula de contexto opcional `using [...]`,
- cuantificación universal de rango 2 para tipos de rango superior:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (el llamador _no_
  elige `R` — la función debe funcionar para todo `R`).

El resultado de `async fn(A) -> B` es `B`: llamarla no construye
un futuro implícito. Un invocable síncrono puede satisfacer un parámetro invocable
asíncrono; el caso inverso requiere que se establezca el contrato síncrono.
Ninguna anotación promete pureza. `using [...]` describe
dependencias de contexto en tiempo de ejecución, de forma separada de las propiedades
computacionales inferidas. Los límites de error tipados pertenecen a las declaraciones de función;
`throws(E)` no es sintaxis de tipo invocable.

## Alias de tipo {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Los alias son transparentes — el compilador trata `UserId` y el
`Int` refinado subyacente como el mismo tipo para la unificación.

Una llamada estática a través de un alias de tipo conserva los tipos de parámetro
y las propiedades computacionales del método seleccionado. Una retrollamada síncrona puede
llamar al mismo método síncrono mediante cualquiera de las grafías. Un constructor de carga útil
alcanzado mediante un alias también comprueba las computaciones en sus
argumentos.

Una fábrica genérica puede devolver un registro que contenga una retrollamada. Por ejemplo,
`Rule<Int>.new(even)` puede almacenar la función nombrada `even` en un
`Rule<Int>`. Una fábrica que almacena un argumento prestado también traslada su
tiempo de vida al registro devuelto.

El ámbito del lenguaje incluye los alias de bajo nivel `Epoch` (`Int`), `u32`
(`UInt32`) y `RawPtr` (`*mut Int`). Los parámetros de tipo declarados, las declaraciones de tipo
locales y los tipos montados explícitamente pueden ocultar (hacer shadowing de) estos nombres.
Las declaraciones de archivo cualificadas conservan su propietario en lugar de reemplazar un
alias del lenguaje mediante un nombre corto coincidente.

La representación ABI de VBC de un puntero sin procesar es opaca. Su disposición por sí sola
no establece propiedad ni un testigo de copia o destrucción tipado. Los metadatos de campo
de origen conservan un tipo semántico únicamente cuando cada componente tiene una
representación declarada; véase
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` de nivel superior frente a `=` de tipo asociado"}
Las definiciones de tipo de nivel superior siempre usan `is`, nunca `=`. La forma `=` está
reservada para **vinculaciones de tipo asociado dentro de bloques `implement` y
`protocol`** (por ejemplo, `type Item = WatchEvent<T>;` dentro de
`implement Iterator for Watch { … }`). Consulte la
[Referencia gramatical — Definiciones de tipos](/es/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
para ver las reglas completas.
:::

## Newtypes {#newtypes}

Un newtype es un tipo nominal distinto sobre una única carga útil:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` NO es asignable a `Fahrenheit` sin una conversión.
```

Los newtypes usan la representación en tiempo de ejecución de su carga útil. Las copias de valor y la
limpieza estructural siguen las reglas de propiedad declaradas de la carga útil; una
carga útil afín o lineal no se vuelve copiable. Consulte
**[copia de valores en propiedad](/es/docs/language/references#copying-owned-values)**.

La destrucción tipada rechaza actualmente una implementación explícita de `Drop` en
un newtype transparente en lugar de eludir el destructor declarado dejando caer
silenciosamente solo la carga útil.

## Tipo unidad {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Un tipo unidad nombrado ordinario tiene tamaño y paso (stride) cero y una alineación de
un byte. Un tipo unidad genérico tiene la misma disposición para cada argumento de
tipo.

## Tipos existenciales (opacos) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

El llamador ve _algún_ tipo que implementa `Iterator<Item = Int>` sin que
el tipo concreto se filtre en la firma.

## Objetos dinámicos (de protocolo) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` es un objeto de protocolo sin tamaño conocido polimórfico en tiempo de
ejecución, por lo que las colecciones heterogéneas almacenan manejadores propios en caja
(`Heap<dyn P>`) o referencias prestadas (`&dyn P`) en lugar de valores sin caja.
`List<T>` se construye directamente a partir de un literal de arreglo `[a, b, c]` —
no se necesita ninguna macro de colección. Consulte **[Protocolos](/es/docs/language/protocols)**
para saber cuándo preferir una cota genérica estática frente a `dyn`.

## Genéricos {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Las cotas se escriben con `:` y se combinan con `+`. Las cotas negativas
usan `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Consulte **[Genéricos](/es/docs/language/generics)** para conocer la sintaxis completa de
parámetros de tipo.

## Tipos de refinamiento (vista previa) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Cubierto en **[Tipos de refinamiento](/es/docs/language/refinement-types)**.

## Tipos dependientes (vista previa) {#dependent-types-preview}

```verum
// Tipo sigma — vector indexado por longitud
type SizedVec is n: Int, data: [Int; n];

// Constructor de tipo camino (HoTT cúbica): caminos de `a` a `b` en `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Cubierto en **[Tipos dependientes](/es/docs/language/dependent-types)**.

## Cláusulas where {#where-clauses}

Los refinamientos de valor también pueden escribirse tras una cláusula `where` cuando eso
resulta más natural de leer:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Tipos afines {#affine-types}

Los tipos ordinarios de Verum no tienen restricciones (copia por valor). Anteponga a una definición
de tipo `affine` (como máximo una vez: solo traslado, puede descartarse) o `linear`
(exactamente una vez: debe consumirse explícitamente) al modelar un recurso
exclusivo:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Consulte **[Linealidad](/es/docs/language/linearity)** y
**[Modelo de memoria](/es/docs/language/memory-model)**.

## Tipos restringidos por capacidades {#capability-restricted-types}

Un tipo restringido por capacidades (`T with [...]`) limita qué métodos pueden
invocarse sobre un valor en tiempo de compilación:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

El vocabulario integrado de capacidades abarca `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` y `Auth`, y cualquier identificador
puede definir una capacidad personalizada.

La atenuación de capacidades es **monótonamente restrictiva**:
`Database with [Read, Write]` es un subtipo de `Database with [Read]`, por lo que
pasar un manejador más rico donde se espera un conjunto más estrecho tiene éxito
automáticamente, mientras que ampliar capacidades se rechaza en tiempo de
compilación. Los tipos restringidos por capacidades también se componen directamente con cláusulas `using [...]`
(por ejemplo, `using [Database with [Read], Logger]`).

Consulte **[Tipos con capacidades](/es/docs/language/capability-types)** para las
reglas completas a nivel de tipos, y
**[Aspectos internos de CBGR → Bits de capacidad](/es/docs/architecture/cbgr-internals#capability-bits)**
para la máscara de capacidades de 8 bits en tiempo de ejecución que portan las referencias CBGR (referencias generacionales basadas en capacidades).