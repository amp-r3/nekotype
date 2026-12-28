"""Runs audio.cpp over a list of readings. One process reads the whole list, so the model is loaded once.

AUDIO_CPP    the folder that holds audiocpp_cli (0.7.4 was used)
KANA_MODELS  the folder of the models (README.md, "Models")

On WSL the engine is a Windows program that sees the video card, so its paths go through wslpath.
"""

import json
import os
import subprocess
import time
from pathlib import Path

QWEN = "qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf"
IRODORI = "irodori-tts-v4-small-f16.gguf"


def native(path):
    """The path as the engine reads it."""
    if program().suffix == ".exe" and os.name != "nt":
        return subprocess.check_output(["wslpath", "-w", str(path)], text=True).strip()
    return str(path)


def program():
    folder = Path(os.environ["AUDIO_CPP"])
    return next(p for p in (folder / "audiocpp_cli.exe", folder / "audiocpp_cli") if p.exists())


def run(root, name, requests, model=QWEN, task="tts", timeout=420):
    """requests: [{"id", "text", "seed", "language"?, "voice_ref"?, ...}]; returns {id: path of the WAV file}.

    An answer that does not fit the video memory ends the process, so some ids may be missing.
    """
    case = Path(root) / "runs" / name
    out = case / "out"
    out.mkdir(parents=True, exist_ok=True)
    rows = [{"language": "ja", **r} for r in requests]
    for row in rows:
        (out / f"{row['id']}.wav").unlink(missing_ok=True)
        if row.get("voice_ref"):
            row["voice_ref"] = native(row["voice_ref"])
    sequence = case / "requests.json"
    sequence.write_text(json.dumps({"requests": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    command = [
        str(program()),
        *("--task", task, "--family", "irodori_tts" if model == IRODORI else "qwen3_tts"),
        *("--model", native(Path(os.environ["KANA_MODELS"]) / model)),
        *("--backend", "vulkan", "--mode", "offline", "--device", "0", "--threads", "6"),
        *("--request-sequence", native(sequence), "--out-dir", native(out), "--metrics"),
    ]
    if model == IRODORI:
        command += ["--model-spec-override", native(caption_spec(root))]
    started = time.time()
    done = subprocess.run(command, cwd=program().parent, capture_output=True, timeout=timeout)
    log = (done.stdout + b"\n" + done.stderr).decode("utf-8", "replace").replace("\r", "")
    (case / "log.txt").write_text(log, encoding="utf-8")
    found = {r["id"]: out / f"{r['id']}.wav" for r in rows if (out / f"{r['id']}.wav").exists()}
    print(
        f"{name}: exit {done.returncode}, {len(found)} of {len(rows)} readings, {time.time() - started:.0f} s",
        flush=True,
    )
    if done.returncode or not found:
        print("   " + " | ".join(log.strip().splitlines()[-2:])[:300])
    return found


def caption_spec(root):
    """The specification of Irodori-TTS in 0.7.4 names the caption "instruction", which its own code rejects."""
    folder = Path(root) / "spec"
    folder.mkdir(exist_ok=True)
    shipped = (program().parent / "model_specs/irodori_tts.json").read_text(encoding="utf-8")
    (folder / "irodori_tts.json").write_text(
        shipped.replace('"name": "instruction"', '"name": "caption"'), encoding="utf-8"
    )
    return folder
