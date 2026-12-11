# QueueUp website migration

Host Expo Web and Django locally and publish them through Cloudflare Tunnel. Route `app.playqueueup.com` to the local service serving the Expo web export from `queueup-mobile`, and route `api.playqueueup.com` to the existing Django service from `queueup-dev`. The website and new iOS and Android releases will use `https://api.playqueueup.com/api/v1/`. Django keeps the league rules, production database, media storage, notification delivery, and Spotify credentials. [Cloudflare Tunnel published applications](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/)

Both repos use the `new-site-migration` branch. The mobile branch starts from `95d6f8f`, which upgraded to Expo SDK 58. The previous web export was on SDK 57, so verify the production web export again during staging. The mobile repo instructions still reference SDK 57 and should be updated to match the installed version.

## Migration sequence

1. **Set up staging and the new API hostname.** Use `app-dev.playqueueup.com` and `api-dev.playqueueup.com` as the proposed HTTPS staging hostnames. Keep staging traffic and notifications on dev. Add `api.playqueueup.com` as a second hostname for the existing production Django service on its current local port, then verify TLS, forwarded host and scheme, `ALLOWED_HOSTS`, and health checks. In each environment, set `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` to include the exact matching web origin. Keep session and CSRF cookies secure and scoped to their API host. Verify preflight requests for JSON writes and profile uploads. Ensure the edge bypasses shared caching for API responses that can contain session or player data. [Django settings](https://docs.djangoproject.com/en/5.2/ref/settings/#csrf-trusted-origins) · [MDN CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
2. **Prepare the shared Expo frontend.** Set `EXPO_PUBLIC_API_URL` to the appropriate backend origin in web builds and new native releases. The client adds `/api/v1/`. Use Expo Router's `single` output and configure the local web service to serve existing assets and fall back to `index.html` for page routes. Preserve the requested page through session loading and login. Add browser implementations for Spotify preview playback and staff date inputs, and check desktop layout, keyboard navigation, and profile uploads. Use Expo's existing refresh behavior on web. [Expo web publishing](https://docs.expo.dev/guides/publishing-websites/)
3. **Add home-screen installation and browser push.** Serve the manifest, icons, and service worker from the Expo web origin. Use Django's existing browser notification and Web Push subscription endpoints to manage subscriptions. Test installation, permission prompts, subscribing and unsubscribing, notification delivery, and opening the intended round or profile from a notification. Existing installs and subscriptions belong to the old origin, so keep their delivery and links working while users install or subscribe at `app.playqueueup.com`. Continue native push through the existing delivery path. [Expo progressive web apps](https://docs.expo.dev/guides/progressive-web-apps/)
4. **Keep account and staff handoffs working.** During the first cutover, keep Django's password-reset and account-deletion flows available, including emailed links, login, confirmation, and completion. Move their screens and navigation into Expo in a later phase, with Django handling reset tokens and the account deletion itself. Spotify connection and playlist creation stay in Django. Verify `PUBLIC_URL` for signup links and preserve the existing Spotify callback and Django staff routes during rollout. Legal content is deferred to `https://playqueueup.com/legal` on the future landing page. Keep existing legal URLs available in the meantime.
5. **Pilot against the dev backend.** Test signup and approval, login and logout, refresh and sign-in from a direct round link, song submission, saved vote edits, results and rankings, profiles, and the staff tasks in scope. Verify that unrevealed submissions stay anonymous and that browser and native clients see the same results. Cover desktop browsers, iPhone Safari including a home-screen install, Android Chrome, and an existing native build on the legacy host. Validate password reset, account deletion, and notifications with test accounts. Run the mobile lint, type check, and web export, plus Django's checks and tests for affected behavior.
6. **Cut over the public website.** Publish the local services through the tunnel before enabling redirects. Verify production sign-in and read-only league views with a test account. Start with temporary redirects for verified browser routes, preserve query strings, and check existing links from bookmarks, emails, and notifications. Keep the old hostname serving its Django API and support paths. Release native builds with the new API origin on the normal release schedule. [Cloudflare redirect rules](https://developers.cloudflare.com/rules/url-forwarding/)
7. **Monitor and retain a rollback path.** Watch login and CSRF failures, API errors, broken links, and notification behavior. If the web launch fails, disable the browser redirects and restore the Django website on the old hostname. Keep `queueup.kingdmvr.com` until the website and account flows have moved, native clients have migrated to the new API, and existing links and browser installs have a working transition path.

## Browser push staging checks

- Deploy the Django migration `0023_pushsubscription_expo_web_enabled_at` and the updated scheduler before testing Expo opt-ins. Set `WEBPUSH_PUBLIC_KEY`, `WEBPUSH_PRIVATE_KEY`, and `WEBPUSH_CONTACT` on the dev backend. Use a separate dev key pair and keep the private key on Django.
- Export Expo Web with the dev API origin as `EXPO_PUBLIC_API_URL`. Serve `/manifest.webmanifest`, `/queueup-worker.js`, and `/icons/` as files on the HTTPS web origin. Serve the worker as JavaScript and let browsers revalidate it. The worker leaves pages and authenticated API responses on the network.
- In Android Chrome and an iPhone Safari home-screen install, use an isolated dev account to opt in. Send a test notification only to that account’s Expo Web endpoint. Check a round link and a player profile link with the app open and closed. Disable notifications and verify that this endpoint stops receiving them while other installs keep working.

For a targeted smoke test, run this on the **dev** Django host after changing the username and round ID to match your test data. It sends to the account’s newest Expo Web subscription on that backend.

```bash
docker compose exec -T web python manage.py shell <<'PY'
from uuid import uuid4
from league.models import PushSubscription
from league.push import send_push

subscriptions = PushSubscription.objects.filter(
    user__username='YOUR_DEV_TEST_USERNAME',
    expo_web_enabled_at__isnull=False,
).order_by('-expo_web_enabled_at')
latest = subscriptions.first()
if latest is None:
    raise SystemExit('Enable browser notifications on the dev install first.')
print(send_push(
    subscriptions.filter(pk=latest.pk), f'expo-web-smoke:{uuid4()}',
    'QueueUp browser push test', 'Tap to open the test round.', '/round/51/',
))
PY
```

## Serve the production web export

On the host running the Cloudflare Tunnel, run these commands from `queueup-mobile`. Stop the previous web server if it is using port `2000`.

```bash
EXPO_PUBLIC_API_URL=https://api.playqueueup.com npx expo export --platform web
QUEUEUP_WEB_PORT=2000 node scripts/serve-web.cjs
```

An existing production export can be served with just the second command. Point the `app.playqueueup.com` tunnel rule at `http://127.0.0.1:2000`. The server resolves direct URLs such as `/profile/` and `/round/37/vote` to their Expo HTML pages. The production build sends API requests directly to Django at `api.playqueueup.com`.

## Temporary PageKite test site

For the temporary PageKite test site, point the kite at local port `1200`. Build Expo with the PageKite origin so the browser sends its session and CSRF cookies on same-origin requests. Keep the PageKite origin in Django’s `CSRF_TRUSTED_ORIGINS`.

```bash
EXPO_PUBLIC_API_URL=https://kingdomvr.pagekite.me \
EXPO_PUBLIC_WEB_INSTALL_ICON_URL=https://queueup-dev.kingdmvr.com/static/league/apple-touch-icon-v5.5.4.png \
npx expo export --platform web
QUEUEUP_DJANGO_ORIGIN=https://queueup-dev.kingdmvr.com node scripts/serve-web.cjs
```

On iPhone, open `/install` in Safari before adding QueueUp to the Home Screen. The install page shows the exact icon Safari is asked to use.

## Legacy URL handling

| Request on `queueup.kingdmvr.com` | Initial behavior |
| --- | --- |
| `/api/`, `/media/` | Serve from the existing Django upstream on the old hostname, preserving request methods, cookies, and URLs. |
| `/password-reset/…`, `/account/delete/`, and the Django pages and assets those flows need | Keep the complete flows available on the old hostname, including any login or completion redirects. Preserve existing legal and Spotify callback URLs while they are still in use. |
| Player pages that pass staging checks | Redirect by route. Examples include `/home/` to the Expo home, `/leaderboard/` to `/rankings`, `/stats/<username>/` to `/profile/<username>`, and `/seasons/<id>/recap/` to `/season/<id>/recap`. |
| Other Django pages and legacy PWA routes | Keep serving until their replacements or retirement are approved. Review the old service worker and notification targets before switching broad route groups. |

## Decisions still open

| Decision | Proposed starting point |
| --- | --- |
| Local deployment details | Reuse Django's existing port. Confirm the proposed staging hostnames are available, then choose the Expo web port and how to swap or restore web exports when the local web service is ready. |
| Staff launch scope | Decide which remaining staff functions must move at launch. Spotify connection and playlist creation remain in Django. |
| Account migration timing and links | Pick the release for the Expo password reset and account deletion screens. Decide when email links and store listing URLs should point at the new pages. Keep legacy links valid through the transition. |
| Legacy hostname retirement | Decide who owns cutover and rollback, and what evidence confirms the migration is complete. Use native release adoption, observed legacy API traffic, and checks of outstanding links and browser subscriptions. |
