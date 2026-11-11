# how-apis-work — How APIs actually work

Tech content reel, waiter/kitchen analogy throughout. 30s, 9:16, no character.

## Visual world (see `visual-world` skill)

**Setting:** Nino's, a cozy neighborhood bistro — exposed brick, pendant lights,
red-and-white checked tablecloths, a chalkboard menu behind a kitchen pass-through window.

**Cast (original, flat 2D vector illustration style):**
- **Mara** — the waiter. Short tied-back brown hair, brown apron over a white shirt, order pad.
- **Chef Tomas** — stocky, white chef's coat, red bandana, works the pass.
- **Customer** — casual hoodie, seated at a small table with a phone.

**Generated assets (via Gemini app, registered with `/gemini-asset`):**
- `dining-room.png` — the customer at their table. Used behind beat-1 and reused behind takeaway.
- `kitchen-pass.png` — Mara handing an order ticket to Chef Tomas at the pass. Used behind beat-2 and beat-3.

beat-4 (the latency chart) stays procedural (`chart` mode) — a generated image can't be as precise or as honest about the numbers as an actual chart.

1. **hook** (2s) — "You tap 'Buy Now'. Here's what happens in the next 200 milliseconds."
2. **beat-1** (6s) — "Your app is the customer. It never walks into the kitchen itself."
3. **beat-2** (6s) — "It hands the order to an API: a waiter that only speaks one very specific language."
4. **beat-3** (6s) — "GET. POST. PUT. DELETE. Different orders, same waiter, same kitchen door."
5. **beat-4** (6s, bar chart) — "Roughly 200 milliseconds, start to finish: DNS lookup, connection, server work, and the trip back."
6. **takeaway** (4s) — "Request out, response back. That round trip is the whole API. You just never see the kitchen."
