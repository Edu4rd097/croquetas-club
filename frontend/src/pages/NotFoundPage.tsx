import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/brand";
import { useDocumentTitle } from "@/hooks";

export default function NotFoundPage() {
  useDocumentTitle("No encontrado");
  return (
    <div className="flex flex-col items-center gap-4 py-20 text-center">
      <LogoMark className="size-20" />
      <h1 className="text-4xl font-semibold">Este plato está vacío</h1>
      <p className="max-w-sm text-muted">No encontramos la página que buscas. Quizá se movió o el enlace está incompleto.</p>
      <div className="flex gap-2">
        <Button asChild><Link to="/">Ir al inicio</Link></Button>
        <Button asChild variant="outline"><Link to="/explorar">Explorar animalitos</Link></Button>
      </div>
    </div>
  );
}
