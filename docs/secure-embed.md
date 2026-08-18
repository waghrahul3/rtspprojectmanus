# Secure camera embed

Each camera card now provides a **Copy secure embed URL** control. The copied URL has this form:

```html
<iframe
  src="https://YOUR_APP_DOMAIN/embed/CAMERA_ID"
  title="Authorized camera playback"
  width="100%"
  height="480"
  allow="autoplay; fullscreen"
  allowfullscreen>
</iframe>
```

The URL is an HTML player page, not a direct HLS manifest. On every page load the player authenticates the viewer through the application session and calls the protected `camera.embed` procedure. The procedure checks camera ownership or organization membership and returns only the camera name, organization display data, stream status, error state, and the active HLS manifest URL. It never returns the RTSP source URL, the media API key, or process-control data.

An unauthenticated iframe shows a sign-in prompt. A signed-in user without access sees the same generic **Access restricted** response for a nonexistent camera and a camera belonging to another organization. Owners, managers, operators, and viewers can watch an organization camera; management permissions are not required for playback. The copied player link is therefore safe to use in authenticated internal portals, but it is **not** a public share link.

For a live player, the dedicated media service must be configured, the camera must be started, and its status must be `live`. The server-generated HLS manifest contains a playback token and is delivered only after the application authorization check; avoid copying or publishing the `.m3u8` URL itself. Some browsers block third-party cookies in cross-site iframes. If that happens, open the embed URL once in a top-level tab to sign in, or host the iframe in a same-site internal portal.

## Branded appearance and player controls

Authorized camera users can select **Streamline**, **Midnight**, **Aurora**, or **Ivory** in the camera card’s embed configurator, then copy either the player URL or ready-to-paste iframe HTML. The visual setting is an allowlisted presentation parameter; it has no effect on organization authorization or HLS token issuance.

| Option | URL parameter | Default | Effect |
|---|---|---|---|
| Theme | `theme=streamline`, `midnight`, `aurora`, or `ivory` | `streamline` | Changes the isolated player’s branded shell, message states, and supporting chrome. |
| Native player controls | `controls=0` | Visible | Hides native video controls for a clean display layout; authorization and playback status remain visible. |

For example, a control-free Aurora player uses:

```text
https://YOUR_APP_DOMAIN/embed/CAMERA_ID?theme=aurora&controls=0
```

The parameters are intentionally limited to presentation choices. Unrecognized values fall back to the default secure appearance and cannot grant camera access or alter the media-service request.

## Responsive placement presets

The embed configurator now provides three responsive placement presets. Selecting a preset changes only the player presentation and copied iframe sizing; authorization continues to be enforced by the same organization-authenticated `camera.embed` request.

| Preset | URL value | Default control behavior | Copied iframe behavior |
|---|---|---|---|
| Responsive | `preset=responsive` | Visible | Fluid 16:9 player for general-purpose dashboards. |
| Wall display | `preset=wall` | Hidden | 1080px fallback height, 960px minimum width, and compact in-video camera/status overlay. |
| Mobile dashboard | `preset=mobile` | Visible | 270px fallback height and a 480px maximum width for narrow dashboard columns. |

For wall displays, native controls default to hidden and the secure player shifts camera identity and stream status to an unobtrusive video overlay once a live stream is available. The mobile preset maintains normal playback controls and fluid width for touch-oriented dashboards.

## Organization branding

An organization **owner** can open **Organizations → Embed branding** to configure an optional public HTTPS logo URL, a primary color, and an accent color. These values are stored on the organization rather than on individual cameras, so every authorized embed for that shared fleet inherits the same identity treatment. Managers, operators, and viewers cannot change branding.

| Setting | Validation | Where it appears |
|---|---|---|
| Logo URL | Optional public `https://` URL, maximum 2048 characters | Player identity mark and the wall-display overlay. |
| Primary color | Optional `#RRGGBB` hex value | Live status accent, player border, and identity background. |
| Accent color | Optional `#RRGGBB` hex value | Identity and lock/icon accents. |

Branding is included only in a successful, organization-authorized embed response. Anonymous, unauthenticated, and unauthorized embed states retain the generic secure appearance and never receive organization branding data.
