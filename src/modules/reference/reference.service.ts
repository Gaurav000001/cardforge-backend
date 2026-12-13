import { prisma } from "../../config/prisma.js";

export async function listOrganizationTypes() {
  return prisma.organizationType.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function listCountries() {
  return prisma.country.findMany({
    select: { id: true, name: true, iso2: true },
    orderBy: { name: "asc" },
  });
}

export async function listStates(countryId?: number) {
  return prisma.state.findMany({
    where: countryId ? { countryId } : {},
    select: { id: true, name: true, code: true, countryId: true },
    orderBy: { name: "asc" },
  });
}
