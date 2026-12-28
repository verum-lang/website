---
sidebar_position: 12
title: CBGR
description: "Documentación de Verum: CBGR."
locale: "es"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/es/docs/language/cbgr"
---

# CBGR — Referencias generacionales basadas en capacidades {#cbgr-capability-based-generational-references}

**CBGR** (referencias generacionales basadas en capacidades) es el mecanismo predeterminado de seguridad de memoria de Verum para referencias `&T`.
Detecta errores de uso después de liberar (*use-after-free*) y doble liberación (*double-free*) en tiempo de ejecución dentro de un **presupuesto de diseño de `< 15 ns`** por desreferencia (medido en **~1.2–1.7 ns** en encabezados cálidos) —
más rápido que un `malloc`, más lento que un acceso a registro.

Esta página explica la idea. Para detalles de estructuras de datos, consulta
**[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)**.

## El problema {#the-problem}

La gestión manual de memoria falla cuando desreferencias un puntero después de
que su objeto haya sido liberado. La recolección de basura resuelve esto negándose
a liberar mientras alguien pueda alcanzar el objeto; el costo son picos de latencia
y pérdida de control.

Verum quiere el control _y_ la seguridad. CBGR es el equilibrio.

## La idea en un párrafo {#the-idea-in-one-paragraph}

Cada asignación en el montículo (*heap*) lleva un pequeño **encabezado** con un **contador
de generación**. Cada referencia incluye una copia de la generación contra la que fue
emitida. Al desreferenciar, el entorno de ejecución compara ambos valores. Si
coinciden, el objeto sigue siendo aquel del que obtuviste la referencia y
el acceso procede. Si difieren, el objeto ha sido liberado (o
revocado) y el acceso se rechaza.

## Cómo luce una referencia {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 bytes:**

| Desplazamiento | Tamaño | Campo          | Propósito                                        |
|---------------:|-------:|----------------|--------------------------------------------------|
|              0 | 8 B    | `pointer`      | dirección del objeto                             |
|              8 | 4 B    | `generation`   | contador contra el que fue emitida               |
|             12 | 4 B    | `epoch / caps` | época de ámbito + vector de bits de capacidades  |

Para tipos sin tamaño fijo, porciones (*slices*), objetos de protocolo y referencias interiores, el
entorno de ejecución usa `FatRef<T>` — 32 bytes en total. Añade tres campos encima
de un `ThinRef`: una palabra de metadatos de 8 bytes (longitud para porciones, puntero a
tabla virtual para `dyn`), un desplazamiento de 4 bytes (para referencias interiores) y un
campo reservado de 4 bytes para alineamiento y uso futuro.

## Cómo luce un encabezado {#what-a-header-looks-like}

**`AllocationHeader` — 32 bytes, `@repr(C, align(32))`, ubicado inmediatamente antes de la carga útil del objeto (`core/mem/header.vr`):**

| Desplazamiento | Tipo | Campo | Propósito |
|---------------:|------|-------|-----------|
| 0 | `UInt32` | `size` | tamaño de la carga útil en bytes (excluyendo el encabezado) |
| 4 | `UInt16` | `alignment` | alineamiento solicitado por el usuario (validado ≤ 4096) |
| 6 | `UInt16` | `base_offset` | dirección del encabezado − base de malloc (holgura de alineamiento inicial) |
| 8 | `UInt32` | `generation` | contador de generación actual (atómico; incrementado al liberar/revocar) |
| 12 | `UInt32` | `epoch_and_caps` | palabra atómica empaquetada: época `UInt16` (desplazamiento 12, 16 bits bajos) + capacidades `UInt16` (desplazamiento 14, 16 bits altos) |
| 16 | `UInt32` | `type_id` | identificador de tipo en ejecución |
| 20 | `UInt32` | `flags` | banderas de estado de asignación |
| 24 | `UInt32` | `ref_count` | contador atómico de referencias (comienza en 1) |
| 28 | `UInt32` | `total` | extensión completa de malloc (holgura inicial + encabezado de 32 bytes + tamaño de usuario) |

`generation` (`UInt32` en el desplazamiento 8) y `epoch_and_caps` (`UInt32` en
el desplazamiento 12) se sitúan contiguos en una frontera de 8 bytes para caber
en una única carga atómica `Acquire` de 64 bits en la ruta crítica; liberar o
revocar un objeto los actualiza con ordenamiento `Release`/`AcqRel`. Consulta
**[arquitectura → aspectos internos de CBGR](/es/docs/architecture/cbgr-internals#allocationheader)**
para la disposición exacta de bits.

## La comprobación {#the-check}

En el código de usuario, las referencias ordinarias `&T` y `&mut T` incorporan
automáticamente la validación CBGR, mientras que `&checked T` elide las
comprobaciones en tiempo de ejecución una vez que el análisis de escape demuestra
su seguridad:

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

Conceptualmente, cada desreferencia de Nivel 0 realiza una comprobación de
generación y época:

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

Tres cargas, una comparación y un salto condicional — manteniendo la validación
del Nivel 0 cómodamente dentro del presupuesto de diseño `< 15 ns` de Verum
(modelo de referencias de tres niveles). El mecanismo en sí se describe en
[Arquitectura → Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals).

En AOT nativo de Nivel 1, la validación en tiempo de ejecución
(`verum_cbgr_validate_ref`, `verum_cbgr_check`, `verum_cbgr_check_write`,
`verum_cbgr_check_fat`) y la revocación (`verum_cbgr_invalidate`) verifican la
pertenencia a asignaciones activas bajo el bloqueo del segmento del registro de
asignaciones antes de leer los campos de generación, época o capacidades. Esto
evita fallos en asignaciones no mapeadas o liberadas (incluidas páginas grandes
devueltas al SO) y elimina las condiciones de carrera TOCTOU por retiro
concurrente sin enmascaramiento de señales ni lecturas de encabezado sin
comprobar tras la validación.

La desreferenciación comprobada mediante `ThinRef<T>.try_deref` o `deref_thin`
devuelve una guarda `affine` acotada al ámbito `ThinRefGuard<T>`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` y `Drop`). Tras rechazar
punteros nulos y la ausencia de capacidad de lectura, publica un puntero de
riesgo con ordenamiento `SeqCst` antes de ejecutar la validación completa de
generación y época en todos los niveles de ejecución incluido AOT (sin atajos
que solo comprueben nulidad) y mantiene activa la ranura de riesgo durante todas
las lecturas hasta ser descartada, vinculando estáticamente los préstamos
derivados al ámbito de la guarda. `Heap<T>.drop` y `cbgr_dealloc` revocan la
generación de inmediato mientras difieren la destrucción de la carga útil y la
desasignación física hasta que se liberen las guardas de riesgo activas,
reclamándose de forma determinista al descartarse la última guarda protectora.

## ¿Por qué no limitarse a comprobar límites? {#why-not-just-bounds-check}

La comprobación de límites previene el indexado fuera de rango; no hace nada contra
punteros obsoletos después de liberar. A la inversa, CBGR previene el acceso por punteros
obsoletos, pero por sí mismo no comprueba los límites de los índices. Son mecanismos de
seguridad ortogonales — y Verum usa ambos.

## Desbordamiento de generación {#generation-wraparound}

Las generaciones son de 32 bits. A una asignación por objeto por nanosegundo,
el desbordamiento tarda ~4.3 segundos. Para evitar la reutilización de una generación mientras
referencias antiguas aún apuntan a ella, el asignador usa **épocas**: cuando una
generación de 32 bits se desborda, un CAS atómico hace avanzar la época de 16 bits
y reinicia la generación (las épocas avanzan explícitamente al desbordarse, no
mediante un reloj periódico en segundo plano), invalidando las referencias marcadas
con épocas anteriores. Esto lo gestiona automáticamente el entorno de ejecución.

## Bits de capacidad {#capability-bits}

La palabra `epoch / caps` de una referencia se reparte entre la
identidad de época y **ocho bits de capacidad**, tomados de un conjunto fijo
con **atenuación monótona** (las capacidades solo pueden eliminarse a medida que
la referencia se pasa de un lugar a otro):

| Bit | Nombre      | Significado                                                   |
|-----|-------------|---------------------------------------------------------------|
| 0   | `READ`      | lecturas permitidas (activo para toda referencia viva)        |
| 1   | `WRITE`     | escrituras permitidas                                         |
| 2   | `EXECUTE`   | el destino es invocable                                       |
| 3   | `DELEGATE`  | puede entregarse a otro contexto                              |
| 4   | `REVOKE`    | el titular puede revocar copias pendientes                    |
| 5   | `BORROWED`  | es un préstamo, no un propietario                             |
| 6   | `MUTABLE`   | semántica `&mut` (acceso exclusivo)                           |
| 7   | `NO_ESCAPE` | pista de optimización — no puede escapar                      |

Así es como `Database with [Read]` se convierte en un valor en tiempo de ejecución — la
referencia a `Database` tiene `Write` desactivado, y una llamada a
`Database.write(...)` falla en una comprobación de capacidad que cuesta una operación AND más
un salto (~1 ns).

En tiempo de compilación, el subtipado de capacidades hace cumplir la atenuación
monótona en una sola dirección:

    un valor [ReadWrite] donde se requiere [Read]    aceptado
    un valor [Read] donde se requiere [ReadWrite]    error<E411>

`ReadWrite` otorga `Read` y `Write`, y `Admin` lo otorga todo, de modo que
ceder una capacidad no requiere ceremonia — pasa el valor. Adquirir
una se rechaza: «una capacidad puede cederse, nunca adquirirse».

En los puntos de llamada, la atenuación ocurre directamente a partir del
conjunto de capacidades declarado del parámetro. Las referencias también pueden
atenuarse explícitamente mediante `r.attenuate(Capability.ReadOnly)` o
`r.attenuate(Capability.ReadWrite)`, lo que codifica una máscara de bits de
capacidades CBGR autoritativa (`READ` o `READ | WRITE`) y hace cumplir la no
ampliación monótona tanto en el Nivel 0 (intérprete VBC) como en el Nivel 1
(AOT nativo) sobre `ThinRef`, `FatRef`, ranuras proyectadas y préstamos de
campos expuestos. Atenuar una referencia de solo lectura o ya atenuada con
`Capability.ReadWrite` nunca recupera el permiso de escritura, y las capacidades
no compatibles o las máscaras binarias falsificadas se rechazan explícitamente
durante la generación de código, la decodificación de bytecode, el despacho de
Nivel 0 y el descenso de Nivel 1. Los permisos locales de préstamo de solo
lectura también se hacen cumplir de forma nativa en las escrituras crudas de
ancho fijo (`store_byte`, `store_i32`, `store_i64` y `*ptr = value`), de modo
que un puntero derivado de un préstamo inmutable no puede eludir la protección
de solo lectura.

## Cuándo se elide la comprobación {#when-the-check-is-elided}

El compilador emite la comprobación CBGR completa (con un objetivo de `< 15 ns`) para
`&T`. No emite **nada** para `&checked T` — el análisis de escape
(uno de los once análisis en tiempo de compilación en `verum_cbgr`) ha demostrado
que la comprobación es innecesaria. La prueba queda atestiguada en los artefactos de
compilación; puedes inspeccionar qué referencias fueron promovidas con:

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

O vuelca el conjunto completo de análisis con `verum analyze --all`. En
código idiomático la tasa típica de promoción es del 60–95 %.

## Ejecución por niveles {#tiered-execution}

En el intérprete de VBC (Verum Bytecode), las comprobaciones CBGR se ejecutan por software. En el backend
LLVM AOT, se descienden a instrucciones nativas y con frecuencia son
fusionadas por el optimizador de LLVM cuando están adyacentes entre sí o dentro de
bucles ajustados. En kernels de GPU, CBGR está deshabilitado por construcción (los kernels
operan sobre una arena de memoria separada con accesos comprobados estáticamente).

## Cifras de rendimiento {#performance-numbers}

El presupuesto de diseño arquitectónico de Verum para la validación CBGR de Nivel 0
es de `< 15 ns` por comprobación. Los microbenchmarks de Criterion en
`crates/verum_cbgr/benches/production_targets.rs` miden las rutinas de validación
en la ruta crítica muy por debajo de ese presupuesto:

| Operación | Medido / objetivo | Notas |
|-----------|-------------------|-------|
| Desreferencia `&checked T` / `&unsafe T` | `0 ns` de sobrecarga de comprobación | Verificada en tiempo de compilación o prueba manual; sin carga del encabezado CBGR |
| Comprobación CBGR `&T` válida | `~1.6 ns` (objetivo `< 15 ns`) | Validación de generación + época en encabezado en caché |
| Comprobación CBGR `&T` inválida | `~1.2 ns` | Rechazo en ruta rápida por discordancia de generación |
| Lote de 100 comprobaciones `&T` | `~1.25 ns` / comprobación | Validación amortizada de encabezado en caché caliente |

Vuelve a medir en tu hardware de destino con `cargo bench -p verum_cbgr --bench production_targets`.
El encabezado se coloca adyacente a la asignación para que los patrones de acceso
típicos lo mantengan en la misma línea de caché que la carga útil.

## Modelo mental {#mental-model}

Piensa en CBGR como **intercambiar una pequeña sobrecarga de factor constante en cada
desreferencia de referencia por la eliminación completa de toda una clase
de CVEs**. Con unos pocos nanosegundos por comprobación, esa sobrecarga es
invisible en la mayor parte del código. Para bucles críticos, el análisis de escape
elide la comprobación. Para código donde no puede hacerlo, puedes ser
explícito sobre querer `&checked T` y dejar que el compilador te indique qué
necesita refactorizarse.

## Véase también {#see-also}

- **[Referencias](/es/docs/language/references)** — los tres niveles desde
  la perspectiva del usuario.
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** — el
  entorno de ejecución, el algoritmo de análisis de escape y los detalles de implementación.
- **[Herramientas → analyze](/es/docs/tooling/cli)** — cómo ejecutar el informe de
  promoción de CBGR.
