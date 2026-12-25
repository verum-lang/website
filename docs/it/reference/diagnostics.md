---
title: Codici diagnostici
description: I codici diagnostici che incontrerai più frequentemente, il loro significato e le loro cause abituali.
locale: "it"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/it/docs/reference/diagnostics"
---

# Codici diagnostici {#diagnostic-codes}

Ogni diagnostica del compilatore porta un codice stabile:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Questa pagina illustra i codici che incontrerai più frequentemente, non tutti:
il registro interno del compilatore ne contiene molti di più, e
`verum explain <code>` stampa la descrizione per qualsiasi codice, elencato qui
o meno.

I codici sono raggruppati per categoria e l'intervallo numerico indica quale
fase ha rifiutato il programma. Spesso questo basta per capire dove cercare: un
`E1xx` significa che il compilatore non ha trovato un nome, quindi il problema è
un `mount` o un errore di ortografia; un `E4xx` significa che ha trovato tutto
e i tipi sono in disaccordo.

| Intervallo | Categoria | Fase |
|------------|-----------|------|
| `E0xx` | Parsing | Analisi lessicale e sintattica |
| `E1xx` | Risoluzione dei nomi | Associazione dei nomi alle dichiarazioni |
| `E2xx` | Modulo | Risoluzione `mount` e visibilità |
| `E3xx` | Memoria | CBGR (riferimenti generazionali basati su capability): spostamenti, prestiti, lifetime |
| `E4xx` | Tipo | Inferenza, unificazione, protocolli |
| `E5xx` | Verifica | Contratti, tipi di raffinamento, SMT |
| `E6xx` | Contesto | Il sistema di dipendenze `using [...]` |
| `E7xx` | Async | Future, task, cancellazione |
| `E8xx` | FFI | Confine esterno e ABI |
| `E9xx` | Interno | Bug del compilatore — segnalare |

## I codici a quattro cifre seguono uno schema diverso {#four-digit-codes-are-a-different-scheme}

Un codice con QUATTRO cifre dopo la `E` non segue la tabella sopra e leggerlo
come se la seguisse ti indirizza alla fase sbagliata: `E0101` è un errore di
**memoria**, non un errore di parsing.

    error<E0101>: use-after-free detected          ← memoria, non parsing E0xx
    error<E0900>: denied lint: unstable intrinsic  ← lint, una categoria per cui la
                                                     tabella a tre cifre non ha
                                                     alcun intervallo

| Intervallo | Categoria | Codici | Esempio |
|------------|-----------|--------|---------|
| `E00xx` | Parsing / Interno | 11 | `E0001` corpo di funzione o punto e virgola attesi |
| `E01xx` | Memoria | 3 | `E0101` rilevato use-after-free |
| `E02xx` | Tipo | 5 | `E0203` il tipo di errore dell'operando di `?` non si converte |
| `E03xx` | Tipo / Contesto / Verifica | 19 | `E0307` vincolo avanzato di protocollo non soddisfatto |
| `E04xx` | Modulo / Nome / Parsing / Tipo | 9 | `E0401` il bootstrap della stdlib non ha potuto risolvere la superficie di un modulo |
| `E05xx` | Lint / Verifica | 2 | `E0500` lint negato (generale) |
| `E06xx` | Tipo | 2 | `E0601` pattern non esaustivi |
| `E07xx` | Contesto / Interno | 3 | `E0700` la generazione di codice VBC ha ricevuto una forma di input errata |
| `E08xx` | Contesto / Interno | 4 | `E0800` la monomorfizzazione VBC ha ricevuto una forma di input errata |
| `E09xx` | Lint | 7 | `E0900` lint negato: intrinseco instabile |
| `E10xx` | Lint | 6 | `E1000` lint negato: stage inutilizzato |

## La famiglia di parsing è esadecimale {#the-parse-family-is-hexadecimal}

Quarantotto codici contengono una LETTERA dove ci si aspetta una cifra — da
`E0A0` a `E0E2`. Non sono refusi. La famiglia di parsing è numerata in
ESADECIMALE, e lo è sempre stata: `E010` è l'errore di parsing 16, non 10, ed
`E0E2` è l'errore di parsing 226. Sotto `E0A0` ogni codice si scrive con sole
cifre, quindi nulla nella pagina rivela la base — motivo per cui la famiglia si
legge come decimale finché improvvisamente non lo è più.

Ognuno dei 48 è un errore di parsing, quindi la riga `E0xx` della prima tabella
è comunque il punto giusto in cui guardare.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Intervallo | Conteggio | Primo | Ultimo |
|------------|-----------|-------|--------|
| `E0Axx` | 13 | `E0A0` throw senza espressione | `E0AC` yield non valido |
| `E0Bxx` | 16 | `E0B0` argomenti di tipo generico con parentesi angolare non chiusa | `E0BF` operatore unario non valido |
| `E0Cxx` | 10 | `E0C0` stringa mancante nel letterale etichettato | `E0C9` pattern let non valido |
| `E0Dxx` | 6 | `E0D0` separatore finale | `E0D5` parametri shape vuoti |
| `E0Exx` | 3 | `E0E0` parola chiave Rust usata | `E0E2` sintassi di macro Rust |

L'intervallo `E0Exx` è l'intervallo di migrazione da Rust ed è ampio esattamente
tre codici: una parola chiave Rust (`E0E0`), un nome di tipo Rust (`E0E1`), una
chiamata a macro `name!(...)` (`E0E2`). Sono gli unici tre codici nell'intero
registro la cui descrizione menzioni Rust.

Il registro contiene 361 codici in totale — 202 a tre cifre, 111 a quattro
cifre, 48 esadecimali. Le sezioni seguenti trattano le famiglie a tre cifre, che
sono quelle incontrate dai programmi ordinari; per qualsiasi codice in uno
qualunque dei tre schemi, `verum explain <code>` ne stampa la voce, e per
`E0E2` stampa l'intera tabella di mappatura da Rust a Verum.

## Parsing — `E0xx` {#parse-e0xx}

| Codice | Significato | Emesso? |
|--------|-------------|---------|
| `E001` | letterale di carattere non terminato | sì |
| `E002` | sequenza di escape non valida | sì |
| `E003` | letterale numerico non valido | sì |
| `E004` | letterale di carattere vuoto | sì |
| `E005` | sintassi di interpolazione non valida | sì |
| `E006` | token o carattere sconosciuto | sì |
| `E007` | letterale in virgola mobile non valido | **no** |

`E007` è una voce del registro senza alcun punto di emissione: un float
malformato viene segnalato dal codice del letterale intero o da `E001` sul
token successivo. È citato qui perché il codice esiste e chi lo cerca possa
saperlo, anziché chiedersi perché non compaia mai.

Un errore di parsing che merita di essere segnalato separatamente, perché alla
prima lettura appare strano: inserire un letterale record direttamente nello
scrutinio di un `match` fa interpretare al parser la `{` del letterale come il
corpo del `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // bind first
match s { ... }
```

## Risoluzione dei nomi — `E1xx` {#name-resolution-e1xx}

| Codice | Significato | Emesso? |
|--------|-------------|---------|
| `E100` | variabile non definita | sì |
| `E101` | tipo non trovato — nessuna dichiarazione con quel nome è nello scope | sì |
| `E102` | numero errato di argomenti per una funzione o un metodo | sì |
| `E103` | campo non trovato sul tipo | sì |
| `E104` | definizione duplicata | **no** |
| `E105` | nome ambiguo — potrebbe riferirsi a più protocolli o essere importato da più di un modulo | sì |
| `E106` | segnaposto di tipo non risolto | sì |

`E104` non ha punti di emissione — una ridichiarazione viene segnalata dai
codici di tipo. `E106` mancava in questa tabella e viene effettivamente emesso:
è quello che si ottiene quando un tipo è *referenziato ma mai definito*,
distinto da `E101` (tipo non definito in un punto d'uso).

`E102` copre anche la chiamata di una funzione con troppo pochi argomenti — il
messaggio indica l'arità:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` è quello da leggere con attenzione quando il nome di un campo *sembra*
corretto. Significa che il tipo non ha quel campo — di solito una ridenominazione
che il punto di chiamata non ha seguito (`pre_release` vs `prerelease`,
`peer_addr` vs `peer`).

## Modulo — `E2xx` {#module-e2xx}

| Codice | Significato | Emesso? |
|--------|-------------|---------|
| `E200` | importazione non trovata | **no** — vedi sotto |
| `E201` | importazione circolare | sì |
| `E202` | errore di visibilità — l'elemento indicato non è visibile da questo modulo | sì |
| `E203` | modulo non trovato | **no** — vedi sotto |
| `E204` | dipendenza circolare tra costanti | sì |

:::note{title="Importazioni e moduli mancanti vengono segnalati sotto E401 ed E402"}
`E201` (importazione circolare), `E202` (errore di visibilità — che applica la
privacy di moduli e campi) ed `E204` (dipendenza circolare tra costanti) sono
attivamente emessi dal type checker.

`E200` ed `E203` sono voci del registro prive di punti di emissione. Moduli
mancanti e simboli importati mancanti vengono invece segnalati sotto i codici
di tipo `E4xx`:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Se vedi `E402` per un modulo mancante o `E401` per un simbolo mancante in
un'istruzione `mount`, consulta la tabella `E4xx` qui sotto — quei codici
racchiudono più significati oltre ai fallimenti di ricerca dei moduli.
:::

Per `E202` su un [campo di record](/it/docs/language/types#field-visibility), usa
il costruttore pubblico o i metodi di accesso del tipo. Se il compilatore
segnala [metadati di visibilità](/it/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)
mancanti, ricompila dai sorgenti il cog dichiarante.

## Memoria — `E3xx` {#memory-e3xx}

| Codice | Significato |
|--------|-------------|
| `E310` | conflitto di prestito; inoltre uso dopo spostamento, indice non valido e un riferimento `&checked` che può sfuggire |
| `E311` | campo già preso in prestito — impossibile prendere in prestito mentre un suo campo lo è |
| `E312` | errore di lifetime |
| `E313` | impossibile spostare un valore mentre è in prestito |
| `E314` | conflitto di prestito |
| `E302` | valore affine usato in un ciclo |
| `E303` | valore lineare non consumato esattamente una volta |
| `E304` | valore affine usato più di una volta |
| `E305` | uso di un valore non inizializzato o parzialmente inizializzato |
| `E306` | violazione di capability |
| `E320` | allocazione sullo stack supera il limite di sicurezza |
| `E321` | rilevata ricorsione illimitata |
| `E370` | violazione di positività in un tipo ricorsivo |

Vedi [CBGR](../language/cbgr.md) per il modello di riferimento a tre livelli
che queste diagnostiche applicano.


## Tipo — `E4xx` {#type-e4xx}

Quattro di questi codici hanno più di un significato. La tabella riporta la
formulazione propria del registro, perché il secondo significato è di solito
quello che incontrerai:

| Codice | Significato |
|--------|-------------|
| `E400` | mancata corrispondenza di tipo |
| `E401` | un nome non è stato trovato nel modulo indicato; inoltre assegnazione o cast non valido |
| `E402` | **modulo non trovato**; inoltre `Send` non implementato e aritmetica mista `Int`/`Float` |
| `E403` | tipo infinito (autoreferenziale); inoltre `Sync` non implementato e funzione non definita |
| `E404` | il tipo inferito non è completamente determinato — annotalo; inoltre implementazione di protocollo mancante e campo o metodo sconosciuto |
| `E405` | metodo di protocollo non implementato |
| `E406` | fallimento dell'inferenza dei tipi |
| `E407` | tipo ricorsivo senza indirezione |
| `E408` | mancata corrispondenza di arità dell'argomento di valore dipendente |
| `E412` | il valore non è una funzione |
| `E413` | mancata corrispondenza del parametro generico costante |
| `E414` | tipo ambiguo: non inferibile senza ulteriore contesto |
| `E415` | il nome non è un tipo |
| `E416` | `?` usato al di fuori di una funzione |
| `E417` | ciclo tra definizioni di tipi |
| `E418` | il tipo esistenziale sfugge al proprio scope |
| `E419` | vincolo esistenziale non soddisfatto |
| `E420` | mancata corrispondenza di kind |
| `E421` | mancata corrispondenza di arità del costruttore di tipo |
| `E422` | il tipo associato non può essere risolto |
| `E423` | tipo associato ambiguo |
| `E424` | vincolo negativo violato |
| `E425` | sovrapposizione di specializzazione |
| `E426` | vincolo di ordine superiore (higher-kinded) non soddisfatto |
| `E429` | un pattern refutabile in una posizione che deve sempre avere corrispondenza |

`E400` copre le mancate corrispondenze di tipo su valori, permessi di
riferimento e proprietà dei chiamabili, così come gli errori di metodo mancante e
ricevitore non risolto durante il controllo dei tipi dei metodi.

### `E429` — il pattern deve avere corrispondenza {#e429-the-pattern-has-to-match}

Tre posizioni associano esattamente una volta rispetto a un solo valore, quindi
un pattern usato lì deve corrispondere sempre: un parametro di funzione
(confrontato con qualsiasi cosa passi il chiamante), un semplice `let` e la
clausola `let` di una comprehension (associata una volta per riga).

```verum
let n = 5;
let 7 = n;                       // E429: a literal matches one value of many
let 1..=9 = n;                   // E429: a range, same objection
let 1 | 2 = n;                   // E429: an or-pattern, an alternative can fail

set{ y for x in xs let 7 = x }   // E429: the clause binds once per row
```

Il caso refutabile ha la sua forma dedicata — `let … else { … }` — e una
comprehension filtra con una clausola `if` PRIMA di associare:

```verum
let Maybe.Some(x) = v else { return; };            // fine

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filter first
     let pair = email.split_once(&"@").unwrap() }  // then bind
```

:::caution{title="Un pattern di variante non viene ancora intercettato"}
`let Maybe.Some(x) = v;` senza `else` è ancora accettato e associa un payload
non verificato — leggere un campo di `x` dereferenzia poi null. Decidere la
refutabilità per una variante richiede il tipo risolto, mentre il controllo che
solleva E429 lavora sulla sintassi del pattern: un newtype a singola variante
destrutturato per nome (`let UserId(n) = id;`) corrisponde sempre e deve
restare legale. Finché quella metà non sarà completata, scrivi `let … else`
ogni volta che il tipo ha più di una variante.
:::

Un codice con tre significati non può essere consultato nel modo per cui è stata
pensata questa pagina — leggi il messaggio, non il numero. Questo sovraccarico è
il motivo per cui `E200`/`E203` sopra sono inattivi: le loro condizioni sono
state accorpate in `E401`/`E402` lasciando in piedi il namespace dei moduli.

Per `E400`, leggi il messaggio per identificare quali informazioni sui tipi sono
disponibili.

**Il compilatore non riesce a inferire il tipo del ricevitore.** In
`item.consume()`, il ricevitore è `item`. Controllane la definizione per un
errore precedente. Se una chiamata nell'inizializzatore è fallita, correggi
prima quella chiamata e ricontrolla. Se il ricevitore è un parametro di closure
non vincolato, forniscine il tipo. Quando il messaggio indica un tipo concreto e
un metodo mancante, verifica l'ortografia del metodo e i protocolli nello
scope.

**Una mancata corrispondenza di tipo** indica il tipo atteso e il tipo prodotto
dall'espressione. I casi comuni includono i seguenti.

**Un contenitore non è il suo elemento.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

L'indicizzazione restituisce l'elemento — `let y: Int = xs[0];` — e `xs.len()`
restituisce un conteggio. Una collezione non sostituisce mai un intero. Vedi
[Marcatori di coercizione](../language/coercion-markers.md) per quali tipi
possono sostituirne altri e perché i contenitori sono esclusi.

**Un tipo somma non è il suo payload.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Estrailo deliberatamente — `match`, `unwrap_or`, `?` — in modo che il caso
assente abbia una risposta.

**Un `Maybe` avvolto due volte.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() is ALREADY Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

La correzione consiste nel restituire direttamente `xs.first()`.

**Una chiamata indiretta richiede una firma risolta.**

Quando il compilatore non riesce a determinare il tipo di una funzione
memorizzata, la diagnostica identifica un parametro tramite la sua posizione
a base uno oppure punta al tipo di ritorno. Controlla gli argomenti di tipo
forniti quando costruisci o chiami la funzione. Per un tipo associato non
risolto, verifica quale implementazione di protocollo lo fornisce. Un limite di
annidamento o dimensione del tipo indica che il compilatore non è riuscito a
completare la verifica della firma.

**L'accesso nativo agli array richiede un layout di archiviazione noto.**

Un array fisso può usare archiviazione compatta oppure una rappresentazione a
lista. Per leggerne la lunghezza o accedere a un elemento, il compilatore nativo
deve sapere quale layout raggiunge quell'operazione. Controlla i valori di
ritorno su ciascun ramo e gli argomenti passati alla funzione nominata nella
diagnostica.

Per un errore all'interno di una funzione, il numero dell'istruzione VBC
(bytecode Verum) è una posizione a base zero nel bytecode della funzione. Un
messaggio che menziona il controllo dei parametri punta invece al layout degli
argomenti in ingresso. Includi il nome della funzione e la diagnostica completa
quando segnali un fallimento.

**Un vincolo su un chiamabile è distinto dalle sue proprietà osservate.**

Quando i vincoli sulle proprietà di un chiamabile sono in disaccordo, la
diagnostica mostra sia il vincolo richiesto sia le informazioni disponibili sul
corpo. Ad esempio, `bound: excludes {Async}` promette l'esecuzione sincrona,
mentre `bound: unrestricted` non fornisce alcuna promessa del genere.
`observed: unknown` significa che non è stato stabilito alcun insieme finito di
proprietà del corpo; non significa che la funzione sia nota come asincrona o
sincrona. Un limite superiore come `bound: at most {Async}` permette tale
proprietà senza affermare che sia stata osservata. Un valore noto
`observed: {Async}` viene visualizzato con il prefisso `async fn`, e un valore
noto `observed: Pure` non ha alcuna proprietà asincrona.

Queste annotazioni tra parentesi quadre sono evidenze diagnostiche, non
sintassi sorgente. Una callback con proprietà sconosciute non può comunque
soddisfare un vincolo che esclude `Async`. Vedi
[Funzioni](../language/functions.md) per le annotazioni dei chiamabili.

`E407` significa che un tipo contiene se stesso senza indirezione — un suo
valore richiederebbe dimensione infinita. Inserisci `Heap<T>`, che colloca
l'occorrenza ricorsiva dietro un'allocazione:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Nota che un *attraversamento* ricorsivo su un albero del genere richiede che lo
`Heap` venga aperto prima che il figlio venga passato oltre — passare `left`
dove è atteso un `&Tree` è un `E400`, non un `E407`.

## Verifica — `E5xx` {#verification-e5xx}

| Codice | Significato |
|--------|-------------|
| `E500` | contratto violato |
| `E501` | predicato di raffinamento non valido; inoltre: una funzione meta dichiarata pura ha effetti collaterali |
| `E502` | una funzione meta usa contesti runtime, che non sono disponibili a tempo di compilazione |
| `E503` | una funzione pura ha effetti collaterali |
| `E504` | `.await` usato al di fuori di un contesto async |
| `E505` | la funzione corecorsiva è non produttiva |
| `E506` | l'argomento meta viola il proprio tipo di raffinamento |

`E501` **è** un rifiuto del tuo programma, e questo paragrafo in precedenza
diceva il contrario — che il solver avesse esaurito il budget. Quella era la
formulazione del registro, non quella del compilatore. Il codice ha esattamente
due punti di emissione e nessuno dei due menziona un timeout:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Cercare il codice stesso con grep è il comando ovvio e quello sbagliato:
`.code("E501")` e il messaggio che trasporta si trovano su righe diverse,
quindi una ricerca per riga ti mostra il codice senza il testo oppure il testo
senza il codice. I due messaggi sopra sono ciò che costruiscono i punti di
emissione.

Leggilo quindi come «il predicato stesso non è un raffinamento valido», oppure
come una violazione di purezza in una funzione meta. Vedi
[Tipi di raffinamento](../language/refinement-types.md).

`E504` è stato corretto nello stesso passaggio e per la stessa ragione. Il
registro lo chiama «postcondizione non stabilita»; il suo unico produttore nel
type checker segnala

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

che è ciò che il lettore vedrà effettivamente. Questo è invisibile al gate dei
codici di errore del sito, perché il messaggio è assemblato come
`format!("E504: {}", message)` con il testo fornito da altrove — utile da
sapere se fai affidamento su quel gate per intercettare questa classe di errori.

## Contesto — `E6xx` {#context-e6xx}

| Codice | Significato | Emesso? |
|--------|-------------|---------|
| `E600` | contesto non fornito | sì |
| `E601` | conflitto di contesto | **no** |
| `E602` | ciclo di contesto | **no** |
| `E603` | mancata corrispondenza di contesto | sì |
| `E604` | contesto non consentito qui | sì |
| `E605` | contesto non definito | sì |
| `E606` | il contesto non ha alcun metodo del genere | sì |
| `E607` | sotto-contesto non valido | sì |
| `E608` | contesto escluso utilizzato | sì |
| `E609` | violazione transitiva di contesto negativo | sì |
| `E610` | protocollo non di contesto in una clausola `using` | sì |
| `E611` | violazione diretta di contesto negativo | sì |
| `E612` | conflitto di alias di contesto | sì |
| `E613` | contesto usato ma non dichiarato nella firma della funzione | sì |

`E600` significa che una funzione dichiarata `using [Database]` è stata chiamata
da uno scope privo di un `provide` per esso. Vedi
[Sistema di contesti](../language/context-system.md).

`E601` ed `E602` sono riservati anziché attivi. Entrambi venivano emessi in
passato — ma per condizioni appartenenti ad altre categorie: `E601` segnalava
una violazione di visibilità ed `E602` un nome ambiguo, nessuno dei quali è un
errore di contesto. Ora vengono segnalati sotto i codici che già avevano quel
significato, [`E202`](#module-e2xx) ed [`E105`](#name-resolution-e1xx), così che
il contratto sugli intervalli con cui si apre questa pagina — `E1xx` un nome,
`E6xx` il sistema di contesti — valga anche per loro. Oggi nulla emette `E601`
o `E602`.

## Async — `E7xx`, FFI — `E8xx`, Interno — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Nessuno di questi nove ha un punto di emissione"}
ogni codice qui sotto è una voce del registro che nessuna parte del compilatore
produce. Tre intere categorie sono riservate anziché attive.

| Codice | Significato | Emesso? |
|--------|-------------|---------|
| `E700` | future cancellato inaspettatamente | no |
| `E701` | violazione del confine async | no |
| `E702` | errore di join del task | no |
| `E800` | violazione FFI unsafe | no |
| `E801` | mancata corrispondenza ABI | no |
| `E802` | dereferenziazione di puntatore nullo in FFI | no |
| `E803` | tipo non valido per un operando const in assembly inline | sì |
| `E804` | l'operando di output in assembly inline non è un lvalue | sì |
| `E808` | `provide` duplicato per un singolo contesto | sì |
| `E900` | errore interno del compilatore | no |
| `E901` | asserzione del compilatore fallita | no |
| `E902` | stato inatteso del compilatore | no |

Sono elencati perché il registro li contiene e `verum --explain` risponde per
essi — non perché un programma possa provocarne uno. Un uso improprio di async
o un errore FFI emerge oggi come un ordinario errore di tipo `E4xx`, e un
fallimento interno come un panic con backtrace anziché come una diagnostica
codificata.

`make check-doc-error-codes` mantiene questo elenco fermo a quattordici codici
citati ma non emessi, in modo che la lista non possa crescere silenziosamente.
:::

Un `E9xx`, se dovesse mai apparire, è un bug del compilatore e mai un problema
del tuo programma. Segnalalo con l'input minimo che lo riproduce.

## Leggere una diagnostica {#reading-a-diagnostic}

Tre abitudini ripagano sempre:

1. **Inizia dalla prima espressione che fallisce.** Per una mancata
   corrispondenza di tipo, confronta `expected` con `found`. Potrebbe essere
   necessario modificare l'annotazione oppure l'espressione. Se una chiamata a
   metodo successiva non ha un tipo di ricevitore inferito, ricontrollala dopo
   aver corretto l'espressione precedente.
2. **Fidati del cursore più che della riga.** Le righe di contesto sono
   mostrate per orientamento; i caratteri `^^^^` indicano la sotto-espressione
   che ha fallito.
3. **Un `E1xx` prima di un `E4xx` di solito lo spiega.** Un nome che il
   compilatore non è riuscito a risolvere degrada tutto ciò che viene dopo.
   Correggi la prima diagnostica e riesegui prima di leggere il resto.
