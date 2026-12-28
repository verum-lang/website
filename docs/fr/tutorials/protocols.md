---
sidebar_position: 11
title: Protocoles
description: "Construire un petit framework Serialize/Deserialize et découvrir par la pratique le système d'interfaces de Verum."
locale: "fr"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/fr/docs/tutorials/protocols"
---

# Tutoriel : Protocoles {#tutorial-protocols}

Les protocoles sont les interfaces de Verum — l'équivalent des traits de Rust ou
des classes de types de Haskell. Ce tutoriel construit un **petit framework de
sérialisation** de zéro : définir le protocole, l'implémenter pour les types
fondamentaux, le dériver pour les types utilisateur, et voir comment les génériques
et les bornes de protocole se composent.

**Durée : 45 minutes.**

**Prérequis :** les génériques (issus du
[tour du langage](/fr/docs/getting-started/tour)), le filtrage par motifs de base.

## Étape 1 — Définir le protocole {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
};

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend_from_slice(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

Le seul travail d'une implémentation de `Serialize` est d'écrire ses octets dans
le tampon. L'API du tampon est concrète (pas de généricité sur la sortie) par
simplicité ; un vrai framework utiliserait un protocole `Write`. Nous y
viendrons.

## Étape 2 — Implémenter pour les types primitifs {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 octets
        out.push_bytes(&bytes[..]);
    }
}

implement Serialize for Bool {
    fn write(&self, out: &mut SerializeBuf) {
        out.push_byte(if *self { 1 } else { 0 });
    }
}

implement Serialize for Text {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.as_bytes();
        let len = bytes.len();
        (len as Int).write(out);              // préfixe de longueur
        out.push_bytes(bytes);
    }
}
```

Chaque implémentation est une recette. Notez la récursion dans `Text` —
`(len as Int).write(out)` appelle l'implémentation pour `Int`.

## Étape 3 — Implémenter pour un tuple {#step-3-implement-for-a-tuple}

Les protocoles se composent avec les génériques :

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Désormais `(42, "hello")`, `(true, false)` et toute paire dont les composantes
sont elles-mêmes `Serialize` fonctionnent automatiquement.

## Étape 4 — Utiliser le protocole {#step-4-use-the-protocol}

```verum
// src/main.vr
mount self.serialize.*;
mount self.impls.*;

fn main() {
    let mut out = SerializeBuf.new();
    42.write(&mut out);
    "hello".write(&mut out);
    (true, 100).write(&mut out);

    let bytes = out.into_bytes();
    print(f"wrote {bytes.len()} bytes: {bytes:?}");
}
```

```bash
$ verum run
wrote 30 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## Étape 5 — Implémenter pour `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // préfixe de longueur
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Avec ceci, `List<Int>`, `List<Text>` et `List<(Bool, Int)>` se sérialisent
tous — le compilateur construit la bonne chaîne d'implémentations.

## Étape 6 — Dériver pour les types utilisateur {#step-6-derive-for-user-types}

Pour notre protocole personnalisé `Serialize` dans `src/serialize.vr`,
l'implémenter pour un enregistrement compose les implémentations des champs
dans l'ordre de déclaration :

```verum
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

implement Serialize for User {
    fn write(&self, out: &mut SerializeBuf) {
        self.id.write(out);
        self.name.write(out);
        self.admin.write(out);
    }
}

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

Écrire ce code répétitif à la main pour chaque enregistrement serait fastidieux.
Pour le protocole `core.base.serde.Serialize` de la bibliothèque standard, le
compilateur fournit une macro intégrée `@derive(Serialize)` :

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

La macro intégrée `@derive(Serialize)` cible `core.base.serde.Serialize` — elle
génère :

```verum
// Développé par la macro intégrée @derive(Serialize) :
implement StdSerialize for ApiUser {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S.Ok, S.Error> {
        let mut state = serializer.serialize_struct("ApiUser", 3)?;
        state.serialize_field("id", &self.id)?;
        state.serialize_field("name", &self.name)?;
        state.serialize_field("admin", &self.admin)?;
        state.end()
    }
}
```

Pour les types somme, la macro intégrée `@derive(Serialize)` émet l'étiquette de
variante et sa charge utile via l'interface du sérialiseur. Comme elle cible
`core.base.serde.Serialize` (et non une méthode personnalisée
`write(&mut SerializeBuf)`), dériver un protocole filaire *personnalisé* comme
celui des étapes 1 à 5 passe par un gestionnaire `@derive_macro("Name")` défini par
l'utilisateur.

Voir [cookbook/write-a-derive](/fr/docs/cookbook/write-a-derive) pour apprendre
à écrire votre propre macro derive — c'est la même mécanique.

## Étape 7 — Ajouter un second protocole (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
};

public type DeserializeBuf is {
    bytes: List<Byte>,
    pos:   Int,
};

implement DeserializeBuf {
    public fn new(bytes: List<Byte>) -> Self {
        Self { bytes, pos: 0 }
    }

    public fn read_byte(&mut self) -> Result<Byte, DeserializeError> {
        if self.pos >= self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let b = self.bytes[self.pos];
        self.pos += 1;
        Result.Ok(b)
    }

    public fn read_bytes(&mut self, n: Int) -> Result<&[Byte], DeserializeError> {
        if self.pos + n > self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let slice = &self.bytes[self.pos..self.pos + n];
        self.pos += n;
        Result.Ok(slice)
    }
}

type DeserializeError is Eof | InvalidData(Text);
```

Et l'aller-retour :

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Étape 8 — Extension de protocole (`extends`) {#step-8-protocol-extension-extends}

Combinez des protocoles avec `extends` :

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` déclare l'exigence de super-protocole ascendante ; cette
// implémentation générique accorde `Serde` à tout type qui implémente les deux.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` est un **protocole marqueur** — il n'ajoute aucune méthode, et combiné à
l'implémentation générique ci-dessus, tout type qui implémente à la fois
`Serialize` et `Deserialize` satisfait `T: Serde`. Utile pour exiger
l'aller-retour complet à une frontière.

## Étape 9 — Types associés {#step-9-associated-types}

Pour un protocole qui produit un type spécifique :

```verum
public type IntParseError is InvalidInt(Text);

public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, IntParseError>;
};

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, IntParseError> {
        input.trim().parse_int().map_err(|e| IntParseError.InvalidInt(e.message))
    }
}
```

`Self.Output` dans la signature fait référence au type choisi par l'implémenteur.
L'appel à `IntParser.parse(&"42")` vous donne `Result<Int, IntParseError>`
— le système de types propage ce choix.

## Étape 10 — Types associés génériques (GAT) {#step-10-generic-associated-types-gats}

Un type associé peut lui-même prendre des paramètres, de sorte que l'implémenteur
fournit un *constructeur* de type plutôt qu'un type unique :

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

L'implémentation doit le lier avec le même nombre de paramètres —
`type Wrapped<T> = List<T>;`, et non `type Wrapped = List<Int>;`.

Les GAT sont l'outil des abstractions d'ordre supérieur. Notez qu'une durée de vie
n'est **pas** un paramètre ici : `type Iter<'a>` est accepté par le parseur, mais les
annotations de durée de vie sont écartées par le vérificateur, si bien que cette écriture déclare un
type associé sans aucun paramètre. Voir
[language/protocols](/fr/docs/language/protocols#generic-associated-types-gats).

## Étape 11 — Spécialisation {#step-11-specialisation}

Pour les types où une implémentation plus spécifique est plus rapide, utilisez
`@specialize` :

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // un seul memcpy, aucun appel par élément
    }
}
```

L'implémentation générique `implement<T: Serialize> Serialize for List<T>` continue de fonctionner pour
`List<Int>` ou `List<Text>` ; le compilateur n'utilise la version
spécialisée que pour `List<Byte>`.

## Ce que vous avez construit {#what-you-built}

Un framework de sérialisation minimal mais réel :

- Les protocoles `Serialize` / `Deserialize` pour un tampon d'octets concret.
- Des implémentations pour les primitives, les tuples, `List<T>` et les enregistrements utilisateur, ainsi que la manière dont `@derive(Serialize)` intégré cible `core.base.serde.Serialize`.
- `Serde` comme protocole marqueur étendant les deux.
- Les types associés (`Parser.Output`).
- La spécialisation pour `List<Byte>`.

Et en chemin, vous avez vu :

- Les définitions et implémentations de protocoles.
- Les paramètres génériques bornés par des protocoles.
- L'extension de protocole avec `extends`.
- Les appels récursifs de protocoles (`Text` appelle l'implémentation de `Int`).
- La mécanique de dérivation via `@derive(...)`.

## À lire ensuite {#what-to-read-next}

- **[language/protocols](/fr/docs/language/protocols)** — GAT, bornes
  négatives, spécialisation, cohérence.
- **[language/generics](/fr/docs/language/generics)** — paramètres de type,
  bornes, HKT.
- **[cookbook/write-a-derive](/fr/docs/cookbook/write-a-derive)** — comment
  écrire votre propre macro `@derive(...)`.
- **[language/metaprogramming](/fr/docs/language/meta/overview)** —
  les fondations `meta fn` / `quote` de derive.
- **[`stdlib/base`](/fr/docs/stdlib/base)** — les protocoles fournis par la
  bibliothèque standard (Eq, Ord, Hash, Clone, Display, Debug, Default, etc.).
