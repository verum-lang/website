---
sidebar_position: 8
title: Corpora de pruebas
description: "Cómo se estructuran los corpora de pruebas a gran escala en Verum: organización, estratificación, seguimiento de estado e integración continua de puerta de lanzamiento."
locale: "es"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/es/docs/verification/proof-corpora"
---

# Corpora de pruebas {#proof-corpora}

La infraestructura de verificación de Verum —el despacho
por capas `@verify(...)`, la atribución de axiomas
`@framework(name, "citation")`, el `verum_kernel` de
estilo LCF, `verum audit --framework-axioms`,
`verum audit --proof-honesty` y `verum check-proof`— está
diseñada para soportar **cualquier** corpus de pruebas a
gran escala.

Esta página describe cómo es un corpus de pruebas en
Verum: su organización como cog, la forma en que
estratifica los teoremas por nivel de confianza, los
inventarios de auditoría exigidos en CI y el flujo de
trabajo de publicación que mantiene reproducibles todas
las suposiciones confiables y todos los certificados.

## Inicio rápido {#quick-start}

Ejecuta un archivo mínimo de corpus estratificado que contiene un lema base y un teorema derivado verificados conjuntamente:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Qué es un corpus de pruebas {#what-a-proof-corpus-is}

Un corpus de pruebas es un proyecto externo —un cog en el
registro de paquetes de Verum— que:

1. Declara una colección de elementos `theorem`, `lemma`,
   `corollary` y `axiom` que abarcan una materia matemática
   o científica definida.
2. Estratifica sus declaraciones mediante etiquetas
   `@framework(name, …)` para que la frontera de confianza
   sea enumerable a través de
   `verum audit --framework-axioms` y verificable en cuanto
   a consistencia mutua mediante
   `verum audit --framework-conflicts`.
3. Opta por la estrategia `@verify(certified)` para los
   teoremas de puerta de lanzamiento y estrategias
   inferiores (`fast` / `static` / `formal` / `proof` /
   `thorough`) para los lemas internos.
4. Reproduce certificados de prueba nativos
   (`verum-native/1`, `.vproof`) a través del núcleo
   confiable (`verum check-proof`), manteniendo explícitas
   todas las suposiciones admitidas y la correspondencia
   con el código fuente.

Un corpus no es una extensión de la biblioteca estándar: es
un *consumidor* de Verum. La biblioteca estándar de Verum
proporciona las primitivas (`core.math`,
`core.theory_interop`, `core.proof.tactics`,
`core.verify`); los corpora las ensamblan en bibliotecas
de teoremas específicas de cada disciplina.

## Organización típica {#typical-layout}

Un corpus de pruebas de Verum es un cog ordinario con
convenciones organizativas adicionales:

- un `Verum.toml` con un manifiesto de perfil de
  investigación (tiempos límite, valores predeterminados de
  `[verify]` y perfiles nombrados, conjunto permitido de
  axiomas de marco);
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
- un árbol `tests/` con pruebas de regresión,
  verificaciones cruzadas con referencias numéricas y
  controles negativos que verifican el rechazo de
  conclusiones alteradas;
- un árbol `certificates/` que contiene certificados
  nativos `.vproof` comprobados por `verum check-proof`
  (además de cualquier exportación de IR tipada u ontología
  OWL 2 producida por `verum export --to typed-ir` o
  `verum export --to owl2-fs`);
- informes de auditoría generados por máquina emitidos
  desde `verum audit` y
  `verum verify --ladder --ladder-format json`.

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
| **Estratificado / interpretativo** | Contenido de rigor mixto — parcialmente riguroso, parcialmente interpretativo; claramente separado del núcleo certificado. |
| **Misceláneo**                | Notas históricas, corolarios, desarrollos definicionales. |

Los marcadores `@framework` hacen que los estratos sean
verificables por máquina: `verum audit --framework-axioms`
enumera cada declaración condicional al marco en el corpus
junto con sus citas, y
`verum audit --framework-conflicts` rechaza combinaciones
incompatibles de fundamentos (como UIP emparejado con
univalencia).

## Por qué cada característica de Verum importa para un corpus {#why-every-verum-feature-matters-for-a-corpus}

| Característica de Verum | Uso en el corpus |
|-------------------------|------------------|
| **Tipos de refinamiento** | `type FiniteDim is Dimension { self == 7 };` fija una restricción de dominio a nivel de tipos — el motor de verificación descarga la compatibilidad en cada sitio de llamada sin comprobaciones en tiempo de ejecución. |
| **Σ / Π dependientes**  | Arreglos indexados por longitud (p. ej., de operadores de Kraus); tipos Π para construcciones de torres; tipos Σ para datos de ternas espectrales. |
| **HoTT cúbica**         | Teoremas con valores en caminos (`Path<A>(ρ*, φ(ρ*))` es computacional, no axiomático). Los meta-argumentos de problemas difíciles (positividad de Gödel-Lawvere) requieren tipos de camino. |
| **`@framework(...)`**   | Cada cita de Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan es un atributo tipado. `verum audit --framework-axioms` enumera el conjunto exacto. |
| **`verum verify`**      | Descarga obligaciones de refinamiento y `ensures` a través del enrutador de capacidades de verificación, y evalúa las anotaciones `@verify(...)` a lo largo de la escalera de 13 estrategias (`--ladder`). Los contraejemplos aparecen automáticamente en el diagnóstico cuando falla un paso. |
| **`verum check-proof`** | Reproduce certificados `.vproof` cerrados a través de `verum_kernel`, incluidas las metacomprobaciones de elevación de universos (`--meta-mode`). |
| **`verum export`**      | Emite IR tipada versionada (`--to typed-ir`) y ontologías en sintaxis funcional de OWL 2 (`--to owl2-fs`). Los destinos de prueba externos (`coq`, `lean`, `dedukti`, `agda`, `metamath`) se rechazan hasta que esté habilitada la traducción exacta de pruebas que preserva enunciados; véase **[Exportación de pruebas](./proof-export.md)**. |
| **`verum audit`**       | El auditor de puerta de lanzamiento. Enumera los axiomas de marco (`--framework-axioms`), detecta conflictos de fundamentos (`--framework-conflicts`), comprueba las formas sintácticas de los cuerpos de prueba (`--proof-honesty`) y verifica la monotonicidad de la escalera `@verify(...)` (`--verify-ladder`). |

## Seguimiento de estado {#status-tracking}

Los corpora siguen el estado de los teoremas directamente a
partir de la salida legible por máquina de la CLI en lugar
de tablas mantenidas a mano:

- `verum audit --framework-axioms --format json` — cada
  dependencia y cita `@framework`;
- `verum audit --proof-honesty --format json` —
  clasificación sintáctica de cada `axiom`, `theorem`,
  `lemma` y `corollary` de nivel superior (incluidos los
  diagnósticos de análisis sintáctico y de código fuente);
- `verum verify --ladder --ladder-format json` — veredictos
  de despacho `@verify(strategy)` por declaración a lo
  largo de la escalera de verificación.

Un script de CI del corpus compara estos informes JSON
contra líneas base confirmadas para que las regresiones —como
un teorema de núcleo riguroso que desciende a una estrategia
`@verify(...)` menos estricta, una nueva dependencia
`@framework` silenciosa o un `axiom` o `admit` inesperado—
hagan fallar la compilación de forma explícita.

## Integración continua en puerta de lanzamiento {#release-gate-ci-integration}

Una canalización de CI típica para un corpus de pruebas en
Verum ejecuta cuatro puertas:

1. **Análisis sintáctico + verificación de tipos** —
   `verum check`. Falla ante cualquier error de análisis
   sintáctico o de tipos.
2. **Verificación completa** — `verum verify --mode proof`
   (y `verum verify --ladder --ladder-format json` para
   exigir la estrategia `@verify(...)` declarada en cada
   declaración). Falla ante cualquier obligación no
   demostrada o fallo de verificación.
3. **Auditoría de axiomas de marco y conflictos** —
   `verum audit --framework-axioms --format json` y
   `verum audit --framework-conflicts`. La salida se compara
   contra una línea base confirmada; la CI falla si el
   conjunto de axiomas confiables deriva o introduce un par
   de fundamentos incompatibles.
4. **Inventario de honestidad de pruebas + reproducción de
   certificados** — `verum audit --proof-honesty --format
   json` para señalar cuerpos de prueba ausentes,
   admisiones o contratos vacuos, combinado con
   `verum check-proof` sobre los certificados `.vproof`
   confirmados del corpus y pruebas de control negativo que
   confirman el rechazo de conclusiones alteradas.

Los corpora grandes pueden habilitar la caché por hash de
clausura por teorema (`verum verify --closure-cache`) o una
caché de verificación distribuida compartida
(`verum verify --distributed-cache <URL>`) para reutilizar
resultados verificados entre ejecuciones de CI.

## Publicación y reverificación {#publication-and-re-check}

Un corpus se distribuye como tres artefactos:

1. **El código fuente en Verum** (el propio cog).
   Cualquiera con una cadena de herramientas de Verum puede
   volver a ejecutar `verum check` y `verum verify` y
   reproducir exactamente los mismos veredictos de
   verificación.
2. **Los certificados de prueba nativos** (el árbol
   `certificates/` de artefactos `.vproof` /
   `verum-native/1`). Los revisores pueden reproducirlos
   mediante `verum check-proof` (incluido `--meta-mode`) y
   contrastar cualquier exportación complementaria en
   `typed-ir` u `owl2-fs`.
3. **Los informes de auditoría** (de `verum audit
   --framework-axioms --format json` y `verum audit
   --proof-honesty --format json`). Cualquiera que los lea
   ve de un vistazo toda la frontera de confianza y el
   inventario de declaraciones.

La combinación mantiene verificable cada afirmación a lo
largo de la canalización de verificación de Verum, el
verificador del núcleo confiable y el inventario de axiomas
revisable por humanos.

## Progreso de promoción: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` proporciona un inventario
**exclusivamente sintáctico** (`schema_version: 3`,
`evidence: "syntax-only"`, `kernel_replayed: false`) que
clasifica cada `axiom`, `theorem`, `lemma` y `corollary` de
nivel superior en nueve categorías (`axiom-placeholder`,
`theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`,
`theorem-axiom-only`, `theorem-single-application`,
`theorem-single-step`, `theorem-multi-step`) y escribe
texto plano o JSON (`--format json`) en la salida estándar.
Como inspecciona sintaxis en lugar de reproducir
certificados, utilícelo para organizar la revisión y no
como autoridad de prueba.

Promover un `axiom` postulado a un `theorem` genuino
requiere:

1. **Enunciar la afirmación matemática por completo** —
   preservar sus cuantificadores, alcance y suposiciones
   explícitas en lugar de colapsarla a un `ensures true`
   vacuo o a una comprobación de descriptor booleano.
2. **Definir los portadores y relaciones formales** —
   conectar los términos del teorema con las interfaces
   distribuidas bajo `core.math.*` (o los módulos de
   fundamentos propios del corpus) con invariantes reales.
3. **Construir un término de prueba verificado de ese
   enunciado exacto** — mantener visible toda premisa
   restante en la signatura del teorema y descargar la
   prueba sin admisiones silenciosas.
4. **Verificar con reproducción de certificados y controles
   negativos** — reproducir el certificado a través del
   núcleo y confirmar que se rechazan las conclusiones
   alteradas sustancialmente o las premisas debilitadas.

Véase **[Auditoría de honestidad de pruebas](./proof-honesty.md)**
para el recorredor de auditoría, las nueve categorías de
clasificación, el esquema JSON v3 y la frontera entre los
inventarios sintácticos y la reproducción de certificados.

## Véase también {#see-also}

- **[Núcleo confiable](./trusted-kernel.md)** — el núcleo
  LCF por el que pasan los certificados de cada corpus.
- **[Axiomas de marco](./framework-axioms.md)** — cómo
  `@framework(name, "citation")` hace visible la
  estratificación.
- **[Exportación de pruebas](./proof-export.md)** —
  destinos de exportación admitidos, formatos de certificado
  nativos y condiciones para la exportación a demostradores
  externos.
- **[Auditoría de honestidad de pruebas](./proof-honesty.md)** —
  recorredor `verum audit --proof-honesty`, clasificación
  en nueve categorías y disciplina de promoción
  `axiom` → `theorem`.
- **[Flujo de trabajo de CLI](./cli-workflow.md)** —
  referencia de comandos `verum audit`, `verum verify`,
  `verum check-proof` y `verum export`.
