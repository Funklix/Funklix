'use strict';

const theme = document.querySelector('#theme');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', String(dark));
  theme.textContent = dark ? 'Light mode' : 'Dark mode';
}
setTheme(new URLSearchParams(location.search).get('theme') === 'dark');
theme.addEventListener('click', () => setTheme(document.documentElement.dataset.theme !== 'dark'));

const avatarStates = {
  draft: ['Meet your Avatar', 'Review the portrait before making it the face of TLDR.', 'Preview draft', 'Approve sample Avatar', '#avatar/approved', 'Regenerate', '#avatar/ready'],
  ready: ['Create your Avatar', 'Your approved DNA guides the first portrait.', 'Ready to create', 'Preview generation', '#avatar/generating', 'Back to Brand DNA', '#dna'],
  generating: ['Creating your Avatar', 'Tendra One is generating a portrait from your approved personality and creative direction.', 'Generation preview', 'See sample draft', '#avatar', 'Back to setup', '#avatar/ready'],
  error: ['The replacement could not be created', 'Your current Avatar is still in use.', 'Current approved Avatar', 'Try again', '#avatar/generating', 'Keep current Avatar', '#avatar/approved'],
  approved: ['This is TLDR', 'Your approved Avatar is available on Home and in Brand Profile.', 'Approved Avatar', 'Continue', '#handoff', 'Regenerate', '#avatar/ready']
};

function renderAvatar(variant) {
  const state = Object.hasOwn(avatarStates, variant) ? variant : 'draft';
  const [title, copy, caption, primary, primaryHref, secondary, secondaryHref] = avatarStates[state];
  const empty = ['ready', 'generating'].includes(state);
  document.querySelector('#avatar-state-title').textContent = title;
  document.querySelector('#avatar-state-copy').textContent = copy;
  document.querySelector('#portrait-status').textContent = caption;
  document.querySelector('[data-portrait] img').hidden = empty;
  document.querySelector('.portrait-empty').hidden = !empty;
  document.querySelector('#portrait-empty-label').textContent = state === 'generating' ? 'Creating portrait' : 'Your Avatar will appear here';
  document.querySelector('#avatar-error').hidden = state !== 'error';
  document.querySelector('.avatar-configuration').hidden = state === 'approved';
  document.querySelector('#direction').readOnly = state === 'generating';
  const primaryLink = document.querySelector('#avatar-primary');
  primaryLink.firstChild.nodeValue = primary + ' ';
  primaryLink.href = primaryHref;
  const secondaryLink = document.querySelector('#avatar-secondary');
  secondaryLink.textContent = secondary;
  secondaryLink.href = secondaryHref;
}

function render(focusHeading = false) {
  const [route, variant] = location.hash.slice(1).split('/');
  if (route === 'content') return;
  const selected = document.querySelectorAll('[data-screen]');
  const active = [...selected].find(screen => screen.dataset.screen === route) || selected[0];
  for (const screen of selected) screen.hidden = screen !== active;
  const phase = active.dataset.screen === 'discovery' ? 'discover' : active.dataset.screen;
  for (const link of document.querySelectorAll('[data-phase], .profile-link')) {
    if (link.dataset.phase === phase) link.setAttribute('aria-current', 'step');
    else if (phase === 'profile' && link.classList.contains('profile-link')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (phase === 'avatar') renderAvatar(variant);
  if (focusHeading) {
    active.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
window.addEventListener('hashchange', () => render(true));
document.querySelector('#website').addEventListener('submit', event => {
  event.preventDefault();
  location.hash = 'discovery';
});
const dialog = document.querySelector('#field-dialog');
let opener;
for (const button of document.querySelectorAll('[data-field]')) {
  button.setAttribute('aria-label', button.textContent + ' ' + button.dataset.field);
  button.addEventListener('click', () => {
    opener = button;
    document.querySelector('#field-title').textContent = button.dataset.field;
    document.querySelector('#field-value').value = button.dataset.value;
    document.querySelector('#field-question').value = '';
    for (const details of dialog.querySelectorAll('details')) details.open = false;
    dialog.showModal();
    document.querySelector('#field-value').focus();
  });
}
dialog.addEventListener('close', () => opener?.focus());
const review = document.querySelector('#review-dialog');
const reviewButton = document.querySelector('#review-suggestions');
reviewButton.addEventListener('click', () => review.showModal());
review.addEventListener('close', () => {
  if (location.hash === '#overview') reviewButton.focus();
});
review.querySelector('a').addEventListener('click', () => review.close());
render();
