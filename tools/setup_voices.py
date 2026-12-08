"""Install optional offline Russian neural voices in this checkout."""
from pathlib import Path
import os
import subprocess
import venv

root = Path(__file__).resolve().parents[1] / ".quizbit-tts"
python = root / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
if not python.is_file():
    venv.create(root, with_pip=True)
subprocess.run([str(python), "-m", "pip", "install", "piper-tts==1.4.2"], check=True)
models = root / "models"
models.mkdir(exist_ok=True)
subprocess.run([str(python), "-m", "piper.download_voices", "--data-dir", str(models),
                "ru_RU-irina-medium", "ru_RU-denis-medium"], check=True)
print("Quizbit: voices installed.", flush=True)
