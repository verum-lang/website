---
sidebar_position: 1
title: Verificación gradual
description: "Documentación de Verum: Verificación gradual."
locale: "es"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/es/docs/verification/gradual-verification"
---

# Verificación gradual {#gradual-verification}

> Un único programa abarca todo el espectro de verificación: comprobaciones en
> tiempo de ejecución para prototipos, análisis estático para código ordinario,
> pruebas formales para invariantes críticos y pruebas certificadas con
> validación cruzada para el núcleo.

La verificación en Verum es **semántica, no dependiente del backend**. Tú eliges
cuánto quieres demostrar (la *intención*); el compilador elige la técnica (la
*implementación*). Esto permite que el solucionador interno mejore sin cambiar
el código de usuario y que un mismo proyecto mezcle estrategias archivo por
archivo.

## Inicio rápido {#quick-start}

Combina `@verify(static)` para auxiliares ordinarios con `@verify(formal)` allí
donde una función deba demostrar una poscondición (`ensures result >= 0`) mediante SMT:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Elección de una estrategia inicial {#choosing-a-starting-strategy}

La mayoría de los proyectos suben cuatro peldaños de la escalera a medida que el código madura:

| Etapa | Atributo | Qué obtienes | Uso típico |
|---|---|---|---|
| 1. Prototipo | `@verify(runtime)` | Comprobaciones dinámicas de aserciones, cero sobrecarga de compilación SMT | Scripts exploratorios y ramas de prueba |
| 2. Código cotidiano | `@verify(static)` | Comprobación de tipos, análisis CBGR y comprobaciones estructurales rápidas | Predeterminado para lógica de aplicación |
| 3. Invariantes centrales | `@verify(formal)` | Prueba SMT enrutada por capacidades de `requires`/`ensures` y refinamientos | Invariantes de dominio, analizadores, máquinas de estados |
| 4. Garantía crítica | `@verify(thorough)` / `reliable` / `certified` | Carrera de portafolio de solucionadores, acuerdo entre solucionadores y certificados reverificados por el núcleo | Primitivas criptográficas, asignadores, núcleos de seguridad |

## Arquitectura en dos capas {#two-layer-architecture}

La intención de verificación en Verum atraviesa **dos capas distintas**.
Comprender ambas marca la diferencia entre escribir anotaciones que da la
casualidad de que compilan y escribir anotaciones que dirigen la obligación
adonde quieres que vaya.

### Capa 1 — gradiente en tiempo de compilación (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Este es el selector grueso de tres vías `Runtime | Static | Proof` que dirige
las decisiones del *pipeline*: si se invoca la capa SMT, si se emiten
comprobaciones de aserciones en tiempo de ejecución y si se produce un
certificado de prueba. Definido en `verum_verification::level`.

### Capa 2 — estrategia operacional (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Este es el enumerado de trece estrategias por obligación
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
que dirige las decisiones del *solucionador y de la verificación*: qué backend
usar, qué tan agresivo es el tiempo límite, si se compite con un portafolio, si
se exige validación cruzada, si se impone coherencia operacional o si se trata
el objetivo como síntesis. Definida en
`verum_smt::verify_strategy`; los auxiliares del selector conscientes de la
estrategia residen en
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Cada atributo `@verify(strategy)` que escribes se proyecta sobre *ambas* capas:
el gradiente grueso controla el pipeline y la estrategia fina controla el
solucionador.

## Las trece estrategias {#the-thirteen-strategies}

La producción gramatical `verify_strategy` (véase la
[Referencia de gramática — Funciones](../reference/grammar-ebnf.md#2-5-functions))
admite trece palabras clave canónicas que abarcan las nueve estrategias base,
tres estrategias de *coherencia* y una estrategia *con tipado de complejidad*.
Cada una tiene un comportamiento operacional **distinto** (sin colapso por alias
de `proof` en `formal` ni de `reliable` en `thorough`):

| Estrategia          | Ordinal ν      | Gradiente | Qué hace | Cuándo usarla |
|---------------------|:--------------:|-----------|----------|---------------|
| `runtime`           | 0              | Runtime   | solo comprobación de aserción en tiempo de ejecución; sin SMT | prototipado, compilaciones de desarrollo |
| `static`            | 1              | Static    | verificación estática a nivel de tipos; sin llamadas al solucionador en la ruta rápida | la ruta rápida predeterminada |
| `fast`              | 2              | Proof     | enrutador de capacidades con tiempo límite 0.3×; los desconocidos no bloquean | desarrollo iterativo |
| `complexity_typed`  | 3              | Proof     | verificación en aritmética acotada (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); tiempo polinómico; presupuesto CI ≤ 30 s | protocolos criptográficos, tiempo real, embebido |
| `formal`            | ω              | Proof     | verificación SMT completa, el enrutador de capacidades elige el backend | predeterminado recomendado para producción |
| `proof`             | ω + 1          | Proof     | bloque de tácticas proporcionado por el usuario; el núcleo vuelve a verificar. Domina a SMT y admite inducción. | teoremas, lemas fundacionales |
| `thorough`          | ω · 2          | Proof     | carrera de portafolio con tiempo límite 2× — gana el primer éxito; `decreases` / `invariant` / `frame` obligatorios | obligaciones difíciles |
| `reliable`          | ω · 2 + 1      | Proof     | `thorough` + dos adaptadores de solucionador deben devolver ambos UNSAT; cualquier desacuerdo → UNKNOWN | código crítico, auditorías de seguridad |
| `certified`         | ω · 2 + 2      | Proof     | `reliable` + validación cruzada y comprobaciones de formación del núcleo (los certificados nativos usan `.vproof` / `verum-native/1`) | código crítico para la seguridad, auditorías con validación cruzada |
| `coherent_static`   | ω · 2 + 3      | Proof     | certificado α + afirmación ε simbólica; polinómica en `\|P\|·\|φ\|`; CI ≤ 60 s | coherencia débil; alternativa de producción |
| `coherent_runtime`  | ω · 2 + 4      | Proof     | certificado α + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min | coherencia híbrida; monitorización en tiempo de ejecución |
| `coherent`          | ω · 2 + 5      | Proof     | comprobación bidireccional α/ε vía puente 108.T; exponencial simple; CI ≤ 30 min | código de seguridad crítica que requiere coherencia operacional completa |
| `synthesize`        | ≤ ω · 3 + 1    | Proof     | trata el objetivo como problema de síntesis; el enrutador de capacidades despacha a un adaptador capaz de síntesis (basado en SyGuS) | síntesis de programas, relleno de huecos, generación de invariantes |

**Monotonicidad estricta.** Los ordinales ν están fijados para hacer que la
escalera sea estrictamente monótona:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Triplete de coherencia.** La familia `coherent_*` materializa el Teorema
18.T1 (coherencia operacional): para un programa `P` con propiedad `φ`, la
estrategia estricta `coherent` verifica TANTO el certificado α estático COMO el
monitor ε en tiempo de ejecución para el dual `T_108(φ)` y rechaza el veredicto
si y solo si cualquiera de los dos lados falla o discrepan. Las variantes
polinómica y acotada por traza ofrecen alternativas prácticas. Véase
[Coherencia operacional](./coherence.md) para los tipos portadores de la
biblioteca estándar y su semántica.

**Estrategia `complexity_typed`.** Enruta el objetivo a través del estrato de
aritmética acotada (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0 según
`core.math.frameworks.bounded_arithmetic`). La verificación es en *tiempo
polinómico* según la clase de complejidad del sistema, y el resultado weak-AFN-T
(Teorema 137.T) garantiza que ningún L_Abs puede realizarse dentro del estrato
débil: la verificación en aritmética acotada es estrictamente más débil que la
verificación en aritmética completa, pero con un presupuesto de rendimiento
tratable.

El invariante ν de Diakrisis vive al nivel de los ordinales numerables; el enum
`verum_smt::verify_strategy::NuOrdinal` de Verum codifica los trece estratos
con exactitud para que una comprobación de CI pueda afirmar rangos distintos por
estrategia. Véase la
[página de coordenadas MSFS](msfs-coord.md#2-the-ordinal-type) para la
codificación completa en forma normal de Cantor usada para las coordenadas a
nivel de teorema.

**Ortogonalidad de `synthesize`.** `synthesize` es *modalmente ortogonal* a la
escalera lineal: devuelve un par `(GoalShape, WitnessShape)` en lugar de un
veredicto Bool, por lo que su ν es una **cota superior**, no un valor fijo. Una
síntesis exitosa colapsa al ν de la estrategia del testigo (según MSFS Thm 4.4).

`proof` es lo que `verum verify` selecciona cuando no se pasa `--mode`;
`@verify` sin argumento toma `formal` por defecto (descarga SMT completa).

### Dónde reside el despacho {#where-the-dispatch-lives}

Cuando el compilador ve `@verify(thorough)` en una función, la cadena es:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (invocado por `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   cuando se suministran `ast_assertions` estructuradas; las fases de
   verificación de producción del compilador aún no construyen
   `SmtBackendSwitcher` directamente) cambia temporalmente a
   `BackendChoice::Portfolio`, ejecuta en paralelo todos los backends capaces,
   acepta el primer éxito y restaura el backend del llamador.

`certified` combina adicionalmente la ejecución en portafolio con
`verum_smt::portfolio_executor::solve_cross_validate`, que ejecuta dos
técnicas de verificación ortogonales y lanza un error duro si discrepan,
detectando errores de solucionador o discrepancias de codificación en lugar de
integrarlos en un teorema aceptado.

### Mapeo a nivel de proyecto {#project-level-mapping}

Para la configuración correspondiente a nivel de proyecto y las anulaciones por
módulo, véase el esquema `[verify]` / `[verify.modules."..."]` más abajo.

## Solicitud de una estrategia {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Las invocaciones de CLI correspondientes (incluidos los modos de controlador CLI
`compare`, `cubical` y `dependent`):

```bash
verum verify --mode runtime      # solo aserciones en tiempo de ejecución
verum verify --mode proof        # SMT completo (predeterminado)
verum verify --mode thorough     # carrera de portafolio + terminación/invariantes obligatorios
verum verify --mode certified    # certificados con validación cruzada y reverificación del núcleo
verum verify --mode compare      # tiempo de ejecución + prueba en paralelo
verum verify --mode cubical      # prueba enfocada en tácticas cúbicas
verum verify --mode dependent    # prueba enfocada en tipos dependientes
```

A nivel de proyecto, establece valores predeterminados en la sección `[verify]` de `verum.toml`
(nota: las anulaciones por módulo `[verify.modules."..."]` son analizadas por el esquema del manifiesto como claves con visión de futuro y aún no están conectadas al despacho de verificación):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # escribir .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Se aplican multiplicadores de tiempo límite específicos por estrategia:
`fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.

## Qué hace realmente cada estrategia {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Los refinamientos se convierten en llamadas `assert`. Las cláusulas `ensures`
se convierten en comprobaciones posteriores al retorno. Un fallo provoca un
pánico en la tarea actual. Útil para iteración rápida.

### `static` {#static}

- **Flujo de datos**: estrecha los tipos mediante el flujo de control.
  `if x > 0 { ... }` fortalece `x` dentro de la rama.
- **CBGR (referencias generacionales basadas en capacidades)**: elisión de
  comprobaciones de generación, análisis de escape y promoción de nivel de
  referencia (documentado en
  **[aspectos internos de CBGR](/es/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Tipado de refinamientos**: predicados comprobados mediante reglas de
  subtipado; sin llamadas al solucionador en la ruta rápida.

### `formal` {#formal}

Cuando un refinamiento o contrato no puede descargarse sintácticamente, el
compilador lo traduce a SMT-LIB y lo despacha a través del **enrutador de
capacidades** (véase **[Enrutamiento SMT](/es/docs/verification/smt-routing)**).
El enrutador elige un adaptador según la mezcla de teorías de la obligación.

Los resultados se almacenan en caché con clave en la huella digital de SMT-LIB:
una prueba sigue siendo válida hasta que cambie la función o sus dependencias.
El tiempo de compilación escala linealmente con el número de *nuevas*
obligaciones.

### `proof` {#proof}

Usa un bloque explícito de tácticas `proof { … }` / `proof by …`
proporcionado por el usuario y comprobado por el núcleo de pruebas, que admite
inducción y pasos estructurados más allá de la descarga SMT puramente
automatizada.

### `fast` {#fast}

Como `formal`, pero el tiempo límite del solucionador se reduce al 30 % de la
base, y se omiten las estrategias no triviales (portafolio, extracción de
pruebas). Los objetivos que necesitan más de unos pocos cientos de milisegundos
se devuelven como «unknown» en lugar de bloquear la compilación.

### `thorough` {#thorough}

Compite en paralelo con las estrategias disponibles —SMT directo, SMT con
pistas de cuantificadores, búsqueda de pruebas, cierre de congruencia— y acepta
el primer éxito, imponiendo especificaciones obligatorias `decreases`,
`invariant` y `frame`. El tiempo límite es 2× la base.

### `reliable` {#reliable}

Ejecuta `thorough` y exige que adaptadores independientes de solucionador
coincidan en `unsat`. Cualquier desacuerdo entre backends pasa a `unknown` en
lugar de aceptar silenciosamente uno de los lados.

### `certified` {#certified}

Ejecuta `reliable` con validación cruzada mediante una técnica de verificación
ortogonal (`solve_cross_validate`) y comprobaciones de formación del núcleo. Un
desacuerdo entre ambos pipelines es un error duro de compilación. Los términos
de prueba nativos cerrados se comprueban mediante `verum check-proof`
(`.vproof`) y el verificador portable `verum-native/1`. Ten en cuenta que
`verum export` admite `typed-ir` y `owl2-fs` y rechaza los formatos de
asistentes de pruebas externos (Lean, Coq, Agda, Dedukti, Metamath) con código
de salida `106` antes de escribir salida — véase
[Exportación de pruebas](./proof-export.md).

### `synthesize` {#synthesize}

Trata el objetivo como un *problema de síntesis*: dada una especificación,
genera un término (cuerpo de función, testigo, táctica) que la satisfaga.
Útil para rellenar obligaciones de prueba o generar esqueletos de código frente a
un contrato.

## Obligaciones de prueba {#proof-obligations}

Cuando el compilador no puede descargar una obligación sintácticamente,
produce una obligación con este aspecto:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

La obligación se despacha a través del enrutador de capacidades y se entrega a
un único adaptador, al ejecutor de portafolio o al evaluador de tácticas según
la estrategia seleccionada.

## Telemetría y estadísticas {#telemetry-and-stats}

La telemetría es de exclusión voluntaria (*opt-out*) mediante
`[verify] enable_telemetry`. Tras una compilación que haya tocado cualquier
verificación:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # legible por máquina
$ verum smt-stats --reset       # limpiar tras imprimir
```

Las estadísticas persisten en `.verum/state/smt-stats.json` cuando
`[verify] persist_stats = true` (el valor predeterminado).

## Axiomas de marco — hacer visibles las fronteras de confianza {#framework-axioms-making-trusted-boundaries-visible}

No todo teorema puede —ni debe— volver a demostrarse desde primeros principios.
Algunos resultados provienen del resto de las matemáticas: la *Higher Topos
Theory* de Lurie, la *Differential Cohesion* de Schreiber, el teorema de
reconstrucción de Connes, la clasificación de Petz de las métricas cuánticas
monótonas, las formas normales de catástrofes de Arnold–Mather, la coherencia de
tricategorías de Baez–Dolan, etcétera. Verum te permite *postular* estos
resultados como axiomas manteniendo la frontera absolutamente explícita.

### Declaración de un axioma de marco {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` es un atributo tipado. El
identificador es un nombre de marco corto legible por máquina (por convención
coincidente con un archivo bajo `core/math/frameworks/<name>.vr`); la cita es
una referencia legible por humanos en formato libre al resultado específico que
se postula.

### Enumeración de la frontera de confianza {#enumerating-the-trusted-boundary}

Antes de aceptar un corpus de pruebas, todo revisor externo quiere ver el
conjunto exacto de resultados confiables sobre los que descansa. Verum emite
ese conjunto bajo demanda:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Los atributos `@framework(...)` mal formados (forma de argumentos incorrecta)
hacen que el comando termine con código distinto de cero, de modo que CI exige
«cero axiomas ocultos».

### Etiquetas de teoremas estratificados {#stratified-theorem-tags}

Para los corpus que distinguen teoremas rigurosos, condicionales a un marco y
estratificados (la formalización *Unitary Holonomic Monism* es la canónica), la
convención es marcar el motivo de cada axioma en la línea `@framework` y usar
la salida de `verum audit --framework-axioms` como pista de auditoría canónica:
la base de confianza de cada teorema está a un simple `grep` de archivo.

## El núcleo confiable — `verum_kernel` {#the-trusted-kernel-verumkernel}

Toda la maquinaria de pruebas anterior (elaboración en `verum_types`, tácticas
en `verum_verification`, despacho SMT en `verum_smt`, NbE cúbico y registro de
axiomas de marco) produce términos de prueba en un **cálculo tipado explícito**.
Un crate separado —`verum_kernel`, sujeto a un presupuesto de auditoría de un
solo revisor y una sola sesión— es el **único verificador confiable**. Si el
núcleo acepta un término, el teorema se considera demostrado; si rechaza uno,
ninguna pasada aguas abajo puede rescatarlo.

El núcleo expone tres puntos de entrada:

| Punto de entrada    | Rol |
|---------------------|-----|
| `infer`             | Dado un `CoreTerm` y un registro de axiomas, devuelve el tipo inferido del término o un `KernelError` tipado. |
| `verify_full`       | Dado un `CoreTerm` y un tipo *esperado*, confirma que `infer` concuerda con el tipo esperado. |
| `replay_smt_cert`   | Valida una envolvente `SmtCertificate` (versión de esquema, backend conocido, traza no vacía, etiqueta de regla, hash de obligación) y luego devuelve `Err(KernelError.UnsupportedSmtCertificate)` porque las trazas opacas del solucionador no se reconstruyen independientemente ni se confían en el núcleo. (`replay_smt_cert_with_obligation` verifica adicionalmente el hash de obligación esperado antes de llamar a `replay_smt_cert`.) |

Cada uno recibe el contexto de tipado y el registro de axiomas como entradas de
solo lectura.

De esta frontera se desprenden directamente dos propiedades:

1. **Los certificados SMT no son confiados por el núcleo.** Como
   `replay_smt_cert` rechaza incondicionalmente las trazas opacas del
   solucionador con `Err(KernelError.UnsupportedSmtCertificate)` tras las
   comprobaciones de envolvente, un resultado SMT no puede convertirse
   silenciosamente en un término de prueba comprobado por el núcleo. Las
   obligaciones descargadas únicamente por SMT (`fast`, `formal`, `thorough`,
   `reliable` y las comprobaciones `certified` respaldadas por SMT) mantienen
   la confianza en el solucionador SMT y en el pipeline de traducción; la
   admisión independiente en el núcleo requiere un término de prueba nativo
   cerrado (`.vproof` / `verum-native/1`) comprobado mediante `infer` y
   `verify_full`.

2. **Las tácticas quedan fuera de la TCB.** Toda táctica que construye un
   `CoreTerm` envía ese término al núcleo para su comprobación de tipos. Una
   táctica defectuosa puede negarse a construir o construir un término mal
   tipado, pero nunca puede persuadir a `verum_kernel` para que acepte una
   derivación mal tipada.

Para la verificación de términos de prueba nativos, la base de cómputo
confiable (*trusted computing base*) explícita es, por lo tanto:

- el compilador anfitrión y sus dependencias enlazadas (inevitable),
- el bucle `verum_kernel::{check, infer, verify_full}` y sus subrutinas
  (`substitute`, `structural_eq`, reglas de universos), y
- los axiomas registrados mediante `AxiomRegistry::register` (cada uno lleva su
  atribución `FrameworkId`).

Para las obligaciones descargadas mediante SMT en lugar de un `CoreTerm`
nativo, el backend del solucionador SMT y la pasada de traducción
`verum_smt::translate` forman parte de la frontera de confianza para esas
obligaciones. Véase
[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel) para
el detalle completo de la frontera de confianza.

## Subir por la escalera {#moving-up-the-ladder}

No hay un día de corte único: las funciones ascienden de manera independiente:

1. Escribe en `@verify(runtime)`.
2. Anota invariantes; el compilador informa qué demostró en `@verify(static)`.
3. Rellena `ensures` / tipos de refinamiento para los invariantes que te
   importen y añade `@verify(formal)`.
4. Para invariantes difíciles de demostrar, escala a `@verify(thorough)` o
   `@verify(reliable)`.
5. Para el 0.01 % crítico, usa `@verify(certified)` para comprobación con
   validación cruzada, vuelve a comprobar los términos de prueba nativos
   cerrados con `verum check-proof` y audita las suposiciones con `verum audit`.

## La superficie de biblioteca estándar `core.verify` {#the-core-verify-stdlib-surface}

El código de biblioteca que necesita razonar sobre su propia postura de
verificación usa el espejo orientado al usuario de los tipos de política internos
expuestos bajo `core.verify`:

| Módulo                      | Superficie                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Estrategias `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` despacho de políticas |
| `core.verify.certificate`   | `CertificateSummary` (vista de solo lectura de los campos de envolvente `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Protocolo `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` y `verify_alpha_epsilon_correspondence` (véase [Coherencia operacional](./coherence.md)) |

Los módulos de verificación metateórica bajo `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) se montan por ruta cualificada en
lugar de reexportarse en el paraguas `core.verify.*`.

Los llamadores que desean la misma semántica de «demostrar o recurrir a
respaldo» que aplica el compilador pasan por `evaluate_attempt(level, attempt)
-> outcome`. La tabla de resultados:

| Nivel   | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`   | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Todas las demás estrategias, incluidas `Fast` y los modos coherentes | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

La API fuente y el compilador usan esta política para todas las estrategias.
`allows_runtime_fallback` solo es verdadero para `Runtime` y `Static`; el rango
ordinal por sí solo no determina el respaldo. `Failed(r)` conserva su motivo,
mientras que `Unattempted` produce un diagnóstico de intento ausente. Llamar a
`evaluate_attempt` mapea un resultado suministrado a un desenlace; no ejecuta el
solucionador ni establece una prueba.

La construcción de certificados reales permanece del lado del núcleo;
`CertificateSummary` es una vista de solo inspección, por lo que el código de
usuario no puede falsificar bytes de traza. La envolvente lleva un campo
`schema_version` y una lista libre de clave-valor `metadata` para contexto de
diagnóstico; `validate_schema` rechaza cualquier certificado cuya versión supere
el `CERTIFICATE_SCHEMA_VERSION` actual del núcleo.

## Véase también {#see-also}

- **[Reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — hacer disponibles al solucionador los predicados reflejados.
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — cómo elige el
  enrutador de capacidades entre los backends SMT disponibles.
- **[Contratos](/es/docs/verification/contracts)** — `requires`, `ensures`,
  `invariant`.
- **[Pruebas](/es/docs/verification/proofs)** — el DSL de tácticas.
- **[Cúbica y HoTT](/es/docs/verification/cubical-hott)** — razonamiento
  ecuacional de orden superior.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml#verify-formal-verification)**
  — esquema `[verify]` completo.
- **[Arquitectura → pipeline de verificación](/es/docs/architecture/verification-pipeline)**
  — los aspectos internos del lado del solucionador.
- **[Arquitectura → núcleo confiable](/es/docs/architecture/verification-pipeline#trusted-kernel)**
  — las rutas de verificación nombrada y portátil, sus fronteras de confianza y
  los límites de cobertura actuales.
