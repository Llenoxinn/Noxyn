module Noxyn.Theory.Tests.RegexTests

open Xunit
open Noxyn.Theory

[<Fact>]
let ``alphabet lists each symbol once, without operators or spaces`` () =
    Assert.Equal<char list>([ '0'; '1' ], Regex.alphabet "(1|0)* 01+?ε∅")
