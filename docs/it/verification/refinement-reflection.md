---
sidebar_position: 2
title: "Riflessione dei raffinamenti"
description: "Le funzioni pure diventano definizioni SMT, così raffinamenti e teoremi possono usare il vocabolario già impiegato dal tuo programma."
locale: "it"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/it/docs/verification/refinement-reflection"
---

# Riflessione dei raffinamenti {#refinement-reflection}

I predicati di raffinamento e i goal dei teoremi possono invocare le tue
funzioni — ma il motore di verifica sa cosa *significa* una chiamata solo
se la funzione è stata **riflessa** nella logica SMT. La riflessione è il
meccanismo con cui Verum estende il vocabolario dei raffinamenti con i
predicati che un programma già definisce.

Questa pagina spiega cosa viene riflesso, in cosa si trasforma una
funzione riflessa e dove si colloca il confine della riflessione.

## Avvio rapido {#quick-start}

Definisci un predicato puro e privo di contesti (`is_even`) e usalo
direttamente dentro una postcondizione `@verify(formal)`
(`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Il problema {#the-problem}

Il linguaggio dei raffinamenti è decidibile per costruzione: aritmetica,
booleani, confronti. Ecco perché `self.len() > 0` non richiede
annotazioni aggiuntive.

Gli invarianti realistici richiedono predicati di dominio. Un testimone è
completo? Un albero è bilanciato? Una configurazione soddisfa le proprie
condizioni di livello? Queste definizioni sono tue; il motore di verifica
non le conosce a meno che non gli vengano comunicate.

Conta anche *come* gli vengono comunicate. Una `p(w)` non riflessa
raggiunge il motore di verifica come un'applicazione opaca priva di
assioma definitorio: i goal che la menzionano non risultano né veri né
falsi, ma non vincolati — il che si manifesta come un goal non dimostrato
anche quando il fatto è disponibile alla lettera come ipotesi.

## Cosa viene riflesso {#what-gets-reflected}

La riflessione è automatica — non c'è alcun attributo da scrivere. Ogni
funzione del modulo viene proposta al riflettore e riceve un assioma
definitorio quando è:

- **Priva di contesti** — non dichiara contesti (`using [...]` rende una
  funzione non idonea; il suo risultato potrebbe dipendere da stato
  iniettato).
- **Parametrizzata e dotata di corpo** — le funzioni nullarie sono
  costanti anziché definizioni espandibili, e le dichiarazioni prive di
  corpo non hanno nulla da espandere.
- **Ripiegabile in una singola espressione** — il corpo è una sola
  espressione, oppure un blocco che termina con un'espressione finale i
  cui statement consistono in binding `let`, riassegnamenti semplici `=`
  a variabili introdotte localmente, guardie di ritorno anticipato
  (`if c { return e; }`) e cicli `while` con numero di iterazioni costante
  (srotolati entro i budget di 256 statement del fold e del conteggio
  nodi `VERUM_FOLD_TERM_BUDGET`, che per impostazione predefinita è
  200.000 nodi).
- **Esprimibile** — il corpo ripiegato si traduce nel frammento SMT-LIB
  descritto più sotto.

Quando una funzione dichiarata `pure` (e non `async`, generatore,
`extern` o `throws`) ha un corpo che non può essere ripiegato o tradotto
— per esempio un ciclo con limite dinamico o un operatore non
supportato — la riflessione emette una **dichiarazione opaca**
`(declare-fun f (S…) R)` senza assioma definitorio. Ciò preserva la
congruenza (`f(x) == f(x)`) e mantiene ben formati i goal che nominano
`f` senza rischiare un assioma scorretto. Le funzioni non `pure`, nullarie,
prive di corpo o dotate di contesti vengono rifiutate completamente. Non
viene mai emesso alcun assioma errato: il traduttore rifiuta o resta opaco
anziché approssimare.

```verum
// Riflessa: pura, una sola espressione, parametrizzata.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Riflessa: i binding `let` si ripiegano nell'espressione finale.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Riflessa: le guardie di ritorno anticipato diventano `if … else` annidati,
// che è il modo in cui si scrive un confronto lessicografico.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Riflessa: accesso ai campi su un record testimone.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Riflessa: un aggregato su altre funzioni riflesse.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Cosa esprime il traduttore {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` copre:

| Verum | SMT-LIB |
|---|---|
| letterali interi / booleani / in virgola mobile | `42`, `true`, `3.5` |
| parametri e variabili | simboli nudi |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` sugli interi | andata e ritorno `int2bv` / `bv2nat` con segno a 64 bit |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` su varianti nullarie | catena `ite` da destra a sinistra con guardia `(= k path_K.A)` |
| `match r { K.A(x) => … }` con binding di un payload | con guardia `(Verum!is!K!A r)`, e `x` legato a `(Verum!payload!K!A!0 r)` |
| `let x = e; …` e riassegnamento locale semplice `x = e;` | sostituito in ciò che segue |
| `if c { return t; } rest` | `(ite c t rest)` |
| ciclo `while` con numero di iterazioni costante | srotolato valutando a costante la condizione rispetto ai binding correnti |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (accesso posizionale su tupla o newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indicizzazione) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, incluse le catene | `(Verum!method!P!method p args…)` |
| `e as T` (cast ampliante) | traduce direttamente `e` |

Un costruttore che trasporta un payload non è una costante, quindi il suo
ramo non può verificare l'uguaglianza con una costante. Ottiene un
**discriminante** — un predicato sullo scrutinee — e ciascuna posizione
del payload ottiene una **proiezione**, insieme a tre fatti: vale almeno
un costruttore, non ne valgono mai due insieme e il discriminante di un
costruttore nullario coincide esattamente con l'uguaglianza alla sua
costante. Quest'ultima proprietà è ciò che permette a un `match` che
mescola entrambi i tipi di rami di essere coerente con se stesso.

Le righe relative a record, accessi posizionali, indici e metodi sono ciò
che consente a un predicato su un **record testimone**, un **newtype** o
un **ricevitore di protocollo** di essere riflesso. Si abbassano a
simboli di proiezione non interpretati sul sort del ricevitore: il motore
di verifica non apprende nulla sul *valore* del campo, ma solo che un
dato ricevitore proietta sempre allo stesso valore — che è esattamente ciò
di cui hanno bisogno un corpo composto da una congiunzione di campi e
un'ipotesi sullo stesso ricevitore per incontrarsi.

Tutto ciò che esce da questo frammento — cicli `while` il cui numero di
iterazioni non è costante, assegnamenti composti (`+=`), scritture su
campi o indici, pattern di destrutturazione in `let`, rami `match` con
guardia, un `if` il cui blocco fa più che restituire un singolo valore o
un corpo che supera i budget di ripiegamento — ricade in una
dichiarazione opaca (per le funzioni `pure`) oppure rifiuta la
riflessione invece di tradurre in modo errato. Esegui con
`VERUM_LOG=debug` per vedere quale controllo ha fermato una funzione:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Le righe `let`, riassegnamento locale e guardia sono sostituzioni in un
corpo di cui il motore di verifica poi si fida, quindi il loro ORDINE fa
parte del contratto: una guardia viene ripiegata con i binding scritti
prima di essa e nessuno di quelli successivi, perché un binding che segue
una guardia viene raggiunto solo quando la guardia non è scattata — cioè
esattamente nel ramo else in cui la guardia si trasforma.

## Sort {#sorts}

Una firma riflessa deve nominare gli stessi sort nominati dal lato del
goal, altrimenti i due lati emettono simboli in conflitto e il motore di
verifica li tratta come non correlati. Entrambi i traduttori rispondono
quindi da un'unica autorità:

| Tipo Verum | Sort |
|---|---|
| `Int` e la famiglia degli interi | `Int` |
| famiglia `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | il sort di `T` — tutti e tre i livelli di riferimento portano i fatti del proprio referente |
| tipi raffinati `T{ ... }` | il sort di `T` |
| un record, una variante, un newtype o un'istanza generica (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, non interpretato |
| una costante di variante `K.A` | `Verum!K` — lo stesso sort portato dai suoi parametri |
| il parametro di tipo nudo proprio della funzione `T` in `fn f<T>(x: T)` | `Int` |
| qualsiasi altro tipo strutturale senza nome | `Verum!<Tag>` — tag di forma condiviso con il traduttore del goal |

Un tipo dichiarato dal programma è opaco **sotto il proprio nome**, mai
uno scalare. Questa distinzione è portante: sostituire `Int` a un
record trasforma una proiezione in aritmetica priva di senso, e un motore
di verifica potrebbe quindi «dimostrare» cose scollegate sul suo conto.
Le istanziazioni generiche come `Hash<32>` o `List<Authority>` condividono
il sort opaco del loro costruttore base (`Verum!Hash`, `Verum!List`) in
modo che le proiezioni su campi e metodi si risolvano attraverso le
istanziazioni.

Il parametro di tipo nudo proprio di una funzione (`T` in
`fn ident<T>(x: T) -> T`) costituisce l'altra metà: sta per il tipo del
chiamante anziché per un tipo nominale dichiarato nel modulo, quindi sia
la firma riflessa sia il lato del goal lo mappano su `Int` affinché i due
concordino in ogni sito di chiamata.

I tipi che un modulo IMPORTA (`mount`) contano come dichiarati: le forme
provengono da ogni modulo caricato dal controllo, non soltanto dal file
sottoposto a verifica.

## In cosa si trasforma una funzione riflessa {#what-a-reflected-function-becomes}

Due righe per funzione, più qualsiasi dichiarazione di cui il suo corpo
ha bisogno:

```smt2
; declarations the body depends on
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; the function itself
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Le dichiarazioni di sort vengono emesse prima delle funzioni che le
usano, e dichiarazioni identiche provenienti da più funzioni vengono
emesse una sola volta. Una funzione `pure` opaca emette soltanto la sua
riga `(declare-fun …)` e le eventuali righe `(declare-sort …)`
necessarie, senza alcun assioma `(assert (forall …))`.

## Il gate di chiusura {#the-closure-gate}

Un corpo che nomina un simbolo mai dichiarato dal blocco fa sì che il
motore di verifica rifiuti l'**intero** blocco — ogni riflessione del
modulo, non solo quella problematica. Il registro si chiude pertanto su
se stesso rispetto al proprio grafo di chiamata: una voce il cui corpo fa
riferimento a qualcosa di né dichiarato né riflesso viene scartata,
iterando fino a un punto fisso poiché lo scarto di una voce può esporre i
suoi chiamanti.

Ogni scarto viene segnalato, mai silenzioso:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Leggere questo avviso come «l'aggregato non è riflettibile» è la
conclusione sbagliata — indica invece la *foglia* che ha fallito. Rendi
riflettibile la foglia (oppure marcala `pure` così che riceva una
dichiarazione opaca) e l'aggregato seguirà automaticamente.

## Vedere cosa è successo {#seeing-what-happened}

Quando un goal non si chiude, il dimostratore spiega il proprio operato:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

La traccia indica la tattica, il goal affrontato, come è stato
istanziato un lemma e — quando l'unificazione fallisce — entrambi i lati
del fallimento. Vedi **[Onestà delle prove](/it/docs/verification/proof-honesty)**
per la disciplina più ampia a cui questo appartiene.

## Confini della riflessione {#current-boundary}

La riflessione è **non ricorsiva**: una funzione il cui corpo chiama se
stessa non viene srotolata e non esiste una codifica ricorsiva
verificata con `decreases`. I predicati strutturali su dati ricorsivi
(bilanciamento di un albero, ordinamento di una lista cons) vanno quindi
espressi come metodi di protocollo o campi di record e trattati tramite
le loro proiezioni, anziché essere srotolati.

Anche i cicli con numero di iterazioni non costante, i rami `match` con
guardia, gli assegnamenti composti, le scritture su campi o indici e i
cast interi restrittivi sono al di fuori del frammento srotolato. Dove un
predicato ne ha bisogno, mantieni la funzione non riflessa (oppure opaca
sotto `pure`) ed esprimi i fatti che garantisce come contratti espliciti
`requires` / `ensures` sulla funzione o sul teorema che la usa.

## Correlati {#related}

- **[Verifica graduale](/it/docs/verification/gradual-verification)** —
  le tredici strategie e la collocazione del livello SMT nella scala.
- **[Instradamento SMT](/it/docs/verification/smt-routing)** — come
  l'instradamento della verifica spedisce un'obbligazione, e perché.
- **[Onestà delle prove](/it/docs/verification/proof-honesty)** — ciò che
  un verdetto è autorizzato a dichiarare e come deve indicare la propria
  provenienza.
