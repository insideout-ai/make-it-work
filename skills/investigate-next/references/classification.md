# Fingerprint and classification

## Fingerprint

A fingerprint is a symptom signature, not a root cause. It is what makes two alerts "the same" for the catalog.

```
<service> | <Class/method from the message> | <normalized error phrase> | <stable discriminators>
```

Extract first, per hit: `service`, `operation_id`, `time`, `message`, `params`, and any ids in the message or params: a uid, a merchant or organisation id, a terminal id, a file id and file type, a payment or refund token, a response code, a failure code, a payment method type.

Rules:

- Normalize the error phrase: remove uids, tokens, ObjectIds, UUIDs, ISO timestamps and line numbers.
- Stable discriminators identify a specific recurring situation and are **included**: the file type, the merchant or organisation id, the terminal id, the response code, the failure code, the payment method type, and literal numeric mismatch values in a validation message.
- Variable values are **excluded**: the uid, the operation id, tokens, the file id, timestamps.

Examples:

| Alert | Fingerprint |
|---|---|
| A settlement file's footer totals do not match | `file-service \| FileService/processFile \| footer-validation \| SETTLEMENT \| 120/4500→240/9000` |
| No merchant mapping for a network id | `file-service \| MerchantMappingProvider/getByNetworkId \| no-mapping \| merchant=0012345` |
| A refund refused by the fraud check | `payment-service \| RefundService/createRefund \| couldnt-create \| ERROR_FRAUD_CHECK \| card_present` |
| A terminal with no gateway token | `network-bridge \| PaymentExecution/execute \| token-not-found \| terminal=0045678` |

(The services and names are invented. Yours come from the alert and the log line.)

## Categories

Exactly one primary category. A secondary may be noted in the root cause.

| Category | Typical signals |
|---|---|
| `merchant-setup-gap` | "not found" or "not supported" for a merchant, a terminal, a payment method or a gateway; a state check confirms the missing configuration |
| `infra` | `ECONNREFUSED`, `ETIMEDOUT`, `EAI_AGAIN`, a 5xx from a dependency; blast radius spans many requests in a narrow window; Datadog shows a backlog, a restart or a lock in the window |
| `product-bug` | An unhandled `TypeError` or `Cannot read property`; a code path that should handle the state but does not; reproducible with valid data |
| `data-or-fixture` | One specific record or file is wrong; identical values recurring (the same footer totals every day); a status mismatch between systems |
| `automation-artifact` | Fires inside the window of a scheduled test run, on test merchants or terminals, exercising an intentional decline or negative path. Timing alone is never sufficient: the state check must agree |
| `external-network` | The card network or scheme is at fault: a missing inbound file, a malformed file or message from the network, or an alert whose own required action says to contact it |
| `external-provider` | The same, for a gateway or another outside provider: its sandbox or API is failing and our request is unchanged |

## Catalog status

| Status | Meaning | On recurrence |
|---|---|---|
| `open` | A real issue, not yet fixed | A continuation; cite the entry |
| `accepted-noise` | A known artifact that needs no action | Say so explicitly in the verdict |
| `resolved` | A fix was deployed | A regression: run the full flow |
| `unverified` | Recorded from a low-confidence investigation | Run the full flow |
