---
title: AI settings API
description: Read and change the assistant's model, fallbacks, spend cap and escalation policy, and read AI cost and voice usage.
---

# AI settings API

Checked against `AiSettingsController` on 2026-12-09. All routes are under `/api/v1/ai-settings` and need `configure_ai` (the same-named scope on an API key). Field names are camelCase.

## Routes

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/ai-settings` | none | the settings object below | |
| `PUT /api/v1/ai-settings` | any of the settings fields (partial) | the saved settings object | `400`, codes below |
| `GET /api/v1/ai-settings/available-models` | none | array of models | `502 catalog_unavailable` |
| `GET /api/v1/ai-settings/cost-usage?sinceDays=` | none | cost totals; `sinceDays` defaults to 30 | |
| `GET /api/v1/ai-settings/voice-usage` | none | `{ usedMinutes, minutesPerMonth, resetsAt }`; `minutesPerMonth` is `null` when the plan has no limit | |

## Settings object

```json
{
  "preferredProvider": "openai",
  "preferredModel": "gpt-4.1-mini",
  "spendCapOverrideUsd": 25,
  "fallbackChain": [{ "provider": "groq", "model": "..." }],
  "escalationPolicy": "Balanced",
  "reasoningEffort": "medium"
}
```

The values are examples of the shape, not defaults. A field that was never set comes back `null`, which means the plan or platform default.

## Changing settings

`PUT` is a **partial update**: a field you leave out keeps its saved value, and a field sent as `null` (or `[]` for `fallbackChain`) goes back to the default.

- `preferredProvider` and `preferredModel` must be set together (`400 incomplete_model_selection`). The model must be in the live catalog (`400 model_not_available`) and allowed on your plan (`400 model_not_allowed_for_plan`). A model you already saved stays valid even if the catalog dropped it.
- `fallbackChain` is a list of `{ provider, model }` with at most 3 entries (`400 fallback_chain_too_long`), each checked like the primary model.
- `escalationPolicy` is one of `Eager`, `Balanced`, `Persistent`, `SelfReliant` (`400 invalid_escalation_policy`).
- `reasoningEffort` is `low`, `medium` or `high` (`400 invalid_reasoning_effort`). Only reasoning models use it.
- `spendCapOverrideUsd` cannot be negative (`400 invalid_spend_cap`). On plans other than Enterprise a value above the plan's cap is lowered to the cap, and `0` (no cap) is refused with `400 spend_cap_disable_requires_enterprise`.

Saving is recorded in the audit log.

## Available models

Each entry: `provider`, `modelId`, `displayName`, `pricingTier`, `costInputPer1M`, `costOutputPer1M`, `contextLength`, `allowed` (true if your plan may pick it) and `requiredPlan` (the lowest plan that unlocks it, or `null`).

## Cost usage

`totalCalls` and `replies` carry the same number: tracked AI replies, one per reply even if it made several model calls. Other fields: `totalInputTokens`, `totalOutputTokens`, `totalCachedTokens`, `totalCostUsd`, `cacheHitRate`, `responseCacheHits`, `promptCacheHitRate`, `promptCacheSavedUsd`, `responseCacheSavedUsd`, `savedCostUsd`, `costWithoutSavingsUsd`.

Not verified in this pass: the units of the rate fields (fraction or percent); read a real response before depending on them.
