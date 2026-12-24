# Adding questions

The question bank lives in Cloudflare storage, not in this repo.

1. Put new questions in a JSON list: `roundType` (weird | decode | factfiction | office | brain | rapid),
   `category`, `difficulty` (easy | moderate | hard), `region` (india | global), `question`, `options` (4, or
   `"format": "tf"` with `["Fact", "Fiction"]`), `correctAnswer`, `funFact`, optional `emoji`.
2. Log in as the organiser, open Trivia Quiz setup and choose **Add questions from a file**. Every question is
   checked; duplicates and near-duplicates are skipped.
3. **Download a backup** saves the whole bank. Keep it private: it has the answers.
