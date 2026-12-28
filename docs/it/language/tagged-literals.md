---
sidebar_position: 25
title: "Letterali etichettati"
description: "Letterali tipizzati per dominio — sql#, json#, rx#, url#, d#, sh# e altri."
locale: "it"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/it/docs/language/tagged-literals"
---

# Letterali etichettati {#tagged-literals}

I letterali etichettati di Verum associano un tag di dominio al contenuto di una stringa
in modo che il compilatore assegni un tipo di dominio (`SqlQuery`, `Regex`, `Uri`, `Json`,
`ShellCommand`, …) anziché un semplice `Text`. La grammatica consente qualsiasi
identificatore come tag, e circa quaranta tag predefiniti sono riconosciuti nativamente dal
compilatore.

La grafia è sempre la stessa:

```verum
tag#"content"          // riga singola — sequenze di escape elaborate
tag#"""content"""      // grezzo, multiriga — nessuna sequenza di escape
```

:::warning{title="Ambito attuale di validazione e abbassamento tra le pipeline"}
La gestione dei letterali etichettati differisce tra la pipeline CLI predefinita e la
pipeline autonoma di espansione delle macro:

- **`CompilationPipeline` CLI predefinita (`verum check`, `verum run`, `verum build`)**:
  - **I controlli strutturali al momento del parsing (`verum_fast_parser`)** vengono eseguiti
    solo per `json#` (token JSON iniziale valido e bilanciamento di `{}` / `[]` / virgolette)
    e `sh#` (virgolette bilanciate e nessun backslash finale al di fuori di `${...}`).
    Tutti gli altri tag (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) vengono accettati
    senza validazione del contenuto.
  - **Il controllo dei tipi (`verum_types`)** assegna a ciascun tag riconosciuto il
    relativo tipo nominale (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), quindi le mancate corrispondenze di tipo vengono rifiutate:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    I corpi malformati in tag diversi da `json#` e `sh#` non vengono rifiutati da
    `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **La generazione del codice (`verum_vbc`)**: **`sh#"..."`** viene abbassato direttamente in
    `core.shell.command.ShellCommand.new(...)` con escaping POSIX automatico su `${expr}`
    tramite `core.shell.escape.Escaper.posix` e splice espliciti `$unsafe{expr}` sia al
    Livello 0 sia al Livello 1 AOT. Gli altri letterali etichettati vengono attualmente
    abbassati a semplici costanti stringa a runtime.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  I parser completi a tempo di compilazione per i tag predefiniti (`d#`, `dur#`,
  `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`,
  `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + tag di dialetto e `sh#`) risiedono in
  `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) ed entrano in funzione
  quando `MacroExpansionPhase` elabora i nodi `LiteralKind::Tagged`. Consulta
  **[Gestori di letterali](/it/docs/language/meta/literal-handlers)** per l'API di
  `LiteralRegistry` e l'architettura dei passaggi.

Al di fuori di `sh#"..."`, costruisci gli oggetti di dominio a runtime tramite il costruttore
di ciascun tipo della libreria standard (ad esempio `Regex.new`, `Url.parse` o `Uuid.parse`)
quando sono necessari la validazione e i metodi di dominio a runtime.
:::

## Perché i letterali etichettati? {#why-tagged-literals}

Un semplice `Text` non dice nulla al compilatore sul dominio dei byte che trasporta. I
letterali etichettati associano un **tag di dominio**, un **tipo risultato nominale** e
(tramite `LiteralRegistry`) un **parser a tempo di compilazione**:

| Scrivi                                 | Tipo nominale (`verum_types`) | Parser `LiteralRegistry`       |
|----------------------------------------|-------------------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                        | parser JSON (+ controllo strutturale al parsing) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                    | parser per dialetti SQL        |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                       | validatore regex               |
| `url#"https://example.com/path"`       | `Uri`                         | parser URI (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                    | parser ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`                      | *(solo tipo; nessun parser integrato)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                     | *(solo tipo; nessun parser integrato)* |

L'assegnazione di tipi nominali distinti separa i letterali di dominio da `Text` non tipizzato
durante il controllo dei tipi, mentre `LiteralRegistry` fornisce i parser a tempo di
compilazione utilizzati in `MacroExpansionPhase`.

## Il registro completo dei tag {#the-full-tag-registry}

Il parser abbassa ogni letterale sorgente `tag#"..."` / `tag#"""..."""` (eccetto
`contract#`, che utilizza `LiteralKind::Contract`) in `LiteralKind::Composite`, e
`verum_types` assegna i tipi nominali mostrati di seguito
(`crates/verum_types/src/infer/env.rs`). I tag non riconosciuti ricadono su `Text` a meno
che non siano gestiti da una dichiarazione personalizzata `@tagged_literal`.

### Scambio di dati {#data-interchange}

```verum
json#"..."     → Json            // controllo strutturale di base al parsing
json5#"..."    → Text            // non abbinato nella tipizzazione Composite; ricade su Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` verifica la struttura JSON di base al momento del parsing (token JSON iniziale valido
e parentesi graffe, quadre e virgolette bilanciate) ed esegue il parsing JSON completo in
`LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` è riconosciuto dalla grammatica dei tag del lexer, ma la tabella di tipizzazione
`Composite` del parser non gli assegna un tipo nominale separato, quindi ricade su `Text`.
Preferisci `json#` quando desideri la tipizzazione nominale e i controlli strutturali al
momento del parsing.

### Linguaggi di interrogazione {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` assegna attualmente il tipo nominale non parametrizzato `SqlQuery` ai
letterali `sql#`. In `LiteralRegistry`, il parser SQL (`sql#`, `sql.postgres#`, `pg#`,
`psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) valida la sintassi del dialetto,
conta gli slot dei parametri `${expr}` e calcola un'impronta dell'istruzione a 64 bit.

### Corrispondenza di pattern {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` include un validatore regex a tempo di compilazione per `rx#` e `regex#`
(eseguito in `MacroExpansionPhase`). Nella pipeline CLI predefinita, `rx#"..."` assegna
il tipo `Regex` senza validare né compilare il pattern in un valore `Regex` a runtime —
consulta [Cookbook → Regex](/it/docs/cookbook/regex) e
[`text/regex`](/it/docs/stdlib/text) per costruire pattern eseguibili con `Regex.new(...)`.

:::danger{title="Tipi di tag nominali vs dichiarazioni concrete in core/"}

Diversi tipi di tag assegnati da `verum_types` sono nomi nominali simbolici privi di una
corrispondente dichiarazione concreta `type` in `core/`:

- **Dichiarati in `core/`**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `TomlValue`,
  `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`, `Interval`, `Matrix`, `Vector`,
  `Tensor`, `SemVer` e `ShellCommand` (nota che `core.net.http.Version` è l'enum della
  versione del protocollo HTTP anziché un tipo di versione semantica).
- **Solo nominali (nessuna dichiarazione concreta di tipo in `core/`)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`, `MimeType`,
  `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`, `Yaml`, `CssStyles`,
  `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`,
  `Assembly`, `GeoCoord`, `ChemicalFormula` e `MusicNotation`.

Inoltre, il type checker mantiene due tabelle dei tag separate: i letterali sorgente
analizzati come `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`) usano
`Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`,
`MusicNotation` e `GeoCoord`, mentre `infer_tagged_literal_type` per `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) mappa tali tag su `Url`, `JsonValue`,
`YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`,
`Musical` e `GeoPoint` (e mappa inoltre `json5#` su `JsonValue` e `ratio#` su `Ratio`).
Poiché nel sorgente `url#"..."` segue il percorso `Composite`, viene tipizzato come `Uri`
anziché `core.net.url.Url`.

A differenza degli altri tag — che attualmente vengono abbassati a semplici costanti stringa
a runtime — **`sh#"..."` viene abbassato direttamente in `core.shell.command.ShellCommand`**
(`ShellCommand.new(...)`) con escaping POSIX automatico su `${expr}` tramite `Escaper.posix`
e splice espliciti non sottoposti a escaping `$unsafe{expr}` sia al Livello 0 sia al
Livello 1 AOT (consulta
[Modalità script → Letterali `sh#`](/it/docs/getting-started/script-mode#top-level-statements)).
Per gli altri domini nel codice eseguibile, costruisci i valori tramite il costruttore
proprio di ciascun tipo della libreria standard (`Regex.new`, `Url.parse`, `Uuid.parse`, ecc.).
:::

### Identificatori {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` in infer_tagged_literal_type)
uri#"..."      → Uri             // URI generico (`Url` in infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // percorso di file system
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Temporali {#temporal}

```verum
d#"2026-04-17"                → DateTime   // alias: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

Tutti i letterali `d#`, `date#`, `datetime#` e `dt#` assegnano il tipo nominale `DateTime`;
usa `time#` per `Time`, `dur#`/`duration#` per `Duration` e `tz#`/`timezone#` per `Timezone`.

### Rete {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 o v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` in infer_tagged_literal_type
```

### Versionamento, codifica {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // alias: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Strutturati {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` in infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Codice / script {#code-script}

```verum
sh#"..."                      → ShellCommand  // alias: shell#, bash#; `${expr}` con escape POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` in infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // letterale di specifica formale (`LiteralKind::Contract`)
```

### Scientifici {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // alias: chemical#, formula#
music#"C major"               → MusicNotation    // alias: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` in infer_tagged_literal_type
```

## Interpolazione: `${expr}` nei letterali etichettati {#interpolation-expr-inside-tagged-literals}

I letterali etichettati supportano l'interpolazione di espressioni con `${expr}` — un
singolo `$` è letterale.

In `sh#"..."`, il generatore di codice VBC abbassa gli splice `${expr}` direttamente sia al
Livello 0 sia al Livello 1 AOT, sottoponendo a escaping ogni valore interpolato tramite
`core.shell.escape.Escaper.posix` (mentre `$unsafe{expr}` esegue lo splice esplicito di
testo non sottoposto a escaping):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

In `sql#` e `json#`, `${expr}` contrassegna le posizioni di splice per parametri o valori
destinate al parser di dominio:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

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

Nota che l'estrazione degli slot di parametri `sql#` viene eseguita in `LiteralRegistry`
(`MacroExpansionPhase`), mentre nella pipeline CLI predefinita soltanto `sh#` esegue
attualmente l'abbassamento completo a runtime di `${expr}`.

## Virgolette singole vs. triple {#single-vs-triple-quotes}

| Forma                | Escape? | Multiriga? | Regola delle virgolette di chiusura |
|----------------------|---------|------------|-------------------------------------|
| `tag#"..."`          | sì      | no         | `"` chiude il letterale; fai l'escape delle virgolette interne con `\"` |
| `tag#"""..."""`      | no      | sì         | `"` e `""` incorporati sono letterali; `N >= 3` virgolette `"` consecutive chiudono con `N - 3` virgolette finali letterali |

Il contenuto tra triple virgolette è **grezzo** — niente `\n`, niente `\t`. Singole `"` e
doppie `""` all'interno del corpo non richiedono escape; una sequenza di tre o più `"`
consecutive chiude il letterale, mantenendo `N - 3` virgolette alla fine del contenuto:

```verum
let quoted = rx#""""bar"""";    // il pattern è "bar" (4 virgolette di chiusura -> 1 " letterale + """)
```

L'interpolazione (`${expr}`) funziona sia nella forma singola sia in quella tripla.

## Tag personalizzati {#custom-tags}

I gestori di letterali etichettati definiti dall'utente si dichiarano applicando
`@tagged_literal("tag")` a una `meta fn` a singolo parametro con tipo di ritorno esplicito:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // analizza KDL a tempo di compilazione ed emette i token che costruiscono un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regole applicate durante il Passaggio 1 (`MetaRegistryPhase`):

1. Il gestore **deve** recare `@tagged_literal("tag")` su una `meta fn`.
2. **Deve** accettare esattamente un parametro (il contenuto del letterale) e dichiarare un
   tipo di ritorno esplicito.
3. Gli errori di validazione vengono segnalati tramite `CompileDiag.emit_error(...)` (o
   `@error(...)` in posizione di espressione).

Consulta **[Gestori di letterali](/it/docs/language/meta/literal-handlers)** per lo stato
completo di registrazione e smistamento (`ParsedLiteral::Custom` rispetto ai parser
integrati di `LiteralRegistry`).

## I letterali etichettati nel sistema dei tipi {#tagged-literals-in-the-type-system}

Il tipo nominale di un letterale etichettato si compone con i raffinamenti e con le
dichiarazioni `const`:

```verum
// Valore raffinato:
let even: Int { self % 2 == 0 } = 42;

// Letterale etichettato con il proprio tipo nominale:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interazione con `@verify` {#interaction-with-verify}

Quando verifichi codice che confronta espressioni regolari, costruisci un valore `Regex`
compilato con `Regex.new(...)` e invoca `.is_match(text)` (`Text.matches` è un iteratore di
sottostringhe, non un predicato regex):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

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

- **[Sintassi](/it/docs/language/syntax#tagged-literals)** — la superficie lessicale.
- **[Gestori di letterali](/it/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` e `@interpolation_handler`.
- **[Metaprogrammazione](/it/docs/language/meta/overview)** — programmazione a tempo di compilazione e registrazione multi-passaggio.
- **[`text/regex`](/it/docs/stdlib/text)** — l'API di `Regex`.
- **[Sicurezza](/it/docs/guides/security)** — interpolazione sicura e difesa contro le injection.
