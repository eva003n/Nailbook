import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useLocation, useNavigate } from "react-router-dom";
import { LoginLayout } from "@/components/layout/LoginLayout";
import Button from "@/components/ui/Button";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { api } from "@/lib/api";
import { apiErrorCode, apiErrorMessage } from "@/lib/apiError";
import { firstName } from "@/lib/format";
import { validateOrThrow } from "@/lib/guards";
import { NewPasswordSchema } from "@/lib/password";
import { useAuthStore } from "@/store/auth.store";

const WhoSchema = z.object({ name: z.string(), email: z.string() });
const isDead = (error: unknown) => ["LINK_EXPIRED", "VALIDATION_ERROR"].includes(apiErrorCode(error) ?? "");

/** Opened from a one-time link: a first password, or a new one after forgetting it. */
export function SetPassword() {
  const token = useLocation().hash.slice(1);
  const [used, setUsed] = useState(false);
  const who = useQuery({
    queryKey: ["login-link", token],
    queryFn: async () => {
      const { data } = await api.post("/auth/login-link", { token });
      return validateOrThrow(WhoSchema, data.data, "POST /auth/login-link");
    },
    enabled: token !== "",
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  if (!token || used || isDead(who.error)) return <LinkExpired />;
  return (
    <LoginLayout>
      {who.error ? (
        <ErrorState heading="Couldn't open the link" message="Check your connection and try again." onRetry={() => void who.refetch()} />
      ) : who.data ? (
        <PasswordForm token={token} name={who.data.name} email={who.data.email} onDead={() => setUsed(true)} />
      ) : (
        <Skeleton height={320} />
      )}
    </LoginLayout>
  );
}

const Title = ({ children }: { children: string }) => (
  <h1 className="font-display text-[2.125rem] leading-tight font-bold tracking-[-0.03em]">{children}</h1>
);

function LinkExpired() {
  const navigate = useNavigate();
  return (
    <LoginLayout>
      <Title>This link no longer works</Title>
      <p className="mt-1.5 mb-6 text-ink-2">Each link works once, for 48 hours. Ask the salon owner to send you a new one from Settings.</p>
      <Button size="lg" onClick={() => navigate("/admin/login")}>Go to log in</Button>
    </LoginLayout>
  );
}

function PasswordForm({ token, name, email, onDead }: { token: string; name: string; email: string; onDead: () => void }) {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<z.infer<typeof NewPasswordSchema>>({
    resolver: zodResolver(NewPasswordSchema),
    defaultValues: { next: "", again: "" },
  });

  const onSubmit = async ({ next }: { next: string }) => {
    try {
      await api.post("/auth/set-password", { token, password: next });
    } catch (error) {
      if (isDead(error)) return onDead();
      return setError("root", { message: apiErrorMessage(error, "Couldn't save it. Check your connection and try again.") });
    }
    try {
      await login(email, next);
      navigate("/admin/dashboard", { replace: true });
    } catch {
      // The password is saved, so they can still log in themselves.
      navigate("/admin/login", { replace: true });
    }
  };

  return (
    <>
      <Title>Choose your password</Title>
      <p className="mt-1.5 mb-6 text-ink-2">Hello {firstName(name)}. You will log in with <span className="[overflow-wrap:anywhere]">{email}</span>.</p>
      <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-5">
        {/* So password managers save the right login */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <div>
          <Input label="New password" type="password" autoComplete="new-password" error={errors.next?.message} {...register("next")} />
          <p className="mt-1.5 text-sm text-ink-2">At least 12 characters. A few words together are easy to remember.</p>
        </div>
        <Input label="New password again" type="password" autoComplete="new-password" error={errors.again?.message} {...register("again")} />
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{errors.root.message}</p>}
        <Button type="submit" size="lg" loading={isSubmitting}>Save and log in</Button>
      </form>
      <p className="mt-6 text-[0.9375rem] text-ink-2">Nobody else can see your password, including the salon owner.</p>
    </>
  );
}
