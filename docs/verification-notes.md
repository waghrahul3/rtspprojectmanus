# Verification Notes

The authenticated dashboard preview renders the intended dark control-room visual system: branded navigation, clear camera-fleet hierarchy, live-status metrics, and an accessible first-camera empty state. The preview was checked at a 1440 × 900 desktop viewport after client dependencies finished optimizing.

Live HLS playback cannot be exercised until the dedicated media server is provisioned, but the dashboard presents a protected source workflow and a clear configuration-ready state.

The subscription view renders usage-aware plan cards and explicitly marks checkout as pending billing activation. The administrator view renders platform totals, empty-safe camera registry behavior, accounts with plan visibility, and an activity area. Both views preserve the shared navigation and responsive desktop layout.

The camera form now validates RTSP schemes before submission, announces inline errors with an alert role, and refreshes status every second through the backend’s authenticated media-status contract.

The final desktop check confirms that the dashboard settles from its loading skeleton into the branded camera-fleet view with visible metrics, a clear primary action, and a protected-source empty state.

The user-owned browser is authenticated in the application and can be used for the final subscription Checkout verification once the subscription query has settled.

The authenticated subscription screen now exposes Studio and Scale Checkout actions and accurately communicates that the Stripe test sandbox is active; the billing-portal control remains disabled until a subscription is completed.

During Checkout verification, a database audit-insert issue was identified and corrected. The subscription route now reloads cleanly into its authenticated loading state; a final settled retry remains in progress.

The corrected subscription screen settled successfully and both non-current sandbox plan-selection controls are available for the approved Studio Checkout retry.

After normalizing absent audit metadata to SQL null, the authenticated subscription route reloaded cleanly with no checkout error displayed and is ready for a final test-session retry.

The latest reload after omitting absent metadata also settled without an on-page error, leaving the active Stripe sandbox plan controls available for the final user-approved Checkout selection.

After widening the audit identifier column, the authenticated subscription page again settled cleanly with the Stripe test sandbox controls available for selection.

The authenticated Stripe sandbox checkout completed successfully for the Studio plan. The application returned with `checkout=success`, displayed Studio as the current plan with a six-camera allowance, and enabled the customer billing-portal control. This confirmed the signed payment workflow, entitlement update, subscription persistence, and user-facing billing state end to end.

The organization enhancement was verified in the authenticated preview. The Organizations route presents a shared-workspace list, owner badge, member row, role explanation, and add-teammate control. The Camera fleet route presents the new Organization navigation entry and a workspace selector that defaults to the personal fleet while exposing organization context when selected. Automated regression coverage confirms owner-only roster administration and blocks viewer camera creation in a shared fleet.

The authenticated owner workspace rendered the `Test1` organization with the owner badge, the signed-in owner member entry, and the Add teammate action. The viewer restriction was verified by the organization procedure test, which rejects viewer attempts to create a camera in the shared fleet; the camera workspace also disables management controls whenever its selected organization reports the viewer role.

The secure `/embed/<cameraId>` route was verified visually with an inaccessible camera identifier. It resolves to a readable generic **Access restricted** state rather than exposing whether the camera exists or emitting a global client error. Regression coverage verifies that an authorized organization viewer receives only safe camera display data and the protected HLS manifest URL; the RTSP source is excluded. Full live HLS playback remains contingent on provisioning the deferred dedicated media server and a real camera source.

After the neutral-denial refinement, a fresh authenticated browser request to `/embed/999999` visibly rendered **Access restricted**. Its `/api/trpc/camera.embed` response was `200` with `{ "authorized": false }`, and no new global API-query error was emitted for that request. Earlier logged query errors predate this refinement and were retained only as debugging history.

The branded embed parameters were verified visually against the denied-access state. `?theme=aurora&controls=0` renders the secure Aurora shell, while `?theme=ivory` renders the light Ivory shell; both preserve the same neutral access-restricted response. Parser regression tests verify the exact allowlist, safe defaults, control-suppression parameter, minimal generated embed URLs, and escaped iframe titles. Native-control suppression is passed directly to the HLS player and awaits a live media-server stream for visual video-control confirmation.

Responsive embed preset verification covered the desktop wall-display URL (`preset=wall&theme=midnight`) and a 375px-wide mobile-dashboard URL (`preset=mobile&theme=ivory`). Both retained the generic restricted-access state while applying their selected themes without layout overflow. Regression coverage verifies preset-specific default controls and generated iframe height/style values. Verification of the live wall overlay and native controls remains dependent on the deferred media server and an active camera stream.

Browser-readable route checks confirmed that the wall-display URL exposes only the protected sign-in state to a viewer without an available application session, and the mobile-dashboard URL settles to the generic **Access restricted** state for the inaccessible camera identifier. Neither route revealed camera existence, stream details, or RTSP source data.

Organization branding verification confirmed the authenticated owner workspace settles with the selected organization and an **Embed branding** control next to member administration. Owner-only procedure tests cover logo/color updates and confirm authorized embed responses receive only safe branding, playback, and display fields; the RTSP source remains excluded. The visual application of saved organization branding to a live player awaits a real camera stream on the deferred media server.

The user-approved blue demo palette was saved to the Test1 organization and verified on its authorized camera embed. The embed rendered the registered organization camera’s display name, owner context, blue identity mark, and idle stream state while retaining the protected HLS-only message. No RTSP source, credential, or media-service secret was displayed in the embed UI.

Browser-readable verification of the authorized camera embed confirmed the document title and visible output contain only the camera display name, organization context, idle state, and the protected HLS-only privacy notice. The hydrated DOM inspection contained the configured blue accent style values and no `rtsp://` value, confirming that saved organization branding is rendered while the private source remains absent from page output.

The authorized mobile embed recorded one privacy-minimized view event for the selected camera and presentation variant. Browser-readable administrator verification then displayed one open and one distinct viewer in the Secure embed views table, alongside camera/workspace, safe presentation variant, and latest-open time. The table explicitly omits RTSP data, IP addresses, and viewer identity.

The administrator analytics authorization regression confirms a regular authenticated user receives `FORBIDDEN` from `admin.embedAnalytics`, matching the existing platform-admin guard. The complete suite passed with 26 tests after this check.

Browser-readable verification of the Test1 owner workspace confirmed that Fleet embed analytics reports only the selected organization’s one camera, one mobile/Ivory embed-link variant, one open, and one distinct viewer. The organization panel explicitly excludes viewer identities and RTSP data. Procedure tests confirm that an organization owner receives the scoped aggregate while a manager is rejected from the same endpoint.

The Test1 owner workspace now exposes an enabled **Export CSV** control alongside its scoped fleet analytics. Browser-readable output confirms the CSV action is available only in the owner analytics panel and the displayed report remains limited to aggregate camera, presentation, open-count, viewer-count, and timestamp fields. CSV unit coverage verifies the safe filename, header set, UTC timestamp format, RTSP exclusion, and spreadsheet-formula neutralization.

The owner export control now remains actionable even when a fleet has no events: it changes to **Export CSV (no data)** and provides the existing explanatory toast rather than leaving a disabled button. Regression coverage verifies both the populated-export and no-data labels/accessible descriptions; the populated owner state is browser-verified with the enabled export action.

The client CSV utility tests are now included in the executed Vitest suite, which passed with 12 files and 31 tests. Browser interaction exercised the populated Test1 owner export; the browser displayed the **Fleet analytics CSV downloaded** success notification after the download action.

For no-data verification, a user-approved temporary empty organization was created and selected. Its owner analytics panel visibly reported zero opens, zero viewers, the **Export CSV (no data)** action, and the empty-table guidance. The temporary workspace will be removed after the explanatory export feedback is exercised.

The temporary owner workspace’s **Export CSV (no data)** action was exercised successfully. The browser displayed the explanatory feedback: **There is no fleet analytics data to export yet.** This confirms both CSV outcomes are actionable and clear to organization owners.

The temporary empty organization used for this verification was removed immediately after the check. A follow-up database query confirmed that Test1 remains and the temporary workspace no longer exists.

Initial date-range verification showed the Test1 owner analytics panel with a UTC range of 18 July 2026 through 16 August 2026, one matching embed open, and the enabled owner CSV export action. The date-control copy states that the selected end date is included and the same interval applies to the export.

With the end date changed to 15 August 2026, the Test1 event from 16 August was excluded. The browser visibly updated the selected range to 18 July–15 August, reported zero opens and zero viewers, and changed the export action to **Export CSV (no data)**. This confirms the owner dashboard respects the selected UTC interval.

Restoring the inclusive end date to 16 August returned the one recorded embed view to the owner dashboard. The filtered export action then completed successfully with the browser notification **Fleet analytics CSV downloaded**, confirming the populated CSV follows the restored selected range.

The owner analytics contract now rejects invalid intervals where the end instant is not after the start instant. Final regression validation passed with 12 test files and 32 tests, covering the selected range passed to the organization aggregate, safe date-range CSV metadata, client export-state behavior, and invalid range rejection.

Browser-readable verification of the Test1 owner workspace now shows the **Daily embed views** chart in the selected UTC date range. The chart renders the per-day time axis, view-count scale, and the recorded 16 August activity while the existing aggregate table remains limited to privacy-minimized organization data.

When the selected UTC end date moved before the recorded event, the daily trend chart transitioned to the visible no-data state: **No secure embed opens occurred in this selected date range.** The dashboard totals, link table, and CSV control simultaneously reflected the same zero-result interval.

Daily-trend regression coverage now verifies both boundary filtering and zero filling across selected UTC days, including populated and completely empty series. The full suite passed with 13 test files and 34 tests.

The owner analytics procedure now has explicit response-shape coverage for both populated and empty `dailyViews` arrays consumed by the chart. After empty-state verification, the interactive owner range was restored to include the recorded 16 August view and its populated trend.

Per-camera comparison verification confirmed the owner trend presents the registered camera as a selected, color-keyed series toggle. Deselecting it produces the explicit **Select at least one camera to compare engagement** state; reselecting it restores the populated trend. Regression coverage verifies separate, zero-filled, date-scoped series for multiple cameras and owner response payloads include only safe camera names and aggregate daily counts.

Browser-readable verification of the owner comparison chart shows the selected camera toggle, its daily trend series, and the same selected UTC time axis used by the fleet analytics table. The rendered content remains limited to camera name, aggregate opens, and daily counts.

The hybrid catalog was verified in the authenticated administrator workspace. The plan catalog seeded Starter, Studio, and Scale from the Stripe-backed defaults, displayed their portal content, allowance, visibility, and Stripe Price ID mappings, and exposed the creation/editing form with explicit price-versioning guidance. The subscription screen renders the same catalog and explains that an organization owner’s entitlement covers its shared fleets. The lifecycle control soft-archives only unused non-default plans, retains historical Stripe mappings, and refuses archival when subscribers remain assigned.

The Test1 organization workspace exposes the owner-only **Plan & billing** handoff. Its catalog-backed Subscription destination renders the current Studio plan, six-camera allowance, visible Starter/Studio/Scale entries, and the explicit statement that the owner’s plan governs shared fleets. The administrator Studio editor displays the existing mapped monthly Stripe Price ID, allowance, plan content, and preservation guidance before any update is applied.

Hybrid catalog regression coverage now verifies catalog-derived camera allowance enforcement, direct archive policy protections for the default plan and subscriber-assigned plans, and Stripe webhook mapping from a subscribed Stripe Price ID to the matching catalog plan key. An unmapped Stripe Price safely produces no entitlement assignment. The complete suite passed with 15 test files and 42 tests.

Focused hybrid catalog procedure tests exercise administrator create, update, and archive paths with active monthly Stripe Price validation. Browser verification covers the organization owner’s Plan & billing handoff, catalog-backed Subscription destination, and the Studio catalog editor’s mapped Stripe Price ID, capacity, and content controls. The active Studio record was intentionally not submitted unchanged in the browser to avoid unnecessary mutation of a live subscribed plan; the same update path is exercised directly with controlled regression mocks and validates the identical Stripe mapping contract.

Catalog-backed billing coverage verifies that the subscription summary resolves the user’s current plan through the hybrid catalog and that Checkout uses the selected catalog plan’s Stripe Price ID and plan-key metadata. Together with camera allowance and webhook price-resolution tests, these paths passed in the full suite of 17 files and 47 tests.

The organization sign-in route renders a dedicated secure entry screen at desktop and mobile widths. It explains shared-fleet access, role-based membership, owner-controlled billing, and the existing-member invitation requirement before its single secure sign-in CTA. The desktop layout uses a purposeful split panel; the mobile layout stacks cleanly with the CTA fully visible. Component coverage verifies the screen’s core access language and excludes RTSP source data.
