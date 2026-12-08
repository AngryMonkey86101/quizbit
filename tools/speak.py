"""Write a PCM WAV to stdout using the installed Piper model."""
import io
import sys
import wave
from piper import PiperVoice

voice = PiperVoice.load(sys.argv[1])
audio = io.BytesIO()
with wave.open(audio, "wb") as wav:
    voice.synthesize_wav(sys.stdin.buffer.read().decode("utf-8"), wav)
sys.stdout.buffer.write(audio.getvalue())
