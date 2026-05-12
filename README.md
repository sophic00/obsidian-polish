# Polish

Polish is an Obsidian plugin that sends the current editor selection to a configured Gemini model and replaces the selection with the formatted response.

## Usage

1. Enable the plugin in Obsidian.
2. Open `Settings -> Community plugins -> Polish`.
3. Add your Google AI Studio Gemini API key.
4. Optionally change the model or formatting prompt.
5. Assign a hotkey to `Polish: Format selected text with Gemini`.
6. Select text in the editor, including via Obsidian Vim visual mode, then run the hotkey.

The default prompt asks Gemini to preserve meaning, language, Markdown structure, links, code blocks, and frontmatter while returning only replacement-ready formatted content.

## Build

```bash
npm install
npm run build
```

Copy `manifest.json`, `main.js`, and `versions.json` into an Obsidian plugin folder, or develop directly inside `.obsidian/plugins/obsidian-polish`.
