---
sidebar_position: 3
title: Verificación gradual
description: La escalera de trece estrategias desde aserciones en tiempo de ejecución hasta certificados de prueba con validación cruzada y comprobaciones de coherencia.
locale: "es"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/es/docs/foundations/gradual-verification"
---

# Verificación gradual {#gradual-verification}

La verificación en Verum es un **espectro**, no un modo. Un único programa
suele abarcar las trece estrategias — `runtime` en prototipos,
`formal` en la lógica de negocio, `certified` en la única página de código que
debe ser correcta o el cohete cae del cielo.

Esta página explica la escalera, su semántica, sus costos y cuándo
subir un peldaño.

## Inicio rápido {#quick-start}

Combina un tipo de refinamiento, una postcondición de función comprobada y un teorema descargado mediante SMT en un único módulo ejecutable:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Principio: intención, no backend {#principle-intent-not-backend}

`@verify(...)` toma una **estrategia**, no el nombre de un solucionador. El compilador
despacha a un único adaptador, al portafolio, a síntesis o a búsqueda pura de tácticas
mediante su enrutador de capacidades según la forma del objetivo. Cuando una versión
futura añade un mejor backend, sus anotaciones no cambian.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

El atributo `@verify(formal)` dice «use lo que funcione». El enrutador
examina la teoría de la obligación — aritmética lineal entera,
arreglos sin cuantificadores, vectores de bits — y elige un adaptador en consecuencia.

Consulte [verification/smt-routing](/es/docs/verification/smt-routing) para conocer
las reglas de despacho.

## Las trece estrategias {#the-thirteen-strategies}

La enumeración propia de la gramática (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Intención**: «compruébalo en tiempo de ejecución».

- `assert`, `requires`, `ensures` y los predicados de refinamiento se convierten en
  **pánicos en tiempo de ejecución**.
- Sin SMT. Sin prueba estática.
- Costo: de nanosegundos a microsegundos por llamada; la comprobación se elide
  cuando se usa `debug_assert` y la compilación es de lanzamiento (release).
- Uso: prototipos, código exploratorio, código caliente donde el invariante
  aún no se conoce por completo.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures comprobados en tiempo de ejecución
}
```

### `static` {#static}

**Intención**: «comprueba lo que el sistema de tipos pueda».

- Flujo de datos: estado mutable no utilizado, lecturas no inicializadas, coincidencias
  faltantes.
- CBGR: niveles de referencia (consulte
  [language/cbgr](/es/docs/language/cbgr)).
- Tipado de refinamiento donde el predicado es nativo de SMT y decidible.
- No se ejecuta ningún solucionador para obligaciones no triviales — estas se convierten en comprobaciones
  en tiempo de ejecución.
- Costo: solo en tiempo de compilación; opte por ella mediante `@verify(static)`,
  `[verify].default_strategy = "static"` o `verification = "static"` en un
  perfil de compilación.
- Uso: en todas partes donde basten las comprobaciones estáticas del compilador.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // no necesita comprobación de división por cero
}
```

### `formal` {#formal}

**Intención**: «demuestra cada obligación con el motor SMT».

- Todos los objetivos descargables por SMT se envían al solucionador.
- El solucionador se ejecuta con el tiempo límite configurado (`[verify].solver_timeout_ms`
  toma por defecto 10 000 ms en `verum.toml`; `verum verify --timeout`
  toma por defecto 120 s en la CLI).
- Los objetivos insatisfacibles se convierten en errores de compilación con un contraejemplo.
- Costo: 10 ms – 10 s por obligación.
- Uso: lógica de negocio, invariantes de dominio, funciones críticas en
  servicios normales.
- Este es **el peldaño inicial recomendado**. Captura la gran
  mayoría de beneficios de verificación sin lastrar los tiempos de compilación.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Intención**: «aquí está mi prueba con tácticas — vuelve a verificarla».

Históricamente un alias de `formal`; hoy una estrategia **distinta**:

- El usuario suministra un bloque de tácticas `proof { … }`; el núcleo confiable
  lo vuelve a verificar.
- Tiempo de usuario no acotado, resultado verificado mecánicamente; admite inducción
  y todo lo demás que SMT por sí solo no puede alcanzar (ν = ω + 1 — el primer
  peldaño que domina al SMT puro).
- Uso: teoremas (en oposición a contratos de código), cualquier cosa con una
  inducción o una descomposición por lemas.

### `fast` {#fast}

**Intención**: «demuestra todo lo que podamos rápidamente; degrada el resto a
tiempo de ejecución».

- SMT con un tiempo límite ajustado (`0.3×` el valor base `[verify].solver_timeout_ms`).
- Las obligaciones que agotan el tiempo se degradan silenciosamente a comprobaciones en tiempo de ejecución.
- El compilador registra tiempos de verificación y desgloses de costos (consulte
  `verum verify --profile --show-cost`).
- Costo: 3× más rápido que `formal` en compilación; costo adicional cero en tiempo de
  ejecución para obligaciones demostradas, pequeño costo para las degradadas.
- Uso: bucles de desarrollo iterativo, CI en ramas, código de baja criticidad
  donde el tiempo de compilación domina la fricción.

Compromiso: puede fusionar código que una estrategia más estricta habría
rechazado. Ejecute `@verify(formal)` en main antes de lanzar.

### `complexity_typed` {#complexitytyped}

**Intención**: «descarga las obligaciones en tiempo polinómico dentro de una
teoría de aritmética acotada».

- Verificación en aritmética acotada: la obligación se enruta a través del
  estrato `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0`
  elegido a nivel de pragma.
- Se sitúa estrictamente entre `fast` y `formal` en la escalera (ν = 3).
- Presupuesto de CI ≤ 30 s; UNKNOWN se degrada a una aceptación conservadora, como
  `fast`.
- Uso: código sensible a la complejidad donde la *propia cota de recursos* forma
  parte del contrato (garantías en tiempo polinómico, pruebas de
  factibilidad).

### `thorough` {#thorough}

**Intención**: «lánzale todo en paralelo».

- Compite en paralelo con los adaptadores de solucionadores disponibles y una estrategia de búsqueda de tácticas.
- El primer cierre exitoso gana.
- Las estrategias fallidas se reintentan con diferentes tácticas, conjuntos de lemas
  y heurísticas.
- Requiere la disciplina completa de especificación: cláusulas obligatorias `decreases`,
  `invariant`, `frame` (ν = ω · 2).
- Costo: 2× más lento que `formal` en tiempo de compilación; costo adicional cero en tiempo de
  ejecución.
- Uso: objetivos difíciles que `formal` no pudo cerrar; módulos con carga intensa de
  verificación; el pase de endurecimiento previo al lanzamiento.

### `reliable` {#reliable}

**Intención**: «dos solucionadores independientes deben coincidir».

Históricamente un alias de `thorough`; hoy una estrategia **distinta**:

- Ejecuta `thorough` y luego exige que **motores de verificación independientes**
  devuelvan UNSAT de mutuo acuerdo; cualquier desacuerdo se degrada a UNKNOWN
  (ν = ω · 2 + 1).
- Costo: ≈ 2× `thorough`.
- Uso: resultados cuya fiabilidad será citada — puertas de revisión,
  paranoia ante errores de solucionadores, validación cruzada antes de `certified`.

### `certified` {#certified}

**Intención**: exigir evidencia verificable de forma independiente para un enunciado exacto.

Un nombre de estrategia por sí solo no aporta esa evidencia. Inspeccione en el informe
la clase real de evidencia y el resultado del verificador. El acuerdo entre solucionadores, una
envoltura estructural de certificado o un registro de procedencia del código fuente no es un término de
prueba nativo. No existe un archivo general de certificados externos emitido por
`verum check --export-proofs`.

Los [perfiles de reproducción nativa](/es/docs/tooling/native-proof-replay) proporcionan una
ruta concreta de verificación para sus juicios admitidos. Sus perfiles exactos de código
fuente distinguen los teoremas lógicos dependientes de los contratos finitos de cuerpos de
función. Una reproducción exitosa exige que el enunciado y el certificado reales
superen ambos algoritmos nativos bajo el fundamento y los límites seleccionados.
Los enunciados no soportados y el agotamiento de recursos son fallos explícitos.

La [exportación de pruebas a proyectos externos](/es/docs/verification/proof-export) sigue
sin estar disponible hasta que el enunciado fuente tipado completo y la prueba puedan transportarse
a través de la traducción. Una etiqueta de verificación no establece certificación
regulatoria ni correspondencia entre el código fuente demostrado y el comportamiento ejecutable.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Intención**: «verifica no solo la afirmación (α) sino su coherencia con la
historia en tiempo de ejecución (ε)».

La familia de coherencia comprueba dos artefactos entre sí — el
certificado α estático y el lado ε (la afirmación de comportamiento en tiempo de ejecución
adjunta en `@enact(epsilon = ...)`):

- **`coherent_static`** — el lado α se verifica al estilo `certified`,
  el lado ε se descarga mediante la afirmación ε *simbólica*; sin monitor en tiempo de
  ejecución. Polinómico; presupuesto de CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — lado α `certified`, lado ε comprobado en
  tiempo de ejecución mediante la capa de monitor ε en tiempo de ejecución
  (tenga en cuenta que `verum audit --coherent` informa actualmente un estado
  pendiente mientras se completa la verificación completa de la regla de
  coherencia en el núcleo). Acotado por traza; presupuesto de CI ≤ 5 min
  (ν = ω·2 + 4).
- **`coherent`** — la forma estricta: **tanto** la articulación α como
  la coordenada ε se descargan en tiempo de compilación y el núcleo
  vuelve a verificar ambos certificados. Exponencial simple; presupuesto de CI ≤ 30 min
  (ν = ω·2 + 5).

Respaldado por la maquinaria de coherencia `verum_kernel::eps_mu` (consulte
[Dual áctico](../verification/actic-dual.md) y
[verificación gradual en la sección de verificación](../verification/gradual-verification.md)).
Uso: corpus de pruebas y núcleos donde una afirmación demostrada estáticamente debe
coincidir demostrablemente con la semántica ejecutable, no meramente coexistir con
ella.

### `synthesize` {#synthesize}

**Intención**: «no compruebes mi implementación; genera una a partir de la
especificación».

- Trata la especificación como un problema de síntesis.
- Produce un cuerpo de función que satisface de forma demostrable los `requires` / `ensures` /
  firma de tipo dados.
- Útil para código algebraico sencillo, tablas de búsqueda, máquinas de estado
  demasiado tediosas para escribir a mano.
- Costo: acotado por profundidad de búsqueda — 5× `formal` para casos prácticos.
- Uso: generación de código repetitivo, problemas de «sé lo que quiero, no cómo
  obtenerlo».

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // cuerpo sintetizado por el compilador
}
```

El motor de síntesis es acotado; objetivos de síntesis complejos (con
existenciales o recursión) actualmente fallan. Prefiera escribir el código
y usar `formal` salvo que la función sea genuinamente mecánica.

## Valor por defecto sin una anotación `@verify` {#default-without-a-verify-annotation}

Las funciones sin anotar siguen el perfil de proyecto activo y los valores
predeterminados del manifiesto: los perfiles `application` y `systems` usan por
defecto **`runtime`** tanto en `dev` como en `release`, mientras que el perfil
`research` usa por defecto **`formal`** (`dev` / `test`) y **`certified`**
(`release`). Por separado, `[verify].default_strategy` en `verum.toml` toma por
defecto **`"formal"`** (con `solver_timeout_ms = 10000`).

Para configurar explícitamente los valores predeterminados de verificación en todo el proyecto:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Una mezcla realista {#a-realistic-mixture}

```verum
// Ruta caliente, demostrada agresivamente
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Lógica de dominio; SMT a plena potencia
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Código ordinario — sigue el valor predeterminado del perfil activo
public fn format_duration(d: Duration) -> Text { ... }

// Código de prototipo; refinar más tarde
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Cada anotación es explícita. En el momento de la revisión puede explorar las
etiquetas de estrategia y preguntar «¿por qué esto sigue en `runtime`?» o «¿esto
merece `certified`?».

## Subir por la escalera {#moving-up-the-ladder}

La promoción es **mecánica**:

1. Comience en `runtime`. Escriba aserciones. Pruebe.
2. Inspeccione `verum verify --profile --show-cost` (o
   `verum verify --ladder`) — informa los tiempos por función, desgloses de
   costos y veredictos por estrategia.
3. Anote los invariantes críticos con tipos de refinamiento o cláusulas `ensures`.
4. Ascienda a `@verify(formal)`; el compilador emite obligaciones SMT.
5. Para el fragmento crítico, escale a `@verify(thorough)` o
   `@verify(certified)`.

En cada paso **el código no cambia** — solo cambia la garantía.

## Resumen de costos {#costs-summary}

| Estrategia         | Tiempo de compilación frente a línea base | Costo en tiempo de ejecución |
|--------------------|-------------------------------------------|------------------------------|
| `runtime`          | igual                                     | comprobación de pánico por llamada |
| `static`           | igual (línea base)                        | cero                         |
| `fast`             | +5-15% por función                        | algunas comprobaciones de pánico |
| `complexity_typed` | acotado (≤ 30 s presupuesto de CI)        | cero (UNKNOWN se degrada como `fast`) |
| `formal`           | +20-50% por función                       | cero                         |
| `proof`            | tiempo de táctica del autor; reverificación del núcleo rápida | cero |
| `thorough`         | +50-150% por función                      | cero                         |
| `reliable`         | ≈2× `thorough` (dos solucionadores)       | cero                         |
| `certified`        | +200-500% por función                     | cero                         |
| `coherent_static`  | polinómico (≤ 60 s presupuesto de CI)     | cero                         |
| `coherent_runtime` | ≤ 5 min presupuesto de CI                 | monitor ε en rutas trazadas  |
| `coherent`         | peor caso exponencial simple              | cero                         |
| `synthesize`       | +500%+ por función                        | cero                         |

Relativo a una línea base totalmente sin verificar. Los números reales dependen de la complejidad
del objetivo; espere cerca de 10× para proyectos bien ajustados y 100× en
los raros casos patológicos.

## Lo que gradual *no* significa {#what-gradual-does-not-mean}

La verificación gradual no es «pague más para obtener más». La descarga SMT es
**gratuita en tiempo de ejecución** — las obligaciones demostradas se borran por completo.

Lo que paga es tiempo de compilación y el costo cognitivo de escribir
el invariante. El *producto* — el binario — suele ser **más pequeño** cuando
se demuestra más, porque desaparecen comprobaciones redundantes en tiempo de ejecución.

Gradual tampoco es una **continuidad** de confianza: una función `runtime`
no recibe confianza parcial de un llamador `formal`. La propia anotación
`formal` del llamador significa «demuestra tus obligaciones»; si algunas provienen de
un llamado `runtime`, el solucionador las verá como axiomas — lo cual queda
claramente marcado en la salida de prueba y en cualquier certificado
`.vproof` elaborado (reverificado mediante `verum check-proof`).

## Interacción con estrategias `@verify` a través de fronteras de llamada {#interaction-with-verify-strategies-across-call-boundaries}

Cuando una función `@verify(formal)` llama a una `@verify(runtime)`:

- El `ensures` del llamado se convierte en una **suposición en tiempo de compilación** en el
  contexto del llamador.
- El `requires` del llamado aún debe descargarse en el sitio de llamada
  (mediante la estrategia del llamador).

Este es el único lugar donde las estrategias no son estrictamente aditivas — pero
es el valor por defecto correcto. Permite que funcione la arquitectura de «núcleo formal,
envoltura en tiempo de ejecución»: las funciones de envoltura usan `runtime`, no demuestran nada,
pero sus firmas alimentan las pruebas del núcleo.

## Herramientas {#tooling}

- **`verum check`** — comprueba tipos y ejecuta comprobaciones estáticas bajo la
  configuración activa.
- **`verum check -Z verify.default_strategy=formal`** (o
  **`verum build --verify formal`**) — anula temporalmente la estrategia de
  verificación predeterminada desde la CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — informa los
  tiempos de verificación por función, los desgloses de costos y los
  veredictos de la escalera de 13 estrategias (pase `--export <PATH>` para
  guardar en JSON).
- **[Reproducción nativa de pruebas](/es/docs/tooling/native-proof-replay)** — comprueba un
  juicio nativo exacto o una declaración fuente soportada bajo un perfil
  explícito.

Consulte [tooling/cli](/es/docs/tooling/cli) para la superficie completa de comandos.

## Véase también {#see-also}

- **[Principios de ingeniería](/es/docs/foundations/principles)** — principio 4.
- **[verification/gradual-verification](/es/docs/verification/gradual-verification)** —
  la mecánica de cómo se componen las estrategias.
- **[verification/smt-routing](/es/docs/verification/smt-routing)** —
  cómo elige backends el enrutador.
- **[verification/proofs](/es/docs/verification/proofs)** — un ejemplo
  práctico que promueve una función por la escalera.
- **[language/proof-dsl](/es/docs/language/proof-dsl)** — pruebas a nivel de
  teorema que respaldan las estrategias `formal` / `certified`.
