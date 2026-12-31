---
sidebar_position: 3
title: "Teori birlikte çalışabilirliği"
description: "Teori kayıt defteri, Kan uzantısı çevirisi, iniş tutarlılığı denetimi, JSON-RPC değişim protokolü, MSFS koordinatları, Nieuwenhuis-Oliveras denklik kapanışı ve çerçeveler arası Morita köprüleri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/theory_interop içindeki 5 alt modülün tamamında geçer: bridges complete durumundadır (oc_dc_bridge kendi partial paketini taşır), core, protocol, congruence_closure, coord ve coord_ordinal ise partial kapsama sahiptir; yerel AOT denkliği ve MsfsCoord/MsfsTheoremCoord paketleri ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/tr/docs/stdlib/theory-interop"
---

# `core.theory_interop` — teori değişim ilkelleri {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop`, **biçimsel olarak temsil edilen teorileri** bir ∞-topos
içindeki nesneler olarak düzenler, çevirir ve denetler. Sistemler arasında
biçimsel teorileri değiş tokuş eden veya karşılaştıran kanıt altyapısı ve dış
araçlar (teorem kanıtlayıcı köprüleri, IDE eklentileri ve LLM destekli
çeviriciler) için tasarlanmıştır.

- **Halka katmanı:** `core/rings.toml` içinde Halka 5 (`domain`); bağımlılığı
  hafif `core.theory_interop.coord` alt modülü, `core.math.frameworks.registry`
  ve denetim araçlarının tam ∞-topos veya JSON-RPC katmanını çekmeden
  koordinatları çözümleyebilmesi için daha altta, **Halka 3 (`runtime`)**
  düzeyinde yer alır.
- **Bağlama yolu:** `core.theory_interop` (`core`, `protocol`, `coord`,
  `congruence_closure` ve `bridges` alt modülleri).

:::caution{title="Hedef kitle"}
Sıradan uygulama kodu yazıyorsanız bu modüle ihtiyacınız yoktur. Verum
üzerinde doğrulama araçları, kanıt yardımcısı köprüleri veya otomatik
teori karşılaştırma servisleri geliştiriyorsanız okumaya devam edin.
:::

## Modül düzeni {#module-layout}

| Alt modül | Halka | İşlemler |
| --- | --- | --- |
| `core.theory_interop.core` | Halka 5 | Teorileri yükleme, iddiaları çevirme (elle veya kâhin destekli), iniş tutarlılığını denetleme, bağımlılık graflarını denetleme ve hükümleri sınıflandırma |
| `core.theory_interop.protocol` | Halka 5 | JSON-RPC 2.0 aktarım türleri, türlendirilmiş parametre ayrıştırıcıları, durumlu sunucu ve yöntem dağıtıcısı |
| `core.theory_interop.coord` | Halka 3 | Engel hükmü sınıflandırması (`TranslationVerdict`), sayılabilir `Ordinal` cebiri ve MSFS `(framework, ν, τ)` koordinatları |
| `core.theory_interop.congruence_closure` | Halka 5 | Sonlu temel-terim DAG'ları üzerinde Nieuwenhuis–Oliveras denklik kapanışı |
| `core.theory_interop.bridges` | Halka 5 | Çerçeveler arası Morita köprü kayıt defteri (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) ve yönlü çeviri işaretçileri |

## Mimari yığını {#architecture-stack}

`core.theory_interop`, [`core.math`](/tr/docs/stdlib/math) altındaki
matematiksel temelin üzerindeki **uygulama katmanıdır**. `core.math`
modülünün diğer tüketicileri — doğrulama, çekirdek sağlamlığı meta-teoremleri
ve ayrım mantığı — bir JSON-RPC sunucusu veya köprü kayıt defterinin içe
aktarım maliyetini ödemez.

```text
Teori birlikte çalışabilirliği uygulama katmanı (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC sunucusu (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Halka 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras temel-terim denklik kapanışı
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair kayıt defteri
        │
        ▼
Matematiksel temel (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, durum yayılımı
 ├── infinity_topos.vr  — ∞-topos, iniş (descent), tutarlılık ihlalleri
 ├── kan_extension.vr   — Lan/Ran, virgül kategorileri, engel
 ├── quantum_logic.vr   — kuantum epistemik durumları, yoğunluk matrisleri
 ├── giry.vr            — Giry monadı, LlmOracle, sample_above
 ├── cohesive.vr        — bütünleşik kiplikler (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, bilişsel uzantı
 └── hott.vr            — kübik HoTT, yol türleri, denklikler
```

## Bir teori birlikte çalışabilirliği alt modülü seçme {#choosing-a-theory-interop-submodule}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| İddia graflarını yüklemek, elle veya kâhin destekli çeviriler çalıştırmak, iniş tutarlılığını denetlemek ve döngü/askıda başvuruları incelemek | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Teori kayıt defteri, çeviri, denetim ve tutarlılık denetimlerini katı bir JSON-RPC 2.0 sınırı üzerinden sunmak | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Halka 3 düzeyinde MSFS `(framework, ν, τ)` koordinatlarını çözümlemek, sayılabilir sıra sayılarını karşılaştırmak veya engel hükümlerini sınıflandırmak | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Garantili sonlanma ile sonlu DAG'lar üzerinde temel-terim eşitliğine karar vermek | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Çift yönlü Morita köprü kayıt defterlerini (`OC ↔ DC`, `OWL 2 ↔ HTT`) incelemek veya yapıcı gauge kararları çalıştırmak | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| JSON-RPC veya köprüler olmadan alttaki matematiksel ilkelleri ya da tek başına çekirdek kanıt giderimini kullanmak | [`core.math`](/tr/docs/stdlib/math), [`core.proof`](/tr/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Hızlı başlangıç {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Temel işlemler (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Kayıt defteri ve teori yükleme {#registry-and-theory-loading}

`new_registry()` boş bir `TheoryRegistry` döndürür. `list_theories(&registry)`
kayıtlı adları yükleme sırasıyla döndürür. `find_theory(&registry, &name)`
`Maybe<&LoadedTheory>` döndürür. `load_theory(&mut registry, theory)` boş
veya yinelenen bir ad için tutamaç tüketmeden `Maybe.None` döndürür; kabul
edilen her teori `1`'den başlayan bir sonraki ardışık tamsayı tutamacını alır.

`Theory.new(name)` boş, adlandırılmış bir iddia grafı oluşturur.
`add_claim(claim)` boş olmayan her iddia tanımlayıcısını ekleme sırasıyla
bir kez kabul eder (bu sıra iddia eşlemelerinde kullanılan tamsayı dizinlerini
tanımlar). `add_dependency(source, target)` bilinen bir iddiadan önkoşul
kenarı kaydeder; boş hedefleri ve yinelenen kenarları reddederken, denetçinin
bunları askıda başvuru olarak bildirebilmesi için eksik hedefleri korur.

| Tür / İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Yüklü teorilerin ve kaydedilmiş çevirilerin bellek içi kayıt defteri |
| `new_registry` | `fn() -> TheoryRegistry` | Boş bir kayıt defteri oluşturur (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Yöntemler: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Benzersiz, boş olmayan bir teori adını kaydeder |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Kayıtlı bir teori girdisini ada göre ödünç alır |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Kabul sırasına göre kayıtlı adlar |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `(source, target)` için bir çeviri kaydı varsa `true` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Bir iddia eşlemesini doğrular ve kaydeder (veya atomik olarak değiştirir); geçersiz eşlemeler önceki kayıtları korur |

### Çeviri ve kâhin destekli eşleme {#translation-and-oracle-assisted-mapping}

Her hedef iddia `TranslationResult` içinde bir yuva alır.
`optimistic_rank(index)` o hedefe eşlenen en güçlü kaynak durum derecesini,
`conservative_rank(index)` ise en zayıfını döndürür (her ikisi de eşlenmemiş
hedefler veya aralık dışı dizinler için `Maybe.None` döndürür). `target_count()`
eşlenmemiş olanlar dahil tüm hedef iddiaları sayar.

Eşlenen her hedef için yerel engel
`min(|conservative - original| / max(original, 1), 1.0)` şeklindedir.
Eşlenmemiş her hedef `1.0` katkısı yapar. `quality()`, `1.0 - average_obstruction()`
değerine eşittir ve boş bir hedef teorinin kalitesi `1.0` değerindedir.

| Tür / İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Adlandırılmış iki teori arasındaki saklanan karşılık |
| `TranslationResult` | Yöntemler: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Hedef başına durum sınırları ve toplu engel istatistikleri |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | `(source_idx, target_idx)` çiftlerinden oluşan kısmi işlevi değerlendirir; yinelenen kaynak dizinleri veya aralık dışı dizinlerde `Maybe.None` döndürür |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Her kaynak iddiası için iddia kimliğinden türetilmiş bir `ContextEmbedding` kullanarak `sample_above(oracle, &ctx, confidence)` sorgular, eşleşen hedef iddia kimliklerini çözümler, sözlük dışı veya düşük güvenli girdileri atlar ve `translate` işlevine devreder |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | `verdict_of` aracılığıyla `result.average_obstruction()` değerini sınıflandırır |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `TranslationVerdict.Untranslatable` dışındaki her hüküm için `true` |

### Tutarlılık denetimi {#coherence-checking}

`check_coherence(&registry, &pairs)`, sağlanan sıralı teori-adı çiftleri için
kaydedilmiş çevirileri inceler. Eksik kayıtlar ihlal üretir; birleştirilebilir
çiftler için eşlenen iddiaların bir sonraki teoriye devam ettiğini denetler ve
doğrudan çevirileri birleştirilmiş çeviriler ve sapmalarla karşılaştırır.

`CoherenceResult`, `Display` ve `Debug` uygular (`Obstruction` bir
`List<CoherenceViolation>` taşıdığı için `Eq` bilerek dışarıda bırakılmıştır).

| Tür / İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Yöntemler: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Kaydedilmiş çeviriler üzerinde iniş-tutarlılığı denetimi |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `Coherent` için `true`, `Obstruction` için `false` (`severity == 0.0` olsa bile) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | `Coherent` olduğunda `global_quality`, `Obstruction` olduğunda `max(0.0, 1.0 - severity)` döndürür |

### Bağımlılık denetimi (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)`, iddia grafı boyunca durumları yayar (önkoşulları
daha zayıf durumlara sahip iddiaların derecesini düşürür) ve döngülerle
askıda başvuruları algılamak için grafı yinelemeli olarak gezer. Sağlık puanı
`1.0 - min(total_issues / claim_count, 1.0)` (veya `claim_count == 0` olduğunda
`1.0`) olarak hesaplanır. `audit_meta()` yerleşik üç iddialı meta-teori `T_meta`'yı
denetler.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

`AuditResult` (alanları modüle özeldir) üzerindeki erişimci yöntemler:
`name(&self) -> Text`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` ve `health(&self) -> Float`.

`core.theory_interop.core` içindeki modüle özel dahili kanıtlanmış biçimsel
teoremler (`@verify(formal)`, `proof by auto`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` ve `zero_obstruction_exact`.

## JSON-RPC aktarım protokolü (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Zarf türleri ve yanıt yardımcıları {#envelope-types-and-response-helpers}

| Tür / İşlev | İmza / Alanlar | Anlambilim |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(gizli alanlar)* | Kurucu `JsonRpcRequest.new(id, method, params)`; `id = -1` bildirimleri işaretler |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(gizli alanlar)* | Erişimciler `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; `result` veya `error` alanlarından tam olarak biri doludur |
| `JsonRpcError` | `{ code: Int, message: Text }` *(gizli alanlar)* | `Display`, `Debug`, `PartialEq`, `Eq` uygular |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | `id = 1` atayan kolaylık kurucusu |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.result` `Maybe.Some(_)` ise `true` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.error` `Maybe.Some(_)` ise `true` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Sayısal hata kodunu veya hata yoksa `0` döndürür |

### Türlendirilmiş parametre kayıtları ve ayrıştırıcıları {#typed-parameter-records-and-parsers}

Parametre çözücüleri katı JSON ayrıştırma (`core.encoding.json.parse_strict`)
aracılığıyla tam bir JSON belgesini ayrıştırır ve yinelenen nesne anahtarlarını,
teori gövdeleri içindeki bilinmeyen alanları veya boş tanımlayıcıları reddeder.
Bir yükleme `body` alanı veya çift dizisi (`map` / `pairs`) doğrudan JSON
olarak ya da JSON kodlu bir dizge içinde iç içe geçirilerek geçirilebilir.

| Kayıt | Alanlar | Ayrıştırıcı işlevi |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(gizli alan)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — `name` ve `body` (`claims` ve/veya `dependencies`) bekler |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(gizli alanlar)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — `source`, `target` ve isteğe bağlı `map` bekler |
| `AuditParams` | `{ theory_name: Text }` *(gizli alan)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — `theory` bekler |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(gizli alan)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — `pairs` bekler |

`body.claims` içindeki her iddia nesnesi tam olarak dört alan taşımalıdır:
`id`, `claim_type` (bir `ClaimType` varyant adı), `content` ve `status`
(bir `EpistemicStatus` varyant adı).

### Sunucu ve yöntem kataloğu {#server-and-method-catalogue}

`new_server()` boş bir `TheoryInteropServer` döndürür.
`handle_request(&mut server, req)` (şemsiye kök `core.theory_interop`
üzerinde yeniden dışa aktarılan `serve_request` ile sarmalanır) bir isteği
dağıtır ve yanıtını döndürür.

| Yöntem | Parametreler | Başarılı JSON sonucu |
| --- | --- | --- |
| `theory/list` | JSON nesnesi (`{}`) | Yükleme sırasına göre kayıtlı teori adları dizisi |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, sayımlar (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) ve `health` (sahiplenilmiş bir anlık görüntüyü denetler) |
| `claim/translate` | `source`, `target`, isteğe bağlı `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` veya `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON nesnesi (`{}`) | Yerleşik `T_meta` denetim sonucu |

**Dağıtıcı tarafından döndürülen hata kodları:**

| Kod | Anlam |
| --- | --- |
| `-32601` | Bilinmeyen yöntem |
| `-32602` | Geçersiz veya bozuk parametreler, yinelenen teori adı ya da aralık dışı iddia eşlemesi |
| `1001` | Adlandırılmış teori kayıt defterinde bulunamadı |
| `1002` | `theory/coherence` sırasında istenen teori çifti için kayıtlı çeviri yok |

Örnek `theory/load` parametre yükü:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Çerçeveler arası köprüler (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges`, yönlü çeviri-işaretçi paketlerini
`verum audit --bridge-discharge` tarafından denetlenen birleşik
`MoritaBridgePair` girdileri olarak kaydeder.

| Öğe | İmza / Değer | Anlambilim |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Çift yönlü bir köprü çifti için üst veri kaydı |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.verdict` `TranslationVerdict.Morita` ise `true` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | `verdict_admits(pair.verdict)` işlevine devreder |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.forward_markers == pair.inverse_markers` ise `true` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | Dengeli eşleşmeyi ve kabul edilebilir gidiş-dönüşü ileri süren genel sağlamlık iddiası |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` işaretçi | Kayıtlı AC/OC Morita çifti |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` işaretçi | DL-karar verilebilir parça için kayıtlı OWL 2 ↔ HTT Morita çifti |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` döndürür |

### `bridges.owl2_to_htt` ve `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

İleri köprü (`owl2_to_htt.vr`), OWL 2 Doğrudan Anlambilim işleçlerini
(`core.math.frameworks.owl2_fs`) Lurie HTT kategorik imgelerine (ön-demetler,
monomorfizmalar, ekli çiftler, limitler/kolimitler ve zenginleştirilmiş
işleçler/functorlar) eşler; ters köprü (`htt_to_owl2.vr`) ise DL-karar
verilebilir parça için bu HTT imgelerini OWL 2 ön-imgelerine geri eşler.
Her iki köprü de altı katman boyunca `MORITA_PAIR_OWL2_HTT`
(`forward_markers: 31`, `inverse_markers: 31`) ile eşleşen **31 eşli
genel çeviri aksiyomu** bildirir: 5 sınıf düzeyi aksiyomu, 6 nesne-özelliği
aksiyomu, 8 karakteristik-bayrak aksiyomu, 7 sınıf-ifadesi aksiyomu,
2 birey aksiyomu ve 3 veri-özelliği aksiyomu (`DataProperty`,
`DataSomeValuesFrom` ve `DataAllValuesFrom`).

Hem `owl2_to_htt.vr` hem de `htt_to_owl2.vr` içindeki her aksiyom,
OWL 2 `Interpretation` protokolü ve kaynak ifadeler üzerinde
tanık-parametrelidir ve boşsal olmayan `Interpretation`-kapılı `ensures`
yan tümcelerine sahiptir.

:::note{title="OWL 2 ↔ HTT parça kapsamı"}
Morita denkliği, kapalı dünya varsayımı enjekte etmeksizin OWL 2 DL
Doğrudan Anlambilim parçası için sadıktır; DL-karar verilebilir parça
dışındaki daha yüksek HTT nesneleri yalnızca yaklaşıklanır.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

`core.action` modülünden `Articulation` ve `Enactment` üzerinde çalışır:

| Öğe | Tür / İmza | Anlambilim |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Sol ekli `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Sağ ekli `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Geçerli parça üzerinde özdeşlik kanonik temsilcisi |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Yapıcı denklik/ayrım tanığı |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Kanonikleştirilmiş eklemlenmeleri yapıcı olarak karşılaştırır |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | İşlemsel karar verilebilirlik sınıflandırması |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Şu anda her çift için ihtiyatlı biçimde `GaugeVerdict.SemiDecidable` döndürür |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Tanık kayıtları | Diakrisis Bölüm 16 aksiyomları (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) için yapılandırılmış tanıklar |

## MSFS koordinatları ve sıra sayısı cebiri (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal`, `{ public omega_coefficient: Int, public finite_offset: Int }` kullanarak
`ε_0` altındaki `ω · n + k` biçimindeki sayılabilir sıra sayılarını sözlük
sırasıyla kodlar. Her iki bileşen de negatif olmamalıdır; kurucular
tanılama için ham `Int` girdilerini korurken geçersiz negatif çiftlerin
sıra sayısı düzeni veya geçerli etiketi yoktur.

| İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Sonlu sıra sayısı `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Sözlük sırasına göre kesin küçüklük (`omega_coefficient`, ardından `finite_offset`); işlenenlerden birinde negatif bileşen varsa `false` |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Yapısal bileşen bazlı eşitlik (geçersiz çiftler dahil) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Sözlük sırasına göre en büyük; bir taraf geçersizse geçersiz işleneni yayar |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | Ancak ve ancak `o` geçerli ve `o.omega_coefficient == 0` ise `true` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | Ancak ve ancak `o` geçerli ve `o.omega_coefficient > 0` ise `true` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` vb. olarak veya bileşenlerden biri negatifse `"invalid"` olarak işler |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` ve `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Koordinat bildirimleri, bilinmeyen çerçeveler için bir yedek etiket
uydurmak yerine bir çerçevenin `(ν, τ)` etiketinin kökenini (`tau == true`
içlemsel, `false` dışlamsal) ayırt eder:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — geçerli bir
  `(ν, τ)` koordinat etiketi.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — bir çerçeve
  adını kökeniyle eşler (`msfs_coord(framework, ordinal, tau)` bir
  `MsfsCoordOrigin.Supplied` girdisi oluşturur; `coord_of(articulation)`
  eklemlenmenin çerçevesini yerleşik katalogda arar).
- Erişiciler: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (`Unregistered`, `MetaClassifier`
  veya sağlanan geçersiz negatif sıra sayıları için `Maybe.None` döndürür),
  `coord_as_text(c) -> Text` ve `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` aynı `MsfsCoord` değerini korur
  (`auto_induced_epsilon_coord_preserves(c)` ile doğrulanır).

| Çerçeve | Köken / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (etiket uygulanamaz) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | dışlamsal (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | dışlamsal (`false`) |
| `owl2_fs` | `Catalogue(1)` | içlemsel (`true`) |
| `petz_classification` | `Catalogue(2)` | dışlamsal (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | içlemsel (`true`) |
| `lurie_htt` | `Catalogue(ω)` | içlemsel (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | dışlamsal (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | içlemsel (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | içlemsel (`true`) |
| Diğer herhangi bir çerçeve adı | `Unregistered` (`coord_label`, `Maybe.None` döndürür) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`,
bir teoremin çok çerçeveli bağımlılıklarını
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` aracılığıyla
birleştirir ve `theorem_coord_as_text(t)` ile işler:

- `dependency_coords(t) -> List<MsfsCoord>` girdi koordinatlarını sırayla
  döndürür (tekrarlar ve köken dahil).
- `dependency_label(t) -> Maybe<MsfsLabel>`, `coords` boş olmadığında ve
  her bağımlılık geçerli bir `coord_label` taşıdığında tüm girdiler
  üzerinden sıra sayısı en büyüğünü (`ord_max`) ve `tau` tümel evetlemesini
  içeren `Maybe.Some` döndürür; boş girdiler veya etiketsiz/geçersiz
  herhangi bir bağımlılık `Maybe.None` üretir. Bu katlama (fold) bir
  bağımlılık üst sınırı hesaplar ve hiçbir zaman bir yargı alt sınırı
  belirlemez (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`
uygular) bir engel puanını `verdict_of(obstruction: Float)` üzerinden
sınıflandırır. `verdict_as_text` küçük harfli etiketler (`"morita"`, `"strong"`,
`"moderate"`, `"weak"`, `"untranslatable"`) işler ve `verdict_admits`
`Untranslatable` dışındaki her varyant için `true` döndürür.

| Engel | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Denklik kapanışı (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure`, `core.collections.union_find.UnionFindInt`
üzerinde **Nieuwenhuis–Oliveras** temel-terim denklik kapanışı yordamını
uygular. Knuth–Bendix tamamlamasından ıraksayabileceği için bilerek kaçınılır;
sonlu bir temel-terim DAG'ı üzerindeki imza tablosu denklik kapanışı her zaman
en fazla `O(|terms|)` turda sonlanır (her tur sabit olmayan terim imzalarını
`"symbol|c0,c1,..."` biçiminde `O(|terms| · α(|terms|) · arity_avg · log|terms|)`
sürede özetler).

### API başvurusu {#api-reference}

| Tür / İşlev | İmza / Alanlar | Anlambilim |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(gizli alanlar)* | Tamsayı dizinli temel-terim DAG'ında (`0..n`) düğüm |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Bir terim oluşturur ve `arity` değerini önbellekler |
| `term_is_constant` | `fn(t: Term) -> Bool` | `t.arity == 0` ise `true` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | `symbol`, `arity` ve `args` üzerinde kapanış öncesi sözdizimsel eşitlik |
| `Equation` | `{ lhs: Int, rhs: Int }` *(gizli alanlar)* | Terim kimlikleri üzerinde girdi eşitliği `lhs ≡ rhs` |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Bir denklem oluşturur |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(gizli alanlar)* | Kapatılacak eksiksiz sonlu terim evreni ve denklemler |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Bir denklem kümesi oluşturur |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(gizli alanlar)* | Son denklik sınıfları ve yakınsama yineleme sayısı |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | `UnionFindInt` yapısını `eqs.equations` ile tohumlar ve imza tablosu birleştirmelerini sabit noktaya dek yineler |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | `t_id` teriminin denklik sınıfının kanonik temsilci kimliği |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `t1_id` ve `t2_id` aynı temsilciyi paylaşıyorsa `true` |

`congruence_closure.vr` içindeki güvenilen sınır `@framework(diakrisis, ...)`
aksiyomları: `congruence_close_terminates`, `congruence_close_sound`,
`congruence_close_complete` ve `gauge_decidability_via_congruence_closure`.

### Örnek: `a ≡ b` üzerinden `f(a) ≡ f(b)` türetme {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core), `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` ve hüküm yardımcılarını kapsar |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol), JSON-RPC 2.0 parametre ayrıştırıcılarını, altı sunucu yönteminin tamamını ve `-32601`/`-32602`/`1001`/`1002` hata yollarını kapsar |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure), `Term` yapıcılarını, sözdizimsel eşitliği, Nieuwenhuis–Oliveras denklik yayılımını ve sabit nokta yakınsamasını kapsar |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) ve `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) yorumlayıcı altında geçer; `MsfsCoord` / `MsfsTheoremCoord` paketleri ayrı olarak izlenmektedir |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges), `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` ve `registered_morita_pairs()` öğelerini kapsar ve [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge), `translate`, `inverse`, `canonicalize` ve `decide_gauge_on_fragment` işlevlerini kapsar; `htt_to_owl2`, `owl2_to_htt` ile 1'e 1 eşlenmiş 31 tanık-parametreli ters işaretçiyle DL-karar verilebilir parça üzerinde sadıktır |

## Ayrıca bkz. {#see-also}

- **[Stdlib → math](/tr/docs/stdlib/math)** — alttaki ∞-topos, Kan uzantısı, epistemik ve Giry yapıları.
- **[Stdlib → action](/tr/docs/stdlib/action)** — `oc_dc_bridge` ve `coord` tarafından tüketilen `Articulation` ve `Enactment` türleri.
- **[Stdlib → proof](/tr/docs/stdlib/proof)** — çevrilen teoremler için kanıt sertifikaları.
- **[Doğrulama → proofs](/tr/docs/verification/proofs)** — çevrilen teoremlerin Verum `theorem` bildirimleri olarak nasıl yüzeye çıktığı.
- **[Doğrulama → MSFS coord](/tr/docs/verification/msfs-coord)** — işlemsel koordinat-tutarlılık denetimleri.
- **[Doğrulama → OWL 2](/tr/docs/verification/owl2)** — `owl2_to_htt` köprüsünün OWL 2 tarafı.
- **[Doğrulama → framework axioms](/tr/docs/verification/framework-axioms)** — `@framework` ve `@framework_translate` sınırlarını denetleme.
- **[Doğrulama → actic-dual](/tr/docs/verification/actic-dual)** — `oc_dc_bridge` tarafından gerçekleştirilen AC/OC ikiliği.
- **[Tarif kitabı → OWL 2 akıl yürütme](/tr/docs/cookbook/owl2-reasoning)** — uçtan uca ontoloji akıl yürütme örneği.
