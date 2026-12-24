# Adding questions

1. Put new questions in a JSON list, shaped like `data/added_2026-12-16.json`:
   `roundType` (weird | decode | factfiction | office | brain | rapid), `category`, `difficulty`
   (easy | moderate | hard), `region` (india | global), `question`, `options` (4, or `"format": "tf"` with
   `["Fact", "Fiction"]`), `correctAnswer`, `funFact`, optional `emoji`.
2. From `source/` run `node scripts/import_quizzes.mjs my_new_questions.json`. It checks every question, skips
   duplicates and near-duplicates and rewrites `data/quiz_bank.json`.
3. Deploy. The bank is served only to the signed-in organiser; players never download it.
