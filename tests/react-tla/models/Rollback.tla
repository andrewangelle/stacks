---- MODULE Rollback ----
EXTENDS Naturals, Sequences
CONSTANTS Writes, SameField, WholeTreeSnapshot
VARIABLES cache, server, base, pending, snap, state, screen
vars == <<cache, server, base, pending, snap, state, screen>>
Store == INSTANCE ExternalStoreContract WITH Snapshots <- {}, Subscriptions <- {}, observation <- screen
Field(w) == IF SameField THEN 1 ELSE w
Fields == {Field(w) : w \in Writes}
Clean == [f \in Fields |-> 0]
RECURSIVE Apply(_,_)
Apply(b, ws) == IF ws = <<>> THEN b ELSE Apply([b EXCEPT ![Field(Head(ws))] = Head(ws)], Tail(ws))
Without(ws, w) == SelectSeq(ws, LAMBDA x : x # w)
Init == /\ cache = Clean /\ server = Clean /\ base = Clean /\ pending = <<>>
        /\ snap = [w \in Writes |-> Clean] /\ state = [w \in Writes |-> "idle"] /\ screen = Clean
Start(w) == /\ state[w] = "idle" /\ state' = [state EXCEPT ![w] = "pending"]
            /\ snap' = [snap EXCEPT ![w] = cache]
            /\ cache' = [cache EXCEPT ![Field(w)] = w]
            /\ pending' = Append(pending, w) /\ UNCHANGED <<server, base, screen>>
Succeed(w) == /\ state[w] = "pending" /\ state' = [state EXCEPT ![w] = "ok"]
              /\ server' = [server EXCEPT ![Field(w)] = w]
              /\ base' = server' /\ pending' = Without(pending, w)
              /\ cache' = (IF WholeTreeSnapshot THEN cache ELSE Apply(base', pending'))
              /\ UNCHANGED <<snap, screen>>
Fail(w) == /\ state[w] = "pending" /\ state' = [state EXCEPT ![w] = "failed"]
           /\ pending' = Without(pending, w)
           /\ cache' = (IF WholeTreeSnapshot THEN snap[w] ELSE Apply(base, pending'))
           /\ UNCHANGED <<server, base, snap, screen>>
Render == /\ screen # cache /\ screen' = cache /\ Store!Reads(cache, screen')
          /\ UNCHANGED <<cache, server, base, pending, snap, state>>
Next == Render \/ \E w \in Writes : Start(w) \/ Succeed(w) \/ Fail(w)
Spec == Init /\ [][Next]_vars
Settled == (\A w \in Writes : state[w] \in {"ok","failed"}) /\ screen = cache
KeepsCommitted == Settled => \A f \in Fields : server[f] # 0 => screen[f] = server[f]
DropsFailed == Settled => \A f \in Fields : screen[f] # 0 => state[screen[f]] # "failed"
NeverMixed == ~(Settled /\ \E a, b \in Writes : state[a] = "ok" /\ state[b] = "failed")
====
