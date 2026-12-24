# Screens & States

Source: `src/ui/states/States.tsx`, `src/ui/overlays/`.

- **Loading**: `LoadingState` with `lucide-react` spinner and sync message; no placeholder warning triangles.
- **Empty**: `EmptyState` with Excel import CTA; no gradients.
- **Error + Retry**: `ErrorState` with `AlertCircle` icon and Retry action; semantic red surface.
- **404**: `NotFoundState` with return-home action.
- **Edit Period Modal**: focus-trapped dialog (`useFocusTrap`), scope `This day only` / `All days`, `HH:MM` validation, error alert.
- **Import Review**: parsed 10-chamber preview, clear-overrides checkbox, confirm/cancel.
- **Ask For Help AI Drawer**: `Ask For Help - Smart Bell AI`, minimize/close, quick action chips, diff review card with `Approve & Apply` / `Reject`; backend MCP enforces encrypted keys, rate limits, audit logs.
- **Break Duration Popover**: `1` to `60+` min with auto-adjust toggle.
- **Drag Overlays**: floating preview, dashed drop zone tooltip, `Auto-Calculating Matching Schedule` toast.
