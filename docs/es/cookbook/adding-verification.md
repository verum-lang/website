---
title: "Cómo añadir `@verify(formal)` a una función existente"
description: Lleva una función normal a lo largo de la escalera de verificación.
locale: "es"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/es/docs/cookbook/adding-verification"
---

# Cómo añadir `@verify(formal)` {#adding-verify-formal}

El código existente ya recibe `@verify(static)`: flujo de datos, CBGR (referencias generacionales basadas en capacidades) y
tipos de refinamiento básicos. A continuación se muestra cómo llevar una función hasta SMT.

### Punto de partida {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Paso 1: declarar el invariante entre parámetros {#step-1-state-the-cross-parameter-invariant}

Se requiere `hi >= lo` para que `clamp` tenga sentido. Codifícalo:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Los invocadores que no puedan demostrar `hi >= lo` ahora recibirán un error de compilación.

### Paso 2: añadir la poscondición {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Paso 3: activar SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Compila:

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
```

Listo: el enrutador de capacidades despachó hacia la capa SMT y la poscondición
queda demostrada en todas las ramas.

### Cómo graduar un bucle: añadir invariantes {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Tres ingredientes:

- **`invariant`** se cumple al entrar al bucle y después de cada iteración.
- **`decreases`** decrece estrictamente en cada iteración, lo que demuestra la terminación.
- El invariante más la condición de salida del bucle `!(i < n)` implica la poscondición.

### Cómo graduar al modo portafolio {#graduating-to-portfolio}

Para el 1 % crítico de tu código:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Ejecuta múltiples adaptadores de solucionadores en paralelo y confirma que coinciden. Tiene aproximadamente 2× de costo
de compilación en esa única función. Cualquier desacuerdo → fallo de CI con diagnósticos
detallados.

### Cuando SMT falla {#when-smt-fails}

Modos de fallo comunes y soluciones:

**"Timed out after 5000 ms"**: cuantificador no acotado, no linealidad
pesada o un predicado que el solucionador no puede descomponer.

- Añade una aserción intermedia: `assert(helper_lemma());` — divide
  la demostración.
- Mueve un predicado complejo a una función reflejada con nombre que el solucionador
  pueda reutilizar.
- Escala a `@verify(thorough)`: compite en paralelo con los adaptadores de solucionadores disponibles
  y búsqueda de pruebas basada en tácticas; los distintos adaptadores manejan
  aritmética no lineal y cadenas con distintas fortalezas, por lo que la
  carrera a menudo desbloquea metas difíciles.
- Acota los cuantificadores: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: el solucionador encontró una entrada que viola
el contrato.

- Lee el contraejemplo con atención: a veces el contrato es
  erróneo, no el código.
- O el código es incorrecto para un caso que no habías considerado.

**"Cannot prove termination"**: `decreases` ausente o incorrecto.

- Cualquier medida bien fundada sirve: `n - i`, `xs.len()`, orden por pares
  `(xs.len(), ys.len())` lexicográfico.
- Para recursiones inusuales, proporciona `decreases measure_fn(&inputs)`.

### Consejo de flujo de trabajo {#workflow-tip}

Empieza estricto y relaja si hace falta:

```
@verify(runtime)      →   prototipo; solo aserciones
@verify(static)       →   predeterminado; gratuito
@verify(formal)       →   anota invariantes; la capa SMT demuestra
@verify(thorough)     →   crítico para la seguridad; múltiples adaptadores
@verify(certified)    →   clase núcleo; requiere término de prueba
```

Y sigue bajando elementos por la lista conforme el código madura.

### Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification)**
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — cómo se eligen los adaptadores de solucionadores.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — recorrido completo con invariantes de bucle.
