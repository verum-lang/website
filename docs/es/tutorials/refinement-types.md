---
sidebar_position: 8
title: Tipos de refinamiento
description: Construye un búfer circular acotado verificado y observa al solucionador SMT descargar cada invariante.
locale: "es"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/es/docs/tutorials/refinement-types"
---

# Tutorial: Tipos de refinamiento {#tutorial-refinement-types}

Los tipos de refinamiento asocian un **predicado** a un tipo. Cada valor de
ese tipo debe satisfacer el predicado — demostrado en tiempo de compilación por el
solucionador SMT, con costo cero en tiempo de ejecución.

En este tutorial construiremos un **búfer circular verificado** de `Int`:
una estructura de datos clásica cuyos invariantes (índices acotados y no negativos,
capacidad preservada) son exactamente donde brillan los tipos de refinamiento.
Harás lo siguiente:

- Escribir refinamientos.
- Ver al solucionador SMT aceptar objetivos sencillos y rechazar los imposibles.
- Escribir cláusulas `requires` y `ensures`.
- Usar `invariant` / `decreases` en un bucle.
- Promover una función en la escala de verificación.

**Tiempo: 45 minutos.**

**Prerrequisitos:** [Hola, mundo](/es/docs/getting-started/hello-world),
algo de familiaridad con `@verify`.

## Configuración del proyecto {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Coloca las definiciones siguientes en `src/main.vr`, luego ejecuta `verum verify` para comprobar los contratos y `verum run --interp src/main.vr` para ejecutar el controlador.

## Paso 1 — Tu primer refinamiento {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // división por cero imposible
}
```

`Int { self > 0 }` significa «un `Int` donde se cumple el predicado
`self > 0`». Cuando pasas un valor, el solucionador SMT debe demostrar el
predicado; pasar `0` o `-5` produce un error de compilación.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 es demostrable
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ERROR DE COMPILACIÓN
    // let zero: PositiveInt = 0;            // ERROR DE COMPILACIÓN
}
```

## Paso 2 — Diseña el búfer circular {#step-2-design-the-ring-buffer}

Un búfer circular:

- Tiene una **capacidad** fija (establecida al crearse).
- Almacena hasta `capacity` elementos en un `List<Int>`.
- Tiene índices `head` y `tail` que dan la vuelta al llegar al final.
- Tiene `len`: el número actual de ranuras ocupadas.

Este es el tipo principal:

```verum
public type RingBuffer is {
    data:     List<Int>,           // preasignado, siempre data.len() == capacity
    capacity: Int { self > 0 },    // distinto de cero
    head:     Int { 0 <= self && self < self },   // TODO — corregir abajo
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Los `TODO` señalan que necesitamos que los refinamientos hagan referencia a
**otros campos**: `head` debe ser `< capacity`, `len` debe ser
`<= capacity`. Verum maneja esto con un **refinamiento de registro
completo**.

## Paso 3 — Refinamientos de registro completo {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // la identidad contable:
      (self.head + self.len) % self.capacity == self.tail;
```

Todo valor de `RingBuffer` satisface cada predicado. El solucionador SMT
verificará esto en la construcción y en cada mutación.

## Paso 4 — Constructor {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

El solucionador SMT debe demostrar los **cinco** invariantes para el valor que
devolvemos:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` asigna una lista de longitud `capacity`.
2. `0 <= 0 && 0 < self.capacity` → porque `self.capacity > 0`.
3. Lo mismo para `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Los cinco objetivos son aritmética entera lineal y se descargan automáticamente.

## Paso 5 — `push` con `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — el llamador debe demostrar la precondición. Llamar a
  `push` sobre un búfer lleno es un **error de compilación** (a menos que el llamador
  demuestre primero que no está lleno).
- **`ensures`** — el llamado debe demostrar la poscondición.
  `old(self.len)` hace referencia al valor **antes** de la llamada.
- El solucionador SMT verifica que el invariante de cada campo siga cumpliéndose tras
  la mutación:
  - `data.len() == capacity` — sin cambios.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` sigue siendo
    `< self.capacity`.
  - `len` — era `< capacity`, ahora `+1`, así que sigue siendo `<= capacity`.
  - Identidad contable — aritmética modular inalterada.

## Paso 6 — Llama a `push` de forma segura {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ERROR: no se puede demostrar `self.len < self.capacity`
}
```

Para llamar a `push`, necesitamos demostrar la precondición. Podemos hacerlo con
una comprobación:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — demostración en ámbito
    }
}
```

O devolviendo un booleano:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Paso 7 — `pop` y poscondiciones condicionales {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Las cláusulas `ensures` usan el operador de implicación de especificación
`implies`: «si el resultado es `Some`, entonces `len` disminuyó en 1; si es
`None`, `len` no cambia». El solucionador SMT comprueba cada rama.

## Paso 8 — Añade un invariante de bucle {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Suma lógica de los primeros `count` elementos en orden circular.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — un predicado que el solucionador debe demostrar **antes del
  bucle**, **preservado por cada iteración** y **al salir**.
- **`decreases`** — un testigo de terminación. `self.len - i` es siempre
  no negativo y decrece estrictamente; el solucionador usa esto para
  demostrar que el bucle termina.

Los invariantes y `decreases` juntos cierran la brecha hacia la corrección
total: se demuestra que la función **termina** y produce el resultado
especificado.

## Paso 9 — Promueve a `@verify(formal)` {#step-9-promote-to-verify-formal}

Por defecto, `verum check` realiza la comprobación de tipos y recurre a
comprobaciones en tiempo de ejecución para las obligaciones que no pueden
descargarse estáticamente. Para forzar todas las obligaciones a pasar por el
solucionador SMT, anota cada método (o el propio tipo `RingBuffer` —
`@verify(formal)` se adjunta a funciones, métodos y tipos en lugar de a
bloques `implement`) y ejecuta `verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... cuerpo del Paso 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... cuerpo del Paso 5
    }

    // Anota `pop` y `sum` con `@verify(formal)` de la misma manera.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` informa cada elemento verificado y resume la ejecución.

## Paso 10 — Observa un rechazo {#step-10-see-a-rejection}

Elimina el `requires` de `push`:

```verum
public fn push(&mut self, value: Int)
    // eliminado: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Ejecutar `verum verify` imprime un informe por función con un contraejemplo
concreto cuando falla una obligación. Para una función mínima infractora como
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`, el informe tiene esta
forma:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Para `push` sin su precondición, el informe imprime la misma estructura con las
vinculaciones `self.len` y `self.capacity` mostrando un búfer lleno
(`self.len == self.capacity`) que infringe el invariante de registro completo
`self.len <= self.capacity` tras incrementar `self.len`. El contraejemplo
enumera la asignación infractora más débil que encontró el solucionador para
que veas de inmediato qué precondición falta.

## Paso 11 — Literales etiquetados para entradas refinadas {#step-11-tagged-literals-for-refined-input}

Valida el texto no confiable en la frontera antes de construir un valor
refinado:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` devuelve `Result<Int, ParseError>`; `.ok()?`
    // lo convierte en `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Las constantes en tiempo de compilación se comprueban directamente frente al refinamiento:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivialmente dentro del rango
```

## Lo que construiste {#what-you-built}

Un búfer circular acotado cuya:

- **Capacidad** es distinta de cero (refinamiento).
- **Índices** permanecen dentro de rango (refinamiento de registro completo).
- **Longitud** está acotada (refinamiento de registro completo).
- **`push`** tiene una precondición (`requires`) y dos poscondiciones.
- **`pop`** tiene poscondiciones condicionales usando `implies`.
- **`sum`** tiene un invariante de bucle y un testigo de terminación.
- Cada obligación es descargada por el solucionador SMT mediante `verum verify`.
- Todo a costo cero en tiempo de ejecución: los predicados se borran en la compilación.

## A dónde ir después {#where-to-go-next}

- **[language/refinement-types](/es/docs/language/refinement-types)** —
  referencia normativa.
- **[language/quantifiers](/es/docs/language/quantifiers)** — `forall` /
  `exists` en refinamientos.
- **[language/dependent-types](/es/docs/language/dependent-types)** —
  cuando necesitas un valor *dentro* de un tipo.
- **[verification/refinement-reflection](/es/docs/verification/refinement-reflection)** —
  predicados auxiliares puros para propiedades no nativas de SMT.
- **[cookbook/refinements](/es/docs/cookbook/refinements)** — catálogo
  de tipos refinados útiles.
- **[tutorials/verified-data-structure](/es/docs/tutorials/verified-data-structure)** —
  una estructura de datos verificada más grande (lista ordenada).
- **[verification/smt-routing](/es/docs/verification/smt-routing)** —
  cómo elige el compilador un adaptador o un portafolio.
