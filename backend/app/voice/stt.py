import io
import logging
import threading
import time
from functools import lru_cache

from ..config import WHISPER_COMPUTE_TYPE, WHISPER_DEVICE, WHISPER_MODEL

logger = logging.getLogger("elliot.voice.stt")
_model_lock = threading.Lock()


@lru_cache(maxsize=1)
def _load_model():
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError(
            "Local transcription is not installed. Install backend/requirements.txt "
            "and restart the backend."
        ) from exc

    logger.info(
        "Loading local Whisper model model=%s device=%s compute_type=%s",
        WHISPER_MODEL,
        WHISPER_DEVICE,
        WHISPER_COMPUTE_TYPE,
    )
    return WhisperModel(
        WHISPER_MODEL,
        device=WHISPER_DEVICE,
        compute_type=WHISPER_COMPUTE_TYPE,
    )


def _decode_audio(audio_data: bytes):
    try:
        import av
        import numpy as np
    except ImportError as exc:
        raise RuntimeError(
            "The audio decoder is not installed. Install backend/requirements.txt "
            "and restart the backend."
        ) from exc

    try:
        with av.open(io.BytesIO(audio_data)) as container:
            audio_streams = [stream for stream in container.streams if stream.type == "audio"]
            if not audio_streams:
                raise ValueError("The recording contains no audio stream.")
            resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
            samples = []
            for frame in container.decode(audio=audio_streams[0].index):
                samples.extend(
                    converted.to_ndarray().reshape(-1)
                    for converted in resampler.resample(frame)
                )
            for converted in resampler.resample(None):
                samples.append(converted.to_ndarray().reshape(-1))
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("The microphone recording could not be decoded.") from exc

    if not samples:
        raise ValueError("The recording is empty or too short to transcribe.")
    audio = np.concatenate(samples).astype(np.float32, copy=False)
    if audio.size == 0:
        raise ValueError("The recording is empty or too short to transcribe.")
    return audio, audio.size / 16000


def transcribe_audio(audio_data: bytes, language: str | None = None) -> dict:
    if not audio_data:
        raise ValueError("The recording is empty.")

    started_at = time.perf_counter()
    audio, duration_seconds = _decode_audio(audio_data)
    with _model_lock:
        model = _load_model()
        segments, info = model.transcribe(
            audio,
            language=language,
            beam_size=5,
            vad_filter=True,
            condition_on_previous_text=False,
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()

    processing_ms = round((time.perf_counter() - started_at) * 1000)
    logger.info(
        "Local transcription complete language=%s audio_seconds=%.2f processing_ms=%s",
        getattr(info, "language", language or "auto"),
        duration_seconds,
        processing_ms,
    )
    return {
        "text": text,
        "language": getattr(info, "language", language or "auto"),
        "duration_seconds": round(duration_seconds, 2),
        "processing_ms": processing_ms,
    }
