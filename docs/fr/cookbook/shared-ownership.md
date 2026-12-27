---
title: "Shared<T> et rupture de cycles avec Weak<T>"
description: "Tas à propriétaires multiples, comptage de références, rupture de cycles sans fuites."
locale: "fr"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/fr/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` offre une propriété unique ; `Shared<T>` permet plusieurs propriétaires via
un comptage de références atomique. `Weak<T>` rompt les cycles.

## Démarrage rapide {#quick-start}

Mutez sur place un `Shared<Int>` détenu de façon unique via `get_mut()`, puis
clonez-le pour partager une possession en lecture seule entre plusieurs poignées
et observer `strong_count()` :

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Quand recourir à `Shared` {#when-to-reach-for-shared}

- Plusieurs tâches ont besoin des mêmes données.
- Vous souhaitez que les données soient libérées automatiquement lorsque plus personne ne les référence.
- Vous ne pouvez pas (ou ne voulez pas) imposer un propriétaire unique.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // porte le compteur fort à 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Tous les clones pointent vers la même charge utile. Le dernier propriétaire fort libère la
charge utile. Les poignées faibles peuvent lui survivre et conservent l'allocation utilisée pour les
compteurs de références.

### Accès exclusif avec `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Utilisez `borrow()` (ou `get()`) pour une lecture partagée. Une écriture via
`get_mut()` exige une poignée mutable, un seul propriétaire fort et zéro poignée
faible. `is_unique()` vérifie uniquement le compteur fort.

En interne dans `core/base/memory.vr`, `get_mut()` acquiert un état de verrou
atomique sur le mot du compteur faible (`WEAK_COUNT_LOCKED`) par compare-and-swap
tout en vérifiant `strong_count == 1`, ce qui sérialise l'opération face aux
appels concurrents à `downgrade()`. Pour une mutation par copie sur écriture
lorsque `T: Clone`, utilisez `make_unique()` ; pour déplacer `T` hors du
conteneur lorsque vous êtes le dernier propriétaire fort, utilisez
`try_unwrap()`. Pour une valeur mise à jour concurremment par plusieurs tâches,
partagez plutôt un compteur atomique ou un conteneur synchronisé.

### Les cycles fuient sans `Weak` {#cycles-leak-without-weak}

Des enfants pointant vers leurs parents via `Shared` créent un cycle de références
que le comptage atomique (ARC) ne peut pas rompre :

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Le parent possède l'enfant ; l'enfant possède le parent. Aucun compteur n'atteint 0.
// Fuite mémoire.
```

### Rompre le cycle avec `Weak` {#break-with-weak}

Cette ébauche de déclaration montre des arêtes enfants propriétaires et des liens parents faibles :

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // sans propriété
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

La mise à jour d'un nœud partagé nécessite une API de mutation explicite. La topologie
de propriété ci-dessus ne rend pas valide la mutation via une poignée clonée ;
`clone().get_mut().unwrap()` ne peut pas établir un accès unique tant que la
poignée forte d'origine reste vivante.

- `s.downgrade() -> Weak<T>` — crée une poignée sans propriété.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — renvoie `Some` si la
  cible est encore vivante ; `None` si le dernier `Shared` a été détruit.
- `Weak` ne maintient pas l'allocation en vie ; les cycles n'impliquant que
  `Shared` + `Weak` se libèrent correctement.

### Cas typiques {#typical-cases}

| Relation | Modèle |
|---|---|
| Arbre (les parents possèdent les enfants) | parents `Shared`, rétro-pointeur `Weak` chez les enfants |
| Observateur | le sujet conserve `List<Weak<Observer>>` ; les observateurs détiennent `Shared<Subject>` (ou rien) |
| Cache avec références faibles vers les valeurs chargées | `Map<Key, Weak<Value>>` |
| Graphe avec nœuds partagés | `Shared<Mutex<GraphData>>` — données centralisées, éviter complètement les cycles |

### Inspection des compteurs {#count-inspection}

```verum
let strong = s.strong_count();      // nombre actuel de clones Shared
let weak = s.weak_count();          // nombre actuel de clones Weak
```

### Sûreté vis-à-vis des threads {#thread-safety}

- `Shared<T>` est `Send` et `Sync` lorsque `T: Send + Sync`.
- Le clonage et la destruction sont atomiques.
- **La mutation interne nécessite toujours une synchronisation** — enveloppez dans `Mutex<T>`
  / `RwLock<T>` ou utilisez des types atomiques (`AtomicInt`, `AtomicU64`, `AtomicBool`,
  `AtomicPtr<T>`) pour les écritures multi-tâches.

### Piège — construire un cycle par inadvertance {#pitfall-accidentally-constructing-a-cycle}

Vérifiez toujours *les deux sens* : si un `Shared<Parent>` détient une
`List<Shared<Child>>` et qu'un `Shared<Child>` détient un `Shared<Parent>`,
vous avez un cycle. L'une des deux flèches **doit** être `Weak`.

### Pourquoi pas de `Rc<T>` mono-thread séparé ? {#why-no-separate-single-threaded-rc}

Verum expose une unique poignée à comptage de références, `Shared<T>`, avec des
compteurs atomiques. Le coût est un `atomic-fetch-add` sur `.clone()` et un
`atomic-fetch-sub` lors de la destruction — typiquement 1 à 2 ns sur les processeurs modernes, et
les opérations atomiques sans contention sur la même ligne de cache sont presque gratuites par rapport
au trafic mémoire environnant.

Dans les rares cas où le coût atomique compte dans une boucle serrée
mono-thread, privilégiez les alternatives en ligne — passez des références `&T`,
conservez la propriété derrière un `Heap<T>` parent, ou utilisez
`Cow.Borrowed`. Le modèle de coût est alors explicite à la frontière des
types plutôt que caché derrière un type parallèle à comptage de références.

### Voir aussi {#see-also}

- **[base → mémoire](/fr/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/fr/docs/stdlib/mem#shared-atomically-ref-counted)** —
  détails d'implémentation.
- **[État partagé](/fr/docs/cookbook/shared-state)** — modèles de
  mutation multi-tâches.
