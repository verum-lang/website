---
sidebar_position: 7
title: Abgeleitete Protokollimplementierungen
description: Geprüfte Clone-, Gleichheits- und Hashing-Implementierungen aus den Feldern eines Verum-Typs generieren.
locale: "de"
canonicalId: "language/meta/derives"
canonicalSha256: "a61f72da076bcdc5"
slug: "/de/docs/language/meta/derives"
---

# Abgeleitete Protokollimplementierungen {#derived-protocol-implementations}

Verwenden Sie `@derive`, wenn sich das Verhalten eines Typs aus seinen
gespeicherten Feldern ergibt. Der Compiler generiert gewöhnliche
Protokollimplementierungen. Ein generischer Aufrufer kann diese
Implementierungen in seiner Signatur verlangen.

| Attribut | Verhalten |
| --- | --- |
| `@derive(Clone)` | Rekonstruiert den Record oder die aktive Variante aus ihren Feldern. |
| `@derive(PartialEq)` | Vergleicht korrespondierende Felder über ihre deklarierte Gleichheitsoperation. Unterschiedliche Varianten gelten als ungleich. |
| `@derive(Eq)` | Generiert den strukturellen Vergleich und erfordert reflexive Gleichheit für seine Komponenten. |
| `@derive(Hash)` | Hasht Felder in Deklarationsreihenfolge. Ein Summentyp hasht zusätzlich den Diskriminator seiner aktiven Variante. |

## Clone {#clone}

Die generierte Methode leiht die Quelle aus. Für jedes gewöhnliche Feld ruft
sie die `Clone`-Implementierung des exakten gespeicherten Typs auf. Eine
benutzerdefinierte Implementierung kann Speicher allokieren, Speicher teilen
oder einen neuen Wert berechnen. Der Container übernimmt diese Entscheidungen.
Ein Summentyp bewahrt seinen Diskriminator und besucht nur die Payload der
ausgewählten Variante.

Ein benanntes Feld kann mit `@clone(copy)` explizit eine exakte Wertekopie
anfordern. Der Träger des Felds muss `Copy` implementieren. Bei einem
verfeinerten Feld liest der Compiler den ursprünglichen Wert mit seinem
vollständigen deklarierten Typ und bewahrt dessen Prädikat. Der Aufruf von
`clone` eines beliebigen Trägers würde keine solche Garantie bieten.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Hier wird `sequence` unverändert kopiert und die Payload nutzt ihre eigene
`Clone`-Implementierung. Ein Aufrufer mit `Sample<T>` muss einen Nachweis für
`T: Clone` bereitstellen. Einem Typ eine inhärente Methode namens `clone` zu
geben, stellt nur diese Methode bereit. Protokollschranken erfordern eine
Protokollimplementierung.

Verwenden Sie ein manuelles `implement Clone`, wenn das Kopieren von einer
Beziehung zwischen Feldern abhängt oder ein Feld eine domänenspezifische
Operation benötigt, um seine Invariante zu wahren. Die Implementierung muss
einen vollständigen Wert konstruieren. Der
[Vertrag zum Kopieren von Werten](/de/docs/language/memory-model#copy-depth)
beschreibt Zuweisungen sowie den Umgang mit eigenem Speicher und Referenzen.

## Gleichheit und Hashing {#equality-and-hashing}

Verwenden Sie `PartialEq` für eine Relation, die nicht-reflexive Werte zulässt.
Wählen Sie `Eq` nur, wenn jede gespeicherte Komponente reflexive Gleichheit
unterstützt. Ein Record, der beispielsweise ein Gleitkommafeld enthält, kann
aus seiner Record-Form keinen Reflexivitätsbeweis erwerben.

Wenn Sie Gleichheit oder Hashing für einen Schlüssel manuell definieren,
stellen Sie sicher, dass zwei gleiche Schlüssel dem Hasher äquivalente Daten
zuführen. Bei einem abgeleiteten Summentyp trägt die aktive Variante sowohl zur
Gleichheit als auch zum Hashing bei.

## Ordnung und Standardwerte {#ordering-and-defaults}

Der Projekt-Compiler kann `Ord` und `Default` für nicht-leere Records
generieren. Die abgeleitete Ordnung vergleicht Felder lexikografisch in
Deklarationsreihenfolge. Abgeleitete Standardwerte rufen den
Standardkonstruktor jedes Feldtyps auf. Die Standardbibliothek stellt
`PartialOrd` für Typen bereit, die `Ord` implementieren.

## Nicht unterstützte Derives {#unsupported-derives}

Ein nicht angewendetes Projekt-Derive erzeugt `W0507`. Dies schließt Anfragen
für benutzerdefinierte Derives sowie für generierte Serialisierung, Anzeige
(`Display`) oder Builder ein. Stellen Sie die erforderliche
Protokollimplementierung explizit bereit. Die
[Attributreferenz](/de/docs/reference/attribute-registry#derive) führt die
verfügbaren Formen auf.
