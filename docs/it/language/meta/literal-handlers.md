---
sidebar_position: 8
title: Gestori di letterali
description: 'Letterali con tag a tempo di compilazione (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), interpolazione con tag (`${expr}`), `@tagged_literal` e `@interpolation_handler`.'
locale: "it"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/it/docs/language/meta/literal-handlers"
---

# Gestori di letterali {#literal-handlers}

Verum valida i letterali specifici di dominio a tempo di compilazione anziché lasciare
query SQL, espressioni regolari, date, URI, documenti JSON o comandi shell come
stringhe `Text` non verificate.

La grammatica (`grammar/verum.ebnf`) supporta:

- **Letterali con tag** — `tag#"content"` (stringa semplice con sequenze di escape) e
  `tag#"""content"""` (stringa multiriga grezza).
- **Letterali interpolati con tag** — `tag#"prefix ${expr} suffix"` e
  `tag#"""... ${expr} ..."""`, che combinano il parsing di dominio a tempo di
  compilazione con l'interpolazione sicura `${expr}`.
- **Stringhe di formato e gestori di interpolazione sicura** — `f"..."` / `fmt"..."`
  integrati e gestori personalizzati dichiarati con `@interpolation_handler("name")`.

## Perché i gestori di letterali {#why-literal-handlers}

```verum
// Senza letterali con tag — semplice Text, gli errori attendono il runtime:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Con letterali con tag — analizzati e validati a tempo di compilazione:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Gli errori di sintassi all'interno di un letterale con tag vengono segnalati a tempo di
compilazione con lo span sorgente del letterale.

## Letterali con tag {#tagged-literals}

Sintassi (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Forma multiriga {#multi-line-form}

Le virgolette triple `"""..."""` sono stringhe multiriga grezze (nessuna elaborazione
di escape con barra rovesciata; scrivi `""""` per ottenere tre virgolette letterali)
pur continuando a consentire l'interpolazione `${expr}` nei letterali interpolati con
tag:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Letterali con tag integrati forniti con il compilatore {#built-in-tagged-literals-shipped-with-the-compiler}

Il compilatore pre-registra questi parser integrati di letterali con tag in
`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Tag | Rappresentazione analizzata | Descrizione |
|-----|-----------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (timestamp Unix) | Data / data e ora ISO 8601 (ad es. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosecondi) | Letterale di durata (ad es. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Espressione regolare validata a tempo di compilazione |
| `interval#` | `Interval` | Intervallo numerico con estremi inclusivi/esclusivi (ad es. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matrice in virgola mobile in ordine per righe (ad es. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL validato secondo RFC 3986 |
| `email#` | `Email` | Indirizzo e-mail validato |
| `uuid#`, `guid#` | `Uuid` | UUID validato e normalizzato |
| `json#` | `Json` | Valore JSON validato a tempo di compilazione |
| `xml#` | `Xml` | Documento XML validato a tempo di compilazione |
| `yaml#`, `yml#` | `Yaml` | Documento YAML validato a tempo di compilazione |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL validato a tempo di compilazione con tag di dialetto, slot di parametro `${expr}` e impronta di istruzione a 64 bit |
| `sh#` | `ShellCmd` | Modello di comando shell abbassato a `core.shell.exec.sh()` con `${expr}` sottoposto automaticamente a escape tramite `core.shell.escape.Escaper.posix` (`$unsafe{...}` aggira l'escape dentro `unsafe`) |

Inoltre, `contract#"..."` è riconosciuto nella grammatica per le annotazioni di
contratto della verifica formale.

### Registrazione di un gestore `@tagged_literal` personalizzato {#registering-a-custom-taggedliteral-handler}

I gestori personalizzati di letterali con tag vengono registrati nel Passaggio 1
(`MetaRegistryPhase`) applicando `@tagged_literal("tag")` a una `meta fn`. La fase
di registro verifica che il gestore:

1. Sia dichiarato come `meta fn`.
2. Accetti **esattamente un parametro** (il testo del letterale).
3. Dichiari un tipo di ritorno esplicito.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Dispatch attuale per i gestori `@tagged_literal` personalizzati"}

I tag integrati elencati sopra eseguono parser completi a tempo di compilazione in
`LiteralRegistry`. I gestori `@tagged_literal("tag")` definiti dall'utente vengono
validati e registrati in `LiteralRegistry` durante il Passaggio 1, mentre
l'invocazione a tempo di compilazione di funzioni gestore Verum arbitrarie
dell'utente produce attualmente `ParsedLiteral::Custom` anziché eseguire inline il
corpo utente.

:::

## Gestori di interpolazione {#interpolation-handlers}

L'interpolazione di stringhe integrata usa `f"Hello {name}"` (o `fmt"..."`),
formattando ciascun `{expr}` tramite `Display` con specificatori di formato opzionali
(`{val:.2}`).

Per un'interpolazione sicura specifica di dominio (come query parametrizzate o markup
sottoposto automaticamente a escape), il Passaggio 1 (`MetaRegistryPhase`) supporta
`@interpolation_handler("name")` su una `meta fn` a due parametri:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Per i template SQL e shell nel codice ordinario odierno, preferisci le forme
interpolate con tag integrate `sql#"SELECT * FROM users WHERE id = ${id}"` e
`sh#"ls -la ${dir}"`, che eseguono parsing, parametrizzazione ed escape POSIX a
tempo di compilazione direttamente nel compilatore.

## Annotazioni di sicurezza del linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Il meta linter (`crates/verum_compiler/src/meta/linter/`) analizza i gestori
`meta fn` — inclusi i gestori di interpolazione — alla ricerca di rischi di iniezione
e sicurezza (SQL injection, command injection, path traversal, concatenazione o
formattazione non sottoposta a escape di input esterni):

- `@safe` asserisce che il gestore supera tutti i controlli di sicurezza del
  meta-linter; se viene trovato uno schema non sicuro, il linter emette un errore
  bloccante.
- `@unsafe` contrassegna un gestore che emette intenzionalmente input non sottoposto a
  escape; i siti di chiamata emettono avvisi.
- Un gestore non annotato in cui vengono rilevati schemi non sicuri riceve un avviso e
  viene marcato automaticamente `@unsafe`.

## Letterali composti e adattivi al contesto {#composite-and-context-adaptive-literals}

La grammatica (`grammar/verum.ebnf` §1.5.4) definisce inoltre produzioni sintattiche
per letterali composti (`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) e
letterali nudi adattivi al contesto (letterali esadecimali colore `#RRGGBB` /
`#RRGGBBAA`, `@ident`, `$ident`). Attributi di registrazione personalizzati come
`@suffixed_literal` o `@context_adaptive_literal` non fanno parte del registro degli
attributi del compilatore; usa i letterali con tag integrati visti sopra oppure normali
costruttori tipizzati (`Duration.from_millis(500)`, `Money.from_cents(...)`) per le
unità di dominio.

## Vedi anche {#see-also}

- **[Letterali con tag (pagina del linguaggio)](/it/docs/language/tagged-literals)** —
  guida per l'utente alla sintassi dei letterali in Verum.
- **[Tipi di macro](./macro-kinds)** — come i gestori di letterali si inseriscono tra
  le quattro forme di macro.
- **[API del flusso di token](./token-api)** — `TokenStream`, `Literal`, `MetaSpan` e
  `CompileDiag`.
- **[Modello di compilazione](./compilation-model)** — registrazione al Passaggio 1 e
  regole della sandbox.
- **[Diagnostica](./error-codes)** — codici di errore meta e segnalazioni del linter.
