---
sidebar_position: 25
title: "Letterali etichettati"
description: "Letterali validati a tempo di compilazione — sql#, json#, rx#, url#, d# e altri."
locale: "it"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/it/docs/language/tagged-literals"
---

# Letterali etichettati {#tagged-literals}

I letterali etichettati di Verum costituiscono il ponte tra una sequenza di byte e un
valore fortemente tipizzato e validato a tempo di compilazione. La grammatica consente qualsiasi
identificatore come tag; circa quaranta tag sono riconosciuti nativamente dal compilatore
e producono tipi reali (`SqlQuery`, `Regex`, `Uri`, …) anziché
`Text`.

La grafia è sempre la stessa:

```verum
tag#"content"          // riga singola — sequenze di escape elaborate
tag#"""content"""      // grezzo, multiriga — nessuna sequenza di escape
```

Il compilatore assegna a ciascun letterale etichettato il proprio **tipo** in fase di parsing —
questa metà funziona, ed è quella che conta per intercettare un `Uri`
usato dove era richiesto un `Int`.

:::warning{title="Il contenuto non viene validato"}
Un contenuto chiaramente non valido viene accettato da **ogni** tag. L'intera verifica consiste in tre file, e accompagna
l'affermazione in modo da poterla rieseguire:

```verum
// bad.vr — ogni letterale sotto è privo di senso per il proprio tag
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` termina con **0** senza diagnostiche. Sostituire ogni
letterale con uno ben formato termina ugualmente con 0, il che da solo non
proverebbe nulla — un verificatore che ignorasse il file restituirebbe 0 in entrambi i casi.
Per questo la verifica include un terzo file che DEVE fallire:

```verum
// mustfail.vr — il controllo
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Questo controllo svolge due compiti. Dimostra che il verificatore legge effettivamente il file
e dimostra che il tag ASSEGNA davvero un tipo al letterale — `Uri`, non `Text`.
Il tipo viene assegnato; solo il contenuto resta non esaminato. Pertanto un letterale
malformato non è oggi un errore di compilazione; prevedi il fallimento nel punto in cui
consumi il valore.
:::

## Perché i letterali etichettati? {#why-tagged-literals}

Un semplice `Text` non dice nulla al compilatore sulla forma dei byte
che trasporta. I letterali etichettati associano una **grammatica** e un **tipo risultato**:

| Scrivi                                 | Ottieni            | Validato da                    |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | parser JSON5 rilassato         |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | grammatica SQL                 |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | compilatore regex              |
| `url#"https://example.com/path"`       | `Uri`              | parser URL (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | parser ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | parser IPv4/IPv6               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | parser semantic versioning     |

La proprietà fondamentale: un valore malformato **non può esistere** in un programma
Verum. I validatori vengono eseguiti prima della generazione di qualsiasi codice.

## Il registro completo dei tag {#the-full-tag-registry}

La grammatica raggruppa i tag per categoria. Ogni categoria elencata di seguito è
accettata dal compilatore; i tag personalizzati ricadono sulle macro definite dall'utente.

### Scambio di dati {#data-interchange}

Tipi risultato, verificati passando ciascun letterale dove è richiesto un `Int`
e leggendo il tipo nominato dal compilatore:

```verum
json#"..."     → Json
json5#"..."    → Text            // NON è un tipo distinto — vedi sotto
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` è l'eccezione: produce un semplice `Text`, quindi è un alias solo
nella grafia e non porta alcuna disciplina di tipo a differenza degli altri. Se
desideri l'aiuto del type checker, scrivi `json#`.

`json#` implementa una grammatica **rilassata** — vicina a JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // chiavi senza virgolette
        features: [
            "refinement",
            "dependent",     // virgola finale ammessa
        ],
        /* commenti a blocco ammessi */
        quoted_ok: 'anche apici singoli',
    }
""";
```

L'esempio di grammatica rilassata sopra mostra lo *scopo* del tag; tieni presente dall'avviso
in cima a questa pagina che oggi il contenuto non viene effettivamente verificato
rispetto a tale grammatica, quindi compila anche un corpo che non è affatto JSON.

### Linguaggi di interrogazione {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 con estensioni comuni
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

I letterali SQL partecipano alla *tipizzazione strutturata delle query*: il compilatore
inferisce i tipi dei parametri e la forma della riga risultato dalle
variabili di bind della query.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Corrispondenza di pattern {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // globbing in stile shell
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

I letterali regex sono validati a tempo di compilazione. **Non** vengono compilati
in una regex — vedi il riquadro di pericolo in
[cookbook/regex](/it/docs/cookbook/regex), che misura ciò che `rx#"..."`
fa effettivamente oggi. La loro API pubblica è
[`text/regex`](/it/docs/stdlib/text).

:::danger{title="Dieci delle diciotto forme in questa pagina nominano un tipo che non esiste"}

Censimento di tutti i tipi dichiarati in `core/`, con i commenti
rimossi affinché un nome all'interno di uno di essi non venga scambiato per una dichiarazione:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Assenti: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Presenti e utilizzabili come tipi: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` e `ShellCommand`.
A differenza degli altri tag — che attualmente memorizzano una semplice stringa a runtime per cui le chiamate
a metodo vengono smistate su `Text` — **`sh#"..."` viene abbassato direttamente in
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) con escaping POSIX automatico
su `${expr}` tramite `Escaper.posix` e splice espliciti non sottoposti a escaping `$unsafe{expr}`
sia al Livello 0 sia al Livello 1 AOT (vedi
[Modalità script → Letterali `sh#`](/it/docs/getting-started/script-mode#top-level-statements)).
Per gli altri tag, la pagina sulle regex documenta l'attuale comportamento a stringa semplice.

Anche le due metà del compilatore discordano su `url#`: una tabella
indica `Url`, un'altra indica `Uri`, e `Uri` non è dichiarato da nessuna parte — il
verificatore segnalerà un metodo mancante "per il tipo `Uri`" su un tipo che
non esiste.

Fatta eccezione per `sh#"..."`, considera il registro dei tag sottostante come la superficie prevista e
costruisci valori tipizzati tramite il costruttore proprio di ciascun tipo quando esegui codice.
:::

### Identificatori {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // URI generico (sovrainsieme di URL)
email#"..."    → EmailAddress    // RFC 5321 locale+dominio
path#"..."     → Path            // percorso di file system, consapevole della piattaforma
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporali {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Alias: `date#`, `time#`, `datetime#`. Il compilatore disambigua
`d#"..."` ispezionando il contenuto — non è necessario alcun tipo esplicito.

### Rete {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 o v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Versionamento, codifica {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // validato in base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // codificato in percentuale → Text
```

### Strutturati {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // matrice in ordine per righe
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Codice / script {#code-script}

```verum
sh#"..."                      → ShellCommand  // `${expr}` con escape POSIX + splice `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // specifica formale
```

### Scientifici {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolazione: `${expr}` nei letterali etichettati {#interpolation-expr-inside-tagged-literals}

I letterali etichettati supportano l'interpolazione di espressioni con sostituzione **sicura rispetto alla cattura**
(*capture-safe*). La sequenza di escape è sempre `${expr}` — un singolo `$` è letterale.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

L'SQL generato è **parametrizzato** — non avviene alcuna concatenazione di stringhe.
`${table}` viene interpretato dal validatore SQL come posizione di identificatore;
`${id}` viene inferito come parametro. È così che i letterali etichettati neutralizzano
le injection: è il validatore, non il programmatore, a decidere dove gli splice sono sicuri.

Per JSON:

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Il validatore JSON richiede gli splice `${...}` in posizioni in cui è atteso un valore
JSON; inserire byte grezzi in posizione di chiave è un errore:

```verum
// Errore: ${user.field_name} in posizione di chiave JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Virgolette singole vs. triple {#single-vs-triple-quotes}

| Forma                | Escape? | Multiriga? | Regola di raddoppio per `"""` |
|----------------------|---------|------------|-------------------------------|
| `tag#"..."`          | sì      | no         | n/a                           |
| `tag#"""..."""`      | no      | sì         | `""""..."""" `                |

Il contenuto tra triple virgolette è **grezzo** — niente `\n`, niente `\t`. L'unico escape è
la regola delle quadruple virgolette: `"""` all'interno del contenuto si scrive come `""""`.

```verum
let literal = rx#""""bar"""";   // regex che corrisponde alla stringa bar"""
```

L'interpolazione (`${expr}`) funziona sia nella forma singola sia in quella tripla.

## Tag personalizzati {#custom-tags}

Il registro dei tag è chiuso per i validatori del compilatore, ma aperto per il
codice utente. Una macro definita dall'utente (`meta fn foo`) il cui nome corrisponde a un
tag sconosciuto intercetta il letterale in fase di parsing:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // analizza KDL a tempo di compilazione, emette un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regole per i tag personalizzati:

1. La macro **deve** essere dichiarata `meta fn` e restituire un `TokenStream`.
2. Il nome della macro è il tag.
3. Il corpo riceve il contenuto del letterale come `tt` (albero di token — byte
   UTF-8 grezzi incapsulati).
4. Gli errori di validazione vengono segnalati tramite `@error(...)`; la compilazione
   si interrompe con la diagnostica della macro.

## I letterali etichettati nel sistema dei tipi {#tagged-literals-in-the-type-system}

Il tipo risultato di un letterale etichettato interagisce con l'intero sistema dei tipi:

```verum
// Letterale etichettato raffinato:
let even: Int { self % 2 == 0 } = 42;

// Una regex con lunghezza raffinata (a tempo di compilazione):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Letterali etichettati in contesto const:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

I raffinamenti sul risultato vengono verificati dopo la validazione.

## Interazione con `@verify` {#interaction-with-verify}

I letterali etichettati sono particolarmente preziosi per il codice verificato tramite SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

La regex viene compilata una sola volta al momento della verifica. Il motore SMT
ragiona sull'insieme dei pattern, non su stringhe arbitrarie.

## Grammatica {#grammar}

Dal [riferimento grammaticale](/it/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Vedi anche {#see-also}

- **[Sintassi](/it/docs/language/syntax#tagged-literals)** — il registro lessicale.
- **[Metaprogrammazione](/it/docs/language/meta/overview)** — definizione di tag personalizzati.
- **[`text/regex`](/it/docs/stdlib/text)** — l'API di `Regex`.
- **[Sicurezza](/it/docs/guides/security)** — i letterali etichettati come difesa
  contro le injection.
