---
sidebar_position: 12
title: "labels — tag di classificazione a runtime"
description: "Valori di etichetta, confronti espliciti di flusso e API del wrapper Labeled."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/labels passa sotto l'interprete coprendo varianti Label, costruzione di Labeled, ordinamento flows_to e join; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/it/docs/stdlib/security/labels"
---

# `core.security.labels` — tag di classificazione a runtime {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Tag di classificazione del flusso informativo a runtime**

`core.security.labels` abbina i valori a tag di classificazione e fornisce
funzioni per confrontare e combinare tali tag. Un'etichetta è un valore a
runtime: `Labeled<Text>` con `Secret` e `Labeled<Text>` con `Public` hanno lo
stesso tipo. Il wrapper non impedisce automaticamente alle informazioni di
raggiungere un log, una risposta o un altro output.

## Avvio rapido {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Riepilogo dell'API {#api-summary}

| Simbolo | Firma | Ruolo |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Associa un tag di classificazione a runtime (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Verifica l'ordinamento canonico (`Public <= Internal <= Secret <= TopSecret`) o `Custom { name }` identici |
| `join` | `fn(a: Label, b: Label) -> Label` | Estremo superiore minimo sulle etichette canoniche (etichette personalizzate incomparabili ricadono su `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Applica `op` ai payload ed etichetta il risultato con `join(a.label, b.label)` |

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
    | Custom { public name: Text };
```

`Label` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.
`flows_to(lo, hi)` restituisce un `Bool` secondo questo ordinamento canonico:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

La funzione confronta i tag; il chiamante decide come usare la risposta.
Ad esempio, il confronto da `Secret` a `Public` restituisce `false`, mentre
il confronto inverso restituisce `true`.

Un'etichetta personalizzata fluisce solo verso un'etichetta personalizzata con lo
stesso nome. Non fluisce verso né da alcuna etichetta canonica, incluse
`Public` e `TopSecret`. Il modulo non dispone di alcuna API per dichiarare
relazioni d'ordine aggiuntive. Se la tua applicazione necessita di un
ordinamento diverso, deve implementare e applicare tale policy separatamente.

## Il wrapper `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` espone due campi pubblici: `public label: Label` e
`public value: T` (e `Label.Custom` espone `public name: Text`).
Usa la factory `labeled` per costruire valori etichettati e `combine` per
propagare le etichette tra operazioni binarie; il codice esterno può ispezionare
direttamente `x.label` e `x.value` quando opportuno:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` associa il tag fornito senza verificare come il valore sia stato
ottenuto. `combine` chiama `op` con i due valori grezzi, quindi restituisce il
risultato con i tag combinati tramite `join`. La callback restituisce `T`,
quindi `combine` non è una conversione generale da `Labeled<T>` a `Labeled<U>`.

La callback è una funzione ordinaria. La propagazione delle etichette non
limita i suoi effetti collaterali né le impedisce di esporre i suoi argomenti.
Esamina il comportamento della callback e le operazioni di output ovunque conti
la riservatezza; le etichette a runtime trasportano metadati espliciti di
classificazione anziché imporre un confinamento del flusso informativo a tempo
di compilazione.

## Confronto e combinazione dei tag {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Ingressi | Risultato di `join` |
|---|---|
| Due etichette canoniche | L'etichetta più alta nell'ordinamento canonico |
| Etichette personalizzate con lo stesso nome | Quell'etichetta personalizzata |
| Etichette personalizzate diverse, oppure una personalizzata e una canonica | `TopSecret` |

Per le etichette canoniche, `join` calcola l'estremo superiore minimo. Il
ripiego su `TopSecret` per etichette personalizzate incomparabili è solo un
valore di ritorno: `flows_to` rifiuta comunque un flusso da un'etichetta
personalizzata verso `TopSecret`. Non trattare questo ripiego come prova che
entrambi gli ingressi possano fluire nel risultato sotto una policy personalizzata.

## Uso delle etichette in un'applicazione {#using-labels-in-an-application}

Usa `Label` e `flows_to` per decisioni di classificazione esplicite laddove la
tua applicazione dispone dei tag pertinenti. Verifica il risultato prima
dell'operazione di cui vuoi applicare la policy; il modulo non include
adattatori integrati per logging o serializzazione controllati, pertanto
l'applicazione della policy resta esplicita nel punto di chiamata.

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

Mantieni i segreti fuori dai log e dalle risposte pubbliche attraverso il codice
applicativo che produce tali output. Creare un `Labeled<T>` non fa sì che il
logger ne tracci il tag, e un `Text` ordinario non diventa un tipo limitato
staticamente per essere passato attraverso questo wrapper.

Il modulo non fornisce alcuna operazione `declassify(Labeled<T>)`, alcun audit
automatico di declassificazione delle etichette né alcun comando
`verum analyze --label-lattice`. Le annotazioni di classificazione del
compilatore sono un meccanismo separato; un campo `Label` a runtime non le
configura. Consulta le
[limitazioni delle capability](/it/docs/stdlib/security/capabilities) prima di
fare affidamento sulle annotazioni per autorizzare un'operazione.

## Sorgente e riferimenti correlati {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — dichiarazioni e implementazioni delle funzioni precedenti.
- [Guida alla sicurezza](/it/docs/guides/security) — pratiche di sicurezza applicativa.
- [Regioni](/it/docs/stdlib/security/regions) — API e limitazioni delle regioni di memoria.
