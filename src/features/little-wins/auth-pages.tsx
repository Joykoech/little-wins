import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Brand } from "./components";
import { AuthError, useAuth } from "./auth";

function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { status } = useAuth();
  const navigate = useNavigate();

  // Already logged in (or just logged in): head to the dashboard
  useEffect(() => {
    if (status === "authenticated") void navigate({ to: "/" });
  }, [status, navigate]);

  return (
    <div className="min-h-screen bg-card flex flex-col items-center justify-center px-6 py-10">
      <Link to="/" className="mb-10">
        <Brand />
      </Link>
      <div className="max-w-sm w-full">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle mb-6">{subtitle}</p>
        {children}
        <Button asChild variant="link" className="w-full mt-5">
          <Link to="/">
            Explore the sample workspace
            <ArrowUpRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function useSubmit(action: (form: FormData) => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await action(new FormData(e.currentTarget));
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  };
  return { error, pending, onSubmit };
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive bg-destructive/10 rounded-md px-3 py-2">
      {message}
    </p>
  );
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export function LoginPage() {
  const { login } = useAuth();
  const { error, pending, onSubmit } = useSubmit((form) =>
    login(field(form, "email"), field(form, "password")),
  );

  return (
    <AuthLayout title="Welcome back" subtitle="Your little world is waiting for you.">
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="field">
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>
        <label className="field">
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            placeholder="Your password"
          />
        </label>
        <FormError message={error} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? (
            <>
              <Loader2 className="animate-spin" />
              Logging in…
            </>
          ) : (
            "Log in"
          )}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground text-center mt-5">
        New to Little Wins?{" "}
        <Link to="/signup" className="text-primary font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

export function SignupPage() {
  const { register } = useAuth();
  const { error, pending, onSubmit } = useSubmit((form) =>
    register(field(form, "displayName").trim(), field(form, "email"), field(form, "password")),
  );

  return (
    <AuthLayout
      title="Start your little wins"
      subtitle="A home for your goals and the people cheering you on."
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="field">
          Your name
          <input
            type="text"
            name="displayName"
            autoComplete="name"
            required
            maxLength={60}
            placeholder="Joy Koech"
          />
        </label>
        <label className="field">
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>
        <label className="field">
          Password
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            placeholder="At least 8 characters"
          />
        </label>
        <FormError message={error} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? (
            <>
              <Loader2 className="animate-spin" />
              Creating your account…
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground text-center mt-5">
        Already have an account?{" "}
        <Link to="/login" className="text-primary font-medium hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
