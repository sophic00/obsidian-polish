import { App, Editor, EditorPosition, Modal, Notice, Plugin, PluginSettingTab, Setting } from "obsidian";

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

type SelectionContext = {
  text: string;
  from: EditorPosition;
  to: EditorPosition;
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

    this.addCommand({
      id: "format-selection-with-custom-gemini-prompt",
      name: "Format selected text with custom Gemini prompt",
      editorCallback: (editor) => {
        this.openCustomPrompt(editor);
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
    const selection = this.getSelectionContext(editor);
    if (!selection) return;

    try {
      new Notice("Polishing selection...");
      const formattedText = await this.formatWithGemini(selection.text, this.settings.prompt);
      editor.replaceRange(formattedText, selection.from, selection.to);
      new Notice("Selection polished.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Gemini error";
      new Notice(`Polish failed: ${message}`);
    }
  }

  private openCustomPrompt(editor: Editor) {
    const selection = this.getSelectionContext(editor);
    if (!selection) return;

    new CustomPromptModal(this.app, async (prompt) => {
      const customPrompt = this.buildCustomPrompt(prompt);

      try {
        new Notice("Polishing selection...");
        const formattedText = await this.formatWithGemini(selection.text, customPrompt);
        editor.replaceRange(formattedText, selection.from, selection.to);
        new Notice("Selection polished.");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown Gemini error";
        new Notice(`Polish failed: ${message}`);
      }
    }).open();
  }

  private getSelectionContext(editor: Editor): SelectionContext | null {
    const text = editor.getSelection();

    if (!text.trim()) {
      new Notice("Select text before running Polish.");
      return null;
    }

    if (!this.settings.apiKey.trim()) {
      new Notice("Add a Gemini API key in Polish settings.");
      return null;
    }

    return {
      text,
      from: editor.getCursor("from"),
      to: editor.getCursor("to"),
    };
  }

  private buildCustomPrompt(prompt: string): string {
    return `${prompt.trim()}\n\nApply the instruction only to the selected text. Preserve the original meaning, language, markdown structure, links, code blocks, and frontmatter unless the instruction explicitly says otherwise. Return only the final replacement content with no preface, explanation, markdown fence, quotation, or extra additions.`;
  }

  private async formatWithGemini(text: string, prompt: string): Promise<string> {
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
                text: `${prompt.trim()}\n\nSelected text:\n${text}`,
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

class CustomPromptModal extends Modal {
  private prompt = "";
  private onSubmit: (prompt: string) => void;

  constructor(app: App, onSubmit: (prompt: string) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("h2", { text: "Custom polish prompt" });

    new Setting(contentEl)
      .setName("Instruction")
      .setDesc("Describe how Gemini should transform the selected text.")
      .addTextArea((text) => {
        text
          .setPlaceholder("Example: Make this more concise while keeping the same tone.")
          .setValue(this.prompt)
          .onChange((value) => {
            this.prompt = value;
          });
        text.inputEl.rows = 6;
        text.inputEl.cols = 40;
      });

    new Setting(contentEl)
      .addButton((button) =>
        button.setButtonText("Cancel").onClick(() => {
          this.close();
        }),
      )
      .addButton((button) =>
        button
          .setButtonText("Polish")
          .setCta()
          .onClick(() => {
            const prompt = this.prompt.trim();

            if (!prompt) {
              new Notice("Enter a prompt before running Polish.");
              return;
            }

            this.close();
            this.onSubmit(prompt);
          }),
      );
  }

  onClose() {
    this.contentEl.empty();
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
