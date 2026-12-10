# Writing Goose tests with an AI assistant

Use this recipe to ask a coding assistant to write behavior tests for your agent with `llm-goose`.
Start with a working `query(message: str) -> AgentResponse` adapter and a registered `Goose` fixture.
[`goose init`](goose-init.md) generates integration placeholders; connect them to your agent before running tests.

## Choose evidence that proves the contract

Goose runs ordinary Python test functions through its own runner. `goose.case(...)` calls your adapter
immediately, checks recorded tool names, and invokes an LLM validator. It returns `None`. The runner
captures exceptions, including plain `AssertionError`, and makes execution results available to the
CLI or dashboard. See [`testing.md`](testing.md) for fixture and discovery details.

| Mechanism | What it proves | Limits |
| --- | --- | --- |
| `expected_tool_calls=[...]` | Expected tool names appear in the adapter's recorded calls | Extra calls are allowed; arguments, order, counts, success and absence are not checked |
| Python `assert` | An observed value or side effect matches a precise rule | The value must come from the execution being tested |
| `expectations=[...]` | A judge considers a semantic claim satisfied | The judge sees the returned transcript and expectation text, not your database |

**Assert machine-readable outcomes in code. Use a judge for semantic claims, with enough evidence to judge them.**

For example, checking the stored price proves the fixture's value. It does not prove that the agent
quoted that price. Check a structured answer in code when your adapter exposes one; for a free-text
answer, an expectation can include the authoritative price and ask whether it was communicated correctly.
Language, tone and grounding can require semantic judgment; they are not automatically deterministic checks.
For writes, assert the resulting database state even when also checking the confirmation message.

Keep one `goose.case(...)` per test function. Goose retains only the last case for the runner, and
lifecycle hooks run around the test function, not around each case. `expectations=[]` removes semantic
criteria but **still invokes the validator**; it does not remove model cost or credential requirements.

## The prompt

Copy this prompt into your assistant and name the agent or feature to test.

````markdown
Write behavior tests for my agent using Goose (`llm-goose`).

First inspect the repository:
- Find gooseapp/conftest.py, the registered Goose fixtures, and the real agent adapter.
- Reuse the adapter and existing model configuration. Inspect the installed Goose version and APIs.
- Find the agent's tool registry, data models, test setup and external services it can call.
- Confirm which lifecycle hooks provide isolation. Goose's default hooks do nothing.
- Identify the intended behavior from product requirements or accepted contracts, not merely current output.
  Ask about genuine ambiguity before choosing the expected behavior.

For each test:
1. State the contract and the evidence that would prove it. Use a realistic user message as query.
   Supply context/history through the adapter or safe setup rather than inventing query arguments.
2. Call goose.case(query=..., expectations=[...], expected_tool_calls=[...]) once.
   It executes immediately and returns None. A validation failure raises before later assertions run.
3. Assert machine-readable outcomes and side effects in Python. Reading unchanged fixture data alone
   does not verify the agent. Compare before/after state and identify the specific records affected.
4. Use expectations for semantic claims about the response, including whether prose communicates
   a known fact. Include authoritative fixture values when needed. The judge cannot query the DB.
5. expected_tool_calls is only a name-presence check: extra calls are allowed and order/counts/arguments
   are ignored. An empty list does not prohibit tools. Inspect recorded calls and results for stronger checks.
6. If assertions need AgentResponse, retain it in a per-test recording wrapper around the existing
   adapter and expose that recording through a Goose fixture. Return the original response unchanged.
   Do not fabricate tool calls or consume_test_case() in the test; the runner needs that case.
7. For a meaningful negative control, deliberately produce a wrong relevant outcome in an isolated
   verification run and confirm the corresponding check fails. Restore the correct test afterward.
8. For reliability sampling, choose N and a threshold before running, execute the entire test N times
   with fresh state, and aggregate all results externally. Report successes/N and conditions; a small
   sample is not a production reliability guarantee. Do not loop case() inside one test or retry until green.

Isolation and execution:
- Run behavior tests through the Goose runner, not by calling the test function directly.
- Hooks run after argument fixtures resolve and before autouse fixtures/the test body. Fixtures requested
  as arguments or dependencies must not touch the DB before isolation is established. Seed in a safe
  pre_test hook, test body, or autouse fixture that is not also resolved as an argument/dependency.
- Use a disposable test DB and sandbox external writes (email, payments, APIs). DB hooks do not isolate
  external services. Never point destructive setup at production or shared demo data.
- Keep the agent, prompts and tools real for end-to-end behavior checks. Separate stubbed integration
  checks and report their limits; never claim they establish live model behavior.
- Configure credentials for both the agent and validator providers, e.g. OPENAI_API_KEY or
  OPENROUTER_API_KEY. Reuse user-supplied model objects; do not invent a model resolver API.
  expectations=[] still invokes the validator. Keep credentials out of code, logs and commits.
- Missing credentials are a named blocker or explicit setup failure. Returning before case() is reported
  as PASS, not SKIP. Do not catch assertion/validation failures just to keep the run green.
- If a run disagrees with the contract, report the discrepancy. Do not weaken assertions to match it.

Finish with changed files, exact commands, observed PASS/FAIL, checks that were not run and blockers.
Distinguish model-backed runs from offline verification. Do not claim a test passed without executing it.
````

## Examples from the repository's Django app

These examples use the checked-in [`example_system`](../example_system/) and
[`gooseapp/conftest.py`](../gooseapp/conftest.py), whose `goose` fixture configures `DjangoTestHooks`
and whose autouse fixture seeds products and a sale. They are **not** ready-to-run examples for an
arbitrary `goose init` project. In your application, use your own models, adapter and isolation hooks.

In a source checkout with dependencies and model credentials configured, save the following two
functions in `gooseapp/tests/test_recipe.py`. The first block includes the imports for both functions.

### Verify a completed sale in the database

The contract is one new sale of one pair of Hiking Boots to the specified buyer, with the corresponding
stock decrement. Checking only that `create_sale` appeared in the transcript would also accept a
failed call or a call with the wrong arguments.

```python
from __future__ import annotations

from example_system.models import Product, ProductInventory, Transaction
from example_system.tools import check_inventory, create_sale
from goose.testing import Goose


def test_sale_records_item_and_decrements_inventory(goose: Goose) -> None:
    boots = Product.objects.get(sku="BOOT001")
    inventory = ProductInventory.objects.get(product=boots)
    stock_before = inventory.stock
    existing_sale_ids = list(Transaction.objects.values_list("pk", flat=True))
    assert stock_before >= 1, "The test requires stock to sell"

    goose.case(
        query="Sell one pair of Hiking Boots to Jane Smith, email jane@example.com.",
        expectations=[],
        expected_tool_calls=[create_sale],
    )

    inventory.refresh_from_db()
    assert inventory.stock == stock_before - 1
    new_sales = Transaction.objects.exclude(pk__in=existing_sale_ids)
    assert new_sales.count() == 1, "Expected exactly one new sale"
    sale = new_sales.get()
    assert sale.buyer is not None
    assert sale.buyer["name"] == "Jane Smith"
    assert sale.buyer["email"] == "jane@example.com"
    assert sale.items.count() == 1
    item = sale.items.get()
    assert item.product_id == boots.pk
    assert item.quantity == 1
    assert item.price_usd == boots.price_usd
```

The initial stock check is a setup precondition. The assertions after the case verify observable
side effects. They do not prove the agent's confirmation message was correct; add an expectation if
that is also part of the contract.

### Verify that prose communicates a known fact

Here the stored stock is ground truth supplied to the judge. A DB assertion alone cannot establish
whether the answer reports it correctly. This checks the answer's meaning, not an exact text template.

```python
def test_inventory_answer_matches_stock(goose: Goose) -> None:
    boots = Product.objects.get(sku="BOOT001")
    stock = ProductInventory.objects.get(product=boots).stock

    goose.case(
        query="How many Hiking Boots are in stock? Answer in one short sentence.",
        expectations=[
            f"The final answer says that Hiking Boots have {stock} units in stock.",
            "The final answer is one short sentence.",
        ],
        expected_tool_calls=[check_inventory],
    )
```

The built-in tool check confirms a recorded `check_inventory` name. If the contract also requires
looking up the right product, retain the adapter response in a per-test recording fixture and assert
on `response.tool_calls` (`name`, `args`, `id`). Check the matching tool-result message or resulting
state to establish successful execution. Tool-name presence alone cannot establish this.

## Fixture and isolation details

- Goose fixtures use `goose.testing.fixture`, not `pytest.fixture`. Parameters are resolved by **name**.
  The runner then selects the first `Goose` instance in the resolved fixture cache for hooks and results.
  Resolve only one `Goose` instance per test, including fixture dependencies.
- Default `TestLifecycleHooks` do nothing. `DjangoTestHooks` creates/reuses Django's test database,
  then flushes and tears down its test environment after each test function. This does not isolate
  external services or agent memory; configure/reset those separately.
- Argument fixtures resolve **before** `pre_test`; autouse fixtures run afterward unless already
  resolved as arguments or dependencies. Keep DB access out of early fixture construction.
- Each test gets a new fixture cache. Avoid module-global recordings/state that leak between tests.
  Correlate external audit entries by execution ID or a captured baseline, rather than accepting
  any historical call with the expected name.
- Register tools on `GooseApp(tools=...)` or `GooseApp(tool_groups=...)` for the Tooling tab.
  The agent must also be configured with its tools; dashboard registration does not wire them into it.

## Run the examples

From the configured source checkout, using the file path specified above:

```bash
uv run goose test list gooseapp.tests.test_recipe
uv run goose test run gooseapp.tests.test_recipe -v
uv run goose test run gooseapp.tests.test_recipe.test_inventory_answer_matches_stock -v
```

CLI and dashboard runs persist results under `gooseapp/data/`. Start or restart the API after CLI
runs to load the latest result index; CLI executions do not send live updates to an already-running
dashboard. Use the same project directory to inspect saved transcripts, tool calls and results.

```bash
uv run goose api
goose-dashboard
```

See [`running-goose.md`](running-goose.md) for API/dashboard setup and [`testing.md`](testing.md)
for test discovery and fixtures.
