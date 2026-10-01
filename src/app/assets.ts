// The landing page's stylesheet and script as strings, so both adapters serve them with no file
// access. They are separate files for the page's CSP (design 6): no inline style or script.

export const LANDING_CSS = `
:root { color-scheme: dark; --bg: #0d1117; --panel: #161b22; --line: #30363d; --text: #e6edf3; --dim: #8b949e; --green: #2ea043; --wood: #8b5a2b; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
main { max-width: 52rem; margin: 0 auto; padding: 1.5rem 1rem 4rem; }
header img { display: block; width: 14rem; max-width: 100%; height: auto; image-rendering: pixelated; }
h1 { font-size: 1.6rem; margin: 1rem 0 0.5rem; }
h2 { font-size: 1.1rem; margin: 2.5rem 0 0.5rem; color: var(--green); }
p, li { max-width: 40rem; }
a { color: #58a6ff; }
.garden { margin: 1.5rem 0; }
.garden img { display: block; width: 100%; height: auto; border-radius: 6px; border: 1px solid var(--line); }
label { display: block; margin: 1.5rem 0 0.25rem; font-weight: 600; }
.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
input { flex: 1 1 14rem; min-width: 0; padding: 0.5rem 0.75rem; font: inherit; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
input[aria-invalid="true"] { border-color: #f85149; }
button { padding: 0.5rem 1rem; font: inherit; font-weight: 600; color: #fff; background: var(--green); border: 0; border-radius: 6px; cursor: pointer; }
button.quiet { background: var(--panel); border: 1px solid var(--line); color: var(--text); }
button:focus-visible, input:focus-visible, a:focus-visible { outline: 2px solid #58a6ff; outline-offset: 2px; }
pre { margin: 1rem 0 0.5rem; padding: 1rem; overflow-x: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; font-size: 0.8rem; line-height: 1.5; }
.host { padding-left: 1.25rem; }
.host li { margin: 0.5rem 0; }
code { font-size: 0.875rem; }
a.deploy { display: inline-block; padding: 0.25rem 0.75rem; font-weight: 600; color: #fff; background: var(--green); border-radius: 6px; text-decoration: none; }
.status { min-height: 1.5rem; color: var(--dim); font-size: 0.875rem; }
.js-only { display: none; }
.js .js-only { display: block; }
.js .row .js-only { display: inline-block; }
footer { margin-top: 3rem; color: var(--dim); font-size: 0.875rem; }
`

export const LANDING_JS = `
(() => {
  'use strict';
  const NAME = /^[a-z\\d](?:[a-z\\d]|-(?=[a-z\\d])){0,38}$/;
  const $ = (id) => document.getElementById(id);
  document.documentElement.classList.add('js');
  // A copy kept to its owners (ALLOWED_USERS) has no generator: nothing more to do.
  const input = $('user'), code = $('snippet'), status = $('status');
  const dark = $('example-dark'), img = $('example-img');
  if (!input || !code || !status) return;
  const template = code.textContent || '';
  const say = (text) => { status.textContent = text; };

  // The snippet text follows the name as it is typed. Text only: no request is made.
  const current = () => {
    const name = input.value.trim().toLowerCase();
    if (!name) return { name: 'USERNAME', ok: false, empty: true };
    return { name, ok: NAME.test(name), empty: false };
  };
  const update = () => {
    const c = current();
    code.textContent = template.split('USERNAME').join(c.ok ? c.name : 'USERNAME');
    input.setAttribute('aria-invalid', c.ok || c.empty ? 'false' : 'true');
    if (!c.ok && !c.empty) say('That is not a valid GitHub username.');
    else say('');
  };
  input.addEventListener('input', update);

  // The preview changes only on the button: each new name can create a garden.
  const previewBtn = $('preview');
  if (previewBtn && dark && img) {
    previewBtn.addEventListener('click', () => {
      const c = current();
      if (!c.ok) { say('Type a valid GitHub username to preview it.'); return; }
      const base = '/u/' + encodeURIComponent(c.name) + '/garden.svg?theme=';
      dark.setAttribute('srcset', base + 'dark');
      img.setAttribute('src', base + 'light');
      say('Showing the garden of ' + c.name + '.');
    });
  }

  const copyBtn = $('copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (!current().ok) { say('Type a valid GitHub username first.'); return; }
      try {
        await navigator.clipboard.writeText(code.textContent || '');
        say('Copied to the clipboard.');
      } catch (e) {
        say('Could not copy. Select the text and copy it by hand.');
      }
    });
  }
})();
`
