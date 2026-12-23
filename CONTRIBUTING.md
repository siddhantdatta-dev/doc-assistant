# Contributing

Thanks for helping improve Document Assistant. Bug reports, ideas and pull requests are all welcome.

## Reporting a problem

Open an issue and include:

- what you did and what you expected
- what happened instead, including any message shown in the app
- your operating system, Node.js version (`node -v`) and the Ollama models you use (`ollama list`)
- the last few lines from the terminal running the app

Please don't attach your lecture notes or chats. They may be private or copyrighted.

## Making a change

1. Fork the repository and create a branch.
2. Set up the project as described in the [README](README.md), and use `npm run dev` while you work.
3. Before opening a pull request, make sure these pass:
   ```bash
   npm run lint
   npm run typecheck
   npm run build
   ```
4. In the pull request, say what changed and why, and how you tried it.

## Guidelines

- Keep it local-first: no feature should send a person's notes anywhere except the Ollama server they configured.
- Keep dependencies few. Explain why in the pull request if you add one.
- Never commit anything from `data/`, any `.env*` file, or real lecture notes.
