# Python AI support bot

Answers support questions using your own FAQ (`faq.txt`) and the Claude API (`claude-haiku-5-5`).

1. `pip install -r requirements.txt`
2. Set `ANTHROPIC_API_KEY` (get it from the Anthropic Console; API billing is separate from the $20 chat plan).
3. Edit `faq.txt` with your real answers.
4. Run `python support_bot.py`, or `python support_bot.py "your question"`.
