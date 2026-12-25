---
sidebar_position: 2
title: "API başvurusu — uygulama çerçevesi"
description: "Model, Command, Subscription, run ve run_async uygulama çerçevesi API'si."
locale: "tr"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/tr/docs/stdlib/term/reference/api-app"
---

# API başvurusu — uygulama çerçevesi {#api-reference-application-framework}

Tüm semboller `core.term.app` içinde bulunur; çoğu `core.term.app.*`
üzerinden yeniden dışa aktarılır.

## `Model` protokolü {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// oluşturucular
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// birleştiriciler
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // paralel dağıtım; Noop değerini yutar
    fn then(self, other: Command<Msg>) -> Command<Msg>   // seri; Sequence'i düzleştirir
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Giriş noktaları {#entry-points}

```verum
/// Eşzamanlı giriş — dahili olarak asenkron çalışma zamanı üzerinde bloklanır.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Asenkron giriş — select / join aracılığıyla kullanıcı future'larıyla bütünleşir.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## İstemler {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Etkileşimli bir istem, standart girdiden bir sonraki tuş olayını okumadan önce
bir çerçeve (frame) işler. Çıkışta terminali geri yüklemeye çalışır. Kurulum,
çizim ve girdi hataları `IoResult` üzerinden iletilir. Bir yanıt kabul
edildiyse veya iptal edildiyse, geri yükleme hatası çağırana döndürülür.

Her iki seçim işlevi de sıfır tabanlı dizinler döndürür. Boş seçenekler
hemen `Maybe.None` veya boş bir liste üretir. Escape aynı değerleri
döndürür. `confirm` içinde Enter, Escape ve `n` yanıtı `false` verirken,
`y` yanıtı `true` verir. Her iki harfin büyük hali de kabul edilir.

`input` ve `password`, metin bileşeninin grafem sınırı yaklaşımını
kullanır. Örneğin, bir harfi birleştirici aksanıyla birlikte taşır ve
silerler; `password` bu çift için tek bir maske glifi gösterir. Enter
düzenlenen metni döndürür, Escape olayı ise boş metin döndürür.

Bir terminal Escape, Alt ve ok tuşları için aynı başlangıç baytını
gönderebilir. Olay okuyucu bir sonraki bayt için en fazla 30 milisaniye
bekler. Escape tuşuna tek başına basılması bu sürenin ardından istemi
iptal eder.

## Erişilebilirlik {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Bunlar OSC 133 dizileri yayar; tümleşik kabuklar (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) bunları geri kaydırma (scrollback) anlambilimi ve ekran
okuyucu bütünleştirmesi için kullanır.
