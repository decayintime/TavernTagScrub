# Leaked Tag Scrubber (SillyTavern)

A lightweight SillyTavern third-party extension that automatically hides leaked thinking/reasoning blocks and strips stray XML wrapper tags from rendered chat messages—without altering your actual chat history.

## Features

- **Full block scrubbing:** Hides leaked reasoning tags *and* their contents, even when Markdown splits them across multiple paragraphs.
- **Wrapper tag cleanup:** Removes stray opening/closing wrapper tags (like `<response>` or `<story>`) while keeping the story prose intact.
- **Non-destructive:** Only modifies the rendered `#chat .mes_text` view. Your underlying chat messages stay untouched, and toggling the scrubber off restores the original text immediately.
- **Streaming & editor safe:** Runs smoothly during live streaming and ignores `<code>`, `<pre>`, `<textarea>`, `<input>`, and ST's edit boxes.
- **Quick toggle:** Switch it on or off from **Extensions → Leaked Tag Scrubber** or right from the chat bar's **Magic Wand** menu.

## Default Scrubbed Tags

| Type | Behavior | Default Tags |
| :--- | :--- | :--- |
| **Block tags** | Hides tags and all content inside | `thinking`, `thought`, `antthinking`, `reasoning`, `scratchpad`, `internal`, `internal_thought`, `reflection`, `cot`, `monologue` |
| **Wrapper tags** | Strips tags only; keeps prose | `response`, `output`, `reply`, `story`, `narrative`, `message`, `answer`, `final`, `content` |

## Installation

### Option 1: Install via SillyTavern (Recommended)
1. Open SillyTavern and go to **Extensions → Install extension**.
2. Paste this repository's GitHub URL and click **Install**.
3. Reload the page if prompted.

### Option 2: Manual / Local Install
1. Place the `leaked-tag-scrubber` folder inside your SillyTavern third-party extensions directory:
   ```text
   public/scripts/extensions/third-party/
   └── leaked-tag-scrubber/
       ├── README.md
       ├── manifest.json
       ├── index.js
       └── style.css
   ```
2. Reload SillyTavern.

## Customization

To add model-specific tags, edit `BLOCK_TAGS` or `WRAPPER_TAGS` at the top of `index.js` (lowercase, without angle brackets). If you add a new block tag, also add a matching selector in `style.css` so unescaped HTML tags are hidden immediately during streaming.

## Author

Created by **decayintime**.
