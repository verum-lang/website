---
sidebar_position: 12
title: "labels — tag di classificazione a runtime"
description: "Valori di etichetta, confronti espliciti di flusso e API del wrapper Labeled."
locale: "it"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/it/docs/stdlib/security/labels"
---

# `core.security.labels` — tag di classificazione a runtime {#core-security-labels-runtime-classification-tags}

`core.security.labels` associa ai valori dei tag di classificazione e fornisce
funzioni per confrontare e combinare tali tag. Un'etichetta è un valore a
runtime: `Labeled<Text>` con `Secret` e `Labeled<Text>` con `Public` hanno lo
stesso tipo. Il wrapper non impedisce automaticamente che le informazioni
raggiungano un log, una risposta o un altro output.

## Etichette e ordinamento {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` restituisce un `Bool` secondo questo ordinamento canonico:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

La funzione confronta i tag; il chiamante decide come usare la risposta.
Ad esempio, il confronto da `Secret` a `Public` restituisce `false`,
mentre il confronto inverso restituisce `true`.

Un'etichetta personalizzata fluisce soltanto verso un'etichetta personalizzata
con lo stesso nome. Non fluisce verso o da alcuna etichetta canonica, incluse
`Public` e `TopSecret`. Il modulo non ha un'API per dichiarare relazioni di
ordinamento aggiuntive. Se la tua applicazione necessita di un ordinamento diverso,
deve implementare e applicare tale politica separatamente.

## Il wrapper `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` memorizza un `label: Label` e un `value: T`. Entrambi i campi sono
privati nella sua dichiarazione. L'API pubblica fornisce il costruttore
`labeled` e `combine`; non fornisce accessor ai campi, metodi di estrazione
o una funzione `map`. Il codice esterno dovrebbe utilizzare le operazioni esportate
anziché costruire il record o leggerne direttamente i campi.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` allega il tag fornito senza validare come il valore sia stato
ottenuto. `combine` invoca `op` con i due valori grezzi, quindi restituisce il
risultato con i tag combinati tramite `join`. La callback restituisce `T`, quindi
`combine` non è una conversione generale da `Labeled<T>` a `Labeled<U>`.

La callback è una funzione ordinaria. La propagazione delle etichette non
limita i suoi effetti collaterali né le impedisce di esporre i propri argomenti.
Esamina il comportamento della callback e le operazioni di output ovunque la
riservatezza sia rilevante; i campi privati da soli non garantiscono il controllo
del flusso informativo.

## Confronto e combinazione dei tag {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Input | Risultato di `join` |
|---|---|
| Due etichette canoniche | L'etichetta superiore nell'ordinamento canonico |
| Etichette personalizzate con lo stesso nome | Tale etichetta personalizzata |
| Etichette personalizzate diverse, oppure un'etichetta personalizzata e una canonica | `TopSecret` |

Per le etichette canoniche, `join` calcola il minimo maggiorante. Il ripiego su
`TopSecret` per etichette personalizzate incomparabili è solo un valore di
ritorno: `flows_to` rifiuta comunque un flusso da un'etichetta personalizzata a
`TopSecret`. Non considerare questo ripiego come prova che entrambi gli input possano
fluire verso il risultato secondo una politica personalizzata.

## Uso delle etichette in un'applicazione {#using-labels-in-an-application}

Usa `Label` e `flows_to` per decisioni di classificazione esplicite nei punti in
cui la tua applicazione dispone dei tag pertinenti. Verifica il risultato prima
dell'operazione di cui vuoi applicare la politica. Poiché il wrapper non ha
un'API pubblica di ispezione, non fornisce un adattatore generale controllato per
logging o serializzazione attraverso la propria interfaccia pubblica.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Mantieni i segreti fuori dai log e dalle risposte pubbliche tramite il codice
applicativo che produce tali output. Creare un `Labeled<T>` non fa sì che il
logger tracci il suo tag, e un normale `Text` non diventa un tipo staticamente
ristretto solo perché è passato attraverso questo wrapper.

Il modulo non fornisce alcuna operazione `declassify(Labeled<T>)`, alcun audit
automatico del declassamento delle etichette né alcun comando `verum analyze --label-lattice`.
Le annotazioni di classificazione del compilatore sono un meccanismo separato;
un campo `Label` a runtime non le configura. Consulta
[limitazioni delle capability](/it/docs/stdlib/security/capabilities) prima di
fare affidamento sulle annotazioni per autorizzare un'operazione.

## Sorgente e guide correlate {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — dichiarazioni e implementazioni delle funzioni sopra indicate.
- [Guida alla sicurezza](/it/docs/guides/security) — pratiche di sicurezza per le
  applicazioni.
- [Regioni](/it/docs/stdlib/security/regions) — API e limitazioni delle regioni di memoria.
