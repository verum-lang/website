---
title: "Cuándo usar &checked T frente a &T frente a &unsafe T"
description: Tres niveles de referencias, una decisión.
locale: "es"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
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
  explícitamente. Si el análisis de escape no puede demostrar el no
  escape, el compilador rechaza la promoción en lugar de recurrir
  silenciosamente a una comprobación en tiempo de ejecución.
- **No, y estoy dispuesto a demostrarlo yo mismo** → `&unsafe T`.

### 3. En cualquier otro caso {#3-otherwise}

`&T`. Con **1.2–1.7 ns** (muy por debajo del objetivo de 15 ns), la
comprobación es imperceptible en casi todo el código.

## Inicio rápido {#quick-start}

Usa referencias predeterminadas `&T` para las API ordinarias y `&checked T`
explícitas cuando quieras verificación de escape en tiempo de compilación sin
sobrecoste:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Comparación de los tres niveles {#three-tier-comparison}

| Nivel | Sintaxis | Coste por desreferenciación | Autoridad de seguridad | Desencadenantes / casos de uso típicos |
|---|---|---|---|---|
| **Nivel 0** | `&T` / `&mut T` | ~1.2–1.7 ns (objetivo &lt; 15 ns) | Comprobación de generación + época de CBGR en tiempo de ejecución | Valor predeterminado para más del 90 % del código; referencias almacenadas en colecciones, devueltas o que cruzan fronteras opacas |
| **Nivel 1** | `&checked T` / `&checked mut T` | 0 ns | Análisis de escape en tiempo de compilación | Bucles internos críticos y núcleos numéricos donde quieres un error de compilación si un préstamo escapa por accidente |
| **Nivel 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Demostración `// SAFETY:` documentada por quien invoca | Fronteras FFI, asignadores personalizados en `core.mem` y estructuras de datos libres de bloqueos verificadas |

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

Cuando el análisis de escape no puede establecer que una referencia
`&checked T` permanece dentro del tiempo de vida de su destino — por
ejemplo, si se almacena en un campo mutable, escapa del alcance o
atraviesa una frontera opaca — el compilador rechaza la promoción.
Mantén `&T` en esos puntos, reestructura el código para evitar que el
préstamo escape o usa `&unsafe T` con un argumento de seguridad
explícito. Véase [herramientas → LSP](/es/docs/tooling/lsp#diagnostics)
para saber cómo se presentan los diagnósticos del compilador.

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

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = `&T` con una comprobación CBGR en tiempo de ejecución.
- **Tier 1** = `&checked T` (explícita o promovida automáticamente).
- **Tier 2** = `&unsafe T`.

Una tasa de promoción baja en una función caliente significa que el
compilador tuvo que mantener la comprobación. Investiga — las razones
habituales que informa `--escape` incluyen:

- La referencia escapa del alcance o se almacena en un campo mutable.
- Atraviesa una frontera `async`/`await` o de manejo de excepciones.
- Se pasa a una función externa o a una frontera opaca (clausuras,
  objetos de protocolo).
- La asignación no domina todos los usos o la confianza queda por debajo
  del umbral de promoción.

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

`Shared<T>` almacena un manejador en el montón con conteo de referencias;
`&T` lleva una `ThinRef` de 16 bytes (puntero + generación +
época/capacidades) o una `FatRef` de 32 bytes. Para registros de larga
duración, poseer un `Shared<T>` expresa con claridad la frontera de
propiedad y evita mantener referencias en Tier 0.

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
