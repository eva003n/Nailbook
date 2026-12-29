import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { LoginLayout } from "@/components/layout/LoginLayout";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { apiErrorMessage } from "@/lib/apiError";
import { useAuthStore } from "@/store/auth.store";

const LoginSchema = z.object({
  email: z.email("Enter your email address"),
  password: z.string().min(1, "Enter your password"),
});
type LoginFields = z.infer<typeof LoginSchema>;

export function Login() {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();
  const [shown, setShown] = useState(false);
  const [forgot, setForgot] = useState(false);
  const { register, handleSubmit, setError, formState: { errors } } = useForm<LoginFields>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async ({ email, password }: LoginFields) => {
    try {
      await login(email, password);
      navigate("/admin/dashboard");
    } catch (error) {
      setError("root", { message: apiErrorMessage(error, "Couldn't log in. Check your connection and try again.") });
    }
  };

  return (
    <LoginLayout>
      <h1 className="font-display text-[2.125rem] leading-tight font-bold tracking-[-0.03em]">Log in to your salon</h1>
      <p className="mt-1.5 mb-6 text-ink-2">For salon staff only.</p>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="flex flex-col gap-5">
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <div>
          <Input label="Password" type={shown ? "text" : "password"} autoComplete="current-password" error={errors.password?.message} {...register("password")} />
          <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)} className="mt-1 min-h-11 text-[0.9375rem] font-semibold text-plum-deep hover:underline">
            {shown ? "Hide password" : "Show password"}
          </button>
        </div>
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-error">{errors.root.message}</p>}
        <Button type="submit" size="lg" loading={isLoading}>Log in</Button>
      </form>
      <button type="button" aria-expanded={forgot} onClick={() => setForgot(!forgot)} className="mt-4 min-h-11 w-full font-semibold text-plum-deep hover:underline">
        I forgot my password
      </button>
      {forgot && <p className="rounded-(--radius-md) bg-petal px-4 py-3 text-[0.9375rem]">Ask the salon owner to send you a new password link. If you are the owner, ask whoever set up Nailbook for one.</p>}
      <p className="mt-6 text-[0.9375rem]">
        Booking an appointment? <Link to="/" className="font-semibold text-plum-deep underline">Go to the website</Link>
      </p>
    </LoginLayout>
  );
}
