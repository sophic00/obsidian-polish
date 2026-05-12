import { App, Editor, Notice, Plugin, PluginSettingTab, Setting } from "obsidian";

interface PolishSettings {
  apiKey: string;
  model: string;
  prompt: string;
}

const DEFAULT_SETTINGS: PolishSettings = {
  apiKey: "",
  model: "gemini-1.5-flash",
  prompt:
    "Format and polish the selected note text. Preserve the original meaning, language, markdown structure, links, code blocks, and frontmatter. Fix grammar, punctuation, spacing, and readability only where helpful. Return only the formatted content with no preface, explanation, markdown fence, quotation, or extra additions.",
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
};

export default class PolishPlugin extends Plugin {
  settings: PolishSettings;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: "format-selection-with-gemini",
      name: "Format selected text with Gemini",
      editorCallback: async (editor) => {
        await this.formatSelection(editor);
      },
    });

    this.addSettingTab(new PolishSettingTab(this.app, this));
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  private async formatSelection(editor: Editor) {
    const selectedText = editor.getSelection();

    if (!selectedText.trim()) {
      new Notice("Select text before running Polish.");
      return;
    }

    if (!this.settings.apiKey.trim()) {
      new Notice("Add a Gemini API key in Polish settings.");
      return;
    }

    const from = editor.getCursor("from");
    const to = editor.getCursor("to");

    try {
      new Notice("Polishing selection...");
      const formattedText = await this.formatWithGemini(selectedText);
      editor.replaceRange(formattedText, from, to);
      new Notice("Selection polished.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Gemini error";
      new Notice(`Polish failed: ${message}`);
    }
  }

  private async formatWithGemini(text: string): Promise<string> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.settings.model.trim(),
    )}:generateContent?key=${encodeURIComponent(this.settings.apiKey.trim())}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `${this.settings.prompt.trim()}\n\nSelected text:\n${text}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
        },
      }),
    });

    const data = (await response.json()) as GeminiResponse;

    if (!response.ok) {
      throw new Error(data.error?.message ?? `Gemini returned HTTP ${response.status}`);
    }

    const formattedText = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();

    if (!formattedText) {
      throw new Error("Gemini returned no formatted text");
    }

    return this.stripMarkdownFence(formattedText);
  }

  private stripMarkdownFence(text: string): string {
    const fenceMatch = text.match(/^```(?:\w+)?\s*\n([\s\S]*?)\n```$/);
    return fenceMatch?.[1] ?? text;
  }
}

class PolishSettingTab extends PluginSettingTab {
  plugin: PolishPlugin;

  constructor(app: App, plugin: PolishPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Polish settings" });

    new Setting(containerEl)
      .setName("Gemini API key")
      .setDesc("Google AI Studio API key used to call Gemini.")
      .addText((text) =>
        text
          .setPlaceholder("AIza...")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value.trim();
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Gemini model")
      .setDesc("Model name to use for formatting.")
      .addText((text) =>
        text
          .setPlaceholder("gemini-1.5-flash")
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value.trim() || DEFAULT_SETTINGS.model;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Formatting prompt")
      .setDesc("Instruction sent before the selected text. Keep it strict so the response can replace the selection directly.")
      .addTextArea((text) =>
        text
          .setValue(this.plugin.settings.prompt)
          .onChange(async (value) => {
            this.plugin.settings.prompt = value.trim() || DEFAULT_SETTINGS.prompt;
            await this.plugin.saveSettings();
          }),
      );
  }
}
