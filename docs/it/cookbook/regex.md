---
title: Corrispondenza con espressioni regolari
description: "Espressioni regolari con core.text.regex — match, find, captures, replace, split e sintassi supportata."
locale: "it"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/it/docs/cookbook/regex"
---

# Regex {#regex}

Le espressioni regolari in Verum risiedono in `core.text.regex`. Costruisci
un pattern compilato con `Regex.new(pattern)`, che valida la sintassi e
compila una sola volta un programma di corrispondenza riutilizzabile
`RxProg`, restituendo `Result<Regex, RegexError>`.

:::caution{title="Usa Regex.new invece dei letterali rx# nel codice eseguibile"}

Il letterale etichettato `rx#"..."` supera il controllo dei tipi come
`Regex`, ma a runtime viene abbassato a una semplice costante `Text`
invece di invocare `Regex.new`. Chiamare `.find` su un letterale
`rx#"..."` esegue quindi il dispatch a `Text.find` (cercando il soggetto
all'interno del pattern), e `.is_match` fallisce a runtime.

Costruisci sempre i pattern con `Regex.new` nel codice eseguibile:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Per la grammatica lessicale dei letterali etichettati, vedi
[language/tagged-literals](/it/docs/language/tagged-literals#pattern-matching).
:::

## Avvio rapido {#quick-start}

Compila espressioni regolari con `Regex.new` e verifica le corrispondenze sulle
stringhe di input:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Corrispondenza di base {#basic-match}

`is_match` verifica se il pattern corrisponde in un punto qualsiasi del
`Text` di input. Usa gli ancoraggi `^` e `$` per richiedere una
corrispondenza sull'intera stringa.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true se la riga contiene "error"
    let _b = at_start.is_match(line.clone());  // true se la riga inizia con "error"
    let _c = at_end.is_match(line.clone());    // true se la riga termina con "error"
    Result.Ok(exact.is_match(line))            // true solo se la riga è uguale a "error"
}
```

## Find — prima corrispondenza {#find-first-match}

`find` restituisce `Maybe<Text>` contenente la prima sottostringa
corrispondente, oppure `Maybe.None` quando non esiste alcuna corrispondenza:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Catture {#captures}

`captures` esegue il pattern su `text` e restituisce `Maybe<List<Text>>`
per la prima corrispondenza:

- `caps[0]` — l'intera corrispondenza.
- `caps[i]` (per `i >= 1`) — l'*i*-esimo gruppo di cattura posizionale (a base 1).
- I gruppi opzionali che non hanno partecipato compaiono come valori `Text` vuoti (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // es. "2026"
        let month = caps[2];  // es. "04"
        let day = caps[3];    // es. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Catture con nome {#named-captures}

I gruppi di cattura con nome (`(?<name>...)` e `(?P<name>...)`) vengono
rifiutati dal parser dei pattern. Il motore supporta esclusivamente gruppi
di cattura posizionali, con il gruppo `0` per l'intera corrispondenza e
`1..N` per i gruppi tra parentesi letti tramite indice dalla `List<Text>`
restituita da `captures`.

## Iterare su tutte le corrispondenze {#iterate-all-matches}

`find_all` esegue una scansione eager dell'intero input e restituisce ogni
corrispondenza non sovrapposta come `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` espone nove metodi: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` e `as_str`. Sia `find_all`
sia `split` allocano una `List<Text>` in modo eager, mentre `captures`
restituisce i gruppi solo per la prima corrispondenza. Per estrarre i
gruppi di cattura per ogni corrispondenza, esegui `find_all` e chiama
`captures` su ciascuna sottostringa trovata.

## Sostituzione {#replace}

`replace` riscrive la prima corrispondenza e `replace_all` riscrive ogni
corrispondenza non sovrapposta. Entrambi accettano un `Text` sostitutivo
che supporta riferimenti all'indietro posizionali a base 1 (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Logica di sostituzione personalizzata {#custom-replacement-logic}

`Regex` fornisce solo la sostituzione basata su stringa (`replace` e
`replace_all`); non esiste una callback di sostituzione basata su closure.
Per riscritture calcolate per ciascuna corrispondenza, itera sulle
corrispondenze restituite da `find_all` (o `captures`) e componi la
stringa di output in codice Verum.

## Suddivisione {#split}

`split` partiziona l'input in corrispondenza di ogni match e restituisce
una `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Validare stringhe di input {#validating-input-strings}

`Text.matches` itera sulle occorrenze letterali di `Text` anziché valutare
un predicato di espressione regolare, e il controllo dei raffinamenti a
tempo di compilazione non scarica chiamate a funzioni arbitrarie a runtime
nei predicati. Valida le stringhe strutturate ai confini del programma
costruendo un `Regex` con `Regex.new` e verificando `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Sintassi dei pattern e flag supportati {#supported-pattern-syntax-and-flags}

Il parser dei pattern in `core.text.regex_engine` accetta:

- Letterali e letterali con escape (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Classi di caratteri `[a-z]` e classi negate `[^...]` con intervalli ed
  escape interni alla classe.
- Classi abbreviate ASCII `\d`, `\w`, `\s` e le rispettive negazioni `\D`, `\W`, `\S`.
- `.` che corrisponde a qualsiasi byte eccetto `\n`.
- Quantificatori greedy `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` su qualunque
  atomo, inclusi i gruppi di cattura (con semantica di cattura dell'ultima
  ripetizione e protezione contro le ripetizioni a larghezza nulla).
- Alternanza `|` a livello superiore e all'interno dei gruppi (priorità da sinistra a destra).
- Ancoraggi di riga `^` e `$`.
- Gruppi di cattura posizionali `(...)`.

Costrutti malformati o non supportati restituiscono `Result.Err(RegexError)`
indicando l'offset in byte in cui il parsing si è interrotto.

:::caution{title="I flag inline non sono supportati"}

Le direttive di flag inline (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) sono
rifiutate da `Regex.new`:

| Pattern | Risultato |
|---|---|
| `(?i)hello` | `Result.Err` (rifiutato) |
| `(?m)^start` | `Result.Err` (rifiutato) |
| `(?s).` | `Result.Err` (rifiutato) |
| `(?x)a b` | `Result.Err` (rifiutato) |
| `(?-u)\d+` | `Result.Err` (rifiutato) |
| `hello` | `Result.Ok` (corrisponde) |

Per corrispondenze insensibili a maiuscole e minuscole, normalizza il
casing dell'input prima della corrispondenza oppure enumera le alternative
in una classe di caratteri come `[Hh]ello`.
:::

## Supporto Unicode {#unicode-support}

Il motore regex in puro Verum è **orientato ai byte** e le sue classi
abbreviate (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) sono **solo ASCII**. Le
classi di proprietà Unicode (`\p{...}`, `\P{...}`) sono rifiutate da
`Regex.new`, e `.` corrisponde a qualunque singolo byte diverso da `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Per corrispondenze non ASCII, abbina letterali espliciti oppure normalizza
e classifica i caratteri prima di chiamare il motore regex.

## Gruppi non catturanti {#non-capturing-groups}

I gruppi non catturanti `(?:...)` sono rifiutati dal parser dei pattern.
Usa normali gruppi tra parentesi `(...)` per raggruppare alternanze o
quantificatori quando non ti serve il valore catturato:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Le asserzioni lookahead e lookbehind (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) sono rifiutate da `Regex.new`. Esprimi il contesto circostante
come parte della corrispondenza ed estrai il gruppo di cattura interno,
oppure suddividi il controllo in due corrispondenze.

## Note sulle prestazioni {#performance-notes}

- **Compilato una sola volta in `Regex.new`.** `Regex.new` analizza il
  pattern una sola volta in un programma interno `RxProg`; ogni metodo
  prende in prestito `&self.program` senza rieseguire il parsing. Costruisci
  i valori `Regex` una volta sola e riutilizzali tra ricerche ripetute.
- **Complessità di backtracking.** Il motore è un matcher a backtracking
  con tempo nel caso peggiore esponenziale su pattern con quantificatori
  annidati o ambigui. Evita di eseguire pattern non fidati o quantificatori
  annidati su input non fidato.
- **Corrispondenza ASCII orientata ai byte.** Le classi abbreviate
  corrispondono a intervalli di byte ASCII.
- **Preferisci le operazioni letterali su `Text`.** Quando verifichi una
  sottostringa o un prefisso fisso, preferisci `Text.contains`,
  `Text.starts_with` o `Text.ends_with` rispetto alla costruzione di
  un'espressione regolare.

## Insidie comuni {#pitfalls}

### Escape dei metacaratteri {#metacharacter-escaping}

All'interno dei normali letterali stringa (`"..."`), i backslash seguono
le regole di escape delle stringhe, quindi gli escape delle regex
richiedono backslash raddoppiati (`"\\d+"`, `"\\s+"`, `"\\."`).

### Ancoraggio {#anchoring}

- `Regex.new("\\d+")` corrisponde a cifre **ovunque** nella stringa.
- `Regex.new("^\\d+$")` corrisponde **solo** quando l'intera stringa è
  composta da cifre.
- `Regex.new("^\\d+")` corrisponde solo quando le cifre compaiono all'inizio.

### Formati strutturati {#structured-formats}

Non analizzare HTML, JSON o SQL annidati con le espressioni regolari. Usa
parser dedicati o i decodificatori strutturati della libreria standard per
grammatiche ricorsive.

### Quantificatori greedy {#greedy-quantifiers}

I quantificatori (`*`, `+`, `?`, `{m,n}`) sono greedy — `"<.+>"`
corrisponde dal primo `<` all'ultimo `>` attraverso `"<a><b>"`. Limita
invece la classe di caratteri, ad esempio `"<[^>]+>"`.

## Vedi anche {#see-also}

- **[language/tagged-literals](/it/docs/language/tagged-literals)** —
  sintassi lessicale dei letterali etichettati incluso `rx#`.
- **[`stdlib/text`](/it/docs/stdlib/text)** — operazioni su `Text` e `Regex`.
- **[Validazione](/it/docs/cookbook/validation)** — pattern di validazione ai confini.
- **[Pattern di raffinamento](/it/docs/cookbook/refinements)** — tipi di
  raffinamento per valori di dominio validati.
