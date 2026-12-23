# Document Assistant

**Chat with your own lecture notes.** Add PDFs, Word files or text notes to a course, then ask questions about the whole course in a chat, like a study partner who has read everything you have.

It runs entirely on your computer with a local AI model through [Ollama](https://ollama.com). There is no account, no API key and no cost, and your notes never leave your machine.

![Document Assistant with a course called Physics 101 and three lectures added](docs/screenshot.png)

## What it does

- **Courses and lectures.** Make a course for each subject and add your files. Each file becomes a lecture. Questions are answered from *all* the lectures in the course, so there is no need to pick a file.
- **A study partner, not a search box.** It responds to what you just said. If you raise a counter-case or a "what if", it works through it and tells you where your reasoning holds or breaks.
- **Short answers.** About 50 to 100 words by default. Ask for detail, steps or a summary when you want more.
- **Connects ideas across lectures** and says which lecture each point comes from.
- **Honest sources.** Answers cite the passages they came from, and you can open them under each answer. Anything from the model's general knowledge rather than your notes is labelled "Beyond your notes".
- **Follow-up questions**, a Stop button, and a **Think deeper** button for harder doubts.
- **Your chats are saved** for each course and come back after a reload.
- Works with **PDF, DOCX, TXT and MD** files. Light and dark themes, and it works on phone-sized screens.

## What you need

| | |
|---|---|
| **Node.js 20.9 or newer** | Get the LTS version from [nodejs.org](https://nodejs.org) |
| **Ollama** | Free, from [ollama.com/download](https://ollama.com/download) |
| **8 GB of memory or more** | 16 GB is more comfortable |
| **About 4 GB of free disk space** | For the two AI models |

It works on macOS, Windows and Linux. A Mac with Apple Silicon, or a computer with a decent graphics card, will be noticeably faster. Answers take roughly 15 to 30 seconds on a laptop.

## Quick start

### 1. Install Ollama and download the models

Install Ollama and open it. Then, in a terminal (Terminal on macOS and Linux, PowerShell on Windows), download the two models. This is a one-off download of a few gigabytes:

```bash
ollama pull qwen3.5:4b
ollama pull nomic-embed-text
```

`qwen3.5:4b` writes the answers and `nomic-embed-text` helps find the right passages in your notes.

### 2. Get the code

With git:

```bash
git clone https://github.com/siddhantdatta-dev/document-assistant.git
cd document-assistant
```

Or without git: on the repository page click **Code**, then **Download ZIP**, unzip it, and open a terminal inside the unzipped folder.

### 3. Install and start

```bash
npm ci
npm run serve
```

The first run takes a minute or so because it builds the app. When it says it is ready, open **<http://localhost:3000>** in your browser.

The app only listens on your own computer. To stop it, press `Ctrl + C` in the terminal. To start it again later, run `npm run serve` again.

> `npm run serve` is the fast version, and the one to use for studying. `npm run dev` is for changing the code and is noticeably slower.

## Using the app

1. **Create a course.** Type a name such as "Physics 101" and click **Create**. Courses are listed in the sidebar.
2. **Add your notes.** Click **Add lecture files** (or drop files onto the box) and choose your PDFs, Word files or text files. You can add up to 10 at a time, each up to 10 MB. Each file takes a little while to be read and indexed. The **Materials** button shows what is in the course.
3. **Ask.** Type a question and press Enter. Press Shift and Enter for a new line.
4. **Keep talking.** Ask follow-ups, push back, or raise a "what if". Open **Passages used** under an answer to see exactly which parts of your notes it relied on.
5. **Use the buttons.** **Stop** ends an answer early. **Think deeper** redoes the last answer after a longer, visible period of reasoning (about a minute or two). **Continue** appears if an answer was cut short.

Your chat for each course is saved. The bin icon clears it, and **Delete course** in the Materials panel removes the course, its lectures and its chat.

### Try it with the sample notes

The `sample-notes/` folder has three short physics lectures. Create a course called "Physics 101", add the three files, and try:

- "What is the difference between speed and velocity?"
- "A 2 kg box slides on a rough floor and stops. Where did its kinetic energy go?"
- Then push back: "But energy is always conserved, so why did it stop?"
- "How do lecture 2 and lecture 3 connect?"

## Settings

You don't need to change anything. To customise, create a file called `.env.local` in the project folder (it is ignored by git) and restart the app:

```
OLLAMA_MODEL=llama3.2               # the model that writes answers
OLLAMA_EMBED_MODEL=nomic-embed-text # the model that finds passages
OLLAMA_URL=http://127.0.0.1:11434   # where Ollama is running
OLLAMA_IDLE_SECONDS=90              # give up if the model is silent this long
DATA_DIR=/path/to/library           # where your notes and chats are saved
```

Short on memory? Try `OLLAMA_MODEL=llama3.2` (run `ollama pull llama3.2` first). If you change `OLLAMA_EMBED_MODEL`, delete and re-add your lectures so they are indexed with the new model. To change the port, run `npx next start -H 127.0.0.1 -p 3001` after `npm run build`.

## Troubleshooting

| What you see | What to do |
|---|---|
| "Couldn't reach Ollama" | Open the Ollama app, or run `ollama serve` in a terminal. |
| "The model … isn't installed. Run: ollama pull …" | Run the command it shows. |
| "The model stopped responding" | Your computer is struggling. Close other apps, plug in a laptop, or use a smaller model (see Settings). |
| "No text found. Scanned pages aren't supported." | The file is a picture of text. Run it through an OCR tool first. |
| "Couldn't read this file" | The file may be damaged or password-protected. |
| "was indexed with a different search model" | Delete that lecture and add it again, or set `OLLAMA_EMBED_MODEL` back. |
| The page is slow or jerky | Use `npm run serve` rather than `npm run dev`. |
| "Port 3000 is already in use" | Stop the other app, or use a different port as shown under Settings. |
| `npm ci` or `npm run serve` fails | Check `node -v` shows 20.9 or newer. |

If you are still stuck, [open an issue](../../issues) and include the last few lines from the terminal.

## Your data and privacy

Everything you add is saved in a `data/` folder inside the project:

- `data/lectures/`: the text of each lecture and its search index (original files are not copied)
- `data/chats/`: your questions and the answers
- `data/courses.json`: your course names

`data/` is ignored by git, so it won't be uploaded if you share or fork this project. To back up your library, copy that folder. To erase everything, delete it.

With the default settings, nothing leaves your computer: your question and the relevant passages go only to the Ollama running on your machine. If you point `OLLAMA_URL` at another computer, they go there instead.

There are no accounts or passwords, so **don't expose this app to the internet.** Anyone who could reach it could read and delete your library.

## How it works

1. **Adding a lecture.** Your browser reads the file and splits the text into overlapping passages of up to 1,200 characters. The embedding model turns each passage into a list of numbers that captures its meaning, and the server saves both in `data/`.
2. **Finding passages.** For each question the app picks up to 10 passages from the course by combining meaning-based search with keyword ranking (BM25). For a vague follow-up like "why?", the model first rewrites it into a proper search.
3. **Answering.** The passages, labelled by lecture, plus the last few messages go to the answer model with instructions to act as a tutor: be brief, cite the notes, and mark general knowledge as "Beyond your notes". The answer streams back to the page.

This is a technique called retrieval-augmented generation (RAG). The model is **not** trained on your notes. It reads the relevant parts each time, so adding or deleting a lecture takes effect immediately.

## Limitations

- A small local model can make mistakes or ignore the length rule. Check the cited passages.
- Only the 10 best passages are used per question, so very broad requests like "summarize the whole course" see a sample, not everything.
- The model remembers the last three exchanges, even though the whole chat is saved.
- Scanned PDFs are not supported, and images, diagrams and equations in PDFs are not read.
- If you reload while an answer is being written, that one answer is lost.
- Don't open the same course in two browser tabs at once.
- A very large library (thousands of lectures) would need a real database instead of files.

## For developers

```bash
npm run dev         # development server (slower)
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm run build       # production build
```

Built with Next.js, React, TypeScript, Tailwind CSS and `pdfjs-dist` / `mammoth` for reading files. There is no database.

```
app/
  api/library/       list, save and delete lectures
  api/courses/       create, list and delete courses
  api/chats/         load, save and clear chats
  api/embed/         turn text into search vectors
  api/answer/        find passages and stream the model's answer
components/          the page: sidebar, chat, materials panel
lib/                 file reading, search, browser-side API calls
lib/server/          saving to disk and talking to Ollama (server only)
sample-notes/        three short lectures to try the app
```

See [CONTRIBUTING.md](CONTRIBUTING.md) if you would like to help.

## License

[MIT](LICENSE). The sample notes were written for this project and share the same license.
# doc-assistant
