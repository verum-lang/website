---
sidebar_position: 11
title: "Tipi tensore"
description: "Letterali tensore su CPU, inferenza delle forme e diagnostica anticipata per l'aritmetica elemento per elemento."
locale: "it"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/it/docs/language/tensor-types"
---

# Tipi tensore {#tensor-types}

Un tensore memorizza valori lungo uno o più assi. Sulla CPU, scrivi `tensor<2,3> Float32` prima dei valori per specificare due righe e tre colonne.

## Perché tensori tipizzati per forma? {#why-shape-typed-tensors}

Il compilatore traccia la forma attraverso i binding `let`. Può segnalare una coppia di assi incompatibile direttamente nell'espressione che combina i valori.

## Il tipo {#the-type}

La forma `[2,3]` ha rango 2. I letterali consentono fino a 8 assi. Scegli `Float32`, `Float64` o `Float` e usa lo stesso tipo di elemento per entrambi gli operandi.

## Primo esempio: prodotto scalare con controllo della forma {#first-example-shape-checked-dot-product}

Moltiplica ogni riga per i pesi. La seconda riga inizia all'indice piatto 3. I suoi prodotti sommano a `4 + 10 + 18 = 32`. Il programma restituisce 0 se la somma corrisponde.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Riferimento rapido alle operazioni sui tensori {#tensor-ops-reference}

| Operazione | Regola di forma | Esempio | Diagnostica in caso di mancata corrispondenza |
|---|---|---|---|
| `+`, `-`, `*`, `/` elemento per elemento | Broadcasting allineato a destra; la dimensione `1` si espande | `[2,3] * [3] → [2,3]` | `E405` su estensioni incompatibili &gt; 1 |
| Moltiplicazione di matrici | Contrae la dimensione interna | `[2,3] × [3,4] → [2,4]` | Mancata corrispondenza della forma prima dell'esecuzione |
| Riduzione per asse | Elimina l'asse ridotto | `[2,3] → [2]` | Asse fuori dai limiti del rango |
| Reshape | Preserva il numero totale di elementi | `[2,3] → [6]` | Mancata corrispondenza del numero di elementi |
| Letterale riempito di zeri | `{}` vuoto inizializza tutti gli elementi a `0.0` | `tensor<2,3> Float32 {}` | Rango &gt; 8 rifiutato |

## Aritmetica delle forme {#shape-arithmetic}

Moltiplica le estensioni per contare gli elementi. Sia `[2,3]` che `[3,2]` contengono sei valori, ma i loro assi differiscono.

## Broadcasting {#broadcasting}

Per `+`, `-`, `*` e `/`, allinea gli assi partendo da destra. Gli assi iniziali mancanti valgono 1. Le dimensioni uguali combaciano e la dimensione 1 si espande all'altra dimensione. Due dimensioni diverse maggiori di 1 attivano `E405` prima dell'esecuzione.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Moltiplicazione di matrici {#matrix-multiplication}

La moltiplicazione di matrici contrae un asse. L'operatore `*` sopra moltiplica gli elementi corrispondenti e mantiene entrambi gli assi.

```text
[2,3] × [3,4] → [2,4]
```

## Riduzioni {#reductions}

Sommando ogni riga si ottengono due valori. L'esempio legge solo i tre prodotti necessari per la seconda somma.

```text
[2,3] → [2]
```

## Reshape {#reshape}

Un reshape preserva il numero di elementi. Cambiare la forma non traspone le righe e le colonne.

```text
[2,3] → [6]
```

## Letterali tensore {#tensor-literals}

Scrivi esplicitamente i valori in virgola mobile, come `1.0`. Un inizializzatore vuoto riempie il tensore con zeri.

```text
tensor<2,3> Float32 {}
```

## Interazione con i tipi dipendenti {#interaction-with-dependent-types}

Qui l'inferenza delle forme parte da estensioni concrete. Non dimostra identità che coinvolgono dimensioni simboliche.

## Interazione con l'autodiff {#interaction-with-autodiff}

Verifica separatamente la forma del gradiente. Una somma in avanti può nascondere una scelta errata dell'asse.

## Ricettario {#cookbook}

Le forme seguenti mostrano dove si applica un bias o una maschera.

### Un layer completamente connesso {#a-fully-connected-layer}

Aggiungi un bias per colonna di output su quattro campioni.

```text
[4,3] + [3] → [4,3]
```

### Una testa di attenzione multi-head {#a-multi-head-attention-head}

Riutilizza una maschera quadrata attraverso batch e teste.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Convoluzione (semplificata) {#convolution-simplified}

Per il formato channels-first, usa un bias per canale e assi spaziali singleton.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interazione con altre funzionalità {#interaction-with-other-features}

Nomina i valori intermedi con `let` per isolare l'operazione che introduce un'incompatibilità.

## Errori comuni {#common-pitfalls}

### "Il compilatore dice che `[3, 4]` e `[A, B]` non unificano" {#the-compiler-says-3-4-and-a-b-don-t-unify}

Usa dimensioni concrete nel letterale e ispeziona separatamente ciascun operando.

### "Il mio `reshape` fallisce anche se i prodotti coincidono" {#my-reshape-fails-even-though-the-products-match}

Verifica il layout richiesto e l'ordine degli assi oltre al numero di elementi.

### "Il broadcasting dice 'dimension 2: 7 vs 7' e fallisce comunque" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Confronta ogni asse. Qui le dimensioni finali concordano, ma le dimensioni iniziali sono in conflitto.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` ha compilato, ma `shape[i]` segnala un errore" {#shape-0-compiled-but-shape-i-complains}

Controlla gli indici dinamici rispetto al rango prima di leggere un asse.

## Configurazione del verificatore di forme {#shape-verifier-configuration}

Salva l'esempio come `tensor_example.vr` ed esegui `verum check tensor_example.vr`. Sostituisci i pesi con `tensor<2> Float32 { 1.0, 2.0 }` per vedere `E405`.

## Stato dell'implementazione {#implementation-status}

Questo controllo copre i letterali su CPU e le relative espressioni elemento per elemento. Le annotazioni di tipo e le API dinamiche dei tensori hanno regole separate.

## FAQ {#faq}

**Come posso scalare le righe invece delle colonne?** Usa `[2,1]` per un peso per riga. Un vettore di forma `[2]` si allineerebbe alle tre colonne.

## Vedi anche {#see-also}

- [Tipi](./types.md)
- [Tipi di raffinamento](./refinement-types.md)
- [Tipi dipendenti](./dependent-types.md)
- [Tutorial piccola rete neurale](../tutorials/small-nn.md)
- [Riferimento grammaticale — Tipi](../reference/grammar-ebnf.md#2-7-types)
