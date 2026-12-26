---
sidebar_position: 8
title: "Un servizio, ogni funzionalità"
description: "Un registro di pacchetti costruito con le funzionalità che Verum offre e la maggior parte dei linguaggi no — ognuna guadagnandosi il proprio posto su una regola reale."
locale: "it"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/it/docs/guides/one-service-every-feature"
---

# Un servizio, ogni funzionalità {#one-service-every-feature}

Un registro di pacchetti è un ottimo terreno per vedere a cosa serve Verum.
Ha regole importanti e facili da enunciare: una versione pubblicata non torna
mai indietro, un token di upload si spende una sola volta, una firma deve
essere registrata, il tempo è un input anziché un fatto ambientale. Ogni regola
qui sotto è espressa nel sistema di tipi o dimostrata dal compilatore, e ogni
sezione indica quanto sarebbe costata l'alternativa.

Nulla qui è puramente teorico — gli snippet seguenti sono estratti mirati da
un servizio di registro pacchetti compilato ed eseguibile, omettendo il
boilerplate di archiviazione ed helper laddove non incide sulla funzionalità
mostrata.

## L'invariante vive nel tipo {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Un *tipo di raffinamento* porta con sé il proprio predicato. `Component` non è
"un `Int` che validiamo nel costruttore": è l'insieme degli interi non
negativi, e il compilatore lo sa ovunque il tipo compaia.

L'alternativa è uno smart constructor accompagnato da un commento, con
l'invariante che deve essere ristabilito in ogni punto d'uso perché il tipo lo
ha dimenticato.

## La regola centrale è dimostrata, non solo testata {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` viene verificato dal motore di verifica formale per **tutti** gli
input. Una suite di test campiona; questo no.

Entrambe le funzioni trasferiscono fatti a livello di record oltre il confine
della prova:

- `rank` accetta un record i cui *campi* portano raffinamenti (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). Il verificatore propaga ciascun raffinamento
  di campo nel contesto di prova, così la combinazione lineare è dimostrata non
  negativa senza ripetere i vincoli in `requires`.
- `bump_patch` restituisce un letterale di record ed enuncia la propria
  postcondizione su un campo di `result`. Gli inizializzatori espliciti
  `field: value` in un letterale di record restituito associano direttamente
  ciascun campo di `result`, perciò anche `result.patch > v.patch` viene
  dimostrata staticamente.

Quando una postcondizione non vale, il compilatore non si limita a rifiutare —
restituisce i valori che la violano:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Questa è la differenza tra "la tua dimostrazione è fallita" e "ecco il tuo
controesempio".

## Spendere un token è una proprietà a tempo di compilazione {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Riprodurre un token di pubblicazione è un attacco alla supply chain. `affine`
rende il secondo utilizzo un **errore di compilazione**, intercettato dove
l'errore viene scritto — invece di un vincolo di unicità scoperto dall'altro
lato di una chiamata di rete, dopo che la seconda richiesta è già stata
accettata.

## Perdere un record di audit è anch'esso un errore di compilazione {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum separa due obblighi che la maggior parte dei linguaggi fonde:

| Modificatore | Obbligo | Scartarlo |
|---|---|---|
| `affine` | al più una volta | consentito — il client ha rinunciato |
| `linear` | esattamente una volta | **rifiutato** — il record andrebbe perso |

```
error<E303>: linear value `r` must be consumed exactly once
```

La semantica move di Rust ti dà la prima riga. La seconda — un valore che non
può essere scartato silenziosamente — è ciò di cui ha bisogno un registro di
trasparenza, ed è una garanzia diversa.

## Il compilatore decide cosa è puro {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Le proprietà computazionali — tra cui `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` e `FFI` — sono **inferite dal corpo**.
`pure` non è una promessa che il compilatore accetta sulla fiducia: è
un'affermazione che verifica:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Nota cosa *non* viene rifiutato: una `pure fn` può assegnare alle proprie
variabili locali. Un ciclo che accumula in `let mut acc` è puro tanto quanto la
`fold` da cui deriva, perché nessun chiamante può osservarlo. Le proprietà
computazionali tracciano gli effetti collaterali osservabili, non la mutabilità
sintattica.

In Haskell questa stratificazione si fa a mano con i monad transformer. Qui
viene inferita, e l'annotazione viene verificata rispetto all'inferenza.

## Il tempo è un input, non un fatto ambientale {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

La clausola `using [Clock]` fa parte della firma: chi legge vede di quali
capability ambientali ha bisogno una funzione, e un test fornisce un orologio
fisso senza toccare il codice sotto test.

Questa è dependency injection come costrutto del linguaggio anziché come
framework. Nessun container, nessun globale, nessuna reflection — e il
requisito è visibile nel tipo.

## La dimensione fa parte del tipo {#a-size-is-part-of-the-type}

Un registro memorizza i digest. Un digest completo è di 32 byte e un'anteprima
visiva è di 8, e confonderli è la classe di bug che finisce con due pacchetti
che condividono lo stesso indirizzo.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Passare quello corto dove è richiesto quello lungo è un errore di compilazione,
e il compilatore indica esattamente quali lunghezze erano in gioco:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Non un assert a runtime, non un commento sopra la costante, non una convenzione
di code review. Il C++ ci arriva con i template pagando in diagnostica; la
maggior parte dei linguaggi non ci arriva affatto.

## Un'affermazione sul design è una dichiarazione {#a-claim-about-the-design-is-a-declaration}

`requires` ed `ensures` descrivono ciò che promette una singola funzione. Non
possono descrivere ciò che garantisce il progetto nel suo insieme: "una
ripubblicazione non può mai far retrocedere un pacchetto" è un'affermazione
sulla *relazione* tra due operazioni, e non c'è una singola funzione a cui
appenderla.

Nella maggior parte dei linguaggi un'affermazione simile vive in un documento di
design e con il tempo diverge dal codice. Qui è una dichiarazione che il
compilatore dimostra:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

La seconda è proprio la regola che un registro sbaglia quando impacchetta una
versione in un intero con troppo poco spazio: `1.2.1000` non deve superare
`1.3.0`. Come teorema, l'ampiezza del campo diventa una proprietà *dimostrata*
della codifica invece di un commento accanto a una costante — cambia il `1000`
in `rank` e la build si ferma.

Una dimostrazione che non può fallire non dimostra nulla, quindi ecco il
controllo negativo. Allargare il limite a `patch < 2000` ammette `patch = 1500`,
l'affermazione smette di valere e il teorema viene rifiutato:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

I teoremi vengono verificati a tempo di compilazione. Nulla li esegue; ciò che
gira è codice ordinario che si fida di ciò che hanno stabilito.

## Tre livelli di riferimento, scelti per ogni uso {#three-tiers-of-reference-chosen-per-use}

Un mirror del registro distribuisce i byte dei pacchetti. Copiarli a ogni
richiesta è uno spreco; distribuire puntatori grezzi è il modo in cui i mirror
collezionano CVE. La maggior parte dei linguaggi risponde una volta sola, per
l'intero programma:

- un garbage collector — sicuro, e paghi su ogni allocazione per sempre;
- C — gratuito, e l'argomentazione sulla sicurezza vive in una convenzione di
  code review;
- Rust — gratuito e sicuro, ma la lifetime deve essere dimostrabile a ogni
  passo, quindi le forme che non riesce a dimostrare non sono esprimibili.

Verum ne fa una decisione per singolo riferimento, con un valore predefinito
sicuro:

```verum
type Blob is { name: Text, size: Int };

// livello 0 — nulla di scritto, e il riferimento è verificato tramite generazione
pure fn describe(b: &Blob) -> Text { b.name }

// livello 1 — lo stesso accesso con il controllo rimosso PER DIMOSTRAZIONE
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Livello | Sintassi | Costo | Chi sostiene l'onere della prova |
|---|---|---|---|
| 0 | `&T` | budget `< 15 ns` | il runtime — un confronto di generazione alla dereferenziazione |
| 1 | `&checked T` | 0 | il compilatore — l'analisi di escape lo ha dimostrato |
| 2 | `&unsafe T` | 0 | tu, ed è scritto esplicitamente nel codice |

`&checked` è un'affermazione più forte di `&T`, non più debole: un riferimento
che il compilatore non riesce a dimostrare **non può essere scritto in quel
modo**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Anche l'insieme dei livelli è chiuso — `&totallyfake T` è un errore di parsing,
non un modificatore sconosciuto ignorato silenziosamente.

Ciò che conta è la direzione dell'onere. Il Livello 0 è ciò che ottieni senza
scrivere nulla, così il caso non meditato resta sicuro, e scendere a un
livello più economico è deliberato, locale e visibile a chi legge.

## Cosa significa tutto questo nell'insieme {#what-this-adds-up-to}

Ciascuna funzionalità qui sopra ha sostituito qualcosa: un commento di
validazione, un test che campiona, un vincolo sul database, una convenzione di
code review, un framework di mocking, una variabile globale. È questo il punto
— non che il linguaggio abbia molte funzionalità, ma che ciascuna si faccia
carico di un lavoro che l'alternativa svolgeva male.
