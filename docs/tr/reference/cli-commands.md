---
sidebar_position: 5
title: CLI Komutları
description: "Verum dokümantasyonu: CLI Komutları."
locale: "tr"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/tr/docs/reference/cli-commands"
---

# CLI Komutları {#cli-commands}

Eksiksiz `verum` komut referansı. Kullanım odaklı bir genel bakış için bkz.
**[Araçlar → CLI](/tr/docs/tooling/cli)**.

## Proje {#project}

### `verum new <name>` {#verum-new}

Yeni bir Verum projesi oluşturur.

Bayraklar:
- `-p, --profile <application|systems|research>` — kullanılabilir özellikleri denetleyen dil profili.
- `-t, --template <binary|library|web-api|cli-app>` — oluşturulacak proje şablonu (varsayılan `binary`).
- `--lib` — bir kütüphane projesi oluşturur (`--template library` kısaltması).
- `--vcs <git|none>` — başlatılacak sürüm denetim sistemi (varsayılan `git`).
- `--path <DIR>` — projeyi `./<name>` yerine özel bir dizinde oluşturur.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Geçerli dizinde bir Verum projesini ilklendirir.

Bayraklar:
- `-p, --profile <application|systems|research>` (zorunlu) — kullanılabilir özellikleri denetleyen dil profili.
- `-t, --template <binary|library|web-api|cli-app>` — oluşturulacak proje şablonu (varsayılan `binary`).
- `--lib` — bir kütüphane projesi oluşturur (`--template library` kısaltması).
- `--force` — mevcut bir `verum.toml` dosyasının üzerine yazar.
- `--name <NAME>` — proje adını geçersiz kılar (varsayılan: geçerli dizin adı).

### `verum deps add <name>` {#verum-deps-add}

Bir bağımlılık ekler. Bayraklar:
- `--version <version>` — sürümü sabitler.
- `--dev` — yalnızca geliştirme bağımlılığı.
- `--build` — yalnızca derleme bağımlılığı.

### `verum deps remove <name>` {#verum-deps-remove}

Bir bağımlılığı kaldırır.

Bayraklar: `--dev`, `--build` — dev/build bölümünden kaldırır.

### `verum deps update [<package>]` {#verum-deps-update}

Bağımlılıkları günceller (tümünü veya belirli birini).

### `verum deps list` {#verum-deps-list}

Bayraklar:
- `--tree` — ağaç biçiminde görüntüler.

## Derleme ve çalıştırma {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` bir projeyi veya tek bir `.vr` dosyasını derler. Geçerli projeyi derlemek için `PATH` bölümünü atlayın.

Bayraklar:
- `--profile <NAME>` — derleme profili adı.
- `--refs <managed|checked|mixed>` — referans güvenlik kipi (`managed`, `checked` veya `mixed`).
- `--release` — `--profile release` ile aynı profili seçer. Projelerde varsayılan profil `dev` olur.
- `--target <triple>` — çapraz derleme (cross-compile).
- `--target-cpu <CPU>` — Hedef işlemci modelini seçer. AVR kartı için üzerindeki mikrodenetleyiciye uygun modeli seçin, örneğin `atmega328p`.
- `--target-features <FEATURES>` — Özellikleri boşluk bırakmadan virgülle ayırın ve etkinleştirmek veya devre dışı bırakmak için başlarına `+` ya da `-` ekleyin. Değer eksiyle başlıyorsa `=` kullanın. Bu iki seçenek `[llvm].target_cpu` ve `[llvm].target_features` değerlerini birbirinden bağımsız olarak geçersiz kılar.
- `--features <list>` — özellikleri etkinleştirir.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — paralel iş sayısı.
- `--timings` — aşama bazlı zamanlama raporu.
- `--verify <strategy>` — doğrulama stratejisini geçersiz kılar
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — derleme sonrasında doğrulama yönlendirme telemetrisini yazdırır.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Bağlama yapmadan yeniden konumlandırılabilir bir nesne dosyası (`.o`) üretir. `--emit-asm`, `--emit-llvm`, `--emit-bc` veya `--emit-vbc` ile birlikte kullanılamaz.
- `--emit-asm` — Bağlama yapmadan seçili hedef için assembly kodu (`.s`) üretir.
- `-o <FILE>` / `--output <FILE>` — Yalnızca `--emit-obj` veya `--emit-asm` ile çıktı dosyasını belirtir. Girdi dosyasından farklı bir yol seçin. Göreli yollar komutu çalıştırdığınız dizinden başlar.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — Windows PE alt sistemi (`console` varsayılan veya `gui`; Windows dışı hedeflerde yoksayılır).
- `--keep-temps` — ara çıktıları korur.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Herkese açık API için belge zorunluluğu getirmek ve kod üretiminden önce tutarsızlıkları bulmak için projeyi veya tek bir `.vr` dosyasını şu seçeneklerle derleyin.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Kod | Derleme kuralı | Varsayılan | Çözüm |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Herkese açık bildirimin üstüne `///` ile açıklama ekleyin. |
| `DOC002` | `doc_integrity` | `-W` | `[Type](#Type)` gibi bir bağlantı aynı modüldeki görünür bir bildirimi benzersiz biçimde belirtmelidir. |
| `DOC003` | `doc_integrity` | `-W` | `@param` etiketinden sonra parametrenin bildirimdeki adını ve açıklamasını aynı satıra yazın. Her parametre için tek bir etiket kullanın. |
| `DOC004` | `missing_param_docs` | `-A` | Adı olan her parametre için imzadaki adı kullanarak `@param value açıklama` ekleyin. |
| `DOC005` | `doc_integrity` | `-W` | `verum,check` kod bloğundaki söz dizimini düzeltin. Ayrıştırıcı sıradan `verum` örneklerini atlar. |
| `DOC006` | `doc_integrity` | `-W` | Herkese açık her bildirime belgede benzersiz bir bağlantı hedefi atayın. |

`-A` kuralı kapatır, `-W` uyarı verir, `-D` ve `-F` ise ihlal durumunda derlemeyi durdurur. En katı ayar önceliklidir. `-D warnings` uyarıları hataya dönüştürürken `-A` ile kapatılan kuralları etkinleştirmez.

### `verum run [FILE]` {#verum-run-file}

Tek bir `.vr` dosyasını (varsayılan olarak yorumlayıcı), bir proje dizinini (yapılandırılmış `[codegen].tier`, varsayılanı `aot`) veya standart girdiden bir betiği yürütmek için `-` öğesini çalıştırır.

Bayraklar:
- `-e, --eval <EXPR>` — satır içi Verum kodunu veya bir ifadeyi doğrudan
  bellekte değerlendirir (saf ifadeler otomatik yazdırılır; çok deyimli betikler olduğu gibi çalıştırılır).
- `--interp` — Katman 0 VBC yorumlayıcısı üzerinden çalıştırır (proje katmanını geçersiz kılar).
- `--aot` — LLVM AOT aracılığıyla yerel koda derler ve çalıştırır; `--interp` ile karşılıklı dışlayıcıdır.
- `--tier <interpret|aot>` — `[codegen].tier` ayarını geçersiz kılan açık yürütme katmanı seçicisi.
- `-r, --release` — seçili yürütme katmanını değiştirmeden `release` ayarlarını uygular. Betikte açıkça belirtilen `[profile].opt-level` değeri önceliklidir.
- `--timings` — önbellek isabetleri dahil, gerçek yürütme yolunu ve geçen süreyi `stderr` akışına yazar. AOT için ölçüm yerel program başlamadan önce biter.
  Projenin kök dizininde `verum run --interp --timings .` komutunu yeniden çalıştırın.
  `ProjectCachedVbc`, yorumlayıcının önbellekteki bayt kodunu kullandığını gösterir.
  `ProjectInterpreter` ise Verum’un projeyi yeniden derlediğini gösterir.
  Sanal makinede bayt kodu önbellekten alınsa bile `stderr` üzerinde `Baseline JIT` ve ardından JSON görünür. `policy` izni, `code_bytes` üretilen bayt sayısını gösterir. `returned` normal döngü çıkışları dahil olmak üzere sanal makineye mantıksal dönüşleri sayar.
- `--allow <SCOPE>` (tekrarlanabilir) — bir betik izin yetkisi ekler (`<kind>[=<targets>]`,
  ör. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — her betik izin türünü koşulsuz olarak verir; `--deny-all` ile karşılıklı dışlayıcıdır.
- `--deny-all` — ön bilgi (frontmatter) izinleri dahil tüm betik izinlerini kaldırır; `--allow-all` ile karşılıklı dışlayıcıdır.
- `--stdin-filepath PATH` — yorumlanan stdin'i (`-`), proje içe aktarımları dahil olmak üzere diske yazmadan bu proje dosyası olarak çözümler.
- `--stdin-mode source|script` — bu stdin girişi için ayrıştırma politikası. `source`
  modül bildirimlerini ve betik üstbilgilerini korur; `script` ayrıca çıplak üst düzey deyimlere izin verir. `--stdin-filepath` gerektirir; belirtilmediğinde CLI stdin betik varsayılanını korur. İçe aktarılan dosyalar kendi kaynaklarında bildirilen kipi korur.
- `--` sonrasındaki argümanlar programa iletilir.
- `--runtime-report FILE` — sınırlı CBGR hatalarını, VBC yöntem dağıtım (method-dispatch) ölçümlerini ve eşzamansız görev sonuçlarını yazar; bir proje çalıştırmasını değil, `--interp` ve bir kaynak dosya, stdin (`-`) veya ifade (`-e`) gerektirir.
  Çıktı yeni bir dosya olmalıdır; mevcut dosyalar ve sembolik bağlantılar reddedilir.
- `--runtime-run-id ID` — `--runtime-report` için isteğe bağlı çağrı kimliği;
  aksi halde bir UUID üretilir. 1–128 ASCII harfi, rakam, `-`, `_` veya `.` kabul eder.

Çalışma zamanı raporu, gönderilen kaynak baytlarını ve CLI tarafından hazırlanan
kaynağı ayrı ayrı tanımlar. `-e` için gönderilen kaynak, üretilen `print` deyimidir.
Derleyici reddi gözlemleri erişilemez bırakır; işlemin sonlandırılması eksik bir rapor bırakabilir. Tüketiciler, raporu kullanmadan önce şemayı, çalıştırma kimliğini ve kaynak karma değerini (hash) doğrulamalıdır. Yakalama sınırları ve kaynak gezinimi için [Studio çalışma zamanı gözlemleri](../tooling/studio.md#inspect-runtime-diagnostics) bölümüne bakın. Çalışma zamanı gözlemleri, yürütülmeyen yollar için bellek güvenliğini kanıtlamaz.

### `verum check [PATH]` {#verum-check-path}

Yalnızca tür denetimi yapar.

Bayraklar:
- `--workspace` — her çalışma alanı üyesini denetler.
- `--parse-only` — sözdizimi denetiminden sonra açıkça durur.
- `--script` — seçilen giriş dosyasında üst düzey deyimlere izin verir; bir proje için veya `--workspace` ile kullanılamaz.

Olağan denetim tür analizi gerçekleştirir. `@skip`, `@test: parser` veya `@expect` gibi test çalıştırıcı yorumları derleyici denetimini değiştirmez.

Temiz proje denetimleri (`0` hata), `target/.verum-check-cache/v1.bin` (`CheckCache`) konumunda diske önbelleğe alınır; anahtar olarak derleyici ikili kimliğini, çözümlenmiş standart kütüphane kimliğini ve geçersiz kılmalarını, hedef/cfg/verify/dil seçeneklerini, manifest baytlarını ve proje ile yerel yol bağımlılığı cog'larındaki her sıralı `(module_path, physical_path, content_blake3)` değerini kapsayan bir BLAKE3 proje parmak izi kullanılır. Başarısız çalıştırmalar asla önbelleğe alınmaz; uyarılı temiz çalıştırmalar sıcak önbellek isabetlerinde serileştirilmiş tam tanılamaları yeniden oynatır. Önbelleği atlamak için `VERUM_NO_CHECK_CACHE=1` ayarlayın.

### `verum test` {#verum-test}

`tests/` ve `core-tests/` içindeki `@test`, `@property` ve `@test_case` işlevlerini bulur ve
bunları ikili dosyanın gömülü önceden derlenmiş standart kütüphane arşivine (`runtime.vbca` ve `runtime.core_metadata`) karşı çalıştırır; bitişik bir `core/` kaynak dizini gerektirmez. Katman `--interp` / `--aot` ile kontrol edilir (varsayılan: AOT; özellik testleri her zaman yorumlayıcı üzerinden yönlendirilir — bkz. **[Araçlar → Özellik testi](/tr/docs/tooling/property-testing)**).

Yalnızca `mod.vr` içeren `core/` dizinindeki `core` adlı paket için `../core-tests/` dizini de taranır.

Filtreleme:
- `--filter <STR>` — test adı üzerinde alt dize eşleşmesi.
- `--exact` — alt dize yerine tam eşleşme gerektirir.
- `--skip <PATTERN>` — adı `PATTERN` içeren testleri hariç tutar; tekrarlanabilir.
- `--include-ignored` — `@ignore` ile işaretlenenler dahil tüm testleri çalıştırır.
- `--ignored` — YALNIZCA `@ignore` ile işaretlenmiş testleri çalıştırır.
- `--list` — bulunan testleri yazdırır ve çalıştırmadan çıkar.

Katman:
- `--interp` — Katman 0 yorumlayıcısı. Birden çok test dosyası seçildiğinde Verum genellikle her dosya için ayrı bir süreç başlatır.
- `--aot` — test başına Katman 1 yerel ikili dosya (varsayılan).
- `--tier interpret|aot` — aynı seçenek, uzun biçim.

Çalışma zamanı:
- `--release`.
- `--nocapture` — stdout/stderr çıktısını bastırmaz.
- `--test-threads <N>` — Aynı durum dizinini kullanan `--interp` ve `--aot` çalıştırmaları toplam iki iş yuvasını paylaşır. Testleri sırayla çalıştırmak için `--test-threads 1` kullanın.
- `--coverage` — AOT test ikili dosyalarında işlev başına giriş sayacı kapsama (coverage) enstrümantasyonunu etkinleştirir (harici profil dışa aktarımı olmadan).

Çıktı:
- `--format pretty|terse|json|junit|tap|sarif` (varsayılan `pretty`).
  `json` NDJSON biçimindedir (test başına bir olay ve bir özet). `junit`, `tap` ve `sarif` ön yazıyı bastırır ve CI alımı için ayrıştırılabilir tek bir belge üretir.

### `verum bench` {#verum-bench}

`@bench` işlevlerini bulur ve zaman bütçesi güdümlü örnekleme (Criterion kuralı) kullanarak işlev başına zamanlamayı ölçer.

Filtreleme:
- `--filter <STR>`.

Katman:
- `--interp` / `--aot` / `--tier interpret|aot` — varsayılan AOT.
  Yorumlayıcı işlem içindedir (`fn main()` gerekmez); AOT, her `@bench` işlevi için bir sürücü ikili dosyası sentezler.

Örnekleme:
- `--warm-up-time <SECS>` (varsayılan `3.0`).
- `--measurement-time <SECS>` (varsayılan `5.0`).
- `--min-samples <N>` (varsayılan `10`).
- `--max-samples <N>` (varsayılan `100`).
- `--sample-size <N>` — sabit yineleme sayısı (zaman bütçesini geçersiz kılar).

Çıktı:
- `--format table|json|csv|markdown` (varsayılan `table`).
  Bildirilen istatistikler: medyan, ortalama, standart sapma, MAD, bootstrap %95 güven aralığı (CI), Tukey 1.5×IQR aykırı değer sayısı.

Temel değerler (Baselines):
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — mevcut çalıştırmayı kaydedilmiş temel değerle karşılaştırır.
- `--noise-threshold <PCT>` (varsayılan `2.0`) — bir gerilemenin gürültü olarak sınıflandırılacağı yüzde eşiği.

### `verum fmt` {#verum-fmt}

Bayraklar:
- `--check` — biçimlendirilmemişse hata verir (CI kipi).
- `--stdin` — kaynağı standart girdiden okur ve biçimlendirilmiş çıktıyı stdout'a yazar.
- `--stdin-filename <PATH>` — `--stdin` üzerinden okuma yapılırken tanılama için kullanılan dosya adı.
- `--threads <N>` — çok dosyalı biçimlendirme için çalışan iş parçacığı sayısı.
- `--on-parse-error <MODE>` — bir dosya ayrıştırılamadığında davranış (`fallback`, `skip` veya `error`; varsayılan `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

Verum'un statik analiz paketi. `verum.toml` içindeki `[lint]` bloğu üzerinden yapılandırılır; tam şema (kural başına önem düzeyi, profiller, dosya bazlı geçersiz kılmalar, mimari katmanlama, adlandırma kuralları ve Verum'a özgü iyileştirme / yetenek / bağlam / CBGR-katman / doğrulama politikası blokları) için bkz. **[Referans → Lint yapılandırması](/tr/docs/reference/lint-configuration)**.

Bayraklar (mevcut `--fix` / `--deny-warnings` bayraklarını genişletir):

- `--fix` — mevcut olduğu yerlerde otomatik düzeltmeleri uygular.
- `--deny-warnings` — her uyarı bir hataya dönüşür (CI kapısı).
- `--profile <NAME>` — `[lint.profiles.<NAME>]` profilini uygular. `VERUM_LINT_PROFILE` ortam değişkeniyle de seçilebilir.
- `--explain <RULE>` — kuralın dokümantasyonunu, ihlal örneklerini ve önerilen düzeltmeyi yazdırır.
- `--open` — kuralın çevrimiçi dokümantasyon sayfasını sistem tarayıcısında açar (`--explain <RULE>` gerektirir).
- `--inspect` — kaydedilmiş çalışma alanı kaynaklarını inceler ve gözden geçirilmiş düzenlemelerle revizyona bağlı bir JSON raporu yayar (standart lint bayraklarıyla karşılıklı dışlayıcıdır).
- `--list-rules` — bilinen her kuralı + kategorisini ve varsayılan önem düzeyini listeler.
- `--validate-config` — yalnızca yapılandırma yükleyicisinin doğrulayıcısını çalıştırır; 0 / sıfır dışı çıkış kodu verir. Pre-commit kancalarında kullanın.
- `--since <GIT_REF>` — yalnızca belirtilen ref'ten (`HEAD~1`, `origin/main`, `abc123`, …) bu yana değişen dosyaları denetler.
- `--severity <LEVEL>` — bu düzeyde veya daha yüksek düzeydekileri bildirir (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (varsayılan) | `human` | `json` | `sarif` | `github-actions` (`gha`) | `tap`.
- `--watch` — dosya değişikliklerinde yeniden denetler. İlk tarama çalışır, ardından izleyici dosya sistemi olaylarını debouncing ile gruplar (300 ms) ve hattı yeniden çalıştırır. Başlık satırları (`Watching for changes`, `change detected`) stderr'e gider.
- `--watch-clear` — `--watch` gibidir, ancak her yeniden çalıştırmadan önce ekranı temizler (ANSI `2J` + imleci başa alma).
- `--threads <N>` — dosya başına aşama için rayon iş parçacığı sayısı. `0` = sıralı (hata ayıklama yardımcısı). Varsayılanı mantıksal CPU sayısıdır.
- `--no-cache` — bu çalıştırma için dosya başına özet (digest) önbelleğini atlar (ayrıca `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — `target/lint-cache/` dizinini temizler ve çıkar. Eşgüçlüdür (idempotent).
- `--baseline <FILE>` — önceden kaydedilmiş bir bastırma kümesini okur; bir girdiyle eşleşen canlı sorunlar susturulur (bir sayaç satırıyla birlikte).
- `--write-baseline` — mevcut çalıştırmanın sorun kümesinin anlık görüntüsünü `.verum/lint-baseline.json` (veya `--baseline` ile geçilen yol) dosyasına yazar ve sorun sayısından bağımsız olarak 0 ile çıkar.
- `--no-baseline` — varsayılan yolda bir dosya mevcut olsa bile temel değer okuma yolunu devre dışı bırakır.
- `--max-warnings <N>` — uyarı sayısı `N` değerini aşarsa çalıştırmayı başarısız kılar (ikisi de ayarlandığında `--deny-warnings` yerine geçer; `N=0`, `--deny-warnings` ile özdeştir).
- `--new-only-since <GIT_REF>` — `--since` gibidir, ancak ek olarak `<GIT_REF>` noktasında da mevcut olan sorunları filtreler — yalnızca mevcut dal tarafından eklenen sorunları yüzeye çıkarır (`--since` ile karşılıklı dışlayıcıdır).
- `--list-groups` — her lint grubunu (`verum::correctness`, `verum::strict`, `verum::pedantic`, `verum::nursery`, `verum::deprecated`) ve her birinin içerdiği kuralları listeler.

`verum lint` için kural başına önem düzeyi geçersiz kılmaları `verum.toml` içindeki `[lint.severity]` altında veya kaynak içi `@allow` / `@warn` / `@deny` öznitelikleriyle yapılandırılır; `-D` / `-W` / `-A` / `-F` bayrakları `verum lint` yerine `verum build` derleyici lint'lerine uygulanır.

#### `--format json` ile çıktı sıralaması {#output-ordering-with-format-json}

`--format json` etkinleştirildiğinde VE `--baseline` / `--write-baseline` / `--fix` seçeneklerinden hiçbiri ayarlanmadığında, `verum lint` **akış kipinde** (streaming mode) çalışır: her dosyanın tanılamaları, o dosyanın dosya başına aşaması tamamlanır tamamlanmaz stdout'a aktarılır. Sıra deterministik değildir (iş parçacığı tamamlanma sırasına bağlıdır). Şema açısından kararlı kimlik `(rule, file, line, column)` dörtlüsüdür; sıralı bir liste gerektiren tüketiciler bu anahtarlar üzerinde sonradan sıralama yapar. Diğer biçimler (pretty / human / sarif / tap / gha) ve baseline / fix yolları mevcut sıralı düzende tek bir blok halinde arabelleğe alınır.

### `verum doc` {#verum-doc}

Komutu projenin kök dizininden çalıştırın. Belge üreticisi `src/**/*.vr` dosyalarında modül özetini `//!`, açıklamaları ise `///` veya `@doc` üzerinden okur. Bağımsız `.md` dosyalarını işlemez.

- `--format <html|markdown|md|json>` — Herkese açık API dizini ve modül sayfaları `target/doc` altına yazılır. Dizin dosyası varsayılan olarak `index.html`, her iki Markdown seçeneğinde `index.md`, JSON için `index.json` olur.
- `--document-private-items` — Özel bildirimleri de ekleyerek sonucu ayrı bir dizine, `target/doc-private` altına yazar. Yalnızca herkese açık API belgelerini yayımlayın.
- `--open` — İşlem başarıyla tamamlandığında dizini açar.
- `--no-deps` — Yalnızca geçerli projeyi dışa aktarır. Bu zaten varsayılan davranıştır.

Belge sorunları tanılama iletilerinde gösterilir. Kaynak kod ayrıştırılamazsa eksik sayfalar korunur (JSON içinde `"partial": true`) ve komut sıfırdan farklı bir çıkış kodu döndürür. Üretici örneklerde tür denetimi yapmaz ve örnekleri çalıştırmaz. Doğrulama ek açıklamaları istenen denetimi gösterir. İspat sonucunu ayrıca kontrol edin.

### `verum doc-render` {#verum-doc-render}

Otomatik makale dokümantasyonu oluşturucusu — çapraz referanslı `.vr` belgelerinden oluşan bir derlemi (teoremler, atıflar) yayınlanabilir tek bir çıktıya dönüştürür. Alt komutlar:

- `render` — derlemi tek bir belge olarak işler.
- `graph` — atıf grafiğini dışa aktarır (atıf yapan → atıf yapılan).
- `check-refs` — bozuk çapraz referansları denetler ve askıda kalan herhangi bir atıfta **sıfır dışı çıkış** verir (CI dostu).

Ortak bayraklar: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Bayraklar:
- `--all` — yalnızca `target/` değil, önbellekleri de temizler.

### `verum watch [COMMAND]` {#verum-watch-command}

Kaynak değişikliklerini izler ve bir projeyi yeniden derler (`build`, `test`, `run`) veya tek başına bir `.vr` betiğini yeniden çalıştırır. `COMMAND` varsayılan olarak `build` değerindedir. `--` sonrasındaki argümanlar izlenen betiğe iletilir.

Bayraklar:
- `--clear` — her çalıştırmadan önce terminali temizler.
- `--aot` — izlenen betiği yorumlayıcı yerine Katman 1 AOT ile derler ve çalıştırır.

## Doğrulama {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Belirtilen dosya üzerinde (veya `FILE` atlandığında tüm proje üzerinde) biçimsel doğrulama hattını çalıştırır. Ayrıca bkz.
**[Doğrulama → CLI iş akışı](/tr/docs/verification/cli-workflow)**.

**Strateji**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Varsayılan `proof`**.
  (`runtime` yalnızca çalışma zamanı denetimlerini çalıştırır; `thorough` döngü
  değişmezlerini ve sonlanma ölçütlerini zorunlu kılar; `certified` SMT öncesinde
  kanıt çekirdeği oluşumunu yeniden denetler; `compare` çalışma zamanı ile kanıt
  maliyetini karşılaştırır; `cubical` ve `dependent` özel taktik hatlarını
  etkinleştirir.)
- `--solver <auto|portfolio|capability>` — varsayılan `auto`.
  Doğrulama yönlendirme kipini seçer (`auto`, paralel `portfolio` veya `capability` yönlendirmesi). Bilinmeyen değerler kabul edilen değerler listesiyle hata verir.
- `--timeout <SECONDS>` — temel çözücü zaman aşımı (varsayılan `120`).
  Stratejiye özgü çarpanlar uygulanır: `fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — `Certified` stratejisi kanıt izlerini dışa aktardığında tercih edilen kanıt sertifikası biçimi (`verum-native | canonical | alethe`). Varsayılan `verum-native`. Yalnızca sertifika dışa aktarımını etkiler; bir yükümlülüğü hangi dahili motorun kapattığını değiştirmez.

**Kapsam**:
- `--function <NAME>` — tek bir işlevi doğrular.
- `--diff <GIT_REF>` — yalnızca verilen ref'ten (`HEAD~1`, `main`, `origin/main`, `abc123`, …) bu yana kaynağı değişmiş işlevleri doğrular.
  CI için idealdir: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — `verum.toml` içinden adlandırılmış bir `[verify.profiles.<NAME>]` profili uygular. CLI bayrakları yine profile göre önceliklidir; profil ise üst düzey `[verify]` bloğuna göre önceliklidir.

**Bütçe ve önbellek**:
- `--budget <DURATION>` — proje zaman bütçesini ayarlar (`120s`, `2m`, `1h` veya saniye cinsinden bir sayı). `FILE` ile birlikte kullanıldığında CLI uyarı verir ve bütçeyi yoksayar.
- `--cache` — disk üzerindeki kanıt önbelleğini doldurur ve okur (varsayılan konumu `.verum/verify-cache`).
- `--closure-cache` — teorem başına kapanış karması (closure-hash) artımlı doğrulama önbelleğini etkinleştirir (varsayılan kök `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — kapanış önbelleği kök dizinini geçersiz kılar (`--closure-cache` seçeneğini ima eder).
- `--distributed-cache <URL>` — paylaşılan bir önbelleği duyurur, ör. `s3://bucket/path` veya `redis://host/`. Çalıştırmalar arasında CI kanıt yeniden kullanımı için bağlanmıştır.
- `--ladder` — `@verify(strategy)` yükümlülüklerini tipli doğrulama merdiveni dağıtıcısı üzerinden yönlendirir ve teorem başına kararlar üretir (`Closed`, `Open`, `DispatchPending`, `Timeout`).
  Bildirilen stratejilerden biri `thorough` veya `certified` ise bekleyen teorem `pending_strict` sayacına yalnızca bir kez eklenir. `totals` içinde `dispatch_pending` sayısı `pending_strict` değerini içerir. `hard_failures` pozitifse çıkış kodu `105` olur. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — `--ladder` için çıktı biçimi (varsayılan `plain`).

**Profilleme**:
- `--profile` — analizin, kanıt hazırlamanın ve doğrulamanın her birinin ne kadar süre aldığını gösterir.
- `--profile-obligation` — `--profile` seçeneğini etkinleştirir ve başarısız denemeler dahil en yavaş on denetime kadar listeler.
- `--export <PATH>` — `--profile` seçeneğini etkinleştirir ve bir JSON raporu kaydeder. Tek bir dosya için `verum verify src/main.vr --export report.json` kullanın.
  Proje raporu her dosyanın sonucunu `files[].status` alanında gösterir. İspat stratejisi `mode` alanında yer alır. `mode` değeri `compare` ise strateji `comparison_strategy` alanındadır. Karşılaştırma olmadan `--mode runtime` ile proje denetlenirken CLI düz metin üretir ve `--budget` ile `--export` seçeneklerini yok sayar.
  Bir teorem için `counterexample` kullanmadan önce `status` alanını okuyun. `timeout` zaman bütçesinin tükendiği, `interrupted` çözücünün durdurulduğu ve `inconclusive` denetimin hedefe karar veremediği anlamına gelir. `failed` karşı-örnek içermiyorsa kanıtın neden açık kaldığını görmek için `diagnostic` alanını okuyun. Yalnızca raporlanan bir model, denetlenecek girdiler sağlar.

**Hata ayıklama**:
- `--dump-smt <DIR>` — üretilen her SMT-LIB sorgusunu yükümlülük başına bir dosya olacak şekilde (`<function>-<idx>.smt2`) döker. Doğrulayıcı yine de çalışır; döküm alma bir yan etkidir. Dökümü alınan bir sorguyu `--check-smt-formula` ile yeniden oynatın.
- `--check-smt-formula <SMT_FILE>` — doğrulayıcıyı atlar, ham bir SMT-LIB 2 dosyasını yapılandırılmış çözücüye gönderir ve `sat | unsat | unknown` yazdırır. Konumsal `FILE` ile uyumsuzdur.
- `--solver-protocol` — her çözücü gönderim/alımını stderr'e kaydeder (`[→]` / `[←]` ön ekiyle). Çapraz çözücü tuhaflıklarını teşhis etmek için kullanışlıdır.
- `--show-cost` — SMT yükümlülüğü maliyet modelini yazdırır.
- Bir proje için `--compare-modes`, kanıt doğrulamasını tek başına denetimle karşılaştırır.

**Etkileşimli / tümleştirme**:
- `--interactive` — yükümlülükler arasında teker teker ilerler.
- `--interactive-tactic` — Ltac2 tarzı taktik REPL'i; hedefi yazdırır + satır başına bir taktik kabul eder.
- `--lsp-mode` — tanılamaları stdout üzerinde satır sonuyla ayrılmış JSON LSP `Diagnostic` nesneleri olarak yayar (insan okunabilir raporu bastırır). `verum verify` komutunu JSON-RPC üzerinden borulayan IDE tümleştirmeleri için.

### `verum analyze` {#verum-analyze}

Bir statik analiz paketi çalıştırır.

Bayraklar:
- `--escape` — CBGR kaçış analizi.
- `--context` — yetenek bağlam analizi.
- `--refinement` — iyileştirme türü analizi.
- `--all` — hepsini çalıştırır.

### `verum audit` {#verum-audit}

Çok kipli güven sınırı denetçisi — açık bayraklarla kapılanmış birçok ortogonal denetim için tek komut. Varsayılan kip (bayrak olmadan) **bağımlılık bildirimleri** + **teorem başına coord denetimi** çalıştırır.

Bayraklar (belirli denetim kipleri; birini seçin):
- `--framework-axioms` — çerçeve başına gruplanmış her `@framework(name, "citation")` işaretçisini numaralandırır. Hatalı biçimlendirilmiş işaretçilerde sıfır dışı çıkış verir.
- `--kernel-rules` — `verum_kernel` tarafından gerçekleştirilen 38 çekirdek çıkarım kuralını yazdırır (denetçi odaklı TCB numaralandırması: 9 Yapısal, 6 Kübik, 4 İyileştirme, 3 Bölüm, 3 Tümevarımlı, 2 SMT/Aksiyom, 11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  kanıt çıktılarını yeniden denetler, çekirdek sağlamlık (soundness) kapsamını inceler ve kayıtlı güven uzantılarını raporlar.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — dışa aktarılan çıktıları yapılandırılmış harici kanıtlayıcılara karşı yeniden oynatır.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  sertifika kararlarını bağımsız denetleyici uygulamaları arasında karşılaştırır.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  kod üretimi geçiş onayını, yansıma kulesi (reflection-tower) düzeylerini, ATS-V mimari doğrulamalarını, çerçeveler arası köprü doğrulamalarını inceler veya birleşik denetim paketini yayar.
- `--dependent-theorems <AXIOM>` — geçişli kanıtı `<AXIOM>` aksiyomuna dayanan her teoremi listeler.
- `--epsilon` — ε-ilkeliğine göre gruplanmış her `@enact(epsilon = …)` işaretçisini listeler (`--framework-axioms` ile ikili).
- `--coord` — teorem başına `(Framework, ν, τ)` MSFS koordinatı (varsayılan olarak açık; `--no-coord` çıplak `audit` komutunun varsayılan coord geçişini devre dışı bırakır).
- `--accessibility` — `@accessibility(λ)` ek açıklaması olmayan `@enact` / `EpsilonOf` işaretçileri (Diakrisis Axi-4 kapanış denetimi).
- `--hygiene` — tanınan her öz-gönderimli yüzey biçimini ortaya çıkaran danışmanlık denetimi.
- `--hygiene-strict` — ham `self` için her üst düzey serbest işlev gövdesini dolaşan katı zorlama; yöntem olmayan işlevler `self` bağlayamaz. `E_HYGIENE_UNFACTORED_SELF` ihlallerinde sıfır dışı çıkış verir.
- `--owl2-classify` — OWL 2 sınıflandırma denetimi (alt sınıf kapanışı + döngü / ayrıklık ihlalleri).
- `--framework-conflicts` — bilinen uyumsuz çerçeve çiftleri (`uip ⊥ univalence` vb.) — herhangi bir çakışmada sıfır dışı çıkış verir.
- `--round-trip` — teorem başına 108.T gidiş-dönüş durumu (`Decidable` / `SemiDecidable` / `Undecidable`).
- `--coherent` — teorem başına `@verify(coherent*)` α-cert ⟺ ε-cert karşılık durumu.
- `--proof-honesty` — [kanıt gövdesi envanteri](../verification/proof-honesty.md).
  Bildirim şekillerini, tek uygulama hedeflerini ve dosya tanılamalarını raporlar.
  Makine tarafından okunabilir rapor için `--format json` kullanın. Ayrıştırma veya kaynak denetimleri bir dosyayı reddederse komut hata ile çıkar.
- `--framework-soundness` — aksiyom başına K-FwAx sınıflandırması (`sound` / `trivial-placeholder`). Denetim zamanında çekirdek tarafındaki `SubsingletonRegime.ClosedPropositionOnly` kapısını yansıtır.
- `--coord-consistency` — teorem başına (Fw, ν, τ) supremum değişmezi (`consistent` / `verify-lift` / `missing-framework`). Denetim zamanında çekirdek tarafındaki `check_coord_cite` denetimini yansıtır ve herhangi bir `missing-framework` ihlalinde sıfır dışı çıkış verir.

Ortak bayraklar:
- `--details` — bildirim başına tam ayrıntılar.
- `--direct-only` — geçişli bağımlılıkları atlar.
- `--no-coord` — varsayılan olarak açık olan teorem başına coord denetimini devre dışı bırakır.
- `--format <plain|json>` — varsayılan `plain`. `json`, CI zorlaması için kararlı şemalı çıktıdır (ör. bir PR yeni bir çerçeve-aksiyom bağımlılığı eklerse derlemeyi başarısız kılmak için).

Her denetim kipi `--format json` ile çağrıldığında şuralardan birini yayar:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`.

Bireysel denetimlerle ilgili ayrıntılar için:
- [Kanıt dürüstlüğü denetimi](/tr/docs/verification/proof-honesty)
- [Coord tutarlılığı + çerçeve sağlamlığı](/tr/docs/verification/coord-consistency-audit)
- [MSFS koordinatı](/tr/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Doğrulama araç zincirini tanılar — bağlı arka uçlar, gelişmiş yetenek matrisi (enterpolasyon, sentez, abduksiyon) ve önerilen özellik etkinleştirmeleri. Kullanıcı koduna dokunmaz.

Bayraklar: `--json`.

### `verum smt-stats` {#verum-smt-stats}

En son doğrulama oturumundan yönlendirme istatistiklerini okur.

Bayraklar:
- `--json`.
- `--reset` — yazdırdıktan sonra istatistikleri temizler.

## Kanıt araçları {#proof-tooling}

Kanıt hattı komutları, çekirdek tarafından denetlenebilir sertifikalar (`.vproof`), taktik betikleri ve doğrulama önbelleği üzerinde çalışır. Tümü aşağıdaki komut başına listelerde atlanan genel `--verbose` / `--quiet` / `--color <auto|always|never>` bayraklarını kabul eder.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Bir `.vr` kaynak dosyasındaki teoremleri çekirdek tarafından denetlenebilir `.vproof` sertifikalarına işler (elaborate).

Bayraklar:
- `--output-dir <DIR>` — yayılan `.vproof` dosyaları için çıktı dizini (varsayılan: `<source-dir>/elaborated/`).
- `--allow-empty` — sıfır sertifika üretildiğinde bile (tüm teoremler atlandığında) 0 ile çıkar. Bu bayrak olmadan tümünün atlandığı bir çalıştırma hatadır: boş bir başarı, bağlanmamış bir kapıdan ayırt edilemez ve CI'da geçer olarak okunur.

### `verum check-proof <FILE>` {#verum-check-proof}

Bir `.vproof` kanıt sertifikasını çekirdek aracılığıyla yeniden doğrular.

Bayraklar:
- `--meta-mode` — evren yükseltme (universe-lift) yeniden denetimi: çekirdeği her `Universe(n)` öğesini `Universe(n + 1)` olarak yorumlayarak yeniden çalıştırır; yani kanıt kesinlikle daha güçlü bir evrende yeniden oynatılır. Kapalı bir sertifika yalnızca ve yalnızca daha yüksek bir yükseltmede kabul ediyorsa lift 0'da kabul etmelidir (evren kümülatifliği); bir uyuşmazlık ya bir kaydırma uygulama hatasını ya da kanıt yapısında sağlam olmayan bir evren kimliği bağımlılığını gösterir. Yayınlamadan önce bir doğruluk denetimi olarak kullanışlıdır.
- `--meta-lift <LIFT>` — açık yükseltme düzeyi (`--meta-mode`, `--meta-lift 1` değeridir; `--meta-lift 0`, varsayılan çalıştırmayla özdeştir).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Odaklanılmış bir hedef için kanıt yükümlülüğü önerileri taslağı oluşturur.

Bayraklar:
- `--theorem <THEOREM>` — teorem adı (tanılama etiketleme ve geçmiş ilişkilendirme için kullanılır).
- `--goal <GOAL>` — odaklanılmış hedefin önerme gösterimi; çok satırlı hedefler için `--goal -` ile stdin üzerinden aktarın.
- `--lemma <NAME:::SIGNATURE>` — kapsamdaki bir lemma (tekrarlanabilir).
- `--max <MAX>` — maksimum öneri sayısı (varsayılan 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Başarısız olan bir kanıt için başarısızlık türüne göre anahtarlanmış onarımlar önerir.

Bayraklar:
- `--kind <KIND>` — başarısızlık türü etiketi.
- `--field <KEY=VALUE>` — türe özgü yapılandırılmış alanlar (tekrarlanabilir); zorunlu anahtarlar türe göre değişir ve eksik bir zorunlu anahtar, anahtarın adını belirten bir `InvalidArgument` hatası olarak yüzeye çıkar.
- `--max <MAX>` (varsayılan 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

Adım adım taktik geri bildirimli canlı kanıt REPL'i. Alt komutlar:

- `batch` — REPL komutlarını bir dosyadan (`--commands`) ve/veya CLI sırasında birleştirilmiş tekrarlanan `--cmd` bayraklarından etkileşimsiz olarak çalıştırır.
- `tree` — bir dizi taktik uygular ve ortaya çıkan kanıt ağacını Graphviz DOT olarak yayar (`dot -Tsvg` için uygundur); herhangi bir çekirdek reddinde sıfır dışı çıkış verir.

### `verum tactic <COMMAND>` {#verum-tactic}

Taktik birleştirici kataloğu yüzeyi. Alt komutlar:

- `list` — tek satırlık anlambilim özetiyle kurallı katalogdaki her birleştirici.
- `explain` — tek bir birleştirici için tam yapılandırılmış belge.
- `laws` — kurallı cebirsel yasa envanteri.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

LCF tarzı başarısızlıkta kapalı (fail-closed) LLM taktik önericisi — öneriler yalnızca çekirdek denetimi yoluyla kabul edilir, asla doğrudan güvenilmez. Alt komutlar: `propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT sertifikası incelemesi ve bağdaştırıcı raporları. Yapısal inceleme, mantıksal kanıt yeniden oynatma değildir; bkz. [desteklenen davranış](/tr/docs/tooling/cert-replay). Alt komutlar: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Kapanış karması (closure-hash) artımlı doğrulama önbelleği. Alt komutlar:

- `stat` — özet istatistikler: girdiler, boyut, isabet oranı.
- `list` — önbelleğe alınmış her teorem adı.
- `get` — tek bir kayıt (parmak izi + karar).
- `clear` — her önbellek girdisini kaldırır (eşgüçlüdür).
- `decide` — önbelleği yoklar: verilen parmak izi için Skip / Recheck bildirir.

### `verum cubical <COMMAND>` {#verum-cubical}

Kübik / HoTT ilkel kataloğu. Alt komutlar:

- `primitives` — tek satırlık anlambilim özetiyle her ilkel; `--category` seçeneği `identity` / `path_ops` / `induction` / `transport` / `composition` / `glue` / `universe` değerlerinden birine filtreler.
- `explain` — tek bir ilkel için tam yapılandırılmış belge.
- `rules` — her hesaplama / indirgeme kuralı.
- `face` — bir yüz formülünü ayrıştırır + doğrular (ör. `i = 0 ∧ j = 1`).

## Profilleme {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Bir kaynak dosyayı veya mevcut cog'u denetler ve derleyici tarafından gerçekleştirilen işi raporlar. Bölüm bayrakları verilmediğinde komut tüm kullanılabilir bölümleri içerir.

| Seçenek | Rapordaki kanıt |
| --- | --- |
| `--cpu`, `--compilation` | Denetim ve zamanlama kaydeden bireysel derleyici aşamaları için geçen duvar saati süresi. |
| `--memory` | Derleyici tarafından kaydedilen referans katmanları ve kaynaktan işlev başına CBGR maliyet tahminleri. JSON raporu model varsayımlarını içerir. |
| `--cache` | Derleyicinin CBGR analiz önbelleğinde tutulan girdi sayısı. |
| `--all` | Tek denetimden üç bölümün tümü. |
| `--functions a,b` | İşlev tahminlerini tam yalın veya nitelikli ada göre filtreler. Derleyici zamanlamaları ve katman sayıları tam denetimi kapsar. |
| `--hot-threshold PCT`, `--suggest` | Modellenmiş CBGR ek yükü eşiğe ulaşan işlevleri işaretler. Varsayılan yüzde beştir. |
| `--precision us`, `--precision ns` | Geçen süreyi mikrosaniye veya nanosaniye cinsinden görüntüler. |
| `--json`, `-o PATH` | Stdout üzerine tek bir JSON belgesi yayar veya raporu belirtilen dosyaya yazar. Seçenekler birleştirilebilir. |

Proje kipi, olağan proje denetiminin bir parçası olarak içe aktarımları ve kurulu bağımlılıkları denetler. Bir denetim hatası başarısızlıkla çıkar. Programın yürütülmesini ölçmek için bir kıyaslama (benchmark) kullanın.

## Dokümantasyon ve tanılamalar {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Bir hata kodu için genişletilmiş açıklamayı yazdırır (ör. `E0312` veya ön ek olmadan `0312`).

Bayraklar: `--no-color`.

### `verum info` {#verum-info}

Derleyici bilgisi.

Bayraklar:
- `--features` — etkinleştirilmiş derleme özellikleri.
- `--llvm` — LLVM sürümü / özellikleri.
- `--all`.

### `verum diagnose` {#verum-diagnose}

`verum` çökme bildiricisi tarafından yakalanan çökme raporlarını (panikler + ölümcül sinyaller, `~/.verum/crashes/` altında kalıcı olarak saklanır) inceler ve dışa aktarır. Tam biçim, sansürleme politikası ve saklama kuralları için bkz. **[Araçlar → Çökme tanılamaları](/tr/docs/tooling/diagnostics)**.

`VERUM_HOME` geçersiz kılmadığı sürece tüm alt komutlar `~/.verum/crashes/` konumundan okur.

#### `verum diagnose list` {#verum-diagnose-list}

En yenisi başta olmak üzere son raporları listeler.

Bayraklar:
- `--limit <N>` (varsayılan 20) — gösterilen girdi sayısını sınırlar.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Tek bir raporu stdout'a yazdırır. Varsayılanı en son rapordur.

Bayraklar:
- `REPORT` — bir `.log` veya `.json` dosyasının yolu.
- `--json` — insan okunabilir günlük yerine yapılandırılmış biçimi yazdırır.
- `--scrub-paths` — yazdırılan çıktıda `$HOME` yerine `~` ve mevcut kullanıcı adı yerine `<user>` koyar. Disk üzerindeki rapor değiştirilmez.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Son raporları (eşleştirilmiş `.log` + `.json`) bir soruna eklemeye uygun tek bir `.tar.gz` dosyası halinde paketler.

Bayraklar:
- `-o, --output <path>` (varsayılan `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (varsayılan 5).
- `--scrub-paths` — arşive konulan her dosyayı temizler. `~/.verum/crashes/` içindeki asıllara dokunulmaz.

#### `verum diagnose submit` {#verum-diagnose-submit}

`gh` CLI aracılığıyla en son raporlarla yeni bir GitHub sorunu (issue) açar. Yüklemeden önce yollar her zaman temizlenir; kullanıcının elle ekleyebilmesi için paket yolu yazdırılır (`gh` CLI sorun oluşturma sırasında dosya eklerini kabul etmez).

Bayraklar:
- `--repo <owner/name>` (varsayılan `verum-lang/verum`).
- `--recent <N>` (varsayılan 3).
- `--dry-run` — `gh` komutunu çalıştırmadan yazdırır.

`gh auth login` gerektirir. `gh` kurulu değilse açık bir hatayla çıkar.

#### `verum diagnose env` {#verum-diagnose-env}

Bildiricinin kurulum sırasında yakaladığı derleme/ana makine ortamı anlık görüntüsünü yazdırır — `verum` sürümü, git SHA, derleme profili, hedef üçlüsü (target triple), `rustc --version`, OS, mimari, CPU çekirdek sayısı.

Bayraklar: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Çökme dizinindeki her raporu siler.

Bayraklar:
- `--yes` — onayı atlar.

## Hizmetler {#services}

### `verum lsp` {#verum-lsp}

Dil sunucusu.

Bayraklar:
- `--transport <stdio|socket>` (varsayılan `stdio`).
- `--port <N>` (`socket` için gereklidir).
- Dil özelliği geçersiz kılmaları.

İstemci `initializationOptions.verumStdlibSource` değerini `true` olarak ayarlayabilir. SDK eşleşen kaynakları içeriyorsa ve sunucu `capabilities.experimental.verumStdlibSource` desteğini bildiriyorsa tanıma gitme ve Peek önizlemesi salt okunur bir `verum-stdlib://<id>/core/…` belgesi açabilir. Metni almak için sunucunun döndürdüğü URI’yi değiştirmeden `verum/stdlibSource` isteğine iletin.

### `verum dap` {#verum-dap}

Hata ayıklama bağdaştırıcısı.

Bayraklar: `lsp` ile aynı biçimde.

## Etkileşimli {#interactive}

### `verum repl` {#verum-repl}

Bayraklar:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (takma ad `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Grafiksel çalışma alanını yerel olarak veya uzak bir geliştirme, derleme ya da GPU düğümünde açar. `WORKSPACE` varsayılan olarak geçerli dizindir (`.`).

Bayraklar:
- `--host <IP_OR_HOST>` — bağlanacak arayüz IP'si veya ana makine adı (varsayılan `127.0.0.1`; ayrıca `VERUM_STUDIO_HOST`). Uzak düğüm barındırma için `0.0.0.0`, `::` veya belirli bir LAN / WireGuard / Tailscale IP'si kullanın.
- `--port <PORT>` — TCP dinleme bağlantı noktası (`0` kullanılabilir bir geçici bağlantı noktası seçer).
- `--public-origin <ORIGIN>` (tekrarlanabilir) — ters vekil (reverse-proxy) barındırma için açık genel kaynak(lar) (ör. `https://studio.node1.example.com`; ayrıca virgülle ayrılmış `VERUM_STUDIO_PUBLIC_ORIGIN`). İzin verilen `Host` ve `Origin` üstbilgilerini sabitler.
- `--token <TOKEN>` — isteğe bağlı önceden paylaşılan Bearer oturum belirteci (`>= 24` yazdırılabilir boşluk dışı karakter; ayrıca `VERUM_STUDIO_TOKEN`). Atlandığında Studio başlangıçta yeni bir 256 bitlik CSPRNG belirteci üretir.
- `--codex <PATH>` / `--agy <PATH>` — yerel Codex veya Antigravity CLI yürütülebilir dosyalarını seçer.
- `--proof <PATH>` — `verum-source-replay` kaynak kanıt işçisini seçer.

`--public-origin` olmadan bir joker adrese (`0.0.0.0` veya `::`) bağlandığında Studio, tarayıcının `Origin` ana makinesinin ve bağlantı noktasının `Host` ile eşleşmesini gerektirir. Studio bağlı dinleyicisinde düz HTTP sunar; Studio'yu loopback dışına açarken TLS'i bir HTTPS ters vekil sunucusu, WireGuard/Tailscale veya SSH bağlantı noktası yönlendirmesi üzerinden sonlandırın.

Bkz. **[Verum Studio](/tr/studio)** ve **[Studio Başvuru Kılavuzu](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Kalıcı VBC önbelleğini görüntüler ve yönetir. Betikler ve yerel projeler aynı dizinde ayrı kayıtlar
kullanır. Varsayılan olarak `$HOME/.verum/script-cache` dizini kullanılır. Her alt komutta
`--root <DIR>` ile başka bir dizin seçebilirsiniz.

Yerel bir projenin dış bağımlılığı yoksa ve ayarları ortam değişkenleriyle değiştirilmemişse
yorumlayıcı, önceki denetimin hatasız ve uyarısız tamamlanması koşuluyla bayt kodunu yeniden
kullanabilir. Verum önce proje bildiriminin, kaynak dosya listesinin ve dosya içeriklerinin
değişmediğini doğrular.

Alt komutlar:
- `path` — çözümlenmiş önbellek kök dizinini yazdırır.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — önbelleğe alınmış girdileri görüntüler (sınırsız için `--limit 0`; `--json` NDJSON yayar).
- `clear [-y|--yes]` — önbellekteki her girdiyi siler (`--yes` onayı atlar).
- `gc [--max-size BYTES] [--dry-run]` — toplam boyut en fazla `--max-size` olana kadar en son erişilenlerden en eskiye doğru girdileri çıkarır (`K`/`M`/`G` ikili soneklerini destekler; varsayılan `256M`).
- `show <KEY>` — 64 karakterlik BLAKE3 onaltılık anahtar veya herhangi bir benzersiz ön ek (en az 4 onaltılık karakter) ile tek bir girdinin üst verisini görüntüler.

### `verum serve --agent` {#verum-serve-agent}

`Content-Length` çerçevelemeli JSON-RPC kullanarak stdio üzerinden makineye dönük Ajan Protokolünü (Agent Protocol) sunar (`stdout` yalnızca protokol çerçeveleri yayar).

### `verum hooks <COMMAND>` {#verum-hooks}

Mevcut depo için Verum sahipliğindeki git kancalarını (hooks) yönetir.

Alt komutlar:
- `install` — `verum lint --since HEAD --severity error` ve `verum fmt --check` çalıştıran `.git/hooks/pre-commit` kancasını kurar.
- `uninstall` — Verum tarafından yönetilen pre-commit kancasını kaldırır (yönetilmeyen kancaları silmeyi reddeder).
- `status` — bir kancanın kurulu olup olmadığını ve Verum tarafından yönetilip yönetilmediğini raporlar.

## Tanılamalar, eşlik ve mimari {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Araç zinciri kurulum sağlık denetimi çalıştırır.

Bayraklar:
- `--json` — insan okunabilir çıktı yerine denetim başına bir NDJSON nesnesi yayar.
- `--strict` — hatalarda olduğu gibi uyarılarda da sıfır dışı çıkış verir.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

`.vr` dosyasını önce VBC yorumlayıcısıyla, ardından LLVM AOT ile çalıştırır. `3` kodu bir hata, doğrulanamayan bir yürütme yolu veya `stdout` baytlarında bir fark olduğunu gösterir.

Bayraklar:
- `--json` — makine tarafından okunabilir bir eşlik raporu yayar.

### `verum inspect <BINARY>` {#verum-inspect}

Kaynak dosyaları gerektirmeden derlenmiş bir Verum AOT ikili dosyasına gömülü ATS-V `Shape` manifestini okur.

Bayraklar:
- `--json` — ham manifest JSON'unu yazdırır.

### `verum arch <COMMAND>` {#verum-arch}

ATS-V Mimari Tür Sistemi işlemleri.

Alt komutlar:
- `query` — çıkarılan geçişli yetenek yüzeyini, `@arch_module` sabitlemesini ve iki yönlü yargıyı inceler (`--json` makine sözleşmesini yayar).
- `explain` — bir cog için yapılandırılmış `Shape` verilerini, anti-pattern bulgularını ve önerileri çıktı olarak verir.
- `catalog` — kurallı anti-pattern kodlarını (`ATS-V-AP-NNN`) listeler.
- `check` — bir `.vr` dosyasını ayrıştırır, `@arch_module(...)` özniteliklerini çıkarır, anti-pattern kataloğunu çalıştırır ve ihlalleri raporlar.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Biçimsel doğrulama kıyaslama paketlerini kanıt sistemleri genelinde çalıştırır ve karşılaştırır.

Alt komutlar:
- `run` — paketi tek bir sisteme karşı yürütür ve ham sonuçları yayar.
- `compare` — birden fazla sistem genelinde çalıştırır (`--system` hedefleri filtreler) ve bir karşılaştırma matrisi yayar.
- `metrics` — desteklenen metrikleri ve `higher_is_better` yönlerini listeler.

## Paketleme {#packaging}

### `verum package publish` {#verum-package-publish}

Kayıt defterine (registry) yayımlar.

Bayraklar:
- `--dry-run`.
- `--allow-dirty` — işlenmemiş (uncommitted) değişikliklerle yayımlar.

### `verum package search <query>` {#verum-package-search}

Bayraklar: `--limit <N>` (varsayılan 10).

### `verum package install <name>` {#verum-package-install}

Bayraklar: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Yerel bir cog'u bir `.vbca` arşivine önceden derler — standart kütüphanenin kendisinin hazırlandığı genel kayıt hattının aynısı cog'unuza uygulanır. Cog adı ve sürümü için `Verum.toml` dosyasını okur, kaynak ağacını dolaşır ve arşivi kurallı kayıt defteri yolu olan `target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` konumuna yazar. Önceden derlenmiş bir cog dağıtmak, biçimi ve bildirim üst verileri tüketen araç zinciriyle uyumlu olduğunda tüketicilerin kaynağını yeniden derlemeyi atlamasını sağlar.

Derleyici bilinmeyen arşivlenmiş alan görünürlüğü, belirsiz dize kimliği veya eksik çağrılabilir bildirim yetkisi bildirirse, bildiren cog'u geçerli araç zincirini kullanarak `verum cog precompile --cog-dir <DIR>` ile yeniden derleyin. Kaynak dizini `Verum.toml` içermelidir. Yeniden derleme, geçerli şema için derleyici üst veri önbelleklerini de yeniden oluşturur. Sürüm üstbilgilerini düzenlemek eksik alan politikalarını, kaynak tür denklemlerini veya yakalama sahipliğini kurtaramaz. Bkz. [arşiv uyumluluğu](/tr/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Bayraklar:
- `--cog-dir <DIR>` — `Verum.toml` içeren cog dizini (varsayılan: geçerli dizin).
- `--out <FILE>` — çıktı `.vbca` yolunu geçersiz kılar.
- `--target <TRIPLE>` — derlenecek hedef üçlüsü (varsayılan: ana makine).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Kayıt defterinden dağıtılan bir `.vbca` arşivinin, kaynağının yeni bir yerel ön derlemesiyle **bayt düzeyinde özdeş** olduğunu doğrular — bir yeniden üretilebilirlik / kurcalama denetimi. Üç kip:

- **Yerel:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Uzak:** `<name>@<version> [--registry <URL>]` — kayıt defterinden hem kaynak tarball'unu hem de referans arşivini getirir, yerel olarak önceden derler ve bayt düzeyinde karşılaştırır.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Cog dağıtım kayıt defteri işlemleri.

Alt komutlar: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Standart kütüphane `.vbca` arşivi ve yerel SDK kaynak yönetimi. Olağan `verum build`, `verum run` ve `verum test` komutları bitişik bir `core/` kaynak ağacı gerektirmeden doğrudan ikili dosyanın gömülü önceden derlenmiş arşivini kullanır; yerel SDK kaynak ağacı yalnızca kaynak dolaşan araçlar (`verum audit`, LSP tanıma gitme, hata ayıklayıcı adım adım ilerleme) için gereklidir.

Alt komutlar:
- `check` — adlandırılmış standart kütüphane modüllerini seçilen hedefin bildirimlerine karşı tür denetiminden geçirir.
- `precompile` — `core/` dizinini bir `.vbca` arşivine önceden derler (varsayılan `target/precompiled-stdlib/runtime.vbca`; `--stdlib-path` ile kaynağı geçersiz kılın).
- `install` — eşleşen stdlib SDK kaynak ağacını kaynak dolaşan araçlar (`verum audit`, LSP, hata ayıklayıcı) için `~/.verum/sdk-<blake3-prefix>/core/` konumuna kurar.
- `verify` — disk üzerindeki SDK blake3 özetini çalışan derleyicinin gömülü arşiv ön ekine karşı yeniden hesaplar ve uyuşmazlık durumunda sıfır dışı çıkış verir.
- `list` — `~/.verum/` altındaki kurulu Verum SDK ağaçlarını listeler ve çalışan ikili dosyayla eşleşeni işaretler.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Bir `.vbc` / `.vbca` arşiv üstbilgisini veya bayt kodu yükünü inceler.

Bayraklar:
- `--raw` — betikleme için tek satırlık `key=value` çıktısı yayar.
- `--dump-fn <SUBSTRING>` — adı `<SUBSTRING>` içeren her işlev için bayt kodunu döker.
- `--string <ID>` — bir dize tablosu tanımlayıcısını (örneğin bir `CallM` yöntem seçicisini) adına çözümler.

### `verum tree` {#verum-tree}

Bağımlılık ağacı.

Bayraklar:
- `--duplicates`.
- `--depth <N>`.

## Çalışma alanı {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Her çalışma alanı üyesinde bir komut çalıştırır.

## Yapılandırma {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` komut satırı seçeneklerini uyguladıktan sonra `verum.toml` dosyasını doğrular. `-Z codegen.debug_info=<MODE>` ile yapılan değişikliği de dikkate alarak açıkça belirtilen `debug_info` değerini gösterir. Değer belirtilmemişse `[profile.dev].debug` ayarına göre `true` için `line` ve `false` için `none` gösterir. JSON alanının adı `features.codegen.debug_info` olur.

Bayraklar:
- `--json` — makine tarafından okunabilir çıktı (sürümler arasında kararlı şema).
- `-Z key=val` — desteklenen bir dil özelliği ayarını geçersiz kılar.
- `--tier interpret|aot` — katmanı geçersiz kılmanın etkisini önizler.
- Diğer tüm dil özelliği geçersiz kılmalarına (`--cbgr MODE`, `--scheduler`, `--no-cubical`, `--no-refinement`, …) uyulur.

### `verum config validate` {#verum-config-validate}

`verum.toml` dosyasını derleme yapmadan doğrular. Başarıda 0, geçersiz değerlerde tanılama ile (enum yazım hataları için "bunu mu demek istediniz" önerileri dahil) sıfır dışı çıkış verir.

Bayraklar:
- `-Z key=val` ve dil özelliği geçersiz kılmaları — doğrulama birleştirilmiş etkin yapılandırmaya karşı çalışır, dolayısıyla CLI bayraklarından gelen desteklenmeyen birleşimler de yakalanır.

## Kanıt dışa aktarımı {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Tek bir kaynak dosya için sürümlenmiş tipli IR (`typed-ir`) veya bir proje için OWL 2 işlevsel sözdizimi ontolojisi (`owl2-fs`) dışa aktarır. Harici kanıt asistanı hedefleri (`dedukti`, `coq`, `lean`, `agda`, `metamath`), birebir ifade koruyan kanıt çevirisi mevcut olmadığından çıktı dosyaları oluşturulmadan veya değiştirilmeden önce tanınır ve reddedilir.

`verum export-proofs`, aynı biçim kısıtlamalarına ve kanıt hedefi reddine sahip bir `verum export` takma adıdır — bkz. [Kanıt dışa aktarımı](../verification/proof-export.md) ve [Doğrulama CLI iş akışı](../verification/cli-workflow.md).

Bayraklar:
- `--to <FORMAT>` — `typed-ir` (sürümlenmiş tipli AST) veya `owl2-fs` (ontoloji).
- `[FILE]` — `typed-ir` için zorunlu kaynak dosya; `owl2-fs` tarafından kullanılmaz.
- `-o <PATH>` / `--output <PATH>` — çıktı dosya yolu (varsayılan: `typed-ir` için `<source>.vtir`, `owl2-fs` için `certificates/owl2-fs/export.ofn`).
- `--with-provenance` — `<output>.provenance.json` konumunda bir ontoloji köken (provenance) yan dosyası yayar (denetlenmiş bir teorem değil kaynak ilişkilendirmesi kaydeder; `typed-ir` tarafından kullanılmaz).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

`verum export` komutunun içeri aktarım karşılığı — teorem ifadelerini başka bir kanıt sisteminden Verum'a *çeker*. `coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` veya `hol` sistemlerinden bir kaynak dosyayı ayrıştırır ve bulduğu bildirimleri işler.

Bayraklar:
- `--from <SYSTEM>` — kaynak sistem (yukarıdaki listeye bakın).
- `--out <PATH>` — işlenen çıktıyı stdout yerine bir dosyaya yazar.
- `--format <FORMAT>` — `skeleton` (varsayılan — `.vr` kaynağı yayar), `json` (araçlar için yapılandırılmış yük) veya `summary` (insan okunabilir liste).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Bir bilgi tabanı biçimini Verum türlerine içe aktarır. Desteklenen kaynak biçimi **OWL 2** işlevsel sözdizimidir (`--from owl2-fs`, ayrıca `ofn` olarak da yazılır); içe aktarıcı, ontolojinin sınıflarını ve ilişkilerini Verum bildirimleri olarak modelleyen bir `.vr` dosyası (varsayılan `<input>.vr`, `-o/--output` ile geçersiz kılınabilir) yayar.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Projede `@extract` / `@extract_witness` / `@extract_contract` işaretçilerini dolaşır ve `<DIR>/<decl>.<ext>` konumunda (varsayılan `extracted/`) hedef başına program dosyaları (Verum, OCaml, Lean veya Coq) yayar.

Bu, harici kanıtlayıcılar için *kanıt sertifikaları* yayan `verum export` komutundan ayrı olarak *program* çıkarımıdır (Curry-Howard hesaplama içeriği).

Bayraklar:
- `[FILE]` — isteğe bağlı açık `.vr` girdisi. Belirtilmezse manifest dizini altındaki tüm `.vr` dosyaları taranır.
- `--output <DIR>` — çıktı dizini (varsayılan `extracted/`).

Davranış:
- Her işaretçi hedef başına bir dosya yayar. Birden fazla `@extract(<target>)` özniteliği taşıyan bir bildirim hedef başına bir dosya üretir.
- Herhangi bir `@extract*` özniteliğindeki `realize="<fn_name>"` anahtar sözcüğü gövde sentezini kısa devre yapar ve adlandırılmış yerel işleve yetki devreden ince bir sarmalayıcı yayar — doğrulanmış bir yüzeyi bir çalışma zamanı içsel işlevine (intrinsic) bağlamak için kullanışlıdır.

Tam kılavuz için bkz. **[Doğrulama → Program çıkarımı](/tr/docs/verification/program-extraction)**.

### `verum completions <SHELL>` {#verum-completions}

Kabuk tamamlama betikleri oluşturur.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Kabuklar: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Sürüm {#version}

### `verum version` {#verum-version}

Bayraklar: `--verbose`.

Ayrıntılı çıktı gömülü Git revizyonunu ve kirli (dirty) durumunu, Unix saniyesi cinsinden derleme zaman damgasını, gerçek Rust derleyici sürümünü ve hedef üçlüsünü içerir. Bunlar çökme raporlarında kullanılan aynı uygulama sahipliğindeki değerlerdir. Git içermeyen kaynak derlemeleri revizyon ve kirli durum için `unknown` bildirir.

## Dil özelliği geçersiz kılmaları {#language-feature-overrides}

Kod derleyen veya denetleyen tüm komutlar (`build`, `run`, `check`, `test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`, `config show`, `config validate`) aynı dil özelliği geçersiz kılma kümesini kabul eder:

:::caution{title="verum verify bunlardan biri değildir"}
`verum verify` derleme özelliği geçersiz kılma bayraklarını kabul etmez —
`verum verify --tier interpret file.vr` komutu `error: unexpected
argument '--tier' found` hatasıyla çıkar. Bunun yerine kendi doğrulama eksenini taşır (`--mode`, `--solver`, `--timeout`, `--budget`); bkz.
[Doğrulama → CLI iş akışı](../verification/cli-workflow.md).
:::

**Üst düzey bayraklar:**

| Bayrak | verum.toml karşılığı |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Genel kaçış kapısı:**

```
-Z <section>.<field>=<value>
```

Manifest içindeki herhangi bir noktalı yol (ör. `-Z types.cubical=false`, `-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Öncelik sırası** (düşük → yüksek): varsayılanlar < `verum.toml` < üst düzey bayraklar < `-Z` geçersiz kılmaları.

Geçersiz `-Z` anahtarları tüm geçerli ön ekleri listeleyen açıklayıcı bir hata üretir. Yazım hataları "bunu mu demek istediniz" önerilerini tetikler.

## Ortam değişkenleri {#environment-variables}

```
VERUM_HOME                  # araç zinciri kökü (varsayılan ~/.verum)
VERUM_LOG                   # günlük düzeyi (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # paket yayımlama için bearer belirteci
VERUM_NO_CHECK_CACHE        # verum check kalıcı CheckCache önbelleğini atlamak için 1 yapın
VERUM_STUDIO_HOST           # verum studio / verum-studio için varsayılan --host
VERUM_STUDIO_PUBLIC_ORIGIN  # Studio ters vekilleri için virgülle ayrılmış --public-origin listesi
VERUM_STUDIO_TOKEN          # önceden paylaşılan Studio oturum belirteci (>= 24 karakter)
```

SMT yönlendirme telemetrisi bir ortam değişkeni yerine `verum build --smt-stats`
veya `verum.toml` içindeki `[verify].enable_telemetry` / `[verify].persist_stats`
aracılığıyla yapılandırılır.

`verum package publish`, kimlik bilgileri dosyasından önce `VERUM_REGISTRY_TOKEN` değişkenini okur. Kimlik doğrulama ve yayımlama gereksinimleri için bkz. [Cog paketleri](/tr/docs/tooling/cog-packages#publishing).

## Ayrıca bkz. {#see-also}

- **[Araçlar → CLI](/tr/docs/tooling/cli)** — kullanım odaklı genel bakış.
- **[Doğrulama → aşamalı doğrulama](/tr/docs/verification/gradual-verification)** — `verify --mode` stratejileri.
- **[Mimari → SMT tümleştirmesi](/tr/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` iç yapısı.
