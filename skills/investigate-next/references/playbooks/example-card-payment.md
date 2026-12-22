# Playbook: card payment through a gateway (invented example)

Everything here is made up: the services, the paths, the table and its columns. It shows what a playbook looks like. Your own go in `references/local/playbooks/`.

Use for a payment token, or an alert about creating or completing a card payment.

## The path

1. `api-gateway`: authenticates the merchant, checks idempotency, forwards the request.
2. `payment-service`: creates the payment as a draft, picks the gateway by payment method and merchant settings.
3. `card-vault`: swaps the card token for card data and calls the connector. Card data exists only from here on.
4. `gateway-connector`: maps the request to the gateway's API and returns its raw answer.
5. `payment-service`: writes the final status and amount, and queues the webhook.
6. `notification-service`: sends the webhook to the merchant.

## Read in the timeline

1. The header's first error and gateway response lines. A decline from the gateway is usually the whole answer.
2. `payment-service` `PaymentService/createPayment - start`: the request as it arrived. Check the payment method type and the amount.
3. `payment-service` `GatewayService/selectGateway - end`: which gateway was chosen and why. A wrong gateway here is a setup finding, not a code one.
4. `gateway-connector` `HttpClient/send - response`: the gateway's response code and description.
5. `payment-service` `PaymentService/updatePayment - end`: the status that was stored.
6. `notification-service` `WebhookSender/send - end`: the webhook type and the merchant's HTTP status.

## Code anchors

| Question | Where |
|---|---|
| How the gateway is chosen | `payment-service/src/services/gateway-service.ts:120` (`selectGateway`) |
| Which gateway codes become which failure code | `payment-service/src/models/failure-codes.ts:14` |
| When the webhook is queued | `payment-service/src/services/payment-service.ts:410` (`completePayment`) |

## State checks

```
node .claude/skills/investigate-next/bin/sql-query.mjs "SELECT token, status, amount, failure_code, created_at FROM payments WHERE token = '<token>'" --env qa
```

`status` is `ACT` while the payment waits for the gateway, `CLO` when paid, `ERR` when it failed. An `ACT` payment older than a few minutes with a gateway answer in the logs means the final update never ran.

## Known traps

- The connector logs a warning for every soft decline. It is the gateway's answer, not a failure of the connector.
- A payment that fails here may be created again by a later retry under a new token: search the merchant's reference before saying the money never moved.

## Verdict hints

- The gateway declined and our request matches one that was approved → `external-provider`.
- `selectGateway` found no gateway for the merchant and payment method → `merchant-setup-gap`.
- An unhandled error between the gateway's answer and the final update → `product-bug`.
