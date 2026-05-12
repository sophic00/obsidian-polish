# Polish

Polish is an Obsidian plugin that sends the current editor selection to a configured Gemini model and replaces the selection with the formatted response.

## Usage

1. Enable the plugin in Obsidian.
2. Open `Settings -> Community plugins -> Polish`.
3. Add your Google AI Studio Gemini API key.
4. Optionally change the model or formatting prompt.
5. Assign a hotkey to `Polish: Format selected text with Gemini` for the saved default prompt.
6. Optionally assign another hotkey to `Polish: Format selected text with custom Gemini prompt` for one-off instructions.
7. Select text in the editor, including via Obsidian Vim visual mode, then run either hotkey.

The default and custom prompt flows both ask Gemini to return only replacement-ready formatted content.

## Build

```bash
npm install
npm run build
```

Copy `manifest.json`, `main.js`, and `versions.json` into an Obsidian plugin folder, or develop directly inside `.obsidian/plugins/obsidian-polish`.
