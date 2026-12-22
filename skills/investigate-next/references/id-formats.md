# Id formats

`timeline.mjs` recognises the kind from the shape, in this order:

| Kind | Shape | Example | How it is searched |
|---|---|---|---|
| `operation_id` | UUID | `5b72987e-1c2d-4e3f-8a9b-0c1d2e3f4a5b` | `match_phrase` on `operation_id` |
| `uid` | only when `config.local.json` defines `ids.uid`: all digits, of the length given there | | quoted phrase across all fields |
| `token` | `<word>_<32 hex>` | `payment_…`, `refund_…` | quoted phrase across all fields |
| `file` | only when `config.local.json` defines `ids.file`: a name that matches that regular expression | `SETTLEMENT.20260102.130442` | quoted phrase across all fields |
| `text` | anything else | | quoted phrase across all fields |

From the operations that mention the id (up to 20), the timeline fetches every line of those operations and of the operations they started (`source_operation_id`), up to 5000 lines.

## Which day is searched

- `--date YYYY-MM-DD` when given.
- Otherwise a uid's own date when its format carries one, and today (UTC) for every other kind.
- Plus and minus `--span` days (default 1).

A token, a file name or free text from more than a day ago needs `--date`.

## A uid of your own (`ids.uid`)

Many payment systems carry a long all-digit id that a device or a network assigns, built from a clock and a few fixed-width parts. Describe yours once in `config.local.json` and the timeline recognises it, reads its date and prints its parts; `config.local.example.json` shows the keys. An invented example: `YYMMDDhhmmss` + 6-digit terminal + 4-digit sequence, 22 digits in all, is `{ "digits": 22, "clock": true, "parts": { "terminal": [12, 18], "seq": [18, 22] } }`: `clock: true` says the first 12 digits are `YYMMDDhhmmss`, and each part is a `[start, end)` slice.

What to know about such an id, and to write down in `references/local/id-formats.md` for yours:

- Whose clock it carries, and in which zone. A device's clock may be local time or UTC and may be wrong; never assume the offset, derive it from the arrival time in the logs. This is why the timeline searches a day either side.
- Whether logs show it masked in some lines while the full value is still searchable.
- Whether test automation generates ids that do not follow the layout. A uid whose date is not a real date is searched around today, with a note.
- Which other ids have the same length and no date in them, so the person must give `--date`.

## Following links by hand

When the timeline does not reach a neighbouring operation:

- `source_operation_id` on a line names the operation that started it.
- A payment token appears in the lines of every service that handled the payment; search it as an id.
- An id stored with a database record is not always the log `operation_id`. Search the logs for an id the record and the logs share (a uid, a token, a reference number).
