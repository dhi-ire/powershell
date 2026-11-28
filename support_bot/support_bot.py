"""Support bot: answers from your FAQ using Claude Code (no API key). Supports voice.

Setup (once):
    1. Install Claude Code: npm install -g @anthropic-ai/claude-code
    2. Run `claude` once and sign in with your Claude account.
    3. pip install -r requirements.txt   (voice only; needs a microphone)

Run:
    python support_bot.py                 typed chat
    python support_bot.py --voice         speak your question, bot answers out loud
    python support_bot.py "question"      single question
"""

import shutil
import subprocess
import sys
from pathlib import Path

FAQ_PATH = Path(__file__).with_name("faq.txt")

RULES = (
    "You are a customer support assistant. Answer ONLY using the support "
    "knowledge below. If the answer is not there, say you don't know and "
    "suggest contacting a human agent. Keep answers short and friendly. "
    "Do not use any tools.\n\n"
)


def ask(faq: str, question: str) -> str:
    claude = shutil.which("claude")  # finds claude.cmd on Windows too
    if claude is None:
        raise RuntimeError("Claude Code not found. Install it with: npm install -g @anthropic-ai/claude-code")
    prompt = f"{RULES}SUPPORT KNOWLEDGE:\n{faq}\n\nCUSTOMER QUESTION: {question}"
    result = subprocess.run(
        [claude, "-p", prompt],
        capture_output=True, text=True, encoding="utf-8", timeout=120,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "claude command failed")
    return result.stdout.strip()


def listen() -> str:
    """Record one spoken question from the microphone and return the text."""
    import speech_recognition as sr

    recognizer = sr.Recognizer()
    with sr.Microphone() as source:
        print("Listening... (speak your question)")
        recognizer.adjust_for_ambient_noise(source, duration=0.5)
        audio = recognizer.listen(source, timeout=10, phrase_time_limit=20)
    try:
        return recognizer.recognize_google(audio)
    except sr.UnknownValueError:
        return ""


def speak(text: str) -> None:
    """Read the answer out loud."""
    import pyttsx3

    engine = pyttsx3.init()
    engine.say(text)
    engine.runAndWait()


def main() -> None:
    faq = FAQ_PATH.read_text(encoding="utf-8")
    voice = "--voice" in sys.argv
    args = [a for a in sys.argv[1:] if a != "--voice"]

    if args:
        print(ask(faq, " ".join(args)))
        return

    mode = "voice" if voice else "typed"
    print(f"Support bot ready ({mode} mode). Say or type 'exit' to quit.")
    while True:
        if voice:
            try:
                question = listen()
            except Exception as exc:  # no microphone, or timeout
                print(f"Voice input failed: {exc}. Type your question instead.")
                question = input("\nYou: ").strip()
            else:
                if question:
                    print(f"You: {question}")
                else:
                    print("I didn't catch that. Please try again.")
                    continue
        else:
            question = input("\nYou: ").strip()

        if question.lower() in {"exit", "quit"}:
            break
        if not question:
            continue

        answer = ask(faq, question)
        print("Bot:", answer)
        if voice:
            speak(answer)


if __name__ == "__main__":
    main()
