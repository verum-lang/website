---
sidebar_position: 1
title: CLI
description: "Verum dokümantasyonu: CLI."
locale: "tr"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/tr/docs/tooling/cli"
---

# `verum` — Komut satırı arayüzü {#verum-command-line-interface}

`verum` ikili dosyası kendi kendine yeterlidir: derleyici, yorumlayıcı,
bağlayıcı, paket yöneticisi, LSP sunucusu ve biçimlendirici tek bir çalıştırılabilir
dosyada bir aradadır. Aşağıdaki alt komutları sunar.

## Hızlı başlangıç — görevden komuta {#task-to-command}

| Amaç | Komut |
|---|---|
| Yeni bir proje oluşturma | `verum new my_app` (veya `--template cli-app` / `web-api` / `library`) |
| Tek bir `.vr` dosyasını hızlıca çalıştırma (Katman 0 yorumlayıcı) | `verum run --interp src/main.vr` |
| İkili dosya derlemeden tür denetimi yapma | `verum check` |
| İyileştirmeleri ve sözleşmeleri SMT ile doğrulama | `verum verify` (varsayılan olarak `--mode proof`) |
| `tests/` altındaki birim ve özellik testlerini çalıştırma | `verum test` (veya `verum test --interp --filter <substr>`) |
| Eniyilenmiş yerel AOT ikili dosyası derleme (Katman 1) | `verum build --release` |
| CI içinde kodu biçimlendirme ve lint denetimi yapma | `verum fmt --check && verum lint --deny-warnings` |
| Görsel Studio IDE'yi başlatma | `verum studio` |

### Çalıştırılabilir CLI hedefi {#runnable-cli-target}

`verum check`, `verum run --interp`, `verum build` ve `verum test` komutlarını duman testinden geçirmek için bu dosyayı `src/main.vr` olarak kaydedin (veya doğrudan `verum run --interp` komutuna verin):

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Proje yaşam döngüsü {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Derleme, çalıştırma, test {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` varsayılan olarak yorumlayıcıyı kullanır. Bir projeyi
`verum run` veya `verum run ./my-project` ile çalıştırmak, bildirim dosyasındaki
varsayılanı `"aot"` olan `[codegen].tier` ayarını kullanır. Arka ucu açıkça
seçmek için `--interp` veya `--aot` geçirin; `--tier interpret` ve `--tier aot`
eşdeğer adlandırılmış seçicilerdir. `--release`, seçilen arka ucu geçersiz
kılmadan derleme ayarlarını değiştirir. Öncelik sırası ve yapılandırma için
[çalıştırma kipleri](/tr/docs/architecture/runtime-tiers#selecting-the-execution-mode)
bölümüne bakın.

Açıkça yorumlanan bir dosya, derleyici önbelleğe alınmış bayt kodunu yeniden
kullandığında bile kendi giriş noktasını seçer. Bir projedeki birden fazla modül
`main` bildiriyorsa, çalıştırılacak olanı içeren dosyayı belirtin.
[Giriş noktaları](/tr/docs/getting-started/project-structure#entry-points)
bölümüne bakın.

### Betik çağırma {#script-invocation}

**Tek dosyalık betikler**, çevreleyen bir `fn main()` olmadan üst düzey
deyimleri etkinleştirmek için bir `#!` shebang satırı veya satır içi `// /// script`
meta veri bloğu kullanır. Yalın `verum file.vr` (`run` alt komutu olmadan) ve
`./file.vr` doğrudan çalıştırması 0. baytta bir `#!` shebang gerektirir ve
varsayılan olarak yorumlayıcıyı kullanır. Bir betiği yerel koda derlemek için
`verum run --aot file.vr` kullanın (veya `// /// script` ön bilgisinde
`[profile] tier = 1` ayarlayın); betik başlığı yine de betik ayrıştırmayı
etkinleştirir. Hızlı tek satırlık komutlar ve kabuk ardışık düzenleri için
`verum -e '<code_or_expr>'` kullanın veya kaynağı `verum -` komutuna yönlendirin.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # İS düzeyinde shebang çalıştırma (önce chmod +x)
$ verum hello.vr                # yalın çağırma, `run` yok (#! gerektirir)
$ verum -e '21 * 2'             # satır içi ifade (42 değerini otomatik yazdırır)
$ echo 'print(42);' | verum -   # standart girdiden betik
```

Shebang içermeyen bir `.vr` dosyası açık `verum run` biçimini kullanmalıdır —
yalın kısayol, `verum run` komutuna işaret eden uygulanabilir bir uyarı
gösterir. Tam sözleşme, ön bilgi şeması ve çıkış kodu yayılımı
**[Başlangıç → Betik kipi](/tr/docs/getting-started/script-mode)**
sayfasında yer alır.

#### İzin bayrakları {#permission-flags}

Bir betik için izin bayrakları ayarlamak üzere açık `verum run` biçimini
kullanın. Bu bayraklar ön bilgi bildirimlerini genişletir:

```bash
verum run --allow=<scope>[=<target>] script.vr  # tek bir izin ekle
verum run --allow-all script.vr               # evrensel izin kümesi
verum run --deny-all script.vr                # boş izin kümesi
```

`--allow` tekrarlanabilir: `--allow=net=api.example.com:443
--allow=fs:read=./data` her ikisini de yükler. `--allow-all` ve
`--deny-all` birbirini dışlar ve tekrarlanan `--allow` bayraklarını
geçersiz kılar.

Yalın `verum script.vr ...` çağırmalarında dosyadan sonraki argümanlar
betiğe geçirilir. Çalıştırıcı bayraklarını ayarlarken `verum run` kullanın.

Açık izin bayrakları, ön bilgi olmadan bile bir ilke yükler. Açık boş izin
dizileri ve `--deny-all` zorunlu kılınan boş izinleri seçer; hem bildirimlerin
hem de bayrakların atlanması eski kısıtlamasız çalıştırmayı korur. İzin kipi ve
izinler VBC (Verum bayt kodu) ve AOT önbellek kimliklerine katkıda bulunur.

Dosya sistemi `fs:read` ve `fs:write` izinleri sözlüksel yol normalleştirmesiyle
ayrı ayrı uygulanır, `env` izinleri okumaları, yazmaları ve `env.vars()`
numaralandırmasını denetler, `net` izinleri ise `*.domain` joker alt alan
adlarını destekler. Çalışma zamanı sınır tablosunun dışındaki sınıflandırılmamış
ham FFI sembolleri hâlâ FFI kapısını atlar ve bu çalışma zamanı denetimleri
güvenilmeyen kod için İS düzeyinde yalıtımın yerini tutmaz.
[Betik izinleri ve uygulama sınırları](/tr/docs/getting-started/script-mode#enforcement-limits)
bölümüne bakın.

`verum test` ve `verum bench` geliştiriciye dönük test yüzeyini oluşturur —
bütünleşik küçültmeli (shrinking) özellik tabanlı testler, parametreli testler,
deterministik tohum yeniden oynatma, CI çıktı biçimleri (JUnit / TAP / SARIF) ve
Criterion tarzı zaman bütçeli kıyaslamalar. Tam kılavuz için
**[Araçlar → Test etme](/tr/docs/tooling/testing)**, PBT derinlemesine incelemesi
için **[Araçlar → Özellik testi](/tr/docs/tooling/property-testing)** sayfalarına
bakın.

## Standart kütüphane derlemesi {#standard-library-compilation}

Geliştirme sırasında tekil modülleri denetlemek için tam nitelikli dosya-modül
adlarını geçirin. Derleyici, içe aktarımları tam hedef seçili kaynak ağacına
göre çözer ve adlandırılan modüllerin gövdelerini tür denetiminden geçirir.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Varsayılan olarak denetim konak platformu kullanır. Farklı bir platform için
`@cfg` tarafından etkinleştirilen bildirimleri ve işlev gövdelerini seçmek için
`--target` kullanın. Örneğin, macOS üzerinde Linux kaynaklarını denetleyebilirsiniz.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Hedef tarafından hariç tutulan bir modül denetimden geçemez. Kaynak denetimleri
bir arşiv yayımlamaz veya hedef kodu çalıştırmaz.

Her modülü denetleyip arşivi ve meta verilerini üretmek için tam derlemeyi
çalıştırın.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N`, bağımsız kaynak kabul çalışanlarının sayısını sınırlar. Sıralı
kabul için `1` kullanın; derleyicinin kullanılabilir paralellik varsayılanını
kullanmak için seçeneği atlayın. Sıfır ve tam sayı olmayan değerler reddedilir.
Çalışan bütçesi her derleme aşamasını paralelleştirmez. Her çalışan kendi
çıkarım durumuna sahipken, bildirimler değişmez bir proje anlık görüntüsü
aracılığıyla paylaşılır. Kaynak tanılamaları özgün sıralarını korur ve seçili
kaynak ağacındaki dosyaları işaret eder. Bir yöntem başarısız olduğunda, derleyici
aynı implementasyon bloğundaki diğer etkin yöntemleri denetlemeye devam eder.
Her tanılama, kendisine neden olan yöntemi işaret eder.

Birden fazla modül aynı ilgili kaynak aralığını bildirdiğinde, hata özeti
dosyasını, satırını, varsa tanılama kodunu ve etkilenen modül sayısını listeler.
Örneğin, birden fazla alan erişim hatası aynı görünürlük bildirimine işaret
edebilir. Her tekil hata yine de derleyicinin reddettiği kullanımı tanımlar.

Herhangi bir kaynak kabul hatası arşiv yayımını engeller. Başarılı bir üretim
çağrısı arşivi, tür meta verilerini, sembol grafiğini ve doğrulama makbuzunu
yazar. Sağlandığında `--target`, arşiv üreticisinin derleme hedefiyle
eşleşmelidir.

`Modules with unavailable operations`, derleyicinin kullanılamayan bir içsel
işlev veya meta-işlev bulduğu farklı kaynak modüllerini sayar. Bir arşiv üyesi
birden fazla kaynak modülü içerebilir. Derleme, sıfır olmayan bir sayıyla da
arşivi yayımlayabilir. Bildirilen bir işleme ulaşmak bir panik tetikler.

`--verbose` ile `verum stdlib precompile`, yayımlamadan sonra standart hataya
bir rapor satırı yazar. Sondaki boşluk dahil olmak üzere `[stdlib-unavailable] `
ön ekini kaldırın ve satırın geri kalanını JSON olarak ayrıştırın.
`affected_modules` alanı yukarıdaki sayıyı verir. `operations` içindeki her girdi
kaynak `module` bilgisini, kaynak dosyasındaki sıfır tabanlı bayt `offset`
değerini, çevreleyen `function` (veya `<top-level>`) adını ve `operation`
değerini tanımlar. Boş bir dizi, derleyicinin bu derlemede böyle bir konum
bulmadığı anlamına gelir. Kullandığı kod yollarını denetlemek için projeyi
çalıştırın.

Rust araç zincirini derlerken, otomatik stdlib derlemesini denetlemek için
`VERUM_PRECOMPILE_THREADS` ortam değişkenini aynı pozitif çalışan sayısına
ayarlayın. Bu zamanlama ayarı, bayat bir arşivi geçerli kılmaz veya herhangi
bir anlamsal denetimi devre dışı bırakmaz.

## Mimari sorgular ve katman özdeşliği {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # bu kod ne yapabilir?
verum diff-tiers FILE [--json]        # her iki katman bu konuda hemfikir mi?
```

**`verum arch query`**, ATS-V-2'nin önce-çıkarım disiplininin makineye dönük
sorusunu yanıtlar: modülün *çıkarılan* yetenek yüzeyi (satır çözümlü ve geçişli —
bir yardımcının `Network` yeteneği çağrı grafiği aracılığıyla modül yüzeyine
ulaşır ve bağlanan çağrılanlar modül sınırları boyunca çözülür), bildirildiyse
`@arch_module` *sabitlemesi* ve aralarındaki iki yönlü yargı — **yetki aşımları**
(kod sabitlemeyi aşar) ve **ölü haklar** (sabitlenmiş, hiç kullanılmamış).
İşlev başına özetler açık satır değişkenlerini (yetenek taşıyan adlandırılmış
parametreler) taşır ve çözülmemiş yerel çağrılar *tahmin edilmez, doğrudan
yüzeye çıkarılır*. `--json`, kodlama ajanlarının sor → yama uygula → fark al
döngüsünde tükettiği yalnızca eklemeli makine şemasını üretir; her atom kendi
kökenini taşır (`computed` veya dış sabitlemeler ve protokol `@max_shape`
bildirimleri için atıf kaynağı).

**`verum diff-tiers`** programı iki kez çalıştırır. Aynı girdileri kullanın ve yazma işlemlerini birbirinden ayırın. Yalnızca her iki yürütme yolu da doğrulanırsa, iki süreç de `0` koduyla biterse ve `stdout` bayt bayt eşleşirse sonuç `identical` olur. Aksi durumda komut `DIVERGENT` sonucunu ve `3` kodunu döndürür. `--json` raporunda neden `reason` alanında, her çalıştırmanın izlediği yol ise `route` alanında yer alır. Çıktılar farklıysa rapor ilk farklı satırı ve bayt cinsinden konumu gösterir.

## İkili biçim bildirimleri {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # bu ikili dosya ne yapabileceğini iddia ediyor?
```

Her AOT ikili dosyası bir **biçim bildirimi** (shape manifest) gömer: şema
sürümünü, derleyen araç zincirini ve derleyicinin yargıladığı biçimiyle
programın yetenek yüzeyini (sabitlenmiş ve çıkarılmış) taşıyan sihirli etiketli
bir JSON bloğu. `verum inspect` bunu **derleyici olmadan** — her yerdeki
herhangi bir Verum ikili dosyasından — geri okur; böylece dağıtılmış bir yapay
nesne, derlenmesinden yıllar sonra bile "ne yapabilirsin?" sorusunu
yanıtlayabilir. Verum olmayan bir ikili dosya tahmin yürütülmeden bir tanılama
ile reddedilir (çıkış 1).

## Doğrulama ve analiz {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` iş birliği yapan iki motor çalıştırır: hızlı bir metin tarama yolu
(20 kural — Rust alışkanlıkları, eksik bağlam bildirimleri, CBGR sıcak yolları, …)
ve AST güdümlü bir yol (kanıtı yapısal olan iyileştirme türü ve diğer Verum'a
özgü kurallar). Yerleşik kural kümesi için **[Başvuru → Lint kuralları](/tr/docs/reference/lint-rules)**,
tasarım için **[Mimari → Lint motoru](/tr/docs/architecture/lint-engine)** ve
pre-commit / CI / geçiş tarifleri için **[Tarifler → Linter tarifleri](/tr/docs/cookbook/linter-recipes)**
sayfalarına bakın.

Doğrulama kipleri, **[Doğrulama → kademeli doğrulama](/tr/docs/verification/gradual-verification)**
sayfasında belgelenen stratejilerle eşleşir.

### Denetim alt komutları — `verum audit` {#audit-subcommands}

`verum audit`, proje genelindeki güven sınırı aracıdır. Dokuz bant hâlinde
düzenlenmiş **52 kapı** (51 bireysel kapı ve `--bundle` toplayıcısı) ile
birlikte kapı değiştiricilerini (`--no-coord`, `--docker`, `--backend` ve
`--strict`) sunar. Her kapı hem insan
tarafından okunabilir hem de yapılandırılmış JSON çıktısı üretir
(`target/audit-reports/*.json` altında); JSON arşivleme kullanımı için
`schema_version` ile sabitlenmiştir. Yüklem düzeyinde biçimselleştirme için
[Doğrulama → sağlamlık kapıları](../verification/soundness-gates.md) sayfasına;
iş akışı için [ATS-V → denetim protokolü](../architecture-types/audit-protocol.md)
sayfasına bakın.

#### Çekirdek sağlamlığı bandı (13 kapı) {#kernel-soundness-band-13-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--kernel-rules` | Güvenilir taban çıkarım kuralı listesi (atıfla birlikte kural başına bir satır) |
| `--kernel-recheck` | Projedeki her teoremi güvenilir tabana karşı yeniden denetler |
| `--kernel-soundness` | Soyut kural envanterini denetler ve Lean ile Coq şema dosyalarını üretir. Rapor desteklenmeyen işlemleri ve eksik model yargılarını listeler. Dış araç yürütmesi ve Rust uyuşumu ayrı kanıtlara sahiptir. |
| `--trust-extension-report` | Her kuralın şema durumunu, doğrulanmamış çerçeve başvurusunu, açık kabulü, çalıştırılabilir reddi veya eksik model yargısını listeler. [Çerçeve aksiyomları](/tr/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Lean, Coq ve Isabelle'i kendi dışa aktarımları üzerinde çalıştırır. Lean ve Coq desteklenen kural şemalarını denetler. Isabelle yapısal parçayı kapsar. `SchemaElaborated` sonucu, aracın üretilen şemayı kabul ettiği anlamına gelir. `--backend` kanıtlayıcıyı seçer ve `--strict` seçilen her kanıtlayıcının kullanılabilir olmasını gerektirir. [Dış kanıtlayıcı doğrulaması](/tr/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Kanonik sertifika bataryasını Rust ve Lean çalıştırılabilir dosyası üzerinden çalıştırır ve her girdi için kabul/ret kararlarını karşılaştırır. [Diferansiyel Lean denetleyicisi](/tr/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | kernel_v0 Verum'da kendi kendini barındıran bildirimine karşı dosya sistemi |
| `--kernel-intrinsics` | Çekirdek içsel işlev kayıt defteri — her `kernel_*` yönlendirme girdisi |
| `--kernel-discharged-axioms` | İçsel işlev kanıt envanteri; `structural_only`, sıfır kanıt kapatma, doğrulanmamış yükümlülükler için sıfır dışı |
| `--differential-kernel` | Kanonik 24 sertifikalık batarya üzerinde N-yönlü uzlaşı kapısı. Her sertifikayı varsayılan çekirdek kayıt defteri — Yuva A (iki yönlü + WHNF), Yuva B (kapanışlarla Değerlendirmeyle Normalleştirme + düzey dizinli alıntı), Yuva C (bildirim güdümlü meta-sağlamlık doğrulayıcısı) — üzerinden geçirir ve oy birliğiyle kabul/ret durumunu doğrular. `--differential-lean-checker` ile tamamlayıcıdır: o kapı güvenilir taban çekirdeğini diller arası bağımsız bir Lean yeniden implementasyonu ile karşılaştırırken; bu kapı aynı süreç içinde aynı batarya üzerinde yapısal olarak farklı üç algoritmayı karşılaştırır. Bakınız: [üç çekirdek diferansiyeli](/tr/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Kanonik batarya tohum listesi üzerinde özellik tabanlı mutasyon fuzz testi. Her yineleme bir tohum seçer, bir mutasyon zinciri örnekler (11 varyantlı bir gramerden 1–3 uzunluğunda — evren yükseltmeleri, alt terim değiş tokuşları, bağlayıcı-alan yeniden yazımları, uygulama-enjekte etmeleri, serbest-değişken yerine koymaları), bunu uygular ve mutantı varsayılan çekirdek kayıt defteri (Yuva A / B / C) üzerinden çalıştırır. Uyuşmazlıklar açgözlü 1-öğe-çıkarma ile otomatik olarak en küçük başarısız duruma küçültülür. Denetim raporu mutasyon başına isabet sayılarını + tohum başına isabet sayılarını + zincir uzunluğu dağılımını taşır, böylece kapı geçtiğinde örnekleme yanlılığı gözlemlenebilir. Bakınız: [özellik fuzz testi](/tr/docs/architecture/property-fuzz). |
| `--reflection-tower` | Bildirilen ayak izleri ve sonlu yansıma örnekleri; teorem kanıtları değil yapısal tanılamalar |
| `--codegen-attestation` | Geçiş başına kod üretimi çekirdek-kapatma durumu |

#### ATS-V (mimari türler) bandı (6 kapı) {#ats-v-architectural-types-band-6-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--arch-discharges` | 46 örüntülük anti-örüntü kataloğu (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Ek açıklama yoğunluğu + eksik Shape raporu |
| `--arch-corpus` | Ek açıklamalı cog'ların yaşam döngüsü başına envanteri |
| `--counterfactual` | Shape'ler üzerinde yıkıcı olmayan senaryo bataryası |
| `--adjunctions` | Mimari ekleniklik algılama (4 kanonik çift) |
| `--yoneda` | ATS-V belirtimi §20.7 uyarınca Yoneda-eşdeğerlik denetleyicisi |

#### Çerçeve + atıf bandı (10 kapı) {#framework-citation-band-10-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--framework-axioms` | gruplanmış her `@framework(name, "citation")` işaretçisi |
| `--framework-conflicts` | bilinen uyumsuz çerçeve çiftleri |
| `--framework-soundness` | aksiyom başına K-FwAx sınıflandırması (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Cog'a göre temel envanteri |
| `--accessibility` | `@accessibility(λ)` olmadan enact / EpsilonOf |
| `--soundness-iou` | Çözülmemiş kuralları kategoriye göre listeler; açık kabulleri, doğrulanmamış başvuruları, desteklenmeyen işlemleri ve model dışındaki yerel denetimleri ayırt eder. |
| `--dependent-theorems <axiom>` | alt etki için apply-grafiği gezgini |
| `--apply-graph` | Bağımlılık çözünürlüğü ve doğrulanmamış teorem envanteri; çözünürlük uygulamaları kanıtlamaz |
| `--bridge-discharge` | Kanıt gövdelerindeki `apply kernel_*_strict(args)` çağrılarını gezer ve değişmez argümanlı çağrıları `verum_kernel::dispatch_intrinsic` üzerinden yeniden oynatır |
| `--bridge-admits` | köprü işaretçisi kabulleri + atıf borç senetleri (IOU) |

#### Hijyen + tutarlılık bandı (7 kapı) {#hygiene-coherence-band-7-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--hygiene` | kendine göndermeli yüzey biçimi sınıflandırması (çarpanlara ayırma raporu) |
| `--hygiene-strict` | serbest işlevlerde ham `self` reddini uygular (CI kapısı) |
| `--coord` | teorem başına `(Framework, ν, τ)` MSFS koordinatı (bağımlılık denetimini atlayan yalnızca koordinat kipi) |
| `--coord-consistency` | teorem başına atıf yapılan koordinatların supremumu kapısı |
| `--coherent` | teorem başına `@verify(coherent*)` α-cert ⟺ ε-cert durumu |
| `--epsilon` | ε-temel öğesine göre gruplanmış her `@enact(epsilon = …)` işaretçisi |
| `--proof-honesty` | teorem başına kanıt gövdesi biçimi sınıflandırması |

#### Çapraz biçim + dışa aktarım bandı (3 kapı) {#cross-format-export-band-3-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--round-trip` | teorem başına 108.T gidiş-dönüş durumu (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | çapraz biçim kapsama matrisi (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | OWL 2 alt sınıf kapanışı + döngü / ayrıklık ihlalleri |

#### Mekanizasyon + kapsama bandı (6 kapı) {#mechanisation-coverage-band-6-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--htt-roadmap` | Lurie HTT mekanizasyonu kapsama durumu |
| `--ar-roadmap` | Adámek-Rosický mekanizasyonu kapsama durumu |
| `--manifest-coverage` | Her `verum.toml` bildirim alanını denetler ve derleyici bağlantı durumunu (`load-bearing` / `partial` / `forward-looking`) raporlar |
| `--mls-coverage` | `.vr` kaynakları genelinde Çok Düzeyli Güvenlik kapsamını denetler (`@declassify` sınırları, sınıflandırılmış işlevler ve parametreler ile alıcı-bağlam tüketicileri) |
| `--verify-ladder` | cog başına doğrulama-stratejisi merdiveni numaralandırması |
| `--ladder-monotonicity` | doğrulama merdiveninde ν-sıralı monotonluk denetimi |

#### Araçlar bandı (2 kapı) {#tooling-band-2-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--proof-term-library` | kanonik kanıt terimi örneklerinin envanteri |
| `--signatures` | çapraz biçim gidiş-dönüş imzaları denetimi |

#### Kapı değiştirici bayraklar {#gate-modifier-flags}

Bu bayraklar tek başına bir denetim kapısı olarak hareket etmek yerine belirli
bir denetim kipini değiştirir:

| Bayrak | Değiştirdiği | Etki |
|------|----------|--------|
| `--no-coord` | Yalın `verum audit` | Yalın `verum audit` komutunun bağımlılık denetiminin yanında varsayılan olarak çalıştırdığı teorem başına koordinat geçişini atlar; herhangi bir belirli denetim kapısı bayrağı ayarlandığında yoksayılır. |
| `--docker` | `--cross-format-roundtrip` | Dış kanıt araçlarını konak `PATH` ikili dosyaları yerine kapsayıcı görüntüleri içinde çalıştırır (`VERUM_FOREIGN_TOOL_BACKEND=docker` ile eşdeğerdir). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Hangi kanıtlayıcı arka uçlarının çağrılacağını seçer (yinelenebilir; varsayılan `all`). |
| `--strict` | `--external-prover-replay` | Kapıyı sert hataların yanı sıra kullanılamayan kanıtlayıcılarda da başarısız kılar. |

#### Ön derlemeli stdlib + kayıt defteri bandı (4 kapı) {#precompiled-stdlib-registry-band-4-gates}

| Bayrak | Doğruladığı |
|------|----------|
| `--stdlib-layers` | gömülü stdlib arşivi üzerinde çalışma zamanı / kanıt / meta katman sınıflandırması |
| `--proof-archive` | gömülü arşivin `theorems` tablosunun kodunu çözer ve her kapatma makbuzunu yeniden denetler |
| `--cross-format-roundtrip` | teorem başına Coq / Lean 4 dışa aktarımı ve dış araç gidiş-dönüş denetimi |
| `--attribute-registry` | derleyici tarafından tanınan her özniteliği hedefleri ve arity'si ile dışa aktarır |

#### Alana özgü yönlendirici bandı {#domain-specific-dispatcher-band}

Odaklanmış yönlendiriciler, belirli yüklem biçimlerini mevcut yetenek yönlendiricisi
altyapısı üzerinden yönlendirir (yeni FFI yüzeyi olmadan) ve doğrulama
kararlarıyla eşlenen yapılandırılmış sonuçlar üretir. Bu yönlendiriciler ayrı bir
`verum audit` CLI bayrağı arkasında değil, otomatik olarak çalışır (`verum audit`
üzerinde `--count-o-dispatch` seçeneği yoktur):

| Yönlendirici | Yönlendirdiği |
|------------|--------|
| `verum_smt::count_o_dispatch` | İyileştirme sınırlı bağlamlar içindeki OWL 2 `count_o_unbounded` yüklemleri → SMT Sonlu Model Bulma (bkz. [Doğrulama → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Toplayıcı (1 kapı) {#aggregator-1-gate}

| Bayrak | Doğruladığı |
|------|----------|
| `--bundle` | Yapılandırılan denetimleri toplar; bir özet her külliyat teoreminin sertifikası değildir |

`--format plain` (varsayılan) insan tarafından okunabilir çıktı üretir.
`--format json`, CI panoları ve `audit-reports/*.json` arşivlemesi için uygun,
kararlı ve makine tarafından ayrıştırılabilir bir şema üretir. Her alt komut
tek başına geçirilebilir (ör. `verum audit --framework-axioms`); gerçekten
dahil edilen kapılar için paket raporunu inceleyin.

İçsel işlev, yansıma ve apply-grafiği kanıt kapıları yapısal kanıtı kanıt
durumundan ayrı raporlar. Doğrulanmamış yükümlülükler kaldığında sıfır dışı
değer döndürürler. Ne olumlu bir tanılama ne de bir kaynakça girdisi yerel bir
kanıt terimi sağlar. Bakınız: [Kanıt dürüstlüğü denetimi](../verification/proof-honesty.md).

### Doğrulama profilleme ve bütçeler — `verum verify` {#verification-profiling--budgets}

Varsayılan `--mode proof` seçeneğidir. İlgili stratejiyi seçmek için
`thorough` veya `certified` kullanın. Bir dosya için `compare`, `cubical` ve
`dependent` de kanıt yolunu seçer. Projenin `runtime` kipi, sözleşmeleri
kanıtlamadan bir denetim çalıştırır. Dosya raporları ve çıkış kodları için
[doğrulama iş akışı](../verification/cli-workflow.md) sayfasına bakın.

| Bayrak | Amaç |
|------|---------|
| `--profile` | Analizin, kanıt hazırlığının ve doğrulamanın her birinin ne kadar süre aldığını gösterir. |
| `--profile-obligation` | `--profile` seçeneğini etkinleştirir ve başarısız denemeler dahil en yavaş on denetime kadar listeler. |
| `--budget DURATION` | Proje zaman bütçesini ayarlar (`120s`, `2m`, `1h` veya saniye sayısı). `FILE` ile CLI uyarı verir ve bütçeyi yoksayar. Karşılaştırma olmadan `--mode runtime` ile proje denetlenirken CLI düz metin üretir ve `--budget` ile `--export` seçeneklerini yok sayar. |
| `--export PATH` | `--profile` seçeneğini etkinleştirir ve bir JSON raporu kaydeder. Tek bir dosya için `verum verify src/main.vr --export report.json` kullanın. Proje raporu her dosyanın sonucunu `files[].status` alanında gösterir. İspat stratejisi `mode` alanında yer alır. `mode` değeri `compare` ise strateji `comparison_strategy` alanındadır. |
| `--distributed-cache URL` | S3 / Redis paylaşılan kanıt önbelleği (ör. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Proje için `verum.toml` içindeki `[verify.profiles]` altından bir profil seçer. |
| `--diff GIT_REF` | `--diff` kaynağından gelen değişen dosya listesi yalnızca bu dosyaların doğrulanacağını garanti etmez. Yalıtım önemli olduğunda komuta belirli bir yol verin. |
| `--dump-smt DIR` | Her SMT-LIB sorgusunu `DIR/<function>-<idx>.smt2` dosyasına döker. |
| `--check-smt-formula FILE` | Yapılandırılan çözücüye ham bir `.smt2` dosyası gönderir; `sat/unsat/unknown` yazdırır. `FILE` argümanını yoksayar. |
| `--solver-protocol` | Her çözücü gönderim/alımını `[→]` / `[←]` ön ekiyle stderr'e günlüğe kaydeder. |
| `--lsp-mode` | `--lsp-mode` veya `VERUM_LSP_MODE` her satırda bir JSON tanısı üretir. `--export` ve normal çıkış kodları geçerliliğini korur. |
| `--interactive-tactic` | `--interactive` ile aynı proje oturumunu açar. `FILE` argümanını atlayın. |
| `--smt-proof-preference FORMAT` | Seçilen biçimi doğrular (varsayılan olarak `verum-native`, `canonical` veya `alethe`). Bir sertifika yazmaz. |
| `--closure-cache` | Proje kipinde `--closure-cache` teorem önbelleklemesi ister. `--closure-cache-root PATH` dizini seçer ve yine önbellekleme ister. Aynı [girdilerle](../tooling/incremental-cache.md) çalıştırmaları karşılaştırın ve bir hızlanmayı yeniden kullanıma atfetmeden önce gerçek önbellek isabetlerini denetleyin. |
| `--closure-cache-root PATH` | Projenin teorem önbelleği için bir dizin ister ve `--closure-cache` seçeneğini ima eder. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) proje yönlendiricisini ayrı olarak çalıştırır. `theorems[].verdict` alanını okuyun. `open` ve `timeout` çalıştırmayı başarısız kılar. `dispatch_pending`, `thorough` ve `certified` için bir başarısızlık, diğer durumlarda ise uyarıdır. Yalnızca `closed` yönlendiricinin yükümlülüğü kapattığı anlamına gelir. Bildirilen stratejilerden biri `thorough` veya `certified` ise bekleyen teorem `pending_strict` sayacına yalnızca bir kez eklenir. `totals` içinde `dispatch_pending` sayısı `pending_strict` değerini içerir. `hard_failures` pozitifse çıkış kodu `105` olur. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | `--ladder` için çıktı biçimi. CI / IDE tüketimi için uygun JSON. |

`[verify]` içindeki bildirim eşdeğerleri: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
CLI bayrakları her zaman bildirimi geçersiz kılar.

## Taktik kataloğu {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Kanonik 15 birleştiricili kataloğu + 12 cebirsel yasayı yüzeye çıkarır.
IDE tamamlama, dokümantasyon üreteci ve CI biçim sabitleme tarafından kullanılır.
Tam kılavuz için **[Araçlar → Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)**
sayfasına bakın.

## Kanıt taslağı oluşturma {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Odaklanmış bir kanıt durumu için sıralanmış sonraki adım taktik önerileri.
LSP / REPL üzerine gelme panellerini besler. Tam kılavuz için
**[Araçlar → Kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)**
sayfasına bakın.

## Kanıt onarımı {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Burada `<K>` şunlardan biridir: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Türlü kanıt / çekirdek hataları için yapılandırılmış onarım önerisi motoru.
Tam kılavuz için **[Araçlar → Kanıt onarımı](/tr/docs/tooling/proof-repair)**
sayfasına bakın.

## Kapanış özeti artımlı önbelleği {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Teorem başına kapanış özeti önbelleği (`target/.verum_cache/closure-hashes/`)
için inceleme / denetim yüzeyi. `verum verify --closure-cache` bayrağı üretim
okuyucusu/yazıcısıdır; bu alt komut ise amaca özel inceleme + CI betikleri
içindir. Tam kılavuz için **[Araçlar → Artımlı önbellek](/tr/docs/tooling/incremental-cache)**
sayfasına bakın.

## Dış sistem teoremi içe aktarımı {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Bir Coq / Lean 4 / Mizar / Isabelle kaynak dosyasını okur ve içe aktarılan
her teorem için `@framework(<system>, "<source>:<line>")` aracılığıyla kaynağa
atfedilen, `proof by axiom;` ile kabul edilmiş bir bildirim içeren bir Verum
`.vr` iskeleti üretir. `verum export` komutunun şu anda dış kanıt hedeflerini
(`coq`, `lean`, `dedukti`, `agda`, `metamath`) reddettiğine dikkat edin; tam
iş akışı ve `axiom`-iskeleti uyarısı için **[Araçlar → Dış sistem içe aktarımı](/tr/docs/tooling/foreign-import)**
sayfasına bakın.

## LLM taktik protokolü {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF tarzı, hata durumunda güvenli kapanan (fail-closed) LLM kanıt önericisi.
Bir LLM odaklanmış bir hedef için taktik dizileri önerebilir ancak çekirdek
işlemeden önce her adımı yeniden denetler — herhangi bir ret öneriyi atar.
Her çağırma, model kimliği + istem özeti + tamamlama özeti ile anahtarlanan
yalnızca eklemeli bir denetim izinde yakalanır; böylece kanıt günlükten yeniden
üretilebilir. Tam kılavuz için **[Araçlar → LLM taktik protokolü](/tr/docs/tooling/llm-tactic)**
sayfasına bakın.

## Kanıt REPL'i {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Kanıt REPL durum makinesi için etkileşimsiz toplu iş sürücüsü. Taktikler
uygulayın, `undo` / `redo` ile gezinin, ipuçları isteyin ve kanıt ağacını
Graphviz DOT olarak üretin — tümü kabuktan, her adımda tam çekirdek düzeyinde
geri bildirimle. Herhangi bir çekirdek reddinde sıfır dışı çıkış (CI dostu).
Tam kılavuz için **[Araçlar → Kanıt REPL'i](/tr/docs/tooling/proof-repl)**
sayfasına bakın.

## Cog dağıtım kayıt defteri {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Bu komutlar JSON doğrulama bildirimlerinin yerel bir kataloğunu tutar.
`publish` ve `verify`, zincir özetini zarfın saklanan özet dizelerinden
yeniden hesaplar. Kaynak dosyaları veya derleme çıktılarını özetlemez,
onaylamaları doğrulamaz veya yeniden üretilebilirliği kanıtlamazlar.

Mevcut bir ad ve sürümde, farklı bir kayıtlı zincir özeti reddedilir. Aynı
zincir özeti etkisiz işlem (no-op) olarak kabul edilir; gönderilen açıklama,
etiketler veya onaylamalar farklı olsa bile saklanan bildirim değişmeden
bırakılır. `consensus`, dosya sistemi kökleri arasında kayıtlı zincir özetlerini
karşılaştırır.

Bu komutlar ve sınırları için [yerel cog bildirim kayıt defteri](/tr/docs/tooling/cog-registry)
sayfasına bakın. Kaynak arşivi yayımı ayrı [cog paketi iş akışı](/tr/docs/tooling/cog-packages)
üzerinden yapılır.

## SMT sertifikası yeniden oynatma {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT sertifikası incelemesi ve bağdaştırıcı raporları. Yalnızca çekirdek
bağdaştırıcısı bütünlüğü ve yapıyı denetler; mantıksal geçerliliği kanıtlamaz
veya çözücüleri güvenilir bilgi işlem tabanından çıkarmaz. Dış çıkarım yeniden
oynatma bağdaştırıcıları desteklenmez. Her iki yeniden oynatma komutu da
raporlarını üretir ve kanıt yetkisi olmadığında başarısız olur (`--require-consensus`
olmayan çapraz denetimler dahil). Sonuç anlamları ve sınırları için
[SMT sertifikası incelemesi](/tr/docs/tooling/cert-replay) sayfasına bakın.

## Sürekli kıyaslama {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Dokuz kanonik metrik genelinde (çekirdek LOC, derleme hızı, tepe bellek,
çapraz biçim dışa aktarım kapsaması, taktik kütüphanesi kapsaması, güven
çeşitlendirmesi, LLM-taktik kabulü vb.) Coq / Lean4 / Isabelle / Agda ile
bire bir karşılaştırma yüzeyi. Markdown çıktısı her metrik için önde gelen
hücreyi vurgular. Tam kılavuz için
**[Araçlar → Sürekli kıyaslama](/tr/docs/tooling/benchmarking)**
sayfasına bakın.

## Otomatik makale dokümantasyonu {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Her `theorem`, `lemma`, `corollary` ve `axiom` bildirimini proje genelinde
(veya `--public` geçildiğinde yalnızca `public` bildirimleri) dolaşır ve
doğrudan külliyattan Markdown / LaTeX / HTML üretir. Çift kaynak sorununu
(`paper.tex` + Verum külliyatı) ortadan kaldırır: külliyatın KENDİSİ makale
taslağıdır. Tam kılavuz için **[Araçlar → Otomatik makale üreteci](/tr/docs/tooling/auto-paper)**
sayfasına bakın.

## Profilleme — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

İlk komut geçerli cog'un bir denetimini zamanlar. İkincisi bir dosyayı denetler
ve yazdırdığı raporun aynısını kaydeder. Sonuncusu statik maliyet modelini
adlandırılan işlevle sınırlar. Bir proje raporu, aynı ada sahip iki işlevin
ayırt edilebilir kalması için işlev adlarını modülleriyle niteler.

Yavaş denetimleri araştırmak için derleyici zamanlamalarını kullanın.
Referansları incelemek ve neyin kıyaslanacağını seçmek için CBGR modelini
kullanın. Çalışma zamanı yürütmesinin ve kanıt doğrulamasının kendi ölçümleri
vardır.

## Dokümantasyon ve tanılamalar {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # ör. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # doğrulama arka uçları
verum smt-stats [--json] [--reset]     # son oturum yönlendirme telemetrisi
```

`verum explain` kodu tam olarak tanılamanın yazdırdığı biçimde alır —
`error<E400>: type mismatch` içindeki `E400`. Baştaki `E` isteğe bağlıdır,
dolayısıyla `verum explain 400` da çalışır. Kodlar, neyin yanlış gittiğine
göre bantlara ayrılır:

| Bant | Anlam | Örnek |
|------|---------|---------|
| `E0xx` | ayrıştırma | `E001` beklenmeyen belirteç |
| `E1xx` | ad çözümleme | `E100` tanımlanmamış değişken, `E102` yanlış arity |
| `E2xx` | modüller | `E201` döngüsel içe aktarım |
| `E3xx` | bellek ve yaşam süreleri | `E305` başlatılmamış değer, `E310` taşıma sonrası kullanım |
| `E4xx` | türler | `E400` tür uyuşmazlığı, `E404` bilinmeyen üye, çözülmemiş tür veya eksik protokol implementasyonu |
| `E5xx` | doğrulama | `E502` iyileştirme yüklemi yanlış |
| `E6xx` | bağlamlar | `E600` bağlam sağlanmadı |
| `E8xx` | FFI | `E800` dış çağrı kuralı |
| `E9xx` | içsel | `E900` içsel derleyici hatası |

Bir kayıt alanını nasıl düzelteceğinizi ve boş bir listeye nasıl öğe türü
vereceğinizi görmek için `verum explain E404` çalıştırın. Yanlış yazılmış bir
kayıt alanı için tanılama etiketi işaret eder. Derleyici seçili türdeki
görünür alanları dikkate alır ve birden fazla ad eşit derecede yakın olduğunda
önerilen düzenlemeyi atlar.

`--stdin-filepath` ile standart girdiden bir taslak çalıştırdığınızda, tanılama
derleyicinin denetlediği metni gösterir. Diskteki dosya değişmeden kalır.
Bir konum aynı oturumda birden fazla farklı revizyona karşılık gelebiliyorsa,
derleyici konumu kaynak alıntısı olmadan yazdırır.

Başarısız bir proje denetimi tek bir özet yazdırır. Farklı satırlardaki iki
hata, iletileri eşleşse bile yine ayrı konumlara sahiptir.

`source dependencies changed while loading` gibi bir ileti, önceki tür
denetimi farklı bir modül kayıt defterine bağlı olan bir bildirimi adlandırır.
İletide değişen aramayı, modül takma adını veya kataloğu arayın. Çakışan
bir bildirim, tek bir nitelikli ad altında iki tanımın sunulduğu anlamına
gelir. Çakışan çağrılabilir bildirimler, hem insan tarafından okunabilir
(`pretty`) hem de yapılandırılmış (`--format json`) tanılama çıktısında,
hem `--interp` (Katman 0) hem de `--aot` (Katman 1) içinde her iki fiziksel
`file:line:column` kaynak konumunu raporlar ve içsel işlev tanımlayıcılarını
açığa çıkarmadan çakışan çağrılabilir adını bir kez tırnak içinde belirtir.
Derleyici tutarsız sonuçların ikisini de yeniden kullanmayı reddeder. Bu durum
temiz bir projede gerçekleşirse, hata raporuna içe aktarımları, hedefi, CLI
sürümünü ve kesin tanılamayı ekleyin.

Baştaki sıfırları koruyun. `verum explain E0801`, yerel bir derleme için
jenerik kodu özelleştirirken oluşan bir hatayı açıklar. Somut tür ve gerekli
herhangi bir protokol için ilk iletiyi denetleyin. Geçersiz bir bayt kodu
aralığı bildirirse, etkilenen kütüphaneyi geçerli derleyiciyle yeniden derleyin.
`E801` bir ABI uyuşmazlığına işaret eder ve `E613` bildirilmemiş bir bağlam
gereksinimini tanımlar.

Yerel derleme bir çalışma zamanı türünü denetlerken veya bir değeri düşürürken
(drop) başarısız olursa, ileti bir işlevi, bir VBC yönergesini ve bir yazmacı
tanımlayabilir. Yönerge dizini o işlev içinde sıfırdan başlar. Örneğin,
`IsType` çalışma zamanında bir değerin kimliğini sınar. Eksik bir kimlik,
derleyicinin bu sınamayı hedefte nasıl gerçekleştireceğini belirleyemediği
anlamına gelir. Raporunuza tüm iletiyi ve hedefi ekleyin. Kullanılabilir
olduğunda gezinmek için kaynak konumunu kullanın.

Türlü bir geri çağırma (callback) için `CallClosureTyped` çağrı yerini ve geri
çağırmayı tutan yazmacı tanımlar. Derleyici o çağrı için belirli bir işlev
seçtiyse, ileti onu üretici olarak da adlandırabilir. Çözülmemiş bir imza,
derleyicinin yerel kod için geri çağırmanın tam türünü belirleyemediği
anlamına gelir. Bu hatayı bildirirken geri çağırma bildirimini ve çağrı
yerinde kullanılan türleri ekleyin.

## Çökme raporları {#crash-reports}

Araç zinciri panikleri ve ölümcül sinyalleri `~/.verum/crashes/` altında
yapılandırılmış raporlara yakalar. Tam iş akışı için
**[Araçlar → Çökme tanılamaları](/tr/docs/tooling/diagnostics)** sayfasına
bakın; komutların kendileri şunlardır:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Etkileşimli {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (takma ad `verum playground`) varsayılan olarak
`--host 127.0.0.1` ve `--port 0` (geçici port) kullanır. Uzak düğüm, LAN/VPN
veya HTTPS ters vekil barındırma için `--host` (`VERUM_STUDIO_HOST`), `--port`,
`--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) ve isteğe bağlı önceden
paylaşılan `--token` (`VERUM_STUDIO_TOKEN`, en az 24 yazdırılabilir boşluksuz
karakter) yapılandırın. Taşıyıcı (Bearer) belirteç kimlik doğrulaması her
zaman gereklidir; geri döngü (loopback) dışına bağlanırken TLS'yi bir HTTPS
ters vekil sunucu, WireGuard/Tailscale veya SSH port yönlendirmesi üzerinden
sonlandırın. Bakınız:
**[Verum Studio — Yerel ve uzak düğüm barındırma](./studio.md#local-and-remote-node-hosting)**.

## Paketleme {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog ön derleme ve yeniden üretilebilirlik (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile`, yerel bir cog'un kaynak ağacını (`--cog-dir` veya
geçerli dizindeki `Verum.toml` üzerinden), `--out` ile geçersiz kılınmadıkça
`<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` konumunda
bir `.vbca` arşivine derler.

`verum cog reproduce`, bir referans `.vbca` arşivinin kaynağının yerel
olarak ön derlenmesiyle bayt düzeyinde özdeş olduğunu doğrular. Üç kipte
çalışır: yerel bir kaynak ağacı (`--source-dir` + `--reference-vbca`),
yerel bir kaynak tar arşivi (`--source-tar` + `--reference-vbca`) veya uzak
bir kayıt defteri belirtimi (`<name>@<version> [--registry URL]`).
Karşılaştırma tamamlandıktan sonra geçici derleme dizinini korumak için
`--keep-workdir` geçin.

## Çalışma alanı {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Mimari tür sistemi (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Bu komutlar, insan dostu CLI çıktısının yanında kodlama ajanları için
yapılandırılmış makine tarafından okunabilir yüzeyler sağlar (çift hedef kitleli
tasarım):

| Alt komut | Yüzeye çıkardığı |
|---|---|
| `query`   | "Bu yoldaki kod ne yapabilir?" — çıkarılan yetenek yüzeyi (satır çözümlü, geçişli), `@arch_module` sabitlemesi ve aralarındaki yargı. `--json` yalnızca eklemeli makine sözleşmesidir. |
| `explain` | Bir cog için yapılandırılmış mimari tür bilgisi: `Shape` + anti-örüntü ihlalleri + öneriler. |
| `catalog` | Kararlı `ATS-V-AP-NNN` kodlarına sahip anti-örüntü kataloğu. 46 girdi (`ATS-V-AP-001`..`ATS-V-AP-046`). Katalog tablosuna filtrelenmiş `verum audit --arch-discharges` ile eşdeğerdir. |
| `check`   | Tek bir `.vr` dosyası üzerinde ATS-V değişmezleri: dosyayı ayrıştırır, her modül bildirimini dolaşır, `@arch_module(...)` ek açıklamasını okur, kataloğu çalıştırır ve ihlalleri raporlar. Ek açıklaması olmayan bir modül boş olarak (vacuously) geçer. |

Çekirdek çıkarım kuralı envanteri için `verum audit --kernel-rules` kullanın.
Kataloğun kendisi için **[Türler Olarak Mimari → anti-örüntülere genel bakış](/tr/docs/architecture-types/anti-patterns)**
sayfasına bakın.

## Kübik / HoTT temel öğeleri (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Türlü kübik / HoTT temel öğelerinin envanteri (Path / Refl / J / Transp /
Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7 tane daha), hesaplama
kuralı kayıt defteri ve yüz formülü doğrulayıcısı. Verum'da temelden bağımsız
kübik tür kuramı için mimari temel. Bakınız:
**[Araçlar → Kübik](/tr/docs/tooling/cubical)**.

## Bilgi tabanı içe aktarımı (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

`verum export` komutunun tersidir. Dış bir bilgi tabanı biçimini okur ve
karşılık gelen türlü özniteliklere sahip bir `.vr` dosyası üretir. OWL 2
İşlevsel Tarz Sözdizimini destekler; `verum export --to owl2-fs` ile
gidiş-dönüş yapar.

Coq / Lean4 / Mizar / Isabelle teorem içe aktarımı için yukarıdaki
`verum foreign-import` komutuna bakın.

## Program çıkarımı (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

`@extract` / `@extract_witness` / `@extract_contract` ile işaretlenmiş
bildirimler için projeyi dolaşır, her birini özniteliğin `ExtractTarget`
hedefindeki program çıkarımı ardışık düzenine yönlendirir ve
`<output>/<decl>.{vr,ml,lean,v}` konumunda hedef başına dosyalar üretir.
Varsayılan çıktı dizini `extracted/` dizinidir. Bakınız:
**[Doğrulama → program çıkarımı](/tr/docs/verification/program-extraction)**.

## Kanıt terimi doğrulaması {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof`, bir `.vproof` JSON sertifikasını (`{ term, claimed_type, metadata }`)
taşınabilir yerel denetleyici (`proof_checker`) aracılığıyla yeniden doğrular.
Yalnızca ve yalnızca terim iddia edilen türe sahipse 0 ile çıkar. Denetleyici
17 türlendirme ve dönüştürme kuralını uygular (`T-Var`..`T-Conv`, ayrıca Π, Σ,
Id, birinci derece tümevarımlı yapılar ve evren çokbiçimliliğiyle saydam yerel
tanımları kapsayan `T-Data`, `T-Construct`, `T-Induct` ve `T-Let`). Sertifikayı
her `Universe(n)` öğesi `Universe(n + N)` konumuna kaydırılmış olarak yeniden
denetlemek için `--meta-mode` (`--meta-lift 1` ile eşdeğer) veya
`--meta-lift N` geçin.

`elaborate-proof`, `<FILE>` içindeki her `theorem`, `lemma` ve `corollary`
bildirimini dolaşır ve `<output-dir>` (varsayılan: `<source-dir>/elaborated/`)
içine ayrıntılandırılmış bildirim başına bir `<theorem-name>.vproof` dosyası
üretir. Çıktı `check-proof` tarafından tüketilebilir. `--allow-empty` olmadan
sıfır sertifika üreten tamamı atlanmış bir çalıştırma sıfır dışı çıkış verir.

## Betik kipi önbelleği (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # önbellek kökünü göster
verum cache list                 # özete göre girdiler
verum cache show <ENTRY>         # girdi ayrıntısı
verum cache gc [--max-size BYTES]  # boyutun altına inene kadar LRU çıkar
verum cache clear                # her şeyi temizle
```

Betik kipi VBC önbelleği `~/.verum/script-cache/` konumunda bulunur. Anahtarı
kaynak baytlarını, çalıştırılabilir dosyanın içerik özetini, standart kütüphane
kimliğini, derleyici sürümünü ve yürütme bayraklarını içerir. Önbellek araması
kayıtlı kaynak bağımlılıklarını da doğrular. Derleyici baytlarını değiştirmek,
sürüm, dosya boyutu ve zaman damgası aynı kalsa bile girdileri geçersiz kılar;
özdeş bir çalıştırılabilir dosyayı kopyalamak kimliğini korur. Çalıştırılabilir
dosya çalışırken değişmeden kalmalıdır. İçerik kimliği okunamazsa, betik
çalıştırması yalnızca sürüme dayalı bir anahtarı yeniden kullanmak yerine
bir hata bildirir.

`gc` en son erişilenlerden en eski olan girdileri bir bütçenin altına düşene
kadar çıkarır; `clear` her şeyi kaldırır.

## Sağlık ve tanılamalar (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Verum kurulumunun sağlık denetimi taraması. Giriş dizininin yazılabilir
olduğunu doğrular, betik önbelleğini ve içerik deposunu inceler, geçerli
çalışma dizinindeki herhangi bir `verum.lock` dosyasını ayrıştırır ve izin
grameri yüzeyini yoklar. `--json` betik yazımı için NDJSON üretir; `--strict`
hataların yanı sıra uyarılarda da sıfır dışı çıkış verir.

Panik / ölümcül sinyal çökme raporları için yukarıdaki [`verum diagnose`](#crash-reports)
ailesine bakın.

## VBC arşivi incelemesi (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Tek bir `.vbc` modülü için varsayılan komut sabit başlığı okur ve sihirli
sayıyı, sürümü, bölüm ofsetlerini, özetleri ve bu araç zinciriyle uyumluluğu
raporlar. Tek satırlık `key=value` alanları için `--raw` kullanın. Başlık
denetimi işlev gövdelerini doğrulamaz.

Bir `.vbca` arşivi için bir sorgu seçin. Her sorgu modülleri arşiv sırasında
okur ve hem sıkıştırılmış hem de sıkıştırılmamış üyeleri destekler.

- `--dump-fn`, adı alt dizeyi içeren her işlevin baytlarını ve kodu çözülmüş
  yönergelerini yazdırır. Bayt kodu olmayan bir bildirim `EMPTY BODY` olarak
  işaretlenir.
- `--string`, her modülde sayısal bir dize kimliği arar. Kimlikler bir modüle
  yereldir. Bir ayrıştırmadan (disassembly) yöntem kimliği okurken, o işlevi
  içeren modülün satırını kullanın.
- `--find-strings`, değişmezler ve tanılama iletileri dahil olmak üzere her
  dize tablosunda büyük/küçük harf duyarlı bir alt dize arar. JSON raporu
  `is_stdlib`, `module_count`, `modules_scanned`, `string_count`, `match_count`
  ve bir `matches` dizisi içerir. Her eşleşmede `module`, `id` ve `text`
  bulunur. Eşleşme olmayan başarılı bir arama `matches` içinde boş bir dizi
  döndürür.
  `archive_blake3` alanı, sıkıştırma dahil tüm arşivin kesin baytlarını tanımlar.
  Bunu derleyicinin pişirme (bake) makbuzundaki `archive=` değeriyle karşılaştırın.

Dize sorguları tüm bayt kodunu doğrular. `--dump-fn` üye özetlerini denetler ve
yalnızca eşleşen işlev gövdelerinin kodunu çözer. Başarısız bir denetim komutun
hata ile çıkmasına neden olur. Önceden yazdırılmış satırları kullanmadan önce
çıkış durumunu denetleyin. JSON raporu yalnızca tarama tamamlandıktan sonra
yazılır.

## Git kancaları (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Geçerli proje için git kancalarını yönetir. `install` alt komutu
`verum lint --since HEAD --severity error` + `verum fmt --check` komutlarını
`.git/hooks/pre-commit` dosyasına bağlar. Üretilen her kanca bir üst bilgi
işaretçisi taşır, böylece `uninstall` yalnızca bizim yazdığımız dosyalara
dokunur ve `status` bir kancanın kurulu olup olmadığını ve bize ait olup
olmadığını raporlar.

## Kabuk tamamlamaları (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Adlandırılan kabuk için bir kabuk tamamlama betiği üretir. Her `verum` alt
komutu ve bayrağı için sekme tamamlamasını etkinleştirmek üzere kabuğun
tamamlama yoluna (ör. `~/.zsh/completions/_verum`) bırakın.

## Hizmetler {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent`, `Content-Length` çerçevelemeli JSON-RPC kullanarak
stdio üzerinden makineye dönük Ajan Protokolünü sunar (`stdout` yalnızca
protokol çerçeveleri yayar).

## Yapılandırma {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # verum.toml yazım denetimi

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # takma ad

verum clean [--all]
verum version [--verbose]
```

`config show`, `verum.toml` + CLI geçersiz kılmalarını çözer ve etkin
yapılandırmayı yazdırır — "gerçekte neyin derlendiğinin" doğruluk kaynağı.
Bildirim şeması için **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)**
sayfasına bakın.

`typed-ir`, tek bir kaynak dosyası için sürümlendirilmiş bir türlü AST dışa
aktarır. `owl2-fs`, proje ontolojisini dışa aktarır; isteğe bağlı köken
(provenance) yan dosyası teorem sertifikasyonu yerine atıf kaydeder.

Dış kanıt biçimleri `lean`, `coq`, `dedukti`, `agda` ve `metamath` tanınır
ancak dosyaları oluşturmadan veya değiştirmeden önce reddedilir: dışa
aktarıcıları tam kaynak deyimini ve kanıtı korumaz. `export-proofs` aynı
kısıtlamalara sahiptir. Ayrı yerel sertifikasyon yolu için
**[Doğrulama → kanıt dışa aktarımı](/tr/docs/verification/proof-export)**
sayfasına bakın.

## Genel ve paylaşılan derleme bayrakları {#global-and-shared-compilation-flags}

```
--verbose / -v          # ayrıntılı çıktı (genel)
--quiet / -q            # zorunlu olmayan çıktıyı bastır (genel)
--color auto|always|never
--tier interpret|aot|check  # yürütme katmanını geçersiz kıl
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # bildirim / dil özelliği geçersiz kılma
-D <lint>               # lint'i reddet (`verum build`)
-W <lint>               # lint üzerinde uyar (`verum build`)
-A <lint>               # lint'e izin ver (`verum build`)
-F <lint>               # lint'i yasakla (`verum build`)
```

`--tier`, `--cbgr` ve `-Z` derleme ve yapılandırma alt komutları tarafından
kabul edilir (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`
ve `-F`, `verum build` üzerinde lint düzeylerini denetler.

## Ortam değişkenleri {#environment-variables}

```
VERUM_HOME=~/.verum               # araç zinciri kökü
VERUM_LOG=debug                   # günlük düzeyi
VERUM_REGISTRY_TOKEN=...          # paket yayımı için taşıyıcı belirteci
```

SMT yönlendirme istatistikleri bir ortam değişkeni yerine `verum build --smt-stats`
veya `verum.toml` içindeki `[verify].enable_telemetry` / `[verify].persist_stats`
aracılığıyla etkinleştirilir (`.verum/state/smt-stats.json` dosyasına kalıcı
olarak yazılır).

`verum package publish`, kimlik bilgileri dosyasından önce `VERUM_REGISTRY_TOKEN`
değişkenini okur. Kimlik doğrulama ve yayım gereksinimleri için
[Cog paketleri](/tr/docs/tooling/cog-packages#publishing) sayfasına bakın.

## Yapılandırma dosyaları {#configuration-files}

- **`verum.toml`** — proje bildirimi (bkz. [verum.toml](/tr/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — ön derlemeli stdlib core önbelleği.
- **`target/.verum-check-cache/v1.bin`** — artımlı tür denetimi önbelleği.
- **`target/aot-object-cache/`** — AOT nesne dosyası önbelleği.
- **`target/.verum_cache/closure-hashes/`** — kapanım karması (closure-hash) doğrulama önbelleği.
- **`.verum/verify-cache`** — kalıcı SMT doğrulama önbelleği.

## Ayrıca bakınız {#see-also}

- **[Derleme sistemi](/tr/docs/tooling/build-system)** — çağırmaların ardışık
  düzeni nasıl beslediği.
- **[Cog paketleri](/tr/docs/tooling/cog-packages)** — `verum package`
  akışları.
- **[Başvuru → CLI komutları](/tr/docs/reference/cli-commands)** — tüm
  bayraklarla birlikte komut başına tam başvuru.
