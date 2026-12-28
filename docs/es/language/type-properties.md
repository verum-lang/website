---
sidebar_position: 30
title: Propiedades de tipos
description: "Metadatos de tipos en tiempo de compilación mediante T.size, T.alignment, T.name y similares."
locale: "es"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/es/docs/language/type-properties"
---

# Propiedades de tipos {#type-properties}

Verum trata los tipos como valores de primera clase en tiempo de compilación. Cualquier expresión de tipo lleva asociado un conjunto de **propiedades** —constantes que describen su forma, su identidad y sus cotas— accesibles mediante la notación de punto habitual:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Sin paréntesis. Sin funciones intrínsecas. Las propiedades son valores ligados al propio tipo; el compilador las resuelve a partir de la declaración y de sus argumentos de tipo. Las llamadas genéricas interpretadas conservan esos argumentos como testigos.

La disposición en memoria y la identidad utilizan estas propiedades directamente; no existen funciones paralelas en la biblioteca estándar como `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` o `type_name<T>()`. Estos nombres no son primitivas implícitas del compilador. Un proyecto puede declarar sus propias funciones con estos nombres; se aplican las comprobaciones habituales de firma y argumentos. Las formas `@size_of(T)` y `@align_of(T)` se rechazan: use `T.size` y `T.alignment`, o `T.stride` para el espaciado entre elementos en un arreglo.

## El conjunto completo de propiedades {#the-full-property-set}

Según la gramática:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Propiedad     | Tipo     | Significado                                                                |
|---------------|----------|----------------------------------------------------------------------------|
| `T.size`      | `Int`    | Tamaño de un valor de `T` en bytes.                                        |
| `T.alignment` | `Int`    | Alineación requerida en bytes.                                             |
| `T.stride`    | `Int`    | Tamaño redondeado hacia arriba según la alineación — el paso en un arreglo. |
| `T.min`       | `T`      | Menor valor finito de un tipo escalar numérico.                            |
| `T.max`       | `T`      | Mayor valor finito de un tipo escalar numérico.                            |
| `T.bits`      | `Int`    | Ancho de almacenamiento de un tipo numérico, `Bool` o `Char`.              |
| `T.name`      | `Text`   | Nombre canónico del tipo como cadena en tiempo de compilación.             |
| `T.id`        | `UInt64` | Identidad comprobada del tipo completo dentro de un mismo programa enlazado. |

El compilador resuelve las propiedades a partir de los metadatos de declaración. Las consultas genéricas conservan sus testigos de tipo hasta la especialización o la ejecución interpretada. La ausencia de metadatos constituye un error; una propiedad no promete que una reflexión arbitraria pueda ejecutarse en un contexto de expresión constante.

## Funciona en cualquier expresión de tipo {#works-on-any-type-expression}

Las propiedades aplicables dependen del tipo resuelto. Las propiedades de disposición en memoria funcionan tanto en tipos definidos por el usuario como en tipos primitivos.

```verum
// Primitivos
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (valor escalar Unicode)

// Tipos definidos por el usuario
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Arreglos y slices
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Referencias — constantes en tiempo de compilación para cada nivel
&Int.size                      // 16  (ThinRef: ptr + generación + capacidades)
&checked Int.size              // 8   (nivel 1: puntero crudo)
&unsafe Int.size               // 8   (nivel 2: puntero crudo)
&[Int].size                    // 32  (FatRef: ThinRef + metadatos + desplazamiento + reservado)

// Tipos genéricos en una función polimórfica
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Un tipo suma ordinario reserva ocho bytes para la etiqueta de variante y el conteo de campos. Cada campo de la variante más grande añade una ranura de valor de ocho bytes. Un tipo suma con solo variantes unitarias tiene tamaño ocho. Un tipo suma cuya variante más grande transporta tres campos tiene tamaño y paso 32, y alineación ocho. Las cargas útiles genéricas ocupan las mismas ranuras. Estas propiedades excluyen el encabezado de asignación.

Un tipo suma con un discriminante explícito sin signo puede usar esta disposición cuando cada variante transporta datos. El compilador comprueba que cada etiqueta quepa en el ancho especificado. Por ejemplo, `@repr(UInt8)` admite ordinales del 0 al 255. La carga útil sigue comenzando en la siguiente ranura de ocho bytes. Por lo tanto, una variante de dos campos sigue requiriendo 24 bytes.

La consulta de disposición admite una única directiva `@repr(UInt8)`, `@repr(UInt16)` o `@repr(UInt32)` en un tipo suma de este tipo. Con una variante unitaria, una directiva de disposición adicional o una representación no admitida, un ancho de etiqueta explícito por sí solo no puede establecer el tamaño ni la alineación.

Dentro de `describe<T>`, cada monomorfización sustituye el `T` concreto —existe una versión por cada `T` que proporciona el llamador, cada una con `T.size` plegado a su constante.

## Propiedades numéricas {#numeric-properties}

`T.min` y `T.max` devuelven los valores finitos mínimo y máximo de un tipo escalar entero o de punto flotante registrado. La declaración resuelta proporciona la representación, el ancho y el signo. Los alias transparentes preservan esas cotas, incluidos los 128 bits completos de `Int128` y `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Aquí `probe` devuelve `2^128 - 1`. Un tipo nombrado como un tipo numérico no adquiere su representación. Implementar `Numeric` por sí solo tampoco aporta cotas escalares: los registros, `Bool` y `Char` no pueden usar `min` ni `max`. Una consulta concreta no admitida produce un error de compilación.

Para tipos de punto flotante, `min` es el valor finito más negativo y `max` es el mayor valor finito positivo. Ninguna de las dos propiedades devuelve infinito; `min` no significa el menor valor positivo.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Esto devuelve la cota inferior finita de `Float32`, aproximadamente `-3.4028235e38`. Las cotas correspondientes de `Float64` son aproximadamente `-1.7976931348623157e308` y `1.7976931348623157e308`.

Una consulta genérica permanece diferida hasta que la especialización o la ejecución interpretada aporte el testigo de tipo completo:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

La función especializada `probe` devuelve `-2^127`. Una llamada interpretada falla si falta su testigo o si se resuelve a un tipo sin cotas escalares.

`T.bits` describe el ancho de almacenamiento y también está disponible para `Bool` y `Char`; esa disponibilidad no otorga extremos numéricos a ninguno de los dos tipos.

## Nombres e identificadores {#names-and-identifiers}

`T.name` es texto de diagnóstico derivado de la declaración resuelta. Los tipos nominales incluyen su módulo; los alias usan el nombre de destino y los argumentos genéricos permanecen visibles. Un nombre de diagnóstico no autoriza una conversión ni establece identidad.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identifica un tipo resuelto completo **dentro de un mismo programa enlazado**. En un valor de tipo registro, `entry.id` lee el campo declarado con su propio tipo. La búsqueda de campos a través de un propietario que desreferencia sigue la misma regla. Los alias se normalizan a sus destinos. Las declaraciones nominales distintas, los argumentos genéricos, las longitudes de arreglo y la mutabilidad o niveles de seguridad de las referencias siguen siendo distintos. Los nombres de visualización no establecen identidad. El tipo unitario puede usarse como argumento genérico en una consulta de identidad. Las consultas de identidad requieren las declaraciones del programa enlazado; un evaluador `meta` independiente no puede materializar una identidad a partir de la escritura en código fuente.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Cada identificador compacto se comprueba contra su clave canónica completa. Una colisión falla en lugar de equiparar dos tipos. Los testigos sin resolver, las declaraciones faltantes, los alias cíclicos y el anidamiento excesivo también fallan. Los tipos invocables cuyos metadatos omiten el contrato computacional completo no pueden identificarse.

Use las identidades para comparar tipos resueltos dentro del programa. No son estables entre compilaciones, programas enlazados por separado o versiones del compilador; no las almacene como identificadores de esquema de base de datos ni como etiquetas de protocolo de red. La igualdad de dos números por sí sola no autoriza una conversión ni sustituye a un testigo de tipo comprobado.

## Referencias, slices y tuplas {#references-slices-and-tuples}

Los tipos de referencia tienen tamaños bien definidos por nivel:

| Forma de referencia         | Tamaño   | Notas                                               |
|-----------------------------|----------|-----------------------------------------------------|
| `&T` (nivel 0, con tamaño)  | 16 bytes | ThinRef — ptr + generación + capacidades            |
| `&T` (nivel 0, sin tamaño)  | 32 bytes | FatRef — ThinRef + metadatos + desplazamiento + reservado |
| `&checked T` (nivel 1)      | 8 bytes  | puntero simple                                      |
| `&unsafe T` (nivel 2)       | 8 bytes  | puntero simple                                      |

Un slice `&[T]` adopta siempre la forma FatRef (32 bytes).

Las tuplas se disponen en memoria como registros anónimos:

```verum
(Int, Bool).size               // 16 — 8 para Int + 1 para Bool + 7 de relleno
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Uso en refinamientos y tipos {#use-in-refinements-and-types}

Las propiedades de tipos participan en predicados de refinamiento y en cotas de arreglos:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Debido a que las propiedades son constantes, el solucionador SMT las trata como literales numéricos concretos durante la verificación.

## Ejemplos {#examples}

### Dimensionamiento de arenas {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Depuración reflexiva {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Aserción en tiempo de compilación {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Véase también {#see-also}

- **[Tipos](/es/docs/language/types)** — la gramática de tipos.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — uso de `T.size` en predicados.
- **[`stdlib/mem`](/es/docs/stdlib/mem)** — operaciones de memoria.
- **[Metaprogramación](/es/docs/language/meta/overview)** — programación en tiempo de compilación.
