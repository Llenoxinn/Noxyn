/// Do two DFAs accept the same strings?
///
/// Run both machines side by side and look at the pair of states they are in. If a pair ever disagrees
/// (one accepts, the other does not), the word that led there is a counterexample. If every reachable
/// pair agrees, no word can tell the machines apart. Pairs are visited breadth first, which means all
/// words of length 1 before length 2 and so on, so the first counterexample found is a shortest one.
module Noxyn.Theory.Equivalence

/// One pair of states and the first word that reaches it.
type Visit =
    { Word: string
      Left: int
      Right: int }

type Comparison =
    { Counterexample: string option // None means equivalent
      Visits: Visit list
      VisitCount: int }

/// Both DFAs must be complete and use the same alphabet. Lists only the first `shown` visits.
let compare (shown: int) (left: Automata.Dfa) (right: Automata.Dfa) : Comparison =
    // Words are kept as lists with the newest symbol first, so that long words can share their beginnings.
    let text word =
        word |> List.rev |> List.toArray |> System.String

    let queue = ResizeArray [ [], 0, 0 ]
    let seen = System.Collections.Generic.HashSet [ 0, 0 ]

    let rec visit index =
        if index = queue.Count then
            None, index
        else
            let word, l, r = queue[index]

            if left.States[l].Accepting <> right.States[r].Accepting then
                Some(text word), index + 1
            else
                left.Alphabet
                |> List.iteri (fun i symbol ->
                    let pair = left.States[l].Next[i], right.States[r].Next[i]

                    if seen.Add pair then
                        queue.Add(symbol :: word, fst pair, snd pair))

                visit (index + 1)

    let counterexample, count = visit 0

    { Counterexample = counterexample
      VisitCount = count
      Visits =
        [ for word, l, r in Seq.truncate (min shown count) queue ->
              { Word = text word
                Left = l
                Right = r } ] }
