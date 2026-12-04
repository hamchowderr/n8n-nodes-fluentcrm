---
paths: ["nodes/FluentcrmTrigger/**", "test/**/*trigger*"]
---
# Trigger node

- Two modes in one trigger node: polling (works on free FluentCRM) and webhook (receives posts from a FluentCRM Pro "Outgoing Webhook" automation action). FluentCRM has no API to subscribe to events, so the webhook mode cannot register itself; the node shows the setup steps instead (research §4).
- Polling keeps its cursor in `this.getWorkflowStaticData('node')` (last seen ID or timestamp). The first run sets the cursor and emits nothing, unless the user turns on an option to emit existing records. Never emit the same record twice.
- Manual test runs (`this.getMode() === 'manual'`) return one recent record so the user sees the output shape, without moving the cursor.
- The webhook mode should check a shared secret before emitting anything (401 if missing or wrong). Whether the Outgoing Webhook action can send a custom header or query value is not verified yet; settle it on the Pro install before building the webhook mode.
- No `usableAsTool` on the trigger.
