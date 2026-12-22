# Data sources

This file says what each kind of source is for, how the helpers reach it, and what they assume about it. It names no host, index, table or service: those belong to your organisation and live in `config.local.json` and `references/local/data-sources.md`, which git ignores. Read the local file whenever it exists; where the two disagree, the local file wins.

When a query behaves differently from what a note says, trust the query and fix the local note.

## What an environment is

`config.local.json` defines the environments under its `envs` key, by name (`qa`, `prod`, or whatever yours are called). `INVESTIGATE_CONFIG` in the process environment names another file to read instead. `config.local.example.json` shows the whole shape. Per environment:

| Block | Keys | Meaning |
|---|---|---|
| `os` (the log store, OpenSearch) | `host` | The log store's host name. |
| | `auth` | `sigv4`: requests are signed with an AWS profile's credentials. `cookie`: requests go through OpenSearch Dashboards with a browser session cookie kept in the Keychain. |
| | `awsProfile`, `region` | For `sigv4`. |
| | `cookieService` | The Keychain item that holds the cookie. Default `investigate-os-<env>-cookie`. With `sigv4` it is a fallback when the profile has no usable credentials. |
| | `indexPrefix` | The daily index is `<indexPrefix>YYYY-MM-DD`. |
| | `allowSelfSigned` | `true` only when the log store serves a certificate from a private authority: TLS verification is then relaxed for that host. Default `false`. |
| `mysql` | `host`, `port`, `database`, `user` | Where the relational data is. The password is never here: it is in the Keychain item `investigate-mysql-<env>` (or the name the config gives). `INVESTIGATE_MYSQL_<ENV>_HOST`, `_PORT` and `_USER` in the process environment override the file. |
| `mongo` | `db` | The database name. The connection string is in the Keychain item `investigate-mongo-<env>` (or the name the config gives). |
| | `fallback` | Optional. Where the login can also be found when the Keychain has none: an AWS Secrets Manager secret that holds the password (`awsProfile`, `region`, `secretId`, `passwordKey`), with the cluster host (`srv`) and the `user` beside it. Used only for the env that declares it. |
| any block | `service` | The Keychain item name for that block's secret (`os` uses `cookieService`), when the default name does not suit. |

An environment may leave a block out. The source is then reported as `n/a` or `missing` for that env, and no other env's source is used in its place.

Other keys, for all environments:

| Key | Meaning |
|---|---|
| `sharedKeychainConfig` | Optional. A Keychain item a team shares: one base64 JSON document with a `<env>.db.mysql` / `<env>.db.mongo` block per env. Asked after the dedicated items. |
| `ids.uid` | A fixed-width, all-digit id your systems use, and how to read a date out of it. See `references/id-formats.md`. |
| `ids.file` | A regular expression that your file names match, so a file name is recognised as one. |
| `timeline.noise` | Regular expressions matched against a log line's `message`. Matching lines are hidden from the printed timeline (never an error or a warning) and stay in the raw file. Use it for high-volume lines that carry no decision, such as field-by-field encoding chatter. |
| `timeline.gatewayResponseMarker` | The text of the log message that carries an outside provider's raw answer: one text, or a list when your connectors log their answers differently. The timeline lists these lines in its header, because they often are the answer. |
| `sql.blockedTables` | Tables the SQL helper refuses outright, such as one that stores API keys. |

`access-check.mjs` prints, per env, which sources answer and where each working database login came from.

## Logs (OpenSearch)

### The log line the helpers expect

One document per log line, with these fields. If your services log under other names, the timeline cannot follow a request; note the mapping in `references/local/data-sources.md` and use `os-query.mjs` directly.

| Field | Notes |
|---|---|
| `timestamp` | Epoch milliseconds as a **number**. Range filters must be numeric. |
| `label` | The service that wrote the line. |
| `level` | `info`, `verbose`, `warn`, `error`, … |
| `operation_id` | The id one request carries through a service. Analyzed text: use `match_phrase`; a `match` on a UUID ORs its dash-split tokens and over-matches. The `.keyword` sub-field is used for `terms` and aggregations. |
| `source_operation_id` | The operation that started this one, when a service calls another. |
| `message` | The log title, usually `Class/method - what`. |
| `params` | The payload: error stacks and objects. It may be a string in one env and an object in another: to search inside it in either, use `query_string` with a quoted phrase, `lenient: true`, and no field list. |

### How to query

- One request is often hundreds of lines across several services. Use `timeline.mjs`, not single queries.
- To find which operations mention an id, use a `terms` aggregation on `operation_id.keyword` (this is what `timeline.mjs` does).
- A search on a label that returns 0 proves nothing until the label is confirmed: read the `services:` line of any timeline that crossed the service.
- A log store role is usually limited to `_search` and `_count`; the helper can build nothing else.
- Indices have a retention. A day older than it is `missing`, which is not a zero.

### What to keep in `references/local/data-sources.md`

- The daily index per env, and any other index pattern worth knowing (infrastructure logs, load balancer logs), with the fields those have.
- Label → local repo, one row per service. Any label not listed gets "no local code" and the code step is skipped for it.
- Quirks: how long a logged parameter can be before it is cut, lines that are noise at a known time of day (a nightly test suite), how test-automation requests are told apart from real ones, text encodings.
- The signals in an alert that name its environment.

## Mongo

`mongo-query.mjs` reads one collection of the configured database: a find with optional sort, projection and limit, a count, or an aggregation made of read stages only. Filters accept extended JSON: `{"_id":{"$oid":"…"}}`.

- A collection whose name suggests card data or secrets (`card`, `pci`, `pan`, `secret`, `password`, `credential`, `key`) is refused, directly and inside `$lookup`. Do not look for another way to read it.
- A field that holds a raw message or record can contain a card number that masking cannot find. Read the parsed fields instead, and project only the fields you need.
- An id stored as a string does not match the same digits typed as a number.

Keep in the local file: the collections, the fields worth projecting from each, the values a status field takes, and which stored id is (or is not) the log `operation_id`.

## MySQL

`sql-query.mjs` runs one read statement in a read-only session that the server stops after 30 seconds.

- A `SELECT` must end in its own `LIMIT` (at most 1000) or it gets `LIMIT 200`.
- Large tables: filter on an indexed column. For any query on a table or column you have not used before, run `EXPLAIN <query>` first and do not run it if a row shows `type=ALL` on a large table.
- A query that hits the 30-second limit was the wrong query; do not retry it.
- Run `DESCRIBE <table>` before selecting a column that the local file does not list.
- Tables under `sql.blockedTables` are refused; do not look for another way to read them.

Keep in the local file: the tables an investigation reads, the columns worth selecting, which column is indexed, and how each joins to the others.

## Datadog (environment health)

Optional. Reached through the Datadog plugin's MCP server, authenticated per developer. Use its metric query tool (load it with a tool search if it is deferred). Metrics say how the environment was, never what one request did, so Datadog does not replace the log helpers.

Step 0 check: one scalar query of any metric your organisation reports, over the last hour. An answer means `datadog: ok`.

| Signal | Typical metric | Filter and group by |
|---|---|---|
| Queue backlog | `aws.sqs.approximate_number_of_messages_visible` | `queuename` |
| Queue age | `aws.sqs.approximate_age_of_oldest_message` | `queuename` |
| Pod restarts | `kubernetes.containers.restarts` | `kube_deployment`, `kube_cluster_name` |
| Database | `mysql.*`, `mongodb.atlas.*` | as your dashboards use them |

Notes:

- Ask for a scalar answer with `aggregator: max` (and `min` for a restart counter). The default time series answer is thousands of tokens per deployment.
- `kubernetes.containers.restarts` is a counter: a restart shows as the value rising inside the window. A flat value, whatever it is, means no restart.
- Window: 15 minutes either side of the first failing line. A backlog, a restart or a lock inside the window is evidence for `infra`; a clean window is evidence against it. Record either.

Keep in the local file: the queue, deployment and cluster names per env, and which queues are abandoned test queues that prove nothing.

## Refreshing a log session cookie

For an env whose `os.auth` is `cookie`. The session lasts as long as the browser login. When the access check shows `logs: missing` or `expired` for that env, the person runs this in their own terminal (zsh). It is never run by the model, and the values are never pasted into a conversation.

1. Log in to the env's OpenSearch Dashboards (`https://<os.host>`) in the browser. Open DevTools → Application → Cookies for that host and find the session cookies the login set. With the OpenSearch security plugin and SAML these are `security_authentication` and `security_authentication_saml1`; another setup may use one cookie, or other names.
2. Save them as one `name=value; name=value` string. Each prompt hides what is pasted:

```zsh
read -s "v1?security_authentication value (hidden): "; echo
read -s "v2?security_authentication_saml1 value (hidden): "; echo
security add-generic-password -s investigate-os-<env>-cookie -a "$USER" -U -w "$(printf '%s=%s; %s=%s' security_authentication "$v1" security_authentication_saml1 "$v2")" && echo "saved"
unset v1 v2
```

3. Check, from the workspace root:

```zsh
node .claude/skills/investigate-next/bin/access-check.mjs --env <env>
```

The row should read `logs: ok`. `expired` straight after saving means a value was cut short or the browser session had already ended: log in again and repeat step 2.
