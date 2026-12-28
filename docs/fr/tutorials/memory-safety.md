---
sidebar_position: 10
title: Sûreté mémoire (CBGR)
description: Construire une liste doublement chaînée de trois façons pour comprendre les références de Niveau 0, Niveau 1 et Niveau 2.
locale: "fr"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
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
| Niveau 0 | `&T`            | Cible de conception < 15 ns                 | Compteur de génération CBGR           |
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
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Niveau 0 — &T simple partout
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Une liste doublement chaînée comporte *deux* liens par nœud (vers l’avant et
vers l’arrière) — un exemple classique où les graphes de pointeurs à
propriétaire unique deviennent délicats. Stocker les nœuds dans une
`List<Node<T>>` sous-jacente reliée par indices maintient une propriété unique
et sans ambiguïté, tandis que chaque parcours produit de simples références de
Niveau 0 `&Node<T>` et `&T`.

## Étape 2 — Niveau 0 : la DLL gérée {#step-2-tier-0-the-managed-dll}

Implémentez le type par défaut `DllT0` dans `src/t0.vr` :

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Reliez les modules dans `src/main.vr` pour que le projet compile et s’exécute :

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Exécutez :

```bash
$ verum run
len = 3, sum = 60
```

Chaque `&self` et chaque `&Node<T>` dans `node_iter` est une **référence de
Niveau 0** — protégée par une vérification CBGR de génération et d’époque (avec
une cible de conception < 15 ns). Pour le parcours d’une DLL, cela vous protège
contre l’utilisation après libération (use-after-free) et l’invalidation tout en
évitant les annotations manuelles de durée de vie.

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
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` exige de l’analyse d’échappement du compilateur qu’elle
prouve que la référence ne peut pas s’échapper de sa portée. Si l’analyse
d’échappement ne parvient pas à prouver la localité, la compilation échoue avec
un diagnostic ; exécutez `verum analyze --escape` pour examiner pourquoi une
référence est restée au Niveau 0.

## Étape 4 — Niveau 2 : `&unsafe` et pointeurs bruts pour le chemin ABI C {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Pour une disposition de DLL qui se compile vers une structure compatible avec
l’ABI C, descendez vers des pointeurs bruts (`*mut T`) et des références
`&unsafe` de Niveau 2 :

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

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
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: appelé avec un accès exclusif à `self` ; aucun pointeur externe
    //         n’aliase `self.head` ; les nœuds alloués sont récupérés dans `Drop` via `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: chaque nœud de la liste a été alloué par `cbgr_alloc` et
            //         initialisé avec `ptr_write` ; `RawDll` possède chaque nœud
            //         exclusivement, donc le lire exécute le destructeur de `T` avant
            //         de libérer le bloc sous-jacent avec `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Les références de Niveau 2 `&unsafe T` / `&unsafe mut T` et les pointeurs bruts
`*const T` / `*mut T` ne comportent aucune vérification CBGR à l’exécution.
Chaque déréférencement exige un bloc `unsafe` ou une `unsafe fn`, et vous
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

Connectez les trois niveaux dans `src/main.vr`, accompagnés d’un test unitaire et
d’un benchmark, afin que `verum run`, `verum test` et `verum bench` exercent les
Niveaux 0, 1 (`sum_t1`) et 2 (`RawDll`) :

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` est détenu exclusivement par `main` ; les nœuds sont libérés par `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Configurez la politique CBGR du projet dans `verum.toml` sous `[runtime]`, ou
remplacez-la depuis la CLI avec `--refs` / `--cbgr` :

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Comparez les trois modes sûrs avec `verum build` et `verum bench` :

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` maintient chaque `&T` au Niveau 0 avec une validation CBGR à
  l’exécution (conçue pour un plafond de contrôle < 15 ns).
- `mixed` (par défaut) promeut automatiquement au Niveau 1 (`0 ns`) les
  références dont le non-échappement est prouvable, tout en conservant les
  références qui s’échappent au Niveau 0.
- `checked` exige de l’analyse d’échappement qu’elle prouve chaque `&T` sûre à
  la compilation et rejette les références qui ne peuvent pas être promues.

## Ce que vous avez appris {#what-you-learned}

- **Niveau 0** (`&T`) est le niveau par défaut — validation CBGR de génération
  et d’époque à l’exécution (cible de conception < 15 ns), adaptée au code
  général sans annotations manuelles de durée de vie.
- **Niveau 1** (`&checked T`) est ce vers quoi le Niveau 0 **compile** lorsque
  l’analyse d’échappement réussit. Utilisez la forme explicite lorsque vous
  voulez garantir qu’une signature de fonction est à coût nul.
- **Niveau 2** (`&unsafe T`) et les pointeurs bruts (`*const T` / `*mut T`) sont
  destinés à la FFI et au code bas niveau qui assume sa propre preuve de sûreté.
- La **passe CBGR** du compilateur promeut lorsque c’est sûr et rapporte le
  résultat via `verum analyze --escape`.
- Le champ de manifeste `[runtime].cbgr_mode` et les options CLI `--refs` /
  `--cbgr` sélectionnent la politique pour chaque compilation ou série de
  mesures.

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
- **[cookbook/arenas](/fr/docs/cookbook/arenas)** — arènes linéaires sur octets
  à croissance par blocs épinglés et réinitialisation de génération en O(1), une
  alternative à l’allocation sur le tas par nœud.
- **[cookbook/shared-ownership](/fr/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
