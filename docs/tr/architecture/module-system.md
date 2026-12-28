---
sidebar_position: 17
title: "Modül sistemi"
description: "Verum derlemeleri boyunca yükleyici, kayıt defteri, kimlik ayırıcılar, anahtar sözcük kuralları ve yöntem çözümlemesinin nasıl iş birliği yaptığı."
locale: "tr"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/tr/docs/architecture/module-system"
---

# Modül sistemi {#module-system}

Modül alt sistemi, `core.mesh.xds.resources` gibi noktalı yolları
(a) disk üzerindeki somut bir dosyaya ve (b) içe aktarıcıların
görebildiği kararlı bir dışa aktarılan öğeler kümesine çözümlemenin
tek doğruluk kaynağıdır. Bunun doğru olması için birbirine kenetli
üç değişmez sağlanmalıdır:

1. **Modül başına tek kanonik anahtar.** Belirli bir kaynak dosya,
   kendisine hangi içe aktarma biçimiyle ulaşılırsa ulaşılsın,
   kanonikleştirme sonrasında tam olarak tek bir noktalı yolla
   adreslenebilir olmalıdır.
2. **Modül başına tek `ModuleId`.** Birden çok alt sistem aynı
   modülü çözümlemeyi bağımsız olarak istese bile, hepsi aynı
   sayısal `ModuleId` üzerinde mutabık kalmalıdır.
3. **Derleme başına tek `ModuleRegistry`.** Kayıt defterine yönelik
   birden çok *görünüm* (`Shared<RwLock<…>>` tutamaçları aracılığıyla)
   bulunabilir, ancak bunların arkasındaki durum tek bir yetkili
   kayıt olmalıdır.

Bu üçünden herhangi birinin ihlal edilmesi aynı belirti sınıfını
üretir: aynı adın ve aynı kaynak dosyanın farklı kimlikler altında
iki kez göründüğü `Conflicting export: 'X' already exported from ModuleId(Y)`
uyarıları.

## Hızlı başlangıç {#quick-start}

`core.collections.map.Map` modülünü açıkça bağlayın (`mount`) ve Verum'un kanonik modül kayıt defteri üzerinden çözümlenen kendi kendine yeten bir sözcük sayacı çalıştırın:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Üç alt sistem {#the-three-subsystems}

| Alt sistem | Sandık (Crate) | Rol |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Diskteki `.vr` dosyalarını bulur, ayrıştırır, AST'leri önbelleğe alır |
| `ModuleRegistry` | `verum_modules` | Yüklenen `ModuleInfo` ve kimlik ayırmanın sahibidir |
| `Session` | `verum_compiler` | Yetkili kayıt defteri ve kimlik ayırıcıların sahibidir |

Her derleme tek bir `Session` tarafından sabitlenir. Her yükleyici
ve her aşağı akış tüketicisi (tür çıkarımı, VBC kod üretimi,
doğrulama) oturumun tutamaçları üzerinden okur.

## Kanonikleştirme — #1 numaralı değişmezi sağlama {#canonicalisation-ensuring-invariant-1}

Aynı dosya iki noktalı yol altında görünebilir:

- Kaynakta bildirilen *mutlak* biçim:
  `module core.mesh.xds.resources;`
- Dosya sisteminden türetilen *göreli* biçim (yükleyicinin kökü
  `core/` olduğundan dosya sisteminden türetilen anahtar
  `mesh.xds.resources` olur).

Her ikisi de aynı anahtara çözümlenmelidir. `ModuleLoader` ve
`ModuleRegistry` üzerinde `cog_name` ayarlamak bunu zorunlu kılar:
ilk bölütü cog adıyla eşleşen her yol, o bölüt kırpılarak
kanonikleştirilir. `CompilationPipeline::new_core` ve `CompilationPipeline::new` her ikisi
de oturum genelindeki kayıt defteri ve oturumdan türetilen her
yükleyici üzerinde `cog_name = "core"` olarak sabitler; böylece her
yükleyici aynı kanonikleştirme kuralını görür.

## Birleşik kimlik ayırma — #2 ve #3 numaralı değişmezleri sağlama {#unified-id-allocation-ensuring-invariants-2-and-3}

Bağımsız yükleyicilerin asla çakışan kimlikler üretmemesi için
`FileId` ve `ModuleId` ayırma işlemi merkezi olarak `Session`
tarafından sahiplenilir:

- `Session` şunların sahibidir:
  - `next_file_id: Shared<AtomicU32>` — yetkili `FileId`
    ayırıcısı.
  - `ModuleId` ayırma için `ModuleRegistry::next_id: Shared<AtomicU32>`
    sahibi olan yetkili `ModuleRegistry` tutamacı.
- `ModuleLoader` ayrı `next_file_id` ve `next_module_id` sayaçları
  tutar ve `set_file_id_allocator` ile `set_module_id_allocator`
  üzerinden paylaşılan ayırıcıları kabul eder.
- `Session::create_module_loader`, oluşturduğu her yükleyiciye her
  iki paylaşılan ayırıcıyı da bağlar.
- `Session::module_id_allocator()` ve `Session::file_id_allocator()`,
  başka yerlerde oluşturulan ikincil yükleyicilere (`CompilationPipeline::new`
  içindeki `lazy_resolver` gibi) `Shared<AtomicU32>` tutamaçlarını
  verir.

Pratik kural: **bir derleme sırasında oluşturulan her
`ModuleLoader`, `session.create_module_loader()` aracılığıyla
oluşturulmalı veya her iki ayırıcıyı da ayarlayıcılar üzerinden
açıkça bağlamalıdır**. `ModuleLoader::new(path)` çağrısını tek
başına yapmak özel sayaçlar oluşturur ve #2 numaralı değişmezi ihlal
eder.

## Klon değil, tek kayıt defteri — #3 numaralı değişmez {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry`, `Session` tarafından sahiplenilen
tutamak türüyle aynı olan `Shared<parking_lot::RwLock<ModuleRegistry>>`
türündedir. `TypeChecker::set_module_registry`, kayıt defteri
içeriğini klonlamak yerine paylaşılan tutamacı klonlar (bir referans
sayımı artışı); böylece oturum üzerinden kaydedilen tembel yüklemeli
modüller anlık görüntü kayması olmadan tür denetimine hemen görünür
olur.

## Dışa aktarma tekilleştirme — diğer yarı {#export-deduplication-the-other-half}

#1–#3 değişmezleri sağlandığında, `ExportTable::add_export` doğru
biçimde tekilleştirme yapabilir. Kuralı şudur:

- Aynı ad + aynı tür + aynı `source_module` → işlem yok (yeniden
  dışa aktarma tekilleştirmesi).
- Aynı ad + biri `Module`, diğeri `Module` değil → modül olmayan
  kazanır (ör. `public module panic;` + `public mount .panic.panic;`).
- Aynı ad + `Type` ile `Function` + **aynı** `source_module` →
  tek modül içinde bir *varyant-tür ad alanı çakışması*.
  Hedefli bir tanı yayar:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Aksi hâlde → **gerçek** çakışma. Aynı ad ve türle farklı
  `source_module`, gerçekten farklı iki modülün ikisinin de aynı adı
  dışa aktardığı anlamına gelir; içe aktarıcı kapsamı belirsizliği
  gideremez. Şunu yayar:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Bu kuralın kapsamadığı durum"}

Son yan tümceyi harfi harfine okuyun: *her iki taraf da **içe aktarılan
kapsamda** aynı ada çözümlenir*. Çakışma, iki modül yalnızca aynı adı
bildirdiğinde değil, bir içe aktarıcı belirsizliğe düştüğünde
yükseltilir.

İki modülün her birinin `public type S` bildirdiği ve üçüncüsünün
ikisini de bağlamadan (mount) yalın adı kullandığı üç modüllü bir
standart kütüphane üzerinde denetlendiğinde: pişirme (bake) **sıfır**
çakışan dışa aktarma tanısı yayar ve tamamlanır. Bildirim katmanında
hiçbir şey itiraz etmez.

Bunun yerine olan şey bir katman aşağıda, tür tablosunda gerçekleşir
ve sessizdir. Bu tablo kimliği *(yalın ad, tür)* çifti üzerinde
anahtarlar — kendi tutarlılık denetimi aynı ad ve türe sahip iki
girdinin tek bir kimliği paylaşması gerektiğini belirtir — dolayısıyla
aynı adlı iki kayıt orada bir çakışma değil, iki kez kaydedilmiş tek
bir tür olur. Hangi bildirimin hayatta kalacağı türün farklı yarıları
için farklı kurallarla belirlenmiştir: kimlik son hak iddiasıyla,
alan yerleşimi ise ilk kayıtla belirlenir. Bir modül, başka bir
modülün alan sayısını yayan kendi kurucusunu alabilir.

Standart kütüphane modülleri genelinde tekrarlanan tür adlarını
incelemek için:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Örüntü, tür adının önündeki isteğe bağlı tür niteleyicilerini
(`affine`, `linear`, `unique`, `shared`) atlar, protokol ilişkili tür
bildirimlerinin (`type Item;`) hariç tutulması için `is` gerektirir
ve büyük harfle başlayan bir tür tanımlayıcısıyla eşleşir.

İki bildirimi hiçbir alan adını paylaşmayan bir çakışma, derleyicinin
bilinmeyen bir alan konumunu tahmin etmeyi reddettiği üretim
noktasında gürültülü biçimde başarısız olur. Bir alan adını paylaşan
çakışma ise sessiz alt kümedir; çünkü ad hayatta kalan yerleşimde
yanlış dizinde *mevcuttur*.

:::

## AST gezintisi geri dönüşünde gizlilik {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module`, dışa aktarma tablosu geri dönüşünde
bir modül AST'sini gezerken `Visibility::Public` kuralını zorunlu
kılar. Özel bildirimler içe aktarıcılara görünmez kalır; bu da açık
dışa aktarmalar tablosuyla eşleşir ve özel türlere yönelik geçişli
başvuruların bir içe aktarıcının kapsamına sızmasını önler.

## Değişmez özeti {#invariant-summary}

| Önlenen başarısızlık kipi | Kök neden | Zorlama mekanizması |
|---|---|---|
| Ayrı kimlikler arasında `Conflicting export: 'X' from ModuleId(N)` | Paralel kimlik ayırıcılar | Birleşik `Session` sayaçları |
| Aynı dosyanın iki kez kaydedilmesi | Kanonikleştirilmemiş cog öneki | `cog_name` kırpma |
| İçe aktarılan `type X { Y }` çözümlenirken `type not found: Y` | Özel tür görünürlüğü sızıntısı | Yalnızca genel (public) AST gezintisi |
| Tembel yükleme sonrasında tür denetleyicisinde bayat modül kümesi | Klonlanmış kayıt defteri anlık görüntüleri | Paylaşılan `RwLock<ModuleRegistry>` tutamacı |

## Genel tür adı tekilliği — varyant tablosu sözleşmesi {#public-type-name-uniqueness-variant-table-contract}

Her toplam türü örüntü eşlemesini destekleyen varyant kurucusu
tablosu nitelikli yolla değil, **yalın adla** anahtarlanır. Aynı
derleme yapılandırmasında birlikte etkin olan iki `public type Foo is …`
bildirimi, her ikisi de varyantlarını aynı `Foo` anahtarı altına
kaydeder; ikinci kayıt birincinin varyantlarını sessizce gölgeler ve
bu durum daha sonra yeniden bildirim yerinden çok uzakta çalışma
zamanında *"method `Foo.X` not found"* panikleri olarak ortaya çıkar.

Standart kütüphane çapında bir mandal (ratchet), tüm `core/`
genelinde tekilliği zorunlu kılar. Denetim `@cfg` duyarlıdır —
karşılıklı dışlayıcı `@cfg(...)` öznitelikleri (`target_os`,
`target_arch`, `runtime`) arkasındaki türler **çakışmaz** ve aynı
yalın adı paylaşabilir. cfg varyantları arasında paralel
gerçekleştirimler gerçekten gerektiğinde, her birini kendi
`@cfg(...)` özniteliğinin arkasına yerleştirin ve aynı yalın adı
yeniden kullanın.

İki gerçekleştirimin aynı kavramsal ad altında farklı türlere ihtiyaç
duyduğu durumlarda `core/` içinde kullanılan adlandırma disiplini:

  * Daha yerel / daha az kanonik olan gerçekleştirime **alan adı
    öneki** (domain prefix) ekleyin; daha geniş erişimli gerçekleştirim
    yalın adı korur. Örnek: satıcılar arası
    `core.database.common.error.DbError` `DbError` adını korur;
    `core.database.sqlite.native.l7_api.database` içindeki SQLite-yerel
    olanı `SqliteApiDbError` olur.

  * Kablo protokolleri için **satıcı öneki**: `Pg…` (Postgres),
    `My…` (MySQL). Örnek: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * sqlite-yerel türler için **katman öneki**:
    üst düzey API yüzeyi için `Sqlite…` (ör. `SqliteValue` —
    hücre türü), C-API yüzeyleri için `SqliteApi…`
    (ör. `SqliteApiValue`, `SqliteApiDbError`),
    `sqlite3_stmt_status` / sayaç türleri için `SqliteStat…`
    (ör. `SqliteStatStmtKind`).

  * İşaretçi türleri için **işlevsel sonek**: işlem kipi işaretçileri
    için `…Mode` (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Kanonik ad** daha geniş erişimli türde kalır:
    `Frame` → `core.term.render.frame` (uçbirim Katman 3'ünün
    merkezindeki TUI işleme Frame'i); `core.database.postgres.wire.frame`
    ise `PgFrame` olur.

## Ayrılmış anahtar sözcükler ve parametre adları {#reserved-keywords-and-parameter-names}

`grammar/verum.ebnf` içinde, yalnızca **3 çekirdek anahtar sözcük**
dilbilgisi genelinde koşulsuz olarak ayrılmıştır: `let`, `fn` ve `is`.

**Bağlama ve parametre konumlarında** (`let <name> = ...`, `fn f(<name>: T)`
ve örüntü bağlamaları), ayrıştırıcı (`verum_fast_parser::pattern`)
**toplam 54 anahtar sözcük belirtecini** reddeder: **3 çekirdek ayrılmış
anahtar sözcük** (`let`, `fn`, `is`) artı **51 ek anahtar sözcük**:

- **`is_reserved_keyword_token` tarafından `E071` ile reddedilen 45 ek belirteç**:
  denetim akışı anahtar sözcükleri (`if`, `else`, `match`, `for`, `while`,
  `loop`, `return`, `break`, `continue`), bildirim ve niteleyici anahtar
  sözcükleri (`type`, `mount`, `where`, `async`, `const`, `static`,
  `public`, `private`, `pub`, `unsafe`, `extern`, `ffi`, `defer`,
  `errdefer`, `try`, `throw`, `throws`, `finally`, `affine`, `linear`,
  `tensor`, `decreases`) ve sözcük çözümleyici tarafından ayrılmış
  sözcükler (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Bunlardan herhangi birini bir bağlama konumunda kullanmak hedefli bir
  tanı yayar:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **Örüntü konumunda sabit bağlayıcı olmayan anlama sahip 6 belirteç**:
  `mut`, `ref`, `true`, `false`, `self` ve `Self`.

Kalan bağlamsal anahtar sözcükler (`module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`,
`stream`, `set`, `gen`, `requires`, `ensures`, `invariant` ve kanıt
DSL anahtar sözcükleri gibi) belirsizlik yaratmadığı yerlerde bağlama
ve parametre tanımlayıcıları olarak kabul edilir. Tam anahtar sözcük
sınıflandırması için **[Başvuru → Anahtar sözcükler](/tr/docs/reference/keywords)**
belgesine bakın.

## Örüntülerde bayt dizgesi sabitleri {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` doğrudan desteklenir:
sözcük çözümleyici `TokenKind::ByteString` üretir ve örüntü ayrıştırıcısı
bunu `parse_literal_pattern` ile sabit-veya-aralık yönlendirmesinde
işler.

## Atama hedefinde akıllı işaretçi otomatik referans çözümü {#smart-pointer-auto-deref-on-assignment-target}

Akıllı işaretçi alıcıları üzerinden alan ataması (`g: MutexGuard<Inner>`
iken `g.val = 100`), alan okumalarıyla aynı otomatik referans çözümü
(auto-deref) kurallarını izler.

`assignment_target_type` işlevinin alan dalı (`crates/verum_types/src/infer/env.rs`),
istenen alana sahip bir tür görünene kadar (veya başka bir `Target` tanımlanmayana
kadar) `protocol_checker.try_find_associated_type(ty, "Target")`
aracılığıyla `Deref.Target` ilişkili tür zincirini 8 sıçrama ile
sınırlı olarak gezer. Standart kütüphanenin `Deref`/`DerefMut` protokol
bildirimleri tek doğruluk kaynağıdır — sabit kodlanmış bir akıllı
işaretçi listesi yoktur. Zincirler doğal biçimde birleşir:
`Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Protokol yöntem düzeyinde tür parametresi kapsamı {#protocol-method-level-type-param-scoping}

Şunun gibi bir protokol bildirimi:

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

bir gerçekleştirim (impl) kaydedildiğinde devrede iki jenerik katmanına
sahiptir:

- gerçekleştirim düzeyindeki parametreler (ör. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- yöntem düzeyindeki parametreler (`map` üzerindeki `B`, `F`)

İki katman aynı yazımı paylaşıyorsa (`F` yaygın bir örnektir), bunları
yapısal olarak ayrı tutmak için üç korumanın iş birliği yapması
gerekir:

1. **Protokol kaydı zamanında**, her yöntem düzeyindeki jenerik özel
   bir kapsamda taze bir `TypeVar`'a bağlanır. Bu olmadan
   `fn map<B, F>`, `Type::Var(fresh)` yerine `Type::Named("B")` /
   `Type::Named("F")` olarak indirilir — bu da daha sonra
   gerçekleştirim kapsamındaki serbest duran aynı adlı başvurulardan
   ayırt edilemez.

2. **`ProtocolMethod.type_param_names`**, yöntem düzeyindeki jenerik
   adların listesini kaydeder. Bu, protokol tanımının kendisinin
   aktarım düzeyinde kullanılmaz, ancak yöntemin imzası üzerindeki
   sonraki herhangi bir yerine koyma sırasında okunur.

3. **`lookup_all_protocol_methods`**, `substitute_type_params`
   çağrısından önce gerçekleştirim düzeyindeki `subst_map` içinden
   yöntem düzeyindeki adları budar. Bu, `Named` anahtarlı bir
   gerçekleştirim düzeyindeki bağlamanın aynı yazımdaki `Named`
   anahtarlı bir yöntem düzeyindeki başvuruyu yakalamasını önler.

`generalize_ordered` da benzer biçimde sağlamlaştırıldı: yeni bir
`generalize_with_vars` varyantı, çağırıcının hem gerçekleştirim
düzeyindeki hem de yöntem düzeyindeki `TypeVar`'lara zaten sahip
olduğu ve konumsal hizalama garantileri istediği durumlar
(`register_impl_block` gibi) için ada dayalı arama yapmadan sıralı
`TypeVar` listesini doğrudan alır.

### Konumsal hizalama yeniden sıralaması {#positional-alignment-reordering}

Bir gerçekleştirim, `for_type` tarafından bahsedilenden daha fazla
tür parametresi bildirdiğinde, fazlalıklar konumsal hizalama
yuvalarının SONRASINA yerleştirilmelidir. Örnek:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Bildirim sırası: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — yalnızca 2 yuva.
- Herhangi bir çağrı noktasında `receiver.args.len()` = 2.

Eğer `scheme.vars` bildirim sırasıyla saklanırsa, `bind_limit = 2`
`receiver.args[0]` öğesini `I` ile ve `receiver.args[1]` öğesini `B`
ile bağlar — tamamen yanlıştır: `F` yuvası atlanır ve `B` kapanış
(closure) türüyle zehirlenir. `.next()` çağrılarında `Maybe<B>` daha
sonra `Maybe<fn(Int) -> Int>` olarak ortaya çıkar ve kullanıcı kodu
yanıltıcı biçimde "expected Int, found fn(Int) -> Int" hatasıyla
başarısız olur.

Düzeltme: şema oluşturma zamanında, gerçekleştirim düzeyindeki
TypeVar'ları `for_type.free_vars()` içinde görünüp görünmediklerine
göre bölümleyin:

1. **İlk blok** — `for_type` İÇİNDEKİ gerçekleştirim TypeVar'ları,
   bildirim sırasıyla. `receiver.args` konumsal olarak buraya bağlanır.
2. **İkinci blok** — `for_type` içinde OLMAYAN gerçekleştirim
   TypeVar'ları. Serbest bırakılır; gerçek çağrı sırasındaki
   kısıtlardan / birleştirmeden (unification) çıkarılır.
3. **Üçüncü blok** — yöntem düzeyindeki TypeVar'lar (yöntemin kendi
   `<U>` parametreleri).

`impl_var_count` ilk bloğun boyutunu saklar — dolayısıyla
`bind_limit = impl_var_count` `receiver.args.len()` ile hizalanır.
`register_impl_block_inner` işlevinin hem Inherent hem de Protocol
dallarında uygulanır.

Gerileme kapsamı:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —
`once_with(|| 5).map(|x| x*10).next()` yeniden üreticisi.

## Protokol yöntemlerini çağıran akıllı işaretçi alıcıları {#smart-pointer-receivers-calling-protocol-methods}

### Yöntem çözümleme girişinde otomatik referans çözümü basamağı {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl`, yöntem aramasını çalıştırmadan önce
alıcının `Deref.Target` zincirini (8 sıçrama ile sınırlı) gezer.
Basamak, geçerli düzey yönteme sahip olur olmaz durur — bu nedenle
`mutex.lock()` hâlâ içteki `T` türüne değil `Mutex` türüne bağlanır.
Bir açma (unwrap) `Type::DynProtocol` (doğası gereği boyutsuz)
ürettiğinde, alıcı `&dyn ...` içine sarılır; çünkü dyn-protokolün
geçerli bir yöntem alıcısı olarak hizmet edebilmesi için bir
referansın arkasında yaşaması gerekir.

`type_or_dyn_has_method` yardımcısı, herhangi bir akıllı işaretçi
türünü özel durum hâline getirmeden yapısal olarak "bu tür burada
yönteme sahip mi?" sorusunu yanıtlar — doğal yöntemler tablosunu,
protokol-gerçekleştirim kümesini ve (dyn-protokol için) protokol
bildirimlerini sorgular. Sabit kodlanmış Heap/Shared/MutexGuard
listesi yoktur: basamağı tamamen standart kütüphanenin `Deref.Target`
ilişkili tür bildirimleri yönlendirir.

### Dyn-protokol yöntem araması {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` artık
`Type::DynProtocol { bounds }` türünü birinci sınıf bir alıcı olarak
işler: hiçbir somut gerçekleştirim kayıtlı olmadığında (yalın bir dyn
için her zaman olduğu gibi), yöntem imzaları doğrudan her bağlı
protokolün `ProtocolDecl.methods` yapısından sunulur. Bu,
`(&dyn Protocol).method(...)` çağrısının her zaman nasıl
yönlendirildiğini yansıtır; dyn-protokol türü artık arama yolunda
birinci sınıf bir vatandaştır.

### Tanı geri dönüşü {#diagnostic-fallback}

Doğrudan `Heap<dyn P>.method()` yönlendirmesi, basamak + basamak
sonrası çözümleme (aşağıda) aracılığıyla tamamen bağlanmıştır. Kalan
`MethodNotFound` ipucu bir güvenlik ağı olarak durur: bir yukarı akış
koşulu basamağın belirli bir çağrı noktasında yayılmasını
engellediğinde, kullanıcı sessiz bir "no method named …" yerine açık
referans çözümü geçici çözümüne bir işaretçi alır:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Normal koşullarda bu tanı artık `Heap<dyn P>` / `Shared<dyn P>` için
tetiklenmez; çıktıda görünmesi basamakta bir hataya işaret eder ve
bildirilmelidir.

### Basamak sonrası dyn-protokol çözümlemesi {#post-cascade-dyn-protocol-resolution}

Basamak `Heap<dyn P>` / `Shared<dyn P>` için `&dyn P` üzerine iner,
ancak (yalın `DynProtocol` alıcılarıyla eşleşen) **erken**
DynProtocol dalı basamaktan önce çalışır; dolayısıyla sarılmış biçimler
normalde onu kaçırırdı. **Basamak sonrası** bir çözümleme erken dalı
aynalar:

1. `recv_ty` üzerinden bir referans katmanını (`&T`, `&checked T`,
   `&unsafe T`, `Ownership<T>`) soyun.
2. Soyulan tür `Type::DynProtocol { bounds, .. }` ise `bounds`
   üzerinde yineleyin ve yöntemi
   `protocol_checker.get_method_type(protocol_name, method)` üzerinden
   sunun.
3. Argümanları tür denetiminden geçirin ve protokolün yöntem türünü
   döndürün.

Basamakla birleştiğinde bu, tüm zinciri kapatır:

```
Heap<dyn Tracer>       (alıcı)
  ↓ Deref.Target       (standart kütüphane protokolü)
dyn Tracer             (boyutsuz — basamak sarar)
  ↓ & içine sar
&dyn Tracer            (basamak çıkışı)
  ↓ referansı soy
dyn Tracer             (basamak sonrası)
  ↓ protocol_checker
Tracer.start_span      ✔ çözümlendi
```

`type_or_dyn_has_method` da benzer biçimde bir referans katmanını
soyar; böylece basamağın durma koşulu basamak sonrası çözümleyiciyle
uyuşur: `&dyn P` zaten yönteme sahipse, basamak daha fazla hedefi
boşuna gezmek yerine durur.

Gerileme kapsamı:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` üç biçimin
tamamını — `Heap<dyn P>`, `Shared<dyn P>` ve doğrudan `&dyn P` —
kapsar.
