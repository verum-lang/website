---
sidebar_position: 3
title: Paquetes cog
description: "Documentación de Verum: Paquetes cog."
locale: "es"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/es/docs/tooling/cog-packages"
---

# Paquetes cog {#cog-packages}

Un **cog** es la unidad de distribución de paquetes de Verum. La CLI de paquetes publica
archivos fuente y metadatos en un registro HTTP configurado. Los archivos `.vbca`
compilados tienen un [flujo de precompilación](/es/docs/reference/cli-commands#verum-cog-precompile) separado.

El registro de referencia implementa autenticación bearer, admisión de archivos
y registros de lanzamiento inmutables. Los operadores pueden usar el almacenamiento predeterminado en sistema de archivos o seleccionar PostgreSQL.
Para comprobar su cog localmente, ejecute `verum package publish --dry-run`.

Un intérprete de macOS compilado con un archivo de biblioteca estándar anterior puede enlazar su
puerto TCP y aceptar conexiones sin devolver una respuesta HTTP. Antes de
subir un paquete a una instancia autoalojada, envíe una petición no autenticada
`GET /api/v1/cogs/publish`. Una ruta de publicación operativa devuelve
`405 Method Not Allowed` con `Allow: POST`. Esto verifica la ruta HTTP.
Para comprobar la persistencia, publique en un registro de prueba, reinícielo con el mismo
almacenamiento y recupere el lanzamiento por nombre y versión.

Para PostgreSQL, aplique ambas migraciones de esquema del registro en orden, otorgue a su rol
de ejecución `SELECT` e `INSERT` sobre `public.verum_publications` y establezca
`VERUM_REGISTRY_STORAGE=postgres`. La migración de proyección rechaza una tabla heredada
poblada; no inventa metadatos de lanzamiento faltantes.

El adaptador almacena el registro completo y su proyección de nombre, versión e índice
en una sola inserción. Un reintento idéntico debe coincidir con los bytes y la proyección originales;
contenido distinto en la misma coordenada devuelve un conflicto. Las comprobaciones a nivel de PostgreSQL
ejercitan escrituras concurrentes, reversión y recuperación tras un reinicio abrupto.
El adaptador de Verum reconstruido y el flujo HTTP completo de publicación a instalación
aún requieren validación de extremo a extremo. Véase la
[configuración del registro y comandos de prueba](https://github.com/verum-lang/registry/blob/main/README.md).

## Inicio rápido {#quick-start}

Analiza e inspecciona versiones semánticas de paquetes usando `core.base.semver.SemVer`
en correspondencia con las cadenas de versión declaradas en `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Configurar un registro {#configure-a-registry}

Establezca explícitamente la URL base del registro en el archivo `Verum.toml` del proyecto:

```toml
[registry]
index = "https://registry.example.com"
```

Sustituya la URL de ejemplo por la dirección de su registro. Pese al nombre del campo,
esta es la URL base: las operaciones de paquetes añaden `/api/v1` y su punto de enlace.
No incluya `/api/v1` en `index`.

`verum package publish`, `search` e `install` utilizan esta configuración. Un manifiesto
de proyecto inválido provoca un error en lugar de seleccionar silenciosamente otro registro.
Sin una configuración explícita, las operaciones respaldadas por manifiesto y las operaciones sin proyecto usan la
misma base predeterminada, `https://vcogs.io`. Configure una URL cuando use un registro
autoalojado. Seleccionar una dirección predeterminada no garantiza la disponibilidad del servicio.

El [registro local de cogs](/es/docs/tooling/cog-registry) es un catálogo independiente de
manifiestos de verificación, con sus propios comandos `verum cog-registry`.

## Publicación {#publishing}

Ejecute estos comandos desde el proyecto cog:

```bash
verum package publish --dry-run
verum package publish
```

Un simulacro (`--dry-run`) valida el manifiesto y las dependencias de publicación, crea el
archivo de código fuente, calcula su resumen SHA-256 y comprueba los metadatos de publicación
y los límites de tamaño. No sube archivos ni requiere un token de autenticación.
Elimina el archivo temporal después de la validación.

La creación del archivo verifica la finalización del flujo tar, del flujo gzip y del
volcado final de salida. Un error en cualquiera de estas etapas hace fallar el comando antes
de la subida, incluso durante un simulacro.

Una subida real lee `VERUM_REGISTRY_TOKEN` o el archivo de credenciales
(`<config_dir>/verum/credentials`, buscando una línea `token = "..."`) y envía
una petición autenticada con bearer. Suministre el token mediante su shell o la
configuración de secretos de CI. La CLI no tiene subcomando `login`.

La publicación desde un árbol de trabajo Git con cambios sin confirmar se rechaza a menos que
se suministre `--allow-dirty`. Un simulacro permite un árbol sucio. La compilación, las pruebas,
el linting y la compatibilidad con un lanzamiento anterior son comprobaciones separadas; el
comando `publish` no las realiza.

El cliente acepta éxito solo cuando el registro devuelve un recibo JSON cuyo
nombre, versión y suma de verificación del archivo coinciden con la petición. Las redirecciones de publicación se
rechazan. Un recibo coincidente acusa recibo de esos bytes y coordenadas; no
certifica la corrección del código fuente ni demuestra almacenamiento duradero.

### Admisión y lanzamientos inmutables {#admission-and-immutable-releases}

La implementación de referencia de publicación comprueba el resumen del archivo, los flujos gzip
y tar completos, los límites de recursos, las rutas relativas seguras y la concordancia entre el
`Verum.toml` raíz y los metadatos de fuente enviados antes de escribir un lanzamiento.
Las rutas del archivo deben permanecer distintas tras el plegado de mayúsculas/minúsculas ASCII. Por ejemplo,
`Verum.toml` y `verum.toml` no pueden aparecer ambos en un mismo archivo. Un archivo regular
y un directorio no pueden ocupar la misma ruta, incluso cuando una entrada hija
implica a su directorio padre. El registro también rechaza enlaces, flujos
incompletos y metadatos discordantes.

Un registro inmutable almacena el archivo exacto, los metadatos completos, el publicador y
la autoridad autenticados, y una marca temporal del servidor. Un recibo de éxito sigue a la
sincronización de archivos y directorios. Un reintento idéntico del mismo publicador y
autoridad conserva el registro y la marca temporal originales, incluso tras rotación de credenciales
o un reinicio. Una segunda publicación válida con metadatos, bytes de archivo,
publicador o autoridad distintos en el mismo nombre y versión produce un conflicto.
Los registros almacenados ilegibles o corruptos producen un error; nunca se tratan como
lanzamientos ausentes.

### Archivo fuente {#source-archive}

El comando de paquetes crea un archivo tar comprimido con gzip que contiene:

```text
Verum.toml
src/               # archivos del directorio fuente, cuando están presentes
README.md          # primera variante disponible de README, cuando está presente
LICENSE            # primera variante disponible de LICENSE, cuando está presente
```

La entrada del manifiesto es siempre `Verum.toml`, incluso en proyectos que usan el
nombre de archivo heredado en minúsculas. Se rechazan los enlaces simbólicos y los
archivos no regulares en `src/` o en las entradas raíz archivadas. Este comando no
genera bytecode compilado, documentación de API generada ni certificados de prueba.

Los metadatos de publicación contienen identidad, campos descriptivos, dependencias,
características y la suma de verificación SHA-256 de los bytes exactos del archivo. Los límites
predeterminados del cliente son 256 KiB de metadatos serializados y 64 MiB de datos de archivo.

La publicación de fuentes no acepta afirmaciones de firma, prueba, perfil, IPFS ni artefactos
derivados. El comando de paquetes sigue descubriendo automáticamente claves de firma existentes;
si una clave produce una firma, la publicación y su simulacro fallan con un
error de afirmaciones no admitidas. La publicación firmada requiere integración adicional.

## Dependencias {#dependencies}

Las entradas en `[dependencies]` pueden usar un requisito de versión o una declaración detallada:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Los metadatos de publicación proyectan la tabla `[dependencies]` normal; las tablas de dependencias
de desarrollo y compilación permanecen en el manifiesto archivado. Su validación en publicación
y manejo por parte del consumidor aún no están integrados. La publicación preserva
`features`, `optional` y `default-features`, incluidas las
listas vacías explícitas y los valores `false`. `default_features` también se acepta en
el manifiesto. Una dependencia publicada detallada debe contener un requisito de versión explícito
y válido; se permite un `"*"` explícito, pero la ausencia de versión es un
error.

Valide el
[requisito de publicación](/es/docs/reference/verum-toml#version-requirements) con
[`parse_cargo`](/es/docs/stdlib/base#version-requirements). La gramática extendida
de `parse` admite expresiones adicionales. El análisis por sí solo no resuelve ni
instala la dependencia.

Pueden declararse fuentes locales y de Git para el desarrollo:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

El formato de publicación de fuentes no puede representar `path`, `git`, `branch`, `tag`
ni `rev`. La publicación rechaza una dependencia que contenga cualquiera de ellos, incluso cuando
también suministra una versión. Sustituya las fuentes de desarrollo por dependencias de registro
explícitamente antes de publicar; no existe reescritura automática de ruta a versión.

Los campos de dependencia detallados desconocidos son errores durante la carga del manifiesto. Campos
como `ipfs`, `registry`, `package` y `workspace` no son aceptados por el
esquema de dependencias de la CLI.

Preservar las declaraciones de características en los metadatos de publicación no garantiza la
activación completa de características en el consumidor. Las dependencias opcionales, las características
predeterminadas y la unificación transitiva de características aún necesitan integración de extremo a extremo.
Véase la [referencia del manifiesto](/es/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
para el esquema del proyecto.

## Búsqueda e instalación {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Utilice una versión exacta con `--version`. Aunque el argumento se analiza como un
requisito de versión, este comando pasa el texto suministrado al punto de enlace de
versión; no selecciona un lanzamiento coincidente dentro de un rango. Omitir la bandera
utiliza el punto de enlace de última versión del registro.

La instalación obtiene los metadatos y el archivo del registro configurado,
comprueba la suma de verificación del archivo y verifica una firma si los metadatos incluyen una.
Después actualiza la dependencia del proyecto y el archivo de bloqueo. La caché de archivos se encuentra bajo
el directorio de caché del sistema operativo, en `verum/cogs`.

La instalación de un paquete solicitado no garantiza una clausura de dependencias
transitiva resuelta y verificada. Ejecute la compilación y las pruebas del proyecto tras cambiar
sus dependencias; una descarga exitosa por sí sola no equivale a la aceptación de la compilación.

## Modelo de confianza {#trust-model}

Una comparación de sumas de verificación establece concordancia con los metadatos recuperados.
No autentica de forma independiente al publicador. La verificación de firmas, cuando los
metadatos incluyen una firma, es independiente de decidir en qué claves de publicador
confiar. No existe ninguna opción de paquete que exija un publicador confiable o un
nivel de verificación especificado.

Antes de descargar un archivo, la instalación solicita un informe de vulnerabilidades
al registro configurado para el cog y versión seleccionados. Una respuesta HTTP
no exitosa, fallo de transporte, informe mal formado o informe que nombre otro
cog o versión detiene la instalación. Estos fallos ocurren antes de descargar o
almacenar en caché un archivo y antes de modificar el manifiesto o archivo de bloqueo del proyecto.

Un informe válido que contenga avisos produce advertencias y la instalación
continúa. «No known vulnerabilities» se imprime únicamente ante una respuesta exitosa
con un informe válido, coincidente y vacío. Describe el informe del registro;
no garantiza que el paquete sea seguro.

Véase [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
para la validación del informe y
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
para la secuencia de instalación.

## Gestión de dependencias {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` acepta `--version` (con valor predeterminado `"*"` cuando se omite)
y `--dev` o `--build` para seleccionar `[dev_dependencies]` o `[build_dependencies]`
en lugar de `[dependencies]`. `deps remove` elimina únicamente de la tabla
seleccionada cuando se especifica `--dev` o `--build`, o de las tres tablas
cuando no se suministra ninguna de las dos banderas. `deps list` muestra
`[dependencies]` y `[dev_dependencies]` (no `[build_dependencies]`). `deps update`
opera sobre `[dependencies]` y acepta opcionalmente el nombre de un paquete.
Estos comandos no exponen ninguna bandera `--require-verification`.

`deps update` requiere una respuesta exitosa del índice de versiones. Los fallos de red y HTTP,
las respuestas mal formadas y la falta de versiones coincidentes no retiradas (`non-yanked`) son
errores, no una indicación de que las dependencias estén actualizadas. Las lecturas del registro y la
resolución finalizan antes de que el comando escriba el manifiesto o archivo de bloqueo; un fallo
en esta etapa deja ambos archivos sin cambios.

El cliente solicita `GET /api/v1/cogs/{name}/index`, conservando cualquier prefijo de ruta
base configurado y codificando el nombre del cog como un único segmento de ruta. Requiere
HTTP `200`, identidad de paquete coincidente, versiones exactas y sumas de verificación SHA-256 válidas,
y campos completos de características y estado `yank`. Las versiones duplicadas o claves JSON duplicadas, las respuestas
parciales y las redirecciones son errores. La respuesta completa está limitada a 1 MiB
y 1024 versiones; superar cualquiera de los límites falla en lugar de devolver un conjunto de
versiones truncado.

El servidor de referencia aún no proporciona el punto de enlace de índice de versiones necesario para
`deps update`. Publicar un lanzamiento inmutable no garantiza por sí solo
que haya actualizaciones de dependencias disponibles.

## Publicación de espacios de trabajo {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Ejecute estos comandos desde la raíz del espacio de trabajo. Seleccionan `Verum.toml` primero,
con el archivo heredado `verum.toml` como respaldo cuando el archivo canónico está ausente. Un
manifiesto canónico inválido es un error incluso si también existe un archivo heredado válido.
`workspace add` valida el miembro antes de añadir su ruta; `workspace remove`
acepta una ruta de miembro o un nombre de paquete. Ambos persisten los cambios de membresía en el
manifiesto del espacio de trabajo seleccionado.

`workspace exec` ejecuta el comando suministrado secuencialmente en el directorio de cada miembro
declarado. Un manifiesto de miembro faltante o inválido, un comando que no puede iniciarse o
una salida distinta de cero de un proceso hijo hacen fallar al comando global. Aun así se intentan
los demás miembros, por lo que una invocación fallida puede haber completado trabajo en algunos miembros.

Cada invocación de `package publish` aplica sus propias comprobaciones de manifiesto y
dependencias. No reescribe dependencias de miembros ni proporciona un lanzamiento atómico de
múltiples paquetes.

## Referencias de implementación {#implementation-references}

El despacho del ejecutable está en
[`PackageCommands` y `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
El [gestor de paquetes](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
se encarga de la creación e instalación de archivos;
la [proyección de dependencias de publicación](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
la [codificación de peticiones](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
y la [comprobación de recibos](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
definen la frontera de admisión del cliente.

## Véase también {#see-also}

- [Sistema de compilación](/es/docs/tooling/build-system)
- [Referencia del manifiesto](/es/docs/reference/verum-toml)
- [APIs de la biblioteca cog](/es/docs/stdlib/cog)
- [Bytecode VBC](/es/docs/architecture/vbc-bytecode)
