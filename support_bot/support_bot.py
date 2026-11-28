"""Simple AI support bot: answers questions using your FAQ file via the Claude API.

Setup:
    pip install -r requirements.txt
    set ANTHROPIC_API_KEY=your_key        (Windows)
    export ANTHROPIC_API_KEY=your_key     (Linux/macOS)

Run:
    python support_bot.py                 (interactive chat)
    python support_bot.py "How do I reset my password?"   (single question)
"""

import sys
from pathlib import Path

import anthropic

MODEL = "claude-haiku-5-5"
FAQ_PATH = Path(__file__).with_name("faq.txt")
MAX_TOKENS = 500

SYSTEM_RULES = (
    "You are a customer support assistant. Answer ONLY using the support "
    "knowledge below. If the answer is not there, say you don't know and "
    "suggest contacting a human agent. Keep answers short and friendly.\n\n"
    "SUPPORT KNOWLEDGE:\n"
)


def load_faq() -> str:
    return FAQ_PATH.read_text(encoding="utf-8")


def ask(client: anthropic.Anthropic, faq: str, question: str) -> str:
    response = client.messages.create(
        model=MODEL,
        max_tokens=MAX_TOKENS,
        # The FAQ is marked for caching, so repeated questions cost less.
        system=[
            {"type": "text", "text": SYSTEM_RULES},
            {"type": "text", "text": faq, "cache_control": {"type": "ephemeral"}},
        ],
        messages=[{"role": "user", "content": question}],
    )
    return "".join(block.text for block in response.content if block.type == "text")


def main() -> None:
    client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY
    faq = load_faq()

    if len(sys.argv) > 1:
        print(ask(client, faq, " ".join(sys.argv[1:])))
        return

    print("Support bot ready. Type 'exit' to quit.")
    while True:
        question = input("\nYou: ").strip()
        if question.lower() in {"exit", "quit"}:
            break
        if not question:
            continue
        print("Bot:", ask(client, faq, question))


if __name__ == "__main__":
    main()
