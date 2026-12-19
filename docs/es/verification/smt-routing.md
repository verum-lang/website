---
sidebar_position: 3
title: Enrutamiento SMT
description: "Documentación de Verum: Enrutamiento SMT."
locale: "es"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/es/docs/verification/smt-routing"
---

# Enrutamiento SMT {#smt-routing}

La capa de verificación de Verum despacha cada obligación a través de un
**enrutador de capacidades** que clasifica la obligación por teoría
y elige un backend apropiado. Esta página documenta la
política de enrutamiento.

:::note{title="Detalle de implementación frente a contrato del lenguaje"}
El lenguaje en sí **no se compromete con ningún backend de
verificación específico**. La versión actual agrupa múltiples
backends SMT detrás del enrutador porque esa combinación cubre
las teorías que necesita la capa de verificación de Verum. En cualquier lugar donde
se nombre a continuación un perfil de backend específico, trátelo como una nota
sobre la implementación actual: el contrato del enrutador es lo
que soporta la carga. Una revisión futura puede reemplazar los
solucionadores subyacentes por completo por un verificador nativo de Verum; el
contrato por encima de esta página no cambia.
:::

## Por qué más de un backend {#why-more-than-one-backend}

Ningún procedimiento de decisión único es el mejor en todas las teorías.
Empíricamente, las teorías se agrupan en perfiles de capacidad, y el
enrutador clasifica las obligaciones en uno de estos perfiles antes de
despachar:

| Teoría                                    | Perfil de capacidad |
|-------------------------------------------|--------------------|
| Aritmética entera lineal (LIA)            | `arith-core` |
| Vectores de bits                          | `bv` |
| Arreglos                                  | `array` |
| Cuantificadores (generales, estilo MBQI)  | `quantifier-mbqi` |
| Cadenas                                   | `strings` |
| Aritmética real no lineal                 | `nlra` |
| Búsqueda de modelos finitos               | `fmf` |
| Síntesis (SyGuS)                          | `synthesis` |
| Razonamiento abductivo                    | `abduction` |
| Optimización (MaxSMT)                     | `optimisation` |
| Interpolación                             | `interpolation` |

El **enrutador de capacidades** de Verum clasifica cada obligación según
las teorías que utiliza y despacha a un backend cuyo perfil
las cubra.

## Cómo solicitar el enrutamiento {#how-you-request-routing}

No selecciona los backends directamente. El enrutador de capacidades
elige el backend según la mezcla de teorías de la obligación; usted
elige la *estrategia* (cuánto esfuerzo dedicar). Las estrategias
que tocan la capa SMT:

### `@verify(formal)` — un solo backend vía el enrutador (predeterminado) {#verify-formal-single-backend-via-the-router-default}

El enrutador inspecciona cada obligación. Las obligaciones que mezclan
teorías clásicas (LIA + vectores de bits + arreglos) toman la ruta
`arith-core`; las obligaciones que involucran cadenas, aritmética
no lineal o búsqueda de modelos finitos toman las rutas
`strings`/`nlra`/`fmf`. Las obligaciones mixtas van al perfil que
cubra todas las teorías implicadas.

### `@verify(fast)` — un solo backend, tiempo límite estricto {#verify-fast-single-backend-tight-timeout}

Misma decisión del enrutador, pero el backend recibe el 30 % del tiempo
límite base y se omiten técnicas costosas (portafolio, extracción de pruebas).
Las obligaciones que no se resuelven rápidamente regresan
como `unknown` y pasan a una comprobación en tiempo de ejecución.

### `@verify(thorough)` / `@verify(reliable)` — portafolio {#verify-thorough-verify-reliable-portfolio}

Cada obligación se despacha a **múltiples backends** más
búsqueda de pruebas basada en tácticas, todo en paralelo. El primer `unsat`
gana:

- Ambos `unsat`: aceptado.
- Ambos `sat` con contraejemplos coincidentes: rechazado con el
  contraejemplo.
- `unsat` de uno, `sat` de otro: **desacuerdo de backends**
  —el objetivo se marca y requiere revisión manual (muy raro).
- Tiempos agotados: manejados según la política de `[verify]`.

Multiplicador de tiempo límite: 2× la base. Recomendado para código
crítico para la seguridad.

### `@verify(certified)` — portafolio más validación cruzada ortogonal {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Ejecuta `thorough` y además vuelve a comprobar la prueba resultante
con una técnica ortogonal. El desacuerdo es un error duro de
compilación. El término de prueba resultante se incrusta en el archivo VBC
como un certificado exportable (Coq / Lean / Dedukti / Metamath).
Multiplicador de tiempo límite: 3×.

### `@verify(synthesize)` — síntesis {#verify-synthesize-synthesis}

Trata la obligación como un *problema de síntesis*: dada una
especificación, el verificador debe generar un término que
la satisfaga en lugar de comprobar uno proporcionado. El enrutador
despacha a un backend cuyo perfil de capacidad cubra la
superficie de síntesis. La obligación debe portar al menos una
declaración `synth-fun` (mediante `@synth_fun` o construcción
explícita de `SyGuSProblem`); las solicitudes de síntesis sin una
signatura de función objetivo se rechazan con un error claro
en lugar de enrutarse silenciosamente a través de satisfacibilidad. Se usa para
generación de invariantes, relleno de huecos y escritura de tácticas.
Multiplicador de tiempo límite: 5×.

## Clasificación {#classification}

El enrutador de capacidades clasifica cada obligación recorriendo su
AST:

1. Recorrer el AST de la obligación.
2. Etiquetar cada nodo con su teoría:
   - aritmética (LIA / NIA)
   - vector de bits
   - arreglo
   - cadena
   - secuencia
   - tipo de dato
   - cuantificador
3. Calcular la unión de teorías.
4. Consultar `(theory-set, preference) → backend profile` en la
   tabla de capacidades.

Las estadísticas sobre las decisiones finales de enrutamiento se emiten con
`--report smt`:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Respaldo (fallback) {#fallback}

Verum no trata a los backends secundarios como una «segunda opción», sino como
un **portafolio complementario de procedimientos de decisión**. Distintos
backends tienen fortalezas disjuntas: cuando uno devuelve `unknown` en
una obligación, otro tiene una probabilidad sustancial de decidirla
(medida en toda la suite de verificación de stdlib), y viceversa.
El respaldo es automático y transparente: los usuarios nunca
seleccionan backends manualmente.

### Dos niveles de enrutamiento {#two-levels-of-routing}

**Nivel 1 — enrutador de capacidades de nivel superior.** Inspecciona la
mezcla de teorías de la obligación y elige de antemano el perfil de backend
*preferido*. Esto es lo que usa `@verify(formal)`: un
backend por obligación, decidido por clasificación de teorías (véase la
tabla anterior).

**Nivel 2 — respaldo en descarga de ruta de prueba.** Se dispara dentro de la
canalización de prueba de teoremas (`proof by auto`, `proof by smt`,
despacho SMT a nivel de táctica). La canalización envía primero el objetivo al
backend primario. Ante `Unknown`, el respaldo
vuelve a enviar la *misma obligación* a un backend complementario
con un procedimiento de decisión diferente. Resultados:

- `Unsat` de cualquier backend → el objetivo es válido; el término de prueba
  registra qué backend lo decidió.
- `Sat` → contraejemplo, rechazar.
- Todos `Unknown` → `SmtTimeout`, pasa a la siguiente
  táctica o se informa como no demostrado.

Los consumidores de certificados (`verum audit --framework-axioms`,
reproducción LCF, exportación Coq/Lean) ven la etiqueta de backend en cada
término `SmtProof` para saber en la solidez de qué procedimiento de decisión
se están apoyando.

### Disparadores de respaldo {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Configurable mediante `verum.toml`:

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Almacenamiento en caché {#caching}

Cada obligación tiene una huella SMT-LIB. Los resultados de prueba
(ignorando la procedencia) se almacenan en caché entre compilaciones. La caché:

- es por proyecto (`target/smt-cache/`);
- sobrevive a actualizaciones de backend si el SMT-LIB de la obligación es
  idéntico;
- se invalida cuando las versiones de backend cambian de formas que
  podrían alterar la semántica (teorías parcheadas, nuevos procedimientos de
  decisión).

Inspeccionar:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # forzar reverificación completa
```

## Telemetría {#telemetry}

Cuando `VERUM_SMT_TELEMETRY=1` está establecido, el compilador registra cada
decisión de enrutamiento en `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Utilizado por el equipo de Verum para ajustar el enrutador; anonimizado cuando
se envía como retroalimentación.

## Redacción de obligaciones amigables para el solucionador {#writing-solver-friendly-obligations}

- **Evite cuantificadores no acotados** donde sea posible.
  `forall i: Int. P(i)` es un último recurso;
  `forall i in 0..n. P(i)` suele bastar.
- **Mantenga la no linealidad local**. `a * b * c` está bien;
  `(a * b * c) / (d * e * f)` invita a la lentitud.
- **Prefiera predicados nombrados** (mediante reflexión) frente a fórmulas
  en línea: el verificador puede reutilizar fragmentos de prueba.

## Limitaciones {#limitations}

- Las actualizaciones de backend se prueban frente a toda la suite de conformidad
  VCS, pero el comportamiento del backend no es reproducible bit a bit entre
  versiones.
- El enrutador está ajustado frente a un conjunto de referencia; cargas de trabajo
  inusuales pueden ver un enrutamiento subóptimo. Escale la estrategia
  (`@verify(thorough)`) en lugar de forzar un backend: el
  enrutador siempre elige correctamente si dispone de tiempo suficiente.

## El enrutador, el núcleo y la TCB {#the-router-the-kernel-and-the-tcb}

El enrutador de capacidades elige a *qué* backend despachar; no
decide *si* confiar en el resultado. Cada éxito de SMT
produce un `SmtCertificate`: una traza de prueba neutral al backend
normalizada por la capa de extracción de pruebas. El método
`replay_smt_cert` del núcleo reconstruye un testigo `CoreTerm` a partir del
certificado, y esa reconstrucción se ejecuta dentro del núcleo
confiable.

Esta es la razón por la que todo backend al que despacha el enrutador vive
**fuera** de la base de cómputo confiable de Verum. Un error en un backend
enrutado que produjera un `unsat` espurio falla en la reproducción del
núcleo; no puede aceptar un teorema falso. Consulte
**[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
para ver la garantía estructural completa.

## La superficie de decisión `SolverChoice` {#the-solverchoice-decision-surface}

El veredicto del enrutador es un valor tipado `SolverChoice`. Sus variantes
cubren cada resultado de despacho:

| Variante | Cuándo la elige el enrutador |
|---------|--------------------------|
| `Primary { confidence, reason }` | la obligación coincide con un perfil que un único backend primario maneja eficientemente (p. ej. LIA, vectores de bits, arreglos, MaxSMT, interpolación) |
| `Complementary { confidence, reason }` | cadenas, FMF, síntesis, razonamiento abductivo, no lineal con cuantificadores — perfiles donde se prefiere un backend complementario |
| `Portfolio { timeout_ms, tie_breaker }` | ambos backends lanzados en paralelo, el primer `unsat` gana; `tie_breaker` ordena retornos simultáneos |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` y `@verify(certified)` — ambos backends deben coincidir independientemente, `strictness` controla cuán estricto |

El campo `confidence` es un escalar `[0.0, 1.0]` expuesto en
`verum smt-stats --explain` para que los usuarios vean por qué el enrutador
tomó esa decisión. `reason` es una explicación legible por humanos de forma libre
que pasa a la crónica de auditoría.

`TieBreaker` y `CrossValidationStrictness` se enumeran en la
salida de `--explain`; la puerta de auditoría
`verum smt-stats --routing-protocol` enumera los conteos de despacho
por variante de `SolverChoice`.

## Backends especializados más allá del grupo de propósito general {#specialised-backends-beyond-the-general-purpose-pool}

Hay tres backends adicionales registrados:

| Backend | Propósito |
|---------|---------|
| `dependent_backend` | obligaciones Π/Σ que la capa SMT general no puede descargar directamente |
| `exhaustiveness_backend` | pruebas de exhaustividad en coincidencia de patrones |
| `refinement_backend` | comprobaciones de subsunción de tipos de refinamiento |

El enrutador clasifica cada obligación en el backend *más estrecho*
que pueda decidirla; los backends de propósito general más amplios
son el respaldo cuando los especializados rechazan. Esto
mantiene rápidas las rutas especializadas rápidas y hace lenta la ruta general lenta
solo cuando es necesario.

## Despachadores específicos de dominio {#domain-specific-dispatchers}

Más allá de los backends de propósito general, Verum incluye *despachadores*
focalizados: uno por cada concepto del lenguaje Verum que cuenta con un
procedimiento de decisión a nivel de verificación. Cada despachador reutiliza
la infraestructura existente del enrutador de capacidades (sin nueva superficie
FFI) y produce un resultado estructurado que el verificador mapea
a un nivel de diagnóstico.

| Despachador | Propósito |
|---|---|
| `count_o_dispatch` | `count_o_unbounded` de OWL 2 → Búsqueda de modelos finitos cuando el tipo de refinamiento circundante lleva una cota de cardinalidad. Véase [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Prepaso que recorre el AST invocado desde `RefinementVerifier::verify_refinement`. Detecta la forma conjuntiva canónica `count_o_unbounded`, construye un `CountOQuery` y enruta mediante el despachador anterior, haciendo que el marco extendido soporte carga real en lugar de ser autónomo. |

El ejemplo `count_o_dispatch` ilustra el patrón:

1. La comprobación de refinamiento del lado de Verum encuentra
   `count_o_unbounded(None, P)` en un contexto como
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. El despachador construye un `CountOQuery` (cuerpo del predicado
   en SMT-LIB, nombre del género individual, cota de cardinalidad).
3. Un indicador del enrutador de capacidades señala «búsqueda de modelos finitos
   requerida», enrutando la consulta a un backend cuyo perfil
   cubra FMF.
4. El despachador emite un `FmfQuery` sobre un género no interpretado
   con cardinalidad ≤ K, llama al backend FMF y
   extrae el conteo del modelo descubierto.
5. El `CountOResult` de 4 variantes (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) se mapea a promover-a-error /
   respaldo-silencioso / fallo-suave según el nivel de diagnóstico.

En modo stub (con el backend FMF no enlazado) el despachador
devuelve `Unsupported` y se ejecuta el respaldo V1 `Maybe.None`
del invocador —manteniendo abierta la ruta de compilación sin
depender estrictamente de un solucionador externo específico.

## Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification)**
  — la superficie de 13 estrategias y la arquitectura de despacho en dos capas.
- **[Reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — cómo los predicados reflejados amplían el vocabulario del verificador
  sin expandir la TCB.
- **[Axiomas del marco](/es/docs/verification/framework-axioms)** —
  postulados explícitos (Lurie HTT, Connes, Petz, ...) para resultados
  que ningún backend SMT puede descargar.
- **[Arquitectura → integración con SMT](/es/docs/architecture/smt-integration)**
  — el manejo interno de las obligaciones por parte del compilador.
- **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
  — cómo la reproducción de `SmtCertificate` mantiene todo backend SMT fuera
  de la TCB.
