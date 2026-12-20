---
sidebar_position: 10
title: Sûreté mémoire (CBGR)
description: Construire une liste doublement chaînée de trois façons pour comprendre les références de Niveau 0, Niveau 1 et Niveau 2.
locale: "fr"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
slug: "/fr/docs/tutorials/memory-safety"
---

# Tutoriel : Sûreté mémoire avec CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — références générationnelles à capacités (Capability-Based Generational
References) — est le système de sûreté mémoire de Verum. Plutôt qu’un modèle
de propriété unique (comme Rust) ou qu’un ramasse-miettes (comme Go), CBGR
propose **trois niveaux de références** avec des compromis coût/sûreté
différents.

Ce tutoriel suit un petit projet : **une liste doublement chaînée (DLL)**
implémentée de trois manières, une par niveau. À la fin, vous verrez quand
chaque niveau est approprié et comment le compilateur effectue automatiquement
la promotion de l’un vers l’autre.

**Durée : 45 minutes.**

**Prérequis :** [Hello, World](/fr/docs/getting-started/hello-world),
familiarité de base avec `&T`.

## Les niveaux de références en un coup d’œil {#the-reference-tiers-at-a-glance}

| Niveau   | Syntaxe         | Coût à l’exécution                          | Invariant garanti par                 |
|----------|-----------------|---------------------------------------------|---------------------------------------|
| Niveau 0 | `&T`            | 1,2–1,7 ns (cible de conception ≤ 15 ns)    | Compteur de génération CBGR           |
| Niveau 1 | `&checked T`    | 0 ns                                        | Analyse d’échappement du compilateur  |
| Niveau 2 | `&unsafe T`     | 0 ns                                        | Vous, avec `// SAFETY: …`             |

Voir [language/references](/fr/docs/language/references) pour la référence
normative.

## Étape 1 — Préparer le projet {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Créez `src/lib.vr` :

```verum
public type Node<T> is {
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Niveau 0 — &T simple partout
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

Une liste doublement chaînée comporte *deux* pointeurs par nœud (vers l’avant
et vers l’arrière) — un exemple classique où la propriété est ambiguë.

## Étape 2 — Niveau 0 : la DLL gérée {#step-2-tier-0-the-managed-dll}

Implémentez le type par défaut `DllT0` :

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

Exécutez :

```bash
$ verum run
```

Chaque `&self` et chaque `&Node<T>` dans `node_iter` est une **référence de
Niveau 0** — 1,2–1,7 ns par déréférencement. Pour le parcours d’une DLL,
cela convient parfaitement — la vérification de génération vous protège contre
l’utilisation après libération (use-after-free) et les mutations en cours
d’itération.

### Vérifier le code généré {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Chaque référence que l’analyse d’échappement peut prouver locale est
**promue au Niveau 1** gratuitement ; celles qu’elle maintient au Niveau 0
sont accompagnées de la raison pour laquelle elle n’a pas pu — ici, elles
s’échappent de la portée. Le rapport est établi par fonction et s’exécute sur
un projet, et non sur un seul fichier.

## Étape 3 — Niveau 1 : `&checked` explicite {#step-3-tier-1-explicit-checked}

Parfois, vous souhaitez affirmer explicitement le Niveau 1 afin de rendre
l’analyse d’échappement visible :

```verum
// src/t1.vr
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` force le compilateur à prouver que la référence ne peut
pas s’échapper. Si l’analyse d’échappement échoue, la compilation doit échouer
avec un diagnostic — la transcription affichée ici a été retirée plutôt que
corrigée : chaque transcription de type `error[V####]: ... --> file:line:col`
vérifiée ailleurs sur ce site s’est avérée fabriquée dans sa forme (la vraie
sortie de `verum verify` est un rapport par fonction accompagné d’un
contre-exemple brut, et non d’un diagnostic ancré dans la source — voir
[tooling → LSP](/fr/docs/tooling/lsp#diagnostics) pour un exemple capturé),
et celle-ci n’avait pas été reproduite indépendamment avant que ce motif ne soit
détecté.

## Étape 4 — Niveau 2 : `&unsafe` pour le chemin brut {#step-4-tier-2-unsafe-for-the-raw-path}

Pour une implémentation de DLL qui se compile vers une structure compatible
avec l’ABI C, descendez au Niveau 2 :

```verum
// src/t2.vr
@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` doit être valide en lecture ; appelé en mode d’accès
    //         exclusif uniquement ; aucune référence externe vers `self.head` n’existe.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

Les références `&unsafe mut` ne comportent aucune vérification à l’exécution.
Chaque déréférencement doit se trouver dans un bloc `unsafe`, et vous
documentez l’invariant de sûreté avec des commentaires `// SAFETY:`.

Utilisez le Niveau 2 lorsque :

- Vous avez besoin d’une disposition mémoire précise (`@repr(C)`) pour la FFI.
- Vous implémentez une structure de données bas niveau (par ex. une file sans
  verrou) où la vérification CBGR est précisément ce que vous *cherchez à
  remplacer*.
- Vous détenez la preuve de sûreté et savez l’énoncer clairement.

## Étape 5 — Quand le compilateur promeut automatiquement {#step-5-when-the-compiler-promotes-automatically}

La passe CBGR de Verum exécute l’analyse d’échappement sur chaque `&T`. Si la
référence ne peut pas s’échapper de la portée de sa fonction englobante, elle
est promue silencieusement au Niveau 1 :

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automatiquement Niveau 1
    *r
}                            // r ne peut pas s’échapper — 0 ns
```

contre :

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // échappement — mais par déplacement, pas par emprunt
}
```

ou :

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // REJETÉ — &x s’échappe, x est détruit
}                            // le compilateur intercepte ceci
```

Le compilateur affiche les raisons de promotion/rejet via
`verum analyze --escape`.

## Étape 6 — Compiler et mesurer {#step-6-build-and-benchmark}

Configurez trois compilations :

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # toutes les réf restent au Niveau 0

[profile.checked]
runtime.cbgr_mode = "checked"     # promouvoir agressivement

[profile.mixed]
runtime.cbgr_mode = "mixed"       # par défaut
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

Les chiffres ci-dessus concernent l’ensemble de `push_front`, pas une simple
vérification de référence — celle-ci vaut 1,2–1,7 ns, et 15 ns est le PLAFOND
de conception plutôt que le coût réel. Le profil `managed` exécute toujours la
vérification ; `mixed` élimine la vérification là où c’est prouvablement sûr
(par défaut) ; `checked` oblige le compilateur à prouver chaque `&T` sûre ou
à échouer.

## Ce que vous avez appris {#what-you-learned}

- **Niveau 0** (`&T`) est le niveau par défaut — une vérification de sûreté de
  1,2–1,7 ns, adaptée à tout par défaut.
- **Niveau 1** (`&checked T`) est ce vers quoi le Niveau 0 **compile** lorsque
  l’analyse d’échappement réussit. Utilisez la forme explicite lorsque vous
  voulez garantir qu’une signature de fonction est à coût nul.
- **Niveau 2** (`&unsafe T`) est destiné à la FFI et au code bas niveau qui
  assume sa propre preuve de sûreté.
- La **passe CBGR** du compilateur promeut lorsque c’est sûr et rapporte le
  résultat via `verum analyze --escape`.
- Le champ de manifeste `[runtime].cbgr_mode` vous permet de choisir la
  politique par profil.

## Pour aller plus loin {#further-reading}

- **[language/memory-model](/fr/docs/language/memory-model)** — l’approche de
  la propriété.
- **[language/references](/fr/docs/language/references)** — la grammaire et la
  sémantique complètes des références.
- **[language/cbgr](/fr/docs/language/cbgr)** — les rouages de CBGR.
- **[architecture/cbgr-internals](/fr/docs/architecture/cbgr-internals)** —
  disposition de `ThinRef` / `FatRef`, sémantique du compteur de génération.
- **[cookbook/references](/fr/docs/cookbook/references)** — recettes orientées
  tâches sur les références.
- **[cookbook/arenas](/fr/docs/cookbook/arenas)** — arènes typées,
  l’alternative courante aux DLL.
- **[cookbook/shared-ownership](/fr/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
