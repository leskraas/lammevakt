"""Scores a run: its settings, and in `pictures` a row per question, which holds
the right answers and in `row["given"]` the model's."""

from .answers import CANNOT_TELL, NO_ANSWER, QUESTIONS

LAMBS_FOUND_PERCENT = 90
FALSE_ALARMS_A_NIGHT = 1


def scored(run):
    """Without the questions about a clip's first picture alone, which are there only to compare with."""
    return [row for row in run["pictures"] if not row.get("first_alone")]


def noun(run):
    """What a question is about, for the texts that count them."""
    return "clip" if run["in_a_row"] else "picture"


def not_complete(run):
    """Why, or None. A run that was cut off had no time to save that it stopped."""
    asked, in_all = len(run["pictures"]), run["questions_in_all"]
    return run["stopped"] or (f"not complete, {asked} of {in_all} questions asked" if asked < in_all else None)


def outcome_of(run):
    """"passed", "failed" or "not judged", and why."""
    rows = scored(run)
    lambs, without = _lamb_is(rows, "yes"), _answered_without(rows)
    if why := not_complete(run):
        return "not judged", why
    if run["part"] != "judge":
        return "not judged", f"the instructions are tuned on the part `{run['part']}`"
    if not lambs or not without:
        return "not judged", f"no {'answer about a ' if lambs and _lamb_is(rows, 'no') else ''}{noun(run)} {'without' if lambs else 'with'} a lamb"
    found, alarms = _says(lambs, "lamb", "yes"), _says(without, "lamb", "yes")
    a_night = _alarms_a_night(without, run["questions_a_night"])
    enough = len(found) * 100 >= LAMBS_FOUND_PERCENT * len(lambs)
    why = (
        f"{count(len(found), len(lambs))} {noun(run)}s with a lamb found, at least {LAMBS_FOUND_PERCENT} % needed; "
        f"{len(alarms)} of {len(without)} without one a false alarm, about {_rate(a_night)} a night, at most {FALSE_ALARMS_A_NIGHT} allowed"
    )
    return "passed" if enough and a_night <= FALSE_ALARMS_A_NIGHT else "failed", why


def summary(run):
    """The run in one table row, by column. The report holds the same numbers."""
    rows = scored(run)
    without, season = _answered_without(rows), _cost_a_season(run)
    asks_pawing = run["wording"] != "count"
    sizes = sorted({len(row["pictures"]) for row in rows})
    if without:
        alarms = f"{_a_night(without, run['questions_a_night'])} ({len(_says(without, 'lamb', 'yes'))} of {len(without)})"
    else:
        alarms = f"no answer about a {noun(run)} without a lamb"
    return {
        "Model": run["model"],
        "Wording": run["wording"],
        "Pictures per question": "-".join(str(size) for size in sizes) or "none asked",
        "Lambs found": _seen_of("lamb", "yes", rows),
        "False alarms per night": alarms,
        "Posture right": _right_in_all("posture", rows),
        "Pawing seen": _seen_of("pawing", "yes", rows) if asks_pawing else "not asked",
        "Pawing claimed where there was none": _claimed_pawing(rows) if asks_pawing else "not asked",
        "Cost per season": f"${season:.2f}" if season is not None else "not known" if "price" in run else "nothing paid",
        "Outcome": outcome_of(run)[0],
    }


def report(run):
    outcome, why = outcome_of(run)
    rows, paid = scored(run), "price" in run
    used = {name for row in rows for name in row["pictures"]}
    clips = {row["clip"] for row in rows if row["clip"]}
    loose = sum(not row["clip"] for row in rows)
    lines = [
        f"# {run['model']} on the part `{run['part']}`: {outcome}",
        "",
        why.removesuffix(".") + ".",
        "",
        *(["- The question about the lamb was turned round. Its answers are turned back here."] if run["wording"] == "turned" else []),
        *(["- The barn's own question: how many lambs there are. 1 or more is a yes. It doesn't ask about pawing."] if run["wording"] == "count" else []),
        f"- Pictures used: {len(used)}",
        f"- Clips used: {len(clips)} (pictures from no clip: {loose})",
        *(_no_answers(run["pictures"]) if paid else []),
        "",
        *(_cost(run) if paid else []),
        *(_one_and_several(run["pictures"]) if run["in_a_row"] else []),
        "## False alarms",
        "",
        "A lamb claimed where there is none.",
        "",
        *_false_alarms(_answered_without(rows), run["questions_a_night"], noun(run)),
    ]
    for question, values in QUESTIONS.items():
        if question == "pawing" and run["wording"] == "count":
            continue
        lines += ["", f"## {question.capitalize()}", "", *_score(question, values, rows)]
        if question == "pawing":
            lines += [f"- Claimed where there was none: {_claimed_pawing(rows)}"]
    wrong = [
        (row["picture"], row["kind"], question, row[question], row["given"][question])
        for row in rows
        for question in QUESTIONS
        if row[question] and row["given"][question] != row[question] and not (question == "pawing" and run["wording"] == "count")
    ]
    lines += ["", "## Wrong pictures", ""]
    if wrong:
        lines += [f'"{CANNOT_TELL}" and "{NO_ANSWER}" are listed too.', ""]
        lines += table((noun(run).capitalize(), "Kind", "Question", "Right answer", "Given"), wrong)
    else:
        lines += ["None."]
    return "\n".join(lines) + "\n"


def _no_answers(rows):
    """Not found when there is a lamb, and left out of the false alarms when there is none."""
    reasons = [row["no_answer"] for row in rows if "no_answer" in row]
    lines = [f"- No usable answer: {count(len(reasons), len(rows))}"]
    return lines + [f"  - {reason}: {reasons.count(reason)}" for reason in sorted(set(reasons))]


def _cost_a_season(run):
    """For one camera, or None when no answer was paid for. A clip's first picture alone is only for the comparison."""
    costs = [row["cost"] for row in scored(run) if "cost" in row]
    return sum(costs) / len(costs) * run["questions_a_season"] if costs else None


def _cost(run):
    rows = run["pictures"]
    known = [row for row in rows if "cost" in row]
    cost = sum(row["cost"] for row in known)
    lines = [
        "## Cost",
        "",
        f"- Question: version `{run['question_version']}`, effort `{run['effort']}`",
        f"- Tokens: {sum(row['tokens_in'] for row in known)} in, {sum(row['tokens_out'] for row in known)} out",
        f"- The run: ${cost:.4f}, of a limit of ${run['limit']:g}",
    ]
    season = _cost_a_season(run)
    if season is not None:
        lines += [
            f"- Per {'question with pictures in a row' if run['in_a_row'] else 'picture'}: ${season / run['questions_a_season']:.6f}",
            f"- Per season, one camera, {run['questions_a_season']:g} questions: ${season:.2f}",
        ]
    unknown = sum(row.get("may_have_cost", 0) for row in rows)
    if unknown:
        tries = sum(row.get("lost_tries", 0) for row in rows)
        lines += [f"- Not in these numbers: up to about ${unknown:.4f} for {tries} {'try' if tries == 1 else 'tries'} with no reply. It counted against the limit."]
    dollars_in, dollars_out = run["price"]
    return [*lines, f"- Prices: ${dollars_in:g} in and ${dollars_out:g} out per million tokens, read {run['prices_read']}", ""]


def _one_and_several(rows):
    alone, several = [row for row in rows if row.get("first_alone")], [row for row in rows if not row.get("first_alone")]
    # A run that stopped between the two leaves the last clip with one.
    pairs = [pair for pair in zip(alone, several) if all(row["given"]["pawing"] != NO_ANSWER for row in pair)]
    table_rows = []
    for shown, answers in (("The clip's first picture", [one for one, _ in pairs]), ("Several in a row", [more for _, more in pairs])):
        table_rows.append((shown, _seen_of("pawing", "yes", answers), _claimed_pawing(answers)))
    return [
        "## Pawing, with one picture and with several",
        "",
        f"The same {len(pairs)} clips each time. Clips without a usable answer to both questions, left out: {len(alone) - len(pairs)}.",
        "",
        *table(("Shown", "Pawing seen", "Pawing claimed where there was none"), table_rows),
        "",
        "Both are scored against what the clip shows, also when its first picture alone does not show it.",
        "",
        "A good result here does not carry over to the barn: the open pictures in a row were taken within 2 seconds, "
        "and the camera at the first farm sends one every 5-10 seconds.",
        "",
        "Everything below, and the outcome above, is about the questions with several pictures.",
        "",
    ]


def _false_alarms(without, questions_a_night, noun):
    if not without:
        return [f"No answer about a {noun} without a lamb, so nothing is known about false alarms."]
    alarms = _says(without, "lamb", "yes")
    lines = [
        f"- In all: {count(len(alarms), len(without))}",
        f"- Per night, at {questions_a_night:g} questions a night: {_a_night(without, questions_a_night)}{'' if alarms else ' (95 % sure)'}",
        "",
    ]
    by_kind = {}
    for row in without:
        by_kind.setdefault(row["kind"], []).append(row)
    kinds = [(kind, count(len(_says(of_kind, "lamb", "yes")), len(of_kind))) for kind, of_kind in sorted(by_kind.items())]
    return lines + table((f"Kind of {noun} without a lamb", "False alarms"), kinds)


def _score(question, values, rows):
    counted = [row for row in rows if row[question]]
    unsure = len(_says(counted, question, CANNOT_TELL))
    return [
        *table(("Right answer", "Answered right"), [(value, _seen_of(question, value, rows)) for value in values]),
        "",
        f"- Right in all: {_right_in_all(question, rows)}",
        f'- "{CANNOT_TELL}": {count(unsure, len(counted))}',
        f"- Not counted, nobody can say: {len(rows) - len(counted)}",
    ]


def _lamb_is(rows, value):
    return [row for row in rows if row["lamb"] == value]


def _answered_without(rows):
    return [row for row in _lamb_is(rows, "no") if row["given"]["lamb"] != NO_ANSWER]


def _alarms_a_night(without, questions_a_night):
    return round(len(_says(without, "lamb", "yes")) * questions_a_night / len(without), 9)


def _a_night(without, questions_a_night):
    """The false alarms per night in words, the same in the report and in the table."""
    if alarms := _alarms_a_night(without, questions_a_night):
        return f"about {_rate(alarms)}"
    # The highest rate that still gives no false alarm in this many pictures one time in 20.
    highest = (1 - 0.05 ** (1 / len(without))) * questions_a_night
    return f"none seen, but it could still be up to about {f'{highest:.0f}' if highest >= 1 else f'{highest:.1g}'}"


def _says(rows, question, value):
    return [row for row in rows if row["given"][question] == value]


def _seen_of(question, value, rows):
    """How many of the questions where this is the right answer got it."""
    of_class = [row for row in rows if row[question] == value]
    return count(len(_says(of_class, question, value)), len(of_class))


def _right_in_all(question, rows):
    counted = [row for row in rows if row[question]]
    return count(sum(row["given"][question] == row[question] for row in counted), len(counted))


def _claimed_pawing(rows):
    without = [row for row in rows if row["pawing"] == "no" and row["given"]["pawing"] != NO_ANSWER]
    return count(len(_says(without, "pawing", "yes")), len(without))


def _share(part, whole):
    return f"{100 * part / whole:.1f} %"


def _rate(a_night):
    return f"{round(a_night, 3):g}"


def count(part, whole):
    return f"{part} of {whole} ({_share(part, whole)})" if whole else "none"


def table(head, rows):
    cells = [head, ["---"] * len(head), *rows]
    return ["| " + " | ".join(cell.replace("|", "\\|") for cell in row) + " |" for row in cells]
