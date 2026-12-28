---
sidebar_position: 21
title: Standart Kütüphane Halka Mimarisi
description: "Verum core/ kütüphanesinin dokuz halkalı çevrimsiz bağımlılık mimarisi, uyumlu (cohesive) halkalar, çalışma zamanı profilleri ve önceden derlenmiş .vbca arşivi."
locale: "tr"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/tr/docs/architecture/stdlib-ring-architecture"
---

# Standart Kütüphane Halka Mimarisi {#standard-library-ring-architecture}

Verum'un standart kütüphanesi tek bir katmanlı ağaçta — `core/` içinde — yaşar; `core/rings.toml` içindeki makine tarafından denetlenen bir bağımlılık yasasıyla yönetilir ve önceden gömülü bir bayt kodu arşivine (`runtime.vbca`) ile talep üzerine yüklenen bir meta veri yan dosyasına (`runtime.core_metadata`) derlenir.

`core/` içindeki her modül, Halka `0`'daki dilin ilkel söz dağarcığından Halka `5.5`'teki uzak servis entegrasyon istemcilerine kadar uzanan **dokuz sıralı halkadan** birine aittir. Yönetici yasa basittir:

> **`N` halkasındaki bir modül yalnızca `< N` halkalarına veya çevrimsiz olarak `N` halkası içine bağımlı olabilir. Yukarı yönlü kenarlar hiçbir zaman var olmaz ve açıkça bildirilen uyumlu (cohesive) halkalar dışında halka içi döngüler yasaktır.**

```verum
// Açık seçici mount bildirimleri alt halka bağımlılıklarını dürüst tutar:
// tanımlayıcı alt modülü mount etmek, Halka 2 şemsiyesi yerine Halka 0'ı hedefler.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Hızlı başlangıç {#quick-start}

Önceden derlenmiş `core/` arşivinden Halka 0 ilkellerini (`core.base`, `core.collections.list`,
`core.text.text`) tek bir çalıştırılabilir betikte birleştirin (Halka 1
`platform` katmanını — `sys`, `mem`, `target`, `sync.atomic`,
`intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — barındırır ve Halka 2
ise `core.collections` ve `core.text` şemsiyelerini sağlar):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Neden Tek Katmanlı Bir `core/` Kütüphanesi {#single-layered-core}

### Zihinsel Model {#mental-model}

Standart kütüphaneyi aynı protokollerin ve bağdaştırıcıların paket sınırları boyunca çoğaltılmasını gerektiren ayrı `core`, `alloc` ve `std` paketlerine bölmek yerine Verum, tüm kütüphaneyi `runtime.vbca` içine derlenen **tek bir birleşik `core/` cog'u** olarak düzenler. Hedefe özgü yetenek alt kümeleri, kütüphane paketlerini değiştirmek yerine derleme zamanında `@cfg(runtime = ...)` profilleri aracılığıyla seçilir.

### Çalışma Zamanı Profilleri (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profil | `@cfg` Seçicisi | Çalışma Zamanı Yapılandırması (`core.runtime`) | Yetenekler ve Hedef Kullanım Durumu |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | İş çalan (work-stealing) asenkron yürütücü, CBGR yığın (heap) ayırıcı, OS iş parçacıkları, yerel G/Ç sürücüsü (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | WASM ve kısıtlı ortamlar için tek iş parçacıklı asenkron olay döngüsü |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | Asenkron zamanlayıcı olmadan eşzamanlı engelleyici G/Ç ve iş parçacıkları |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Dinamik yığın (heap) olmadan yığıt (stack), arena ve sabit havuz ayırıcıları (`core.runtime.stack_alloc`) |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Mikrodenetleyiciler için asgari çekirdek içselleri (intrinsics), statik halka tamponları ve donanım seviyesinde panik işleyicisi |
| No-runtime | `@cfg(runtime = "none")` (ayrıca `no_runtime` modu) | `core.sys.no_runtime` | Sıfır çalışma zamanı önyüklemesiyle eşzamanlı taslaklar (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |

Varsayılan arşiv ön derlemesi sırasında `crates/verum_compiler/src/module_utils.rs`, indirgenmiş çalışma zamanlarına kapılanmış dosya alt modüllerini (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — özellikle `core/sys/embedded.vr` ve `core/sys/no_runtime.vr`) hariç tutar; böylece indirgenmiş çalışma zamanı taslakları `runtime.vbca` içindeki tam çalışma zamanı türleriyle hiçbir zaman çakışmaz. Hedef işletim sistemi ve hedef mimari kapıları (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) modül grafiğinde kalır; böylece çapraz hedef derlemesi her zaman tüm platform bildirimlerini görür.

### Özenle Seçilmiş Prelude Disiplini {#curated-prelude-discipline}

`core/mod.vr`, `core.prelude` için katı bir dahil etme yasası uygular: **bir ad prelude'a yalnızca dil grameri, tür denetleyicisi veya `@derive` onun her yerde kapsamda olmasını gerektiriyorsa girer**.

- Prelude; özenle seçilmiş `base` alt modüllerini (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, temel `iterator` protokolleri ve aralık oluşturucuları, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`'i, derleyici hedefli hata ayıklama biçimlendiricilerini (`text.format.{format_debug, format_debug_text}`) ve doğrudan Halka `0` tanımlayıcı alt modüllerinden (`collections.{list,map,set}`) mount edilen `List`, `Map`, `Set` türlerini açıkça yeniden dışa aktarır.
- Alan yardımcıları, senkronizasyon ilkelleri, matematik işlevleri ve standart `context` servisleri (`Database`, `Logger`, `Clock`, `FileSystem`) hiçbir zaman örtük olarak dışa aktarılmaz — kod, Verum'un açık bağımlılık ilkesine uyarak bunları açıkça mount eder.

---

## 2. Dokuz Halkalı Bağımlılık Yasası (`core/rings.toml`) {#nine-ring-dependency-law}

`core/` katmanlaması `core/rings.toml` içinde veri olarak bildirilir. Halkalar kesirli indeksler (`0.5`, `1.5`, `5.5`) dahil olmak üzere sayısal indeksler kullanır; çünkü bağımlılık yasası yalnızca sayısal sırayı (`ring(src) < ring(dst)`) karşılaştırır. Araya bir anlamsal sınır eklemek, mevcut halkaları yeniden numaralandırmadan tek bir TOML bölümüne mal olur.

```mermaid
flowchart BT
    R0["Halka 0 · primitive (uyumlu)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Halka 0.5 · contract<br/>context.random, base.serde"]
    R1["Halka 1 · platform (uyumlu)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Halka 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Halka 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Halka 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Halka 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Halka 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Halka 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Tam Halka Listesi {#complete-ring-roster}

`core/rings.toml` içinde bildirilen her standart kütüphane modülü ve alt modül geçersiz kılması:

| Halka | Ad | Uyumlu (Cohesive) | Bildirilen Modüller (`core/rings.toml`) | Mimari Rol |
|---|---|---|---|---|
| `0` | `primitive` | Evet (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Gramer, tür denetleyicisi, `@derive` ve prelude tarafından adlandırılan dil söz dağarcığı |
| `0.5` | `contract` | Hayır | `context.random`, `base.serde` | Platform veya G/Ç uygulaması olmadan yalnızca Halka `0`'a bağımlı saf protokol ve `context` sözleşmeleri |
| `1` | `platform` | Evet | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Donanım, hedef meta verileri, SIMD ilkelleri, sistem çağrısı, CBGR ayırıcı, bellek sıralama, süreç ortamı ve adres değeri sınırı |
| `1.5` | `byte-primitive` | Hayır | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Baytlar üzerinde saf hesaplama: özetler (digests), anahtarlı MAC'ler, entropi, sabit zamanlı işlemler, eliptik eğriler, KDF'ler, şifreler ve AEAD'ler |
| `2` | `data` | Hayır | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Taşıyıcı, biçimlendirme, serileştirme, cebirsel matematik, bayt düzeyi SIMD yardımcıları, URL ayrıştırma, kesme yardımcıları, eşzamanlı G/Ç, duvar/monoton saatler, kilitler ve değer algoritmaları |
| `3` | `runtime` | Hayır | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Yürütme servisleri: asenkron yürütücüler, görevler, kanallar, yapılandırılmış denetim, DI bağlam kapsamları, sinyal izlemeleri, gözlemlenebilirlik ve çalışma zamanı destekli matematik |
| `4` | `language-services` | Hayır | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Derleme zamanı üstprogramlama, paket bildirimleri/imzalama, kanıt çekirdeği köprüleri, doğrulama API'leri, gömülü betikleme ve tanılamalar |
| `5` | `domain` | Hayır | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Tam uygulama alt sistemleri: SQLite/Postgres/MySQL istemcileri, HTTP/TLS/QUIC ağ iletişimi, X.509/ilke güvenliği, TUI, CLI/kabuk DSL'leri, bağdaştırıcılar |
| `5.5` | `integration-client` | Hayır | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Kesinlikle `net` (Halka `5`) üzerinde oturan ağ çağrılı entegrasyon istemcileri |

:::tip{title="Yerleşim Konuyu Değil Garantiyi İzler"}
Dizin adları kullanıcıya dönük konuları yansıtırken, halka yerleşimi **bağımlılık garantilerini** yansıtır. Örneğin, `security.cipher`, `security.aead`, `security.ecc` ve `security.kdf.{hkdf,pbkdf2}` kriptografik algoritmalar oldukları için `core/security/` altında yaşarlar, ancak `net` (Halka `5`) içindeki TLS ve QUIC'in bir `net <-> security` döngüsü oluşturmadan paketleri şifreleyebilmesi için Halka `1.5`'te otururlar. Tersine, `security.x509.crl_client` ve `ocsp_client` HTTP gidiş-dönüşleri gerçekleştirdiği için `net`'in üzerinde Halka `5.5`'te otururken, çevrimdışı sertifika ayrıştırma Halka `5`'te kalır.
:::

---

## 3. Uyumlu Halkalar, `inherited_budget` ve Bildirilmiş İstisnalar {#cohesive-rings-and-enforcement}

### CI'da Mekanik Zorlama {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (`make check-rings` aracılığıyla çağrılır), `core/**/*.vr` genelindeki her `mount` deyimini ayrıştırır ve dört değişmezi zorlar:

```bash
# Halka yasasını zorla (yerleştirilmemiş modül, yukarı kenar, döngü veya bütçe aşımında sıfır olmayan çıkış)
python3 scripts/ci/check_core_rings.py

# Modüller arası tam bağımlılık sayımını yazdır
python3 scripts/ci/check_core_rings.py --census
```

1. **Tamlık (Completeness)**: `core/` altındaki her `.vr` dosyası, `core/rings.toml` içindeki en uzun bildirilen ön ek aracılığıyla bir halkaya çözümlenmelidir. Halkasını atamadan yeni bir üst düzey modül eklemek kapıyı başarısız kılar.
2. **Yukarı kenar yasağı**: `rd > rs` olacak şekilde `rs` halkasından `rd` halkasına herhangi bir `mount`, `[exceptions]` altında açıkça listelenmediği sürece başarısız olur.
3. **Halka içi çevrimsizlik**: *aynı* halkadaki iki farklı modül arasındaki kenarlar (`text -> collections`, `io -> time`) geçerli yanal yapılardır, ancak uyumlu olmayan bir halkada ayrı ayrı yerleştirilmiş iki birim arasındaki herhangi bir döngü kapıyı başarısız kılar.
4. **Tam mount görünürlüğü**:
   - **Kök mount'lar (`mount core.*;` / `mount core.{...};`)** `core/mod.vr` tarafından yeniden dışa aktarılan kesin tanımlayıcı alt modüllere genişletilir; böylece bir kök yeniden dışa aktarımı yüzlerce dosyaya yukarı yönlü bir kenar sızdıramaz.
   - **Göreli `super.` mount'lar** dosya sistemine göre çözümlenir; böylece modüller arası tırmanışlar (`mount super.super.mem.allocator.{...};` gibi) mutlak mount'larla aynı şekilde denetlenir.
   - **Büyük/küçük harfe duyarlı yol eşleştirme**, bir sembol adı bir dosya adından yalnızca büyük/küçük harf bakımından farklı olduğunda (ör. `collections.List` ve `collections/list.vr`) macOS ve Linux'un özdeş modül kenarları hesaplamasını sağlar.

### Halka `0` ve Halka `1` Neden Uyumludur {#why-ring-0-and-ring-1-are-cohesive}

Bir halka `cohesive = true` ayarını yalnızca üyeleri matematiksel veya sistemsel gereklilik nedeniyle karşılıklı bağımlı olduğunda ve döngüyü kesmenin yapay kod çoğaltmasını zorlayacağı durumlarda kullanır:

- **Halka `0` (`primitive`)**: `Maybe.ok_or` `Result`'a dönüşürken `Result.ok` geri `Maybe`'ye dönüşür; `base` ve `intrinsics` karşılıklı olarak birbirine güvenir; `base` çekirdek imzalarda `List`, `Map`, `Set` ve `Text` kullanırken `collections.list` `base.{coercion,memory,ordering}` modüllerine dayanır.
- **Halka `1` (`platform`)**: `sync.atomic` içindeki engelleyici atomikler `sys.{linux,darwin,windows}.thread` içindeki OS futex sistem çağrılarını çağırırken, `sys.windows.winsock2` Winsock başlatmasını korumak için `AtomicInt` gerektirir; `intrinsics.lowlevel` CPU yeteneklerini yoklamak için `sys.linux.auxv` okurken `sys` düşük seviyeli içseller üzerine inşa edilir; `mem` doğrudan `sys` sanal bellek sistem çağrılarını çağırır.

Döngü denetimi *yalnızca* açıkça `cohesive = true` olarak işaretlenen halkaları atlar. Diğer tüm halkalar (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) yerleştirilmiş birimleri arasında katı DAG sıralaması zorlar.

### En Uzun Ön Ek Çözümlemesi ve Dar Alt Modül Geçersiz Kılmaları {#longest-prefix-resolution-narrow-submodule-overrides}

Bir dosyanın halkası `core/rings.toml` içindeki **en uzun bildirilen ön ek** ile çözümlenir. Bu, kullanıcıya dönük tek bir dizinin birden çok halkaya temiz bir şekilde yayılmasını sağlar:

- **Aşağı çekilen geçersiz kılmalar**: `collections.{list,map,set,slice}` ve `text.{text,char,binary64}` Halka `0`'a düşerken uzmanlaşmış taşıyıcılar (`deque`, `btree`, `bloom`) ve düzenli ifadeler/biçimlendirme Halka `2`'de kalır; `sync.atomic` ve `net.addr` Halka `1`'e düşerken mutex'ler Halka `2`'de ve DNS çözümlemesi (`net.resolve`) Halka `5`'te kalır; `net.url` Halka `2`'ye düşer.
- **Yukarı çıkarılan geçersiz kılmalar**: `base.serde` Halka `0.5`'e (Halka `0` tarafından kullanılmayan serileştirme protokolleri), `base.env` Halka `1`'e (OS ortam sorguları), `simd.bytes`, `sys.interrupt` ve değer algoritmaları (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) Halka `2`'ye yükselir ve `sys.signal`, `signal` ile birlikte Halka `3`'e yükselir.

Ön ek çözümlemesi şemsiye modülleri kendi halkalarında gördüğünden, Halka `0` dosyaları yukarı yönlü bir bağımlılık getirecek olan Halka `2` şemsiyesi (`mount core.collections.List;`) yerine tanımlayıcı alt modülleri (`mount core.collections.list.List;`) içe aktarmalıdır.

### Halka `0` `inherited_budget` Kilidi {#the-ring-0-inheritedbudget-ratchet}

En uzun ön ek kalıtımı, `core/base/` veya `core/intrinsics/` içinde oluşturulan yeni bir dosyanın açık bir geçersiz kılma verilmedikçe sessizce Halka `0`'a girmesi anlamına gelir. Her ilkel dosya için basmakalıp girdiler gerektirmeden temel şişmesini önlemek amacıyla `[ring.0]` şunu bildirir:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py`, yalnızca bir üst ön eki miras alarak Halka `0`'a inen her modülü sayar (`ring.0.modules` içinde açıkça listelenen girdiler hariç). Sayı serbestçe düşebilir (ve denetleyici, azaltmaları kilitlemek için bütçenin düşürülmesini önerir); `inherited_budget` aşımı CI'ı başarısız kılar ve ya yeni dosyanın gerçek halkasına yerleştirilmesini ya da `core/rings.toml` içinde bir bütçe artışının gerekçelendirilmesini gerektirir.

### Bildirilmiş İstisnalar (`[exceptions]`) {#declared-exceptions-exceptions}

Bir kenarı her iki yöne taşımanın mimariyi bozacağı durumlarda `core/rings.toml`, `[exceptions]` altında dar kapsamlı bir girdiye izin verir. Her istisna **her denetleyici çalıştırmasında belirgin şekilde yazdırılır** (hiçbir zaman gizlenmez) ve hem alternatiflerin neden daha kötü olduğunu hem de hangi mimari değişikliğin onu emekliye ayıracağını belgelemelidir:

| Bildirilmiş İstisna | Neden | Emekliye Ayırma Yolu |
|---|---|---|
| `base.memory -> mem` | Halka `0`'daki CBGR referans denetimleri `AllocationHeader`, `HEADER_SIZE` ve `cbgr_alloc`/`cbgr_dealloc` gerektirirken, `mem` Halka `1`'deki OS `mmap` sistem çağrılarına bağımlıdır. | Sistem çağrısı içermeyen `mem/header.vr` modülünü Halka `0`'a ayırın ve ayırmayı doğrudan CBGR içselleri üzerinden bağlayın (veya saf referans doğrulamayı ayırma yardımcılarından ayırın). |
| `random.deterministic -> math.constants` | Halka `1.5`'teki Box-Muller normal örneklemesi `PI` gerektirir; `random.deterministic`'i yükseltmek Halka `2` `math.{tensor,simple}` modüllerini bozarken, `math.constants`'ı düşürmek tek bir tüketici için Halka `1`'i genişletir. | Halka `1.5` yalnızca tekdüze PRNG'lerle daraltılırsa aşkın örnekleyicileri çıkarın veya kendi kendine yeten bir sabit sağlayın. |
| `random.deterministic -> math.elementary` | Aşkın dağılımlar (`normal_01`, `exponential`, `gamma`) skaler `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` ve `floor` gerektirir. | Yukarıdaki `math.constants` ile eşleşiktir. |

---

## 4. Önceden Derlenmiş Arşiv (`.vbca` v1.2) ve Meta Veri (`VRMETA2` v51) {#precompiled-archive-and-metadata}

`core/` içindeki 53 üst düzey modülün tamamını her `verum check` veya `verum build` çağrısında kaynaktan derlemek engelleyici soğuk başlatma gecikmesi eklerdi. Bunun yerine Verum, `core/`'u araç zinciri derleme zamanında bağımsız `verum_stdlib_precompiler` ikilisi (`crates/verum_stdlib_precompiler/src/main.rs`) aracılığıyla bir kez önceden derler ve doğrulanmış çıktıları doğrudan derleyici ikilisine gömer.

### Derleme Hattı ve Katı Yayınlama Politikası {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` kasıtlı olarak gömülü arşiv taşımaz (önyükleme yumurta-tavuk döngüsünü kırarak). `verum_common::memory_budget::BudgetedAllocator` altında sıradan bir OS çalışan yığıtında çalışan `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) beş atomik aşamayı yürütür:

1. **Kaynak anlık görüntüsü ve istek doğrulaması**: eşzamanlı çalışma alanı düzenlemelerinin derlemeyi bozamaması için `core/`'un anlık görüntüsünü yalıtılmış bir hazırlık dizinine alır.
2. **Önyükleme VBC derlemesi**: derleyici özeti, hedef, doğrulama modu ve modül AST'si ile anahtarlanan isteğe bağlı kalıcı bir `.vbcm` modül bazlı önbellek kullanarak 53 üst düzey modülün tümü (artı satır içi `prelude`) üzerinde `CompilationPipeline::compile_core` çalıştırır. Herhangi bir derleme hatası yayınlamayı durdurur (`!result.errors.is_empty()` derlemeyi başarısız kılar).
3. **Arşiv geri okuması ve yan dosya üretimi**: hazırlanmış `runtime.vbca` dosyasını geri okuyup doğrular, ardından `runtime.core_metadata` (`VRMETA2\0` v51) ve `runtime.symbol_graph` (hızlı tembel arşiv aramaları için önceden taranmış işlev/sembol dizini) dosyalarını üretir.
4. **Makbuz imzalama ve atomik yayınlama**: derleme makbuzuna bir BLAKE3 içerik özeti kaydeder, hazırlanmış tüm çıktıları atomik olarak yerlerine yeniden adlandırır ve yayınlanan arşivi makbuza göre doğrular.
5. **Derleyici gömme**: `crates/verum_compiler/build.rs`, `runtime.vbca`, `runtime.core_metadata` ve `runtime.symbol_graph` dosyalarını `verum` yürütülebilir dosyasının salt okunur veri kesimine (`.rodata`) gömer.

### İletim Düzeni: `runtime.vbca` (VBCA v1.2) ve `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Arşivi v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bayt)                                                        │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): bağımsız zstd sıkıştırmalı taban VbcModule          │
│   PAGE     (tag 1): anchor_id + satır tablosu + zstd yamaları + BLAKE3  │
│                     (32B; VBCA 1.2 geri alınabilir 8B delta öngörücü    │
│                     ekler)                                              │
│   FOLLOWER (tag 2): 4 bayt sahip sayfa indeksi (özyinelemeli değil)     │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (index_offset konumunda)                                          │
│   Modül başına: name, data_offset, data_size, content_hash, dep indices │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bayt, .rodata içinde sıfır kopyalama)                        │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (kod çözmeden O(1) okunabilir)                 │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd sıkıştırmalı MetadataDirectory, < 2 ms çözülür) │
│   Shard TOC (offset, uzunluklar, BLAKE3 özeti) + tür/protokol/fn dizini │
│   + zorlama işaretçileri + varyant ctor + genel sabitler + context      │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (bitişik zstd ModuleMetadataShard çerçeveleri)        │
│   BLAKE3 ile doğrulanır, sınırlı açılır, kilitsiz önbellek (OnceLock)   │
└─────────────────────────────────────────────────────────────────────────┘
```

Her iki biçimin temel verimlilik özellikleri:

- **VBCA v1.2 paylaşılan sayfalar (`crates/verum_vbc/src/archive/compact.rs`)**: serileştirilmiş birden çok stdlib modülü, sabit havuzlarının, tür tanımlayıcılarının ve ilişkili `(FunctionId, StringId)` tablolarının büyük bölümlerini paylaşır. Bir `PAGE` çerçevesi, değişmemiş bayt aralıklarını tek bir normal `FRAME` çapasından ödünç alır (referanslar hiçbir zaman özyinelemeli değildir), bütünlüğü sondaki 32 baytlık bir BLAKE3 sayfa parmak iziyle doğrular ve VBC tablolarını ayrıştırmaya gerek kalmadan uzun ilişkili sabit dizilerine geri alınabilir 8 bayt adımlı bir delta öngörücü uygular. Arşiv başına iş parçacığı güvenli bir `PageCache`, kodu çözülmüş tabanları ve sayfaları önbelleğe alır; böylece arşivi dolaşmak aynı sayfayı hiçbir zaman iki kez açmaz.
- **Talep üzerine yüklenen `VRMETA2\0` şeması v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: başlangıç, gömülü yan dosyayı `.rodata` üzerinden sıfır kopyalamayla açar, 32 baytlık `content_hash` değerini sabit zamanda okur ve **yalnızca** `MetadataDirectory`'nin kodunu çözer (2 ms altı bütçe, sıfır modül parçası somutlaştırılır). Tür denetimi tek tek `ModuleMetadataShard` çerçevelerini talep üzerine çözer — her parçanın BLAKE3 özetini doğrular ve zstd çıktısını sınırlar (32 MiB parça tavanı, 16 MiB dizin tavanı) — her derleyici çağrısında `core/`'un gereksiz yere ayrıştırılmasını ortadan kaldırır.

---

## 5. Platform ve Çalışma Zamanı Alt Ağaç Sınırları {#platform-and-runtime-boundaries}

Platforma özgü OS arayüzleri, mimariye özgü `@llvm_only` içselleri ve indirgenmiş çalışma zamanı taslakları açık `@cfg` modül kapılarının arkasında yalıtılır; böylece taşınabilir üst halkalar hiçbir zaman OS'ye özgü bağımlılık sızdırmaz:

| Alt Ağaç | `@cfg` Kapısı | Sınır Sorumluluğu |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | `core.sys.{linux,darwin}.signal_watch` ile desteklenen sürece ait asenkron sinyal izlemeleri |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Doğrudan `syscall` / `svc #0` çekirdek ABI'si, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Desteklenen `libSystem.B.dylib` ABI'si, `kqueue`, Darwin `errno`, Mach / `ulock` iş parçacığı yönetimi |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, Windows senkronizasyon ilkelleri |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Donanım seviyesinde yığıt ayırıcı, statik halka tamponu, abort/halt panik işleyicisi |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` ve `@cfg(runtime = "embedded")` | Sıfır çalışma zamanılı eşzamanlı taslaklar (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, port G/Ç, ayrıcalıklı yazmaçlar (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, sistem yazmaçları, bellek bariyerleri, önbellek işlemleri (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` ham terminal modu (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows Console API giriş/çıkış modları ve tanıtıcı beklemeleri |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Asenkron yürütücüler için paylaşılan iş çalan / yerel görev kuyrukları |

Taşınabilir cepheler bu kapılanmış alt ağaçların hemen üzerinde oturur; böylece çağıranlar donanım veya OS yeteneklerini tek bir tekdüze API üzerinden seçer:

```verum
// core/intrinsics/lowlevel/mod.vr ve core/term/raw/mod.vr içinde kullanılan örüntü:
// platform alt ağaçları @cfg ile kapılanır, taşınabilir giriş noktaları ise temiz bir şekilde yönlendirir.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

`core.runtime.stack_alloc` (yığıt, arena ve sabit havuz ayırıcıları) modülünün kasıtlı olarak `@cfg`-kapılı **olmadığına** dikkat edin: sabit tampon ayırıcıları sıfır OS bağımlılığı taşır ve `no_heap` ile `embedded` hedeflerinin yanı sıra `full` çalışma zamanı profili altındaki deterministik gecikme kapsamlarında da eşit derecede kullanılabilir kalır.

---

## Ayrıca Bkz. {#see-also}

- [Standart Kütüphane Genel Bakışı](/tr/docs/stdlib/overview) — kullanıcıya dönük modül dizini, anlamsal tür hızlı başvuru tablosu ve adlandırma kuralları.
- [Standart Kütüphane Modül Durumu Kuralı](/tr/docs/stdlib/status-convention) — uyumluluk etiketleri (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) ve denetim kanıtı kuralları.
- [İçsel, Değer Kopyalama ve ABI Sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts) — VBC içsel dağıtımı, döndürülen referanslar, değer kopyalama, FFI bayt tamponları ve hedef üçlüsü indirme.
- [No-libc Mimarisi](/tr/docs/architecture/no-libc-architecture) — katı üretilen AOT platform sınırları ve yapıt denetimi.
- [VBC Bayt Kodu](/tr/docs/architecture/vbc-bytecode) — VBC işlem kodu aileleri ve komut kodlaması.
- [Modül Sistemi](/tr/docs/architecture/module-system) — `mount` çözümlemesi, görünürlük değiştiricileri ve cog yapısı.
