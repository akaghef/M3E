"""Annotate one round of three-player ORRERY Mail observations for Agent Network."""


def describe_round(messages, players):
    """Use one topic in arrival order and the agreed order of three (id, name) pairs.

    Each move includes the chain so far. The fifth goes to both peers and each
    replies to its sender. Never count the same peer's receipt twice.
    """
    (first, _), (finisher, _), (third, _) = players
    peers = {first, third}
    chain = []
    finals = {}
    receipts = set()

    def progress():
        if receipts == peers:
            return "しりとり終了 · 5手 · 2人とも受領"
        if len(finals) < 2:
            return "しりとり 5手目 · 1人に到着"
        if not receipts:
            return "しりとり 5手目 · 2人の受領待ち"
        waiting = next(name for actor, name in players if actor in peers - receipts)
        return f"しりとり 5手目 · {waiting} の受領待ち"

    for message in messages:
        sender, recipient = message["sourceActorId"], message["targetActorId"]
        body = message["body"].strip()
        if body == "受領" and recipient == finisher and sender in finals:
            receipts.add(sender)
            message["replyToId"] = finals[sender]
            message["caption"] = progress()
            continue
        words = [word.strip() for word in body.split("→")]
        n = len(words)
        if not all(words) or n > 5 or sender != players[(n - 1) % 3][0]:
            continue
        if n < 5:
            target, name = players[n % 3]
            if recipient != target or words[:-1] != chain:
                continue
            chain = words
            message["caption"] = f"しりとり {n}/5手 · 次は {name}"
        elif recipient in peers and (words[:-1] == chain or words == chain):
            chain = words
            finals[recipient] = message["id"]
            message["caption"] = progress()
