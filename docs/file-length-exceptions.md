# File length exceptions

- `package-lock.json`: npm generates this file to record the entire dependency tree for reproducible installs.
- `tools/concept-art/manifest.json`: generated record of every concept art image (file, prompt, model, selection); one entry per image, so it grows with the art library.
- `assets/region/thistlewake/region.json`: the offline generator writes one river sample every 8 m across the detailed area. The checked-in data uses the repository JSON formatter.
