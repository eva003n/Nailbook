import Badge from "@/components/ui/Badge";
import { Panel, PanelRow } from "@/components/ui/Panel";

/** These rules are fixed in this release, so they are shown, not switched. */
export function Messages() {
  return (
    <Panel title="Messages to clients">
      <PanelRow label="SMS when approved, rescheduled or cancelled"><Badge variant="success">On</Badge></PanelRow>
      <PanelRow label="SMS reminder 24 hours before"><Badge variant="success">On</Badge></PanelRow>
      <PanelRow label="SMS reminder 1 hour before"><Badge variant="success">On</Badge></PanelRow>
      <PanelRow label="Email copies">If the client gave an address</PanelRow>
      <p className="mt-2 text-sm text-ink-2">No reminder goes out before 7:00 AM. Messages that fail show under Notifications.</p>
    </Panel>
  );
}
