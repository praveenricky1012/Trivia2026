M&C TRIVIA - QUIZ BANK TOOLS

The live game reads the quiz bank from quiz_bank.js at the top of this repo.
These tools add new questions to that bank with strict duplicate checks.

ADD MORE QUESTIONS
 1. Put new questions in a JSON file: a list, in the same shape as data/added_2026-12-16.json.
    Fields: roundType, category, difficulty, region, question, options, correctAnswer, funFact
      roundType  : weird | decode | factfiction | office | brain | rapid
                   (the Double-or-Nothing round draws from all of them, hardest first)
      difficulty : easy | moderate | hard
      region     : india | global   (drives the India / Global mix)
      emoji      : optional emoji clue, e.g. "🦁 👑" (emoji questions also feed the Emoji Quiz)
      options    : 4 answers, or for Fact or Fiction: "format": "tf" with ["Fact", "Fiction"]
 2. From this folder run:   node scripts/import_quizzes.mjs my_new_questions.json
    It checks every question, skips duplicates and near-duplicates (same answer + similar
    wording, or reworded copies), prints a summary, and rewrites data/quiz_bank.json + data/quiz_bank.js.
 3. Copy data/quiz_bank.js to the top of the repo as quiz_bank.js (or run "npm run build" in source/).
    New questions count as unplayed automatically.

QUESTIONS FETCHED ONLINE
 The organiser's "Fetch New Questions Online" button saves questions in that browser only
 (with the same duplicate checks). They don't change these files.

FILES
 data/quiz_bank.json          the bank (344 questions: 162 India, 182 global)
 data/quiz_bank.js            the same, as loaded by the game
 data/added_2026-12-16.json   the 57 questions added for M&C Trivia
 data/added_2026-12-21.json   175 India questions and Emoji Quiz puzzles (made by build_2026-12-21.mjs)
 data/fetched_2026-12-08.json the first web-researched batch
 scripts/dedupe.mjs           the duplicate checker (same code the game uses in the browser)
 scripts/migrate_v3.mjs       one-off move of the old bank into the new rounds (already done)
