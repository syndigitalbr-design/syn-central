import { expect, it } from "vitest";
import { temExclusiva } from "./exclusivos";

it("reservas: só a Rocks e a SYN", () => {
  for (const n of ["Rock's Pizzaria", "Rock’s Pizza Bar", "ROCKS Pizzaria", "SYN", "Syn Group", "Syngroup"]) expect(temExclusiva(n, "reservas"), n).toBe(true);
  for (const n of ["Clínica Sorriso", "Rocksteady Gym", "Synapse Clínica", "Belizário Afiações"]) expect(temExclusiva(n, "reservas"), n).toBe(false);
});
