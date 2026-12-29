import { useState } from "react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { FilterChips } from "@/components/ui/FilterChips";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextButton, TextLink } from "@/components/ui/TextButton";
import { useInstallPromptContext } from "@/hooks/useInstallPrompt";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { THEME_OPTIONS } from "@/lib/themeOptions";
import { useLogout } from "../hooks/useAccount";
import { Alerts } from "./Alerts";
import { ChangePassword } from "./ChangePassword";

export function Device() {
  const user = useAuthStore((s) => s.user);
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const { isInstalled } = useInstallPromptContext();
  const { logout } = useLogout();
  const [changing, setChanging] = useState(false);

  return (
    <Panel title="You and this device">
      <PanelRow label="Logged in as">{user?.email}</PanelRow>
      <PanelRow label="Password"><TextButton onClick={() => setChanging(true)}>Change</TextButton></PanelRow>
      <PanelRow label="Nailbook app">
        {isInstalled ? <Badge variant="success">Installed</Badge> : <TextLink to="/admin/settings/device">Set up</TextLink>}
      </PanelRow>
      <div className="border-t border-line"><Alerts /></div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3">
        <span className="text-[0.9375rem]">Colours</span>
        <FilterChips label="Colours" options={THEME_OPTIONS.map(({ value, label }) => ({ value, label }))} value={theme} onChange={setTheme} />
      </div>
      <Button variant="secondary" className="mt-2" onClick={() => void logout()}>Log out</Button>
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </Panel>
  );
}
