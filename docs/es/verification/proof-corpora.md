---
sidebar_position: 8
title: Corpora de pruebas
description: "Cómo se estructuran los corpora de pruebas a gran escala en Verum: organización, estratificación, seguimiento de estado e integración continua de puerta de lanzamiento."
locale: "es"
canonicalId: "verification/proof-corpora"
canonicalSha256: "a11516a24f50859d"
slug: "/es/docs/verification/proof-corpora"
---

# Corpora de pruebas {#proof-corpora}

La infraestructura de verificación de Verum —el despacho
por capas `@verify(...)`, la atribución de axiomas
`@framework(name, "citation")`, el `verum_kernel` de
estilo LCF, `verum audit --framework-axioms` y
`verum export --to {dedukti, coq, lean, metamath}`— está
diseñada para soportar **cualquier** corpus de pruebas a
gran escala.

Esta página describe cómo es un corpus de pruebas en
Verum: su organización como cog, la forma en que
estratifica los teoremas por nivel de confianza, el mapa
de seguimiento de estado que hace cumplir la puerta de CI
y el flujo de trabajo de publicación que convierte un
corpus en un artefacto verificable entre distintas
herramientas.

## Qué es un corpus de pruebas {#what-a-proof-corpus-is}

Un corpus de pruebas es un proyecto externo —un cog en el
registro de paquetes de Verum— que:

1. Declara una colección de teoremas, lemas y corolarios
   que abarcan una materia matemática o científica definida.
2. Estratifica sus teoremas mediante etiquetas
   `@framework(name, …)` para que la frontera de confianza
   sea enumerable a través de
   `verum audit --framework-axioms`.
3. Opta por la estrategia `@verify(certified)` para los
   teoremas de puerta de lanzamiento y estrategias
   inferiores (Fast / Static / Formal / Thorough) para los
   lemas internos.
4. Emite certificados reproducidos por el núcleo que se
   validan de forma cruzada con al menos un asistente de
   pruebas externo (Lean / Coq / Dedukti / Metamath).

Un corpus no es una extensión de la biblioteca estándar: es
un *consumidor* de Verum. La biblioteca estándar de Verum
proporciona las primitivas (`core.math`,
`core.theory_interop`, `core.proof.tactics`,
`core.verify`); los corpora las ensamblan en bibliotecas
de teoremas específicas de cada disciplina.

## Organización típica {#typical-layout}

Un corpus de pruebas de Verum es un cog ordinario con
convenciones organizativas adicionales:

- un `verum.toml` con un manifiesto de perfil de
  investigación (tiempos límite, valores predeterminados de
  `@verify`, conjunto permitido de axiomas de marco);
- `src/` dividido en subdirectorios por capas, desde los
  fundamentos hasta contenido progresivamente
  estratificado. Los nombres típicos de capas utilizados
  por corpora físicos / categóricos son:
    - **foundations** — los tipos atómicos, invariantes y
      ecuaciones de balance del corpus;
    - **combinatorial** — contenido enumerativo o de
      estructura finita que respalda la capa analítica;
    - **analytical** — exponentes, asintótica, convergencia
      (Banach o más fuerte);
    - **statistical** — entropía, métrica, contenido de
      teoría de la información;
    - **categorical** — sitio de Grothendieck, modalidades
      cohesivas, clausura de ∞-topos (condicional al marco);
    - **hott** — autorreferencia al estilo del punto fijo
      de Lawvere, teoremas con valores en caminos,
      razonamiento de identidad específico de HoTT;
    - **core_theorems** — resultados de alto nivel en torno
      a los cuales se organiza el corpus;
    - **fundamental_closures** — los teoremas principales de
      puerta de lanzamiento que los consumidores citan
      aguas abajo;
- un árbol `tests/` con pruebas de regresión y
  verificaciones cruzadas con referencias numéricas;
- un árbol `certificates/` con subdirectorios `coq/`,
  `lean/`, `dedukti/` y `metamath/` poblados por
  `verum export --to {coq, lean, dedukti, metamath}`;
- un `theorem_index.md`, mapa de estado regenerado
  automáticamente: cada teorema con su etiqueta de rigor y
  dependencias de axiomas de marco.

Todo corpus que siga esta organización califica para el
tratamiento de CI de puerta de lanzamiento descrito a
continuación.

## Estratificación {#stratification}

Los corpora que mezclan contenido de núcleo riguroso y
contenido condicional al marco estratifican los teoremas
en cuatro niveles:

| Estrato                       | Descripción |
|-------------------------------|-------------|
| **Núcleo riguroso**           | Demostrable desde primeros principios dentro de la teoría de tipos dependientes / de refinamiento / cúbica de Verum. El nivel de mayor rigor; sin etiquetas `@framework` en el propio teorema. |
| **Condicional al marco**      | Se apoya en resultados postulados de marcos matemáticos externos (p. ej., Lurie HTT, Schreiber DCCT, reconstrucción de Connes, clasificación de Petz, catástrofes de Arnold–Mather, coherencia de Baez–Dolan). Toda dependencia de este tipo se declara mediante `@framework(name, "citation")`. |
| **Estratificado / interpretativo** | Contenido de rigor mixto — parcialmente riguroso, parcialmente interpretativo; diferido a formalización futura. |
| **Misceláneo**                | Notas históricas, corolarios, desarrollos definicionales. |

Los marcadores `@framework` hacen que los estratos sean
verificables por máquina: `verum audit --framework-axioms`
enumera cada teorema condicional al marco en el corpus
junto con sus citas.

## Por qué cada característica de Verum importa para un corpus {#why-every-verum-feature-matters-for-a-corpus}

| Característica de Verum | Uso en el corpus |
|-------------------------|------------------|
| **Tipos de refinamiento** | `type FiniteDim is Dimension { self == 7 };` fija una restricción de dominio a nivel de tipos — el SMT descarga la compatibilidad en cada sitio de llamada sin comprobaciones en tiempo de ejecución. |
| **Σ / Π dependientes**  | Arreglos indexados por longitud (p. ej., de operadores de Kraus); tipos Π para construcciones de torres; tipos Σ para datos de ternas espectrales. |
| **HoTT cúbica**         | Teoremas con valores en caminos (`Path<A>(ρ*, φ(ρ*))` es computacional, no axiomático). Los meta-argumentos de problemas difíciles (positividad de Gödel-Lawvere) requieren tipos de camino. |
| **`@framework(...)`**   | Cada cita de Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan es un atributo tipado. `verum audit --framework-axioms` enumera el conjunto exacto. |
| **`verum verify`**      | Descarga obligaciones de refinamiento + `ensures` a través del enrutador de capacidades SMT. Los contraejemplos aparecen automáticamente en el diagnóstico cuando falla un paso. |
| **`verum export`**      | Emite certificados Lean / Coq / Dedukti / Metamath con cada marcador de axioma de marco incluido en línea como comentario — los revisores externos pueden reproducir la prueba bajo su propia axiomatización. |
| **`verum audit`**       | El auditor de puerta de lanzamiento. Lista el conjunto completo de axiomas de marco utilizados por cualquier teorema alcanzable desde la API pública del corpus. |

## Seguimiento de estado {#status-tracking}

Un mapa de estado de mecanización en `docs/theorem_index.md`
(no generado hoy — el archivo no existe) es regenerado
automáticamente por un script respaldado por `verum audit`
y rastrea, por teorema:

- nivel de rigor (uno de los cuatro estratos anteriores);
- dependencias `@framework` (si las hay);
- estrategia de verificación bajo la cual cierra
  (`fast` / `static` / `formal` / `thorough` / `certified`);
- estado de exportación por demostrador de destino.

La CI de puerta de lanzamiento hace fallar la compilación
si algún teorema de *núcleo riguroso* retrocede a
`@verify(fast)` o inferior, y emite una advertencia cuando
un teorema *condicional al marco* pierde una etiqueta de
marco (lo que indica que la prueba depende accidentalmente
de algo fuera de su marco declarado).

## Integración continua en puerta de lanzamiento {#release-gate-ci-integration}

Una canalización de CI típica para un corpus de pruebas en
Verum ejecuta cuatro puertas:

1. **Análisis sintáctico + verificación de tipos** —
   `verum check --strict`. Falla ante cualquier error de
   tipos.
2. **Verificación completa** — `verum verify --mode proof
   --strategy certified`. Falla ante cualquier obligación no
   demostrada o discrepancia en la reproducción del núcleo.
3. **Auditoría de axiomas de marco** — `verum audit
   --framework-axioms --format json`. La salida se compara
   contra una línea base confirmada; la CI falla si el
   conjunto de axiomas deriva silenciosamente.
4. **Ida y vuelta de exportación entre herramientas** —
   `verum export --to lean`, y luego invocar `lean` sobre
   el archivo exportado. Se ejecuta semanalmente en una
   matriz dedicada; los fallos se notifican pero no son
   bloqueantes.

Toda la secuencia se completa en menos de 30 minutos para
corpora de hasta ~300 teoremas en un ejecutor estándar de
GitHub Actions; los corpora más grandes necesitan caché de
verificación distribuida (`--distributed-cache`) para
mantenerse dentro de presupuestos de CI de una hora.

## Publicación y reverificación {#publication-and-re-check}

Un corpus se distribuye como tres artefactos:

1. **El código fuente en Verum** (el propio cog).
   Cualquiera con una cadena de herramientas de Verum puede
   volver a ejecutar la verificación y esperar el mismo
   veredicto `sat/unsat/verified`.
2. **Los certificados exportados** (el árbol
   `certificates/`). Cualquiera con el núcleo del
   demostrador de destino puede volver a verificar el
   conjunto de enunciados sin ejecutar Verum.
3. **El informe de auditoría** (de `verum audit
   --framework-axioms --format json`). Cualquiera que lo
   lea ve de un vistazo toda la frontera de confianza.

La combinación hace que las afirmaciones del corpus sean
verificables en tres capas independientes: el núcleo de
Verum, el núcleo de cada demostrador de destino y la
enumeración de axiomas revisable por humanos.

## Progreso de promoción: `@axiom` → `@theorem` {#promotion-progress-axiom-theorem}

La métrica principal de un corpus es cuánto de él es
*@theorem honesto* con cuerpo de prueba estructurada
reverificado por el núcleo, frente a cuánto sigue siendo
marcador de posición `() -> Bool ensures true`.
`verum audit --proof-honesty` clasifica cada teorema /
axioma público en uno de cinco tipos y emite totales por
fila y por linaje en `audit-reports/proof-honesty.json`.

El patrón de promoción que convierte un `@axiom`
tautológico en un `@theorem` parametrizado por testigo es:

1. **Encontrar el protocolo portador natural** sobre el que
   trata el axioma — el verum-msfs-corpus ejercita esto
   sobre `&LAbsCandidate`, `&DualLAbsCandidate`,
   `&DiakrisisPrimitive`, `&SSMembership`,
   `&StrictInclusionWitness`, `&OpenQuestion`.
2. **Fortalecer la signatura del axioma** para tomar
   `(p: &Carrier) -> Bool [requires <prereq>] ensures p.<accessor>()`.
3. **Promover los teoremas aguas abajo** a `@theorem` con
   cuerpos de prueba estructurada:
   `proof { apply <ax_n>(p); apply <ax_m>(p); }`. El rastro
   de reverificación del núcleo recorre cada axioma citado
   en cada sitio.

Véase **[Auditoría de honestidad de pruebas](./proof-honesty.md)**
para el recorredor de auditoría, la semántica de
clasificación, el esquema JSON y el inventario completo de
protocolos portadores distribuidos bajo `core.math.*`.

## Véase también {#see-also}

- **[Núcleo confiable](./trusted-kernel.md)** — el núcleo
  LCF por el que pasan todos los teoremas de cada corpus.
- **[Axiomas de marco](./framework-axioms.md)** — cómo
  `@framework(name, "citation")` hace visible la
  estratificación.
- **[Exportación de pruebas](./proof-export.md)** —
  formatos de certificado por destino y verificación de
  ida y vuelta.
- **[Auditoría de honestidad de pruebas](./proof-honesty.md)** —
  recorredor `verum audit --proof-honesty` + superficie de
  protocolos portadores `core.math.*` para promociones
  `@axiom` → `@theorem`.
- **[Flujo de trabajo de CLI](./cli-workflow.md)** —
  referencia de comandos `verum audit`, `verum verify`,
  `verum export`.
