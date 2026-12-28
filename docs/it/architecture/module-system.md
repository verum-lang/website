---
sidebar_position: 17
title: "Sistema dei moduli"
description: "Come il loader, il registro, gli allocatori di ID, le regole sulle parole chiave e la risoluzione dei metodi cooperano nelle compilazioni di Verum."
locale: "it"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/it/docs/architecture/module-system"
---

# Sistema dei moduli {#module-system}

Il sottosistema dei moduli è l'unica fonte di verità per risolvere i percorsi
puntati come `core.mesh.xds.resources` in (a) un file concreto su disco
e (b) un insieme stabile di elementi esportati visibili agli importatori. Tre
invarianti interconnesse devono valere affinché ciò sia corretto:

1. **Una chiave canonica per modulo.** Un determinato file sorgente deve essere
   indirizzabile mediante un unico percorso puntato dopo la canonicalizzazione,
   indipendentemente dalla forma di importazione con cui lo si è raggiunto.
2. **Un `ModuleId` per modulo.** Anche se più sottosistemi
   chiedono indipendentemente di risolvere lo stesso modulo, devono tutti concordare
   sullo stesso `ModuleId` numerico.
3. **Un `ModuleRegistry` per compilazione.** Possono esistere più
   *viste* sul registro (tramite handle `Shared<RwLock<…>>`),
   ma lo stato sottostante deve essere un unico record autorevole.

La violazione di una qualsiasi delle tre produce la stessa classe di sintomo:
avvisi `Conflicting export: 'X' already exported from ModuleId(Y)`
in cui lo stesso nome e lo stesso file sorgente compaiono due volte sotto
ID differenti.

## Avvio rapido {#quick-start}

Monta esplicitamente `core.collections.map.Map` ed esegui un contatore di parole autonomo risolto tramite il registro canonico dei moduli di Verum:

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

## I tre sottosistemi {#the-three-subsystems}

| Sottosistema | Crate | Ruolo |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Trova i file `.vr` su disco, esegue il parsing, memorizza gli AST nella cache |
| `ModuleRegistry` | `verum_modules` | Possiede i `ModuleInfo` caricati + l'allocazione degli ID |
| `Session` | `verum_compiler` | Possiede il registro autorevole + gli allocatori di ID |

Ogni compilazione è ancorata a una singola `Session`. Ogni loader e
ogni consumatore a valle (inferenza dei tipi, generazione di codice VBC, verifica)
legge attraverso gli handle della sessione.

## Canonicalizzazione — garantire l'invariante #1 {#canonicalisation-ensuring-invariant-1}

Lo stesso file può comparire sotto due percorsi puntati:

- La forma *assoluta* dichiarata nel sorgente:
  `module core.mesh.xds.resources;`
- La forma *relativa* derivata dal filesystem (la radice del loader
  è `core/`, quindi la chiave derivata dal filesystem è `mesh.xds.resources`).

Entrambe devono risolversi nella stessa chiave. Impostare `cog_name` su
`ModuleLoader` e `ModuleRegistry` impone questo comportamento: qualsiasi percorso il cui
primo segmento corrisponda al nome del cog viene canonicalizzato rimuovendo
tale segmento. `CompilationPipeline::new_core` e `CompilationPipeline::new`
fissano entrambi
`cog_name = "core"` sul registro a livello di sessione e su ogni loader
derivato dalla sessione, in modo che ogni loader applichi la medesima
regola di canonicalizzazione.

## Allocazione unificata degli ID — garantire le invarianti #2 e #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

L'allocazione di `FileId` e `ModuleId` è gestita centralmente da `Session`
affinché loader indipendenti non generino mai ID in collisione:

- `Session` possiede:
  - `next_file_id: Shared<AtomicU32>` — l'allocatore autorevole di
    `FileId`.
  - L'handle autorevole `ModuleRegistry`, che possiede
    `ModuleRegistry::next_id: Shared<AtomicU32>` per l'allocazione di
    `ModuleId`.
- `ModuleLoader` mantiene contatori `next_file_id` e
  `next_module_id` separati, e accetta allocatori condivisi tramite
  `set_file_id_allocator` e `set_module_id_allocator`.
- `Session::create_module_loader` collega entrambi gli allocatori condivisi in
  ogni loader che crea.
- `Session::module_id_allocator()` e `Session::file_id_allocator()`
  forniscono gli handle `Shared<AtomicU32>` ai loader secondari
  creati altrove (come `lazy_resolver` di `CompilationPipeline::new`).

La regola pratica: **ogni `ModuleLoader` creato durante una
compilazione deve essere costruito tramite
`session.create_module_loader()` oppure deve collegare entrambi gli allocatori
esplicitamente tramite i setter**. Chiamare `ModuleLoader::new(path)` in
isolamento crea contatori privati e viola l'invariante #2.

## Un solo registro, non un clone — invariante #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` ha tipo
`Shared<parking_lot::RwLock<ModuleRegistry>>` — lo stesso tipo di handle
posseduto da `Session`. `TypeChecker::set_module_registry` clona
l'handle condiviso (un incremento del conteggio dei riferimenti) anziché clonare il
contenuto del registro, così che i moduli caricati pigramente e registrati tramite la
sessione siano immediatamente visibili al typechecking senza disallineamenti
di istantanea.

## Deduplicazione delle esportazioni — l'altra metà {#export-deduplication-the-other-half}

Con le invarianti #1–#3 soddisfatte, `ExportTable::add_export` può
deduplicare correttamente. La sua regola:

- Stesso nome + stesso tipo di elemento + stesso `source_module` → nessuna operazione (deduplicazione
  della riesportazione).
- Stesso nome + un `Module`, un non-`Module` → vince il non-modulo
  (ad es. `public module panic;` + `public mount .panic.panic;`).
- Stesso nome + `Type` vs `Function` + **stesso** `source_module` →
  una *collisione di namespace variante-vs-tipo* all'interno di un modulo.
  Emette una diagnostica mirata:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Altrimenti → conflitto **reale**. Un `source_module` diverso con
  lo stesso nome e lo stesso tipo di elemento significa che due moduli realmente diversi
  esportano lo stesso nome; l'ambito dell'importatore non può disambiguare. Emette:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Cosa non copre questa regola"}

Leggere letteralmente l'ultima clausola: *both sides resolve to the same name in
the **importing scope***. Il conflitto viene sollevato quando un importatore risulterebbe
ambiguo — non quando due moduli si limitano a dichiarare lo stesso nome.

Verificato su una stdlib a tre moduli in cui due moduli dichiarano
ciascuno `public type S` e un terzo usa il nome semplice senza montare
nessuno dei due: la generazione dell'archivio emette **zero** diagnostiche di esportazione in conflitto e
termina con successo. Nulla a livello di dichiarazione solleva obiezioni.

Ciò che accade invece è un livello più in basso, nella tabella dei tipi, ed è
silenzioso. Tale tabella indicizza l'identità sulla coppia *(nome semplice, genere)* — il suo
stesso controllo di coerenza stabilisce che due voci con lo stesso nome e
genere debbano condividere un unico id — perciò due record con lo stesso nome non costituiscono lì
un conflitto bensì un unico tipo registrato due volte. Quale dichiarazione sopravviva è stato
deciso da regole diverse per metà diverse del tipo: l'id dall'ultima
registrazione, il layout dei campi dalla prima registrazione. Un modulo
potrebbe ricevere il proprio costruttore che emette il numero di campi di un altro modulo.

Per ispezionare i nomi di tipo ripetuti tra i moduli della libreria standard:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Il pattern salta i modificatori di tipo opzionali (`affine`, `linear`, `unique`,
`shared`) prima del nome del tipo, richiede `is` in modo che le dichiarazioni di tipo associato
dei protocolli (`type Item;`) siano escluse, e corrisponde a un identificatore di tipo con
iniziale maiuscola.

Una collisione le cui due dichiarazioni non condividono alcun nome di campo fallisce rumorosamente al
punto di emissione, dove il compilatore si rifiuta di indovinare un offset di campo
sconosciuto. Una collisione che condivide un nome di campo costituisce il sottoinsieme silenzioso,
perché il nome *è* presente nel layout superstite all'indice sbagliato.

:::

## Visibilità al fallback di attraversamento dell'AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` impone `Visibility::Public` quando
attraversa l'AST di un modulo nel fallback della tabella delle esportazioni. Le dichiarazioni private restano
invisibili agli importatori, in linea con la tabella esplicita delle esportazioni e impedendo
che riferimenti transitivi a tipi privati trapelino nell'ambito di un importatore.

## Riepilogo delle invarianti {#invariant-summary}

| Modalità di guasto prevenuta | Causa principale | Meccanismo di applicazione |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` tra ID distinti | Allocatori di ID paralleli | Contatori unificati in `Session` |
| Stesso file registrato due volte | Prefisso del cog non canonicalizzato | Rimozione di `cog_name` |
| `type not found: Y` nella risoluzione di `type X { Y }` importato | Fuga di visibilità di tipi privati | Attraversamento AST limitato ai simboli pubblici |
| Insieme di moduli obsoleto nel type checker dopo caricamento pigro | Istantanee clonate del registro | Handle condiviso `RwLock<ModuleRegistry>` |

## Unicità dei nomi pubblici dei tipi — contratto della tabella delle varianti {#public-type-name-uniqueness-variant-table-contract}

La tabella dei costruttori delle varianti che supporta ogni pattern match su tipi somma
è indicizzata per **nome semplice**, non per percorso qualificato. Due
dichiarazioni `public type Foo is …` co-attive nella stessa configurazione di
build registrano entrambe le proprie varianti sotto la stessa chiave `Foo`;
la seconda registrazione oscura silenziosamente le varianti della prima,
emergendo in seguito a runtime come panic *"method `Foo.X` not found"* lontano
dal punto di ridichiarazione.

Un controllo incrementale sull'intera stdlib impone l'unicità in tutta `core/`.
Il controllo tiene conto di `@cfg` — i tipi dietro attributi `@cfg(...)`
mutuamente esclusivi (`target_os`, `target_arch`, `runtime`) **non**
entrano in collisione e possono condividere un nome semplice. Quando servono effettivamente
implementazioni parallele tra varianti cfg, collocare ciascuna
dietro il proprio `@cfg(...)` e riutilizzare lo stesso nome semplice.

Disciplina di denominazione usata in `core/` quando due implementazioni necessitano di
tipi distinti sotto lo stesso nome concettuale:

  * **Prefisso di dominio** per l'implementazione più locale /
    meno canonica; l'implementazione di portata più ampia mantiene il
    nome semplice. Esempio: `core.database.common.error.DbError` trasversale ai vendor
    mantiene `DbError`; quello nativo SQLite in
    `core.database.sqlite.native.l7_api.database` diventa
    `SqliteApiDbError`.

  * **Prefisso del vendor** per i protocolli su rete: `Pg…` (Postgres),
    `My…` (MySQL). Esempio: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Prefisso di livello** per i tipi nativi sqlite:
    `Sqlite…` per la superficie API di alto livello (ad es. `SqliteValue` —
    il tipo cella), `SqliteApi…` per le superfici C-API
    (ad es. `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` per `sqlite3_stmt_status` / generi di contatori
    (ad es. `SqliteStatStmtKind`).

  * **Suffisso funzionale** per i tipi marcatore: `…Mode` per
    i marcatori di modalità di transazione
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Il nome canonico** resta al tipo di portata più ampia:
    `Frame` → `core.term.render.frame` (Frame di rendering TUI, centrale
    al livello 3 del terminale); `core.database.postgres.wire.frame`
    diventa `PgFrame`.

## Parole chiave riservate e nomi di parametri {#reserved-keywords-and-parameter-names}

In `grammar/verum.ebnf`, solo **3 parole chiave fondamentali** sono riservate incondizionatamente
in tutta la grammatica: `let`, `fn` e `is`.

In **posizione di binding e parametro** (`let <name> = ...`, `fn f(<name>: T)`
e nei binding di pattern), il parser (`verum_fast_parser::pattern`) rifiuta
**54 token di parole chiave in totale**: le **3 parole chiave fondamentali riservate** (`let`, `fn`,
`is`) più **51 parole chiave aggiuntive**:

- **45 token aggiuntivi rifiutati da `is_reserved_keyword_token` con `E071`**:
  parole chiave di controllo del flusso (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), parole chiave di dichiarazione e modificatori (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`) e parole riservate dal
  lexer (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  L'uso di una qualsiasi di queste in posizione di binding emette una diagnostica mirata:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 token con significato fisso non di binding in posizione di pattern**:
  `mut`, `ref`, `true`, `false`, `self` e `Self`.

Le rimanenti parole chiave contestuali (come `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant` e le parole chiave del DSL delle prove) sono
accettate come identificatori di binding e parametri ove non ambigue. Consultare
**[Riferimento → Parole chiave](/it/docs/reference/keywords)** per la classificazione completa delle
parole chiave.

## Letterali stringa di byte nei pattern {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` è supportato direttamente:
il lexer produce `TokenKind::ByteString` e il parser dei pattern lo gestisce
in `parse_literal_pattern` e nel dispatch letterale-o-intervallo.

## Auto-dereferenziazione degli smart pointer sul target di assegnazione {#smart-pointer-auto-deref-on-assignment-target}

L'assegnazione a campo tramite ricevitori smart-pointer (`g.val = 100` dove
`g: MutexGuard<Inner>`) segue le stesse regole di auto-dereferenziazione della lettura dei campi.

Il ramo dei campi di `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
percorre la catena del tipo associato `Deref.Target` tramite
`protocol_checker.try_find_associated_type(ty, "Target")`
finché non compare un tipo con il campo richiesto (o non è definito alcun ulteriore `Target`),
con un limite di 8 salti. Le dichiarazioni dei protocolli `Deref`/`DerefMut` della stdlib
sono l'unica fonte di verità — nessun elenco codificato di smart
pointer. Le catene si compongono naturalmente: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Scoping dei parametri di tipo a livello di metodo di protocollo {#protocol-method-level-type-param-scoping}

Una dichiarazione di protocollo come

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

presenta due livelli di generici in gioco quando si registra un'implementazione:

- parametri a livello di impl (ad es. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parametri a livello di metodo (`B`, `F` su `map`)

Se i due livelli condividono la stessa grafia (`F` è un esempio comune),
tre meccanismi di guardia devono cooperare per mantenerli strutturalmente distinti:

1. **Al momento della registrazione del protocollo**, ciascun generico a livello di metodo viene
   associato a una nuova `TypeVar` in un ambito dedicato. Senza questo,
   `fn map<B, F>` esegue il lowering con `Type::Named("B")` / `Type::Named("F")`
   invece di `Type::Var(fresh)` — che poi non può essere disambiguato
   da riferimenti liberi con lo stesso nome nell'ambito dell'impl.

2. **`ProtocolMethod.type_param_names`** registra la lista dei
   nomi dei generici a livello di metodo. Non viene usata a livello di formato
   della definizione stessa del protocollo, ma viene letta durante qualsiasi
   sostituzione successiva sulla firma del metodo.

3. **`lookup_all_protocol_methods`** rimuove i nomi a livello di metodo
   dalla `subst_map` a livello di impl prima di chiamare
   `substitute_type_params`. Ciò impedisce che un binding a livello di impl
   indicizzato per Named catturi un riferimento a livello di metodo indicizzato per Named
   con la stessa grafia.

`generalize_ordered` è stata analogamente irrobustita: una nuova variante
`generalize_with_vars` accetta direttamente la lista ordinata di
`TypeVar`, senza alcuna ricerca basata sul nome, per i casi (come
`register_impl_block`) in cui il chiamante possiede già sia le `TypeVar`
a livello di impl sia quelle a livello di metodo e necessita di garanzie
di allineamento posizionale.

### Riordinamento per allineamento posizionale {#positional-alignment-reordering}

Quando un'impl dichiara più parametri di tipo rispetto a quelli menzionati da `for_type`,
quelli extra devono essere collocati DOPO gli slot di allineamento
posizionale. Esempio:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Ordine di dichiarazione: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — solo 2 slot.
- `receiver.args.len()` in qualsiasi sito di chiamata = 2.

Se `scheme.vars` viene memorizzato nell'ordine di dichiarazione, `bind_limit = 2`
associa `receiver.args[0]` a `I` e `receiver.args[1]` a `B` —
esattamente l'opposto di quanto voluto: lo slot di `F` viene saltato e `B` viene corrotto con
il tipo della closure. `Maybe<B>` emerge poi come
`Maybe<fn(Int) -> Int>` alle chiamate `.next()`, e il codice utente
fallisce con il messaggio fuorviante «expected Int, found fn(Int) -> Int».

Correzione: al momento della formazione dello schema, partizionare le TypeVar a livello di impl
a seconda che compaiano in `for_type.free_vars()`:

1. **Primo blocco** — TypeVar dell'impl PRESENTI in `for_type`, in ordine di
   dichiarazione. Qui si associano posizionalmente i `receiver.args`.
2. **Secondo blocco** — TypeVar dell'impl NON PRESENTI in `for_type`. Lasciate libere;
   inferite dai vincoli / dall'unificazione durante la chiamata effettiva.
3. **Terzo blocco** — TypeVar a livello di metodo (`<U>` propri del metodo).

`impl_var_count` memorizza la dimensione del primo blocco — così
`bind_limit = impl_var_count` si allinea con `receiver.args.len()`.
Applicato sia nel ramo Inherent sia nel ramo Protocol di
`register_impl_block_inner`.

Copertura di regressione:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — il caso
riproduttore `once_with(|| 5).map(|x| x*10).next()`.

## Ricevitori smart-pointer che chiamano metodi di protocollo {#smart-pointer-receivers-calling-protocol-methods}

### Cascata di auto-dereferenziazione all'ingresso della risoluzione dei metodi {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` percorre la catena `Deref.Target` del
ricevitore (limitata a 8 salti) prima di eseguire la ricerca del
metodo. La cascata si arresta appena il livello corrente possiede il
metodo — così `mutex.lock()` continua a legarsi a `Mutex`, non al
`T` interno. Quando una dereferenziazione produce un `Type::DynProtocol`
(intrinsecamente privo di dimensione nota), il ricevitore viene avvolto in `&dyn ...`
perché il protocollo dinamico deve trovarsi dietro un riferimento per fungere da
ricevitore valido di metodo.

L'helper `type_or_dyn_has_method` risponde strutturalmente alla domanda «questo
tipo possiede qui il metodo?» senza trattare come casi speciali alcun tipo di
smart pointer — interroga la tabella dei metodi inerenti, l'insieme
delle impl dei protocolli e (per i protocolli dinamici) le dichiarazioni dei
protocolli. Nessun elenco codificato di Heap/Shared/MutexGuard: le
dichiarazioni del tipo associato `Deref.Target` della stdlib guidano
interamente la cascata.

### Ricerca dei metodi su protocolli dinamici {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` ora gestisce
`Type::DynProtocol { bounds }` come ricevitore di prima classe: quando
non è registrata alcuna impl concreta (come avviene sempre per un
dyn puro), le firme dei metodi vengono fornite direttamente da `ProtocolDecl.methods`
di ciascun protocollo vincolato. Ciò rispecchia il modo in cui
`(&dyn Protocol).method(...)` ha sempre effettuato il dispatch; il
tipo dyn-protocol è ora un cittadino di prima classe nel percorso di
ricerca.

### Fallback diagnostico {#diagnostic-fallback}

Il dispatch diretto `Heap<dyn P>.method()` è completamente collegato attraverso
la cascata + risoluzione post-cascata (sotto). Il suggerimento residuo
`MethodNotFound` rimane come rete di sicurezza: quando una condizione a monte
impedisce alla cascata di propagarsi in uno specifico sito di chiamata,
l'utente riceve un'indicazione verso la soluzione alternativa con dereferenziazione esplicita
anziché un laconico «no method named …»:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

In condizioni normali questa diagnostica non si attiva più per
`Heap<dyn P>` / `Shared<dyn P>`; la sua presenza nell'output
indica un bug nella cascata e dovrebbe essere segnalata.

### Risoluzione post-cascata per protocolli dinamici {#post-cascade-dyn-protocol-resolution}

La cascata approda a `&dyn P` per `Heap<dyn P>` /
`Shared<dyn P>`, ma il ramo **anticipato** di DynProtocol (che
corrisponde ai ricevitori `DynProtocol` nudi) viene eseguito prima della cascata,
pertanto le forme avvolte altrimenti non lo intercetterebbero. Una risoluzione
**post-cascata** rispecchia il ramo anticipato:

1. Rimuove un livello di riferimento (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) da `recv_ty`.
2. Se il tipo risultante è `Type::DynProtocol { bounds, .. }`,
   itera su `bounds` e fornisce il metodo da
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Esegue il typechecking degli argomenti e restituisce il tipo del metodo del protocollo.

Combinata con la cascata, questa procedura chiude l'intera catena:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` rimuove analogamente un livello di riferimento così che
la condizione di arresto della cascata concordi con il risolutore post-cascata:
se `&dyn P` possiede già il metodo, la cascata
si arresta invece di percorrere inutilmente ulteriori target.

Copertura di regressione:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` copre
tutte e tre le forme — `Heap<dyn P>`, `Shared<dyn P>` e
`&dyn P` diretto.
