---
sidebar_position: 13
title: Módulos
description: "Documentación de Verum: Módulos."
locale: "es"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/es/docs/language/modules"
---

# Módulos {#modules}

Por defecto, las rutas de módulos de Verum siguen la estructura de directorios:
cada archivo `.vr` es un módulo; cada directorio que contiene `mod.vr` es un
módulo; las importaciones son explícitas con `mount`.

## Archivo = módulo {#file-module}

```
src/
├── main.vr           // módulo `my_cog.main` (entrada de la aplicación)
├── lib.vr            // módulo `my_cog.lib`
├── util.vr           // módulo `my_cog.util`
├── http/
│   ├── mod.vr        // módulo `my_cog.http`
│   ├── client.vr     // módulo `my_cog.http.client`
│   └── server.vr     // módulo `my_cog.http.server`
```

El nombre del *cog* en el manifiesto proporciona el prefijo del espacio de
nombres. Los guiones se convierten en guiones bajos. Un archivo aporta su
nombre base salvo que se llame `mod.vr`, en cuyo caso el directorio contenedor
proporciona la ruta del módulo. La función de entrada se comprueba en el módulo
de su propio archivo, con las mismas reglas de visibilidad que sus hermanos.
[Trabaja con un ejemplo de dos archivos](/es/docs/getting-started/project-structure#mounting-modules).

Defina `my_cog.http` en `src/http.vr` o en `src/http/mod.vr`. Si ambos archivos definen el módulo, `verum check` y `verum run` se detienen con el error `E_MODULE_PATH_COLLISION`. Conserve una sola definición o traslade la otra a una ruta de módulo distinta.

Una declaración `module` explícita y completamente cualificada proporciona el
espacio de nombres declarado del archivo. El archivo de entrada utiliza esta
identidad de forma coherente para las importaciones y la coherencia de
protocolos. No puede reemplazar otro código fuente cargado bajo la misma
identidad de módulo declarada.

La comprobación de tipos del código fuente aplica las mismas reglas para el
código de la biblioteca estándar y el del proyecto. Colocar un archivo bajo
`core/`, incluido un directorio con `mod.vr`, no suprime los errores de tipos ni
acepta métodos y campos sin resolver. Las dependencias deben resolverse a sus
declaraciones antes de poder comprobar sus usos. Una comprobación exitosa de un
archivo fuente no demuestra que se haya compilado y validado todo un archivo de
biblioteca.

## `mount` — importar {#mount-import}

Un `mount` con nombre selecciona declaraciones de un módulo. En un *cog*
llamado `my-project`, `mount my_project.model.{read};` pone la función `read`
del modelo a disposición del invocador. Importar con `mount` una función también
preserva los tipos de su signatura. Esos tipos se resuelven en el archivo que
declara la función, incluso a través de los propios `mount` de ese archivo. Un
tipo con el mismo nombre en el invocador no puede sustituir al tipo de retorno.

Los módulos de usuario reciben un `mount core.prelude.*;` implícito privado.
Esto proporciona nombres como `Result` tanto en el archivo de entrada como en
los módulos del proyecto importados sin reexportarlos. Para desactivar la
importación implícita en un archivo, coloca `@no_implicit_prelude` directamente
sobre su cabecera de módulo:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Los `mount` explícitos siguen aplicándose en ese módulo. Para otros elementos de
biblioteca, importa la declaración desde su módulo propietario con `mount`. Un
comodín (*glob*) como `mount core.*;` solicita las exportaciones de toda la
raíz y puede aumentar sustancialmente el trabajo de compilación.

El verificador empaquetado también puede resolver algunas constantes públicas de
archivo fuera del preludio. Por ejemplo, `fn main() { print(WAL_MAGIC_LE); }` se
comprueba sin necesidad de un `mount`. Utiliza un `mount` con nombre cuando una
dependencia deba ser explícita. Examinar únicamente la lista de `mount` de un
archivo puede pasar por alto estos nombres ambientales.

## Visibilidad {#visibility}

Las constantes asociadas definidas en el código fuente conservan su tipo
declarante y su visibilidad a través de importaciones y enlaces renombrados.
Importar un tipo no expone sus constantes privadas. Un valor local que comparte
el nombre de un tipo tiene precedencia; el acceso a miembros utiliza entonces
ese valor en lugar del constructor del tipo.

Cada [campo de un registro](/es/docs/language/types#field-visibility) tiene su
propia visibilidad. Los alias de tipos y módulos y los valores devueltos por una
fábrica conservan los permisos originales de los campos. Las rutas relativas de
`pub(in path)` parten del módulo que declara el campo.

Los modificadores de visibilidad se aplican a declaraciones individuales.
`public` y `pub` son grafías equivalentes; una declaración sin marcar es
privada. La gramática también acepta formas públicas restringidas: `internal`,
`protected` y `private` explícito.

El comprobador actual de acceso a módulos aplica estas reglas cuando un elemento
exportado llega hasta él:

| Modificador | Regla en el comprobador de acceso a módulos |
|-------------|---------------------------------------------|
| (ninguno) o `private` | Solo el módulo que lo define. |
| `pub(super)` | Solo el módulo padre inmediato; no concede acceso a hermanos ni a ancestros más lejanos. |
| `pub(in path)` | El módulo nombrado y su subárbol. |
| `pub(cog)` | Módulos dentro del mismo *cog*. |
| `public` o `pub` | Cualquier módulo. |
| `internal` | Solo el módulo que lo define en la implementación actual. |
| `protected` | Solo el módulo que lo define en la implementación actual. |

**Limitación de la implementación:** `internal` se analiza sintácticamente como
un modificador distinto, no como un alias de `pub(cog)`. Aunque expresa la
visibilidad prevista dentro del *cog*, el comprobador de módulos no le concede
el mismo acceso que a `pub(cog)`. De forma similar, `protected` no concede
acceso a submódulos ni a tipos implementadores mediante esta comprobación.
Consulta el
[analizador de visibilidad](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
el [modelo de declaraciones](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
y [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="La visibilidad de las importaciones no es uniforme entre rutas del compilador"}

La extracción ordinaria de exportaciones de código fuente preserva las
declaraciones restringidas y sus políticas de acceso. Las importaciones con
nombre y las importaciones directas con comodín aplican esas políticas al módulo
que importa: un auxiliar `public(cog)` está disponible dentro de su *cog* y
permanece inaccesible desde otro *cog*. Importar una función pública no incorpora
las funciones privadas de su módulo al ámbito de nombres sin cualificar del
invocador.

Las bibliotecas compiladas también conservan el ámbito declarado de los tipos
nominales y los alias de tipos. Un hermano bajo `core` puede nombrar un tipo
`public(in core)` mediante su ruta cualificada o importarlo con `mount` bajo un
alias local. Un módulo fuera de `core` recibe un error de visibilidad o de
importación para cualquiera de las dos formas.

El compilador utiliza esta extracción que preserva las declaraciones para las
dependencias de *cogs* en código fuente y el registro de módulos entre archivos.
Una ruta separada de carga de archivos de proyecto coloca declaraciones no
públicas en su tabla de exportación como públicas. En consecuencia, aceptar una
importación a través de una ruta no garantiza que los auxiliares privados
permanezcan ocultos a través de todas las rutas de compilación. Estas son
limitaciones de la implementación actual.

Los límites relevantes son
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
la [carga de dependencias y archivos de proyecto](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
y el [registro entre archivos](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

También existe un mecanismo de respaldo (*fallback*) separado en la resolución
de nombres del
[generador de código](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
una búsqueda cualificada fallida puede enlazar un nombre sin cualificar en su
lugar. Una advertencia `[mount-fallback]` identifica esa ruta. Una llamada exitosa
a través de ella no es prueba de que se haya respetado la ruta de módulo escrita
ni su visibilidad.

:::

## Coherencia de protocolos {#protocol-coherence}

Para cualquier `implement P for T`, al menos uno de `P` o `T` debe estar
definido en el *cog* que proporciona la implementación. Esta es la **regla de
huérfanos**. Sin ella, dos *cogs* podrían proporcionar ambos un
`implement Display for ThirdPartyType`, y para los usuarios posteriores habría
ambigüedad sobre qué instancia invocar.

El `CoherenceChecker` de Verum comprueba cuatro garantías en tiempo de
compilación bajo `[protocols].coherence` (`strict` por defecto, con
`lenient` y `unchecked` disponibles):

1. **Huérfano** — la regla de coubicación `P`/`T` anterior. Actualmente, una
   implementación huérfana no solapada informa una advertencia `[coherence]`
   en lugar de hacer fallar la compilación.
2. **Detección de solapamiento** — dos bloques `implement` que pueden
   aplicarse al mismo tipo concreto sin `@specialize` se rechazan con
   `error<E405>` en el modo `strict` por defecto (y se degradan a advertencias
   en modo `lenient`).
3. **Comprobación de especialización** — un `implement<T: A> P for List<T>` y
   uno más específico `implement<T: A + B> P for List<T>` forman una jerarquía
   bien fundada; los diamantes se marcan.
4. **Detección de conflictos entre *cogs*** — cuando dos *cogs* dependientes
   proporcionan implementaciones, el enlazador marca el conflicto en lugar de
   elegir una silenciosamente.

Si necesitas extender un tipo ajeno con un protocolo ajeno, envuelve el tipo en
un nuevo tipo (*newtype*):

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Reexportaciones {#re-exports}

```verum
public mount .self.internal.Tool;    // hace que `Tool` forme parte de la API de este módulo
public mount .self.util.*;            // reexporta todo lo público de `util`
```

Las reexportaciones te permiten construir una API pública plana a partir de una
estructura interna más profunda.

Una reexportación conserva la identidad nominal original del tipo, incluidos sus
parámetros genéricos. En la compilación de fuentes a VBC, un `mount` de espacio
de nombres o alias de espacio de nombres puede cualificar un tipo expuesto a
través de esa API pública. Renombrar la importación no cambia el tipo ni hace
pública una declaración privada. Un tipo exportado faltante o ambiguo se rechaza
incluso si otro módulo declara el mismo nombre corto. Los metadatos de la
biblioteca preservan el módulo declarante canónico a través de importaciones con
nombre, importaciones con comodín y cadenas de reexportación. Al recargar una
declaración se utilizan esos enlaces en lugar de resolver sus nombres de tipo en
el invocador. Una reexportación explícita sin resolver no puede ser sustituida
por un tipo con el mismo nombre procedente de una segunda importación con
comodín. Las limitaciones de visibilidad específicas del cargador descritas
anteriormente siguen aplicándose.

Un comodín (*glob*) — ya sea importado con `mount` o reexportado — transporta
los tipos, protocolos, constantes y funciones libres públicas del destino:

* `mount core.prelude.*` y luego `range(0, 5)` — funciona;
* `mount core.base.iterator.*` y luego `range(0, 5)` — funciona;
* `mount core.text.format.*` y luego `println_empty()` — funciona.

Las limitaciones de visibilidad específicas del cargador documentadas
anteriormente siguen aplicándose.

## Usar un nombre sin importarlo con `mount` {#using-a-name-without-mounting-it}

Una ruta completamente cualificada es una expresión, por lo que un nombre puede
usarse una vez sin incorporarlo al ámbito en absoluto:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Esta es la misma resolución que realiza `mount`, ejecutada para esa única
ocurrencia: el módulo se carga y el elemento se resuelve exactamente como lo haría
un `mount`, pero el nombre corto **no** queda enlazado después. Escribir
`core.a.b.NAME` una vez no hace visible `NAME` en la línea siguiente — para eso,
impórtalo con `mount`.

Prefiere un `mount` cuando un nombre se utilice más de una vez; la forma
cualificada merece la pena cuando una única referencia forzaría de otro modo una
importación que parecería una dependencia que el archivo realmente no tiene.

Ambas grafías cargan los mismos módulos y compilan en el mismo tiempo, por lo
que la elección tiene que ver únicamente con la legibilidad.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // una función libre, en ámbito gracias al comodín
    let e: Range<Int> = r;    // un tipo, de igual modo
}
```

Los métodos inherentes (`List.push`) no son nombres a nivel de módulo y nunca se
introducen mediante un `mount` — se alcanzan a través de su receptor.

## Elementos a nivel de módulo {#module-level-items}

Los siguientes elementos son válidos en el ámbito de módulo:

- `type T is ...` — definiciones de tipos.
- `fn ...` — funciones.
- `const X: T = v;` — constantes.
- `static X: T = v;` — variables estáticas (requieren `unsafe` para `mut`).
- `implement ...` — implementaciones de protocolos.
- `module M { ... }` — submódulos en línea.
- `extern "C" { ... }` — declaraciones FFI.
- `context ...` — definiciones de contextos.
- `mount ...` — importaciones.
- `public mount ...` — reexportaciones.

## Módulos cíclicos {#cyclic-modules}

El `mount` cíclico está permitido — el compilador resuelve los ciclos mediante
razonamiento sobre el orden de declaración y elaboración diferida. El límite
práctico es que las definiciones de **tipos** cíclicos requieren una indirección
(`Heap<T>` o `Shared<T>`) para romper el ciclo de tamaño infinito:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Cuando un ciclo no puede resolverse, el diagnóstico incluye una lista ordenada de
**estrategias de ruptura** extraídas del grafo de dependencias real:

| Estrategia          | Qué te sugiere hacer el compilador |
|---------------------|------------------------------------|
| `ExtractInterface`  | Extrae un protocolo compartido a un nuevo módulo del que dependan ambos lados. |
| `InvertDependency`  | Pasa una retrollamada o un proveedor en lugar de importar directamente. |
| `LazyInit`          | Difiere la inicialización a un auxiliar de primer uso. |
| `MergeModules`      | Fusiona dos módulos estrechamente acoplados en uno solo. |
| `MoveItems`         | Reubica los elementos conflictivos para romper la arista. |
| `RuntimeDependency` | Acepta el ciclo con despacho en tiempo de ejecución (`dyn` / `@injectable`). |

Las estrategias se clasifican de 1 a 4 según la complejidad de refactorización
(`MoveItems` es 1; `LazyInit` y `MergeModules` son 2; `ExtractInterface` e
`InvertDependency` son 3; `RuntimeDependency` es 4) para que puedas elegir la
opción más económica que encaje.

## Módulos condicionales {#conditional-modules}

Los módulos pueden condicionarse mediante atributos `@cfg`; el cargador omite
los módulos condicionados cuyo predicado se evalúa a falso y no los analiza
sintácticamente en absoluto, manteniendo el grafo de dependencias mínimo.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Úsalo para backends opcionales, código específico de plataforma e
implementaciones específicas de nivel de ejecución sin ruido al estilo IFDEF.

## Perfiles del lenguaje {#language-profiles}

Cada *cog* elige un **perfil** que restringe qué características del lenguaje y
valores predeterminados de verificación se aplican. El perfil se declara bajo
`[language]` en `Verum.toml` (aceptando también el nombre heredado en minúsculas
`verum.toml`) y se propaga a cada módulo del *cog*.

| Perfil        | `unsafe` | Verificación por defecto | Objetivo típico |
|---------------|----------|--------------------------|-----------------|
| `application` | no permitido por defecto | comprobaciones en tiempo de ejecución + refinamientos | servicios, herramientas CLI, aplicaciones |
| `systems`     | permitido | comprobaciones en tiempo de ejecución + refinamientos | asignadores, controladores, motores |
| `research`    | no permitido por defecto | verificación formal habilitada | tipos dependientes, código intensivo en pruebas (`cubical`, `hott`) |

Los objetivos *bare-metal* y sin entorno de ejecución se configuran por separado
mediante ajustes de objetivo/entorno de ejecución y atributos de compilación
condicional como `@cfg(runtime = "embedded")`, en lugar de como un cuarto valor
de perfil `[language]`.

## Carga incremental y en paralelo {#incremental-and-parallel-loading}

El cargador de módulos almacena en caché las fuentes analizadas; el análisis del
compilador rastrea por separado las dependencias entre módulos y los resúmenes
(*hashes*) de elementos. La compilación de la biblioteca estándar puede
comprobar módulos fuente independientes con un grupo acotado de trabajadores,
seleccionado mediante `verum stdlib precompile --threads N`. Cada fuente
seleccionada debe pasar antes de la emisión del archivo, y los diagnósticos
finales conservan el orden de origen.

Se trata de etapas distintas: la carga en paralelo no implica la ejecución en
paralelo de cada pasada del compilador ni una aceleración fija. Consulta
[compilación incremental](/es/docs/architecture/incremental-compilation) para ver
los límites de caché, controles de trabajadores y perfilado.

## La privacidad es por elemento, no por archivo {#privacy-is-by-item-not-by-file}

`public` marca la API exportada prevista de una declaración. El módulo también
debe resolverse y el elemento debe alcanzar su tabla de exportación. Consulta las
[limitaciones de visibilidad](#visibility) para ver las diferencias actuales entre
las importaciones de código fuente y la carga de archivos de proyecto; un
modificador por sí solo no garantiza que toda ruta de acceso cualificada haga
cumplir el mismo límite.

## `cog` — el paquete {#cog-the-package}

Un *cog* es la unidad de distribución. Los *cogs* se describen en `Verum.toml`
(aceptando también el nombre heredado en minúsculas `verum.toml`); consulta
**[Paquetes cog](/es/docs/tooling/cog-packages)** y
**[Referencia de verum.toml](/es/docs/reference/verum-toml)**.

En una ruta cualificada, `cog` comienza en la raíz del paquete actual. Por
ejemplo, `cog.api` nombra a su elemento `api`. Un `cog` sin cualificar en una
expresión de valor lee el enlace local con ese nombre, por lo que `&cog` lo toma
prestado. La misma distinción se aplica a un `super` sin cualificar y a una ruta
que comienza en el módulo padre, como `super.api`.

## Nombres de módulo reservados {#reserved-module-names}

- `core` — la biblioteca estándar integrada.
- `std` — un alias de `core` en tiempo de compilación.
- `meta` — la biblioteca estándar en tiempo de compilación.
- `intrinsics` — intrínsecos del compilador.

Estos nombres no pueden ocultarse por sombreado (*shadowing*).

## Advertencias de sombreado y obsolescencia {#shadowing-and-deprecation-warnings}

| Código | Significado |
|--------|-------------|
| W001 | `PreludeShadowing` — una declaración local sombrea un elemento del preludio con el mismo nombre |
| W002 | `UnusedImport` — la importación no incorpora nada que se utilice |
| W003 | `GlobImportShadowing` — el mismo nombre llega desde dos `mount` con comodín |
| W004 | `DeprecatedItem` — el elemento importado está marcado con `@deprecated` |
| W005 | `SelfShadowing` — una definición sombrea otra del mismo nombre en un ámbito exterior |
| W006 | `ModuleNameCollision` — un nombre de módulo se declara tanto mediante un archivo como en línea |

Cada código puede suprimirse individualmente con `@allow(W0NN)` en el módulo o
elemento infractor.

## Véase también {#see-also}

- **[Herramientas → paquetes cog](/es/docs/tooling/cog-packages)** — cómo se
  asignan los módulos a la unidad de distribución.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** — declaración de
  perfil, puertas de características, sintaxis de dependencias.
- **[Arquitectura → compilación incremental](/es/docs/architecture/incremental-compilation)**
  — la maquinaria de caché y carga en paralelo.
- **[Recetario → añadir verificación](/es/docs/cookbook/adding-verification)**
  — contratos de refinamiento entre módulos.
