module Noxyn.Theory.Tests.EquivalenceTests

open Xunit
open Noxyn.Theory
open Noxyn.Theory.Equivalence

let private compareText (left: string) (right: string) =
    let alphabet = Regex.alphabet (left + right)

    let dfa text =
        match Regex.parse text with
        | Ok regex -> Automata.toNfa regex |> Automata.toDfa 513 alphabet |> Option.get
        | Error error -> failwith $"{text}: {error}"

    compare 50 (dfa left) (dfa right)

[<Theory>]
[<InlineData("(a|b)*", "(a*b*)*")>]
[<InlineData("a+", "aa*")>]
[<InlineData("a?", "a|ε")>]
[<InlineData("∅*", "ε")>]
[<InlineData("a∅", "∅")>]
let ``equivalent regexes have no counterexample`` (left: string, right: string) =
    Assert.Equal(None, (compareText left right).Counterexample)

[<Theory>]
[<InlineData("a*", "a+", "")>]
[<InlineData("(a|b)*", "(ab)*", "a")>]
[<InlineData("a*", "a?", "aa")>]
[<InlineData("a", "a|b", "b")>] // b is only in the second alphabet
[<InlineData("(0|1)*", "(0|1)*0(0|1)*|1?1?", "111")>]
let ``different regexes give a shortest counterexample`` (left: string, right: string, expected: string) =
    Assert.Equal(Some expected, (compareText left right).Counterexample)

[<Fact>]
let ``visits list the pairs in the order they were reached, with the word that reached them`` () =
    let result = compareText "a" "a"

    Assert.Equal<Visit list>(
        [ { Word = ""; Left = 0; Right = 0 }
          { Word = "a"; Left = 1; Right = 1 }
          { Word = "aa"; Left = 2; Right = 2 } ],
        result.Visits
    )

    Assert.Equal(3, result.VisitCount)

[<Fact>]
let ``only the first visits are listed, but all are counted`` () =
    let text = String.replicate 60 "a"
    let result = compareText text text
    Assert.Equal(50, result.Visits.Length)
    Assert.Equal(62, result.VisitCount)
