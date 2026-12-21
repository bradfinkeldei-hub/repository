# Polish — prompt library & improver (Chrome extension)

A small gold ✦ pill appears on any text box you click (ChatGPT, Claude, Gemini, Gmail…).

- **Improve**: Claude rewrites your prompt in place. There's an **Undo** button.
- **Prompts**: search your saved prompts and insert one. Use ↑/↓ and Enter to pick.
- **Save**: save what's in the box, or right-click selected text and choose "Save to Polish library".
- **Shortcuts**: `Alt+Shift+I` improves, `Alt+Shift+P` opens the library.

## Install
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this `chrome-extension` folder.
3. Click the Polish icon, then **Settings**, then paste your Claude API key (get one at platform.claude.com).

Your key and prompts stay in your browser's local storage. Prompt text is sent only to the Claude API, and only when you press Improve.
