// Panel flow: a new ask replaces the panel on screen (earlier panels close unless pinned).
export default [
  { name: 'flow-replace', wait: 3000, run: async () => {
    const UI = window.JarvisUI;
    UI.open({ type: 'text', id: 'old', title: 'Old answer', size: 'max', heading: 'This should be gone', text: 'Opened first, maximised.' });
    await new Promise(r => setTimeout(r, 6500));
    UI.open({ type: 'text', id: 'new', title: 'New answer', heading: 'This is the new answer', text: 'Opened 6.5 s later: the old one closes.' });
  } },
  { name: 'flow-together', wait: 3000, run: () => {
    const UI = window.JarvisUI;
    UI.open({ type: 'text', id: 'a', title: 'Part one', heading: 'Part one', text: 'Two panels from one answer tile together.' });
    UI.open({ type: 'text', id: 'b', title: 'Part two', heading: 'Part two', text: 'Both stay.' });
  } },
];
