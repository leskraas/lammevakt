"""Scores a model's answers. A row holds the right answers, `row["given"]` the model's."""

from .answers import CANNOT_TELL, QUESTIONS

LAMBS_FOUND_PERCENT = 90
FALSE_ALARMS_A_NIGHT = 1


def outcome_of(part, rows, questions_a_night):
    """"passed", "failed" or "not judged", and why."""
    lambs, without = _lamb_is(rows, "yes"), _lamb_is(rows, "no")
    if part != "judge":
        return "not judged", f"the instructions are tuned on the part `{part}`"
    if not lambs or not without:
        return "not judged", f"no picture {'without' if lambs else 'with'} a lamb"
    found, alarms = _says_lamb(lambs), _says_lamb(without)
    a_night = round(len(alarms) * questions_a_night / len(without), 9)
    enough = len(found) * 100 >= LAMBS_FOUND_PERCENT * len(lambs)
    why = (
        f"{_count(len(found), len(lambs))} pictures with a lamb found, at least {LAMBS_FOUND_PERCENT} % needed; "
        f"{len(alarms)} of {len(without)} without one a false alarm, about {_rate(a_night)} a night, at most {FALSE_ALARMS_A_NIGHT} allowed"
    )
    return "passed" if enough and a_night <= FALSE_ALARMS_A_NIGHT else "failed", why


def report(model, part, rows, questions_a_night):
    outcome, why = outcome_of(part, rows, questions_a_night)
    clips = {row["clip"] for row in rows if row["clip"]}
    loose = sum(not row["clip"] for row in rows)
    lines = [
        f"# {model} on the part `{part}`: {outcome}",
        "",
        f"{why}.",
        "",
        f"- Pictures used: {len(rows)}",
        f"- Clips used: {len(clips)} (pictures from no clip: {loose})",
        "",
        "## False alarms",
        "",
        "A lamb claimed where there is none.",
        "",
        *_false_alarms(_lamb_is(rows, "no"), questions_a_night),
    ]
    for question, values in QUESTIONS.items():
        lines += ["", f"## {question.capitalize()}", "", *_score(question, values, rows)]
    wrong = [
        (row["picture"], row["kind"], question, row[question], row["given"][question])
        for row in rows
        for question in QUESTIONS
        if row[question] and row["given"][question] != row[question]
    ]
    lines += ["", "## Wrong pictures", ""]
    if wrong:
        lines += [f'"{CANNOT_TELL}" is listed too.', ""]
        lines += _table(("Picture", "Kind", "Question", "Right answer", "Given"), wrong)
    else:
        lines += ["None."]
    return "\n".join(lines) + "\n"


def _false_alarms(without, questions_a_night):
    if not without:
        return ["No picture without a lamb, so nothing is known about false alarms."]
    alarms = _says_lamb(without)
    if alarms:
        a_night = f"about {_rate(len(alarms) * questions_a_night / len(without))}"
    else:
        # The highest rate that still gives no false alarm in this many pictures one time in 20.
        highest = (1 - 0.05 ** (1 / len(without))) * questions_a_night
        up_to = f"{highest:.0f}" if highest >= 1 else f"{highest:.1g}"
        a_night = f"none seen, but it could still be up to about {up_to} (95 % sure)"
    lines = [
        f"- In all: {_count(len(alarms), len(without))}",
        f"- Per night, at {questions_a_night:g} questions a night: {a_night}",
        "",
    ]
    by_kind = {}
    for row in without:
        by_kind.setdefault(row["kind"], []).append(row)
    table = [(kind, _count(len(_says_lamb(of_kind)), len(of_kind))) for kind, of_kind in sorted(by_kind.items())]
    return lines + _table(("Kind of picture without a lamb", "False alarms"), table)


def _score(question, values, rows):
    counted = [row for row in rows if row[question]]
    table = []
    for value in values:
        of_class = [row for row in counted if row[question] == value]
        table.append((value, _count(sum(row["given"][question] == value for row in of_class), len(of_class))))
    unsure = sum(row["given"][question] == CANNOT_TELL for row in counted)
    return [
        *_table(("Right answer", "Answered right"), table),
        "",
        f'- "{CANNOT_TELL}": {_count(unsure, len(counted))}',
        f"- Not counted, nobody can say: {len(rows) - len(counted)}",
    ]


def _lamb_is(rows, value):
    return [row for row in rows if row["lamb"] == value]


def _says_lamb(rows):
    return [row for row in rows if row["given"]["lamb"] == "yes"]


def _share(part, whole):
    return f"{100 * part / whole:.1f} %"


def _rate(a_night):
    return f"{round(a_night, 3):g}"


def _count(part, whole):
    return f"{part} of {whole} ({_share(part, whole)})" if whole else "no pictures"


def _table(head, rows):
    cells = [head, ["---"] * len(head), *rows]
    return ["| " + " | ".join(cell.replace("|", "\\|") for cell in row) + " |" for row in cells]
