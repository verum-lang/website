---
sidebar_position: 5
title: "처음부터 파서 작성하기"
description: "&Text 슬라이스와 정제 타입 결과를 활용한 콤비네이터 스타일 파싱입니다."
locale: "ko"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/ko/docs/tutorials/parser"
---

# 처음부터 파서 작성하기 {#write-a-parser-from-scratch}

**소요 시간: 45분. 선수 지식: [언어 둘러보기](/ko/docs/getting-started/tour),
[패턴](/ko/docs/language/patterns).**

작은 표현식 언어를 위한 파서를 직접 만들어 보겠습니다:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

구현하면서 다음 내용을 다룹니다:

- 커서가 UTF-8 바이트 오프셋인 함수 타입 `fn(&Text, Int) -> Maybe<(T, Int)>`로 파서 표현하기.
- 콤비네이터(`map`, `alt`, `seq`, `many`, `opt`) 구현하기.
- 깔끔한 `parser` 모듈 계층 구조 내보내기.
- `tests/` 아래에 단위 테스트 및 속성 기반 테스트와 작은 REPL 추가하기.

## 1. 타입과 모듈 루트 {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// 파서는 UTF-8 바이트 오프셋 `pos`에서 시작하는 입력을 소비하고,
/// `Maybe.Some((value, new_pos))` 또는 매치 실패 시 `Maybe.None`을 반환합니다.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// 우리의 AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// 파싱 오류는 바이트 위치와 예상 설명을 담습니다.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr`는 `parser` 모듈의 공개 인터페이스를 다시 내보냅니다:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. 원자적 콤비네이터 {#2-atomic-combinators}

`Text.len()`은 UTF-8 바이트 단위 길이를 반환하고, `Text.char_at(byte_pos)`는 UTF-8 바이트 경계에서 스칼라 값을 디코딩합니다(입력 끝이나 코드 포인트 중간에서는 `Maybe.None` 반환). `Char.len_utf8()`은 바이트 너비를 제공하며, `Text.slice(start, end)`는 바이트 범위로 슬라이스합니다. `pos`를 일관되게 UTF-8 바이트 단위로 유지하면 모든 콤비네이터가 임의의 유니코드 입력에 대해 건전(sound)하게 동작합니다.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// 단일 문자를 정확히 매칭합니다.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 술어를 만족하는 모든 문자를 매칭합니다.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 연속된 공백(비어 있을 수 있음)을 매칭합니다.
public fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while let Maybe.Some(ch) = input.char_at(p) {
            if !ch.is_whitespace() { break; }
            p += ch.len_utf8();
        }
        Maybe.Some(((), p))
    }
}

/// 특정 키워드(비어 있지 않은 정확한 매치)를 매칭합니다.
public fn keyword(k: &Text) -> Parser<Text> {
    let k = k.clone();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && input.slice(pos, end) == k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### 숫자 파서 {#number-parser}

`src/parser/atoms.vr`에 `number`를 추가하십시오:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 선택적 부호
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // 소수점 앞 숫자들
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // 선택적 소수점 + 추가 숫자들
        if input.char_at(p) == Maybe.Some('.') {
            p += 1;
            while let Maybe.Some(c) = input.char_at(p) {
                if !c.is_ascii_digit() { break; }
                p += c.len_utf8();
            }
        }

        let text = input.slice(start, p);
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. 조합 콤비네이터 {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// 파싱된 값을 변환합니다.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a`를 시도하고, 실패하면 같은 위치에서 `b`를 시도합니다.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 순차 실행: `a`를 실행한 다음 끝 위치에서 `b`를 실행합니다.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 순차 실행 후 왼쪽 값만 유지합니다.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 순차 실행 후 오른쪽 값만 유지합니다.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 0회 이상 반복.
public fn many<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, mut pos| {
        let mut out = [];
        loop {
            match p(input, pos) {
                Maybe.Some((v, new_pos)) => {
                    out.push(v);
                    pos = new_pos;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((out, pos))
    }
}

/// 1회 이상 반복.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// 선택적(Optional) 매칭.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// 토큰으로 감싸고 앞뒤 토큰은 버립니다.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep`으로 구분된 `p`를 1회 이상 파싱합니다.
public fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}
```

## 4. 문법 {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// 표현식: term ((+|-) term)*
public fn expr() -> Parser<Expr> {
    let add_op = map(right(whitespace(), char('+')), |_| "add");
    let sub_op = map(right(whitespace(), char('-')), |_| "sub");
    let op     = alt(add_op, sub_op);

    move |input, pos| {
        let (first, mut p) = term()(input, pos)?;
        let mut acc = first;
        loop {
            let ws = whitespace()(input, p).unwrap();
            p = ws.1;
            match op(input, p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = term()(input, np)?;
                    acc = match which.as_str() {
                        "add" => Expr.Add { left: Heap.new(acc), right: Heap.new(rhs) },
                        "sub" => Expr.Sub { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// 항: factor ((*|/) factor)*
public fn term() -> Parser<Expr> {
    move |input, pos| {
        let (first, mut p) = factor()(input, pos)?;
        let mut acc = first;
        loop {
            let (_, ws_p) = whitespace()(input, p).unwrap();
            let mul_op = char('*');
            let div_op = char('/');
            match alt(map(mul_op, |_| "mul"), map(div_op, |_| "div"))(input, ws_p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = factor()(input, np)?;
                    acc = match which.as_str() {
                        "mul" => Expr.Mul { left: Heap.new(acc), right: Heap.new(rhs) },
                        "div" => Expr.Div { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// 인수: number | '(' expr ')'
public fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if input.char_at(p1) == Maybe.Some('(') {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// 최상위 함수: 전체 입력을 파싱하고, 실패 시 바이트 위치가 포함된 오류를 반환합니다.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 후행 공백 소비
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input" })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression" }),
    }
}
```

## 5. AST 평가기 {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount super.types.Expr;

public fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. `src/main.vr`의 REPL {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF 또는 I/O 오류
            Result.Ok(_) => {}
        }

        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed) {
            Result.Ok(e)    => println(&f"{eval(&e)}"),
            Result.Err(err) => eprintln(&f"error at byte {err.pos}: expected {err.expected}"),
        }
    }
}
```

EOF와 빈 줄을 구분할 필요가 없는 간단한 한 줄 프롬프트의 경우, `core.io.stdio.read_line()`이 `IoResult<Text>`를 반환하는 무인자(zero-argument) 헬퍼도 제공합니다.

## 7. 테스트 {#7-tests}

`verum test`는 `tests/` 아래 파일에 있는 최상위 `@test` 및 `@property` 함수를 자동으로 찾습니다. 파서 테스트는 `tests/parser_test.vr`에 작성하십시오:

```verum
mount cog.parser.{Expr, eval, parse};

fn p(s: &Text) -> Float { eval(&parse(s).unwrap()) }

@test fn numbers() {
    assert_eq(p(&"42"), 42.0);
    assert_eq(p(&"3.14"), 3.14);
    assert_eq(p(&"-7"), -7.0);
}

@test fn precedence() {
    assert_eq(p(&"2 + 3 * 4"), 14.0);
    assert_eq(p(&"(2 + 3) * 4"), 20.0);
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // 좌결합성
}

@test fn whitespace_tolerance() {
    assert_eq(p(&"  1  +  2  *  3  "), 7.0);
}

@test fn parens() {
    assert_eq(p(&"(((42)))"), 42.0);
}

@test fn rejects_unbalanced() {
    assert(parse(&"(1 + 2").is_err());
    assert(parse(&"1 + 2)").is_err());
}

@property
fn round_trip(n: Float) {
    if !n.is_finite() { return; }
    // 렌더링된 유한 부동소수점 수를 파싱하여 원래 값이 나오는지 확인합니다.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // 부동소수점 반올림 오차 범위 내에서 동등함.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. 실행하기 {#8-run-it}

```bash
$ verum test
   test parser_test::numbers                 ... ok
   test parser_test::precedence              ... ok
   test parser_test::whitespace_tolerance    ... ok
   test parser_test::parens                  ... ok
   test parser_test::rejects_unbalanced      ... ok
   test parser_test::round_trip              ... ok (256 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## 설계 노트 {#design-notes}

### 프로토콜 대신 클로저를 사용한 이유는 무엇인가요? {#why-closures-not-a-protocol}

`Parser<T>`를 함수 타입(`fn(&Text, Int) -> Maybe<(T, Int)>`)으로 정의했습니다.
이를 통해 다음과 같은 이점을 얻습니다:
- 오버헤드 없음 — 각 콤비네이터는 단순한 클로저일 뿐입니다.
- 조합 가능성 — 반환 타입이 일반 함수이므로 `Heap<dyn Parser>`로 감쌀 필요가 없습니다.
- 타입 수준 기교 불필요 — 콤비네이터들이 일반 제네릭 함수를 통해 조합됩니다.

### 왜 정제 타입으로 `pos`를 추적하지 않았나요? {#why-not-track-pos-with-refinements}

`pos: Int { 0 <= self && self <= input.len() }`처럼 정제 타입을 적용할 수도 있습니다 — 그러면 솔버가 인덱스가 범위 내에 있음을 증명하고, `input.slice(...)`의 경계 검사를 정적으로 해소할 수 있습니다. 학습 목적을 위해 여기서는 생략했지만, 프로덕션 파서에서는 적용할 가치가 있습니다.

### 재귀적 배리언트에서 `Heap<Expr>`을 사용하는 이유는 무엇인가요? {#why-heap-in-recursive-variants}

합 타입은 태그된 공용체(tagged union)입니다. 다른 `Expr`을 직접 포함하는 배리언트는 무한한 크기를 갖게 됩니다. `Heap<Expr>`은 재귀를 끊어주는 간접 참조(indirection) 역할을 하며, AST 노드당 정확히 한 번의 힙 할당을 수행합니다.

### 오류 메시지 {#error-messages}

실제 파서는 오류 문맥(예상 토큰 집합, 가장 멀리 진행된 오류 위치, 캐럿으로 위치를 표시한 예쁜 소스 출력)을 누적합니다. 이 입문용 버전은 REPL에 충분하며, 오류를 누적하는 콤비네이터 결과 타입을 도입하는 것이 다음 단계입니다.

## 배운 내용 {#what-you-learned}

- **파서 콤비네이터**: 일급 함수 + 제네릭 + 클로저.
- **UTF-8에 안전한 커서 추적**: `Text.char_at`, `Char.len_utf8`, `Text.slice`.
- **재귀적 AST 형태**: 합 타입 + `Heap<T>` 간접 참조.
- **패턴 기반 인터프리터**: `Expr` 배리언트에 대한 `match`.
- **속성 기반 테스트**: `tests/` 아래의 왕복(round-trip) 불변식.

## 다음 단계 {#next}

- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)** — 이 파서에 불변식(예: `AST 크기 ≤ 입력 길이`)을 주석으로 추가해 보십시오.
- 변수, `let`, 함수로 문법을 확장해 보십시오 — 상태를 전달할 `ParserCtx`가 필요할 것입니다. 이것이 실제 컴파일러로 가는 관문입니다.

## 함께 보기 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — `eval`과 오류 처리에 사용된 매칭.
- **[base → Maybe](/ko/docs/stdlib/base#maybe-optional-value)** — 콤비네이터 파싱에서 빛을 발하는 `?` 연산자.
