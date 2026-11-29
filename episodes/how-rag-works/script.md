# How RAG works

**Visual world** (per `visual-world` skill): no characters — the explanation is carried by environment/object-state changes, matching `how-apis-work`'s no-character baseline. Setting: a model's "memory" is framed as a frozen library; RAG is framed as sending a librarian to pull a real, current document before answering, instead of answering from memory alone. Kept to procedural `motion` mode throughout (no generated Gemini assets, no Manim — Manim is currently broken on this machine per README) so Phase 0 isn't blocked on a manual asset round-trip.

- **Hook** (motion / kinetic-title): "Ask an AI about this morning's news. It'll just guess."
- **Beat 1** (motion / lower-third): "A model's knowledge freezes the moment training ends. It's a library that stopped buying new books."
- **Beat 2** (motion / lower-third): "RAG means the question searches a live set of real documents first, before the model writes a single word."
- **Beat 3** (motion / lower-third): "The most relevant document gets pulled and placed right next to the answer being written."
- **Beat 4** (motion / lower-third): "The model writes its answer grounded in that real text, with a source attached instead of a guess."
- **Takeaway** (motion / title-card): "Retrieval first, generation second. That's the whole trick behind RAG."

No invented statistics — unlike `how-apis-work`'s illustrative DNS/connect/server chart, this script has no natural honest number to chart, so it stays motion-only end to end.
