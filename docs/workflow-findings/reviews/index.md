# Reviews index

[Current ledger](../../workflow-findings.md)

Before analysis, compare SHA-256 hashes here. Hashes below are historical recorded evidence; inspect the linked record to distinguish input hashes from artifact/member hashes. Unhashed sources require overlap checks. New file inputs must record the input byte hash, anonymous session identity and review link here. Renaming does not change identity.

## [R001](R001.md)

- Source S001: one supplied JSONL transcript; SHA-256 `bd4e34a2108fd3fdbb87305e4a7fed27fcca9b43d650a5d4c972cba2d4b2ddd4`. Anonymous session A. Source locators below are physical JSONL record/line numbers, not application source lines.

## [R002](R002.md)

No exact input hash extracted; inspect source identity in record.

## [R003](R003.md)

- Source S003: one supplied archive containing a main-session JSONL (3,831 records; SHA-256 `1f68ce9cc8a2afc9e251999f5c19793f8f4123a4bdb00b3d5ccb2a71f8c05e20`) and 19 sub-agent JSONL/meta files. Anonymous session B; different user, machine and SHA from S001, so it is a **distinct session**. Locators are physical main-session JSONL line numbers.

## [R004](R004.md)

- Source S004: one supplied archive (SHA-256 `86bdb4cae86eb4fbd05f5baee5dac2314b261fe3598e79e418e7fc17464f51a3`) with a main-session JSONL (3,581 records, about 8.8 MB), 27 sub-agent JSONL files with metadata, and 19 tool-result files. Anonymous session C; different user, ticket, repositories and archive from S001/S003, so a **distinct session**. Locators are physical main-session JSONL line numbers.

## [R005](R005.md)

- Source S005: one supplied archive with a main-session JSONL (2,898 physical lines, about 8.7 MB; SHA-256 `7e9a619f608cd4e7a3fa580dcc416a8c0665645c74351fb17eacc489152f5682`; a second copy in the archive is byte-identical), 14 delegate JSONL files and 4 tool-result files. Anonymous session D; its SHA differs from S001/S003/S004, so it is a **distinct session**. The 14 delegate files match the main session's 14 `Agent` dispatches. Locators are physical main-session JSONL line numbers.

## [R006](R006.md)

- Source S006: supplied archive SHA-256 `4b3aed02f7168a1d5ff711ee3755f121af9e419d18676d34efe2acb9eedbf784`. Main JSONL: 4,363 physical records, SHA-256 `847e3d3d00dbb9ee14c98f96826998d4d6e8c8903448c95f779a36841be41328`; earlier start: 110 records, SHA-256 `5b5a0f8e243c10e240c56cd68fb10b0ab72ec76417c11add0692cce69c1101f7`. Anonymous session E is distinct from A–D. The earlier start and main run implement the same task and count as one episode, not two occurrences. The bundle's feedback and artifacts also describe that episode.

## [R007](R007.md)

- Source S007: supplied Claude Code JSONL, 4,865 physical records, SHA-256 `3ea720984c0bf0ae3763d1cc4e6960b859bc19b3701ed6bb2fea8d570fe0ebdf`. Source H007: supplied status HTML, SHA-256 `0336417647078a0c177af4bae29499a567f23905455e9ba6b690d25a76e7abf6`. Anonymous session F; different source identity and task from A–E. The HTML and transcript describe **one** session. An earlier completed run mentioned inside it is not separately reviewed or counted.

## [R008](R008.md)

- Source S008: supplied Claude Code JSONL, 2,049 physical records, SHA-256 `1e26e4bd2f7cbe6d00fb5b96944d9c44ab9a233a0fd401d19de698456828e839`. M locators are physical records, including metadata and request replays; replays are not additional actions. This anonymous session is distinct from session F. Earlier reviews of this same TDD run and its continuation count as one session. Captured client 2.1.323, local plugin 5.17.1; inspected maintainer HEAD `8edbc7d` with uncommitted compaction and renderer changes. The final five records were checked after the initial 2,044-record snapshot, including the closing response at M2046.

## [R009](R009.md)

- Source S009: supplied Claude Code JSONL, **3,748 physical records**, SHA-256 `697443bc7f8adc452468c6519595b8a7a1ea51090b4b5572a3824ded73bc881f`. Anonymous session H is distinct from E/F/G by session identity, task, machine and source hash. No separate child executions, dashboard, saved plan/state or test logs were supplied. **M** locators here refer only to S009 physical records. All **346** canonical main tool calls have matching results by tool-use ID. API requests/blobs, attachments, queue operations and compaction summaries are not new conversation events or user approvals. One compaction boundary appears at M2783.

## [R010](R010.md)

- Source S010: supplied Claude Code JSONL, **2,157 physical records**, SHA-256 `dc7cf85bb305f66d5de065dc0e00478a05130e631e0421a436fdb04922c447c6`. Anonymous session I is a new run, distinct from G despite a similar feature exercise; session identity, start time, source hash, client and captured plugin version differ. **M** locators refer only to S010 physical records. No malformed records or duplicate canonical message UUIDs; all **196** canonical tool calls have matching tool-result IDs. Request-shape/blob/replay records, attachments, queue events, loaded instructions, hook feedback and child handbacks are not independent human requests or approvals.

## [R011](R011.md)

- Source S011: supplied archive SHA-256 `973edaa19a73574bf0034cd74a631f5d9fd68bd1ae83b651ff1f53da7a2265eb`. Main Claude Code JSONL: **1,904 physical records**, SHA-256 `db6cbeb006a23b8b4b86eb6afdc4ee91e81cc214fcde66c2a7fa1ca2a6728c8a`. Companion developer feedback SHA-256 `79083a388746b4fbb7ce5f97a0872751404a5efd68ca98a59440f5375a657715`; workflow retrospective `ef3ae145b1ee9246c78e85d43264c28a4f60921123f14e56b72f8f1001e657a0`; condensed transcript `f4719788051a46985189ac660338c2d17af111a6adedc1d0fdb4add28df46056`; retrospective HTML preview `7d5e389ae727f563ba2dc1c53a4a761578043dc88b4465f79ebd1da46ffafe84`. These describe one episode, **session J**, distinct from A–I by task/session identity; no extra recurrence for derived reports or the stopped earlier attempt whose artifacts appear at startup.

## [R012](R012.md)

- Source S012: supplied archive SHA-256 `cbd0b4bc5392db8662d4abc4626585b4131fca01b71bbfa3461038bcb6e6baee`; main JSONL SHA-256 `276fb7970a67f4880dc66ed423dfefb23645e3e4871308bbe084fa1f6cc85310` (1,483 physical records), developer feedback SHA-256 `346b10eec8dbdba2fbd9c66ed8bc8075ec9f628189452fbcb7ff46479cc3e3ec` (32 lines), generated workflow feedback SHA-256 `689a237198d3ae4646144e24ea5233a8724bdfe58fd81bd7000886f455e082b8` (138 lines), condensed Markdown export SHA-256 `e419aafde1a926e5b925d4fe59bc2d8d53e963cdd087f5c8dff00f3f40335f87` (3,500 lines). M = physical JSONL record; U = developer feedback line; F = generated feedback line. K is distinct from A–J by source identity and task. The two feedback reports and derived export count as one episode, not extra sessions. Earlier attempts reported in U have unknown linkage/identity and are not counted as additional sessions.

## [R013](R013.md)

- Anonymous source S013: supplied ZIP SHA-256 `6a4688065f5a2c447290fe69233198243452718eaf3fcb9697513745c0464588`; main Claude Code JSONL SHA-256 `70768b5640006a63e5be47fb4945c09af6057a7419f322010ff40f5066ea4799`, **1,809 physical records**. Seven child JSONLs total **511 records**, plus seven metadata sidecars. Distinct task/session identity establishes L separate from A–K; embedded feedback and delegate handbacks count once, not as independent sessions.
- Locators: **M** = parent physical JSONL record. **C1** test-writing worker (103 records, SHA-256 `85cb1d3b143986d0144579159fb6bd5461e67198142c198d778ad49c79b6a6a1`); **C2** step 1 (39), **C3** step 2 (42), **C4** step 3 (48), **C5** independent reviewer (88, SHA-256 `9329aff2051b2ad425d0f999f3e8579205e5c7fbed5d5261c6ef36b8ce441b0c`), **C6** step 4 (34), **C7** retrospective (57). Child labels identify assigned roles without persisting private filenames.

## [R014](R014.md)

- Source S014: ZIP SHA-256 `6e07b716f7a087352773476f37f3b03253e4d7604b03dae831ec389082563952`; main JSONL SHA-256 `9ddecbb2818a323c83240f9721ed872985f83e00c1d999b5fbe6574b28c3f232` (**2,054 records**); report SHA-256 `f8e417b64c0b2d42e2e1538f358d113a632f31dfbcdf65ae90a7cb9bf86bed72`. Read the report and manifest; all nine manifest entry hashes match supplied files. Distinct captured session/task/date establishes M separate from A–L. Derived report is the same episode, not another session.

## [R015](R015.md)

No exact input hash extracted; inspect source identity in record.

## [R016](R016.md)

- Source S016: supplied ZIP SHA-256 `f50c2551a8740d35143d0ddc7704a85d051b887e6a21ff44116b738f87fbebcd`; main JSONL SHA-256 `d876a8835dbdaae18ebd1a0f972eab8199daf75a15da04f53526adebf62f8f1a`. Feedback SHA-256 `5a0b541440c0c89671349fd53a63021795958d3fdf349029f64ff6e88cab4302`. All seven manifest entry byte counts/hashes checked against the supplied archive; report and manifest read. Date/session identity establishes N separate from A–M; derived report adds no distinct occurrence.

## [R017](R017.md)

No exact input hash extracted; inspect source identity in record.

## [R018](R018.md)

No exact input hash extracted; inspect source identity in record.

## [R019](R019.md)

No exact input hash extracted; inspect source identity in record.

## [R020](R020.md)

- **Source identity/type:** anonymous source O, ZIP SHA-256 `93e42dc07e664ad353b785864b55fe884601e1b072e729ac577b59d357dca87c`. Eight members: feedback Markdown plus a byte-identical implement-feedback alias (one report, one occurrence), its HTML preview, analysis JSON, session-review JSON, observations JSON, finalized receipt, and source-packet text. Report SHA-256 `bf492d3411e135489d2042916a96c95f8602b6b14072b2a1317a3ca178e82004`; packet file SHA-256 `877199e8c7e66186dc7137ed719634f42ce4966fb6eb571adcbf21677d40eda4`. Distinct from earlier labeled sessions by captured run identity; the same-work first run is described but not supplied/countable. No JSONL transcript is present; no tool call/result pairs, duplicate-request replay stream or actual user-answer provenance could be independently reconstructed.

## [R021](R021.md)

No exact input hash extracted; inspect source identity in record.

## [R022](R022.md)

- **Source identity:** S022 ZIP SHA-256 `b7657deb932e7b0b66a17fe04286cdcfd19d60807459198763c1836c85d49831`; report `4887c3e1e9d06fb6e66c7f9979cbd0adb5c66abda71aebe27b2cfa2c96e0e66e`; main transcript `21be2015c2759f5e657bf012e173854f5c9c6c3165b99977cfade9022735ed38`. All six manifest member byte counts/hashes verified. Report and manifest read in full. Run/session identity differs from N and O; derived feedback and screenshot are the same P occurrence. Supplemental source: user-supplied completed timeline screenshot and their question about the extra review; no invented hash or original HTML/rendering claim.

## [R023](R023.md)

- **Identity/source:** ZIP SHA-256 `13aedf71afbc01f626cb47c7a918f30eaf7e2185a95ce58a2718cf6110165346`; main JSONL SHA-256 `69720ec6fc2eef87923f53755ecf0f564c34977a938db22473c019061f082ad7`. Run times, accepted spec/plan/package hashes, execution narrative and later feedback export match R020/R021: same session O, not a new recurrence. The main conversation contains an earlier stopped run and a replacement run; count them together for these session-level findings. All 14 child JSONLs and 14 small metadata members are present in the archive inventory; metadata internals were not individually reviewed.

## [R024](R024.md)

No exact input hash extracted; inspect source identity in record.

## [R025](R025.md)

No exact input hash extracted; inspect source identity in record.

## [R026](R026.md)

- **Source/identity:** same O and same S023 archive/main transcript, reverified SHA-256 `13aedf71afbc01f626cb47c7a918f30eaf7e2185a95ce58a2718cf6110165346` / `69720ec6fc2eef87923f53755ecf0f564c34977a938db22473c019061f082ad7`. Read directly from the previously supplied local archive without extracting or executing its contents. No new session/occurrence, user or invented source hash. S025 discussion was not fetched/reread; its R025 conclusions remain attributed to that prior review.

## [R027](R027.md)

- **Source identity:** anonymous Q; ZIP SHA-256 `0c79d236698fc04636b162646f46c8d3abaf5c9e5ebda7b058df2bfefb1b64e4`; report SHA-256 `e6570ca0973f078afc464511f7b2d9365713d7400aaf559603c684feb55bf7b6`; main JSONL SHA-256 `b1beaf1676a437559fc7b146be86dedff8555cf1cc8350fa7cb2b9d3782451fd`. Verified all 25 manifest entry hashes against archive bytes. Manifest capture is 2026-11-30; archive naming is not evidence of a different session date. Run identity differs from previously recorded A–P; transcript and derived report count as one session.

## [R028](R028.md)

No exact input hash extracted; inspect source identity in record.

## [R029](R029.md)

No exact input hash extracted; inspect source identity in record.

## [R030](R030.md)

- **Identity / deduplication:** new anonymous session R; both attempts share the captured session and are one distinct session. ZIP SHA-256 `ef61b76369c0be4248b25e87ae07ca0a7a463167321a9104e18b795075a53b5b`; feedback SHA-256 `47497a505883a5d77ea30c830ffb0079d410119e84b906caae62c386c8b514cf`; main SHA-256 `83f33cb12c4f4435ec300cd92d88cade6f4f4be885cb5a7d9cfbefac69632590`. All six captured content entry byte counts/hashes verified against manifest. Feedback is derived from this transcript, not an additional occurrence. No overlap with prior A–Q source hashes/recorded anonymous identities established.

## [R031](R031.md)

- **Scope / identity:** repeated maintainer-review request supplies the exact S030 archive again: ZIP SHA-256 `ef61b76369c0be4248b25e87ae07ca0a7a463167321a9104e18b795075a53b5b`. Main and report hashes match R030; all six manifest content-entry byte counts and SHA-256 values verified. Same session R, same captured endpoint, **no new distinct session, occurrence or finding**. R030 remains the substantive analysis boundary; WF-071/WF-072/WF-073 and WF-066 counts, first/last evidence reviews, confidence, risks and decisions remain unchanged.

## [R032](R032.md)

- **Identity:** new anonymous session S; ZIP SHA-256 `b4da3e35a26fc7adb62996ebc9984700432dd0bea4ed881c317beeac8384ab6e`; report `1e4e8e567850777e3a6a87d30ced5ca7e443b9e88584eff373a478e17cfe271c`; main `f90db6e980bfbba7fc3429c5be94e279a0879525fa2120f4ae7b7103995b4ae1`. All **32 content-entry** byte lengths/hashes match the manifest. One report, main and 30 children are one session, not 32 occurrences. No prior source-hash match found in this ledger. Earlier unrelated work in this same long session does not add reviewed occurrences.

## [R033](R033.md)

- **Source / identity:** anonymous source T-package, ZIP of saved preparation artifacts, SHA-256 `efd6298b1ddc74a54e4d9e1e94b3d259a226649e2d0ef77be67fe74de72d4531`. Fourteen file members: eight Markdown artifacts (epic, architecture, overview, five slices), state JSON, naming metadata JSON, dashboard HTML and three Markdown-preview HTML files. No transcript or feedback report. No matching source hash found in the ledger; no established overlap with A–S, so T counts once per new finding. Multiple artifacts and repeated formulations do not increase session counts.

## [R034](R034.md)

- **Identity:** archive SHA-256 `8d3f2d073fbe4a2c341336401d05ec1208306a1a281f700e4ff00b97dd0f712d`; feedback `260e9fa5ba5f3e9474d3b79c891aa1008e15770cc6726af6ecfd896dff3bfec1`; main `faee28309b300d6224483c35cc680eb32a407226651747ce9bc9dcbd4bd67d97`. All ten captured content entries match manifest sizes/hashes. New anonymous session U, no identity/hash overlap with prior reviewed sources established. Report and eight child transcripts are one session, not nine occurrences.

## [R035](R035.md)

- **Identity:** archive SHA-256 `f13492267f561779dc7c61915941825d197ec6881bd5b39be0fc704c23d4d056`; feedback F `2895bffb82d02ac00c7ba60524e0aa1de9183cba24cbcc7013c0b74501aba651`; main `37ae0e96cd842e49e4636d6a461d7770d60ae4aa71a6bb789584560536247475`; implementation C1 `4fa6e378035de275429bb66c92fb1be6edf1dcc55eaaf85c5f7f5a2a1ad906b3`; review C2 `ed5c7ba8a647317d97ec7e70bff11aa9ff66abd6fa3b45a68cdee829d9e9600e`. All four content lengths/hashes match the manifest, which was inspected in full. No identity/hash overlap with earlier reviewed sources established; report and children corroborate one distinct session.
