---- MODULE RollbackRefetch ----
\* Design check for the rollback fix: a refetch may overlap optimistic writes.
\* Each write has its own field. The server commits before the client hears.
EXTENDS Naturals, Sequences
CONSTANTS Writes, MaxFetches, RefetchAfterOverlap, KeepsPending
VARIABLES cache, base, pending, server, state, fetch, fetches, dirty
vars == <<cache, base, pending, server, state, fetch, fetches, dirty>>
Clean == [w \in Writes |-> 0]
None == [read |-> FALSE, active |-> FALSE, val |-> Clean]
RECURSIVE Apply(_,_)
Apply(b, ws) == IF ws = <<>> THEN b ELSE Apply([b EXCEPT ![Head(ws)] = 1], Tail(ws))
Without(ws, w) == SelectSeq(ws, LAMBDA x : x # w)
Init == /\ cache = Clean /\ base = Clean /\ server = Clean /\ pending = <<>>
        /\ state = [w \in Writes |-> "idle"] /\ fetch = None /\ fetches = 0 /\ dirty = FALSE
Start(w) == /\ state[w] = "idle" /\ state' = [state EXCEPT ![w] = "sent"]
            /\ pending' = Append(pending, w) /\ cache' = Apply(base, pending')
            /\ UNCHANGED <<base, server, fetch, fetches, dirty>>
Commit(w) == /\ state[w] = "sent" /\ state' = [state EXCEPT ![w] = "committed"]
             /\ server' = [server EXCEPT ![w] = 1]
             /\ UNCHANGED <<cache, base, pending, fetch, fetches, dirty>>
\* A fetch in flight when a write settles may have read the server too early.
Settle == dirty' = (dirty \/ (RefetchAfterOverlap /\ fetch.active))
Ack(w) == /\ state[w] = "committed" /\ state' = [state EXCEPT ![w] = "ok"]
          /\ base' = [base EXCEPT ![w] = 1] /\ pending' = Without(pending, w)
          /\ cache' = Apply(base', pending') /\ Settle
          /\ UNCHANGED <<server, fetch, fetches>>
Fail(w) == /\ state[w] = "sent" /\ state' = [state EXCEPT ![w] = "failed"]
           /\ pending' = Without(pending, w) /\ cache' = Apply(base, pending')
           /\ UNCHANGED <<base, server, fetch, fetches, dirty>>
Fetch == /\ ~fetch.active /\ fetches < MaxFetches /\ fetches' = fetches + 1
         /\ fetch' = [None EXCEPT !.active = TRUE]
         /\ UNCHANGED <<cache, base, pending, server, state, dirty>>
\* Invalidating cancels the running fetch and starts another.
Restart == /\ dirty /\ fetch' = [None EXCEPT !.active = TRUE] /\ dirty' = FALSE
           /\ UNCHANGED <<cache, base, pending, server, state, fetches>>
Read == /\ fetch.active /\ ~fetch.read /\ fetch' = [fetch EXCEPT !.read = TRUE, !.val = server]
        /\ UNCHANGED <<cache, base, pending, server, state, fetches, dirty>>
Land == /\ fetch.active /\ fetch.read /\ ~dirty /\ base' = fetch.val
        /\ cache' = (IF KeepsPending THEN Apply(base', pending) ELSE base')
        /\ fetch' = None /\ UNCHANGED <<pending, server, state, fetches, dirty>>
Next == Fetch \/ Restart \/ Read \/ Land \/ \E w \in Writes : Start(w) \/ Commit(w) \/ Ack(w) \/ Fail(w)
Spec == Init /\ [][Next]_vars
Quiet == (\A w \in Writes : state[w] \in {"idle","ok","failed"}) /\ ~fetch.active /\ ~dirty
SettlesOnServer == Quiet => cache = server
PendingStaysVisible == \A w \in Writes : state[w] \in {"sent","committed"} => cache[w] = 1
NeverOverlapped == ~(Quiet /\ fetches > 0 /\ \E a, b \in Writes : state[a] = "ok" /\ state[b] = "failed")
====
