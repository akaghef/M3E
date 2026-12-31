module workspace_view
open util/ordering[Step] as ord
// FC10/11. One device subscribed to two workspaces. A version denotes
// a durable remote commit, identified by workspace as well as its position.
// Changes by another device may arrive while the local device is offline.
sig Space {}
abstract sig Connection {}
one sig Connected, Unreachable, Refused extends Connection {}
abstract sig Policy {}
one sig Isolated, MixSpaces, PromoteOnReceive, PaintLate extends Policy {}
one sig Protocol { policy: one Policy }
abstract sig Event {}
one sig Init, Commit, Edit, Link, Pull, LoseNotice, Paint, Refresh extends Event {}
sig Step {
  event: one Event, where: lone Space, notice: lone Step,
  link: Space -> one Connection,
  // saved and shown point to Commit events, notices to Pull events.
  saved, shown: Space -> lone Step,
  drafts, messages: set Step
}
fun earlier[s: Step]: set Step { ord/prevs[s] + s }
fun commits[s: Step,w: Space]: set Step { earlier[s] & event.Commit & where.w }
fun latest[s: Step,w: Space]: lone Step { ord/max[commits[s,w]] }
fun displayed[s: Step,w: Space]: set Step {
  { k: commits[s,w] | some v: w.(s.shown) | k in earlier[v] }
}
fun ownDrafts[s: Step,w: Space]: set Step { s.drafts & where.w }
pred transition[s,t: Step] {
  t.event != Init
  one t.where
  some t.notice iff t.event in Paint + LoseNotice
  let w = t.where, n = t.notice, pol = Protocol.policy {
    t.event = Pull implies w.(s.link) = Connected and some latest[s,w]
    some n implies {
      n in s.messages
      n.where = w
    }
    t.event = Link implies w.(t.link) != w.(s.link)
    t.event != Link implies t.link = s.link
    t.link - (w <: t.link) = s.link - (w <: s.link)
    t.drafts = (t.event = Edit => s.drafts + t else s.drafts)
    t.messages = (t.event = Pull => s.messages + t else s.messages - n)
    t.saved = (t.event = Pull => s.saved ++ (w -> latest[s,w]) else s.saved)
    let target = (pol = MixSpaces => Space else w),
        delivery = n.where.(n.saved),
        prior = w.(s.shown),
        newer = no prior or prior in ord/prevs[delivery],
        image = (t.event = Refresh => w.(s.saved) else
          (t.event = Pull and pol = PromoteOnReceive) => latest[s,w] else
          (t.event = Paint and (newer or pol = PaintLate)) => delivery else none) |
      t.shown = s.shown ++ (target -> image)
  }
}
fact History {
  let s = ord/first {
    s.event = Init and no s.where and no s.notice
    no s.saved + s.shown
    no s.drafts + s.messages
    s.link = Space -> Connected
  }
  all t: Step - ord/first | transition[ord/prev[t],t]
}
pred separate {
  all t: Step - ord/first, w: Space - t.where | let s = ord/prev[t] {
    w.(s.link) = w.(t.link)
    w.(s.saved) = w.(t.saved)
    w.(s.shown) = w.(t.shown)
    ownDrafts[s,w] = ownDrafts[t,w]
    commits[s,w] = commits[t,w]
  }
}
pred noRegression {
  all t: Step - ord/first,w: Space | displayed[ord/prev[t],w] in displayed[t,w]
}
pred actualPaint {
  all t: Step - ord/first | t.shown != ord/prev[t].shown implies t.event in Paint + Refresh
}
assert GlobalCache { Protocol.policy = MixSpaces implies separate }
assert PullMeansDrawn { Protocol.policy = PromoteOnReceive implies actualPaint }
assert OldNotice { Protocol.policy = PaintLate implies noRegression }
assert ViewSafety {
  Protocol.policy = Isolated implies {
    separate and actualPaint and noRegression
    all t: Step, w: Space {
      w.(t.shown) in commits[t,w]
      some w.(t.shown) implies some v: w.(t.saved) | w.(t.shown) in earlier[v]
      t.event = Refresh and t.where = w implies w.(t.shown) = w.(t.saved)
    }
  }
}
missingNotice: run { Protocol.policy = Isolated and
  some p: Step | p.event = LoseNotice and p.shown != p.saved and no p.messages and
    ord/next[p].event = Refresh and ord/next[p].shown = p.saved
} for exactly 2 Space, exactly 5 Step
reverseNotices: run { Protocol.policy = Isolated and
  some disj p,q: Step | p.event = Paint and q.event = Paint and p.where = q.where and
    ord/lt[p,q] and ord/lt[q.notice,p.notice] and
    p.notice.saved != q.notice.saved and p.shown = q.shown and some p.shown
} for exactly 2 Space, exactly 7 Step
isolatedRefusal: run { Protocol.policy = Isolated and
  some disj a,b: Space | let s = ord/last |
    a.(s.link) = Refused and some ownDrafts[s,a] and
    b.(s.link) = Connected and some b.(s.shown) and no ownDrafts[s,b]
} for exactly 2 Space, exactly 6 Step
check GlobalCache for exactly 2 Space, exactly 4 Step expect 1
check PullMeansDrawn for exactly 2 Space, exactly 3 Step expect 1
check OldNotice for exactly 2 Space, exactly 7 Step expect 1
check ViewSafety for exactly 2 Space, exactly 8 Step
