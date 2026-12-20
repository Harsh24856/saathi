"""Speech in and out. Audio is decoded in memory and never written to disk or stored."""

import io
import os
import unicodedata
import wave
from functools import cache

STT_MODEL = os.getenv("SAATHI_STT_MODEL", "openai/whisper-large-v3-turbo")
WHISPER_LANG = {"hi": "hindi", "pa": "punjabi", "en": "english"}
# Meta MMS voices (CC-BY-NC 4.0: fine for a demo, swap for a licensed voice before any commercial use).
TTS_MODEL = {"hi": "facebook/mms-tts-hin", "pa": "facebook/mms-tts-pan", "en": "facebook/mms-tts-eng"}
# MMS drops characters it has no token for, digits included, so "108" would go silent.
DIGITS = {
    "hi": "शून्य एक दो तीन चार पाँच छह सात आठ नौ".split(),
    "pa": "ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ".split(),
    "en": "zero one two three four five six seven eight nine".split(),
}


@cache
def _stt():
    import torch
    from transformers import pipeline

    device = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
    return pipeline("automatic-speech-recognition", model=STT_MODEL, device=device)


@cache
def _tts(lang: str):
    from transformers import AutoTokenizer, VitsModel

    return VitsModel.from_pretrained(TTS_MODEL[lang]), AutoTokenizer.from_pretrained(TTS_MODEL[lang])


def transcribe(audio: bytes, lang: str) -> str:
    from transformers.pipelines.audio_utils import ffmpeg_read  # any browser format (webm, ogg, mp4)

    pcm = ffmpeg_read(audio, 16000)
    out = _stt()(
        {"raw": pcm, "sampling_rate": 16000},
        generate_kwargs={"language": WHISPER_LANG[lang], "task": "transcribe"},
    )
    text = out["text"].strip()
    return to_gurmukhi(text) if lang == "pa" else text


# Whisper often writes Punjabi in Devanagari. The two Unicode blocks share one layout (Gurmukhi is
# Devanagari + 0x100), so map each letter that exists in Gurmukhi and keep the rest (dandas are shared).
_GURMUKHI = {
    cp: cp + 0x100
    for cp in range(0x0900, 0x0964)
    if unicodedata.name(chr(cp + 0x100), "").startswith("GURMUKHI")
}


def to_gurmukhi(text: str) -> str:
    return text.translate(_GURMUKHI)


def spell_digits(text: str, lang: str) -> str:
    # ponytail: digit by digit ("108" -> "one zero eight", the way the number is said on the phone);
    # full number words need a per-language number speller.
    return "".join(f" {DIGITS[lang][int(c)]} " if c.isdigit() else c for c in text)


def speak(text: str, lang: str) -> bytes:
    """Text to a 16-bit mono WAV."""
    import numpy as np
    import torch

    model, tok = _tts(lang)
    inputs = tok(spell_digits(text, lang), return_tensors="pt")
    with torch.no_grad():
        audio = model(**inputs).waveform[0].numpy()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(model.config.sampling_rate)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()
