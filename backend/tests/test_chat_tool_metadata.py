import asyncio
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import agent


def test_agent_returns_only_successful_tool_calls(monkeypatch):
    class FakeMessages:
        def __init__(self):
            self.responses = [
                SimpleNamespace(
                    stop_reason="tool_use",
                    content=[
                        SimpleNamespace(type="tool_use", id="ok-1", name="add_note", input={}),
                        SimpleNamespace(type="tool_use", id="error-1", name="web_search", input={}),
                    ],
                ),
                SimpleNamespace(
                    stop_reason="end_turn",
                    content=[SimpleNamespace(type="text", text="Done.")],
                ),
            ]

        async def create(self, **_kwargs):
            return self.responses.pop(0)

    class FakeClient:
        def __init__(self, **_kwargs):
            self.messages = FakeMessages()

    async def fake_run_tool(name, _arguments):
        if name == "web_search":
            return '{"error":"search unavailable"}'
        return '{"saved":true}'

    monkeypatch.setattr(agent, "ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(agent, "AsyncAnthropic", FakeClient)
    monkeypatch.setattr(agent, "build_system_prompt", lambda _message: "System prompt")
    monkeypatch.setattr(agent, "run_tool", fake_run_tool)

    reply, tools_used = asyncio.run(agent.run_claude_agent([], "save a note"))

    assert reply == "Done."
    assert tools_used == ["add_note"]
