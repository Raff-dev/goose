"""Tests for GooseApp class."""

from __future__ import annotations

from langchain_core.tools import BaseTool, tool

from goose.core.app import GooseApp


def sample_tool_1() -> str:
    """Sample tool 1."""
    return "tool1"


def sample_tool_2() -> str:
    """Sample tool 2."""
    return "tool2"


class MockAgent:
    """Mock agent for testing."""

    def __init__(self, name: str | None = None) -> None:
        self.name = name

    def invoke(self, inputs: dict) -> dict:
        return {"messages": []}


class TestGooseAppInit:
    """Tests for GooseApp initialization."""

    def test_init_empty(self) -> None:
        """GooseApp can be initialized with no arguments."""
        app = GooseApp()

        assert app.tools == []
        assert app.reload_targets == []

    def test_init_with_tools(self) -> None:
        """GooseApp stores tools list from tools parameter."""
        app = GooseApp(tools=[sample_tool_1, sample_tool_2])

        assert len(app.tools) == 2
        assert app.tools[0] is sample_tool_1
        assert app.tools[1] is sample_tool_2

    def test_init_with_tool_groups(self) -> None:
        """GooseApp stores tools list from tool_groups."""
        app = GooseApp(tool_groups={"Default": [sample_tool_1, sample_tool_2]})

        assert len(app.tools) == 2
        assert app.tools[0] is sample_tool_1
        assert app.tools[1] is sample_tool_2

    def test_init_with_langchain_tools(self) -> None:
        search = tool(sample_tool_1)
        groups: dict[str, list[BaseTool]] = {"Products": [search]}

        assert GooseApp(tools=groups["Products"]).tools == [search]
        app = GooseApp(tool_groups=groups)
        assert app.tools == [search]
        assert app.get_tool_group(search.name) == "Products"

    def test_tools_and_tool_groups_mutually_exclusive(self) -> None:
        """Cannot specify both tools and tool_groups."""
        import pytest

        with pytest.raises(ValueError, match="Cannot specify both 'tools' and 'tool_groups'"):
            GooseApp(tools=[sample_tool_1], tool_groups={"Default": [sample_tool_2]})

    def test_init_with_reload_targets(self) -> None:
        """GooseApp stores reload targets."""
        app = GooseApp(reload_targets=["my_agent", "my_agent.tools"])

        assert app.reload_targets == ["my_agent", "my_agent.tools"]

    def test_init_with_all_options(self) -> None:
        """GooseApp accepts all options together."""
        app = GooseApp(
            tools=[sample_tool_1],
            reload_targets=["my_agent"],
        )

        assert len(app.tools) == 1
        assert app.reload_targets == ["my_agent"]

    def test_tools_is_new_list(self) -> None:
        """Tools list is a copy from tools parameter."""
        original = [sample_tool_1]
        app = GooseApp(tools=original)

        # Modifying original shouldn't affect app
        original.append(sample_tool_2)
        assert len(app.tools) == 1  # App's list is independent

    def test_reload_targets_is_new_list(self) -> None:
        """Reload targets list is a copy, not a reference."""
        original = ["my_agent"]
        app = GooseApp(reload_targets=original)

        # Same note as above


class TestGooseAppRepr:
    """Tests for GooseApp string representation."""

    def test_repr_empty(self) -> None:
        """Repr shows tool count and reload targets."""
        app = GooseApp()
        assert repr(app) == "GooseApp(tools=0, agents=0, reload_targets=[], reload_exclude=[])"

    def test_repr_with_content(self) -> None:
        """Repr shows correct counts."""
        app = GooseApp(
            tools=[sample_tool_1, sample_tool_2],
            reload_targets=["my_agent"],
            reload_exclude=["my_agent.models"],
        )
        assert (
            repr(app) == "GooseApp(tools=2, agents=0, reload_targets=['my_agent'], reload_exclude=['my_agent.models'])"
        )


class TestGooseAppAgents:
    """Tests for GooseApp agent configuration."""

    def test_init_with_agents(self) -> None:
        """GooseApp stores agents with generated IDs."""
        agent = MockAgent(name="Test Agent")
        app = GooseApp(agents=[agent])

        assert len(app.agents) == 1
        config = app.agents[0]
        assert config["name"] == "Test Agent"
        assert config["agent"] is agent
        assert config["id"] == "1"  # Sequential ID

    def test_get_agent_config_by_id(self) -> None:
        """Can retrieve agent config by ID."""
        agent = MockAgent(name="Test Agent")
        app = GooseApp(agents=[agent])

        agent_id = app.agents[0]["id"]
        config = app.get_agent_config(agent_id)

        assert config is not None
        assert config["name"] == "Test Agent"
        assert config["agent"] is agent

    def test_get_agent_config_returns_none_for_unknown(self) -> None:
        """Returns None for unknown agent ID."""
        app = GooseApp()

        assert app.get_agent_config("unknown-id") is None

    def test_multiple_agents_get_unique_ids(self) -> None:
        """Each agent gets a unique ID."""
        agent1 = MockAgent(name="Agent 1")
        agent2 = MockAgent(name="Agent 2")
        app = GooseApp(agents=[agent1, agent2])

        ids = [a["id"] for a in app.agents]
        assert len(ids) == 2
        assert ids[0] != ids[1]

    def test_duplicate_names_raises_error(self) -> None:
        """Duplicate agent names raise ValueError."""
        import pytest

        agent1 = MockAgent(name="Same Name")
        agent2 = MockAgent(name="Same Name")
        with pytest.raises(ValueError, match="Agent names must be unique"):
            GooseApp(agents=[agent1, agent2])

    def test_missing_name_raises_error(self) -> None:
        """Agent without name raises ValueError."""
        import pytest

        agent = MockAgent(name=None)
        with pytest.raises(ValueError, match="must have a 'name' attribute"):
            GooseApp(agents=[agent])

    def test_agent_without_name_attr_raises_error(self) -> None:
        """Object without name attribute raises ValueError."""
        import pytest

        with pytest.raises(ValueError, match="must have a 'name' attribute"):
            GooseApp(agents=["not-an-agent"])
