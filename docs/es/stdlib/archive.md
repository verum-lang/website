---
sidebar_position: 5
title: archivo
description: "Cree y valide archivos tar USTAR/GNU/PAX (core.archive.tar), inspeccione vistas ArchiveEntry y TarEntry, exija lectura estricta acotada y componga con core.compress."
status: partial
status_detail: "La escritura tar USTAR/GNU/PAX, la lectura estricta acotada, los viajes de ida y vuelta universales de Archive/TarFormat y la composición en canalización con gzip están cubiertos bajo el intérprete en core-tests/archive/{tar,mod}; la paridad AOT nativa y los formatos zip/ar/cpio siguen en seguimiento."
locale: "es"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/es/docs/stdlib/archive"
---

# `core.archive` — Empaquetado de archivos {#core-archive-file-archive-packaging}

`core.archive` proporciona empaquetado de archivos multiarchivo en el **Anillo 4 (language-services)**. Separa el empaquetado (`List<Entry> -> List<Byte>`) de la compresión de flujos de bytes ([`core.compress`](/es/docs/stdlib/compress)): `core.archive.tar` lee y escribe flujos tar sin comprimir, y los llamadores envuelven o desenvuelven explícitamente capas gzip o zstd.

Utilice `core.archive.tar.read_archive_strict` con un `TarReadLimits` explícito siempre que lea archivos no confiables. Valida el entramado completo, los límites numéricos, las extensiones y el relleno de ceros antes de devolver cualquier entrada.

## Estructura de módulos {#module-layout}

| Módulo | Exportaciones |
| --- | --- |
| `core.archive` | `public module tar`, protocolo `Archive`, `ArchiveEntry` (y getters), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, constructores universales (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), reexportaciones sin prefijo `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` y reexportaciones de funciones con prefijo `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` y constructores de entradas) desde `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (y getters), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Cómo elegir una API de archivos {#choosing-an-archive-api}

| Necesidad | API | Notas de seguridad y límites |
| --- | --- | --- |
| Leer archivos tar no confiables o suministrados externamente | `read_archive_strict(bytes, &limits)` | Aplica límites explícitos `TarReadLimits` (bytes de entrada, entradas, contenido, extensiones PAX, relleno final) antes de devolver cualquier entrada |
| Leer búferes tar internos confiables | `read_archive(bytes)` | Decodificador de conveniencia sin ajuste personalizado de presupuestos de recursos |
| Escribir archivos tar portables (incluidas rutas largas) | `write_archive(&entries)` | Emite encabezados USTAR con dos bloques terminales de ceros; antepone automáticamente encabezados PAX cuando las rutas superan 155 + 100 bytes |
| Producir o desempaquetar paquetes `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/es/docs/stdlib/compress) (`Gzip` / `Zstd`) | Acote siempre primero la salida descomprimida (`Gzip.decode_single` / `Zstd.decode`) y luego pase los bytes descomprimidos a `read_archive_strict` |
| Escribir canalizaciones de archivado independientes del formato | Protocolo `Archive` + `TarFormat` / `adapter_for` | Usa las abstracciones universales `ArchiveEntry`, `ArchiveEntryKind` y `ArchiveAlgorithm` |

## Inicio rápido: crear y verificar estrictamente un archivo tar {#quick-start}

Este programa completo construye un archivo tar con una entrada binaria y lo valida con `TarReadLimits` explícitos (ejecútelo con `verum run --tier interpret`):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Composición de `core.archive` con `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` mantiene deliberadamente la compresión ortogonal. Para producir y desempaquetar de forma segura un paquete `.tar.gz`, codifique los bytes tar con `core.compress.mod_gzip.Gzip.encode` al escribir, y decodifique con un `Gzip.decode_single` acotado antes de pasar los bytes descomprimidos a `read_archive_strict` al leer:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Sustituya `Gzip.encode` / `Gzip.decode_single` por `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` para producir y verificar paquetes `.tar.zst` con la misma disciplina de acotación en dos etapas.

## `core.archive.tar` — Entradas tar, tipos y escritura {#core-archive-tar-tar-entries-types-and-writing}

### Campos y vistas prestadas de `TarEntry` {#tarentry-borrowed-views}

Los diez campos de `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) son `public`, y `TarEntry` también proporciona métodos de vista prestada para que los llamadores puedan inspeccionar rutas, tipos y cargas binarias por referencia sin copiar:

| Método | Tipo de retorno | Significado |
| --- | --- | --- |
| `path()` | `&Text` | Ruta del archivo usando separadores `/` (sin validar; los llamadores deben normalizar/filtrar antes de extraer a disco). |
| `entry_type()` | `&EntryType` | Archivo regular, directorio, enlace simbólico/duro (con `&Text` destino) o tipo tar especial. |
| `content()` | `&List<Byte>` | Carga útil binaria exacta (no vacía solo para archivos regulares). |
| `mode()` | `Int` | Bits de modo POSIX (por ejemplo `0o644` o `0o755`). |
| `mtime()` | `Int` | Hora de modificación en segundos Unix. |

### `EntryType` y constructores {#entrytype-and-constructors}

`EntryType` tiene nueve variantes (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), asignadas a bytes ASCII `typeflag` canónicos USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) mediante `entry_type_byte(&EntryType) -> Byte`.

| Constructor (`core.archive.tar`) | Firma | Notas |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Archivo regular; fija `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Entrada de directorio con contenido vacío. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Enlace simbólico usando el modo convencional `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Enlace simbólico que preserva un modo POSIX explícito. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Enlace duro que almacena `target` sin acceso al sistema de archivos. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` emite cabeceras USTAR con dos bloques de terminación de 512 bytes en cero. Las rutas que no pueden dividirse en un límite `/` en un prefijo de 155 bytes y un nombre de 100 bytes reciben automáticamente una cabecera extendida PAX local precedente que transporta `path`.

`TarError` (9 variantes, implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Lectura estricta de flujo completo {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` valida todo un búfer tar sin comprimir frente a un perfil y presupuesto de recursos explícitos antes de devolver cualquier entrada.

**Perfil aceptado:**

- Cabeceras exactas USTAR (`"ustar\000"`) y GNU (`"ustar  \0"`) de 512 bytes con sumas de comprobación verificadas y campos numéricos octales o binarios GNU no negativos.
- Archivos regulares (`'0'` / NUL), directorios (`'5'`), enlaces duros (`'1'`) y enlaces simbólicos (`'2'`).
- Extensiones GNU de ruta larga (`'L'`) y enlace largo (`'K'`) (deben terminar con un único NUL y no contener NUL incrustados).
- Como máximo una cabecera PAX local (`'x'`) por entrada, restringida a `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` y `mtime` entero. El `size` PAX rige la carga útil y el relleno de la entrada, nunca el cuerpo propio de una cabecera de extensión.

**Entradas rechazadas:**

- PAX global (`'g'`), archivos dispersos (*sparse*), dispositivos de caracteres/bloques, FIFOs, `typeflag` desconocidos y claves PAX desconocidas.
- Texto no UTF-8, NUL incrustado en extensiones, anulaciones GNU/PAX duplicadas o en conflicto, extensiones huérfanas, entradas no archivo con carga útil distinta de cero, números negativos o fraccionarios y campos binarios GNU con el bit de signo activado.
- Relleno de carga útil distinto de cero, bloques terminadores en cero faltantes o aislados, y datos finales distintos de cero o no alineados a bloque.

### `TarReadLimits`, `TarReadLimit` y `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Cada campo de `TarReadLimits` es público y debe ser no negativo (`0` prohíbe ese recurso; incluso un archivo vacío válido requiere `max_input_bytes >= 1024` para los dos bloques terminadores en cero). `TarReadLimits` implementa `Default` (64 MiB de entrada/contenido total, 10 000 entradas/extensiones, 16 MiB por entrada, 1 MiB de bytes de extensión, 4 KiB de texto, 10 KiB de relleno final), `Clone`, `PartialEq`, `Eq` y `Debug`:

| Campo de `TarReadLimits` | Variante coincidente de `TarReadLimit` | Presupuesto controlado |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Longitud total del búfer de entrada sin comprimir. |
| `max_entries` | `EntryCount` | Entradas devueltas (excluyendo cabeceras de extensión). |
| `max_entry_bytes` | `EntryBytes` | Tamaño de carga útil de cualquier entrada individual devuelta. |
| `max_total_content_bytes` | `TotalContentBytes` | Bytes de carga útil combinados entre todas las entradas devueltas. |
| `max_extensions` | `ExtensionCount` | Número de cabeceras de extensión PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Bytes de carga útil combinados entre todas las cabeceras de extensión. |
| `max_text_bytes` | `TextBytes` | Longitud en bytes de cualquier ruta decodificada, destino de enlace o cadena de propietario. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Bloques de ceros completos permitidos después de los dos bloques finales obligatorios. |

`TarReadLimit` implementa `Clone`, `PartialEq` y `Eq`. `TarReadError` (11 variantes, implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Admisión de aplicación y el lector permisivo {#application-admission-and-the-permissive-reader}

:::caution{title="La validación estricta de formato no equivale a seguridad en extracción"}
`read_archive_strict` valida únicamente el entramado de red y los topes de recursos. Antes de extraer un archivo no confiable a disco, las aplicaciones deben rechazar de forma independiente rutas absolutas, componentes de recorrido `..`, rutas de archivo/directorio duplicadas o en colisión y enlaces simbólicos o duros no deseados, así como acotar la expansión comprimida antes de analizar el tar. Véase [archivos fuente](/es/docs/tooling/cog-packages#source-archive) para las comprobaciones de publicación de Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` conserva el comportamiento permisivo heredado de entramado (tolerando bloques finales faltantes y cabeceras PAX globales sin topes de recursos). `TarFormat.unpack` delega en `read_archive`; llame directamente a `read_archive_strict` siempre que se requiera validación estricta de admisión.

## Protocolo universal `Archive` y `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` define una capa neutral al formato sobre `ArchiveEntry` y el protocolo `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Accesores y constructores de `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` almacena sus campos de forma privada y expone cinco accesores de solo lectura:

| Método | Tipo de retorno | Significado |
| --- | --- | --- |
| `path()` | `&Text` | Ruta de la entrada dentro del archivo. |
| `mode()` | `Int` | Bits de modo POSIX (por ejemplo `0o644`). |
| `mtime()` | `Int` | Hora de modificación en segundos Unix (`0` si no está establecida). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` o `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Bytes de carga útil del archivo (no vacíos para archivos regulares). |

Construya entradas universales con `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (la raíz también reexporta los constructores específicos de tar como `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` y `tar_write_archive`).

### Ejemplo práctico de `Archive` universal {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### Conversión `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Función | Firma | Notas |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Preserva ruta, modo, mtime, contenido y destinos de enlace soportados. Rechaza tipos de dispositivo, FIFO y PAX con `ArchiveError.InvalidEntry`. Descarta `uid`, `gid`, `uname` y `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Reconstruye un `TarEntry` con metadatos de propietario por defecto (`uid/gid = Some(0)`, `uname`/`gname` vacíos). |

### Despacho de algoritmos {#algorithm-dispatch}

`tar_format() -> TarFormat` construye el adaptador tar concreto que implementa `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` devuelve `ArchiveError.UnsupportedAlgorithm` para formatos no implementados; tenga en cuenta que la coerción dinámica `Heap<dyn Archive>` puede fallar la comprobación estática estricta, por lo que prefiera `tar_format()` directamente.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Adaptador concreto |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Sin implementar (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Sin implementar (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Sin implementar (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` y `ArchiveError` implementan `Clone`, `PartialEq` y `Eq`; `TarFormat` implementa `Default`, `Clone` y `Debug`. `ArchiveError` también implementa `Display` y `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — protocolo universal `Archive`, `TarFormat`, `ArchiveEntry`, conversiones, `TarReadLimits.default()` y composición `.tar.gz` cubiertos bajo el intérprete. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — escritor USTAR/GNU/PAX, lector estricto acotado, vistas de entradas y taxonomía de errores cubiertos bajo el intérprete. |

## Véase también {#see-also}

- [`core.compress`](/es/docs/stdlib/compress) — códecs gzip, Brotli, Zstd y LZ4 compuestos alrededor de flujos de archivo.
- [`core.encoding`](/es/docs/stdlib/encoding) — formatos de serialización de datos estructurados.
- [`core.io`](/es/docs/stdlib/io) — primitivas de E/S de flujos de bytes.
- [Archivos fuente de Cog](/es/docs/tooling/cog-packages#source-archive) — estructura de archivos de paquete y comprobaciones de manifiesto.
