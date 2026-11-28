# Support bot (no API key, typed or voice)

Answers questions from `faq.txt` using Claude Code on your Claude account.

## Setup
1. `npm install -g @anthropic-ai/claude-code`
2. Run `claude` once and sign in.
3. For voice only: `pip install -r requirements.txt`
   - PyAudio on Windows: `pip install pipwin` then `pipwin install pyaudio` if the normal install fails.
4. Edit `faq.txt` with your real answers.

## Run
- Typed: `python support_bot.py`
- Voice (speak question, bot answers out loud): `python support_bot.py --voice`
- One question: `python support_bot.py "your question"`

Voice recognition uses Google's free speech service, so it needs internet.
Check Anthropic's terms before giving this bot to customers.
