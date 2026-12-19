---
title: Sistema de módulos
description: Cómo cooperan el cargador, el registro y los asignadores de identificadores
locale: "es"
canonicalId: "architecture/module-system"
canonicalSha256: "882a7b2788debb5b"
slug: "/es/docs/architecture/module-system"
---

# Sistema de módulos {#module-system}

El subsistema de módulos es la única fuente de verdad para resolver rutas con
puntos como `core.mesh.xds.resources` hacia (a) un archivo concreto en disco y
(b) un conjunto estable de elementos exportados visibles para quienes importan.
Deben cumplirse tres invariantes entrelazados para que esto sea correcto:

1. **Una clave canónica por módulo.** Un archivo fuente determinado debe poder
   direccionarse mediante exactamente una ruta con puntos tras la
   canonicalización, con independencia de qué forma de importación haya llegado
   a él.
2. **Un `ModuleId` por módulo.** Incluso si múltiples subsistemas solicitan de
   forma independiente resolver el mismo módulo, todos deben coincidir en el
   mismo `ModuleId` numérico.
3. **Un `ModuleRegistry` por compilación.** Puede haber múltiples *vistas* del
   registro (mediante manejadores `Shared<RwLock<…>>`), pero el estado detrás
   de ellas debe ser un único registro autoritativo.

Violar cualquiera de los tres produce la misma clase de síntoma: advertencias
del tipo `Conflicting export: 'X' already exported from ModuleId(Y)` en las que
el mismo nombre y el mismo archivo fuente aparecen dos veces bajo
identificadores diferentes.

## Los tres subsistemas {#the-three-subsystems}

| Subsistema | Crate | Función |
|------------|-------|---------|
| `ModuleLoader` | `verum_modules` | Localiza archivos `.vr` en disco, analiza sintácticamente, almacena AST en caché |
| `ModuleRegistry` | `verum_modules` | Posee los `ModuleInfo` cargados + asignación de IDs |
| `Session` | `verum_compiler` | Posee el registro autoritativo + asignadores de IDs |

Cada compilación está anclada por una única `Session`. Todo cargador y todo
consumidor aguas abajo (inferencia de tipos, generación de código VBC,
verificación) lee a través de los manejadores de la sesión.

## Canonicalización — garantía del invariante n.º 1 {#canonicalisation-ensuring-invariant-1}

El mismo archivo puede aparecer bajo dos rutas con puntos:

- La forma *absoluta* declarada en el código fuente:
  `module core.mesh.xds.resources;`
- La forma *relativa* derivada del sistema de archivos (la raíz del cargador
  es `core/`, por lo que la clave derivada del sistema de archivos es
  `mesh.xds.resources`).

Ambas deben resolverse a la misma clave. Esto es lo que hace `cog_name` en
`ModuleLoader` y `ModuleRegistry`: cuando está establecido, cualquier ruta cuyo
primer segmento coincida con el nombre del cog se canonicaliza eliminando ese
segmento. Tanto `Pipeline::new_core` como `Pipeline::new` fijan
`cog_name = "core"` en el registro de toda la sesión y en cada cargador
derivado de la sesión.

Cuando está establecido, tanto el cargador como el registro de toda la sesión
canonicalizan las rutas cuyo primer segmento coincide con el nombre del cog
eliminando ese segmento. `Pipeline::new_core` y `Pipeline::new` fijan `core`
como el nombre del cog de la sesión, de modo que todo cargador derivado de la
sesión ve la misma regla de canonicalización.

## Asignación unificada de IDs — garantía de los invariantes n.º 2 y n.º 3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Antes de la unificación, tres contadores monótonos entregaban valores de
`ModuleId` de forma independiente:

- `Session::next_file_id` (un contador de `FileId` que *también* se usaba para
  `ModuleId` en algunas rutas)
- `ModuleRegistry::next_id`
- `ModuleLoader::next_file_id` (el mismo campo usado como asignador de `FileId`
  *y* de `ModuleId` — un error aparte)

Dado que los tres contadores avanzaban de forma independiente, un `ModuleId`
asignado por uno podía colisionar fácilmente con un `ModuleId` ya en uso por
otro. La solución:

- `Session` posee:
  - `next_file_id: Shared<AtomicU32>` — el asignador autoritativo de `FileId`.
  - Indirectamente, el asignador `ModuleRegistry::next_id: Shared<AtomicU32>`
    (porque `Session` posee el manejador del registro).
- `ModuleLoader` dispone de `set_file_id_allocator` y
  `set_module_id_allocator` — ambos opcionales; cuando están conectados, el
  cargador utiliza el contador compartido en lugar del local.
- `Session::create_module_loader` conecta ambos asignadores en cada cargador
  que crea.
- `Session::module_id_allocator()` y `Session::file_id_allocator()` entregan
  los manejadores `Shared<AtomicU32>` a los cargadores secundarios creados en
  otros lugares (por ejemplo, `lazy_resolver` de `Pipeline::new`).
- `ModuleLoader::next_file_id` se divide en dos campos: `next_file_id`
  (`FileId`) y `next_module_id` (`ModuleId`). La confusión entre ambos era un
  error.

La regla práctica: **todo `ModuleLoader` creado durante una compilación debe
construirse mediante `session.create_module_loader()` O debe tener ambos
asignadores conectados manualmente mediante los setters**. Los cargadores que
hacen trampa con `ModuleLoader::new(path)` por sí solos obtienen sus propios
contadores privados y rompen el invariante n.º 2.

## Un único registro, no un clon — invariante n.º 3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::set_module_registry` solía hacer `.read().clone()` del contenido
del registro de la sesión en un segundo `Shared<ModuleRegistry>`. Las dos
copias divergían: los módulos cargados de forma diferida aterrizaban en el
registro de la sesión, pero la instantánea local del verificador de tipos
conservaba su estado obsoleto.

El campo `TypeChecker::module_registry` es ahora
`Shared<parking_lot::RwLock<ModuleRegistry>>` — el **mismo** tipo y el
**mismo** manejador que posee `Session`. `set_module_registry` solo clona el
manejador (un incremento del recuento de referencias), no el contenido. Tanto
`self.module_registry` como `self.session_registry` apuntan ahora al único
registro autoritativo.

## Deduplicación de exportaciones — la otra mitad {#export-deduplication-the-other-half}

Con los invariantes n.º 1–n.º 3 cumpliéndose, `ExportTable::add_export` puede
deduplicar correctamente. Su regla:

- Mismo nombre + misma clase + mismo `source_module` → sin operación
  (deduplicación de reexportación).
- Mismo nombre + un `Module`, un no-`Module` → gana el no-módulo (por ejemplo,
  `public module panic;` + `public mount .panic.panic;`).
- Mismo nombre + `Type` frente a `Function` + **mismo** `source_module` →
  una *colisión de espacios de nombres variante-frente-a-tipo* dentro de un
  mismo módulo. Emite un diagnóstico específico:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- En caso contrario → conflicto **real**. Distinto `source_module` con el
  mismo nombre y clase significa que dos módulos realmente distintos exportan
  ambos el mismo nombre; el ámbito importador no puede desambiguar. Emite:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Lo que esta regla no cubre"}

Lea la última cláusula literalmente: *ambos lados se resuelven al mismo nombre
en el **ámbito importador***. El conflicto se produce cuando un importador sería
ambiguo — no cuando dos módulos simplemente declaran el mismo nombre.

Comprobado en una stdlib de tres módulos donde dos módulos declaran cada uno
`public type S` y un tercero utiliza el nombre sin cualificar sin montar
ninguno de los dos: la compilación previa emite **cero** diagnósticos de
exportación en conflicto y finaliza. Nada en la capa de declaraciones objeta.

Lo que ocurre en cambio sucede una capa más abajo, en la tabla de tipos, y es
silencioso. Esa tabla indexa la identidad por el par *(nombre simple, clase)*
—su propia comprobación de consistencia establece que dos entradas con el mismo
nombre y clase deben compartir un id— de modo que dos registros con el mismo
nombre no constituyen un conflicto allí, sino un único tipo registrado dos
veces. Qué declaración sobrevive se ha decidido mediante reglas distintas para
distintas mitades del tipo: el id por la última reclamación, la disposición de
campos por el primer registro. Un módulo podría recibir su propio constructor
emitiendo el recuento de campos de otro módulo.

Para inspeccionar nombres de tipo repetidos en los módulos de la biblioteca estándar:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Tres cosas en ese patrón son esenciales, y cada una daba un número erróneo
antes de incorporarse. `type affine SqliteTxScope` coloca un MODIFICADOR entre
la palabra clave y el nombre, por lo que un patrón que toma la palabra
siguiente cuenta `affine` 41 veces. Exigir `is` excluye `type Item;` —un tipo
asociado dentro de un protocolo, no una definición— que de otro modo encabeza
la lista con 326. Y limitar a una inicial mayúscula deja completamente fuera
los modificadores en minúscula.

Así pues, este es el caso común y no un caso extremo. Una colisión cuyas dos
declaraciones no comparten ningún nombre de campo falla ruidosamente en el
sitio de emisión — `FIELD-GUESS-HARD-1` se niega a adivinar un desplazamiento.
Una colisión que comparte un nombre de campo es el subconjunto silencioso,
porque el nombre *sí* está presente en la disposición superviviente, en el
índice incorrecto.

:::

## Privacidad en el respaldo de recorrido de AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` solía recorrer el AST del módulo solo por
coincidencia de nombre, ignorando la visibilidad. Por lo tanto, los tipos
privados se filtraban a importadores cuya tabla de exportaciones no contenía el
elemento, y el importador intentaba entonces resolver las dependencias de tipo
transitivas del tipo privado frente a su propio ámbito (incorrecto) —
produciendo errores engañosos de tipo «type not found: X».

La comprobación ahora respeta `Visibility::Public`: las declaraciones privadas
son invisibles para los importadores, en consonancia con la tabla explícita de
exportaciones.

## Modos de fallo que ya no observamos {#failure-modes-we-no-longer-see}

| Síntoma observado | Causa raíz | Corregido mediante |
|-------------------|------------|--------------------|
| `Conflicting export: 'X' from ModuleId(N)` (múltiples N distintos) | Asignadores de ID paralelos | Contador unificado |
| Mismo archivo registrado dos veces | Fallo de canonicalización de ruta | Eliminación de `cog_name` |
| `type not found: Y` al resolver `type X { Y }` importado | Filtración de tipo privado | Recorrido de AST solo público |
| El verificador de tipos ve un conjunto de módulos obsoleto tras carga diferida | Deriva de clon del registro | Deduplicación de manejador compartido |

## Unicidad de nombres públicos de tipo — contrato de la tabla de variantes {#public-type-name-uniqueness-variant-table-contract}

La tabla de constructores de variantes que respalda cada coincidencia de
patrones de tipo suma está indexada por **nombre simple**, no por ruta
cualificada. Dos declaraciones `public type Foo is …` coactivas en la misma
configuración de compilación registran ambas sus variantes bajo la misma clave
`Foo`; el segundo registro sombrea silenciosamente las variantes del primero,
aflorando más tarde como pánicos en tiempo de ejecución del tipo
*"method `Foo.X` not found"* lejos del sitio de redeclaración.

Un trinquete en toda la biblioteca estándar impone la unicidad a lo largo de
todo `core/`. La comprobación tiene en cuenta `@cfg` — los tipos detrás de
atributos `@cfg(...)` mutuamente excluyentes (`target_os`, `target_arch`,
`runtime`) **no** colisionan y pueden compartir un nombre simple. Cuando se
necesitan genuinamente implementaciones paralelas entre variantes cfg, coloque
cada una detrás de su propio `@cfg(...)` y reutilice el mismo nombre simple.

Disciplina de nomenclatura empleada en `core/` cuando dos implementaciones
necesitan tipos distintos bajo el mismo nombre conceptual:

  * **Prefijo de dominio** para la implementación más local / menos canónica;
    la implementación de mayor alcance conserva el nombre simple. Ejemplo:
    `core.database.common.error.DbError` entre proveedores conserva `DbError`;
    la nativa de SQLite en `core.database.sqlite.native.l7_api.database` pasa
    a llamarse `SqliteApiDbError`.

  * **Prefijo de proveedor** para protocolos de cable (*wire protocols*):
    `Pg…` (Postgres), `My…` (MySQL). Ejemplo: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Prefijo de capa** para tipos nativos de sqlite:
    `Sqlite…` para la superficie de API de alto nivel (por ejemplo,
    `SqliteValue` — el tipo celda), `SqliteApi…` para superficies de API en C
    (por ejemplo, `SqliteApiValue`, `SqliteApiDbError`), `SqliteStat…` para
    `sqlite3_stmt_status` / clases de contadores (por ejemplo,
    `SqliteStatStmtKind`).

  * **Sufijo funcional** para tipos marcadores: `…Mode` para marcadores de
    modo de transacción (`SessionMode`, `TransactionMode`, `StatementMode`).

  * El **nombre canónico** permanece en el tipo de mayor alcance: `Frame` →
    `core.term.render.frame` (Frame de renderizado TUI, central en la capa 3
    de terminal); `core.database.postgres.wire.frame` pasa a ser `PgFrame`.

## Palabras clave reservadas y nombres de parámetros {#reserved-keywords-and-parameter-names}

Antes: usar una palabra clave como nombre de parámetro (`fn f(mount: Text)`,
`fn f(fn: Int)`) producía un error genérico de análisis sintáctico
`expected pattern`.

Ahora el analizador léxico del parser tiene una comprobación central
`is_reserved_keyword_token`; cualquier palabra clave que aparezca donde se
requiere un identificador emite:

> 'mount' cannot be used as an identifier here — rename to
> `mount_` or similar

Verum reserva de forma absoluta solo TRES palabras: `let`, `fn`, `is`
(grammar/verum.ebnf, «Reserved»). Todo lo demás —`type`, `match`, `mount`,
`where`, palabras de flujo de control y el resto de la lista de 109
palabras— es CONTEXTUAL: una palabra clave donde la gramática la espera, un
identificador ordinario en cualquier otro lugar. La comprobación de posición
de identificador del parser rechaza una palabra clave contextual únicamente en
posiciones donde aceptarla sería ambiguo, que es lo que informa el diagnóstico
anterior.

## Literales de cadena de bytes en patrones {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` — anteriormente rompía el
analizador de patrones con `expected pattern`. El analizador léxico ya
producía `TokenKind::ByteString`; el parser ahora lo acepta en
`parse_literal_pattern` y en el despacho literal-o-rango.

## Desreferenciación automática de punteros inteligentes en destino de asignación {#smart-pointer-auto-deref-on-assignment-target}

`g.val = 100` donde `g: MutexGuard<Inner>` solía fallar con «field 'val' not
found in type 'MutexGuard'». El acceso a campo en modo lectura
(`let x: Int = g.val`) ya desreferenciaba receptores de punteros inteligentes;
el modo de asignación no lo hacía.

La rama Field de `check_expr_assignment_target` ahora recorre la cadena
`Deref::Target` mediante `protocol_checker.try_find_associated_type(ty,
"Target")` hasta que aparece un tipo con el campo solicitado (o no se define
ningún otro Target). Acotado a 8 saltos. Las declaraciones de protocolo
`Deref`/`DerefMut` de la stdlib son la única fuente de verdad — ninguna lista
codificada de punteros inteligentes. Las cadenas se componen naturalmente:
`Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Ámbito de parámetros de tipo a nivel de método de protocolo {#protocol-method-level-type-param-scoping}

Una declaración de protocolo como

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
}
```

tiene dos capas de genéricos en juego cuando se registra una implementación:

- parámetros a nivel de impl (por ejemplo, `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parámetros a nivel de método (`B`, `F` en `map`)

Si ambas capas comparten grafía (`F` es un ejemplo habitual), tres guardas
deben cooperar para mantenerlas estructuralmente distintas:

1. **En el momento del registro del protocolo**, cada genérico a nivel de
   método se vincula a una `TypeVar` nueva en un ámbito dedicado. Sin esto,
   `fn map<B, F>` se reduce con `Type::Named("B")` / `Type::Named("F")` en
   lugar de `Type::Var(fresh)` — lo que luego no puede desambiguarse de
   referencias independientes con el mismo nombre en el ámbito de impl.

2. **`ProtocolMethod.type_param_names`** registra la lista de nombres
   genéricos a nivel de método. Esto no se utiliza al nivel de cable de la
   definición del protocolo en sí, pero se lee durante cualquier sustitución
   posterior sobre la signatura del método.

3. **`lookup_all_protocol_methods`** poda los nombres a nivel de método del
   `subst_map` a nivel de impl antes de llamar a `substitute_type_params`. Esto
   evita que un enlace a nivel de impl indexado por Named capture una
   referencia a nivel de método indexada por Named con la misma grafía.

`generalize_ordered` se endureció de forma similar: una nueva variante
`generalize_with_vars` toma directamente la lista ordenada de `TypeVar`s, sin
búsqueda por nombre, para casos (como `register_impl_block`) donde el
invocador ya posee tanto las `TypeVar`s a nivel de impl como las de nivel de
método y requiere garantías de alineación posicional.

### Reordenación de alineación posicional {#positional-alignment-reordering}

Cuando un impl declara más parámetros de tipo de los que menciona `for_type`,
los adicionales deben situarse DESPUÉS de las ranuras de alineación posicional.
Ejemplo:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Orden de declaración: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — solo 2 ranuras.
- `receiver.args.len()` en cualquier punto de llamada = 2.

Si `scheme.vars` se almacena en orden de declaración, `bind_limit = 2` vincula
`receiver.args[0]` a `I` y `receiver.args[1]` a `B` — exactamente al revés:
se salta la ranura de `F` y `B` queda contaminado con el tipo de clausura.
`Maybe<B>` aflora entonces como `Maybe<fn(Int) -> Int>` en las llamadas a
`.next()`, y el código de usuario falla con un engañoso «expected Int, found
fn(Int) -> Int».

Solución: en el momento de formación del esquema, particionar las TypeVars a
nivel de impl según aparezcan o no en `for_type.free_vars()`:

1. **Primer bloque** — TypeVars de impl EN `for_type`, en orden de
   declaración. `receiver.args` se vinculan posicionalmente aquí.
2. **Segundo bloque** — TypeVars de impl NO EN `for_type`. Se dejan libres; se
   infieren a partir de cotas / unificación durante la llamada real.
3. **Tercer bloque** — TypeVars a nivel de método (el `<U>` propio del método).

`impl_var_count` almacena el tamaño del primer bloque — de modo que
`bind_limit = impl_var_count` se alinea con `receiver.args.len()`. Aplicado
tanto en la rama Inherent como en la rama Protocol de
`register_impl_block_inner`.

Cobertura de regresión:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — el reproductor
`once_with(|| 5).map(|x| x*10).next()`.

## Receptores de punteros inteligentes llamando a métodos de protocolo {#smart-pointer-receivers-calling-protocol-methods}

### Cascada de desreferenciación automática en la entrada de resolución de métodos {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` ahora recorre la cadena `Deref::Target` del
receptor (acotada a 8 saltos) antes de ejecutar la búsqueda de métodos. La
cascada se detiene tan pronto como el nivel actual posee el método — de modo que
`mutex.lock()` sigue vinculándose a `Mutex`, no al `T` interior. Cuando un
desenvolvimiento produce un `Type::DynProtocol` (intrínsecamente sin tamaño
conocido), el receptor se envuelve en `&dyn ...` porque dyn-protocol debe vivir
detrás de una referencia para servir como receptor de método válido.

El auxiliar `type_or_dyn_has_method` responde estructuralmente «¿posee este
tipo el método aquí?» sin casos especiales para ningún tipo de puntero
inteligente — consulta la tabla de métodos inherentes, el conjunto de
implementaciones de protocolos y (para dyn-protocol) las declaraciones de
protocolo. Sin lista codificada de Heap/Shared/MutexGuard: las declaraciones
de tipo asociado `Deref::Target` de la stdlib impulsan por completo la cascada.

### Búsqueda de métodos en dyn-protocol {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` ahora gestiona
`Type::DynProtocol { bounds }` como receptor de primera clase: cuando no hay
ninguna implementación concreta registrada (como ocurre siempre para un dyn
desnudo), las signaturas de los métodos se sirven directamente desde el
`ProtocolDecl.methods` de cada protocolo acotado. Esto refleja cómo siempre se
ha despachado `(&dyn Protocol).method(...)`; el tipo dyn-protocol es ahora un
ciudadano de primera clase en la ruta de búsqueda.

### Respaldo diagnóstico {#diagnostic-fallback}

El despacho directo de `Heap<dyn P>.method()` está completamente conectado a
través de la cascada + la resolución poscascada (véase más abajo). La
indicación residual `MethodNotFound` permanece como red de seguridad: cuando una
condición aguas arriba impide que la cascada se propague en un punto de
llamada específico, el usuario obtiene un puntero hacia la solución alternativa
de desreferenciación explícita en lugar de un silencioso «no method named …»:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

En condiciones normales este diagnóstico ya no se dispara para `Heap<dyn P>` /
`Shared<dyn P>`; su presencia en la salida indica un error en la cascada y
debe notificarse.

### Resolución poscascada de dyn-protocol {#post-cascade-dyn-protocol-resolution}

La cascada aterriza en `&dyn P` para `Heap<dyn P>` / `Shared<dyn P>`, pero la
rama **temprana** de DynProtocol (que coincide con receptores `DynProtocol`
desnudos) se ejecuta antes de la cascada, por lo que las formas envueltas la
omitirían de otro modo. Una resolución **poscascada** refleja la rama temprana:

1. Retirar una capa de referencia (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) de `recv_ty`.
2. Si el tipo pelado es `Type::DynProtocol { bounds, .. }`, iterar sobre
   `bounds` y servir el método desde
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Comprobar los tipos de los argumentos y devolver el tipo del método del
   protocolo.

Combinada con la cascada, esto cierra la cadena completa:

```
Heap<dyn Tracer>       (receptor)
  ↓ Deref::Target      (protocolo de stdlib)
dyn Tracer             (sin tamaño — la cascada envuelve)
  ↓ envolver en &
&dyn Tracer            (salida de cascada)
  ↓ retirar referencia
dyn Tracer             (poscascada)
  ↓ protocol_checker
Tracer::start_span     ✔ resuelto
```

`type_or_dyn_has_method` retira igualmente una capa de referencia para que la
condición de parada de la cascada coincida con el resolvedor poscascada: si
`&dyn P` ya posee el método, la cascada se detiene en lugar de recorrer
infructuosamente más objetivos.

Cobertura de regresión:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` cubre las tres
formas — `Heap<dyn P>`, `Shared<dyn P>` y `&dyn P` directo.
