---
sidebar_position: 10
title: Compilación incremental
description: "Cachés de compilación, límites de invalidación, comprobaciones paralelas de la biblioteca estándar y perfilado."
locale: "es"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "68f7cdd7f6b7cfa3"
slug: "/es/docs/architecture/incremental-compilation"
---

# Compilación incremental {#incremental-compilation}

Verum utiliza varias cachés en distintas etapas de la compilación. Un módulo
analizado sintácticamente, un script compilado y un objeto nativo tienen
entradas y condiciones de validez diferentes. Un acierto en una caché no
establece que pueda omitirse el resto de una compilación.

## Límites de las cachés {#cache-boundaries}

| Caché | Trabajo reutilizado | Alcance |
|---|---|---|
| Módulos analizados | Análisis sintáctico del fuente | Estado del cargador de módulos, con hashes de fuente y metadatos de archivo |
| Análisis incremental | Dependencias entre módulos y hashes de elementos | Análisis del compilador; distingue cambios de firma de cambios de cuerpo |
| Archivo de biblioteca estándar | Cuerpos y metadatos de biblioteca compilados | Un archivo validado con entradas de fuente y productor coincidentes |
| Bytecode de script | Compilación completa de script | `verum run` y su cierre de dependencias registrado |
| Objetos nativos | Reducción LLVM y emisión de objetos | Compilaciones AOT repetidas elegibles con las mismas entradas |

Estos mecanismos no forman una caché uniforme por función de VBC, LLVM IR,
archivos objeto y certificados de prueba. La infraestructura de análisis
incremental no garantiza que cada comando omita cada función sin cambios.

## Identidad de la caché {#cache-identity}

Las cachés de bytecode de script y de objetos nativos incluyen el resumen de
contenido del ejecutable del compilador. Un compilador modificado no puede
reutilizar una entrada simplemente porque coincidan su versión, longitud de
archivo y marca de tiempo. Un ejecutable idéntico copiado a otra ruta conserva
la misma identidad de contenido. Los ejecutables deben permanecer inmutables
durante la ejecución.

Las claves de script también incluyen los bytes del fuente, los indicadores de
compilación y el esquema del bytecode. La búsqueda comprueba los metadatos
registrados del fuente y de dependencias. Si no se puede leer la identidad
del compilador, no se puede crear la clave del script.

La clave de objeto nativo incluye el contenido del fuente, la biblioteca
estándar en disco seleccionada, el destino y la configuración de reducción.
Una identidad de compilador no disponible desactiva la reutilización de
objetos para esa compilación. La caché nativa se omite cuando su clave no
puede cubrir la compilación, incluidos los módulos de proyecto combinados o
cogs externos, compilaciones sin un archivo de biblioteca embebido y modos que
requieren salida LLVM en vivo como LTO o emisión de IR.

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
