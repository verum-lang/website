---
sidebar_position: 10
title: Compilación incremental
description: "Cachés de compilación, límites de invalidación, comprobaciones paralelas de la biblioteca estándar y perfilado."
locale: "es"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/es/docs/architecture/incremental-compilation"
---

# Compilación incremental {#incremental-compilation}

Verum utiliza varias cachés en distintas etapas de la compilación. Un módulo
analizado sintácticamente, un script compilado y un objeto nativo tienen
entradas y condiciones de validez diferentes. Un acierto en una caché no
establece que pueda omitirse el resto de una compilación.

## Inicio rápido {#quick-start}

Ejecute un módulo puro determinista cuya huella de contenido permanece estable en ejecuciones incrementales repetidas de `verum check` / `verum build`:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Límites de las cachés {#cache-boundaries}

| Caché | Trabajo reutilizado | Alcance |
|---|---|---|
| Módulos analizados | Análisis sintáctico del fuente | Estado del cargador de módulos, con hashes de fuente y metadatos de archivo |
| Análisis incremental | Huellas de interfaz insensibles a intervalos (*spans*) y hashes de elementos | Análisis del compilador y LSP; las ediciones limitadas al cuerpo reutilizan comprobaciones en caché de los consumidores y actualizan los intervalos de definición sin volver a comprobar tipos de consumidores sin cambios |
| `CheckCache` persistente de la CLI | Veredictos limpios de `verum check` a nivel de proyecto y diagnósticos de advertencia | `target/.verum-check-cache/v1.bin`, indexado mediante la huella BLAKE3 del proyecto (se desactiva con `VERUM_NO_CHECK_CACHE=1`) |
| Archivo de biblioteca estándar y metadatos `VRMETA2` | Cuerpos compilados de biblioteca y metadatos de tipos `CoreMetadataIndex` fragmentados | Archivo `.vbca` validado más metadatos `VRMETA2` fragmentados sin copia decodificados bajo demanda por módulo de stdlib referenciado |
| Bytecode de script | Compilación completa de script | `verum run` y su cierre de dependencias registrado |
| Objetos nativos | Reducción LLVM y emisión de objetos | Compilaciones AOT repetidas elegibles con las mismas entradas |

Estos mecanismos no forman una caché uniforme por función de VBC, LLVM IR,
archivos objeto y certificados de prueba. La infraestructura de análisis
incremental no garantiza que cada comando omita cada función sin cambios.

## Identidad de la caché {#cache-identity}

Las cachés de bytecode de script, de `CheckCache` persistente y de objetos
nativos incluyen el resumen de contenido del ejecutable del compilador. Un
compilador modificado no puede reutilizar una entrada simplemente porque
coincidan su versión, longitud de archivo y marca de tiempo. Un ejecutable
idéntico copiado a otra ruta conserva la misma identidad de contenido. Los
ejecutables deben permanecer inmutables durante la ejecución.

### `CheckCache` persistente de la CLI {#persistent-cli-checkcache}

`verum check` persiste los veredictos limpios (`0` errores) de comprobación de
proyectos en `target/.verum-check-cache/v1.bin`. La clave de caché BLAKE3 cubre:

- la identidad de contenido del ejecutable del compilador,
- la identidad resuelta de la biblioteca estándar y sus anulaciones de entorno (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- el modo de compilación, el modo de verificación, la tripleta/CPU/características de destino, los indicadores `cfg` y las características del lenguaje,
- los bytes del manifiesto `Verum.toml`, y
- cada entrada ordenada `(module_path, physical_path, content_blake3)` en todos los módulos del proyecto y los cogs de dependencias por ruta local.

Las ejecuciones fallidas nunca se almacenan en caché. Las ejecuciones limpias
que produjeron advertencias serializan esos registros `Diagnostic` y los
reproducen fielmente cuando se produce un acierto de caché. Los errores de E/S
en disco se degradan de forma silenciosa, y establecer `VERUM_NO_CHECK_CACHE=1`
omite la caché por completo.

### Huellas de interfaz insensibles a intervalos y metadatos `VRMETA2` fragmentados {#interface-fingerprinting-and-vrmeta2}

Durante el análisis incremental del IDE y del compilador, las interfaces de
módulo exportadas generan una huella digital independientemente de los
desplazamientos de bytes del código fuente y de los cuerpos de las funciones.
Cuando una edición que afecta únicamente al cuerpo llega a una dependencia, los
consumidores cuya huella de interfaz observada no ha cambiado reutilizan sus
resultados de comprobación de tipos en caché mientras los intervalos de
definición se actualizan en el sitio. Los cambios en firmas exportadas,
definiciones de tipos o reexportaciones invalidan la huella de interfaz y
vuelven a comprobar los consumidores dependientes.

Los metadatos de tipos de la biblioteca estándar se distribuyen en el formato
binario fragmentado `VRMETA2`, abierto mediante `CoreMetadataIndex`. Abrir un
índice `VRMETA2` incrustado o complementario (*sidecar*) decodifica inicialmente
solo el directorio compacto de módulos de nivel superior (sin copia para el
archivo complementario incrustado de lanzamiento) y carga fragmentos individuales
de módulos de forma diferida en la primera importación, evitando la
deserialización completa de la stdlib en comprobaciones en frío o al arrancar
el LSP.

Las claves de script también incluyen los bytes del fuente, los indicadores de
compilación y el esquema del bytecode. La búsqueda comprueba los metadatos
registrados del fuente y de dependencias. Si no se puede leer la identidad
del compilador, no se puede crear la clave del script.

La clave de objeto nativo incluye los bytes del código fuente de entrada, el
resumen del ejecutable del compilador, el resumen del archivo embebido de la
biblioteca estándar seleccionada y los metadatos de declaraciones
correspondientes, así como el destino y la configuración de reducción; de este
modo, los binarios independientes del SDK reutilizan objetos AOT en caché sin
requerir un árbol fuente `core/` adyacente. Una identidad de compilador no
disponible desactiva la reutilización de objetos para esa compilación. La caché
nativa se omite cuando su clave no puede cubrir la compilación, incluidas las
anulaciones explícitas de fuentes de la biblioteca estándar, declaraciones
inyectadas, módulos de proyecto combinados o cogs externos, compilaciones sin un
archivo de biblioteca embebido y modos que requieren salida LLVM en vivo como
LTO o emisión de IR.

La aceptación en caché no sustituye las obligaciones de verificación del
programa. Véase
[almacenamiento en caché de verificación](/es/docs/architecture/verification-pipeline#5-6-caching)
para la ruta de verificación separada.

## Compilación de la biblioteca estándar {#standard-library-compilation}

El precompilador de la biblioteca estándar toma una instantánea de sus
entradas fuente antes de comprobar y emitir un archivo. Su identidad de
productor cubre el cierre local de dependencias de Cargo y las entradas de
compilación admitidas. Los manifiestos de Cargo, el archivo de bloqueo, los
fuentes de dependencias locales y la configuración del compilador participan
en la invalidación. Esto no constituye una afirmación de ejecución hermética
para variables de entorno arbitrarias de scripts de compilación ni para
herramientas nativas externas.

Las comprobaciones independientes sobre código fuente original utilizan un
estado de comprobación de tipos aislado y un grupo acotado de trabajadores.
Todos los módulos seleccionados deben superar la comprobación antes de que
proceda la reducción. Los fallos independientes se recopilan en conjunto; los
diagnósticos finales conservan el orden del código fuente. Una ejecución
fallida no publica su archivo preparado como resultado exitoso.

Desde una copia de trabajo del código fuente de Verum, el presupuesto de
trabajadores puede seleccionarse explícitamente:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` selecciona admisión en serie. Omitir la opción utiliza el valor
predeterminado de paralelismo disponible del compilador. El presupuesto de
trabajadores controla las comprobaciones independientes del código fuente; no
paraleliza todas las fases de generación de código o enlazado. Las
compilaciones automáticas del compilador aceptan el mismo presupuesto mediante
`VERUM_PRECOMPILE_THREADS`.

El archivo se publica con metadatos coincidentes y un recibo del productor. Un
archivo en caché debe coincidir con esas entradas; una compilación exitosa
obsoleta no habilita un árbol de código fuente ni un compilador distinto.
Véase [la referencia de la CLI](/es/docs/tooling/cli) para la producción e
instalación de archivos.

## Herramientas de inspección {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` gestiona la caché de bytecode de scripts, normalmente bajo
`~/.verum/script-cache`. No informa tasas de acierto por función del
compilador ni gestiona la caché de objetos nativos. Los objetos nativos
utilizan el directorio `target/aot-object-cache` del proyecto.

Para investigaciones del compilador, `RUST_LOG=verum_compiler::profile=info`
expone los intervalos registrados de las fases de compilación. Añadir
`verum_compiler::phases::semantic_analysis=debug` identifica las
comprobaciones de código fuente de la biblioteca estándar y sus trabajadores.
Conserve el productor exacto, la instantánea del código fuente, el destino, el
número de trabajadores y el resultado del proceso junto con cualquier medición.

## Interpretación del rendimiento {#interpreting-performance}

Mida por separado las compilaciones limpias, las recompilaciones con caché
caliente y las pasadas de diagnóstico fallidas. Una pasada de admisión fallida
no equivale al tiempo de una compilación completa. Una compilación del
compilador sin optimizar también constituye una medición distinta de un
ejecutable distribuido optimizado.

El número de trabajadores puede mejorar el rendimiento total cuando las
comprobaciones son independientes, al tiempo que incrementa el uso concurrente
de memoria. Compare cargas de trabajo completas bajo las mismas condiciones;
ni un acierto en caché ni una pequeña prueba paralela demuestran una
aceleración universal o determinismo byte a byte para cada compilación nativa.

## Véase también {#see-also}

- [Canalización de compilación](/es/docs/architecture/compilation-pipeline)
- [Rendimiento](/es/docs/guides/performance)
- [Módulos e importaciones](/es/docs/language/modules)
