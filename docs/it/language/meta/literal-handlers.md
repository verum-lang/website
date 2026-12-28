---
sidebar_position: 8
title: Gestori di letterali
description: 'Letterali con tag (sql#"...", rx#"...", json#"...", sh#"..."), parser di LiteralRegistry, interpolazione con tag (${expr}), @tagged_literal e @interpolation_handler.'
locale: "it"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/it/docs/language/meta/literal-handlers"
---

# Gestori di letterali {#literal-handlers}

L'architettura dei gestori di letterali di Verum separa i letterali specifici di
dominio — query SQL, espressioni regolari, date, URI, documenti JSON e comandi
shell — dalle stringhe `Text` non tipizzate tramite tipi di dominio nominali e
parser a tempo di compilazione in `LiteralRegistry`.

La grammatica (`grammar/verum.ebnf`) supporta:

- **Letterali con tag** — `tag#"content"` (stringa semplice con sequenze di escape) e
  `tag#"""content"""` (stringa multiriga grezza).
- **Letterali interpolati con tag** — `tag#"prefix ${expr} suffix"` e
  `tag#"""... ${expr} ..."""`, che combinano tag di dominio con l'interpolazione
  `${expr}`.
- **Stringhe di formato e gestori di interpolazione sicura** — `f"..."` / `fmt"..."`
  integrati e gestori personalizzati dichiarati con `@interpolation_handler("name")`.

:::warning{title="Ambito della pipeline: MacroExpansionPhase vs CLI predefinita"}

Il parsing completo a tempo di compilazione tramite `LiteralRegistry::parse_literal`
viene eseguito in `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
durante l'elaborazione dei nodi `LiteralKind::Tagged`.

La `CompilationPipeline` predefinita della CLI (`verum check`, `verum run`,
`verum build`) **non** invoca attualmente `LiteralRegistry::parse_literal`:
esegue controlli strutturali di base in fase di parsing su `json#` e `sh#`
(`verum_fast_parser`), assegna i tipi nominali dei tag in `verum_types` e
abbassa `sh#` direttamente a `core.shell.command.ShellCommand.new(...)` con
escape POSIX (`Escaper.posix`), senza validare il contenuto degli altri tag.
Consulta **[Letterali con tag](/it/docs/language/tagged-literals)** per la
tabella completa dei tipi e il comportamento di abbassamento della CLI
predefinita.

:::

## Avvio rapido {#quick-start}

Usa letterali di formato integrati (`f"..."`) e letterali interi tipizzati
(`0xFF_u8`) controllati direttamente dal compilatore:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Perché i gestori di letterali {#why-literal-handlers}

```verum
// Text semplice — nessun tipo di dominio:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Letterali con tag — tipi di dominio nominali, con parser di LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Quando `MacroExpansionPhase` invoca `LiteralRegistry::parse_literal`, gli
errori di sintassi all'interno di un letterale con tag supportato vengono
segnalati a tempo di compilazione con lo span sorgente del letterale.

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
di escape con barra rovesciata; `"` e `""` incorporati sono letterali, e una
sequenza di `N >= 3` virgolette consecutive chiude il letterale con `N - 3`
virgolette letterali finali) pur continuando a consentire l'interpolazione
`${expr}` nei letterali interpolati con tag:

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

### Letterali con tag integrati in `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
pre-registra questi parser integrati di letterali con tag per
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Tag | Variante `ParsedLiteral` | Descrizione |
|-----|--------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (timestamp Unix) | Data / data e ora ISO 8601 (ad es. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosecondi) | Letterale di durata (ad es. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validatore di espressioni regolari |
| `interval#` | `Interval` | Intervallo numerico con estremi inclusivi/esclusivi (ad es. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matrice in virgola mobile in ordine per righe (ad es. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Parser URI / URL RFC 3986 |
| `email#` | `Email` | Parser per indirizzi e-mail |
| `uuid#`, `guid#` | `Uuid` | Parser UUID normalizzato |
| `json#` | `Json` | Parser JSON (verificato strutturalmente anche in fase di parsing nella CLI predefinita) |
| `xml#` | `Xml` | Parser per documenti XML |
| `yaml#`, `yml#` | `Yaml` | Parser per documenti YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Parser SQL con tag di dialetto, slot di parametro `${expr}` e impronta di istruzione a 64 bit |

Due tag aggiuntivi sono gestiti al di fuori di `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: non è pre-registrato nella tabella dei gestori di `LiteralRegistry` (pur avendo un ramo `ParsedLiteral::ShellCmd`); nel codegen VBC (`verum_vbc`) viene abbassato direttamente a `core.shell.command.ShellCommand.new(...)` con `${expr}` sottoposto automaticamente a escape tramite `core.shell.escape.Escaper.posix` (`$unsafe{...}` aggira l'escape).
- **`contract#"..."`**: riconosciuto nella grammatica per le annotazioni di contratto della verifica formale.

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

:::note{title="Dispatch attuale per i gestori @tagged_literal integrati e personalizzati"}

In `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), i tag
integrati elencati sopra eseguono i rispettivi parser a tempo di compilazione
in `LiteralRegistry` per i nodi `LiteralKind::Tagged`, mentre i gestori
`@tagged_literal("tag")` definiti dall'utente vengono validati e registrati
durante il Passaggio 1 e producono attualmente `ParsedLiteral::Custom` anziché
eseguire inline il corpo Verum dell'utente.

Nella `CompilationPipeline` predefinita della CLI (`verum check`, `verum run`,
`verum build`), `LiteralRegistry::parse_literal` non viene invocato: i
letterali con tag ricevono tipi nominali in `verum_types`, controlli strutturali
di base in fase di parsing vengono eseguiti per `json#` e `sh#`, e `sh#` viene
abbassato direttamente a `ShellCommand.new(...)`. Vedi
**[Letterali con tag](/it/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Nel codice eseguibile sulla pipeline CLI predefinita, `sh#"ls -la ${dir}"`
viene abbassato direttamente a `ShellCommand.new(...)` con escape POSIX
automatico su `${expr}` sia al Livello 0 sia in AOT al Livello 1; il parsing
degli slot di parametro per `sql#"SELECT * FROM users WHERE id = ${id}"` viene
eseguito in `LiteralRegistry` sotto `MacroExpansionPhase` (al di fuori di
`MacroExpansionPhase`, usa le API per query parametrizzate in `core.database`
quando esegui query a runtime).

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
