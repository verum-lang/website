---
sidebar_position: 12
title: Regole di lint
description: "Documentazione di Verum: Regole di lint."
locale: "it"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/it/docs/reference/lint-rules"
---

# Catalogo delle regole di lint {#lint-rules-catalogue}

Le regole di lint raggruppate qui ricadono in quattro categorie — **safety** (sicurezza),
**verification** (verifica), **performance** (prestazioni) e **style** (stile) — ciascuna con un
significato distinto quando si sceglie un preset:

- Il preset `strict` promuove ogni avviso di **safety** e **verification**
  a *error*. È la scelta adottata dai gate CI che richiedono una linea rigorosa senza eccezioni.
- Il preset `relaxed` declassa i warning a *info* e gli info a
  *hint*. È una modalità di suggerimento adatta agli IDE che non interrompe mai una build.
- Il preset `recommended` (predefinito) mantiene ogni regola al proprio livello di
  severità integrato. È la soluzione intermedia.

Ogni regola ha un nome stabile in kebab-case. È lo stesso nome da passare
a `[lint.severity]`, agli attributi `@allow / @deny / @warn` e al filtro
`--severity`: il linter non chiede mai di scrivere la stessa cosa in due modi diversi.

Per ispezionare o stampare le regole direttamente dal binario, senza uscire
dal terminale:

```bash
verum lint --list-rules                # elenco alfabetico con categorie
verum lint --explain unused-import     # documentazione completa ed esempio di una regola
```

Per la configurazione, consulta **[Riferimento → Configurazione del lint](/it/docs/reference/lint-configuration)**.
Per l'uso da CLI, consulta **[Riferimento → Comandi CLI → `verum lint`](/it/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Modello per la documentazione delle regole"}
Ogni voce di regola riportata di seguito segue la stessa struttura:

- Intestazione `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Riepilogo su una riga che descrive il tipo di bug individuato dalla regola.
- Un esempio **in cui scatta** (*fires-on*) — il frammento minimo che attiva la regola.
- Un esempio **in cui tace** (*silent-on*) — che mostra la forma corretta.
- Opzioni di configurazione (quando previste dalla regola) sotto `[lint.<section>]`.
- Riferimenti incrociati alle regole correlate.

Quando scrivi una regola personalizzata, segui lo stesso modello: la
pagina di documentazione generata risulterà coerente con il resto del catalogo.
:::

## Verifica {#verification}

Esclusive di Verum. Queste regole coprono i tipi di raffinamento, la verifica
formale e le lacune di correttezza delle prove che nessun altro linter può esprimere
perché nessun altro linguaggio dispone di questo livello.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Funzione con parametri o valore di ritorno con tipo di raffinamento priva
dell'annotazione `@verify`. I tipi di raffinamento descrivono un obbligo; una
funzione che non lo dimostra mai sta chiedendo al runtime di svolgere quel lavoro.

```verum
// scatta
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// silenzia il lint — l'obbligo è ora verificato formalmente.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — guidata dall'AST {#redundant-refinement-hint-ast-driven}

Un predicato di raffinamento che valuta sempre a `true` non aggiunge nulla
rispetto al tipo base non raffinato: rimuovi `{ … }` per semplificare.

```verum
// scatta (il predicato è sempre vero)
type Always is Int{ true };

// silenziata — il vincolo è significativo
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — guidata dall'AST {#empty-refinement-bound-error-ast-driven}

Un vincolo di raffinamento privo di **abitanti** — il tipo non potrà mai avere
alcun valore. Quasi sempre è un errore di copia-incolla. La diagnostica stampa
l'intervallo vuoto:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Una funzione pubblica accetta o restituisce un parametro `Int` / `Text` grezzo
senza raffinamento. Il sistema di tipi non può esprimere vincoli d'uso,
quindi ogni chiamante può passare qualsiasi valore; i bug emergono solo
a runtime. Disabilitata per impostazione predefinita; abilitala con:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// scatta (parametri Int grezzi)
public fn add(a: Int, b: Int) -> Int { a + b }

// silenziata — l'uso è esplicito a livello di tipi
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Una funzione utilizza tipi di raffinamento in qualsiasi posizione della firma ma è priva di
`@verify(...)`. L'obbligo a livello di tipi viene quindi controllato solo a
runtime, vanificando il valore di verifica statica dei raffinamenti.
Abilitala con:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// scatta
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// silenziata — ha @verify (qualsiasi strategia)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Ogni funzione pubblica dovrebbe dichiarare la propria strategia di verifica —
`runtime`, `static`, `formal`, ecc. Il valore predefinito è `hint` perché non
tutti i progetti richiedono la verifica formale di ogni funzione pubblica. Abilitala con:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Per le codebase critiche per la sicurezza questo trasforma «hai dimenticato @verify» in
un errore di build.

## Sicurezza {#safety}

### `parse-error` — *error* {#parse-error-error}

Meta-regola. Espone gli errori di parsing come diagnostiche strutturate così che
l'utente sappia che la metà AST della pipeline di lint è stata saltata per
quel file. Le regole basate su scansione testuale sopra indicate vengono comunque eseguite;
i passaggi guidati dall'AST (raffinamento / capability / contesto / linearità /
cross-file) invece NO, perché richiedono un `Module` analizzato.

Una segnalazione per errore del parser (il parser può restituire un breve elenco
quando riesce a recuperare). La diagnostica contiene lo span e il messaggio del
parser stesso; il campo `suggestion`, quando presente, è il suggerimento di recupero
del parser.

```text
// scatta — parentesi graffa non bilanciata
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// silenziata — ben formata
fn main() { let x = 1; }
```

Questa regola è sempre attiva. Non può essere soppressa tramite
`[lint.severity]` o `@allow` perché perdere la copertura AST non è
mai una scelta dell'utente: riflette sempre un file danneggiato. Correggi l'errore
di parsing per silenziarla.

### `missing-context-decl` — *error* {#missing-context-decl-error}

La funzione usa un contesto (es. `Logger.info(...)`) senza una
dichiarazione `using [Logger]` corrispondente nello scope. Il runtime fallirebbe
con un panic di contesto mancante; questa regola lo intercetta in fase di lint.

```verum
// scatta — Database non dichiarato
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// silenziata
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Una variabile `mut` viene catturata da una closure `spawn`. Si tratta di un
rischio di data-race: il genitore e il task avviato possono scrivere entrambi sulla stessa memoria.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // scatta
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagazione di errori senza contesto — `?` rilancia l'errore interno
senza indicare *cosa si stava tentando di fare*. Aggiungi `.context("…")` affinché
il messaggio risultante sia utile all'azione correttiva.

```verum
let bytes = fs.read("config.json")?;            // scatta
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Il risultato di una funzione che restituisce `Result<T, E>` (o qualsiasi tipo
`@must_use`) viene scartato senza essere ispezionato. Gli errori scompaiono silenziosamente.

```verum
// scatta — l'errore viene scartato
write_to_disk(&buf);

// silenziata — gestione esplicita
let _ = write_to_disk(&buf);          // scarto intenzionale
write_to_disk(&buf)?;                 // propagazione
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Un tipo che definisce metodi di rilascio manuale delle risorse (`close()` o
`free()`) è privo di un'implementazione di distruttore automatico. Affidarsi
al fatto che i chiamanti ricordino una chiamata esplicita a `close()` causa
perdite di risorse sui ritorni anticipati o sui percorsi di errore.

Il protocollo distruttore della libreria standard di Verum in
`core.base.protocols` è `Drop` (`fn drop(&mut self)`), invocato automaticamente
dal runtime quando un valore posseduto esce dallo scope:

```verum
// scatta — close() manuale senza protocollo distruttore
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// pulizia RAII idiomatica tramite core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Controllo testuale attuale"}
Il pass di scansione testuale `missing-cleanup` verifica attualmente
un'intestazione `implement Cleanup for <Type>` anziché
`implement Drop for <Type>`. Se un tipo di risorsa implementa `Drop` e fa
comunque scattare `missing-cleanup`, sopprimi la segnalazione sulla
dichiarazione con `@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Una chiamata bloccante (`recv`, `await`, `join`) priva di timeout. Un peer
bloccato può tenere sospeso il chiamante per sempre; specifica una scadenza.

```verum
let v = rx.recv();                              // scatta — blocca per sempre
let v = timeout(5.secs(), rx.recv_fut()).await; // silenziata
```

Non esiste `recv_with_timeout`. Un `Receiver` offre i metodi sincroni
`recv` / `try_recv` e l'awaitable `recv_fut()`; la scadenza proviene
dal combinatore generico `timeout(duration, future)` in
`core.async.timer`. (`send_timeout` esiste ed è la metà asimmetrica —
il suo stesso commento di documentazione nomina una `recv_timeout` mai scritta.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Una funzione pubblica espone `&unsafe T` nella propria API. Il livello unsafe ha
zero overhead ma richiede una prova manuale di sicurezza a ogni sito di chiamata;
tenerlo fuori dalle superfici pubbliche costringe la prova a risiedere nel codice
dell'implementatore, non in quello di ogni consumatore.

```verum
// scatta
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// silenziata — racchiudi l'interno unsafe dietro una superficie checked
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Il livello fa parte del RIFERIMENTO, non è un metodo di cast: `&unsafe x`,
    // mai `x.as_unsafe()` — che non è dichiarato da nessuna parte e non esiste
    // nemmeno nella grammatica.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

La funzione dichiara blocchi `unsafe { ... }` ma non porta un
attributo `@cap(...)`. Il sistema di capability di Verum rende esplicito a livello di tipi
ogni rilassamento della sicurezza; questa regola trasforma tale convenzione
in un controllo statico. (Nota: `@cap(...)` non è attualmente registrato
nel validatore degli attributi del compilatore ed emette `W0400`; vedi il
[registro degli attributi](/it/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // scatta

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // silenziata
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Stessa idea per le dichiarazioni FFI. Gli elementi annotati con `@ffi(...)` o
`@extern(...)` dovrebbero dichiarare anche `@cap(...)` in modo che la capability
al confine con codice esterno rimanga tracciabile.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // scatta

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // silenziata
```

### `forbidden-context` — *error* {#forbidden-context-error}

La funzione usa un contesto (`using [X]`) che la sezione
`[lint.context_policy.modules]` del progetto vieta nel relativo percorso di modulo. Disattivata
per impostazione predefinita; abilitala dichiarando delle regole:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Vince la corrispondenza più specifica (`"core.math.*"` batte `"core.*"`).
La diagnostica riporta il percorso del modulo, il contesto non consentito, il glob
corrispondente e la motivazione:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Prestazioni {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Un tipo record di dimensione ≥ 256 byte (valore predefinito) viene passato per valore anziché per
riferimento, copiando molti byte a ogni chiamata.

```verum
fn render(scene: Scene) { … }         // scatta (Scene è grande)
fn render(scene: &Scene) { … }        // silenziata
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Un ciclo stretto con molte dereferenziazioni di riferimenti gestiti da CBGR. Ogni
dereferenziazione paga un overhead target di `< 15 ns`; la promozione a `&checked`
(sicuro per dimostrazione del compilatore) lo abbatte a 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // scatta — &data è gestito
}
// dopo la promozione:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` senza un limite di capacità può crescere fino all'esaurimento della memoria (OOM) in caso
di produzione sbilanciata. Specifica esplicitamente un limite.

```verum
let (tx, rx) = unbounded_channel();              // scatta
let (tx, rx) = bounded(1024);       // silenziata
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` su un valore che non viene più usato dopo questo punto — lo spostamento
(move) sarebbe stato gratuito. Frequente quando si esegue un refactoring rimuovendo dei prestiti.

```verum
// scatta — `name` viene consumato all'ultimo utilizzo, nessun clone necessario
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// silenziata — la versione con move è più corta di un carattere e più veloce
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` rimuove automaticamente il `.clone()` finale; il payload
`fix.edits` del bot trasporta l'intervallo di byte preciso per le code action LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Applica i budget di costo delle dereferenziazioni CBGR per modulo dichiarati
sotto `[lint.cbgr_budgets]`. Un riferimento CBGR gestito (`&` / `&mut`)
all'interno di un modulo il cui budget `max_check_ns` è inferiore al costo
effettivo per dereferenziazione fa scattare questa regola; promuovi i riferimenti
critici a `&checked` (dimostrato dal compilatore, 0 ns) o `&unsafe` (prova
manuale di sicurezza, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # profilo JSON opzionale

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = riferimenti gestiti vietati
```

La risoluzione seleziona il pattern di modulo più specifico e ripiega su
`default_check_ns`. Quando `measurements` punta a un profilo JSON leggibile
conforme allo schema seguente, il valore `deref_ns_p99` registrato per il
modulo viene confrontato con `max_check_ns` (scatta quando
`max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Quando `measurements` viene omesso, manca o non è analizzabile, l'applicazione
utilizza la stima statica di 15 ns per dereferenziazione (emettendo un avviso su
stderr se un file configurato non può essere analizzato): qualsiasi modulo il
cui budget è inferiore a 15 ns segnala staticamente ogni riferimento gestito
`&` / `&mut`.

## Stile {#style}

### `unused-import` — *warn* {#unused-import-warn}

Un'istruzione `mount` i cui simboli importati non vengono mai utilizzati nel file. Basata
sull'AST quando il file viene analizzato correttamente; altrimenti ripiega sulla scansione testuale.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rust-ismi o altra sintassi deprecata che non compila in Verum valido
oppure che un tempo era valida ed è stata rimossa. La diagnostica stampa la
sostituzione corretta:

| Rust-ismo | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` separatore di percorso | `.` |

Per `Box::new(x)`, applica manualmente la modifica suggerita. Altri riscontri,
come `Vec<T>`, dispongono di modifiche che `verum lint --fix` può applicare automaticamente.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Un ramo di `match` con corpo vuoto o contenente solo `()`. Rimuovi il
ramo (lasciando che lo gestisca il ramo catch-all `_`) oppure aggiungi un corpo.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Un commento `TODO` / `FIXME` / `HACK` nel codice di produzione (cioè al di fuori di
`tests/` / `benches/`). Configura la severità o sopprimi per percorso tramite
`[lint.severity]` o `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Un `match` con un solo ramo diverso da `_`. Un `if let` è più conciso e
chiaro.

```verum
// scatta
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// preferito
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Un'espressione complessa (chiamate di metodo concatenate, chiamata generica) priva di
un'annotazione di tipo esplicita. Le annotazioni rendono il tipo inferito
visibile a chi legge il codice.

### `shadow-binding` — *info* {#shadow-binding-info}

Un binding `let` oscura un binding proveniente da uno scope esterno. Sopprimi
localmente con `@allow("shadow-binding")` o regola la severità sotto
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // scatta
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

L'identificatore non rispetta la convenzione `[lint.naming]` del progetto.
Per costrutto: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Valori riconosciuti:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # eccezioni FFI / convenzioni
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // scatta (fn deve essere snake_case)
type bad_type is Int;    // scatta (type deve essere PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

La riga sorgente supera `[lint.style].max_line_length` caratteri.
Conta i *caratteri* UTF-8, non i byte. Valore predefinito 100; imposta a 0 per disabilitare.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Il corpo della funzione supera `[lint.style].max_fn_lines`. La lunghezza è calcolata
dallo span sorgente dell'elemento — dalla parola chiave `fn` fino alla parentesi graffa di chiusura.
Valore predefinito 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

La funzione dichiara più parametri di `[lint.style].max_fn_params`.
Valore predefinito 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Un'espressione `match` ha più rami di `[lint.style].max_match_arms`.
Attraversa l'AST, quindi i `match` annidati vengono controllati indipendentemente. Valore predefinito 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Una funzione o un tipo pubblico è privo di un commento di documentazione `///`. Il rilevamento analizza
le righe sorgente immediatamente sopra l'elemento, saltando le righe vuote
e gli attributi `@`, finché non incontra `///` (silenziata) o qualsiasi altra cosa
(scatta).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // scatta

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // silenziata
```

### `architecture-violation` — *error* {#architecture-violation-error}

Un `mount` attraversa un confine di livello (non presente in `allow_imports`) oppure
corrisponde a un divieto esplicito. Disattivata per impostazione predefinita; abilitala dichiarando livelli
e/o divieti:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Risoluzione dei livelli: vince la corrispondenza di prefisso di segmento superiore più specifica.
Risoluzione dei divieti: una chiave come `"core.crypto"` copre `core.crypto` e
ogni percorso annidato sottostante (`core.crypto.sign`, …); funzionano anche i pattern
glob (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Una meta-regola che copre ogni voce definita dall'utente in `[[lint.custom]]`
che utilizza il blocco `[lint.custom.ast_match]` al posto di un `pattern`
regex. Ogni regola utente emette diagnostiche con il proprio `name` e
partecipa al flusso standard delle severità (`[lint.severity]`,
override per singolo file, `@allow(...)` nel sorgente, il filtro `--severity`).

Il matcher AST espone quattro forme — copertura esaustiva dei
pattern che la maggior parte dei team desidera esprimere senza scrivere un pass in Rust:

| `kind` | Selettori | Scatta su |
|--------|-----------|-----------|
| `method_call` | `method = "<name>"` | chiamate `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | chiamate libere con percorso puntato (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | elementi annotati con `@attr` |
| `unsafe_block` | (nessuno) | ogni blocco `unsafe { … }` |

Esempio pratico:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Le regole basate su pattern AST sono strettamente più precise delle regole regex:
attraversano il modulo analizzato tramite `verum_ast.Visitor`, quindi non
scattano su testo presente all'interno di stringhe letterali o commenti. Lo schema completo è
documentato in
[`[[lint.custom]]` · Regole con pattern AST](/it/docs/reference/lint-configuration#ast-pattern-rules).

## Regole cross-file {#cross-file-rules}

Queste regole operano sull'intero corpus assemblato, non su un file alla
volta. Vengono eseguite nella fase di post-aggregazione dopo il completamento di tutti i passaggi
per singolo file, quindi hanno visibilità sull'intero grafo dei `mount`, sull'intero insieme
dei simboli pubblici e sul sorgente di ogni file. Sono utili per regole che
richiedono una visione a livello di progetto: rilevamento di cicli, ricerca di codice morto,
coerenza dell'API pubblica.

### `circular-import` — *error* {#circular-import-error}

DFS sul grafo dei `mount`; segnala ogni ciclo una sola volta al suo nodo
d'ingresso, includendo l'intera catena nel messaggio (`a → b → c → a`).
Scatta solo sui cicli interamente contenuti nel corpus — `mount-cycle-via-stdlib`
intercetta la variante più insidiosa in cui il ciclo passa attraverso una
riesportazione della libreria standard.

```verum
// scatta — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a dipende da b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // e b dipende da a — ciclo
public fn from_b() { a.from_a(); }
```

Correzione standard: estrai i tipi condivisi in un terzo modulo foglia
che entrambi possano montare.

### `orphan-module` — *hint* {#orphan-module-hint}

Un file `.vr` sotto `src/` che nessun altro file monta. Salta le
convenzioni di entry-point (`main.vr` / `lib.vr` / `mod.vr`) e qualsiasi
file il cui nome puntato abbia un prefisso già montato —
`mount foo` copre implicitamente `foo.bar`.

### `dead-module` — *hint* {#dead-module-hint}

Un file non raggiungibile da alcun entry point lungo il grafo dei `mount`.
Differisce da `orphan-module`: `orphan-module` significa *«nessuno lo monta»*;
`dead-module` significa *«nessuna catena di mount a partire da un entry point lo raggiunge»* —
un file può essere montato ma irraggiungibile quando la catena stessa è morta.

### `unused-public` — *hint* — opt-in {#unused-public-hint-opt-in}

Simbolo pubblico il cui nome non compare come identificatore autonomo
in nessun altro file. È un'euristica — ridenominazioni qualificate e uso
riflessivo sono fuori ambito; è disattivata per impostazione predefinita per evitare segnalazioni superflue su
progetti di libreria i cui consumatori vivono al di fuori del workspace. Abilitala
tramite:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Simbolo non pubblico privo di chiamanti nel proprio file. Integra
`unused-public`; insieme coprono il codice morto su entrambi i lati del
confine di visibilità. Salta `main` / `init` / `_start` —
gli entry-point del runtime sono referenziati esternamente.

```verum
// scatta — helper è privato e non viene mai chiamato
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// silenziata — main chiama helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Usa `@allow("unused-private")` sulla dichiarazione quando il simbolo
è intenzionalmente mantenuto per un uso futuro; la regola tace
per quel singolo elemento senza disabilitarsi sull'intero file.

### `inconsistent-public-doc` — *hint* — opt-in {#inconsistent-public-doc-hint-opt-in}

Un modulo esporta K simboli pubblici, M dei quali hanno commenti di documentazione
`///`. Scatta quando 0 < M < K — il caso di incoerenza. I casi «tutto o
niente» non vengono segnalati (alcuni moduli legittimamente non necessitano di documentazione;
è una scelta dell'utente). Abilitala tramite:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Un file del corpus utente monta un percorso della libreria standard (`core.X`, o
il legacy `stdlib.X`) il cui primo segmento dopo il prefisso si sovrappone a un
namespace utente di primo livello. Intercetta il ciclo di andata e ritorno che
`circular-import` non rileva perché la libreria standard è una scatola nera dal
punto di vista del linter. I falsi positivi sono rari ma possibili — sopprimili
con `@allow("mount-cycle-via-stdlib")` quando il percorso è un inoltro legittimo
di un nome differente.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

La firma di un simbolo pubblico menziona `&unsafe` o `unsafe fn`.
Intercetta la fuga involontaria di superficie unsafe al confine dell'API pubblica
del progetto. La scansione della firma avviene a livello testuale sul
sorgente della dichiarazione; il tasso di falsi positivi è basso perché
quei token non compaiono praticamente mai in codice sicuro.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Un pass di verifica guidato dall'AST (`BoolEqInConjunctionPass` in
`lint_engine.rs`) che segnala i controlli di uguaglianza booleana all'interno
di congiunzioni logiche (per esempio `flag == true && ...` o `a == false && ...`)
dove un predicato booleano diretto o una negazione è più chiaro ed evita una
codifica SMT ridondante.

## Riferimento incrociato severità / categoria {#severity-category-cross-reference}

| Regola | Cat. | Predefinito | Implementazione |
|--------|------|-------------|-----------------|
| `missing-context-decl` | safety | error | scansione testuale |
| `deprecated-syntax` | style | error | scansione testuale + autofix |
| `mutable-capture-in-spawn` | safety | error | scansione testuale |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | scansione testuale |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | scansione testuale |
| `missing-error-context` | safety | warn | scansione testuale |
| `large-copy` | performance | warn | scansione testuale |
| `unused-result` | safety | warn | scansione testuale |
| `missing-cleanup` | safety | warn | scansione testuale |
| `unbounded-channel` | performance | warn | scansione testuale |
| `missing-timeout` | safety | warn | scansione testuale |
| `redundant-clone` | performance | warn | scansione testuale |
| `empty-match-arm` | style | warn | scansione testuale |
| `todo-in-code` | style | warn | scansione testuale |
| `unsafe-ref-in-public` | safety | warn | scansione testuale |
| `cbgr-hotspot` | performance | info | scansione testuale |
| `single-variant-match` | style | hint | scansione testuale |
| `missing-type-annotation` | style | hint | scansione testuale |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (corpus) |
| `orphan-module` | style | hint | **AST** (corpus) |
| `unused-public` | style | hint | **AST** (corpus, opt-in) |
| `unused-private` | style | hint | **AST** (corpus) |
| `dead-module` | style | hint | **AST** (corpus) |
| `inconsistent-public-doc` | style | hint | **AST** (corpus, opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (corpus) |
| `pub-exports-unsafe` | safety | warn | scansione testuale |
| `parse-error` | safety | error | meta-regola del parser |
| `custom-ast-rule` | style | warn | **AST** (definita dall'utente) |
| `shadow-binding` | style | info | scansione testuale |

Le regole guidate dall'AST (basate su `verum_ast.Visitor`) hanno zero falsi positivi
sul proprio ambito di analisi — `redundant-refinement` non può essere ingannata da un
`{ true }` dentro una stringa letterale o un commento, cosa che invece potrebbe accadere
a una regola basata su scansione testuale. I due motori si completano a vicenda: le regole AST
leggono la *struttura*, quelle a scansione testuale leggono le *stringhe*, e ciascuno è lo
strumento adatto a una specifica forma di evidenza.

## Famiglie di lint interne al compilatore {#compiler-internal-lint-families}

Le regole autonome di `verum lint` sopra elencate usano identificatori in
**kebab-case** e sono enumerate da `verum lint --list-rules`. Un insieme
separato di lint interni al compilatore (definiti in `verum_compiler::lint`)
scatta durante la compilazione (`verum build`) per intercettare le divergenze
nei sottosistemi degli intrinseci, staged-meta e della libreria standard. Tali
regole usano identificatori in **snake_case** e codici `Wxxxx` / `Exxxx` tratti
da tre intervalli:

* `09xx` — diagnostiche sulle chiamate a intrinseci (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnostiche sulla valutazione staged-meta (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — rischi legati alle API della stdlib (`W0505` / `E0500`).

Su `verum build`, `-D <name>`, `-W <name>`, `-A <name>` e `-F <name>`
configurano i lint di build accettati da `verum_compiler::lint::LintConfig`
(tutte le regole `intrinsic_*` / `missing_intrinsic`, `missing_docs`,
`missing_param_docs`, `doc_integrity` e `warnings`). Queste famiglie interne al
compilatore sono distinte dal catalogo di `verum lint` e non compaiono in
`verum lint --list-rules`.

### `intrinsic_*` — diagnostiche sulle chiamate a intrinseci {#intrinsic-intrinsic-call-diagnostics}

Scatta quando una funzione annotata con `@intrinsic("name")` viene referenziata
in un modo che non corrisponde alla forma registrata nel registro.

| Regola                       | Predefinito | Codice Warn / Error | Scatta su                                                                       |
|------------------------------|-------------|---------------------|---------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn        | `W0901` / `E0901`   | Riferimento a un `@intrinsic("name")` la cui voce nel registro è assente.      |
| `intrinsic_arg_count`        | error       | `W0900` / `E0902`   | Numero errato di argomenti in un sito di chiamata a un intrinseco registrato.   |
| `intrinsic_arg_type`         | error       | `W0900` / `E0903`   | Tipo di argomento errato — il controllo di tipo dell'intrinseco ha rifiutato la forma della chiamata. |
| `intrinsic_protocol_bound`   | error       | `W0900` / `E0904`   | Il tipo dell'argomento non soddisfa il vincolo di protocollo dell'intrinseco (es. `Add` per `+`). |
| `intrinsic_platform`         | error       | `W0900` / `E0905`   | L'intrinseco non è disponibile sulla piattaforma target corrente.               |
| `intrinsic_const_eval`       | error       | `W0900` / `E0906`   | La chiamata a intrinseco valutata con `@const` ha divergenze o ha prodotto un errore tipizzato. |
| `intrinsic_deprecated`       | warn        | `W0902` / `E0900`   | Riferimento a un intrinseco registrato ma deprecato; suggerisce la sostituzione. |
| `intrinsic_unstable`         | warn        | `W0903` / `E0900`   | Riferimento a un intrinseco instabile; la promozione a allow disattiva l'avviso. |

### Diagnostiche staged-meta {#staged-meta-diagnostics}

Scatta dal valutatore staged-meta (passaggi di valutazione `meta fn` /
`meta(N)` / `@const` / `@derive` / `@cfg`) quando viene violata la disciplina
degli stadi.

| Regola                  | Predefinito | Codice Warn / Error | Scatta su                                                                                       |
|-------------------------|-------------|---------------------|-------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error       | `W1000` / `E1001`   | `quote { ... }` in una funzione `meta` / `meta(N)` genera codice per lo stadio sbagliato (lo Stadio N deve generare lo Stadio N−1). |
| `cross_stage_call`      | error       | `W1000` / `E1002`   | Una funzione `meta` di stadio superiore chiama direttamente una funzione di stadio inferiore anziché generare codice che la chiami. |
| `stage_overflow`        | error       | `W1000` / `E1003`   | La funzione dichiara uno stadio che supera `max_stage_level` configurato in `Verum.toml`.       |
| `cyclic_stage`          | error       | `W1000` / `E1004`   | Il grafo delle chiamate tra funzioni `meta` contiene un ciclo (non terminerebbe a tempo di compilazione). |
| `invalid_stage_escape`  | error       | `W1000` / `E1005`   | L'escape di stadio `$(stage N){ expr }` (o `lift(expr)`) specifica uno stadio non valido o non vincolato. |
| `unused_stage`          | warn        | `W1001` / `E1000`   | Una funzione `meta(N)` è definita ma non viene mai invocata durante la compilazione.            |
| `stage_downgrade`       | warn        | `W1002` / `E1000`   | Una funzione `meta(N)` genera codice solo per lo Stadio N−2 o inferiore e può essere declassata a uno stadio più basso. |

### Rischi delle API della stdlib {#stdlib-api-hazards}

| Regola            | Predefinito | Codice Warn / Error | Scatta su                                                                                         |
|-------------------|-------------|---------------------|---------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn        | `W0505` / `E0500`   | `Map.get(key)` utilizzato laddove `Map.get_or(key, default)` o il pattern matching sul ritorno `Maybe` è l'idioma raccomandato. |

## Come controllare la severità delle regole {#how-to-control-rule-severity}

Tre modalità, dalla più fine alla più ampia:

```toml
# 1. Per singola regola, tramite nome (più precisa)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Per preset
[lint]
extends = "strict"           # promuove i warning di safety/verification a errori

# 3. Per categoria — implicita attraverso la tabella dei preset sopra.
```

In più, controllo sul sito di chiamata direttamente nel sorgente — i nomi di
regola in kebab-case devono essere racchiusi tra virgolette come stringhe
letterali (senza virgolette, `unused-import` viene analizzato come sottrazione).
In caso di sovrapposizione vince lo span sorgente più specifico, e `@allow`
sopprime le diagnostiche corrispondenti prima che venga eseguita la ricerca
della severità nella configurazione:

```verum
@allow("unused-import", reason = "necessario affinché la macro derive lo veda")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* reimposta su questo tipo un controllo più rigoroso */ };
```

Il nome della regola passato a `@allow` / `@deny` / `@warn` è lo stesso
identificatore in kebab-case mostrato in `verum lint --list-rules`.

## Vedi anche {#see-also}

- **[Riferimento → Configurazione del lint](/it/docs/reference/lint-configuration)** — schema completo.
- **[Riferimento → Comandi CLI → `verum lint`](/it/docs/reference/cli-commands#verum-lint)** — flag.
- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
