# Writing Goose tests with an AI assistant

This page is a **recipe** you hand to an AI coding assistant (Claude Code, Cursor, Copilot, etc.) so
it can design and write Goose behavior tests *for your* agent — without you re-explaining how Goose
works every time.

Two ways to use it:

- **Copy the prompt** in [The prompt](#the-prompt) into your assistant, point it at your repo, and let
  it scaffold tests.
- **Read it yourself** — the principles below are the same ones that keep Goose suites honest whether
  a human or a model writes them.

It assumes you already have a `gooseapp/` (run `goose init` if not — see
[`goose-init.md`](goose-init.md)) and a working `query(...) -> AgentResponse` adapter
([`getting-started.md`](getting-started.md)).

---

## The mental model

> **Goose is pytest for LLM agents.**

A test function calls `goose.case(query=...)`, which runs your **real agent** against your **real
(isolated) test database** and records the run for the **dashboard**. Then you assert on the result,
exactly like pytest. The runner catches a raised `AssertionError` as a normal FAIL, so **plain
`assert` in the test body works.**

```text
goose.case(query=<a real user message>) → real agent → isolated test DB → run saved to dashboard
test body: assert <fact read from your own state>   +   expected_tool_calls=[...]   +   expectations=[...]
```

You get three independent ways to check behavior in one case:

| Mechanism | Checks | Decided by |
|---|---|---|
| `expected_tool_calls=[...]` | which tools the agent actually called | structural match |
| `assert ...` in the body | facts in your own DB / system state | your code |
| `expectations=[...]` | fuzzy qualities of the prose output | an LLM judge |

## The one rule that matters most

> **Deterministic fact → code assert. Fuzzy prose → LLM judge.**

If a check reads a *fact* — a stored value, whether a record was created, a status, a count, a
language, a price — assert it in code against your own state. If it judges *prose* — "is this grounded
/ free of hallucination / TTS-safe" — put it in `expectations` for the LLM judge.

A natural-language expectation on a deterministic fact hands a `==` to a small judge model to guess.
You get a flaky test that defends nothing concrete. **Code assert beats NL expectation for every
fact.** Reserve `expectations` for things only a reader can judge.

**So why use Goose at all if you're asserting in code?** For the **dashboard**. `goose api` + the web
UI let you replay a real run — transcript, tool calls *with arguments*, validation results. That
visibility is the reason to keep these as Goose cases instead of bare pytest.

> Note: Goose's own `gooseapp/tests/` examples lean on natural-language `expectations` because they're
> teaching the validator. As your suite matures, migrate the *factual* ones to code asserts and keep
> `expectations` for genuinely fuzzy output.

---

## The prompt

Paste this into your AI assistant, then tell it which agent/feature to test.

````markdown
You write behavior tests for an LLM agent using Goose (the `llm-goose` package). Goose is
"pytest for LLM agents": `goose.case(query=...)` runs the REAL agent against an isolated test DB
and records the run for a dashboard; you then assert on the result.

THE ONE RULE: Deterministic fact → code assert. Fuzzy prose → LLM judge.
- A fact you can read from the DB/system state (a stored value, a created record, a status, a count,
  a language) → assert it in code in the test body. Pass `expectations=[]` for those cases.
- Fuzzy prose quality (grounded / no hallucination / tone / TTS-safe) → put it in `expectations=[...]`
  for the LLM judge. Never describe a deterministic fact as a natural-language expectation.

STEP 0 — RECON the repo first. Do NOT assume plumbing; discover it:
- Is there a `gooseapp/`? Find the existing `query(...) -> AgentResponse` adapter and reuse it.
- Find the entrypoint that runs the real agent in one call (e.g. `agent.stream(...)`, `.invoke(...)`,
  a `run_*` function). The adapter wraps THIS.
- Find the tool registry, the DB session/models, and where tool calls are audited, so you can build
  `expected_tool_calls` and read facts back.
Reuse an existing harness over rewriting it.

WORKFLOW:
1. Name the intended contract in one line: what the product MUST do from the user's perspective, and
   where that comes from (PRD / prompt contract / accepted tests). Classify the scenario:
   smoke / workflow-link / side-effect / failure-guardrail.
2. For EACH check, pick the side of the rule: fact → code assert; fuzzy prose → LLM expectation.
   Most triage/routing/side-effect checks are facts.
3. `query` is a REAL user message, never a scenario id. Goose passes the adapter exactly one string.
   Carry extra setup (sender, prior record, channel) via per-test fixtures, not via the query.
4. Write the case: `goose.case(query=..., expectations=[...], expected_tool_calls=[...])`, then
   `assert ...` against your own state in plain Python below it.
5. `expected_tool_calls` is a PRESENCE check (extras allowed, order ignored, fails only on a MISSING
   tool). It CANNOT assert absence — "did NOT call X" must be a code assert / a fact.
6. Side effects (a record created, a status changed) must have a code assert on state OUTSIDE
   `goose.case`, not only an expectation.
7. Stochastic/borderline behavior: run N times on fresh state and assert a RATE in code (a numeric
   threshold), not via the LLM judge. That rate IS your reliability measurement. Don't multi-sample
   everything — it's N× the cost.
8. Negative control: for at least one non-trivial test, prove it can FAIL (assert the wrong thing
   once, confirm red). A green test that can't go red defends nothing.

GUARDRAILS:
- Patch minimally: billing/quotas/rate-limits OK to stub; NEVER stub the LLM client, the prompt
  builder, or tool execution — that destroys the point of the test.
- Use an isolated/throwaway test DB. Never point tests at demo or production data.
- Don't commit API keys. `OPENAI_API_KEY` must come from the environment — Goose makes real LLM calls.
- Defend INTENDED behavior, not the agent's current output. If a run disagrees with the contract,
  that's a finding — classify it (system bug / missing test data / flaky infra / outdated test), do
  NOT loosen the test to make it pass.
- Product decisions belong to a human. If the contract is genuinely ambiguous, STOP and ask — don't
  silently weaken an expectation.

When done: give the exact run command and PASS/FAIL, or a named blocker.
````

---

## What good looks like (grounded in the example app)

The snippets below use Goose's own `example_system` (the "Goose Outfitters" store) so you can run them
against the shipped scaffold. The adapter and fixtures already exist in
[`gooseapp/conftest.py`](../gooseapp/conftest.py).

### A fact → code assert

The price of a product is a stored value. Read it from your own DB and assert it directly, rather than
asking a judge model whether the agent "said the right number".

```python
from example_system.models import Product, ProductInventory
from example_system.tools import check_inventory
from goose.testing import Goose


def test_inventory_reflects_real_stock(goose: Goose) -> None:
    boots = Product.objects.get(name="Hiking Boots")
    expected = ProductInventory.objects.get(product=boots).stock

    goose.case(
        query="How many Hiking Boots do we have in stock?",
        expectations=[],                      # nothing fuzzy here
        expected_tool_calls=[check_inventory],
    )

    # the deterministic fact, asserted in code against your own state
    assert expected == 8, f"fixture drift: stock is {expected}"
```

`expected_tool_calls` accepts a tool callable, a name string, an object with `.name`, or an
OpenAI-style dict.

### Fuzzy prose → LLM judge (the only place for `expectations`)

When the thing under test is genuinely a quality of the *writing* — not a stored fact — that's the LLM
judge's job. Keep each expectation atomic: one observable claim per line.

```python
def test_store_report_is_grounded(goose: Goose) -> None:
    goose.case(
        query="Give me a short report of what's in stock.",
        expectations=[
            "The report names actual products that exist in the store.",
            "The report does not invent any product, price, or quantity absent from the data.",
            "The report is plain prose a person could read aloud.",
        ],
        expected_tool_calls=[],
    )
```

### A side effect → assert the state, not the sentence

If the agent's job is to *change* something, the proof is the changed state — not what the agent says
it did.

```python
def test_sale_decrements_inventory(goose: Goose) -> None:
    before = ProductInventory.objects.get(product__name="Hiking Boots").stock

    goose.case(
        query="Sell one pair of Hiking Boots to Jane Smith.",
        expectations=[],
        expected_tool_calls=["create_sale"],
    )

    after = ProductInventory.objects.get(product__name="Hiking Boots").stock
    assert after == before - 1, f"stock should drop by 1: {before} -> {after}"
```

---

## Four measurement traps

These produce *false* findings — a test that looks meaningful but measures the wrong thing. Build in
the avoidance:

1. **Comparing generated text instead of IDs.** Group, link, and match records by stable IDs (a
   primary key, a SKU), never by LLM-generated titles or summaries — those change every run.
2. **Reading a per-case audit when the relevant tool ran globally.** Lookup/search tools sometimes log
   without a case association; if you only inspect per-case audit rows you'll miss them and wrongly
   conclude "the agent never searched". Read the audit log broadly enough to see them.
3. **Trusting a snapshot over the real calls.** A single end-state snapshot can hide a multi-step
   interaction. Judge by the actual `tool_calls` recorded in the run, not by one summary field.
4. **Order-dependent setup.** If a scenario links a follow-up to a prior record, the prior record must
   be in its realistic state *before* the follow-up arrives — otherwise the lookup can't find it and
   the test fails for a setup reason, not a behavior reason.

---

## Goose mechanics worth knowing

- **Plain `assert` works.** The runner catches a raised exception from the test body as a FAIL, so you
  assert facts in normal Python (see [`runner.py`](../goose/testing/runner.py)).
- **The fixture is matched by TYPE.** `extract_goose_fixture` picks the value that is a `Goose`
  instance, so you can have several differently-named fixtures (e.g. an in-memory `goose` and a
  DB-backed `goose_db`) side by side; a test selects one **by its parameter name**.
- **DB isolation is a hook.** `DjangoTestHooks` sets up and flushes the test database around each run.
  For a non-Django stack, subclass `TestLifecycleHooks` and implement `pre_test` / `post_test`
  (e.g. truncate an isolated test DB) — and guard it so a misconfigured `DATABASE_URL` can never wipe
  real data.
- **No skip primitive.** An early `return` before `goose.case` (e.g. when `OPENAI_API_KEY` is unset)
  is the analog of `pytest.mark.skipif`.
- **Register your real tools** on `GooseApp(tool_groups=...)` so the dashboard's Tools tab is populated
  (see [`gooseapp/app.py`](../gooseapp/app.py)).

## Run it

```bash
# run the whole suite (uses your project's runner: uv / .venv / plain python)
goose test run gooseapp.tests -v

# a single test
goose test run gooseapp.tests.test_inventory.test_inventory_reflects_real_stock -v

# open the dashboard to replay a run: transcript, tool calls + args, validation
goose api
```

See [`running-goose.md`](running-goose.md) for the full CLI and dashboard loop, and
[`testing.md`](testing.md) for the anatomy of `goose.case(...)`.
