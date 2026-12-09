# Dashboard

The dashboard is the fastest way to move between failing tests, isolated tools, and live conversations.

Start it alongside the API:

```bash
goose api
goose-dashboard
```

By default:

- API: `http://localhost:8730`
- dashboard: `http://localhost:8729`

## Overview

![Goose dashboard overview](../images/dashboard_view.png)

The UI is organized around three workflows:

- **Testing** - validate cases and inspect traces
- **Tooling** - run one tool directly
- **Chatting** - replay a live conversation before you formalize it into a test

In the current React app, the visible tabs are **Testing**, **Tooling**, and **Chat**. The underlying backend
module is still `chatting`.

## Testing

![Testing overview](../images/dashboard_testing.png)

Use Testing when you already have a case and need to answer:

- which tests passed or failed
- which case regressed most recently
- what the exact query, response, and tool path looked like

The main dashboard view gives you:

- run summary
- rerun controls
- per-test status
- completed run count, pass rate, and last completion time for each test
- quick drill-down into a single test

Run statistics use the results retained in history, persist across restarts, and
refresh when a run finishes or history is deleted. Queued and running tests are
not counted until their results are saved.

Click a column heading to sort tests within each group; click again to reverse
the order. The arrow shows the current direction. Missing values appear last.
The eraser button on the right clears history for one test or the entire group,
including tests hidden by the failure filter. History cannot be cleared for
tests belonging to an active job.

Click a row to open its details beside the list. The selected row is highlighted;
the list and detail panel scroll independently on desktop. The compact list keeps
name, status, run count, and pass rate visible. Closing the panel restores all
table columns. Sorting, filtering, and collapsed groups stay in place while
switching tests. Test URLs open the same split view directly. On narrow screens,
details appear below the list and selecting a test scrolls to the panel.

Drag the separator to resize the panels; the width is remembered in this browser.
The focused separator accepts arrow keys, Home, and End. Double-click it to reset
the split. Expand details to use the full workspace, then restore the split to
return to the list.

The detail header shows the selected execution's status, duration, and tokens,
with previous/next execution controls. Trace shows the conversation and tool
outputs, Expectations shows assertions and tool checks, and Error shows captured
failure details. Running a new execution remains available while reviewing saved
results. The top toolbar groups Run all with the page title, places the failure
filter and maintenance actions on the right, and shows separate running and queued
counts below.

When a case fails, open the detail view:

![Testing trace detail](../images/dashboard_testing_detail.png)

That trace is where you read the failure in order:

1. the original query
2. the assistant response
3. tool calls and outputs
4. expectation results

If the expectations look correct but the tool path is wrong, jump to Tooling next.

## Tooling

![Tooling view](../images/dashboard_tooling.png)

Use Tooling when the problem is one function, not the whole agent.

This view lets you:

- pick a registered tool from `GooseApp(tools=[...])` or `tool_groups={...}`
- fill its arguments directly
- inspect the returned payload
- reload tool definitions after code changes

This is the shortest debugging path when the Testing trace already told you which tool misbehaved.

## Chatting

![Chat view](../images/dashboard_chat.png)

Use Chatting when you want to replay a real user flow before freezing it into a regression test.

This view is for:

- picking a configured agent
- creating or reopening conversations
- sending live prompts
- watching streamed tool activity inline

It is especially useful for edge cases that are not in `gooseapp/tests/` yet.

## How to read traces

A good Goose debugging loop is:

1. **Start in Testing** to confirm the failing case
2. **Open the trace** to see the exact tool calls and outputs
3. **Switch to Tooling** if one tool needs isolated reproduction
4. **Switch to Chatting** if you need to replay a broader live flow
5. **Go back to Testing** and rerun the case

In practice:

- expectation failure -> tighten the case or fix the response behavior
- wrong tool audit -> fix routing or tool selection
- bad tool output -> debug the tool in Tooling
- unclear real-world edge case -> explore it in Chatting, then turn it into a test

For the CLI side of the same workflow, see [`running-goose.md`](running-goose.md). For authoring the tests that
show up here, see [`testing.md`](testing.md).
