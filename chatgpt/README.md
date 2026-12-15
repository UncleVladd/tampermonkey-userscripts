# ChatGPT Userscripts

Tampermonkey userscripts for small workflow improvements in ChatGPT.

## Current scripts

### Library Select Current View

[`library-select-all`](library-select-all/) adds two controls to the ChatGPT Library:

- **Select current view** selects file checkboxes currently rendered on the page.
- **Clear selection** deselects those file checkboxes.

The script does not delete files. Deletion remains a manual action through ChatGPT's native controls.

Read the [script README](library-select-all/README.md) for installation and usage instructions.

### GPT Link Cleaner

[`gpt-link-cleaner`](gpt-link-cleaner/) removes `utm_*` parameters from ChatGPT links and from URLs in copied responses or selections. External links open without sending the ChatGPT page URL as the referrer.

Read the [script README](gpt-link-cleaner/README.md) for installation and usage instructions.
