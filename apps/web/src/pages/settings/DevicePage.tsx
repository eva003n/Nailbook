import { Check, EllipsisVertical, Share, SquarePlus, type LucideIcon } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useInstallPromptContext } from "@/hooks/useInstallPrompt";
import { Alerts } from "./sections/Alerts";

interface InstallStep {
  icon: LucideIcon;
  title: string;
  hint: string;
}

const IPHONE_STEPS: InstallStep[] = [
  { icon: Share, title: "Tap Share", hint: "The square with an arrow, in Safari" },
  { icon: SquarePlus, title: "Tap Add to Home Screen", hint: "Scroll down if you don't see it" },
  { icon: Check, title: "Tap Add", hint: "Then open Nailbook from your home screen" },
];

const ANDROID_STEPS: InstallStep[] = [
  { icon: EllipsisVertical, title: "Tap the menu", hint: "The three dots at the top right, in Chrome" },
  { icon: SquarePlus, title: "Tap Add to Home screen", hint: "It may say Install app" },
  { icon: Check, title: "Tap Install", hint: "Then open Nailbook from your home screen" },
];

function InstallSteps({ title, steps }: { title: string; steps: InstallStep[] }) {
  return (
    <>
      <p className="mt-4 mb-1 font-semibold">{title}</p>
      <ol>
        {steps.map(({ icon: Icon, title: step, hint }) => (
          <li key={step} className="flex items-center gap-3.5 border-t border-line py-3">
            <span className="flex h-11.5 w-11 shrink-0 items-center justify-center rounded-t-full rounded-b bg-petal text-plum-deep" aria-hidden="true">
              <Icon size={20} />
            </span>
            <span>
              <span className="block font-semibold">{step}</span>
              <span className="block text-[0.9375rem] text-ink-2">{hint}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Install the app and turn on alerts. */
export function DevicePage() {
  const { isInstallable, isInstalled, promptInstall } = useInstallPromptContext();
  // A phone sees its own guide; a laptop sees both.
  const isAndroid = /android/i.test(navigator.userAgent);
  const isIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <StaffPage>
      <PageHeader title="Set up this device" backTo="/admin/settings" backLabel="Back to settings" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Put Nailbook on your home screen">
          {isInstalled ? (
            <p>Nailbook is installed on this device.</p>
          ) : (
            <>
              <p className="text-ink-2">It opens faster and can alert you about new bookings.</p>
              {isInstallable && <Button className="mt-3" onClick={() => void promptInstall()}>Install Nailbook</Button>}
              {!isAndroid && <InstallSteps title="On iPhone" steps={IPHONE_STEPS} />}
              {!isIphone && <InstallSteps title="On Android" steps={ANDROID_STEPS} />}
            </>
          )}
        </Panel>
        <Panel title="Turn on alerts"><Alerts /></Panel>
      </div>
    </StaffPage>
  );
}
