// Small full-color UI icons in the same outlined style as the illustrations.
import { INK } from "./art.js";
const S = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const doc = (b) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${b}</svg>`;
export const ICONS = {
  castle: (c) => doc(`<path d="M5 28V12h4V9h3v3h2V6l2-2 2 2v6h2V9h3v3h4v16Z" fill="${c}" ${S}/><path d="M13 28v-7a3 3 0 0 1 6 0v7" fill="#ffe27a" ${S}/>`),
  spaces: (c) => doc(`<path d="M4 15 16 5l12 10v13H4Z" fill="${c}" ${S}/><path d="M13 28v-8a3 3 0 0 1 6 0v8" fill="#ffe27a" ${S}/><path d="M16 5V1l5 2-5 2" fill="#ff8ac4" ${S}/>`),
  agents: (c) => doc(`<path d="M16 3v4" ${S}/><circle cx="16" cy="3" r="1.6" fill="#ffd35c" ${S}/><rect x="5" y="7" width="22" height="18" rx="8" fill="#f4f7ff" ${S}/><rect x="9" y="11" width="14" height="9" rx="4" fill="#27324f" ${S}/><circle cx="13" cy="15" r="1.7" fill="#6ee0ff"/><circle cx="19" cy="15" r="1.7" fill="#6ee0ff"/><rect x="2" y="13" width="3.5" height="7" rx="1.7" fill="${c}" ${S}/><rect x="26.5" y="13" width="3.5" height="7" rx="1.7" fill="${c}" ${S}/>`),
  activity: (c) => doc(`<circle cx="16" cy="16" r="12" fill="#fffaf0" ${S}/><path d="M16 8v8l5 3" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="16" r="1.6" fill="${INK}"/>`),
  settings: (c) => doc(`<path d="M16 3l3 2 3.6-.4 1.4 3.4 3.2 1.8-.6 3.6L28 16l-1.4 2.6.6 3.6-3.2 1.8-1.4 3.4L19 27l-3 2-3-2-3.6.4-1.4-3.4-3.2-1.8.6-3.6L4 16l1.4-2.6-.6-3.6 3.2-1.8 1.4-3.4L13 5Z" fill="${c}" ${S}/><circle cx="16" cy="16" r="5" fill="#fffaf0" ${S}/>`),
  bars: (c) => doc(`<rect x="4" y="16" width="6" height="12" rx="2" fill="#ffb347" ${S}/><rect x="13" y="9" width="6" height="19" rx="2" fill="${c}" ${S}/><rect x="22" y="3" width="6" height="25" rx="2" fill="#7ccf4f" ${S}/>`),
  db: (c) => doc(`<path d="M5 8v16c0 2.5 5 4 11 4s11-1.5 11-4V8" fill="${c}" ${S}/><ellipse cx="16" cy="8" rx="11" ry="4" fill="#dcefff" ${S}/><path d="M5 16c0 2.5 5 4 11 4s11-1.5 11-4" fill="none" ${S}/>`),
  heart: (c) => doc(`<path d="M16 28C3 18 6 6 12 6c2 0 4 1.5 4 3.5C16 7.5 18 6 20 6c6 0 9 12-4 22Z" fill="${c}" ${S}/><path d="M9 11q2-2 4-1" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/>`),
  bell: (c) => doc(`<path d="M7 23c2-2 2-5 2-9a7 7 0 0 1 14 0c0 4 0 7 2 9Z" fill="${c}" ${S}/><path d="M13 26a3 3 0 0 0 6 0" fill="#ffd35c" ${S}/>`),
  chevron: (c) => doc(`<path d="M12 7l9 9-9 9" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  close: (c) => doc(`<path d="M8 8l16 16M24 8L8 24" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`),
  crown: (c) => doc(`<path d="M4 25 3 10l7 6 6-11 6 11 7-6-1 15Z" fill="${c}" ${S}/><circle cx="16" cy="5" r="2" fill="#ff8ac4" ${S}/>`),
};
