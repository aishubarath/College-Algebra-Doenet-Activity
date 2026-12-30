# Checking the activities in this repository

The activities are `.doenet` files (DoenetML) in the chapter folders. `test-kit/doenet-test.mjs` runs an activity without a browser and grades typed answers. It needs only Node 20 or later. Do not install any npm package for this.

The terminal is Windows PowerShell. Run commands from the main folder of the repository. Put every path and every entry in single quotes. Never use double quotes: they change `$` signs, and Windows PowerShell 5.1 loses quotes inside quotes. Write an apostrophe inside single quotes twice.

```powershell
node test-kit/doenet-test.mjs check '01 - Functions/1.7 - Piecewise Functions/(ICW) - 01 - Piecewise Functions.doenet'
node test-kit/doenet-test.mjs show '01 - Functions/1.7 - Piecewise Functions/(ICW) - 01 - Piecewise Functions.doenet' --versions '1'
node test-kit/doenet-test.mjs try '01 - Functions/1.7 - Piecewise Functions/(ICW) - 01 - Piecewise Functions.doenet' rentalSecondRuleAnswer --right '11+5(t-4)' --right '5t-9' --wrong '11+5(t+4)' --versions '1'
```

- `check` lists errors, warnings and every answer with its line number.
- `show` prints the question text, the random numbers and the named points of a version.
- `try` types entries, submits them and prints the credit. `<<< CHECK` marks an entry whose credit is not what you expected. The column "read as" shows how the box understood the entry. Exit code 1 means at least one mark (or, for `check`, an error in the file); 2 means the command itself had a problem.
- Entries are typed as a student types them: `infinity`, `\union`, `<=`, `>=`, `\ne`, `sqrt(x)`, `3/4`. The right answer usually differs between versions, so run one version at a time.
- Choices: give the words or the number of the choice; several with a semicolon: `'1; 3'`. Several boxes in one answer: `'2; 5'`.
- Graphs: `'A=(2,3); B=(1,-4); A=open'` with the point names from `show`.

## How to test an answer

1. Run `show` for the version. Work out the right answer from the question's own numbers BEFORE you look at the answer key in the file. If your answer and the key differ, say so; do not adopt the key silently.
2. Try the right answer and its equal forms: reordered, expanded or factored, `1.0` for `1`, two decimal places when the answer is a fraction, `dne` and `DNE`, unions and inequalities either way round. Only expect a form to count if the question allows it; if that is unclear, ask.
3. Try likely wrong answers: wrong sign, wrong bracket, swapped endpoints, one part missing. They should get 0.
4. Use at least three versions, including one whose answers are fractions or negative if there is one.
5. Prove a fault by running it before you call it one. Give the file, line number, version, entry, expected credit and actual credit.
6. Never change how an answer is graded, or any `.doenet` file, without asking the teacher first. Show the change you propose and why. After an approved change, run the same entries again.

## What the script cannot see

How the page looks, spacing, colors, videos, dragging with a mouse, the keyboard, screen readers, and anything on a phone. It assumes that a student leaves an exponent or a fraction with the arrow key; on the page, typing goes on inside it until then. Parts that open after a right answer are opened from the start, so the script does not test whether they open. Do not claim that any of these were checked. The teacher confirms every finding on the page.

Put no new `.doenet` file outside the chapter folders, and delete a test copy when you are done.
