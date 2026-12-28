---
sidebar_position: 4
title: Confronti
description: "Come si posiziona Verum rispetto a Rust, OCaml, Swift, Idris, Dafny e F*."
locale: "it"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/it/docs/foundations/comparisons"
---

# Come si confronta Verum {#how-verum-compares}

Un posizionamento rispetto ai linguaggi da cui Verum trae le proprie idee e
i cui utenti hanno maggiori probabilità di essere attratti da Verum. Le
posizioni sono oneste: quando un linguaggio concorrente è la scelta giusta
per un'attività, questa pagina lo dice chiaramente.

## Avvio rapido {#quick-start}

Osserva la combinazione distintiva di Verum — tipi semantici, vincoli di raffinamento e dependency injection esplicita tramite `using [...]` — in esecuzione in un unico breve programma:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Selettore rapido: quale linguaggio per quale carico di lavoro {#which-language-for-which-workload}

| Carico di lavoro | Scelta migliore | Perché |
|---|---|---|
| Servizi di sistema verificati, API, parser, motori DB/crittografici senza annotazioni di lifetime | **Verum** | LLVM AOT nativo + sicurezza CBGR + raffinamenti di prima classe, contesti e verifica SMT graduale |
| Codice hard-real-time / kernel che richiede oggi un ecosistema maturo con borrow-checker | **Rust** | Ecosistema `crates.io` maturo e toolchain di borrow-checking collaudata |
| App per piattaforme Apple e framework UI | **Swift** | Integrazione nativa Cocoa/SwiftUI e strumenti SDK Apple |
| Matematica pura verificata a macchina e dimostrazione interattiva di teoremi in primo luogo | **Lean 4 / Idris 2 / F\*** | Ecosistemi dedicati agli assistenti alla dimostrazione e librerie di tattiche |
| Didattica o verifica autonoma di algoritmi senza I/O di sistema nativo | **Dafny** | Linguaggio leggero orientato alla verifica con target su runtime gestiti |

## Tabella riassuntiva {#tl-dr-table}

| Funzionalità / Aspetto               | Verum              | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|--------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| Tipi di raffinamento                 | di prima classe    | no            | no                | no              | tramite TH/LH | no          | sì           | sì          |
| Tipi dipendenti                      | Σ/Π; path†         | const generics| no                | GADT            | promoted kinds / type families | sì | limitati    | sì          |
| Guidato da SMT                       | sì (instradato)    | tramite kani  | no                | no              | LH (esterno) | no           | sì           | sì          |
| Ownership / prestito                 | tre livelli + CBGR | borrow-ck     | ARC               | no              | no           | lineare opz. | GC           | F\*→C       |
| Lifetime nelle firme                 | no                 | sì            | no                | no              | no           | no           | no           | no          |
| Effetti collaterali / dipendenze nella firma | contesti (`using`) + `throws` + proprietà computazionali inferite (nessun effetto algebrico) | no* | throws | effetti (OCaml 5) | IO / tipi effetto | effetti | specifiche | effetti |
| Async di prima classe                | sì                 | sì            | sì                | sì (OCaml 5)    | IO           | no           | no           | no          |
| Concorrenza strutturata (nursery)    | integrata          | crate tokio   | task groups       | lwt / eio       | stm          | no           | no           | no          |
| Attenuazione basata su capability    | integrata          | no            | no                | no              | no           | no           | no           | no          |
| Nomi stdlib semanticamente onesti    | sì                 | `Vec` ecc.    | `Array` ecc.      | `list` / `array`| `[]`         | `List`       | `seq` ecc.   | `list`      |
| Parole chiave riservate              | 3 fondamentali (54 non legabili in posizione di binding)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Letterali etichettati (`sql#`, `rx#`)| oltre 40 integrati§ | no            | no                | no              | TH           | no           | no           | no          |
| Default a costo zero per la sicurezza| Livello 1 automatico | debug_assert| elisione ARC      | —               | —            | lineare opz. | —            | —           |
| Binario nativo tramite LLVM          | sì                 | sì            | sì                | sì (flambda)    | GHC→LLVM     | backend LLVM | —            | extract→C   |
| Certificati di prova                 | sì (strat. cert.)  | no            | no                | no              | LH (esterno) | sì           | no           | sì          |
| HoTT cubica / path                   | frammento CoreTerm†| no            | no                | no              | no           | no           | no           | no          |

\* Rust segnala l'asincronia tramite `async fn` e la purezza tramite `const fn`, ma
non dispone di un'annotazione di *effetto* di prima classe che copra I/O, stato, ecc.

† Il più ampio `CoreTerm` di Verum rappresenta operazioni cubiche/di path. Il calcolo
minimale `.vproof` supporta Π/Σ e il suo frammento con tipo identità; non verifica
derivazioni cubiche arbitrarie. Elaborazione dal sorgente, esportazione delle prove e
copertura dell'esecuzione devono essere valutate separatamente. Si veda il
[riferimento sul confine del kernel](../architecture/trusted-kernel.md).

‡ Solo 3 parole chiave (`let`, `fn`, `is`) sono riservate a livello
fondamentale ovunque, ma il parser rifiuta 54 token di parole chiave nelle
posizioni di binding delle variabili. Si veda
[Riferimento delle parole chiave](/it/docs/reference/keywords).

§ La tabella attiva dei letterali compositi (`LiteralKind::Composite`) mappa
70 varianti di tag a 43 tipi di destinazione distinti, di cui 16 hanno
attualmente dichiarazioni in `core/`; si veda l'avviso sotto
[Verum rispetto a Rust](#verum-vs-rust).

---

## Verum rispetto a Rust {#verum-vs-rust}

**DNA condiviso**: orientamento ai sistemi, tipizzazione forte, nessuna pausa di GC,
ownership, astrazioni a costo zero, generazione di codice tramite LLVM.

### In cosa differisce Verum {#where-verum-differs}

**I tipi di raffinamento sono di prima classe.** `Int { self > 0 }` è un tipo,
non un newtype verificato a runtime. Gli equivalenti più vicini in Rust sono
`typed-builder`, `assert!` a runtime o strumenti esterni come
[`kani`](https://model-checking.github.io/kani/) e
[`creusot`](https://github.com/creusot-rs/creusot).

**Tipi dipendenti.** `type SizedVec is n: Int, data: [Int; n];` esprime
«lunghezza `n`, payload di esattamente `n` `Int`» — il compilatore può dimostrare
che gli accessi indicizzati sono sicuri. Rust dispone dei const generics con
limitazioni significative (nessun tipo di ritorno dipendente, nessuna interazione
con i raffinamenti).

**Verifica basata su SMT come fase del compilatore.** Verum integra un
motore SMT come fase di compilazione di prima classe; `@verify(formal)` fa parte
della grammatica, non è un aggancio a uno strumento esterno. (L'implementazione
instrada gli obblighi verso adattatori di risolutori dietro un router di
capability.) In Rust, la verifica basata su SMT risiede in strumenti esterni che
analizzano nuovamente il sorgente.

**Riferimenti a tre livelli.** Verum dispone di `&T` (gestito, verificato tramite
CBGR — riferimenti generazionali basati su capability — con
budget di progetto `< 15 ns`), `&checked T` (dimostrato dal compilatore, 0 ns), `&unsafe T` (dimostrato dal
programmatore, 0 ns). Rust dispone di `&T` (verificato dal borrow checker, 0 ns) e
`unsafe` (dimostrato dal programmatore). Il livello unico di Rust è più restrittivo
a livello di sorgente: CBGR ammette pattern che il borrow checker di Rust rifiuta.
Il livello unico di Rust è anche più semplice.

**Nessun lifetime nelle firme.** Il contatore generazionale di CBGR assorbe gran
parte di ciò che codificano i lifetime. `fn head<T>(xs: &List<T>) -> &T` — nessun `'a`.
Questo semplifica le firme e rende il codice generico di ordine superiore
sostanzialmente più semplice da scrivere. Il costo: il controllo CBGR a runtime
(Livello 0).

**Nomi della libreria standard semanticamente onesti.** `List`, `Text`, `Map` —
non `Vec`, `String`, `HashMap`. Si veda
[Onestà semantica](/it/docs/foundations/semantic-honesty).

**Macro con prefisso `@`, nessun suffisso `!`.** `@derive(Clone)` sostituisce
`#[derive(Clone)]`. `print("x")` è una funzione ordinaria. `f"{x}"`
è un letterale, non una macro. Si veda
[Metaprogrammazione](/it/docs/language/meta/overview).

**Contesti espliciti.** `using [Database, Logger]` sostituisce lo stato
ambientale, i thread-local e i globali `once_cell`. Si veda
[Sistema di contesti](/it/docs/language/context-system).

**Tipi di capability.** `Database with [Read]` è un sottotipo di
`Database`: una funzione che necessita solo dell'accesso in lettura non può
eseguire scritture, con dimostrazione a livello di tipo. Nessun equivalente in Rust.

**Letterali etichettati integrati nel linguaggio, non aggiunti a posteriori.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
sono analizzati lessicalmente e tipizzati dal compilatore stesso; gli equivalenti
più vicini in Rust sono macro esterne e validazione basata su `proc-macro`, per
singolo crate.

:::warning{title="La maggior parte non produce ancora un valore utilizzabile"}

Sul percorso attivo `LiteralKind::Composite`, il compilatore riconosce 70
varianti di tag che mappano a 43 tipi distinti, e **16 di questi tipi esistono
in `core/` — 27 no**. `d#"2026-04-17"` ha tipo `DateTime` e `url#"..."` ha tipo
`Uri`, nessuno dei quali è dichiarato in `core/`, quindi non è possibile invocare
nulla su di essi; `sql#"..."` ha tipo `SqlQuery`, ugualmente assente. Tra i tag
dotati di tipi sottostanti, `sh#"..."` (`sh`/`shell`/`bash`) viene abbassato
direttamente a `ShellCommand.new(...)` con escape degli argomenti, mentre la
maggior parte degli altri tag memorizza ancora testo semplice a runtime — con
conseguenze documentate in [cookbook/regex](/it/docs/cookbook/regex).

Tre delle cinque forme nominate in questo paragrafo appartengono a quel gruppo
privo di tipo. Verifica una qualsiasi di esse allo stesso modo — la risposta è
l'intero test:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

Il primo non stampa nulla e il secondo stampa una dichiarazione. Il conteggio
sopra indicato è reale e l'analisi lessicale è reale; il valore tipizzato al
termine di essa per lo più non lo è.
:::

### Quando Rust è la scelta giusta {#when-rust-is-the-right-call}

- Hai bisogno oggi dell'ecosistema crates.io.
- Stai sviluppando in ambito embedded `no_std`, dove Rust ha una storia matura.
- Il tuo team ha già una profonda padronanza di Rust e il progetto non trarrà
  benefici significativi dai tipi di raffinamento.
- Vuoi un sistema di tipi più semplice che intercetti comunque i bug di ownership.

---

## Verum rispetto a Swift {#verum-vs-swift}

**DNA condiviso**: conteggio dei riferimenti in stile ARC disponibile (`Shared<T>`),
clausole `throws` sulle funzioni, pattern matching, protocolli.

### In cosa differisce Verum {#where-verum-differs-1}

- **Riferimenti a tre livelli rispetto ad ARC uniforme.** Il Livello 0 di Verum
  è CBGR (non ARC); `Shared<T>` esiste ma è opt-in.
- **Tipi di raffinamento.** Swift non ne dispone.
- **Astrazione e dipendenza dei tipi.** `some P` di Swift nasconde un tipo concreto
  preservandone l'identità; `any P` è un contenitore esistenziale il cui tipo
  sottostante può variare. Nessuno dei due va identificato con i costrutti Π/Σ
  indicizzati per valore di Verum. Si tratta di meccanismi diversi, non di una
  gerarchia di potenza. Si veda [Tipi di protocollo opachi e boxed in Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Verifica SMT.** Swift non ne dispone.
- **Libreria standard semanticamente onesta.** `Array`, `String`, `Dictionary`
  in Swift sono più vicini all'onestà operazionale.
- **3 parole chiave riservate fondamentali.** Swift ne ha più di 70; Verum
  riserva 3 parole chiave fondamentali (`let`, `fn`, `is`), mentre 54 token di
  parole chiave non sono legabili in posizione di binding delle variabili (si
  veda [Riferimento delle parole chiave](/it/docs/reference/keywords)).

### Quando Swift è la scelta giusta {#when-swift-is-the-right-call}

- Sviluppo iOS / macOS.
- Vuoi la prevedibilità di ARC e l'ecosistema Apple.

---

## Verum rispetto a OCaml {#verum-vs-ocaml}

**DNA condiviso**: struttura sintattica della famiglia ML, varianti con pattern
matching, inferenza di tipo, compilazione veloce, espressività orientata al
paradigma funzionale.

### In cosa differisce Verum {#where-verum-differs-2}

- **Ownership e riferimenti.** OCaml ha un GC uniforme; Verum ha tre livelli
  di riferimento senza GC.
- **Tipi di raffinamento.** OCaml non ne dispone.
- **Tipi dipendenti.** OCaml ha i GADT ma non i tipi Σ/Π/path.
- **Effetti algebrici rispetto ai contesti.** OCaml 5 dispone di effetti algebrici con handler rieseguibili e
  cambio di stack basato su fibre. Verum adotta un **sistema di contesti basato
  su capability** (`using [...]`) più `throws` esplicito — un'alternativa
  deliberatamente più leggera. I contesti utilizzano il dispatch tramite vtable
  su storage locale al task (~5–30 ns); non supportano `resume`, ma non pagano
  nemmeno il costo dell'operazione di effetto a ogni chiamata. Il compromesso è
  spiegato in dettaglio in
  [Linguaggio → Sistema di contesti → Cosa *non* sono i contesti](/it/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Concorrenza.** Verum include nativamente concorrenza strutturata (`nursery`)
  e `select`; OCaml si affida alle librerie `eio` / `lwt`.
- **DSL per le prove.** OCaml non ne dispone; Verum integra teoremi e tattiche.

### Quando OCaml è la scelta giusta {#when-ocaml-is-the-right-call}

- Hai bisogno del rapido ciclo di compilazione in codice nativo per cui OCaml
  è famoso.
- Vuoi effetti algebrici come primitive di libreria.
- Il tuo problema si decompone in modo pulito su un GC; non ti serve un controllo
  fine della memoria.

---

## Verum rispetto a Haskell {#verum-vs-haskell}

**DNA condiviso**: sistema di tipi forte ed espressivo; orientamento alla purezza
per impostazione predefinita; type class (*protocolli* in Verum).

### In cosa differisce Verum {#where-verum-differs-3}

- **Effetti e dipendenze.** `IO` di Haskell rappresenta azioni con sequenziamento
  esplicito; `using [...]` di Verum espone le capability di contesto richieste.
  L'accesso alle dipendenze e la composizione degli effetti sono contratti diversi.
  Un'affermazione di uguale potere espressivo richiederebbe una traduzione
  definita che preservi comportamento, effetti e handler; nessuna traduzione del
  genere è stabilita qui. Si vedano la [semantica I/O di Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  e il [sistema di contesti di Verum](/it/docs/language/context-system).
- **Valutazione pigra (laziness).** Haskell è pigro per impostazione predefinita.
  Verum è stretto; le strutture dati pigre sono opt-in.
- **Modello di memoria.** Haskell ha un GC. Verum ha tre livelli di riferimento.
- **SMT / verifica.** Haskell si affida a LiquidHaskell (un componente aggiuntivo);
  Verum integra SMT come fase di prima classe.
- **DSL per le prove.** Haskell non ha un linguaggio di prova integrato; Verum
  dispone di teoremi e tattiche.
- **Programmazione a livello di tipo.** `DataKinds` di GHC promuove i tipi di
  dati idonei a kind, e le type family supportano funzioni a livello di tipo.
  Verum espone costrutti per funzioni dipendenti e coppie dipendenti; la sua
  rappresentazione cubica più ampia presenta i confini di frammento descritti
  sopra. Questi fatti da soli non stabiliscono alcun contenimento tra i linguaggi
  completi. Si veda [Promozione dei tipi di dati in GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Quando Haskell è la scelta giusta {#when-haskell-is-the-right-call}

- Il tuo team si trova a proprio agio in un mondo funzionale pigro.
- Vuoi sfruttare l'ecosistema Hackage esistente.

---

## Verum rispetto a Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Questi sistemi condividono i tipi dipendenti e la separazione tra costruzione
della prova e verifica della prova. I loro calcoli, modelli di runtime e librerie
supportate differiscono; una lista di funzionalità non è una classifica della
forza matematica.

### La base reale di Lean {#lean-s-actual-baseline}

Lean combina un linguaggio di programmazione con il ragionamento formale. Il suo
kernel verifica termini espliciti ed esistono implementazioni indipendenti del
verificatore in Rust e in Lean. Avere più verificatori è quindi una tecnica
ingegneristica condivisa, non un vantaggio esclusivo di Verum.
[Riferimento sul kernel di Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean supporta anche definizioni eseguibili `partial` e `unsafe` con
restrizioni esplicite sul loro uso nelle prove. La ricorsione generale nel
codice applicativo non richiede che ogni programma sia dimostrato totale.
[Riferimento sulla ricorsione in Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Per entrambi i sistemi, accettare una prova e stabilire che il suo enunciato
significhi ciò che l'autore intendeva sono verifiche distinte. Anche gli assiomi
importati e la fiducia nella valutazione nativa appartengono al profilo scelto.
[Convalidare una prova in Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### La direzione concreta di Verum {#verum-s-concrete-direction}

Verum mira a collegare programmazione di sistema, disciplina di memoria e
riferimenti, contratti e artefatti di prova in un'unica piattaforma linguistica.
I suoi punti di estensione utili sono specifici:

| Meccanismo | Superficie attuale | Confine richiesto |
|---|---|---|
| Replay delle prove su termini | Certificati chiusi Π/Σ/tipo identità | Dichiarare il calcolo esatto, l'enunciato verificato e il ponte dal sorgente supportato |
| Strategie di verifica multiple | Verifica diretta e NbE, più policy del manifest | Conservare le dipendenze condivise e gli esiti incompleti |
| Inventari dei fondamenti | Classificazione delle citazioni e controlli sui conflitti noti | La classificazione non costruisce un'interpretazione né dimostra la coerenza |
| Interoperabilità tra teorie | Esportazione e attribuzione del framework | Separare gli scaffold degli enunciati dalle derivazioni tradotte |
| Verifica applicativa | Contratti, instradamento ai risolutori e strumenti di esecuzione | Identificare la fiducia nel risolutore e gli obblighi di preservazione a runtime |

Il [riferimento sul confine del kernel](../architecture/trusted-kernel.md)
specifica ciò che queste interfacce stabiliscono. Il
[ponte dal sorgente](../verification/knowledge-systems.md#source-to-goal-boundary)
rifiuta esplicitamente le forme AST i cui tipi e scope non possono essere
tradotti fedelmente; questo è distinto dall'accettazione di termini formali
forniti manualmente. La loro combinazione è preziosa per
l'[integrazione dei sistemi di conoscenza](../verification/knowledge-systems.md):
assunzioni, evidenze e comportamento eseguibile possono essere mantenuti visibili
insieme. Non stabilisce una maggiore correttezza, fondamenti più solidi,
prestazioni superiori o una completa parità di funzionalità con un altro prover.

### Scegliere uno strumento {#choosing-a-tool}

Usa il prover e le librerie che già formalizzano la matematica da cui dipende
il tuo progetto. Valuta Verum quando l'integrazione con il linguaggio applicativo
e le interfacce di verifica esplicite risolvono un problema ingegneristico concreto;
verifica il backend rilevante e il frammento di prova sul tuo carico di lavoro.
Nessuna delle due scelte richiede di trattare l'altro sistema come un limite
teorico.

---

## Verum rispetto a F\* {#verum-vs-f}

**DNA condiviso**: tipi di raffinamento, verifica guidata da SMT, attenzione
alla verifica pratica.

### In cosa differisce Verum {#where-verum-differs-4}

- **Interfacce di automazione.** Verum espone l'instradamento ai risolutori e
  le strategie di verifica. F\* combina l'automazione SMT con tattiche
  programmabili Meta-F\*; la sola selezione del risolutore non stabilisce una
  gerarchia di potenza dimostrativa. Confronta gli obiettivi supportati, le
  evidenze conservate e i confini di fiducia. Si veda
  [Tattiche di F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Integrazione di sistema.** Verum sviluppa il proprio modello di riferimenti
  a tre livelli all'interno della piattaforma del linguaggio. F\* dispone di
  diversi percorsi di estrazione e di strumenti per la programmazione imperativa
  verificata, incluso Pulse per il codice concorrente. Le rispettive garanzie di
  memoria e concorrenza dipendono dal frammento sorgente selezionato e dal
  percorso di estrazione, non semplicemente dal linguaggio di destinazione.
- **Rappresentazione cubica.** Il più ampio `CoreTerm` di Verum contiene
  operazioni cubiche. Si tratta di una superficie di estensione concreta; non è
  un'affermazione che prove HoTT cubiche arbitrarie siano accettate dal suo
  verificatore minimale o tradotte attraverso ogni backend.
- **Strumenti.** Verum fornisce un LSP e strumenti interattivi. F\* supporta sia
  Emacs sia VS Code, incluso lo sviluppo interattivo incrementale. Valuta
  direttamente l'editor e il flusso di lavoro pertinenti. La
  [panoramica ufficiale di F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  descrive il supporto agli editor, l'estrazione e Pulse.

### Quando F\* è la scelta giusta {#when-f-is-the-right-call}

- Stai scrivendo codice di sistema orientato a Low\* (crittografia, stack di rete)
  e la libreria standard e le prove esistenti di F\* sono portanti.
- Sei già profondamente radicato nell'ecosistema F\*.

---

## Verum rispetto a Dafny {#verum-vs-dafny}

**DNA condiviso**: tipi di raffinamento, verifica guidata da SMT, verifica
orientata allo sviluppatore.

### In cosa differisce Verum {#where-verum-differs-5}

- **Integrazione a runtime.** Dafny utilizza il backend di compilazione
  selezionato; Verum sviluppa un runtime con riferimenti a tre livelli. Confronta
  i contratti concreti di allocazione e verifica per il carico di lavoro di
  destinazione.
- **Collezioni.** Le sequenze, gli insiemi e le mappe di Dafny sono tipi valore
  matematici con semantica definita dal linguaggio. Le loro rappresentazioni
  compilate non li riducono a semplici wrapper attorno alle collezioni host. Le
  scelte di denominazione di Verum sono una preferenza di API, non una garanzia
  matematica più forte.
- **Coinduzione.** Dafny supporta tipi di dati coinduttivi e lemmi massimi
  (*greatest lemmas*). Tali meccanismi sono distinti dai costruttori cubici/di
  path presenti nella rappresentazione più ampia di Verum; nessuno sostituisce
  l'altro.
- **Sviluppo delle prove.** Dafny combina la chiusura SMT con lemmi espliciti,
  induzione, asserzioni, blocchi `assert ... by` e prove `calc`. Le strategie di
  verifica di Verum configurano la policy di controllo e l'automazione; contare i
  nomi delle modalità non misura l'espressività dimostrativa. Un confronto utile
  traccia la struttura delle prove, le assunzioni e le evidenze riproducibili per
  gli stessi obblighi.

Questi meccanismi di Dafny sono specificati nel suo
[manuale di riferimento](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Quando Dafny è la scelta giusta {#when-dafny-is-the-right-call}

- Hai bisogno di una stretta integrazione con .NET o con la JVM.
- Vuoi il collaudato toolkit didattico del linguaggio — il playground online è
  eccellente per l'avviamento alla verifica formale.

---

## Verum rispetto a Zig {#verum-vs-zig}

**DNA condiviso**: orientamento ai sistemi, controllo esplicito, comptime
(`meta` in Verum), nessuna allocazione nascosta.

### In cosa differisce Verum {#where-verum-differs-6}

- **Tipi.** Verum dispone di tipi di raffinamento e tipi dipendenti; Zig no.
- **Verifica.** Verum integra la verifica SMT come fase del compilatore; Zig si
  affida ai test a runtime e a `unreachable`.
- **Ownership.** Zig non ne ha; il programmatore gestisce esplicitamente gli
  allocatori. Verum ha CBGR + tre livelli.
- **Async.** Zig ha rimosso async nella 0.11; l'async di Verum è progettato
  attorno alla concorrenza strutturata.
- **Parole chiave riservate.** Verum riserva 3 parole chiave fondamentali (54
  non legabili in posizione di binding; si veda
  [Riferimento delle parole chiave](/it/docs/reference/keywords)); Zig ~40.

### Quando Zig è la scelta giusta {#when-zig-is-the-right-call}

- Vuoi il controllo manuale dell'allocatore a ogni confine.
- Vuoi un linguaggio più piccolo di Verum.
- Hai bisogno della storia di compatibilità C di Zig.

---

## Verum rispetto a Go / Java / Kotlin / Swift per server / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum non è in competizione diretta. Questi linguaggi puntano a priorità diverse:
iterazione rapida, runtime gestiti, ampi ecosistemi, strumenti industriali.
Verum è più impegnativo da imparare e inizialmente più lento da scrivere.

La domanda è se gli invarianti con cui distribuisci il codice valgano il costo di
apprendimento. Un servizio CRUD non verificato non è catastroficamente peggiore
di un servizio CRUD verificato. Un algoritmo di consenso non verificato talvolta
*lo è*. Scegli di conseguenza.

---

## Quando Verum è la scelta giusta {#when-verum-is-the-right-call}

- **Sistemi critici per la sicurezza**: kernel, hypervisor, crittografia,
  consenso, elaboratori di transazioni.
- **Implementazioni di protocolli** in cui un off-by-one significa una CVE.
- **Sistemi finanziari** in cui la correttezza prevale sul time-to-market.
- **Progetti di ricerca** che necessitano sia di vere prestazioni di compilazione
  *sia* di vere prove formali.
- **Pipeline di dati ed ETL** in cui gli invarianti di forma sono portanti
  (si veda [cookbook/shape-safe](/it/docs/cookbook/shape-safe)).
- **Ovunque tu scriva attualmente** `// SAFETY: ...` **e desideri che sia un
  risolutore a verificarlo.**

## Quando Verum è la scelta sbagliata {#when-verum-is-the-wrong-call}

- Hai bisogno di un crate o di un pacchetto che non esiste ancora nell'ecosistema
  Verum e il costo del porting è proibitivo.
- Il team non è pronto a ragionare in termini di tipi di raffinamento (possono
  essere omessi, ma ciò elimina metà del valore).
- Il budget di correttezza del dominio non giustifica l'investimento di
  apprendimento (prototipi rapidi, script, strumenti usa e getta).
- Hai bisogno di funzionalità di runtime gestito specifiche delle piattaforme
  .NET / JVM / JS.

---

## Vedi anche {#see-also}

- **[Principi di ingegneria](/it/docs/foundations/principles)** — i dieci
  principi ingegneristici che Verum impone.
- **[Onestà semantica](/it/docs/foundations/semantic-honesty)** — la filosofia
  di denominazione che plasma la libreria standard.
- **[Verifica graduale](/it/docs/foundations/gradual-verification)** — la scala
  a tredici strategie che distingue Verum sia da Rust sia da Coq.
- **[Migrare da Rust / TypeScript / Go](/it/docs/migrating/from-rust)** — guide
  concrete di traduzione.
