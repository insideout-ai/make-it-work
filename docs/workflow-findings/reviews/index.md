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

- R032 user-feedback supplement (2026-12-03): same archive/member hashes above; pasted attributed human input U1–U5, no file hash. Existing S perspective updated; no new review/session. U3 episode and U4 quantified inventory linkage unknown; no extra recurrence inferred. [Supplement](R032.md#user-feedback-supplement--2026-12-03).
- [D081 selected investigation](../decisions/D081.md), 2026-12-03: same R032 archive and U1–U5; no new input hash, review/session or recurrence. Current mechanisms checked; original incident gaps retained.

## [R033](R033.md)

- **Source / identity:** anonymous source T-package, ZIP of saved preparation artifacts, SHA-256 `efd6298b1ddc74a54e4d9e1e94b3d259a226649e2d0ef77be67fe74de72d4531`. Fourteen file members: eight Markdown artifacts (epic, architecture, overview, five slices), state JSON, naming metadata JSON, dashboard HTML and three Markdown-preview HTML files. No transcript or feedback report. No matching source hash found in the ledger; no established overlap with A–S, so T counts once per new finding. Multiple artifacts and repeated formulations do not increase session counts.

## [R034](R034.md)

- **Identity:** archive SHA-256 `8d3f2d073fbe4a2c341336401d05ec1208306a1a281f700e4ff00b97dd0f712d`; feedback `260e9fa5ba5f3e9474d3b79c891aa1008e15770cc6726af6ecfd896dff3bfec1`; main `faee28309b300d6224483c35cc680eb32a407226651747ce9bc9dcbd4bd67d97`. All ten captured content entries match manifest sizes/hashes. New anonymous session U, no identity/hash overlap with prior reviewed sources established. Report and eight child transcripts are one session, not nine occurrences.

## [R035](R035.md)

- **Identity:** archive SHA-256 `f13492267f561779dc7c61915941825d197ec6881bd5b39be0fc704c23d4d056`; feedback F `2895bffb82d02ac00c7ba60524e0aa1de9183cba24cbcc7013c0b74501aba651`; main `37ae0e96cd842e49e4636d6a461d7770d60ae4aa71a6bb789584560536247475`; implementation C1 `4fa6e378035de275429bb66c92fb1be6edf1dcc55eaaf85c5f7f5a2a1ad906b3`; review C2 `ed5c7ba8a647317d97ec7e70bff11aa9ff66abd6fa3b45a68cdee829d9e9600e`. All four content lengths/hashes match the manifest, which was inspected in full. No identity/hash overlap with earlier reviewed sources established; report and children corroborate one distinct session.

## [R036](R036.md)

- S036 archive SHA-256 `472f84768d0d99043d1cc2ee860943ddf07e70a68cfd9edabc201b7d6dfb0970`; F report `d6bff59bb1d7e64ce43f6d0a1b7d9eab976025b2a8f7831ba0e08132c8df387e`; M main `ccf032187588dd92bb28c3e47501ff16c7b7c5391b989eedbcbbb7f50943884b`; A manifest `3623ba1057085f30b7b8b5332722632d094cfd685954e9d05a3db0176efad5fd`. Both captured content lengths/hashes match. Anonymous review group W: reported completed episode plus an earlier 67-record interrupted planning transcript whose continuity with that episode is unknown; no additional session for the earlier file or derived report. No prior input/member hash match or established A–V identity overlap. U is relayed feedback in the review conversation, no invented file hash. See R036 for source correspondence and evidence limits.

## [R037](R037.md)

- Anonymous review group X, reported earlier attempt plus later continuation of the same task; no second session inferred. ZIP SHA-256 `51344fe2ec93d5ca33a3f3e719296bc4f45eb0c866502f45924421fb6899384b`; main JSONL (1,120 records) `091a5c948a65ce6c26b04c93d98e5048f886f047795fb5646c0d8898e09ec75f`; generated feedback `56968b17f35ce6a217361688849aeefdaf0e849e52def9e4892a26b068375df9`; derived preview `d5b00a8814bd53f679d5e047ae6b75536d9b2e9b9826f73b47231113feeee3b8`. U is relayed human feedback, no file hash. No exact prior input hash match; earlier-attempt identity/overlap remains unknown. M locators are physical records; request replays/derived reports add no events or recurrence. Coverage limits in R037.

## [R038](R038.md)

Twelve filename-ordered folder entries; anonymous Y01–Y12 are mutually distinct parent IDs within this batch. Earlier historical overlap remains qualified; see review coverage. Archive / main / feedback SHA-256:

- Y01: archive `9983203c4c9b5882d8829397f3774e303d1b9c71543fdd9f5ecc50a3ef6aebe7`; main `382c679c115251ba1ae3b7d3080af2d12cdb05efea309dce92c2f11e05cb8945`; no feedback member. [Review](R038.md#y01).
- Y02: archive `72f381cd87170a3c99d5234f135111bd3104e66aa19b0c1ac4a44ecee5523324`; main `8ac049e41633334c256b2ca63b702d89ee73336995767490dc0b2cd69a8ac5ed`; no feedback member. [Review](R038.md#y02).
- Y03: archive `c09f928d9b734459ff092c9b8febb2980dd06c26b5f0b654eb4f427daa695fe6`; main `f315d097a853b13cc606028a961fb6b7cfa41be5c4750c66e20cd164a67e13ef`; feedback `6f427b6b9e051222d1b943f446f4073079a520dcbfe2e8f4f6516b470e2a781f`. [Review](R038.md#y03).
- Y04: archive `bffb833c726b0fee7f2232294934c17f91bbff54e2c70b994db5ff8b0ffaabf6`; main `a555c8478ac490320b0b6c414ca5b240afdb67bb9f1d13d5f02dd685b4419981`; feedback `c0303e6d8fcdc2c3c225e554843791c3e59d279215e8f3e6a3b3205ab4104004`. [Review](R038.md#y04).
- Y05: archive `9a914a1bdb65d610901b43d94219b4428247ad4ffab81d88b244d50ba0641aa6`; main `1881541dce065c4db323fbb213179efcd0a0fefa29ec78965aac0a1dc8f94bc7`; feedback `858f049717aa2087d08ebb58301a8ba08c5aaad851d2b825f2d0991e3bbdba32`. [Review](R038.md#y05).
- Y06: archive `f881f8afaa09b5a2cf5d0a4f384c7ab12c82f137a37fdce7e28e76861f95df5b`; main `f14d8a6d7dd45d7f1888d77329ba752482a8fe981871fa3a26651bd5c851f50e`; feedback `daef95c4ddb993c89db764cc69dfee412400086a1904092d1efff04a8ede6b11`. [Review](R038.md#y06).
- Y07: archive `b218b7104f5ec4c65928cb451321514f578ba036c1e035e19e64cc6775be6390`; main `56b0700375bf1c4cc45f026b9a37fa438b9bafb1e959ffc890d8f00c8e28f1da`; feedback `10a53c2005ce0b64d0af8076a421dd54e5e1c832244f0a511378fccc31b1b03c`. [Review](R038.md#y07).
- Y08: archive `d4194dd36c1d6dd38b270a9c92f82edde9f110dba9b8f51fe468c7b9424a9a4e`; main `9b9f9914e1dc031839fc7878ed8ccc15be53ab6181427408e08930b2e3c94672`; feedback `468dd98a1c0a576557a795fdab054b96d5986ae4b20672a328fd1f45eeda61da`. [Review](R038.md#y08).
- Y09: archive `9306f9f36368ddee80bade7564d86089b129126555be2ea96ac243a718af15fe`; main `b8590e9126b688fbc26e1a4a37ece710a2eab304d7f8a75aa788360a77039cbd`; feedback `41f623e6522d2b5add73aed6b0376c6fb6bcfe2ab918c3fd3ce479d30b1a4a5a`. [Review](R038.md#y09).
- Y10: archive `4db24bc01150817c671c3afeb32800b41aa4ccdb66f070187604210be8d4fe7d`; main `d78a92437a8fcfed63559930607b6f80431470a9c909b41e4adfdb86ae48f680`; feedback `b25f7ca257040e9b3022dbd2b98887242d0e5b78d8d0f91131ecfed471500934`. [Review](R038.md#y10).
- Y11: archive `ef2750bf02806d2e4e02655357542465b363dece08e10772460cfb3f9022360b`; main `80e6ce0cdcb98ce70cc9637947e0f8ea1634b119a52f09891d805079c53b12d4`; feedback `0fa28a129d10909bbf1cd66c9548d568514e6f940bda1354e8b05ba103ab07a9`. [Review](R038.md#y11).
- Y12: archive `41704e74b42420e68f6043e9b924ec186988bddf550959a8da1add31a7cbee44`; main `91d1c1e7f5ff69f55383aa9cfc54cb1799e8a785c719cd3319fc7cddb4af6dc1`; no feedback member. [Review](R038.md#y12).


## [R039](R039.md)

Three filename-ordered archives Z01–Z03. Mutually different parent IDs/UUID sets in this batch; older anonymous overlap unknown. Z02 initial/replacement runs count once. Archive/main/report hashes below; child identities and coverage in [review](R039.md).

- Z01: archive `61f60d7fdd070f3101605ebfec85e5969f751eacc619580310bbf411d5d8111e`; main `7bf63a58cbe9234afb91b66d6689bf7bba5ea7562eb6754bb201124912e1d701`; report `2eabf2bbab12c735b3df4ab2e22e3051db3102d0ebe0e4ed2a8d5645d095c921`; manifest `16c1c900b803617a03ec861d4b3e14093756af9ebd3f320b0408f9940600a44e`. [Review](R039.md#z01).

- Z02: archive `ea624bcf6762c74ff6a285cbb5b539eb596dd14222db102df462bce11fbb6930`; main `6d7112406eb57098478443aad425e3ce85d6375545d3e98f0898c8e26cb598fc`; report `4a583d1d17a81c1f2eee76229ddfbe638af5cbe7ec9e64d294893417bd3d0620`; manifest `97505380a990397d5835e77a0fb0cd6c0228b465207badda39abc64626bd9e50`. [Review](R039.md#z02).

- Z03: archive `dd41350efc62aaec88c2c10307ff88da8bbfe6027d9e6389a8eca562b2e71e0b`; main `d50ad477ce44c82948374e2f19414f39f52d4239e1914a583b32a1df473ab9f6`; report `7f4d9fd2ff345610e6756a14ed9690cb840f99806f0806371bd5f3c50cd68a2e`; manifest `eb292f0fc46405a14e75db261730b17c3910cd50fb845133b0a7a0770677263e`. [Review](R039.md#z03).

- R039 Z01 supplement (2026-12-02): exact archive/member hashes above reused; associated pasted human feedback U1/U2a–c/U3, no file hash. Same Z01, no additional session or review. [Updated review](R039.md#z01-user-feedback-supplement--2026-12-02); WF-102–106 added as analysis, all Undecided.


## [R040](R040.md)

Six filename-ordered entries; B03/B04/B05 duplicate R039 Z01/Z01/Z02 exactly. Three new evidence groups, older anonymous overlap unresolved; no supplemental recurrence inflation. [Coverage and outcome](R040.md).

- B01 archive SHA-256 `5b945501371fa00ce99a995b8a408d003d368bfa681279a9f292e6991d85ec42`; main `f8129f477f25fe3e84a14240e18564dc0ab8e98be9d42bea1fb882f7fdf73661`; report `0f4da5192c79e2eaf99606374e143ead919e5c4d8828b43cf6b408d6127cac65`; manifest `b7bcea276b07fc2ba41049f45df3b62f10e919b68092d7f10a04dc569da6b2d8`.
B01 outer JSON export SHA-256 `9c5325d4f6702d3860ab57f9bdb1c7a3fbcf41a74ea956651a8e09c88091643a`; nested ZIP `d3d92db1a8cca4db401476aa15fe6dde951ac09c5c89bd3788f5bbada22093fe`. Outer report and nested report share the report hash above.
- R040 B01 user-feedback supplement (2026-12-07): exact B01 archive/main/report hashes above reverified; associated pasted U1, no invented hash. Positive early refinement and reported later question burden supplement WF-065; no new review/session or lower-bound increment. [Feedback and qualifications](R040.md#b01-user-feedback-supplement--2026-12-07).
- B02 archive SHA-256 `06f2b387daa8cbac1e8af3444f7369fd7b66225fdd40b5135ead053ee6f3f29e`; main `d677eabd960f1beda6bcfffb8e9d465fff181b69ec3650d547ac8656e4bcf8f3`; report `8e1f25d7fd6297ed50171d47dce5c5a268d069da22577b239d970edb6b11a02b`; manifest `4186ea5c4acbf0b7b67320d2e94e12008663d1ba3cf33b09555b416e59861639`.
- B03 archive SHA-256 `61f60d7fdd070f3101605ebfec85e5969f751eacc619580310bbf411d5d8111e`; exact duplicate of R039 Z01.
- B04 archive SHA-256 `61f60d7fdd070f3101605ebfec85e5969f751eacc619580310bbf411d5d8111e`; exact duplicate of R039 Z01.
- B05 archive SHA-256 `ea624bcf6762c74ff6a285cbb5b539eb596dd14222db102df462bce11fbb6930`; exact duplicate of R039 Z02.
- B06 archive SHA-256 `2b253d5d1706ee35c1595f9ffe40f4d57499a679ab44421bc9f86e6590f696ce`; main `3e6ba890e29732bfef18824abb51cb299369954167fa846b2bba9c218ec58f0d`; report `4bb07d24149e0a85973f21e5c5e3a3d108bffb1e6e09894e2fd1bc9ba54e2f20`; manifest `f2cc9fc9b2957d73d458006c5a5fc05a7b2e6f6b742f9ea51afd10a4df2cbbd2`.

- R040 B02 supplement (2026-12-04): exact archive hash above reused; associated pasted human feedback U1, no file hash. Same B02, no additional session, review or recurrence. Progress to PR creation confirmed by report; E2E tests/validation explicitly remain incomplete; huge-session report unquantified. [Supplement](R040.md#b02-user-feedback-supplement--2026-12-04).

- R040 B02 cost/recovery supplement (2026-12-04): same archive hash reverified with all captured member hashes; 1,225 unique response IDs across main and 36 children yield $82.8986246 recorded-token API-equivalent estimate. Worker activity associated with owner-decision and compilation recovery: $15.1397800 and $4.7194983, not measured avoidable spending. Strengthens WF-107/033/066 and supplements WF-025; two bounded context/reporting candidates remain investigations, with no new confirmed finding/session/occurrence or fix selection. [Method and coverage](R040.md#b02-cost-and-recovery-supplement--2026-12-04).


- R040 B06 user-feedback supplement (2026-12-07): same exact B06 archive/main/report/manifest hashes reverified; attributed pasted timing/proportionality feedback U1–U3, no invented hash. Under-30-minute comparator, over-five-hour experience, 10–14-minute coding labels and about $48 remain reported. Focused transcript evidence supports unchanged-step re-verification and documentation-triggered 198-file review with inherited-scope limits. Supplements WF-039/012/117; no new review/session or lower-bound increment, ranking or fix selection. [Supplement](R040.md#b06-user-feedback-supplement--2026-12-07).

## [R041](R041.md)

Anonymous C01, new captured December 4 session, plugin 5.19.6; no exact archive/main match in prior index. Archive SHA-256 `b0e280bb1d16f19fbc64fd5b04e67424da87fb8b1836ba9e229b8b058146959c`; main `a4e5756fc09e23b557a36cc6039cf6b9a620ac47759650e85756f43ef9473325` (2,378 records); feedback `ff57f10462508781ca2b1e9ed37b0905f63e3df3bcd2b4345dac29b369f179df`. All 72 manifest content-entry hashes/lengths verified; 11 children and artifacts count as the same episode. Selective semantic coverage and capture-before-finalization limitations in [review](R041.md). Human overall-positive perspective supplied in the review request, not another session. Release assessment Yes; no release action or fix selection.

## [R042](R042.md)

Anonymous C02, captured 5.19.4; original TDD and follow-up Lightweight runs in one parent session. Older anonymous overlap unresolved; no increment to existing finding lower bounds. ZIP SHA-256 `1ad342cd161f5f7cecb0f1b5861bf2e49030c4a4646600303a342ea933e6fcc2`; main `19e096284de54572e4dccbbd825fd0036e8aec1ad6d7b554a19aa8635ce96a4b` (4,022 records); feedback `0fdd567b005b1b36c979e87893d313884cf5d6f56be988896442ff74ac62ec66`; manifest `c2eb5f946a1bb4e955b365cc6478bf148150feaa246baf2f3053649f407ba8ba`. No member-hash match in prior source reviews. All 45 captured content hashes/lengths verified; 10 children with hashes/coverage in review; one handoff-directory entry skipped. U1–U4 are four associated discussion messages, no invented file hash. Coverage is selective semantic review plus complete structural parsing; snapshot ends during feedback, later manual delivery reported only. Four new Minor findings WF-121–124; supplemental WF-027/055/105, no reranking or selection.


## [R043](R043.md)

Anonymous C03, captured 5.21.0, one successful Lightweight UI episode with associated human pacing feedback U1. ZIP SHA-256 `ce087ca980fdf0cfe19e1dcf9b5484601601902577fed77c8d201bbca2d1aaa3`; main `3aaa087fa8cd3f7289281a9ce1417003d4f59b55643a3bfc42b1b7cbe0cdb106` (964 records); generated feedback `61002d09b636ddcf4179293267ec715a4554c28794981e884410799090c1a78d`; manifest `e7b730b73f9ffdef89740bcadb7402e359d9117c4ad2f748fbe16c791eca1471`. All 44 captured content hashes/lengths verified; four children hash-indexed in [review](R043.md#transcript-hashes). No exact archive/transcript match in prior records; older anonymous overlap unresolved. Capture stops at feedback save, before finalization/cost/delivery. Selective semantic coverage and full structural parsing; no customer execution. New Minor WF-125–127; WF-042/055/066 supplemental evidence without lower-bound increments, new selections or reranking.

## [R044](R044.md)

Anonymous C04, one reported 5.21.0 TDD episode. F is supplied generated Markdown, 425 lines, SHA-256 `96c85bc415619feb21aff5728a8a387090d1f07770b8258242da30d814760ff8`; U1–U3 associated pasted human feedback, no invented hash. No exact earlier input-hash/run-marker match; older anonymous overlap unresolved, existing lower bounds unchanged. File contains about $21 partial estimate/88-minute checkpoint; user reports about $100/about 180 minutes including delivery. No original transcript/artifacts supplied. [Coverage, outcome and all thirteen report-item dispositions](R044.md). Three new findings WF-128–130; prior decisions/rankings preserved.

- R044 full-transcript/U4 supplement (2026-12-07): same C04 verified by M4784 embedded report exact hash matching F above. ZIP `0095d315bf3197350597f6dd94bb953d7bc87fa2ce55ab01b3322f460afd2491`; main `03adecd00b978bbdfc167f5b5b254f5f1e2d805e42b0247841723f8b3290acb7`. Fourteen JSONLs/13 children, hashes and selective semantic coverage in [supplement](R044.md#full-transcript-and-corrected-cost-supplement--2026-12-07). Corrects cost exclusion cause and early probe-review history; adds Minor WF-131, no new session/occurrence for existing findings. U4 pasted input has no invented hash.

- R044 updated-report attachment (2026-12-07): F-new Markdown, 442 lines, SHA-256 `3653b57fbb43d19c94b24e4761bc4ab0798d2323ff20a48a9d56903b09eaca18`. Original report plus F14/cost updates; exact run/feedback markers and text overlap establish same C04. [Comparison and retained corrections](R044.md#updated-report-attachment--2026-12-07). No new session, occurrence or selection.

## [R045](R045.md)

One supplied ZIP of saved run artifacts, no transcript or manifest; anonymous session AA, captured 5.11.0. No archive or member hash match with earlier records; older anonymous overlap cannot be fully excluded. Generated feedback is agent-authored and provisional; session-user feedback explicitly skipped. [Coverage and outcome](R045.md).

- AA archive SHA-256 `b4be4d5961ac54df4a805768fcc30871c33ae26bcc9e487135ce4571dba29074`; generated feedback JSON `9ddb088cbedb716f1678374e860d540790f8cfa2d3a583c5446ecb0eeebb8ece`; saved state `eb80cb57deee27c393f6bcb128d265ce1bc131d530f4930fd430cc745f94fc77`; source packet `caa82590395ecf6a3116577d85377451b74c946a8851a8d5bc20937c91faa12e`; hook journal `c5bae578c72d0ec5c01f6f18a807df3f66ddf4feb5fbd1664d0f25306985bcc2`; final package Markdown `cb6e0efffa0990ffc06c4d8366d5a74698b18284253c8146c830f95058d2e68a`; dashboard HTML `17168c3db081094a9632e3e1ada18569a232b103263e0c7df1c13d7cf3fb3a34`.


## [R046](R046.md)

Anonymous C05, captured 5.21.1; initial direct edit and formal recovery are one episode. ZIP SHA-256 `d1fd5b6d98456565a43654ffcfb793f91cd11ec895883cad05d9caf0072d5cad`; main `e7eac75836bc28e1eae9804936f0b3620b53f7edf0d6f60052dffa8175dba9b5` (984 records); manifest `c3dca52b1243fb2a0ae330f73c30bc99bd1f96ae6157742cccf21e45c2ca5e4a`. Three children: implementation `04dc7e78139b13ab2a485dde396ec262d1357f570a43b2631a51ac40b49e19ad` (59), mapping `36908bbf9b8a5daff7ca7aaa9dfda150cb2e2b292d315a8f429281c219d6b34a` (81), review `31e73bc294bc74f6588ad2b8ddc562a22ce794a56d6e898799024a920083bc04` (67). All 37 captured content hashes/lengths verified; skipped handoff directory, selective semantic coverage and unmatched final completion call disclosed in [review](R046.md). No exact prior input/transcript hash match; older anonymous overlap unresolved, existing occurrence lower bounds unchanged. Human feedback explicitly skipped. New Minor WF-133; WF-071/066 supplements, no ranking, selection or implementation.

## [R047](R047.md)

Anonymous C06, captured 5.21.4, one Epic preparation episode on 2026-12-10, distinct from prior review dates/tasks. Archive SHA-256 `b6694c0a055b8247aa32e38561d70e5be5647b0f1e731e8cc5ef620114457a20`; main `356aa7fd25737ddeb531e7c319a6c95f66724b884d0dc33ac1680ffd1f46f5a0` (771 records); C1 `5ffe21d08eb3a7c290f28867f110f1ccd36c7bd801c8fd4abb85015eafa034c0` (47), C2 `a263af3c78ca5054a8ef71aa72d3a8223194cbb962275f21eaaba0c5dc9d056b` (42), C3 `7e5d6148d92299d01be7f2e96daa2e57c88221abb2de8106cfbc756214899b9f` (43). All 42 captured entry hashes/lengths match; no exact prior archive/member match. Human feedback skipped. Selective semantic coverage and final capture-call result missing; [full source hashes, outcome and statistics](R047.md). Two new Minor WF-134/135; WF-096/077 recurrence, other advisories/Deferred WF-066 context preserved. No ranking, selection or fixes.

## [R048](R048.md)

Anonymous C07, one distinct interactive Epic preparation episode captured 5.21.4; separate user feedback skipped. Archive SHA-256 `914bf6cfea4258f185c7c7505d1d8b2e9e182a8d6c7ed4b315af857f8c88082c`; main `b9b26d6bbfa840750e2d96ad4649b501c3a983daeca4e09f548bd29f524b02ec` (1,483 records). All 82 captured entry byte counts/hashes verified; eight children and remaining member identities are in [source hashes](R048.md#source-hashes-and-locators). No exact prior index hash match; distinct from C06 by parent/run/task evidence, older unhashed identity limits retained. Complete structural parsing with selective semantic review, no visual preview QA. Final evidence-capture call lacks result; later cost/handoff outside snapshot. New Minor WF-136–138; WF-075/135 recurrence, WF-066 Deferred preserved. No ranking, selection or fixes.
- R048 C1: `13e0ae1b2ebc9f98fd65c54e23f9df87e331cbf3eee7da1576c4aa9d87d30384`.
- R048 C2: `c877bda24c4da24c05271ff974d53c1920762717f45ed754d89a9d61341849e0`.
- R048 C3: `a20396d9d2e8f76b51af2694208154cb24383fffe0f2ef9300b15263fa8e1cc9`.
- R048 C4: `104d6383a7b1fd62d4d1e66292adbe4ef4977e252c734957d2965b9d3134219e`.
- R048 C5: `437f9db184ebe52b4a8dddf9e7b38796e61e525ea03744af2c66267263203893`.
- R048 C6: `f74072a89d4bbe060f7d979084c1eb9b2ca747edf0a61c4e7721f7fa7492a707`.
- R048 C7: `e6bc3a2d2b9750c1192e62923b35e6ada070cc843c0c7119e4856a0bdf3ad760`.
- R048 C8: `dfe483093a0de7008feba3e0bd6b8e26634f806cda29e80737ee34638002b4da`.

## [R049](R049.md)

Anonymous C08, one Implement TDD artifact episode captured 5.21.3, associated relayed user input U1, no invented feedback hash. ZIP SHA-256 `111c8524f89a307b186a900ea8daf2993aadcb315c2dfb93c4d0df9f5dc858d3`; summary `0adfd3a9dd0e69932f63b17fc200e77aa869e604b572a143e2652dbf5301b5ab`; state `a946c815e01c25035eccf87647e8452d53c555846e115d1dcbcaf63e86ce999d`; Execute `9f2d6e28631982ab4f466b6498ca804d3c801c814383e2902692034cbc5c1dcc`. All 37 regular member hashes and coverage are in [review](R049.md#source-aliases-and-hashes). No exact prior index hash match; older unhashed identities limited. No transcript/manifest/raw Gradle logs; bounded semantic coverage, patch bodies not audited. New WF-139/140 each count C08 once; WF-093 uncounted supplement preserves lower bound. No statistics session supported, Jira metadata unavailable; cumulative statistics unchanged. No ranking, selection or fixes.


## [R050](R050.md)

C09, one dated 5.28.0 parent episode with aborted and formal runs; associated pasted pacing input U1. Archive `3a6292797a2e7be20413332f9262fd3c2ad89e3c9aa97f55b7615a52540bdec0`; main `becdc7719271320ebab372cdef0966ff35a6e64586daf8935ed5df8ccd973991`. No exact prior archive/member match; dated capture distinguishes established earlier episodes, older unhashed identities limited. All 32 captured manifest hashes/lengths verified; 33 regular members. Four transcript hashes, selective semantic coverage and unmatched completion result in [review](R050.md#source-aliases-and-exact-hashes). New Minor WF-141; WF-071/125/055/126 recurrence/supplements, decisions retained. Statistics: one parent added, 0 associated tickets/SP, partial 12m10s gross controller interval. No ranking, fix selection or implementation.


## [R051](R051.md)

C10, captured 5.29.0, one parent/restart episode with U1 final-sync and U2 context-pressure feedback plus screenshot. Archive `47bf4b33d1ccb27257ea9bf832ebd34d9351f4431b824099bd579b0cf70c1a2f`; main `916cf20c4a4d7418865f5ed7a24e33463fee9145a2f7fb9bab8648ae4b476d3e`; V1 `af0a73807c667ca2d631f522a47a5a31e975c297d3cda104f7912010dc6ae9cd`. All 30 captured hashes/lengths verified; 31 regular members. Three children and all hashes/physical ranges in [review](R051.md#source-aliases-and-hashes). Archive/main/children differ from prior indexed episodes; generic run artifact matches R050 without establishing session overlap; older unhashed identities limited. Selective semantic coverage, completion result/later delivery transcript unavailable. Supplements WF-049/025/071/055, related WF-012 context without cap-count increment. Complete/Limited-assurance, 9m51.749s partial gross interval; $5.71 incomplete observed API subtotal, no tickets/SP. No new finding IDs, ranking, selection or implementation.

## [R052](R052.md)

C11, one parent episode with a reverted 5.29.5 attempt and formal 5.30.0 completion; U1 says experience felt faster and cheaper. Archive `6798c02ba9e32c1f6870130bda9d41f7ca783b5f1a158588304b26e87cbbfb11`; main `33b97016f52c15a49d3fe1bb3763d32ee1b55195fc91c402541d9d6559a2d55f`. Both child hashes and full physical ranges in [review](R052.md#source-coverage-and-hashes). No exact prior archive/main/child match or stored parent identity. All 25 declared captured hashes and lengths match. Selective semantic coverage, terminal command output and delivery unavailable. Complete / Limited assurance. 8m07.989s partial gross controller interval and $3.76 incomplete observed API subtotal. New Minor WF-142–144 and related evidence for WF-055/057/071/125. Prior decisions retained.

## [R053](R053.md)

- Anonymous C12: supplied ZIP SHA-256 `2be9ce0e61026e25ddfd390e001c15dca686337efdcd5f4520389689853118a0`; main transcript SHA-256 `046b3d9d7d7c0845e2650467ac64e9dab5eb4d7f2062f2156f24c8a795dd119e` (1,497 records). Distinct invocation and timing; no prior source-hash match. Ten children and derived files belong to the same session. U1 is relayed feedback.
