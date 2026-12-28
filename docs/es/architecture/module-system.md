---
sidebar_position: 17
title: "Sistema de módulos"
description: "Cómo cooperan el cargador, el registro, los asignadores de ID, las reglas de palabras clave y la resolución de métodos a lo largo de las compilaciones de Verum."
locale: "es"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/es/docs/architecture/module-system"
---

# Sistema de módulos {#module-system}

El subsistema de módulos es la única fuente de verdad para resolver rutas
punteadas como `core.mesh.xds.resources` en (a) un archivo concreto en disco
y (b) un conjunto estable de elementos exportados visibles para los importadores. Tres
invariantes interrelacionadas deben cumplirse para que esto sea correcto:

1. **Una clave canónica por módulo.** Un archivo fuente dado debe ser
   direccionable mediante exactamente una ruta punteada tras la canonicalización,
   con independencia de la forma de importación que llegó hasta él.
2. **Un `ModuleId` por módulo.** Incluso si múltiples subsistemas
   solicitan de manera independiente resolver el mismo módulo, todos deben coincidir
   en el mismo `ModuleId` numérico.
3. **Un `ModuleRegistry` por compilación.** Puede haber múltiples
   *vistas* sobre el registro (a través de manejadores `Shared<RwLock<…>>`),
   pero el estado detrás de ellas debe ser un único registro autoritativo.

Violar cualquiera de las tres produce la misma clase de síntoma:
advertencias `Conflicting export: 'X' already exported from ModuleId(Y)`
donde el mismo nombre y el mismo archivo fuente aparecen dos veces bajo
IDs diferentes.

## Inicio rápido {#quick-start}

Monta `core.collections.map.Map` explícitamente y ejecuta un contador de palabras autónomo resuelto a través del registro canónico de módulos de Verum:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Los tres subsistemas {#the-three-subsystems}

| Subsistema | Crate | Función |
|------------|-------|---------|
| `ModuleLoader` | `verum_modules` | Encuentra archivos `.vr` en disco, analiza sintácticamente, almacena ASTs en caché |
| `ModuleRegistry` | `verum_modules` | Posee los `ModuleInfo` cargados + asignación de IDs |
| `Session` | `verum_compiler` | Posee el registro autoritativo + asignadores de IDs |

Cada compilación está anclada por una única `Session`. Todo cargador y
todo consumidor aguas abajo (inferencia de tipos, generación de código VBC, verificación)
lee a través de los manejadores de la sesión.

## Canonicalización — garantizando la invariante n.º 1 {#canonicalisation-ensuring-invariant-1}

Un mismo archivo puede aparecer bajo dos rutas punteadas:

- La forma *absoluta* declarada en el código fuente:
  `module core.mesh.xds.resources;`
- La forma *relativa* derivada del sistema de archivos (la raíz del cargador
  es `core/`, por lo que la clave derivada del sistema de archivos es `mesh.xds.resources`).

Ambas deben resolverse a la misma clave. Establecer `cog_name` en
`ModuleLoader` y `ModuleRegistry` garantiza esto: cualquier ruta cuyo
primer segmento coincida con el nombre del cog se canonicaliza eliminando
ese segmento. Tanto `CompilationPipeline::new_core` como `CompilationPipeline::new` fijan
`cog_name = "core"` en el registro de toda la sesión y en cada cargador
derivado de la sesión, de modo que cada cargador aplica la misma
regla de canonicalización.

## Asignación unificada de ID — garantizando las invariantes n.º 2 y n.º 3 {#unified-id-allocation-ensuring-invariants-2-and-3}

La asignación de `FileId` y `ModuleId` pertenece de forma centralizada a `Session`
para que cargadores independientes nunca emitan IDs que colisionen:

- `Session` posee:
  - `next_file_id: Shared<AtomicU32>` — el asignador autoritativo de
    `FileId`.
  - El manejador autoritativo de `ModuleRegistry`, que posee
    `ModuleRegistry::next_id: Shared<AtomicU32>` para la asignación de
    `ModuleId`.
- `ModuleLoader` mantiene contadores `next_file_id` y
  `next_module_id` separados, y acepta asignadores compartidos mediante
  `set_file_id_allocator` y `set_module_id_allocator`.
- `Session::create_module_loader` conecta ambos asignadores compartidos en
  cada cargador que crea.
- `Session::module_id_allocator()` y `Session::file_id_allocator()`
  entregan los manejadores `Shared<AtomicU32>` a cargadores secundarios
  creados en otro lugar (como el `lazy_resolver` de `CompilationPipeline::new`).

La regla práctica: **todo `ModuleLoader` creado durante una
compilación debe construirse mediante
`session.create_module_loader()` o debe adjuntar ambos asignadores
explícitamente mediante los setters**. Llamar a `ModuleLoader::new(path)` de forma
aislada crea contadores privados y viola la invariante n.º 2.

## Un único registro, no un clon — invariante n.º 3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` tiene tipo
`Shared<parking_lot::RwLock<ModuleRegistry>>` — el mismo tipo de manejador
que posee `Session`. `TypeChecker::set_module_registry` clona el
manejador compartido (un incremento del contador de referencias) en lugar de clonar el
contenido del registro, de modo que los módulos cargados de forma diferida y registrados mediante la
sesión resultan inmediatamente visibles para la comprobación de tipos sin
deriva de instantáneas.

## Deduplicación de exportaciones — la otra mitad {#export-deduplication-the-other-half}

Con las invariantes n.º 1–n.º 3 vigentes, `ExportTable::add_export` puede
deduplicar correctamente. Su regla:

- Mismo nombre + misma clase + mismo `source_module` → sin efecto (deduplicación
  de reexportación).
- Mismo nombre + un `Module`, un no-`Module` → gana el no-módulo
  (p. ej. `public module panic;` + `public mount .panic.panic;`).
- Mismo nombre + `Type` frente a `Function` + **mismo** `source_module` →
  una *colisión de espacio de nombres entre variante y tipo* dentro de un mismo módulo.
  Emite un diagnóstico específico:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- En otro caso → conflicto **real**. Un `source_module` distinto con
  el mismo nombre y clase significa que dos módulos realmente diferentes
  exportan el mismo nombre; el ámbito del importador no puede desambiguar. Emite:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Qué no cubre esta regla"}

Lea literalmente la última cláusula: *both sides resolve to the same name in
the **importing scope***. El conflicto se produce cuando un importador sería
ambiguo — no cuando dos módulos simplemente declaran el mismo nombre.

Comprobado en una stdlib de tres módulos donde dos módulos declaran cada uno
`public type S` y un tercero usa el nombre simple sin montar
ninguno: la compilación previa emite **cero** diagnósticos de conflicto de exportación y
se completa. Nada en la capa de declaración objeta.

Lo que ocurre en su lugar sucede una capa más abajo, en la tabla de tipos, y es
silencioso. Esa tabla indexa la identidad por el par *(nombre simple, clase)* — su
propia comprobación de consistencia establece que dos entradas con el mismo nombre y
clase deben compartir un id — por lo que dos registros con el mismo nombre no son un conflicto
allí, sino un tipo registrado dos veces. Qué declaración sobrevive se ha
decidido por reglas distintas para mitades distintas del tipo: el id por
la última reclamación, la disposición de campos por el primer registro. Un módulo
podría recibir su propio constructor emitiendo el número de campos de otro módulo.

Para inspeccionar nombres de tipo repetidos entre módulos de la biblioteca estándar:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

El patrón omite los modificadores de tipo opcionales (`affine`, `linear`, `unique`,
`shared`) antes del nombre del tipo, exige `is` para excluir declaraciones de tipos asociados
de protocolos (`type Item;`) y coincide con un identificador de tipo
en mayúscula inicial.

Una colisión cuyas dos declaraciones no comparten ningún nombre de campo falla ruidosamente en
el sitio de emisión, donde el compilador rehúsa adivinar un desplazamiento de campo
desconocido. Una colisión que comparte un nombre de campo es el subconjunto silencioso,
porque el nombre *sí* está presente en la disposición superviviente en el índice incorrecto.

:::

## Privacidad en el respaldo de recorrido del AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` aplica `Visibility::Public` al
recorrer el AST de un módulo en el respaldo de la tabla de exportaciones. Las declaraciones privadas permanecen
invisibles para los importadores, coincidiendo con la tabla explícita de exportaciones e impidiendo
que las referencias transitivas a tipos privados se filtren en el ámbito de un
importador.

## Resumen de invariantes {#invariant-summary}

| Modo de fallo prevenido | Causa raíz | Mecanismo de aplicación |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` entre IDs distintos | Asignadores de ID paralelos | Contadores unificados de `Session` |
| Mismo archivo registrado dos veces | Prefijo de cog sin canonicalizar | Eliminación de `cog_name` |
| `type not found: Y` al resolver `type X { Y }` importado | Fuga de visibilidad de tipo privado | Recorrido del AST solo público |
| Conjunto de módulos obsoleto en el verificador de tipos tras carga diferida | Instantáneas clonadas del registro | Manejador `RwLock<ModuleRegistry>` compartido |

## Unicidad de nombres de tipos públicos — contrato de la tabla de variantes {#public-type-name-uniqueness-variant-table-contract}

La tabla de constructores de variantes que respalda cada coincidencia de patrones de tipo suma
se indexa por **nombre simple**, no por ruta cualificada. Dos
declaraciones `public type Foo is …` coactivas en la misma configuración de
compilación registran ambas sus variantes bajo la misma clave `Foo`;
el segundo registro oculta silenciosamente las variantes del primero,
manifestándose después como pánicos en tiempo de ejecución *"method `Foo.X` not found"* lejos
del sitio de redeclaración.

Un trinquete (ratchet) en toda la stdlib exige unicidad en todo `core/`.
La comprobación tiene en cuenta `@cfg` — los tipos tras atributos
`@cfg(...)` mutuamente excluyentes (`target_os`, `target_arch`, `runtime`) **no**
colisionan y pueden compartir un nombre simple. Cuando se necesitan realmente
implementaciones paralelas entre variantes de cfg, coloque cada una
tras su propio `@cfg(...)` y reutilice el mismo nombre simple.

Disciplina de nomenclatura usada en `core/` cuando dos implementaciones necesitan
tipos distintos bajo el mismo nombre conceptual:

  * **Prefijo de dominio** en la implementación que es más local /
    menos canónica; la implementación de mayor alcance conserva el
    nombre simple. Ejemplo: `core.database.common.error.DbError` común a todos los
    proveedores conserva `DbError`; la nativa de SQLite en
    `core.database.sqlite.native.l7_api.database` pasa a llamarse
    `SqliteApiDbError`.

  * **Prefijo de proveedor** para protocolos de red (wire protocols): `Pg…` (Postgres),
    `My…` (MySQL). Ejemplo: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Prefijo de capa** para tipos nativos de sqlite:
    `Sqlite…` para la superficie de API de alto nivel (p. ej. `SqliteValue` —
    el tipo celda), `SqliteApi…` para superficies de API de C
    (p. ej. `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` para `sqlite3_stmt_status` / clases de contadores
    (p. ej. `SqliteStatStmtKind`).

  * **Sufijo funcional** para tipos marcadores: `…Mode` para
    marcadores de modo de transacción
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **El nombre canónico** permanece con el tipo de mayor alcance:
    `Frame` → `core.term.render.frame` (Frame de renderizado TUI, central
    en la capa 3 de terminal); `core.database.postgres.wire.frame`
    pasa a llamarse `PgFrame`.

## Palabras clave reservadas y nombres de parámetros {#reserved-keywords-and-parameter-names}

En `grammar/verum.ebnf`, solo **3 palabras clave principales** están reservadas incondicionalmente
en toda la gramática: `let`, `fn` e `is`.

En **posiciones de enlace y parámetro** (`let <name> = ...`, `fn f(<name>: T)`,
y enlaces de patrones), el analizador sintáctico (`verum_fast_parser::pattern`) rechaza
**54 tokens de palabras clave en total**: las **3 palabras clave principales reservadas** (`let`, `fn`,
`is`) más **51 palabras clave adicionales**:

- **45 tokens adicionales rechazados por `is_reserved_keyword_token` con `E071`**:
  palabras clave de flujo de control (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), palabras clave de declaración y modificadores (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), y palabras reservadas por el analizador léxico
  (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Usar cualquiera de estas en una posición de enlace emite un diagnóstico específico:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 tokens con significado fijo no enlazable en posición de patrón**:
  `mut`, `ref`, `true`, `false`, `self` y `Self`.

Las palabras clave contextuales restantes (como `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant` y palabras clave del DSL de pruebas) se
aceptan como identificadores de enlace y parámetro donde no hay ambigüedad. Véase
**[Referencia → Palabras clave](/es/docs/reference/keywords)** para la clasificación completa
de palabras clave.

## Literales de cadena de bytes en patrones {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` está soportado directamente:
el analizador léxico produce `TokenKind::ByteString` y el analizador de patrones lo maneja
en `parse_literal_pattern` y en el despacho de literal-o-rango.

## Desreferenciación automática de punteros inteligentes en destinos de asignación {#smart-pointer-auto-deref-on-assignment-target}

La asignación de campos a través de receptores de puntero inteligente (`g.val = 100` donde
`g: MutexGuard<Inner>`) sigue las mismas reglas de desreferenciación automática que las lecturas de campos.

La rama de campo de `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
recorre la cadena de tipos asociados `Deref.Target` mediante
`protocol_checker.try_find_associated_type(ty, "Target")`
hasta que aparece un tipo con el campo solicitado (o no hay ningún otro `Target`
definido), acotado a 8 saltos. Las declaraciones del protocolo `Deref`/`DerefMut`
de la stdlib son la única fuente de verdad — sin lista fija de punteros
inteligentes. Las cadenas se componen de forma natural: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Ámbito de parámetros de tipo a nivel de método en protocolos {#protocol-method-level-type-param-scoping}

Una declaración de protocolo como

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

tiene dos capas de genéricos en juego cuando se registra una implementación (`impl`):

- parámetros a nivel de impl (p. ej. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parámetros a nivel de método (`B`, `F` en `map`)

Si ambas capas comparten la misma grafía (`F` es un ejemplo habitual),
tres resguardos deben cooperar para mantenerlas estructuralmente distintas:

1. **En el momento del registro del protocolo**, cada genérico a nivel de método se
   enlaza a un `TypeVar` nuevo en un ámbito dedicado. Sin esto,
   `fn map<B, F>` se reduce con `Type::Named("B")` / `Type::Named("F")`
   en lugar de `Type::Var(fresh)` — que entonces no pueden desambiguarse
   de referencias independientes con el mismo nombre en el ámbito de la impl.

2. **`ProtocolMethod.type_param_names`** registra la lista de
   nombres genéricos a nivel de método. Esto no se usa a nivel de formato físico
   de la definición de protocolo en sí, pero se lee durante cualquier
   sustitución posterior en la firma del método.

3. **`lookup_all_protocol_methods`** poda los nombres a nivel de método
   del `subst_map` a nivel de impl antes de llamar a
   `substitute_type_params`. Esto impide que un enlace a nivel de impl
   indexado por `Named` capture una referencia a nivel de método indexada por `Named`
   con la misma grafía.

`generalize_ordered` fue endurecido de forma similar: una nueva variante
`generalize_with_vars` toma directamente la lista ordenada de
`TypeVar`, sin búsqueda basada en nombres, para casos (como
`register_impl_block`) donde el llamador ya posee los `TypeVar` tanto
a nivel de impl como a nivel de método y necesita garantías de
alineación posicional.

### Reordenamiento por alineación posicional {#positional-alignment-reordering}

Cuando una impl declara más parámetros de tipo de los que menciona
`for_type`, los adicionales deben colocarse DESPUÉS de las ranuras de
alineación posicional. Ejemplo:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Orden de declaración: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — solo 2 ranuras.
- `receiver.args.len()` en cualquier sitio de llamada = 2.

Si `scheme.vars` se almacena en orden de declaración, `bind_limit = 2`
enlaza `receiver.args[0]` a `I` y `receiver.args[1]` a `B` —
exactamente al revés: se omite la ranura de `F` y `B` queda contaminado con
el tipo clausura. `Maybe<B>` aflora entonces como
`Maybe<fn(Int) -> Int>` en las llamadas a `.next()`, y el código del usuario
falla con un mensaje engañoso `"expected Int, found fn(Int) -> Int"`.

Solución: en el momento de formación del esquema, particionar los `TypeVar` a nivel de impl
según aparezcan o no en `for_type.free_vars()`:

1. **Primer bloque** — `TypeVar` de la impl DENTRO de `for_type`, en orden de
   declaración. `receiver.args` se enlaza posicionalmente aquí.
2. **Segundo bloque** — `TypeVar` de la impl FUERA de `for_type`. Quedan libres;
   se infieren a partir de restricciones / unificación durante la llamada real.
3. **Tercer bloque** — `TypeVar` a nivel de método (el `<U>` propio del método).

`impl_var_count` almacena el tamaño del primer bloque — de modo que
`bind_limit = impl_var_count` se alinea con `receiver.args.len()`.
Aplicado tanto en la rama Inherent como en la rama Protocol de
`register_impl_block_inner`.

Cobertura de regresión:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — el
reproductor `once_with(|| 5).map(|x| x*10).next()`.

## Receptores de puntero inteligente invocando métodos de protocolo {#smart-pointer-receivers-calling-protocol-methods}

### Cascada de desreferenciación automática al entrar en la resolución de métodos {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` recorre la cadena `Deref.Target`
del receptor (acotada a 8 saltos) antes de ejecutar la búsqueda de
métodos. La cascada se detiene en cuanto el nivel actual posee el
método — de modo que `mutex.lock()` sigue enlazándose a `Mutex`, no al
`T` interno. Cuando un desenvuelto produce un `Type::DynProtocol`
(intrínsecamente sin tamaño conocido), el receptor se envuelve en `&dyn ...`
porque dyn-protocol debe vivir tras una referencia para servir como
un receptor de método válido.

El ayudante `type_or_dyn_has_method` responde estructuralmente «¿posee
este tipo el método aquí?» sin casos especiales para ningún
tipo de puntero inteligente — consulta la tabla de métodos inherentes, el
conjunto de implementaciones de protocolo y (para dyn-protocol) las declaraciones
de protocolo. Sin lista fija de Heap/Shared/MutexGuard: las declaraciones
de tipo asociado `Deref.Target` de la stdlib dirigen la
cascada por completo.

### Búsqueda de métodos de protocolo dinámico {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` ahora maneja
`Type::DynProtocol { bounds }` como receptor de primera clase: cuando
no hay ninguna implementación concreta registrada (como ocurre siempre con un
dyn desnudo), las firmas de métodos se sirven directamente desde el `ProtocolDecl.methods` de cada
protocolo acotado. Esto refleja cómo
`(&dyn Protocol).method(...)` ha despachado siempre; el
tipo dyn-protocol es ahora un ciudadano de primera clase en la ruta de
búsqueda.

### Respaldo de diagnóstico {#diagnostic-fallback}

El despacho directo de `Heap<dyn P>.method()` está completamente conectado mediante
la cascada + resolución posterior a la cascada (abajo). La sugerencia residual
`MethodNotFound` permanece como red de seguridad: cuando una condición previa
impide que la cascada se propague en un sitio de llamada específico,
el usuario obtiene un puntero a la solución alternativa de desreferenciación explícita
en lugar de un silencioso `"no method named …"`:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

En condiciones normales, este diagnóstico ya no se dispara para
`Heap<dyn P>` / `Shared<dyn P>`; su presencia en la salida
indica un fallo en la cascada y debe reportarse.

### Resolución de protocolo dinámico posterior a la cascada {#post-cascade-dyn-protocol-resolution}

La cascada aterriza en `&dyn P` para `Heap<dyn P>` /
`Shared<dyn P>`, pero la rama **temprana** de DynProtocol (que
coincide con receptores `DynProtocol` desnudos) se ejecuta antes de la cascada,
por lo que las formas envueltas de otro modo no la alcanzarían. Una resolución **posterior a la cascada**
refleja la rama temprana:

1. Retirar una capa de referencia (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) de `recv_ty`.
2. Si el tipo resultante es `Type::DynProtocol { bounds, .. }`,
   iterar `bounds` y servir el método desde
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Comprobar tipos de los argumentos y devolver el tipo del método del protocolo.

Combinado con la cascada, esto cierra la cadena completa:

```
Heap<dyn Tracer>       (receptor)
  ↓ Deref.Target       (protocolo stdlib)
dyn Tracer             (sin tamaño fijo — la cascada envuelve)
  ↓ envolver en &
&dyn Tracer            (salida de la cascada)
  ↓ retirar referencia
dyn Tracer             (posterior a la cascada)
  ↓ protocol_checker
Tracer.start_span      ✔ resuelto
```

`type_or_dyn_has_method` retira igualmente una capa de referencia para que
la condición de parada de la cascada coincida con el resolvedor posterior a la
cascada: si `&dyn P` ya posee el método, la cascada se
detiene en lugar de recorrer inútilmente más destinos.

Cobertura de regresión:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` cubre
las tres formas — `Heap<dyn P>`, `Shared<dyn P>` y
`&dyn P` directo.
