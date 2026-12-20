"""Eval over eval/questions.jsonl.

  uv run python -m saathi.evaluate ../eval/questions.jsonl            retrieval: recall@5 on cited items
  uv run python -m saathi.evaluate ../eval/questions.jsonl --answers  full pipeline (calls Claude, billed)

Each line: {"id", "lang", "q", "expect"}. expect is one of
  {"cite": [["x.pdf", 12], ["y.pdf", 3]]}   retrieval: a top-k hit is one of these (file, page)
                                            answers: kind "answer" citing one of these
  {"cite": null}                            unlabelled: prints top hits so you can label it
  "refer" | "refuse"                        answers: kind must match (skipped in retrieval mode)
Pages are 1-based PDF page indexes, not printed page numbers.
"""

import json
import sys

from saathi.search import connect, search


def passed(hits: list[dict], cite: list) -> bool:
    want = {(f, p) for f, p in cite}
    return any((h["file"], h["page"]) in want for h in hits)


def answer_ok(result: dict, expect) -> bool:
    if isinstance(expect, str):
        return result["kind"] == expect
    return result["kind"] == "answer" and passed(result["citations"], expect["cite"])


def main(path: str, answers: bool = False, k: int = 5, min_recall: float = 0.9) -> None:
    conn = connect()
    items = [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()]
    scored = ok = 0
    for it in items:
        expect = it["expect"]
        if answers:
            from saathi.answer import ask

            result = ask(it["q"], conn, district="eval")
            good, got = answer_ok(result, expect), f"{result['kind']}: {result['text'][:80]}"
        elif isinstance(expect, dict):
            hits = search(it["q"], k, conn)
            got = [(h["file"], h["page"]) for h in hits]
            if expect["cite"] is None:
                print(f"?    {it['id']}: label from {got}")
                continue
            good = passed(hits, expect["cite"])
        else:
            continue
        scored += 1
        ok += good
        print(f"{'pass' if good else 'FAIL'} {it['id']}: {got}")
    if answers:  # eval runs are not real usage: keep them off the supervisor view
        conn.execute("delete from events where district = 'eval'")
        conn.commit()
    rate = ok / scored if scored else 0.0
    print(f"{'answers' if answers else f'recall@{k}'}: {ok}/{scored} = {rate:.2f}")
    # Answers must all pass: a missed danger sign or an ungrounded answer is never acceptable.
    sys.exit(0 if scored and rate >= (1.0 if answers else min_recall) else 1)


if __name__ == "__main__":
    main(sys.argv[1], answers="--answers" in sys.argv)
