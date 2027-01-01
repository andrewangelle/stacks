---- MODULE CardDraft ----
EXTENDS Naturals, Sequences
CONSTANTS Cards, MaxToken, KeyedByCard
VARIABLES card, frame, retired, draft, db
vars == <<card, frame, retired, draft, db>>
Life == INSTANCE LifetimeEnvironment
CardKey(c) == IF KeyedByCard THEN Life!Key(c) ELSE Life!NoKey
View(c, token) == Life!Frame("CardRoute", "modal", FALSE, <<Life!Child(CardKey(c), "direct", token)>>)
Token(f) == f.children[1].token
Init == \E c \in Cards : /\ card = c /\ frame = View(c, 1) /\ retired = {}
                         /\ draft = "none" /\ db = [x \in Cards |-> "none"]
Type == draft = "none" /\ draft' = card /\ UNCHANGED <<card, frame, retired, db>>
Follow(c) == /\ c # card /\ card' = c
             /\ \E t \in 1..MaxToken :
                  /\ frame' = View(c, t) /\ Life!Step(frame, frame', retired)
                  /\ draft' = (IF t = Token(frame) THEN draft ELSE "none")
             /\ retired' = Life!Retirement(frame, frame', retired) /\ UNCHANGED db
Save == draft # "none" /\ db' = [db EXCEPT ![card] = draft] /\ draft' = "none" /\ UNCHANGED <<card, frame, retired>>
Next == Type \/ Save \/ \E c \in Cards : Follow(c)
Spec == Init /\ [][Next]_vars
SavedToOwner == \A c \in Cards : db[c] \in {"none", c}
NeverSaved == \A c \in Cards : db[c] = "none"
====
