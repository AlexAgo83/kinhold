# Concept art generation

Concept art for Kinhold (code name Kinfall) is generated with an OpenAI image model from the project's art direction (`docs/design/`), then selected and checked by hand against the design rules, including the costume sensitivity rule.

- `style.txt`: the shared style and world rules prepended to every prompt.
- `prompts/`: one prompt per subject; `generate.py` makes three variants of each.
- `generate.py <model> <usd cap>`: generates the missing images into `out/` (gitignored), four at a time, and stops at the spending cap. Reads `OPENAI_API_KEY` from the environment.
- `export_media.py <repo root>`: exports the compressed illustrations used by the README into `docs/media/`.
- `manifest.json`: one record per generated image: file, model, size, quality, date, prompt and estimated cost. `generate.py` rebuilds it in the Biome format; never edit it by hand.

Full-resolution images are not stored in Git. They are attached to the GitHub pre-release `art-2026-12-02` as `kinfall-concept-art-2026-12-02.zip`; download and unzip it into `out/` to work on them.

First batch, 2026-12-02: 58 images including corrections and the Kinhold title art, mostly with `gpt-image-2.6-sunburst` (chosen after comparing it with `gpt-image-2` and `gpt-image-2.6-flare` on the same scene), for an estimated total of about 2.90 USD. Costs are estimated from token usage at third-party published rates.

Generated images are not protected by copyright on their own; human selection and edits can be. Player-visible generated content must be declared where stores require it (Steam asks for it).
