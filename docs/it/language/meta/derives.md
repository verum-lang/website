---
sidebar_position: 7
title: Implementazioni derivate di protocolli
description: "Genera implementazioni verificate di Clone, uguaglianza, hashing, ordinamento, default e righe tipizzate di database dai campi di un tipo Verum."
locale: "it"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/it/docs/language/meta/derives"
---

# Implementazioni derivate di protocolli {#derived-protocol-implementations}

Usa `@derive` quando il comportamento di un tipo deriva direttamente dai suoi campi
memorizzati. Il compilatore genera normali blocchi `implement` che passano attraverso
il normale type checker, così i chiamanti generici possono richiedere tali vincoli di
protocollo nelle loro firme.

| Attributo | Destinazione | Comportamento |
| --- | --- | --- |
| `@derive(Clone)` | Tipo record o tipo somma nominale | Ricostruisce il record o la variante attiva dai suoi campi. |
| `@clone(copy)` | Campo nominato di un tipo che deriva `Clone` | Copia direttamente il valore memorizzato. Richiede `Copy` sul suo supporto e preserva il raffinamento dichiarato del campo. |
| `@derive(PartialEq)` | Tipo record o tipo somma nominale | Confronta i campi corrispondenti tramite l'operazione di uguaglianza dichiarata. Varianti diverse risultano disuguali. |
| `@derive(Eq)` | Tipo record o tipo somma nominale | Genera il confronto strutturale e richiede l'uguaglianza riflessiva (`Eq`) per i suoi componenti. |
| `@derive(Hash)` | Tipo record o tipo somma nominale | Esegue l'hashing dei campi nell'ordine di dichiarazione. Un tipo somma esegue anche l'hashing del discriminante della variante attiva. |
| `@derive(Ord)` | Record di progetto non vuoto | Genera il confronto lessicografico nell'ordine di dichiarazione. La libreria standard fornisce `PartialOrd` tramite la sua implementazione blanket per `Ord`. |
| `@derive(Default)` | Record di progetto non vuoto | Costruisce il record chiamando `Default.default()` per il tipo di ciascun campo. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Record di riga di database | Genera implementazioni tipizzate di decodifica delle righe SQL per righe di risultato PostgreSQL/SQLite o MySQL. |

## Avvio rapido {#quick-start}

Deriva `Clone`, `PartialEq` ed `Eq` su un record generico, combina `@clone(copy)`
con un campo raffinato e passa il record a un chiamante generico vincolato da
`T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

Il metodo generato prende in prestito la sorgente. Per ogni campo ordinario invoca
l'implementazione `Clone` dell'esatto tipo memorizzato. Un'implementazione
personalizzata può allocare, condividere memoria o calcolare un nuovo valore; il
contenitore eredita tali scelte. Un tipo somma preserva il proprio discriminante e
visita solo il payload della variante selezionata.

Un campo nominato può richiedere esplicitamente una copia esatta del valore con
`@clone(copy)`. Il supporto del campo deve implementare `Copy`. Per un campo
raffinato, il compilatore legge il valore originale al suo tipo completo dichiarato,
preservandone il predicato. Invocare il `clone` di un supporto arbitrario non offrirebbe
tale garanzia.

In `Sample<T>` qui sopra, `sequence` viene copiato invariato e `value` utilizza la
propria implementazione `Clone`. Un chiamante con `Sample<T>` deve fornire
evidenza per `T: Clone`. Dotare un tipo di un metodo inerente chiamato `clone`
fornisce soltanto quel metodo; i vincoli di protocollo richiedono
un'implementazione del protocollo.

Usa un `implement Clone for T` manuale quando la copia dipende da un invariante tra
campi, o quando un campo richiede un'operazione specifica di dominio per preservare
il proprio invariante. L'implementazione deve costruire un valore completo. Vedi il
[contratto di copia dei valori](/it/docs/language/memory-model#copy-depth) per la
semantica dell'assegnazione e dello spazio di archiviazione di proprietà.

## Uguaglianza e hashing {#equality-and-hashing}

Usa `PartialEq` per una relazione che ammette valori non riflessivi (come il `NaN` in
virgola mobile). Scegli `Eq` solo quando ogni componente memorizzato supporta
l'uguaglianza riflessiva.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Quando definisci manualmente l'uguaglianza o l'hashing per una chiave, assicurati che
chiavi uguali forniscano dati identici all'hasher (`a == b` implica input di hash
identici). Per un tipo somma derivato, il discriminante della variante attiva
contribuisce sia all'uguaglianza sia all'hashing, così varianti distinte non entrano
mai in collisione per caso.

## Ordinamento e valori predefiniti {#ordering-and-defaults}

Nelle build di progetto, il compilatore genera `Ord` e `Default` per i record non
vuoti:

- `Ord` derivato concatena `self.<field>.cmp(&other.<field>)` con `Ordering.then`
  nell'ordine di dichiarazione. Poiché l'ordine dei campi definisce la priorità di
  ordinamento, posiziona per prima la chiave di confronto più significativa. La
  libreria standard fornisce `PartialOrd` tramite la sua implementazione blanket
  `implement<T: Ord> PartialOrd for T`.
- `Default` derivato costruisce il record chiamando `<FieldType>.default()` per
  ciascun campo.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Scegliere tra implementazioni derivate e manuali {#choosing-derived-vs-manual}

| Situazione | Approccio consigliato |
| --- | --- |
| Ogni campo partecipa equamente a clonazione, uguaglianza, hashing o ordinamento | Usa `@derive(...)` per evitare boilerplate e rimanere sincronizzato quando i campi cambiano. |
| Un tipo memorizza in cache metadati derivati (come un hash precalcolato o un timestamp) che non devono influenzare l'uguaglianza | Scrivi manualmente `implement PartialEq`, `Eq` e `Hash` in modo da escludere i campi memorizzati in cache in maniera coerente. |
| Un record ha un raffinamento tra campi o un valore predefinito canonico personalizzato (come una capacità o una porta non nulla) | Scrivi manualmente `implement Default` affinché il valore predefinito soddisfi ogni invariante. |
| Un tipo richiede formattazione leggibile dall'uomo o diagnostica (`Display`, `Debug`) o serializzazione su wire | Scrivi blocchi espliciti `implement Display` / `implement Debug` invece di affidarti a `@derive`. |

## Derive non supportati {#unsupported-derives}

Una richiesta `@derive(...)` non applicata nel sorgente di un progetto produce
l'avviso `W0507`. Ciò include i nomi derive definiti dall'utente e i protocolli privi
di un generatore ordinario di sorgente (come `Copy`, `Debug`, `Display`, `Serialize`,
`Deserialize` o `Builder`). Fornisci un blocco esplicito `implement Proto for T` per
tali protocolli. Vedi il [registro degli attributi](/it/docs/reference/attribute-registry#derive)
per la tabella completa dei derive.

## Vedi anche {#see-also}

- [Protocolli](/it/docs/language/protocols) — scrittura di implementazioni manuali di protocolli e implementazioni blanket.
- [Modello di memoria e profondità di copia](/it/docs/language/memory-model#copy-depth) — regole di assegnazione e copia di valore per lo spazio di archiviazione di proprietà.
- [Registro degli attributi](/it/docs/reference/attribute-registry#derive) — riferimento completo del compilatore per `@derive` e `@clone(copy)`.
