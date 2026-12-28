---
sidebar_position: 7
title: Generici
description: "Parametri di tipo, vincoli, HKT, esistenziali, annotazioni di kind, polimorfismo di contesto, polimorfismo di universo."
locale: "it"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/it/docs/language/generics"
---

# Generici {#generics}

I generici in Verum parametrizzano gli elementi per **tipi**, **valori a tempo di compilazione**, **kind**, **contesti** e (raramente) **livelli di universo**. Questa pagina esamina ogni forma.

## Avvio rapido {#quick-start}

Parametrizza un record (`BoxPair<A, B>`) e una funzione vincolata
(`max_of<T: Ord>`) risolti tramite monomorfizzazione a costo zero:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Forme dei parametri in sintesi {#parameter-kinds-at-a-glance}

| Tipo di parametro | Sintassi | Risoluzione | Costo a runtime |
|---|---|---|---|
| **Tipo** | `<T: Ord>` | Monomorfizzato a tempo di compilazione | 0 ns |
| **Valore meta / costante** | `<N: meta USize>` | Costante a tempo di compilazione | 0 ns |
| **Higher-kinded (HKT)** | `<F<_>: Functor>` | Costruttore di tipo a tempo di compilazione | 0 ns |
| **Polimorfismo di contesto** | `<using C>` | Insieme DI ereditato / propagato | 0–30 ns |
| **Funzione polimorfica rank-2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Quantificato all'interno del tipo funzione | Dispatch al sito di chiamata |
| **Livello di universo** | `<universe u>` | Stratificazione a tempo di compilazione (dimostrazioni) | 0 ns (cancellato) |

## Parametri di tipo {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Per convenzione:

- `T`, `U`, `V` — tipi di elemento di uso generale.
- `K`, `V` — chiave / valore di una mappa.
- `A`, `B`, `C` — composizione curryficata (funtori, trasduttori).
- `E` — tipo di errore.
- `F<_>`, `G<_>` — costruttori di tipo (HKT).
- `I` — iteratore; `S` — flusso (stream).

Il compilatore non impone queste convenzioni; la libreria standard le segue.

## Argomenti di tipo espliciti {#explicit-type-arguments}

Inserisci gli argomenti di tipo espliciti subito dopo il nome della funzione. Una chiamata può anche inferirli dal ricevitore, dagli argomenti di valore o dal tipo di risultato atteso.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Nella prima chiamata, `<Int>` fissa il tipo dell'operando. Nella seconda, il suffisso `_i16` determina `Int16` attraverso la negazione. I due valori occupano rispettivamente otto e due byte, quindi `widths()` restituisce `10`. Fornisci un argomento di tipo esplicito quando i vincoli disponibili lasciano un parametro indeterminato.

## Vincoli {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semantica:

- `T: Bound1 + Bound2` — intersezione (devono valere entrambi).
- `T: !Bound` — vincolo **negativo**. Il tipo **non** deve implementare `Bound`.
- `T: Protocol<A, B>` — vincolo parametrizzato.
- `T: Protocol<Item = U>` — vincolo con legame su un tipo associato.
- `F: fn(Float) -> Float` richiede un oggetto chiamabile che accetti un `Float` e restituisca un `Float`. Una routine di differenziazione numerica può usare questo vincolo per chiamare il proprio argomento in due punti vicini. Il compilatore controlla il numero di argomenti, i tipi dei parametri e il tipo del risultato nel sito di chiamata. Sia una funzione con nome sia una closure che cattura un valore locale possono soddisfare la stessa firma. Il chiamante invoca l'una o l'altra come `f(x)`.

Un vincolo chiamabile è direzionale: una funzione sincrona può soddisfare una concessione di chiamata asincrona, mentre una funzione asincrona non può soddisfare un requisito esclusivamente sincrono. I parametri chiamabili annidati vengono verificati in modo controvariante e i risultati chiamabili in modo covariante; gli altri componenti mantengono identità esatta del tipo e requisiti di contesto. Al contrario, `where F = fn(A) -> B` è un'equazione esatta tra tipi, non una concessione chiamabile. Sia il checker sui sorgenti sia le dichiarazioni conservate negli archivi preservano questa distinzione.

Un protocollo può imporre un vincolo chiamabile su uno dei propri parametri di tipo. Ad esempio, `Family<A, R: fn(A, A) -> Bool>` accetta `fn(Int, Int) -> Bool` per `R` quando `A` è `Int`. Le implementazioni e i tipi di protocollo dinamici verificano lo stesso vincolo chiamabile. Un secondo parametro di tipo `Bool`, un risultato `Int` oppure un chiamabile asincrono non soddisfano questo esempio. Un'implementazione generica può fornire il proprio vincolo chiamabile corrispondente.

### Vincoli su tipi associati {#associated-type-bounds}

Vincola il tipo associato di un protocollo:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implementazioni condizionali {#conditional-implementations}

Le implementazioni possono essere a loro volta generiche su vincoli:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implementa `Display` **solo quando** lo fa `T`.

### Dispatch per singola istanziazione {#per-instantiation-dispatch}

Quando un blocco `implement` inerente fissa uno o più parametri di tipo a un tipo concreto, i metodi definiti lì dentro sono raggiungibili **solo** sulle istanziazioni corrispondenti. È così che `core.sys.mmio` modella i tipi contrassegnati dall'accesso come `MmioRegister<T, MODE>` (e `VerifiedRegister<T, MODE>`):

```verum
// `read` esiste solo quando MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` esiste solo quando MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly ha `read`
    status.write(0x0001);        // ✗ E400 al type check — ReadOnly non ha `write`
}
```

La corrispondenza utilizza il tipo ricevitore completo dell'implementazione selezionata:

- I parametri dell'implementazione vengono inferiti dal ricevitore e devono soddisfare i vincoli dichiarati. Occorrenze ripetute di uno stesso parametro devono concordare.
- Gli argomenti concreti e annidati mantengono la propria identità di dichiarazione, i permessi di riferimento e i vincoli chiamabili. Gli alias si risolvono nei rispettivi obiettivi dichiarati.
- Gli argomenti di valore mantengono il proprio sort scalare e dominio dichiarato. I predicati di raffinamento devono descrivere gli stessi valori ammessi in entrambe le direzioni.
- Le ordinarie variabili di inferenza nel sito di chiamata possono essere inferite. Un parametro quantificato universalmente del chiamante mantiene la propria identità e non può essere specializzato da un'implementazione candidata.

I parametri del metodo vengono inferiti da quella chiamata al metodo indipendentemente dai parametri del ricevitore dell'implementazione.

## Clausole where {#where-clauses}

Quando i vincoli diventano complessi, spostali in `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // vincolo su tipo associato
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Quattro forme di clausola si impilano su una funzione — due sotto `where` (vincoli / meta) e due clausole contrattuali (parole chiave nude, più `where ensures` per le postcondizioni):

- `where T: Bound` — vincoli generici (dopo la parola chiave `where`).
- `where meta <expr>` — predicati a tempo di compilazione sui generici.
- `requires <expr>` — clausola di precondizione. Nuda, sulla propria riga di firma; più predicati possono essere separati da virgole (`requires a, b`) oppure scritti ripetendo la parola chiave `requires`.
- `ensures <expr>` — clausola di postcondizione. Nuda (`ensures p, q` oppure clausole `ensures` ripetute), oppure scritta con `where ensures <expr>` (elementi `ensures` separati da virgole).

`where requires` **non** viene analizzato — scrivi sempre le precondizioni con la parola chiave nuda `requires`.

Vedi [language/functions](/it/docs/language/functions#contracts) e [verifica → contratti](/it/docs/verification/contracts) per la grammatica completa.

## Parametri meta {#meta-parameters}

Un **parametro meta** è un valore a tempo di compilazione che partecipa all'identità del tipo. Scrivi `N: meta Int` per dichiarare un parametro di valore con portatore `Int`. Parametri di tipo e parametri di valore occupano ciascuno le proprie posizioni dichiarate; un valore non può sostituire un argomento di tipo, né un tipo può sostituire un argomento di valore.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Ogni chiamata istanzia il proprio parametro della funzione. In `inferred_call`, `Cell<7>` determina `N`; in `forward`, il risultato mantiene la `M` del chiamante. `Cell<1>` e `Cell<2>` sono tipi diversi. Due parametri dichiarati indipendentemente non diventano uguali semplicemente perché entrambi hanno portatore `Int` o condividono lo stesso nome.

Un array fisso può portare un parametro di valore nella propria lunghezza. Dato un parametro `bytes: &mut [Byte; N]`, un chiamante con un array di 12 byte può fornire `<12>` esplicitamente oppure lasciare che sia l'argomento a determinare `N`. Fornire `<16>` per quell'array produce una mancata corrispondenza di lunghezza.

### Domini di valori {#value-domains}

Un raffinamento limita quali valori possono essere forniti:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identità e dominio sono obblighi distinti:

- Una costante deve soddisfare il raffinamento dichiarato. `Extent<-1>` viene rifiutato.
- Il dominio dichiarato di un argomento simbolico deve implicare il dominio richiesto. Qui `M > 0` e `M >= 7` stabiliscono entrambi `M >= 0`. Un `M: meta Int` non vincolato non può essere usato come argomento di `Extent<M>`.
- Gli argomenti di funzione espliciti e inferiti devono soddisfare lo stesso dominio. L'inferenza non dispensa da un raffinamento. Gli alias preservano questi obblighi.

Un dominio meta inline può nominare esplicitamente il proprio parametro. In `N: meta USize {N > 0}`, `N`, `it` e `self` si riferiscono allo stesso valore. Il binding resta associato alla propria dichiarazione attraverso importazioni, chiamate di funzione e ambiti di implementazione; il chiamante può usare un nome di parametro diverso. Un raffinamento ereditato da un alias di tipo conserva il binding dell'alias stesso. Un binder di raffinamento esplicito lega solo il proprio nome dichiarato.

La verifica simbolica dei domini supporta combinazioni booleane di confronti tra parametri interi primitivi e letterali interi rappresentati esattamente entro l'intervallo del rispettivo portatore. Predicati sconosciuti ed espressioni non supportate vengono rifiutati; un testo di predicato identico non costituisce di per sé una dimostrazione.

### Generici const {#const-generics}

La grafia legacy `const N: Int` dichiara anch'essa un parametro di valore. Preferisci `N: meta Int` nel codice nuovo; `const` è mantenuto per le dichiarazioni esistenti.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Espressioni const in posizioni generiche {#const-expressions-in-generic-positions}

L'aritmetica chiusa come `2 + 3` viene valutata prima di verificare un argomento di valore. Passare un parametro esistente preserva l'identità di quel parametro. L'aritmetica simbolica generale sugli indici non è rappresentata: `Extent<N + 1>` ed `Extent<N - 1>` vengono rifiutati, anche quando il loro risultato soddisferebbe il dominio richiesto. Non possono essere trattati silenziosamente come `Extent<N>`.

Le famiglie di tipi associati supportano inoltre i parametri di valore (`meta Int`, `meta Bool`, domini di valori raffinati e telescopi misti di tipo/valore) con identità del portatore e verifica del dominio di proprietà della dichiarazione; vedi
**[Protocolli → Tipi associati generici](/it/docs/language/protocols#generic-associated-types-gats)**.

### Confini di runtime e libreria {#runtime-and-library-boundaries}

VBC (bytecode Verum) preserva i parametri di valore di proprietà della dichiarazione attraverso firme di funzione, chiamate e serializzazione del bytecode. Argomenti espliciti, inferenza da argomenti nominali e inoltro da un'altra funzione generica utilizzano gli stessi slot di testimonianza. I parametri locali di un metodo restano separati dai parametri del ricevitore, anche quando hanno lo stesso nome.

VBC memorizza un argomento di valore integrale in uno slot con segno a 64 bit. La dichiarazione fornisce il tipo intero. Una dimensione `USize` inferita mantiene quindi il proprio intervallo senza segno quando un metodo la inoltra. Un valore deve rientrare sia nel proprio tipo dichiarato sia nello slot. Ad esempio, `UInt8` può rappresentare 255, mentre valori `UInt64` superiori a 9.223.372.036.854.775.807 superano la capacità dello slot.

Il checker sui sorgenti rifiuta attualmente un argomento esplicito come `7_u8` in una chiamata libera con `N: meta UInt8`. L'inferenza da un ricevitore nominale funziona per dimensioni di matrice `USize` positive.

I metadati di libreria devono conservare i parametri di valore e i domini della dichiarazione. I tipi cancellati a runtime non possono stabilire tali garanzie. Ricompila le librerie i cui metadati sono privi delle dichiarazioni sorgente anziché fare affidamento su nomi di parametri inferiti o su un tipo sostitutivo non vincolato.

## Tipi di ordine superiore (HKT) {#higher-kinded-types-hkt}

I costruttori di tipo — tipi che ricevono tipi — sono entità di prima classe:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` è un costruttore di tipo di kind `Type -> Type`. `F<A>` lo applica.

### Annotazioni esplicite di kind {#explicit-kind-annotations}

Due sintassi equivalenti:

```verum
// Forma con segnaposto:
type Functor<F<_>> is protocol { ... };

// Forma con annotazione di kind:
type Functor<F: Type -> Type> is protocol { ... };
```

Kind superiori:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Tipi esistenziali {#existential-types}

Nascondi il tipo concreto dietro vincoli di protocollo:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Il chiamante vede "*un qualche* iteratore di `Int`" — può iterare, ma non conosce il tipo concreto. Tre concetti correlati ma distinti:

- `some I: P` (posizione di ritorno) — il tipo esistenziale vero e proprio: questa funzione nasconde un unico tipo concreto dietro il vincolo `P`, scelto dalla funzione, opaco per il chiamante.
- Un normale vincolo generico, `<T: P>` (posizione di parametro) — il chiamante sceglie il tipo concreto; la funzione viene monomorfizzata per ciascun tipo, come in [Dispatch statico vs dinamico](/it/docs/language/protocols#static-vs-dynamic-dispatch). I parametri espliciti `<T: P>` rappresentano lo stile idiomatico, mentre la grammatica accetta anche tipi di protocollo statici scritti `implement P` (o l'alias contestuale `impl P`).
- `dyn T` — polimorfismo a runtime tramite vtable; meno efficiente, ma consente collezioni eterogenee.

Alias di tipo esistenziali:

```verum
type Plugin is some P: PluginInterface;
```

Vedi [language/types](/it/docs/language/types#existential-opaque-types).

## Funzioni a livello di tipo {#type-level-functions}

Calcola tipi a partire da tipi a tempo di compilazione:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Il lato destro è un'espressione di tipo che usa i parametri; non c'è alcun corpo di funzione da eseguire — il compilatore sostituisce all'istanziazione.

## Parametri di contesto {#context-parameters}

Una funzione può astrarre su *quale* contesto utilizza:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// I chiamanti specializzano:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Il polimorfismo di contesto permette di scrivere combinatori di ordine superiore che **propagano** i contesti dalla callback al chiamante:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // anche il chiamante deve fornire C
{
    items.iter().map(f).collect()
}
```

## Polimorfismo di rango 2 {#rank-2-polymorphism}

Un campo con tipo `fn<R>(...)` contiene una funzione che funziona per ogni `R`. Ogni chiamata fornisce il proprio tipo di accumulatore. Il campo può mantenere gli stessi valori catturati attraverso tali chiamate.

Una funzione sincrona di rango 2 può essere passata per valore a un parametro che accetta una `async fn<R>` con gli stessi tipi di argomento, risultato e requisiti di contesto. Un parametro dichiarato con `fn<R>` richiede una funzione sincrona.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Entrambe le chiamate consumano elementi interi. Il primo riduttore li somma a un accumulatore intero. Il secondo aggiorna un booleano quando un elemento è uguale a sette. Assegnare a `step` una funzione specializzata sugli accumulatori interi fallisce perché il campo accetta anche altri tipi di accumulatore.

Il nome `R` è visibile nello scope all'interno del tipo di funzione del campo. Quando si costruisce il campo, il parametro della closure `sink` ricava il proprio tipo da quella dichiarazione.

Nelle firme dei teoremi dipendenti verificate sotto `verum-source-pi-id/1`, un tipo di funzione di rango 2 può anche quantificare puramente su parametri meta con una lista vuota di parametri di valore — come `fn<i: meta X>() -> E(w(r(i)), w(i))` — senza richiedere alcun parametro fittizio a runtime. L'applicazione esplicita di termini (`law(j)`) istanzia il parametro meta legato ed elabora nello stesso prodotto dipendente di `forall i: X. ...` sotto il replay nativo delle prove; vedi [Profilo di verifica per sistemi di conoscenza](/it/docs/verification/knowledge-systems#exact-verum-source-profile).

## Parametri di lifetime / regione {#lifetime-region-parameters}

La grammatica accetta una lifetime ovunque possa comparire un parametro di tipo, quindi questo viene analizzato:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Non vincola nulla.** Le annotazioni di lifetime vengono analizzate e scartate: `&'static Text` e `&Text` vengono verificate in modo identico, e una firma le cui annotazioni sono in disaccordo tra loro viene accettata esattamente come una in cui concordano. La sicurezza dei riferimenti in Verum deriva da CBGR e dall'analisi di escape, che leggono il codice — non dalle annotazioni.

Scrivile solo come documentazione, se proprio vuoi, e mai come una garanzia a cui il compilatore ti vincolerà. L'*inferenza* delle regioni è il punto in cui risiede la garanzia; vedi [Riferimenti](/it/docs/language/references).

## Polimorfismo di universo {#universe-polymorphism}

Gli universi distinguono i tipi dagli universi che li contengono. I parametri di livello espliciti richiedono l'impostazione del sistema di tipi del progetto:

```toml
[types]
universe_polymorphism = true
```

Una funzione libera può preservare l'universo di un valore a livello di tipo:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La grafia alternativa dichiara lo stesso tipo di parametro di livello:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Ogni chiamata istanzia `u` in modo indipendente; la verifica del corpo della funzione lo mantiene rigido. Un parametro di livello non è né un normale parametro di tipo né un valore a runtime. Vincoli di formazione di universo come `A: Type(u)` e firme di rango superiore che portano universi non sono accettati. Per il polimorfismo ordinario sui valori, usa `fn identity<A>(value: A) -> A { value }`.

Vedi [universi](/it/docs/language/universes) per la gerarchia, le firme importate, l'inferenza dei livelli verificata e i suoi limiti.

## Valori predefiniti sui parametri generici {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Il valore predefinito viene usato quando il chiamante omette l'argomento di tipo (nota che
`core.collections.Map<K, V>` stesso accetta due parametri di tipo e usa
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H è DefaultHasher per impostazione predefinita

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H esplicitamente CustomHasher
```

Un valore predefinito successivo può usare argomenti di tipo precedenti. Ad esempio, con `Packet<A, B = Boxed<A>, C = B>`, scrivere `Packet<Int>` assegna sia a `B` sia a `C` il tipo `Boxed<Int>`. Scrivere `Packet<Int, Bool>` assegna a `C` il tipo `Bool`.

Un valore predefinito come `V = S.Item` seleziona `Item` tramite il vincolo di protocollo dichiarato su `S`. Ciò vale anche quando il tipo concreto implementa un altro protocollo con un tipo associato chiamato `Item`.

## Coerenza e regole per gli orfani {#coherence-and-orphan-rules}

`implement P for T` è coerente solo se *o*:

- `T` è definito nel `cog` corrente, *oppure*
- `P` è definito nel `cog` corrente.

Questa è la **regola per gli orfani**: impedisce a due `cog` di implementare lo stesso protocollo per lo stesso tipo esterno in modi incompatibili.

Le violazioni vengono attualmente segnalate come avviso `[coherence]` anziché rifiutate — il codice compila ed esegue. Vedi [Protocolli → Coerenza](/it/docs/language/protocols#coherence-orphan-rule) per la diagnostica e cosa scrivere al suo posto.

Una gerarchia di specializzazione consente ai blocchi `implement` *più specifici* di prevalere su quelli *meno specifici*:

```verum
implement<T: Display> MyProto for T { ... }          // blocco implement generico
@specialize
implement MyProto for Text { ... }                    // vince quando T = Text
```

Vedi [language/protocols](/it/docs/language/protocols#specialisation).

## Insidie dell'unificazione generica {#generic-unification-gotchas}

### `T: U` invece di `T = U` {#t-u-instead-of-t-u}

`T: U` è un vincolo (*T implementa U*). `T = U` è un vincolo di uguaglianza (*T è lo stesso tipo di U*). Sembrano simili ma fanno cose diverse:

```verum
where T: Into<U>     // T può essere convertito in U
where T = U          // T è letteralmente U (restrittivo)
```

### Varianza {#variance}

Verum non espone annotazioni di varianza sui parametri di tipo. La sottotipizzazione tra `Container<T>` e `Container<U>` richiede `T = U`, fatta eccezione per pochi tipi della libreria standard (`&T` covariante in `T`, `fn(T) -> U` controvariante in `T` + covariante in `U`). Questo mantiene semplice il sistema di tipi, al costo di alcune conversioni che altrimenti otterresti gratuitamente.

### Profondità dell'inferenza di tipo {#type-inference-depth}

I generici profondamente annidati possono arrestare l'inferenza. Annota i tipi intermedi quando il risolutore segnala un problema:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Vedi anche {#see-also}

- **[Tipi](/it/docs/language/types)** — la grammatica dei tipi.
- **[Protocolli](/it/docs/language/protocols)** — tipi associati, GAT.
- **[Tipi dipendenti](/it/docs/language/dependent-types)** — Σ / Π / path.
- **[Tipi di capability](/it/docs/language/capability-types)** — `T with [...]`.
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — raffinamenti sui parametri.
