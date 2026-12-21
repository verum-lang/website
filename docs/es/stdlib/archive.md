---
sidebar_position: 5
title: archivo
description: "Cree archivos tar, inspeccione vistas de entrada prestadas y valide flujos de archivo completos y acotados."
status: regression-only
locale: "es"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/es/docs/stdlib/archive"
---

# `core.archive` — Empaquetado de archivos {#core-archive-file-archive-packaging}

Un archivo agrupa entradas nombradas en un único flujo de bytes. La compresión está separada:
`core.archive.tar` lee y escribe bytes tar; `core.compress.mod_gzip.Gzip`
decodifica bytes gzip antes de que esos bytes lleguen al lector tar.

Use `read_archive_strict` para una validación completa de la entrada. Comprueba el entramado y
los límites de recursos antes de devolver las entradas. El invocador debe seguir validando las rutas,
los tipos de entrada y los metadatos de aplicación antes de utilizar un archivo no confiable.

## Crear e inspeccionar un archivo tar {#create-and-inspect-a-tar-archive}

Este programa completo escribe una entrada de archivo binario y la lee de vuelta con límites
explícitos. Ejecútelo con `verum run --tier interpret` en un proyecto.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

El ejemplo ejercita la ejecución en intérprete. No establece soporte nativo AOT
para todas las operaciones de archivo.

## Vistas de entrada prestadas {#borrowed-entry-views}

`TarEntry` almacena sus campos de forma privada. Los accesores toman prestados los valores almacenados;
leer una ruta, tipo o carga útil no requiere copiar la entrada completa.

| Método | Tipo de retorno | Significado |
|---|---|---|
| `path()` | `&Text` | Ruta del archivo, con separadores `/`. |
| `entry_type()` | `&EntryType` | Archivo regular, directorio, enlace u otro tipo tar. |
| `content()` | `&List<Byte>` | Carga útil binaria exacta. |
| `mode()` | `Int` | Bits de modo POSIX. |
| `mtime()` | `Int` | Marca de tiempo de modificación en segundos Unix. |

Mantenga una vista prestada dentro del tiempo de vida de su entrada. Realice una copia explícita
cuando el valor deba sobrevivir a ese propietario. Inspeccione `EntryType.Symlink(target)` y
`EntryType.Hardlink(target)` para leer el destino de un enlace; un enlace no es un archivo regular.

## Constructores y escritura {#constructors-and-writing}

Las siguientes funciones residen en `core.archive.tar` y devuelven `TarEntry`:

| Constructor | Argumentos |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; el modo predeterminado es `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` devuelve `Result<List<Byte>, TarError>` con
bytes tar sin comprimir. No escribe archivos, no comprime el resultado ni otorga
permiso para extraer entradas. Para envolver los bytes tar en gzip, páselos con
un nivel de compresión y un búfer de salida a
[`Gzip.encode`](/es/docs/stdlib/compress).

## Lectura estricta de flujo completo {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` devuelve
`Result<List<TarEntry>, TarReadError>`. Su perfil soportado incluye:

- Cabeceras exactas USTAR y GNU, incluidos números octales no negativos comprobados y números binarios GNU.
- Archivos regulares, directorios, enlaces simbólicos y enlaces duros.
- Extensiones GNU de ruta larga y enlace largo.
- Una cabecera PAX local por entrada, con campos `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` y `mtime` entero. El `size` de PAX controla la carga útil
  física y el relleno de la entrada siguiente.

Las rutas y los metadatos textuales deben ser UTF-8. El lector rechaza NUL incrustado en
valores de extensión, extensiones duplicadas o en conflicto, extensiones huérfanas, PAX
global, archivos dispersos, dispositivos, FIFOs, claves PAX desconocidas y banderas de tipo no soportadas.
Se rechazan los metadatos numéricos negativos o fraccionarios. Se rechazan los números binarios GNU
ambiguos con el bit de signo activado.

Cada carga útil necesita un relleno completo con ceros. El archivo debe terminar con dos bloques
de ceros; cualquier entrada restante debe consistir enteramente en bloques enteros de ceros acotados.
No se devuelve ninguna lista parcial de entradas cuando falla una entrada posterior o un byte final.

### Límites de recursos {#resource-limits}

Cada campo de `TarReadLimits` es público y obligatorio. Todos los límites son
no negativos; cero prohíbe ese recurso. Un archivo vacío válido sigue necesitando al
menos 1024 bytes de entrada para sus dos bloques terminadores.

| Campo | Presupuesto |
|---|---|
| `max_input_bytes` | Total de entrada tar sin comprimir. |
| `max_entries` | Entradas devueltas, excluyendo cabeceras de extensión. |
| `max_entry_bytes` | Bytes de carga útil de una entrada devuelta. |
| `max_total_content_bytes` | Bytes de carga útil combinados de las entradas devueltas. |
| `max_extensions` | Número de cabeceras de extensión. |
| `max_extension_bytes` | Bytes combinados de carga útil de extensiones. |
| `max_text_bytes` | Longitud de un campo textual decodificado. |
| `max_trailing_padding_bytes` | Relleno de ceros tras los bloques finales obligatorios. |

Los fallos de límite devuelven `TarReadError.LimitExceeded(TarReadLimit)` identificando el
presupuesto. Otros errores distinguen cabeceras malformadas, relleno, terminadores,
datos finales y registros de extensión. `TarReadError.Format(TarError)` conserva
el error subyacente de cabecera o numérico; `TarReadError.InvalidLimits` rechaza
un presupuesto negativo.

### Admisión en la aplicación {#application-admission}

La validación estricta de formato no hace que las rutas del archivo sean seguras para su extracción.
Las aplicaciones deben rechazar de forma independiente rutas absolutas, recorridos transversales (`..`), nombres
duplicados y rutas en conflicto de archivo/directorio, y decidir si se permiten
enlaces. Las entradas comprimidas necesitan un límite de expansión separado antes del análisis.
La publicación de cogs también requiere concordancia de suma de comprobación y manifiesto; consulte
[archivos fuente](/es/docs/tooling/cog-packages#source-archive).

### Lector permisivo {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` conserva su
comportamiento permisivo heredado. No es un validador de admisión: no
exige entramado estricto de entrada completa ni implementa el perfil GNU
estricto. `TarFormat.unpack` utiliza este lector; use `read_archive_strict` directamente
cuando se requiera el contrato estricto.

## Protocolo universal de archivos {#universal-archive-protocol}

`core.archive.Archive` define `algorithm()`, `pack(&List<ArchiveEntry>)` y
`unpack(&[Byte])`. Empaquetar devuelve bytes de archivo; desempaquetar devuelve entradas;
ambas operaciones devuelven `Result<…, ArchiveError>`.

`ArchiveEntry` almacena de forma privada una ruta, modo POSIX, tiempo de modificación, tipo y
carga útil binaria. `ArchiveEntryKind` representa archivos regulares, directorios,
enlaces simbólicos y enlaces duros. En el módulo padre, `entry_for_file`,
`entry_for_directory` y `entry_for_symlink` construyen entradas universales.
Sus homólogos en `core.archive.tar` construyen entradas específicas del formato; el
módulo padre también reexporta esos constructores con un prefijo `tar_`.

### Adaptadores TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Función | Resultado |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Las conversiones usan vistas prestadas públicas y constructores públicos. Preservan la ruta,
el modo, el tiempo de modificación, el contenido binario y los destinos de enlace soportados. Los tipos
tar no soportados devuelven `ArchiveError.InvalidEntry`; nunca se reetiquetan como
archivos regulares. `TarFormat.unpack` propaga ese fallo sin devolver una
lista parcial de entradas universales.

El modelo universal no tiene campos UID, GID ni nombre de propietario. Esos campos se pierden
en la conversión; al convertir de vuelta se usan los valores de propietario predeterminados de los constructores tar.
Use `TarEntry` directamente cuando importen los metadatos de propiedad específicos del formato.

### Despacho de algoritmos {#algorithm-dispatch}

`tar_format() -> TarFormat` construye el adaptador tar concreto. La función declarada
`adapter_for(ArchiveAlgorithm)` devuelve `Result<Heap<dyn Archive>, ArchiveError>`;
su coerción genérica de montículo a protocolo no está establecida por los ejemplos de
adaptador concreto y puede fallar en la comprobación estricta de fuentes. Use el adaptador concreto cuando
esa factoría sea rechazada.

| Algoritmo | Etiqueta | Extensiones | Adaptador |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Sin implementar. |
| `Ar` | `ar` | `a`, `ar` | Sin implementar. |
| `Cpio` | `cpio` | `cpio` | Sin implementar. |

`archive_algorithm_tag` y `archive_algorithm_extensions` aceptan
`&ArchiveAlgorithm`; identifican un formato seleccionado sin inspeccionar bytes.
Los adaptadores no disponibles devuelven `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Los errores de formato usan `ArchiveError.Format(Text)`; las entradas no soportadas
usan `ArchiveError.InvalidEntry(Text)`.

## Referencias de implementación {#implementation-references}

- [Fuente de tar y API pública](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Adaptadores universales de archivos](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Controles ejecutables de archivos](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
