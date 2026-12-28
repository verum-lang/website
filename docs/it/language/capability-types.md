---
sidebar_position: 28
title: Tipi di capability
description: "Attenuazione delle capability type-safe con T with [Read, Write, ...]."
locale: "it"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/it/docs/language/capability-types"
---

# Tipi di capability {#capability-types}

Verum dispone di due meccanismi complementari di dependency injection:

- **Contesti** (`using [Database, Logger]`) — *quali* risorse servono a
  una funzione.
- **Capability** (`Database with [Read]`) — *che cosa* una funzione è
  autorizzata a fare con una risorsa di cui dispone già.

I tipi di capability restringono l'API effettiva di un tipo a livello di
tipo, prima di qualsiasi punto di chiamata. Un `Database with [Read]`
**non può** chiamare `.write(...)` — non a causa di un controllo a
runtime, ma perché la risoluzione dei metodi rifiuta di trovare il
simbolo.

## Avvio rapido {#quick-start}

Esprimi subito un confine esplicito di capability utilizzando `context`, `using [...]` e `provide`:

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

## I tre livelli di capability a confronto {#three-capability-layers-compared}

| Meccanismo | Sintassi / Modulo | Applicato quando | Cosa controlla |
|---|---|---|---|
| **Sistema di contesti (DI)** | `using [Database, Logger]` + `provide` | Collegamento a tempo di compilazione + lookup task-local | *Quali* dipendenze di servizio può raggiungere una funzione |
| **Tipi di capability** | `Database with [Read]` | Risoluzione dei metodi a tempo di compilazione (0 ns) | *Quali operazioni* sono visibili su un handle già nello scope (solo attenuazione) |
| **CBGR `epoch_caps` & `PermissionRouter`** | Bit di capability `ThinRef` / `core.security.permission` | Controllo a runtime sul confine memoria/OS | Diritti di lettura/scrittura/delega del puntatore e policy delle risorse dell'OS host |

## Sintassi {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Esempio:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) funziona (la capability Read fornisce .query)
    // db.write(...) viene rifiutato al controllo dei tipi
}
```

## Il vocabolario integrato delle capability {#the-built-in-capability-vocabulary}

Dalla grammatica:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Qualsiasi `identifier` può fungere da capability personalizzata, quindi il
codice utente non è limitato all'elenco integrato — le capability integrate
sono semplicemente le convenzioni note al compilatore utilizzate dalla
libreria standard.

## Sottotipizzazione {#subtyping}

Un tipo di capability con un **sovrainsieme** di capability è un
sottotipo di uno con meno capability:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Le liste di capability devono contenere almeno una capability — una lista vuota `T with []` viene rifiutata dal parser con `error<E076>` (usa semplicemente `T` quando non è necessario alcun qualificatore di capability).

Questa è la base dell'**attenuazione automatica** nei punti di chiamata.
Non si scrive mai una conversione — il compilatore verifica che qualsiasi
capability richiesta dal chiamato sia un sottoinsieme di quelle fornite
dal chiamante.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // chiama fn log_stats(db: Database with [Read])
    migrate(db);        // chiama fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // chiama fn purge(db: Database with [Admin])
}
```

Tutte e tre le chiamate interne ricevono un sottotipo di ciò che
richiedono.

## Composizione tramite unione {#composition-via-union}

Un singolo elemento di capability può essere un'**unione** con `|`, che
significa «basta una qualsiasi di queste capability»:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` è un singolo slot di capability soddisfatto da una delle
due. L'unione in una lista di capability è distinta dall'elencare due
capability separate:

```verum
[Read | Execute]       // uno slot, una delle due richiesta
[Read, Execute]        // due slot, entrambe richieste
```

:::caution{title="La forma con unione non compila ancora"}

La forma con la virgola è implementata; la forma con l'unione non lo è.
`Resource with [Read, Execute]` viene analizzato correttamente, mentre
`Resource with [Read | Execute]` segnala `unclosed delimiter ']'` — il
parser legge un identificatore per slot di capability e si ferma al `|`.
L'alternanza è presente nella grammatica (`capability_or_expr`), quindi si
tratta di una lacuna del parser, non di una decisione contraria alla
funzionalità.
Finché non verrà introdotta, scrivi il requisito come lista separata da
virgole oppure come due overload.

:::

## Dichiarazione di tipi raffinati {#declaring-refined-types}

Usa `type` per dare un nome a una particolare attenuazione:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="L'attenuazione è imposta e il nome è un identificatore semplice"}
`with [...]` è reale e IMPOSTO — una chiamata a un metodo escluso
dall'attenuazione viene rifiutata:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Un nome di dichiarazione raggruppato e puntato — `type File.Read is ...` —
non è disponibile: `type_def` accetta un semplice `identifier`, non un
percorso (`grammar/verum.ebnf`), e il parser concorda segnalando
`error<E044>: expected \`is\` keyword in type definition`. Usa un prefisso
anziché un raggruppamento — `FileRead`, `DatabaseReadOnly`, `DbAdmin` —
che è ciò che `core/` e `core-tests/` già scrivono.
:::

Il prefisso è solo una convenzione di denominazione; non ha alcun
significato a runtime. Ciò che porta il significato è la lista delle
capability.

Un confine di funzione può quindi esprimersi con il nome ristretto:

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

## Interazione con il sistema di contesti {#interaction-with-the-context-system}

I contesti (`using [...]`) e i tipi attenuati da capability (`T with [...]`) si compongono in modo ortogonale: richiedi il contesto in `using [...]` (trasformandolo facoltativamente tramite un metodo di contesto come `Database.readonly()`) e passa valori qualificati da capability attraverso parametri tipizzati:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger e Analytics condizionale iniettati tramite `using` (DI)
    // `db` è ristretto a livello di tipo tramite `with [Read]`
}
```

Nota che `with [...]` è un qualificatore di espressione di tipo e non viene analizzato direttamente all'interno di una clausola `using [...]`; restringi i contesti iniettati tramite un metodo di contesto trasformato (ad esempio `using [Database.readonly()]`) oppure passando un parametro di tipo qualificato da capability.

## Protocolli della stdlib che rispettano le capability {#stdlib-protocols-that-respect-capabilities}

I protocolli nella libreria standard sono generici rispetto alla loro
richiesta di capability. Il pattern comune:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Una `Mutation` non può accettare un `DatabaseReadOnly` — il vincolo del
protocollo lo vieta.

## Controlli delle capability ai confini {#capability-assertion-at-call-sites}

All'interno del normale codice Verum, il controllo delle capability è puramente
statico — i tipi dei parametri di funzione (`db: Database with [Read, Write]`)
impongono l'attenuazione a tempo di compilazione senza alcuna macro o cast a
runtime.

Ai confini non tipizzati (come gli handle FFI o i descrittori esterni), avvolgi
il confine in un costruttore controllato che valida i permessi e restituisce
un `Result` con il tipo di capability ristretto:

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

Una volta costruito, la relazione di sottotipo statica propaga automaticamente
l'insieme delle capability attraverso ogni chiamata a valle.

## Relazione con `&T`, `&mut T` e livelli {#relationship-with-t-mut-t-and-tiers}

L'attenuazione delle capability è indipendente dai livelli di
riferimento. Puoi combinarli liberamente:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Quando la lista delle capability si trova sul target di un riferimento,
usa le parentesi: `&(T with [R])`. La forma senza parentesi
`&T with [R]` viene analizzata come «riferimento a T, poi esteso con [R]»
— due posizioni sintattiche diverse, stesso effetto netto, ma le parentesi
esplicite sono preferite.

## Esempi {#examples}

### Handle di file in sola lettura {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) è un errore di tipo qui.
}
```

### Migrazione riservata agli amministratori {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Un chiamante non amministratore **non può nemmeno nominare il tipo di
argomento della funzione** senza avere `[Read, Write, Admin]` nello
scope; i tipi di capability fanno emergere le violazioni dei privilegi al
confine della funzione.

### Logger minimale privo di accesso auth {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Si presume che Logger possa portare [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() è un errore di tipo
}
```

## Grammatica {#grammar}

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

## Vedi anche {#see-also}

- **[Sistema di contesti](/it/docs/language/context-system)** — `using [...]`, DI.
- **[Riferimenti](/it/docs/language/references)** — riferimenti a tre livelli.
- **[Tipi](/it/docs/language/types)** — dove si collocano i tipi di capability nella grammatica dei tipi.
- **[`stdlib/security`](/it/docs/stdlib/security)** — primitive consapevoli delle capability.
