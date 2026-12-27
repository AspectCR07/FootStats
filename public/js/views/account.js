import { html, get, request, session } from '../lib.js';
import { crest, followButton, empty } from '../parts.js';

const form = (up) => ({
  title: () => (up ? 'Create an account' : 'Sign in'),
  load: async ({ query }) => ({ next: /^\/(?![/\\])/.test(query.get('next') || '') ? query.get('next') : '/' }),
  render: ({ next }) => html`<section class="panel auth"><h1>${up ? 'Create an account' : 'Sign in'}</h1><p>Follow teams and see their next matches on the home page.</p>
    <form novalidate>
      ${up && html`<label>Name<input name="name" autocomplete="name" required maxlength="60"></label>`}
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Password<input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required minlength="8">${up && html`<span class="sub">At least 8 characters</span>`}</label>
      <p class="error" role="alert"></p>
      <button class="button primary">${up ? 'Create account' : 'Sign in'}</button>
    </form>
    <p>${up ? 'Already have an account?' : 'New to FootStats?'} <a href="${up ? '/signin' : '/signup'}?next=${encodeURIComponent(next)}">${up ? 'Sign in' : 'Create an account'}</a></p></section>`,
  after(root, { next }, go) {
    const el = root.querySelector('form'), error = el.querySelector('.error'), button = el.querySelector('button');
    el.querySelector('input').focus();
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      button.disabled = true;
      error.textContent = '';
      try {
        session.user = (await request('POST', up ? '/signup' : '/signin', Object.fromEntries(new FormData(el)))).user;
        go(next);
      } catch (err) {
        error.textContent = err.message;
        button.disabled = false;
      }
    });
  },
});
export const signin = form(false);
export const signup = form(true);

export const account = {
  title: () => 'Your account',
  load: async () => ({ user: session.user, teams: session.user ? (await get('/me/teams')).teams : [] }),
  render: ({ user, teams }) => (user ? html`<div class="page-head"><div><h1>${user.name}</h1><p>${user.email}</p></div><button class="button" data-signout>Sign out</button></div>
    <h2>Teams you follow</h2>${teams.length ? html`<ul class="follow-list">${teams.map((t) => html`<li>${crest(t, 40)}<a href="/team/${t.id}">${t.name}</a>${followButton(t)}</li>`)}</ul>` : empty('You are not following any teams', 'Open a team and choose Follow to see its next match on the home page.')}`
    : html`<section class="panel auth"><h1>You are signed out</h1><p><a class="button primary" href="/signin?next=/account">Sign in</a></p></section>`),
};
