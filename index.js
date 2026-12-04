const MODULE_NAME = 'leaked_tag_scrubber';

// Tags whose entire contents should be hidden
const BLOCK_TAGS = [
  'thinking',
  'thought',
  'antthinking',
  'reasoning',
  'scratchpad',
  'internal',
  'internal_thought',
  'reflection',
  'cot',
  'monologue',
];

// Tags where only the stray tag itself should be stripped (prose inside stays)
const WRAPPER_TAGS = [
  'response',
  'output',
  'reply',
  'story',
  'narrative',
  'message',
  'answer',
  'final',
  'content',
];

const ALL_TAGS = [...BLOCK_TAGS, ...WRAPPER_TAGS];

const PAIRED_BLOCK_RE = new RegExp(
  `<(${BLOCK_TAGS.join('|')})(?:\\s[^>]*)?>[\\s\\S]*?<\\/\\1>\\s*`,
  'gi'
);
const OPEN_BLOCK_RE = new RegExp(`<(${BLOCK_TAGS.join('\vert{}')})(?:\\s[^>]*)?>`, 'i'); const STRAY_TAG_RE = new RegExp(`<\\/?(${ALL_TAGS.join('|')})(?:\\s[^>]*)?>`, 'gi');

const SKIP_SELECTOR = 'code, pre, textarea, input, script, style, [contenteditable="true"]';

const originalTextMap = new WeakMap();
const lastScrubbedMap = new WeakMap();
const trackedNodes = new Set();
const hiddenElements = new Set();

let isScrubbing = false;
let rafId = null;

function getSettings() {
  const { extensionSettings } = SillyTavern.getContext();
  if (!extensionSettings[MODULE_NAME]) {
    extensionSettings[MODULE_NAME] = { enabled: true };
  }
  return extensionSettings[MODULE_NAME];
}

function isEnabled() {
  return Boolean(getSettings().enabled);
}

function shouldSkip(node) {
  const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  return !el || Boolean(el.closest(SKIP_SELECTOR));
}

function scrubTextNode(node, customTransform) {
  if (!node || !node.isConnected || shouldSkip(node)) return;

  const current = node.nodeValue || '';
  if (!current) return;

  if (current !== lastScrubbedMap.get(node)) {
    originalTextMap.set(node, current);
  }

  const raw = originalTextMap.get(node) ?? current;
  let cleaned = customTransform ? customTransform(raw) : raw;

  cleaned = cleaned.replace(PAIRED_BLOCK_RE, '');
  cleaned = cleaned.replace(STRAY_TAG_RE, '');

  if (cleaned !== current) {
    node.nodeValue = cleaned;
    lastScrubbedMap.set(node, cleaned);
    trackedNodes.add(node);
  }
}

function scrubMultiParagraphBlocks(chatRoot) {
  for (const el of hiddenElements) {
    if (!el.isConnected) {
      hiddenElements.delete(el);
    } else {
      el.classList.remove('lts-hidden-block');
    }
  }
  hiddenElements.clear();

  const messageBodies = chatRoot.querySelectorAll('.mes_text');
  for (const body of messageBodies) {
    let activeTag = null;
    const children = Array.from(body.children);

    for (const child of children) {
      if (shouldSkip(child)) continue;
      const text = child.textContent || '';

      if (!activeTag) {
        const openMatch = text.match(OPEN_BLOCK_RE);
        if (!openMatch) continue;

        const tagName = openMatch[1];
        const closeRe = new RegExp(`<\\/${tagName}>`, 'i'); if (closeRe.test(text)) continue;  activeTag = tagName; const beforeTag = text.slice(0, openMatch.index).trim(); if (!beforeTag) { child.classList.add('lts-hidden-block'); hiddenElements.add(child); } } else { const closeRe = new RegExp(`<\\/${activeTag}>`, 'i');
        const closeMatch = text.match(closeRe);

        if (!closeMatch) {
          child.classList.add('lts-hidden-block');
          hiddenElements.add(child);
        } else {
          const afterTag = text.slice(closeMatch.index + closeMatch[0].length).trim();
          if (!afterTag) {
            child.classList.add('lts-hidden-block');
            hiddenElements.add(child);
          } else {
            const walker = document.createTreeWalker(child, NodeFilter.SHOW_TEXT);
            let foundClose = false;
            let n;
            while ((n = walker.nextNode())) {
              if (foundClose) break;
              const val = originalTextMap.get(n) ?? n.nodeValue ?? '';
              const m = val.match(closeRe);
              if (m) {
                foundClose = true;
                scrubTextNode(n, (raw) => raw.slice(m.index + m[0].length).replace(/^\s+/, ''));
              } else {
                scrubTextNode(n, () => '');
              }
            }
          }
          activeTag = null;
        }
      }
    }
  }
}

function scrubAllTextNodes(chatRoot) {
  const messageBodies = chatRoot.querySelectorAll('.mes_text');
  for (const body of messageBodies) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue;
      if (!val || (!val.includes('<') && !trackedNodes.has(node))) continue;
      scrubTextNode(node);
    }
  }

  for (const n of trackedNodes) {
    if (!n.isConnected) trackedNodes.delete(n);
  }
}

function restoreAll() {
  isScrubbing = true;
  try {
    for (const el of hiddenElements) {
      el.classList.remove('lts-hidden-block');
    }
    hiddenElements.clear();

    for (const node of trackedNodes) {
      if (node.isConnected && originalTextMap.has(node)) {
        node.nodeValue = originalTextMap.get(node);
        lastScrubbedMap.delete(node);
      }
    }
    trackedNodes.clear();
  } finally {
    isScrubbing = false;
  }
}

function runScrub() {
  if (!isEnabled() || isScrubbing) return;
  const chatRoot = document.getElementById('chat');
  if (!chatRoot) return;

  isScrubbing = true;
  try {
    scrubMultiParagraphBlocks(chatRoot);
    scrubAllTextNodes(chatRoot);
  } finally {
    isScrubbing = false;
  }
}

function scheduleScrub() {
  if (!isEnabled() || isScrubbing || rafId !== null) return;
  rafId = requestAnimationFrame(() => {
    rafId = null;
    runScrub();
  });
}

function syncUI() {
  const enabled = isEnabled();
  document.body.classList.toggle('lts-enabled', enabled);
  $('#lts_enabled_checkbox').prop('checked', enabled);
  $('#lts_wand_status').text(enabled ? 'ON' : 'OFF');
}

function setEnabled(nextState) {
  const { saveSettingsDebounced } = SillyTavern.getContext();
  getSettings().enabled = Boolean(nextState);
  saveSettingsDebounced();
  syncUI();
  if (isEnabled()) {
    runScrub();
  } else {
    restoreAll();
  }
}

function mountUI() {
  // 1. Extensions settings drawer
  if (!$('#lts_settings').length) {
    $('#extensions_settings').append(`
      <div id="lts_settings" class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
          <b>Leaked Tag Scrubber</b>
          <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
          <label class="checkbox_label" for="lts_enabled_checkbox">
            <input id="lts_enabled_checkbox" type="checkbox" />
            <span>Hide leaked thinking &amp; stray XML wrapper tags</span>
          </label>
        </div>
      </div>
    `);

    $('#lts_enabled_checkbox').on('change', function () {
      setEnabled($(this).prop('checked'));
    });
  }

  // 2. Quick toggle inside the chat bar's Magic Wand menu
  if (!$('#lts_wand_toggle').length && $('#extensionsMenu').length) {
    $('#extensionsMenu').append(`
      <div id="lts_wand_toggle" class="list-group-item flex-container flexGap5 interactable" tabindex="0">
        <i class="fa-solid fa-broom"></i>
        <span>Tag Scrubber: <strong id="lts_wand_status">ON</strong></span>
      </div>
    `);

    $('#lts_wand_toggle').on('click', () => {
      setEnabled(!isEnabled());
    });
  }

  syncUI();
}

jQuery(async () => {
  mountUI();

  const { eventSource, eventTypes } = SillyTavern.getContext();

  // Observe live streaming updates inside #chat
  const chatRoot = document.getElementById('chat');
  if (chatRoot) {
    const observer = new MutationObserver(() => {
      if (!isScrubbing) scheduleScrub();
    });
    observer.observe(chatRoot, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  // Re-run on chat load, renders, edits, and swipes
  const refreshEvents = [
    eventTypes.CHAT_CHANGED,
    eventTypes.CHARACTER_MESSAGE_RENDERED,
    eventTypes.USER_MESSAGE_RENDERED,
    eventTypes.MESSAGE_EDITED,
    eventTypes.MESSAGE_SWIPED,
    eventTypes.MESSAGE_UPDATED,
  ].filter(Boolean);

  for (const evt of refreshEvents) {
    eventSource.on(evt, () => scheduleScrub());
  }

  if (isEnabled()) runScrub();
});
