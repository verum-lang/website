---
sidebar_position: 7
title: Modalità script
description: "Script Verum a file singolo senza boilerplate, con valutazione inline, preludio su richiesta, propagazione del codice di uscita, permessi granulari ed esecuzione tramite interprete o AOT nativo."
locale: "it"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/it/docs/getting-started/script-mode"
---

# Modalità script {#script-mode}

Gli script Verum sono singoli file `.vr` contenenti istruzioni di livello
principale (top-level). Utilizzano l'intero sistema di tipi, il modello di
memoria e la libreria standard del linguaggio senza bisogno di un file
`verum.toml`, di una `fn main()` esplicita o di ripetitive dichiarazioni
`mount` di boilerplate.

Questa pagina documenta ciò che la modalità script supporta, come scrivere ed
eseguire gli script Verum e il contratto applicato da parser, CLI e runtime.

---

## Avvio rapido {#quick-start}

Salva questo file autonomo come `squares.vr` ed eseguilo direttamente con
`verum run squares.vr` — non è richiesto alcun manifest `Verum.toml`:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Forma del sorgente e backend di esecuzione {#two-execution-roles-three-invocation-modes}

Verum distingue due **ruoli** che un file sorgente `.vr` può svolgere:

- Un'**applicazione Verum** dichiara `fn main()` e non ha un'intestazione da
  script. Viene eseguita nell'interprete (`verum run file.vr`) oppure compilata
  in un binario nativo (`verum run --aot file.vr` / `verum build file.vr`).

- Uno **script Verum** inizia con uno shebang `#!` al byte 0 (con tolleranza
  per il BOM UTF-8) oppure con un blocco di metadati inline `// /// script` in
  stile PEP-723. Le istruzioni di livello principale vengono eseguite
  nell'ordine del sorgente tramite un wrapper di ingresso sintetizzato. Uno
  script può anche dichiarare `fn main()` senza istruzioni di livello
  principale quando un eseguibile con shebang preferisce una funzione di
  ingresso esplicita.

Il backend di esecuzione determina se tale punto di ingresso viene eseguito
nell'interprete VBC (bytecode Verum, Livello 0) o come binario nativo compilato
(Livello 1 AOT):

| Backend | Forma del sorgente | Invocazione | Segnale |
|---|---|---|---|
| **Interprete** | Applicazione | `verum run file.vr [-- args…]` | `fn main()` (sincrona o asincrona) |
| **AOT** | Applicazione | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interprete** | Script | `verum file.vr [args…]` *oppure* `./file.vr` | Shebang `#!` al byte 0 |
| **Interprete** | Script | `verum run [--interp] file.vr [-- args…]` | `#!` o `// /// script` |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` o `// /// script` |
| **Binario autonomo** | Script | `verum build file.vr` | `#!` o `// /// script` |
| **Inline / Stdin** | Script | `verum -e '<code_or_expr>'` / `verum -` | Modalità script implicita |
| **Watch** | Script | `verum watch file.vr [--aot] [--clear] [-- args…]` | Riesegue al salvataggio |

Un file `.vr` privo di shebang non può usare la forma abbreviata
`verum file.vr`; invocarlo direttamente stampa un avviso di ripristino
esplicito:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Il tuo primo script {#your-first-script}

Salva questo codice come `hello.vr` e rendilo eseguibile:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # esecuzione tramite shebang del sistema operativo
verum hello.vr              # invocazione diretta (Livello 0, VBC in cache)
verum run --aot hello.vr    # binario nativo (Livello 1, AOT in cache con execve)
verum build hello.vr        # eseguibile nativo autonomo
```

(`-o <FILE>` su `verum build` è riservato alle emissioni terminali con
`--emit-obj` o `--emit-asm`; la compilazione di un eseguibile nativo autonomo
scrive nel percorso di output predefinito stampato da `verum build`.)

Il bytecode compilato viene memorizzato nella cache in `~/.verum/script-cache/`
(compresso con LZ4 ed espulsione LRU automatica) e i binari nativi compilati
vengono memorizzati in `~/.verum/script-aot-cache/`. Entrambe le cache
calcolano l'hash a partire dal sorgente di ingresso, dall'identità del
compilatore, dai flag di esecuzione, dalla politica dei permessi, dalle
funzionalità del linguaggio, dal digest della libreria standard incorporata e da
ogni dipendenza locale transitiva.

---

## Valutazione inline e stdin {#inline-eval-and-stdin}

Per comandi rapidi su una sola riga e pipeline di shell, passa il codice
direttamente con `-e` / `--eval` oppure tramite pipe via `-`:

```bash
verum -e '21 * 2'                        # le espressioni pure stampano automaticamente: 42
verum -e 'let x = 21; print(x * 2)'      # gli script multi-istruzione vengono eseguiti alla lettera
echo 'print(f"sum={6 * 7}");' | verum -  # legge lo script dallo standard input
```

Le invocazioni inline `-e` e `-` vengono eseguite in memoria senza creare file
temporanei né inquinare la cache degli script su disco, e segnalano numeri di
riga esatti in base 1 sotto `<eval>` o `<stdin>` indipendentemente dal fatto
che la directory di lavoro corrente contenga un file `verum.toml`.

---

## Preludio su richiesta senza boilerplate {#script-prelude}

Gli script non richiedono dichiarazioni `mount` di boilerplate per le comuni
attività di scripting. Quando uno script fa riferimento a uno qualsiasi dei
seguenti identificatori non associati, il compilatore inietta automaticamente
solo le esatte dichiarazioni `mount` selettive effettivamente utilizzate — con
sovraccarico zero per i moduli inutilizzati e nessuna contaminazione di
`core.prelude` delle librerie:

- **Processo e ambiente**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **File e percorsi**: `read_file`, `read_to_string`, `write_file`,
  `read_bytes`, `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Dati, testo e shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Tempo e HTTP**: `Duration`, `Instant`, `Http1Client`

Le dichiarazioni dell'utente, le istruzioni `mount` esplicite e i binding
`let` di livello principale hanno sempre la precedenza e oscurano in modo
pulito i nomi del preludio.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Istruzioni di livello principale, propagazione `?` e letterali `sh#` {#top-level-statements}

In modalità script, istruzioni e dichiarazioni si mescolano liberamente
nell'ordine del sorgente:

```verum
#!/usr/bin/env verum

// 1. Binding let e propagazione degli errori `?` di livello principale (Result o Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Letterali di comandi shell con escape POSIX automatico su ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Blocchi defer / errdefer e unsafe di livello principale.
defer print("(cleanup ran)");

// 4. Dichiarazioni di helper accanto alle istruzioni.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` di livello principale**: Funziona sia su `Result<T, E>` sia su
  `Maybe<T>` negli script senza dichiarare un tipo di ritorno. In caso di
  `Err(e)` o `None`, sia il Livello 0 sia il Livello 1 AOT stampano il payload
  dell'errore su `stderr` e terminano con uno stato di uscita diverso da zero.
- **Rilevamento con ambito di `await`**: Uno script diventa asincrono solo
  quando `await` compare al livello principale. Un `await` annidato dentro un
  blocco `async { ... }`, una closure o una dichiarazione `async fn` non forza
  lo script di livello principale a diventare asincrono.
- **Letterali di shell (`sh#"..."`)**: Ogni interpolazione `${expr}` subisce
  automaticamente l'escape per la shell tramite `Escaper.posix` prima di
  costruire un `ShellCommand`. Usa `$unsafe{expr}` solo quando desideri
  inserire intenzionalmente sintassi shell fidata.

---

## Codici di uscita {#exit-codes}

Il valore finale di uno script controlla lo stato di uscita del processo in
modo identico nel Livello 0 e nel Livello 1 AOT:

### Regola 1 — il valore `Int` finale diventa il codice di uscita {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Regola 2 — il valore `Bool` finale segue la convenzione Unix {#rule-2-tail-bool-follows-unix-convention}

`true` termina con `0` (successo); `false` termina con `1` (fallimento):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Regola 3 — qualsiasi altro valore termina con `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` e i valori strutturati terminano con `0`, a meno
che lo script non vada in panic, propaghi un fallimento tramite `?` o invochi
`exit(code)`.

---

## Metadati inline (`// /// script`) e `[profile]` {#frontmatter}

Gli script possono incorporare metadati TOML all'interno di commenti di riga
`// /// script` … `// ///` subito dopo lo shebang opzionale (oppure all'inizio
di un file privo di shebang):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Campi riconosciuti:

- `verum`: Requisito di versione minima della toolchain Verum (specifica
  semver, verificata prima dell'esecuzione).
- `dependencies`: Dipendenze inline di cog in forma breve (`"json@1"`) o in
  tabelle estese (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Le dipendenze locali `path` vengono risolte automaticamente anche da
  `verum lsp` per hover, completamento, diagnostica e vai-alla-definizione.
- `permissions`: Concessioni granulari di capability applicate dal runtime.
- `edition`: Stringa dell'edizione del linguaggio (informativa).
- `[profile]`: Impostazioni predefinite di esecuzione per singolo script
  (`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  Impostare `tier = 1` seleziona automaticamente l'esecuzione AOT di Livello 1
  in cache senza dover passare `--aot`.
- `[run]`: Impostazioni predefinite di runtime, incluso
  `default-permissions = [...]`, unite alle `permissions` e ai flag `--allow`
  da CLI.

---

## Modalità watch {#watch-mode}

Usa `verum watch` per rieseguire automaticamente uno script autonomo ogni
volta che il file stesso o file `.vr` adiacenti vengono modificati:

```bash
verum watch deploy.vr --clear               # interprete di Livello 0
verum watch bench.vr --aot -- --iterations 5 # Livello 1 AOT con argomenti inoltrati
```

---

## Perché scrivere script in un linguaggio verificato {#why-scripts-in-a-verified-language}

Gli script Verum ereditano le stesse garanzie delle applicazioni compilate:

- **Tipi di raffinamento**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  viene verificato prima che lo script esegua operazioni di I/O.
- **Sicurezza della memoria**: Il modello CBGR a tre livelli (**riferimenti
  generazionali basati su capability**) protegge i riferimenti predefiniti `&T`
  con un budget di controllo `< 15 ns`, mentre `&checked T` è verificato
  staticamente come sicuro con sovraccarico pari a `0 ns`.
- **Proprietà computazionali e contesti espliciti**: Le proprietà a tempo di
  compilazione (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) e i contesti di
  dipendenza espliciti `using [...]` funzionano in modo identico negli script e
  nei binari.
- **Libreria standard completa**: JSON, TOML, HTTP, SQLite, regex, glob, DSL
  per la shell e nursery per la concorrenza strutturata sono disponibili fin da
  subito.
- **Lo stesso verificatore formale**: Aggiungi `@verify(formal)` a una funzione
  all'interno di uno script e la stessa pipeline di verifica che controlla una
  libreria verificherà i contratti dello script.

---

## Esecuzione in sandbox degli script con i permessi {#sandboxing-scripts-with-permissions}

La CLI applica concessioni di permessi esplicite attraverso i gate di runtime e
nativi. Un sorgente privo sia di `permissions` nel frontmatter sia di flag di
permesso da CLI mantiene un'esecuzione senza restrizioni. Impostare
esplicitamente `permissions = []`, `default-permissions = []` oppure `--deny-all`
installa una politica di negazione totale con zero concessioni.

### Dichiarazione delle concessioni {#declaring-grants}

Ogni concessione ha un **tipo** (`kind`) e un **elenco di target** opzionale
separato da virgole:

| Tipo | Significato | Targettizzabile |
|---|---|---|
| `fs:read` | Lettura di file e metadati | Sì (`fs:read=./data`) — prefisso di percorso con normalizzazione lessicale di `..` |
| `fs:write` | Scrittura, creazione, ridenominazione o rimozione di file | Sì (`fs:write=./out`) — separato da `fs:read` |
| `net` | Connessioni in uscita e ascolto TCP/UDP/HTTP | Sì (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Lettura, enumerazione (`env.vars()`) e modifica di variabili d'ambiente | Sì (`env=PATH,APP_MODE`) |
| `run` | Avvio di sottoprocessi e comandi shell | Sì (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Confini FFI raw / syscall | Sì (nome del simbolo) |
| `time` | Modifica privilegiata dell'orologio | No (solo globale) |
| `random` | Seeding del CSPRNG dell'host | No (solo globale) |

Le concessioni sul filesystem impongono una separazione rigorosa tra lettura e
scrittura e la normalizzazione lessicale dei percorsi: concedere `fs:read=./data`
consente di leggere `./data/file.txt`, nega la scrittura di `./data/file.txt` e
blocca tentativi di traversal come `./data/../secret.txt`. Le concessioni
sull'ambiente filtrano l'enumerazione di `env.vars()` e controllano sia le
letture (`var`, `var_opt`) sia le modifiche (`set_var`, `remove_var`).

### Override da CLI {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # aggiunge una concessione di prefisso in sola lettura
verum run --allow=env=APP_MODE script.vr      # concede una singola chiave d'ambiente
verum run --deny-all script.vr                # nega ogni concessione
verum run --allow-all script.vr               # concede ogni ambito
verum script.vr                               # usa la politica del frontmatter
```

I flag `--allow` della CLI estendono le concessioni del frontmatter.
`--deny-all` e `--allow-all` sono override mutuamente esclusivi. La modalità dei
permessi e le concessioni vengono incluse sia nelle chiavi di cache VBC sia in
quelle AOT, in modo che un'esecuzione con restrizioni non riutilizzi mai una
voce di cache priva di restrizioni.

### Applicazione: lo stesso modello di politica tra i livelli {#enforcement-same-policy-model-across-tiers}

* **Interprete (Livello 0)**: Un `PermissionRouter` verifica sia le politiche
  basate su chiave hash (`PermissionAssert` / syscall raw) sia quelle basate su
  target stringa strutturati (`check_target`) dietro una cache sul percorso
  caldo `(scope, target_id)`. Le operazioni negate su filesystem, rete e shell
  restituiscono errori tipizzati `PermissionDenied`; i controlli negati
  sull'ambiente o su syscall raw sollevano un panic di permesso negato.

* **AOT (Livello 1)**: La politica risolta viene incorporata nel binario nativo
  a tempo di compilazione. I siti `PermissionAssert` consentiti incondizionatamente
  vengono elisi del tutto; i siti negati vengono abbassati a un'interruzione
  incondizionata per errore; le concessioni su target specifici vengono
  abbassate a controlli compatti su `target_id`.

### Limiti di applicazione {#enforcement-limits}

I permessi degli script sono un livello di capability del runtime del linguaggio,
non un container a livello di sistema operativo né una sandbox del kernel. I
simboli FFI raw non classificati al di fuori della tabella di confine del
runtime aggirano il gate FFI, e gli ambiti `Memory` e `Cryptography` restano
aperti per impostazione predefinita. I percorsi di esecuzione di `Engine`
incorporato, `Session` compilata e `World` annidato gestiscono l'ereditarietà
delle capability in modo indipendente. Per codice non fidato, combina i permessi
degli script Verum con l'isolamento a livello di sistema operativo (container,
seccomp o profili sandbox di macOS).

### Contratto del formato wire {#wire-format-contract}

L'interprete e il backend nativo condividono una mappatura stabile di tag a
byte per `PermissionAssert`:

| Byte | Ambito |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

I byte sconosciuti (`>= 11`) collassano su `Syscall` affinché i siti di
chiamata malformati falliscano in modo chiuso (fail-closed) sotto un controllo
più restrittivo.

---

## Il contratto {#the-contract}

1. **Segnale esplicito di script**: Uno shebang `#!` al byte 0 (con tolleranza
   per il BOM), un blocco frontmatter inline `// /// script` oppure la
   modalità esplicita inline/stdin (`verum -e` / `verum -`) attivano il parsing
   come script.
2. **Separazione netta dalle applicazioni**: I moduli di libreria e applicazione
   privi di intestazione da script restano invariati con sovraccarico del
   wrapper pari a zero.
3. **Parità tra livelli**: Interprete (Livello 0) e AOT nativo (Livello 1)
   concordano sulla risoluzione del punto di ingresso, sui codici di uscita,
   sulla gestione degli errori `?` di livello principale, sull'escape di `sh#`
   e sull'invalidazione della cache.
