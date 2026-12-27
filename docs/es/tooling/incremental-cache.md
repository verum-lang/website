---
sidebar_position: 14
title: Caché de verificación incremental
description: "Documentación de Verum: Caché de verificación incremental."
locale: "es"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/es/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Caché de verificación incremental por teorema {#verum-cache-closure-per-theorem-incremental-verification-cache}

Para corpus con cientos de teoremas (un corpus de investigación típico
oscila entre 30 y más de 1000 teoremas), una recomprobación completa en cada guardado es
inaceptable. La **caché incremental por hash de clausura** de Verum almacena
registros por teorema `(fingerprint → verdict)` en disco; cuando una
ejecución de verificación encuentra una coincidencia de huella digital para un veredicto `Ok`, omite
por completo la recomprobación del núcleo / SMT.

## Inicio rápido {#quick-start}

Calcula una constante de huella digital determinista en tiempo de compilación mediante `@const fn` y
confirma resultados idénticos en tiempo de ejecución:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Modelo mental {#mental-model}

Cada teorema tiene una **huella digital de clausura** (*closure fingerprint*) tipada:

```text
ClosureFingerprint = blake3(
    kernel_version       // fijada por versión del núcleo de Verum
    +  signature         // carga útil de la signatura del teorema
    +  body              // carga útil del cuerpo de la prueba
    +  citations         // citas @framework ordenadas y sin duplicados
)
```

La huella digital cambia cuando:

- Cambia la signatura del teorema (renombrar, añadir una cláusula `requires`,
  cambiar un tipo de retorno).
- Cambia el cuerpo de la prueba (añadir una táctica, intercambiar un destino de `apply`).
- Cambia el conjunto transitivo de citas `@framework(name, "citation")` (se aplica ordenación
  + deduplicación antes del hash; el orden es irrelevante).
- **Cambia la versión del núcleo.** Cualquier modificación en las reglas del núcleo cambia la
  versión fijada del núcleo, lo que invalida TODAS las cachés
  incondicionalmente: la frontera de confianza ha cambiado.

La búsqueda en caché devuelve una **decisión** tipada:

| Decisión | Significado |
|---|---|
| `Skip` | La huella digital coincide, el veredicto en caché fue Ok — omitir por completo la recomprobación del núcleo. |
| `Recheck (no_cache_entry)` | Primera vez que vemos este teorema. |
| `Recheck (fingerprint_mismatch)` | El teorema cambió desde que se escribió la caché. |
| `Recheck (kernel_version_changed)` | Desfase de versión del núcleo — toda la caché invalidada. |
| `Recheck (previous_verdict_failed)` | El veredicto en caché fue un fallo; debe reconfirmarse (el núcleo podría haber aprendido nuevas reglas). |

Cada recomprobación es **trazable a una causa específica** — no existe ninguna
continuación silenciosa. Este es el núcleo del contrato.

## Conexión en producción {#production-wiring}

La caché está conectada en el pipeline de demostración de teoremas de `verum verify`.
Dos indicadores la controlan:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — activa la caché. Por defecto está desactivada.
- `--closure-cache-root <PATH>` — sobrescribe la raíz de la caché. Implica
  `--closure-cache`. El uso estándar en CI consiste en apuntar esto a una ruta NFS
  compartida para que múltiples agentes reutilicen veredictos en caché.

Cuando no se define, la raíz de la caché toma por defecto:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— replicando la disposición de salidas de compilación `target/` de Verum.

El resumen de la ejecución de verificación incluye una línea de tasa de aciertos de caché:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

La caché de clausura se configura mediante indicadores de CLI (`--closure-cache`
y `--closure-cache-root` en `verum verify`, y `--root` en
`verum cache-closure`). La sección `[verify]` de `verum.toml` **no** define
claves `closure_cache_*`; sus claves `cache_dir`, `cache_max_size`, `cache_ttl`,
`distributed_cache` y `distributed_cache_trust` configuran la caché general de
verificación independiente (véase
[Referencia → verum.toml](/es/docs/reference/verum-toml)).

## Referencia de subcomandos {#subcommand-reference}

El subcomando `verum cache-closure` es la superficie de inspección / control
para la caché:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` sobrescribe la ubicación por defecto de la caché (el mismo valor por defecto que el
indicador del lado de `verify`). Cada subcomando crea automáticamente el directorio
raíz si falta.

### `stat` {#stat}

Estadísticas resumidas:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` y `misses` son contadores en vivo gestionados por la instancia de caché
en proceso; el subcomando `stat` informa el estado **en disco**
más los contadores almacenados (que comienzan en 0 para manejadores nuevos — están
pensados para la telemetría por ejecución del pipeline de verificación).

### `list` {#list}

Todos los nombres de teoremas actualmente en caché, uno por línea.

### `get <theorem>` {#get}

Imprime un único registro (huella digital + veredicto). Texto plano:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Devuelve un código distinto de cero ante un nombre de teorema ausente.

### `clear` {#clear}

Elimina todas las entradas. Idempotente (limpiar una caché vacía sale con
cero y `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Sondea la caché: informa `Skip` / `Recheck` para la huella digital dada
sin invocar al núcleo. Las cargas útiles de signatura / cuerpo / citas
se procesan con blake3 para producir la huella digital. Cualquier
serialización estable del teorema elaborado sirve (el pipeline de verificación
hace esto automáticamente); para uso puntual desde la CLI,
basta con proporcionar cadenas canónicas.

`--kernel-version` toma por defecto la versión del núcleo en ejecución.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Contrato de validación {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Regla | Error |
|---|---|
| `--format` no es `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` vacío | `--signature must be non-empty` |
| `decide --body` vacío | `--body must be non-empty` |
| `get <theorem>` ausente | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` son infalibles (devuelven código de salida 0 incluso en una
raíz de caché vacía — la crean automáticamente).

## Disposición del almacenamiento {#storage-layout}

La caché almacena un archivo JSON por teorema bajo la raíz de la caché:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nombre de archivo = `<sanitized_name>-<short_blake3>.json`. Los nombres se
sanean (alfanuméricos / `.` / `-` / `_` preservados; todo lo
demás se reemplaza por `_`); un sufijo blake3 de 32 bits garantiza que nombres distintos
se asignen a archivos distintos incluso cuando las raíces saneadas colisionen.

Estructura del archivo JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Los archivos corruptos o ilegibles se tratan silenciosamente como «sin entrada»:
los fallos de análisis degradan de forma controlada a una recomprobación en lugar de
envenenar la ejecución.

## Caché distribuida (CI) {#distributed-cache-ci}

Para agentes de CI que comparten una caché, apunte `--closure-cache-root` a una
ruta NFS montada (o sincronice mediante `rsync` / almacenamiento de objetos):

```bash
# Agente de CI A, se ejecuta a las 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agente de CI B, se ejecuta a las 09:05 contra la misma rama:
#   theorem 137 → SKIP (acierto de la ejecución del agente A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

El patrón de raíz compartida funciona para cualquier backend de almacenamiento que
exponga un directorio POSIX (disco local, NFS, ZFS, EFS). Para almacenamiento
en caché de verificación respaldado por almacenamiento de objetos o Redis, use la
capa de caché independiente `verum verify --distributed-cache URL`
(`[verify].distributed_cache`).

## Políticas de invalidación de caché {#cache-invalidation-policies}

La caché invalida entradas automáticamente: no existe ningún paso manual de
detección de «entradas obsoletas». Los cuatro disparadores de invalidación:

1. **Desfase de versión del núcleo** — toda entrada cuya
   `kernel_version` almacenada difiera del núcleo en ejecución se trata como
   `Recheck`. Las modificaciones en las reglas del núcleo incrementan la versión, por lo que los usuarios
   reverifican automáticamente al actualizar la cadena de herramientas.
2. **Discordancia de huella digital** — cualquier cambio en la signatura del teorema,
   el cuerpo de la prueba o el conjunto de citas produce una nueva
   huella digital.
3. **Fallo previo** — un veredicto `Failed` en caché se vuelve a ejecutar en
   cada comprobación. Esto es intencional: el núcleo puede haber aprendido
   nuevas reglas que cierran una obligación previamente abierta (*Open*); no
   conviene seguir creyendo en el fallo si la cadena de herramientas ha avanzado.
4. **`clear` manual** — `verum cache-closure clear` elimina todas las
   entradas; útil antes de medir el rendimiento de una compilación desde cero.

## Referencias cruzadas {#cross-references}

- **[Verificación → flujo de trabajo CLI](/es/docs/verification/cli-workflow)**
  — la matriz completa de indicadores del comando `verum verify`, incluida la
  integración de `--closure-cache`.
- **[Arquitectura → compilación incremental](/es/docs/architecture/incremental-compilation)**
  — pipeline más amplio de compilación incremental (caché de compilación, caché de
  VBC, caché de pruebas).
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — cada
  teorema renderizado lleva el mismo hash de clausura para la
  envolvente de reproducibilidad.
