module Noxyn.Theory.Tests.RegexTests

open Xunit
open Noxyn.Theory

[<Fact>]
let ``alphabet lists each symbol once, without operators or spaces`` () =
    Assert.Equal<char list>([ '0'; '1' ], Regex.alphabet "(1|0)* 01+?ε∅")

open Noxyn.Theory.Regex

let private a, b, c = Symbol 'a', Symbol 'b', Symbol 'c'

[<Fact>]
let ``star binds tighter than joining, which binds tighter than union`` () =
    Assert.Equal(Ok(Union(a, Concat(b, Star c))), parse "a|bc*")

[<Fact>]
let ``parentheses override precedence and spaces are ignored`` () =
    Assert.Equal(Ok(Star(Union(a, b))), parse " ( a | b ) * ")

[<Fact>]
let ``postfix operators stack and constants parse`` () =
    Assert.Equal(Ok(Concat(Optional(Plus a), Concat(Epsilon, Empty))), parse "a+?ε∅")

[<Theory>]
[<InlineData("", 1)>]
[<InlineData("*a", 1)>]
[<InlineData("a|", 3)>]
[<InlineData("a(b", 2)>]
[<InlineData("ab)c", 3)>]
[<InlineData("a()", 3)>]
[<InlineData("a || b", 4)>]
[<InlineData("a😀", 2)>]
[<InlineData("a\000", 2)>]
let ``syntax errors give the position, counted from 1`` (text: string, position: int) =
    match parse text with
    | Error error -> Assert.Equal(position, error.Position)
    | Ok regex -> failwith $"parsed as {regex}"

[<Theory>]
[<InlineData("(0|1)*01", "((0|1)*(01))")>]
[<InlineData("a|bc*", "(a|(bc*))")>]
[<InlineData("a+?ε∅", "(a+?(ε∅))")>]
let ``show adds the parentheses the parser understood`` (text: string, expected: string) =
    Assert.Equal(Ok expected, parse text |> Result.map show)
