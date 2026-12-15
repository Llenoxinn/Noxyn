/// From a regex to the smallest machine that recognizes it, in three classic steps.
///
/// 1. Thompson construction (toNfa): every regex case becomes a small machine with one start and one
///    accept state, glued to its parts with ε edges (moves that read nothing).
/// 2. Subset construction (toDfa): an NFA can be in many states at once, so each DFA state stands for
///    the whole set of NFA states it could be in. No NFA state left means the empty set: the dead state.
/// 3. Minimization (minimize, Moore's algorithm): start with two groups, accepting and not. Split a group
///    while two of its states go to different groups on some symbol. What is left together is equivalent.
module Noxyn.Theory.Automata

/// An edge is (from, symbol, to). The symbol None means ε.
type Nfa =
    { Start: int
      Accept: int
      Edges: (int * char option * int) list }

/// Members are the states this one stands for: NFA states after toDfa, DFA states after minimize.
/// Next holds one target per alphabet symbol, in the same order.
type DfaState =
    { Members: int list
      Accepting: bool
      Next: int[] }

/// State 0 is the start. Complete: every state has a target for every symbol.
type Dfa =
    { Alphabet: char list
      States: DfaState[] }

let toNfa (regex: Regex.Regex) : Nfa =
    // Each piece uses the state numbers from `first` up to its accept state, which is always its highest.
    let rec build first regex =
        let wrap inner extraEdges =
            let part = build (first + 1) inner
            let accept = part.Accept + 1

            { Start = first
              Accept = accept
              Edges = (first, None, part.Start) :: (part.Accept, None, accept) :: extraEdges part accept @ part.Edges }

        let skip _ accept = [ first, None, accept ]
        let again part _ = [ part.Accept, None, part.Start ]

        match regex with
        | Regex.Empty ->
            { Start = first
              Accept = first + 1
              Edges = [] }
        | Regex.Epsilon ->
            { Start = first
              Accept = first + 1
              Edges = [ first, None, first + 1 ] }
        | Regex.Symbol c ->
            { Start = first
              Accept = first + 1
              Edges = [ first, Some c, first + 1 ] }
        | Regex.Concat(left, right) ->
            let l = build first left
            let r = build (l.Accept + 1) right

            { Start = l.Start
              Accept = r.Accept
              Edges = (l.Accept, None, r.Start) :: l.Edges @ r.Edges }
        | Regex.Union(left, right) ->
            let l = build (first + 1) left
            let r = build (l.Accept + 1) right
            let accept = r.Accept + 1

            { Start = first
              Accept = accept
              Edges =
                [ first, None, l.Start
                  first, None, r.Start
                  l.Accept, None, accept
                  r.Accept, None, accept ]
                @ l.Edges
                @ r.Edges }
        | Regex.Star inner -> wrap inner (fun part accept -> skip part accept @ again part accept)
        | Regex.Plus inner -> wrap inner again
        | Regex.Optional inner -> wrap inner skip

    build 0 regex

/// Wraps a function so it runs once per distinct input and then remembers the answer.
let private memoize (work: 'key -> 'value) =
    let known = System.Collections.Generic.Dictionary<'key, 'value> HashIdentity.Structural

    fun key ->
        match known.TryGetValue key with
        | true, value -> value
        | _ ->
            let value = work key
            known[key] <- value
            value

/// None when the DFA needs more than `limit` states. It stops as soon as it knows that.
let toDfa (limit: int) (alphabet: char list) (nfa: Nfa) : Dfa option =
    /// Edges out of one state, as (symbol, target) pairs.
    let edgesFrom =
        let edges = nfa.Edges |> List.groupBy (fun (from, _, _) -> from) |> dict

        fun state ->
            match edges.TryGetValue state with
            | true, found -> [ for _, symbol, target in found -> symbol, target ]
            | _ -> []

    /// Adds every state reachable through ε edges alone.
    let rec closure seen states =
        match states with
        | [] -> seen
        | state :: rest when Set.contains state seen -> closure seen rest
        | state :: rest ->
            let reached = [ for symbol, target in edgesFrom state do if symbol.IsNone then target ]
            closure (Set.add state seen) (reached @ rest)

    // `subsets` grows while we walk it: each row of the table can discover new subsets.
    let subsets = ResizeArray<Set<int>>()
    let rows = ResizeArray<int[]>()

    let numberOf =
        memoize (fun subset ->
            subsets.Add subset
            subsets.Count - 1)

    // Remembering closures matters: a big alphabet asks for the same few thousands of times.
    let goTo = memoize (fun states -> states |> closure Set.empty |> numberOf)
    goTo [ nfa.Start ] |> ignore

    while rows.Count < subsets.Count && subsets.Count <= limit do
        let moves = subsets[rows.Count] |> Seq.collect edgesFrom |> List.ofSeq |> List.groupBy fst |> dict

        rows.Add
            [| for symbol in alphabet ->
                   match moves.TryGetValue(Some symbol) with
                   | true, edges -> edges |> List.map snd |> goTo
                   | _ -> goTo [] |]

    if subsets.Count > limit then
        None
    else
        Some
            { Alphabet = alphabet
              States =
                [| for subset, next in Seq.zip subsets rows ->
                       { Members = List.ofSeq subset
                         Accepting = subset.Contains nfa.Accept
                         Next = next } |] }

/// Runs the DFA on a word. Every symbol of the word must be in the alphabet.
let accepts (dfa: Dfa) (word: string) : bool =
    let step state symbol =
        dfa.States[state].Next[List.findIndex ((=) symbol) dfa.Alphabet]

    dfa.States[Seq.fold step 0 word].Accepting

/// A dead state rejects and can never be left.
let isDead (dfa: Dfa) (index: int) : bool =
    not dfa.States[index].Accepting && dfa.States[index].Next |> Array.forall ((=) index)

/// Returns the minimal DFA and, for each round, the group number of every original state.
let minimize (dfa: Dfa) : Dfa * int[] list =
    /// Equal keys get the same number, counting from 0 in order of first appearance.
    let number keys =
        let numbers = keys |> Array.distinct |> Array.mapi (fun i key -> key, i) |> dict
        keys |> Array.map (fun key -> numbers[key])

    let rec refine rounds (groups: int[]) =
        let split =
            dfa.States
            |> Array.mapi (fun i state -> groups[i], state.Next |> Array.map (fun target -> groups[target]))
            |> number

        if split = groups then
            List.rev rounds, groups
        else
            refine (split :: rounds) split

    let start = dfa.States |> Array.map _.Accepting |> number
    let rounds, groups = refine [ start ] start

    let states =
        groups
        |> Array.indexed
        |> Array.groupBy snd
        |> Array.map (fun (_, members) ->
            let first = fst members[0]

            { Members = members |> Array.map fst |> List.ofArray
              Accepting = dfa.States[first].Accepting
              Next = dfa.States[first].Next |> Array.map (fun target -> groups[target]) })

    { dfa with States = states }, rounds
