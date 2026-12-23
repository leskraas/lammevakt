import argparse
import json
import math
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

from .answers import CANNOT_TELL, PARTS, QUESTIONS, read_answers
from .claude import ANSWER_TOKENS, EFFORTS, KEY, PRICES, PRICES_READ, CannotGoOn, Claude, estimated_tokens_in, price
from .models import ALWAYS_RIGHT, MODELS, always_right
from .question import QUESTION, VERSION
from .report import outcome_of, report

FAILURES_IN_A_ROW = 3  # then the API is down or the request is wrong, and the rest would say nothing about the model
RUNS = Path(__file__).parent.parent / "runs"


def positive(text):
    value = float(text)
    if not 0 < value < math.inf:
        raise ValueError
    return value


def a_model(name):
    known = [*MODELS, ALWAYS_RIGHT, *PRICES]
    if name not in known:
        raise argparse.ArgumentTypeError(f"{name!r} is no stand-in and has no price in claude.py, choose from {', '.join(known)}")
    return name


def ask(model, picture):
    given = model(picture)
    for question, values in QUESTIONS.items():
        if given.get(question) not in (*values, CANNOT_TELL):
            sys.exit(f"stopped at picture {picture.name!r}: {given.get(question)!r} is no answer about {question}")
    return {"given": given}


def ask_all(rows, folder, ask_one, limit, save):
    """The rows with their answers, and why it stopped before the last, or None. Paid answers are saved as they come."""
    done, spent, failures = [], 0, 0
    for row in rows:
        if spent >= limit:
            return done, f"the limit of ${limit:g} was reached"
        try:
            answer = ask_one(folder / row["picture"])
        except CannotGoOn as error:
            return done, str(error)
        done.append({**row, **answer})
        spent += answer.get("cost", 0) + answer.get("may_have_cost", 0)
        if "cost" in answer or "no_answer" in answer:
            save(done)
            print(f"{len(done)} of {len(rows)}, ${spent:.4f} so far", file=sys.stderr)
        failures = failures + 1 if "api_failed" in answer else 0
        if failures == FAILURES_IN_A_ROW:
            return done, f"{failures} questions in a row failed, the last with {answer['no_answer']}. See https://status.claude.com and the Claude Console"
    return done, None


def main(argv=None):
    parser = argparse.ArgumentParser(prog="picture_test", description="Score a model's answers about a folder of pictures.")
    parser.add_argument("folder", type=Path, help="the folder of pictures")
    parser.add_argument("answers", type=Path, help="the answer file, a CSV")
    parser.add_argument("model", type=a_model, help=", ".join([*MODELS, ALWAYS_RIGHT, *PRICES]))
    parser.add_argument("--part", choices=PARTS, required=True, help="only judge can say passed or failed")
    parser.add_argument("--questions-a-minute", type=positive, default=1)
    parser.add_argument("--hours-a-night", type=positive, default=8)
    parser.add_argument("--weeks-a-season", type=positive, default=6)
    parser.add_argument("--real", action="store_true", help=f"ask Claude and pay for it, with the key in {KEY}; without it, a dry run")
    parser.add_argument("--limit", type=positive, default=10, help="the most a real run may cost, in dollars (10)")
    parser.add_argument("--effort", choices=EFFORTS, default="low", help="how much Claude thinks (low)")
    parser.add_argument("--runs", type=Path, default=RUNS, help="where the run gets its folder")
    args = parser.parse_args(argv)
    paid = None
    try:
        rows = [row for row in read_answers(args.answers, args.folder) if row["part"] == args.part]
        if args.model in PRICES:
            tokens_in = sum(estimated_tokens_in(args.folder / row["picture"]) for row in rows)
            tokens_out = ANSWER_TOKENS * len(rows)
            estimate = price(args.model, tokens_in, tokens_out)
            about = (
                f"{len(rows)} questions to {args.model}, about {tokens_in} tokens in and {tokens_out} out "
                f"(assumed: {ANSWER_TOKENS} per answer), about ${estimate:.4f}"
            )
            if not args.real:
                print(f"dry run, nothing asked: {about}. Add --real to ask and pay.")
                return
            if estimate > args.limit:
                raise ValueError(f"{about}, is over the limit of ${args.limit:g}")
            claude = Claude(args.model, args.effort, os.environ.get(KEY))
            paid = {
                "effort": args.effort, "question_version": VERSION, "question": QUESTION, "limit": args.limit,
                "price": PRICES[args.model], "prices_read": PRICES_READ,
                "questions_a_season": args.questions_a_minute * 60 * 24 * 7 * args.weeks_a_season,
            }
        # Before the first question, so that no answer is lost for want of a place to save it.
        started = datetime.now(UTC).strftime("%Y%m%d-%H%M%S-%f")
        run = args.runs / f"{started}-{args.model}-{args.part}"
        run.mkdir(parents=True)
    except (OSError, ValueError, CannotGoOn) as error:
        sys.exit(f"nothing asked: {error}")

    a_night = args.questions_a_minute * 60 * args.hours_a_night

    def save(done, stopped=None):
        saved = {
            "model": args.model, "part": args.part, "questions_a_night": a_night, **(paid or {}),
            "pictures_in_all": len(rows), "stopped": stopped, "pictures": done,
        }
        # In one step, so that a run cut off while saving keeps the answers before.
        half = run / "answers.json.part"
        half.write_text(json.dumps(saved, indent=1, ensure_ascii=False), encoding="utf-8")
        half.replace(run / "answers.json")

    if paid:
        ask_one = claude.ask
    else:
        model = always_right(rows) if args.model == ALWAYS_RIGHT else MODELS[args.model]
        ask_one = lambda picture: ask(model, picture)
    done, why = ask_all(rows, args.folder, ask_one, args.limit, save)
    stopped = why and f"not complete, {len(done)} of {len(rows)} pictures asked about: {why}"
    save(done, stopped)

    (run / "report.md").write_text(report(args.model, args.part, done, a_night, paid, stopped), encoding="utf-8")
    outcome = outcome_of(args.part, done, a_night, stopped)[0]
    if stopped:
        sys.exit(f"{outcome}, {stopped}\n{run / 'report.md'}")
    unanswered = sum("no_answer" in row for row in done)
    but = f", {unanswered} of {len(done)} pictures without a usable answer" if unanswered else ""
    print(f"{outcome}{but}: {run / 'report.md'}")


if __name__ == "__main__":
    main()
