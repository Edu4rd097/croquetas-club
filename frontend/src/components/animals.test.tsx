import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AnimalCard } from "./animals";
import type { AnimalCard as AnimalCardT } from "@/types/api";

const animal: AnimalCardT = {
  id: 1, slug: "canela-monterrey", name: "Canela", species: "DOG", species_label: "Perro", sex: "FEMALE",
  approx_age: "3 años aprox.", short_story: "Vive frente a la panadería y espera su croqueta cada tarde.",
  city: "Monterrey", area: "Centro", approx_lat: "25.670", approx_lng: "-100.310", cover: null,
  monthly_goal: "600.00", total_raised: "1250.00", raised_this_month: "150.00", progress: 25,
  followers_count: 12, sponsors_count: 3, status: "ACTIVE", featured: true, is_demo: true, is_following: false,
};

describe("AnimalCard", () => {
  it("muestra datos, progreso y enlaces", () => {
    render(<MemoryRouter><AnimalCard animal={animal} /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Canela" })).toBeInTheDocument();
    expect(screen.getByText(/Centro, Monterrey/)).toBeInTheDocument();
    expect(screen.getByText("$150")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByRole("link", { name: "Patrocinar" })).toHaveAttribute("href", "/ayudar/canela-monterrey");
    expect(screen.getByText("Necesita padrinos")).toBeInTheDocument();
    expect(screen.getByText("Demo")).toBeInTheDocument();
  });

  it("no muestra la etiqueta demo en datos reales", () => {
    render(<MemoryRouter><AnimalCard animal={{ ...animal, is_demo: false, sponsors_count: 9 }} /></MemoryRouter>);
    expect(screen.queryByText("Demo")).not.toBeInTheDocument();
    expect(screen.queryByText("Necesita padrinos")).not.toBeInTheDocument();
  });
});
