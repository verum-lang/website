---
sidebar_position: 28
title: Tipos de capacidad
description: "Atenuación de capacidades con seguridad de tipos mediante T with [Read, Write, ...]."
locale: "es"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/es/docs/language/capability-types"
---

# Tipos de capacidad {#capability-types}

Verum tiene dos mecanismos complementarios de inyección de dependencias:

- **Contextos** (`using [Database, Logger]`) — *qué* recursos necesita una
  función.
- **Capacidades** (`Database with [Read]`) — *qué* se le permite
  hacer a una función con un recurso que ya posee.

Los tipos de capacidad restringen la API efectiva de un tipo a nivel de tipos,
antes de cualquier sitio de llamada. Un `Database with [Read]` **no puede** llamar a
`.write(...)` — no por una comprobación en tiempo de ejecución, sino porque la resolución
de métodos rechaza encontrar el símbolo.

## Inicio rápido {#quick-start}

Expresa hoy mismo una frontera explícita de capacidades usando `context`, `using [...]` y `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Comparativa de las tres capas de capacidades {#three-capability-layers-compared}

| Mecanismo | Sintaxis / Módulo | Cuándo se aplica | Qué controla |
|---|---|---|---|
| **Sistema de contextos (DI)** | `using [Database, Logger]` + `provide` | Enlazado en tiempo de compilación + búsqueda local de tarea | *Qué* dependencias de servicio puede alcanzar una función |
| **Tipos de capacidad** | `Database with [Read]` | Resolución de métodos en tiempo de compilación (0 ns) | *Qué operaciones* son visibles sobre un manejador ya en ámbito (solo atenuación) |
| **`epoch_caps` de CBGR y `PermissionRouter`** | Bits de capacidad de `ThinRef` / `core.security.permission` | Comprobación en tiempo de ejecución en frontera de memoria/SO | Derechos de lectura/escritura/delegación de punteros y política de recursos del SO anfitrión |

## Sintaxis {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Ejemplo:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) funciona (la capacidad Read proporciona .query)
    // db.write(...) es rechazado en la verificación de tipos
}
```

## El vocabulario integrado de capacidades {#the-built-in-capability-vocabulary}

Según la gramática:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Cualquier `identifier` puede servir como capacidad personalizada, de modo que el código de usuario no está
restringido a la lista integrada — las integradas son simplemente las
convenciones conocidas por el compilador que utiliza la biblioteca estándar.

## Subtipado {#subtyping}

Un tipo de capacidad con un **superconjunto** de capacidades es un subtipo de
uno con menos:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Las listas de capacidades deben contener al menos una capacidad — un `T with []` vacío es rechazado por el analizador sintáctico con `error<E076>` (usa `T` sin calificador cuando no se necesite ningún calificador de capacidad).

Esta es la base de la **atenuación automática** en los sitios de llamada. Nunca
escribes una conversión — el compilador comprueba que las capacidades que exige el
llamado sean un subconjunto de las que suministra el llamador.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // llama a fn log_stats(db: Database with [Read])
    migrate(db);        // llama a fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // llama a fn purge(db: Database with [Admin])
}
```

Las tres llamadas internas reciben un subtipo de lo que exigen.

## Composición mediante unión {#composition-via-union}

Un único elemento de capacidad puede ser una **unión** con `|`, lo que significa «cualquiera de
estas capacidades es suficiente»:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` es una única ranura de capacidad satisfecha por cualquiera de las dos. La unión
en una lista de capacidades es distinta de enumerar dos capacidades por
separado:

```verum
[Read | Execute]       // una ranura, se requiere una de las dos
[Read, Execute]        // dos ranuras, se requieren ambas
```

:::caution{title="La forma de unión aún no compila"}

La forma con coma está implementada; la forma con unión no. `Resource with
[Read, Execute]` se analiza sintácticamente, `Resource with [Read | Execute]` informa
`unclosed delimiter ']'` — el analizador sintáctico lee un identificador por
ranura de capacidad y se detiene en el `|`. La alternancia está en la gramática
(`capability_or_expr`), así que es una laguna del analizador, no una decisión
en contra de la característica.
Escribe el requisito como una lista separada por comas, o como dos sobrecargas, hasta que
se implemente.

:::

## Declaración de tipos refinados {#declaring-refined-types}

Usa `type` para nombrar una atenuación particular:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="La atenuación se aplica y el nombre es un identificador simple"}
`with [...]` es real y SE HACE CUMPLIR — una llamada a un
método que la atenuación elimina es rechazada:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Un nombre de declaración agrupado y con punto — `type File.Read is ...` — no está
disponible: `type_def` toma un `identifier` simple, no una ruta
(`grammar/verum.ebnf`), y el analizador concuerda informando `error<E044>:
expected `is` keyword in type definition`. Usa prefijos en lugar de agrupar —
`FileRead`, `DatabaseReadOnly`, `DbAdmin` — que es lo que `core/` y
`core-tests/` ya escriben.
:::

El prefijo es solo una convención de nombres; no tiene significado en tiempo de ejecución. Lo que
porta el significado es la lista de capacidades.

Un límite de función puede entonces expresarse con el nombre restringido:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Interacción con el sistema de contextos {#interaction-with-the-context-system}

Los contextos (`using [...]`) y los tipos con capacidades atenuadas (`T with [...]`) se componen ortogonalmente: solicita el contexto en `using [...]` (transformándolo opcionalmente mediante un método de contexto como `Database.readonly()`), y pasa valores calificados con capacidades a través de parámetros tipados:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger y Analytics condicional inyectados mediante `using` (DI)
    // `db` se restringe a nivel de tipos mediante `with [Read]`
}
```

Ten en cuenta que `with [...]` es un calificador de expresión de tipo y no se analiza sintácticamente directamente dentro de una cláusula `using [...]`; restringe los contextos inyectados ya sea mediante un método de contexto transformado (p. ej. `using [Database.readonly()]`) o pasando un parámetro de tipo calificado con capacidades.

## Protocolos de la stdlib que respetan capacidades {#stdlib-protocols-that-respect-capabilities}

Los protocolos en la biblioteca estándar son genéricos sobre su demanda de
capacidades. El patrón habitual:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Una `Mutation` no puede aceptar un `DatabaseReadOnly` — la restricción del protocolo
lo prohíbe.

## Comprobaciones de capacidad en las fronteras {#capability-assertion-at-call-sites}

Dentro del código Verum normal, la comprobación de capacidades es puramente
estática — los tipos de parámetros de función (`db: Database with [Read, Write]`)
hacen cumplir la atenuación en tiempo de compilación sin ninguna macro ni
conversión en tiempo de ejecución.

En fronteras sin tipar (como manejadores FFI o descriptores externos), envuelve
la frontera en un constructor comprobado que valide los permisos y devuelva un
`Result` con el tipo de capacidad restringido:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Una vez construido, la relación estática de subtipado propaga el conjunto de
capacidades automáticamente a través de cada llamada aguas abajo.

## Relación con `&T`, `&mut T` y los niveles {#relationship-with-t-mut-t-and-tiers}

La atenuación de capacidades es independiente de los niveles de referencias. Puedes
combinarlos libremente:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Cuando la lista de capacidades está en el destino de una referencia, pon paréntesis:
`&(T with [R])`. La forma sin paréntesis `&T with [R]` se analiza como
«referencia a T, luego extender con [R]» — dos posiciones sintácticas
distintas, mismo efecto neto, pero se prefieren los paréntesis explícitos.

## Ejemplos {#examples}

### Manejador de archivo de solo lectura {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) es un error de tipos aquí.
}
```

### Migración exclusiva para administradores {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Un llamador que no es administrador **ni siquiera puede nombrar el tipo de argumento de la función**
sin tener `[Read, Write, Admin]` en ámbito; los tipos de capacidad
exponen los fallos de privilegios en el límite de la función.

### Registrador mínimo seguro sin autenticación {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Se presume que Logger puede portar [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() es un error de tipos
}
```

## Gramática {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Véase también {#see-also}

- **[Sistema de contextos](/es/docs/language/context-system)** — `using [...]`, DI.
- **[Referencias](/es/docs/language/references)** — referencias de tres niveles.
- **[Tipos](/es/docs/language/types)** — dónde encajan los tipos de capacidad en la gramática de tipos.
- **[`stdlib/security`](/es/docs/stdlib/security)** — primitivas conscientes de capacidades.
