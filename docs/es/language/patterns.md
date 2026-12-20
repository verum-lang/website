---
sidebar_position: 9
title: Patrones
description: "Documentación de Verum: Patrones."
locale: "es"
canonicalId: "language/patterns"
canonicalSha256: "f7fd6bc2353aa29c"
slug: "/es/docs/language/patterns"
---

# Patrones {#patterns}

Los patrones aparecen en ramas de `match`, enlaces `let`, parámetros de función,
`if let`, `while let` y `for`.

## Patrones simples {#simple-patterns}

| Patrón | Coincide con |
|--------|--------------|
| `42`, `"str"`, `true`, `'c'` | literal exacto |
| `x`, `name` | enlaza el valor |
| `_` | cualquier cosa, sin enlace |
| `..` | resto (en tuplas / arreglos / registros) |
| `mut x` | enlaza y marca como mutable |
| `ref x` | toma prestado de forma inmutable el valor coincidente |
| `ref mut x` | toma prestado de forma mutable el valor coincidente |

## Préstamo de cargas útiles de variantes {#borrowing-variant-payloads}

Elige la entrada del `match` según necesites inspeccionar o modificar el valor
original. Hacer coincidir `&value` toma prestadas sus cargas útiles de forma
inmutable; hacer coincidir `&mut value` las toma prestadas de forma mutable. Un
método invocado sobre un enlace mutable de carga útil actualiza la carga útil
original, incluso cuando la variante es un campo de registro.

Una referencia a una carga útil también puede ser el resultado de `match`.
Continúa tomando prestada su fuente después de que termina el ámbito del patrón:
la variante original no puede sustituirse mientras esa referencia siga viva.
Cada rama que alcanza la continuación aporta su posible fuente; una rama que
regresa de la función no aporta ningún resultado allí. Devolver una referencia a
almacenamiento local no extiende el tiempo de vida de ese almacenamiento.

Algunos préstamos se retienen de forma conservadora hasta que termina su bloque
envolvente. Utiliza un bloque que devuelva un resultado en propiedad cuando el
código posterior necesite mutar el valor original después de inspeccionarlo.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Un patrón `ref mut` explícito toma prestado un campo individual de la carga
útil. Esto funciona tanto con variantes de tupla como con variantes de campos
con nombre. Asigna a través de la referencia con `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` hace asignable el enlace local; no solicita un préstamo mutable
del campo original. Utiliza `ref mut` o una entrada mutable en el `match`
cuando el cambio deba llegar al valor original. Un préstamo inmutable no permite
la mutación. Los ejemplos anteriores se ejecutan mediante el intérprete.

## Tuplas y arreglos {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Registros {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// También disponible: abreviatura de campos
let User { id, email, .. } = user;
```

## Variantes {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Rangos {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` es exclusivo; `..=` es inclusivo.

## Patrones *or* {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Patrones *and* {#and-patterns}

`&` exige que cada patrón constituyente coincida. Un enlace no elimina la
restricción de otro constituyente:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Guardas {#guards}

Una guarda es una condición booleana evaluada después de que su patrón coincida:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Una rama condicional no proporciona cobertura incondicional. El comprobador de
código fuente ordinario no demuestra automáticamente expresiones de guarda
arbitrarias: incluso condiciones matemáticamente complementarias requieren una
rama de cobertura incondicional salvo que su cobertura sea establecida
independientemente por una ruta de prueba admitida.

## Comprobación de cobertura {#coverage-checking}

El compilador comprueba la cobertura para booleanos, tipos suma, `Int` y `Float`
tanto en expresiones anotadas como inferidas. Los rangos `Int` se comprueban
sobre todo el dominio entero de 64 bits con signo, con extremos inclusivos y
exclusivos exactos. Por ejemplo, esta partición no necesita comodín:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Los refinamientos de enteros pueden restringir el dominio que debe cubrirse. El
comprobador de código fuente reconoce comparaciones entre el sujeto declarado y
literales enteros, combinadas con `&&`, `||` y `!`, incluidos refinamientos
anidados:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Los predicados no admitidos no establecen un dominio más estrecho ni justifican
un contraejemplo. Por ejemplo, una restricción módulo necesita cobertura
incondicional cuando el comprobador de cobertura no puede establecer sus valores
admisibles. Comprobar unos pocos valores de un rango nunca establece la cobertura
de todo el rango.

Los patrones literales `Float` utilizan igualdad IEEE. Incluye un respaldo: `NaN`
no es igual a ningún literal de punto flotante. Los patrones *or* combinan la
cobertura; los patrones *and* la intersecan.

Un caso faltante establecido produce `E0601`. Cuando las ramas condicionales
impiden establecer la cobertura, el diagnóstico dice **coverage is not
established** (*la cobertura no está establecida*); no presenta un candidato sin
demostrar como contraejemplo. Studio y el LSP conservan esa distinción.

El análisis de cobertura no es completo para todos los patrones compuestos.
Algunos patrones anidados de registro, arreglo, prueba de tipo y vista producen
`W0601` cuando no puede establecerse la cobertura. Esta advertencia no certifica
la totalidad. Si ninguna rama coincide en tiempo de ejecución, el intérprete
informa de una coincidencia no exhaustiva; no ejecuta la rama final
incondicionalmente.

## Pruebas de tipo {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` es un patrón que coincide con valores del tipo en tiempo de compilación
`T` y estrecha el enlace. También existe como expresión para predicados
booleanos:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Patrones de referencia {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // desreferenciar y luego desestructurar
    &(ref a, _)  => ...,     // mantener `a` como referencia
}
```

## Patrones activos {#active-patterns}

Los patrones activos son comparadores con nombre definidos por el usuario.
Vienen en dos variantes:

### Total (retorno booleano) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Parcial (retorno `Maybe` — extrae un valor) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## Resto {#rest}

`..` omite campos o elementos:

```verum
let Point { x, .. } = p;              // ignorar otros campos
let [first, .., last] = xs;           // primero y último, ignorar el medio
match tuple { (a, _, _, d) => ..., }  // por posición (para tuplas)
```

## Exhaustividad {#exhaustiveness}

`match` es exhaustivo por defecto — esa es la intención de diseño. **La
transcripción de esta sección se ha eliminado, no corregido, porque la afirmación
subyacente es actualmente una cuestión abierta, confirmada hoy por dos vías
independientes:** un `match` sobre un tipo suma de 5 variantes con la rama de
una variante omitida y sin comodín, comprobado tanto con `verum check` como con
`verum verify`, compiló/verificó sin errores ni diagnóstico alguno — ningún
error de rama faltante, en ninguno de los dos puntos de entrada. Hasta que eso
se resuelva, no dependas de la afirmación específica de esta página de que se
detecta la omisión de una rama.

### Cómo se decide la exhaustividad {#how-exhaustiveness-is-decided}

Cada rama se convierte en una fila de una matriz de cobertura; cada columna
corresponde a un componente del escrutando (*scrutinee*). El algoritmo formula
dos preguntas:

1. **¿Es alcanzable cada valor?** — para cada constructor del tipo del
   escrutando, comprueba que alguna fila lo cubra. Los constructores faltantes
   producen `E0601`.
2. **¿Es útil cada rama?** — una fila posterior solo es *útil* si coincide con
   algo con lo que ninguna de las filas anteriores coincide. Las filas
   redundantes producen `W0602 unreachable pattern`.

Cobertura para cada tipo de patrón:

| Tipo de patrón | Tratamiento |
|----------------|-------------|
| Comodín / identificador | Cubre todo (termina el análisis) |
| Literal | Cubre exactamente un valor |
| Variante / registro / tupla | Recursivo: descomposición de producto o suma |
| Rango | Aritmética de intervalos — se detectan huecos y solapamientos |
| *Or* | Unión de alternativas |
| *And* | Intersección conservadora (más restrictiva que cualquiera de los dos) |
| Guarda | **Conservador** — tratado como *puede fallar* |
| Activo (`Bool`) | Conservador, como una guarda |
| Activo (`Maybe<T>`) | Coincidencia de constructor, como `Some/None` |
| Activo (que devuelve variante) | Exhaustividad completa sobre las variantes devueltas |
| Prueba de tipo (`x is T`) | Cobertura sobre las variantes del tipo comprobado |
| Flujo (*Stream*) | Casos nulo / único / dos o más |

### Las guardas nunca demuestran exhaustividad (por defecto) {#guards-never-prove-exhaustiveness-by-default}

Debido a que una guarda puede evaluarse como falsa, un `match` cuyas ramas
tienen todas guarda **no** es exhaustivo:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` no está cubierto — ambas guardas son falsas para x == 0
}
```

Añade una rama sin guarda (`0 => zero()` o `_ => other()`) para cerrar el
`match`.

### Verificación de guardas con SMT {#guard-verification-with-smt}

Activa la verificación SMT de guardas booleanas o aritméticas con
`@verify(exhaustiveness)`:

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT demuestra que las tres guardas particionan Int
    }
}
```

El solucionador demuestra (o refuta) que la disyunción de guardas cubre el tipo
del escrutando. Los casos no demostrables se degradan a `W0603 match with all
guarded patterns (may fail)` en lugar de pasar en silencio.

### Patrones activos que devuelven variantes {#variant-returning-active-patterns}

Un patrón activo personalizado que devuelve un *tipo suma* permite al compilador
demostrar la exhaustividad aunque el `match` parezca definido por el usuario:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // exhaustividad demostrada — no necesita comodín
}
```

### Detección de solapamiento de rangos {#range-overlap-detection}

Los rangos solapados disparan `W0606`, y el compilador sugiere una partición:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Códigos de error y advertencia {#error-and-warning-codes}

| Código | Severidad | Significado |
|--------|-----------|-------------|
| E0601 | error       | coincidencia de patrones no exhaustiva |
| W0602 | advertencia | patrón inalcanzable |
| W0603 | advertencia | todas las ramas con guarda — la coincidencia puede fallar |
| E0604 | error       | patrón no válido para el tipo del escrutando |
| W0605 | advertencia | `is T` sobre un tipo concreto (redundante) |
| W0606 | advertencia | patrones de rango solapados |
| W0607 | advertencia | rango totalmente cubierto por ramas anteriores |

### Perillas de configuración {#configuration-knobs}

El comprobador de exhaustividad expone cuatro superficies de configuración; cada
campo documentado en cada una es respetado por el consumidor (sin defensas
inertes). El contrato de cara al usuario es «establece el campo, observa la
diferencia». El `ExhaustivenessConfig` principal y la variante de patrones
dependientes comparten la misma semántica de emisión — alternar
`warn_all_guarded` o `max_witnesses` produce efectos observables idénticos sin
importar a través de qué comprobador enrute el orquestador.

#### `ExhaustivenessConfig` (ruta principal) {#exhaustivenessconfig-main-path}

| Campo             | Valor por defecto | Qué controla                                       |
|-------------------|-------------------|-----------------------------------------------------|
| `max_witnesses`   | `3`               | Trunca la enumeración de casos no cubiertos después de que la comprobación estándar / consciente de refinamientos llene la lista. `0` significa «ilimitado»; cualquier valor positivo limita la enumeración para acotar el tamaño del diagnóstico en escrutandos con explosión de cardinalidad. |
| `check_redundancy`| `true`            | Activa o desactiva la pasada de redundancia sobre la matriz. |
| `warn_all_guarded`| `true`            | Cuando cada patrón de un `match` no vacío lleva una guarda, emite la advertencia W0603 `AllGuarded` en la lista `warnings` del resultado. |
| `use_refinement`  | `true`            | Enruta tipos refinados (`Int{x: x > 0}`, etc.) a través del análisis consciente de refinamientos que elimina casos imposibles. |
| `use_smt_guards`  | `false`           | Interruptor principal sobre la ruta de verificación de guardas respaldada por SMT. La ruta también requiere que `guard_verifier` sea `Some` (los invocadores inyectan desde `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| `solver_timeout_ms` | `100`             | Reenviado a `SmtGuardConfig.timeout_ms` cuando se ejecuta la verificación formal de guardas. |
| `guard_verifier`  | `None`            | `&dyn GuardVerifier` inyectado opcional. El rasgo reside en `verum_types`; las implementaciones de adaptador concretas residen en `verum_smt`. |

#### `CacheConfig` {#cacheconfig}

| Campo                     | Valor por defecto | Qué controla                               |
|---------------------------|-------------------|----------------------------------------------|
| `max_entries`             | `10_000`          | Disparador de expulsión de estilo LRU.       |
| `max_age`                 | `5 min`           | Expiración por entrada antes del recálculo.  |
| `enable_structural_cache` | `true`            | Interruptor principal. Cuando es `false`, `get` siempre falla en caché y `put` no hace nada — útil para fijar la corrección o depurar invariantes de caché. |
| `track_type_definitions`  | `true`            | Incluye el resumen (*hash*) de las definiciones de tipos en la clave de caché para que redefinir un tipo invalide las entradas dependientes. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Campo                     | Valor por defecto | Qué controla                                       |
|---------------------------|-------------------|-----------------------------------------------------|
| `max_witnesses`           | `3`               | Limita el número de casos no cubiertos enumerados.  |
| `check_redundancy`        | `true`            | Activa o desactiva la pasada de redundancia sobre la matriz. |
| `warn_all_guarded`        | `true`            | Emite el diagnóstico W0603 `AllGuarded` cuando cada patrón lleva una guarda. Expuesto mediante `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false`           | Expuesto mediante `use_smt_for_guards_enabled()`. Los orquestadores posteriores que envuelven el comprobador con un `SmtGuardVerifier` (de `verum_smt`) consultan esto para decidir si pasan los patrones con guarda por SMT antes de declarar exhaustivo el `match`. |
| `track_index_refinements` | `true`            | Fase 4 (calcula refinamientos de índice por patrón). |

#### `SmtGuardConfig` (interfaz de verum_types, implementación de verum_smt) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Campo                | Valor por defecto | Qué controla                                       |
|----------------------|-------------------|-----------------------------------------------------|
| `timeout_ms`         | `100`             | Tiempo límite por consulta reenviado al adaptador de solucionador activo. |
| `max_guards`         | `10`              | Omite el análisis SMT cuando la cantidad de guardas supera este límite — recurre al veredicto puramente sintáctico con `skipped: true`. |
| `extract_witnesses`  | `true`            | Indica si los contraejemplos SAT se exponen como entradas `SmtWitness`. |
| `detect_redundancy`  | `true`            | Indica si la pasada de redundancia se ejecuta junto con la cobertura. |

## Generación de testigos {#witness-generation}

Para cada `match` no exhaustivo, el compilador está diseñado para producir un
ejemplo *concreto* de un valor no cubierto — no solo «incompleto». Como se
indicó anteriormente, la comprobación de exhaustividad en sí no se disparó en
pruebas directas hoy, por lo que el ejemplo de formato de testigo de esta
sección se ha eliminado junto con el otro en lugar de dejarlo mostrando la
salida de una comprobación que actualmente no se ejecuta.

El IDE expone el testigo en tiempo real a través del LSP.

## Rendimiento {#performance}

El algoritmo de utilidad es típicamente O(n²) y se memoiza entre expresiones
`match` mediante una caché LRU. Presupuestos objetivo: menos de 10 ms para
coincidencias típicas, menos de 100 ms para las profundamente anidadas con
docenas de patrones *or*.

## Patrones irrefutables {#irrefutable-patterns}

En `let` y parámetros de función, el patrón debe coincidir con todo valor del
tipo (irrefutable). `Point { x, y }` es irrefutable (los registros solo tienen
una forma); `Shape.Circle { .. }` no lo es (es una variante entre varias).

## Véase también {#see-also}

- **[Funciones](/es/docs/language/functions)** — cómo interactúa la
  exhaustividad con `ensures` y la totalidad.
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — estrechar un
  enlace mediante su patrón de guarda.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — coincidencia de
  patrones indexada por longitud y forma.
- **[Recetario → patrones de refinamiento](/es/docs/cookbook/refinements)**.
