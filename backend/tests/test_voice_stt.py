import asyncio
import io
import sys
import wave
from pathlib import Path
from struct import pack
from types import SimpleNamespace

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import main
from app.voice import stt


class FakeWebSocket:
    def __init__(self, events):
        self.events = iter(events)
        self.sent = []
        self.accepted = False

    async def accept(self):
        self.accepted = True

    async def receive(self):
        return next(self.events)

    async def send_json(self, payload):
        self.sent.append(payload)


def test_voice_websocket_transcribes_audio_without_saving_it(monkeypatch):
    seen = {}

    def fake_transcribe(audio, language):
        seen["audio"] = audio
        seen["language"] = language
        return {
            "text": "Schedule a meeting",
            "language": "en",
            "duration_seconds": 1.2,
            "processing_ms": 240,
        }

    monkeypatch.setattr(main, "transcribe_audio", fake_transcribe)
    socket = FakeWebSocket([
        {"type": "websocket.receive", "text": '{"type":"start","language":"en"}'},
        {"type": "websocket.receive", "bytes": b"in-memory-audio"},
        {"type": "websocket.receive", "text": '{"type":"stop"}'},
        {"type": "websocket.disconnect"},
    ])

    asyncio.run(main.voice_websocket(socket))

    assert socket.accepted
    assert seen == {"audio": b"in-memory-audio", "language": "en"}
    assert socket.sent == [
        {"type": "ready"},
        {
            "type": "transcript",
            "text": "Schedule a meeting",
            "language": "en",
            "duration_seconds": 1.2,
            "processing_ms": 240,
        },
    ]


def test_local_transcriber_uses_selected_language_and_returns_latency(monkeypatch):
    class FakeModel:
        def transcribe(self, audio, **kwargs):
            np.testing.assert_allclose(audio, [0.0, 0.1, 0.0])
            assert kwargs["language"] == "hi"
            return iter([
                SimpleNamespace(text=" नमस्ते "),
                SimpleNamespace(text=" दुनिया "),
            ]), SimpleNamespace(language="hi")

    monkeypatch.setattr(stt, "_decode_audio", lambda _data: (
        np.array([0.0, 0.1, 0.0], dtype="float32"),
        0.25,
    ))
    monkeypatch.setattr(stt, "_load_model", lambda: FakeModel())

    result = stt.transcribe_audio(b"audio bytes", "hi")

    assert result["text"] == "नमस्ते दुनिया"
    assert result["language"] == "hi"
    assert result["duration_seconds"] == 0.25
    assert result["processing_ms"] >= 0


def test_audio_decoder_accepts_in_memory_wav():
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as recording:
        recording.setnchannels(1)
        recording.setsampwidth(2)
        recording.setframerate(16000)
        recording.writeframes(b"".join(pack("<h", 800) for _ in range(1600)))

    audio, duration = stt._decode_audio(buffer.getvalue())

    assert audio.size == 1600
    assert duration == 0.1


def test_voice_websocket_rejects_invalid_language():
    socket = FakeWebSocket([
        {"type": "websocket.receive", "text": '{"type":"start","language":"not a language"}'},
        {"type": "websocket.disconnect"},
    ])

    asyncio.run(main.voice_websocket(socket))

    assert socket.sent == [{
        "type": "error",
        "message": "Use a language code such as en, hi, ta, or auto.",
    }]
