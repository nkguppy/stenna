// One Stenna window at a time: a second click brings the first one forward.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('app.html');
  const open = await chrome.runtime.getContexts({contextTypes: ['TAB']});
  const hit = open.find(c => c.documentUrl?.startsWith(url));
  if (hit) return chrome.windows.update(hit.windowId, {focused: true});
  chrome.windows.create({url, type: 'popup', width: 960, height: 780});
});
