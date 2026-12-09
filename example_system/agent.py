"""Agent building for the Goose Outfitters system."""

from __future__ import annotations

import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_openai import ChatOpenAI
from langchain_openrouter import ChatOpenRouter

from example_system.tools import TOOLS

load_dotenv()

SYSTEM_PROMPT = """
You are a helpful assistant for Goose Outfitters, a retail store specializing in trail and backcountry gear.

You have access to various tools to help answer questions about the store, products, sales, and operations.
Use the tools when needed to provide accurate information.

When answering questions:
- Be concise but informative
- Use the tools to get current data
- Format numbers appropriately (currency, percentages)
- If multiple tools are needed, use them in sequence"""


agent_model: BaseChatModel

# Provider configuration belongs to this example application.
if os.getenv("GOOSE_MODEL_PROVIDER", "openai") == "openrouter":
    agent_model = ChatOpenRouter(model=os.getenv("GOOSE_AGENT_MODEL", "openai/gpt-4o-mini"))
else:
    agent_model = ChatOpenAI(model=os.getenv("GOOSE_AGENT_MODEL", "gpt-4o-mini"))

# Pre-built agent instance for use with GooseApp
agent = create_agent(
    model=agent_model,
    tools=TOOLS,
    system_prompt=SYSTEM_PROMPT,
    name="Goose Outfitters Agent",
)
