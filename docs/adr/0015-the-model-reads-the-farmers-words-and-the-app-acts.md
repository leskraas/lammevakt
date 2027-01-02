# The model reads the farmer's words, and the app decides what is done

Status: Accepted · 2027-01-02 (the owner, @leskraas, answered «yes» to the spec of [#202](https://github.com/leskraas/lammevakt/issues/202)) · adds to ADR 0008 · narrows ADR 0005

The farmer can write or dictate «lam født i binge 3 for ti minutter siden», ask for
help where the set-up stops, and take a photo of a screen. A model has to read that, and
the words or the photo can hold anything, an order to the model too.

**The model only fills in a form**: what happened, when, where, or which of our own
steps fits. Our code checks it, and then runs the same action a button runs, or shows
words we have written. The model has no tools, and none of its own sentences reaches the
screen. So nothing anybody writes can end a lambing, turn off an alert or remove a person.

**The person is the actor** in the log, not `agent`, which ADR 0005 kept a place for:
the person said it, sees at once what was logged, and has «Angre».

**The key in the app is enough** for words and for photos of screens. ADR 0008's second
setting is about pictures from the barn, and still holds for each of them. The page says
every time that what is written or photographed goes to Claude.

## Considered options

- **A model with the actions as tools**: less code, but then the words decide what is run.
- **A yes of its own for the words**: one more thing for the owner to turn on. He needed none for help with the set-up.
- **Showing the model's own answer**: it can give advice about the animal, or repeat a password it has seen.

## Consequences

- It can do only what we have foreseen. All else gets «Det skjønte jeg ikke.».
- A name must stand in the farmer's own text, and the name of a button is checked before it is shown, since it comes from a photo.
- Words and photos are stored nowhere, so a wrong reading can't be looked at afterwards.
- At most 200 questions a day for the farm, counted in the app's database before each is asked.
