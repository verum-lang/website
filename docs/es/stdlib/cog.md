---
sidebar_position: 9
title: cog
description: "APIs de biblioteca de Verum para manifiestos, inspección de archivos compilados, firmas y resolución de dependencias."
status: regression-only
locale: "es"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/es/docs/stdlib/cog"
---

# `core.cog` — Subsistema de herramientas cog {#core-cog-cog-tooling-subsystem}

`core.cog` proporciona APIs de biblioteca de Verum para analizar manifiestos, inspeccionar
archivos `.vbca` compilados, firmar bytes de manifiesto y de código fuente, y resolver dependencias.

La CLI de paquetes del anfitrión utiliza implementaciones en Rust en
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Publica archivos tar de código fuente mediante el
[flujo de trabajo de paquetes](/es/docs/tooling/cog-packages). Estas APIs de biblioteca tienen
esquemas y límites de integración separados; su presencia no establece que un comando de
CLI o servicio de registro los utilice.

## Estructura {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | reexportaciones |
| `manifest.vr` | analizador y formateador de `CogManifest` |
| `archive.vr` | inspección de cabecera `.vbca`, índice de módulos y carga útil |
| `sign.vr` | firmas Ed25519 sobre hashes de manifiesto y de código fuente |
| `resolve.vr` | resolución de dependencias estilo Pubgrub |

## Manifiesto {#manifest}

La tabla de identidad es `[cog]`, no `[package]`, y las dependencias son un
MAPA de nombre a especificación en lugar de una lista que porte su propio nombre. No
existen los campos `build`, `publish` ni `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // la tabla `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // `[meta]` de formato libre
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // expresión SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // p. ej. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// El nombre es la CLAVE DEL MAPA, por lo que la especificación no lo repite, y la
// restricción de versión es opcional porque una fuente path/git/workspace
// lleva su versión de forma implícita.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` analiza TOML en `Result<CogManifest, ManifestError>`;
`parse_value(&value)` acepta un `ConfigValue` existente. `format_text(&manifest)`
devuelve `Result<Text, ManifestError>`, y `format_value(&manifest)` produce un
`ConfigValue`. Los campos obligatorios faltantes devuelven
`ManifestError.MissingField`. `default_features` se rellena a partir de la clave
`"default"` dentro de `[features]`, los valores omitidos o no reconocidos de
`[language].profile` toman por defecto `LanguageProfile.Application`, y
`is_valid_cog_name(&name)` comprueba explícitamente la sintaxis de `CogName`
(`parse_text` no la ejecuta sobre los nombres analizados).

La biblioteca lee `[dev-dependencies]` y `[build-dependencies]`, mientras que el
[manifiesto de la CLI del anfitrión](/es/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
usa guiones bajos. La biblioteca también representa fuentes de registro y de espacio de
trabajo por dependencia que el analizador de dependencias de la CLI rechaza. Trate estos como
esquemas separados al construir herramientas; convertir entre ellos requiere una
validación explícita de cada campo.

Fuente: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato de archivo (`.vbca`) {#archive-format-vbca}

La cabecera de 32 bytes, little-endian, contiene el número mágico `VBCA`, las versiones
mayor y menor, banderas, conteo de módulos, desplazamiento del índice y tamaño del índice. La versión 1.0 almacena
las cargas útiles de módulos entre la cabecera y el índice. Los escritores 1.0 más antiguos dejaban
el tamaño del índice en cero. Los lectores pueden determinar su extensión a partir de la longitud del archivo.

Cada entrada del índice contiene un nombre UTF-8 prefijado con su longitud en bytes de 32 bits,
tres campos sin signo de 64 bits (desplazamiento de carga útil, tamaño almacenado y hash de contenido),
y un conteo de dependencias de 32 bits seguido de índices de módulos de 32 bits.
El escritor calcula el hash del módulo a partir de los primeros ocho bytes del resumen BLAKE3
del módulo original, interpretados como un `UInt64` little-endian.

| Bandera de cabecera | Valor |
| --- | --- |
| Biblioteca estándar | 0x01 |
| Cargas útiles comprimidas | 0x02 |
| Información de depuración | 0x04 |
| Mapa de fuentes | 0x08 |
| Nombres de campos eliminados | 0x10 |
| Nombres de variantes eliminados | 0x20 |
| Restricciones eliminadas | 0x40 |
| Detalles de protocolos eliminados | 0x80 |

`read_header(&bytes)` devuelve `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` valida el índice, incluidos los nombres UTF-8,
nombres duplicados, índices de dependencias y límites de carga útil, devolviendo
`Result<CogArchive, ArchiveError>`. El `CogArchive` resultante expone `header()`
y `sha256()`, el SHA-256 en hexadecimal minúscula de toda la entrada.
`find_module` devuelve `Maybe<&ModuleEntry>`, y `module_bytes` devuelve
`Maybe<&List<Byte>>` tomando prestados sus bytes almacenados, incluido el prefijo
de compresión en un archivo comprimido. `total_payload_size` suma los tamaños
almacenados. Las funciones auxiliares de banderas de cabecera `is_stdlib`,
`is_compressed`, `has_debug_info`, `has_source_map` e `is_stripped` inspeccionan
`ArchiveHeader.flags`.

`dependency_graph` asigna nombres de módulo a los nombres de sus dependencias.
`topological_order` devuelve `Result<List<Text>, Text>` en orden con dependencias
primero e informa de ciclos. La función asíncrona `read_archive(&path)` lee a
través de `core.io.file.read_async`. Los errores de archivo portan su
`StreamError` original en `ArchiveError.IoFailure`, por lo que los invocadores
pueden inspeccionar su `kind()`.

[Lector de Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
y [escritor de archivos](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Firma Ed25519 {#ed25519-signing}

El módulo de firma acepta bytes JSON canónicos de manifiesto y bytes de archivo de
código fuente por separado:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` porta `public_key`, `signature`, `manifest_sha256`,
`source_sha256` y `signed_at`. El mensaje firmado es la concatenación de los
dos resúmenes SHA-256 sin procesar, con el resumen del manifiesto primero. El invocador suministra la
representación JSON canónica; la función de firma no canoniza JSON.
La marca de tiempo se registra en el envoltorio y no forma parte del mensaje firmado.

`verify_cog` recalcula ambos resúmenes, los compara con el envoltorio y comprueba
la firma usando su clave pública. El invocador debe establecer por separado que
esta clave pertenece a un publicador autorizado.
`verify_cog_precomputed_hashes` acepta dos resúmenes `&[Byte; 32]` existentes y
omite calcular el hash de los bytes de entrada; el invocador es responsable de la
procedencia de esos resúmenes. `signing_message` calcula y devuelve la carga útil
de 64 bytes de los dos resúmenes concatenados que firma `sign_cog`.

Estas firmas de biblioteca no son aceptadas por el
[protocolo de publicación de fuentes](/es/docs/tooling/cog-packages#source-archive).

Fuente: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolución de dependencias {#dependency-resolution}

La resolución es asíncrona y obtiene información de paquetes de un
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

El proveedor implementa `list_versions` y `get_dependencies`. También puede
controlar la prioridad de paquetes y la elección de versiones. El solucionador usa rangos de versiones,
propagación de restricciones y explicaciones de conflictos para seleccionar versiones concretas.
No obtiene ni autentica bytes de archivo.

`range_from_constraint(&requirement, available)` recibe el catálogo del proveedor por valor. Devuelve un intervalo unitario para cada precedencia de versión distinta aceptada por `matches_default`. El catálogo puede estar desordenado y contener duplicados. Para un requisito como `1.2.*`, un catálogo que contenga solo `1.2.1` y `1.2.3` produce esos dos puntos. Una publicación posterior de `1.2.2` pasa a ser seleccionable cuando el invocador evalúa el requisito frente al catálogo actualizado. La admisión de versiones preliminares sigue cada alternativa en el requisito analizado.

Su registro `Dependency` contiene únicamente un paquete y un rango de versiones. La activación
de características y la política de dependencias de desarrollo deben gestionarse antes de producir
esas aristas; no se representan en el `Lockfile` devuelto. Este valor de biblioteca
también difiere del esquema del archivo de bloqueo en disco de la CLI del anfitrión.

Fuente: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Estado {#status}

| Archivo | Estado |
|---|---|
| `mod.vr` | **sin documentar** — reexportaciones — sin suite de conformidad aún |
| `manifest.vr` | **solo regresión** — análisis y formateo de manifiestos — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **sin verificar** — lectura de archivos — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **sin verificar** — firma + verificación Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **sin verificar** — resolución dirigida por proveedor; la política de características y aristas de desarrollo son responsabilidad del invocador — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Límites de integración {#integration-boundaries}

Use la [referencia del manifiesto del anfitrión](/es/docs/reference/verum-toml) y los
[comandos de paquetes](/es/docs/tooling/cog-packages) cuando trabaje con la CLI.
Use los tipos y declaraciones fuente de esta biblioteca cuando implemente herramientas de Verum.
Que un analizador, lector de archivos, solucionador o auxiliar de firma supere sus propias
comprobaciones no establece un flujo completo de publicación, instalación y compilación.
