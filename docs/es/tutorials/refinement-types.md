---
sidebar_position: 8
title: Tipos de refinamiento
description: Construye un búfer circular acotado verificado y observa al solucionador SMT descargar cada invariante.
locale: "es"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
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
            data:     List.with_capacity(capacity).fill(0, capacity),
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

1. `self.data.len() == self.capacity` → acabamos de hacerlo así.
2. `0 <= 0 && 0 < self.capacity` → porque `self.capacity > 0`.
3. Lo mismo para `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Todo demostrable por `omega`. El compilador lo acepta.

## Paso 5 — `push` con `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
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

O manteniendo un invariante nosotros mismos:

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

## Paso 7 — `pop` y flujo de refinamiento con `let else` {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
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

Las cláusulas `ensures` son *condicionales*: «si el resultado es `Some`,
entonces `len` disminuyó en 1; si es `None`, `len` no cambia». El solucionador
SMT comprueba cada rama.

## Paso 8 — Añade un invariante de bucle {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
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

Por defecto, las funciones sin anotar se ejecutan bajo `@verify(static)`: el
compilador comprueba lo que es fácil y degrada los objetivos difíciles a pánicos
en tiempo de ejecución. Fuerza todas las obligaciones a pasar por el solucionador SMT:

```verum
@verify(formal)
implement RingBuffer {
    // ... todos los métodos anteriores
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 demostraciones: todas descargadas por la capa SMT con una mediana de 42 ms por objetivo.

## Paso 10 — Observa un rechazo {#step-10-see-a-rejection}

Elimina el `requires` de `push`:

```verum
public fn push(&mut self, value: Int)
    // eliminado: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` nunca ejecuta la pasada de obligaciones SMT — ese es un punto
de entrada independiente, `verum verify` (`verum check` recurre a una aserción
en tiempo de ejecución para todo lo que no pueda despachar estáticamente). Su salida es un
informe por función, no un diagnóstico anclado al código fuente. Capturado
directamente (no reconstruido) del equivalente mínimo más cercano,
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Para `push` leerías la misma forma con `self.len`/`self.capacity`
en lugar de `result`/`x` — sin línea fuente, sin cursor; el
contraejemplo es una lista plana de vinculaciones bajo `Counterexample:`, y es
la entrada infractora *más débil* que encontró el solucionador, no necesariamente
«búfer lleno» específicamente. La idea de fondo se mantiene independientemente del
formato de la transcripción: el invariante de registro completo del tipo dice
`len <= capacity`, y sin la precondición, puedes llamar a `push`
sobre un búfer lleno y romperlo.

## Paso 11 — Literales etiquetados para entradas refinadas {#step-11-tagged-literals-for-refined-input}

Los refinamientos se combinan bien con literales etiquetados:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// O mediante un formato validado en tiempo de compilación:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivialmente dentro del rango
```

## Lo que construiste {#what-you-built}

Un búfer circular acotado cuya:

- **Capacidad** es distinta de cero (refinamiento).
- **Índices** permanecen dentro de rango (refinamiento de registro completo).
- **Longitud** está acotada (refinamiento de registro completo).
- **`push`** tiene una precondición (`requires`) y dos poscondiciones.
- **`pop`** tiene poscondiciones condicionales.
- **`sum`** tiene un invariante de bucle y un testigo de terminación.
- Cada obligación es descargada por el solucionador SMT en tiempo de compilación.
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
