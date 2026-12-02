import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, Field, Input } from "@/components/ui/primitives";
import { LogoMark } from "@/components/brand";
import { ApiError, authApi } from "@/lib/api";
import { roleHome, useAuthStore } from "@/stores/auth";
import { loginSchema, type LoginValues } from "@/features/auth/schemas";
import { useDocumentTitle } from "@/hooks";

export default function LoginPage() {
  useDocumentTitle("Entrar");
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const from = (location.state as { from?: string } | null)?.from;
  const { register, handleSubmit, formState, setError } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginValues) => {
    try {
      const res = await authApi.login(values.email, values.password);
      setSession(res.access, res.user);
      toast.success(`¡Hola, ${res.user.display_name}!`);
      navigate(from ?? roleHome(res.user), { replace: true });
    } catch (e) {
      setError("root", { message: e instanceof ApiError ? e.message : "No se pudo iniciar sesión." });
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <LogoMark className="size-14" />
          <h1 className="text-3xl font-semibold">Qué gusto verte</h1>
          <p className="text-muted">Entra para seguir a tus animalitos y apoyar su alimentación.</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Correo" htmlFor="email" error={formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register("email")} />
          </Field>
          <Field label="Contraseña" htmlFor="password" error={formState.errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!formState.errors.password} {...register("password")} />
          </Field>
          {formState.errors.root && (
            <p role="alert" className="rounded-[var(--cc-radius-sm)] bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
              {formState.errors.root.message}
            </p>
          )}
          <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting}>
            Entrar
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          ¿Aún no tienes cuenta?{" "}
          <Link to="/registro" state={location.state} className="font-bold text-ink underline underline-offset-2">
            Crea una gratis
          </Link>
        </p>
      </Card>
    </div>
  );
}
