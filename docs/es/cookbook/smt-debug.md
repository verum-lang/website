---
title: "Depuración de un fallo SMT"
description: "Cuando el solucionador no puede demostrar tu obligación: una guía de diagnóstico."
locale: "es"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/es/docs/cookbook/smt-debug"
---

# Depuración de fallos SMT {#debugging-smt-failures}

Añadiste `@verify(formal)` a una función, el compilador dice que el
solucionador no puede demostrar la postcondición y no sabes por qué. Esta página
es tu guía de diagnóstico.

## Inicio rápido {#quick-start}

Compara un contraejemplo fallido frente a una postcondición `@verify(formal)` corregida
(`result >= 0`) que se descarga limpiamente bajo SMT:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Los cuatro estados {#the-four-states}

| El solucionador dice | Significado | Tu acción |
|---|---|---|
| `unsat` | la obligación es verdadera | nada — la compilación continúa |
| `sat` + contraejemplo | **falsa** — la obligación puede violarse | corrige el código o debilita el contrato |
| `unknown` | no puede decidir a tiempo / demasiado difícil | haz la obligación más sencilla |
| tiempo agotado | no terminó dentro de `solver_timeout_ms` | simplifica o aumenta el presupuesto |

### Leer el contraejemplo {#read-the-counter-example}

`verum verify` imprime un informe por función en lugar de un diagnóstico anclado
al código fuente. Por ejemplo, verificar
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` produce:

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

No hay línea fuente ni cursor: el contraejemplo es una lista plana de
vinculaciones bajo `Counterexample:`, y es la entrada violatoria *más débil*
que el solucionador encontró al comprobar la función simbólicamente, no
necesariamente un valor ligado a un punto de llamada específico. Para una
obligación estilo `push` leerías la misma forma, con los campos de `self` y
el valor insertado en lugar de `result`/`x`.

A menudo el contraejemplo revela un caso límite que no habías considerado
(desbordamiento, colección vacía, NaN).

### Indicadores de diagnóstico {#diagnostic-flags}

Pide al demostrador que narre lo que hizo:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Cada línea nombra la táctica, el objetivo al que se enfrentó y el resultado; un
`apply` informa además cómo se instanció el lema y, en caso de fallo, ambos
lados de la unificación. Esto distingue los dos fallos que parecen idénticos
desde fuera: un objetivo que es *difícil* y un objetivo que queda *sin
restricciones* porque su predicado nunca se reflejó.

Usa `verum verify --dump-smt <DIR>` para guardar las consultas SMT-LIB generadas
para su inspección fuera de línea y `--check-smt-formula <FILE>` para reproducir
una única consulta.

Mide el tiempo de cada obligación:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Guía — «el solucionador no puede demostrar una obligación verdadera» {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. ¿Es realmente verdadera? {#1-is-it-actually-true}

Obvio pero esencial. Traza a mano; escribe una prueba de propiedades:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Si la prueba de propiedades encuentra un contraejemplo, la afirmación es
falsa.

#### 2. Invariante faltante {#2-missing-invariant}

En bucles: las cláusulas `invariant` deben implicar la postcondición al
combinarse con la condición de salida. Omisiones frecuentes:

- Cotas de la variable de bucle (`0 <= i && i <= n`).
- Invariantes de acumulador (`sum == i * (i+1) / 2`).
- Invariantes estructurales (`xs.iter().take(i).all(|x| pred(x))`).

Escribe el estado posterior al bucle como una conjunción; cada término
necesita respaldo explícito de un invariante.

#### 3. Falta `decreases` {#3-missing-decreases}

La terminación de bucles no se demuestra automáticamente para bucles
complejos. Proporciona una cláusula explícita `decreases measure;`.

#### 4. Problemas con cuantificadores {#4-quantifier-trouble}

`forall x: Int. P(x)` — sin acotar — obliga al solucionador a sintetizar
instanciaciones. Acótalo:

```verum
forall i in 0..n. P(i)               // tiene cotas
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Aritmética no lineal {#5-nonlinear-arithmetic}

Los distintos adaptadores de solucionadores varían en capacidad no lineal. El
enrutador de capacidades ya dirige los objetivos no lineales al adaptador más
potente disponible, pero si aun así no basta, escala:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` añade una síntesis de invariantes más profunda sobre el
portafolio formal SMT, y `@verify(reliable)` realiza una comprobación cruzada de
los veredictos del solucionador entre múltiples adaptadores. De lo contrario,
aporta lemas que linealicen el razonamiento.

#### 6. El auxiliar nunca se reflejó {#6-the-helper-never-reflected}

Si el predicado llama a un auxiliar, ese auxiliar debe ser apto para
reflexión (puro, una sola expresión, parametrizado). De lo contrario, el
solucionador ve una función no interpretada que no puede desplegar — y el
objetivo queda sin restricciones en lugar de ser difícil. Las advertencias de
reflexión nombran la hoja que falló.

Consulta [Funciones lógicas](/es/docs/cookbook/logic-functions).

#### 7. Demasiadas obligaciones en una función {#7-too-many-obligations-in-one-function}

Divide la función. Cada obligación se resuelve de forma independiente; los
objetivos más pequeños son más fáciles.

### Guía — «el solucionador agota el tiempo» {#playbook-solver-times-out}

1. **Aumenta el presupuesto** (temporalmente, para ver si es un problema de
   límite estricto):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Simplifica el cuerpo**. Extrae cálculos intermedios a funciones
   auxiliares con sus propios contratos. Divide postcondiciones conjuntivas.

3. **Escala la estrategia**:

   ```verum
   @verify(thorough)    // portafolio formal SMT + comprobación completa de invariantes
   @verify(reliable)    // concordancia cruzada entre múltiples adaptadores de solucionador
   @verify(certified)   // certificado de prueba recomprobado por el núcleo de pruebas
   ```

   El enrutador de capacidades ya dirige los objetivos no lineales / de cadenas
   / de búsqueda de modelos finitos al adaptador más potente disponible, y los
   objetivos LIA / vectores de bits / arreglos al más económico, así que no
   necesitas fijar un backend: escalar la estrategia es la palanca adecuada.

4. **Aporta pistas inductivas**:

   ```verum
   // Demuestra un lema por separado; úsalo dentro de la prueba principal.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Usa `assume` solo como premisa `unsafe` de último recurso** (prefiere un
   `lemma` demostrado o un `assert(...)` comprobado siempre que sea posible: un
   `assume` falso es comportamiento indefinido en tiempo de ejecución):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: el invariante del llamador garantiza `condition_that_holds` aquí.
   unsafe { assume(condition_that_holds); }
   // ... resto de la función ...
   ```

### Guía — «el contraejemplo es extraño» {#playbook-counter-example-is-weird}

«Extraño» suele significar una de estas cosas:

- **Desbordamiento de enteros**: `Int` es de 64 bits; el contraejemplo puede
  involucrar valores cercanos a `Int.MAX`. Añade cotas explícitas.
- **NaN / infinito**: los flotantes admiten NaN, que es ≠ de todo. Usa la
  guarda `is_finite()`.
- **Colección vacía**: el tamaño cero rompe muchos invariantes. Añade un
  refinamiento `self.len() > 0` o maneja el caso vacío.
- **Campo fantasma**: un campo cuyo valor queda sin restringir. Añade un
  invariante que lo vincule al estado observable.

### Guía — «desacuerdo de solucionadores» {#playbook-solver-disagreement}

Con `@verify(reliable)` múltiples adaptadores de solucionador comprueban la misma
obligación y deben coincidir. Si dos devuelven veredictos contradictorios, es un
posible error del solucionador más que un defecto de tu código. Qué hacer:

1. **Inspecciona las consultas sin procesar y la traza de protocolo** con
   `verum verify --dump-smt <DIR>` y `verum verify --solver-protocol`.
2. **Comprueba los tiempos de espera**: a veces `unknown` bajo límites de
   recursos se manifiesta de forma distinta entre adaptadores.
3. **Reporta el error** con el reproductor mínimo, tanto a Verum como al
   mantenedor del solucionador correspondiente.

### Consejos generales {#general-tips}

- **Empieza en pequeño**: verifica completamente una función corta antes de
  añadir `@verify(formal)` en todo el proyecto.
- **Demostración incremental**: demuestra subafirmaciones como `lemma` con
  nombre que el teorema principal pueda usar con `apply`.
- **Conciencia de caché**: si editas solo el cuerpo y el solucionador se
  queja de repente, prueba `verum smt-stats --reset`.
- **Imprimir información de depuración**: ejecuta
  `VERUM_TRACE_PROOFS=1 verum verify <file>` para trazas de búsqueda de
  tácticas, `verum verify --solver-protocol <file>` para registrar cada comando
  y respuesta del solucionador (`[→]` / `[←]`) en stderr, o
  `verum verify --profile-obligation --function <name> <file>` para medir el
  tiempo de cada cláusula de contrato en una función.

### Véase también {#see-also}

- **[Verificación → enrutamiento SMT](/es/docs/verification/smt-routing)** —
  qué solucionador gestiona qué.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — cuando SMT no
  basta, escribe una demostración.
- **[Arquitectura → pipeline de verificación](/es/docs/architecture/verification-pipeline)**
  — arquitectura interna del subsistema de verificación SMT.
