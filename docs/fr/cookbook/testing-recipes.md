---
sidebar_position: 35
title: Recettes de test
description: "Documentation Verum : Recettes de test."
locale: "fr"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/fr/docs/cookbook/testing-recipes"
---

# Recettes de test {#testing-recipes}

Extraits courts et prêts à copier-coller pour les modèles de test qui reviennent
le plus souvent. Pour l'exposé détaillé, voir **[Guides → Bonnes pratiques de
test](/fr/docs/guides/testing-best-practices)**.

## Démarrage rapide {#quick-start}

Vérifiez un invariant d'aller-retour encodage/décodage à l'aide des fonctions intégrées
`assert`, `assert_eq` et `assert_ne` de Verum (sans suffixe de macro `!`) :

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Aide-mémoire des attributs et assertions {#testing-cheat-sheet}

| Construction | Rôle |
|---|---|
| `@test` | Test unitaire ou d'intégration découvert sous `tests/*.vr` |
| `@test_case(a, b, expected)` | Ligne de test paramétré piloté par table |
| `@property` | Test par propriétés aléatoire (`256` cas par défaut + rétrécissement) |
| `@should_panic` / `@ignore("reason")` | Vérification de panique attendue / test temporairement épinglé |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Assertions intégrées (sans suffixe `!`) |
| `assert_approx_eq(left, right, eps)` | Assertion positionnelle de tolérance en virgule flottante |

## Propriété d'aller-retour (encoder → décoder = identité) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Utilisez ceci pour tout sérialiseur : JSON, BSON, Protobuf, vos propres formats
binaires. Le harnais de test vous enverra gratuitement des négatifs, MAX, MIN et cas limites.

## Lois algébriques {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Les identités algébriques sont les tests par propriétés les moins coûteux au monde —
et elles détectent instantanément les régressions lors des refactorisations.

## Différentiel sur modèle de référence {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — de confiance (tri en place)
    assert_eq(mine, expected);
}
```

Testez votre code par rapport à une référence lente mais évidente. Toute divergence est
le bogue ; la propriété couvre tout l'espace des entrées.

## Entrées bornées guidées par raffinement {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

Le générateur lit le raffinement et reste dans `[0, 8192]` ; le réducteur
respecte également la borne. Aucune fonction auxiliaire `gen_len_in_range(...)` nécessaire.

## Idempotence {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Tout ce qui doit converger vers une forme canonique : normalisation de casse,
normalisation d'URL, canonisation JSON, simplification d'AST.

## Paires inverses {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — aller-retour via l'AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Dès que vous avez `f` et `f_inv`, la propriété `f_inv(f(x)) == x`
(ou `f(f_inv(y)) == y`) offre une couverture gratuite.

## Test asynchrone avec délai d'expiration {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

L'exécuteur de tests gère `async fn` automatiquement ; le réglage `[test].timeout_secs`
du manifeste sert de garde-fou externe.

## Contexte simulé (injection de dépendances) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

Les blocs `provide Ctx = value { ... }` délimitent la portée des mocks ; le câblage de production est restauré
à la sortie. Tout ce qui utilise `using [X]` en production devient injectable dans les
tests.

## Tester un chemin de panique {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // L'autre polarité, dans le même test : un retrait légal NE doit PAS
    // être intercepté. Une vérification unilatérale réussirait tout aussi bien
    // face à un `catch_unwind` qui répondrait toujours `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` renvoie `Result<T, PanicInfo>` — jamais `Result<T, Text>` —
afin que vous puissiez inspecter le `PanicInfo` intercepté et vérifier à la fois
les chemins qui paniquent et ceux qui ne paniquent pas. Pour de simples
assertions renvoyant `Unit` qui doivent uniquement confirmer qu'une panique s'est
produite, `core.base.panic.assert_panics(f)` délègue directement à
`catch_unwind(f)` et échoue si `f` retourne normalement.

:::caution{title="Deux pièges lors de l'interception des paniques"}
**Un piège d'exécution n'est pas une panique.** `catch_unwind(|| { let _ = 10 / 0; })`
NE renvoie PAS `Err` — la division par zéro interrompt l'exécution avec
`Division by zero` avant qu'aucun déroulement de pile ne commence. Seul un `panic(…)` explicite
(et les aides d'assertion construites dessus, y compris `assert` et
`unreachable`) est interceptable.

**Un corps de fermeture se terminant par une instruction.** Avec le générique
`catch_unwind<T, F: fn() -> T>`, une fermeture dont le corps se termine par un
point-virgule (`|| { something_bad(); }`) peut échouer à inférer `T = Unit`.
Terminez le bloc par un `()` explicite, ou écrivez le corps sous forme
d'expression — `|| something_bad()`.
:::

## Régression paramétrée {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // bogue Unicode historique
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Ajoutez une ligne chaque fois qu'un bogue apparaît ; `[6]` devient l'archive historique.

## Instantané via la sortie standard {#snapshot-via-stdout}

Capturez la sortie rendue et comparez-la à un fichier de référence validé dans
le dépôt. Utile pour tout code dont le contrat est *« produire exactement ce
texte »* — formateurs d'erreurs, génération de code, afficheurs formatés, écrans d'aide CLI :

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Mettez à jour le fichier de référence lorsque la sortie change intentionnellement :
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Verrouiller un test instable {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* appel réseau */ }
```

```bash
verum test                          # l'ignore
verum test --include-ignored        # l'exécute manuellement
verum test --ignored                # uniquement le lot instable/ignoré
```

Ne supprimez pas les tests instables — ils sont le seul signal indiquant que quelque chose
ne va pas. Marquez-les, corrigez-les plus tard.

## Vérification de régression des benchmarks en CI {#bench-regression-check-in-ci}

```bash
# avant modification : fixer les chiffres actuels (écrit target/bench/main.json)
verum bench --aot --save-baseline main

# après modification : afficher un tableau comparatif avec test de significativité
verum bench --aot --baseline main --noise-threshold 5.0

# JSON lisible par machine (verum-bench/v1) pour une porte CI contre target/bench/main.json
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Régression = la médiane a ralenti au-delà du seuil ET les IC à 95 %
ne se chevauchent pas. Les deux conditions doivent être réunies.

## Voir aussi {#see-also}

- **[Guides → Bonnes pratiques de test](/fr/docs/guides/testing-best-practices)** — règles de conception et anti-modèles.
- **[Tutoriels → Parcours de test](/fr/docs/tutorials/testing-walkthrough)** — parcours complet du développeur.
- **[Outillage → Tests par propriétés](/fr/docs/tooling/property-testing)** — référence du générateur et du réducteur.
- **[Recettes → Prédicats adaptés à la réflexion](/fr/docs/cookbook/logic-functions)** — preuves sur invariants vs PBT.
