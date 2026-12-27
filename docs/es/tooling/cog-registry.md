---
sidebar_position: 21
title: Registro local de manifiestos cog
description: "Documentación de Verum: Registro local de manifiestos cog."
locale: "es"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/es/docs/tooling/cog-registry"
---

# Registro local de manifiestos cog {#local-cog-manifest-registry}

`verum cog-registry` almacena y busca manifiestos JSON para contenido de
matemáticas verificadas en directorios locales. Cada manifiesto describe un cog, sus dependencias
declaradas, una envolvente de reproducibilidad, atestaciones y etiquetas de descubrimiento.

Para publicar paquetes fuente en un registro de red y gestionar dependencias de
proyecto, utilice los [comandos de paquetes cog](/es/docs/tooling/cog-packages).
El catálogo local de manifiestos tiene su propio formato JSON y almacenamiento. No
sube archivos fuente, no instala dependencias ni verifica una clausura de dependencias.

## Inicio rápido {#quick-start}

Compara versiones publicadas de cogs usando el ordenamiento de `core.base.semver.SemVer` para
verificar la compatibilidad entre actualizaciones menores:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Qué verifican los comandos {#what-the-commands-verify}

`publish` y `verify` comprueban que el hash de cadena registrado de la envolvente puede
recalcularse a partir de sus tres cadenas hash componentes. No recalculan esos
hashes componentes a partir de archivos fuente, entornos de compilación ni artefactos compilados.
Por lo tanto, una envolvente consistente establece una relación interna entre
valores almacenados, sin demostrar reproducibilidad ni corrección matemática.

Las atestaciones se almacenan como metadatos suministrados. La CLI puede informar o filtrar por
tipo de atestación, pero no autentica firmantes, no verifica firmas Ed25519,
no ejecuta comprobación de pruebas ni reproduce certificados. Un manifiesto sin atestaciones puede
superar tanto `publish` como `verify`.

## Comandos y almacenamiento {#commands-and-storage}

Todos los subcomandos aceptan `--output plain|json|markdown`; el valor predeterminado es `plain`.
La siguiente es la sintaxis de comandos, con argumentos opcionales entre corchetes:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` selecciona un directorio del sistema de archivos. Sin él, la CLI busca en el directorio
actual y sus ancestros el archivo `Verum.toml`, aceptando el heredado `verum.toml`, y
utiliza `<project>/target/.verum_cache/cog-registry`. Fuera de un proyecto, suministre una
raíz explícita. Abrir una raíz crea el directorio si no existe,
incluyendo para los comandos `lookup` y `mirror`.

`--registry-id` tiene como valor predeterminado `local`. Etiqueta el registro local; no
selecciona un servicio de red, no autentica a un publicador ni cambia la ruta de almacenamiento.
Los manifiestos se almacenan bajo `<root>/<sanitized-name>/<version>.json`, donde
los caracteres distintos de alfanuméricos ASCII, `.`, `-` y `_` se reemplazan por `_`.

`--version` acepta `major.minor.patch` con un sufijo opcional no vacío `-prerelease`.
Los tres componentes numéricos deben caber en enteros sin signo de 32 bits. Estos
comandos reciben una versión exacta, no un rango de versiones de dependencia.

### `publish` {#publish}

Lee un archivo JSON `CogManifest` y lo almacena bajo la raíz seleccionada:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

El comando rechaza una envolvente inconsistente. Si se encuentra un manifiesto existente
en la misma ruta de almacenamiento, un hash de cadena distinto produce `VersionConflict` y
una salida distinta de cero. El mismo hash de cadena se acepta sin cambios: deja intacto el
manifiesto almacenado, incluidos su descripción, etiquetas y atestaciones.

Esta comparación atañe al hash de envolvente registrado. No compara archivos fuente
ni calcula el hash de todo el manifiesto, y los archivos JSON siguen siendo archivos ordinarios editables
en disco. `publish` no resuelve ni valida las dependencias declaradas.

### `lookup` {#lookup}

Lee el manifiesto para un nombre y versión exactos:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Una entrada faltante, archivo ilegible o JSON inválido produce una salida distinta de cero.
La salida JSON exitosa es un resultado de búsqueda con `"kind": "Found"` y un `"manifest"`
anidado, en lugar de un manifiesto plano adecuado para `publish --manifest`.
`lookup` no requiere una envolvente válida ni comprueba que el nombre y la
versión almacenados coincidan con la ruta solicitada.

### `search` {#search}

Combina cualquiera de los filtros opcionales. Cada filtro suministrado debe coincidir:

| Opción | Coincidencia |
|---|---|
| `--name` | Subcadena sensible a mayúsculas del nombre del manifiesto |
| `--paper-doi` | Entrada exacta en `tags.paper_doi` |
| `--framework` | Entrada exacta en `tags.framework_lineage` |
| `--theorem` | Entrada exacta en `tags.theorem_catalogue` |
| `--require-attestation` | Presencia del tipo de atestación especificado |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Sin filtros, `search` lista los manifiestos que puede leer. Las entradas ilegibles o mal formadas
se omiten. La búsqueda es una operación de descubrimiento: una coincidencia no establece la
validez de la envolvente ni la veracidad de una atestación.

### `verify` {#verify}

Recalcula el hash de cadena e informa qué tipos de atestación están presentes:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

El comando falla si `lookup` falla o la envolvente es inconsistente. Las atestaciones
faltantes no hacen que falle. Los valores de `attestations` en JSON son booleanos de
presencia, no resultados de verificación de firmas ni de comprobación de pruebas.

### `consensus` {#consensus}

Compara los hashes de cadena registrados entre raíces de directorios locales. Suministre al menos un
`--mirror`; cada uno es una ruta del sistema de archivos, no una URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

La CLI usa la política predeterminada de la biblioteca, que compara solo manifiestos devueltos
como `Found`. Su resultado tiene estas fronteras:

| Resultados de búsqueda en espejos | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Todos los manifiestos encontrados llevan el mismo hash de cadena | `true` | Ese hash |
| Los manifiestos encontrados llevan hashes de cadena distintos | `false` | `null` |
| No se encuentra ningún manifiesto | `true` | `null` |

`NotFound` y los errores de búsqueda por espejo no rompen el acuerdo entre manifiestos
encontrados. Una raíz que no pueda abrirse hace fallar el comando antes de la comparación.
El comando devuelve un código de salida distinto de cero cuando `consensus` es falso, pero incluso una búsqueda
donde faltan todos puede terminar con éxito. Inspeccione `per_mirror` y exija los resultados `Found`
esperados antes de tratar la salida como evidencia de disponibilidad.

La comparación no comprueba la validez de la envolvente, la identidad de nombre/versión almacenada,
las firmas ni un número mínimo de espejos exitosos. Los hashes coincidentes por sí solos no
demuestran que cada espejo tenga el paquete ni que su contenido sea confiable.
No existen banderas en la CLI para un quórum ni para claves de publicadores confiables.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Crea una muestra en memoria e imprime su resultado de búsqueda. No se escribe nada en ninguna
raíz de registro local. La muestra utiliza contenido sintético y datos de atestación de marcador de
posición; es una demostración de metadatos. Al igual que en `lookup`, el JSON envuelve el manifiesto
dentro de un resultado `Found`.

## Envolvente de reproducibilidad {#reproducibility-envelope}

El productor suministra los bytes representados por `input_hash`, `build_env_hash`
y `output_hash`. Estos campos están pensados para describir las entradas, el entorno de
compilación y las salidas respectivamente. El auxiliar `CogReproEnvelope::compute` de la biblioteca
calcula el hash de cada secuencia de bytes suministrada con BLAKE3 y codifica el resultado en
hexadecimal minúscula. No descubre archivos ni ensambla un registro de la cadena de herramientas.

El hash de cadena se calcula sobre las cadenas componentes UTF-8 con separadores de
salto de línea y sin salto de línea final:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

La comprobación de envolvente de la CLI aplica esta fórmula a las cadenas del manifiesto.
No valida por separado su formato hexadecimal ni recalcula sus
bytes subyacentes. Otros campos del manifiesto, incluidas las dependencias y atestaciones,
no se incluyen directamente en esta fórmula.

## JSON del manifiesto {#manifest-json}

Esta es la estructura del manifiesto, con marcadores de posición ilustrativos para hashes y firmas.
Sustitúyalos por valores generados para su contenido antes de usar el archivo con
`publish`.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Las marcas temporales son segundos Unix suministrados en el manifiesto. Las restricciones de dependencias
son cadenas almacenadas; ningún comando de esta familia las resuelve, recorre dependencias
ni comprueba una clausura de dependencias.

### Tipos de atestación {#attestation-kinds}

Los nombres de tipo aceptados describen la evidencia declarada por el publicador:

| Tipo | Categoría de evidencia declarada |
|---|---|
| `verified_ci` | Verificación en CI |
| `honesty` | Auditoría de honestidad de pruebas |
| `coord` | Consistencia entre verificación y anotaciones de marco |
| `cross_format` | Verificación entre formatos o comprobaciones de exportación |
| `framework_soundness` | Auditoría de solidez del marco |

El tipo, la etiqueta de firmante, la firma y la marca temporal son valores almacenados. Publicar
uno de estos registros no ejecuta la auditoría nombrada. El filtro de búsqueda `--require-attestation`
comprueba únicamente el tipo.

Para llamadores que integran la biblioteca Rust, `sign_attestation` y
`verify_attestation` proporcionan operaciones Ed25519 con claves suministradas explícitamente.
`MultiMirrorClient::lookup_with_consensus_policy` también acepta requisitos explícitos de quórum,
identidad y claves de atestación. Estas son APIs de biblioteca separadas;
los comandos de la CLI anteriores no habilitan esas comprobaciones.

## Herramientas relacionadas e implementación {#related-tools-and-implementation}

- [Paquetes cog](/es/docs/tooling/cog-packages) describe los comandos de paquetes fuente y las
  dependencias de proyecto.
- [Inspección de certificados SMT](/es/docs/tooling/cert-replay) documenta herramientas
  independientes de inspección de certificados; el catálogo local de manifiestos no las invoca.
- Los [manejadores de la CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  definen la validación de comandos, la salida y el comportamiento de códigos de salida.
- La [biblioteca del registro](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  define `CogManifest`, el cálculo de envolventes, el almacenamiento local y las políticas de espejos.
