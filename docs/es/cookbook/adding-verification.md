---
title: "Cómo añadir @verify(formal) a una función existente"
description: Lleva una función normal a lo largo de la escalera de verificación.
locale: "es"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/es/docs/cookbook/adding-verification"
---

# Cómo añadir `@verify(formal)` {#adding-verify-formal}

El código existente ya recibe `@verify(static)`: flujo de datos, CBGR (referencias generacionales basadas en capacidades) y
tipos de refinamiento básicos. A continuación se muestra cómo llevar una función hasta SMT.

## Inicio rápido {#quick-start}

Lleva un auxiliar `clamp` a `@verify(formal)` con un refinamiento de parámetro
(`hi: Int { self >= lo }`) y cláusulas de postcondición (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Niveles de verificación y cláusulas de bucle {#verification-levels-summary}

| Anotación / cláusula | Qué comprueba | Coste típico | Cuándo recurrir a ella |
|---|---|---|---|
| `@verify(runtime)` | Emite solo aserciones en tiempo de ejecución (sin llamada a SMT) | 0 ms de compilación | Prototipado inicial y fronteras dinámicas |
| `@verify(static)` | Flujo de datos, CBGR y comprobaciones estructurales de tipos | &lt; 1 ms | Funciones cotidianas (ruta rápida predeterminada) |
| `@verify(fast)` | SMT enrutado por capacidades con tiempo límite corto (los casos desconocidos no bloquean) | ~1–10 ms | Edición iterativa rápida con retroalimentación |
| `@verify(formal)` | Demostración SMT completa de `requires`, `ensures` y refinamientos | ~5–100 ms | Invariantes de producción y lógica de negocio |
| `@verify(thorough)` / `reliable` / `certified` | Carrera de portafolio, consenso entre solucionadores y certificados verificados por el núcleo | 50 ms – segundos | Analizadores críticos de seguridad, criptografía y asignadores |
| `invariant <pred>` / `decreases <expr>` | Invariante inductivo de bucle + medida estricta de terminación | Demostrado junto con `@verify(formal)`+ | Cada bucle dentro de una función verificada formalmente |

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

Compila y verifica:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### Cómo graduar a verificación exhaustiva y entre solucionadores {#graduating-to-thorough-and-cross-solver-verification}

Para el 1 % crítico de tu código, sube un peldaño más allá de `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** combina verificación SMT completa con una comprobación
  más profunda de bucles e invariantes de tipo.
- **`@verify(reliable)`** comprueba la obligación a través de múltiples
  adaptadores de solucionadores y exige que coincidan; el desacuerdo hace fallar
  la verificación con diagnósticos.

### Cuando SMT falla {#when-smt-fails}

Modos de fallo comunes y soluciones:

**"Timeout after 10000ms (limit 10000ms)"** (el tiempo límite predeterminado es de `10_000` ms): cuantificador no acotado, no linealidad
pesada o un predicado que el solucionador no puede descomponer.

- Añade una aserción intermedia: `assert(helper_lemma());` — divide
  la demostración.
- Mueve un predicado complejo a una función reflejada con nombre que el solucionador
  pueda reutilizar.
- Escala a `@verify(thorough)` (verificación formal + comprobación completa de
  invariantes) o `@verify(reliable)` (acuerdo entre solucionadores), o suministra
  pistas explícitas de `lemma` y pruebas por tácticas mediante `@verify(proof)`.
- Acota los cuantificadores: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: el solucionador encontró una entrada que viola
el contrato.

- Lee el contraejemplo con atención: a veces el contrato es
  erróneo, no el código.
- O el código es incorrecto para un caso que no habías considerado.

**"Cannot prove termination"**: `decreases` ausente o incorrecto.

- Cualquier medida bien fundada sirve: `n - i`, `xs.len()`, o medidas
  lexicográficas separadas por comas (`decreases xs.len(), ys.len()`).
- Para recursiones inusuales, proporciona `decreases measure_fn(&inputs)`.

### Consejo de flujo de trabajo {#workflow-tip}

Empieza estricto y relaja si hace falta:

```
@verify(runtime)      →   prototipo; solo aserciones en tiempo de ejecución
@verify(static)       →   predeterminado; análisis conservador de flujo de datos
@verify(fast)         →   SMT acotado
@verify(formal)       →   portafolio SMT completo
@verify(proof)        →   prueba por tácticas del usuario
@verify(thorough)     →   formal + invariantes completos
@verify(reliable)     →   acuerdo entre solucionadores
@verify(certified)    →   certificado de prueba recomprobado por el núcleo
```

Y sigue bajando elementos por la lista conforme el código madura.

### Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification)**
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — cómo se eligen los adaptadores de solucionadores.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — recorrido completo con invariantes de bucle.
