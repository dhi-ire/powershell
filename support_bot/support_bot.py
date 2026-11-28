"""Simple support bot: answers questions from your FAQ using Claude Code (no API key).

Setup (once):
    1. Install Claude Code: npm install -g @anthropic-ai/claude-code
    2. Log in with your Claude account: run `claude` once and sign in.

Run:
    python support_bot.py                                  (interactive chat)
    python support_bot.py "How do I reset my password?"    (single question)
"""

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
    prompt = f"{RULES}SUPPORT KNOWLEDGE:\n{faq}\n\nCUSTOMER QUESTION: {question}"
    result = subprocess.run(
        ["claude", "-p", prompt],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "claude command failed")
    return result.stdout.strip()


def main() -> None:
    faq = FAQ_PATH.read_text(encoding="utf-8")

    if len(sys.argv) > 1:
        print(ask(faq, " ".join(sys.argv[1:])))
        return

    print("Support bot ready. Type 'exit' to quit.")
    while True:
        question = input("\nYou: ").strip()
        if question.lower() in {"exit", "quit"}:
            break
        if question:
            print("Bot:", ask(faq, question))


if __name__ == "__main__":
    main()
