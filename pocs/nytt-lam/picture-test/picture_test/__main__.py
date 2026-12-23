import argparse
import json
import math
import sys
from datetime import UTC, datetime
from pathlib import Path

from .answers import CANNOT_TELL, PARTS, QUESTIONS, read_answers
from .models import ALWAYS_RIGHT, MODELS, always_right
from .report import outcome_of, report

RUNS = Path(__file__).parent.parent / "runs"


def positive(text):
    value = float(text)
    if not 0 < value < math.inf:
        raise ValueError
    return value


def ask(model, picture):
    given = model(picture)
    for question, values in QUESTIONS.items():
        if given.get(question) not in (*values, CANNOT_TELL):
            sys.exit(f"stopped at picture {picture.name!r}: {given.get(question)!r} is no answer about {question}")
    return given


def main(argv=None):
    parser = argparse.ArgumentParser(prog="picture_test", description="Score a model's answers about a folder of pictures.")
    parser.add_argument("folder", type=Path, help="the folder of pictures")
    parser.add_argument("answers", type=Path, help="the answer file, a CSV")
    parser.add_argument("model", choices=[*MODELS, ALWAYS_RIGHT])
    parser.add_argument("--part", choices=PARTS, required=True, help="only judge can say passed or failed")
    parser.add_argument("--questions-a-minute", type=positive, default=1)
    parser.add_argument("--hours-a-night", type=positive, default=8)
    parser.add_argument("--runs", type=Path, default=RUNS, help="where the run gets its folder")
    args = parser.parse_args(argv)
    try:
        rows = [row for row in read_answers(args.answers, args.folder) if row["part"] == args.part]
        # Before the first question, so that no answer is lost for want of a place to save it.
        started = datetime.now(UTC).strftime("%Y%m%d-%H%M%S-%f")
        run = args.runs / f"{started}-{args.model}-{args.part}"
        run.mkdir(parents=True)
    except (OSError, ValueError) as error:
        sys.exit(f"nothing asked: {error}")

    model = always_right(rows) if args.model == ALWAYS_RIGHT else MODELS[args.model]
    rows = [{**row, "given": ask(model, args.folder / row["picture"])} for row in rows]

    a_night = args.questions_a_minute * 60 * args.hours_a_night
    saved = {"model": args.model, "part": args.part, "questions_a_night": a_night, "pictures": rows}
    (run / "answers.json").write_text(json.dumps(saved, indent=1, ensure_ascii=False), encoding="utf-8")
    (run / "report.md").write_text(report(args.model, args.part, rows, a_night), encoding="utf-8")
    print(f"{outcome_of(args.part, rows, a_night)[0]}: {run / 'report.md'}")


if __name__ == "__main__":
    main()
