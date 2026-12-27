---
sidebar_position: 35
title: Marcadores de coerción
description: Cómo un tipo opta por las coerciones entre tipos del compilador — y por qué los contenedores nunca deben optar por ellas.
locale: "es"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/es/docs/language/coercion-markers"
---

# Marcadores de coerción {#coercion-markers}

El unificador de Verum **no** adivina cuál de tus tipos puede sustituir a
otro. Un tipo opta explícitamente implementando un protocolo marcador de
`core/base/coercion.vr`. Los marcadores son protocolos vacíos — sin métodos, sin
costo en tiempo de ejecución — de modo que la superficie de coerción es una **declaración que puedes
leer**, no una tabla enterrada en el compilador.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd ahora puede sustituir a Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Los marcadores funcionan para tus propios tipos, no solo para los de la biblioteca estándar.

## Inicio rápido {#quick-start}

Incluye explícitamente un *newtype* personalizado (`CustomFd`) en la coerción
de enteros mediante `implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Los marcadores {#the-markers}

| Marcador | Qué aporta implementarlo | Impleméntalo para |
|----------|--------------------------|-------------------|
| `IntCoercible` | El tipo unifica con `Int` en ambas direcciones. | Un *newtype* cuya representación en ejecución **es** un entero: `FileDesc`, `Port`, `Duration` (nanosegundos), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Los tipos numéricos con tamaño se coercen entre sí (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Envoltorios escalares numéricos con tamaño como `Duration` e `Instant`. Rara vez necesario en código de usuario. |
| `TensorLike` | `Float ↔ Tensor<Float>` en aritmética, de modo que `tensor + 1.0` no necesita elevación. | Valores con forma de tensor: `DynTensor`, `Vector`. |
| `RangeLike` | El tipo unifica con una tupla `(start, end)`, de modo que la notación de porciones se compone. | Tipos que presentan forma de intervalo: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Los literales de arreglo (`[1, 2, 3]`) unifican con el tipo en los sitios de uso. | Contenedores de secuencia: `List`, `Deque`. |
| `BytewiseFfi` | El tipo unifica con `[Byte]` / `[UInt8]` para FFI. | Tipos cuya disposición en memoria **es** un espejo empaquetado de bytes de una estructura C: `Sockaddr`, `SockaddrIn`. Nunca un envoltorio de alto nivel como `SocketStream`. |

`ArrayCoercible` establece compatibilidad de tipos. Implementarlo no
proporciona una conversión en tiempo de ejecución para un contenedor ni cambia el almacenamiento
de un valor existente. La
[conversión de arreglo a lista al retornar](./types.md#returning-an-array-as-a-list)
soportada asigna y copia en el límite de retorno de una función o clausura. Otros sitios
de uso necesitan su propio soporte de conversión.

`Indexable` también vive en `core/base/coercion.vr`, pero es solo un **marcador
declarativo** — el unificador no lo lee, e implementarlo no activa ningún
comportamiento de coerción del compilador. El indexado (`xs[i]`) funciona sin él.

## Cuándo no implementar un marcador {#when-not-to-implement}

| Escenario | Acción recomendada | Por qué |
|---|---|---|
| Envoltorio de dominio que debe evitar mezclas accidentales (`UserId` frente a `OrderId`) | **No** implementes `IntCoercible` | Preserva la distinción a nivel de tipos en lugar de colapsar de vuelta en `Int` |
| Manejador de red o E/S de alto nivel (`TcpStream`, `File`) | **No** implementes `BytewiseFfi` | Solo los espejos planos de bytes de estructuras C empaquetadas pueden unificar con `[Byte]` |
| Contenedor genérico que necesita conversión en tiempo de ejecución | Implementa `From` / `Into` en lugar de `ArrayCoercible` | Los marcadores guían la unificación; no sintetizan lógica de conversión en tiempo de ejecución |

## La regla que importa {#the-rule-that-matters}

> Implementa un marcador solo para un tipo que **es** aquello con lo que se coerce.

`IntCoercible` dice «un valor de este tipo puede usarse donde se declara un `Int`,
y viceversa». Eso es cierto para un descriptor de archivo. No es cierto
para un `Maybe`, una `List` o un rango — esos *contienen* cosas, no son
enteros.

La distinción no es estilística. Un marcador sobre un contenedor desactiva la verificación
de tipos para cada valor de ese tipo, y el fallo es silencioso:

```verum
// Si Maybe<T> fuera IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // aceptado — nada convierte nada
print(z + 1);          // imprime un número grande distinto en cada ejecución
```

`z` contiene la representación cruda del `Maybe`, y `z + 1` suma uno a un
puntero. Sin pánico, sin advertencia, código de salida 0. Una prueba que solo *ejecuta* este código
pasa; únicamente una prueba que comprueba la salida lo detecta.

El mismo patrón aplica a `let y: Int = xs;` para una lista, y al argumento
de un constructor: `Maybe.Some(xs.first())` construye `Maybe<Maybe<Int>>`
donde se prometía `Maybe<Int>`.

Los tres son rechazados por el verificador de tipos:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## El indexado no necesita una coerción {#indexing-does-not-need-a-coercion}

Un error común es razonar: «`xs[i]` produce un entero con tamaño, así que el
contenedor debe coercerse con `Int`». No se sigue. Una expresión de índice
produce el **elemento**, y la ampliación elemento-vs-`Int` — `slice[i] + 1`
donde el elemento es un `USize` — es lo que `IntCoercible` y `SizedNumeric`
ya cubren en el tipo del elemento. El contenedor nunca entra en la
comparación:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // elemento, sin coerción del contenedor involucrada
let n: Int = xs.len();
for i in 0..3 { ... }    // igualmente con rangos
```

## Lista de verificación para marcadores {#marker-checklist}

Antes de añadir `implement <Marker> for MyType {}`, responde a esto:

1. **¿La representación en ejecución es lo mismo?** Un *newtype* sobre `Int`
   califica para `IntCoercible`; un registro que guarda un `Int` entre otros
   campos no.
2. **¿El sitio de uso necesita una conversión en ejecución?** Un marcador por sí solo no
   la proporciona. Comprueba si el compilador o un método concreto suministra la
   conversión requerida en ese sitio de uso; la compatibilidad de tipos es insuficiente.
3. **¿Es más claro un método?** `fd.as_int()` cuesta una llamada y no puede
   aplicarse por accidente. Prefiérelo cuando la coerción sea conveniencia más
   que identidad.

## Véase también {#see-also}

- [Tipos](./types.md) — formas de declaración, *newtypes*, alias
- [Genéricos](./generics.md) — cómo unifican los parámetros de tipo
- [FFI](./ffi.md) — `BytewiseFfi` y el límite de búferes de bytes
