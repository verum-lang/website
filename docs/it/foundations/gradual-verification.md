---
sidebar_position: 3
title: Verifica graduale
description: "La scala a tredici strategie dalle asserzioni a runtime fino ai certificati di prova convalidati in modo incrociato e ai controlli di coerenza."
locale: "it"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/it/docs/foundations/gradual-verification"
---

# Verifica graduale {#gradual-verification}

La verifica in Verum è uno **spettro**, non una modalità binaria. Un singolo
programma attraversa tipicamente le tredici strategie — `runtime` nei prototipi,
`formal` nella logica di business, `certified` su quell'unica pagina di codice
che deve essere corretta o il razzo cade dal cielo.

Questa pagina spiega la scala, la sua semantica, i suoi costi e quando salire
di un gradino.

## Avvio rapido {#quick-start}

Combina un tipo raffinato, una postcondizione di funzione verificata e un teorema scaricato tramite SMT in un singolo modulo eseguibile:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Principio: intento, non backend {#principle-intent-not-backend}

`@verify(...)` accetta una **strategia**, non il nome di un risolutore. Il
compilatore instrada l'obbligo verso un singolo adattatore, il portfolio, la
sintesi o la ricerca pura di tattiche tramite il proprio router di capability
in base alla forma dell'obiettivo. Quando una versione futura aggiunge un
backend migliore, le tue annotazioni non cambiano.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

L'attributo `@verify(formal)` dice «usa qualsiasi cosa funzioni». Il router
esamina la teoria dell'obbligo — aritmetica lineare intera, array senza
quantificatori, bitvector — e sceglie un adattatore di conseguenza.

Si veda [verification/smt-routing](/it/docs/verification/smt-routing) per le
regole di instradamento.

## Le tredici strategie {#the-thirteen-strategies}

L'enumerazione stessa della grammatica (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Intento**: «verifica a runtime».

- `assert`, `requires`, `ensures` e i predicati di raffinamento diventano
  **panic a runtime**.
- Nessun SMT. Nessuna prova statica.
- Costo: da nanosecondi a microsecondi per chiamata; il controllo viene eliso
  quando si usa `debug_assert` in una build di release.
- Uso: prototipi, codice esplorativo, percorsi critici in cui l'invariante non
  è ancora completamente noto.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures verificati a runtime
}
```

### `static` {#static}

**Intento**: «verifica ciò che può il sistema di tipi».

- Analisi del flusso di dati: stato mutabile inutilizzato, letture non
  inizializzate, pattern matching incompleti.
- CBGR (riferimenti generazionali basati su capability): livelli dei riferimenti
  (si veda [language/cbgr](/it/docs/language/cbgr)).
- Tipizzazione di raffinamento nei casi in cui il predicato è nativo SMT e
  decidibile.
- Non viene eseguito alcun risolutore per gli obblighi non banali — questi
  diventano controlli a runtime.
- Costo: solo a tempo di compilazione; attivabile tramite `@verify(static)`,
  `[verify].default_strategy = "static"` oppure `verification = "static"` in
  un profilo di build.
- Uso: ovunque siano sufficienti i controlli statici del compilatore.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // nessun controllo di divisione per zero necessario
}
```

### `formal` {#formal}

**Intento**: «dimostra ogni obbligo con il motore SMT».

- Tutti gli obiettivi risolvibili tramite SMT vengono inviati al risolutore.
- Il risolutore viene eseguito con il timeout configurato
  (`[verify].solver_timeout_ms` vale per impostazione predefinita 10 000 ms in
  `verum.toml`; `verum verify --timeout` vale per impostazione predefinita
  120 s sulla CLI).
- Gli obiettivi insoddisfacibili diventano errori di compilazione accompagnati
  da un controesempio.
- Costo: 10 ms – 10 s per obbligo.
- Uso: logica di business, invarianti di dominio, funzioni critiche nei servizi
  ordinari.
- Questo è **il gradino iniziale consigliato**. Cattura la stragrande
  maggioranza dei benefici della verifica senza appesantire i tempi di
  compilazione.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Intento**: «ecco la mia prova per tattiche — riverificala».

Storicamente un alias di `formal`; oggi è una strategia **distinta**:

- L'utente fornisce un blocco di tattiche `proof { … }`; il kernel fidato lo
  riverifica.
- Tempo utente illimitato, risultato verificato meccanicamente; ammette
  l'induzione e tutto ciò che SMT da solo non può raggiungere (ν = ω + 1 — il
  primo gradino che domina il puro SMT).
- Uso: teoremi (in contrapposizione ai contratti di codice), qualsiasi cosa
  richieda un'induzione o una scomposizione in lemmi.

### `fast` {#fast}

**Intento**: «dimostra il più possibile rapidamente; degrada il resto a runtime».

- SMT con un timeout ristretto (`0.3×` del valore base `[verify].solver_timeout_ms`).
- Gli obblighi che scadono per timeout vengono silenziosamente declassati a
  controlli a runtime.
- Il compilatore registra i tempi di verifica e i dettagli dei costi (si veda
  `verum verify --profile --show-cost`).
- Costo: 3× più veloce di `formal` in compilazione; costo aggiuntivo a runtime
  pari a zero per gli obblighi dimostrati, piccolo costo per quelli declassati.
- Uso: cicli di sviluppo iterativi, CI sui branch, codice a bassa criticità in
  cui il tempo di build è il fattore dominante.

Compromesso: potresti integrare codice che una strategia più severa avrebbe
rifiutato. Esegui `@verify(formal)` su main prima del rilascio.

### `complexity_typed` {#complexitytyped}

**Intento**: «chiudi gli obblighi in tempo polinomiale all'interno di una teoria
dell'aritmetica limitata».

- Verifica in aritmetica limitata: l'obbligo viene instradato attraverso lo
  strato `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` scelto a livello
  di pragma.
- Si colloca rigorosamente tra `fast` e `formal` sulla scala (ν = 3).
- Budget CI ≤ 30 s; `UNKNOWN` degrada a un'accettazione conservativa, come `fast`.
- Uso: codice sensibile alla complessità in cui il *limite stesso sulle risorse*
  fa parte del contratto (garanzie in tempo polinomiale, prove di fattibilità).

### `thorough` {#thorough}

**Intento**: «lancia tutto contro l'obiettivo in parallelo».

- Mette in gara in parallelo gli adattatori di risolutori disponibili e una
  strategia di ricerca di tattiche.
- Vince la prima chiusura riuscita.
- Le strategie fallite vengono ritentate con tattiche, insiemi di lemmi ed
  euristiche differenti.
- Richiede la disciplina di specifica completa: clausole `decreases`,
  `invariant`, `frame` obbligatorie (ν = ω · 2).
- Costo: 2× più lento di `formal` in compilazione; costo aggiuntivo a runtime
  pari a zero.
- Uso: obiettivi difficili che `formal` non è riuscito a chiudere; moduli ad
  alta intensità di verifica; il passaggio di irrigidimento pre-rilascio.

### `reliable` {#reliable}

**Intento**: «due risolutori indipendenti devono concordare».

Storicamente un alias di `thorough`; oggi è una strategia **distinta**:

- Esegue `thorough`, poi esige che **motori di verifica indipendenti**
  restituiscano UNSAT in accordo; qualsiasi disaccordo degrada a UNKNOWN
  (ν = ω · 2 + 1).
- Costo: ≈ 2× `thorough`.
- Uso: risultati la cui affidabilità verrà citata formalmente — gate di
  revisione, prudenza contro bug dei risolutori, controllo incrociato prima
  di `certified`.

### `certified` {#certified}

**Intento**: richiedere evidenze verificabili in modo indipendente per un
enunciato esatto.

Il solo nome della strategia non fornisce tali evidenze. Ispeziona il tipo
effettivo di evidenza e l'esito del verificatore nel report. L'accordo tra
risolutori, un involucro strutturale di certificato o una registrazione di
provenienza dal sorgente non sono un termine di prova nativo. Non esiste un
archivio generale di certificati esterni emesso da
`verum check --export-proofs`.

I [profili di replay nativo delle prove](/it/docs/tooling/native-proof-replay)
forniscono un percorso concreto di verifica per i giudizi ammessi. I loro
profili sorgente esatti distinguono i teoremi logici dipendenti dai contratti
finiti su corpi di funzione. Il successo del replay richiede che l'enunciato
effettivo e il certificato superino entrambi gli algoritmi nativi sotto il
fondamento e i limiti selezionati. Gli enunciati non supportati e l'esaurimento
delle risorse sono esplicitamente registrati come non-successi.

L'[esportazione di prove per progetti esterni](/it/docs/verification/proof-export)
resta non disponibile finché l'intero enunciato tipizzato del sorgente e la
relativa prova non possono essere trasportati attraverso la traduzione.
Un'etichetta di verifica non stabilisce una certificazione normativa né la
corrispondenza tra sorgente dimostrato e comportamento eseguibile.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Intento**: «verifica non solo l'asserto (α), ma anche la sua coerenza con il
comportamento a runtime (ε)».

La famiglia della coerenza confronta due artefatti l'uno rispetto all'altro — il
certificato statico α e il lato ε (l'asserto sul comportamento a runtime
collegato tramite `@enact(epsilon = ...)`):

- **`coherent_static`** — il lato α è verificato in stile `certified`, il lato ε
  viene chiuso tramite l'asserto *simbolico* ε; nessun monitor a runtime.
  Polinomiale; budget CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — lato α `certified`, lato ε verificato a runtime
  tramite il livello di monitoraggio ε a runtime (nota che
  `verum audit --coherent` segnala attualmente uno stato in sospeso finché non
  sarà completata l'intera verifica nel kernel della regola coerente).
  Limitato alla traccia; budget CI ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — la forma rigorosa: **sia** l'articolazione α **sia** la
  coordinata ε vengono chiuse a tempo di compilazione e il kernel riverifica
  entrambi i certificati. Singolo-esponenziale; budget CI ≤ 30 min (ν = ω·2 + 5).

Supportato dal meccanismo di coerenza `verum_kernel::eps_mu` (si vedano
[Duale attico](../verification/actic-dual.md) e
[verifica graduale nella sezione sulla verifica](../verification/gradual-verification.md)).
Uso: corpora di prove e kernel in cui un asserto dimostrato staticamente deve
corrispondere in modo dimostrabile alla semantica eseguibile, non limitarsi a
coesistere con essa.

### `synthesize` {#synthesize}

**Intento**: «non verificare la mia implementazione; generane una a partire
dalla specifica».

- Tratta la specifica come un problema di sintesi.
- Produce un corpo di funzione che soddisfa in modo dimostrabile i vincoli
  `requires` / `ensures` / la firma di tipo indicati.
- Utile per codice algebrico semplice, tabelle di lookup, macchine a stati
  troppo noiose da scrivere a mano.
- Costo: legato alla profondità di ricerca — 5× `formal` per i casi pratici.
- Uso: generazione di boilerplate, problemi del tipo «so cosa voglio, non come
  ottenerlo».

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // corpo sintetizzato dal compilatore
}
```

Il motore di sintesi è limitato; gli obiettivi di sintesi complessi (con
esistenziali o ricorsione) attualmente falliscono. Preferisci scrivere il codice
e usare `formal`, a meno che la funzione non sia genuinamente meccanica.

## Comportamento predefinito senza annotazione `@verify` {#default-without-a-verify-annotation}

Le funzioni non annotate seguono il profilo attivo del progetto e i valori
predefiniti del manifest: i profili `application` e `systems` impostano in modo
predefinito **`runtime`** sia in `dev` sia in `release`, mentre il profilo
`research` imposta in modo predefinito **`formal`** (`dev` / `test`) e
**`certified`** (`release`). Separatamente, `[verify].default_strategy` in
`verum.toml` ha come valore predefinito **`"formal"`** (con
`solver_timeout_ms = 10000`).

Per configurare esplicitamente i valori predefiniti di verifica a livello di
progetto:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Una combinazione realistica {#a-realistic-mixture}

```verum
// Percorso critico, dimostrato in modo aggressivo
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Logica di dominio; SMT alla massima potenza
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Codice ordinario — segue l'impostazione predefinita del profilo attivo
public fn format_duration(d: Duration) -> Text { ... }

// Codice prototipale; da raffinare in seguito
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Ogni annotazione è esplicita. In fase di revisione puoi esaminare le etichette
di strategia e chiederti «perché questa è ancora `runtime`?» oppure «questa
merita `certified`?».

## Salire la scala {#moving-up-the-ladder}

La promozione è **meccanica**:

1. Inizia da `runtime`. Scrivi asserzioni. Esegui i test.
2. Ispeziona `verum verify --profile --show-cost` (o
   `verum verify --ladder`) — riporta i tempi per singola funzione, la
   ripartizione dei costi e i verdetti delle strategie.
3. Annota gli invarianti critici con tipi di raffinamento o clausole `ensures`.
4. Passa a `@verify(formal)`; il compilatore emette gli obblighi SMT.
5. Per la porzione critica, scala a `@verify(thorough)` o `@verify(certified)`.

A ogni passaggio **il codice non cambia** — cambia solo la garanzia.

## Riepilogo dei costi {#costs-summary}

| Strategia          | Tempo di compilazione rispetto alla baseline | Costo a runtime |
|--------------------|----------------------------------------------|-----------------|
| `runtime`          | identico                                     | controllo con panic per chiamata |
| `static`           | identico (baseline)                          | zero            |
| `fast`             | +5-15% per funzione                          | alcuni controlli con panic |
| `complexity_typed` | limitato (≤ 30 s budget CI)                  | zero (`UNKNOWN` degrada come `fast`) |
| `formal`           | +20-50% per funzione                         | zero            |
| `proof`            | tempo delle tattiche scritte dall'utente; riverifica del kernel veloce | zero |
| `thorough`         | +50-150% per funzione                        | zero            |
| `reliable`         | ≈2× `thorough` (due risolutori)              | zero            |
| `certified`        | +200-500% per funzione                       | zero            |
| `coherent_static`  | polinomiale (≤ 60 s budget CI)               | zero            |
| `coherent_runtime` | ≤ 5 min budget CI                            | monitor ε sui percorsi tracciati |
| `coherent`         | caso peggiore singolo-esponenziale           | zero            |
| `synthesize`       | +500%+ per funzione                          | zero            |

Valori relativi alla baseline completamente priva di verifica. I numeri reali
dipendono dalla complessità dell'obiettivo; aspettati valori più vicini a 10×
per progetti ben ottimizzati e 100× nei rari casi patologici.

## Cosa *non* significa graduale {#what-gradual-does-not-mean}

Verifica graduale non significa «paga di più per avere di più». La chiusura
tramite SMT è **gratuita a runtime**: gli obblighi dimostrati vengono eliminati
completamente.

Ciò che paghi è il tempo di compilazione e il costo cognitivo di scrivere
l'invariante. Il *prodotto* — il binario — è spesso **più piccolo** quando si
dimostra di più, perché i controlli ridondanti a runtime spariscono.

Graduale non significa nemmeno una **continuità** di fiducia: una funzione
`runtime` non gode di fiducia parziale da parte di un chiamante `formal`.
L'annotazione `formal` del chiamante significa «dimostra i tuoi obblighi»; se
alcuni provengono da un chiamato `runtime`, il risolutore li tratterà come
assiomi — il che è chiaramente contrassegnato nell'output della prova e in
qualsiasi certificato `.vproof` elaborato (riverificato tramite `verum check-proof`).

## Interazione delle strategie `@verify` oltre i confini di chiamata {#interaction-with-verify-strategies-across-call-boundaries}

Quando una funzione `@verify(formal)` chiama una funzione `@verify(runtime)`:

- La clausola `ensures` del chiamato diventa un'**assunzione a tempo di
  compilazione** nel contesto del chiamante.
- La clausola `requires` del chiamato deve comunque essere dimostrata al sito di
  chiamata (secondo la strategia del chiamante).

Questo è l'unico punto in cui le strategie non sono strettamente additive, ma è
l'impostazione predefinita corretta. Consente di far funzionare l'architettura
«nucleo formale, guscio runtime»: le funzioni del guscio usano `runtime`, non
dimostrano nulla, ma le loro firme alimentano le prove del nucleo.

## Strumenti {#tooling}

- **`verum check`** — esegue il type-checking e i controlli statici con la
  configurazione attiva.
- **`verum check -Z verify.default_strategy=formal`** (oppure
  **`verum build --verify formal`**) — sovrascrive temporaneamente dalla CLI
  la strategia di verifica predefinita.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — riporta i tempi
  di verifica per singola funzione, la ripartizione dei costi e i verdetti della
  scala a 13 strategie (passa `--export <PATH>` per salvare in JSON).
- **[Replay nativo delle prove](/it/docs/tooling/native-proof-replay)** —
  verifica un giudizio nativo esatto o una dichiarazione sorgente supportata
  sotto un profilo esplicito.

Si veda [tooling/cli](/it/docs/tooling/cli) per l'intera interfaccia dei comandi.

## Vedi anche {#see-also}

- **[Principi di ingegneria](/it/docs/foundations/principles)** — principio 4.
- **[verification/gradual-verification](/it/docs/verification/gradual-verification)** —
  la meccanica con cui si compongono le strategie.
- **[verification/smt-routing](/it/docs/verification/smt-routing)** —
  come il router sceglie i backend.
- **[verification/proofs](/it/docs/verification/proofs)** — un esempio svolto
  che promuove una funzione lungo la scala.
- **[language/proof-dsl](/it/docs/language/proof-dsl)** — prove a livello di
  teorema che supportano le strategie `formal` / `certified`.
