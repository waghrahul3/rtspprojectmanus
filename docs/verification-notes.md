# Verification Notes

The authenticated dashboard preview renders the intended dark control-room visual system: branded navigation, clear camera-fleet hierarchy, live-status metrics, and an accessible first-camera empty state. The preview was checked at a 1440 × 900 desktop viewport after client dependencies finished optimizing.

Live HLS playback cannot be exercised until the dedicated media server is provisioned, but the dashboard presents a protected source workflow and a clear configuration-ready state.

The subscription view renders usage-aware plan cards and explicitly marks checkout as pending billing activation. The administrator view renders platform totals, empty-safe camera registry behavior, accounts with plan visibility, and an activity area. Both views preserve the shared navigation and responsive desktop layout.

The camera form now validates RTSP schemes before submission, announces inline errors with an alert role, and refreshes status every second through the backend’s authenticated media-status contract.

The final desktop check confirms that the dashboard settles from its loading skeleton into the branded camera-fleet view with visible metrics, a clear primary action, and a protected-source empty state.
