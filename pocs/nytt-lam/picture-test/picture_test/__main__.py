import argparse
import json
import math
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

from .answers import CANNOT_TELL, MOST_IN_A_ROW, PARTS, QUESTIONS, in_a_row, one_at_a_time, read_answers, version_of, version_of_pictures
from .claude import ANSWER_TOKENS, EFFORTS, KEY, PRICES, PRICES_READ, CannotGoOn, Claude, estimated_tokens_in, price
from .models import ALWAYS_RIGHT, MODELS, always_right
from .question import COUNT, VERSION, WORDING_NAMES, translated, words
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


def ask(model, pictures, wording):
    given = model(pictures)
    for question, values in QUESTIONS.items():
        if given.get(question) not in (*values, CANNOT_TELL):
            sys.exit(f"stopped at picture {', '.join(picture.name for picture in pictures)!r}: {given.get(question)!r} is no answer about {question}")
    return {"given": {**given, "lamb": translated(wording, given["lamb"])}}


def ask_all(rows, ask_one, limit, save):
    """The rows with their answers, and why it stopped before the last, or None. Paid answers are saved as they come."""
    done, spent, failures = [], 0, 0
    for row in rows:
        if spent >= limit:
            return done, f"the limit of ${limit:g} was reached"
        try:
            answer = ask_one(row)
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
    parser.add_argument("--wording", choices=WORDING_NAMES, default="plain", help="plain asks if there is a lamb, turned if there is none, count how many there are, as the barn does (plain)")
    parser.add_argument("--in-a-row", action="store_true", help=f"ask about clips: up to {MOST_IN_A_ROW} pictures in order, and the first alone")
    parser.add_argument("--questions-a-minute", type=positive, default=1)
    parser.add_argument("--hours-a-night", type=positive, default=8)
    parser.add_argument("--weeks-a-season", type=positive, default=6)
    parser.add_argument("--real", action="store_true", help=f"ask Claude and pay for it, with the key in {KEY}; without it, a dry run")
    parser.add_argument("--limit", type=positive, default=10, help="the most a real run may cost, in dollars (10)")
    parser.add_argument("--effort", choices=EFFORTS, default="low", help="how much Claude thinks (low)")
    parser.add_argument("--runs", type=Path, default=RUNS, help="where the run gets its folder")
    args = parser.parse_args(argv)
    if args.wording == COUNT and args.in_a_row:
        parser.error("count asks about one picture at a time, as the barn does")
    # All of it is saved with the answers, for the report and to put runs side by side.
    run = {
        "model": args.model, "part": args.part, "wording": args.wording, "in_a_row": args.in_a_row,
        "questions_a_night": args.questions_a_minute * 60 * args.hours_a_night,
        "questions_a_season": args.questions_a_minute * 60 * 24 * 7 * args.weeks_a_season,
    }
    try:
        rows = [row for row in read_answers(args.answers, args.folder) if row["part"] == args.part]
        run["answers_version"] = version_of(rows)
        rows = in_a_row(rows) if args.in_a_row else one_at_a_time(rows)
        run["questions_in_all"] = len(rows)
        shown = lambda row: [args.folder / name for name in row["pictures"]]
        if args.model in PRICES:
            tokens_in = sum(estimated_tokens_in(shown(row)) for row in rows)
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
            claude = Claude(args.model, args.effort, os.environ.get(KEY), args.wording)
            run |= {
                "effort": args.effort, "question_version": VERSION, "limit": args.limit,
                "price": PRICES[args.model], "prices_read": PRICES_READ,
                "questions": [words(args.wording, several) for several in ((False, True) if args.in_a_row else (False,))],
            }
        run["pictures_version"] = version_of_pictures(rows, args.folder)
        # Before the first question, so that no answer is lost for want of a place to save it.
        started = datetime.now(UTC).strftime("%Y%m%d-%H%M%S-%f")
        settings = (f"{args.wording}-" if args.wording != "plain" else "") + ("in-a-row-" if args.in_a_row else "")
        folder = args.runs / f"{started}-{settings}{args.model}-{args.part}"
        folder.mkdir(parents=True)
    except (OSError, ValueError, CannotGoOn) as error:
        sys.exit(f"nothing asked: {error}")

    def save(done, stopped=None):
        run.update(stopped=stopped, pictures=done)
        # In one step, so that a run cut off while saving keeps the answers before.
        half = folder / "answers.json.part"
        half.write_text(json.dumps(run, indent=1, ensure_ascii=False), encoding="utf-8")
        half.replace(folder / "answers.json")

    if args.model in PRICES:
        ask_one = lambda row: claude.ask(shown(row))
    else:
        model = always_right(rows, args.wording) if args.model == ALWAYS_RIGHT else MODELS[args.model]
        ask_one = lambda row: ask(model, shown(row), args.wording)
    done, why = ask_all(rows, ask_one, args.limit, save)
    stopped = why and f"not complete, {len(done)} of {len(rows)} questions asked: {why}"
    save(done, stopped)

    written = folder / "report.md"
    written.write_text(report(run), encoding="utf-8")
    outcome = outcome_of(run)[0]
    if stopped:
        sys.exit(f"{outcome}, {stopped}\n{written}")
    unanswered = sum("no_answer" in row for row in done)
    but = f", {unanswered} of {len(done)} questions without a usable answer" if unanswered else ""
    print(f"{outcome}{but}: {written}")


if __name__ == "__main__":
    main()
