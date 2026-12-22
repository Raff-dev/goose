# Goose app local guide

This `gooseapp/` package is your local Goose workspace.

## What to edit first

- your real `query(...) -> AgentResponse` function in your app code
- `conftest.py` - wire the `goose` fixture to that real query function
- `tests/` - keep your Goose cases here; start by replacing `test_example.py`
- `app.py` - register tools, chat agents, and any `reload_targets` when you want the full dashboard loop

## First run

Run these from the project root after you wire `conftest.py` and add your first test:

```bash
goose test list gooseapp.tests
goose test run gooseapp.tests
goose api
goose-dashboard
```

Use them in this order:

1. `goose test list gooseapp.tests` - confirm Goose discovers your test package
2. `goose test run gooseapp.tests` - run your cases from the CLI
3. `goose api` - start the Goose backend API for testing, tooling, and chat
4. `goose-dashboard` - open the dashboard UI in a second terminal

## Choosing checks

Use Python assertions for exact values, tool arguments and database changes. Add
`expectations` when you need a model to evaluate the meaning of the response.
Omit `expectations` or pass `[]` or `None` to skip the judge. The agent still
runs and Goose still checks `expected_tool_calls`.

## Canonical docs

For the full workflow, use the main Goose docs:

- framework-agnostic quickstart: <https://github.com/Raff-dev/goose/blob/main/docs/getting-started.md>
- LangChain / LangGraph path: <https://github.com/Raff-dev/goose/blob/main/docs/integrations/langchain.md>
- scaffold contract: <https://github.com/Raff-dev/goose/blob/main/docs/goose-init.md>
- writing tests: <https://github.com/Raff-dev/goose/blob/main/docs/testing.md>
- writing tests with AI: <https://github.com/Raff-dev/goose/blob/main/docs/writing-tests-with-ai.md>
- running the backend and CLI loop: <https://github.com/Raff-dev/goose/blob/main/docs/running-goose.md>
- using the dashboard: <https://github.com/Raff-dev/goose/blob/main/docs/dashboard.md>
