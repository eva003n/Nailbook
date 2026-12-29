import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { apiErrorMessage } from "@/lib/apiError";
import { ChangePasswordSchema } from "@/lib/password";
import { useUiStore } from "@/store/ui.store";
import { useChangePassword } from "../hooks/useAccount";

type PasswordFields = z.infer<typeof ChangePasswordSchema>;

export function ChangePassword({ onClose }: { onClose: () => void }) {
  const change = useChangePassword();
  const showToast = useUiStore((s) => s.showToast);
  const { register, handleSubmit, setError, formState: { errors } } = useForm<PasswordFields>({
    resolver: zodResolver(ChangePasswordSchema),
    defaultValues: { current: "", next: "", again: "" },
  });

  const onSubmit = ({ current, next }: PasswordFields) =>
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          showToast({ type: "success", message: "Password changed. Your other devices are logged out." });
          onClose();
        },
        onError: (error) => setError("root", { message: apiErrorMessage(error, "Couldn't change it. Check your current password.") }),
      },
    );

  return (
    <BottomSheet open title="Change password" onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-4" noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" error={errors.current?.message} {...register("current")} />
        <Input label="New password" type="password" autoComplete="new-password" error={errors.next?.message} {...register("next")} />
        <Input label="New password again" type="password" autoComplete="new-password" error={errors.again?.message} {...register("again")} />
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-[0.9375rem] text-error">{errors.root.message}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          <Button type="submit" loading={change.isPending}>Change password</Button>
          <Button variant="secondary" fullWidth type="button" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </BottomSheet>
  );
}
