# Python support bot (no API key)

Answers support questions from your own FAQ (`faq.txt`) using Claude Code, which runs on your Claude account (Pro plan), not an API key.

1. Install Claude Code: `npm install -g @anthropic-ai/claude-code`
2. Run `claude` once and sign in with your Claude account.
3. Edit `faq.txt` with your real answers.
4. Run `python support_bot.py`, or `python support_bot.py "your question"`.

Notes:
- Usage counts against your Pro plan limits, so this suits moderate volume.
- Check Anthropic's terms before offering this to customers, since the plan is meant for personal use.
