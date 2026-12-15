module Noxyn.Theory.Tests.AutomataTests

open Xunit
open Noxyn.Theory
open Noxyn.Theory.Automata

let private regex text =
    match Regex.parse text with
    | Ok tree -> tree
    | Error error -> failwith $"{text}: {error}"

let private nfa text = toNfa (regex text)

let private dfa text =
    toDfa 512 (Regex.alphabet text) (nfa text) |> Option.get

let private accepts (dfa: Dfa) (input: string) =
    let next state symbol = dfa.States[state].Next[List.findIndex ((=) symbol) dfa.Alphabet]
    dfa.States[Seq.fold next 0 input].Accepting

/// Every string over the alphabet up to the given length.
let rec private strings alphabet length =
    if length = 0 then
        [ "" ]
    else
        "" :: [ for c in alphabet do
                    for rest in strings alphabet (length - 1) do
                        string c + rest ]
        |> List.distinct

[<Fact>]
let ``Thompson NFA for a symbol is two states and one edge`` () =
    Assert.Equal({ Start = 0; Accept = 1; Edges = [ 0, Some 'a', 1 ] }, nfa "a")

[<Fact>]
let ``Thompson NFA for a star can skip and repeat`` () =
    let expected = set [ 0, None, 1; 0, None, 3; 1, Some 'a', 2; 2, None, 1; 2, None, 3 ]
    Assert.Equal<Set<_>>(expected, set (nfa "a*").Edges)

[<Fact>]
let ``(0|1)*01 has a minimal DFA with 3 states`` () =
    let minimal, _ = minimize (dfa "(0|1)*01")
    Assert.Equal(3, minimal.States.Length)

// The .NET regex engine is an independent judge: both must agree on every short string.
[<Theory>]
[<InlineData("(0|1)*01", "(0|1)*01")>]
[<InlineData("0+1?|(10)*", "0+1?|(10)*")>]
[<InlineData("(0?1)+0*", "(0?1)+0*")>]
[<InlineData("((0|1)(0|1))*", "((0|1)(0|1))*")>]
[<InlineData("0**1+?", "((0*)*)((1+)?)")>]
[<InlineData("(0|ε)1∅|01*", "01*")>]
let ``DFA and minimal DFA accept exactly what the .NET engine accepts`` (text: string, dotNet: string) =
    let full = dfa text
    let minimal, _ = minimize full
    let judge = System.Text.RegularExpressions.Regex $"^(?:{dotNet})$"

    for input in strings [ '0'; '1' ] 7 do
        Assert.True((judge.IsMatch input = accepts full input), $"DFA on '{input}'")
        Assert.True((judge.IsMatch input = accepts minimal input), $"minimal DFA on '{input}'")

[<Fact>]
let ``a missing transition goes to one dead state`` () =
    let full = toDfa 512 [ 'a'; 'b' ] (nfa "a") |> Option.get
    let dead = full.States |> Array.filter (fun s -> s.Members.IsEmpty)
    Assert.Equal(1, dead.Length)
    Assert.True(isDead full (full.States |> Array.findIndex _.Members.IsEmpty))
    Assert.All(full.States, fun s -> Assert.Equal(2, s.Next.Length))

[<Fact>]
let ``minimal states list the DFA states they merge and the rounds that split them`` () =
    let full = dfa "(0|1)*01"
    let minimal, rounds = minimize full
    Assert.Equal<int list>([ 0 .. full.States.Length - 1 ], minimal.States |> List.ofArray |> List.collect _.Members |> List.sort)
    Assert.Equal<int[]>(full.States |> Array.map (fun s -> if s.Accepting then 1 else 0), List.head rounds)
    Assert.Equal(3, (List.last rounds |> Array.distinct).Length)

// "The 9th symbol from the end is 0" needs 2^9 states, plus the start state that nothing returns to.
[<Fact>]
let ``subset construction allows exactly the limit and stops above it`` () =
    let build limit = toDfa limit [ '0'; '1' ] (nfa ("(0|1)*0" + String.replicate 8 "(0|1)"))
    Assert.Equal(Some 513, build 513 |> Option.map _.States.Length)
    Assert.True((build 512).IsNone)

[<Theory>]
[<InlineData("ε", true)>]
[<InlineData("∅", false)>]
let ``a regex without symbols still gives a one-state DFA`` (text: string, accept: bool) =
    let minimal, _ = minimize (dfa text)
    Assert.Equal<bool[]>([| accept |], minimal.States |> Array.map _.Accepting)

[<Fact>]
let ``a long regex with a big alphabet compiles quickly`` () =
    let symbols = [ for i in 0..69 -> string (char (0x4E00 + i)) ]
    let text = "(" + String.concat "|" symbols + ")*" + symbols[0] + String.replicate 7 $"({symbols[0]}|{symbols[1]})"
    let watch = System.Diagnostics.Stopwatch.StartNew()
    Assert.Equal(256, (dfa text |> minimize |> fst).States.Length)
    Assert.True(watch.Elapsed.TotalSeconds < 5.0, $"took {watch.Elapsed}") // it took 23 s before closures were cached
