---
sidebar_position: 3
title: "Buone pratiche"
description: "Pattern su cui convergono la stdlib e il codice Verum in produzione."
locale: "it"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/it/docs/guides/best-practices"
---

# Buone pratiche {#best-practices}

Idiomi e principi organizzativi su cui convergono gli utenti esperti.
Brevi, netti e motivati.

## Modella il dominio, poi i dati {#model-your-domain-then-your-data}

Verum mette a disposizione tipi di raffinamento, tipi somma, record e
newtype. Usali in quest'ordine quando dai forma a un nuovo dominio.

1. **Tipi di raffinamento** catturano gli invarianti: `Port is Int { 1..=65535 }`,
   `NonEmpty<T> is List<T> { self.len() > 0 }`.
2. **Tipi somma** catturano le alternative che devono essere gestite in modo
   esaustivo: `type Outcome is Success(Data) | Failure(Reason)`.
3. **Record** raggruppano campi con nome: `type User is { id, name, email }`.
4. **Newtype** distinguono primitive strutturalmente identiche:
   `type UserId is (Int) { self > 0 }`.

Non ricorrere a un semplice `Int` / `Text` quando un newtype è più appropriato.

## Rendi irrappresentabili gli stati non validi {#make-invalid-states-unrepresentable}

Il compilatore può prevenire solo gli errori codificati nei tipi. Sostituisci
i controlli difensivi a runtime con una codifica a livello di tipo:

```verum
// Debole — ogni chiamante deve ricordarsi di controllare
fn process(user: User, is_authenticated: Bool) { ... }

// Forte — il tipo attesta che il controllo è già avvenuto
fn process(user: AuthenticatedUser) { ... }
```

## Mantieni piccoli i raffinamenti {#keep-refinements-small}

Un predicato decidibile breve costa al risolutore SMT pochi millisecondi; uno
complesso con quantificatori, manipolazione di stringhe e riferimenti incrociati
tra parametri può richiedere secondi. Se un raffinamento cresce, estrai un
predicato helper puro con nome: permette di riutilizzare frammenti di prova e
velocizza il risolutore.

## Inizia con `@verify(static)`, passa a livelli superiori dove conviene {#start-with-verify-static-upgrade-where-it-pays}

Ogni funzione ottiene gratuitamente la verifica statica. Passa a
`@verify(formal)` sulle funzioni in cui i contratti ragionano effettivamente
sui valori. Usa `@verify(thorough)` per il codice critico per la sicurezza:
crittografia, invarianti di protocollo, kernel.

## Preferisci la concorrenza strutturata {#prefer-structured-concurrency}

Qualsiasi `spawn` che debba terminare prima del ritorno del chiamante appartiene
a un blocco `nursery`. I task fire-and-forget (pubblicazione di metriche, cicli
a lunga durata) appartengono a un `Supervisor`. Lo `spawn` nudo è riservato a
lavori brevissimi di tipo "esegui ora, non ci interessa l'esito".

## Rendi i contesti parte della firma di tipo {#make-contexts-part-of-the-type-signature}

Se la tua funzione usa `Database`, dichiaralo: `using [Database]`. Non
nasconderlo dietro una "configurazione globale". Il compilatore propaga la
dichiarazione attraverso `spawn` e `.await`; i test possono fare `provide` di
un mock senza alcun framework di mocking.

Raggruppa gli insiemi ricorrenti con `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Preferisci `&T` a `&checked T` e `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Usa `&T` come predefinito.** L'analisi di escape promuove la maggior parte
  di questi riferimenti.
- **Richiedi esplicitamente `&checked T`** quando anche 1,2–1,7 ns contano e
  vuoi che il compilatore dimostri che il controllo può essere omesso.
- **Ricorri a `&unsafe T` solo** quando hai bisogno di FFI o primitive di basso
  livello; accompagnalo sempre con un commento `// SAFETY: ...`.

## Restituisci `Result<T, E>`, propaga con `?` {#return-result-propagate-with}

Non andare in panic sugli errori recuperabili. Una libreria che va in panic
su input non valido è più difficile da comporre rispetto a una che restituisce
`Result`.

## Usa tipi somma tipizzati per gli errori ai confini di libreria {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

I chiamanti possono usare `match` con precisione; le modifiche a valle non
rompono la gestione nei punti di chiamata.

## Preferisci `Maybe` ai valori sentinella {#embrace-maybe-over-sentinel-values}

`Maybe.None` è più chiaro di `-1`, `""` o `List.new()` usati come segnaposto.
Il compilatore impone la gestione del caso assente; i valori sentinella si
degradano nel tempo.

## Mantieni le funzioni brevi; estrai senza esitazioni {#keep-functions-short-extract-ruthlessly}

Le firme di tipo esplicite di Verum rendono scomode le funzioni lunghe. È una
scelta progettuale intenzionale: ti spinge verso unità piccole e componibili.
Punta a funzioni con contratti evidenti e lascia che sia il sistema di tipi a
documentarle.

## Preferisci gli iteratori ai cicli basati su indice {#prefer-iterators-to-index-based-loops}

```verum
// Da evitare
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Consigliato
for x in xs.iter() {
    process(x);
}
```

Gli iteratori si compongono, garantiscono la sicurezza sui limiti e abilitano
varianti parallele o lazy senza refactoring.

## Scrivi `@test` vicino al codice sotto test {#write-test-near-the-code-under-test}

I test unitari con `@test` risiedono nello stesso file del codice testato
(oppure in un file `_test.vr` affiancato). I test di integrazione vanno in
`tests/`. Non accumulare codice riservato ai test nel sorgente principale senza
un filtro `@cfg(test)`.

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## Test basati su proprietà per tutto ciò che è algebrico {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

La VCS di Verum include un framework integrato per i test basati su proprietà.
Usalo per invarianti di strutture dati, round-trip di parser e tutto ciò la cui
specifica sia un'identità matematica.

## I benchmark appartengono accanto al codice che misurano {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
}
```

Eseguili con `verum bench`. Mantieni i benchmark significativi: non confrontare
codice dominato dai costruttori a meno che non sia proprio quello ciò che stai
misurando.

## La documentazione è un deliverable di prima classe {#documentation-is-a-first-class-deliverable}

Usa `///` su ogni elemento `public`. Includi un breve esempio quando la firma
non è autoesplicativa. Il generatore (`verum doc`) estrae questi commenti in
un sito navigabile.

## Organizzazione di un cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # riesportazioni dell'API pubblica
│   ├── types.vr           # tipi fondamentali
│   ├── parser.vr          # un concetto per file
│   ├── serde.vr
│   └── internal/          # helper non pubblici
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Superficie di denominazione — in ordine {#naming-surface-in-order}

1. **Sostantivi** — `User`, `Request`, `Connection`.
2. **Aggettivi** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verbi** — `process`, `validate`, `connect`.
4. **Avverbi** (rari) — `eagerly_collect`, `lazily_map`. Solo quando esistono
   sia una variante economica sia una costosa e vale la pena mantenerle
   entrambe.

## Non parametrizzare eccessivamente {#don-t-over-parameterise}

Una funzione che accetta `Collection<Display + Hash + Ord>` probabilmente sta
facendo troppo. Preferisci tipi concreti finché il polimorfismo non si ripaga da
solo. Introduci i generici quando hai almeno due chiamanti concreti.

## Ottimizza dopo il profiling {#optimise-after-profiling}

`verum profile` e `verum bench` sono le tue fonti di verità. Non ottimizzare a
mano prima di misurare: l'analisi di escape CBGR è sorprendentemente efficace,
e LLVM lo è ancora di più. La combinazione supera spesso il codice scritto a
mano "per essere veloce".

## Vedi anche {#see-also}

- **[Guida di stile](/it/docs/guides/style-guide)** — le regole di dettaglio.
- **[Pattern di raffinamento](/it/docs/cookbook/refinements)**.
- **[Nursery](/it/docs/cookbook/nursery)**.
