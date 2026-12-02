import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, Field, Input } from "@/components/ui/primitives";
import { LogoMark } from "@/components/brand";
import { ApiError, authApi } from "@/lib/api";
import { useAuthStore } from "@/stores/auth";
import { registerSchema, type RegisterValues } from "@/features/auth/schemas";
import { useDocumentTitle } from "@/hooks";

export default function RegisterPage() {
  useDocumentTitle("Crear cuenta");
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const from = (location.state as { from?: string } | null)?.from;
  const { register, handleSubmit, formState, setError } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });
  const err = formState.errors;

  const onSubmit = async (v: RegisterValues) => {
    try {
      const res = await authApi.register({
        email: v.email,
        password: v.password,
        display_name: v.display_name,
        accept_terms: v.accept_terms,
      });
      setSession(res.access, res.user);
      toast.success("¡Bienvenida, bienvenido al club!");
      navigate(from ?? "/explorar", { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        for (const f of ["email", "password", "display_name"] as const) {
          const m = e.fieldError(f);
          if (m) setError(f, { message: m });
        }
        setError("root", { message: e.message });
      } else setError("root", { message: "No se pudo crear la cuenta." });
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <LogoMark className="size-14" />
          <h1 className="text-3xl font-semibold">Únete al club</h1>
          <p className="text-muted">Sigue animalitos, mira cómo comen y ayuda a llenar su plato.</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Nombre para mostrar" htmlFor="display_name" error={err.display_name?.message}>
            <Input id="display_name" autoComplete="nickname" aria-invalid={!!err.display_name} {...register("display_name")} />
          </Field>
          <Field label="Correo" htmlFor="email" error={err.email?.message}>
            <Input id="email" type="email" autoComplete="email" aria-invalid={!!err.email} {...register("email")} />
          </Field>
          <Field label="Contraseña" htmlFor="password" error={err.password?.message} hint="Mínimo 10 caracteres.">
            <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!err.password} {...register("password")} />
          </Field>
          <Field label="Confirma tu contraseña" htmlFor="confirm" error={err.confirm?.message}>
            <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!err.confirm} {...register("confirm")} />
          </Field>
          <div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-4 accent-[var(--cc-orange)]" {...register("accept_terms")} />
              <span>
                Acepto los{" "}
                <Link to="/legal/terminos" target="_blank" className="font-bold underline">términos y condiciones</Link>, el{" "}
                <Link to="/legal/privacidad" target="_blank" className="font-bold underline">aviso de privacidad</Link> y la{" "}
                <Link to="/legal/donaciones" target="_blank" className="font-bold underline">política de donaciones</Link>.
              </span>
            </label>
            {err.accept_terms && <p role="alert" className="mt-1 text-sm font-semibold text-danger">{err.accept_terms.message}</p>}
          </div>
          {err.root && (
            <p role="alert" className="rounded-[var(--cc-radius-sm)] bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
              {err.root.message}
            </p>
          )}
          <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting}>
            Crear cuenta
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          ¿Ya tienes cuenta?{" "}
          <Link to="/entrar" state={location.state} className="font-bold text-ink underline underline-offset-2">
            Entra
          </Link>
        </p>
      </Card>
    </div>
  );
}
