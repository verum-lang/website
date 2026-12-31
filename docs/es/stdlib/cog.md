---
sidebar_position: 9
title: cog
description: "APIs de biblioteca de Verum para manifiestos de cog (verum.toml), inspección de archivos compilados .vbca, envolturas de firma Ed25519 y resolución de dependencias PubGrub."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core.cog.{manifest,sign,resolve} (análisis de manifiestos e ida y vuelta TOML, firma/verificación Ed25519 y descriptores de acceso de CogSignature, y álgebra PubGrub de VersionRange/Term/PartialSolution con Dependency). La decodificación completa de .vbca con read_header y el bucle asíncrono resolve() en el intérprete se siguen por separado, y estas APIs de biblioteca permanecen separadas de las implementaciones en Rust de la CLI del anfitrión."
locale: "es"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/es/docs/stdlib/cog"
---

# `core.cog` — Subsistema de herramientas cog {#core-cog-cog-tooling-subsystem}

**Capa:** Ring 4 (`language-services`) · **Montaje:** `mount core.cog.*;` o por submódulo `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` proporciona APIs de biblioteca en Verum puro para analizar y formatear
manifiestos de cog, inspeccionar archivos de bytecode `.vbca` compilados, crear
y verificar envolturas de firma Ed25519 sobre manifiestos y archivos de código
fuente, y ejecutar un resolvedor de dependencias al estilo de PubGrub.

La CLI de paquetes del anfitrión utiliza implementaciones en Rust en
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
y publica archivos tar de código fuente mediante el
[flujo de trabajo de paquetes](../tooling/cog-packages.md). Estas APIs de
biblioteca tienen esquemas y límites de integración independientes; su presencia
no implica que un comando de la CLI o servicio de registro las invoque
directamente.

## Cómo elegir una API de cog {#choosing-a-cog-api}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Analizar, validar y formatear manifiestos `verum.toml` `[cog]` en Verum puro | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Inspeccionar cabeceras de archivos compilados `.vbca`, tablas de módulos y grafos de dependencias | `ArchiveHeader`, `ModuleEntry`, lectores de `.vbca` | `core.cog.archive` |
| Firmar o verificar envolturas Ed25519 sobre resúmenes SHA-256 de manifiestos y archivos de código fuente | `CogSignature`, auxiliares de firma y verificación | `core.cog.sign` |
| Resolver restricciones de versiones con álgebra de rangos PubGrub y explicaciones de conflictos | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Compilar, probar y publicar paquetes desde la línea de comandos | CLI `verum` del anfitrión ([flujo de trabajo de paquetes](../tooling/cog-packages.md)) | Cadena de herramientas del anfitrión (`verum_cli`) |

## Inicio rápido {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Estructura de módulos {#module-layout}

| Submódulo | Propósito |
| --- | --- |
| `core.cog` (`mod.vr`) | Reexportaciones planas de `manifest`, `archive`, `sign` y `resolve` |
| `core.cog.manifest` | Analizador, validador y formateador TOML/`ConfigValue` de `CogManifest` |
| `core.cog.archive` | Inspección de cabecera `.vbca`, índice de módulos, carga útil y grafo de dependencias |
| `core.cog.sign` | Envolturas de firma Ed25519 sobre resúmenes SHA-256 de manifiesto y archivo de código fuente |
| `core.cog.resolve` | Solver de dependencias PubGrub, álgebra de conjuntos de rangos de versiones y explicaciones de conflictos |

## Manifiesto {#manifest}

La tabla de identidad es `[cog]` (no `[package]`), y las dependencias son mapas
de nombre de paquete a `DependencySpec`. No existe ningún campo de nivel superior
`build`, `publish` ni `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Funciones y errores de manifiesto {#manifest-functions-and-errors}

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Analiza texto TOML mediante `core.configuration.toml` y delega en `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Decodifica una tabla `ConfigValue` existente en `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formatea `CogManifest` como TOML legible (no se conservan comentarios) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serializa `CogManifest` a `ConfigValue` (usa la forma abreviada de cadena para especificaciones de registro canónicas) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Comprueba `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` explícitamente (`parse_text` no lo ejecuta automáticamente) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Devuelve `"application"`, `"systems"` o `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Analiza una etiqueta de perfil (`parse_value` asigna `LanguageProfile.Application` por defecto a etiquetas ausentes o desconocidas) |

| Variante de `ManifestError` | Desencadenante |
| --- | --- |
| `InvalidToml(Text)` | Error de sintaxis o serialización TOML |
| `MissingField(Text)` | Tabla o campo obligatorio ausente (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | El valor tiene un tipo `ConfigValue` incorrecto (`ManifestError` implementa `Display` y `Debug`) |
| `InvalidName(Text)` | Nombre de cog malformado |
| `InvalidVersion(Text)` | Fallo de `SemVer.parse` en `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` inválido en una dependencia |
| `InvalidLanguageProfile(Text)` | Perfil de lenguaje inválido |
| `InvalidDependencySource(Text)` | Fuente de dependencia malformada |
| `InvalidLicense(Text)` | Expresión de licencia SPDX inválida |

Notas sobre la semántica de análisis:

- `default_features` se extrae de la clave `"default"` dentro de `[features]`.
- En especificaciones de dependencias en forma de tabla, la precedencia de fuentes es `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- La biblioteca lee `[dev-dependencies]` y `[build-dependencies]` (con guion), mientras que el [manifiesto de la CLI del anfitrión](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) utiliza guiones bajos y rechaza campos por dependencia de registro o espacio de trabajo. Trate ambos como esquemas distintos al conectar herramientas.

Fuente: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato de archivo (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Un archivo VBCA v1.0 consta de una cabecera de 32 bytes en *little-endian*, cargas
útiles de módulos almacenadas y un índice final de módulos. Cada entrada del índice
almacena una longitud de nombre UTF-8 de 32 bits y los bytes del nombre, tres campos
sin signo de 64 bits (desplazamiento de la carga útil, tamaño almacenado, hash de
contenido — los primeros 8 bytes del resumen BLAKE3 interpretados como `UInt64`
en *little-endian*), y un conteo de dependencias de 32 bits seguido de índices de
módulos de 32 bits. Los escritores v1.0 antiguos dejaban `index_size` en `0`, en
cuyo caso el índice se extiende hasta EOF.

### Constantes e indicadores {#constants-and-flags}

| Constante | Valor | Significado |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Versión mayor de formato admitida |
| `ARCHIVE_VERSION_MINOR` | `0` | Versión menor de formato admitida |
| `ARCHIVE_HEADER_SIZE` | `32` | Tamaño fijo de cabecera en bytes |
| `FLAG_IS_STDLIB` | `0x01` | Archivo de biblioteca estándar |
| `FLAG_COMPRESSED` | `0x02` | Las cargas útiles incluyen entramado de compresión |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Metadatos de depuración incluidos |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Mapa de código fuente incluido |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Nombres de campos de registros eliminados |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Nombres de variantes de tipos suma eliminados |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Restricciones eliminadas |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Detalles de protocolos eliminados |

### Tipos y variantes de error {#types-and-error-variants}

| Tipo | Campos / Métodos |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (SHA-256 hexadecimal en minúsculas de 64 caracteres de todo el archivo) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, método `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Funciones de archivo {#archive-functions}

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Validación económica solo de cabecera (número mágico, versión, límite de conteo de módulos) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Valida el índice completo (UTF-8, nombres duplicados, límites de dependencias, límites de cargas útiles), copia las cargas útiles almacenadas y calcula el SHA-256 del archivo |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Lee el archivo de forma asíncrona mediante `core.io.file.read_async` y decodifica; los errores de E/S afloran en `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Búsqueda lineal por nombre de módulo completamente cualificado |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Toma prestados los bytes de carga útil almacenados (incluido el prefijo de compresión si `FLAG_COMPRESSED` está activo) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Suma `data_size` sobre todas las entradas de módulo |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Resuelve dependencias basadas en índices a nombres de módulos |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Ordenación topológica con dependencias primero; devuelve `Result.Err` nombrando cualquier ciclo |
| Auxiliares de indicadores | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Comprobaciones de máscara de bits sobre `ArchiveHeader.flags` |

Fuente: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) y [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Firma Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` vincula un manifiesto y un archivo de código fuente con una única
firma Ed25519 sobre la concatenación de 64 bytes
`SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Quien llama
suministra la representación JSON canónica; `sign_cog` no canonicaliza JSON. La
marca de tiempo `signed_at` es metadato almacenado en la envoltura y no forma
parte del mensaje firmado.

### Tipos {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privado; clave pública Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // privado; firma Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // privado; SHA-256 del JSON canónico del manifiesto
    source_sha256:   Text { self.len() == 64 },   // privado; SHA-256 del archivo de código fuente
    signed_at:       Rfc3339Time,                 // privado
};
```

`CogSignature` también implementa `Clone` y expone descriptores de acceso de solo lectura `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` y `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implementa `Display` y `Debug`.

| Variante de `CogSignatureError` | Significado |
| --- | --- |
| `InvalidPublicKey(Text)` | Clave hexadecimal con longitud incorrecta o hexadecimal inválido |
| `InvalidSignature(Text)` | Firma hexadecimal con longitud incorrecta o hexadecimal inválido |
| `InvalidManifestHash(Text)` | Resumen de manifiesto malformado |
| `InvalidSourceHash(Text)` | Resumen de código fuente malformado |
| `HashMismatch { public expected, public computed }` | El resumen recalculado o suministrado no coincide con la envoltura |
| `SignatureFailed(Ed25519Error)` | Error subyacente de firma Ed25519 |
| `VerificationFailed` | Falló la verificación criptográfica Ed25519 |
| `EncodingError(Text)` | Error de codificación de la envoltura |

### Funciones {#functions}

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Calcula ambos resúmenes SHA-256, firma su concatenación de 64 bytes y estampa `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Recalcula ambos resúmenes de forma independiente, comprueba `HashMismatch`, decodifica clave/firma hexadecimales y ejecuta verificación Ed25519 estricta |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Verifica la envoltura frente a resúmenes de 32 bytes suministrados por el llamador sin volver a calcular el hash de los bytes de entrada |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Devuelve la carga útil exacta de resúmenes concatenados de 64 bytes firmada por `sign_cog` |

Quien llama debe comprobar de forma independiente la confianza en el publicador comparando `sig.public_key()` con una clave de publicador fijada o de confianza junto con la verificación criptográfica. Estas envolturas de biblioteca son distintas del [protocolo de publicación de código fuente](../tooling/cog-packages.md#source-archive).

Fuente: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolución de dependencias (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implementa un solver asíncrono de restricciones PubGrub:
álgebra canónica de conjuntos de rangos de versiones, términos positivos/negativos,
derivación de incompatibilidades guiada por conflictos con salto hacia atrás
(*backjumping*) y explicaciones estructuradas de conflictos.

### Tipos principales y protocolo {#core-types-and-protocol}

| Tipo | Forma / Variantes | Función |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Identificador opaco de paquete (simple o `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Extremo de intervalo |
| `Interval` | `{ lo: Bound, hi: Bound }` | Único intervalo contiguo de versiones |
| `VersionRange` | `{ public intervals: List<Interval> }` | Lista canónica ordenada de intervalos disjuntos y no adyacentes |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(campos privados)* | Restricción positiva (debe estar en `range`) o negativa (debe estar fuera de `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(campos de variante privados)* | Nodo del árbol de derivación para explicaciones de conflictos legibles por humanos |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(campos privados)* | Cláusula de conflicto (conjunción de términos que no pueden cumplirse simultáneamente) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(campos de variante privados)* | Entrada en la pila de solución parcial |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(campos privados)* | Registro en curso de decisiones del solver y derivaciones por propagación unitaria |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, constructor `Dependency.new(package, constraint)`) | Única arista de dependencia devuelta por un proveedor |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Respuesta del proveedor para `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Fallo del proveedor expuesto dentro de `ResolveError.Provider` |
| `DependencyProvider` | Protocolo: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, predeterminado `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), predeterminado `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (mayor permitida) | Frontera entre la lógica pura del solver y los índices/cachés de paquetes |
| `Lockfile` | Descriptores de acceso `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Mapa transitivo resuelto de paquete a versión (excluyendo la raíz) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Grafo de dependencias insatisfacible o fallo del proveedor |

### Álgebra y funciones del solver {#algebra-and-solver-functions}

| Grupo | Funciones |
| --- | --- |
| Constructores de rango | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Predicados y ops de rango | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Términos | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Incompatibilidades | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Soluciones parciales | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Solver de nivel superior | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` acepta el catálogo del
proveedor por valor (las listas sin ordenar y los duplicados se normalizan) y
produce un intervalo unitario por cada precedencia distinta aceptada por
`matches_default`, preservando las reglas de prelanzamiento por rama.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` transporta únicamente un nombre de paquete y un `VersionRange`: la unificación de características y el filtrado de dependencias de desarrollo deben ser aplicados por quien llama antes de generar aristas, y `Lockfile` no obtiene ni verifica bytes de archivos.

Fuente: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (reexportaciones paraguas de submódulos verificados) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) y [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — constantes de formato binario, indicadores y `IoFailure`/`io_error_kind` cubiertos; la decodificación completa de `.vbca` con `read_header` en el intérprete se sigue por separado |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` y `Dependency` cubiertos; el bucle asíncrono `resolve()` en el intérprete se sigue por separado |

## Límites de integración {#integration-boundaries}

Utilice la [referencia de manifiesto del anfitrión](../reference/verum-toml.md) y
los [comandos de paquetes](../tooling/cog-packages.md) al operar la CLI `verum`.
Utilice `core.cog` al construir herramientas, registros o validadores nativos de
Verum. Superar comprobaciones unitarias en un analizador, lector de archivos,
auxiliar de firma o resolvedor individual no establece un flujo completo de
publicación, instalación y compilación de extremo a extremo.

## Véase también {#see-also}

- [Referencia de manifiesto cog (`verum.toml`)](../reference/verum-toml.md) — esquema de manifiesto de la CLI del anfitrión.
- [Paquetes cog](../tooling/cog-packages.md) — flujo de trabajo de publicación e instalación mediante CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` y adaptador TOML utilizados por `core.cog.manifest`.
- [`core.security`](./security.md) — primitivas Ed25519 utilizadas por `core.cog.sign`.
- [`core.hash`](./hash.md) — hash SHA-256 utilizado por `core.cog.archive` y `core.cog.sign`.
