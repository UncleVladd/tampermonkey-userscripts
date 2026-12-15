# GPT Link Cleaner

A Tampermonkey userscript for `chatgpt.com` and `chat.openai.com`.

## Installation

1. Install the [Tampermonkey browser extension](https://www.tampermonkey.net/).
2. Open [gpt-link-cleaner.user.js](gpt-link-cleaner.user.js) and paste its contents into a new Tampermonkey script.
3. Save the script and refresh ChatGPT.

To update an existing installation, replace its contents in the Tampermonkey editor, save, and reload any open ChatGPT tabs.

## Usage

- Open a link as usual or use your browser’s **Copy link address** command. The script removes all `utm_*` query parameters, including `utm_source=chatgpt.com`, from destinations, visible URL labels, and ChatGPT’s hover previews. It keeps other parameters and URL fragments.
- Use ChatGPT’s response **Copy** button or copy selected text. URLs in the copied content are cleaned automatically. The hover preview’s **Copy URL** button also copies the clean destination and may skip ChatGPT’s copy confirmation.
- External links use `rel="noreferrer"` so the browser omits the ChatGPT page URL from the request’s `Referer` header.

## Limitations

- Clipboard cleanup applies to HTTP and HTTPS URLs in plain text and HTML. Clipboard writes from ChatGPT’s buttons require Tampermonkey to run the script in the page context. [Tampermonkey sandbox documentation](https://www.tampermonkey.net/documentation.php?locale=en&q=sandbox)
- Cleanup applies to the URL on the page or in the copied content. A destination can add its own parameters after navigation.
