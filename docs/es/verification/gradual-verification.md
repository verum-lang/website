---
sidebar_position: 1
title: Verificación gradual
description: "Documentación de Verum: Verificación gradual."
locale: "es"
canonicalId: "verification/gradual-verification"
canonicalSha256: "6c7e49a969d9565e"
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

Esta es la estrategia de siete vías por obligación
`Runtime | Static | Formal | Fast | Thorough | Certified | Synthesize`
que dirige las decisiones del *solucionador*: qué backend usar, qué tan
agresivo es el tiempo límite, si se compite con un portafolio, si se exige
validación cruzada o si se trata el objetivo como síntesis. Definida en
`verum_smt::verify_strategy`; el despacho reside en
`BackendSwitcher::solve_with_strategy`.

Cada atributo `@verify(strategy)` que escribes se proyecta sobre *ambas* capas:
el gradiente grueso controla el pipeline y la estrategia fina controla el
solucionador.

## Las trece estrategias {#the-thirteen-strategies}

La producción gramatical `verify_strategy` (véase la
[Referencia de gramática — Funciones](../reference/grammar-ebnf.md#2-5-functions))
admite hoy exactamente estas **trece** palabras clave. Cada una tiene un
comportamiento operacional **distinto** (sin alias: `proof` y `reliable` ya no
se colapsan en `formal` y `thorough` según la superficie de verificación). La
línea base incluía nueve; una revisión posterior añadió tres estrategias de
*coherencia* y otra revisión posterior añadió una estrategia *con tipado de
complejidad*:

| Estrategia          | Ordinal ν      | Gradiente | Qué hace | Cuándo usarla |
|---------------------|:--------------:|-----------|----------|---------------|
| `runtime`           | 0              | Runtime   | solo comprobación de aserción en tiempo de ejecución; sin SMT | prototipado, compilaciones de desarrollo |
| `static`            | 1              | Static    | verificación estática a nivel de tipos; sin llamadas al solucionador en la ruta rápida | la ruta rápida predeterminada |
| `fast`              | 2              | Proof     | enrutador de capacidades con tiempo límite 0.3×; los desconocidos no bloquean | desarrollo iterativo |
| `complexity_typed`  | < ω (n)        | Proof     | verificación en aritmética acotada (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); tiempo polinómico; presupuesto CI ≤ 30 s | protocolos criptográficos, tiempo real, embebido |
| `formal`            | ω              | Proof     | verificación SMT completa, el enrutador de capacidades elige el backend | predeterminado recomendado para producción |
| `proof`             | ω + 1          | Proof     | bloque de tácticas proporcionado por el usuario; el núcleo vuelve a verificar. Domina a SMT y admite inducción. | teoremas, lemas fundacionales |
| `thorough`          | ω · 2          | Proof     | carrera de portafolio con tiempo límite 2× — gana el primer éxito; `decreases` / `invariant` / `frame` obligatorios | obligaciones difíciles |
| `reliable`          | ω · 2 + 1      | Proof     | `thorough` + dos adaptadores de solucionador deben devolver ambos UNSAT; cualquier desacuerdo → UNKNOWN | código crítico, auditorías de seguridad |
| `certified`         | ω · 2 + 2      | Proof     | `reliable` + materialización de certificado, reverificación del núcleo, exportación multiformato | crítico para la seguridad, auditoría externa, exportación `.verum-cert` |
| `coherent_static`   | ω · 2 + 3      | Proof     | certificado α + afirmación ε simbólica; polinómica en `\|P\|·\|φ\|`; CI ≤ 60 s | coherencia débil; alternativa de producción |
| `coherent_runtime`  | ω · 2 + 4      | Hybrid    | certificado α + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min | coherencia híbrida; monitorización en tiempo de ejecución |
| `coherent`          | ω · 2 + 5      | Proof     | comprobación bidireccional α/ε vía puente 108.T; exponencial simple; CI ≤ 30 min | código de seguridad crítica que requiere coherencia operacional completa |
| `synthesize`        | ≤ ω · 3 + 1    | Proof     | trata el objetivo como problema de síntesis; el enrutador de capacidades despacha a un adaptador capaz de síntesis (hoy basado en SyGuS) | síntesis de programas, relleno de huecos, generación de invariantes |

**Monotonicidad estricta.** Los ordinales ν están fijados para hacer que la
escalera sea estrictamente monótona:

```text
ν-rank:   0 < 1 < 2 < n<ω < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Triplete de coherencia.** La familia `coherent_*` materializa el Teorema
18.T1 (coherencia operacional): para un programa `P` con propiedad `φ`, la
estrategia estricta `coherent` verifica TANTO el certificado α estático COMO el
monitor ε en tiempo de ejecución para el dual `T_108(φ)` y rechaza el veredicto
si y solo si cualquiera de los dos lados falla o discrepan. Las variantes
polinómica y acotada por traza ofrecen alternativas prácticas. Véase VFE
foundational-extensions.md §6 para la semántica completa.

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

`formal` es hoy el valor predeterminado recomendado y es lo que `verum verify`
selecciona cuando no se pasa `--mode`; `@verify` sin argumento se comporta de
la misma manera.

`formal` es hoy el valor predeterminado recomendado y es lo que `verum verify`
selecciona cuando no se pasa `--mode`; `@verify` sin argumento se comporta de
la misma manera.

### Dónde reside el despacho {#where-the-dispatch-lives}

Cuando el compilador ve `@verify(thorough)` en una función, la cadena es:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::BackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   establece temporalmente `self.current = BackendChoice::Portfolio`, ejecuta
   en paralelo todos los backends capaces, acepta el primer éxito y restaura el
   backend del llamador.

`certified` pasa adicionalmente por `solve_cross_validate`, que ejecuta dos
técnicas de verificación ortogonales y lanza un error duro de compilación si
discrepan: un error en un solucionador o una discrepancia de codificación en
cualquiera de los pipelines se detecta en esa puerta, en lugar de integrarse
silenciosamente en un teorema aceptado.

### Mapeo a nivel de proyecto {#project-level-mapping}

Para la configuración correspondiente a nivel de proyecto y las anulaciones por
módulo, véase el esquema `[verify]` / `[verify.modules."..."]` más abajo.

## Solicitud de una estrategia {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(proof)      fn critical()   { ... }
@verify(cubical)    fn path_proof() { ... }
@verify(dependent)  fn sigma_proof(){ ... }
```

Las invocaciones de CLI correspondientes:

```bash
verum verify --mode runtime      # solo aserciones en tiempo de ejecución
verum verify --mode proof        # SMT completo (predeterminado)
verum verify --mode compare      # tiempo de ejecución + prueba en paralelo
verum verify --mode cubical      # prueba enfocada en tácticas cúbicas
verum verify --mode dependent    # prueba enfocada en tipos dependientes
```

A nivel de proyecto, establece un valor predeterminado y anulaciones por módulo
en la sección `[verify]` de `verum.toml`:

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

### `formal` / `proof` {#formal-proof}

Cuando un refinamiento o contrato no puede descargarse sintácticamente, el
compilador lo traduce a SMT-LIB y lo despacha a través del **enrutador de
capacidades** (véase **[Enrutamiento SMT](/es/docs/verification/smt-routing)**).
El enrutador elige un adaptador según la mezcla de teorías de la obligación.

Los resultados se almacenan en caché con clave en la huella digital de SMT-LIB:
una prueba sigue siendo válida hasta que cambie la función o sus dependencias.
El tiempo de compilación escala linealmente con el número de *nuevas*
obligaciones.

### `fast` {#fast}

Como `formal`, pero el tiempo límite del solucionador se reduce al 30 % de la
base, y se omiten las estrategias no triviales (portafolio, extracción de
pruebas). Los objetivos que necesitan más de unos pocos cientos de milisegundos
se devuelven como «unknown» en lugar de bloquear la compilación.

### `thorough` / `reliable` {#thorough-reliable}

Compite en paralelo con las estrategias disponibles —SMT directo, SMT con
pistas de cuantificadores, búsqueda de pruebas, cierre de congruencia— y acepta
el primer éxito. El tiempo límite es 2× la base.

### `certified` {#certified}

Ejecuta `thorough` *y* realiza una validación cruzada del resultado con una
técnica de verificación ortogonal. Un desacuerdo entre ambos pipelines es un
error duro de compilación. La prueba resultante se incrusta en el archivo VBC
(Verum Bytecode) como un certificado exportable a Coq, Lean, Dedukti o Metamath.
Úsala para código que vaya a ser auditado externamente.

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
| `replay_smt_cert`   | Rederiva un término de prueba verificable a partir de un `SmtCertificate`; falla de forma segura (*fail-closed*) si el certificado no puede reproducirse. |

Cada uno recibe el contexto de tipado y el registro de axiomas como entradas de
solo lectura.

De esta frontera se desprenden dos implicaciones:

1. **SMT queda fuera de la TCB.** Cada adaptador de solucionador produce un
   `SmtCertificate`; el núcleo rederiva un término de prueba verificable a
   partir del certificado mediante `replay_smt_cert`. Un error en un
   solucionador que emita una «prueba» espuria falla aquí en la reproducción: no
   puede filtrarse en un teorema aceptado.

2. **Las tácticas quedan fuera de la TCB.** Cada táctica —incluida cada una de
   las 22 integradas— produce un `CoreTerm`, que el núcleo vuelve a comprobar.
   Una táctica defectuosa puede negarse a construir o construir un término mal
   tipado, pero nunca puede mentir al núcleo.

La base de cómputo confiable (*trusted computing base*) explícita tras la
incorporación del núcleo es, por lo tanto, exactamente:

- el compilador anfitrión y sus dependencias enlazadas (inevitable),
- el bucle `verum_kernel::{check, infer, verify_full}` y sus subrutinas
  (`substitute`, `structural_eq`, reglas de universos), y
- los axiomas registrados mediante `AxiomRegistry::register` (cada uno lleva su
  atribución `FrameworkId`).

Cualquier otro subsistema —el elaborador, las 22 tácticas, los backends SMT,
el evaluador NbE cúbico, los exportadores— puede tener errores, pero esos
errores se manifiestan como «el elaborador rechazó un programa válido» o «falló
la reproducción del certificado SMT», nunca como «se aceptó un teorema falso».

## Subir por la escalera {#moving-up-the-ladder}

No hay un día de corte único: las funciones ascienden de manera independiente:

1. Escribe en `@verify(runtime)`.
2. Anota invariantes; el compilador informa qué demostró en `@verify(static)`.
3. Rellena `ensures` / tipos de refinamiento para los invariantes que te
   importen y añade `@verify(formal)`.
4. Para invariantes difíciles de demostrar, escala a `@verify(thorough)`.
5. Para el 0.01 % crítico, usa `@verify(certified)` y revisa la prueba
   exportada.

## La superficie de biblioteca estándar `core.verify` {#the-core-verify-stdlib-surface}

El código de biblioteca que necesita razonar sobre su propia postura de
verificación usa el espejo orientado al usuario de los tipos de política internos
expuestos bajo `core.verify`:

| Módulo                      | Superficie                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Estrategias `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` despacho de políticas |
| `core.verify.certificate`   | `CertificateSummary` (vista de solo lectura de los campos de envolvente `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |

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
