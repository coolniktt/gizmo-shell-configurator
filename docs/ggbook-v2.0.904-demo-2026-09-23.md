# GGBook v2.0.904: isolated web preview

Date: 2026-09-23 (Asia/Yekaterinburg)

## Scope

Preview the upstream changes before touching the installed Gizmo client. This is
not a deployable patch or evidence of behavior on a real club PC.

- Upstream tag: `Parazeya/GGBook.Gizmo.Client.UI v2.0.904`, commit
  `58e725769d613d34e202f3391f0e29edf5378d7b`.
- Reference release ZIP SHA-256:
  `8B5852E3705951FB3C49AD1BB938C3B5E39131FA536B81293E3A63B6D13E313B`.
- Web preview: `http://127.0.0.1:8923/?route=home&profile=registered&viewport=1920x1080`.
- Existing ULTA reference remains at `http://127.0.0.1:8920/`.

The author release references two unavailable public submodule commits:
`Gizmo.Client.UI.Services 474063994373467aa869cd1f9af8d962041d6ad7`
and `Gizmo.Web.Components d7c6fc1033570aca5e07b5540e8b8d6d12db1064`.
The exact release DLL renders a login screen over the existing DemoClient but
does not retain the username in its validation model. Therefore the working
preview is a **hybrid**, not a byte-identical upstream release: it starts from
the existing ULTA DemoClient source and overlays the 17 files changed between
upstream `ff07d605` and `58e72576`. In `Shared/_Layout.razor`, the duplicate
navigation-transition code was removed and ULTA video wallpaper rendering was
retained. The published Host.Web is local test data only.

## Verified in browser

- Release build and DemoClient publish succeeded; `sync-real-client.py --check
  --require-demo-login`, `node --check app.js`, and `git diff --check` passed.
- Browser opened at 1920x1080 preview setting. Manual `demo` login reached the
  home screen; auto-login remains off.
- Header and user menu rendered; global search returned product results for
  `Coca`; the assistance popup opened and showed its form. No assistance
  request was submitted.
- The `/tasks` route was reached, but no task content was verified. The local
  stand has no GGBook API data, so it cannot establish task layout or the new
  reward behavior. Steam top-up flow, live notifications, performance mode,
  and actual client layering also remain untested.

No production DLLs, client files, backend services, or payment state were
changed. Review the preview visually first; then merge chosen upstream changes
into the ULTA fork with focused tests and a real-client canary.

## Configurator follow-up (2026-09-23)

The user reported that the preview looked misaligned. At a narrow Codex browser
width, the old toolbar overflowed horizontally and the real preview followed
the long settings pane. A scoped `styles.css` rule at widths up to 1050px now
wraps the toolbar into two columns and places the real preview above settings.
Browser screenshots were reviewed after reload; desktop styles above 1050px
are untouched. This changes only the configurator, not Gizmo.Client.UI.

The configurator author has released `v1.4.6` (`7e98b1c8f87d5f45e8e9e13ba996b6fbc0ed86f0`).
A separate upstream copy runs at `http://127.0.0.1:8924/` with the same local
DemoClient runtime synchronized for its newer relative-base layout. It adds
quick/advanced controls, search/history, wallpaper-theme candidates and QR
contrast fixes. It is a comparison copy, **not** an ULTA replacement: a direct
update from local `fa08c277` removes the ULTA top-up test files and does not
retain the profile, rules and 1920x1080 preview controls. Upstream also keeps
the settings pane above the preview in a narrow browser. Selective porting is
needed before it can replace the ULTA configurator.
