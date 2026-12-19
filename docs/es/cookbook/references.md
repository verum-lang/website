---
title: "Cuándo usar `&checked T` frente a `&T` frente a `&unsafe T`"
description: Tres niveles de referencias, una decisión.
locale: "es"
canonicalId: "cookbook/references"
canonicalSha256: "4c2f3beb60e872c1"
slug: "/es/docs/cookbook/references"
---

# Niveles de referencia — un diagrama de decisión {#reference-tiers-a-decision-flowchart}

**En orden, pregúntate:**

### 1. ¿Me importan los 1.2–1.7 ns por desreferenciación? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **No** → usa `&T`. Es el valor predeterminado para más del 90 % del código.
- **Sí** → continúa.

### 2. ¿Puede el compilador demostrar que la referencia nunca sobrevive a su destino? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Sí, automáticamente** — el análisis de escape promueve `&T` a
  `&checked T`. Coste: 0 ns. No tienes que hacer nada.
- **Sí, pero quiero garantizarlo** — solicita `&checked T`
  explícitamente. Si el compilador no puede demostrarlo, obtendrás un
  error que indica exactamente qué falla.
- **No, y estoy dispuesto a demostrarlo yo mismo** → `&unsafe T`.

### 3. En cualquier otro caso {#3-otherwise}

`&T`. Con **1.2–1.7 ns**, la comprobación es imperceptible en casi todo
el código.

---

## Caso predeterminado {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // desreferenciación comprobada por CBGR
}
```

El 95 % de las veces esto es lo que quieres. El análisis de escape suele
eliminar la comprobación durante la compilación AOT.

---

## `&checked T` explícito {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Usa `&checked T` cuando:

- La función está en una ruta crítica de rendimiento (confirmado mediante perfilado).
- Quieres que el compilador rechace código que requeriría comprobaciones
  en tiempo de ejecución.
- Quien invoca mantiene naturalmente una referencia durante la llamada
  (local en pila, sin almacenamiento intermedio).

Si el compilador no puede demostrar que es segura, la función se rechaza
— esa es la garantía. La transcripción que mostraba esta página se ha
retirado en lugar de corregirse: cada transcripción
`error[V####]: ... --> file:line:col` revisada en otras partes de este
sitio resultó tener un formato fabricado (la salida real de
`verum verify` es un informe por función con un contraejemplo en bruto,
no un diagnóstico anclado en el código fuente — véase
[herramientas → LSP](/es/docs/tooling/lsp#diagnostics) para un ejemplo
capturado), y este caso concreto no se reprodujo de forma independiente
antes de detectar ese patrón.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: quienes invocan garantizan que dst.len() >= src.len() y que
    // las regiones no se solapan.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Usa `&unsafe T` cuando:

- Escribes envoltorios FFI — los punteros proceden de código C.
- Implementas primitivas en `core.mem`.
- Necesitas coste cero Y el compilador no puede demostrar la seguridad Y
  puedes articular por qué es segura en un comentario.

Todo uso de `&unsafe T` debe justificarse. Convención:

```verum
// SAFETY: <el invariante en el que te apoyas y cómo se garantiza>.
let out: &unsafe T = ...;
```

---

## Inspección de promociones {#promotion-inspection}

```bash
verum analyze --escape
```

```
function             total   tier0   tier1   tier2   promoted
process                  42       3      39       0     39/42 (92.9%)
tight_loop                8       0       8       0      8/8  (100%)
vec_sum                  64      44      18       2     18/64 (28.1%)
```

- **tier0** = `&T` con comprobación CBGR en tiempo de ejecución.
- **tier1** = `&checked T` (o promovida).
- **tier2** = `&unsafe T`.

Una tasa de promoción baja en una función caliente significa que el
compilador tuvo que mantener la comprobación. Investiga — a menudo se
debe a que:

- La referencia se almacena en un registro (rompe el seguimiento de escape).
- Se devuelve desde una función cuyas entradas son todas poseídas (no
  hay nada de lo que tomar prestado).
- Atraviesa una frontera de función opaca (clausuras, objetos de
  protocolo, suspensiones asíncronas).

---

## Modismos {#idioms}

### Préstamo de corta duración en un bucle {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item es &Item, promovida
    process(item);
}
```

Casi siempre es una `&checked` de coste cero.

### Referencia almacenada → mejor poseer el valor {#stored-reference-own-it-instead}

```verum
// Se analiza sintácticamente, pero `'a` se descarta — no promete nada
type Cache<'a> is { data: &'a Map<Key, Value> };

// Di lo que quieres decir: el registro posee un manejador con conteo de referencias
type Cache is { data: Shared<Map<Key, Value>> };
```

Usar `Shared<T>` tiene un puntero + contador de referencias; `&T` tiene
un puntero + generación + época y capacidades. En la práctica, la versión
con `Shared` se integra en línea mejor.

### Métodos encadenados {#chained-methods}

```verum
user.address.city.name       // cada desreferenciación `.` cuesta 1.2–1.7 ns salvo que se promueva
```

El optimizador suele colapsar las comprobaciones CBGR adyacentes en una
sola validación al inicio de la cadena.

---

## Véase también {#see-also}

- **[Lenguaje → CBGR](/es/docs/language/cbgr)** — cómo funciona la
  comprobación.
- **[Arquitectura → Detalles internos de CBGR](/es/docs/architecture/cbgr-internals)**
  — estructuras de datos, análisis de escape y algoritmo de promoción.
- **[Rendimiento](/es/docs/guides/performance)** — cuándo importan
  incluso 1.2–1.7 ns.
