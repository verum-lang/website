---
sidebar_position: 30
title: Kanıt doğrulamada sağlamlık kapıları
description: "Verum belgeleri: Kanıt doğrulamada sağlamlık kapıları."
locale: "tr"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/tr/docs/verification/soundness-gates"
---

# Kanıt doğrulamada sağlamlık kapıları {#soundness-gates-in-proof-validation}

Kanıt doğrulayıcısı (`verum_verification::proof_validator`), kullanıcı
tarafından sağlanan kanıt terimleri ile çekirdek arasında yer alır.
Görevi, her «kullanıcıya güven» yolunu, bir kanıtı ya gerçek bir
nedenle kabul eden ya da bir tanıyla reddeden açık bir doğrulama
kapısına dönüştürmektir. Bu sayfa, her kanıt kuralını koruyan
sağlamlık kapılarını, kapı tetiklendiğinde ne olduğunu ve yeni bir
kural eklerken kapı kümesinin nasıl genişletileceğini sıralar.

:::note{title="İki ayrı kapı katmanı"}
Burada belgelenen kapılar **`proof_validator` kapılarıdır** — yani
kullanıcının yazdığı taktikleri ve yapılandırılmış kanıtları çekirdek
tarafından denetlenebilir terimlere işleyen üst düzey kanıt-ağacı
denetleyicisi.

Güvenilir çekirdeğin kendi içinde (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`) **ikinci** bir
sağlamlık-kapısı katmanı vardır: dört DEFECT düzeltmesi (η-tamlığı,
evren taşması, yakıtla sınırlı `whnf`, iddia edilen türün bir tür
olması), `Neutral::NStuck` işlev-olmayan-App kapısı ve
[üç çekirdekli diferansiyel](../architecture/three-kernel-differential.md)
tarafından zorunlu kılınan oybirliği sözleşmesi. Katmanlardan herhangi
birindeki bir hata bağımsız olarak yakalanır — iki katman birlikte tam
sağlamlık ardışık düzenini uygular.
:::

Her kapıdaki mimari kural aynıdır: **doğrulayıcı, terim düşürdüğünü
iddia ettiği hedefle yapısal olarak örtüşmedikçe bir kanıt teriminden
durumu asla ilerletmez**. Sözdizimsel benzerlik, matematiksel özelliğin
kanıtı değildir; yanlış işleç altındaki ortak biçim eşitlik değildir.

## Kapı kataloğu {#catalogue-of-gates}

### `apply` — kullanıcı tanımlı çıkarım kuralları {#apply-user-defined-inference-rules}

Yol: `validate_apply` → `apply_inference_rule` → tümünü yakalayan kol.

Tümünü yakalayan kol, `register_inference_rule(name, premises,
conclusion)` aracılığıyla doldurulan `self.inference_rules` alanını
okuyan `lookup_registered_rule` üzerinden yönlendirilir. Kural adı
bilinmediğinde «kullanıcıya güven» şekline **hiçbir geri dönüş
yoktur**: kapı, çözüm yolu olarak `register_inference_rule` işlevine
işaret eden bir ipucuyla birlikte
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
döndürür.

Eşlik (arity) denetimi aynı kapıda yapılır: kullanıcı tam olarak kural
şemasının bildirdiği sayıda öncül sağlamalıdır; aksi halde
`"rule '<name>' expects N premises, got M"` hatası döner.

### `forall_elim` / `exists_intro` — niceleyici kuralları {#forallelim-existsintro-quantifier-rules}

Yol: `apply_inference_rule` → `"forall_elim" | "univ_elim"` ve
`"exists_intro" | "exist_intro"` kolları.

`forall_elim` kapısı `premises[0]` öğesinin sözdizimsel olarak
`ExprKind::Forall { .. }` olmasını gerektirir. `exists_intro` kapısı
beklenen sonucun sözdizimsel olarak `ExprKind::Exists { .. }` olmasını
gerektirir. Bu kapılar olmadan, her iki kural da herhangi bir öncülü +
herhangi bir beklenen sonucu kabul ederek tümünü yakalayan sağlamlık
sızıntısını yansıtıyordu.

Tam yüksek mertebeden eşleştirme (bir t için expected = body[x := t]
olduğunun doğrulanması) ayrı izlenmektedir; mevcut biçim kapıları, bu
kuralların nicelenmemiş terimlere uygulanması şeklindeki yaygın yanlış
kullanımı yakalar.

### `Hypothesis { id, formula }` — bir hipoteze referans verme {#hypothesis-id-formula-referencing-a-hypothesis}

Yol: `validate_hypothesis`.

Üç kapı ateşlenir:

1. **Sağduyu**: `formula == expected` (kullanıcının formülü iddiayla
   eşleşir).
2. **Referans**: `h{id}` kapsam içindedir.
3. **İçerik**: `h{id}` konumundaki hipotez, önermesi olarak gerçekten
   `formula`'yı taşır. Bu kapı olmadan, `Q == expected` sözdizimsel
   olarak her sağlandığında `h0 : P` hipotezi kullanıcı tarafından
   `Q`'yu kanıtlıyormuş gibi yeniden etiketlenebilirdi.

(3) maddesindeki uyuşmazlık
`ValidationError::PropositionMismatch { expected, actual }` döndürür.

### `Rewrite { hypothesis, ... }` — eşitlik üzerinden yerine koyma {#rewrite-hypothesis-substitution-via-equality}

Yol: `try_rewrite` (proof_search) ve `try_rewrite_at`.

Adlandırılmış hipotez `find_hypothesis_index` üzerinden çözümlenir.
Çözümlenen hipotez yapısal olarak bir `Binary { op: Eq, .. }` olmalıdır;
aksi halde kapı `"rewrite: hypothesis '<name>' is not an equality"`
döndürür. Addan bağımsız olarak ilk eşitliği aramaya geri dönüş yoktur
— seçimi yanlış olduğunda verilecek tanı dahil olmak üzere kullanıcının
hipotez seçimine saygı gösterilir.

Özyinelemeli gezgin `try_rewrite_once`, yalnızca aritmetik / Boole
ağaçlarını değil, tam `ExprKind` biçimini — Call, MethodCall, Field,
TupleIndex, Index, Tuple, Array, Cast, Pipeline, NullCoalesce, Try —
kapsar; böylece alt terim eşleştirmesi işlev çağrılarının ve
yapılandırılmış değişmezlerin içine de ulaşır.

### `Exact { term }` — sergileyerek düşürme {#exact-term-discharging-by-exhibition}

Yol: `apply_exact` (tactic_evaluation).

Hedefi yalnızca terim aşağıdakilerden birini sağladığında düşürür:

1. Adı, önermesi hedefle yapısal olarak eşit bir hipoteze çözümlenen
   bir `Path` — kanonik `exact h` biçimi.
2. Yapısal eşitlik yoluyla hedefin kendisi (değişmez `true ⊢ true`,
   yansımalı eşitlikler ve hedefin kelimesi kelimesine yeniden ifadesini
   kapsar).

Bunun dışındaki her şey, kanıt terimi biçimini ve düşüremediği hedefi
adlandıran `TacticError::Failed` döndürür.

### `Commutativity { left, right }` — cebirsel denklem {#commutativity-left-right-algebraic-equation}

Yol: `validate_commutativity` → `is_commutative_pair`.

İşleç, matematiksel olarak değişmeli işleçlerin beyaz listesinde yer
almalıdır: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Bunun dışındaki her şey (özellikle `Sub`, `Div`, `Imply`,
`Lt`, `Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`), işlenenler
sözdizimsel olarak yer değiştirmiş olsa bile yapısal eşleştiriciden
false döndürür. Bu kapı olmadan `5 - 3 = 3 - 5` için «değişmelilik»
kanıtları kabul ediliyordu.

`is_commutative_pair` içindeki `Call` kolu koşulsuz olarak false
döndürür — keyfi kullanıcı tanımlı işlevlerin doğrulayıcı tarafından
değişmeli olduğu varsayılmaz. Belirli değişmeli işlevlerin kaydedilmesi
gelecek bir uzantıdır.

### `QuickExplain { unsat_core, explanation }` — çelişki çekirdeği sonucu {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Yol: `validate_quick_explain`.

QuickExplain'in semantiği: `unsat_core` tümel-evetlemesi sağlanamaz
durumdadır, dolayısıyla kural `False` sonucuna varır. Sonuç, çekirdek
boyutundan bağımsız olarak değişmez `false` değeridir. Düzeltme
öncesinde yalnızca boş çekirdek dalı `expected == False` denetimini
yapıyordu; boş olmayan dal koşulsuz kabul koluna düşüyor, böylece bir
kullanıcı herhangi bir çelişki çekirdeği listesi verip keyfi önermeler
iddia edebiliyordu.

Düzeltme sonrasında kapı tekdüzedir: hem boş hem boş olmayan
çekirdekler için `expr_eq(make_false(), expected)`. Uyuşmazlık,
çekirdek boyutunu ve kullanıcının ne iddia ettiğini adlandıran bir tanı
döndürür.

Tam çelişki çekirdeği sağlamlığı — gerçekten sağlanamaz olduğunu
doğrulamak için tümel-evetlemeyi SMT ile yeniden denetleme — ayrı
izlenmektedir.

### `ApplyDef { def_proof, original, name }` — tanım açılımı {#applydef-defproof-original-name-definition-unfolding}

Yol: `validate_apply_def`.

Kuralın semantiği «`expected`'ı elde etmek için `original` içinde
`name` tanımını açmaktır.» Kapı, `def_proof.conclusion()` sonucunun bir
`Binary { op: Eq, .. }` — yani `name == body` şeklindeki bir tanımsal
eşitlik biçimi — olmasını gerektirir. Bu kapı olmadan bir kullanıcı,
`expected`'ın herhangi bir kanıtını keyfi `original`/`name` iddialarıyla
eşleştirebiliyordu; düzeltme öncesinde `def_proof`, `expected`'a eşit
olduğu sürece herhangi bir sonuca varabiliyordu.

Tam apply-def sağlamlığı — `expected = original[name := body]`
olduğunun doğrulanması — yerine koyma mekanizması gerektirir ve ayrı
izlenmektedir. Biçim kapısı en yaygın yanlış kullanımı yakalar: hiç
tanımsal eşitlik olmayan bir `def_proof`.

### `SkHack { formula, skolemized }` — Skolemleştirme öncül biçimi {#skhack-formula-skolemized-skolemization-premise-shape}

Yol: `validate_sk_hack`.

Skolemleştirme, `∃x. P(x) → P(f(free_vars))` dönüşümüdür. Kapı,
`formula.kind` değerinin `ExprKind::Exists { .. }` olmasını gerektirir
— aksi halde SkHack varlıksal olmayan bir formüle uygulanmaktadır ve
kural sağlam bir biçimde ateşlenemez. Düzeltme öncesinde `formula`
parametresi `_` ile bağlanıp tamamen yok sayılıyordu; böylece kullanıcı,
`skolemized == expected` sözdizimsel olarak eşleştiği sürece herhangi
bir terimi (değişmez `true`, bir aritmetik ifade, her şey)
Skolemleştirebiliyordu.

Tam Skolemleştirme sağlamlığı — bazı taze `f` için `skolemized =
body[x := f(free_vars)]` olduğunun doğrulanması — yüksek mertebeden
yerine koyma gerektirir ve ayrı izlenmektedir. Biçim kapısı en yaygın
yanlış kullanımı kapsar: SkHack'i hiç varlıksal olmayan bir formüle
uygulamak.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — niceleyici yeniden yazmaları {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Yol: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Her kuralın girdi formülü üzerinde yapısal bir ön koşulu vardır:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` girdinin, en az bir işleneni
  niceleyici olan bir `Binary { left, right, .. }` olmasını gerektirir.
  Aksi halde dışarı çekilecek bir şey yoktur.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` gövdesi `Binary { .. }`
  olan bir niceleyici gerektirir. Aksi halde niceleyicinin içine
  itileceği bir iç yapı yoktur.
- **ElimUnusedVars**: `∀x.P → P` (x ∉ FV(P) olduğunda) girdinin bir
  niceleyici olmasını gerektirir. Nicelenmemiş formüllerin elenecek
  bir şeyi yoktur.

Düzeltme öncesinde üç doğrulayıcının da `_formula` parametresi `_` ile
bağlanıyor ve tamamen yok sayılıyordu; yalnızca `result == expected`
denetleniyordu. Bir kullanıcı bu «yeniden yazmalardan» herhangi birini
değişmez bir `true`'ya uygulayabiliyor ve kural geçiyordu. Düzeltme
sonrasında her kural, biçimi uyuşmayan girdileri biçim denetiminde
başarısız olan formülü adlandıran bir tanıyla reddeder. Tam serbest
değişken / tazelik denetimleri ayrı izlenmektedir.

### `IffOEq { iff_proof, left, right }` — çift gerektirmeden yönlendirilmiş eşitliğe {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Yol: `validate_iff_oeq`.

`iff_proof` içsel olarak doğrulandıktan ve `(left = right) == expected`
iddia biçimi denetlendikten sonra kapı, `iff_proof.conclusion()`
sonucunun yapısal olarak `l == left` ve `r == right` olacak şekilde
`Binary { op: Iff | Eq, left: l, right: r }` olduğunu doğrular. Bu
kapı olmadan bir kullanıcı, `P <=> Q` biçimindeki bir iff kanıtını
ilgisiz `A`, `B` için `A = B` iddiasıyla eşleştirebiliyordu — düzeltme
öncesi iff-kanıtı içsel olarak doğrulandığı ve `(A = B) == expected`
eşleştiği için uyuşmazlığı kabul ediyordu.

Simetri sessizce çıkarsanmaz: eşitlik değişmeli olsa bile `B <=> A`,
`A = B` iddiasını karşılamaz; çünkü kapı semantik eşdeğerlik yerine
yapısal biçimi denetler — açık simetri ayrı bir kanıt adımından
gelmelidir.

### `Distributivity { formula }` — cebirsel denklem {#distributivity-formula-algebraic-equation}

Yol: `validate_distributivity` → `is_distributivity_shape`.

Formül, tanınan (dış, iç) işleç çiftlerinden biri için kanonik dağılma
biçimlerinden biriyle yapısal olarak eşleşmelidir:

| Dış      | İç       | Alan           |
|----------|----------|----------------|
| `Mul`    | `Add`    | aritmetik      |
| `And`    | `Or`     | mantıksal      |
| `Or`     | `And`    | mantıksal, ikili |
| `BitAnd` | `BitOr`  | bit düzeyinde  |
| `BitOr`  | `BitAnd` | bit düzeyinde, ikili |

Her iki yön de denetlenir: soldan dağılma `a OUTER (b INNER c) = (a
OUTER b) INNER (a OUTER c)` ve sağdan dağılma `(a INNER b) OUTER c =
(a OUTER c) INNER (b OUTER c)`. Alt ifade karşılaştırması `expr_eq`
kullanır, dolayısıyla keyfi alt ifadeler çalışır — kural değişmez
değerli değil yapısaldır. `BoolLit(true)` gibi bir formül hiçbir biçimle
eşleşmez ve reddedilir.

### Yeniden yazma kuralı koşulları — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Yol: `validate_rewrite_rule_application` → her `rule.conditions[i]`
için: `discharge_rewrite_condition`.

Koşullu bir yeniden yazma (örn. `b ≠ 0` gerektiren `safe_div(a, b) →
a / b`) yalnızca örneklenmiş her koşul sağlandığında sağlamdır. Kapı
tam olarak dört biçimi kabul eder:

1. Değişmez `true`.
2. Yansımalı eşitlik `x == x`.
3. Koşul kayıtlı bir aksiyomla eşleşir.
4. Koşul o anda kapsamda bulunan bir hipotezle eşleşir.

Bunun dışındaki her şey, koşulu adlandıran
`ValidationError::RewriteError { "unverified condition" }` döndürür.
Sessiz kabul yoktur — bu yapısal eşleşmelerden biri olmadan yeniden
yazma, `register_axiom` / `add_hypothesis` işlevlerine işaret eden bir
çözüm ipucuyla reddedilir.

### `recheck_with_smt` — hipotezleri çevirme {#recheckwithsmt-translating-hypotheses}

Yol: `recheck_with_smt`.

Kapsamdaki her hipotez, paylaşılan çevirmen aracılığıyla bir SMT
ifadesine çevrilir ve çözücüye sav olarak eklenir. Temiz biçimde
çevrilemeyen hipotezler atlanır (sağlam muhafazakâr — boş doğruluk savı
eklemek yerine o varsayım olmadan çalışır). Düzeltme öncesinde döngü
taze bir `Bool::new_const(name)` bağlıyor ve hipotezin önermesini
tamamen çöpe atarak **onu** savlıyordu. Çözücü, içeriğinden bağımsız
olarak her hipotezi `h0 := true` olarak görüyordu; karşı örnek bulması
gereken yeniden denetimler sessizce geçiyordu.

### `recheck_with_smt` — serbest değişkenler için tür (sort) izleme {#recheckwithsmt-sort-tracking-for-free-variables}

Yol: `interpolation::quantifier_eliminate`.

Her değişkenin gerçek türünü (Int, Bool, Real, Bool, …) toplamak için
`collect_typed_variables_from_bool` üzerinden formülün AST'sini gezer.
Bağlı değişken inşası `Dynamic::fresh_const(name, &sort)` kullanır;
böylece varlıksal niceleyici, gövdede serbest görünen aynı SMT
sabitlerini bağlar. Düzeltme öncesinde tüm değişkenler varsayılan olarak
Bool yapılıyordu; bu da QE taktiğinin boş (vacuous) bir niceleyici
üzerinde çalışmasına yol açıyordu (SMT, sabitleri ada VE türe göre
ayırt eder; dolayısıyla `Bool::new_const("x")` serbest bir
`Int::new_const("x")`'i bağlamaz).

## Hipotez bağlamı {#hypothesis-context}

`HypothesisContext::iter_propositions` her kapsamdaki her hipotezi
gezer; bu da sağlamlık denetimi koduna, hedef önermenin hangi ada
bağlandığından bağımsız olarak o anda varsayıldığını O(n) sürede
tanıma olanağı sağlar. `discharge_rewrite_condition` tarafından ve
örneklenmiş bir koşulu zaten-bağlamda-var olarak tanıması gereken amaca
özel (ad-hoc) kapılar tarafından kullanılır.

## Bool türündeki hipotezler {#bool-typed-hypotheses}

Kanıt arama motoru, dışarıdan doldurulan
`bool_typed_hypotheses: HashSet<Text>` kayıt defterini taşır.
Çağırıcılar bir hipotezi `register_bool_hypothesis(name)` aracılığıyla
Bool olarak kaydeder. `cases_on h` akışı adı bu kümede yer alan `Path`
biçimli bir hipotezle karşılaştığında iki alt hedefe bölünür: biri
türetilmiş hipotez olarak `hyp == true` ve diğeri `hyp == false` taşır
(yalın Boole değişmezleri değil — eşitlikler, seçilen dalı analiz edilen
değişkene geri bağlar).

Motor, kayıt defteri boş olarak gönderilir: sabit kodlanmış «bu ad
Bool'a benziyor» sezgisel kuralları yoktur. Bool olma durumu
çağırıcının türleme bağlamından gelir.

## Varyant türü üstverisi {#variant-type-metadata}

`register_variant_type(type_name, ctors)` aracılığıyla doldurulan tek
bir kayıt defteri olan `variant_map: HashMap<TypeName, Vec<CtorName>>`,
birden çok kapıyı yönetir:

- **Yapıcı durum analizi** (`try_cases_on`): başı kayıtlı bir varyantta
  yer alan bir `Call`, o varyantın her kayıtlı yapıcısı için bir alt
  hedef üretir.
- **Değişken türü çıkarımı** (`infer_variable_type`): `var == Ctor(...)`
  biçimleri için hedefi/hipotezleri gezer, `Ctor`'u `variant_map`
  içinde arar, üst türü döndürür. Ad sezgisel kuralları yoktur,
  varsayılan olarak «Nat» seçilmez.
- **Tümevarım için yapıcı arama** (`get_type_constructors`): kayıt
  defterinden yapıcı adlarını okur; özyinelemeli argüman üstverisi
  `register_variant_recursion` aracılığıyla doldurulan paralel
  `variant_recursive_args` kayıt defterinden gelir.

Kanıt motoru stdlib tür adlarına dair sabit kodlanmış hiçbir bilgi
taşımaz. Varyant türüne duyarlı her karar kayıt defterleri üzerinden
akar.

## Bir sağlamlık tanısını okuma {#reading-a-soundness-diagnostic}

Bir kapı tetiklendiğinde tanı, hatalı kanıt adımını ve çözüm yolunu
konumlandırmak için yeterli bilgi taşır. Tipik biçimler:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

Her tanı neyin başarısız olduğunu, nedenini ve bunu düzelten API
çağrısını adlandırır. Doğrulayıcı asla genel bir «proof failed»
(kanıt başarısız) mesajı yaymaz — kullanıcının taktiği yanlışsa, hangi
kapının tetiklendiğini bilir.

## Yeni bir kural ekleme {#adding-a-new-rule}

`validate_<new_rule>` uygulanırken:

1. Kuralın dayandığı **yapısal öncülü** belirleyin (örn. «formül iki
   yarısı olan bir eşitlik olmalıdır», «öncül nicelenmiş olmalıdır»).
2. Bu öncülü testlerde bağımsız olarak çalıştırılabilmesi için ayrı
   bir `is_<shape>` yüklemi olarak uygulayın.
3. Doğrulayıcı işlev önce `is_<shape>(args)` işlevini çağırır;
   uyuşmazlıkta gerçek biçimi ve beklenen biçimi adlandıran bir tanıyla
   `ValidationError::ValidationFailed` döndürür.
4. İşlemsiz (no-op) bir geçişten sonra **asla** `Ok(expected.clone())`
   döndürmeyin. `apply_inference_rule` işlevinin tümünü yakalayan kolu
   tam olarak bu kestirmeyi seçtiği için birden çok sağlamlık sızıntısının
   kaynağı olmuştur (bkz. `inference_rule_soundness.rs` ve
   `commutativity_soundness.rs` regresyon paketleri).

## Regresyon testi derlemi {#regression-test-corpus}

Her kapı, düzeltme öncesinde sessizce geçmiş olacak bir kanıt terimi
oluşturan ve düzeltme sonrasının bunu reddettiğini savlayan bir regresyon
testiyle kilitlenmiştir. Derlem, `verification` test paketi altında
yaşar:

- `inference_rule_soundness.rs` — bilinmeyen kurallar + eşlik +
  niceleyici biçim kapıları.
- `hypothesis_content_check.rs` — hipotez içeriği kapısı.
- `rewrite_condition_soundness.rs` — koşullu yeniden yazma kapısı.
- `recheck_smt_hypothesis_translation.rs` — SMT yeniden denetim bağlamı.
- `expr_eq_alpha_equivalence.rs` — `expr_eq_with_binding` içinde
  α-eşdeğerlik.
- `commutativity_soundness.rs` — değişmelilik işleci beyaz listesi.
- `exact_tactic_soundness.rs` — `exact` yapısal doğrulaması.
- `vcgen_errdefer_normal_path.rs` — normal yolda errdefer işlemsizliği.
- `iff_oeq_soundness.rs` — `IffOEq` içinde iff_proof ile iddia edilen
  çift arasındaki bağlantı.
- `apply_def_soundness.rs` — `ApplyDef` içinde
  def_proof-eşitlik-sonucuna-varmalı kapısı.

Derlem boyunca, kaynakta belgelenen her «şimdilik yalnızca kullanıcıya
güven» yolu, sağlamlık kapısını çalıştıran en az bir negatif teste
sahiptir.
